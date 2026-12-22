// Synthetic usage only. The clipboard is replaced by an in-page PNG receiver.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {frame,app,stills,example}=require('./Fixture.cjs')
const voices=require('../assets/journal/lines.json')
const out=path.join(__dirname,'../artifacts/journal')
fs.mkdirSync(out,{recursive:true})
const now=Date.parse('2026-12-18T11:00:00Z'),day=i=>new Date(now-i*86400000).toISOString().slice(0,10)
const home={selection:'none',thread_suffix:''}
const sum=a=>a.reduce((x,y)=>x+y,0)
function sample({days=0,project=0,archived=true,refresh=0}={}){
 const n=days||182,details={},heat={},names=['gpt-6.3-astra','gpt-5.4','gpt-5.3-codex','gpt-5-mini','gpt-5.2','local-test','custom-model','demo-1']
 const volume=()=>({input:0,output:0,cached:0,known:0,tokens:0,requests:0})
 const aggregate=(v,part)=>{for(const key of Object.keys(v))v[key]+=part[key]||0}
 const usage=volume()
 const models=names.map(model=>({model,usage:volume(),series:{}}))
 let agent_tokens=0,agent_cached=0,messages=0
 for(let i=0;i<n;i++){
  if(i===3||i>141||i>7&&((i*3)%11<3||i%13===10))continue
  const date=day(i),entries=i===5?0:Math.round((13+Math.cos(i*.27)*7)*(1+i%3)*135000)*(archived?2:1)
  const base=entries*(project===1?.5:1)
  const hrs=[0,0,0,0,0,0,0,0,6,21,32,14,4,27,51,82,59,34,16,0,0,0,0,0]
  if(i)for(let h=0;h<24;h++)hrs[h]=Math.round(hrs[h]*(2+Math.cos(i+h)))
  const hours=hrs.map(v=>Math.round(v*base/sum(hrs)))
  const cached_hours=hours.map(x=>Math.floor(x*.81))
  const tokens=sum(hours),cached=sum(cached_hours),known=Math.round(tokens*.86),output=tokens-known
  const u={tokens,cached,input:known,known,output,requests:i===5?0:42+i%8,cache:tokens?100*cached/known:null}
  const d=details[date]={usage:u,hours,cached_hours,sessions:4,agents:i===5?0:2,agent_tokens:Math.round(tokens*.31),agent_cached:Math.floor(cached*.31),messages:87+i%33}
  agent_tokens+=d.agent_tokens;agent_cached+=d.agent_cached;messages+=d.messages;heat[date]=tokens
  aggregate(usage,u)
  const weights=[300-94*Math.sin(i),140+80*Math.sin(i),60+i%5*12,31,19,13,6,5]
  let rem={...u}
  for(let j=models.length-1;j>=0;j--){
    const piece=volume()
    for(const k of ['output','input','cached','known','requests']){
      piece[k]=j===0?rem[k]:Math.floor(u[k]*weights[j]/sum(weights));rem[k]-=piece[k]
    }
    piece.tokens=piece.input+piece.output
    const m=models[j]
    aggregate(m.usage,piece)
    if(i<30)m.series[date]=[piece.tokens,piece.cached]
  }
 }
 for(const u of [usage,...models.map(m=>m.usage)])u.cache=u.known?100*u.cached/u.known:null
 return {state:'ready',today:day(0),recorded_ms:now,refresh,days,project,archived,archived_sessions:7,archived_agents:3,
   active:Object.keys(details).length,sessions:archived?39:32,agents:archived?14:11,details,heat,models,messages,usage,agent_tokens,agent_cached,
   projects:[{key:1,name:'Project_PRIVATE',current:true,tokens:usage.tokens*.5,cached:usage.cached*.5},{key:2,name:'彩虹',tokens:usage.tokens*.5,cached:usage.cached*.5}],
   limits:{last_record_ms:now-270000,primary:{window_minutes:300,remaining_percent:78,resets_at:now/1000+4960},secondary:{window_minutes:10080,remaining_percent:32,resets_at:now/1000+371200}}}
}
let checks=0
const check=(v,name)=>{assert.ok(v,name);checks++}
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 try{
  const p=await browser.newPage({viewport:{width:1340,height:1110},deviceScaleFactor:1.5,timezoneId:'Asia/Shanghai'})
  p.setDefaultTimeout(3600)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message));p.on('request',()=>errors.push('network'))
  await p.setContent(frame)
  await p.addStyleTag({content:'.wrapper{width:min(1060px,calc(100vw - 40px))}.dark body{background:#10131c}body{background:#f8f9fb}'})
  await p.clock.install({time:new Date(now-60000)})
  await p.clock.pauseAt(new Date(now))
  const step=ms=>p.clock.runFor(ms)
  const loc=s=>p.locator(s)
  const tap=async s=>{await loc(s).click();await step(130)}
  const key=async k=>{await p.keyboard.press(k);await step(120)}
  const finishWidth=async()=>{
    await loc('.overviewDock').evaluate(el=>el.getAnimations().forEach(anim=>anim.finish()))
    await step(48)
  }
  const status=()=>p.evaluate(()=>globalThis.__longlongCodexPrism_2.status())
  async function feed(total,data=null,command=null){
    await p.evaluate(([t,d,c])=>globalThis.__longlongCodexPrism_2.tick(d,c,null,t),[total,data,command])
    await step(220)
  }
  const recalc=async()=>feed(sample((await status()).overview))
  const shot=async (name,el='.overviewDock:visible,.panel[data-overview]:visible')=>{
    await p.mouse.move(0,0);await step(180)
    await loc(el).screenshot({path:path.join(out,name+'.png'),animations:'disabled'})
  }
  const size=async(width,height)=>{
    await p.setViewportSize({width,height})
    await p.evaluate(()=>window.dispatchEvent(new Event('resize')));await step(300)
  }
  await p.evaluate(()=>{
    document.documentElement.classList.add('dark')
    document.querySelector('.wrapper').dataset.composerPlacement='home'
    window.clipboardHits=0
    window.ClipboardItem=class{
      static supports(t){return t==='image/png'}
      constructor(raw){this.raw=raw}
    }
    Object.defineProperty(navigator,'clipboard',{value:{write:async items=>{
      if(window.failClipboard)throw new Error('denied')
      const b=await items[0].raw['image/png']
      window.clipboardHits++;window.pngInfo=[b.type,b.size]
    }}})
  })
  await p.evaluate(app({petIdle:'quiet'},home,{}))
  await p.evaluate(m=>globalThis.__longlongCodexPrism_2.pictures(m),Object.fromEntries(Object.entries(stills).filter(([k])=>k.includes('-')&&!k.endsWith('-angles'))))
  await step(360)
  const initial=sample()
  await feed(initial)
  await loc('.ovTeaser canvas[data-loaded]').waitFor()
  await tap('.ovExpand')
  check(await loc('.ovPreview').isVisible()&&await loc('.ovMainSplit').isVisible(),'wide home has the second column')
  check((await loc('.ovGlance').innerText()).includes('余量偏紧'),'quota state uses lower window')
  check((await loc('.ovProject option').nth(1).innerText()).startsWith('● '),'identify only known current projects')
  check(await loc('.ovProject option').nth(1).textContent().then(v=>v.includes(' · ')),'per-project volume')
  await shot('HomeWide','.overviewDock')
  await tap('.ovTwin');check(!await loc('.ovPreview').isVisible()&&await loc('.ovTwin').isVisible(),'single column can be reversed')
  await tap('.ovTwin');check(await loc('.ovPreview').isVisible(),'double column restored')
  const fun=await loc('.ovBook').innerText()
  await tap('.ovBook');check(fun!==await loc('.ovBook').innerText(),'cycle original book equivalents')
  const tokens=await loc('.ovTile:nth-child(3) b').innerText()
  await tap('.ovScope button:last-child')
  check((await status()).prefs.homeNet&&tokens!==await loc('.ovTile:nth-child(3) b').innerText(),'metric scope changes the summary and preference')
  const daily=initial.details[initial.today]
  const formatted=n=>n.toLocaleString('en-US')
  check((await loc('.ovHeatTitle').innerText()).includes(formatted(daily.usage.tokens-daily.usage.cached)),'cache deducted on heat map')
  await tap('.ovScope button:first-child')
  await tap('.ovArchive')
  check(!(await status()).overview.archived&&!(await status()).prefs.homeArchived,'active-only preference')
  await feed(initial);check(await loc('.overviewCard>.ovLoading').isVisible(),'archive mismatch does not replace results')
  await recalc()
  check((await loc('.ovTile b').first().innerText())==='32','active session count')
  await tap('.ovArchive');await recalc()
  await tap('.ovSync')
  check((await status()).overview.refresh===1&&await loc('.ovSync').isDisabled(),'refresh relayed and coalesced')
  await feed(initial);check(await loc('.ovSync').isDisabled(),'ignore earlier refresh')
  await recalc();check(!await loc('.ovSync').isDisabled(),'manual refresh done')
  await tap('.ovPreview .ovAux');check(await loc('.ovPage:visible .ovLimit').count()===2,'quota detail shortcut')
  await shot('Quota','.overviewDock')
  await tap('.ovBar .ovGroup:first-child button:nth-child(2)')
  check(await loc('.mpCol').count()===30&&await loc('.mpRows button').count()===6,'30 day chart and six model preview')
  await tap('.mpMore');check(await loc('.mpRows button').count()===8,'all models')
  const before=await loc('.mpTrace').getAttribute('d')
  await tap('.mpRows button:nth-child(2)')
  check(await loc('.mpFocus').isVisible()&&before!==await loc('.mpTrace').getAttribute('d'),'model follows selected data')
  check(await loc('.mpRows [data-dim]').count()===7,'other models stay visible')
  await loc('.mpPlot').focus();await key('Home');check(await loc('.mpPlot').getAttribute('aria-valuenow')==='1','chart date keyboard')
  await key('End');check(await loc('.mpPlot').getAttribute('aria-valuenow')==='30','chart date end')
  await shot('ModelFocus','.overviewDock')
  await key('Escape')
  check(!await loc('.mpFocus').isVisible()&&await loc('.mpTrace').getAttribute('d')===before,'escape clears focus')
  await tap('.ovRanges button:last-child');await recalc()
  check(await loc('.mpCol').count()===7,'seven day chart')
  await tap('.ovScope button:last-child')
  check((await loc('.mpHeader').innerText()).includes(formatted(daily.usage.tokens-daily.usage.cached)),'cache deducted from chart totals')
  await tap('.ovScope button:first-child')
  await tap('.ovBar .ovGroup:first-child button:first-child')
  await shot('Twin','.overviewDock')
  await loc('.ovHeat').focus();await key('End');await key('Enter')
  await loc('.jAvatar canvas[data-loaded]').waitFor()
  check((await loc('.jDates b').innerText())===day(0)&&await loc('.jHours span').count()===24,'24 hours for selected day')
  check((await loc('.jActivity .ovSnap').innerText()).includes('15:00'),'peak hour')
  check((await loc('.jByline').innerText()).includes(voices[0].name),'daily voice by local date')
  await shot('Diary')
  const journal=()=>status().then(v=>v.journal)
  const deliver=async v=>{
    await p.evaluate(payload=>globalThis.__longlongCodexPrism_2.tick(null,null,null,null,payload),v)
    await step(140)
  }
  await tap('.jEditButton')
  check(await loc('.jWriter').isVisible()&&!await loc('.jGateway').isVisible(),'local by default')
  check(Object.keys(await journal()).length===0,'opening editor sends no requests')
  check(await loc('.jTopic').inputValue()==='calls','start with a usable topic')
  await loc('.jDraft').fill('今天有 {secret} 件事。')
  check(await loc('.jSave').isDisabled(),'wrong placeholder prevented')
  await loc('.jDraft').fill('记录下 ')
  await loc('.jDraft').press('End')
  await tap('.jSlot')
  await p.keyboard.type(' !')
  check((await loc('.jDraft').inputValue()).includes('{count}')&&(await loc('.jWords p').innerText()).includes('42'),'insert token and show local preview')
  const original='记录下 {count} 次请求，给你一颗星。'
  await loc('.jDraft').fill(original)
  await tap('.jAvatar')
  check((await loc('.jDraft').inputValue())==='','each companion has a separate draft')
  await tap('.jAvatar');await tap('.jAvatar');await tap('.jAvatar')
  check((await loc('.jDraft').inputValue())===original,'draft restored with character')
  await tap('.jSave')
  const save=await journal()
  check(save.action==='save'&&save.actor==='gpt'&&save.topic==='calls'&&save.text===original,'save only the template')
  check(await loc('.jSave').isDisabled(),'save coalesced')
  const entries=[{actor:'gpt',topic:save.topic,text:original}]
  await deliver({id:save.id,result:{code:'saved'},book:{entries}})
  check((await loc('.jWriterHead').innerText()).includes('1 句')&&!('id' in await journal()),'library save acknowledged')
  await key('Escape')
  check(!await loc('.jWriter').isVisible()&&(await loc('.jWords p').innerText())===original.replace('{count}','42'),'return to custom entry')
  await tap('.jAgain')
  check(!(await loc('.jWords p').innerText()).includes('给你一颗星'),'original library remains in rotation')
  await tap('.jEditButton')
  await tap('.jModes [data-mode=follow]')
  check(await loc('.jMake').isDisabled()&&(await loc('.jProfile').innerText()).includes('没有会话模型'),'no guessed model on empty home')
  check(!('action' in await journal()),'mode change never contacts a provider')
  await loc('.jConnect').evaluate(b=>b.click())
  check(!('action' in await journal()),'untrusted script click ignored')
  await tap('.jConnect')
  const scan=await journal()
  check(scan.action==='models'&&Object.keys(scan).length===2,'catalogue requires explicit click and carries no user data')
  const models=['codex/gpt-6.3-astra','auto/gpt-6.3-astra','demo/writer','codex/small','other/next']
  await deliver({id:scan.id,result:{code:'listed',models}})
  check(await loc('.jMake').isDisabled(),'unavailable model with catalogue')
  await feed(null,example)
  check(await loc('.jRoute option').count()===3&&await loc('.jMake').isDisabled(),'force a choice for same-named providers')
  await loc('.jRoute').selectOption(models[0])
  check(!await loc('.jMake').isDisabled()&&(await status()).prefs.journalFollow===models[0],'remember chosen provider')
  await tap('.jMake')
  const request=await journal()
  assert.deepEqual(Object.keys(request).sort(),['action','actor','id','model','topic'])
  check(request.model===models[0]&&request.action==='make'&&request.topic==='calls'&&request.actor==='gpt','only actor, topic and model leave the browser for generation')
  check(await loc('.jMake').isDisabled()&&await loc('.jSave').isDisabled(),'one request in flight')
  await deliver({id:request.id-1,result:{code:'written',text:'old'}})
  check((await journal()).id===request.id,'ignore stale response')
  const trial='今天共收到 {count} 次请求，龙龙偷偷留了一颗星。'
  await deliver({id:request.id,result:{code:'written',text:trial}})
  check((await loc('.jDraft').inputValue())===trial&&await loc('.jWords p').innerText()===trial.replace('{count}','42'),'preview uses local counters')
  check(!('action' in await journal())&&(await loc('.jWriterHead').innerText()).includes('1 句'),'generation never auto-saves')
  await feed(null,{...example,model:'small'})
  check((await loc('.jRoute').inputValue())==='codex/small','follow the new model on selected provider')
  await feed(null,{...example,model:'next'})
  check(await loc('.jMake').isDisabled(),'provider never silently switched')
  await tap('.jModes [data-mode=fixed]')
  await loc('.jRoute').selectOption('demo/writer')
  await feed(null,home)
  check((await loc('.jRoute').inputValue())==='demo/writer'&&(await status()).prefs.journalModel==='demo/writer','fixed writer remains available on home')
  await shot('Writer')
  await tap('.jMake')
  await deliver({id:(await journal()).id,result:{code:'timeout'}})
  check(!('action' in await journal())&&(await loc('.jDraft').inputValue())===trial&&(await loc('.jWriterFoot').innerText()).includes('超时'),'no automatic retry or draft loss')
  await tap('.jConnect')
  await deliver({id:(await journal()).id,result:{code:'offline'}})
  check(await loc('.jMake').isDisabled()&&!await loc('.jSave').isDisabled(),'offline fallback and local save')
  await tap('.jModes [data-mode=local]')
  await loc('.jTopic').selectOption('any')
  await loc('.jDraft').fill('今天也想在你的书签里留一颗星。')
  check(!await loc('.jSave').isDisabled(),'general note can be used without a counter')
  await deliver({book:{entries:[],error:'book'}})
  check(await loc('.jSave').isDisabled()&&(await loc('.jWriterFoot').innerText()).includes('保留原文件'),'preserve broken custom book')
  await deliver({book:{entries:[]}})
  await key('Escape')
  await deliver({book:{entries:[{actor:'gpt',topic:'any',text:'新书签来啦。'}]}})
  check((await loc('.jWords p').innerText())==='新书签来啦。','external update appears live')
  await deliver({book:{entries:[{actor:'gpt',topic:'any',text:'守在窗边等你回来。'.repeat(9)}]}})
  await tap('.jPostButton[title^="制作"]')
  check(await loc('.jPostcard').evaluate(c=>c.height>1016),'long personal lines wrapped without squeezing credits')
  await key('Escape')
  await deliver({book:{entries:[]}})
  await loc('.jHours').focus();await key('Home');await key('ArrowRight')
  check(await loc('.jHours').getAttribute('aria-valuenow')==='1','hour navigation')
  await key('End');check(await loc('.jHours').getAttribute('aria-valuenow')==='23','last hour')
  await tap('.jDates button:first-child');check((await loc('.jDates b').innerText())===day(1),'navigate previous day')
  await tap('.jDates button:first-child');await tap('.jDates button:first-child')
  check((await loc('.jFoot').innerText()).includes('没有可用')&&!(await loc('.jWords p').innerText()).includes('Token'),'no recorded activity is not a usage claim')
  await shot('Quiet')
  await tap('.jDates button:first-child');await tap('.jDates button:first-child')
  check((await loc('.jWords p').innerText()).includes('消息'),'message-only day has no made-up tokens')
  await tap('.jDates button:first-child')
  check(await loc('.jDates button:first-child').isDisabled(),'selected period left edge')
  await tap('.jToday')
  check(await loc('.jToday').isDisabled()&&await loc('.jDates button:last-child').isDisabled(),'no future dates')
  const quotes=new Set()
  for(let i=0;i<4;i++){
    await loc('.jAvatar canvas[data-loaded="'+voices[i].sticker+'"]').waitFor()
    for(let j=0;j<4;j++){
      const phrase=await loc('.jWords p').innerText()
      check(!/[{}]|undefined|NaN|Infinity|PRIVATE/.test(phrase),'safe substitutions across the four voices')
      quotes.add(phrase)
      await tap('.jAgain')
    }
    await tap('.jAvatar')
  }
  check(quotes.size===16,'distinct variants and voices')
  await loc('.jAvatar canvas[data-loaded="'+voices[0].sticker+'"]').waitFor()
  await tap('.jPostButton[title^="制作"]')
  check(await loc('.jPostcard').isVisible()&&!await loc('.ovProject').isVisible(),'share hides controls')
  await shot('ShareWide')
  check(!/PRIVATE|gpt-6|额度快照|账号信息|Claude|Codex/.test(await loc('.overviewCard').innerText()),'no personal fields on card')
  const imageData=()=>loc('.jPostcard').evaluate(c=>c.toDataURL())
  const png=await imageData()
  check(await loc('.jPostcard').evaluate(c=>c.width===1240&&c.height===1016),'regular postcard size restored after long personal line')
  check(png.length>20000&&png.startsWith('data:image/png;'),'valid local PNG')
  fs.writeFileSync(path.join(out,'Postcard.png'),Buffer.from(png.split(',')[1],'base64'))
  check(await p.evaluate(()=>window.clipboardHits)===0,'clipboard untouched before action')
  await tap('.jPrintTools button')
  // toBlob resolves asynchronously, while Playwright's page clock is paused.
  for(let i=0;i<80&&await p.evaluate(()=>window.clipboardHits===0);i++){await step(35);await p.waitForTimeout(25)}
  check(await p.evaluate(()=>window.clipboardHits===1),'PNG reaches the sink exactly once')
  check(await p.evaluate(()=>window.pngInfo[0]==='image/png'&&window.pngInfo[1]>10000),'explicit button creates PNG in test sink')
  await p.evaluate(()=>{window.failClipboard=true})
  await tap('.jPrintTools button')
  check((await loc('.jPrintTools').innerText()).includes('截图'),'no clipboard permission falls back to a screenshot')
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  const changed=sample((await status()).overview)
  changed.details[day(0)].messages=4567
  await feed(changed)
  check((await status()).open&&await imageData()===png,'image remains stable across blur and fresh usage')
  await key('Escape')
  check((await loc('.jGrid').innerText()).includes('4,567'),'return to latest data')
  await key('Escape')
  check(await loc('.ovGrid').isVisible()&&!(await status()).open&&await loc('.overviewDock[data-stretch]').isVisible(),'journal back to wide home totals')
  await key('Escape');await finishWidth();check(!await loc('.overviewDock[data-stretch]').count(),'collapse wide totals')
  await p.evaluate(()=>document.documentElement.classList.remove('dark'))
  await tap('.ovDiary');await tap('.jAvatar');await shot('Light')
  await key('Escape');await key('Escape')
  const fits=async(name)=>{
    const result=await loc('.panel').evaluate(e=>{
      const r=e.getBoundingClientRect()
      return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,view:[innerWidth,innerHeight],x:e.scrollWidth-e.clientWidth}
    })
    check(result.x<=1&&result.top>=0&&result.left>=0&&result.right<=result.view[0]+1&&result.bottom<=result.view[1]+1,name+' '+JSON.stringify(result))
  }
  for(const [w,h] of [[1180,820],[945,774],[853,700],[705,628],[510,585],[449,540],[376,601],[320,490]]){
    await size(w,h)
    await feed(null,example,'center')
    await tap('.openOverview')
    await recalc()
    await fits('overview')
    await tap('.ovBar .ovGroup:first-child button:nth-child(2)');await fits('models')
    await tap('.mpRows button:first-child');await fits('selected model')
    await key('Escape');check((await status()).open,'focus clears before summary')
    await tap('.ovDiary');await fits('diary')
    if(w===376)await shot('Narrow')
    await tap('.jEditButton')
    if(!await loc('.jGateway').isVisible())await tap('.jModes [data-mode=fixed]')
    await fits('writer')
    if(w===376)await shot('WriterNarrow')
    await key('Escape')
    await tap('.jPostButton[title^="制作"]');await fits('share')
    check(await loc('.jPostcard').evaluate(c=>c.clientHeight>100&&c.clientWidth>150),'legible mobile card')
    await key('Escape');await key('Escape')
    await tap('.ovHead button[title="返回控制中心"]')
    check((await status()).center==='trend','return to control center')
    await key('Escape')
  }
  await p.evaluate(()=>globalThis.__longlongCodexPrism_2.dispose())
  assert.deepEqual(errors,[])
  console.log('PASS '+checks+' journal, archive, model chart, quota, privacy and responsive checks')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
