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
    static void Main() {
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
            File.WriteAllText(f,Ev("59.000",Info.Replace("133487","12000").Replace("258400","64000"))+"\n",utf8);
            Assert(reader.Read(f).Context==12000,"truncate and compact");
            File.WriteAllText(f,Ev("01.000",Info)+"\n"+new string('b',850000)+"\n",utf8);
            Assert(new RolloutReader().Read(f).Window==258400,"look back beyond initial segment");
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
