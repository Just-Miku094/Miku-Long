const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {app,frame,example}=require('./Fixture.cjs')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'../artifacts/prism')
fs.mkdirSync(root,{recursive:true})
let count=0
function check(v,label){assert.ok(v,label);count++}
function same(a,b,label){assert.deepStrictEqual(a,b,label);count++}
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',args:['--disable-background-networking','--no-first-run']})
 try{
  const page=await browser.newPage({viewport:{width:1320,height:914},deviceScaleFactor:1.5,timezoneId:'Asia/Shanghai'})
  const errors=[],net=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  page.on('request',req=>net.push(req.url()))
  page.setDefaultTimeout(4000)
  await page.setContent(frame)
  await page.evaluate(()=>{
    const main=document.querySelector('.wrapper')
    const pane=document.createElement('section')
    pane.setAttribute('data-app-action-timeline-scroll','true')
    pane.style.cssText='position:fixed;inset:76px 76px 0 175px;overflow:hidden auto;transform:translateZ(0);'
    document.body.append(pane);pane.append(main)
    main.style.overflow='clip'
    const other=document.createElement('button');other.id='native'
    other.style.cssText='position:absolute;top:130px;left:40px;width:60px;height:45px;'
    pane.prepend(other)
    window.actions=0;other.onclick=()=>{window.actions++}
  })
  await page.clock.install({time:new Date('2026-12-16T06:12:00Z')})
  await page.clock.pauseAt(new Date('2026-12-16T06:13:00Z'))
  await page.evaluate(()=>setInterval(()=>window.__longlongCodexPrism_2?.tick(null),1000))
  const step=t=>page.clock.runFor(t)
  const state=()=>page.evaluate(()=>globalThis.__longlongCodexPrism_2.status())
  const info=async i=>(await state()).companions.members[i]
  const pet=i=>page.locator('.petFriend').nth(i)
  const point=async i=>{const {bounds:r}=await info(i);return {x:r.x+r.width/2,y:r.y+r.height/2}}
  const load=async (prefs={})=>{await page.evaluate(app(prefs));await step(120);await page.waitForTimeout(110)}
  const grab=async i=>{let {x,y}=await point(i);await page.mouse.move(x,y);await page.mouse.down();await step(32)}
  const pull=async(x,y,t=155)=>{await page.mouse.move(x,y,{steps:5});await step(t)}
  const up=async(t=1)=>{await page.mouse.up();await step(t)}
  const advance=async (i,t)=>{await step(t);return info(i)}
  const shown=async (i,key)=>{
    await page.waitForFunction(({i,key})=>window.__longlongCodexPrism_2.status().companions.members[i].shown===key,{i,key},{polling:30})
  }
  const ui=async()=>page.evaluate(()=>{
    const shelf=document.querySelector('[data-longlong-companions]')
    const pane=shelf.closest('[data-app-action-timeline-scroll]').getBoundingClientRect()
    const native=document.getElementById('native').getBoundingClientRect()
    const b=shelf.getBoundingClientRect()
    const target=[...shelf.shadowRoot.querySelectorAll('.petFriend:not([hidden])')].map(h=>{
      const r=h.getBoundingClientRect()
      return {x:r.x,y:r.y,w:r.width,h:r.height,inPane:r.left>=pane.left-.1&&r.top>=pane.top-.1&&r.right<=pane.right+.1&&r.bottom<=b.bottom+1,
        clickable:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===shelf,
        message:h.querySelector('.petSignal').textContent,
        ready:h.querySelector('canvas').dataset.loaded}
    })
    return {target,over:document.elementFromPoint(native.left+2,native.top+3)?.id,
      top:shelf.shadowRoot.querySelectorAll('.petAir:popover-open').length,
      connected:shelf.isConnected,pane:[pane.left,pane.top,pane.right,pane.bottom],shelf:[b.left,b.top,b.right,b.bottom],
      mark:!!shelf.shadowRoot.querySelector('.petLanding,[data-catch],.petGrip')}
  })
  const settle=async label=>{
    await step(2100)
    const s=(await state()).companions,a=await ui()
    check(!s.carrying&&!s.falling&&!s.layer&&!a.top&&!a.mark,label+' fully cleaned up')
    check(a.target.every(p=>p.clickable&&p.inPane&&p.x>=a.shelf[0]-1&&p.x+p.w<=a.shelf[2]+1),label+' no obstruction')
    check(s.members.every(m=>m.ready&&m.state==='home'),label+' settled')
  }
  const initial={petX:[663,655,350,359],petBase:[1,-1,3,-1],petJournal:14880989}
  await load(initial)
  const editor=page.locator('.ProseMirror')
  await editor.fill('保留草稿，不能误触。');await step(1000)
  same((await state()).companions.members.map(m=>m.depth),[1,0,1,0],'existing paired stacks')
  let metrics=await ui()
  const [left,top,right]=metrics.pane
  const base=metrics.shelf[3],before=await point(0)
  await grab(0)
  await pull(left+1,top+1)
  metrics=await ui()
  check(metrics.top===1&&!metrics.mark,'no landing mark, receiver glow or custom pointer')
  check(metrics.target[0].x<left+6&&metrics.target[0].y<top+6&&metrics.target[0].clickable,'reach top left despite clipping')
  check(metrics.target[0].inPane&&metrics.over==='native','top layer never blocks native input')
  await shown(0,'gpt-lift')
  await pull(right-1,top+1)
  metrics=await ui()
  check(Math.abs(metrics.target[0].x+70-right)<=4&&metrics.target[0].y<top+6,'top right of real conversation')
  check(metrics.target[0].clickable,'held above the composer, outside its x range')
  await pull(left+180,top+50)
  const start=(await point(0))
  await up()
  check((await state()).companions.falling===1,'release starts gravity')
  const air0=await point(0)
  check(Math.abs(air0.y-start.y)<2&&Math.abs(air0.x-start.x)<2,'no jump at release')
  const seq=[]
  for(let i=0;i<85;i++){
    await step(16)
    const widget=await info(0)
    seq.push([widget.bounds.x,widget.bounds.y,widget.pose,widget.state])
  }
  const floor=base-70
  check(seq[20][1]-seq[10][1]>2.3*(seq[10][1]-start.y+35),'positive acceleration')
  check(seq.every(p=>p[1]<=floor+.2),'never goes below composer')
  check(seq.every((p,i)=>!i||Math.abs(p[1]-seq[i-1][1])<37),'no discontinuous movement')
  const contact=seq.findIndex(p=>p[2]==='bounce')
  check(contact>20&&contact<60,'height-dependent flight time')
  check(seq.slice(contact+1).some(p=>p[1]<floor-18),'measurable first bounce')
  await settle('ordinary drop')
  same((await state()).companions.height,2,'unstack only held member')
  check((await state()).prefs.petJournal&initial.petJournal,'preserve journal')
  check(await page.evaluate(()=>document.activeElement.matches('[data-codex-composer]')),'drag preserves focus')
  same((await editor.innerText()).trim(),'保留草稿，不能误触。','draft stays untouched')
  await load(initial)
  const stackTo=await point(2)
  await grab(0);await pull(stackTo.x,top+85)
  check((await info(2)).pose==='idle','no anticipation from the potential receiver')
  await shown(2,'claude-reading-2')
  await up()
  check((await info(0)).state==='air','upper member released in air')
  await step(155)
  check((await info(0)).pose==='fall','distinct falling state')
  check((await info(2)).pose==='idle'&&(await info(0)).depth===1,'no stacking or reaction in midair')
  const action=(await info(0)).action
  check(action?.startsWith('air'),'released body no longer stuck in hand')
  await shown(0,'gpt-'+action)
  await step(570)
  check((await info(1)).pose==='relief','former partner responds after separation')
  const during=await state()
  same(during.companions.members.map(m=>m.depth),[2,0,1,0],'three levels')
  same((await info(2)).pose,'caught','receiver gets impact response')
  same((await info(3)).pose,'brace','load travels down the stack')
  await step(860)
  same((await info(0)).pose,'perch','landing response')
  await shown(0,'gpt-proud')
  const group=await ui()
  check(new Set([0,2,3].map(i=>group.target[i].message)).size===3,'each layer has a different response')
  await settle('stack landing')
  await shown(0,'gpt-tired');await shown(2,'claude-reading-2')
  await grab(1);await pull((await point(0)).x,top+94);await up();await step(1280)
  same((await info(1)).pose,'crown','fourth layer reaction')
  same((await state()).companions.height,4,'four high')
  await settle('tower landing')
  await grab(3);await pull(left+45,top+1)
  const fan=await ui()
  check(fan.target[3].y<top+6,'bottom of full stack reaches top border')
  check(fan.target.every(m=>m.inPane),'all passengers stay inside')
  check(Math.max(...fan.target.map(m=>m.x))-Math.min(...fan.target.map(m=>m.x))>150,'stack fans out near ceiling')
  await pull(right-43,top+2,335)
  const turned=await ui()
  check(turned.target.every(m=>m.inPane)&&turned.target[3].x-turned.target[1].x>145,'turn across the entire ceiling')
  for(const dy of [45,95,148,177,208,246]){
    await pull(right-10,top+dy,40)
    const side=(await ui()).target
    check(side.every((p,i)=>p.inPane&&side.every((q,j)=>i===j||Math.hypot(p.x-q.x,p.y-q.y)>59)),'separated on descent at '+dy)
  }
  await up();await settle('whole stack drop')
  same((await state()).companions.height,4,'move entire tower')
  await load(initial)
  await grab(0);await pull(before.x,top+110);await up();await step(180)
  const mid=await point(0)
  await grab(0);await pull(mid.x-60,mid.y-80,80)
  const recaught=await point(0)
  check(Math.abs(recaught.y-mid.y+80-70*.062*.58)<2&&(await state()).companions.carrying,'mid-air recapture at current position')
  await up();await settle('rethrow')
  await load(initial)
  await grab(0);await pull(left+120,top+122)
  await page.keyboard.press('Escape');await up()
  await settle('escape cancels')
  const reset=await point(0)
  check(Math.abs(reset.x-before.x)<1&&Math.abs(reset.y-before.y)<1,'escape restores original home')
  await grab(0);await pull(left+215,top+55)
  await page.setViewportSize({width:1140,height:780});await step(120)
  const resized=await point(0)
  check(Math.abs(resized.x+70*.093-left-215)<2&&Math.abs(resized.y-70*.062-top-55)<2,'cursor anchored through resize')
  await up();await step(128);await page.setViewportSize({width:1020,height:750});await step(130)
  await settle('resize during fall')
  await page.setViewportSize({width:1320,height:914});await step(160)
  await load({...initial,petDrop:'instant',petFaces:false})
  await grab(0);await pull(355,186);await up();await step(72)
  same((await state()).companions.falling,0,'instant option')
  await shown(0,'gpt-tired');await settle('instant')
  await page.emulateMedia({reducedMotion:'reduce'})
  await load(initial);await grab(0);await pull(325,185);await up();await step(35)
  check(!(await state()).companions.animated&&!(await state()).companions.falling,'system reduce motion')
  await shown(0,'gpt-tired');await settle('accessibility')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await load({petMask:1,petX:[580,-1,-1,-1]})
  await page.mouse.move(163,110)
  const x0=(await point(0)).x
  await step(3760)
  check((await state()).companions.excursion,'idle stroll begins')
  await step(1280)
  check(Math.abs((await point(0)).x-x0)>7,'walks within composer edge')
  check((await ui()).target.every(m=>m.inPane),'stay on the edge')
  await editor.fill('打字时继续散步');await step(500)
  check((await state()).companions.excursion&&Math.abs((await point(0)).x-x0)>12,'typing never interrupts a lone walker')
  await step(90500)
  check((await state()).companions.asleep&&!(await state()).companions.excursion,'nap after 90s')
  await load({petX:[20,620,800,990]})
  await page.mouse.move(165,106)
  const startX=(await point(0)).x
  await step(4060)
  const travelled=(await point(0)).x
  check(travelled>startX+10,'first member is walking')
  await grab(2);await up();await step(240)
  check((await point(0)).x>travelled+6&&(await info(0)).pose==='walk','patting someone else never recalls walker')
  const walked=await point(0)
  await editor.fill('打字\n换行\n继续\n不要拉回来\n散步中');await step(250)
  check((await point(0)).x>walked.x+5&&(await point(0)).y<walked.y-20,'walking follows a taller composer without resetting x')
  const beforeOther=await point(0)
  await grab(3);await pull((await point(3)).x-8,top+226,180);await up()
  check((await point(0)).x>=beforeOther.x&&(await state()).companions.excursion,'lifting another pet preserves the outing')
  await step(980)
  check((await state()).companions.excursion&&(await point(0)).x>startX+50,'another landing preserves the current visit')
  await editor.fill('');await step(400)
  for(let i=0;i<255&&(await info(0)).state==='visiting';i++)await step(100)
  check(Math.abs((await point(0)).x-startX)<1,'walk finishes at original home at its own pace')
  // Crossing a friend is an ordinary walk in the rear. Inspect the actual
  // frontmost clickable button in Chromium, including on the return leg.
  for(const tower of [false,true]){
    await page.mouse.move(186,150)
    await load(tower?{petX:[0,495,495,495],petBase:[-1,-1,1,2]}:{petX:[0,260,505,775]})
    const home=await point(0),seen=new Set(),passes=new Set()
    await step(3800)
    // A mocked second advances faster than native WebP decoding. Synchronize
    // the first walking sheet before advancing over the first neighbour.
    await page.waitForFunction(()=>/^gpt-step[0-7]$/.test(window.__longlongCodexPrism_2.status().companions.members[0].shown),null,{polling:25})
    let last=0,furthest=0,drift=0
    for(let t=0;t<350;t++){
      await step(70)
      const s=(await state()).companions,m=s.members[0]
      if(m.state!=='visiting')break
      const x=m.bounds.x+35
      furthest=Math.max(furthest,x-home.x)
      if(m.crossing){
        const going=x>last?'out':'back'
        drift=Math.max(drift,Math.abs(m.bounds.y+35-home.y))
        check(m.crossing==='pass'&&!s.layer&&!s.falling&&m.pose==='walk'&&/^gpt-step[0-7]$/.test(m.shown),
          'only the walking cycle during crossings '+JSON.stringify({m,t,tower,layer:s.layer,falling:s.falling}))
        for(const [i,o] of s.members.entries()){
          if(!i||o.depth||Math.abs(m.bounds.x-o.bounds.x)>7)continue
          const key=i+'-'+going
          if(passes.has(key))continue
          const front=await pet(i).evaluate(btn=>{
            const b=btn.getBoundingClientRect(),scope=btn.getRootNode()
            return scope.elementFromPoint(b.x+35,b.y+35)?.closest('.petFriend')===btn
          })
          check(front,'standing companion receives clicks in front')
          passes.add(key)
        }
        seen.add(m.shown)
      }
      last=x
    }
    check(passes.size===(tower?2:6)&&drift<.65&&seen.size===8,'level footsteps both ways behind all friends')
    check(furthest>615&&Math.abs((await point(0)).x-home.x)<1,'full distance without a wall')
  }
  await load({petMask:1,petIdle:'stay'});await step(3830)
  const stay=await state()
  check(stay.companions.excursion,'stationary idle reactions')
  await load({petMask:1,petIdle:'quiet'});await step(11850)
  check(!(await state()).companions.excursion,'quiet option')
  await load(initial)
  await grab(0);await pull(480,200);await up();await step(128)
  await page.evaluate(()=>{globalThis.__longlongCodexPrism_2.tick(null,'pets')});await step(32)
  check((await state()).petPage&&!(await state()).companions.layer,'settings cancel air layer')
  await page.keyboard.press('Escape');await step(60)
  await grab(0);await pull(425,170);await up();await step(130)
  await page.evaluate(()=>{document.querySelector('.wrapper').dataset.questionOpen='true';globalThis.__longlongCodexPrism_2.tick(null)})
  await step(160)
  check(!(await state()).companions.visible&&!(await state()).companions.layer,'question during drop cleans up')
  await page.evaluate(()=>{document.querySelector('.wrapper').removeAttribute('data-question-open');globalThis.__longlongCodexPrism_2.tick(null)});await step(120)
  await settle('reopen after question')
  // A genuine quick sideways release. Unlike the slow drag cases above, these
  // pointer samples have individual timestamps and no pause before pointerup.
  for(const sign of [1,-1]){
    await load({petX:[sign===1?100:900,500,500,500],petBase:[-1,2,3,-1]})
    const basePos=await point(1),x=basePos.x+70*.093
    const y=top+97
    await grab(0);await pull(x-sign*85,y+24,205)
    for(let i=1;i<=5;i++){
      await page.mouse.move(x-sign*17*(5-i),y+4.8*(5-i))
      await step(16)
    }
    const frozen=await point(0)
    check(Math.abs(frozen.x-basePos.x)<2,'release directly above a tower')
    check(await pet(0).evaluate(b=>getComputedStyle(b).cursor==='grabbing'&&!b.querySelector('svg')),'system cursor, no extra hand')
    await shown(0,'gpt-lift')
    await up()
    const shots=[]
    for(let i=0;i<26;i++){
      await step(16)
      const frame=await state(),a=frame.companions.members
      shots.push([a[0].bounds.x,a[0].bounds.y])
      check(a[1].pose==='idle'&&a[0].depth===0&&a[1].state==='home','passed over the tower without a catch')
    }
    const increments=shots.slice(1).map((p,i)=>(p[0]-shots[i][0])*sign)
    check(Math.min(...increments)>5&&Math.max(...increments)-Math.min(...increments)<.25,'steady horizontal motion over other pets')
    check(shots[2][1]<shots[0][1]&&shots.at(-1)[1]>shots[2][1]+90,'up and down parabola')
    await settle('free throw in direction '+sign)
    same((await state()).prefs.petBase,[-1,2,3,-1],'flying over does not join the stack')
    check(((await point(0)).x-basePos.x)*sign>230,'lands on the other side')
  }
  // Movement is not suspended by progress updates during a long Codex task.
  await load({petMask:2,petX:[-1,240,-1,-1]})
  await page.mouse.move(186,150)
  const framesSeen=new Set(),directions=new Set()
  const pulse=async()=>page.evaluate(data=>{
    data.updated_ms=Date.now();data.turn={state:'working',at_ms:data.updated_ms}
    globalThis.__longlongCodexPrism_2.tick(data)
  },example)
  await pulse()
  let hovered=false
  for(let i=0;i<315;i++){
    if(i%12===0)await pulse()
    await step(60)
    const m=(await state()).companions.members[0]
    if(m.pose==='walk'&&m.shown?.includes('step')){
      framesSeen.add(m.shown)
      directions.add(await pet(1).locator('canvas').evaluate(c=>c.style.scale))
      if(!hovered){
        const pt=m.bounds
        await page.mouse.move(pt.x+35,pt.y+35);await step(360)
        const pause=(await state()).companions.members[0]
        check(Math.abs(pause.bounds.x-pt.x)<.2,'hover pauses walk')
        await page.mouse.move(186,150)
        hovered=true
      }
    }
  }
  check(framesSeen.size===8&&directions.size===2,'all eight steps and both directions while busy')
  await load({petX:[0,320,670,1000]})
  await step(67000)
  const early=(await state()).companions.members
  same(early.map(m=>m.asleep),[true,false,false,false],'first nap while the other three stay awake')
  await shown(0,'gpt-nap')
  await step(24000)
  const naps=(await state()).companions.members
  same(naps.map(m=>m.asleep),[true,false,false,true],'staggered nap clocks')
  await shown(3,'deepseek-nap')
  await grab(0);await up();await step(150)
  same((await state()).companions.members.map(m=>m.asleep),[false,false,false,true],'pat wakes only the touched one')
  await step(38000)
  await shown(1,'gemini-nap')
  check(!(await info(3)).asleep,'the whale wakes after her own nap')
  await step(32500)
  await shown(2,'claude-nap')
  check(!(await state()).companions.asleep,'the whole team never naps in unison')
  await load({petMask:2,petFaces:false})
  await pet(1).hover();await page.mouse.down();await pull(442,204,300)
  check((await state()).companions.members[0].shown==='gemini-thinking','no forced replacement when reactions disabled')
  await up();await settle('no pose changes')
  await load(initial)
  await grab(1);await pull(left+130,top+110)
  await page.evaluate(()=>globalThis.__longlongCodexPrism_2.dispose())
  await up();await step(300)
  check(await page.locator('[data-longlong-companions], .petAir, [data-longlong-meter]').count()===0,'dispose during drag')
  same(errors,[],'no JavaScript page errors');same(net,[],'no connections')
  console.log(count+' flight and input checks passed.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
