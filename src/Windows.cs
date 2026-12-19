using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.IO;

namespace Longlong {
    internal static class Desktop {
        internal delegate bool EnumCallback(IntPtr w,IntPtr data);
        [StructLayout(LayoutKind.Sequential)] internal struct RECT { public int L,T,R,B; }
        [StructLayout(LayoutKind.Sequential)] internal struct POINT { public int X,Y; }
        [DllImport("user32.dll")] static extern bool EnumWindows(EnumCallback fn,IntPtr data);
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
        [DllImport("user32.dll")] static extern bool IsWindow(IntPtr window);
        [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr w,out RECT rect);
        [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr w,ref POINT point);
        [DllImport("user32.dll")] internal static extern bool GetWindowRect(IntPtr w,out RECT rect);
        [DllImport("user32.dll")] internal static extern uint GetDpiForWindow(IntPtr w);
        [DllImport("user32.dll")] internal static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll",CharSet=CharSet.Unicode)] internal static extern IntPtr FindWindow(string className,string caption);
        [DllImport("user32.dll")] internal static extern bool GetCursorPos(out POINT p);
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w,out uint pid);
        [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr w,StringBuilder name,int n);
        [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowLong(IntPtr w,int index);
        [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int SetWindowLong(IntPtr w,int index,int style);
        [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr w,IntPtr after,int x,int y,int cx,int cy,uint flags);
        [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd,int id,out int value,int size);

        public static uint Pid(IntPtr w) { uint id=0;if(w!=IntPtr.Zero) GetWindowThreadProcessId(w,out id);return id; }
        public static bool Exists(IntPtr w) { return w!=IntPtr.Zero && IsWindow(w); }
        public static bool Visible(IntPtr w) {
            int cloaked;
            return Exists(w) && IsWindowVisible(w) && !IsIconic(w) && (DwmGetWindowAttribute(w,14,out cloaked,4)!=0 || cloaked==0);
        }
        public static bool CodexProcess(Process proc) {
            string name=proc.ProcessName;
            if(!name.Equals("ChatGPT",StringComparison.OrdinalIgnoreCase) && !name.Equals("Codex",StringComparison.OrdinalIgnoreCase)) return false;
            var path=proc.MainModule.FileName;
            return path.IndexOf(@"\OpenAI.Codex_",StringComparison.OrdinalIgnoreCase)>=0 ||
                   path.EndsWith(@"\Codex\Codex.exe",StringComparison.OrdinalIgnoreCase) ||
                   path.EndsWith(@"\Codex\app\Codex.exe",StringComparison.OrdinalIgnoreCase);
        }
        public static IntPtr Find() {
            IntPtr target=IntPtr.Zero, fg=GetForegroundWindow();
            long best=-1;
            EnumWindows(delegate(IntPtr w,IntPtr user) {
                if(!IsWindowVisible(w)) return true;
                var cls=new StringBuilder(100);
                if(GetClassName(w,cls,100)==0 || !cls.ToString().StartsWith("Chrome_WidgetWin_",StringComparison.Ordinal)) return true;
                RECT r; if(!GetClientRect(w,out r)) return true;
                if(!IsIconic(w) && (r.R<390 || r.B<245)) return true;
                try {
                    using(var proc=Process.GetProcessById((int)Pid(w))) {
                        if(!CodexProcess(proc)) return true;
                    }
                } catch { return true; }
                long area=(long)r.R*r.B;
                if(w==fg || area>best) { target=w;best=area; }
                return w!=fg;
            },IntPtr.Zero);
            return target;
        }
        public static bool Bounds(IntPtr hwnd,out RECT r,out double dpi) {
            dpi=GetDpiForWindow(hwnd)/96.0;
            POINT p=new POINT();
            if(!GetClientRect(hwnd,out r) || !ClientToScreen(hwnd,ref p) || dpi<=0 || r.R<200 || r.B<170) return false;
            r.R+=p.X;r.B+=p.Y;r.L=p.X;r.T=p.Y;return true;
        }
        public static IntPtr Init(Window w,bool noFocus) {
            IntPtr h=new WindowInteropHelper(w).EnsureHandle();
            const int ExStyle=-20, ToolWindow=0x80, NoActivate=0x08000000;
            SetWindowLong(h,ExStyle,GetWindowLong(h,ExStyle)|ToolWindow|(noFocus?NoActivate:0));
            return h;
        }
        public static void AllowFocus(IntPtr window,bool allow){
            int style=GetWindowLong(window,-20);
            const int noActivate=0x08000000;
            SetWindowLong(window,-20,allow?style&~noActivate:style|noActivate);
        }
        [DllImport("user32.dll")] internal static extern bool SetForegroundWindow(IntPtr window);
        [DllImport("user32.dll",CharSet=CharSet.Unicode)] internal static extern bool SetProp(IntPtr window,string key,IntPtr value);
        [DllImport("user32.dll",CharSet=CharSet.Unicode)] internal static extern IntPtr GetProp(IntPtr window,string key);
        [DllImport("user32.dll",EntryPoint="GetParent")] static extern IntPtr NativeParent(IntPtr w);
        // GetParent reports WPF's hidden owner for a top-level tool window.
        internal static IntPtr GetParent(IntPtr w) {
            return (GetWindowLong(w,-16)&0x40000000)!=0?NativeParent(w):IntPtr.Zero;
        }
        [DllImport("user32.dll")] static extern IntPtr SetParent(IntPtr child,IntPtr parent);
        [DllImport("user32.dll")] static extern IntPtr GetWindowDpiAwarenessContext(IntPtr window);
        [DllImport("user32.dll")] static extern bool AreDpiAwarenessContextsEqual(IntPtr a,IntPtr b);
        [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent,IntPtr after,string cl,string caption);
        [DllImport("user32.dll")] internal static extern IntPtr SetFocus(IntPtr window);
        [DllImport("user32.dll")] internal static extern bool IsChild(IntPtr parent,IntPtr child);
        [DllImport("user32.dll")] internal static extern IntPtr GetFocus();
        internal static IntPtr FindMeter(string caption) {
            var h=FindWindow(null,caption);
            if(h!=IntPtr.Zero)return h;
            var app=Find();
            return app==IntPtr.Zero?IntPtr.Zero:FindWindowEx(app,IntPtr.Zero,null,caption);
        }
        // DirectComposition can place the renderer over ALL child windows. The child
        // can still be visible to User32 and win hit tests, yet never reach the screen.
        // Test the host before attaching and when it acquires a GPU surface later.
        // No screenshots, editor text, process arguments or host writes are needed.
        internal static bool CompositedHost(int extendedStyle,bool hasD3D) {
            const int NoRedirectionBitmap=0x00200000;
            return (extendedStyle&NoRedirectionBitmap)!=0||hasD3D;
        }
        internal static bool CompositedHost(IntPtr host) {
            if(!Exists(host))return false;
            int style=GetWindowLong(host,-20);
            return CompositedHost(style,FindWindowEx(host,IntPtr.Zero,"Intermediate D3D Window",null)!=IntPtr.Zero);
        }
        // Change only the plugin's own window. The host is never subclassed or restyled.
        internal static bool SetContainer(IntPtr child,IntPtr host){
            const int style=-16,childFlag=0x40000000,popupFlag=unchecked((int)0x80000000);
            if(child==IntPtr.Zero||Pid(child)!=(uint)Process.GetCurrentProcess().Id||child==host)return false;
            if(GetParent(child)==host)return true;
            if(host!=IntPtr.Zero){
                if(!Exists(host)||CompositedHost(host))return false;
                try{
                    var a=GetWindowDpiAwarenessContext(child);var b=GetWindowDpiAwarenessContext(host);
                    if(a==IntPtr.Zero||b==IntPtr.Zero||!AreDpiAwarenessContextsEqual(a,b))return false;
                }catch(EntryPointNotFoundException){return false;}
            }
            int original=GetWindowLong(child,style);
            if(host!=IntPtr.Zero)SetWindowLong(child,style,(original&~popupFlag)|childFlag);
            var prior=SetParent(child,host);
            if(host==IntPtr.Zero&&prior!=IntPtr.Zero)SetWindowLong(child,style,(original&~childFlag)|popupFlag);
            if(GetParent(child)!=host){SetWindowLong(child,style,original);return false;}
            SetWindowPos(child,host==IntPtr.Zero?new IntPtr(-1):IntPtr.Zero,0,0,0,0,0x0010|0x0001|0x0002|0x0020|0x0200);
            return true;
        }
        public static void Move(IntPtr hwnd,RECT r,double dpi,double x,double y,double width,double height,bool attached=false) {
            int left=r.L+(int)Math.Round(x*dpi), top=r.T+(int)Math.Round(y*dpi);
            int w=(int)Math.Ceiling(width*dpi),h=(int)Math.Ceiling(height*dpi);
            RECT old;
            if(GetWindowRect(hwnd,out old) && old.L==left && old.T==top && old.R-old.L==w && old.B-old.T==h) return;
            if(attached){left-=r.L;top-=r.T;}
            SetWindowPos(hwnd,IntPtr.Zero,left,top,w,h,0x0010|0x0004|0x0200);
        }
        internal static void AlignChild(IntPtr child,double dpi,double x,double y){
            // User32 has already moved the child along with its parent. WPF's
            // next layered paint may still use the old screen coordinates.
            // Revalidate the frame even if GetWindowRect currently looks right.
            const uint noSize=1,noZOrder=4,noActivate=16,frameChanged=32,noOwnerOrder=512;
            SetWindowPos(child,IntPtr.Zero,(int)Math.Round(x*dpi),(int)Math.Round(y*dpi),0,0,
                noSize|noZOrder|noActivate|frameChanged|noOwnerOrder);
        }
        [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hwnd,uint command);
        internal static void FloatWithOwner(Window window,IntPtr target,bool active){
            if(window.Topmost==active)return;
            window.Topmost=active;
            if(active||!Exists(target))return;
            var handle=new WindowInteropHelper(window).Handle;
            var before=GetWindow(target,3); // GW_HWNDPREV
            if(before!=IntPtr.Zero&&before!=handle)
                SetWindowPos(handle,before,0,0,0,0,0x0010|0x0001|0x0002|0x0200);
        }
        public static string SessionKey(IntPtr w) {
            try { using(var p=Process.GetProcessById((int)Pid(w))) return p.Id.ToString()+"-"+p.StartTime.ToUniversalTime().Ticks; }
            catch { return ""; }
        }
        public static object MeterBounds(string caption) {
            IntPtr h=FindMeter(caption);
            RECT r;
            if(h==IntPtr.Zero || !GetWindowRect(h,out r)) return null;
            return new {visible=Visible(h),left=r.L,top=r.T,width=r.R-r.L,height=r.B-r.T};
        }
    }

    // Listen only for geometry events on the selected desktop window's UI thread.
    // WINEVENT_OUTOFCONTEXT delivers them to our own dispatcher. Nothing is
    // loaded into the target process.
    internal sealed class WindowMotion : IDisposable {
        internal const uint Start=0x000A,End=0x000B,Location=0x800B;
        delegate void WindowEvent(IntPtr hook,uint kind,IntPtr window,int obj,int item,uint thread,uint when);
        [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint from,uint to,IntPtr module,WindowEvent listener,uint pid,uint thread,uint flags);
        [DllImport("user32.dll")] static extern bool UnhookWinEvent(IntPtr hook);
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out uint pid);
        [StructLayout(LayoutKind.Sequential)] struct GuiState {
            internal int size,flags;
            internal IntPtr active,focus,capture,menu,moving,caret;
            internal Desktop.RECT rect;
        }
        [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread,ref GuiState state);
        readonly WindowEvent receive;
        readonly Action changed;
        readonly Action<IntPtr,double> reposition;
        readonly Stopwatch clock=Stopwatch.StartNew();
        IntPtr host,motion,location;
        uint ownerThread;
        bool moving,known;
        Desktop.RECT previous;
        double scale;
        long resumeAt,checkAfter;
        public WindowMotion(Action update,Action<IntPtr,double> align=null){changed=update;reposition=align;receive=Observe;}
        internal bool Listening {get{return motion!=IntPtr.Zero&&location!=IntPtr.Zero;}}
        public void Watch(IntPtr window){
            if(host==window)return;
            Dispose();
            if(window==IntPtr.Zero)return;
            uint pid;
            ownerThread=GetWindowThreadProcessId(window,out pid);
            if(pid==0||ownerThread==0)return;
            host=window;known=Desktop.Bounds(window,out previous,out scale);
            motion=SetWinEventHook(Start,End,IntPtr.Zero,receive,pid,ownerThread,0);
            location=SetWinEventHook(Location,Location,IntPtr.Zero,receive,pid,ownerThread,0);
        }
        internal bool Paused {
            get {
                long now=clock.ElapsedMilliseconds;
                if(moving&&now>=checkAfter) {
                    // In case the host disappeared before delivering MOVESIZEEND.
                    var state=new GuiState{size=Marshal.SizeOf(typeof(GuiState))};
                    moving=GetGUIThreadInfo(ownerThread,ref state)&&(state.flags&2)!=0&&state.moving==host;
                    checkAfter=now+650;
                }
                return moving||now<resumeAt;
            }
        }
        internal void Sample(Desktop.RECT box,double dpi) {
            bool moved=previous.L!=box.L||previous.T!=box.T;
            bool same=known&&!moved&&previous.R==box.R&&previous.B==box.B&&Math.Abs(scale-dpi)<.001;
            previous=box;scale=dpi;
            if(!known||same){known=true;return;}
            if(moved&&reposition!=null)reposition(host,dpi);
            resumeAt=clock.ElapsedMilliseconds+75;
            if(!moving)changed();
        }
        void Observe(IntPtr handle,uint kind,IntPtr window,int obj,int item,uint thread,uint time) {
            if(window!=host||host==IntPtr.Zero||item!=0||obj!=0)return;
            try{
                if(kind==Location){
                    Desktop.RECT rect;double dpi;
                    if(Desktop.Bounds(window,out rect,out dpi))Sample(rect,dpi);
                    return;
                }
                moving=kind==Start;
                checkAfter=clock.ElapsedMilliseconds+850;
                resumeAt=clock.ElapsedMilliseconds+(moving?75:40);
                changed();
            }catch(InvalidOperationException){}
        }
        public void Dispose(){
            host=IntPtr.Zero;
            if(motion!=IntPtr.Zero)UnhookWinEvent(motion);
            if(location!=IntPtr.Zero)UnhookWinEvent(location);
            motion=location=IntPtr.Zero;moving=known=false;resumeAt=0;
        }
    }
}
