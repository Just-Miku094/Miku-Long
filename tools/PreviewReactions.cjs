// Four independent calls to the real plugin with a local test composer.
// Only the title and framing are specific to this demonstration. Pointer
// events go through the same drag, contact and recovery logic as the client.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {app,frame,example}=require('../tests/Fixture.cjs')
const sharp=require(process.env.SHARP_MODULE||'sharp')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const dir=path.resolve(__dirname,'../artifacts/prism')
fs.mkdirSync(dir,{recursive:true})
const width=424,height=224,scale=1.25
const cast=[
 ['gpt-dragon','GPT 龙','起身，拍拍裙摆','#d5b9ff','grace'],
 ['gemini','哈吉咪','伸出爪爪，等你扶她','#c29cff','thanks'],
 ['claude','Claude','擦掉眼泪，自己站起来','#ffbc89','brave'],
 ['deepseek','大肥鱼','谁撞我呀？继续吃饭','#8fcaff','chew']
]
const errors=[]
async function setup(browser,id){
 const [key,name,caption,color,final]=cast[id],hitter=id===1?0:1
 const p=await browser.newPage({viewport:{width,height:440},timezoneId:'Asia/Shanghai',deviceScaleFactor:scale})
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',req=>errors.push(req.url()))
 await p.setContent(frame)
 await p.clock.install({time:new Date('2026-12-16T09:15:00Z')})
 await p.clock.pauseAt(new Date('2026-12-16T09:16:00Z'))
 await p.evaluate(({name,caption,color})=>{
   Math.random=()=>.39
   document.documentElement.classList.add('dark')
   document.body.style.cssText='background:radial-gradient(ellipse 182px 138px at 64% 138px,'+color+'16,transparent 100%),#18191e;color:#ebecf1'
   const cap=document.createElement('header')
   cap.style.cssText='position:fixed;inset:0 0 auto;height:224px;pointer-events:none;border-right:1px solid #393a42;border-bottom:1px solid #393a42;padding:18px 24px;display:flex;align-items:baseline;justify-content:space-between;z-index:2'
   const title=document.createElement('strong')
   title.style.cssText='font-size:18px;line-height:1.4;color:'+color
   title.textContent=name
   const text=document.createElement('span')
   text.style.cssText='font-size:14px;color:#cbccd4'
   text.textContent=caption
   cap.append(title,text);document.body.append(cap)
 },{name,caption,color})
 const petX=[0,0,0,0];petX[id]=736
 await p.evaluate(app({petMask:1<<id|1<<hitter,petX,petIdle:'quiet',petSize:'large'},example))
 const clock=ms=>p.clock.runFor(ms)
 const state=()=>p.evaluate(()=>window.__longlongCodexPrism_2.status().companions)
 const hero=async i=>(await state()).members.find(m=>m.key===cast[i][0])
 const point=async i=>{const b=(await hero(i)).bounds;return {x:b.x+b.width/2,y:b.y+b.height/2}}
 await clock(150)
 const shift=await p.evaluate(()=>{
   const rim=document.querySelector('[data-composer-surface-variant]').getBoundingClientRect().top
   document.querySelector('.wrapper').style.bottom=(16+rim-215)+'px'
   return rim
 })
 assert(shift>0)
 await clock(120)
 await p.waitForTimeout(170)
 const a=await point(hitter),b=await point(id)
 const x=b.x-126+96*[.093,.142][hitter],y=b.y-12
 const move=(x,y)=>p.mouse.move(x,y)
 let tapped=false
 const seen=new Set(),frames=new Set()
 async function advance(k){
   if(k===1){await move(a.x,a.y);await p.mouse.down()}
   if(k>=2&&k<=13){
     const u=(k-1)/12,t=u*u*(3-2*u)
     await move(a.x+(x-95-a.x)*t,a.y-12*t-31*Math.sin(u*Math.PI))
   }
   if(k>=18&&k<=23)await move(x-(23-k)*19,y)
   if(k===24){await p.mouse.up();await move(18,38)}
   if(id===1&&k===87){
     const cat=await hero(id)
     assert(cat.waiting&&cat.recovery==='reach','must ask for help before tap')
     const t=await point(id)
     await move(t.x,t.y+12);await p.mouse.down();await clock(20);await p.mouse.up();await move(12,12)
     tapped=true
   }
   await clock(k>=18&&k<=23?16:k<24?38:40)
   const m=await hero(id)
   if(m.recovery){seen.add(m.recovery);frames.add(m.shown)}
   if(id===3){
     assert(!m.tumble&&!m.ripple)
     assert(Math.abs(m.bounds.y+48-b.y)<.1&&Math.abs(m.bounds.x+48-b.x)<.7)
   }
   await p.evaluate(()=>{
     const scope=document.querySelector('[data-longlong-companions]').shadowRoot
     for(const anim of scope.getAnimations()){
       if(anim.timelineStart==null){anim.pause();anim.timelineStart=performance.now()}
       const elapsed=performance.now()-anim.timelineStart
       if(elapsed>anim.effect.getComputedTiming().endTime)anim.cancel()
       else anim.currentTime=elapsed
     }
   })
   const shot=await p.screenshot({clip:{x:0,y:0,width,height}})
   return sharp(shot).removeAlpha().raw().toBuffer()
 }
 async function verify(){
   const m=await hero(id)
   assert(!m.recovery&&!m.tumble&&!m.waiting,'all characters recovered')
   assert(seen.has(final)&&frames.size>=8,'missing '+name+' '+[...seen]+' '+[...frames])
   if(id===1)assert(tapped&&seen.has('sob')&&seen.has('helped'))
   console.log(name,[...seen].join(' '))
 }
 return {advance,verify}
}
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',args:['--disable-background-networking']})
 try{
  const panels=await Promise.all(cast.map((_,i)=>setup(browser,i)))
  const all=[],delay=[],w=width*scale,h=height*scale,bytes=3*w
  for(let k=0;k<=128;k++){
    const row=await Promise.all(panels.map(p=>p.advance(k)))
    const buffer=Buffer.allocUnsafe(w*h*4*3)
    for(const [i,img] of row.entries()){
      assert.equal(img.length,w*h*3)
      for(let y=0;y<h;y++){
        const offset=(Math.floor(i/2)*2*h+y*2+(i%2))*bytes
        img.copy(buffer,offset,y*bytes,(y+1)*bytes)
      }
    }
    if([0,24,30,39,53,67,83,90,109,125].includes(k)){
      await sharp(buffer,{raw:{width:w*2,height:h*2,channels:3}}).png().toFile(path.join(dir,'React-'+k+'.png'))
    }
    all.push(buffer)
    delay.push(k===0?650:k===128?980:k<24?40:k<=90?60:50)
  }
  for(const p of panels)await p.verify()
  assert.deepEqual(errors,[])
  const to=path.join(dir,'Longlong-Reactions.gif')
  await sharp(Buffer.concat(all),{raw:{width:2*w,height:2*h*all.length,pageHeight:2*h,channels:3}})
    .gif({loop:0,delay,colours:256,dither:.14,effort:5,interFrameMaxError:2,interPaletteMaxError:8}).toFile(to)
  const info=await sharp(to,{animated:true}).metadata()
  console.log(info.pages+' frames, '+info.delay.reduce((a,b)=>a+b,0)+' ms, '+fs.statSync(to).size+' bytes',to)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
