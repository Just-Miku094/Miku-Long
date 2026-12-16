using System;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Globalization;
using System.Web.Script.Serialization;
using Obj = System.Collections.Generic.Dictionary<string,object>;

namespace Longlong {
    internal static class Json {
        public static Obj Parse(string s) {
            return new JavaScriptSerializer { MaxJsonLength=1024*1024, RecursionLimit=40 }.DeserializeObject(s) as Obj;
        }
        public static string Dump(object data) { return new JavaScriptSerializer().Serialize(data); }
        public static object Value(this Obj o, string key) { object v; return o!=null && o.TryGetValue(key,out v) ? v : null; }
        public static Obj Map(this Obj o,string key) { return o.Value(key) as Obj; }
        public static string Str(this Obj o,string key) { return o.Value(key) as string; }
        public static long Number(this Obj o,string key,long fallback=-1) {
            object v=o.Value(key); long value;
            return v!=null && Int64.TryParse(Convert.ToString(v,CultureInfo.InvariantCulture),NumberStyles.Integer,CultureInfo.InvariantCulture,out value) ? value : fallback;
        }
        public static double Real(this Obj o,string key) {
            double value;
            return Double.TryParse(Convert.ToString(o.Value(key),CultureInfo.InvariantCulture),NumberStyles.Float,CultureInfo.InvariantCulture,out value) && !Double.IsNaN(value) && !Double.IsInfinity(value) ? value : -1;
        }
        public static long TimeMs(string s) {
            DateTimeOffset d;
            return DateTimeOffset.TryParse(s,CultureInfo.InvariantCulture,DateTimeStyles.AssumeUniversal,out d) ? d.ToUnixTimeMilliseconds() : 0;
        }
    }

    internal sealed class Quota {
        public readonly double Remaining;
        public readonly long Minutes, Reset;
        public Quota(double left,long minutes,long reset) { Remaining=left; Minutes=minutes; Reset=reset; }
        public static Quota Parse(Obj raw, long typical) {
            double used=raw.Real("used_percent");
            if(used<0 || used>100) return null;
            long mins=raw.Number("window_minutes",typical), ts=raw.Number("resets_at");
            if(ts>1000000000000L) ts/=1000;
            if(ts<=0 || ts>253402300799L) ts=-1;
            return new Quota(100-used,mins>0 ? mins : typical,ts);
        }
        public bool Expired { get { return Reset>0 && DateTimeOffset.UtcNow.ToUnixTimeSeconds()>=Reset; } }
        public string Label(bool tiny) {
            if(Minutes==10080) return tiny ? "周" : "每周";
            if(Minutes%1440==0) return (Minutes/1440)+(tiny ? "d" : " 天");
            if(Minutes%60==0) return (Minutes/60)+(tiny ? "h" : " 小时");
            return Minutes+(tiny ? "m" : " 分钟");
        }
        public object Export() {
            return new {window_minutes=Minutes,remaining_percent=Expired ? (double?)null : Math.Round(Remaining,2),
                resets_at=Reset>0 ? (long?)Reset : null,expired=Expired};
        }
    }

