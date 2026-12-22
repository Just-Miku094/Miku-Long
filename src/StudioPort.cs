using System;
using System.Collections.Generic;
using System.Net;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Threading;
using Obj=System.Collections.Generic.Dictionary<string,object>;

namespace Longlong {
    // Explicit workbench actions only. This is not an MCP tool. Text stays
    // out of the status, diagnostics, preferences, journal and usage renderer.
    internal sealed class StudioPort : IDisposable {
        internal const int StreamLimit=2097152;
        internal delegate string Dispatch(string provider,string path,string body,CancellationToken token,Func<Stream,string> events);
        readonly Dispatch send;
        string catalog;
        readonly HashSet<string> models=new HashSet<string>(StringComparer.Ordinal);
        static readonly Dictionary<string,string> Languages=new Dictionary<string,string>{
            {"zh","中文"},{"en","English"},{"ja","日本語"},{"ko","한국어"},{"de","Deutsch"},
            {"fr","Français"},{"es","Español"},{"pt","Português"},{"tr","Türkçe"},{"vi","Tiếng Việt"}
        };
        readonly object gate=new object();
        long latest;
        bool busy,disposed;
        object reply;
        string partial;
        CancellationTokenSource running;

        internal StudioPort(){send=JournalPort.LocalTransport;}
        internal StudioPort(Func<string,string,string> transport){send=(provider,path,body,token,events)=>transport(path,body);}
        internal StudioPort(Dispatch transport){send=transport;}

