using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Net;
using System.Net.WebSockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using Obj=System.Collections.Generic.Dictionary<string,object>;

namespace Longlong {
    // A client for a user-enabled local Codex window. No server, navigation,
    // arbitrary script input, access to draft text or general browser targets.
    internal sealed class ClientPage : IDisposable {
        [DllImport("iphlpapi.dll",SetLastError=true)]
        static extern uint GetExtendedTcpTable(IntPtr table,ref int size,bool order,int family,int type,int reserved);
        static bool OwnsLoopbackListener(uint owner,int port) {
            int length=0;
            GetExtendedTcpTable(IntPtr.Zero,ref length,false,2,3,0);
            if(length<4 || length>16777216) return false;
            IntPtr mem=Marshal.AllocHGlobal(length);
            try {
                if(GetExtendedTcpTable(mem,ref length,false,2,3,0)!=0)return false;
                int count=Marshal.ReadInt32(mem);
                if(count<0 || count>(length-4)/24)return false;
                bool match=false;
                for(int i=0;i<count;i++) {
                    int start=4+i*24;
                    int p=Marshal.ReadByte(mem,start+8)*256+Marshal.ReadByte(mem,start+9);
                    if(p!=port)continue;
                    if(match||Marshal.ReadInt32(mem,start+4)!=0x0100007f || (uint)Marshal.ReadInt32(mem,start+20)!=owner)return false;
                    match=true;
                }
                return match;
            } finally {Marshal.FreeHGlobal(mem);}
        }
        internal static bool IsApp(string str) {
            if(String.IsNullOrEmpty(str))return false;
            return Regex.IsMatch(str,@"\Aapp://-/index\.html(?:[?#].*)?\z",RegexOptions.CultureInvariant);
        }
        internal static int Endpoint(uint pid) {
            if(pid==0)return 0;
            using(var proc=Process.GetProcessById((int)pid)) {
                if(!Desktop.CodexProcess(proc))return 0;
                using(var self=Process.GetCurrentProcess())if(proc.SessionId!=self.SessionId)return 0;
                string path=proc.MainModule.FileName;
                if(!String.Equals(path,DesktopEntry.InstalledApp(),StringComparison.OrdinalIgnoreCase))return 0;
                string args=null;
                using(var query=new ManagementObjectSearcher("SELECT CommandLine FROM Win32_Process WHERE ProcessId="+pid.ToString()))
                using(var rows=query.Get()) {
                    foreach(ManagementObject row in rows) {using(row) {args=row["CommandLine"] as string;} break;}
                }
                if(String.IsNullOrEmpty(args)||args.Contains("--remote-allow-origins")||
                    Regex.Matches(args,@"(?:^|\s)--remote-debugging-port=").Count!=1||
                    Regex.Matches(args,@"(?:^|\s)--remote-debugging-address=").Count!=1||!Regex.IsMatch(args,@"(?:^|\s)--remote-debugging-address=127\.0\.0\.1(?:\s|$)"))return 0;
                var token=Regex.Match(args,@"(?:^|\s)--remote-debugging-port=(\d{1,5})(?:\s|$)");
                int port;
                if(!token.Success || !Int32.TryParse(token.Groups[1].Value,out port) || port<1024 || port>65535)return 0;
                return OwnsLoopbackListener(pid,port) ? port : 0;
            }
        }
        static string GetPage(uint pid,int port) {
            string server="127.0.0.1:"+port;
            var req=(HttpWebRequest)WebRequest.Create("http://"+server+"/json/list");
            req.Method="GET";req.Timeout=1800;req.ReadWriteTimeout=1800;req.AllowAutoRedirect=false;req.Proxy=null;req.KeepAlive=false;
            using(var resp=(HttpWebResponse)req.GetResponse()){
                if(resp.StatusCode!=HttpStatusCode.OK || resp.ContentLength>262144)return null;
                using(var input=new StreamReader(resp.GetResponseStream(),Encoding.UTF8)) {
                    char[] buf=new char[262144];int got=input.ReadBlock(buf,0,buf.Length);
                    if(got==buf.Length)return null;
                    var table=new JavaScriptSerializer().DeserializeObject(new string(buf,0,got)) as object[];
                    if(table==null)return null;
                    string selected=null;
                    foreach(var row in table){
                        var item=row as Obj;string id=item.Str("id");
                        if(item.Str("type")!="page" || !IsApp(item.Str("url")) || id==null || !Regex.IsMatch(id,@"\A[A-Fa-f0-9]{32}\z"))continue;
                        string url="ws://"+server+"/devtools/page/"+id;
                        if(item.Str("webSocketDebuggerUrl")!=url)continue;
                        if(selected!=null)return null; // Ambiguous app window. Use the desktop renderer.
                        selected=url;
                    }
                    return selected!=null&&OwnsLoopbackListener(pid,port)?selected:null;
                }
            }
        }
        static string Asset(string name){return LocalPage.Asset(name);}
        readonly ClientWebSocket socket=new ClientWebSocket();
        readonly byte[] buffer=new byte[16384];
        const string Api="globalThis.__longlongCodexPrism_2";
        int sequence;
        long context;
        bool attached,installed;
        public bool Connect(uint pid) {
            int port=Endpoint(pid);
            if(port==0)return false;
            string ws=GetPage(pid,port);
            if(ws==null)return false;
            socket.Options.Proxy=null;
            using(var cancel=new CancellationTokenSource(2400)) socket.ConnectAsync(new Uri(ws),cancel.Token).GetAwaiter().GetResult();
            if(!OwnsLoopbackListener(pid,port))return false;
            Obj frame=Call("Page.getFrameTree",new {}).Map("frameTree").Map("frame");
            if(!IsApp(frame.Str("url")) || frame.Str("id")==null)return false;
            var isolated=Call("Page.createIsolatedWorld",new {frameId=frame.Str("id"),worldName="Longlong.CodexMeter.v2"});
            context=isolated.Number("executionContextId");
            attached=context>0;
            return attached;
        }
        Obj Call(string method,object args) {
            int id=++sequence;
            var bytes=Encoding.UTF8.GetBytes(Json.Dump(new {id=id,method=method,@params=args}));
            using(var cancel=new CancellationTokenSource(3000)) {
                socket.SendAsync(new ArraySegment<byte>(bytes),WebSocketMessageType.Text,true,cancel.Token).GetAwaiter().GetResult();
                while(true) {
                    using(var body=new MemoryStream()) {
                        WebSocketReceiveResult r;
                        do {
                            r=socket.ReceiveAsync(new ArraySegment<byte>(buffer),cancel.Token).GetAwaiter().GetResult();
                            if(r.MessageType!=WebSocketMessageType.Text || body.Length+r.Count>786432)throw new IOException("Invalid local response.");
                            body.Write(buffer,0,r.Count);
                        } while(!r.EndOfMessage);
                        var m=Json.Parse(Encoding.UTF8.GetString(body.GetBuffer(),0,(int)body.Length));
                        if(m.Number("id")!=id)continue;
                        if(m.Map("error")!=null)throw new InvalidOperationException("Local page changed.");
                        return m.Map("result");
                    }
                }
            }
        }
        Obj Evaluate(string script) {
            var r=Call("Runtime.evaluate",new {expression=script,contextId=context,returnByValue=true,silent=true,userGesture=false});
            if(r.Map("exceptionDetails")!=null)throw new InvalidOperationException("Meter layout could not be loaded.");
            return r.Map("result").Map("value");
        }
        public Obj Mount(Stats data,Func<bool> current,Action<Obj> started) {
            if(!attached)throw new InvalidOperationException();
            var css=Asset("Prism.css")+"\n"+Asset("Instrument.css")+"\n"+Asset("Companions.css")+"\n"+Asset("Center.css")+"\n"+Asset("Overview.css")+"\n"+Asset("Journal.css")+"\n"+Asset("Glass.css");
            // Each message stays well below the Framework serializer limit. Only
            // embedded images are sent, once per mount, never on usage updates.
            var artwork=Assembly.GetExecutingAssembly().GetManifestResourceNames();
            var pictures=new Dictionary<string,string>();
            int length=0;
            var result=Evaluate(Asset("Prism.js").Trim()+"("+Json.Dump(css)+","+Json.Dump(PanelOptions.Load())+","+Json.Dump(data.DisplayData())+",false,"+
                Asset("Companions.js").Trim()+","+Asset("catalog.json").Trim()+","+LocalPage.ArtOptions()+","+Asset("Motion.js").Trim()+","+
                Asset("Actions.js").Trim()+","+Asset("frames.json").Trim()+","+Asset("Center.js").Trim()+","+Asset("Overview.js").Trim()+","+Asset("Journal.js").Trim()+","+Asset("JournalWriter.js").Trim()+","+Asset("ModelPlot.js").Trim()+","+Asset("lines.json").Trim()+")");
            installed=result!=null&&result.ContainsKey("available");
            if(!installed)return null;
            started(result);
            // Deliver the default stickers before the larger animation sheets.
            Array.Sort(artwork,delegate(string a,string b){
                int x=a.StartsWith("anim-")?1:0,y=b.StartsWith("anim-")?1:0;
                return x==y?StringComparer.Ordinal.Compare(a,b):x-y;
            });
            foreach(var file in artwork) {
                if(!current())return null;
                if(!file.EndsWith(".webp",StringComparison.Ordinal))continue;
                string key=Path.GetFileNameWithoutExtension(file);
                string picture=LocalPage.Still(key);
                if(length+picture.Length>1100000) {
                    Evaluate(Api+".pictures("+Json.Dump(pictures)+")");
                    pictures.Clear();length=0;
                }
                pictures[key]=picture;
                length+=picture.Length;
            }
            if(pictures.Count>0)result=Evaluate(Api+".pictures("+Json.Dump(pictures)+")");
            return result;
        }
        public Obj Update(Stats data,bool reveal,long ack,object overview,object journal) {
            string action=reveal?"show":"";
            return Evaluate(Api+"?.tick("+(data==null?"null":Json.Dump(data.DisplayData()))+","+Json.Dump(action)+","+ack.ToString(System.Globalization.CultureInfo.InvariantCulture)+","+Json.Dump(overview)+","+Json.Dump(journal)+")");
        }
        public void Dispose(){
            if(installed && socket.State==WebSocketState.Open) {
                try {Evaluate(Api+"?.dispose()");}catch{}
            }
            installed=attached=false;
            try {socket.Abort();socket.Dispose();}catch{}
        }
    }

