// Offline UI recording. The real plugin renderer handles motion, stacking,
// reactions and the view. The test composer contains no real conversation.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const fs=require('node:fs'),path=require('node:path'),sharp=require(process.env.SHARP_MODULE||'sharp')
const {app,frame,example}=require('../tests/Fixture.cjs')
const dir=path.resolve(__dirname,'../artifacts/prism')
fs.mkdirSync(dir,{recursive:true})
const idle=process.argv.includes('--walk'),whale=process.argv.includes('--whale'),bump=process.argv.includes('--bump')
const tag=idle?'Walk':whale?'Whale':bump?'Bump':'Throw'
const width=818,height=idle?316:bump?452:556
const to=path.join(dir,'Longlong-'+tag+'.gif')
const data={...example,request:{...example.request,cache_hit_percent:99.6},recent:{...example.recent,estimated_tokens_per_second:70.9},
  limits:{...example.limits,primary:{...example.limits.primary,remaining_percent:72}},context:{...example.context,used:186048,remaining:72352,percent:72}}
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 try{
  const page=await browser.newPage({viewport:{width,height:556},timezoneId:'Asia/Shanghai',deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  await page.setContent(frame)
  await page.evaluate(()=>{document.documentElement.classList.add('dark')})
  await page.clock.install({time:new Date('2026-12-16T08:12:00Z')})
  await page.clock.pauseAt(new Date('2026-12-16T08:13:00Z'))
  await page.evaluate(()=>{Math.random=()=>.39})
  const setup=idle?{petX:[0,294,583,985]}:bump?{petX:[22,220,610,915],petIdle:'quiet'}:
    whale?{petX:[25,295,572,930]}:{petX:[349,870,349,349],petBase:[2,-1,3,-1]}
  await page.evaluate(app(setup,data))
  await page.evaluate(()=>setInterval(()=>globalThis.__longlongCodexPrism_2?.tick(null),900))
  await page.clock.runFor(160)
  await page.waitForTimeout(150)
  const state=()=>page.evaluate(()=>globalThis.__longlongCodexPrism_2.status().companions)
  const point=async i=>{const {bounds:b}=(await state()).members[i];return {x:b.x+b.width/2,y:b.y+b.height/2}}
  const frames=[],delays=[],poseList=[]
  const animate=async(ms=40,delay=ms)=>{
    await page.clock.runFor(ms)
    await page.evaluate(()=>{
      const scope=document.querySelector('[data-longlong-companions]').shadowRoot
      for(const anim of scope.getAnimations()){
        if(anim.timelineStart==null){anim.pause();anim.timelineStart=performance.now()}
        const t=performance.now()-anim.timelineStart
        if(t>anim.effect.getComputedTiming().endTime)anim.cancel()
        else anim.currentTime=t
      }
    })
    const s=await state()
    poseList.push(s.members.map(m=>m.pose))
    const png=await page.screenshot({clip:{x:0,y:556-height,width,height}})
    if([0,12,25,32,40,43,48,56,70,92,112,120,130,145,161,175,198,215,240,261,283].includes(frames.length))fs.writeFileSync(path.join(dir,tag+'-'+frames.length+'.png'),png)
    frames.push(await sharp(png).removeAlpha().raw().toBuffer())
    delays.push(delay)
  }
  const hold=async n=>{for(let i=0;i<n;i++)await animate()}
  const arc=async(i,to,apex,side,n)=>{
    const start=await point(i)
    await page.mouse.move(start.x,start.y);await page.mouse.down();await animate()
    for(let k=1;k<=n;k++){
      const u=k/n,s=u*u*(3-2*u),sweep=Math.sin(u*Math.PI)
      const x=start.x+(to.x-start.x)*s+side*sweep*(1-s)
      const y=start.y*(1-s)+apex*s
      await page.mouse.move(x,y);await animate()
    }
    await hold(4);await page.mouse.up();await animate()
  }
  if(idle){
    await page.mouse.move(10,45)
    await page.clock.runFor(3100)
    await animate(40,300)
    let passed=0,elapsed=0
    for(let i=0;i<560;i++){
      await animate(50)
      elapsed+=50
      const s=await state(),actor=s.members[0]
      if(passed&&!s.excursion)break
      if(!actor.crossing)continue
      if(s.layer||actor.crossing!=='pass'||!actor.shown.includes('-step')||Math.abs(actor.bounds.y-s.members[1].bounds.y)>1)
        throw Error('walk must stay on the rim')
      passed++
    }
    if(!passed)throw Error('missed the friends')
    if(!poseList.some(p=>p.includes('walk'))||!poseList.some(p=>p.includes('sit')))throw Error('missing walk or rest')
    if((await state()).excursion)throw Error('missing return')
    await page.clock.runFor(87600-elapsed)
    await animate(220,1580)
    const s=await state()
    if(s.asleep||!s.members.some(m=>m.shown.endsWith('-nap')))throw Error('missing independent sleep')
    fs.writeFileSync(path.join(dir,'Longlong-Nap.png'),await page.screenshot({clip:{x:0,y:556-height,width,height}}))
    await page.mouse.move(784,150)
  }else if(bump){
    const d=await point(2),x=d.x-51+70*.142
    await animate(40,600)
    await arc(1,{x},188,-55,24)
    await page.mouse.move(24,36)
    const jumped=new Set()
    for(let i=0;i<59;i++){
      await animate(20,30)
      for(const h of (await state()).members)if(h.ripple)jumped.add(h.key)
    }
    if(jumped.size!==1||!jumped.has('claude'))throw Error('missing single shoulder reaction')
    const from=await point(1),to=d.x-111+70*.142,y=d.y-9
    await page.mouse.move(from.x,from.y);await page.mouse.down()
    for(let i=1;i<=17;i++){
      const t=i/17,s=t*t*(3-2*t)
      await page.mouse.move(from.x+(to-102-from.x)*s,from.y+(y-from.y)*s-45*Math.sin(Math.PI*t))
      await animate()
    }
    await hold(5)
    for(let i=5;i>=0;i--){await page.mouse.move(to-17*i,y);await animate(16,30)}
    await page.mouse.up();await page.mouse.move(20,25)
    const down=new Set(),seen=new Set()
    for(let k=0;k<176;k++){
      await animate(17,30)
      const s=await state()
      for(const m of s.members)if(m.tumble){down.add(m.key);seen.add(m.shown)}
      if([9,19,48,76].includes(k))fs.writeFileSync(path.join(dir,'Bump-touch-'+k+'.png'),await page.screenshot({clip:{x:0,y:556-height,width,height}}))
    }
    if(down.size!==1||!down.has('claude')||!seen.has('claude-sitdown')||!seen.has('claude-recover2')||!seen.has('claude-recover7'))throw Error('missing reaction '+[...seen])
    await animate(120,650)
  }else if(whale){
    const start=await point(3)
    await animate(40,520)
    await page.mouse.move(start.x,start.y);await page.mouse.down()
    for(let k=1;k<=28;k++){
      const t=k/28,s=t*t*(3-2*t)
      await page.mouse.move(start.x+10*s-93*Math.sin(t*Math.PI),start.y*(1-s)+75*s)
      await animate(37,40)
    }
    await hold(11)
    await page.mouse.up();await page.mouse.move(20,35)
    const hits=new Set(),poses=new Set()
    for(let k=0;k<98;k++){
      await animate(17,30)
      const s=await state()
      for(const m of s.members)if(m.ripple>1)hits.add(m.key)
      if(s.members[3].action)poses.add(s.members[3].action)
      if(k===42||k===52||k===58)fs.writeFileSync(path.join(dir,'Whale-touch-'+k+'.png'),await page.screenshot())
    }
    if(hits.size!==3||poses.size!==8)throw Error('missing landing gestures '+[...hits]+' '+[...poses])
    await animate(50,540)
  }else{
    const start=await point(1),support=await point(0)
    await animate(40,460)
    await page.mouse.move(start.x,start.y);await page.mouse.down();await animate()
    for(let i=1;i<=29;i++){
      const u=i/29,s=u*u*(3-2*u);
      await page.mouse.move(start.x+(support.x-164-start.x)*s,start.y+(167-start.y)*s-58*Math.sin(Math.PI*u))
      await animate()
    }
    await hold(6)
    for(let i=1;i<=5;i++){
      await page.mouse.move(support.x-164+i*35,167-i*12);await animate()
    }
    await page.mouse.up();await animate(10,20)
    await page.mouse.move(23,43);await hold(43)
    const after=await point(1)
    if(after.x-support.x<190||(await state()).height!==3)throw Error('unexpected catch')
    await arc(1,{x:support.x+10},60,56,29)
    await page.mouse.move(25,25);await hold(54)
    const last=await state()
    if(last.height!==4||last.falling||last.layer)throw Error('missed tower')
    for(const pose of ['lift','fall','bounce','crown','brace','caught'])if(!poseList.some(p=>p.includes(pose)))throw Error('Missing '+pose)
    if(poseList.some(p=>p.includes('catch')))throw Error('early response')
  }
  if(errors.length)throw Error(errors.join(', '))
  await sharp(Buffer.concat(frames),{raw:{width,height:height*frames.length,channels:3,pageHeight:height}})
      .gif({loop:0,delay:delays,colours:256,dither:.1,effort:5,interFrameMaxError:3,interPaletteMaxError:15}).toFile(to)
  const info=await sharp(to,{animated:true}).metadata()
  console.log(info.pages+' frames, '+info.delay.reduce((a,b)=>a+b,0)+' ms, '+fs.statSync(to).size+' bytes',to)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