        // Read only the public answer for choice zero. Never expose reasoning,
        // tool arguments, gateway metadata, or error messages to the renderer.
        internal static string ReadEvents(Stream stream,Action<string> progress,CancellationToken token){
            var text=new StringBuilder();
            var line=new StringBuilder();
            var payload=new StringBuilder();
            var clock=Stopwatch.StartNew();
            bool done=false,finished=false,afterCR=false;
            int received=0;
            var decoder=new UTF8Encoding(false,true).GetDecoder();
            var bytes=new byte[4096];
            var chars=new char[4100];
            Action dispatch=delegate{
                if(payload.Length==0)return;
                var value=payload.ToString().Trim();
                payload.Clear();
                if(value.Length==0)return;
                if(value=="[DONE]"){done=true;return;}
                var frame=Json.Parse(value);
                if(frame==null||frame.Value("error")!=null)throw new InvalidDataException();
                var choices=frame.Value("choices") as object[];
                if(choices==null||choices.Length==0)return;
                Obj first=null;
                foreach(var item in choices){
                    var choice=item as Obj;
                    if(choice!=null&&choice.Number("index",0)==0){first=choice;break;}
                }
                if(first==null)return;
                var delta=first.Map("delta");
                string content=delta.Str("content")??first.Map("message").Str("content");
                if(!String.IsNullOrEmpty(content)){
                    if(text.Length+content.Length>16000)throw new InvalidDataException();
                    text.Append(content);
                    // Coalesce small chunks; Poll also drops superseded frames.
                    if(progress!=null&&(text.Length==content.Length||clock.ElapsedMilliseconds>=65)){
                        token.ThrowIfCancellationRequested();
                        progress(text.ToString());clock.Restart();
                    }
                }
                string reason=first.Str("finish_reason");
                if(!String.IsNullOrEmpty(reason)){
                    if(reason!="stop")throw new InvalidDataException();
                    finished=true;
                }
            };
            // SSE joins the data fields of one event with newlines. CRLF may
            // straddle two network reads; only a blank line ends the event.
            Action consume=delegate{
                var row=line.ToString().TrimStart('\uFEFF');
                line.Clear();
                if(row.Length==0){dispatch();return;}
                if(!row.StartsWith("data:",StringComparison.Ordinal))return;
                int start=row.Length>5&&row[5]==' '?6:5;
                if(payload.Length>0)payload.Append('\n');
                if(payload.Length+row.Length-start>65536)throw new InvalidDataException();
                payload.Append(row,start,row.Length-start);
            };
            while(!done){
                token.ThrowIfCancellationRequested();
                int count=stream.Read(bytes,0,bytes.Length);
                token.ThrowIfCancellationRequested();
                if((received+=count)>StreamLimit)throw new InvalidDataException();
                int size=decoder.GetChars(bytes,0,count,chars,0,count==0);
                for(int i=0;i<size&&!done;i++){
                    char ch=chars[i];
                    if(afterCR&&ch=='\n'){afterCR=false;continue;}
                    afterCR=ch=='\r';
                    if(afterCR||ch=='\n')consume();
                    else{
                        if(line.Length>=65536)throw new InvalidDataException();
                        line.Append(ch);
                    }
                }
                if(count==0){if(line.Length>0)consume();dispatch();break;}
            }
            if((!done&&!finished)||text.Length==0)throw new InvalidDataException();
            return Json.Dump(new {choices=new[]{new {message=new {content=text.ToString()}}}});
        }
        internal object Execute(Obj request){
            return Execute(request,CancellationToken.None,null);
        }
        object Execute(Obj request,CancellationToken token,Action<string> progress){
            try{
                string action=request.Str("action");
                string provider=request.Str("provider")??"magpie";
                if(provider!="magpie"&&provider!="lmstudio"&&provider!="ollama"&&provider!="vllm")return new {code="route"};
                if(action=="models"){
                    catalog=null;models.Clear();
                    var list=Json.Parse(send(provider,"models",null,token,null)).Value("data") as object[];
                    token.ThrowIfCancellationRequested();
                    catalog=provider;
                    if(list!=null)foreach(var item in list){
                        var id=(item as Obj).Str("id");
                        if(JournalPort.ValidModel(id))models.Add(id);
                        if(models.Count>=500)break;
                    }
                    return new {code=models.Count==0?"empty":"listed",models=new List<string>(models)};
                }
                string model=request.Str("model"),text=request.Str("text"),target=request.Str("target");
                if(provider!=catalog||model==null||!models.Contains(model))return new {code="route"};
                if((action!="translate"&&action!="enhance"&&action!="chat")||String.IsNullOrWhiteSpace(text)||text.Length>8000||
                    target==null||!Languages.ContainsKey(target))return new {code="invalid"};
                string instruction=action=="translate"?
                    "Translate the supplied text into "+Languages[target]+". Preserve code, names and formatting. Return only the translation.":
                    "Rewrite the supplied task as a concise and actionable prompt in the original language. Preserve intent and constraints. Do not assume facts, answer the task or execute it. Return the improved prompt only.";
                if(action=="chat"){
                    instruction=request.Str("style")=="spark"?
                        "Brainstorm practical alternatives. Give two or three distinct ideas and explain a tradeoff. Match the user's language. You cannot inspect files or operate their computer.":
                        "Answer directly in the user's language. You are an independent chat without tools, access to files, or access to another conversation.";
                }
                var messages=new List<object>();
                messages.Add(new {role="system",content=instruction});
                if(action=="chat"){
                    var history=request.Value("history") as object[];
                    if(history!=null){
                        if(history.Length>3)return new {code="invalid"};
                        int budget=12000;
                        foreach(var turn in history){
                            string user=(turn as Obj).Str("question"),response=(turn as Obj).Str("answer");
                            if(String.IsNullOrWhiteSpace(user)||String.IsNullOrWhiteSpace(response))return new {code="invalid"};
                            budget-=user.Length+response.Length;
                            if(budget<0)return new {code="invalid"};
                            messages.Add(new {role="user",content=user});
                            messages.Add(new {role="assistant",content=response});
                        }
                    }
                }
                messages.Add(new {role="user",content=text});
                bool streaming=Object.Equals(request.Value("stream"),true);
                string body=Json.Dump(new {model=model,messages=messages,stream=streaming,max_tokens=3072});
                Func<Stream,string> events=null;
                if(streaming)events=input=>ReadEvents(input,progress,token);
                var choices=Json.Parse(send(provider,"chat/completions",body,token,events)).Value("choices") as object[];
                token.ThrowIfCancellationRequested();
                var message=choices!=null&&choices.Length>0?(choices[0] as Obj).Map("message"):null;
                string result=(message.Str("content")??"").Trim();
                if(result.Length==0||result.Length>16000)return new {code="failed"};
                return new {code="ready",text=result};
            }catch(WebException ex){
                var response=ex.Response as HttpWebResponse;
                if(response!=null)using(response){
                    int status=(int)response.StatusCode;
                    return new {code=status==401||status==403?"auth":status==429?"limit":"failed"};
                }
                return new {code=ex.Status==WebExceptionStatus.Timeout||ex.Status==WebExceptionStatus.RequestCanceled?"timeout":"offline"};
            }catch(Exception){return new {code="failed"};}
        }
        // One request per window. Drop stale deliveries on cancel, route switch,
        // model/service changes, and disposal. Only the request number is polled.
        internal object Poll(long id,Func<Obj> read){
            lock(gate){
                if(disposed)return null;
                if(id<=0||id>latest){
                    partial=null;reply=null;
                    if(running!=null)running.Cancel();
                    if(id<=0||busy)return null;
                    Obj request=read();
                    if(request.Number("id",0)!=id)return null;
                    var job=running=new CancellationTokenSource();
                    latest=id;busy=true;
                    ThreadPool.QueueUserWorkItem(delegate{
                        object result=Execute(request,job.Token,delegate(string value){
                            lock(gate)if(!disposed&&!job.IsCancellationRequested&&latest==id)partial=value;
                        });
                        lock(gate){
                            if(!disposed&&!job.IsCancellationRequested&&latest==id)reply=result;
                            busy=false;partial=null;running=null;job.Dispose();
                        }
                    });
                }
                if(id==latest){
                    if(!busy&&reply!=null)return new {id=id,result=reply};
                    if(partial!=null){
                        string text=partial;partial=null;
                        return new {id=id,result=new {code="progress",text=text}};
                    }
                }
                return null;
            }
        }
        public void Dispose(){
            lock(gate){
                disposed=true;reply=null;partial=null;
                if(running!=null)running.Cancel();
            }
        }
    }
}
