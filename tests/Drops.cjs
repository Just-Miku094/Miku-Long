const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {app,frame,example}=require('./Fixture.cjs')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'../artifacts/prism')
fs.mkdirSync(root,{recursive:true})
let count=0
function check(v,label){assert.ok(v,label);count++}
function same(a,b,label){assert.deepStrictEqual(a,b,label);count++}
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',args:['--disable-background-networking','--no-first-run']})
 try{
  const page=await browser.newPage({viewport:{width:1320,height:914},deviceScaleFactor:1.5,timezoneId:'Asia/Shanghai'})
  const errors=[],net=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  page.on('request',req=>net.push(req.url()))
  page.setDefaultTimeout(4000)
  await page.setContent(frame)
  await page.evaluate(()=>{
    const main=document.querySelector('.wrapper')
    const pane=document.createElement('section')
    pane.setAttribute('data-app-action-timeline-scroll','true')
    pane.style.cssText='position:fixed;inset:76px 76px 0 175px;overflow:hidden auto;transform:translateZ(0);'
    document.body.append(pane);pane.append(main)
    main.style.overflow='clip'
    const other=document.createElement('button');other.id='native'
    other.style.cssText='position:absolute;top:130px;left:40px;width:60px;height:45px;'
    pane.prepend(other)
    window.actions=0;other.onclick=()=>{window.actions++}
  })
  await page.clock.install({time:new Date('2026-12-16T06:12:00Z')})
  await page.clock.pauseAt(new Date('2026-12-16T06:13:00Z'))
  await page.evaluate(()=>setInterval(()=>window.__longlongCodexPrism_2?.tick(null),1000))
  const step=t=>page.clock.runFor(t)
  const state=()=>page.evaluate(()=>globalThis.__longlongCodexPrism_2.status())
  const info=async i=>(await state()).companions.members[i]
  const pet=i=>page.locator('.petFriend').nth(i)
  const point=async i=>{const {bounds:r}=await info(i);return {x:r.x+r.width/2,y:r.y+r.height/2}}
  const load=async (prefs={})=>{await page.evaluate(app(prefs));await step(120);await page.waitForTimeout(110)}
  const grab=async i=>{let {x,y}=await point(i);await page.mouse.move(x,y);await page.mouse.down();await step(32)}
  const pull=async(x,y,t=155)=>{await page.mouse.move(x,y,{steps:5});await step(t)}
  const up=async(t=1)=>{await page.mouse.up();await step(t)}
  const advance=async (i,t)=>{await step(t);return info(i)}
  // Keep the input height fixed. Casts are from rest to provide repeatable
  // contact times and amplitudes, including the low energy case.
  const lineup={petX:[60,365,665,950],petIdle:'quiet'}
  const names=['gpt','gemini','claude','deepseek']
  async function cast(id,height,prefs={},support=-1) {
    await load({...lineup,...prefs})
    const origin=await point(id)
    const end=support>=0?await point(support):origin
    await grab(id)
    await pull(end.x+70*[.093,.142,.096,.143][id],origin.y-height,240)
    await page.waitForTimeout(135)
    const base=(await state()).companions.members
    await up()
    const history=[],started=[0,0,0,0],peak=[0,0,0,0],first=[Infinity,Infinity,Infinity,Infinity]
    let impact=-1,last=peak.slice()
    const shown=new Set()
    for(let k=0;k<104;k++){
      await step(17)
      const current=(await state()).companions.members
      const main=current[id]
      if(main.shown)shown.add(main.shown)
      if(main.pose==='bounce'&&impact<0)impact=k
      for(const [i,h] of current.entries()){
        if(i===id)continue
        if(h.ripple>0){
          if(last[i]===0)started[i]++
          first[i]=Math.min(first[i],k)
          peak[i]=Math.max(peak[i],h.ripple)
          check(impact>=0,'no pulse before physical landing')
          check(Math.abs(base[i].bounds.y-h.bounds.y-h.ripple)<.15,'companion really moves, independently of pose')
        }
        last[i]=h.ripple
      }
      history.push(main.action)
    }
    const final=(await state()).companions
    check(final.members.every(h=>!h.action&&!h.ripple)&&!final.layer&&!final.falling,'no stale sprite, force or layer')
    check((await page.locator('[data-ripple],[data-pin],[data-falling]').count())===0,'transient effects removed')
    if(height>500&&!prefs.petDrop){
      for(const frame of ['air0','air1','air2','air3','land0','land1','land2','land3']){
        check(history.includes(frame),'gesture '+names[id]+' '+frame)
        if(prefs.petFaces!==false)check(shown.has(names[id]+'-'+frame),'visible frame '+names[id]+' '+frame)
      }
      check(history.indexOf('land2')>=impact&&history.indexOf('land2')>history.indexOf('land0'),'compress on ground')
    }
    return {peak,started,first,history,impact}
  }
  for(const i of [0,1,2]){
    const rest=await cast(i,545)
    same(rest.started,[0,0,0,0],'ordinary landing never sends a shock')
  }
  const whale=await cast(3,545)
  same(whale.started,[1,1,1,0],'only the whale starts exactly one shock per friend')
  check(whale.first[0]>whale.first[1]&&whale.first[1]>whale.first[2],'near companions react first')
  check(whale.peak[2]>whale.peak[1]&&whale.peak[1]>whale.peak[0]&&whale.peak[0]>4,'attenuation by distance')
  const low=await cast(3,36)
  check(low.peak[2]>0&&low.peak[2]<whale.peak[2]*.65,'gentle bump after a short drop')
  check(!low.history.includes('land2'),'light steps do not deeply crouch')
  const bouncy=await cast(3,425,{petDrop:'bouncy'})
  same(bouncy.started,[1,1,1,0],'no recursive shocks on rebound')
  const caught=await cast(3,420,{},1)
  same(caught.started,[0,0,0,0],'no ground shock on a head')
  const quiet=await cast(3,425,{petEffects:false})
  same(quiet.started,[0,0,0,0],'effects preference honored')
  await page.emulateMedia({reducedMotion:'reduce'})
  same((await cast(3,425)).started,[0,0,0,0],'system reduced motion honored')
  same(errors,[],'no script errors');same(net,[],'local images only')
  console.log(count+' independent landing and ripple checks. High drop peaks '+whale.peak.map(Math.round)+' px. Light '+low.peak.map(Math.round)+' px.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
