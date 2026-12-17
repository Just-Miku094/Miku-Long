// Capture the real gallery on a mock composer. No recordings of the user's UI.
// Optional dependencies: playwright, sharp. The main build uses neither.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const sharp=require(process.env.SHARP_MODULE||'sharp')
const {app,frame,example,stills,catalog}=require('../tests/Fixture.cjs')
const frames=require('../assets/gijinka/actions/frames.json')
const {pastimes}=vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../src/Actions.js'),'utf8'))(frames,catalog)
const out=path.resolve(__dirname,'../artifacts/prism')
fs.mkdirSync(out,{recursive:true})
const office=process.argv.includes('--office')
const w=office?366:300,h=office?362:239
const names=['GPT 龙','哈吉咪','Claude','大肥鱼']
const colors=['#dccaff','#e7b6fa','#ffc190','#98caff']
const errors=[]
async function open(browser){
  const page=await browser.newPage({viewport:{width:880,height:875},timezoneId:'Asia/Shanghai'})
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>errors.push(r.url()))
  await page.setContent(frame)
  await page.clock.install({time:new Date('2026-12-16T08:00Z')})
  await page.clock.pauseAt(new Date('2026-12-16T08:01Z'))
  await page.evaluate(()=>document.documentElement.classList.add('dark'))
  await page.evaluate(app({petIdle:'quiet'},example,{}))
  await page.evaluate(images=>{
    const meter=window.__longlongCodexPrism_2
    meter.pictures(images)
    setInterval(()=>meter.tick(null),1000)
  },Object.fromEntries(Object.entries(stills).filter(([key])=>key.startsWith('anim-')||key.includes('-')&&!key.endsWith('-angles'))))
  await page.clock.runFor(180)
  await page.evaluate(()=>window.__longlongCodexPrism_2.tick(null,'pets'))
  await page.clock.runFor(200)
  await page.locator('.petNav button').last().evaluate(b=>b.click())
  const paper=page.locator('.petPaper')
  // Add a caption to the mock stage, leaving playback and sizing of props
  // to the same CSS and JS as the actual gallery. Hide the private gallery.
  await paper.evaluate((node,{w,h,office})=>{
    const style=new CSSStyleSheet()
    style.replaceSync([
      '.petPaper,.petPaper[data-preview]{width:'+w+'px;height:'+h+'px;background:radial-gradient(ellipse at 50% 75%,var(--tint),#191c25 80%);border:1px solid #393c48;border-radius:0;margin:auto}',
      '.petPaper[data-preview] canvas{max-height:'+(office?80:72)+'%;transform:translateY(6%)}',
      '.petPaper[data-preview] .petDemoLayer{--pet-width:'+(office?80:72)+'cqh;top:'+(office?54.8:54.32)+'%}',
      '.petPaper header{position:absolute;top:14px;left:18px;right:18px;display:flex;align-items:center;justify-content:space-between;color:var(--name);font:650 16px Microsoft YaHei UI,sans-serif}',
      '.petPaper header span{font:14px Microsoft YaHei UI,sans-serif;color:#d0cfdd}'
    ].join('\n'))
    const root=node.getRootNode()
    root.adoptedStyleSheets=[...root.adoptedStyleSheets,style]
    node.append(document.createElement('header'))
  },{w,h,office})
  await page.clock.runFor(100)
  await page.waitForTimeout(260)
  return {page,paper}
}
async function capture(view,id,order){
  const {page,paper}=view
  await page.locator('.petGallery .petSelectors button').nth(id).evaluate(b=>b.click())
  const [name,clip]=Object.entries(pastimes[id])[order]
  const title=await page.locator('.petDemos button').nth(order).evaluate(b=>{b.click();return b.textContent})
  await page.locator('.petPaper canvas[data-loaded="'+id+'-'+name+'"][data-frame]').waitFor()
  await paper.evaluate((node,[pet,caption,color])=>{
    node.style.setProperty('--name',color);node.style.setProperty('--tint',color+'26')
    const label=node.querySelector('header')
    label.textContent=pet;const desc=document.createElement('span');desc.textContent=caption;label.append(desc)
  },[names[id],title,colors[id]])
  await page.waitForTimeout(40)
  const until=clip.at(-1).until
  const times=new Set([0])
  let last=0
  for(const beat of clip){
    times.add(last)
    if(beat.detail)for(let j=last+70;j<beat.until;j+=70)times.add(j)
    last=beat.until
  }
  last=0
  const shots=[]
  for(const t of [...times].sort((a,b)=>a-b)){
    if(t>last)await page.clock.runFor(t-last)
    last=t
    const drawn=await paper.evaluate(node=>{
      for(const a of node.getAnimations({subtree:true})){
        if(a.at==null){a.pause();a.at=performance.now()}
        a.currentTime=performance.now()-a.at
      }
      return node.querySelector('canvas').dataset.frame
    })
    assert.equal(drawn,clip.find(c=>t<c.until).frame,name+' '+t)
    const b=await paper.boundingBox()
    assert(Math.abs(b.width-w)<1&&Math.abs(b.height-h)<1)
    const image=await page.screenshot({clip:{x:Math.round(b.x),y:Math.round(b.y),width:w,height:h}})
    if(office&&[1610,2750,3270,4000].includes(t))fs.writeFileSync(path.join(out,'Office-'+t+'.png'),image)
    shots.push({t,raw:await sharp(image).removeAlpha().raw().toBuffer()})
  }
  console.log(name,shots.length)
  return {shots,until}
}
async function save(frames,width,height,duration,file){
  const dest=path.join(out,file+'.gif')
  const delay=frames.map(({t},i)=>(frames[i+1]?.t??duration)-t)
  await sharp(Buffer.concat(frames.map(f=>f.raw)),{raw:{width,height:height*frames.length,pageHeight:height,channels:3}})
    .gif({loop:0,delay,colours:256,dither:.12,effort:5,interFrameMaxError:2,interPaletteMaxError:8}).toFile(dest)
  const info=await sharp(dest,{animated:true}).metadata()
  assert(info.pages>=8)
  assert.equal(info.delay.reduce((a,b)=>a+b,0),duration)
  console.log(file,info.pages,duration,fs.statSync(dest).size)
}
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 try{
  const view=await open(browser)
  if(office){
    const {shots,until}=await capture(view,2,4)
    await save(shots,w,h,until+650,'Miku-Long-Claude')
  }else{
    const turns=[[1,0,2,3],[3,1,0,2],[0,3,1,2],[1,2,3,0]]
    const lanes=[],times=new Set([0])
    let duration=0
    for(const [i,order] of turns.entries()){
      const track=[]
      let start=210*i
      for(const j of order){
        const {shots,until}=await capture(view,i,j)
        for(const shot of shots){
          const t=start+Math.round(shot.t/10)*10
          track.push({t,raw:shot.raw});times.add(t)
        }
        start+=Math.ceil(until/10)*10+550
      }
      duration=Math.max(duration,start)
      lanes.push(track)
    }
    const frames=[]
    for(const t of [...times].sort((a,b)=>a-b)){
      if(t-(frames.at(-1)?.t??-100)<50)continue
      const raw=Buffer.alloc(w*h*3*4)
      for(const [i,track] of lanes.entries()){
        const shot=track.findLast(f=>f.t<=t)||track[0]
        for(let y=0;y<h;y++)shot.raw.copy(raw,((Math.floor(i/2)*h+y)*2+i%2)*w*3,y*w*3,(y+1)*w*3)
      }
      frames.push({t,raw})
    }
    await save(frames,2*w,2*h,duration,'Miku-Long-Idle')
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
