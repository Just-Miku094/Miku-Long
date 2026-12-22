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
    // Only the user's desktop shortcut requests activation. MCP initialization
    // and --auto never start the client.
    internal static class DesktopEntry {
        const string Family="OpenAI.Codex_2p2nqsd0c76g0";
        const string AppId=Family+"!App";
        const string Product="longlong-meter@longlong-local";
        // A direct CreateProcess on ChatGPT.exe can lose the MSIX identity.
        // Ask Windows to activate the same app as the Start menu, with the
        // existing local-only arguments only on a previously opted-in cold start.
        [ComImport,Guid("2E941141-7F97-4756-BA1D-9DECDE894A3D"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IApplicationActivationManager {
            [PreserveSig]
            int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string appId,
                [MarshalAs(UnmanagedType.LPWStr)] string arguments,uint options,out uint pid);
        }
        [DllImport("ole32.dll",ExactSpelling=true)]
        static extern int CoCreateInstance(ref Guid clsid,IntPtr outer,uint context,ref Guid iid,
            [MarshalAs(UnmanagedType.Interface)] out IApplicationActivationManager manager);
        [DllImport("kernel32.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
        static extern int GetPackageFamilyName(IntPtr process,ref uint size,StringBuilder name);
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
                        saved.Str("appId")==AppId;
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
        static IApplicationActivationManager CreateManager(){
            Guid clsid=new Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C");
            Guid iid=typeof(IApplicationActivationManager).GUID;
            const uint LocalServer=4;
            IApplicationActivationManager manager;
            Marshal.ThrowExceptionForHR(CoCreateInstance(ref clsid,IntPtr.Zero,LocalServer,ref iid,out manager));
            return manager;
        }
        static bool Activate(string appId,string arguments){
            var manager=CreateManager();
            try{
                uint pid;
                int hr=manager.ActivateApplication(appId,arguments,0,out pid);
                return hr>=0 && pid!=0;
            }finally{Marshal.ReleaseComObject(manager);}
        }
        // On failure restore the ordinary Store route without a debug port.
        // Never retry via the package's executable or a configurable alias.
        internal static bool StartBound(bool preferred,bool running,Func<string,string,bool> activate,Action ordinary){
            try{
                string arguments=Arguments(preferred,running);
                if(arguments.Length!=0 && activate(AppId,arguments))return true;
            }catch(ExternalException){}catch(InvalidCastException){}
            ordinary();
            return false;
        }
        // This probe does not activate the app or open a debugging connection.
        internal static object ActivationStatus(){
            bool marketplace;
            bool installed=SelectHome(out marketplace);
            bool ready=false;
            int error=0;
            try{
                var manager=CreateManager();
                if(manager!=null){Marshal.ReleaseComObject(manager);ready=true;}
            }catch(Exception e){error=e.HResult;}
            string identity="unknown";
            uint pid=Desktop.Pid(Desktop.Find());
            if(pid!=0)try{
                using(var p=Process.GetProcessById((int)pid)){
                    var name=new StringBuilder(256);uint len=(uint)name.Capacity;
                    int result=GetPackageFamilyName(p.Handle,ref len,name);
                    const int NoPackage=15700; // APPMODEL_ERROR_NO_PACKAGE
                    if(result==NoPackage)identity="unpackaged";
                    else if(result==0)identity=String.Equals(name.ToString(),Family,StringComparison.OrdinalIgnoreCase)?"expected":"other";
                }
            }catch(ArgumentException){}catch(InvalidOperationException){}catch(System.ComponentModel.Win32Exception){}
            bool localReady=false;
            // Validate ownership with the same checks as the meter. Do not
            // connect to the port, inspect page contents or output its number.
            if(pid!=0)try{localReady=ClientPage.Endpoint(pid)!=0;}catch(Exception){}
            return new {activationReady=ready,error=error,windowIdentity=identity,localReady=localReady,
                installed=installed,stableLauncher=installed&&marketplace,preferred=installed&&PreferComposer()};
        }
        internal static object Check(){
            var path=InstalledApp();bool up=AlreadyOpen(path);
            return new {available=path!=null,enabled=Enabled,preferred=PreferComposer(),running=up,localOnly=Arguments(true,false).StartsWith("--remote-debugging-address=127.0.0.1 "),
                existingAddsFlags=Arguments(true,true)!="",ordinaryAddsFlags=Arguments(false,false)!=""};
        }
        // Explorer does not necessarily inherit a terminal's CODEX_HOME.
        // Derive it only from our two installation layouts, never shortcut args.
        internal static string HomeFor(string directory){
            var folder=new DirectoryInfo(directory);
            bool cache=Regex.IsMatch(folder.Name,@"\A\d+\.\d+\.\d+\z");
            if(cache)folder=folder.Parent;
            var layout=cache?new[]{"longlong-meter","longlong-local","cache","plugins"}:
                new[]{"longlong-meter","plugins","longlong-local","marketplaces","plugins"};
            foreach(var part in layout){
                if(folder==null||!String.Equals(folder.Name,part,StringComparison.OrdinalIgnoreCase))return null;
                folder=folder.Parent;
            }
            if(folder==null)return null;
            var marker=Path.Combine(folder.FullName,"plugins","marketplaces","longlong-local","longlong-meter.install.json");
            try{return Json.Parse(File.ReadAllText(marker)).Str("pluginId")==Product?folder.FullName:null;}
            catch{return null;}
        }
        internal static bool SelectHome(out bool marketplace){
            var folder=new DirectoryInfo(AppDomain.CurrentDomain.BaseDirectory);
            marketplace=String.Equals(folder.Name,"longlong-meter",StringComparison.OrdinalIgnoreCase);
            string home=HomeFor(folder.FullName);
            if(home==null)return false;
            Environment.SetEnvironmentVariable("CODEX_HOME",home,EnvironmentVariableTarget.Process);
            return true;
        }
        static void OpenDefault(){
            var explorer=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe");
            using(Process.Start(new ProcessStartInfo(explorer,@"shell:AppsFolder\"+AppId){UseShellExecute=false})){}
        }
        internal static void Open(bool installed){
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
                    bool preferred=installed&&path!=null&&PreferComposer();
                    bool running=AlreadyOpen(path);
                    if(StartBound(preferred,running,Activate,OpenDefault)){
                        // Keep the mutex during window creation to absorb a second click.
                        for(int i=0;i<60&&Desktop.Find()==IntPtr.Zero;i++)Thread.Sleep(100);
                    }
                }
                finally{gate.ReleaseMutex();}
            }
        }
    }
}