    internal sealed class Stats {
        public long Total=-1, Input=-1, Cached=-1, Output=-1, Reasoning=-1, Context=-1, Window=-1;
        public long Updated, QuotaAt, SpeedTokens=-1, SpeedMs;
        public long RecentInput=-1,RecentCached=-1,RecentOutput=-1,RecentReasoning=-1,FirstMs=-1,FirstAt;
        public string Model="",Effort="";
        public long TurnAt;
        public string TurnState="";
        public bool SpeedIncludesReasoning=true;
        public Quota Primary, Secondary;
        public string Id="", State="等待会话记录", Mode="current";
        public double ContextPct { get { return Window>0 && Context>=0 ? (100.0*Context/Window) : -1; } }
        public double CachePct { get { return Input>0 && Cached>=0 && Cached<=Input ? (100.0*Cached/Input) : -1; } }
        public double Speed { get { return SpeedMs>0 && SpeedTokens>0 ? SpeedTokens*1000.0/SpeedMs : -1; } }
        public Stats Copy() { return (Stats)MemberwiseClone(); }
        static long? N(long n) { return n>=0 ? (long?)n : null; }
        static double? D(double n) { return n>=0 ? (double?)Math.Round(n,2) : null; }
        public object PublicData() {
            return new { status=State,selection=Mode,thread_suffix=Id.Length>8 ? Id.Substring(Id.Length-8) : Id,model=Model,reasoning_effort=Effort,
                context=new { used=N(Context),window=N(Window),percent=D(ContextPct),remaining=Window>0 && Context>=0 ? (long?)Math.Max(0,Window-Context) : null },
                request=new { input=N(RecentInput),cached_input=N(RecentCached),output=N(RecentOutput),reasoning_output=N(RecentReasoning),
                    cache_hit_percent=D(RecentInput>0 && RecentCached>=0 && RecentCached<=RecentInput?100.0*RecentCached/RecentInput:-1) },
                completed_turn=new {time_to_first_token_ms=N(FirstMs),recorded_at_ms=N(FirstAt>0?FirstAt:-1)},
                turn=new {state=TurnState,at_ms=N(TurnAt>0?TurnAt:-1)},
                cumulative=new { total=N(Total),input=N(Input),cached_input=N(Cached),cache_hit_percent=D(CachePct),output=N(Output),reasoning_output=N(Reasoning) },
                recent=new { estimated_tokens_per_second=D(Speed),output_tokens=N(SpeedTokens),milliseconds=N(SpeedMs>0 ? SpeedMs : -1),includes_reasoning=SpeedIncludesReasoning },
                limits=new { last_record_ms=N(QuotaAt>0 ? QuotaAt : -1),primary=Primary==null ? null : Primary.Export(),secondary=Secondary==null ? null : Secondary.Export() },
                updated_ms=N(Updated>0 ? Updated : -1) };
        }
    }

    // Parse only JSONL usage metadata. Message bodies, tool arguments and outputs are never deserialized.
    internal sealed class UsageParser {
        public readonly Stats Data=new Stats();
        static readonly Regex Record=new Regex(@"^\s*\{\s*""timestamp""\s*:\s*""(?<time>[^""]{1,50})""\s*,(?:\s*""ordinal""\s*:\s*\d+\s*,)?\s*""type""\s*:\s*""(?<kind>[^""]+)""\s*,\s*""payload""\s*:\s*\{\s*(?:""type""\s*:\s*""(?<sub>[^""]+)""|)",RegexOptions.Compiled|RegexOptions.CultureInvariant);
        static readonly Regex ItemType=new Regex(@"""item""\s*:\s*\{\s*""type""\s*:\s*""(Reasoning|AgentMessage)""",RegexOptions.Compiled);
        static readonly Regex Started=new Regex(@"""started_at_ms""\s*:\s*(\d{10,16})",RegexOptions.Compiled);
        static readonly Regex Latency=new Regex(@"""time_to_first_token_ms""\s*:\s*(\d{1,10})\s*[,}]",RegexOptions.Compiled);
        static readonly Regex ModelName=new Regex(@"^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,85}$",RegexOptions.Compiled);
        internal static string SanitizeName(string s) {return !String.IsNullOrWhiteSpace(s) && ModelName.IsMatch(s)?s:"";}
        long start, boundary, responseEnd, lastCount=-1, lastTotal=-1;
        bool recordSinceCount, hasCount;
        public bool HasCount { get { return hasCount; } }

