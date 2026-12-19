using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using Obj=System.Collections.Generic.Dictionary<string,object>;

namespace Longlong {
    // Process-local aggregates. The renderer sends a project number, period,
    // archive preference and refresh counter. It cannot supply file paths.
    internal sealed class LocalTotals {
        const int Block=131072,Prefix=1024;
        readonly string home;
        readonly Source source;
        readonly Dictionary<string,Journal> journals=new Dictionary<string,Journal>(StringComparer.OrdinalIgnoreCase);
        readonly Dictionary<string,int> projects=new Dictionary<string,int>(StringComparer.OrdinalIgnoreCase);
        readonly Dictionary<int,string> labels=new Dictionary<int,string>();
        readonly byte[] block=new byte[Block],row=new byte[Block];
        readonly object gate=new object();
        int skipped,activeProject;
        long lastRefresh;
        bool busy;
        DateTime scanned,computed;
        string current;
        object published;
        readonly Action ready;

        internal LocalTotals(string root,Action ready=null){
            home=Path.GetFullPath(root);
            source=new Source(home);
            this.ready=ready;
        }
        internal object Poll(Obj request){
            if(request==null)return null;
            long range=request.Number("days",0),group=request.Number("project",0),refresh=request.Number("refresh",0);
            if((range!=0&&range!=7&&range!=30)||group<0||group>Int32.MaxValue||refresh<0||refresh>Int32.MaxValue)return null;
            int days=(int)range,project=(int)group;
            bool archived=!Object.Equals(request.Value("archived"),false);
            string key=days+"/"+project+"/"+archived+"/"+refresh;
            lock(gate){
                DateTime now=DateTime.UtcNow;
                bool force=refresh>0&&refresh!=lastRefresh;
                if(!busy&&(key!=current||(now-computed).TotalSeconds>=30||computed.ToLocalTime().Date!=DateTime.Today)){
                    // A burst of manual refreshes must not re-read the index in a loop.
                    if(force&&(now-computed).TotalSeconds<1)return null;
                    busy=true;
                    ThreadPool.QueueUserWorkItem(delegate{
                        object result;
                        try{
                            if(force||scanned==default(DateTime)||(DateTime.UtcNow-scanned).TotalSeconds>=30||scanned.ToLocalTime().Date!=DateTime.Today)Refresh();
                            result=FilteredReport(project,days,DateTime.Today,archived,refresh);
                        }catch(Exception){
                            result=new {days=days,project=project,archived=archived,refresh=refresh,state="unavailable"};
                        }
                        lock(gate){published=result;current=key;lastRefresh=refresh;busy=false;computed=DateTime.UtcNow;}
                        if(ready!=null)ready();
                    });
                }
                return current==key?published:null;
            }
        }

