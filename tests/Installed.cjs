// Read the same embedded bytes through the same .NET method as the desktop.
// No network, user preferences, real composer or user input is touched.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {frame,example,stills}=require('./Fixture.cjs')
const {execFileSync}=require('node:child_process')
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..'),version=require('../marketplace/plugins/longlong-meter/.codex-plugin/plugin.json').version
const exe=process.argv.includes('--installed')?path.join(process.env.CODEX_HOME||path.join(process.env.USERPROFILE,'.codex'),'plugins/cache/longlong-local/longlong-meter',version,'LonglongMeter.exe'):path.join(root,'artifacts/bin/LonglongMeter.exe')
assert(fs.readFileSync(exe).equals(fs.readFileSync(path.join(root,'artifacts/bin/LonglongMeter.exe'))),'installed code is the tested build')
for(const key of ['Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.Wpf.dll','WebView2Loader.dll']){
 const sdk=fs.readFileSync(path.join(root,'vendor/webview2',key))
 assert(fs.readFileSync(path.join(path.dirname(exe),key)).equals(sdk),'SDK mismatch '+key)
}
const command=String.raw`$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$asm=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes($env:TEST_METER_EXE))
$loader=$asm.GetType('Longlong.LocalPage',$true)
$still=$loader.GetMethod('Still',[Reflection.BindingFlags]'NonPublic,Static')
$asset=$loader.GetMethod('Asset',[Reflection.BindingFlags]'NonPublic,Static')
$images=@{}
$text=@{}
foreach($name in $asm.GetManifestResourceNames()){
 if($name.EndsWith('.webp')){
  $key=[IO.Path]::GetFileNameWithoutExtension($name)
  $images[$key]=$still.Invoke($null,@($key))
 }elseif($name -match '\.(css|js|json)$'){
  $text[$name]=$asset.Invoke($null,@($name))
 }
}
@{images=$images;text=$text}|ConvertTo-Json -Compress -Depth 5`
const payload=execFileSync('pwsh',['-NoProfile','-Command',command],{env:{...process.env,TEST_METER_EXE:exe},windowsHide:true,maxBuffer:40*1024*1024,encoding:'utf8'})
const {images,text}=JSON.parse(payload)
for(const [key,data] of Object.entries(stills))assert(images[key]===data&&data.length>0&&data.length<=1100000,'desktop payload mismatch '+key)
assert.deepEqual(JSON.parse(text['lines.json']),require('../assets/journal/lines.json'))
const files=['Prism.css','Instrument.css','Companions.css','Center.css','Overview.css','Journal.css','Glass.css','Studio.css','Studio.js','StudioSchema.json','StudioLocale.json','StudioSkin.js','StudioWorkspace.js','StudioAssist.js','StudioStage.js','StudioStorage.js','StudioInsights.js','Prism.js','Companions.js','Motion.js','Actions.js','Layer.js','Center.js','Overview.js','Journal.js','JournalWriter.js','ModelPlot.js']
for(const f of files)assert.equal(text[f].trim().replaceAll('\r',''),fs.readFileSync(path.join(root,'src',f),'utf8').trim().replaceAll('\r',''),'code matches '+f)
const css=files.filter(f=>f.endsWith('.css')).map(key=>text[key]).join('\n')
const catalog=JSON.parse(text['catalog.json']),sprites=JSON.parse(text['frames.json'])
const source=text['Prism.js'].trim()+'('+[JSON.stringify(css),JSON.stringify({petX:[35,330,660,965]}),JSON.stringify(example),'true',text['Companions.js'],text['catalog.json'],stills.gpt?'{}':'{poseGallery:true}',text['Motion.js'],text['Actions.js'],text['frames.json'],text['Center.js'],text['Overview.js'],text['Journal.js'],text['JournalWriter.js'],text['ModelPlot.js'],text['lines.json'],'null',"{boot:"+text['Studio.js'].trim()+",schema:"+text['StudioSchema.json'].trim()+",locale:"+text['StudioLocale.json'].trim()+",skin:"+text['StudioSkin.js'].trim()+",work:"+text['StudioWorkspace.js'].trim()+",assist:"+text['StudioAssist.js'].trim()+",stage:"+text['StudioStage.js'].trim()+",storage:"+text['StudioStorage.js'].trim()+",insights:"+text['StudioInsights.js'].trim()+"}"].join(',')+')'
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 try{
  const p=await browser.newPage({viewport:{width:1050,height:875},deviceScaleFactor:1.5})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>errors.push(r.url()))
  await p.setContent(frame)
  await p.clock.install({time:new Date('2026-12-16T06:00:00Z')})
  await p.clock.pauseAt(new Date('2026-12-16T06:01:00Z'))
  const step=ms=>p.clock.runFor(ms)
  const feed=async bad=>{
    await p.evaluate(source)
    let batch={},size=0
    const push=()=>p.evaluate(set=>globalThis.__longlongCodexPrism_2.pictures(set),batch)
    for(const name of Object.keys(images).sort()){
      const val=bad&&name.startsWith('anim-')?'':images[name]
      if(size+val.length>1100000){await push();batch={};size=0}
      batch[name]=val;size+=val.length
    }
    await push();await step(120);await p.waitForTimeout(160)
  }
  const btn=i=>p.locator('.petFriend').nth(i)
  const pixels=i=>btn(i).locator('canvas').evaluate(c=>{
    const pix=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    let visible=0
    for(let j=3;j<pix.length;j+=4)if(pix[j]>=100)visible++
    return {coverage:visible/(c.width*c.height),seen:c.dataset.loaded,src:c.dataset.source,error:c.dataset.error}
  })
  for(const bad of [false,true]){
    await feed(bad)
    for(let i=0;i<4;i++){
      const a=await btn(i).boundingBox(),key=catalog[i].key
      const original=await pixels(i)
      assert(original.coverage>.1,key+' initial')
      await p.mouse.move(a.x+35,a.y+35);await p.mouse.down();await step(20)
      await p.mouse.move(a.x+35,142,{steps:5});await step(230)
      if(!bad)await p.waitForFunction(k=>[...document.querySelector('[data-longlong-companions]').shadowRoot.querySelectorAll('.petSprite')].some(c=>c.dataset.loaded===k+'-lift'),key,{polling:25,timeout:3200})
      const held=await pixels(i)
      assert(held.coverage>.14&&held.seen===(bad?original.seen:key+'-lift'),key+' blank when held '+JSON.stringify(held))
      assert.equal(!!held.error,bad)
      await p.mouse.up();await step(40)
      for(let j=0;j<25;j++){await step(55);assert((await pixels(i)).coverage>.1,key+' blank frame '+j)}
      await step(450)
    }
    console.log('PASS '+(bad?'missing sheet fallback':'real embedded frames')+', four carries and 100 nonblank flight/landing samples')
  }
  await feed(false)
  await p.evaluate(summary=>globalThis.__longlongCodexPrism_2.tick({
    summary,trend:[{at_ms:summary.updated_ms,tokens:summary.context.used,input:summary.request.input,
      cached:summary.request.cached_input,output:summary.request.output,reasoning:summary.request.reasoning_output}]
  },'center'),example)
  assert.equal(await p.locator('.centerReadout strong').textContent(),'133,487')
  await p.locator('.openOverview').click()
  assert.equal(await p.evaluate(()=>globalThis.__longlongCodexPrism_2.status().overview.days),0)
  await p.evaluate(()=>globalThis.__longlongCodexPrism_2.tick(null,null,null,{state:'ready',project:0,days:0,
    sessions:23,agents:4,messages:121,active:10,usage:{tokens:0,requests:0},projects:[],models:[],today:'2026-12-18',heat:{}}))
  assert.equal(await p.locator('.ovTile b').first().textContent(),'23')
  await p.locator('.ovDiary').click()
  assert(await p.locator('.jPaper').isVisible())
  assert.equal(await p.locator('.jHours span').count(),24)
  await p.locator('.jEditButton').click()
  assert(await p.locator('.jWriter').isVisible())
  assert(!await p.locator('.jGateway').isVisible())
  await p.locator('.jDraft').fill('本机随笔。')
  assert(!await p.locator('.jSave').isDisabled())
  await p.keyboard.press('Escape')
  await p.locator('.jTools .jPostButton').click()
  assert(await p.locator('.jPostcard').isVisible())
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await p.locator('.ovHead button[title="返回控制中心"]').click()
  assert.equal(await p.locator('.centerNav [role=tab]:visible').count(),8)
  await p.locator('#ll-tab-work').click()
  assert(await p.locator('#ml-work').isVisible())
  await p.locator('#ll-tab-look').click()
  assert(await p.locator('#ml-look').isVisible()&&!await p.locator('#ml-work').isVisible())
  await p.locator('#ll-tab-quota').click()
  assert.equal(await p.locator('.centerWheel b').first().textContent(),'86%')
  await p.locator('#ll-tab-pets').click()
  await p.locator('.petTips summary').click()
  await p.locator('.petSamples button:nth-child(3)').click()
  await p.locator('.petPaper canvas[data-loaded="2-office"]').waitFor({timeout:4000})
  await p.locator('.centerSmall').click()
  assert(await p.locator('.deck').isVisible())
  assert.equal(await p.locator('.gaugeTitle span').textContent(),'Miku-Long')
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  assert(await p.locator('.deck').isVisible())
  await p.keyboard.press('Escape')
  assert(!(await p.evaluate(()=>globalThis.__longlongCodexPrism_2.status().open)))
  console.log('PASS embedded control center, overview, quota, pet replay, signature and intentional dismissal')
  await p.evaluate(()=>{
    const root=document.querySelector('[data-codex-composer-root]')
    root.dataset.composerPlacement='home'
    root.classList.add('home-composer-anchor')
    globalThis.__longlongCodexPrism_2.tick({selection:'none',thread_suffix:''})
  })
  await step(90)
  assert.equal(await p.locator('.home-composer-anchor > [data-longlong-home]').count(),1)
  assert(await p.locator('.overviewDock').isVisible())
  const removed=await p.evaluate(async()=>{
    const root=document.querySelector('[data-codex-composer-root]')
    root.dataset.composerPlacement='thread'
    await Promise.resolve()
    return !root.querySelector('[data-longlong-home]')&&!globalThis.__longlongCodexPrism_2.status().overview
  })
  assert(removed,'the packaged renderer releases home before a frame or a fresh usage sample')
  await step(300)
  assert.equal(await p.locator('[data-longlong-home]').count(),0)
  console.log('PASS packaged landing card leaves before the next frame, even with stale home classes')
  const count=await p.evaluate(async({code,sprites,images,catalog})=>{
    const create=(0,eval)(code),photos=new Map()
    const cache=create(sprites,catalog,k=>createImageBitmap(new Blob([Uint8Array.fromBase64(images[k])],{type:'image/webp'})),photos)
    const temp=document.createElement('canvas')
    temp.width=temp.height=232
    const ctx=temp.getContext('2d',{willReadFrequently:true})
    for(const k of Object.keys(sprites)){
      cache.prime(k)
      const bmp=await photos.get(k)
      if(!bmp)throw Error('missing frame '+k)
      ctx.globalCompositeOperation='copy';ctx.drawImage(bmp,0,0)
      const raw=ctx.getImageData(0,0,232,232).data
      let pixels=0
      for(let j=3;j<raw.length;j+=4)if(raw[j]>120)pixels++
      if(pixels<5000||pixels>=50000)throw Error('bad coverage '+k+' '+pixels)
      bmp.close()
    }
    return photos.size
  },{code:text['Actions.js'],sprites,images:Object.fromEntries(Object.entries(images).filter(([n])=>n.startsWith('anim-'))),catalog})
  assert.equal(count,Object.keys(sprites).length)
  assert.deepStrictEqual(errors,[])
  console.log('PASS '+version+', '+count+' action frames are visible. Verified '+Object.keys(images).length+' embedded images')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
