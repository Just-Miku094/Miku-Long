using System;
using System.IO;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Automation.Peers;
using System.Windows.Threading;
using System.Windows.Media;
using System.Windows.Interop;
using Longlong;

public sealed class ComposerCheck {
    sealed class FakeEditor: TextBox {
        protected override AutomationPeer OnCreateAutomationPeer(){ return new FakePeer(this); }
        class FakePeer:TextBoxAutomationPeer {
            public FakePeer(TextBox parent) : base(parent) {}
            protected override string GetClassNameCore(){return "ProseMirror ProseMirror-focused";}
        }
    }
    static Window host;
    static FakeEditor edit;
    static int fail;
    static readonly DispatcherFrame loop=new DispatcherFrame();
    static void Assert(bool valid,string name) {
        Console.WriteLine((valid?"PASS ":"FAIL ")+name);
        if(!valid) fail++;
    }
    static void SetDraft(string draft,double height) {
        host.Dispatcher.Invoke(new Action(delegate {
            edit.Height=height; Canvas.SetTop(edit,640-height); edit.Text=draft;edit.UpdateLayout();
        }));
        Thread.Sleep(130);
    }
    static void Run(IntPtr hwnd) {
        try {
            var c=new Composer();
            Desktop.RECT r; double dpi;
            if(!Desktop.Bounds(hwnd,out r,out dpi)) throw new Exception("No window");
            var native=new Rect(616,905.333,736,98);
            Assert(Composer.PageKind("relative home-composer-anchor homeFooter-demo")=="home","native home anchor");
            Assert(Composer.PageKind("flex sm:home-composer-centered")=="home","centered native composer");
            Assert(Composer.PageKind("group/home-composer-layout flex")=="home"&&Composer.PageKind("group/work-home-content flex")=="home","desktop welcome layouts");
            Assert(Composer.PageKind("default thread-scroll-container overscroll-y-contain")=="thread","existing thread marker");
            Assert(Composer.PageKind("homework project-home") == null&&Composer.PageKind(null)==null,"unmarked pane cannot imply home");
            Assert(Composer.IsStatusChip(native,new Rect(900,864,168,33.333),1),"detect centered progress chip at 150 percent system scale");
            Assert(!Composer.IsStatusChip(native,new Rect(616,864,736,41),1),"wide workspace tab remains a solid edge");
            Assert(!Composer.IsStatusChip(native,new Rect(616,905,120,22),1),"ignore controls inside the composer");
            Assert(Composer.IsStatusChip(new Rect(100,650,460,140),new Rect(228,598,204,42),1.25),"zoomed progress chip");
            SetDraft("",40);
            Anchor a=c.Find(hwnd,r,dpi,false);
            Assert(a!=null && a.Kind=="editor" && Math.Abs(a.Width-492)<1,"empty draft");
            SetDraft(new String('A',32),40);
            a=c.Find(hwnd,r,dpi,false);
            Assert(a!=null && a.Kind=="editor" && a.Width<470 && a.Width>110,"typing reduces bar width");
            SetDraft(new String('W',95),112);
            a=c.Find(hwnd,r,dpi,false);
            Assert(a!=null && a.Kind=="controls" && a.Center-a.Width/2>296 && a.Center+a.Width/2<675,"wrapped input avoids both sets of buttons");
            SetDraft("first line\nsecond line\nthird line",95);
            a=c.Find(hwnd,r,dpi,false);
            Assert(a!=null && a.Kind=="editor" && a.Y>=544 && a.Y+a.Height<=587,"multi-line edit moved up");
            SetDraft("a",40);
            a=c.Find(hwnd,r,dpi,true);
            Assert(a!=null && a.Kind=="editor" && a.Width==85,"compact mode");
            SetDraft("",40);
            a=c.Find(hwnd,r,dpi,false);
            Assert(a!=null && a.Kind=="editor" && a.Width==492,"empty again restores full width");
        } catch(Exception ex){Console.WriteLine(ex.ToString());fail++;}
        finally {host.Dispatcher.BeginInvoke(new Action(delegate {loop.Continue=false;}));}
    }
    static void Put(Canvas canvas,FrameworkElement child,double x,double y,double w,double h) {
        Canvas.SetLeft(child,x); Canvas.SetTop(child,y); child.Width=w; child.Height=h;
        canvas.Children.Add(child);
    }
    [STAThread]public static int Main() {
        var app=new Application{ShutdownMode=ShutdownMode.OnExplicitShutdown};
        var layout=new Canvas{Width=1080,Height=700};
        edit=new FakeEditor{FontFamily=new FontFamily("Segoe UI"),FontSize=16,TextWrapping=TextWrapping.Wrap,AcceptsReturn=true};
        Put(layout,edit,204,600,712,40);
        Put(layout,new Button{Content="Add"},200,648,28,28);
        Put(layout,new Button{Content="Permissions"},228,648,68,28);
        Put(layout,new Button{Content="Model"},675,648,173,28);
        Put(layout,new Button{Content="Voice"},856,648,28,28);
        Put(layout,new Button{Content="Send"},892,648,28,28);
        host=new Window{Title="Meter layout checks",ShowActivated=false,ShowInTaskbar=false,WindowStyle=WindowStyle.None,ResizeMode=ResizeMode.NoResize,
            Width=1080,Height=700,Content=layout,Opacity=0,Left=5,Top=5,WindowStartupLocation=WindowStartupLocation.Manual};
        host.Show();host.UpdateLayout(); var h=new WindowInteropHelper(host).Handle;
        ThreadPool.QueueUserWorkItem(delegate {Run(h);});
        Dispatcher.PushFrame(loop);
        host.Close();app.Shutdown();return fail==0?0:1;
    }
}
