using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace Longlong {
    // Only the explicitly bound desktop shortcut uses this entry point. Neither
    // MCP initialization nor a normal --auto invocation will ever start Codex.
    internal static class DesktopEntry {
        const string Family="OpenAI.Codex_2p2nqsd0c76g0";
        const string Product="longlong-meter@longlong-local";
        [DllImport("kernel32.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
        static extern int GetPackagesByPackageFamily(string family,ref uint count,IntPtr names,ref uint length,IntPtr buffer);
        [DllImport("kernel32.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
        static extern int GetPackagePathByFullName(string package,ref uint length,StringBuilder path);
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
        [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr hwnd,int command);

        // Resolve the registered x64 main package at every launch. Never use
        // a user-supplied path or a versioned WindowsApps path from a shortcut.
        internal static string InstalledApp(){
            uint n=0,len=0;
            if(GetPackagesByPackageFamily(Family,ref n,IntPtr.Zero,ref len,IntPtr.Zero)!=122||
                n<1||n>128||len<1||len>131072)return null;
            IntPtr names=Marshal.AllocHGlobal((int)n*IntPtr.Size),buf=Marshal.AllocHGlobal((int)len*2);
            try{
                if(GetPackagesByPackageFamily(Family,ref n,names,ref len,buf)!=0)return null;
                Version best=null;string selected=null;
                for(int i=0;i<n;i++){
                    string full=Marshal.PtrToStringUni(Marshal.ReadIntPtr(names,i*IntPtr.Size));
                    var m=Regex.Match(full,@"\AOpenAI\.Codex_(\d+\.\d+\.\d+\.\d+)_x64__2p2nqsd0c76g0\z");
                    Version version;
                    if(!m.Success||!Version.TryParse(m.Groups[1].Value,out version)||best!=null&&best>=version)continue;
                    var dir=new StringBuilder(32768);uint size=(uint)dir.Capacity;
                    if(GetPackagePathByFullName(full,ref size,dir)!=0||!String.Equals(Path.GetFileName(dir.ToString()),full,StringComparison.OrdinalIgnoreCase))continue;
                    foreach(string file in new[]{"ChatGPT.exe","Codex.exe"}){
                        var candidate=Path.Combine(dir.ToString(),"app",file);
                        if(File.Exists(candidate)){selected=candidate;best=version;break;}
                    }
                }
                return selected;
            }finally{Marshal.FreeHGlobal(names);Marshal.FreeHGlobal(buf);}
        }
        internal static bool Enabled {
            get {
                try{
                    var saved=Json.Parse(File.ReadAllText(Path.Combine(Preferences.Folder,"desktop-binding.json")));
                    return saved.Str("pluginId")==Product && saved.Str("mode")=="composer" &&
                        saved.Str("appId")==Family+"!App";
                }catch{return false;}
            }
        }
        internal static bool PreferComposer(){
            return Enabled&&Json.Parse(Json.Dump(PanelOptions.Load())).Str("mount")!="follow";
        }
        static bool AlreadyOpen(string path){
            if(Desktop.Find()!=IntPtr.Zero)return true;
            if(path==null)return false;
            using(var self=Process.GetCurrentProcess()){
                bool found=false;
                foreach(var proc in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(path))){
                    using(proc)try{
                        if(proc.SessionId==self.SessionId&&String.Equals(proc.MainModule.FileName,path,StringComparison.OrdinalIgnoreCase))found=true;
                    }catch{}
                }
                return found;
            }
        }
        static int FreeLocalPort(){
            using(var s=new Socket(AddressFamily.InterNetwork,SocketType.Stream,ProtocolType.Tcp)){
                s.ExclusiveAddressUse=true;
                s.Bind(new IPEndPoint(IPAddress.Loopback,0));
                return ((IPEndPoint)s.LocalEndPoint).Port;
            }
        }
        internal static string Arguments(bool enabled,bool running){
            if(!enabled||running)return "";
            return "--remote-debugging-address=127.0.0.1 --remote-debugging-port="+FreeLocalPort().ToString(System.Globalization.CultureInfo.InvariantCulture);
        }
        internal static object Check(){
            var path=InstalledApp();bool up=AlreadyOpen(path);
            return new {available=path!=null,enabled=Enabled,preferred=PreferComposer(),running=up,localOnly=Arguments(true,false).StartsWith("--remote-debugging-address=127.0.0.1 "),
                existingAddsFlags=Arguments(true,true)!="",ordinaryAddsFlags=Arguments(false,false)!=""};
        }
        // Explorer may not inherit a CODEX_HOME set only for a terminal. Resolve
        // the root from this installation's own versioned cache in that case.
        internal static void SelectHome(){
            var folder=new DirectoryInfo(AppDomain.CurrentDomain.BaseDirectory);
            if(!Regex.IsMatch(folder.Name,@"\A\d+\.\d+\.\d+\z"))return;
            foreach(var part in new[]{"longlong-meter","longlong-local","cache","plugins"}){
                folder=folder.Parent;
                if(folder==null||!String.Equals(folder.Name,part,StringComparison.OrdinalIgnoreCase))return;
            }
            if(folder.Parent==null)return;
            var root=folder.Parent.FullName;
            if(File.Exists(Path.Combine(root,"plugins","marketplaces","longlong-local","longlong-meter.install.json")))
                Environment.SetEnvironmentVariable("CODEX_HOME",root,EnvironmentVariableTarget.Process);
        }
        static void OpenDefault(){
            var explorer=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe");
            using(Process.Start(new ProcessStartInfo(explorer,@"shell:AppsFolder\"+Family+"!App"){UseShellExecute=false})){}
        }
        internal static void Open(){
            using(var gate=new Mutex(false,@"Local\Longlong.CodexMeter.Desktop")){
                try{if(!gate.WaitOne(0))return;}catch(AbandonedMutexException){}
                try{
                    var w=Desktop.Find();
                    if(w!=IntPtr.Zero){
                        if(IsIconic(w))ShowWindowAsync(w,9);
                        if(Desktop.GetForegroundWindow()!=w)Desktop.SetForegroundWindow(w);
                        return;
                    }
                    string path=InstalledApp();
                    if(path==null||!Enabled){OpenDefault();return;}
                    bool running=AlreadyOpen(path);
                    var info=new ProcessStartInfo(path,Arguments(PreferComposer(),running)){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(path)};
                    using(var launched=Process.Start(info)){
                        // Serialize a double click during a cold start. Do not wait on
                        // the lifetime of the app, and do not stop an existing client.
                        if(!running)for(int i=0;i<60&&Desktop.Find()==IntPtr.Zero&&!launched.HasExited;i++)Thread.Sleep(100);
                    }
                }catch{OpenDefault();}
                finally{gate.ReleaseMutex();}
            }
        }
    }
}
