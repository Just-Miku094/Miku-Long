using System;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Threading;
using System.Net;
using Obj = System.Collections.Generic.Dictionary<string,object>;

namespace Longlong {
    // Shared between installations. No paths or commands are taken from the renderer.
    internal sealed class JournalBook {
        const int Limit=65536, Capacity=160;
        readonly string path;
        static readonly UTF8Encoding Utf8=new UTF8Encoding(false,true);
        internal static readonly Dictionary<string,string> Actors=new Dictionary<string,string>{
            {"gpt","GPT 龙，温柔细心，喜欢把星星夹进书签"},
            {"gemini","哈吉咪，好奇活泼，喜欢给小事画涂鸦"},
            {"claude","克劳德，优雅坚强，爱把小事整理成工作笔记"},
            {"deepseek","大肥鱼，慢悠悠，喜欢用吃饭和午睡打比方"}
        };
        internal static readonly Dictionary<string,string> Topics=new Dictionary<string,string>{
            {"any","随时能读的暖心随笔，不提用量，不用占位符"},
            {"rest","今天没有用量记录，不用占位符"},
            {"messages","消息有 {msgs} 条，尚无用量记录"},
            {"peak","用量最高的时段是 {hour}，该时段用了 {peak} 个 Token"},
            {"cache","缓存命中率为 {cache}，已有百分号，命中 {cached} 个 Token"},
            {"agents","有 {agents} 个子智能体"},
            {"calls","今天共有 {count} 次请求"},
            {"output","输出了 {output} 个 Token"},
            {"streak","连续 {days} 天有记录"}
        };
        static readonly Regex Slot=new Regex(@"\{[a-z]+\}");
        static readonly Regex Unsafe=new Regex(@"[<>\p{Cc}\p{Cf}\u2028\u2029\u0060]|(?:https?|file|data|javascript):|www\.|^\s*[/\\]",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant);
        internal JournalBook():this(Preferences.Folder){}
        internal JournalBook(string folder){path=Path.Combine(folder,"journal-lines.json");}
        internal static bool Valid(string actor,string topic,string line) {
            if(actor==null||topic==null||!Actors.ContainsKey(actor)||!Topics.ContainsKey(topic)||
               String.IsNullOrWhiteSpace(line)||line.Length>96||Unsafe.IsMatch(line))return false;
            string rest=Slot.Replace(line,"");
            if(rest.Contains("{")||rest.Contains("}")||String.IsNullOrWhiteSpace(rest))return false;
            try{Utf8.GetByteCount(line);}catch(EncoderFallbackException){return false;}
            var slots=Slot.Matches(line);
            foreach(Match m in slots)if(!Topics[topic].Contains(m.Value))return false;
            return topic=="rest"||topic=="any"||slots.Count!=0;
        }
        // A corrupted file is never replaced by an empty one.
        string Read(List<Obj> lines) {
            try {
                var info=new FileInfo(path);
                if(!info.Exists)return null;
                if((info.Attributes&FileAttributes.ReparsePoint)!=0||info.Length>Limit)return "book";
                byte[] bytes=new byte[Limit+1];
                int length=0,read;
                using(var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read|FileShare.Delete)){
                    while(length<bytes.Length&&(read=stream.Read(bytes,length,bytes.Length-length))>0)length+=read;
                }
                if(length>Limit)return "book";
                var doc=Json.Parse(Utf8.GetString(bytes,0,length).TrimStart('\uFEFF'));
                var items=doc.Value("entries") as object[];
                if(doc.Number("schema")!=1||doc.Count!=2||items==null||items.Length>Capacity)return "book";
                foreach(var item in items){
                    var row=item as Obj;
                    if(row==null||row.Count!=3||!Valid(row.Str("actor"),row.Str("topic"),row.Str("text")))return "book";
                    lines.Add(row);
                }
                return null;
            }catch(Exception){return "book";}
        }
        internal string Stamp(){
            try{
                var info=new FileInfo(path);
                return info.Exists?info.LastWriteTimeUtc.Ticks+"."+info.Length:"empty";
            }catch(Exception){return "error";}
        }
        internal object Snapshot(){
            var lines=new List<Obj>();
            var error=Read(lines);
            if(error!=null)lines.Clear();
            return new {entries=lines,error=error};
        }
        internal string Append(string actor,string topic,string text) {
            text=(text??"").Trim();
            if(!Valid(actor,topic,text))return "invalid";
            try{
                using(var mutex=new Mutex(false,@"Local\MikuLong.JournalBook.v1")){
                    try{if(!mutex.WaitOne(2500))return "busy";}catch(AbandonedMutexException){}
                    string temp=null;
                    try{
                        string before=Stamp();
                        var lines=new List<Obj>();
                        var error=Read(lines);
                        if(error!=null)return error;
                        foreach(var row in lines)if(row.Str("actor")==actor&&row.Str("topic")==topic&&row.Str("text")==text)return "duplicate";
                        if(lines.Count>=Capacity)return "full";
                        lines.Add(new Obj{{"actor",actor},{"topic",topic},{"text",text}});
                        string json=Json.Dump(new {schema=1,entries=lines});
                        if(Utf8.GetByteCount(json)>Limit)return "full";
                        Directory.CreateDirectory(Path.GetDirectoryName(path));
                        temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
                        using(var file=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                        using(var writer=new StreamWriter(file,Utf8))writer.Write(json);
                        if(before!=Stamp())return "busy";
                        if(File.Exists(path))File.Replace(temp,path,null);else File.Move(temp,path);
                        return "saved";
                    }finally{
                        mutex.ReleaseMutex();
                        if(temp!=null&&File.Exists(temp))File.Delete(temp);
                    }
                }
            }catch(Exception){return "write";}
        }
    }

