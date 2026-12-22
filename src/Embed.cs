using System;
using System.IO;
using System.Reflection;
using System.Text;
using Obj=System.Collections.Generic.Dictionary<string,object>;

namespace Longlong {
    internal static class PanelOptions {
        static string FileName {get {return Path.Combine(Preferences.Folder,"meter-appearance.json");}}
        static string Pick(Obj raw,string key,params string[] allowed) {
            var v=raw.Str(key);
            return Array.IndexOf(allowed,v)>=0 ? v : allowed[0];
        }
        static bool Flag(Obj raw,string key,bool fallback) {
            return raw.Value(key) is bool ? (bool)raw.Value(key) : fallback;
        }
        static int Range(Obj raw,string name,int min,int max,int fallback) {
            long n=raw.Number(name,fallback);
            return n>=min && n<=max ? (int)n : fallback;
        }
        static int[] Coordinates(Obj raw,string name,int max) {
            int[] result={-1,-1,-1,-1};
            var list=raw.Value(name) as System.Collections.IList;
            if(list!=null && list.Count==result.Length) {
                for(int i=0;i<result.Length;i++){
                    int n;
                    if(Int32.TryParse(Convert.ToString(list[i],System.Globalization.CultureInfo.InvariantCulture),out n) &&
                       n>=0 && n<=max)result[i]=n;
                }
            } else if(name=="petX") {
                // The 2.2 dragon stored one horizontal home. Carry it into slot zero.
                result[0]=Range(raw,"petX",-1,1000,-1);
            }
            return result;
        }
        static int[] Stickers(Obj raw) {
            var result=Coordinates(raw,"petLook",11);
            int[] count={10,2,12,2};
            for(int i=0;i<result.Length;i++)if(result[i]<0 || result[i]>=count[i])result[i]=0;
            return result;
        }
        // Settings are defined once in the embedded schema. The native boundary
        // accepts only these short scalar values, never imported text or URLs.
        static readonly Lazy<Obj> Schema=new Lazy<Obj>(()=>Json.Parse(LocalPage.Asset("StudioSchema.json")));
        internal static Obj StudioOptions(Obj raw) {
            var result=new Obj();
            if(raw==null)return result;
            foreach(var rule in Schema.Value){
                string key=rule.Key;
                object value=raw.Value(key);
                if(value==null)continue;
                var options=rule.Value as System.Collections.IList;
                if(options!=null && options.Count>0){
                    if(options[0] is string){
                        if(value is string && options.Contains(value))result[key]=value;
                    }else if(options.Count==3 && (value is int || value is long)){
                        long n=raw.Number(key);
                        if(n>=Convert.ToInt32(options[1]) && n<=Convert.ToInt32(options[2]))result[key]=(int)n;
                    }
                }else if(rule.Value is bool && value is bool)result[key]=value;
                else if(value is string){
                    var pattern=(string)rule.Value=="color"?@"\A#[A-Fa-f0-9]{6}\z":@"\A[\p{L}\p{N} _.-]{0,64}\z";
                    if(System.Text.RegularExpressions.Regex.IsMatch((string)value,pattern))result[key]=value;
                }
            }
            return result;
        }
        internal static object Safe(Obj raw) {
            var threshold=raw.Number("threshold",85);
            if(threshold!=75 && threshold!=80 && threshold!=85 && threshold!=90 && threshold!=0)threshold=85;
            return new {
                studio=StudioOptions(raw.Map("studio")),
                theme=Pick(raw,"theme","auto","light","dark"), hue=Pick(raw,"hue","blue","jade","violet","amber"),design=Pick(raw,"design","prism","classic"),
                style=Pick(raw,"style","vial","ring"),dock=Pick(raw,"dock","auto","line","top"),
                mount=Pick(raw,"mount","native","follow"),centerWidth=Range(raw,"centerWidth",380,560,432),
                material=Pick(raw,"material","auto","plain","mist","glass"),motion=Flag(raw,"motion",true),compact=Flag(raw,"compact",false),dashboard=Flag(raw,"dashboard",true),
                homeArchived=Flag(raw,"homeArchived",true),homeNet=Flag(raw,"homeNet",false),homeTwin=Flag(raw,"homeTwin",true),speed=Flag(raw,"speed",true),
                journalMode=Pick(raw,"journalMode","local","fixed","follow"),
                journalModel=JournalPort.ValidModel(raw.Str("journalModel"))?raw.Str("journalModel"):"",
                journalFollow=JournalPort.ValidModel(raw.Str("journalFollow"))?raw.Str("journalFollow"):"",
                cache=Flag(raw,"cache",true),quota=Flag(raw,"quota",true),threshold=threshold,
                pets=Flag(raw,"pets",true),petMask=Range(raw,"petMask",1,15,15),
                petX=Coordinates(raw,"petX",1000),petBase=Coordinates(raw,"petBase",3),
                petSize=Pick(raw,"petSize","medium","small","large"),petLook=Stickers(raw),
                petSignals=Flag(raw,"petSignals",true),petEffects=Flag(raw,"petEffects",raw.Str("petMode")!="still"),
                petDrop=Pick(raw,"petDrop","natural","bouncy","instant"),petIdle=Pick(raw,"petIdle","walk","stay","quiet"),
                petFrequency=Pick(raw,"petFrequency","normal","rare","often"),
                petSocial=Flag(raw,"petSocial",true),petUnsteady=Flag(raw,"petUnsteady",true),
                petFaces=Flag(raw,"petFaces",true),
                petSnow=Flag(raw,"petSnow",false),petToy=Range(raw,"petToy",0,11,0),petJournal=Range(raw,"petJournal",0,16777215,0)
            };
        }
        internal static object Load(){
            try {if(File.Exists(FileName)) return Safe(Json.Parse(File.ReadAllText(FileName)));}catch{}
            return Safe(null);
        }
        internal static void Save(Obj raw){
            if(raw==null)return;
            Directory.CreateDirectory(Preferences.Folder);
            string file=FileName, temp=file+".new";
            File.WriteAllText(temp,Json.Dump(Safe(raw)),new UTF8Encoding(false));
            if(File.Exists(file))File.Replace(temp,file,null);
            else File.Move(temp,file);
        }
    }

    // Only bundled, named resources are sent to the local WebView2 document.
    internal static class LocalPage {
        internal static string Studio(){
            return "{boot:"+Asset("Studio.js").Trim()+",schema:"+Asset("StudioSchema.json").Trim()+",locale:"+Asset("StudioLocale.json").Trim()+",skin:"+Asset("StudioSkin.js").Trim()+",work:"+Asset("StudioWorkspace.js").Trim()+",assist:"+Asset("StudioAssist.js").Trim()+",stage:"+Asset("StudioStage.js").Trim()+",storage:"+Asset("StudioStorage.js").Trim()+",insights:"+Asset("StudioInsights.js").Trim()+"}";
        }
        internal static string ArtOptions(){
            return Assembly.GetExecutingAssembly().GetManifestResourceInfo("gpt-angles.webp")==null?"{poseGallery:true}":"{}";
        }
        internal static string Asset(string name){
            using(var f=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
            using(var reader=new StreamReader(f,Encoding.UTF8))return reader.ReadToEnd();
        }
        // Limit individual source bytes to keep the base64 payload below
        // the 1,100,000 character message budget.
        internal static string Still(string name){
            using(var f=Assembly.GetExecutingAssembly().GetManifestResourceStream(name+".webp"))
            using(var dest=new MemoryStream()){
                if(f==null || f.Length<1 || f.Length>800000)return "";
                f.CopyTo(dest);return Convert.ToBase64String(dest.ToArray());
            }
        }
    }
}
