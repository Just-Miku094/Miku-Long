const fs=require('node:fs'),path=require('node:path')
const read=f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8')
const css=['Prism.css','Instrument.css','Companions.css','Center.css','Overview.css','Journal.css','Glass.css','Studio.css'].map(read).join('\n')
const catalog=require('../assets/gijinka/catalog.json')
const frames=require('../assets/gijinka/actions/frames.json')
const stills={}
const fullArt=fs.existsSync(path.join(__dirname,'../assets/gijinka/gpt-angles.webp'))
for(const name of new Set(Object.values(frames).map(r=>r[0])))stills[name]=fs.readFileSync(path.join(__dirname,'../assets/gijinka/actions',name+'.webp')).toString('base64')
for(const {key,options} of catalog){
  for(const name of [...(fullArt?[key,key+'-angles']:[]),...options.map(item=>item[0])]){
    const file=(name===key||name===key+'-angles'?'':'stickers/')+name+'.webp'
    stills[name]=fs.readFileSync(path.join(__dirname,'../assets/gijinka',file)).toString('base64')
  }
}
const studio="{boot:"+read('Studio.js').trim()+",schema:"+read('StudioSchema.json').trim()+",locale:"+read('StudioLocale.json').trim()+",skin:"+read('StudioSkin.js').trim()+",work:"+read('StudioWorkspace.js').trim()+",assist:"+read('StudioAssist.js').trim()+",stage:"+read('StudioStage.js').trim()+",storage:"+read('StudioStorage.js').trim()+",insights:"+read('StudioInsights.js').trim()+"}"
const app=(prefs={},data=example,images=stills)=>read('Prism.js').trim()+'('+JSON.stringify(css)+','+JSON.stringify(prefs)+','+JSON.stringify(data)+',true,'+read('Companions.js').trim()+','+JSON.stringify(catalog)+','+JSON.stringify(fullArt?images:{...images,poseGallery:true})+','+read('Motion.js').trim()+','+read('Actions.js').trim()+','+JSON.stringify(frames)+','+read('Center.js').trim()+','+read('Overview.js').trim()+','+read('Journal.js').trim()+','+read('JournalWriter.js').trim()+','+read('ModelPlot.js').trim()+','+JSON.stringify(require('../assets/journal/lines.json'))+',null,'+studio+')'
const example={
  model:'gpt-6.3-astra',reasoning_effort:'persistent',request:{input:133201,cached_input:126001,output:286,reasoning_output:88,cache_hit_percent:94.59},completed_turn:{time_to_first_token_ms:8440,recorded_at_ms:1797400000000},
  status:'已读取',selection:'current',thread_suffix:'TEST1234',
  context:{used:133487,window:258400,percent:51.659,remaining:124913},
  cumulative:{total:8388587,input:8360053,cached_input:8236290,cache_hit_percent:98.52,output:28534,reasoning_output:3458},
  recent:{estimated_tokens_per_second:72,output_tokens:286,milliseconds:3970,includes_reasoning:true},
  limits:{last_record_ms:1797400000000,primary:{window_minutes:300,remaining_percent:86,resets_at:1797414420},secondary:{window_minutes:10080,remaining_percent:98,resets_at:1798001220}},
  updated_ms:1797400000000
}
const frame='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>'+
'html{font:14px "Segoe UI","Microsoft YaHei UI",sans-serif;color-scheme:light}body{background:#f8f9fa;margin:0}*{box-sizing:border-box}.dark body{background:#151719;color:#efefef}'+
'.wrapper{position:fixed;left:50%;transform:translateX(-50%);bottom:16px;width:min(calc(100vw - 40px),736px)}[data-composer-surface-variant]{position:relative;border-radius:23px;background:white;box-shadow:0 0 0 1px #87919535,0 6px 30px #21364b09;overflow:auto}.dark [data-composer-surface-variant]{background:#252729}'+
'[data-composer-body]{display:flex;flex-direction:column;position:relative;padding-top:14px} [data-composer-rows]{display:grid;grid-template-columns:1fr;align-items:center;gap:0;min-width:0} '+
'.edit{padding:0 12px 8px}.ProseMirror{outline:none;min-height:40px;max-height:200px;overflow:auto;line-height:20px}.ProseMirror:empty::before{content:"与 Codex 一起工作";color:#969ca1} '+
'.controls{display:flex;height:28px;margin:0 8px 8px;align-items:center}.controls button{font:inherit;color:inherit;border:0;background:none;white-space:nowrap;border-radius:14px;flex-shrink:0;padding:0;height:28px}.leading,.trailing{display:contents} '+
'.plus{width:28px;font-size:20px!important}.access{width:80px;color:#af542c!important}.stretch{flex:2 1 auto;min-width:min-content}.modelWrap{flex:1 1 fit-content;display:flex;justify-content:flex-end;min-width:28px}.model{width:172px}.send{width:28px;margin-left:8px;background:#17191c!important;color:#fff!important}.voice{width:28px;margin-left:8px}'+
'@media(max-width:460px){.model{width:94px!important;font-size:10px!important}.voice{display:none}.access{width:53px;font-size:11px!important}}'+
'</style><body><main class=wrapper data-codex-composer-root><div data-composer-surface-variant><div data-composer-body><div data-composer-rows>'+
'<div class=edit><div data-composer-input><div data-codex-composer class=ProseMirror contenteditable=true></div></div></div>'+
'<div class=controls><div data-composer-leading-controls class=leading><button class=plus>＋</button><div class=stretch><button class=access>完全访问 ﹀</button></div></div>'+
'<div data-composer-trailing-controls class=trailing><div class=modelWrap><button class=model>GPT-6.3 Astra  极高 ﹀</button></div><button class=voice>♩</button><button class=send>↑</button></div>'+
'</div></div></div></div></main></body></html>'

module.exports={app,frame,example,catalog,stills,fullArt}
