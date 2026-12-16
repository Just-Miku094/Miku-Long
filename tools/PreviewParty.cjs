// Local Playwright recording of the shipping renderer. Four independent
// views of gift exchanges, or a real pointer click on the rainbow control.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {app,frame,example,stills}=require('../tests/Fixture.cjs')
const sharp=require(process.env.SHARP_MODULE||'sharp')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const dir=path.resolve(__dirname,'../artifacts/prism')
fs.mkdirSync(dir,{recursive:true})
const tower=process.argv.includes('--tower'),tag=tower?'Tower':'Friends'
const width=tower?704:400,height=tower?564:208,scale=1.25,w=width*scale,h=height*scale
const errors=[],cast=[
  ['GPT 龙','送出一颗星星','#d4baff'],
  ['哈吉咪','比个心','#ffadd6'],
  ['Claude','送你一朵花','#ffbb83'],
  ['大肥鱼','饭团分你一半','#94cbff']
]
async function setup(browser,i){
  const p=await browser.newPage({viewport:{width,height:tower?height:432},deviceScaleFactor:scale,timezoneId:'Asia/Shanghai'})
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>errors.push(r.url()))
  await p.setContent(frame)
  await p.clock.install({time:new Date('2026-12-16T09:00:00Z')})
  await p.clock.pauseAt(new Date('2026-12-16T09:01:00Z'))
  const j=(i+1)%4
  await p.evaluate(({tower,i,cast})=>{
    Math.random=()=>[0,.26,.51,.78][i]
    setInterval(()=>window.__longlongCodexPrism_2?.tick(null),1000)
    const wrapper=document.querySelector('.wrapper')
    if(tower){
      wrapper.dataset.composerPlacement='home'
      const bar=document.createElement('div')
      bar.dataset.composerWorkspace=''
      bar.style.cssText='height:43px;display:flex;align-items:center;gap:22px;margin:0 16px;padding:0 16px;background:#f1f2f4;border-radius:15px 15px 0 0'
      bar.innerHTML=['此计算机','codex'].map((label,i)=>'<button style="font:14px Microsoft Yahei UI;display:flex;gap:6px;align-items:center;color:#273136;background:none;border:0;padding:0"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"><path d="'+['M4 5h16v11H4z M2 19l2-3h16l2 3z','M2 6q0-2 2-2h5l3 3h8q2 0 2 2v10H2z M2 11h20'][i]+'"/></svg>'+label+'</button>').join('')
      wrapper.prepend(bar)
      document.body.style.background='#fff'
    }else{
      const [name,desc,color]=cast[i]
      document.documentElement.classList.add('dark')
      document.body.style.cssText='background:radial-gradient(ellipse 185px 125px at 50% 83px,'+color+'18,transparent 100%),#18191e;color:#ebecf1'
      const cap=document.createElement('header')
      cap.style.cssText='position:fixed;inset:0 0 auto;height:208px;pointer-events:none;border:solid #383943;border-width:0 1px 1px 0;padding:16px 22px;display:flex;align-items:baseline;justify-content:space-between;z-index:2'
      const title=document.createElement('strong')
      title.style.cssText='font-size:17px;line-height:1.4;color:'+color
      title.textContent=name
      const sub=document.createElement('span')
      sub.style.cssText='font:14px "Microsoft Yahei UI";color:#cbccd4'
      sub.textContent=desc
      cap.append(title,sub);document.body.append(cap)
    }
  },{tower,i,cast})
  const petX=[0,0,0,0]
  petX[i]=154;petX[j]=846
  const opts=tower?{petBase:[1,3,0,-1],petX:[495,495,495,495],petIdle:'stay',petSize:'large'}:
    {petMask:1<<i|1<<j,petSize:'large',petIdle:'stay',petFrequency:'often',petX}
  await p.evaluate(app(opts,example,{}))
  await p.evaluate(data=>window.__longlongCodexPrism_2.pictures(data),Object.fromEntries(Object.entries(stills).filter(([name])=>!name.includes('angles'))))
  const step=ms=>p.clock.runFor(ms)
  const read=()=>p.evaluate(()=>window.__longlongCodexPrism_2.status().companions)
  await step(170);await p.waitForTimeout(120)
  if(tower){
    const c=await read()
    assert(c.workspace&&c.height===4)
  }else{
    await p.evaluate(()=>{
      const rim=document.querySelector('[data-composer-surface-variant]').getBoundingClientRect().top
      document.querySelector('.wrapper').style.bottom=(16+rim-193)+'px'
    })
    for(let k=0;k<400&&!(await read()).exchange;k++)await step(65)
    assert.deepEqual((await read()).exchange,[i,j])
    await p.waitForTimeout(160)
  }
  const frames=new Set()
  let helped=false
  async function advance(k){
    if(tower&&k===4){
      const b=await p.locator('.petCrown').boundingBox()
      await p.mouse.click(b.x+b.width*.43,b.y+b.height*.43);await p.mouse.move(8,8)
    }
    if(tower&&k===94){
      const m=(await read()).members[1];assert(m.waiting)
      await p.mouse.click(m.bounds.x+48,m.bounds.y+48);await p.mouse.move(10,10)
      helped=true
    }
    if(tower)await step(k<6?55:k<54?29:45)
    else if(k>=i*4)await step(40)
    const state=await read()
    for(const m of state.members)if(m.shown)frames.add(m.shown)
    if(tower){
      if(k===23)assert(state.wobbling)
      if(k===33)assert(state.falling>0)
      if(k===131)assert(state.height===1&&helped&&state.members.every(m=>!m.recovery))
    }
    await p.evaluate(()=>{
      const root=document.querySelector('[data-longlong-companions]').shadowRoot
      for(const anim of root.getAnimations()){
        if(anim.began==null){anim.pause();anim.began=performance.now()}
        anim.currentTime=performance.now()-anim.began
        if(anim.currentTime>anim.effect.getComputedTiming().endTime)anim.cancel()
      }
    })
    const shot=await p.screenshot({clip:{x:0,y:0,width,height}})
    return sharp(shot).removeAlpha().raw().toBuffer()
  }
  return {advance,verify(){
    if(!tower)assert([...frames].filter(s=>s.includes('social')).length>=8,'missing poses '+i+' '+[...frames])
    console.log(tag,i,frames.size+' sprites shown')
  }}
}
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',args:['--disable-background-networking']})
 try{
  const places=await Promise.all(Array.from({length:tower?1:4},(_,i)=>setup(browser,i)))
  const all=[],delay=[],outWidth=tower?w:2*w,outHeight=tower?h:2*h,bytes=w*3,last=tower?135:92
  for(let k=0;k<=last;k++){
    const row=await Promise.all(places.map(x=>x.advance(k)))
    const buffer=tower?row[0]:Buffer.allocUnsafe(w*h*3*4)
    if(!tower)for(const [i,img] of row.entries()){
      assert.equal(img.length,w*h*3)
      for(let y=0;y<h;y++)img.copy(buffer,((Math.floor(i/2)*h+y)*2+(i%2))*bytes,y*bytes,(y+1)*bytes)
    }
    if((tower?[0,18,26,33,44,58,77,93,103,130]:[0,19,30,37,45,54,64,76,90]).includes(k)){
      await sharp(buffer,{raw:{width:outWidth,height:outHeight,channels:3}}).png().toFile(path.join(dir,tag+'-'+k+'.png'))
    }
    all.push(buffer)
    delay.push(k===0?750:k===last?950:tower&&k<54?40:50)
  }
  for(const p of places)p.verify()
  assert.deepEqual(errors,[])
  const to=path.join(dir,'Longlong-'+tag+'.gif')
  await sharp(Buffer.concat(all),{raw:{width:outWidth,height:outHeight*all.length,pageHeight:outHeight,channels:3}})
    .gif({loop:0,delay,colours:256,dither:.14,effort:5,interFrameMaxError:2,interPaletteMaxError:8}).toFile(to)
  const info=await sharp(to,{animated:true}).metadata()
  // GIF encoders combine identical frames into longer holds.
  assert(info.pages>last*.48)
  assert.equal(info.delay.reduce((a,b)=>a+b,0),delay.reduce((a,b)=>a+b,0))
  console.log(info.pages+' frames, '+info.delay.reduce((a,b)=>a+b,0)+' ms, '+fs.statSync(to).size+' bytes',to)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
