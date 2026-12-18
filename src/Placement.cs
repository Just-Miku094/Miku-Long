using System;
using System.IO;

namespace Longlong {
    internal sealed class Preferences {
        public bool Top { get; set; }
        public bool Compact { get; set; }
        public bool Follow { get; set; }
        public double X { get; set; }
        public double Offset { get; set; }
        public string Theme { get; set; }
        public Preferences() { X=-1; Offset=-1; Theme="auto"; Follow=true; }
        public void Dock(bool top) { Top=top; Follow=!top; X=Offset=-1; }
        public static string Folder { get { return Path.Combine(Source.Home,"plugins","marketplaces","longlong-local"); } }
        static string FileName { get { return Path.Combine(Folder,"preferences.json"); } }
        public static Preferences Load() {
            try {
                var o=Json.Parse(File.ReadAllText(FileName));
                return new Preferences { Top=Object.Equals(o.Value("Top"),true), Compact=Object.Equals(o.Value("Compact"),true),
                    Follow=!Object.Equals(o.Value("Follow"),false), X=o.Real("X"), Offset=o.Real("Offset"), Theme=o.Str("Theme") ?? "auto" };
            } catch { return new Preferences(); }
        }
        public void Save() {
            try { Directory.CreateDirectory(Folder); File.WriteAllText(FileName,Json.Dump(this)); } catch(IOException) {} catch(UnauthorizedAccessException) {}
        }
    }

    internal struct Layout {
        public double X,Y,Width,Height,PanelX,PanelY,PanelScale;
        public bool Above;
        public static double Clamp(double x,double lo,double hi) { return Math.Max(lo,Math.Min(x,hi)); }
        public static Layout Position(double w,double h,Preferences p,double panelHeight,Anchor anchor=null) {
            // All measurements in DIPs. On the 1134-DIP desktop layout the free composer span is x=432..824.
            double inset=Math.Min(5,w/6), max=Math.Max(1,w-2*inset);
            bool manual=p.X>=0 && p.Offset>=0;
            double topWidth=Clamp(w-525,78,492);
            double bottomWidth=Clamp(w-766,78,492);
            double width=p.Top ? topWidth : bottomWidth;
            if(manual) width=Math.Max(width,Math.Min(368,w-24));
            if(p.Compact) width=Math.Min(width,85);
            width=Math.Min(max,width);
            double center=p.Top ? w*0.5+Math.Min(83,w*0.06) : w*0.5+Math.Min(61,w*0.055);
            if(w<790) center=p.Top ? w*0.5+10 : w*0.5-18;
            double height=p.Top ? 28 : 30;
            double y=p.Top ? 4 : h-38-height/2;
            if(manual) {
                center=w*p.X;
                y=p.Top ? p.Offset : h-p.Offset-height;
            }
            if(p.Follow && !p.Top && anchor!=null) {
                center=anchor.Center;
                width=Math.Min(max,p.Compact ? Math.Min(85,anchor.Width) : anchor.Width);
                height=anchor.Height; y=anchor.Y;
            }
            double panelScale=Math.Min(1,Math.Min((w-14)/344,(h-2*inset-height-13)/panelHeight));
            panelScale=Math.Max(0.1,panelScale);
            var r=new Layout{ Width=width,Height=height,X=Clamp(center-width/2,inset,w-inset-width),Y=Clamp(y,2,h-height-2),PanelScale=panelScale };
            double ph=panelHeight*panelScale, pw=344*panelScale;
            r.Above=(r.Y>=ph+12 || h-r.Y-height<ph+12 && r.Y+height/2>h/2);
            r.PanelX=Clamp(r.X+width/2-pw/2,7,w-pw-7);
            r.PanelY=Clamp(r.Above ? r.Y-ph-7 : r.Y+height+7,5,h-ph-5);
            return r;
        }
    }
    internal sealed class Anchor {
        public double Center,Width,Y,Height;
        public string Kind;
        public SceneBox Scene {get;set;}
        public static Anchor Inside(double left,double top,double width,double height,double inkEnd,bool compact) {
            double space=left+width-5-Math.Max(left+155,inkEnd+25);
            if(space<100 || height<21) return null;
            double size=Math.Min(compact?85:492,space);
            double bh=Math.Min(26,height-2);
            return new Anchor {Kind="editor",Width=size,Height=bh,Center=left+width-5-size/2,Y=top+(Math.Min(40,height)-bh)/2};
        }
        public static Anchor Gap(double left,double right,double middle) {
            if(right-left<97) return null;
            return new Anchor {Kind="controls",Center=(left+right)/2,Width=Math.Min(492,right-left-18),Y=middle-12.5,Height=25};
        }
        public static Anchor Fallback(double w) {
            return new Anchor {Kind="compact",Center=w>620?w*0.55:w/2,Width=82,Y=5,Height=25};
        }
    }
    // Geometry in DIPs and a coarse page hint. No page contents or identifiers.
    internal sealed class SceneBox {
        public string page{get;set;}
        public double x{get;set;} public double y{get;set;} public double w{get;set;} public double h{get;set;}
        public double floor{get;set;} public double center{get;set;} public double gap{get;set;} public double row{get;set;}
        public double zoom{get;set;} public double left{get;set;} public double top{get;set;} public double right{get;set;}
        public double chipX{get;set;} public double chipWidth{get;set;}
        public double chipTop{get;set;} public double chipHeight{get;set;}
        public bool typing{get;set;}
        internal SceneBox Copy(){return (SceneBox)MemberwiseClone();}
    }
}
