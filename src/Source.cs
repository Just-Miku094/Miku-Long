using System;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Runtime.InteropServices;
using System.Globalization;
using System.Collections.Generic;

namespace Longlong {
    // Use the SQLite library shipped with Windows. Never open a writer, create a database or modify a setting.
    internal static class Sql {
        [DllImport("winsqlite3.dll",CallingConvention=CallingConvention.Cdecl)]
        static extern int sqlite3_open_v2(byte[] file,out IntPtr db,int flags,IntPtr vfs);
        [DllImport("winsqlite3.dll",CallingConvention=CallingConvention.Cdecl)]
        static extern int sqlite3_busy_timeout(IntPtr db,int milliseconds);
        [DllImport("winsqlite3.dll",CallingConvention=CallingConvention.Cdecl,CharSet=CharSet.Unicode)]
        static extern int sqlite3_prepare16_v2(IntPtr db,string sql,int bytes,out IntPtr st,IntPtr tail);
        [DllImport("winsqlite3.dll",CallingConvention=CallingConvention.Cdecl)]
        static extern int sqlite3_step(IntPtr st);
        [DllImport("winsqlite3.dll",CallingConvention=CallingConvention.Cdecl)]
        static extern IntPtr sqlite3_column_text16(IntPtr st,int index);
        [DllImport("winsqlite3.dll",CallingConvention=CallingConvention.Cdecl)]
        static extern int sqlite3_finalize(IntPtr st);
        [DllImport("winsqlite3.dll",CallingConvention=CallingConvention.Cdecl)]
        static extern int sqlite3_close(IntPtr db);
        public static string Query(string path,string sql) {
            return Read(path,sql,null);
        }
        internal static void Each(string path,string sql,Action<string> accept) {
            Read(path,sql,accept);
        }
        static string Read(string path,string sql,Action<string> accept) {
            if(!File.Exists(path)) return null;
            IntPtr db=IntPtr.Zero,st=IntPtr.Zero;
            try {
                int rc=sqlite3_open_v2(Encoding.UTF8.GetBytes(path+"\0"),out db,1|0x8000,IntPtr.Zero);
                if(rc!=0) throw new IOException("无法读取 Codex 索引");
                sqlite3_busy_timeout(db,80);
                if(sqlite3_prepare16_v2(db,sql,-1,out st,IntPtr.Zero)!=0) throw new IOException("Codex 索引结构有变化");
                while((rc=sqlite3_step(st))==100){
                    IntPtr p=sqlite3_column_text16(st,0);
                    string value=p==IntPtr.Zero ? null : Marshal.PtrToStringUni(p);
                    if(accept==null)return value;
                    if(value!=null)accept(value);
                }
                if(rc!=101)throw new IOException("Codex 索引正在更新");
                return null;
            } finally {
                if(st!=IntPtr.Zero) sqlite3_finalize(st);
                if(db!=IntPtr.Zero) sqlite3_close(db);
            }
        }
    }