        internal sealed class Volume {
            public long tokens,input,output,cached,known,requests;
            public void Add(UsagePoint p){
                tokens+=p.tokens;input+=p.input??0;output+=p.output??0;requests++;
                if(p.cached.HasValue){known+=p.input??0;cached+=p.cached.Value;}
            }
            public void Merge(Volume other){
                tokens+=other.tokens;input+=other.input;output+=other.output;
                known+=other.known;cached+=other.cached;requests+=other.requests;
            }
            public double? cache { get {return known>0?(double?)Math.Round(100.0*cached/known,2):null;} }
        }
        sealed class Daily {
            public int users,assistants,legacyUsers,legacyAssistants;
            public readonly long[] hours=new long[24],cachedHours=new long[24];
            public readonly Dictionary<string,Volume> models=new Dictionary<string,Volume>(StringComparer.Ordinal);
            public int Messages {get{return Math.Max(users,legacyUsers)+Math.Max(assistants,legacyAssistants);}}
            public Volume Model(string name){
                Volume value;
                if(!models.TryGetValue(name,out value))models.Add(name,value=new Volume());
                return value;
            }
            public void Add(string model,UsagePoint p){
                Model(model).Add(p);
                int hour=DateTimeOffset.FromUnixTimeMilliseconds(p.at_ms).LocalDateTime.Hour;
                hours[hour]+=p.tokens;cachedHours[hour]+=p.cached??0;
            }
        }
        // Only numeric totals leave the process for daily drill-down. No
        // transcript entries, workspace paths or individual timestamps.
        sealed class DaySummary {
            public int sessions,agents,messages;
            public long agent_tokens,agent_cached;
            public readonly Volume usage=new Volume();
            public readonly long[] hours=new long[24],cached_hours=new long[24];
            public void Merge(Daily day,Volume sum,bool agent){
                if(agent){agents++;agent_tokens+=sum.tokens;agent_cached+=sum.cached;}
                else sessions++;
                messages+=day.Messages;usage.Merge(sum);
                for(int h=0;h<24;h++){hours[h]+=day.hours[h];cached_hours[h]+=day.cachedHours[h];}
            }
        }
        sealed class Part {
            internal string path;
            internal long offset,length,modified;
        }
        sealed class Journal {
            internal readonly UsageParser parser=new UsageParser();
            internal readonly Dictionary<DateTime,Daily> days=new Dictionary<DateTime,Daily>();
            internal readonly List<Part> segments=new List<Part>();
            internal readonly HashSet<string> responses=new HashSet<string>(StringComparer.Ordinal);
            internal int project;
            internal string model,id;
            internal bool agent,archived;
            internal Daily Day(long ms){
                DateTime date=DateTimeOffset.FromUnixTimeMilliseconds(ms).LocalDateTime.Date;
                Daily day;
                if(!days.TryGetValue(date,out day))days.Add(date,day=new Daily());
                return day;
            }
        }
        // Only inspect the envelope of a message. An embedded string in its
        // content must not be able to introduce an extra role or usage record.
        static readonly Regex Header=new Regex(@"^\s*\{\s*""timestamp""\s*:\s*""([^""]{1,50})""\s*,(?:\s*""ordinal""\s*:\s*\d+\s*,)?\s*""type""\s*:\s*""(response_item|event_msg|token_usage_record)""\s*,\s*""payload""\s*:\s*\{\s*(?:\s*""type""\s*:\s*""([a-z_]+)""|)",RegexOptions.Compiled);
        static readonly Regex Role=new Regex(@"""role""\s*:\s*""(user|assistant)""",RegexOptions.Compiled);
        static readonly Regex Origin=new Regex(@"""thread_id""\s*:\s*""([a-fA-F0-9-]{36})""",RegexOptions.Compiled);
        static readonly Regex Response=new Regex(@"""response_id""\s*:\s*""([A-Za-z0-9_.:/-]{1,192})""",RegexOptions.Compiled);
        static void Accept(Journal journal,string record){
            Match m=Header.Match(record);
            if(!m.Success)return;
            string kind=m.Groups[2].Value,sub=m.Groups[3].Value;
            if(kind=="token_usage_record"||kind=="event_msg"&&sub=="token_count"){
                var data=journal.parser.Data;
                var prior=data.History;
                journal.parser.Accept(record);
                if(prior==data.History)return;
                var p=data.History[data.History.Length-1];
                // A fork may contain a copied record belonging to its parent.
                if(kind=="token_usage_record"){
                    var id=Origin.Match(record);
                    if(id.Success&&!String.Equals(id.Groups[1].Value,journal.id,StringComparison.OrdinalIgnoreCase))return;
                    var response=Response.Match(record);
                    if(response.Success&&!journal.responses.Add(response.Groups[1].Value))return;
                }
                string model=String.IsNullOrEmpty(data.Model)?journal.model:data.Model;
                journal.Day(p.at_ms).Add(String.IsNullOrEmpty(model)?"未知模型":model,p);
                return;
            }
            bool message=kind=="response_item"&&sub=="message";
            if(!message&&!(kind=="event_msg"&&(sub=="user_message"||sub=="agent_message")))return;
            long ms=Json.TimeMs(m.Groups[1].Value);
            if(ms<=0)return;
            if(message){
                var role=Role.Match(record);
                int content=record.IndexOf(@"""content""",StringComparison.Ordinal);
                if(!role.Success||content>=0&&role.Index>content)return;
                if(role.Groups[1].Value=="user")journal.Day(ms).users++;
                else journal.Day(ms).assistants++;
            }else if(sub=="user_message")journal.Day(ms).legacyUsers++;
            else journal.Day(ms).legacyAssistants++;
        }

