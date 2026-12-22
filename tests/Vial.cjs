// Exercise the live meniscus and intentional dismissal with a local mock composer.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const {app,frame,example}=require('./Fixture.cjs')
const out=path.join(__dirname,'../artifacts/overview')
fs.mkdirSync(out,{recursive:true})
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 try{
  const context=await browser.newContext({viewport:{width:1020,height:820},deviceScaleFactor:1.5})
  const p=await context.newPage()
  p.setDefaultTimeout(4000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',()=>errors.push('unexpected network request'))
  await p.setContent(frame)
  await p.clock.install({time:new Date('2026-12-16T06:00Z')})
  await p.clock.pauseAt(new Date('2026-12-16T06:01Z'))
  const step=ms=>p.clock.runFor(ms)
  const loc=s=>p.locator(s)
  const tap=async s=>{await loc(s).click();await step(55)}
  const tick=(data,cmd)=>p.evaluate(([d,k])=>globalThis.__longlongCodexPrism_2.tick(d,k),[data,cmd])
  const open=async()=>assert.equal((await tick(null)).open,true,'no implicit auto-collapse')
  await p.evaluate(app({pets:false,theme:'dark'},example,{}))
  await step(100);await tap('.strip')
  // Freeze the first frame so the test always measures the animation's
  // initial scale even on a heavily loaded machine. A usage refresh can't
  // turn that transient transform into a new resting position.
  const panel=loc('.panel')
  const point=()=>panel.evaluate(el=>[el.style.left,el.style.top])
  await panel.evaluate(el=>{
    const anim=el.getAnimations().find(a=>a.animationName==='rise')
    if(anim){anim.pause();anim.currentTime=0}
    window.dispatchEvent(new Event('resize'))
  })
  await step(40)
  const firstPoint=await point()
  await panel.evaluate(el=>el.getAnimations().forEach(a=>a.finish()))
  const openBox=await panel.boundingBox()
  await tick({...example,updated_ms:example.updated_ms+4000});await step(70)
  assert.deepEqual(await point(),firstPoint,'updates never correct for an intermediate animation scale')
  assert.deepEqual(await panel.boundingBox(),openBox,'first data refresh must not move the open card')
  assert.equal(await loc('.gaugeTitle span').textContent(),'Miku-Long')
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await open()
  await loc('.ProseMirror').focus()
  await open()
  await p.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await open()
  const other=await p.context().newPage()
  await other.bringToFront();await p.bringToFront();await other.close()
  await open()
  await tick({...example,updated_ms:example.updated_ms+500});await open()
  for(const width of [1100,551,500,448,930]){
    await p.setViewportSize({width,height:800})
    await p.evaluate(()=>window.dispatchEvent(new Event('resize')));await step(140)
    await open()
    assert(await loc('.gaugeTitle').evaluate(node=>{
      const b=node.getBoundingClientRect()
      return [...node.children].every(c=>c.getBoundingClientRect().left>=b.left-.5&&c.getBoundingClientRect().right<=b.right+.5)
    }),'signature and percentage fit at '+width)
  }
  // CSS transitions use the browser's rendering clock, independently of
  // the mocked JS clock. Finish the preceding responsive resize first.
  await panel.evaluate(el=>{
    for(const a of el.getAnimations({subtree:true})){
      if(a.animationName==='rise'||a.transitionProperty==='height')a.finish()
    }
  })
  const frameBefore=await panel.boundingBox()
  await tick({...example,recent:{...example.recent,estimated_tokens_per_second:9.5}})
  await step(50)
  assert.equal(await loc('.strip .speed b').textContent(),'9.5 tok/s')
  assert.deepEqual(await panel.boundingBox(),frameBefore,'the speed can change digit count without moving the card')
  await tick(example);await step(55)
  const glass=loc('.glassTube'),water=loc('.water')
  const b=await glass.boundingBox(),x=b.x+b.width*.25,y=b.y+b.height*.79
  const before=await water.boundingBox()
  await p.mouse.move(x,y);await step(60)
  assert(await water.evaluate(e=>e.hasAttribute('data-wave')),'hover ripple')
  await p.mouse.down();await step(35);await p.mouse.up()
  const first=await loc('.vialRim').getAttribute('d')
  assert(first.length>100&&!/NaN|Infinity/.test(first),'finite line')
  assert(await loc('.waterPop').evaluateAll(nodes=>nodes.filter(n=>!n.hidden&&Number(n.style.opacity)>0).length>=2),'burst bubbles')
  await loc('.panel').screenshot({path:path.join(out,'Miku-Long.png'),animations:'allow'})
  await step(110)
  assert.notEqual(await loc('.vialRim').getAttribute('d'),first)
  assert.equal(await loc('.gaugeTitle b').textContent(),'52%')
  await p.mouse.move(60,60);await step(2800)
  assert.equal(await water.getAttribute('data-wave'),null,'damping returns to idle')
  assert(Math.abs((await water.boundingBox()).height-before.height)<.2,'preserve liquid level')
  await glass.focus();await p.keyboard.press('Space');await step(50)
  assert(await water.evaluate(e=>e.hasAttribute('data-wave')))
  await p.emulateMedia({reducedMotion:'reduce'});await step(140)
  await p.mouse.click(x,y);await step(60)
  assert.equal(await water.getAttribute('data-wave'),null,'no interaction when system motion reduced')
  await p.emulateMedia({reducedMotion:'no-preference'})
  await tap('.deskHead .centerEntry');await tap('#ll-tab-settings')
  await tap('.options button[aria-label="液面动效"]')
  await tap('.centerSmall')
  await p.mouse.click(x,y);await step(150)
  assert.equal(await water.getAttribute('data-wave'),null,'respect motion preference')
  await p.mouse.click(12,60);assert.equal((await tick(null)).open,false,'page click dismisses')
  await tap('.strip');await tap('.strip');assert.equal((await tick(null)).open,false,'second tap dismisses')
  await tap('.strip');await p.keyboard.press('Escape');assert.equal((await tick(null)).open,false)
  await tap('.strip');await tap('.deskX');assert.equal((await tick(null)).open,false)
  await tick(null,'center')
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')));await open()
  await p.mouse.click(10,10);assert.equal((await tick(null)).open,false)
  await p.evaluate(()=>globalThis.__longlongCodexPrism_2.dispose())
  for(const [width,design,dock] of [[540,'prism','line'],[380,'prism','auto'],[920,'classic','auto'],[1050,'prism','top']]){
    await p.setViewportSize({width,height:810})
    await p.evaluate(app({pets:false,design,dock},example,{}));await step(120)
    await tick(null,'show')
    await panel.evaluate(el=>el.getAnimations().forEach(a=>a.finish()))
    const baseline=await panel.boundingBox()
    for(const pct of [9,10,99,100]){
      await tick({...example,context:{used:pct*2584,window:258400,percent:pct,remaining:(100-pct)*2584},
        recent:{...example.recent,estimated_tokens_per_second:1.63*pct},request:{...example.request,cache_hit_percent:pct}})
      await step(65)
      assert.deepEqual(await panel.boundingBox(),baseline,design+' card stable at '+width+'px and '+pct+'%')
      assert.equal(await loc('.strip .primary b').textContent(),pct+'%')
    }
    await tick(example);await step(50)
    assert.deepEqual(await panel.boundingBox(),baseline,'the legend can return without changing height')
    await p.evaluate(()=>globalThis.__longlongCodexPrism_2.dispose())
  }
  assert.deepEqual(errors,[])
  console.log('PASS Miku-Long signature, focus changes, outside click, usage updates, liquid physics and reduced motion')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
