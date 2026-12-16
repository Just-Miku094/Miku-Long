using System;
using System.IO;
using System.Globalization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Markup;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using System.Reflection;
using Microsoft.Win32;
using System.Text;
using Path=System.IO.Path;

namespace Longlong {
    internal sealed class Views {
        public readonly Border Bar,Panel;
        public double PanelHeight;
        public bool Dark;
        string palette;
        readonly CultureInfo inv=CultureInfo.InvariantCulture;
        readonly static string[] keys={ "Paper","Ink","Muted","Accent","Line","Track","Chip","Outline","Hover","Warn","Low" };
        readonly static string[] light={ "#F5F9FA","#1C3035","#54686E","#00786B","#D2DEDF","#D0DCDD","#E4F5F2","#478F86","#D5EDEA","#A05900","#BF383D" };
        readonly static string[] dark={ "#1B272B","#EAF5F5","#ABBDC0","#64DECA","#374A4E","#3E565A","#163C3B","#48988B","#294945","#FFC16B","#FF8D86" };
        public Views() {
            Bar=Load("Bar.xaml"); Panel=Load("Panel.xaml");
            Palette(false);
            Panel.Measure(new Size(344,Double.PositiveInfinity)); PanelHeight=Math.Ceiling(Panel.DesiredSize.Height);
        }
        static Border Load(string name) {
            using(var s=Assembly.GetExecutingAssembly().GetManifestResourceStream(name)) {
                return (Border)XamlReader.Load(s);
            }
        }
        public static bool PreferDark(string theme) {
            if(theme=="dark") return true;
            if(theme=="light") return false;
            try { return Convert.ToInt32(Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize","AppsUseLightTheme",1))==0; }
            catch { return false; }
        }
        public void Palette(bool useDark) {
            string n=useDark ? "dark":"light";
            if(n==palette) return;
            Dark=useDark; palette=n;
            var values=Dark ? dark : light;
            for(int i=0;i<keys.Length;i++) {
                var brush=new SolidColorBrush((Color)ColorConverter.ConvertFromString(values[i]));
                brush.Freeze(); Bar.Resources[keys[i]]=brush; Panel.Resources[keys[i]]=brush;
            }
        }
        public Button Action(string name) { return (Button)Panel.FindName(name); }
        T B<T>(string name) where T:FrameworkElement { return (T)Bar.FindName(name); }
        TextBlock P(string key) { return (TextBlock)Panel.FindName(key); }
        Brush ColorFor(string key) { return (Brush)Bar.Resources[key]; }
        Brush QuotaColor(Quota q,bool chip) {
            return ColorFor(q==null || q.Expired ? "Muted" : q.Remaining<=10 ? "Low" : q.Remaining<=20 ? "Warn" : chip ? "Ink" : "Accent");
        }
        void Visible(string group,bool show) { B<FrameworkElement>(group).Visibility=show ? Visibility.Visible : Visibility.Collapsed; }
        static Geometry Arc(double pct) {
            if(pct<=0) return Geometry.Empty;
            if(pct>=100) return new EllipseGeometry(new Point(8,8),7,7);
            var a=pct*Math.PI/50;
            var fig=new PathFigure { StartPoint=new Point(8,1),IsClosed=false,IsFilled=false };
            fig.Segments.Add(new ArcSegment(new Point(8+7*Math.Sin(a),8-7*Math.Cos(a)),new Size(7,7),0,pct>50,SweepDirection.Clockwise,true));
            var geom=new PathGeometry(new PathFigure[]{fig});geom.Freeze();return geom;
        }
        public void Draw(Stats s,Layout layout,Preferences p,bool open) {
            var accent=ColorFor(s.ContextPct>=95?"Low":s.ContextPct>=80?"Warn":"Accent");
            string pct=Format.Pct(s.ContextPct), hits=Format.Pct(s.CachePct,true);
            double w=layout.Width;
            Bar.Width=w; Bar.Height=layout.Height;
            bool loaded=s.Updated>0, full=w>=450, small=w<341;
            Bar.SetValue(TextElement.FontSizeProperty,full ? 13.0 : small ? 12.0 : 12.35);
            var ring=B<System.Windows.Shapes.Path>("Ring"); ring.Data=Arc(s.ContextPct); ring.Stroke=accent;
            B<TextBlock>("Percent").Text=pct; B<TextBlock>("Percent").Foreground=accent;
            B<TextBlock>("Sum").Text=Format.Short(s.Total);
            B<TextBlock>("Cache").Text=hits;
            B<TextBlock>("Speed").Text=Format.Rate(s)+" t/s";
            B<TextBlock>("Waiting").Text=s.State;
            Visible("Waiting",!loaded && w>=204);
            Visible("TotalGroup",loaded && w>=145); Visible("TokenLabel",full || w>=180 && w<218);
            Visible("CacheGroup",loaded && w>=341); Visible("SpeedGroup",loaded && (w>=280 || w>=215 && w<240));
            Visible("QuotaGroup",loaded && w>=240); Visible("LeftLabel",full);
            B<System.Windows.Shapes.Path>("Arrow").Data=Geometry.Parse(layout.Above!=open ? "M0,4 L4,0 L8,4" : "M0,0 L4,4 L8,0");
            P("ContextPct").Text=pct; P("ContextPct").Foreground=accent;
            P("ContextValue").Text=Format.Number(s.Context)+" / "+Format.Number(s.Window);
            P("ContextValue").ToolTip=P("ContextValue").Text;
            var fill=(Border)Panel.FindName("Fill"); fill.Width=306*Layout.Clamp(s.ContextPct/100,0,1);fill.Background=accent;
            P("Remaining").Text=s.Window>0 && s.Context>=0 ? "剩余约 "+Format.Number(Math.Max(0,s.Window-s.Context))+" tokens" : loaded ? "暂未记录上下文容量" : s.State;
            P("Rate").Text=s.Speed>0 ? Format.Rate(s)+" tokens/s" : "—";
            P("Duration").Text=s.Speed>0 ? Format.Number(s.SpeedTokens)+" 个输出 Token  ·  "+(s.SpeedMs/1000.0).ToString("0.00",inv)+" 秒  ·  "+(s.SpeedIncludesReasoning?"含推理":"不含推理")+"  ·  估算" : "等待有计时信息的输出记录";
            P("Total").Text=Format.Number(s.Total);
            P("Input").Text=Format.Number(s.Input); P("Cached").Text=Format.Number(s.Cached);
            P("Output").Text=Format.Number(s.Output); P("Reasoning").Text=Format.Number(s.Reasoning);
            P("Hit").Text="缓存命中  "+hits;
            P("QuotaNote").Text=s.QuotaAt>0 ? "按本会话最近一次记录" : "本会话暂无额度记录";
            P("QuotaNote").ToolTip="记录时间  "+Format.Time(s.QuotaAt);
            P("Updated").Text=s.Updated>0 ? DateTimeOffset.FromUnixTimeMilliseconds(s.Updated).ToLocalTime().ToString("HH:mm:ss",inv) : "";
            P("Updated").ToolTip="用量记录时间  "+Format.Time(s.Updated)+(s.Id.Length>=8 ? "\n会话尾号  "+s.Id.Substring(s.Id.Length-8) : "");
            for(int i=1;i<=2;i++) {
                var q=i==1 ? s.Primary : s.Secondary;
                string label=i==1?"Primary":"Secondary";
                string title=q==null ? (i==1 ? "5 小时":"每周") : q.Label(false);
                P(label+"Label").Text=title; P(label+"Time").Text=Format.When(q);
                P(label).Text=Format.QuotaPct(q); P(label).Foreground=QuotaColor(q,false);
                B<TextBlock>("Short"+i).Text=q==null ? (i==1?"5h":"周") : q.Label(true);
                B<TextBlock>("Q"+i).Text=Format.QuotaPct(q); B<TextBlock>("Q"+i).Foreground=QuotaColor(q,true);
            }
            P("DockLabel").Text=p.Top ? "嵌入输入框" : "移到会话顶栏";
        }
        static void Fit(FrameworkElement el,double width,double height) {
            el.Measure(new Size(width,height));el.Arrange(new Rect(0,0,width,height));el.UpdateLayout();
        }
        static void Save(Visual el,int width,int height,string path,double scale) {
            var surface=new RenderTargetBitmap((int)Math.Ceiling(width*scale),(int)Math.Ceiling(height*scale),96*scale,96*scale,PixelFormats.Pbgra32);
            surface.Render(el);
            var enc=new PngBitmapEncoder(); enc.Frames.Add(BitmapFrame.Create(surface));
            using(var stream=File.Create(path)) enc.Save(stream);
        }
        public void RenderPreview(Stats s,string path,bool dark,double width,bool top) {
            Palette(dark);
            var prefs=new Preferences{Top=top};
            var layout=Layout.Position(width,980,prefs,PanelHeight,top ? null : Anchor.Inside(0,860,Math.Min(712,width-80),40,0,false));
            Draw(s,layout,prefs,true);
            double canvasW=Math.Max(layout.Width,344)+32, canvasH=PanelHeight+layout.Height+40;
            var canvas=new Canvas{Width=canvasW,Height=canvasH,Background=new SolidColorBrush(dark?Color.FromRgb(18,24,28):Colors.White)};
            canvas.Children.Add(Panel); canvas.Children.Add(Bar);
            Canvas.SetLeft(Bar,(canvasW-layout.Width)/2); Canvas.SetTop(Bar,top?16:PanelHeight+24);
            Canvas.SetLeft(Panel,(canvasW-344)/2); Canvas.SetTop(Panel,top?24+layout.Height:16);
            Fit(canvas,canvasW,canvasH);
            Save(canvas,(int)Math.Ceiling(canvasW),(int)Math.Ceiling(canvasH),path,1.5);
            canvas.Children.Clear();
        }
    }
}
