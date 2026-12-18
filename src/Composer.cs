using System;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Automation;
using Condition=System.Windows.Automation.Condition;

namespace Longlong {
    // Only UI Automation bounds, control types and the editor class are used. Never read the draft.
    internal sealed class Composer {
        AutomationElement edit;
        IntPtr lastWindow;
        Anchor gap;
        Rect lastRect;
        DateTime retry,refresh;
        readonly List<ExpandCollapsePattern> menus=new List<ExpandCollapsePattern>();
        static readonly Condition MenuButtons=new PropertyCondition(AutomationElement.IsExpandCollapsePatternAvailableProperty,true);
        DateTime nextMenus;
        Rect menuRect;
        static readonly Condition Editors=new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Edit);
        static readonly Condition Buttons=new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Button);
        static Rect Relative(Rect box,Desktop.RECT win,double scale) {
            if(box.IsEmpty) return Rect.Empty;
            return new Rect((box.Left-win.L)/scale,(box.Top-win.T)/scale,box.Width/scale,box.Height/scale);
        }
        static bool Plausible(Rect e,double width,double height,bool home=false) {
            return !e.IsEmpty && e.Width>=195 && e.Left>=-1 && e.Right<=width+1 &&
                e.Height>=18 && (home || e.Bottom>height-210) && e.Bottom<=height+1 && e.Top>45;
        }
        // Chromium normally returns physical screen coordinates. A few providers return
        // logical offsets from the physical client origin for text but not for controls.
        static Rect TextBoxBounds(Rect raw,Rect editor,Desktop.RECT win,double scale) {
            if(raw.IsEmpty) return Rect.Empty;
            var box=Relative(raw,win,scale);
            if(Math.Abs(1-scale)<0.01 || box.IntersectsWith(editor)) return box;
            var logical=new Rect(raw.Left-win.L,raw.Top-win.T,raw.Width,raw.Height);
            if(logical.IntersectsWith(editor)) return logical;
            var screenLogical=new Rect(raw.Left-win.L/scale,raw.Top-win.T/scale,raw.Width,raw.Height);
            return screenLogical.IntersectsWith(editor)?screenLogical:box;
        }
        bool MenuOpen(IntPtr hwnd,Desktop.RECT win,Rect e,double scale,DateTime now) {
            if(now>=nextMenus || e!=menuRect) {
                menuRect=e;nextMenus=now.AddSeconds(4);
                menus.Clear();
                try {
                    var root=AutomationElement.FromHandle(hwnd);
                    var request=new CacheRequest();
                    request.Add(AutomationElement.BoundingRectangleProperty);
                    request.Add(ExpandCollapsePattern.Pattern);
                    using(request.Activate()) {
                        var matches=root.FindAll(TreeScope.Descendants,new AndCondition(Buttons,MenuButtons));
                        foreach(AutomationElement button in matches) {
                            var b=Relative(button.Cached.BoundingRectangle,win,scale);
                            if(b.IsEmpty || b.Y<e.Bottom-5 || b.Y>e.Bottom+70 || b.Left<e.Left-32 || b.Right>e.Right+32) continue;
                            object pattern;
                            if(button.TryGetCachedPattern(ExpandCollapsePattern.Pattern,out pattern))
                                menus.Add((ExpandCollapsePattern)pattern);
                        }
                    }
                } catch { nextMenus=now.AddMilliseconds(800); }
            }
            for(int i=menus.Count-1;i>=0;i--) {
                try {
                    if(menus[i].Current.ExpandCollapseState==ExpandCollapseState.Expanded) return true;
                } catch {menus.RemoveAt(i);nextMenus=DateTime.MinValue;}
            }
            return false;
        }
        AutomationElement surface,homeMarker;
        DateTime frameRefresh;
        SceneBox stage;
        Rect stageEdit;
        double inkWidth=-1;
        // Only accessibility geometry. No button labels, draft values, message text or keystrokes.
        // Full-width containers may hold only a small centered progress chip.
        // Its transparent margins must never become a platform for the pets.
        internal static bool IsStatusChip(Rect composer,Rect item,double zoom) {
            return !item.IsEmpty && item.Width>=42*zoom && item.Width<composer.Width*.86 &&
                item.Height>=14*zoom && item.Height<=62*zoom &&
                item.Top>=composer.Top-85*zoom && item.Top<composer.Top-10*zoom &&
                item.Bottom<=composer.Top+2*zoom && item.Bottom>=composer.Top-24*zoom &&
                item.Left>=composer.Left-1 && item.Right<=composer.Right+1;
        }
        static Rect StatusChip(AutomationElement wrapper,Rect b,Desktop.RECT win,double scale,double zoom) {
            var walk=TreeWalker.RawViewWalker;
            AutomationElement row=walk.GetFirstChild(wrapper);
            for(int i=0;i<6&&row!=null;i++,row=walk.GetNextSibling(row)){
                var rowBox=Relative(row.Current.BoundingRectangle,win,scale);
                if(rowBox.IsEmpty||rowBox.Top>=b.Top-10*zoom||rowBox.Bottom>b.Top+3*zoom||rowBox.Height<13*zoom)continue;
                var child=row;
                for(int depth=0;depth<4&&child!=null;depth++){
                    var box=Relative(child.Current.BoundingRectangle,win,scale);
                    if(box.IsEmpty || child.Current.IsOffscreen)break;
                    var cls=child.Current.ClassName??"";
                    if(IsStatusChip(b,box,zoom)&&(cls.Contains("w-fit")||cls.Contains("rounded-")||
                        Math.Abs(box.Left+box.Width*.5-b.Left-b.Width*.5)<5*zoom))return box;
                    if(box.Width<b.Width*.80)break;
                    child=walk.GetFirstChild(child);
                }
            }
            return Rect.Empty;
        }
        // The desktop adapter sees accessibility classes, not DOM attributes.
        // A home footer can live inside a generic thread scroll container.
        internal static string PageKind(string classes){
            if(String.IsNullOrEmpty(classes))return null;
            foreach(string token in classes.Split(' ')){
                if(token=="home-composer-anchor"||token=="sm:home-composer-centered"||
                   token=="group/home-composer-layout"||token=="group/work-home-content"||
                   token=="[container-name:home-main-content]"||token.StartsWith("homeFooter-",StringComparison.Ordinal))return "home";
                if(token=="thread-scroll-container"||token=="group/thread-scroll-layout")return "thread";
            }
            return null;
        }
        SceneBox Locate(Rect e,Desktop.RECT win,double scale,DateTime now){
            if(stage!=null&&stageEdit==e&&now<frameRefresh){
                // Navigation can reuse the exact same input rectangle.
                if(homeMarker==null||PageKind(homeMarker.Current.ClassName)=="home"&&!homeMarker.Current.IsOffscreen)return stage;
            }
            homeMarker=null;
            frameRefresh=now.AddMilliseconds(510);stageEdit=e;
            var walk=TreeWalker.RawViewWalker;
            if(surface==null){
                var p=edit;
                for(int i=0;i<6&&p!=null;i++){
                    p=walk.GetParent(p);
                    if(p!=null&&p.Current.ClassName.IndexOf("ComposerLayoutBody",StringComparison.OrdinalIgnoreCase)>=0){surface=p;break;}
                }
                if(surface==null)return null;
            }
            var b=Relative(surface.Current.BoundingRectangle,win,scale);
            double width=(win.R-win.L)/scale,height=(win.B-win.T)/scale;
            if(b.IsEmpty||b.Top<35||b.Bottom>height+1||b.Left< -1||b.Right>width+1||b.Width<195||
               b.Width>e.Width+150||!b.Contains(new Point(e.Left+2,e.Top+2))||surface.Current.IsOffscreen){surface=null;return null;}
            var aligned=new List<Rect>();
            var req=new CacheRequest();req.Add(AutomationElement.BoundingRectangleProperty);
            req.Add(AutomationElement.IsOffscreenProperty);req.AutomationElementMode=AutomationElementMode.None;
            using(req.Activate()){
                foreach(AutomationElement child in surface.FindAll(TreeScope.Descendants,Buttons)){
                    var a=Relative(child.Cached.BoundingRectangle,win,scale);
                    if(a.IsEmpty||child.Cached.IsOffscreen||a.Width<8||a.Height<13||a.Height>66||a.Left<b.Left-1||a.Right>b.Right+1)continue;
                    if(a.Top>=e.Bottom-4&&a.Bottom<=b.Bottom+2&&a.Bottom>b.Bottom-34)aligned.Add(a);
                }
            }
            if(aligned.Count<2)return null;
            aligned.Sort(delegate(Rect a,Rect c){return a.Left.CompareTo(c.Left);});
            var last=aligned[aligned.Count-1];
            double row=last.Top+last.Height*.5,zoom=Layout.Clamp(last.Height/28,.6,2);
            double edge=0,best=0,mid=b.X+b.Width/2;
            foreach(var a in aligned){
                if(Math.Abs(a.Top+a.Height*.5-row)>9*zoom)continue;
                if(edge>0&&a.Left-edge>best){best=a.Left-edge;mid=(a.Left+edge)*.5;}
                edge=Math.Max(edge,a.Right);
            }
            double floor=b.Top,top=45,left=0,right=width;
            Rect chip=Rect.Empty;
            var parent=surface;
            string page=null;
            bool foundPane=false;
            for(int i=0;i<13&&parent!=null;i++){
                parent=walk.GetParent(parent);if(parent==null)break;
                if(page==null){
                    page=PageKind(parent.Current.ClassName);
                    if(page=="home")homeMarker=parent;
                }
                if(foundPane){if(page!=null)break;continue;}
                var rect=Relative(parent.Current.BoundingRectangle,win,scale);
                if(rect.IsEmpty)continue;
                // Accessory rows stay attached to the native composer.
                if(chip.IsEmpty && rect.Top<b.Top-2 && rect.Top>=b.Top-130*zoom&&Math.Abs(rect.Bottom-b.Bottom)<6*zoom&&
                   Math.Abs(rect.Width-b.Width)<48*zoom&&Math.Abs(rect.Left-b.Left)<26*zoom){
                    chip=StatusChip(parent,b,win,scale,zoom);
                    floor=chip.IsEmpty?Math.Min(floor,rect.Top):b.Top;
                }
                if(rect.Height>b.Height+150&&rect.Top>=20&&rect.Top<floor-65&&rect.Width>=b.Width-2&&
                   rect.Left<=b.Left+1&&rect.Right>=b.Right-1&&rect.Left>=-1&&rect.Right<=width+1){
                    top=rect.Top;left=rect.Left;right=rect.Right;foundPane=true;
                    if(page!=null)break;
                }
            }
            return new SceneBox{page=page,x=b.X,y=b.Y,w=b.Width,h=b.Height,floor=floor,center=mid,gap=Math.Max(0,best-16*zoom),
               chipX=chip.IsEmpty?0:chip.Left-b.Left,chipWidth=chip.IsEmpty?0:chip.Width,
               chipTop=chip.IsEmpty?0:chip.Top-floor,chipHeight=chip.IsEmpty?0:chip.Height,
               row=row,zoom=zoom,top=top,left=left,right=right};
        }
        public Anchor Find(IntPtr hwnd,Desktop.RECT win,double scale,bool compact,bool useScene=false) {
            var now=DateTime.UtcNow;
            double w=(win.R-win.L)/scale,h=(win.B-win.T)/scale;
            try {
                if(lastWindow!=hwnd) {edit=null;lastWindow=hwnd;retry=nextMenus=DateTime.MinValue;}
                Rect e=Rect.Empty;
                if(edit!=null) {
                    e=Relative(edit.Current.BoundingRectangle,win,scale);
                    if(!Plausible(e,w,h,useScene) || edit.Current.IsOffscreen) edit=null;
                }
                if(edit==null) {
                    if(now<retry) return null;
                    retry=now.AddMilliseconds(850);
                    var root=AutomationElement.FromHandle(hwnd);
                    if(root==null) return null;
                    foreach(AutomationElement candidate in root.FindAll(TreeScope.Descendants,Editors)) {
                        var box=Relative(candidate.Current.BoundingRectangle,win,scale);
                        if(!Plausible(box,w,h,useScene) || candidate.Current.IsOffscreen) continue;
                        if(!candidate.Current.ClassName.Contains("ProseMirror")) continue;
                        if(edit==null || box.Bottom>e.Bottom) {edit=candidate;e=box;}
                    }
                    if(edit==null) return null;
                    gap=null;surface=null;stage=null;inkWidth=-1;refresh=nextMenus=DateTime.MinValue;
                }
                if(MenuOpen(hwnd,win,e,scale,now)) return new Anchor {Kind="menu"};
                if(useScene){
                    stage=Locate(e,win,scale,now);
                    if(stage!=null){
                        object tp;
                        stage.typing=false;
                        if(edit.Current.HasKeyboardFocus&&edit.TryGetCurrentPattern(TextPattern.Pattern,out tp)){
                            var lines=((TextPattern)tp).DocumentRange.GetBoundingRectangles();
                            double length=0;foreach(var line in lines)if(!line.IsEmpty)length+=line.Width;
                            stage.typing=inkWidth>=0&&Math.Abs(length-inkWidth)>.5;
                            inkWidth=length;
                        }else inkWidth=-1;
                        var a=Anchor.Gap(stage.center-stage.gap*.5-9,stage.center+stage.gap*.5+9,stage.row)??Anchor.Fallback(w);
                        a.Scene=stage.Copy();return a;
                    }
                    if(!Plausible(e,w,h))return null;
                }
                object pattern;
                if(edit.TryGetCurrentPattern(TextPattern.Pattern,out pattern)) {
                    var boxes=((TextPattern)pattern).DocumentRange.GetBoundingRectangles();
                    double ink=e.Left;
                    foreach(var box in boxes) {
                        var line=TextBoxBounds(box,e,win,scale);
                        if(!line.IsEmpty && line.Top<e.Top+40 && line.Bottom>e.Top) ink=Math.Max(ink,line.Right);
                    }
                    Anchor a=Anchor.Inside(e.Left,e.Top,e.Width,e.Height,ink,compact);
                    if(a!=null) return a;
                }
                if(e!=lastRect || now>=refresh) {
                    lastRect=e;refresh=now.AddSeconds(1.3);gap=null;
                    var controls=new List<Rect>();
                    var root=AutomationElement.FromHandle(hwnd);
                    {
                        var cache=new CacheRequest();
                        cache.Add(AutomationElement.BoundingRectangleProperty);
                        cache.AutomationElementMode=AutomationElementMode.None;
                        using(cache.Activate()) {
                            foreach(AutomationElement el in root.FindAll(TreeScope.Descendants,Buttons)) {
                                var b=Relative(el.Cached.BoundingRectangle,win,scale);
                                if(!b.IsEmpty && b.Height>=14 && b.Height<=55 && b.Width>10 &&
                                    b.Left>=e.Left-30 && b.Right<=e.Right+30 && b.Top>=e.Bottom-3 && b.Bottom<=h+1 && b.Top<=e.Bottom+65) controls.Add(b);
                            }
                        }
                    }
                    controls.Sort(delegate(Rect x,Rect y){return x.X.CompareTo(y.X);});
                    double right=-1,cy=0,best=0;
                    foreach(var b in controls) {
                        if(right>=0 && Math.Abs(b.Top+b.Height/2-cy)<9 && b.Left-right>best) {
                            best=b.Left-right;gap=Anchor.Gap(right,b.Left,cy);
                        }
                        right=Math.Max(right,b.Right);cy=b.Top+b.Height/2;
                    }
                }
                return gap;
            } catch {edit=null;gap=null;return null;}
        }
    }
}
