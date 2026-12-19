using System;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Threading;
using System.Windows.Controls.Primitives;

namespace Longlong {
    internal sealed partial class Meter {
        readonly Preferences prefs=Preferences.Load();
        readonly Source source=new Source(Source.Home);
        readonly FileSystemWatcher routeWatcher;
        int changedRoute;
        readonly Views views=new Views();
        Func<IntPtr> foregroundWindow=Desktop.GetForegroundWindow;
        Composer composer=new Composer();
        readonly WindowMotion motion;
        int geometryEpoch;
        bool refreshAnchor,requestedAfterMove;

        CompanionLayer layer;
        ComposerLink embedded;
        bool composerEnabled,wantComposer;
        bool layerUnavailable;
        Anchor anchor;
        bool locating;
        long nextPosition;
        readonly DispatcherTimer timer=new DispatcherTimer(DispatcherPriority.Background);
        readonly Stopwatch watch=Stopwatch.StartNew();
        readonly Window bar,pop;
        readonly IntPtr barId,popId;
        readonly EventWaitHandle show,quit;
        readonly uint myPid=(uint)Process.GetCurrentProcess().Id;
        readonly bool verify;
        IntPtr target;
        Desktop.RECT bounds;
        double dpi,w,h;
        long nextLookup, nextData, nextTheme, absentSince=-1;
        Stats data=new Stats();
        bool busy,dirty=true,closing,held,drag,everVisible;
        int pressX,pressY;
        double pressLeft,pressTop;
        Layout layout;
        ContextMenu menu;
        string lastMsg;
        static Window WindowFor(string title,FrameworkElement child,bool activate) {
            return new Window { Title=title,WindowStyle=WindowStyle.None,ResizeMode=ResizeMode.NoResize,
                AllowsTransparency=true,Background=Brushes.Transparent,Topmost=true,ShowActivated=activate,
                ShowInTaskbar=false,WindowStartupLocation=WindowStartupLocation.Manual,
                Width=activate?344:365,Height=activate?540:30,Content=child,UseLayoutRounding=true,SnapsToDevicePixels=true };
        }
        public Meter(EventWaitHandle open,EventWaitHandle stop,bool diagnostic) {
            show=open; quit=stop; verify=diagnostic;
            bar=WindowFor("Miku-Long · Token 计数器",views.Bar,false);
            pop=WindowFor("当前会话 · Tokens",views.Panel,true);
            barId=Desktop.Init(bar,true); popId=Desktop.Init(pop,false);
            views.Action("Close").Click+=delegate { HidePop(); };
            views.Action("Dock").Click+=delegate { Dock(!prefs.Top); };
            views.Action("Exit").Click+=delegate { Stop(true); };
            pop.Deactivated+=delegate {
                // A native control in the Codex window was activated. External
                // applications do not dismiss the card.
                pop.Dispatcher.BeginInvoke(new Action(delegate{
                    if(!closing&&pop.IsVisible&&foregroundWindow()==target)HidePop();
                }));
            };
            pop.PreviewKeyDown+=delegate(object _,KeyEventArgs e){ if(e.Key==Key.Escape) { HidePop();e.Handled=true; } };
            views.Bar.MouseLeftButtonDown+=Press;
            views.Bar.MouseLeftButtonUp+=Release;
            views.Bar.MouseMove+=Drag;
            views.Bar.LostMouseCapture+=delegate { if(held) { held=drag=false; prefs.Save(); } };
            views.Bar.MouseRightButtonUp+=delegate(object _,MouseButtonEventArgs e) { Menu(); e.Handled=true; };
            views.Bar.MouseEnter+=delegate { views.Bar.BorderThickness=new Thickness(1.25); };
            views.Bar.MouseLeave+=delegate { views.Bar.BorderThickness=new Thickness(0.85); };
            ToolTipService.SetInitialShowDelay(views.Bar,950);
            ToolTipService.SetShowDuration(views.Bar,5000);
            timer.Tick+=delegate { Tick(); };
            timer.Interval=TimeSpan.FromMilliseconds(140);
            if(verify) return;
            composerEnabled=DesktopEntry.Enabled;
            wantComposer=composerEnabled&&DesktopEntry.PreferComposer();
            routeWatcher=source.WatchRoute(delegate{
                Interlocked.Exchange(ref changedRoute,1);
                var link=embedded;
                if(link!=null)link.RouteChanged();
            });
            motion=new WindowMotion(HostMoving,delegate(IntPtr host,double scale){
                if(layer!=null)layer.AlignWithHost(host,scale);
            });
            timer.Start(); Tick();
        }
        void HostMoving(){
            if(closing)return;
            geometryEpoch++;refreshAnchor=true;nextPosition=0;
            if(layer==null||!layer.Attached){anchor=null;HideAll();}
            timer.Interval=TimeSpan.FromMilliseconds(40);
        }
        void Dock(bool top) {
            HidePop(); prefs.Dock(top); if(!verify) prefs.Save(); dirty=true; Reposition();
        }
        void Press(object sender,MouseButtonEventArgs e) {
            Desktop.POINT pt; Desktop.GetCursorPos(out pt);
            pressX=pt.X; pressY=pt.Y; pressLeft=layout.X; pressTop=layout.Y;
            held=views.Bar.CaptureMouse();drag=false;e.Handled=true;
        }
        void Drag(object sender,MouseEventArgs e) {
            if(!held || e.LeftButton!=MouseButtonState.Pressed || dpi<=0) return;
            Desktop.POINT pt; Desktop.GetCursorPos(out pt);
            double dx=(pt.X-pressX)/dpi,dy=(pt.Y-pressY)/dpi;
            if(!drag && Math.Abs(dx)+Math.Abs(dy)<4) return;
            if(!drag) { drag=true; HidePop(); }
            prefs.Follow=false;
            prefs.X=Layout.Clamp((pressLeft+layout.Width/2+dx)/w,0,1);
            double y=Layout.Clamp(pressTop+dy,3,h-layout.Height-3);
            prefs.Top=y<h/2; prefs.Offset=prefs.Top ? y : h-y-layout.Height;
            dirty=true;Reposition();
        }
        void Release(object sender,MouseButtonEventArgs e) {
            if(!held) return;
            bool moved=drag; held=drag=false; views.Bar.ReleaseMouseCapture();e.Handled=true;
            if(moved) prefs.Save();
            else if(pop.IsVisible) HidePop(); else ShowPop();
        }
        MenuItem Entry(string label,Action fn) {
            var item=new MenuItem {Header=label,Padding=new Thickness(7,4,8,4)};
            item.Click+=delegate {fn();};return item;
        }
        void Menu() {
            HidePop();
            menu=new ContextMenu {PlacementTarget=views.Bar,Placement=PlacementMode.MousePoint,StaysOpen=false};
            menu.Items.Add(Entry("查看当前会话",ShowPop));
            menu.Items.Add(Entry("嵌入输入框",delegate {Dock(false);}));
            menu.Items.Add(Entry("移到会话顶栏",delegate {Dock(true);}));
            menu.Items.Add(Entry(prefs.Compact ? "显示完整小条" : "只显示上下文",delegate {
                prefs.Compact=!prefs.Compact;prefs.Save();dirty=true;Reposition();
            }));
            var mode=new MenuItem {Header="外观"};
            string[] labels={"跟随系统","浅色","深色"};
            string[] values={"auto","light","dark"};
            for(int i=0;i<3;i++) {
                string theme=values[i];var it=Entry(labels[i],delegate {
                    prefs.Theme=theme;prefs.Save();views.Palette(Views.PreferDark(theme));dirty=true;Reposition();
                });it.IsChecked=prefs.Theme==theme;mode.Items.Add(it);
            }
            menu.Items.Add(mode);
            menu.Items.Add(new Separator());
            menu.Items.Add(Entry("退出计数器",delegate {Stop(true);}));
            menu.IsOpen=true;
        }
        void ShowPop() {
            if(closing || !bar.IsVisible) return;
            dirty=true; Reposition();
            if(!pop.IsVisible) pop.Show();
            dirty=true;
            pop.Activate(); Reposition();
            views.Action("Close").Focus();
            nextData=0;
        }
        void HidePop() {
            if(pop.IsVisible) {pop.Hide();dirty=true;Reposition();}
        }
        void HideAll() {
            if(layer!=null)layer.Hide();
            if(menu!=null && menu.IsOpen) menu.IsOpen=false;
            HidePop(); if(bar.IsVisible) bar.Hide();
        }
        void Stop(bool manual) {
            if(closing) return;
            closing=true;timer.Stop();
            if(routeWatcher!=null)routeWatcher.Dispose();
            if(motion!=null)motion.Dispose();
            if(embedded!=null){embedded.Dispose();embedded=null;}

            if(layer!=null){layer.Dispose();layer=null;}
            if(manual && !verify) Program.RememberExit(target);
            HideAll();pop.Close();bar.Close();Application.Current.Shutdown();
        }
        void Tick() {
            if(closing) return;
            long now=watch.ElapsedMilliseconds;
            if(quit.WaitOne(0)) { Stop(false);return; }

            if(layer!=null&&layer.Lost){layer.Dispose();layer=null;anchor=null;refreshAnchor=true;nextPosition=0;}
            if((layer!=null&&layer.Exit)||(embedded!=null&&embedded.Exit)){Stop(true);return;}
            if(composerEnabled){
                if(layer!=null&&layer.Ready)wantComposer=layer.AutoMode;
                if(embedded!=null&&embedded.Follow)wantComposer=false;
                if(!wantComposer&&embedded!=null){embedded.Dispose();embedded=null;}
                if(wantComposer&&embedded==null)embedded=new ComposerLink(barId);
            }
            bool requested=show.WaitOne(0)||requestedAfterMove;requestedAfterMove=false;
            var fg=Desktop.GetForegroundWindow(); bool ours=Desktop.Pid(fg)==myPid;
            if(requested || now>=nextLookup && (!Desktop.Exists(target) || fg!=target && !ours)) {
                IntPtr found=Desktop.Find();
                if(found!=target) {
                    target=found; dirty=true; nextData=0;
                    motion.Watch(found);geometryEpoch++;refreshAnchor=true;anchor=null;nextPosition=0;
                }
                nextLookup=now+1650;
            }
            if(!Desktop.Exists(target)) {
                if(embedded!=null)embedded.Window(0,false);
                HideAll();
                if(absentSince<0) absentSince=now;
                if(now-absentSince>(everVisible ? 8000 : 45000)) {Stop(false);return;}
                timer.Interval=TimeSpan.FromMilliseconds(550);return;
            }
            absentSince=-1;
            if(embedded!=null){
                embedded.Window(Desktop.Pid(target),requested);
                if(embedded.Active){
                    everVisible=true;
                    if(layer!=null){layer.Dispose();layer=null;}
                    if(bar.IsVisible||pop.IsVisible)HideAll();
                    timer.Interval=TimeSpan.FromMilliseconds(135);
                    return;
                }
            }
            bool active=fg==target || ours && (pop.IsVisible || held || menu!=null && menu.IsOpen || layer!=null&&layer.Owns(fg));
            bool visible=Desktop.Visible(target);
            if(visible&&!active&&(pop.IsVisible||layer!=null&&layer.Open&&layer.OnScreen)){
                // Leave an open card in Codex's z-order. Never float it above
                // the screenshot application or bring Codex to the foreground.
                if(layer!=null&&layer.Open)layer.Foreground(false);
                if(pop.IsVisible){
                    Desktop.FloatWithOwner(bar,target,false);
                    Desktop.FloatWithOwner(pop,target,false);
                }
                timer.Interval=TimeSpan.FromMilliseconds(180);return;
            }
            if(!visible || !active) {
                HideAll();
                timer.Interval=TimeSpan.FromMilliseconds(225);return;
            }
            if(layer!=null)layer.Foreground(true);
            Desktop.FloatWithOwner(bar,target,true);Desktop.FloatWithOwner(pop,target,true);
            var before=bounds;
            if(!Desktop.Bounds(target,out bounds,out dpi)) {HideAll();return;}
            motion.Sample(bounds,dpi);
            if(motion.Paused){
                if(layer!=null&&layer.Attached&&
                   (bounds.R-bounds.L!=before.R-before.L||bounds.B-bounds.T!=before.B-before.T))layer.Hide();
                requestedAfterMove=requested;
                timer.Interval=TimeSpan.FromMilliseconds(40);return;
            }
            if(refreshAnchor){
                composer=new Composer();refreshAnchor=false;anchor=null;
                if(requested){requestedAfterMove=true;requested=false;}
            }
            w=(bounds.R-bounds.L)/dpi;h=(bounds.B-bounds.T)/dpi;
            if(w<320 || h<200) {HideAll();return;}
            if(before.R-before.L!=bounds.R-bounds.L || before.B-before.T!=bounds.B-bounds.T) {
                anchor=null;nextPosition=0;
            }
            if((!prefs.Top||!layerUnavailable)&& !locating && now>=nextPosition && !drag && !pop.IsVisible) {
                bool onHome=anchor!=null&&anchor.Scene!=null&&anchor.Scene.page=="home";
                locating=true;nextPosition=now+(onHome?90:115);
                var handle=target;var box=bounds;double scale=dpi;bool compact=prefs.Compact;
                var locator=composer;int epoch=geometryEpoch;
                ThreadPool.QueueUserWorkItem(delegate {
                    var a=locator.Find(handle,box,scale,compact,!layerUnavailable);
                    if(!bar.Dispatcher.HasShutdownStarted) bar.Dispatcher.BeginInvoke(new Action(delegate {
                        locating=false;
                        if(closing||epoch!=geometryEpoch||target!=handle||box.L!=bounds.L||box.T!=bounds.T||box.R!=bounds.R||box.B!=bounds.B||scale!=dpi)return;
                        anchor=a;
                        bool home=a!=null&&a.Scene!=null&&a.Scene.page=="home";
                        if(home!=onHome){
                            nextData=0;
                            timer.Interval=TimeSpan.FromMilliseconds(1);
                        }
                        if(a!=null && a.Kind=="menu" && !drag) HideAll();
                        else if(bar.IsVisible && !drag) Reposition();
                        else if(a!=null&&a.Scene!=null&&layer!=null&&!layer.OnScreen)timer.Interval=TimeSpan.FromMilliseconds(10);
                    }));
                });
            }
            if(anchor!=null && anchor.Kind=="menu" && !drag) {HideAll();return;}
            if(anchor==null&&!verify&&!held&&!pop.IsVisible&&!requested&&!(menu!=null&&menu.IsOpen)&&!layerUnavailable){
                if(!locating||layer==null||!layer.Attached)HideAll();
                timer.Interval=TimeSpan.FromMilliseconds(locating?50:190);return;
            }
            if(now>=nextTheme) {
                bool mode=Views.PreferDark(prefs.Theme);
                if(mode!=views.Dark) { views.Palette(mode);dirty=true; }
                nextTheme=now+3500;
            }
            if(!bar.IsVisible&&(layer==null||!layer.Ready)) { nextData=0; dirty=true; }
            if(Interlocked.Exchange(ref changedRoute,0)!=0)nextData=0;
            if(now>=nextData && !busy) {
                busy=true;nextData=now+900;
                ThreadPool.QueueUserWorkItem(delegate {
                    Stats s=source.Get();
                    if(!bar.Dispatcher.HasShutdownStarted) bar.Dispatcher.BeginInvoke(new Action(delegate {
                        busy=false;
                        if(closing) return;
                        if(s.Mode!=data.Mode || s.Id!=data.Id || s.State!=data.State || s.Updated!=data.Updated || s.QuotaAt!=data.QuotaAt ||
                           s.TurnAt!=data.TurnAt || s.TurnState!=data.TurnState || s.FirstAt!=data.FirstAt || s.Model!=data.Model || s.Effort!=data.Effort ||
                           s.Primary!=null && s.Primary.Expired || s.Secondary!=null && s.Secondary.Expired) {
                            data=s;dirty=true;if(bar.IsVisible) Reposition();
                        }
                    }));
                });
            }
            if(!layerUnavailable&&anchor!=null&&anchor.Scene!=null&&!held&&!pop.IsVisible&&!(menu!=null&&menu.IsOpen)){
                try{
                    if(layer==null)layer=new CompanionLayer();
                    bool showing=layer.Present(target,bounds,dpi,anchor.Scene,data,views.Dark,requested);
                    anchor.Scene.typing=false;
                    if(showing){
                        if(bar.IsVisible)bar.Hide();
                        everVisible=true; timer.Interval=TimeSpan.FromMilliseconds(100);
                        return;
                    }
                    if(layer.Failed)throw new InvalidOperationException(layer.Failure);
                }catch(Exception ex){
                    layerUnavailable=true;
                    if(layer!=null){layer.Dispose();layer=null;}
                    try{File.WriteAllText(Path.Combine(Preferences.Folder,"layer-error.log"),DateTime.Now.ToString("s")+" "+ex.GetType().Name+" "+ex.Message);}catch{}
                }
            }else if(layer!=null)layer.Hide();
            Reposition();
            if(!bar.IsVisible) { bar.Show(); Reposition();everVisible=true; }
            if(requested) ShowPop();
            timer.Interval=TimeSpan.FromMilliseconds(115);
        }
        void Reposition() {
            if(w<=0 || dpi<=0 || closing) return;
            var pos=Layout.Position(w,h,prefs,views.PanelHeight,verify ? null : anchor==null || anchor.Kind=="menu" ? Anchor.Fallback(w) : anchor);
            if(pos.Width!=layout.Width || pos.Height!=layout.Height || pos.Above!=layout.Above || pos.PanelScale!=layout.PanelScale) dirty=true;
            layout=pos;
            if(dirty) {
                dirty=false;
                views.Draw(data,pos,prefs,pop.IsVisible);
                views.Panel.LayoutTransform=pos.PanelScale==1 ? Transform.Identity : new ScaleTransform(pos.PanelScale,pos.PanelScale);
                string msg=(data.ContextPct<0 ? data.State : "上下文 "+Format.Pct(data.ContextPct)+"　累计 "+Format.Short(data.Total))+"\n单击查看明细 · 拖动定位 · 右键设置";
                if(msg!=lastMsg) {views.Bar.ToolTip=msg;lastMsg=msg;}
            }
            Desktop.Move(barId,bounds,dpi,pos.X,pos.Y,pos.Width,pos.Height);
            Desktop.Move(popId,bounds,dpi,pos.PanelX,pos.PanelY,344*pos.PanelScale,views.PanelHeight*pos.PanelScale);
        }
    }
}
