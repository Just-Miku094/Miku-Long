// Use a simulated composer and a controlled browser clock. No live Codex input.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {app,frame,example,stills}=require('./Fixture.cjs')
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const dir=path.resolve(__dirname,'../artifacts/prism')
fs.mkdirSync(dir,{recursive:true})
let tests=0
function check(value,label){assert.ok(value,label);tests++}
function same(a,b,label){assert.deepEqual(a,b,label);tests++}
const stack=[1,3,0,-1],free=[-1,-1,-1,-1],spot=x=>[x,x,x,x]
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 try{
  const page=await browser.newPage({viewport:{width:960,height:830},deviceScaleFactor:1.25})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.stack);console.error(e.stack)})
  page.on('request',r=>errors.push(r.url()))
  await page.setContent(frame)
  await page.clock.install({time:new Date('2026-12-16T07:00Z')})
  await page.clock.pauseAt(new Date('2026-12-16T07:01Z'))
  await page.evaluate(images=>{
   window.images=images;Math.random=()=>window.seed
   setInterval(()=>window.__longlongCodexPrism_2?.tick(null),1000)
  },stills)
  const step=t=>page.clock.runFor(t)
  const state=()=>page.evaluate(()=>window.__longlongCodexPrism_2.status())
  const read=async()=>(await state()).companions
  const load=async(prefs={},seed=0)=>{
    await page.mouse.move(12,12)
    await page.evaluate(seed=>window.seed=seed,seed)
    await page.evaluate(app(prefs,example,{}))
    await page.evaluate(()=>window.__longlongCodexPrism_2.pictures(window.images))
    await step(100);await page.waitForTimeout(65)
  }
  const center=async i=>{
    const b=(await read()).members[i].bounds
    return {x:b.x+b.width/2,y:b.y+b.height/2}
  }
  const click=async i=>{const p=await center(i);await page.mouse.click(p.x,p.y);await step(45)}
  const rainbow=page.locator('.petCrown')
  const tip=async()=>{
    check(await rainbow.isVisible(),'rainbow has an accessible button')
    const box=await rainbow.boundingBox()
    await page.mouse.click(box.x+box.width/2,box.y+box.height*.48)
    await step(32)
    await page.mouse.move(4,4)
  }
  const split=async label=>{
    const {companions:c,prefs:p}=await state()
    check(c.height===1&&!c.wobbling&&!c.falling&&!c.layer&&!c.carrying,'settled '+label)
    same(p.petBase,free,'all connections removed '+label)
    const r=c.members.map(h=>h.bounds).sort((a,b)=>a.x-b.x)
    const bounds=await page.locator('[data-composer-surface-variant]').boundingBox()
    for(const [i,b] of r.entries()){
     check(b.x>=bounds.x-.5&&b.x+b.width<=bounds.x+bounds.width+.5,'inside rim '+label)
     check(Math.abs(b.y+b.height-bounds.y)<.5,'feet reach rim '+label)
     if(i)check(b.x-r[i-1].x>=b.width-.5,'separate stations '+label)
    }
    check(!await rainbow.isVisible(),'crown removed '+label)
  }
  // An old tower stays up even with a zero RNG. A normal pat is not a push.
  await load({petBase:stack,petX:spot(420)})
  await step(12700)
  check((await read()).height===4,'restoring a stack does not draw a new event')
  await click(2)
  check((await read()).members[2].pose==='pat'&&(await read()).height===4,'head pats still work')
  await step(2000)
  await tip()
  check((await read()).wobbling,'tipping the rainbow starts the sway')
  const whale=await center(3)
  await step(450)
  check(Math.abs((await center(2)).x-whale.x)>3,'top moves first')
  check(Math.abs((await center(3)).x-whale.x)<.5,'whale holds the bottom')
  await step(382)
  const airborne=await read()
  check(airborne.height===1&&airborne.falling===3&&airborne.layer,'three independent arcs over DeepSeek')
  check(!airborne.members.some(m=>m.ripple),'no wave when whale stays planted')
  await step(1510)
  await split('manual')
  check(Math.abs((await center(3)).x-whale.x)<1,'base planted on normal width')
  check((await read()).members[1].waiting,'kitten asks for help after falling')
  await click(1)
  check((await read()).members[1].helped,'a pat still helps the kitten')
  await step(1800)
  check((await read()).members.every(m=>!m.recovery),'all four recover')
  // On both walls and on a narrow rim, the landing sites must be available.
  for(const [width,x] of [[970,0],[970,1000],[332,485],[270,0],[470,960]]){
   await page.setViewportSize({width,height:825})
   await load({petBase:stack,petX:spot(x),petSize:'large',petUnsteady:false})
   await tip();await step(2540)
   await split(width+'px '+x)
  }
  await page.setViewportSize({width:960,height:830})
  await load({petBase:[-1,0,1,2],petX:spot(380)})
  await tip()
  let ripple=false
  for(let i=0;i<49;i++){
   await step(43)
   const c=await read()
   ripple||=c.members.some(m=>m.ripple>0)
   check(!c.members[3].ripple,'a falling whale never shakes herself')
  }
  check(ripple,'the whale shakes landed companions on her first contact')
  await split('heavy top')
  await load({petBase:stack,petX:spot(540)})
  await tip();await step(205);await click(2);await step(1650)
  check(!(await read()).wobbling&&(await read()).height===4,'catch during sway cancels collapse')
  await tip();await step(798)
  const top=await center(2)
  await page.mouse.move(top.x,top.y);await page.mouse.down();await step(60)
  await page.mouse.move(430,252);await step(210)
  check((await read()).carrying,'catch the top in flight')
  await page.mouse.up();await step(2450)
  check(!(await read()).falling&&!(await read()).carrying&&!(await read()).layer,'caught member releases cleanly')
  await page.emulateMedia({reducedMotion:'reduce'})
  await load({petBase:stack,petX:spot(50)})
  await tip();await split('reduced motion')
  await page.emulateMedia({reducedMotion:'no-preference'})
  // Complete a new tower via actual key events on the last actor. Test the
  // random event, the 20% boundary, and disabled automatic modes separately.
  for(const [seed,prefs,expected] of [[0,{},true],[.199,{},true],[.2,{},false],[.95,{},false],[0,{petUnsteady:false},false],[0,{petIdle:'quiet'},false],[0,{petDrop:'instant'},false]]){
   await load({petBase:[1,3,-1,-1],petX:[240,240,686,240],...prefs},seed)
   await page.locator('.petFriend').nth(2).press('ArrowUp')
   await step(2700)
   check((await read()).height===4,'tower stays up for a moment '+seed)
   await step(7300)
   const c=await read()
   same(c.height,expected?1:4,'new tower only, seed '+seed+JSON.stringify(prefs))
   if(!expected){
    await step(33000);same((await read()).height,4,'no hidden repeating roll')
   }
  }
  // Frequency changes waiting time only. Sample exactly 1.6s into the walk.
  const lanes=[]
  for(const [freq,first] of [['rare',9126],['normal',3510],['often',1790]]){
    await load({petFrequency:freq,petX:[0,370,600,905],petPace:'brisk'})
    await step(first-135)
    check(!(await read()).excursion,freq+' waits before walking')
    const home=await center(0)
    await step(110)
    check((await read()).excursion,freq+' first walk')
    await step(1525)
    lanes.push((await center(0)).x-home.x)
  }
  check(Math.max(...lanes)-Math.min(...lanes)<1.6&&Math.min(...lanes)>50,'same relaxed stride at all frequencies '+lanes)
  console.log('Travel after 1.6 seconds, rare / normal / often',lanes)
  // Capture gift, palms and receiving pose in both directions. No placement
  // write, badge or bubble is required for a voluntary exchange.
  const present=page.locator('.petPresent')
  // createImageBitmap runs on real time even while the page clock is
  // paused. Wait for the requested pixels without advancing the exchange.
  async function decoded(predicate){
    const until=Date.now()+2500
    let c=await read()
    while(!predicate(c)&&Date.now()<until){
      await page.waitForTimeout(20)
      c=await read()
    }
    return c
  }
  const snapshots=new Set()
  for(const [i,seed] of [[0,0],[1,.26],[2,.51],[3,.78]]){
    const j=(i+1)%4,mask=(1<<i)|(1<<j)
    const prefs={petMask:mask,petFrequency:'often',petIdle:'stay',petSize:'large',petX:[245,455,675,875]}
    await load(prefs,seed)
    let c=await read()
    for(let t=0;t<200&&!c.exchange;t++){await step(120);c=await read()}
    check(c.exchange,'two neighbours arrange a visit '+i)
    same(c.exchange,[i,j],'right pair, sender and recipient '+i)
    const start=c.members.map(m=>m.bounds)
    await step(1100)
    const showing=c=>c.members.every(m=>m.shown?.includes('-social')&&m.pose==='exchange')
    c=await decoded(showing)
    check(showing(c),'loaded social artwork '+i)
    check(await present.isVisible(),'gift is visible')
    snapshots.add(await present.evaluate(a=>a.toDataURL()))
    check(await present.evaluate(a=>getComputedStyle(a).pointerEvents==='none'),'decorative gift lets clicks pass through')
    check(c.members.every((h,n)=>Math.abs(h.bounds.x-start[n].x)<1),'no teleport during exchange')
    same((await state()).changed,false,'a voluntary exchange never writes preferences or homes')
    await step(950)
    const hugged=c=>c.members.some(m=>m.shown?.endsWith('social6'))
    check(hugged(await decoded(hugged)),'present hugged '+i)
    await step(1220)
    check(!(await read()).exchange&&!await present.isVisible(),'gift cleared and both controls released')
  }
  same(snapshots.size,4,'four individual gift drawings')
  await load({petMask:3,petX:[0,1000,-1,-1],petFrequency:'often',petIdle:'stay'})
  let remote=await read()
  for(let i=0;i<190&&!remote.exchange;i++){await step(130);remote=await read()}
  check(remote.exchange,'distant pair can wave')
  await step(1060)
  check((await read()).members.some(m=>m.action==='social3')&&!await present.isVisible(),'distant pair waves without a long projectile')
  await step(2000)
  check(!(await read()).exchange,'distant wave finishes')
  for(const opt of [{petEffects:false},{petSocial:false},{petIdle:'quiet'},{petFaces:false},{petMask:1}]){
    await load({...opt,petFrequency:'often'})
    for(let k=0;k<15;k++){
      await step(1320)
      check(!(await read()).exchange,'no exchange '+JSON.stringify(opt))
    }
  }
  await load({petBase:stack,petIdle:'stay',petFrequency:'often'})
  let tower=await read()
  for(let t=0;t<240&&!tower.exchange;t++){await step(120);tower=await read()}
  check(tower.exchange,'a stacked pair can also interact')
  const [a,b]=tower.exchange
  same(Math.abs(tower.members[a].depth-tower.members[b].depth),1,'gift reaches the next layer')
  await step(1040);await page.waitForTimeout(50)
  await click(a)
  check(!(await read()).exchange&&!await present.isVisible()&&(await read()).height===4,'a pat can interrupt the exchange without separating the tower')
  await load({petIdle:'quiet'})
  await step(93000)
  const silent=await read()
  check(!silent.excursion&&!silent.exchange&&silent.members.every(m=>!m.asleep&&m.pose==='idle'),'quiet remains still across the first nap')
  same(errors,[],'no page errors or network requests')
  console.log(tests+' party and activity checks passed.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
