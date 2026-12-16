// Off-screen WebView2 smoke test. Only the bundled scene is rendered, and
// the host never operates any real Codex input, pointer or settings file.
using System;
using System.IO;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Longlong {
 internal sealed partial class CompanionLayer {
    static void Assert(bool ok,string label){
        if(!ok)throw new InvalidOperationException(label);
        Console.WriteLine("PASS "+label);
    }
    static string DirectoryForTests {get{return Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"..","prism");}}
    byte[] Capture(string name){
        int w=(int)Math.Round(window.ActualWidth),h=(int)Math.Round(window.ActualHeight);
        var bitmap=new RenderTargetBitmap(w,h,96,96,PixelFormats.Pbgra32);
        bitmap.Render(window);
        var encoder=new PngBitmapEncoder();encoder.Frames.Add(BitmapFrame.Create(bitmap));
        Directory.CreateDirectory(DirectoryForTests);
        using(var s=File.Create(Path.Combine(DirectoryForTests,"Layer-"+name+".png")))encoder.Save(s);
        var p=new byte[w*h*4];bitmap.CopyPixels(p,w*4,0);return p;
    }
    Task<string> Eval(string expression){return browser.CoreWebView2.ExecuteScriptAsync(expression);}
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern void NotifyWinEvent(uint kind,IntPtr handle,int obj,int item);
    async Task TestWindowMotion(Desktop.RECT rect,double dpi,SceneBox box,Stats sample){
        var dummy=new Window{WindowStyle=WindowStyle.None,ShowActivated=false,ShowInTaskbar=false,
            Width=640,Height=420,Left=-24000,Top=-24000,Title="Meter layout sample"};
        var dummyId=Desktop.Init(dummy,true);dummy.Show();
        try{
            int events=0;
            using(var tracker=new WindowMotion(delegate{events++;Hide();})){
                tracker.Watch(dummyId);
                Assert(tracker.Listening,"native move and resize subscriptions");
                NotifyWinEvent(WindowMotion.Start,hwnd,0,0);await Task.Delay(75);
                Assert(events==0&&OnScreen,"ignore other windows");
                NotifyWinEvent(WindowMotion.Start,dummyId,0,0);await Task.Delay(80);
                Assert(tracker.Paused&&!OnScreen&&events>0,"hide as the native drag starts");
                for(int i=0;i<14;i++){
                    dummy.Left+=6;dummy.Top+=3;dummy.Width+=2;await Task.Delay(12);
                    Assert(!OnScreen&&tracker.Paused,"no detached frame during drag "+i);
                }
                NotifyWinEvent(WindowMotion.End,dummyId,0,0);await Task.Delay(165);
                Assert(!tracker.Paused,"end of native drag");
                Present(IntPtr.Zero,rect,dpi,box,sample,true,false);await Task.Delay(140);
                Assert(OnScreen&&Ready&&Get(hwnd,"Loaded")==4,"same surface and pets resume");
                int previous=events;
                dummy.Left+=120;await Task.Delay(60);
                Assert(!OnScreen&&events>previous,"programmatic moves also invalidate the old bounds");
                await Task.Delay(150);
                Assert(!tracker.Paused,"standalone movement settles");
                tracker.Watch(IntPtr.Zero);
                previous=events;NotifyWinEvent(WindowMotion.Start,dummyId,0,0);await Task.Delay(60);
                Assert(events==previous&&!tracker.Listening,"unhook when the target changes");
            }
        }finally{dummy.Close();}
    }
    static int Host(){
        var app=new Application();
        var hostWin=new Window{WindowStyle=WindowStyle.None,ResizeMode=ResizeMode.NoResize,ShowActivated=false,ShowInTaskbar=false,
            Width=1000,Height=780,Left=-21000,Top=-21000,Title="Longlong docking fixture"};
        hostWin.Content=new System.Windows.Controls.TextBox{Text="sample only"};
        hostWin.Loaded+=delegate{
            Console.WriteLine(new System.Windows.Interop.WindowInteropHelper(hostWin).Handle.ToInt64());Console.Out.Flush();
            Task.Run(delegate {
                try{
                    string line;
                    while((line=Console.ReadLine())=="move"){
                        hostWin.Dispatcher.Invoke(new Action(delegate{hostWin.Left+=73;hostWin.Top+=24;}));
                        Console.WriteLine("moved");Console.Out.Flush();
                    }
                }finally{hostWin.Dispatcher.BeginInvoke(new Action(delegate{hostWin.Close();}));}
            });
        };
        return app.Run(hostWin);
    }
    async Task TestComposition(SceneBox box,Stats sample){
        Assert(!Desktop.CompositedHost(0x40100,false),"ordinary child host remains supported");
        Assert(Desktop.CompositedHost(0x240100,false)&&Desktop.CompositedHost(0,true),"detect GPU style or D3D child");
        var spec=new System.Windows.Interop.HwndSourceParameters("Meter offscreen composition test"){
            WindowStyle=unchecked((int)0x80000000),ExtendedWindowStyle=0x00200000,Width=1100,Height=840};
        spec.SetPosition(-24000,-24000);
        using(var host=new System.Windows.Interop.HwndSource(spec)){
            var parent=host.Handle;
            Desktop.RECT r;double d;
            Assert(Desktop.Bounds(parent,out r,out d)&&Desktop.CompositedHost(parent),"real no-redirection host flag");
            Assert(!DockTo(parent)&&!attached,"refuse invisible native surface");
            Present(parent,r,d,box,sample,false,false);
            await Task.Delay(390);
            Assert(SafetyFallback&&Get(hwnd,"Fallback")==1&&!Attached&&Desktop.GetParent(hwnd)==IntPtr.Zero,"automatic independent surface on composited host");
            Assert(Ready&&OnScreen&&Get(hwnd,"Loaded")==4,"all four companions remain rendered in fallback");
            ChooseSurface(parent,false);
            Assert(!Attached&&SafetyFallback,"transient GPU reset does not hide meter");
            preferNative=false;ChooseSurface(parent,true);
            Assert(!Attached&&!SafetyFallback&&Get(hwnd,"Fallback")==0,"manual follow remains distinct");
            preferNative=true;ChooseSurface(parent,true);
            Hide();
        }
    }
    async Task TestDock(SceneBox box,Stats sample){
        var options=new System.Diagnostics.ProcessStartInfo(System.Reflection.Assembly.GetExecutingAssembly().Location,"--native-test-host"){
            UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true};
        using(var proc=System.Diagnostics.Process.Start(options)){
            try{
                var parent=new IntPtr(Int64.Parse(await proc.StandardOutput.ReadLineAsync()));
                Desktop.RECT client,first,second;double dpi;
                Assert(Desktop.Bounds(parent,out client,out dpi),"separate test host available");
                Assert(DockTo(parent)&&Desktop.IsChild(parent,hwnd),"plugin is a native child of an independent host");
                box.zoom=1;box.floor=box.y=620;box.top=12;box.left=16;box.right=932;
                Present(parent,client,dpi,box,sample,false,false);
                await Task.Delay(350);
                Assert(Desktop.GetWindowRect(hwnd,out first)&&Math.Abs(first.L-client.L-16*dpi)<=1&&Math.Abs(first.T-client.T-12*dpi)<=1,"child positioned in host coordinates");
                await proc.StandardInput.WriteLineAsync("move");
                Assert(await proc.StandardOutput.ReadLineAsync()=="moved","native movement completed");
                await Task.Delay(80);
                Desktop.RECT moved;double d;
                Assert(Desktop.Bounds(parent,out moved,out d)&&Desktop.GetWindowRect(hwnd,out second)&&second.L-first.L==moved.L-client.L&&second.T-first.T==moved.T-client.T&&moved.L!=client.L,"host moves the plugin in lockstep without a timer");
                Assert(await Eval(Api+".status().companions.count")=="4","WebView survives reparenting");
                Hide();await Task.Delay(130);Present(parent,moved,d,box,sample,false,true);await Task.Delay(350);
                Assert(Ready&&OnScreen&&Open&&Desktop.GetParent(hwnd)==parent,"native panel restored in place");
                var opaque=0;
                for(int retry=0;retry<12;retry++){
                    var shot=Capture("Docked");
                    opaque=0;for(int k=3;k<shot.Length;k+=4)if(shot[k]>150)opaque++;
                    if(opaque>72000)break;
                    await Task.Delay(100);
                }
                Console.WriteLine("Native panel pixels "+opaque);
                Assert(opaque>72000,"child WebView paints new content after a move");
                Send(new {command="close"});await Task.Delay(120);
                const string settings="document.querySelector('[data-longlong-meter]').shadowRoot.querySelector('.mount button:";
                await Eval(Api+".tick(null,'settings');"+settings+"last-child').click()");await Task.Delay(180);
                Present(parent,moved,d,box,sample,false,false);await Task.Delay(170);
                Assert(!preferNative&&!attached&&Desktop.GetParent(hwnd)==IntPtr.Zero,"switch to independent mode from the settings panel");
                await Eval(Api+".tick(null,'settings');"+settings+"first-child').click()");await Task.Delay(180);
                Present(parent,moved,d,box,sample,false,false);await Task.Delay(170);
                Assert(preferNative&&attached&&Desktop.GetParent(hwnd)==parent,"reattach from settings with the same renderer");
                Assert(DockTo(IntPtr.Zero),"detach cleanly before host exits");
                Present(parent,moved,d,box,sample,false,false);await Task.Delay(200);
                Assert(Attached,"next launch uses the selected mode");
            }finally{proc.StandardInput.Close();}
            for(int tries=0;tries<36&&!proc.HasExited;tries++)await Task.Delay(80);
            if(!proc.HasExited)throw new InvalidOperationException("Dock fixture shutdown timed out");
            await Task.Delay(200);
            Assert(Lost||!Desktop.Exists(hwnd)||Desktop.GetParent(hwnd)==IntPtr.Zero,"host exit releases native surface");
        }
    }
    async Task Check(){
        var sample=new Stats {Total=8388587,Input=8360053,Cached=8236290,Output=28534,Reasoning=3458,Context=133487,Window=258400,
                        Updated=1797404470000,SpeedMs=3970,SpeedTokens=286,QuotaAt=1797404470000,Primary=new Quota(86,300,1797414420),Secondary=new Quota(98,10080,1798001220),State="示例"};
        var box=new SceneBox{x=100,y=620,w=736,h=98,floor=579,center=416,gap=365,row=696,zoom=1,left=0,top=0,right=936};
        double dpi=Desktop.GetDpiForWindow(hwnd)/96.0;
        var rect=new Desktop.RECT{L=-16000,T=-16000,R=-16000+(int)(936*dpi),B=-16000+(int)(740*dpi)};
        for(int i=0;i<170&&!Failed;i++){
            Present(IntPtr.Zero,rect,dpi,box,sample,false,false);await Task.Delay(110);
            if(Ready&&Get(hwnd,"Loaded")==4)break;
        }
        if(Failed)throw new InvalidOperationException(Failure);
        Console.WriteLine(await Eval("JSON.stringify([document.visibilityState,innerWidth,innerHeight,location.href,"+Api+"?.status().companions.members.map(h=>h.shown)])"));
        string state=Api+".status()";
        Assert(Ready&&Get(hwnd,"Loaded")==4,"all characters decoded through the self-contained desktop layer");
        Assert(Get(hwnd,"Inline")==1&&Get(hwnd,"Width")==365&&Get(hwnd,"Floor")==579,"native toolbar and workspace clearance");
        var pixels=Capture("Default");
        int width=(int)Math.Round(window.ActualWidth),height=(int)Math.Round(window.ActualHeight),clear=0,art=0,toolbar=0,blocked=0;
        for(int y=0;y<height;y++)for(int x=0;x<width;x++){
            var a=pixels[4*(y*width+x)+3];
            if(a==0){clear++;continue;}
            if(y<584)art++;
            if(y>=680&&y<713&&x>226&&x<608)toolbar++;
            if(y>584&&(y<680||y>714||x<225||x>610))blocked++;
        }
        Console.WriteLine("Background "+clear+" sprites "+art+" bar "+toolbar+" misplaced "+blocked);
        Assert(clear>width*height*.92&&art>7000&&toolbar>6000&&blocked==0,"real WPF alpha leaves editor and buttons clickable");
        await Eval(Api+".tick(null,'pets')");await Task.Delay(430);
        Assert(Open&&Get(hwnd,"Open")==1,"settings open");
        Capture("Settings");
        const string shadow="document.querySelector('[data-longlong-meter]').shadowRoot";
        await Eval(shadow+".querySelector('.petFrequency button:last-child').click()");
        await Task.Delay(180);
        Assert((await Eval(state+".companions.frequency"))=="\"often\"","activity control is functional");
        Send(new {command="close"});await Task.Delay(150);
        Assert(!Open,"outside dismissal");
        var homes=await Eval(state+".companions.members.map(m=>[m.bounds.x,m.bounds.width])");
        box.chipX=284;box.chipTop=-41.333;box.chipHeight=33.333;box.chipWidth=168;box.floor=box.y;
        Present(IntPtr.Zero,rect,dpi,box,sample,false,false);await Task.Delay(1050);
        const string rail="document.querySelector('[data-longlong-companions]').shadowRoot.querySelector('.petRail')";
        Assert(Get(hwnd,"Floor")==620,"the feet align to the composer, not the timer row");
        Assert(await Eval(state+".companions.members.every(m=>Math.abs(m.bounds.y+m.bounds.height-620)<2)")=="true","all feet meet the composer");
        Assert(homes==await Eval(state+".companions.members.map(m=>[m.bounds.x,m.bounds.width])"),"timer causes no detour, size or home changes");
        Assert(await Eval(state+".companions.members.some(m=>m.bounds.x>368&&m.bounds.x<550)")=="true","a companion can stand behind the label");
        Assert(await Eval("getComputedStyle("+rail+").clipPath!=='none'")=="true","walks pass behind the timer");
        var exposed=Capture("Timer");
        int hidden=0;
        for(int y=581;y<610;y++)for(int x=404;x<532;x++)if(exposed[4*(y*width+x)+3]>0)hidden++;
        Assert(hidden==0,"the center of the status is unobstructed");
        box.gap=42;
        Present(IntPtr.Zero,rect,dpi,box,sample,true,false);await Task.Delay(350);
        Assert(Get(hwnd,"Inline")==0&&Get(hwnd,"Floor")==620&&Get(hwnd,"Y")<15,"narrow toolbar keeps status and pets apart");
        box.chipX=box.chipTop=box.chipHeight=box.chipWidth=0;box.floor=579;
        box.gap=58;box.y-=50;box.floor-=50;
        Present(IntPtr.Zero,rect,dpi,box,sample,true,false);await Task.Delay(330);
        Assert(Get(hwnd,"Inline")==0&&Get(hwnd,"Floor")==496,"narrow toolbar gives native buttons priority");
        box.gap=326;box.zoom=1.25;box.floor=569;
        Present(IntPtr.Zero,rect,dpi,box,sample,true,false);await Task.Delay(300);
        Console.WriteLine(await Eval("[innerWidth,innerHeight,devicePixelRatio,"+state+".companions.members[0].bounds]"));
        Assert(Get(hwnd,"Inline")==1&&Get(hwnd,"Floor")==569&&Get(hwnd,"Width")<=326,"page zoom applied to the layer and gap");
        Hide();await Task.Delay(100);
        Assert(!window.IsVisible,"suspend off foreground");
        Present(IntPtr.Zero,rect,dpi,box,sample,true,false);await Task.Delay(310);
        Assert(window.IsVisible&&Ready&&Get(hwnd,"Loaded")==4,"resume without duplicate pets");
        await TestWindowMotion(rect,dpi,box,sample);
        await TestComposition(box,sample);
        await TestDock(box,sample);
    }
    [STAThread]static int Main(string[] args){
        if(args.Length==1&&args[0]=="--native-test-host")return Host();
        var app=new Application{ShutdownMode=ShutdownMode.OnExplicitShutdown};
        app.DispatcherUnhandledException+=delegate(object _,System.Windows.Threading.DispatcherUnhandledExceptionEventArgs e){Console.Error.WriteLine(e.Exception);e.Handled=true;app.Shutdown(2);};
        app.Startup+=async delegate{
            try{using(var probe=new CompanionLayer(true)){await probe.Check();}app.Shutdown(0);}
            catch(Exception e){Console.Error.WriteLine(e);app.Shutdown(1);}
        };
        return app.Run();
    }
 }
}