    internal sealed class JournalPort {
        readonly JournalBook book;
        readonly Func<string,string,string> send;
        readonly HashSet<string> routes=new HashSet<string>(StringComparer.Ordinal);
        readonly object gate=new object();
        bool pending;
        long last;
        object result;
        string stamp;
        DateTime next;
        static readonly Regex Model=new Regex(@"\A[A-Za-z0-9][A-Za-z0-9@+_.:/-]{0,190}\z",RegexOptions.CultureInvariant);
        internal static bool ValidModel(string id){
            return id!=null&&Model.IsMatch(id)&&!id.Contains("://")&&!id.Contains("..");
        }
        internal JournalPort():this(new JournalBook(),Transport){}
        internal JournalPort(JournalBook book,Func<string,string,string> send){this.book=book;this.send=send;}

        // Fixed loopback endpoint. No credentials, environment proxies, redirects,
        // or other endpoints. The journal builds its own metadata-only prompt.
        // Studio sends editor text only through a separate, explicit user action.
        internal static string Transport(string path,string body){
            return LocalTransport("magpie",path,body);
        }
        // Only user-selected local providers. RPC callers cannot supply a URL,
        // port, proxy or HTTP headers. The journal always stays on MAGPIE.
        internal static string LocalTransport(string provider,string path,string body){
            return LocalTransport(provider,path,body,CancellationToken.None,null);
        }
        internal static string LocalTransport(string provider,string path,string body,CancellationToken token,Func<Stream,string> events){
            token.ThrowIfCancellationRequested();
            string origin;
            switch(provider){
                case "magpie":origin="http://127.0.0.1:3425/v1/";break;
                case "ollama":origin="http://127.0.0.1:11434/v1/";break;
                case "lmstudio":origin="http://127.0.0.1:1234/v1/";break;
                case "vllm":origin="http://127.0.0.1:8000/v1/";break;
                default:throw new InvalidOperationException();
            }
            if(path!=(body==null?"models":"chat/completions"))throw new InvalidOperationException();
            int limit=body==null?524288:65536;
            var req=(HttpWebRequest)WebRequest.Create(origin+path);
            req.Method=body==null?"GET":"POST";
            req.Accept=events==null?"application/json":"text/event-stream, application/json";
            req.AllowAutoRedirect=false;req.Proxy=null;req.UseDefaultCredentials=false;
            req.KeepAlive=false;req.Timeout=req.ReadWriteTimeout=body==null?6000:30000;
            using(token.Register(req.Abort))
            using(var timer=new Timer(delegate{req.Abort();},null,events==null?req.Timeout:90000,Timeout.Infinite)){
                token.ThrowIfCancellationRequested();
                if(body!=null){
                    byte[] data=Encoding.UTF8.GetBytes(body);
                    req.ContentType="application/json; charset=utf-8";req.ContentLength=data.Length;
                    using(var s=req.GetRequestStream())s.Write(data,0,data.Length);
                }
                using(var reply=(HttpWebResponse)req.GetResponse()){
                    if(reply.StatusCode!=HttpStatusCode.OK)throw new InvalidDataException();
                    // Services which return a JSON completion even for stream=true
                    // stay on the same request. Never resubmit a billable call.
                    if(events!=null&&String.Equals((reply.ContentType??"").Split(';')[0].Trim(),"text/event-stream",StringComparison.OrdinalIgnoreCase)){
                        if(reply.ContentLength>StudioPort.StreamLimit)throw new InvalidDataException();
                        using(var stream=reply.GetResponseStream())return events(stream);
                    }
                    if(reply.ContentLength>limit)throw new InvalidDataException();
                    using(var stream=reply.GetResponseStream())
                    using(var memory=new MemoryStream()){
                        byte[] buf=new byte[8192];int read;
                        while((read=stream.Read(buf,0,buf.Length))>0){
                            if(memory.Length+read>limit)throw new InvalidDataException();
                            memory.Write(buf,0,read);
                        }
                        return new UTF8Encoding(false,true).GetString(memory.ToArray());
                    }
                }
            }
        }
        internal object Execute(Obj request){
            string action=request.Str("action"),actor=request.Str("actor"),topic=request.Str("topic");
            try{
                if(action=="save")return new {code=book.Append(actor,topic,request.Str("text"))};
                if(action=="models"){
                    routes.Clear();
                    var data=Json.Parse(send("models",null)).Value("data") as object[];
                    if(data!=null)foreach(var row in data){
                        string id=(row as Obj).Str("id");
                        if(ValidModel(id))routes.Add(id);
                        if(routes.Count>=500)break;
                    }
                    return new {code=routes.Count==0?"empty":"listed",models=new List<string>(routes)};
                }
                string model=request.Str("model");
                if(action!="make"||!routes.Contains(model))return new {code="route"};
                if(actor==null||topic==null||!JournalBook.Actors.ContainsKey(actor)||!JournalBook.Topics.ContainsKey(topic))return new {code="invalid"};
                string prompt="给编程桌宠的每日手记写一句简体中文短句。你是"+JournalBook.Actors[actor]+"。"
                    +"事实是「"+JournalBook.Topics[topic]+"」。用第一人称写得自然、有画面感，保留原样的花括号占位符，不填数字，不编造其他事实。"
                    +"只输出这句话，不超过 36 个汉字，不加引号、解释或格式。";
                string body=Json.Dump(new {model=model,messages=new[]{new {role="user",content=prompt}},stream=false,max_tokens=384});
                var choices=Json.Parse(send("chat/completions",body)).Value("choices") as object[];
                var message=choices!=null&&choices.Length>0?(choices[0] as Obj).Map("message"):null;
                string line=(message.Str("content")??"").Trim().Trim('"','“','”','「','」').Trim();
                if(!JournalBook.Valid(actor,topic,line))return new {code="format"};
                foreach(Match slot in Regex.Matches(JournalBook.Topics[topic],@"\{[a-z]+\}"))
                    if(!line.Contains(slot.Value))return new {code="format"};
                return new {code="written",text=line};
            }catch(WebException ex){
                var reply=ex.Response as HttpWebResponse;
                if(reply!=null)using(reply){
                    int status=(int)reply.StatusCode;
                    return new {code=status==401||status==403?"auth":status==429?"limit":"failed"};
                }
                return new {code=ex.Status==WebExceptionStatus.Timeout||ex.Status==WebExceptionStatus.RequestCanceled?"timeout":"offline"};
            }catch(Exception){return new {code="failed"};}
        }

        // Polling is frequent. A user gesture gets exactly one monotonically
        // increasing id, and its result stays available until acknowledged.
        internal object Poll(Obj request){
            if(request==null)return null;
            long id=request.Number("id",0);
            object reply=null,snapshot=null;
            bool reload=false;
            lock(gate){
                if(id>last&&!pending){
                    last=id;pending=true;result=null;
                    ThreadPool.QueueUserWorkItem(delegate{
                        object done=Execute(request);
                        lock(gate){result=done;pending=false;}
                    });
                }
                if(id==last&&id>0&&!pending&&result!=null){
                    reply=result;
                    reload=request.Str("action")=="save";
                }
                if(id==0&&!pending)result=null;
            }
            if(reload||DateTime.UtcNow>=next){
                next=DateTime.UtcNow.AddSeconds(1);
                string current=book.Stamp();
                if(reload||stamp!=current){
                    stamp=current;
                    snapshot=book.Snapshot();
                }
            }
            if(snapshot==null&&reply==null)return null;
            return new {id=id,result=reply,book=snapshot};
        }
    }
}
