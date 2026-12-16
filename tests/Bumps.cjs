// Real pointer events in the offline Codex composer. Reuse the same release
// for the graze, low flick, overflight, reduced motion and re-grab cases.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {app,frame}=require('./Fixture.cjs')
const assert=require('node:assert/strict')
let checks=0
function check(v,msg){assert.ok(v,msg);checks++}
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 try{
  const page=await browser.newPage({viewport:{width:1240,height:850},deviceScaleFactor:1.5})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  page.on('request',r=>errors.push(r.url()))
  await page.setContent(frame)
  await page.clock.install({time:new Date('2026-12-16T06:00:00Z')})
  await page.clock.pauseAt(new Date('2026-12-16T06:01:00Z'))
  const step=ms=>page.clock.runFor(ms)
  const status=()=>page.evaluate(()=>window.__longlongCodexPrism_2.status())
  const crew=async()=>(await status()).companions.members
  const point=async i=>{const r=(await crew())[i].bounds;return {x:r.x+r.width/2,y:r.y+r.height/2}}
  const init=async preferences=>{
    await page.mouse.move(60,60)
    await page.evaluate(app({petIdle:'quiet',petX:[85,500,825,990],...preferences}))
    await step(120);await page.waitForTimeout(105)
  }
  async function grab(id){
    const a=await point(id)
    await page.mouse.move(a.x,a.y);await page.mouse.down();await step(24)
  }
  async function release(){
    await page.mouse.up();await page.mouse.move(60,60)
  }
  const pin=[.093,.142,.096,.143]
  async function toss(id,target,dir,height=3,settings={}){
    const lineup=[840,990]
    const petX=pin.map((_,i)=>i===id?85:i===target?500:lineup.shift()).map(n=>dir===1?n:1000-n)
    await init({petX,...settings})
    const a=await point(target)
    await grab(id)
    const x=a.x-dir*111+pin[id]*70,y=a.y-height-6
    await page.mouse.move(x-dir*102,y);await step(195)
    for(let i=5;i>=0;i--){await page.mouse.move(x-dir*17*i,y);await step(16)}
    check((await crew()).every(h=>!h.tumble&&!h.ripple),'no tell while held')
    await release()
    return a
  }
  async function clean(){
    const s=await status()
    check(!s.companions.layer&&!s.companions.carrying&&!s.companions.falling,'layer and pointer clean')
    check(s.companions.members.every(h=>!h.ripple&&!h.tumble&&!h.action&&h.ready&&!h.waiting&&!h.recovery&&!h.helped),'no stale reaction')
    check(await page.locator('[data-ripple],[data-pin],[data-falling],[data-tumble],[data-recovery],[data-await-help]').count()===0,'no stale state')
  }
  const names=['gpt','gemini','claude','deepseek']
  const expect=[
    ['stumble','poise','rise','smooth','patSkirt','brush','grace'],
    ['stumble','pout','flop','sob','reach','wipe','rise','reassured'],
    ['stumble','teary','wipe','resolve','rise','proud','brave'],
    ['steady','peekSide','unfazed','snack','chew']
  ]
  const cat=()=>page.locator('.petFriend').nth(1)
  const tap=async id=>{await grab(id);await release();await step(40)}
  const rebounded=[]
  for(const [i,j,dir] of [[0,1,1],[1,2,-1],[2,3,1],[2,0,-1]]){
    const dest=await toss(i,j,dir)
    const phases=new Set(),art=new Set(),actors=new Set(),x=[]
    let pats=0,prior=null,stepCount=0,waitTime=0
    for(let k=0;k<180;k++){
      const delta=k<20?16:k<80?50:110
      await step(delta)
      stepCount+=delta
      const list=await crew()
      for(const [id,h] of list.entries())if(h.recovery)actors.add(id)
      const b=list[j]
      if(b.recovery){
        check(k>=5,'no anticipation before body contact')
        if(!phases.size)await page.waitForTimeout(125)
        phases.add(b.recovery)
        if(b.recovery==='patSkirt'&&prior!==b.recovery)pats++
        prior=b.recovery
        art.add(b.shown)
        check(!b.ripple,'no chain wave')
        if(b.waiting)waitTime+=delta
        if(j===3){
          check(!b.tumble&&b.state==='steady','the whale cannot be toppled')
          check(Math.abs(b.bounds.x+35-dest.x)<.5&&Math.abs(b.bounds.y+35-dest.y)<.1,'feet stay planted')
          check(await page.locator('.petFriend').nth(j).locator('.petSprite').evaluate(c=>!c.style.translate&&!c.style.rotate),'no impulse on whale canvas')
        }
      }
      x.push((list[i].bounds.x-list[j].bounds.x)*dir)
      if(phases.size&&!b.recovery&&stepCount>1550)break
    }
    assert.deepEqual([...actors],[j],'one direct hit')
    assert.deepEqual([...phases],expect[j],names[j]+' signature reaction')
    if(j===0)assert.equal(pats,2,'two taps of the skirt')
    if(j===1)check(waitTime>=9550&&waitTime<10150&&stepCount>=11550,'cat recovers alone after a real wait')
    for(let n=0;n<8;n++)check(art.has(names[j]+'-recover'+n),'visible reaction '+names[j]+'-'+n+' '+JSON.stringify([...art]))
    check(Math.abs(Math.max(...x)+45.5)<1.1&&x.at(-1)<-70,'rebound at contact then separate '+[i,j,dir,Math.max(...x),x.at(-1),x.slice(0,10)].join('/'))
    rebounded[j]=-x.at(-1)
    check(Math.abs((await point(j)).x-dest.x)<1,'defender stays at own station')
    assert.deepEqual((await status()).prefs.petBase,[-1,-1,-1,-1])
    await clean()
  }
  check(rebounded[3]>rebounded[0]+20,'thrower takes back the force from the whale')
  // A press on the crying kitten must not invoke the double click sticker,
  // teleport her, or start a second recovery. The timer must be interruptible.
  for(const mode of ['tap','keyboard','quiet','early','late']){
    await toss(2,1,1,3,{petSignals:mode!=='quiet'})
    await step(mode==='late'?9860:mode==='early'?220:2380)
    const start=(await crew())[1],prefs=(await status()).prefs
    if(mode!=='early'){
      check(start.waiting&&!start.helped,'waiting for help '+mode)
      check(await cat().evaluate(el=>el.getAttribute('aria-label').includes('扶')),'hint to help')
    }
    if(mode==='quiet')check(await cat().locator('.petSignal').isHidden(),'no speech when disabled')
    if(mode==='keyboard'){
      await cat().focus();await page.keyboard.press('Enter');await step(45)
    }else await tap(1)
    check((await crew())[1].helped,'assistance accepted '+mode)
    if(mode==='early')await step(455)
    if(mode==='tap')await tap(1)
    await step(255)
    check(['wipe','rise'].includes((await crew())[1].recovery),'does not stand instantly '+mode)
    await step(570)
    // The virtual clock advances the pose, but WebP decoding runs in real time.
    // Assert timing before waiting for the matching canvas to finish drawing.
    const thanks=(await crew())[1]
    check(thanks.recovery==='thanks','grateful wave timing '+mode+' '+thanks.recovery)
    await page.waitForFunction(()=>globalThis.__longlongCodexPrism_2.status().companions.members[1].shown==='gemini-recover7',null,{polling:25,timeout:3200})
    check((await crew())[1].shown==='gemini-recover7','grateful wave image '+mode)
    await step(850);await clean()
    const after=(await status()).prefs
    if(prefs){
      for(const k of ['petX','petBase','petLook'])assert.deepEqual(after[k],prefs[k],'help leaves settings alone')
    }else{
      assert.equal(mode,'early','only an immediate click can precede the thrower landing')
      assert.equal(after.petX[1],500);assert.equal(after.petLook[1],0)
      assert.deepEqual(after.petBase,[-1,-1,-1,-1])
    }
    check(await cat().evaluate(el=>!el.getAttribute('aria-label').includes('扶')),'normal hint restored')
  }
  await toss(0,1,1);await step(1110)
  await tap(3)
  await page.locator('.ProseMirror').fill('测试输入\n只在模拟窗口');await step(1140)
  check((await crew())[1].waiting&&!(await crew())[1].helped,'typing and pats elsewhere do not lift the cat')
  await grab(1);await page.mouse.move(575,260);await step(235)
  await page.waitForFunction(()=>globalThis.__longlongCodexPrism_2.status().companions.members[1].shown==='gemini-lift',null,{polling:24,timeout:3200})
  const held=(await crew())[1]
  check(held.state==='held'&&!held.waiting&&!held.recovery&&held.shown==='gemini-lift','drag overrides the help gesture '+JSON.stringify(held))
  await release();await step(2180);await clean()
  await step(10050);await clean()
  await page.locator('.ProseMirror').fill('')
  for(const dir of [1,-1]){
    await toss(0,1,dir,165)
    for(let i=0;i<20;i++){
      await step(17)
      const list=await crew()
      check(!list[1].tumble&&!list[1].ripple&&list[1].depth===0&&list[1].pose==='idle','head clearance')
    }
    check(((await point(0)).x-(await point(1)).x)*dir>90,'overflight has momentum')
    await step(1660);await clean()
  }
  // Only a nearby shoulder is touched after a near-vertical drop.
  for(const gap of [51,105]){
    await init({petX:[95,500,650,920]})
    const d=await point(1)
    await grab(0);await page.mouse.move(d.x-gap+70*pin[0],d.y-410);await step(225)
    await release()
    const jumped=new Set()
    for(let i=0;i<63;i++){
      await step(17)
      const list=await crew()
      for(const [k,h] of list.entries())if(h.ripple){
        check(i>=30&&list[0].pose!=='fall','no pre-contact jump')
        jumped.add(k)
      }
    }
    assert.deepEqual([...jumped],gap<65?[1]:[],'grazed companion only')
    await step(720);await clean()
  }
  await init({petX:[95,800,935,490]})
  const stillWhale=await point(3)
  await grab(0);await page.mouse.move(stillWhale.x-51+70*pin[0],stillWhale.y-410);await step(225)
  await release();await step(766)
  const anchored=(await crew())[3]
  check(anchored.state==='steady'&&!anchored.ripple&&!anchored.tumble,'whale stays still after vertical graze')
  await step(2350);await clean()
  await toss(1,0,1,3,{petEffects:false})
  await step(226)
  check(!(await crew()).some(h=>h.tumble),'effects preference')
  await step(1740);await clean()
  await toss(0,1,1,3,{petFaces:false})
  await step(450)
  const fixed=(await crew())[1]
  check(fixed.tumble==='sitdown'&&fixed.shown===fixed.sticker,'fixed sticker remains selected')
  await step(1260);await clean()
  await toss(1,2,-1);await step(630)
  check((await crew())[2].recovery==='teary','can re-grab seated friend')
  await grab(2)
  await page.mouse.move(550,235);await step(245)
  check((await crew())[2].state==='held'&&!(await crew())[2].tumble,'new drag replaces stumble')
  await release();await step(2040);await clean()
  await toss(0,1,1);await step(285)
  await page.evaluate(()=>globalThis.__longlongCodexPrism_2.tick(null,'pets'));await step(33)
  await clean()
  await page.keyboard.press('Escape');await step(80)
  await page.emulateMedia({reducedMotion:'reduce'})
  await toss(1,0,-1);await step(190)
  await clean()
  assert.deepEqual(errors,[])
  console.log(checks+' signature reactions, kitten help, planted whale, interrupted pose, overflight and shoulder checks passed.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