        // Retain only metadata prefixes, even when a response or tool result
        // occupies many megabytes. Commit a row only after its terminating LF.
        void Read(Stream stream,Journal journal,Part part,long end){
            long position=part.offset;
            stream.Position=position;
            int bytes=0;
            while(position<end){
                int read=stream.Read(block,0,(int)Math.Min(Block,end-position));
                if(read<=0)break;
                for(int i=0;i<read;){
                    int nl=Array.IndexOf(block,(byte)10,i,read-i);
                    int n=(nl<0?read:nl)-i;
                    int take=Math.Min(n,Math.Max(0,Prefix-bytes));
                    if(take>0){Buffer.BlockCopy(block,i,row,bytes,take);bytes+=take;}
                    if(bytes>=Prefix&&n>take){
                        string head=Encoding.UTF8.GetString(row,0,Math.Min(bytes,420));
                        if(head.Contains("\"token_count\"")||head.Contains("\"token_usage_record\"")){
                            int start=i+take,more=Math.Min(n-take,row.Length-bytes);
                            if(more>0){Buffer.BlockCopy(block,start,row,bytes,more);bytes+=more;}
                        }
                    }
                    if(nl<0)break;
                    if(bytes>0){
                        var record=Encoding.UTF8.GetString(row,0,bytes).TrimStart('\uFEFF');
                        Accept(journal,record);
                    }
                    bytes=0;i=nl+1;part.offset=position+i;
                }
                position+=read;
            }
        }