    // This worker belongs to the single-instance meter. It handles renderer
    // reloads without taking over a different app or restarting the client.
    internal sealed class ComposerLink : IDisposable {
        readonly Source source=new Source(Source.Home);
        readonly LocalTotals totals=new LocalTotals(Source.Home);
        readonly AutoResetEvent wake=new AutoResetEvent(false);
        readonly Thread worker;
        readonly IntPtr statusWindow;
        volatile bool halted,show;
        volatile uint pid;
        public volatile bool Active,Exit,Follow;
        public ComposerLink(IntPtr status){
            statusWindow=status;
            worker=new Thread(Work){IsBackground=true,Name="Longlong composer"};
            worker.SetApartmentState(ApartmentState.MTA);worker.Start();
        }
        public void Window(uint id,bool reveal){
            bool change=pid!=id;pid=id;
            if(reveal)show=true;
            if(change||reveal)wake.Set();
        }
        static bool Yes(Obj state,string field){return Object.Equals(state.Value(field),true);}
        void Mark(string name,int number){
            if(!halted&&Read(statusWindow,name)!=number)Desktop.SetProp(statusWindow,"Longlong.Page"+name,new IntPtr(number));
        }
        static int Read(IntPtr window,string name){return Desktop.GetProp(window,"Longlong.Page"+name).ToInt32();}
        internal static object Status(){
            var w=Desktop.FindMeter("Miku-Long · Token 计数器");
            if(w==IntPtr.Zero||Read(w,"Connected")!=1)return null;
            return new {mode="composer",ready=Read(w,"Ready")==1,attached=false,inline=Read(w,"Inline")==1,
                count=Read(w,"Count"),loaded=Read(w,"Loaded"),open=Read(w,"Open")==1,
                carrying=Read(w,"Carry")==1,falling=Read(w,"Falling"),pets=Read(w,"Pets")==1,frequency=Read(w,"Frequency"),
                bounds=new {visible=Read(w,"Visible")==1}};
        }
        void Publish(Obj state){
            var group=state.Map("companions");
            int loaded=0;
            var members=group.Value("members") as System.Collections.IList;
            if(members!=null)foreach(var member in members)if(Yes(member as Obj,"ready"))loaded++;
            Mark("Loaded",loaded);Mark("Count",(int)group.Number("count",0));
            Mark("Open",Yes(state,"open")?1:0);Mark("Inline",state.Str("placement")=="inline"?1:0);
            Mark("Pets",Yes(group,"enabled")?1:0);Mark("Carry",Yes(group,"carrying")?1:0);Mark("Falling",(int)group.Number("falling",0));
            Mark("Frequency",group.Str("frequency")=="rare"?1:group.Str("frequency")=="often"?3:2);
            Mark("Ready",Yes(state,"active")?1:0);Mark("Visible",Yes(state,"active")&&Yes(state,"focused")?1:0);
            Mark("Connected",1);
            Active=Yes(state,"active")||!Yes(state,"available");
        }
        void Work(){
            int failures=0;
            while(!halted){
                uint owner=pid;
                if(owner==0){wake.WaitOne(1200);continue;}
                try{
                    using(var page=new ClientPage()){
                        if(!page.Connect(owner))throw new InvalidOperationException();
                        Func<bool> current=delegate{return !halted&&pid==owner;};
                        if(!current())continue;
                        Stats data=source.Get();
                        bool wasExpired=data.Primary!=null&&data.Primary.Expired,weekExpired=data.Secondary!=null&&data.Secondary.Expired;
                        var state=page.Mount(data,current,Publish);
                        int misses=0;object lastOverview=null;
                        var journal=new JournalPort();
                        while(current()&&state!=null){
                            Publish(state);
                            if(Active)failures=misses=0;
                            else if(++misses>3)break;
                            long ack=-1;
                            if(Yes(state,"changed")&&state.Map("prefs")!=null){
                                try{
                                    PanelOptions.Save(state.Map("prefs"));ack=state.Number("revision");
                                    if(state.Map("prefs").Str("mount")=="follow"){Follow=true;return;}
                                }catch(IOException){}catch(UnauthorizedAccessException){}
                            }
                            if(Yes(state,"exit")){Exit=true;return;}
                            if(!show)wake.WaitOne(Yes(state,"open")?300:750);
                            if(!current())break;
                            bool reveal=show;show=false;
                            var next=source.Get();
                            bool expired=next.Primary!=null&&next.Primary.Expired,secondExpired=next.Secondary!=null&&next.Secondary.Expired;
                            bool change=next.Id!=data.Id||next.History!=data.History||next.Updated!=data.Updated||next.QuotaAt!=data.QuotaAt||next.State!=data.State||
                                next.FirstAt!=data.FirstAt||next.Model!=data.Model||next.Effort!=data.Effort||
                                next.TurnAt!=data.TurnAt||next.TurnState!=data.TurnState||
                                expired!=wasExpired||secondExpired!=weekExpired;
                            wasExpired=expired;weekExpired=secondExpired;
                            object overview=totals.Poll(state.Map("overview"));
                            state=page.Update(change?next:null,reveal,ack,overview==lastOverview?null:overview,journal.Poll(state.Map("journal")));
                            lastOverview=overview;data=next;
                        }
                    }
                }catch(Exception){ /* The independent view remains available. */ }
                finally{Mark("Connected",0);Active=false;}
                if(halted)return;
                if(pid==owner){failures=Math.Min(failures+1,5);wake.WaitOne(700*(1<<failures));}
            }
        }
        public void Dispose(){
            Mark("Connected",0);halted=true;wake.Set();
            if(worker.Join(1550))wake.Dispose();
        }
    }
}
