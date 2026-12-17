// Idle actions in a mock composer. This never connects to a running client.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {app,frame,example,stills}=require('./Fixture.cjs')
const frames=require('../assets/gijinka/actions/frames.json')
const cast=require('../assets/gijinka/catalog.json')
const actions=vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../src/Actions.js'),'utf8'))
const {pastimes,key}=actions(frames,cast)
const expected=new Set()
for(const [i,clips] of pastimes.entries()){
  assert.equal(Object.keys(clips).length,i===2?5:4)
  for(const [pose,clip] of Object.entries(clips)){
    let last=0
    const sizes=new Set(),poses=new Set()
    for(const beat of clip){
      const name=key(i,beat.frame),cell=frames[name]
      assert(cell&&stills[cell[0]],'packaged '+name)
      const [,x,y,w,h,anchor,base,registration]=cell
      assert(x>0&&y>0&&base<=h&&anchor>0&&registration>=Math.max(w,h,2*anchor,2*(w-anchor)))
      assert(beat.until-last>=110,'hold the drawing long enough to read '+name)
      last=beat.until;sizes.add(registration);poses.add(name);expected.add(name)
    }
    assert(last>=1700&&last<=(pose==='office'?5400:3500),'bounded idle action')
    assert.equal(poses.size,pose==='office'?8:4)
    assert.equal(sizes.size,1,'consistent size over the whole sequence')
  }
}
assert.equal(expected.size,72)
const looks=[3,0,9,1]
const selected=cast.map(({options},i)=>options[looks[i]][0])
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 try{
  const p=await browser.newPage({viewport:{width:880,height:838}})
  p.setDefaultTimeout(4000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>errors.push(r.url()))
  await p.setContent(frame)
  await p.clock.install({time:new Date('2026-12-16T08:00Z')})
  await p.clock.pauseAt(new Date('2026-12-16T08:01Z'))
  await p.evaluate(({images,example})=>{
    window.images=images;window.sample=example;Math.random=()=>.37
    window.current=()=>window.__longlongCodexPrism_2
    window.companions=()=>current().status().companions
    setInterval(()=>{
      if(!window.current())return
      if(!window.working)return current().tick(null)
      const now=Date.now()
      current().tick({...sample,turn:{state:'working',at_ms:window.start},updated_ms:now})
    },800)
    setInterval(()=>{
      if(!window.stats||!window.current())return
      const list=companions().members,s=window.stats
      s.max=Math.max(s.max,list.filter(m=>m.pastime).length)
      for(const [i,m] of list.entries()){
        if(m.pastime){
          if(!s.previous[i]?.pastime||s.previous[i].pose!==m.pose){
            s.starts.push(Date.now())
            s.history[i].push(m.pose)
          }
          const b=m.bounds
          if(m.asleep||m.state!=='home'||Math.abs(b.x-s.home[i].x)>.1||Math.abs(b.y-s.home[i].y)>.1)s.interference++
          s.drawings[m.key+'-'+m.pastime]=true
        }
      }
      s.previous=list
    },70)
  },{images:stills,example})
  const step=t=>p.clock.runFor(t)
  const get=()=>p.evaluate(()=>companions())
  async function load(prefs={},working=false){
    await p.mouse.move(10,10)
    await p.evaluate(on=>{window.working=on;window.stats=null;window.start=Date.now()},working)
    await p.evaluate(app({petLook:looks,petIdle:'stay',petSocial:false,petX:[65,345,655,935],petFrequency:'often',...prefs},example,{}))
    await p.evaluate(()=>current().pictures(images))
    await step(85)
    await p.waitForTimeout(75)
    await p.evaluate(()=>window.stats={home:companions().members.map(m=>m.bounds),previous:[],starts:[],history:[[],[],[],[]],max:0,drawings:{},interference:0})
  }
  await load({},true)
  await step(145000)
  const stats=await p.evaluate(()=>window.stats)
  assert.equal(stats.interference,0)
  assert.equal(stats.max,2,'never all four, occasionally a pair')
  assert(stats.starts.every((t,i)=>!i||t-stats.starts[i-1]>=960),'independent starts')
  for(const [i,seen] of stats.history.entries()){
    const choices=Object.keys(pastimes[i])
    assert(seen.length>=choices.length,cast[i].key+' gets time for each routine while working')
    assert.deepEqual(new Set(seen.slice(0,choices.length)),new Set(choices))
    assert(!seen.some((name,j)=>j&&seen[j-1]===name),'no immediate repeats')
  }
  assert.deepEqual((await get()).members.map(m=>m.sticker),selected)
  assert.equal(Object.keys(stats.drawings).length,expected.size)
  console.log('PASS distinct actions per companion during a long task',stats.history.map(h=>h.length))
  // Grab midway through the cat's routine. A deferred paint from a former
  // animation must never overwrite the lift, the subsequent fall, or a pat.
  await load()
  await step(1050);await p.waitForTimeout(85)
  const cat=(await get()).members[1]
  assert(cat.pastime&&cat.shown==='gemini-'+cat.pastime)
  const x=cat.bounds.x+cat.bounds.width/2,y=cat.bounds.y+cat.bounds.height/2
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x-12,y-140)
  await step(530);await p.waitForTimeout(115)
  const held=(await get()).members[1]
  assert.equal(held.pastime,null)
  assert.equal(held.shown,'gemini-lift')
  await p.mouse.up();await step(1850)
  assert.equal((await get()).falling,0)
  await load()
  await step(1030)
  const before=(await get()).members[1]
  await p.locator('.ProseMirror').fill('输入测试')
  await step(175)
  const during=(await get()).members[1]
  assert(before.pastime&&during.pose===before.pose,'typing leaves a companion alone')
  await p.mouse.click(x,y);await step(60)
  const pat=(await get()).members[1]
  assert(!pat.pastime&&pat.pose==='pat')
  console.log('PASS grab, click and typing priority')
  await load({petEffects:false})
  await step(1100)
  assert((await get()).members.some(m=>m.pastime),'art remains without particles')
  assert.equal(await p.locator('[data-detail]').count(),0)
  await p.evaluate(()=>current().tick(null,'pets'))
  await step(150)
  const tap=locator=>locator.evaluate(b=>b.click())
  const canvas=p.locator('.petPaper canvas')
  await tap(p.locator('.petNav button').last())
  const seen=new Set()
  for(const i of [1,2,3,0]){
    await tap(p.locator('.petGallery .petSelectors button').nth(i))
    for(const [j,name] of Object.keys(pastimes[i]).entries()){
      const clip=pastimes[i][name]
      await tap(p.locator('.petDemos button').nth(j))
      await p.locator('.petPaper canvas[data-loaded="'+i+'-'+name+'"]').waitFor()
      let elapsed=0
      for(const beat of clip){
        const current=await canvas.getAttribute('data-frame')
        assert.equal(current,beat.frame,'preview '+name)
        if(name==='office'){
          const line=p.locator('.petDemoLayer .petSignal')
          assert.equal(await line.textContent(),beat.detail==='question'?'中文？':'')
          const stamp=p.locator('.petDemoLayer .petSeal')
          assert.equal(await stamp.isVisible(),beat.detail==='stamp')
          if(beat.detail==='stamp')assert.equal(await stamp.textContent(),'封号！')
        }
        seen.add(key(i,current))
        await step(beat.until-elapsed);elapsed=beat.until
      }
    }
  }
  assert.deepEqual(seen,expected)
  assert((await get()).paused&&(await get()).members.every(m=>!m.pastime))
  await tap(p.locator('.petDemos button').first())
  await step(400)
  await tap(p.locator('.petAngles button').first())
  await step(2050)
  assert.equal(await canvas.getAttribute('data-frame'),null,'cancel outdated preview')
  await p.evaluate(()=>current().tick(null,'close'))
  await step(55)
  assert.deepEqual((await get()).members.map(m=>m.sticker),selected)
  // The user can go straight from Claude's fifth button to any other
  // character via the shelf, bypassing the picker that resets the index.
  const gallery=async who=>{
    await p.locator('.petFriend[data-pet="'+who+'"]').dispatchEvent('contextmenu')
    await step(85)
    await tap(p.locator('.petNav button').last())
  }
  await gallery('claude')
  await tap(p.locator('.petDemos button').nth(4))
  await p.locator('.petPaper canvas[data-loaded="2-office"]').waitFor()
  await step(800)
  await p.evaluate(()=>current().tick(null,'close'))
  await step(60)
  await gallery('gemini')
  await p.locator('.petPaper canvas[data-loaded="1-0"]').waitFor()
  assert.equal(await p.locator('.petDemos button:visible').count(),4)
  await p.evaluate(()=>current().tick(null,'close'))
  await step(55)
  console.log('PASS all 72 frames on request, office skit and no saved sticker changes')
  // Drive the automatic skit at both limits of the shelf. It must play in
  // an untouched, empty composer, without an account, network or user text.
  await p.locator('.ProseMirror').fill('')
  const emptyEditor=await p.locator('.ProseMirror').innerHTML()
  await p.evaluate(()=>{Math.random=()=>.95})
  for(const [pos,signals] of [[0,true],[1000,true],[400,false]]){
    await load({petX:[-1,-1,pos,-1],petMask:4,petFrequency:'normal',petSignals:signals,petSize:'small'})
    let m=(await get()).members[0]
    for(let t=0;t<160&&m.pastime!=='office4';t++){await step(110);m=(await get()).members[0]}
    assert.equal(m.pastime,'office4')
    const note=p.locator('.petFriend[data-pet=claude] .petSignal')
    assert.equal(await note.isVisible(),signals)
    if(signals){
      assert.equal(await note.textContent(),'中文？')
      const box=await note.boundingBox(),rail=await p.locator('[data-longlong-companions]').boundingBox()
      assert(box.x>=rail.x-1&&box.x+box.width<=rail.x+rail.width+1,'speech stays on the shelf')
    }
    await step(1220)
    assert.equal((await get()).members[0].pastime,'office5')
    assert.equal(await note.isVisible(),false)
    await step(850)
    assert.equal((await get()).members[0].pastime,'office7')
    assert.equal(await p.locator('.petFriend[data-pet=claude] .petSeal').isVisible(),signals)
    await step(1750)
    assert.equal(await p.locator('.petFriend[data-pet=claude] .petSeal').isVisible(),false)
    assert.equal(await p.locator('.ProseMirror').innerHTML(),emptyEditor)
  }
  console.log('PASS automatic question, reaction and stamp at both edges, and silent playback')
  for(const config of [{petFaces:false},{petIdle:'quiet'},{reduce:true}]){
    if(config.reduce)await p.emulateMedia({reducedMotion:'reduce'})
    await load(config)
    await step(25000)
    assert.equal((await p.evaluate(()=>stats.starts)).length,0)
    assert.equal(await p.locator('.petFriend[data-relaxed]').count(),0)
    assert.deepEqual((await get()).members.map(m=>m.shown),selected)
  }
  await p.evaluate(()=>current().tick(null,'pets'))
  await step(100)
  await tap(p.locator('.petNav button').last())
  await tap(p.locator('.petDemos button').first())
  await p.locator('.petPaper canvas[data-frame]').waitFor()
  const reduced=await canvas.getAttribute('data-frame')
  await step(1700)
  assert.equal(reduced,await canvas.getAttribute('data-frame'))
  assert.deepEqual(errors,[])
  console.log('PASS still mode, fixed faces and reduced-motion preview, no external requests')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
