// The dashboard never needs a real conversation, database, clipboard or login.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {frame,app,example,stills,fullArt}=require('./Fixture.cjs')
const out=path.join(__dirname,'../artifacts/overview')
fs.mkdirSync(out,{recursive:true})
const home={selection:'none',status:'请在 Codex 打开本地会话',thread_suffix:''}
const at=Date.parse('2026-12-18T02:00:00Z')
const heat={}
for(let d=0;d<176;d++)if((d%9!==4&&d%13!==5)&&d<125){
  heat[new Date(at-d*86400000).toISOString().slice(0,10)]=Math.round((2+Math.cos(d*.31))*(d%7+1)*4700000)
}
function series(ratio){return Object.fromEntries(Object.entries(heat).map(([date,n])=>[date,[Math.round(n*ratio),Math.round(n*ratio*.867)]]))}
const report={
  state:'ready',sessions:23,agents:14,messages:26563,active:Object.keys(heat).length,days:0,project:0,today:'2026-12-18',
  usage:{tokens:7901206770,input:7800000000,cached:7346040000,known:7800000000,output:101206770,requests:31137,cache:94.18},agent_tokens:3002458572,recorded_ms:at,skipped:3,
  projects:[{key:1,name:'Miku-Long'},{key:2,name:'Demo <b>test</b>'}],
  models:[{model:'gpt-6.3-astra',series:series(.52),usage:{tokens:4058100013,requests:16046,cache:96.2}},
    {model:'gpt-5.4',series:series(.4),usage:{tokens:3200110251,requests:10100,cache:93.4}},
    {model:'gpt-5.3-codex',series:series(.08),usage:{tokens:642996506,requests:4991,cache:85.7}}],
  details:{'2026-12-18':{usage:{tokens:14100000,requests:109,cache:94.18,known:13320100,cached:12544800,output:779900},sessions:3,agents:4,messages:79,agent_tokens:6100000,hours:[0,0,0,0,0,0,0,100000,200000,13800000]}},
  limits:{primary:{window_minutes:300,remaining_percent:79,resets_at:at/1000+36000},
    secondary:{window_minutes:10080,remaining_percent:92,resets_at:at/1000+490000},last_record_ms:at},heat
}
let count=0
function check(ok,reason){assert.ok(ok,reason);count++}
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 try{
  const p=await browser.newPage({viewport:{width:1100,height:950},deviceScaleFactor:1.5,timezoneId:'Asia/Shanghai'})
  p.setDefaultTimeout(3500)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message));p.on('request',()=>errors.push('network'))
  await p.setContent(frame)
  await p.clock.install({time:new Date(at-60000)})
  await p.clock.pauseAt(new Date(at))
  const step=n=>p.clock.runFor(n)
  const loc=s=>p.locator(s)
  const tap=async s=>{await loc(s).click();await step(100)}
  const feed=async (payload,stats,command)=>{
    const status=await p.evaluate(([d,total,cmd])=>globalThis.__longlongCodexPrism_2.tick(d,cmd,null,total),[payload,stats,command])
    await step(120);return status
  }
  const status=()=>p.evaluate(()=>globalThis.__longlongCodexPrism_2.status())
  const snap=async (name,element='.overviewDock')=>{
    await p.mouse.move(0,0);await step(120)
    await loc(element).screenshot({path:path.join(out,name+'.png'),animations:'disabled'})
  }
  await p.addStyleTag({content:'.workspace{height:42px;display:flex;align-items:center;border-radius:14px 14px 0 0;background:#93729714;margin-inline:10px;padding-inline:20px;gap:18px}.workspace button{color:inherit;border:0;background:none;font:inherit}.dark body{background:#11141b}.start{position:fixed;top:58px;margin:0;left:max(16px,calc(50% - 334px));font-size:21px;line-height:34px}'})
  await p.evaluate(()=>{
    const root=document.querySelector('.wrapper')
    root.dataset.composerPlacement='home'
    root.insertAdjacentHTML('afterbegin','<div class="workspace" data-composer-workspace><button>此计算机</button><button>Miku-Long</button></div>')
    document.body.insertAdjacentHTML('afterbegin','<h1 class="start">今天想做点什么？</h1>')
    document.documentElement.classList.add('dark')
  })
  const initial=await loc('.workspace').boundingBox()
  await p.evaluate(app({petIdle:'quiet',petX:[80,320,620,940]},home,{}))
  const batch=Object.fromEntries(Object.entries(stills).filter(([k])=>k.startsWith('anim-')||/-(?!angles)/.test(k)))
  await p.evaluate(images=>globalThis.__longlongCodexPrism_2.pictures(images),batch)
  await step(320)
  check((await status()).overview?.days===0,'home requests local totals')
  check(await loc('.overviewDock').evaluate(e=>!e.hasAttribute('popover')&&e.getRootNode().host.parentElement.matches('[data-composer-placement="home"]')),
    'compact overview belongs to this home page and never enters the top layer')
  check(await loc('.overviewCard>.ovLoading').isVisible(),'honest loading indication')
  await feed(null,report)
  check((await loc('.ovGrid').innerText()).includes('26,563'),'counters displayed')
  check((await loc('.ovGrid').innerText()).includes('94.2%'),'weighted cache shown')
  check((await loc('.ovGrid').innerText()).includes('62%'),'main vs agent breakdown')
  check(await loc('.ovHeat i').count()>=175,'heat map has 26 weeks')
  check(await loc('.ovProject b').count()===0,'project name is plain text')
  const unchanged=await loc('.workspace').boundingBox()
  check(Math.abs(initial.y-unchanged.y)<1,'dashboard does not move native workspace')
  await snap('Home')
  await p.screenshot({path:path.join(out,'Landing.png'),animations:'disabled'})
  await tap('.ovRanges button:last-child')
  await tap('.ovRanges button:first-child')
  check(await loc('.ovGrid').isVisible()&&!await loc('.overviewCard>.ovLoading').isVisible(),'switching a range twice within a single native poll')
  check((await loc('.ovFoot span:first-child').getAttribute('title')).includes('3 条索引'),'unreadable indices disclosed')
  await loc('.ovHeat').focus();await p.keyboard.press('Home')
  check(await loc('.ovHeat').getAttribute('aria-valuenow')==='1','keyboard navigation')
  await p.keyboard.press('ArrowRight')
  check(await loc('.ovHeat').getAttribute('aria-valuenow')==='8','next week column')
  await tap('.ovHeat i:last-child')
  check(await loc('.jPaper').isVisible(),'calendar opens the daily journal')
  await tap('.ovHead button[title="返回概览"]')
  check((await loc('.ovHeatTitle').innerText()).includes('2026-12-18'),'inspect last day')
  await tap('.ovHead button[title="收起总统计"]')
  await tap('.ovBar>.ovGroup:first-child button:nth-child(2)')
  check(await loc('.ovModelLine').count()===4,'model distribution')
  await snap('Models')
  await tap('.ovBar>.ovGroup:first-child button:nth-child(3)')
  check((await loc('.ovPage:visible').innerText()).includes('79%'),'quota record')
  await snap('Limits')
  await feed(null,{...report,limits:{...report.limits,primary:{...report.limits.primary,expired:true}}})
  check((await loc('.ovPage:visible').innerText()).includes('待更新'),'expired snapshots')
  await tap('.ovBar>.ovGroup:first-child button:first-child')
  await tap('.ovRanges button:nth-child(2)')
  check((await status()).overview.days===30,'month request')
  await feed(null,report)
  check(await loc('.overviewCard>.ovLoading').isVisible(),'stale result discarded')
  await feed(null,{...report,days:30})
  check(await loc('.ovHeat i').count()===30,'thirty days')
  await snap('Month')
  await tap('.ovRanges button:nth-child(3)')
  await loc('.ovProject').selectOption('1')
  check((await status()).overview.project===1&&(await status()).overview.days===7,'serializable project filter')
  await feed(null,{...report,days:7,project:1,sessions:4,active:5,agents:2,messages:514,
    usage:{tokens:190120677,input:180000000,cached:169524000,known:180000000,output:10120677,requests:417,cache:94.18},agent_tokens:64890352,
    models:[{model:'gpt-6.3-astra',usage:{requests:262,tokens:150000000,cache:96}}]})
  check((await loc('.ovTile b').first().textContent())==='4'&&await loc('.ovHeat i').count()===7,'week and folder')
  check(await loc('.ovHeat').evaluate(e=>[...e.children].some(c=>c.style.getPropertyValue('--day-height')==='100%')),'chart peak belongs to selected range')
  await snap('Week')
  await tap('.ovExpand')
  check(await loc('.panel[data-overview]').isVisible()&&!(await loc('.overviewDock').isVisible()),'explicit expansion')
  check((await loc('.ovBreakdown').innerText()).includes('10,120,677')&&await loc('.ovLeft>.ovAxis').isVisible(),'expanded token breakdown and date range')
  await snap('Large','.panel')
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')));await step(80)
  check((await status()).open,'expanded dashboard stays open')
  await tap('.ovHead button[title="收起总统计"]')
  check(await loc('.overviewDock').isVisible()&&!(await status()).open,'returns to home')
  await p.evaluate(()=>document.documentElement.classList.remove('dark'))
  await loc('.ovProject').selectOption('0')
  await tap('.ovRanges button:first-child')
  await feed(null,report)
  await snap('Light')
  for(const [width,height] of [[1200,1050],[920,830],[895,756],[770,670],[688,631],[590,621],[490,560],[450,530],[375,546],[320,490],[320,320]]){
    await p.setViewportSize({width,height});await p.evaluate(()=>window.dispatchEvent(new Event('resize')));await step(180)
    const result=await p.evaluate(()=>{
      const el=document.querySelector('[data-longlong-home]')?.shadowRoot.querySelector('.overviewDock')
      const card=el?.getBoundingClientRect(),tag=document.querySelector('.workspace').getBoundingClientRect()
      const mast=document.querySelector('.start').getBoundingClientRect()
      const pets=globalThis.__longlongCodexPrism_2.status().companions.members
      const floor=Math.min(tag.top,...pets.map(h=>h.bounds.y))
      return {open:!!card?.height,top:card?.top>=mast.bottom,edge:card?.left>=0&&card?.right<=innerWidth+1,
        floor:card?.bottom<=floor+1,noX:!el||el.scrollWidth<=el.clientWidth+1,fit:el?.dataset.size,x:card?.x,right:card?.right,bottom:card?.bottom,rim:floor,
        clear:['.model','.access','.workspace button'].every(s=>{const e=document.querySelector(s),b=e.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===e})}
    })
    check(result.clear&&(!result.open||result.top&&result.edge&&result.floor&&result.noX),width+'x'+height+' '+JSON.stringify(result))
    if(!result.open){check(height<=320,'only suppress the card in very short windows');continue}
    await tap(result.fit==='peek'?'.overviewPeek':'.ovExpand')
    await step(260)
    const box=await loc('.panel').evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&e.scrollWidth<=e.clientWidth+1})
    check(box,'expanded fits at '+width)
    await p.keyboard.press('Escape');await step(120)
  }
  await p.setViewportSize({width:1000,height:880});await step(180)
  await p.evaluate(()=>document.querySelector('.wrapper').dataset.composerPlacement='thread')
  check(!await loc('[data-longlong-home]').count()&&!(await status()).overview,'leave before any frame, resize, or usage update')
  await feed(home);check(!await loc('.overviewDock').isVisible(),'pending route cannot obscure an existing thread')
  await p.evaluate(()=>document.querySelector('.wrapper').dataset.composerPlacement='home')
  await feed({selection:'current',thread_suffix:'mock',updated_ms:null});check(await loc('.overviewDock').isVisible(),'empty new conversation on landing')
  await feed(example);check(!(await loc('.overviewDock').isVisible())&&!(await status()).overview,'hide totals in active conversation')
  await feed(null,null,'center')
  await tap('.openOverview')
  check((await status()).overview.days===0,'can open from an existing session')
  await feed(null,report)
  await tap('.ovHead button[title="返回控制中心"]')
  check((await status()).center==='trend','returns to control center')
  await p.keyboard.press('Escape');await step(100)
  await feed(home,report)
  await tap('.strip')
  check(!await loc('.overviewDock').isVisible(),'small popup takes priority')
  await tap('.deskHead button[title="计数器设置"]')
  await tap('.toggle[title="主页总统计"]')
  await p.keyboard.press('Escape');await step(130)
  check(!(await status()).prefs.dashboard&&!await loc('.overviewDock').isVisible(),'can disable auto display')
  await p.evaluate(()=>globalThis.__longlongCodexPrism_2.dispose())
  check(!await loc('.overviewDock').count(),'clean disposal')
  // Keep the old data and the input dimensions constant during navigation.
  // No pet observers or timers may be required for the home card to leave.
  await p.evaluate(()=>{
    document.body.insertAdjacentHTML('afterbegin','<nav><div data-app-action-sidebar-thread-row role="button" tabindex="0"><span>会话</span><button>菜单</button></div></nav>')
    document.querySelector('.wrapper').removeAttribute('data-composer-placement')
  })
  await p.evaluate(app({pets:false,dock:'top'},home,{}));await step(90)
  const seat=loc('[data-longlong-home]')
  const route=async name=>p.evaluate(n=>{
    const root=document.querySelector('.wrapper')
    if(n)root.dataset.composerPlacement=n;else root.removeAttribute('data-composer-placement')
  },name)
  check(!await seat.count()&&!(await status()).overview,'a blank record on an unmarked page is not a landing page')
  await route('home');await step(85)
  check(await seat.count()===1&&!!(await status()).overview,'arrival is independent of the meter placement')
  const row='[data-app-action-sidebar-thread-row]'
  await tap(row+' button')
  await loc(row+' span').click({modifiers:['Control']});await step(60)
  check(await seat.count()===1,'menu and modified clicks do not navigate')
  const leftAtClick=await p.evaluate(s=>{
    const item=document.querySelector(s)
    let hidden=false
    item.addEventListener('click',()=>{hidden=!document.querySelector('[data-longlong-home]')},{once:true})
    item.click()
    return hidden
  },row+' span')
  check(leftAtClick&&!(await status()).overview,'click hides the card before loading the selected conversation')
  await loc(row).evaluate(e=>e.setAttribute('data-app-action-sidebar-thread-active','true'))
  await feed(home,report);await step(650)
  check(!await seat.count()&&!(await status()).overview,'a late home report cannot flash during slow navigation')
  await step(1300);await feed(home,report)
  check(!await seat.count(),'confirmed sidebar selection keeps the card off while the new route mounts')
  await route('thread');await step(1750)
  check(!await seat.count(),'new session wins after the navigation grace period')
  await loc(row).evaluate(e=>e.setAttribute('data-app-action-sidebar-thread-active','false'))
  await route('home');await step(40)
  await loc(row).press('Enter')
  check(!await seat.count(),'keyboard activation hides the card immediately')
  await step(1700)
  check(await seat.count()===1,'canceled activation recovers the original home once')
  await p.evaluate(()=>{document.querySelector('.wrapper').inert=true})
  check(!await seat.count()&&!(await status()).overview,'a cached inactive page loses the seat')
  await p.evaluate(()=>{document.querySelector('.wrapper').inert=false});await step(70)
  await tap('.ovExpand')
  await route('thread')
  check(!(await status()).open&&!(await status()).overview,'an expanded home view leaves without stealing focus')
  await feed(null,null,'center');await tap('.openOverview')
  await route('home');await step(80);await route('thread');await step(80)
  check((await status()).open&&await loc('.panel[data-overview]').isVisible(),'report explicitly opened from center survives route changes')
  await p.setViewportSize({width:550,height:790});await step(140)
  check((await status()).open&&await loc('.ovHead button[title="返回控制中心"]').isVisible(),'center origin survives moving the meter from the top bar')
  await p.setViewportSize({width:1000,height:880});await step(160)
  await p.keyboard.press('Escape');await step(80)
  for(let i=0;i<8;i++){
    await route('home');await step(48)
    check(await seat.count()===1,'exactly one home seat on return '+i)
    await route('thread')
    check(!await seat.count()&&!(await status()).overview,'immediate exit '+i)
  }
  await route('home');await step(90)
  await p.evaluate(()=>{
    const root=document.querySelector('.wrapper'),replacement=root.cloneNode(true)
    for(const e of replacement.querySelectorAll('[data-longlong-home],[data-longlong-meter],[data-longlong-companions]'))e.remove()
    replacement.dataset.composerPlacement='thread';root.replaceWith(replacement)
  })
  check(!await seat.count()&&!(await status()).overview,'replacing the page removes the dashboard even with top dock')
  await step(80);await feed(home,report)
  check(!await seat.count(),'late report never remounts onto the replacement thread')
  await route('home');await step(90)
  check(await seat.count()===1,'new home tree gets its own attachment')
  await p.evaluate(()=>globalThis.__longlongCodexPrism_2.dispose())
  await route('thread');await route('home');await step(160)
  check(!await seat.count()&&!await loc('[data-longlong-meter]').count(),'no reattachment after disposal')
  assert.deepEqual(errors,[])
  console.log(count+' home dashboard checks passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