        public void Accept(string line) {
            if(String.IsNullOrEmpty(line)) return;
            var head=line.Length>560 ? line.Substring(0,560) : line;
            var m=Record.Match(head);
            if(!m.Success) return;
            string kind=m.Groups["kind"].Value, sub=m.Groups["sub"].Value;
            long time=Json.TimeMs(m.Groups["time"].Value);
            if(time<=0) return;
            if(kind=="event_msg" && time>=Data.TurnAt &&
                (sub=="task_started" || sub=="task_complete" || sub=="turn_aborted" || sub=="task_aborted")) {
                Data.TurnAt=time;
                Data.TurnState=sub=="task_started" ? "working" : sub=="task_complete" ? "done" : "stopped";
            }
            if(kind=="event_msg" && sub=="task_complete") {
                string tail=line.Length>512 ? line.Substring(line.Length-512) : line;
                var parsed=Latency.Match(tail);long first;
                if(parsed.Success && Int64.TryParse(parsed.Groups[1].Value,out first) && first<=86400000 && time>=Data.FirstAt) {
                    Data.FirstMs=first;Data.FirstAt=time;
                }
                return;
            }
            if(kind=="response_item") {
                if(sub=="function_call" || sub=="custom_tool_call" || sub=="reasoning" ||
                    (sub=="message" && head.Contains(@"""role"":""assistant"""))) responseEnd=time;
                if(responseEnd==0 && (sub=="function_call_output" || sub=="custom_tool_call_output")) boundary=time;
                return;
            }
            if(kind=="event_msg" && sub=="item_completed" && ItemType.IsMatch(head)) {
                string tail=line.Length>320 ? line.Substring(line.Length-320) : line;
                var a=Started.Match(tail);
                long ms;
                if(a.Success && Int64.TryParse(a.Groups[1].Value,out ms) && ms>0 && ms<=time+1000) {
                    if(start<=0 || ms<start) start=ms;
                }
                return;
            }
            if(kind=="event_msg" && sub=="task_started") {
                boundary=time; start=responseEnd=0; recordSinceCount=false;
                return;
            }
            if((kind!="event_msg" || sub!="token_count") && kind!="token_usage_record") return;
            if(line.Length>131072) return;
            Obj p;
            try { p=Json.Parse(line).Map("payload"); } catch(Exception) { return; }
            if(p==null) return;
            if(kind=="token_usage_record") {
                Obj u=p.Map("usage"), sum=p.Map("thread_token_usage");
                if(u==null) return;
                string model=SanitizeName(p.Str("model"));
                if(model.Length>0)Data.Model=model;
                UpdateUsage(sum,u,time);
                Measure(u.Number("output_tokens"),time,true);
                recordSinceCount=true;
                start=responseEnd=0; boundary=time;
                return;
            }
            Obj info=p.Map("info");
            Obj limits=p.Map("rate_limits");
            if(limits!=null && (String.IsNullOrEmpty(limits.Str("limit_id")) || limits.Str("limit_id")=="codex")) {
                Quota first=Quota.Parse(limits.Map("primary"),300);
                Quota second=Quota.Parse(limits.Map("secondary"),10080);
                if(first!=null || second!=null) {
                    Data.Primary=first; Data.Secondary=second; Data.QuotaAt=time;
                }
            }
            if(info==null) return;
            long window=info.Number("model_context_window");
            if(window>0) Data.Window=window;
            Obj totals=info.Map("total_token_usage"), last=info.Map("last_token_usage");
            if(totals!=null || last!=null) {
                hasCount=true;
                UpdateUsage(totals,last,time);
                long outCount=last.Number("output_tokens");
                bool include=!(info.Value("last_usage_includes_reasoning") is bool) || (bool)info.Value("last_usage_includes_reasoning");
                if(!recordSinceCount && (Data.Total!=lastTotal || outCount!=lastCount)) {
                    Measure(outCount,responseEnd>0 ? responseEnd : time,include);
                }
                lastTotal=Data.Total; lastCount=outCount;
                start=responseEnd=0; boundary=time; recordSinceCount=false;
            }
        }
        void Measure(long tokens,long end,bool includes) {
            long begin=start>0 ? start : boundary;
            long elapsed=end-begin;
            if(begin<=0 || elapsed<150 || elapsed>1800000 || tokens<=0 || tokens>elapsed*5) return;
            Data.SpeedTokens=tokens; Data.SpeedMs=elapsed; Data.SpeedIncludesReasoning=includes;
        }
        void UpdateUsage(Obj sum,Obj last,long time) {
            if(sum!=null) {
                Data.Input=sum.Number("input_tokens"); Data.Cached=sum.Number("cached_input_tokens");
                Data.Output=sum.Number("output_tokens"); Data.Reasoning=sum.Number("reasoning_output_tokens");
                Data.Total=sum.Number("total_tokens",Data.Input>=0 && Data.Output>=0 ? Data.Input+Data.Output : -1);
            }
            if(last!=null) {
                long input=last.Number("input_tokens"), output=last.Number("output_tokens");
                Data.RecentInput=input;Data.RecentCached=last.Number("cached_input_tokens");
                Data.RecentOutput=output;Data.RecentReasoning=last.Number("reasoning_output_tokens");
                Data.Context=last.Number("total_tokens",input>=0 && output>=0 ? input+output : -1);
            }
            if(Data.Context>=0 || Data.Total>=0) { Data.Updated=time; Data.State="已读取"; }
        }
    }

