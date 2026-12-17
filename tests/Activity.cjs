// Compare the frequency controls under the same simulated workload. Count
// the start of each activity, never sprite-frame updates or timer callbacks.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {app,frame,example,stills}=require('./Fixture.cjs')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 try{
  const p=await browser.newPage({viewport:{width:842,height:790}})
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>errors.push(r.url()))
  await p.setContent(frame)
  await p.clock.install({time:new Date('2026-12-16T08:00Z')})
  await p.clock.pauseAt(new Date('2026-12-16T08:01Z'))
  await p.evaluate(images=>{
   window.images=images
   Math.random=()=>.387
   setInterval(()=>{
    const meter=window.__longlongCodexPrism_2
    if(!meter)return
    const s=meter.status().companions,b=window.counter
    if(!s.visible||!b)return
    const prev=b.last
    if(s.excursion&&!prev?.excursion)b.walks++
    if(s.exchange&&!prev?.exchange)b.exchanges++
    for(const [i,m] of s.members.entries()){
      if(m.asleep&&!prev?.members[i]?.asleep)b.sleeps++
      if(m.state==='home'&&(m.pastime||['sit','peek','ponder','wave'].includes(m.pose))&&prev?.members[i]?.pose!==m.pose)b.hobbies++
      if(m.asleep&&m.action?.startsWith('social'))b.sleepingGifts++
    }
    b.last=s
   },240)
   setInterval(()=>window.__longlongCodexPrism_2?.tick(null),1200)
  },stills)
  const compare=[]
  for(const frequency of ['rare','normal','often']){
    await p.evaluate(app({petFrequency:frequency,petX:[88,346,604,864]},example,{}))
    await p.evaluate(()=>{
      window.__longlongCodexPrism_2.pictures(window.images)
      window.counter={walks:0,hobbies:0,exchanges:0,sleeps:0,sleepingGifts:0}
    })
    await p.clock.runFor(240000)
    const sample=await p.evaluate(()=>{const {last,...rest}=window.counter;return rest})
    console.log(frequency,JSON.stringify(sample))
    compare.push(sample)
    assert.equal(sample.sleepingGifts,0)
    assert(sample.sleeps>0&&sample.exchanges>0&&sample.hobbies>0)
  }
  for(const key of ['walks','hobbies','exchanges']){
    const v=compare.map(r=>r[key])
    assert(v[0]<v[1]&&v[1]<v[2],key+' should be strictly increasing, got '+v)
  }
  assert.deepEqual(errors,[])
  console.log('Three activity settings passed a four-minute simulation each.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
