using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Media;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Obj=System.Collections.Generic.Dictionary<string,object>;

namespace Longlong {
    // A separate, transparent WPF surface, bound to only the visible Codex
    // conversation. It contains a blank local document and the bundled UI.
    internal sealed partial class CompanionLayer : IDisposable {
        const string Caption="Miku-Long · 会话桌宠";
        const string Api="globalThis.__longlongCodexPrism_2";
        const string Shell="<!doctype html><html lang='zh-CN'><meta charset='utf-8'>"+
            "<meta http-equiv='Content-Security-Policy' content=\"default-src 'none'; style-src 'unsafe-inline'; img-src blob: data:; media-src blob:; font-src blob:; base-uri 'none'; form-action 'none'\">"+
            "<style>html,body{position:relative;width:100%;height:100%;margin:0;background:transparent;overflow:hidden;pointer-events:none}</style><body></body></html>";
        readonly Window window;
        readonly WebView2CompositionControl browser;
        readonly HashSet<string> allowed=new HashSet<string>(StringComparer.Ordinal);
        readonly IntPtr hwnd;
        readonly bool test;
        readonly string profile;
        IntPtr owner;
        bool disposed,loading,loaded,starting,open,show,pendingClose,active;
        double lastZoom=-1;
        string lastBox,previousUsage;
        DateTime pulse,deadline;
        SceneBox scene;
        bool dark;
        bool attached,preferNative=true;
        IntPtr priorFocus;
        internal bool Lost {get;private set;}
        IntPtr rejected,checkedOwner,blockedOwner;
        DateTime nextSurfaceCheck;
        bool safetyFallback;
        internal bool SafetyFallback{get{return safetyFallback;}}
        internal bool AutoMode{get{return preferNative;}}
        internal bool Attached{get{return attached;}}
        Stats data;
        readonly LocalTotals totals=new LocalTotals(Source.Home);
        Obj overviewRequest,journalRequest;
        readonly JournalPort journal=new JournalPort();
        object lastOverview;
        internal bool Exit {get;private set;}
        internal bool Failed {get;private set;}
        internal string Failure {get;private set;}
        internal bool Open {get{return open;}}
        internal bool OnScreen {get{return !disposed&&window.IsVisible;}}
        internal bool Ready {get{return loaded&&!disposed&&!Failed;}}
        internal bool Owns(IntPtr handle){return handle==hwnd;}
        internal static object Status(){
            IntPtr h=Desktop.FindMeter(Caption);
            if(h==IntPtr.Zero)return null;
            bool child=Desktop.GetParent(h)!=IntPtr.Zero;
            return new {bounds=Desktop.MeterBounds(Caption),mode=child?"native":"follow",fallback=Get(h,"Fallback")==1?"composition":Get(h,"Fallback")==2?"attach":null,attached=child,ready=Get(h,"Ready")==1,open=Get(h,"Open")==1,
                count=Get(h,"Count"),loaded=Get(h,"Loaded"),left=Get(h,"X"),top=Get(h,"Y"),width=Get(h,"Width"),
                height=Get(h,"Height"),floor=Get(h,"Floor"),inline=Get(h,"Inline")==1,
                frequency=Get(h,"Frequency"),pets=Get(h,"Pets")==1,carrying=Get(h,"Carry")==1,falling=Get(h,"Falling")};
        }
        static int Get(IntPtr h,string name){return Desktop.GetProp(h,"Longlong."+name).ToInt32();}
        void Mark(string name,int value){
            if(!disposed&&Get(hwnd,name)!=value)Desktop.SetProp(hwnd,"Longlong."+name,new IntPtr(value));
        }
        internal CompanionLayer(bool diagnostic=false){
            test=diagnostic;
            profile=diagnostic?Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"test-view"):
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"LonglongMeter","WebView");
            foreach(string file in Assembly.GetExecutingAssembly().GetManifestResourceNames())
                if(file.EndsWith(".webp",StringComparison.Ordinal))allowed.Add(Path.GetFileNameWithoutExtension(file));
            browser=new WebView2CompositionControl{DefaultBackgroundColor=System.Drawing.Color.FromArgb(0,0,0,0),AllowExternalDrop=false,Focusable=false};
            window=new Window{Title=test?Caption+" · 测试":Caption,Width=360,Height=184,Left=-25000,Top=-25000,
                ShowInTaskbar=false,ShowActivated=false,WindowStartupLocation=WindowStartupLocation.Manual,ResizeMode=ResizeMode.NoResize,
                AllowsTransparency=true,WindowStyle=WindowStyle.None,Background=Brushes.Transparent,Topmost=!test,Content=browser,
                UseLayoutRounding=true,SnapsToDevicePixels=true};
            hwnd=Desktop.Init(window,true);
            HwndSource.FromHwnd(hwnd).AddHook(FocusChanged);
            window.Deactivated+=delegate {
                window.Dispatcher.BeginInvoke(new Action(delegate{
                    if(!test&&!disposed&&open&&!attached&&Desktop.GetForegroundWindow()==owner)Send(new {command="close"});
                }));
            };
            window.Closed+=delegate {if(!disposed)Lost=true;};
            window.Closing+=delegate(object _,System.ComponentModel.CancelEventArgs e){
                if(!disposed){e.Cancel=true;Exit=true;}
            };
            window.Show();
        }
        IntPtr FocusChanged(IntPtr handle,int msg,IntPtr next,IntPtr arg,ref bool handled){
            if(msg==0x0008&&attached&&open&&!disposed&&next!=hwnd&&!Desktop.IsChild(hwnd,next)){
                window.Dispatcher.BeginInvoke(new Action(delegate{
                    if(!disposed&&!Lost&&open&&attached&&Desktop.GetForegroundWindow()==owner){
                        var focus=Desktop.GetFocus();
                        if(focus!=hwnd&&!Desktop.IsChild(hwnd,focus))Send(new {command="close"});
                    }
                }));
            }
            return IntPtr.Zero;
        }
        void Fail(string reason){
            if(disposed)return;
            Failure=reason; Failed=true;loaded=false;Hide();
        }
        async void Boot(){
            starting=true;deadline=DateTime.UtcNow.AddSeconds(18);
            try{
                var env=await CoreWebView2Environment.CreateAsync(null,profile,null);
                if(disposed||Failed)return;
                await browser.EnsureCoreWebView2Async(env);
                if(disposed||Failed)return;
                CoreWebView2 core=browser.CoreWebView2;
                var settings=core.Settings;
                settings.AreDevToolsEnabled=false;settings.AreDefaultContextMenusEnabled=false;
                settings.AreDefaultScriptDialogsEnabled=false;settings.IsStatusBarEnabled=false;
                settings.AreBrowserAcceleratorKeysEnabled=false;settings.IsZoomControlEnabled=false;
                settings.IsGeneralAutofillEnabled=false;settings.IsPasswordAutosaveEnabled=false;
                settings.IsBuiltInErrorPageEnabled=false;settings.IsPinchZoomEnabled=false;
                settings.AreHostObjectsAllowed=false;settings.IsWebMessageEnabled=true;
                core.PermissionRequested+=delegate(object _,CoreWebView2PermissionRequestedEventArgs e){e.State=CoreWebView2PermissionState.Deny;};
                core.NewWindowRequested+=delegate(object _,CoreWebView2NewWindowRequestedEventArgs e){e.Handled=true;};
                core.DownloadStarting+=delegate(object _,CoreWebView2DownloadStartingEventArgs e){e.Cancel=true;};
                string soleDocument="data:text/html;charset=utf-8;base64,"+Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(Shell));
                bool initial=true;
                core.NavigationStarting+=delegate(object _,CoreWebView2NavigationStartingEventArgs e){
                    e.Cancel=!initial||(e.Uri!=soleDocument&&e.Uri!="about:blank");
                    initial=false;
                };
                core.ProcessFailed+=delegate {Fail("WebView process stopped");};
                core.WebMessageReceived+=Message;
                core.NavigationCompleted+=Mounted;
                core.NavigateToString(Shell);
            }catch(Exception ex){Fail("Initialize "+ex.GetType().Name+" "+ex.Message);}
        }
        static string Asset(string key){return LocalPage.Asset(key).Trim();}
        string SceneJson(){
            var box=Json.Parse(Json.Dump(scene));box["dark"]=dark;box["typing"]=false;
            box["attached"]=attached;box["fallback"]=safetyFallback;
            return Json.Dump(box);
        }
        async void Mounted(object sender,CoreWebView2NavigationCompletedEventArgs e){
            if(disposed||Failed||loading||loaded)return;
            loading=true;
            try {
                if(!e.IsSuccess||browser.CoreWebView2.Source!="about:blank"){Fail("Local document unavailable "+e.WebErrorStatus+(test?" "+browser.CoreWebView2.Source:""));return;}
                var css=Asset("Prism.css")+"\n"+Asset("Instrument.css")+"\n"+Asset("Companions.css")+"\n"+Asset("Center.css")+"\n"+Asset("Overview.css")+"\n"+Asset("Journal.css")+"\n"+Asset("Glass.css")+"\n"+Asset("Studio.css");
                string initial=Json.Dump(test?PanelOptions.Safe(null):PanelOptions.Load());
                preferNative=Json.Parse(initial).Str("mount")!="follow";
                var source=Asset("Prism.js")+"("+Json.Dump(css)+","+initial+","+
                    Json.Dump(data.DisplayData())+","+(test?"true":"false")+","+Asset("Companions.js")+","+Asset("catalog.json")+
                    ","+LocalPage.ArtOptions()+","+Asset("Motion.js")+","+Asset("Actions.js")+","+Asset("frames.json")+","+Asset("Center.js")+","+Asset("Overview.js")+","+Asset("Journal.js")+","+Asset("JournalWriter.js")+","+Asset("ModelPlot.js")+","+Asset("lines.json")+","+Asset("Layer.js")+"("+SceneJson()+"),"+LocalPage.Studio()+")";
                var result=await browser.CoreWebView2.ExecuteScriptAsync("(function(){try{return ("+source+")}catch(e){return {error:String(e),trace:e.stack}}})()");
                if(disposed||Failed)return;
                var status=Json.Parse(result);
                if(status==null||status.Str("error")!=null||Object.Equals(status.Value("active"),false)){Fail("Scene "+status.Str("error")+" "+status.Str("trace"));return;}
                overviewRequest=status.Map("overview")??status.Map("preload");
                loaded=true;loading=false;
                Mark("Ready",1);
                Send(new {scene=Json.Parse(SceneJson()),usage=data.DisplayData()});
                pulse=DateTime.MinValue;
            }catch(Exception ex){Fail("Mount "+ex.GetType().Name+" "+ex.Message);}
        }
        void Send(object value){
            if(disposed||Failed||!loaded)return;
            try{browser.CoreWebView2.PostWebMessageAsJson(Json.Dump(value));}catch(Exception ex){Fail("Send "+ex.GetType().Name);}
        }
        void Message(object sender,CoreWebView2WebMessageReceivedEventArgs args){
            if(disposed||Failed||args.Source!="about:blank")return;
            try{
                string raw=args.WebMessageAsJson;
                if(raw==null||raw.Length>16384)return;
                var message=Json.Parse(raw);if(message==null)return;
                var key=message.Str("picture");
                if(key!=null){
                    if(!allowed.Contains(key))return;
                    var images=new Dictionary<string,string>();
                    images[key]=LocalPage.Still(key);
                    // Initial image requests arrive while the bootstrap call is pending.
                    browser.CoreWebView2.PostWebMessageAsJson(Json.Dump(new {images=images}));
                    return;
                }
                var layout=message.Map("layout");
                if(layout!=null){
                    double z=scene.zoom;
                    Mark("X",(int)Math.Round(layout.Real("x")*z));Mark("Y",(int)Math.Round(layout.Real("y")*z));
                    Mark("Width",(int)Math.Round(layout.Real("width")*z));Mark("Height",(int)Math.Round(layout.Real("height")*z));
                    Mark("Floor",(int)Math.Round(layout.Real("base")*z));Mark("Inline",layout.Str("kind")=="inline"?1:0);
                }
                var report=message.Map("report");
                if(report!=null){
                    Mark("Count",(int)report.Number("count",0));Mark("Loaded",(int)report.Number("loaded",0));
                    Mark("Pets",Object.Equals(report.Value("pets"),true)?1:0);
                    Mark("Frequency",report.Str("frequency")=="rare"?1:report.Str("frequency")=="often"?3:2);
                    Mark("Carry",Object.Equals(report.Value("carry"),true)?1:0);Mark("Falling",(int)report.Number("falling",0));
                }
                var state=message.Map("state");if(state==null)return;
                overviewRequest=state.Map("overview")??state.Map("preload");journalRequest=state.Map("journal");
                if(overviewRequest!=null)pulse=DateTime.MinValue;
                if(state.Map("prefs")!=null){
                    bool native=state.Map("prefs").Str("mount")!="follow";
                    if(native!=preferNative){preferNative=native;rejected=IntPtr.Zero;nextSurfaceCheck=DateTime.MinValue;}
                    if(!test)PanelOptions.Save(state.Map("prefs"));
                    Send(new {saved=state.Number("revision")});
                }
                if(Object.Equals(state.Value("exit"),true))Exit=true;
                FocusPanel(Object.Equals(state.Value("open"),true));
            }catch(IOException){}catch(UnauthorizedAccessException){}
            catch(Exception ex){Fail("Message "+ex.GetType().Name+" "+ex.Message);}
        }
        void FocusPanel(bool value){
            if(value==open)return;
            open=value;Mark("Open",open?1:0);
            if(test)return;
            browser.Focusable=open;
            Desktop.AllowFocus(hwnd,open);
            if(attached){
                if(open&&active&&window.IsVisible&&Desktop.GetForegroundWindow()==owner){
                    priorFocus=Desktop.GetFocus();
                    Desktop.SetFocus(hwnd);browser.Focus();
                }else if(!open&&Desktop.GetForegroundWindow()==owner&&Desktop.GetFocus()==hwnd){
                    Desktop.SetFocus(priorFocus==owner||Desktop.IsChild(owner,priorFocus)?priorFocus:owner);
                }
                return;
            }
            if(open&&active&&window.IsVisible){
                if(Desktop.GetForegroundWindow()==owner||Desktop.GetForegroundWindow()==hwnd){window.Activate();browser.Focus();}
            }else if(Desktop.GetForegroundWindow()==hwnd&&Desktop.Visible(owner)){
                Desktop.SetForegroundWindow(owner);
            }
        }
        internal bool DockTo(IntPtr handle) {
            if(handle==rejected&&handle!=IntPtr.Zero)return false;
            if(handle==Desktop.GetParent(hwnd)&&attached==(handle!=IntPtr.Zero))return true;
            if(!Desktop.SetContainer(hwnd,handle)){
                rejected=handle;
                return false;
            }
            rejected=IntPtr.Zero;attached=handle!=IntPtr.Zero;
            lastBox=null;
            return true;
        }
        internal void ChooseSurface(IntPtr handle,bool composited){
            if(checkedOwner!=handle){checkedOwner=handle;blockedOwner=rejected=IntPtr.Zero;}
            // During a resize the D3D child can disappear briefly. Avoid switching
            // back to the covered child surface for the lifetime of this host.
            if(composited)blockedOwner=handle;
            var goal=preferNative&&blockedOwner!=handle?handle:IntPtr.Zero;
            bool previous=attached;
            if(Desktop.GetParent(hwnd)!=goal&&(goal==IntPtr.Zero||goal!=rejected)){
                if(!DockTo(goal)&&attached){
                    if(goal==IntPtr.Zero||!DockTo(IntPtr.Zero))throw new InvalidOperationException("Cannot release old desktop");
                }
            }
            safetyFallback=preferNative&&!attached;
            Mark("Fallback",!safetyFallback?0:blockedOwner==handle?1:2);
            if(previous!=attached&&open)Send(new {command="close"});
        }
        internal bool Present(IntPtr handle,Desktop.RECT box,double dpi,SceneBox position,Stats usage,bool night,bool reveal){
            if(disposed||Failed||Lost||position==null)return false;
            // Route changes must not queue behind the ordinary 800 ms usage pulse.
            if(data!=null&&(usage.Mode!=data.Mode||usage.Id!=data.Id))pulse=DateTime.MinValue;
            owner=handle;active=true;dark=night;scene=position;data=usage;
            if(reveal)show=true;
            if(!starting){Boot();return false;}
            if(!loaded){
                if(DateTime.UtcNow>deadline)Fail("Initialization timeout");
                return false;
            }
            try{
                if(handle!=IntPtr.Zero && (checkedOwner!=handle||DateTime.UtcNow>=nextSurfaceCheck||
                    !window.IsVisible||(!attached&&preferNative&&blockedOwner!=handle&&rejected!=handle))){
                    ChooseSurface(handle,Desktop.CompositedHost(handle));
                    nextSurfaceCheck=DateTime.UtcNow.AddMilliseconds(650);
                }
                if(Math.Abs(scene.zoom-lastZoom)>.002){
                    lastZoom=scene.zoom;browser.ZoomFactor=lastZoom;
                }
                double height=(box.B-box.T)/dpi-scene.top;
                double width=scene.right-scene.left;
                if(width<190||height<115){Hide();return false;}
                Desktop.Move(hwnd,box,dpi,scene.left,scene.top,width,height,attached);
                if(!window.IsVisible){window.Show();Desktop.Move(hwnd,box,dpi,scene.left,scene.top,width,height,attached);lastBox=null;}
                string stamp=SceneJson();
                if(stamp!=lastBox||show||pendingClose||scene.typing||DateTime.UtcNow>=pulse){
                    bool poll=DateTime.UtcNow>=pulse;
                    string current=poll?Json.Dump(data.DisplayData()):previousUsage;
                    bool updated=poll&&current!=previousUsage;
                    object overview=test?null:totals.Poll(overviewRequest);
                    Send(new {scene=stamp==lastBox?null:Json.Parse(stamp),typed=scene.typing,
                        overview=overview==lastOverview?null:overview,journal=test?null:journal.Poll(journalRequest),
                        usage=updated?data.DisplayData():null,command=pendingClose?"close":show?"show":null,inspect=poll});
                    if(overview!=null)lastOverview=overview;
                    pendingClose=show=false;
                    if(poll){pulse=DateTime.UtcNow.AddMilliseconds(overviewRequest!=null&&overview==null?120:800);previousUsage=current;}
                    lastBox=stamp;
                }
                return !Failed;
            }catch(Exception ex){Fail("Layout "+ex.GetType().Name+" "+ex.Message);return false;}
        }
        internal void Foreground(bool focused){
            if(!test&&!disposed&&!Lost&&!attached)Desktop.FloatWithOwner(window,owner,focused);
        }
        internal void AlignWithHost(IntPtr handle,double dpi){
            if(!attached||disposed||Lost||!active||scene==null||handle!=owner||!window.IsVisible)return;
            if(handle!=IntPtr.Zero&&Desktop.GetParent(hwnd)==handle)Desktop.AlignChild(hwnd,dpi,scene.left,scene.top);
        }
        internal void Hide(){
            active=false;
            if(open){pendingClose=true;Send(new {command="close"});}
            if(!disposed&&!Lost&&window.IsVisible&&(!starting||loaded||Failed)){window.Hide();lastBox=null;}
        }
        public void Dispose(){
            if(disposed)return;
            disposed=true;
            if(attached&&Desktop.Exists(hwnd)){window.Hide();Desktop.SetContainer(hwnd,IntPtr.Zero);}
            try{browser.Dispose();}catch{}
            if(!Lost)window.Close();
        }
    }
}
