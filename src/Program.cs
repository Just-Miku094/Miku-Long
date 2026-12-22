using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Globalization;
using System.Diagnostics;
using System.Threading;
using System.Windows;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Reflection;
using Obj=System.Collections.Generic.Dictionary<string,object>;

[assembly: AssemblyTitle("Miku-Long · Token 计数器")]
[assembly: AssemblyCompany("Miku-Long")]
[assembly: AssemblyProduct("Miku-Long")]
[assembly: AssemblyVersion("2.18.2.0")]
[assembly: AssemblyFileVersion("2.18.2.0")]

namespace Longlong {
    internal static class Program {
        const string Name=@"Local\Longlong.CodexMeter.1";
        const string MutexName=Name+".Instance";
        static string Marker { get {return Path.Combine(Preferences.Folder,"exit-session.txt");} }
        internal static void RememberExit(IntPtr w) {
            try {Directory.CreateDirectory(Preferences.Folder);File.WriteAllText(Marker,Desktop.SessionKey(w));} catch {}
        }
        static bool Suppressed(IntPtr w) {
            try {return File.Exists(Marker) && Desktop.SessionKey(w)==File.ReadAllText(Marker);} catch {return false;}
        }
        static bool Signal(string name) {
            try { using(var ev=EventWaitHandle.OpenExisting(Name+name)) {ev.Set();return true;} } catch {return false;}
        }
        static bool Running() {
            try { using(var mutex=Mutex.OpenExisting(MutexName)) return true; } catch { return false; }
        }
        static void Report(Exception ex) {
            try {
                Directory.CreateDirectory(Preferences.Folder);
                File.WriteAllText(Path.Combine(Preferences.Folder,"error.log"),DateTime.Now.ToString("s")+" "+ex.GetType().Name+"\r\n"+ex.StackTrace);
            }catch{}
        }
        static string Launch(bool manual) {
            if(Running()) {
                if(manual) Signal(".Show");
                return "计数器已在运行";
            }
            IntPtr w=Desktop.Find();
            if(!manual && w!=IntPtr.Zero && Suppressed(w)) return "本次已退出";
            if(manual && w==IntPtr.Zero) return "请先打开 Windows 版 Codex";
            try {
                var si=new ProcessStartInfo(Assembly.GetExecutingAssembly().Location,manual ? "--show" : "--auto");
                si.UseShellExecute=false;si.CreateNoWindow=true;si.WorkingDirectory=AppDomain.CurrentDomain.BaseDirectory;
                using(var proc=Process.Start(si)) {}
                return "已启动计数器，切回 Codex 可见";
            } catch {return "计数器启动失败";}
        }
        static object Response(object id,object result) {return new {jsonrpc="2.0",id=id,result=result};}
        static object Error(object id,int code,string message) {return new {jsonrpc="2.0",id=id,error=new {code=code,message=message}};}
        static object Tools() {
            var schema=new {type="object",properties=new {},additionalProperties=false};
            var entry=new {
                type="object",additionalProperties=false,required=new[]{"actor","topic","text"},
                properties=new {
                    actor=new {type="string",@enum=JournalBook.Actors.Keys.ToArray()},
                    topic=new {type="string",@enum=JournalBook.Topics.Keys.ToArray(),
                        description="any or rest = no placeholders. Use calls {count}, output {output}, messages {msgs}, agents {agents}, streak {days}, peak {hour} or {peak}, cache {cache} or {cached}. Include at least one slot for a metric."},
                    text=new {type="string",minLength=1,maxLength=96,description="One short plain-text line. Leave placeholders literal. No personal data or links."}
                }
            };
            return new {tools=new object[]{
                new {name="current_usage",description="Read the selected local Codex desktop conversation's token counts, approximate output speed and last observed quota. No conversation text.",inputSchema=schema,
                    annotations=new {readOnlyHint=true,openWorldHint=false}},
                new {name="show_meter",description="Open the local Windows token meter over the active Codex window when requested.",inputSchema=schema,
                    annotations=new {readOnlyHint=false,destructiveHint=false,idempotentHint=true,openWorldHint=false}},
                new {name="add_journal_line",description="Only when the user asks to add a Miku-Long daily journal quote, append a reusable companion line to their local library. No network call, model request, chat read or overwrite.",inputSchema=entry,
                    annotations=new {readOnlyHint=false,destructiveHint=false,idempotentHint=true,openWorldHint=false}}
            }};
        }
        static int Stdio() {
            var src=new Source(Source.Home);
            bool initialized=false;
            using(var input=new StreamReader(Console.OpenStandardInput(),new UTF8Encoding(false)))
            using(var output=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)) {AutoFlush=true}) {
                string line;
                while((line=input.ReadLine())!=null) {
                    if(line.Length==0) continue;
                    object result=null,id=null;
                    try {
                        Obj req=Json.Parse(line);id=req.Value("id");
                        string method=req.Str("method");Obj p=req.Map("params");
                        if(method=="notifications/initialized") {
                            if(!initialized) {
                                initialized=true;
                                if(Environment.GetEnvironmentVariable("LONGLONG_NO_UI")!="1" && !Running())
                                    ThreadPool.QueueUserWorkItem(delegate { try { Launch(false); } catch {} });
                            }
                            continue;
                        }
                        if(id==null) continue;
                        if(method=="initialize") {
                            string v=p.Str("protocolVersion");
                            if(v!="2025-11-25" && v!="2025-06-18" && v!="2025-03-26" && v!="2024-11-05") v="2025-06-18";
                            result=Response(id,new {protocolVersion=v,capabilities=new {tools=new {}},serverInfo=new {name="longlong-meter",version="2.18.2"}});
                        } else if(method=="ping") result=Response(id,new {});
                        else if(method=="tools/list") result=Response(id,Tools());
                        else if(method=="tools/call") {
                            string name=p.Str("name"),text;
                            if(name=="current_usage") text=Json.Dump(src.Get().PublicData());
                            else if(name=="show_meter") text=Launch(true);
                            else if(name=="add_journal_line") {
                                var args=p.Map("arguments");
                                string code=args!=null&&args.Count==3?
                                    new JournalBook().Append(args.Str("actor"),args.Str("topic"),args.Str("text")):"invalid";
                                bool ok=code=="saved"||code=="duplicate";
                                text=Json.Dump(new {ok=ok,code=code});
                                output.WriteLine(Json.Dump(Response(id,new {isError=!ok,content=new[]{new {type="text",text=text}}})));
                                continue;
                            }
                            else {output.WriteLine(Json.Dump(Error(id,-32602,"Unknown tool")));continue;}
                            result=Response(id,new {content=new[]{new {type="text",text=text}}});
                        } else result=Error(id,-32601,"Method not found");
                    } catch {result=Error(id,-32600,"Invalid request");}
                    if(result!=null) output.WriteLine(Json.Dump(result));
                }
            }
            return 0;
        }
        static void Print(object value) {
            using(var w=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false))) w.WriteLine(Json.Dump(value));
        }
        static int Diagnostic() {
            IntPtr hwnd=Desktop.Find();Desktop.RECT r;double scale;
            bool valid=Desktop.Bounds(hwnd,out r,out scale);
            var prefs=Preferences.Load();
            var guide=valid ? new Composer().Find(hwnd,r,scale,prefs.Compact,true) : null;
            var pos=valid ? Layout.Position((r.R-r.L)/scale,(r.B-r.T)/scale,prefs,522,guide==null || guide.Kind=="menu" ? Anchor.Fallback((r.R-r.L)/scale) : guide) : new Layout();
            Print(new {running=Running(),found=valid,visible=Desktop.Visible(hwnd),foreground=hwnd!=IntPtr.Zero && Desktop.GetForegroundWindow()==hwnd,dpi=scale,locator=guide==null ? "fallback":guide.Kind,scene=guide==null?null:guide.Scene,layer=ComposerLink.Status()??CompanionLayer.Status(),bar=pos,actualBar=Desktop.MeterBounds("Miku-Long · Token 计数器"),actualPanel=Desktop.MeterBounds("当前会话 · Tokens"),paused=Suppressed(hwnd),theme=prefs.Theme,route=new Source(Source.Home).Get().PublicData()});
            return valid?0:1;
        }
        [STAThread]
        static int Main(string[] args) {
            try {
                if(args.Length>0&&args[0]=="--journal-add"){
                    string code=args.Length==4?new JournalBook().Append(args[1],args[2],args[3]):"invalid";
                    bool ok=code=="saved"||code=="duplicate";
                    Print(new {ok=ok,code=code});return ok?0:2;
                }
                if(args.Contains("--mcp")) return Stdio();
                if(args.Length==1&&args[0]=="--check-desktop"){Print(DesktopEntry.Check());return 0;}
                if(args.Length==1&&args[0]=="--check-activation"){Print(DesktopEntry.ActivationStatus());return 0;}
                if(args.Length==1&&args[0]=="--embedded-status"){
                    var status=ComposerLink.Status();
                    Print(new {connected=status!=null,mounted=status!=null&&Object.Equals(Json.Parse(Json.Dump(status)).Value("ready"),true)});return 0;
                }
                if(args.Length==1&&args[0]=="--open-codex"){
                    bool fromMarketplace;
                    bool installed=DesktopEntry.SelectHome(out fromMarketplace);
                    DesktopEntry.Open(installed);
                    // The installed MCP starts the UI from its active cache.
                    // Keep the stable launcher short-lived so updates can replace it.
                    if(fromMarketplace||!installed)return 0;
                    args=new[]{"--auto"};
                }
                if(args.Contains("--json")) {
                    int at=Array.IndexOf(args,"--thread");
                    var s=new Source(Source.Home).Get(at>=0 && at+1<args.Length ? args[at+1] : null);
                    Print(s.PublicData());return s.Updated>0 ? 0:2;
                }
                if(args.Contains("--diagnose")) return Diagnostic();
                if(args.Contains("--exit")) {Signal(".Quit");return 0;}
                if(args.Length>=2 && args[0]=="--preview") {
                    var s=new Source(Source.Home).Get();
                    double width=args.Length>2 ? Double.Parse(args[2],CultureInfo.InvariantCulture) : 1134;
                    if(width<320 || width>3840) return 2;
                    if(args.Contains("--example")) s=new Stats {Total=8388587,Input=8360053,Cached=8236290,Output=28534,Reasoning=3458,Context=133487,Window=258400,
                        Updated=1797404470000,SpeedMs=3970,SpeedTokens=286,QuotaAt=1797404470000,Primary=new Quota(86,300,1797414420),Secondary=new Quota(98,10080,1798001220),State="示例"};
                    new Views().RenderPreview(s,args[1],args.Contains("--dark"),width,args.Contains("--top"));return 0;
                }
                bool fresh;
                using(var mutex=new Mutex(true,MutexName,out fresh)) {
                    if(!fresh) { if(!args.Contains("--auto")) Signal(".Show");return 0; }
                    if(args.Contains("--auto")) {
                        IntPtr w=Desktop.Find();
                        if(w!=IntPtr.Zero && Suppressed(w)) return 0;
                    } else if(File.Exists(Marker)) {
                        try {File.WriteAllText(Marker,"");} catch {}
                    }
                    using(var show=new EventWaitHandle(false,EventResetMode.AutoReset,Name+".Show"))
                    using(var stop=new EventWaitHandle(false,EventResetMode.AutoReset,Name+".Quit")) {
                        var app=new Application{ShutdownMode=ShutdownMode.OnExplicitShutdown};
                        var meter=new Meter(show,stop,false);
                        int code=app.Run();GC.KeepAlive(meter);return code;
                    }
                }
            } catch(Exception e) {
                if(args.Contains("--preview") || args.Contains("--diagnose")) {try { Print(new {error=e.ToString()});}catch{}}
                else if(!args.Contains("--mcp")) Report(e);
                return 1;
            }
        }
    }
}
