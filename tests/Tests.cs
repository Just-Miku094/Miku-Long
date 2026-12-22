using System;
using System.Text;
using System.IO;
using Longlong;

internal class Tests {
    static int count;
    static void Assert(bool ok,string name) {
        if(!ok) { Console.Error.WriteLine("Failed: "+name); Environment.Exit(1); }
        count++;
    }
    const string Id="019f0c39-2222-7444-8abc-0123456789ab";
    const string Prefix="{\"timestamp\":\"2026-12-16T06:40:";
    static string Row(string ts,string type,string body) {
        return Prefix+ts+"Z\",\"ordinal\":88,\"type\":\""+type+"\",\"payload\":"+body+"}";
    }
    static string Ev(string ts,string body) {return Row(ts,"event_msg",body);}
    const string Last="{\"input_tokens\":133201,\"output_tokens\":286,\"total_tokens\":133487}";
    const string Total="{\"input_tokens\":8360053,\"cached_input_tokens\":8236290,\"output_tokens\":28534,\"reasoning_output_tokens\":3458,\"total_tokens\":8388587}";
    const string Info="{\"type\":\"token_count\",\"info\":{\"model_context_window\":258400,\"total_token_usage\":"+Total+",\"last_token_usage\":"+Last+"},\"rate_limits\":{\"limit_id\":\"codex\",\"primary\":{\"used_percent\":14,\"window_minutes\":300,\"resets_at\":4102444800},\"secondary\":{\"used_percent\":2,\"window_minutes\":10080,\"resets_at\":4102444800}}}";
    const string Record="{\"usage\":"+Last+",\"thread_token_usage\":"+Total+"}";
    static string Item() {
        return Ev("02.800","{\"type\":\"item_completed\",\"item\":{\"type\":\"Reasoning\",\"id\":\"a\"},\"started_at_ms\":1797403201000,\"completed_at_ms\":1797403202800}");
    }
    static void Overview() {
        var root=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"overview-fixture");
        var dir=Path.Combine(root,"sessions");
        Directory.CreateDirectory(dir);
        string other="019f0c39-4444-7444-8abc-0123456789ab";
        string main=Path.Combine(dir,"rollout-2026-12-16T14-40-01-"+Id+".jsonl");
        string next=Path.Combine(dir,"rollout-2026-12-16T14-40-02-"+Id+"_"+other+".jsonl");
        string agent=Path.Combine(dir,"rollout-2026-12-08T14-40-02-"+other+".jsonl");
        var utf8=new UTF8Encoding(false);
        var today=DateTimeOffset.Parse("2026-12-16T06:40:00Z").LocalDateTime.Date;
        var book=new LocalTotals(root);
        string parent=Record.Replace("{\"usage\":","{\"response_id\":\"test001\",\"model\":\"gpt-5\",\"usage\":")
            .Replace(Last,"{\"input_tokens\":133201,\"cached_input_tokens\":126000,\"output_tokens\":286,\"total_tokens\":133487}");
        string child=parent.Replace("gpt-5","o3").Replace("test001","child003")
            .Replace("133201","100").Replace("126000","10").Replace("133487","386");
        try {
            string response=Row("02.000","token_usage_record",parent);
            string user=Row("00.100","response_item","{\"type\":\"message\",\"role\":\"user\",\"content\":[\"PRIVATE_PROMPT\"]}");
            string answer=Row("01.000","response_item","{\"type\":\"message\",\"id\":null,\"role\":\"assistant\",\"content\":[\""+new string('x',270000)+"\"]}");
            string ignored=Row("00.400","response_item","{\"type\":\"message\",\"role\":\"developer\",\"content\":[\"PRIVATE_NOTE\"]}");
            File.WriteAllText(main,user+"\n"+ignored+"\n"+answer+"\n"+Ev("01.300","{\"type\":\"user_message\"}")+"\n"+response+"\n"+Ev("02.400",Info)+"\n",utf8);
            File.WriteAllText(next,response.Replace("02.000","03.000").Replace("8388587","8999999")+"\n"+
                response.Replace("02.000","04.000").Replace("test001","test002").Replace("8388587","9999999")+"\n",utf8);
            File.WriteAllText(agent,Row("01.100","token_usage_record",child).Replace("2026-12-16","2026-12-08")+"\n",utf8);
            string safe;
            Assert(book.LocalPath(Id,main,out safe)&&book.LocalPath(Id,next,out safe),"valid canonical rollout and segment");
            Assert(!book.LocalPath(other,main,out safe)&&!book.LocalPath(Id,Path.Combine(root,Path.GetFileName(main)),out safe),"strict path and ID boundaries");
            var parts=new System.Collections.Generic.List<string>{next,main};
            book.IndexParts(Id,parts,@"Z:\private\code","old",false);
            Assert(book.Index(other,agent,@"Z:\other\code","o3",true),"read a second project containing an agent");
            string raw=Json.Dump(book.Report(0,0,today));
            var result=Json.Parse(raw);
            Assert(!raw.Contains("PRIVATE")&&!raw.Contains("private")&&!raw.Contains("response_id")&&!raw.Contains(Id)&&!raw.Contains("test001"),"no body, path or raw identifier exported");
            Assert(result.Number("sessions")==1&&result.Number("agents")==1&&result.Number("active")==2,"merge segments, separate agent, deduplicate days");
            Assert(result.Number("messages")==2,"real messages only, long records bounded, legacy mirror ignored");
            Assert(result.Map("usage").Number("requests")==3&&result.Map("usage").Number("tokens")==267360,"duplicate response not counted in later segment");
            Assert(result.Number("agent_tokens")==386&&result.Map("usage").Number("cached")==252010,"agent split and valid cache");
            Assert(Math.Abs(result.Map("usage").Real("cache")-94.56)<.02,"input weighted cache ratio");
            Assert(((object[])result["models"]).Length==2&&((object[])result["projects"]).Length==2,"per model and duplicate folder labels kept separate");
            Assert(result.Map("limits").Map("primary").Number("remaining_percent")==86,"last available allowance");
            string key=today.ToString("yyyy-MM-dd",System.Globalization.CultureInfo.InvariantCulture);
            var note=result.Map("details").Map(key);
            int activeHour=DateTimeOffset.Parse("2026-12-16T06:40:00Z").LocalDateTime.Hour;
            var hours=(object[])note["hours"];var cachedHours=(object[])note["cached_hours"];
            Assert(hours.Length==24&&Convert.ToInt64(hours[activeHour])==266974&&Convert.ToInt64(cachedHours[activeHour])==252000,"local hour includes the two real responses and their cache");
            Assert(note.Number("messages")==2&&note.Number("sessions")==1&&note.Number("agents")==0&&note.Map("usage").Number("requests")==2,"daily drill-down matches conversation totals");
            var firstModel=(System.Collections.Generic.Dictionary<string,object>)((object[])result["models"])[0];
            var chartPoint=(object[])firstModel.Map("series")[key];
            Assert(Convert.ToInt64(chartPoint[0])==266974&&Convert.ToInt64(chartPoint[1])==252000,"chart has recorded total and cache by model and day");
            Assert(result.Number("agent_cached")==10&&result.Number("archived_sessions")==0,"agent cache is counted separately");
            book.IndexParts(other,new System.Collections.Generic.List<string>{agent},@"Z:\other\code","o3",true,true);
            var filtered=Json.Parse(Json.Dump(book.FilteredReport(0,0,today,false,23)));
            Assert(filtered.Number("archived_agents")==1&&filtered.Number("agents")==0&&filtered.Number("refresh")==23,"archive filter reports the hidden agent");
            Assert(filtered.Map("usage").Number("tokens")==266974&&filtered.Number("active")==1&&((object[])filtered["models"]).Length==1,"archived usage absent from totals, chart and active days");
            Assert(filtered.Map("details").Count==1&&filtered.Map("heat").Count==1&&((object[])filtered["projects"]).Length==2,"archived dates excluded without dropping project options");
            var onlyArchived=Json.Parse(Json.Dump(book.FilteredReport(2,0,today,false,0)));
            Assert(onlyArchived.Number("active")==0&&onlyArchived.Number("archived_agents")==1,"can restore a project containing only archived sessions");
            Assert(book.Poll(Json.Parse("{\"days\":4294967296,\"project\":0}"))==null,"reject truncated out-of-range filters");
            Assert(Json.Parse(Json.Dump(book.Report(0,7,today))).Map("usage").Number("requests")==2,"local seven day window");
            Assert(Json.Parse(Json.Dump(book.Report(0,30,today))).Map("usage").Number("requests")==3,"local thirty day window");
            Assert(Json.Parse(Json.Dump(book.Report(2,0,today))).Map("usage").Number("requests")==1,"single folder filter");
            var extra=response.Replace("02.000","07.000").Replace("test001","test003").Replace("8388587","10000001");
            File.AppendAllText(next,extra,utf8);
            book.IndexParts(Id,parts,@"Z:\private\code","old",false);
            Assert(Json.Parse(Json.Dump(book.Report(1,0,today))).Map("usage").Number("requests")==2,"ignore incomplete tail");
            File.AppendAllText(next,"\n",utf8);
            book.IndexParts(Id,parts,@"Z:\private\code","old",false);
            book.IndexParts(Id,parts,@"Z:\private\code","old",false);
            Assert(Json.Parse(Json.Dump(book.Report(1,0,today))).Map("usage").Number("requests")==3,"incremental updates without replay");
            File.WriteAllText(main,user+"\n",utf8);
            book.IndexParts(Id,parts,@"Z:\private\code","old",false);
            Assert(Json.Parse(Json.Dump(book.Report(1,0,today))).Number("messages")==1,"rebuild after edited earlier segment");
            Assert(book.Poll(Json.Parse("{\"days\":99,\"project\":-1}"))==null,"reject invalid filter");
        }finally{
            foreach(string name in new string[]{main,next,agent})if(File.Exists(name))File.Delete(name);
        }
    }
    static void Switching(){
        var root=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"switch-fixture-"+Guid.NewGuid().ToString("N"));
        var date=DateTimeOffset.FromUnixTimeMilliseconds(Convert.ToInt64(Id.Replace("-","").Substring(0,12),16)).ToLocalTime();
        var dir=Path.Combine(root,"sessions",date.ToString("yyyy'\\'MM'\\'dd",System.Globalization.CultureInfo.InvariantCulture));
        Directory.CreateDirectory(dir);
        var source=new Source(root);
        string other=Id.Replace("2222","4444");
        Func<string,string> file=id=>Path.Combine(dir,"rollout-2026-12-16T06-40-00-"+id+".jsonl");
        var utf8=new UTF8Encoding(false);
        var record=Ev("50.000",Info.Replace("8388587","8522074"))+"\n";
        try{
            File.WriteAllText(file(Id),Ev("02.000",Info)+"\n"+record.Substring(0,116),utf8);
            File.WriteAllText(file(other),Ev("03.000",Info.Replace("133487","111222"))+"\n",utf8);
            Stats first=source.Get(Id),second=source.Get(other);
            Assert(first.Context==133487&&second.Context==111222&&first.RouteTag()==3898299459U&&second.RouteTag()!=first.RouteTag(),"full local route discriminator even for matching suffixes");
            Assert(!Json.Dump(first.DisplayData()).Contains(Id)&&!Json.Dump(first.PublicData()).Contains("routeTag"),"no full ID in the renderer or cache tag in MCP");
            Assert(source.Get().Mode=="none"&&source.Get(other).History==second.History,"resume parsed history after home without replay");
            File.AppendAllText(file(Id),record.Substring(116),utf8);
            var third=source.Get(Id);
            Assert(third.History.Length==2&&third.History[0]==first.History[0]&&third.Total==8522074,"parked reader completes partial last row exactly once");
            File.WriteAllText(file(other),Ev("03.000",Info.Replace("133487","111333"))+"\n",utf8);
            File.SetLastWriteTimeUtc(file(other),DateTime.UtcNow.AddSeconds(-30));
            Assert(source.Get(other).Context==111333,"same-size replacement invalidates snapshot");
            File.Delete(file(Id));
            Assert(source.Get(Id).Context<0,"deleted thread cannot reuse counters");
            for(int i=0;i<12;i++){
                string id=Id.Replace("2222",i.ToString("x4"));
                File.WriteAllText(file(id),Ev("01.000",Info)+"\n",utf8);
                Assert(source.Get(id).History.Length==1,"read independent thread");
            }
            var parked=source.Get(other);
            for(int i=0;i<12;i++)source.Get(Id.Replace("2222",i.ToString("x4")));
            Assert(source.Get(other).History!=parked.History,"evict least recent reader");
            using(var signal=new System.Threading.AutoResetEvent(false))
            using(var watch=source.WatchRoute(delegate{signal.Set();})){
                Assert(watch!=null,"scoped route observer");
                File.WriteAllText(Path.Combine(root,".codex-global-state.sqlite-wal"),"commit",utf8);
                Assert(signal.WaitOne(1800),"wake on a settings WAL commit");
            }
        }finally{Directory.Delete(root,true);}
    }
    // Split even UTF-8 characters into single bytes and hold the second event
    // until the foreground has consumed the first. No network or real gateway.
    sealed class Drip : MemoryStream {
        public Action NextEvent;
        readonly int split;
        public Drip(string first,string rest):base(Encoding.UTF8.GetBytes(first+rest)){split=Encoding.UTF8.GetByteCount(first);}
        public override int Read(byte[] buffer,int offset,int count){
            if(Position==split&&NextEvent!=null){var next=NextEvent;NextEvent=null;next();}
            return base.Read(buffer,offset,Math.Min(count,1));
        }
    }
    static void Streaming(){
        const string begin="\uFEFF: keepalive\r\n\r\ndata: {\"choices\":[{\"delta\":{\"role\":\"assistant\",\"reasoning_content\":\"SKIP_ME\"}}]}\r\n\r\n"+
            "data: {\"choices\":[{\"delta\":{\"content\":\"月光\"}}]}\r\n\r\n";
        const string end="data: {\"choices\":[{\"index\":1,\"delta\":{\"content\":\"IGNORE\"}}]}\n\n"+
            "data: {\"choices\":[{\"delta\":{\"content\":\" 🌙\"},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]";
        const string list="{\"data\":[{\"id\":\"test\"}]}";
        var none=System.Threading.CancellationToken.None;
        string first=null;
        using(var drip=new Drip(begin,end)){
            var parsed=StudioPort.ReadEvents(drip,value=>{if(first==null)first=value;},none);
            Assert(first=="月光"&&parsed.Contains("月光 🌙")&&!parsed.Contains("SKIP_ME")&&!parsed.Contains("IGNORE"),"UTF-8 streaming and only first visible answer");
        }
        using(var drip=new Drip(begin,"data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"stop\"}]}\n\n")){
            Assert(StudioPort.ReadEvents(drip,null,none).Contains("月光"),"final stop without done marker");
        }
        foreach(var nl in new[]{"\r\n","\n","\r"}){
            var multiline=String.Join(nl,new[]{"event: message","id: 1","data: {\"choices\":[",
                "data: {\"index\":1,\"delta\":{\"content\":\"hidden choice\"}},",": keepalive",
                "data:{\"index\":0,\"delta\":{\"content\":\"海面 🌊\"}}]}","","data: [DONE]",""});
            using(var drip=new Drip(begin,multiline)){
                string output=StudioPort.ReadEvents(drip,null,none);
                Assert(output.Contains("月光海面 🌊")&&!output.Contains("hidden choice"),"multiline SSE event, bytewise line endings and reordered choices");
            }
        }
        foreach(var invalid in new[]{begin,begin+"data: {\"error\":{}}\n\ndata: [DONE]",begin+"data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"length\"}]}\n\n",
            begin+"data: {\"choices\":[{\"delta\":{\"content\":\""+new string('x',16001)+"\"}}]}\n\ndata: [DONE]",
            begin+"data: "+new string(' ',33000)+"\ndata: "+new string(' ',33000)+"\n\ndata: [DONE]",
            new string('x',65537), "data: [DONE]"}){
            bool refused=false;
            try{using(var stream=new MemoryStream(Encoding.UTF8.GetBytes(invalid)))StudioPort.ReadEvents(stream,null,none);}
            catch(InvalidDataException){refused=true;}
            Assert(refused,"incomplete, invalid or oversized stream cannot become a completed turn");
        }
        int posts=0,reads=0;
        bool streamed=false,canceled=false;
        using(var started=new System.Threading.ManualResetEvent(false))
        using(var resume=new System.Threading.ManualResetEvent(false))
        using(var completed=new System.Threading.ManualResetEvent(false))
        using(var port=new StudioPort((provider,path,body,token,events)=>{
            if(path=="models")return list;
            posts++;
            streamed=events!=null&&Object.Equals(Json.Parse(body).Value("stream"),true);
            using(var drip=new Drip(begin,end)){
                drip.NextEvent=delegate{
                    started.Set();
                    System.Threading.WaitHandle.WaitAny(new System.Threading.WaitHandle[]{token.WaitHandle,resume},3500);
                    canceled=token.IsCancellationRequested;
                };
                try{return events(drip);}finally{completed.Set();}
            }
        })){
            port.Execute(Json.Parse("{\"action\":\"models\"}"));
            var call=Json.Parse("{\"id\":1,\"action\":\"chat\",\"model\":\"test\",\"text\":\"fixture\",\"target\":\"zh\",\"stream\":true}");
            Func<System.Collections.Generic.Dictionary<string,object>> read=delegate{reads++;return call;};
            Assert(port.Poll(1,read)==null&&started.WaitOne(2500)&&streamed,"one trusted streaming call starts");
            var pending=Json.Parse(Json.Dump(port.Poll(1,read))).Map("result");
            Assert(pending.Str("code")=="progress"&&pending.Str("text")=="月光"&&port.Poll(1,read)==null,"partial delivery only once");
            resume.Set();
            object final=null;
            for(int i=0;i<250&&final==null;i++){
                var next=port.Poll(1,read);
                if(next!=null&&Json.Parse(Json.Dump(next)).Map("result").Str("code")=="ready")final=next;
                System.Threading.Thread.Sleep(4);
            }
            Assert(final!=null&&Json.Dump(final).Contains("月光 🌙")&&posts==1&&reads==1,"one completion, no duplicate posts");
            resume.Reset();started.Reset();completed.Reset();
            call["id"]=2;
            port.Poll(2,read);
            Assert(started.WaitOne(2500),"next stream starts independently");
            port.Poll(0,null);
            Assert(completed.WaitOne(2500)&&canceled&&port.Poll(2,read)==null&&reads==2&&posts==2,"cancel disconnects and rejects stale progress");
        }
        posts=0;
        using(var port=new StudioPort((provider,path,body,token,events)=>{
            if(path=="models")return list;
            posts++;streamed=events!=null&&Object.Equals(Json.Parse(body).Value("stream"),true);
            return "{\"choices\":[{\"message\":{\"content\":\"full\"}}]}";
        })){
            port.Execute(Json.Parse("{\"action\":\"models\"}"));
            var call=Json.Parse("{\"action\":\"translate\",\"model\":\"test\",\"text\":\"fixture\",\"target\":\"zh\",\"stream\":true}");
            Assert(Json.Dump(port.Execute(call)).Contains("full")&&posts==1&&streamed,"JSON response to streaming request does not resubmit");
            call["stream"]=false;
            Assert(Json.Dump(port.Execute(call)).Contains("full")&&posts==2&&!streamed,"non-streaming compatibility mode");
        }
    }
    static void Journal(){
        var root=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"book-fixture-"+Guid.NewGuid().ToString("N"));
        string file=Path.Combine(root,"journal-lines.json");
        var book=new JournalBook(root);
        try{
            int gets=0,posts=0;
            string payload=null;
            Func<string,string,string> mock=delegate(string path,string body){
                if(path=="models"&&body==null){
                    gets++;
                    return "{\"data\":[{\"id\":\"first/m\"},{\"id\":\"second/m\"},{\"id\":\"first/m\"},{\"id\":\"http://bad\"},{\"id\":\"../oops\"},{\"id\":\"<script>\"}]}";
                }
                if(path!="chat/completions")throw new InvalidOperationException();
                posts++;payload=body;
                return "{\"choices\":[{\"message\":{\"content\":\"  龙龙记下了 {count} 次请求。 \"}}]}";
            };
            var studio=new StudioPort(mock);
            var action=Json.Parse("{\"id\":1,\"action\":\"enhance\",\"model\":\"first/m\",\"target\":\"zh\",\"text\":\"synthetic prompt\",\"draft\":\"DO_NOT_READ\",\"thread\":\"private\"}");
            Assert(studio.Poll(0,null)==null && Json.Parse(Json.Dump(studio.Execute(action))).Str("code")=="route"&&gets+posts==0,"no automatic requests or arbitrary model names");
            Assert(Json.Parse(Json.Dump(studio.Execute(Json.Parse("{\"action\":\"models\"}")))).Str("code")=="listed"&&gets==1,"studio loads a filtered route list");
            action["provider"]="ollama";
            Assert(Json.Parse(Json.Dump(studio.Execute(action))).Str("code")=="route"&&posts==0,"a listed model is scoped to one provider");
            action["provider"]="magpie";
            int reads=0;
            Func<System.Collections.Generic.Dictionary<string,object>> read=delegate {reads++;return action;};
            object result=null;
            for(int n=0;n<100&&result==null;n++){result=studio.Poll(1,read);System.Threading.Thread.Sleep(5);}
            Assert(studio.Poll(1,read)!=null&&posts==1&&reads==1&&payload.Contains("synthetic prompt")&&!payload.Contains("private")&&!payload.Contains("DO_NOT_READ"),"one explicit preview, no other fields");
            Assert(Json.Parse(Json.Dump(result)).Map("result").Str("code")=="ready","studio response returns plain text");
            action["action"]="translate";action["text"]=new string('a',8001);
            Assert(Json.Parse(Json.Dump(studio.Execute(action))).Str("code")=="invalid"&&posts==1,"oversized requests stay local");
            var chat=Json.Parse("{\"action\":\"chat\",\"style\":\"pure\",\"model\":\"first/m\",\"target\":\"zh\",\"text\":\"NEXT\",\"history\":[{\"question\":\"PREVIOUS\",\"answer\":\"REPLY\",\"role\":\"system\"}]}");
            var chatReply=Json.Parse(Json.Dump(studio.Execute(chat)));
            var chatMessages=(object[])Json.Parse(payload).Value("messages");
            Assert(chatReply.Str("code")=="ready"&&chatMessages.Length==4&&Json.Dump(chatMessages[1]).Contains("\"user\"")&&Json.Dump(chatMessages[2]).Contains("\"assistant\""),"side chat accepts only complete user/reply pairs");
            chat["history"]=new object[4];
            Assert(Json.Parse(Json.Dump(studio.Execute(chat))).Str("code")=="invalid"&&posts==2,"side chat bounds the previous turns");
            gets=posts=0;payload=null;
            var port=new JournalPort(book,mock);
            var idle=Json.Parse("{}");
            Assert(port.Poll(null)==null,"inactive journal does not poll");
            var initial=Json.Parse(Json.Dump(port.Poll(idle)));
            Assert(((object[])initial.Map("book").Value("entries")).Length==0&&!File.Exists(file)&&gets+posts==0,"empty library without file creation or gateway call");
            Assert(JournalBook.Valid("gpt","rest","今天是休息日。")&&JournalBook.Valid("gemini","peak","{hour} 画了 {peak} 颗星。"),"rest and two-slot quotes");
            Assert(!JournalBook.Valid("gpt","streak","{count} 次")&&!JournalBook.Valid("bot","calls","{count}")&&!JournalBook.Valid("gpt","calls","没有数字"),"reject incompatible fields");
            Assert(!JournalBook.Valid("gpt","rest","<script>")&&!JournalBook.Valid("gpt","rest","https://bad")&&!JournalBook.Valid("gpt","rest",".\n.")&&!JournalBook.Valid("gpt","rest",new string('x',97)),"short plain lines only");
            Assert(book.Append("gpt","calls"," 收到 {count} 次请求。 ")=="saved","save manual line");
            Assert(book.Append("gpt","calls","收到 {count} 次请求。")=="duplicate","deduplicate after trim");
            Assert(book.Append("claude","output","输出了 {output} 个 Token。")=="saved","second atomic append");
            Assert(((object[])Json.Parse(Json.Dump(book.Snapshot())).Value("entries")).Length==2,"personal library can be reloaded");
            var create=Json.Parse("{\"action\":\"make\",\"id\":1,\"actor\":\"gpt\",\"topic\":\"calls\",\"model\":\"first/m\",\"text\":\"PRIVATE_PROMPT\",\"usage\":1234567,\"project\":\"SECRET\"}");
            Assert(Json.Parse(Json.Dump(port.Execute(create))).Str("code")=="route"&&posts==0,"model has to be listed first");
            var models=Json.Parse(Json.Dump(port.Execute(Json.Parse("{\"action\":\"models\"}"))));
            Assert(gets==1&&models.Str("code")=="listed"&&((object[])models.Value("models")).Length==2,"filter gateway catalogue by exact id");
            for(int i=0;i<20;i++)port.Poll(create);
            System.Collections.Generic.Dictionary<string,object> reply=null;
            for(int i=0;i<200&&reply==null;i++){
                System.Threading.Thread.Sleep(5);
                reply=Json.Parse(Json.Dump(port.Poll(create))).Map("result");
            }
            Assert(reply.Str("code")=="written"&&reply.Str("text")=="龙龙记下了 {count} 次请求。"&&posts==1,"one generation per click even across polls");
            Assert(payload.Contains("{count}")&&payload.Contains("first/m")&&!payload.Contains("PRIVATE_PROMPT")&&!payload.Contains("1234567")&&!payload.Contains("SECRET")&&!payload.Contains("收到"),"only the static template reaches MAGPIE");
            Assert(!File.ReadAllText(file).Contains("龙龙"),"generation is a draft, never auto-saved");
            port.Poll(idle);port.Poll(create);
            Assert(posts==1,"delayed requests do not retry a completed id");
            var save=Json.Parse("{\"action\":\"save\",\"id\":2,\"actor\":\"gpt\",\"topic\":\"calls\",\"text\":\"龙龙记下了 {count} 次请求。\"}");
            object update=null;
            for(int i=0;i<200;i++){
                System.Threading.Thread.Sleep(5);
                update=port.Poll(save);
                if(Json.Parse(Json.Dump(update)).Map("result")!=null)break;
            }
            var saved=Json.Parse(Json.Dump(update));
            Assert(saved.Map("result").Str("code")=="saved"&&((object[])saved.Map("book").Value("entries")).Length==3&&gets+posts==2,"saving refreshes the library offline");
            create["topic"]="cache";
            Assert(Json.Parse(Json.Dump(port.Execute(create))).Str("code")=="format","ignore mismatched model output");
            var other=new JournalPort(book,delegate{throw new System.Net.WebException("PRIVATE_ERROR");});
            var offline=Json.Dump(other.Execute(Json.Parse("{\"action\":\"models\"}")));
            Assert(offline.Contains("offline")&&!offline.Contains("PRIVATE_ERROR"),"no raw network errors in renderer");
            File.WriteAllText(file,"broken");
            Assert(book.Append("gpt","calls","记录 {count} 次。")=="book"&&File.ReadAllText(file)=="broken","preserve a malformed file");
            Assert(Json.Parse(Json.Dump(book.Snapshot())).Str("error")=="book","broken library reported");
            File.WriteAllText(file,new string('x',65537));
            Assert(book.Append("gpt","rest","休息。")=="book","honour library file limit");
            File.WriteAllText(file,"{\"schema\":1,\"entries\":[{\"actor\":\"gpt\",\"topic\":\"rest\",\"text\":\"hi\",\"extra\":\"bad\"}]}");
            Assert(Json.Parse(Json.Dump(book.Snapshot())).Str("error")=="book","unknown fields cannot enter the renderer");
        }finally{
            if(File.Exists(file))File.Delete(file);
            if(Directory.Exists(root))Directory.Delete(root);
        }
    }
    static void Main() {
        Switching();
        Journal();
        Streaming();
        Overview();
        var p=new UsageParser();
        p.Accept(Ev("00.000","{\"type\":\"task_started\"}"));
        Assert(p.Data.TurnState=="working","companion activity from event type");
        p.Accept(Item());
        p.Accept(Row("04.970","token_usage_record",Record));
        var a=p.Data;
        Assert(a.Total==8388587 && a.Context==133487,"usage before tool results");
        p.Accept(Ev("50.000",Info));
        Assert(a.Window==258400 && a.Window-a.Context==124913,"context window");
        Assert(a.Input==8360053 && a.Cached==8236290 && a.Output==28534 && a.Reasoning==3458,"cached and reasoning subsets");
        Assert(a.Total==a.Input+a.Output,"no double counting");
        Assert(a.RecentInput==133201 && a.RecentOutput==286 && a.RecentCached<0,"latest request counts");
        p.Accept(Ev("53.000","{\"type\":\"task_complete\",\"last_agent_message\":null,\"time_to_first_token_ms\":8440}"));
        Assert(a.FirstMs==8440 && a.FirstAt>0,"first token delay only from completed turns");
        Assert(a.TurnState=="done" && a.TurnAt==a.FirstAt,"celebrate only a completed turn");
        p.Accept(Ev("54.000","{\"type\":\"turn_aborted\"}"));
        p.Accept(Ev("52.000","{\"type\":\"task_complete\"}"));
        Assert(a.TurnState=="stopped","older events cannot celebrate an aborted turn");
        Assert(UsageParser.SanitizeName("<b>test</b>")=="" && UsageParser.SanitizeName("gpt-6.3-astra")=="gpt-6.3-astra","safe model label");
        Assert(Format.Pct(a.ContextPct)=="52%" && Format.Pct(a.CachePct,true)=="98.5%","reference ratios");
        Assert(Format.Short(a.Total)=="8.39M","number formatting");
        Assert(a.SpeedMs==3970 && a.SpeedTokens==286 && Format.Rate(a)=="72.0","ignore tool wait time");
        Assert(Format.QuotaPct(a.Primary)=="86%" && Format.QuotaPct(a.Secondary)=="98%","remaining allowance");
        Assert(a.Primary.Label(true)=="5h" && a.Secondary.Label(true)=="周","window labels");
        p.Accept(Ev("50.200",Info));
        Assert(a.SpeedMs==3970,"duplicate token count");
        Assert(a.History.Length==1 && a.History[0].at_ms==Json.TimeMs("2026-12-16T06:40:04.970Z"),"record plus delayed counts is one request");
        Assert(a.History[0].tokens==133487 && a.History[0].cached==null,"history uses the request and preserves unavailable fields");
        var paired=new UsageParser();
        paired.Accept(Row("01.000","token_usage_record",Record));
        paired.Accept(Ev("02.000",Info.Replace("8388587","5999000")));
        paired.Accept(Ev("03.000",Info.Replace("8388587","5999000")));
        Assert(paired.Data.History.Length==1,"same request with two different aggregate counters and a quota refresh");
        paired.Accept(Row("04.000","token_usage_record",Record.Replace("8388587","8522074")));
        paired.Accept(Ev("05.000",Info.Replace("8388587","6132487")));
        Assert(paired.Data.History.Length==2,"next record is a distinct request even with identical token sizes");
        paired.Accept(Ev("06.000",Info.Replace("8388587","6133000").Replace(Last,"{\"input_tokens\":0,\"output_tokens\":0,\"total_tokens\":70000}")));
        Assert(paired.Data.Context==70000&&paired.Data.History.Length==2,"a checkpoint changes the context without counting another request");
        Assert(!Json.Dump(a.PublicData()).Contains("trend") && !Json.Dump(a.PublicData()).Contains("History"),"no series in MCP response");
        var display=Json.Parse(Json.Dump(a.DisplayData()));
        Assert(((object[])display.Map("signals").Value("speeds")).Length==1 && ((object[])display.Map("signals").Value("quota")).Length>0 && !Json.Dump(a.PublicData()).Contains("signals"),"only the local display receives timed samples");
        Assert(display.Map("summary").Map("context").Number("used")==133487 && ((object[])display["trend"]).Length==1,"renderer has counters and history");
        var growth=new UsageParser();
        growth.Accept(Ev("01.000",Info));
        var frozen=growth.Data.Copy();
        for(int i=1;i<=75;i++){
            string info=Info.Replace("8388587",(8388587+133487*i).ToString());
            growth.Accept(Ev("02."+i.ToString("000"),info));
            growth.Accept(Ev("02."+i.ToString("000"),info));
        }
        Assert(frozen.History.Length==1 && growth.Data.History.Length==60,"history is bounded, identical sized requests count once per new total");
        Assert(growth.Data.History[0].at_ms==Json.TimeMs("2026-12-16T06:40:02.016Z"),"evict oldest points first");
        growth.Accept(Ev("02.500",Info.Replace("8388587","133487")));
        Assert(growth.Data.History[59].tokens==133487,"counter reset does not produce a negative delta");
        growth.Accept(Ev("03.000",Info.Replace(Last,"null")));
        growth.Accept(Ev("04.000",Info.Replace(Last,"{\"total_tokens\":999}")));
        Assert(growth.Data.History[59].at_ms==Json.TimeMs("2026-12-16T06:40:02.500Z"),"totals without a valid last request are not points");
        p.Accept(Ev("50.300","{\"type\":\"token_count\",\"info\":null,\"rate_limits\":{\"limit_id\":\"other\",\"primary\":{\"used_percent\":80}}}"));
        Assert(a.Primary.Remaining==86 && a.Window==258400,"missing usage and unrelated rate limits");
        p.Accept(Ev("50.700","{\"type\":\"token_count\",\"info\":null,\"rate_limits\":{\"primary\":{\"used_percent\":100,\"resets_at\":1}}}"));
        Assert(a.Primary.Expired && a.Secondary==null && Format.QuotaPct(a.Primary)=="—","expired and absent quota");
        p.Accept(Ev("50.800","{\"type\":\"token_count\",\"info\":"));
        p.Accept("broken data");
        Assert(a.Total==8388587,"malformed line ignored");
        p.Accept(Row("51.000","response_item","{\"type\":\"message\",\"role\":\"user\",\"content\":[{\"text\":"+Json.Dump(Info)+"}]}"));
        Assert(a.Primary.Expired,"nested content ignored");
        p=new UsageParser();
        p.Accept(Ev("01.000","{\"type\":\"task_started\"}"));
        p.Accept(Row("04.970","response_item","{\"type\":\"function_call\"}"));
        p.Accept(Row("49.900","response_item","{\"type\":\"function_call_output\"}"));
        p.Accept(Ev("50.000",Info));
        Assert(p.Data.SpeedMs==3970,"legacy response elapsed");
        Assert(Source.IdForRoute("{\"route\":\"/local/"+Id+"?x=1\"}")==Id,"route query");
        Assert(Source.IdForRoute("{\"route\":\"/settings\"}")==null,"no thread fallback on settings");
        Assert(Source.IdForRoute("{\"route\":\"/local/../../other\"}")==null,"non-GUID route");
        Assert(Format.Number(-1)=="—" && Format.Short(12345678901L)=="12.3B" && Format.Short(0)=="0","empty and large counts");
        Assert(Format.Pct(0.3)=="<1%" && Format.Pct(99.98)==">99%","near-limit rounding");
        string f=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"reader-fixture.jsonl");
        try {
            var reader=new RolloutReader();
            var utf8=new UTF8Encoding(false);
            string row=Ev("50.000",Info);
            File.WriteAllText(f,new string('a',600000)+"\n"+Item()+"\n"+Row("04.970","token_usage_record",Record)+"\r\n"+row.Substring(0,117),utf8);
            var first=reader.Read(f);
            Assert(first.Window<0 && first.Total==8388587,"partial record and large prefix");
            File.AppendAllText(f,row.Substring(117)+"\n",utf8);
            var second=reader.Read(f);
            Assert(second.Window==258400 && second.SpeedMs==3970,"incremental complete line");
            Assert(first.Window<0 && reader.Read(f).Window==258400,"snapshot isolation, no duplicate replay");
            Assert(reader.Read(f).History.Length==1 && first.History.Length==1,"incremental reads do not insert duplicates");
            File.WriteAllText(f,Ev("59.000",Info.Replace("133487","12000").Replace("258400","64000"))+"\n",utf8);
            Assert(reader.Read(f).Context==12000,"truncate and compact");
            Assert(reader.Read(f).History.Length==1 && reader.Read(f).History[0].tokens==12000,"truncation discards old trend");
            File.WriteAllText(f,Ev("01.000",Info)+"\n"+new string('b',850000)+"\n",utf8);
            Assert(new RolloutReader().Read(f).Window==258400,"look back beyond initial segment");
            File.WriteAllText(f,Ev("01.000",Info)+"\n"+new string('b',850000)+"\n"+Ev("50.000",Info.Replace("8388587","8522074"))+"\n",utf8);
            Assert(new RolloutReader().Read(f).History.Length==2,"backfill before a large tool response on initial open");
            File.WriteAllText(f,Ev("01.000","{\"type\":\"task_complete\",\"time_to_first_token_ms\":1250}")+"\n"+
                Ev("02.000","{\"type\":\"task_started\"}")+"\n"+new string('b',850000)+"\n"+row+"\n",utf8);
            var active=new RolloutReader().Read(f);
            Assert(active.TurnState=="working" && active.FirstMs==1250,"recover current task and prior timing on a long thread");
        } finally {if(File.Exists(f)) File.Delete(f);}
        var prefs=new Preferences();
        var r=Layout.Position(1134,979,prefs,522);
        Assert(r.X>432 && r.X+r.Width<824 && r.Above && r.PanelY+522<r.Y,"measured composer gap");
        prefs.Dock(true);r=Layout.Position(1134,979,prefs,522);
        Assert(r.X>310 && r.X+r.Width<995 && !r.Above && r.PanelY>=r.Y+r.Height+5,"title bar gap");
        foreach(int w in new int[]{324,500,712,943,1024,1134,1366,1900,4120}) {
            foreach(int h in new int[]{205,360,525,830,1000}) {
                foreach(bool top in new bool[]{false,true}) {
                    prefs.Dock(top);
                    r=Layout.Position(w,h,prefs,522);
                    Assert(r.X>=0 && r.X+r.Width<=w && r.PanelX>=0 && r.PanelX+344*r.PanelScale<=w && r.PanelY>=0 && r.PanelY+522*r.PanelScale<=h,"bounded scaling");
                }
            }
        }
        var editor=Anchor.Inside(474,919,712,40,474,false);
        var dock=Layout.Position(1707,1019,new Preferences(),526,editor);
        Assert(dock.X>=474 && dock.X+dock.Width<1186 && dock.Y>919 && dock.Y+dock.Height<959,"inside maximized editor");
        Assert(Anchor.Inside(474,919,712,40,1140,false)==null,"avoid a long draft");
        var safe=Layout.Position(1707,1019,new Preferences(),526,Anchor.Gap(567,945,981));
        Assert(safe.X>567 && safe.X+safe.Width<945 && safe.Y>=967 && safe.Y+safe.Height<=995,"avoid model and permissions");
        Assert(Anchor.Gap(567,630,981)==null,"safe fallback for cramped controls");
        Console.WriteLine(count+" assertions passed.");
    }
}