        static readonly Regex Filename=new Regex(@"^rollout-[0-9T-]+-([0-9a-f-]{36})(?:_[0-9a-f-]{36})?\.jsonl$",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant);
        internal bool LocalPath(string id,string raw,out string path){
            path=null;
            if(Source.ValidateId(id)==null||String.IsNullOrWhiteSpace(raw))return false;
            if(raw.StartsWith(@"\\?\",StringComparison.Ordinal))raw=raw.Substring(4);
            if(!Path.IsPathRooted(raw)||raw.IndexOfAny(Path.GetInvalidPathChars())>=0)return false;
            string full=Path.GetFullPath(raw);
            if(!full.StartsWith(Path.Combine(home,"sessions")+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)&&
               !full.StartsWith(Path.Combine(home,"archived_sessions")+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))return false;
            var match=Filename.Match(Path.GetFileName(full));
            if(!match.Success||!String.Equals(match.Groups[1].Value,id,StringComparison.OrdinalIgnoreCase)||!File.Exists(full))return false;
            for(string dir=full;!String.Equals(dir,home,StringComparison.OrdinalIgnoreCase);dir=Path.GetDirectoryName(dir)){
                if(String.IsNullOrEmpty(dir)||(File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)return false;
            }
            path=full;return true;
        }
        int Folder(string raw){
            string dir=(raw??"").TrimEnd('\\','/');
            int key;
            if(projects.TryGetValue(dir,out key))return key;
            var name=dir.Substring(Math.Max(dir.LastIndexOf('\\'),dir.LastIndexOf('/'))+1);
            name=Regex.Replace(name,@"[\p{Cc}\p{Cf}]","").Trim();
            if(name.Length==0||name.EndsWith(":"))name="未分组";
            if(name.Length>46)name=name.Substring(0,45)+"…";
            key=projects.Count+1;
            projects.Add(dir,key);
            if(labels.ContainsValue(name))name+=" · "+key;
            labels.Add(key,name);
            return key;
        }
        internal bool Index(string id,string raw,string folder,string model,bool agent){
            string path;
            if(!LocalPath(id,raw,out path))return false;
            IndexParts(id,new List<string>{path},folder,model,agent);
            return true;
        }
        // Rollouts may span several days and filenames. Only the newest
        // segment is named by the SQLite index. A changed prefix invalidates
        // this thread's cached counts, appending to the last part does not.
        internal void IndexParts(string id,List<string> paths,string folder,string model,bool agent,bool archived=false){
            paths.Sort(delegate(string a,string b){
                int cmp=StringComparer.OrdinalIgnoreCase.Compare(Path.GetFileName(a),Path.GetFileName(b));
                return cmp!=0?cmp:StringComparer.OrdinalIgnoreCase.Compare(a,b);
            });
            var files=new List<FileInfo>();
            foreach(string name in paths){
                string path;
                if(LocalPath(id,name,out path))files.Add(new FileInfo(path));
            }
            if(files.Count==0){journals.Remove(id);return;}
            Journal journal;
            if(!journals.TryGetValue(id,out journal)||journal.segments.Count>files.Count)journal=new Journal{id=id};
            for(int i=0;i<journal.segments.Count;i++){
                Part previous=journal.segments[i];
                FileInfo f=files[i];
                if(!String.Equals(previous.path,f.FullName,StringComparison.OrdinalIgnoreCase)||
                    f.Length<previous.length||f.Length==previous.length&&previous.modified!=f.LastWriteTimeUtc.Ticks||
                    i<journal.segments.Count-1&&previous.length!=f.Length){
                    journal=new Journal{id=id};break;
                }
            }
            journal.project=Folder(folder);journal.agent=agent;journal.model=UsageParser.SanitizeName(model);
            journal.archived=archived||files[files.Count-1].FullName.StartsWith(Path.Combine(home,"archived_sessions")+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase);
            for(int i=0;i<files.Count;i++){
                FileInfo f=files[i];
                if(journal.segments.Count<=i)journal.segments.Add(new Part{path=f.FullName});
                Part part=journal.segments[i];
                if(f.Length>part.offset){
                    using(var stream=new FileStream(f.FullName,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete,Block,FileOptions.SequentialScan)){
                        Read(stream,journal,part,f.Length);
                    }
                }
                part.length=f.Length;part.modified=f.LastWriteTimeUtc.Ticks;
            }
            journals[id]=journal;
        }
        void Parts(string folder,int depth,Dictionary<string,List<string>> segments){
            try{
                if(!Directory.Exists(folder)||(File.GetAttributes(folder)&FileAttributes.ReparsePoint)!=0)return;
                foreach(string name in Directory.EnumerateFiles(folder,"rollout-*.jsonl")){
                    Match match=Filename.Match(Path.GetFileName(name));
                    if(!match.Success)continue;
                    string id=match.Groups[1].Value;
                    List<string> found;
                    if(!segments.TryGetValue(id,out found))segments.Add(id,found=new List<string>());
                    found.Add(name);
                }
                if(depth>0)foreach(string dir in Directory.EnumerateDirectories(folder)){
                    int component;
                    if(Int32.TryParse(Path.GetFileName(dir),out component))Parts(dir,depth-1,segments);
                }
            }catch(IOException){}
             catch(UnauthorizedAccessException){}
        }
        internal void Refresh(){
            string db=source.GetState();
            if(String.IsNullOrEmpty(db))throw new IOException();
            const string query=@"SELECT json_object('id',id,'cwd',cwd,'model',model,'archived',archived,
                'agent',CASE WHEN source LIKE '%subagent%' {0} THEN 1 ELSE 0 END)
                FROM threads WHERE rollout_path IS NOT NULL ORDER BY id";
            var items=new List<Obj>();
            Action<string> add=delegate(string line){var obj=Json.Parse(line);if(obj!=null)items.Add(obj);};
            try{
                Sql.Each(db,String.Format(query,"OR id IN (SELECT child_thread_id FROM thread_spawn_edges)"),add);
            }catch(IOException){
                items.Clear();Sql.Each(db,String.Format(query,""),add);
            }
            var seen=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var segments=new Dictionary<string,List<string>>(StringComparer.OrdinalIgnoreCase);
            Parts(Path.Combine(home,"sessions"),3,segments);
            Parts(Path.Combine(home,"archived_sessions"),3,segments);
            skipped=0;
            foreach(var item in items){
                string id=item.Str("id");
                try{
                    List<string> paths;
                    if(Source.ValidateId(id)!=null&&segments.TryGetValue(id,out paths)){
                        IndexParts(id,paths,item.Str("cwd"),item.Str("model"),item.Number("agent")==1,item.Number("archived")==1);
                        if(journals.ContainsKey(id))seen.Add(id);else skipped++;
                    }else skipped++;
                }catch(IOException){skipped++;}
                 catch(UnauthorizedAccessException){skipped++;}
                 catch(ArgumentException){skipped++;}
                 catch(NotSupportedException){skipped++;}
            }
            foreach(string key in new List<string>(journals.Keys))if(!seen.Contains(key))journals.Remove(key);
            activeProject=0;
            try{
                string id=source.ActiveId();
                Journal currentJournal;
                if(id!=null&&journals.TryGetValue(id,out currentJournal))activeProject=currentJournal.project;
            }catch(IOException){}catch(UnauthorizedAccessException){}
            scanned=DateTime.UtcNow;
        }

        internal object Report(int project,int days,DateTime today){
            return FilteredReport(project,days,today,true,0);
        }
        internal object FilteredReport(int project,int days,DateTime today,bool archived,long refresh){
            var period=days==0?DateTime.MinValue:today.AddDays(1-days);
            var floor=today.AddDays(-175-(int)today.DayOfWeek);
            var chartFloor=today.AddDays(-29);
            var models=new Dictionary<string,Volume>(StringComparer.Ordinal);
            var chart=new Dictionary<string,SortedDictionary<string,long[]>>(StringComparer.Ordinal);
            var heat=new SortedDictionary<string,long>();
            var details=new SortedDictionary<string,DaySummary>();
            var active=new HashSet<DateTime>();
            var options=new SortedDictionary<int,Volume>();
            var sum=new Volume();
            int conversations=0,agents=0,messages=0,history=0,archivedAgents=0;
            long agentTokens=0,agentCached=0,quotaAt=0;
            Quota primary=null,secondary=null;
            foreach(var file in journals.Values){
                if(file.days.Count==0)continue;
                Volume workspace;
                if(!options.TryGetValue(file.project,out workspace))options[file.project]=workspace=new Volume();
                bool selected=project==0||file.project==project;
                bool used=false;
                foreach(var pair in file.days){
                    DateTime day=pair.Key;
                    if(day<period||day>today)continue;
                    used=true;
                    if(!archived&&file.archived)continue;
                    var bucket=pair.Value;
                    foreach(var item in bucket.models.Values)workspace.Merge(item);
                    if(!selected)continue;
                    active.Add(day);messages+=bucket.Messages;
                    string key=day.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture);
                    var subtotal=new Volume();
                    foreach(var item in bucket.models){
                        Volume model;
                        if(!models.TryGetValue(item.Key,out model)){
                            models[item.Key]=model=new Volume();
                            chart[item.Key]=new SortedDictionary<string,long[]>();
                        }
                        model.Merge(item.Value);subtotal.Merge(item.Value);
                        if(day>=chartFloor){
                            long[] point;
                            var series=chart[item.Key];
                            if(!series.TryGetValue(key,out point))series[key]=point=new long[2];
                            point[0]+=item.Value.tokens;point[1]+=item.Value.cached;
                        }
                    }
                    sum.Merge(subtotal);
                    if(file.agent){agentTokens+=subtotal.tokens;agentCached+=subtotal.cached;}
                    if(day>=floor){
                        DaySummary view;
                        if(!details.TryGetValue(key,out view))details[key]=view=new DaySummary();
                        view.Merge(bucket,subtotal,file.agent);
                        heat[key]=view.usage.tokens;
                    }
                }
                if(!selected)continue;
                if(used&&file.archived){if(file.agent)archivedAgents++;else history++;}
                if(!archived&&file.archived)continue;
                if(used){if(file.agent)agents++;else conversations++;}
                var stats=file.parser.Data;
                if(stats.QuotaAt>quotaAt&&DateTimeOffset.FromUnixTimeMilliseconds(stats.QuotaAt).LocalDateTime.Date>=period&&
                    DateTimeOffset.FromUnixTimeMilliseconds(stats.QuotaAt).LocalDateTime.Date<=today){
                    primary=stats.Primary;secondary=stats.Secondary;quotaAt=stats.QuotaAt;
                }
            }
            var ranking=new List<KeyValuePair<string,Volume>>(models);
            ranking.Sort(delegate(KeyValuePair<string,Volume> a,KeyValuePair<string,Volume> b){
                int n=b.Value.requests.CompareTo(a.Value.requests);
                return n!=0?n:StringComparer.Ordinal.Compare(a.Key,b.Key);
            });
            var list=new List<object>();
            foreach(var m in ranking)list.Add(new {model=m.Key,usage=m.Value,series=chart[m.Key]});
            var groups=new List<object>();
            foreach(var p in options)groups.Add(new {key=p.Key,name=labels[p.Key],tokens=p.Value.tokens,cached=p.Value.cached,current=p.Key==activeProject});
            return new {state="ready",project=project,days=days,projects=groups,models=list,
                today=today.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture),active=active.Count,heat=heat,details=details,
                sessions=conversations,agents=agents,messages=messages,usage=sum,agent_tokens=agentTokens,agent_cached=agentCached,
                archived=archived,archived_sessions=history,archived_agents=archivedAgents,refresh=refresh,skipped=skipped,
                recorded_ms=(scanned==default(DateTime)?DateTimeOffset.UtcNow:new DateTimeOffset(scanned)).ToUnixTimeMilliseconds(),
                limits=new {last_record_ms=quotaAt,primary=primary==null?null:primary.Export(),secondary=secondary==null?null:secondary.Export()}};
        }
    }
}
