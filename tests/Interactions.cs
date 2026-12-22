using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Input;
using System.Windows.Threading;
using System.Threading;
using System.IO;
namespace Longlong {
    internal sealed partial class Meter {
        static void Assert(bool condition,string detail) {
            if(!condition) throw new InvalidOperationException(detail);
            Console.WriteLine("PASS "+detail);
        }
        static void Pump() {
            var frame=new DispatcherFrame();
            Dispatcher.CurrentDispatcher.BeginInvoke(DispatcherPriority.ApplicationIdle,new Action(delegate {frame.Continue=false;}));
            Dispatcher.PushFrame(frame);
        }
        void Test() {
            var studio=PanelOptions.StudioOptions(Json.Parse("{\"wall\":\"dusk\",\"opacity\":55,\"codeFont\":\"Cascadia Code\",\"drafts\":true,\"customAccent\":\"#123abc\",\"junk\":\"ignore\"}"));
            Assert(studio.Count==5 && studio.Str("codeFont")=="Cascadia Code" && studio.Number("opacity")==55 && studio.Str("wall")=="dusk","shared workbench preference schema");
            var rejected=PanelOptions.StudioOptions(Json.Parse("{\"wall\":\"http://invalid\",\"textFont\":\"a;body{}\",\"opacity\":150,\"customAccent\":\"url(x)\",\"text\":\"PRIVATE\",\"drafts\":5}"));
            Assert(rejected.Count==0,"no free-form code, credentials or draft values in preferences");
            Assert(Json.Parse(Json.Dump(PanelOptions.Safe(null))).Str("mount")=="native","prefer in-window mode by default");
            Assert(Json.Parse(Json.Dump(PanelOptions.Safe(null))).Number("centerWidth")==432,"default drawer width");
            Assert(Object.Equals(Json.Parse(Json.Dump(PanelOptions.Safe(null))).Value("dashboard"),true),"existing profiles default to the home overview");
            Assert(Object.Equals(Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"dashboard\":false}")))).Value("dashboard"),false),"remember a hidden home overview");
            Assert(Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"centerWidth\":560}")))).Number("centerWidth")==560,"save drawer width");
            Assert(Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"centerWidth\":9999}")))).Number("centerWidth")==432,"reject invalid drawer width");
            Assert(Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"mount\":\"follow\"}")))).Str("mount")=="follow","remember the user's fallback mode");
            var scope=Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"homeNet\":true,\"homeArchived\":false,\"homeTwin\":false}"))));
            Assert(Object.Equals(scope.Value("homeArchived"),false)&&Object.Equals(scope.Value("homeNet"),true)&&Object.Equals(scope.Value("homeTwin"),false),"home summary preferences round trip");
            var editor=Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"journalMode\":\"follow\",\"journalFollow\":\"first/m\",\"journalModel\":\"other/m\"}"))));
            Assert(editor.Str("journalMode")=="follow"&&editor.Str("journalFollow")=="first/m"&&editor.Str("journalModel")=="other/m","separate fixed and follow choices");
            var local=Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"journalMode\":\"auto\",\"journalModel\":\"http://bad\"}"))));
            Assert(local.Str("journalMode")=="local"&&local.Str("journalModel")=="","no default external route");
            Assert(Json.Parse(Json.Dump(PanelOptions.Safe(null))).Str("material")=="auto"&&
                Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"material\":\"glass\"}")))).Str("material")=="glass","glass can be selected without changing the palette");
            int sheets=0;
            var assembly=System.Reflection.Assembly.GetExecutingAssembly();
            foreach(var resource in assembly.GetManifestResourceNames()) {
                if(!resource.EndsWith(".webp",StringComparison.Ordinal))continue;
                var base64=LocalPage.Still(Path.GetFileNameWithoutExtension(resource));
                using(var file=assembly.GetManifestResourceStream(resource)){
                    if(base64.Length==0 || base64.Length>1100000 || Convert.FromBase64String(base64).Length!=file.Length)
                        throw new InvalidOperationException("Embedded asset cannot be sent to the desktop renderer "+resource);
                }
                if(resource.StartsWith("anim-",StringComparison.Ordinal))sheets++;
            }
            Assert(sheets==29,"all embedded WebP resources pass through the desktop image loader");
            foreach(var item in new[]{"rare","normal","often","unknown"}){
                var activity=Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"petFrequency\":\""+item+"\",\"petPace\":\"brisk\",\"petSocial\":false,\"petUnsteady\":false}"))));
                Assert(activity.Str("petFrequency")==(item=="unknown"?"normal":item)&&activity.Value("petPace")==null&&
                    Object.Equals(activity.Value("petSocial"),false)&&Object.Equals(activity.Value("petUnsteady"),false),"saved activity preference "+item);
            }
            var migrated=Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"petX\":658,\"petJournal\":200861}"))));
            Assert(migrated.Number("petMask")==15 && migrated.Number("petJournal")==200861 &&
                Json.Dump(migrated.Value("petX"))=="[658,-1,-1,-1]","2.2 dragon home and journal preserved");
            Assert(migrated.Str("petDrop")=="natural" && migrated.Str("petIdle")=="walk" && migrated.Str("petFrequency")=="normal" &&
                Object.Equals(migrated.Value("petSocial"),true)&&Object.Equals(migrated.Value("petUnsteady"),true)&&Object.Equals(migrated.Value("petFaces"),true),
                "upgrades default to gravity, strolls and reactions");
            var motion=Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"petIdle\":\"stay\",\"petDrop\":\"bouncy\",\"petFaces\":false}"))));
            Assert(motion.Str("petDrop")=="bouncy" && motion.Str("petIdle")=="stay" && Object.Equals(motion.Value("petFaces"),false),
                "drop, idle and facial responses persist independently");
            var quiet=Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"petIdle\":\"quiet\",\"petDrop\":\"instant\"}"))));
            Assert(quiet.Str("petDrop")=="instant" && quiet.Str("petIdle")=="quiet","instant return and quiet mode supported");
            var invalid=Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"petIdle\":\"x\",\"petDrop\":false,\"petFaces\":0}"))));
            Assert(invalid.Str("petDrop")=="natural" && invalid.Str("petIdle")=="walk" && Object.Equals(invalid.Value("petFaces"),true),
                "invalid motion options reset safely");
            var look=Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"petLook\":[9,1,11,1],\"petMode\":\"still\"}"))));
            Assert(Json.Dump(look.Value("petLook"))=="[9,1,11,1]" && Object.Equals(look.Value("petEffects"),false),"all sticker selections and motion preference preserved");
            Assert(Json.Dump(PanelOptions.Safe(Json.Parse("{\"petLook\":[10,2,12,-1]}"))).Contains("\"petLook\":[0,0,0,0]"),"bad sticker indices reset to first artwork");
            var saved=Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"petX\":[0,200,500,1000],\"petBase\":[-1,0,1,2],\"petMask\":13,\"petJournal\":16777215}"))));
            Assert(saved.Number("petMask")==13 && saved.Number("petJournal")==16777215 &&
                Json.Dump(saved.Value("petX"))=="[0,200,500,1000]" && Json.Dump(saved.Value("petBase"))=="[-1,0,1,2]","four homes, stack, lineup and all 24 badges round-trip");
            var bad=Json.Parse(Json.Dump(PanelOptions.Safe(Json.Parse("{\"petX\":[9876,true,\"abc\",-7],\"petBase\":[null,-10,999,4],\"petMask\":0,\"petJournal\":20000000}"))));
            Assert(bad.Number("petMask")==15 && bad.Number("petJournal")==0 &&
                Json.Dump(bad.Value("petX"))=="[-1,-1,-1,-1]" && Json.Dump(bad.Value("petBase"))=="[-1,-1,-1,-1]","invalid settings fall back safely");
            var host=new Window{Title="Meter Test Host",WindowStyle=WindowStyle.None,WindowStartupLocation=WindowStartupLocation.Manual,
                ShowInTaskbar=false,ShowActivated=true,Left=-16000,Top=-16000,Width=1134,Height=979,Opacity=0};
            host.Show();host.Activate();Pump();
            target=new WindowInteropHelper(host).Handle;
            Assert(Desktop.Bounds(target,out bounds,out dpi),"read test window geometry");
            w=(bounds.R-bounds.L)/dpi;h=(bounds.B-bounds.T)/dpi;
            bar.Opacity=pop.Opacity=0; bar.Topmost=pop.Topmost=false;
            prefs.Dock(false);prefs.Compact=false;
            data=new Stats {Total=8388587,Input=8360053,Cached=8236290,Output=28534,Reasoning=3458,Context=133487,Window=258400,
                Updated=1797404470000,SpeedMs=3970,SpeedTokens=286,QuotaAt=1797404470000,Primary=new Quota(86,300,4102444800),Secondary=new Quota(98,10080,4102444800)};
            Reposition();bar.Show();Pump();Reposition();
            Assert(bar.IsVisible && !pop.IsVisible && !bar.IsActive,"bar does not take focus");
            ShowPop(); Pump();
            Assert(pop.IsVisible && pop.IsActive && bar.IsVisible,"open details");
            Assert(views.Action("Dock").ActualWidth>65 && views.Action("Exit").ActualWidth>54,"footer actions are visible");
            Assert(((TextBlock)views.Panel.FindName("ContextPct")).Text=="52%","live panel bound to stats");
            // A different foreground application must not dismiss the details.
            var ownerHandle=target;
            // The invisible test window can be active within WPF without
            // receiving the system foreground while the user works elsewhere.
            foregroundWindow=delegate{return host.IsActive?ownerHandle:popId;};
            target=IntPtr.Zero;
            host.Activate();Pump();
            Assert(host.IsActive&&pop.IsVisible&&!pop.IsActive,"switching applications leaves the panel open");
            target=ownerHandle;
            pop.Activate();Pump();
            host.Activate();Pump();
            Assert(!pop.IsVisible && bar.IsVisible && host.IsActive,"outside activation collapses details and keeps bar");
            ShowPop();Pump();
            views.Action("Close").RaiseEvent(new RoutedEventArgs(Button.ClickEvent));Pump();
            Assert(!pop.IsVisible && bar.IsVisible,"close button only collapses details");
            ShowPop();Pump();
            var esc=new KeyEventArgs(Keyboard.PrimaryDevice,PresentationSource.FromVisual(pop),0,Key.Escape){RoutedEvent=Keyboard.PreviewKeyDownEvent};
            pop.RaiseEvent(esc);Pump();
            Assert(!pop.IsVisible && esc.Handled && bar.IsVisible,"Escape collapses details");
            ShowPop();Pump();
            views.Action("Dock").RaiseEvent(new RoutedEventArgs(Button.ClickEvent));Pump();
            Assert(prefs.Top && layout.Y<10 && !pop.IsVisible,"dock to top");
            ShowPop();Pump();
            views.Action("Dock").RaiseEvent(new RoutedEventArgs(Button.ClickEvent));Pump();
            Assert(!prefs.Top && layout.Y>h-70,"dock to bottom");
            ShowPop();Pump();
            views.Action("Exit").RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
            Assert(closing && !bar.IsVisible && !pop.IsVisible,"exit closes both");
        }
        [STAThread] public static int Main() {
            try {
                var app=new Application{ShutdownMode=ShutdownMode.OnExplicitShutdown};
                using(var open=new EventWaitHandle(false,EventResetMode.AutoReset))
                using(var stop=new EventWaitHandle(false,EventResetMode.AutoReset)) {
                    var meter=new Meter(open,stop,true);
                    meter.Test();
                }
                GC.KeepAlive(app);return 0;
            } catch(Exception e) { Console.WriteLine(e.ToString());return 1; }
        }
    }
}
