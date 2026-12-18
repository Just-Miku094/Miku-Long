// Record the real liquid using pointer input on a synthetic page only.
// Optional dependencies match tools/PreviewIdle.cjs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const sharp=require(process.env.SHARP_MODULE||'sharp')
const {app,frame,example}=require('../tests/Fixture.cjs')
const out=path.resolve(__dirname,'../artifacts/overview')
fs.mkdirSync(out,{recursive:true})
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 try{
  const p=await browser.newPage({viewport:{width:1020,height:820},deviceScaleFactor:1.5,timezoneId:'Asia/Shanghai',reducedMotion:'no-preference'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',()=>errors.push('unexpected network request'))
  await p.setContent(frame)
  await p.clock.install({time:new Date('2026-12-16T06:00Z')})
  await p.clock.pauseAt(new Date('2026-12-16T06:01Z'))
  await p.evaluate(()=>{document.documentElement.classList.add('dark');document.body.style.background='#11141b'})
  await p.evaluate(app({pets:false,theme:'dark'},example,{}))
  await p.clock.runFor(280)
  await p.evaluate(()=>globalThis.__longlongCodexPrism_2.tick(null,'show'))
  await p.clock.runFor(220)
  await p.waitForTimeout(240)
  const panel=p.locator('.panel'),water=p.locator('.water')
  await panel.evaluate(el=>{
    for(const a of el.getAnimations({subtree:true})){
      if(Number.isFinite(a.effect.getComputedTiming().endTime))a.finish()
    }
  })
  const area=await panel.boundingBox(),b=await water.boundingBox()
  // Page screenshots omit the system pointer. Draw the crosshair at the same
  // coordinates as the actual input, without changing the liquid renderer.
  await panel.evaluate(el=>{
    const pointer=document.createElement('i')
    pointer.className='samplePointer'
    pointer.style.cssText='position:absolute;width:13px;height:13px;border-radius:50%;border:1.4px solid #fff;background:#63bafb55;box-shadow:0 0 0 1px #0b274b99,0 1px 5px #12192766;pointer-events:none;z-index:200'
    el.append(pointer)
    for(const a of el.getAnimations({subtree:true}))if(a.playState!=='finished'){a.pause();a.currentTime=820}
  })
  const shot={x:Math.round(area.x),y:Math.round(area.y),width:Math.round(area.width),height:Math.round(area.height)}
  const stops=[[0,-22,-24],[300,4,9],[520,34,34],[790,6,57],[1080,33,25],[1290,32,25],[1560,6,2],[1800,25,65],[2000,24,65],[2360,2,14],[2540,-22,-24],[3000,-22,-24]]
  const frames=[],delay=[]
  let width,height,peak=0
  for(let t=0;t<=3000;t+=40){
    const j=Math.max(1,stops.findIndex(k=>k[0]>=t))
    const [a,x,y]=stops[j-1],[n,x1,y1]=stops[j],k=.5-.5*Math.cos(Math.PI*(t-a)/(n-a))
    const px=b.x+x+(x1-x)*k,py=b.y+y+(y1-y)*k
    await p.mouse.move(px,py,{steps:2})
    const down=t===1120||t===1840
    if(down)await p.mouse.down()
    await p.clock.runFor(40)
    if(down)await p.mouse.up()
    const extent=await panel.evaluate((el,[t,x,y])=>{
      for(const a of el.getAnimations({subtree:true}))if(a.playState==='paused')a.currentTime=820+t
      const pointer=el.querySelector('.samplePointer')
      const pulse=Math.min(Math.abs(t-1120),Math.abs(t-1840))
      pointer.style.left=(x-7)+'px';pointer.style.top=(y-7)+'px'
      pointer.style.opacity=String(Math.min(1,t/200,(3000-t)/420))
      pointer.style.transform='scale('+(1+Math.max(0,1-pulse/130)*.55)+')'
      return el.querySelector('.vialRim').getBBox().height
    },[t,px-area.x,py-area.y])
    const png=await p.screenshot({clip:shot})
    if(extent>peak){peak=extent;fs.writeFileSync(path.join(out,'Wave.png'),png)}
    const img=await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true})
    width=img.info.width;height=img.info.height;frames.push(img.data)
    delay.push(t===3000?620:40)
  }
  const dest=path.join(out,'Vial.gif')
  await sharp(Buffer.concat(frames),{raw:{width,height:height*frames.length,pageHeight:height,channels:3}})
    .gif({loop:0,delay,colours:256,dither:.1,effort:4,interFrameMaxError:2,interPaletteMaxError:8}).toFile(dest)
  const info=await sharp(dest,{animated:true}).metadata()
  assert(peak>13&&info.pages>=55)
  assert.equal(await p.locator('.gaugeTitle b').textContent(),'52%')
  assert.deepEqual(errors,[])
  console.log('Vial',width,height,info.pages,'frames',Math.round(peak),'px peak',info.size||fs.statSync(dest).size,'bytes')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