    internal sealed class RolloutReader {
        const int Block=65536, MaxLine=196608, Initial=524288;
        readonly byte[] block=new byte[Block], row=new byte[MaxLine];
        string path;
        long offset;
        int length;
        bool skip;
        UsageParser parser=new UsageParser();
        void Reset(long from) {
            offset=from; length=0; skip=from>0; parser=new UsageParser();
        }
        public Stats Read(string file) {
            using(var s=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete,Block,FileOptions.SequentialScan)) {
                long end=s.Length;
                if(!String.Equals(file,path,StringComparison.OrdinalIgnoreCase) || end<offset || end-offset>Initial*2) {
                    path=file;
                    long size=Initial;
                    do {
                        Reset(Math.Max(0,end-size)); ReadUntil(s,end);
                        if(parser.HasCount || end<=size || size>=32L*1024*1024) {
                            if((parser.Data.FirstAt==0 || parser.Data.TurnAt==0) && end>size) FindLastTime(s,end-size);
                            break;
                        }
                        size*=4;
                    } while(true);
                } else if(end>offset) ReadUntil(s,end);
                return parser.Data.Copy();
            }
        }
        // A busy turn can be much larger than the usage tail. Scan only event prefixes
        // and timing keys in bounded chunks. Never deserialize the answer.
        void FindLastTime(Stream stream,long start) {
            const int overlap=2048;
            var temp=new byte[Block+overlap];
            long end=Math.Min(start+overlap,stream.Length),floor=Math.Max(0,start-32L*1024*1024);
            while(end>floor) {
                long from=Math.Max(floor,end-temp.Length);
                stream.Position=from;
                int n=stream.Read(temp,0,(int)(end-from));
                int p=n;
                while(p>0) {
                    var lf=Array.LastIndexOf(temp,(byte)10,p-1,p);
                    int len=p-lf-1;
                    if(len>85 && temp[lf+1]==123) {
                        string head=Encoding.UTF8.GetString(temp,lf+1,Math.Min(240,len));
                        if(head.IndexOf(@"""event_msg""",StringComparison.Ordinal)>=0 &&
                           (head.IndexOf(@"""task_complete""",StringComparison.Ordinal)>=0 || head.IndexOf(@"""task_started""",StringComparison.Ordinal)>=0 ||
                            head.IndexOf(@"""turn_aborted""",StringComparison.Ordinal)>=0 || head.IndexOf(@"""task_aborted""",StringComparison.Ordinal)>=0)) {
                            string row=len<=240 ? head : head+Encoding.UTF8.GetString(temp,p-Math.Min(len,512),Math.Min(len,512));
                            parser.Accept(row);
                            if(parser.Data.FirstAt>0 && parser.Data.TurnAt>0)return;
                        }
                    }
                    p=lf;
                }
                if(from==floor)break;
                end=from+overlap;
            }
        }
        void ReadUntil(Stream stream,long end) {
            stream.Position=offset;
            while(offset<end) {
                int n=stream.Read(block,0,(int)Math.Min(Block,end-offset));
                if(n==0) break;
                offset+=n;
                for(int pos=0;pos<n;) {
                    int nl=Array.IndexOf(block,(byte)10,pos,n-pos);
                    int size=(nl<0 ? n : nl)-pos;
                    if(!skip && length+size<=MaxLine) { Buffer.BlockCopy(block,pos,row,length,size); length+=size; }
                    else skip=true;
                    if(nl<0) break;
                    if(!skip && length>0) {
                        // Even a large message record needs at most its identifying prefix and item timestamps.
                        string text=length<=1800 ? Encoding.UTF8.GetString(row,0,length) : Encoding.UTF8.GetString(row,0,640);
                        if(length>1800) {
                            if(text.IndexOf("token_count",StringComparison.Ordinal)>=0 || text.IndexOf("token_usage_record",StringComparison.Ordinal)>=0)
                                text=Encoding.UTF8.GetString(row,0,length);
                            else if(text.IndexOf("item_completed",StringComparison.Ordinal)>=0 || text.IndexOf("task_complete",StringComparison.Ordinal)>=0)
                                text+=Encoding.UTF8.GetString(row,length-340,340);
                        }
                        parser.Accept(text.TrimStart('\uFEFF'));
                    }
                    length=0; skip=false; pos=nl+1;
                }
            }
        }
    }
}