    internal sealed class Source {
        public static string Home {
            get {
                string v=Environment.GetEnvironmentVariable("CODEX_HOME");
                string user=Environment.GetEnvironmentVariable("USERPROFILE");
                if(String.IsNullOrWhiteSpace(user)) user=Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
                return String.IsNullOrWhiteSpace(v) ? Path.Combine(user,".codex") : Path.GetFullPath(v);
            }
        }
        readonly string root, global, sessions;
        string current="",file, stateFile,model,effort;
        long lastConfigCheck;
        const int RecentLimit=12;
        readonly Dictionary<string,RolloutReader> recent=new Dictionary<string,RolloutReader>();
        readonly LinkedList<string> order=new LinkedList<string>();
        RolloutReader reader;
        void Select(string id) {
            if(reader!=null)reader.Park();
            reader=null;file=null;current="";model=effort=null;lastConfigCheck=0;
            if(id==null)return;
            file=Find(id);
            if(file==null){recent.Remove(id);order.Remove(id);return;}
            if(recent.TryGetValue(id,out reader))order.Remove(id);
            else recent.Add(id,reader=new RolloutReader());
            order.AddLast(id);current=id;
            if(order.Count>RecentLimit){recent.Remove(order.First.Value);order.RemoveFirst();}
        }
        // Scope the route to the active renderer. Other accounts may still have old routes in the same file.
        const string ActiveSql=@"SELECT COALESCE((
            SELECT s.value FROM settings s
            WHERE s.key='desktop-last-route-v1' AND s.scope='electron-owner-atoms:' || trim(o.value,'""') LIMIT 1
        ),'{}') FROM settings o WHERE o.key='electron-renderer-content-owner' LIMIT 1";
        const string SingleSql=@"SELECT CASE WHEN count(*)=1 THEN max(value) ELSE '{}' END
            FROM settings WHERE key='desktop-last-route-v1'";
        public Source(string home) {
            root=Path.GetFullPath(home); global=Path.Combine(root,".codex-global-state.sqlite");
            sessions=Path.Combine(root,"sessions");
        }
        // A local navigation is committed to the settings database (or its
        // WAL). Treat a change only as a wake-up hint. ActiveId still verifies
        // the owner and route. Ordinary polling covers lost notifications.
        internal FileSystemWatcher WatchRoute(Action changed) {
            FileSystemWatcher watch=null;
            try {
                string name=Path.GetFileName(global);
                watch=new FileSystemWatcher(root,name+"*");
                watch.NotifyFilter=NotifyFilters.FileName|NotifyFilters.LastWrite|NotifyFilters.Size;
                FileSystemEventHandler hint=delegate(object sender,FileSystemEventArgs e){
                    if(e.Name==name || e.Name==name+"-wal")changed();
                };
                watch.Changed+=hint;watch.Created+=hint;
                watch.Renamed+=delegate(object sender,RenamedEventArgs e){hint(sender,e);};
                watch.EnableRaisingEvents=true;
                return watch;
            }catch(Exception){
                if(watch!=null)watch.Dispose();
                return null;
            }
        }
        internal static string IdForRoute(string json) {
            string route=Json.Parse(json).Str("route");
            Guid id;
            if(String.IsNullOrEmpty(route) || !route.StartsWith("/local/",StringComparison.OrdinalIgnoreCase)) return null;
            string value=route.Substring(7).Split('/','?','#')[0];
            return Guid.TryParseExact(value,"D",out id) ? id.ToString("D") : null;
        }
        internal string ActiveId() {
            string v=Sql.Query(global,ActiveSql) ?? Sql.Query(global,SingleSql);
            return v==null ? null : IdForRoute(v);
        }
        internal static string ValidateId(string s) {
            Guid id; return Guid.TryParseExact(s,"D",out id) ? id.ToString("D") : null;
        }
        internal string GetState() {
            if(File.Exists(stateFile)) return stateFile;
            int newest=0;
            if(!Directory.Exists(root)) return null;
            foreach(string f in Directory.EnumerateFiles(root,"state_*.sqlite")) {
                int n;
                string stem=Path.GetFileNameWithoutExtension(f);
                if(Int32.TryParse(stem.Substring(6),out n) && n>newest) { stateFile=f; newest=n; }
            }
            return stateFile;
        }
        string Find(string id) {
            // id is a canonical Guid. Accept only this thread's rollout inside the user's sessions folder.
            string p=null;
            try {
                p=Sql.Query(GetState(),"SELECT rollout_path FROM threads WHERE id='"+id+"' AND archived=0 LIMIT 1");
            } catch(IOException) {}
            if(!String.IsNullOrWhiteSpace(p)) {
                if(p.StartsWith(@"\\?\",StringComparison.Ordinal)) p=p.Substring(4);
                if(Path.IsPathRooted(p) && p.IndexOfAny(Path.GetInvalidPathChars())<0) {
                    p=Path.GetFullPath(p);
                    if(p.StartsWith(sessions+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase) &&
                       Regex.IsMatch(Path.GetFileName(p),@"^rollout-.*-"+id+@"(?:_[a-f0-9-]{36})?\.jsonl$",RegexOptions.IgnoreCase) && File.Exists(p)) return p;
                }
            }
            // Codex uses UUIDv7 for thread IDs. This also locates rollouts still waiting for the DB projection.
            long ms;
            if(id[14]=='7' && Int64.TryParse(id.Replace("-","").Substring(0,12),NumberStyles.HexNumber,CultureInfo.InvariantCulture,out ms)
                && ms>86400000 && ms<253402214400000L) {
                var d=DateTimeOffset.FromUnixTimeMilliseconds(ms).ToLocalTime();
                foreach(int off in new int[]{0,-1,1}) {
                    var dir=Path.Combine(sessions,d.AddDays(off).ToString("yyyy'\\'MM'\\'dd",CultureInfo.InvariantCulture));
                    if(!Directory.Exists(dir)) continue;
                    foreach(string f in Directory.EnumerateFiles(dir,"rollout-*-"+id+".jsonl")) return f;
                }
            }
            return null;
        }
        public Stats Get(string explicitThread=null) {
            try {
                string id=explicitThread==null ? ActiveId() : ValidateId(explicitThread);
                if(id==null) {
                    if(reader!=null)Select(null);
                    return new Stats { State="请在 Codex 打开本地会话",Mode="none" };
                }
                if(id!=current || !File.Exists(file))Select(id);
                if(file==null) return new Stats { Id=id, State="等待本地会话记录" };
                Stats s=reader.Read(file);
                long now=DateTimeOffset.UtcNow.ToUnixTimeSeconds();
                if(now-lastConfigCheck>=6 || model==null || (s.Model.Length>0 && model!=s.Model && now!=lastConfigCheck)) {
                    lastConfigCheck=now;
                    try {
                        var val=Sql.Query(GetState(),"SELECT COALESCE(model,'')||'|'||COALESCE(reasoning_effort,'') FROM threads WHERE id='"+id+"' LIMIT 1");
                        string[] parts=(val??"|").Split('|');
                        model=UsageParser.SanitizeName(parts[0]);effort=parts.Length>1?UsageParser.SanitizeName(parts[1]):"";
                    } catch(IOException){model=effort="";}
                }
                if(String.IsNullOrEmpty(s.Model))s.Model=model??"";
                s.Effort=effort??""; 
                s.Id=id; s.Mode=explicitThread==null ? "current" : "thread";
                return s;
            } catch(IOException) { return new Stats { State="等待 Codex 更新记录",Mode="unavailable" }; }
              catch(UnauthorizedAccessException) { return new Stats { State="无法读取会话用量",Mode="unavailable" }; }
              catch(Exception) { return new Stats { State="会话数据暂不可用",Mode="unavailable" }; }
        }
    }

    internal static class Format {
        static readonly CultureInfo C=CultureInfo.InvariantCulture;
        public static string Number(long n) { return n>=0 ? n.ToString("N0",C) : "—"; }
        public static string Short(long n) {
            if(n<0) return "—";
            if(n<1000) return Number(n);
            int k=0; double v=n;
            while(v>=999.5 && k<4) { k++; v/=1000; }
            return v.ToString(v>=100 ? "0" : v>=10 ? "0.#" : "0.##",C)+" KMBT"[k];
        }
        public static string Pct(double value,bool tenths=false) {
            if(value<0) return "—";
            if(value>0 && value<(tenths?0.05:0.5)) return tenths ? "<0.1%" : "<1%";
            if(value<100 && value>(tenths?99.95:99.5)) return tenths ? ">99.9%" : ">99%";
            return value.ToString(tenths ? "0.#" : "0",C)+"%";
        }
        public static string Rate(Stats s) { return s.Speed<0 ? "—" : s.Speed.ToString("0.0",C); }
        public static string Time(long ms) { return ms<=0 ? "—" : DateTimeOffset.FromUnixTimeMilliseconds(ms).ToLocalTime().ToString("MM/dd HH:mm",C); }
        public static string QuotaPct(Quota q) { return (q==null || q.Expired) ? "—" : Pct(q.Remaining,true); }
        public static string When(Quota q) {
            if(q==null) return "暂无记录";
            if(q.Expired) return "已到重置时间，待更新";
            return q.Reset>0 ? Time(q.Reset*1000)+" 重置" : "重置时间未知";
        }
    }
}
