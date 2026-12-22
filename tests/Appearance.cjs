// Synthetic client chrome. Compare the whole visible shell with its untouched
// state. Never open, inspect or change a real conversation or the user's theme.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {app,frame,example}=require('./Fixture.cjs')
const schema=require('../src/StudioSchema.json')
const output=path.join(__dirname,'../artifacts/appearance')
fs.mkdirSync(output,{recursive:true})
const page=frame.replace('<html lang="zh-CN">','<html lang="zh-CN" data-theme="light" class="light">')
.replace('<body>',`<body><style>
html[data-theme=light]{color-scheme:light;--app-color-background-surface:#fff;--app-color-text-foreground:#191b1f;--app-color-text-secondary:#595e65;--app-color-background-elevated-primary:#f7f8fa;--app-shell-sidebar-docked-background:#f5f5f7;--wallpaper-sidebar-text:#292a30}
html[data-theme=dark]{color-scheme:dark;--app-color-background-surface:#202328;--app-color-text-foreground:#e8e9ef;--app-color-text-secondary:#bec4ca;--app-color-background-elevated-primary:#2e3033;--app-shell-sidebar-docked-background:#17191d;--wallpaper-sidebar-text:#dadbe0}
:root{--color-text:var(--app-color-text-foreground);--color-surface:var(--app-color-background-surface);--color-text-secondary:var(--app-color-text-secondary);--color-surface-elevated:var(--app-color-background-elevated-primary);--pane:218px}
body{font-size:15px}
[data-app-shell-frame]{height:100vh;display:grid;grid-template:36px 1fr/var(--pane) 1fr;background:linear-gradient(#fff7,#fff7);color:var(--color-text)}
.caption{padding:6px 20px;grid-column:1/-1;color:var(--color-text-secondary);background:var(--codex-titlebar-tint,transparent)}
aside{padding:16px;background:var(--app-shell-sidebar-docked-background);color:var(--wallpaper-sidebar-text);line-height:2.4}
nav span{display:block;padding:0 8px}
nav span:last-child{background:color-mix(in srgb,currentColor 7%,transparent);border-radius:10px}
[data-app-shell-main-surface]{position:relative;background:var(--color-surface);border-top-left-radius:12px;overflow:hidden}
[data-app-shell-main-surface] header{height:46px;padding:12px 24px;font-weight:600}
[data-app-shell-main-pane]{position:absolute;inset:46px 0 0}
[data-includes-composer]{height:100%;position:relative;background:var(--color-surface)}
.fade{pointer-events:none;position:absolute;inset:0 0 auto;height:40px;z-index:8;color:var(--color-surface);background-image:linear-gradient(currentColor,transparent)}
[data-app-action-timeline-scroll]{width:min(736px,92%);margin:auto;padding-top:30px;line-height:1.75}
[data-user-message-bubble]{width:max-content;max-width:100%;margin:8px 0 32px auto;border-radius:15px;background:var(--color-surface-elevated);padding:10px 17px}
[data-final-response] p,[data-model-selection-label]{color:var(--color-text)}
[data-activity-title]{color:var(--color-text-secondary);font-size:14px}
.files{margin:24px 0 12px;padding:14px 18px;background:var(--color-surface-elevated);color:var(--color-text);border:1px solid var(--app-color-border,#87878736);border-radius:12px}
.files strong{font-size:14px}.files div{line-height:2.2}.added,.removed{float:right;margin-left:16px}.added{color:#1db676}.removed{color:#ef6266}
.footer-test{pointer-events:none;position:absolute;inset:auto 0 0;height:150px}
.footer-test::before,.footer-test::after{position:absolute;content:"";inset:0 0 60px;background:linear-gradient(transparent,var(--color-surface))}
.footer-test::after{inset:auto 0 0;height:60px;background:var(--color-surface)}
.wrapper{left:calc(50% + var(--pane)/2);z-index:1;pointer-events:auto;width:min(736px,100vw - var(--pane) - 44px)}
@media(max-width:740px){:root{--pane:0px}aside{visibility:hidden}}
</style>
<div data-app-shell-frame><div class="caption h-(--app-shell-application-menu-height)">◫　　‹　　›　　 文件　　 编辑　　 视图　　 帮助</div>
<aside class="app-shell-left-panel"><nav data-sidebar-navigation-root><b>Codex</b><span>新聊天</span><span>插件</span><br><small>项目</small><span>Miku-Long</span><span>设计阅读界面</span></nav></aside>
<section data-app-shell-main-surface><header>设计阅读界面　⌄</header><div data-app-shell-main-pane>
<div class="fade bg-[image:var(--app-shell-content-fade)]"></div>
<div data-includes-composer><div data-app-action-timeline-scroll>
<div data-virtualized-turn><div data-local-conversation-user-anchor><div data-user-message-bubble>把阅读界面换成深色，再保留一点柔和的底光。</div></div>
<div data-turn-transcript><span data-activity-title>已完成　·　用时 21 秒</span>
<div data-final-response><div data-markdown-text-tone><p>正文和侧栏现在共用一套配色。下次打开时，仍然会保留你选好的主题。</p></div>
<div class="files"><strong>已编辑 2 个文件</strong><div>Window.css<span class="removed">−2</span><span class="added">+16</span></div><div>Notes.md<span class="removed">−1</span><span class="added">+4</span></div></div>
</div></div></div></div><div class="footer-test"><div data-thread-composer-backdrop>`)
.replace('<button class=model>GPT-6.3 Astra','<button class=model><span data-model-selection-label>GPT-6.3 Astra</span>')
.replace('</main></body>','</main></div></div></div></div></section></div></body>')
const snapshot=()=>{
 const read=(s,p='color',pseudo)=>{
   const value=getComputedStyle(document.querySelector(s),pseudo)[p]
   if(p!=='color'||!value.startsWith('color('))return value
   const ctx=document.createElement('canvas').getContext('2d')
   ctx.fillStyle=value;ctx.fillRect(0,0,1,1)
   return 'rgb('+Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3).join(', ')+')'
 }
 const bg=(s,pseudo)=>read(s,'backgroundColor',pseudo)
 return {
  host:document.documentElement.dataset.theme,scheme:read('html','colorScheme'),style:document.documentElement.getAttribute('style'),
  main:bg('[data-app-shell-main-surface]'),chat:bg('[data-includes-composer]'),sidebar:bg('aside'),
  top:read('.fade','backgroundImage'),bottom:read('.footer-test','backgroundImage','::before'),fill:bg('.footer-test','::after'),
  bar:bg('.caption'),app:bg('[data-app-shell-frame]'),title:read('header'),folder:read('nav'),text:read('p'),user:read('[data-user-message-bubble]'),
  model:read('[data-model-selection-label]'),composer:bg('[data-composer-surface-variant]'),
  file:bg('.files'),fileText:read('.files'),added:read('.added'),removed:read('.removed'),secondary:read('[data-activity-title]'),
  opacity:read('[data-activity-title]','opacity'),family:read('p','fontFamily'),size:read('p','fontSize')
 }
}
function contrast(a,b){
 const l=c=>c.match(/\d+/g).slice(0,3).map(v=>v/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0)
 return (Math.max(l(a),l(b))+.05)/(Math.min(l(a),l(b))+.05)
}
let count=0
const check=(ok,note)=>{assert.ok(ok,note);count++}
function verify(s,dark,host,label){
 check(s.host===host&&s.scheme===(dark?'dark':'light'),label+' host setting preserved')
 check(s.main===s.chat&&s.top.includes(s.chat),label+' top edge')
 check(s.bottom.includes(s.chat)&&s.fill===s.chat,label+' footer fade and fill')
 check(s.app===s.sidebar&&s.bar===s.sidebar,label+' title bar and sidebar')
 for(const [fg,bg] of [['title','main'],['folder','sidebar'],['secondary','chat'],['text','chat'],['fileText','file'],['model','composer']])
   check(contrast(s[fg],s[bg])>=4.5,label+' '+fg+' contrast '+s[fg]+' / '+s[bg])
 check(s.added==='rgb(29, 182, 118)'&&s.removed==='rgb(239, 98, 102)',label+' semantic colors')
}
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
   args:['--disable-background-networking','--disable-sync','--no-first-run']})
 try{
  const p=await browser.newPage({viewport:{width:1310,height:860},deviceScaleFactor:1.25,colorScheme:'dark'})
  const errors=[]
  p.setDefaultTimeout(3500)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>r.request().url()==='http://appearance.test/'?r.fulfill({status:200,contentType:'text/html;charset=utf-8',body:page}):r.abort())
  await p.goto('http://appearance.test/')
  const q=s=>p.locator(s),wait=ms=>p.waitForTimeout(ms)
  const shot=name=>p.screenshot({path:path.join(output,name+'.png'),animations:'disabled',scale:'device'})
  const click=async s=>{await q(s).first().click();await wait(65)}
  const pick=v=>click('.mlStudio [data-setting=skin] [data-value='+v+']')
  const state=()=>p.evaluate(snapshot)
  const prefs=()=>p.evaluate(()=>globalThis.__longlongCodexPrism_2.status().prefs)
  const destroy=()=>p.evaluate(()=>globalThis.__longlongCodexPrism_2.dispose())
  const reset=()=>click('.mlRestore'),undo=()=>click('.mlBanner button')
  const native=async v=>{await p.evaluate(t=>{const root=document.documentElement;root.dataset.theme=t;root.className=t},v);await wait(65)}
  const visible=async()=>{await p.keyboard.press('Alt+Shift+m');await wait(200)}
  const start=async settings=>{await p.evaluate(app({pets:false,...settings},example,{}));await wait(180)}
  const clean=async baseline=>{
    assert.deepEqual(await state(),baseline)
    check(await p.evaluate(()=>!document.querySelector('[data-ml-skin],[data-ml-conversation],[data-ml-background],[data-ml-effects]')&&
      document.adoptedStyleSheets.length===1&&document.adoptedStyleSheets[0]===window.previousSheet),'reset leaves only the host sheet')
  }
  await p.evaluate(()=>{
    window.previousSheet=new CSSStyleSheet()
    previousSheet.replaceSync(':root{--unrelated:1}')
    document.adoptedStyleSheets=[previousSheet]
  })
  const original=await state()
  await start()
  await clean(original)
  await visible()
  await click('#ml-look .mlPresets button:nth-child(2)')
  verify(await state(),true,'light','polar')
  await visible();await shot('Polar');await visible()
  await reset();await clean(original)
  check(await q('[data-longlong-meter][data-dark]').count()===0,'meter follows native light immediately')
  await undo();verify(await state(),true,'light','undo')
  await reset()
  for(const [key,dark] of [['obsidian',true],['charcoal',true],['crystal',false],['alabaster',false],['auto',false]]){
    await pick(key);verify(await state(),dark,'light',key)
    if(key==='obsidian'){await visible();await shot('Obsidian');await visible()}
  }
  await native('dark');verify(await state(),true,'dark','follow native dark')
  await pick('crystal');verify(await state(),false,'dark','light over dark')
  await visible();await shot('Crystal');await visible()
  await reset()
  check(await q('[data-longlong-meter][data-dark]').count()===1,'meter returns to native dark immediately')
  const darkState=await state()
  await destroy()
  await clean(darkState)
  await native('light')
  await clean(original)
  // Composite a light/dark test field under the real CSS filters and veil.
  // Measuring the base token alone misses the moon or a firefly behind text.
  for(const [key,width] of [['obsidian',1310],['charcoal',980],['crystal',980],['alabaster',1310]]){
    await p.setViewportSize({width,height:860})
    const dark=['obsidian','charcoal'].includes(key)
    await start({studio:{skin:key,wall:'moon',wallMotion:false,opacity:100,mask:0,dim:0,saturation:180}})
    const colors=await state()
    const area=await q('[data-includes-composer]').boundingBox()
    const clip={x:Math.round(area.x+area.width/2-330),y:Math.round(area.y+96),width:660,height:96}
    await q('[data-app-action-timeline-scroll]').evaluate(n=>n.style.visibility='hidden')
    await q('[data-ml-background] canvas').evaluate((c,night)=>{
      const ctx=c.getContext('2d')
      ctx.fillStyle=night?'#ffffff':'#000000';ctx.fillRect(0,0,c.width,c.height)
    },dark)
    const png=await p.screenshot({clip,scale:'css'})
    const samples=await p.evaluate(async bytes=>{
      const img=new Image();img.src='data:image/png;base64,'+bytes;await img.decode()
      const c=document.createElement('canvas');c.width=img.width;c.height=img.height
      const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0)
      return [4,330,655].map(x=>'rgb('+Array.from(ctx.getImageData(x,45,1,1).data).slice(0,3).join(',')+')')
    },png.toString('base64'))
    for(const fg of ['text','secondary'])for(const bg of samples)
      check(contrast(colors[fg],bg)>=4.5,key+' on a fully opaque wallpaper '+fg+' / '+bg)
    check(samples.every(bg=>contrast(colors.chat,bg)>1.05),key+' wallpaper remains visible')
    await q('[data-app-action-timeline-scroll]').evaluate(n=>n.style.removeProperty('visibility'))
    await destroy()
    await clean(original)
  }
  await p.setViewportSize({width:1310,height:860})
  // The restore operation is intentionally narrower than a workbench reset.
  const independent={walls:false,petTools:false,assist:true,drafts:true,guard:true,guardAt:77,stripOrder:'speed',saver:'always',motionMode:'reduce',fps:'15'}
  const custom={skin:'obsidian',accent:'custom',customAccent:'#ad4848',corners:'round',bubble:'aura',dualTone:true,atmosphere:true,flow:true,
    ripple:true,caret:true,shimmer:true,spark:true,quietView:true,uiFont:'Arial',textFont:'Georgia',codeFont:'Consolas',terminalFont:'Cascadia Mono',
    uiSize:17,textSize:19,codeSize:18,terminalSize:17,lineHeight:175,ligatures:true,wall:'tide',opacity:32,blur:15,dim:25,mask:97,saturation:45,
    wallFit:'contain',wallFocus:21,wallSpeed:80,wallMotion:false,wallPointer:true}
  const meter={hue:'jade',material:'plain',theme:'dark',motion:false,design:'classic',style:'ring'}
  const kept={pets:false,dashboard:false,threshold:79,compact:true,speed:false}
  await start({...meter,...kept,studio:{...custom,...independent}})
  await visible();await reset()
  const result=await prefs()
  for(const [key,prior] of Object.entries(custom)){
    const rule=schema[key],expected=Array.isArray(rule)?rule[0]:rule==='font'?'':rule==='color'?'#5379f6':rule
    check(result.studio[key]===expected&&expected!==prior,'original '+key)
  }
  for(const [k,v] of Object.entries(independent))check(result.studio[k]===v,'preserve '+k)
  for(const [k,v] of Object.entries({...kept,theme:'auto',hue:'blue',material:await p.evaluate(()=>matchMedia('(prefers-reduced-transparency: reduce)').matches?'mist':'glass'),style:'vial',design:'prism',motion:true}))check(result[k]===v,'meter '+k)
  await clean(original)
  await undo()
  const restored=await prefs()
  for(const [k,v] of Object.entries(custom))check(restored.studio[k]===v,'undo '+k)
  for(const [k,v] of Object.entries(meter))check(restored[k]===v,'undo meter '+k)
  await reset()
  const persisted=await prefs()
  await destroy()
  await start(persisted)
  await clean(original)
  await visible()
  for(const [width,zoom] of [[320,.9],[390,1],[760,1.3],[1290,1.25],[1660,1]]){
    await p.setViewportSize({width,height:820});await p.evaluate(z=>document.body.style.zoom=z,zoom);await wait(165)
    check(await q('.mlRestore').evaluate(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.width>40&&r.height>=24&&b.scrollWidth<=b.clientWidth+1}),'visible restore '+width)
  }
  await pick('obsidian')
  await reset()
  await q('.mlBanner').waitFor({state:'hidden',timeout:7600})
  check(!await q('[data-ml-skin]').count()&&!await q('.mlBanner button:visible').count(),'restore stays in effect after undo expires')
  await pick('obsidian')
  await p.evaluate(()=>document.querySelector('[data-includes-composer]').remove())
  await p.evaluate(()=>globalThis.__longlongCodexPrism_2.tick(null))
  await wait(150)
  check(!await q('[data-ml-skin]').count()&&await p.evaluate(()=>document.adoptedStyleSheets.length===1),'detach on navigation to a different surface')
  await destroy()
  assert.deepEqual(errors,[])
  console.log('PASS Appearance · '+count+' checks')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
