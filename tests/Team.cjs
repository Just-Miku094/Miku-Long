// Static, unmodified CrossPet artwork, delivered over the same batch API as the live client.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {app,frame,example,catalog,stills,fullArt}=require('./Fixture.cjs')
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'../artifacts/prism')
fs.mkdirSync(root,{recursive:true})
let count=0
function check(ok,label){assert.ok(ok,label);count++}
function same(a,b,label){assert.deepStrictEqual(a,b,label);count++}
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex')
const signed=require('../assets/gijinka/sources.json')
const names=['GPT','Gemini','Claude','DeepSeek'],keys=['gpt-dragon','gemini','claude','deepseek']
for(const [i,record] of signed.entries()){
  same(record.key,catalog[i].key,'catalog ordering')
  if(fullArt)same(hash(Buffer.from(stills[record.key],'base64')),record.previewSHA256,'portrait checksum')
  if(fullArt)same(hash(Buffer.from(stills[record.key+'-angles'],'base64')),record.anglesSHA256,'angles checksum')
  for(const [j,entry] of record.stickers.entries()){
    const [key,label]=catalog[i].options[j],img=Buffer.from(stills[key],'base64')
    check(entry.label===label&&entry.file==='stickers/'+key+'.webp','matching sticker '+key)
    same(hash(img),entry.sha256,'sticker checksum '+key)
    check(img.toString('ascii',8,12)==='WEBP'&&img.indexOf('ANIM')<0,'static WebP '+key)
  }
}
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',args:['--disable-background-networking','--disable-sync','--no-first-run']})
 try{
  const page=await browser.newPage({viewport:{width:920,height:820},deviceScaleFactor:1.5,timezoneId:'Asia/Shanghai'})
  const errors=[],network=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('request',req=>network.push(req.url()))
  page.setDefaultTimeout(3200)
  await page.setContent(frame)
  await page.evaluate(()=>setInterval(()=>globalThis.__longlongCodexPrism_2?.tick(null),1200))
  const data={...example,request:{...example.request,cache_hit_percent:99.6},recent:{...example.recent,estimated_tokens_per_second:70.9},
    limits:{...example.limits,primary:{...example.limits.primary,remaining_percent:72}},context:{...example.context,used:186048,remaining:72352,percent:72}}
  const state=()=>page.evaluate(()=>globalThis.__longlongCodexPrism_2.status())
  const wait=(n=60)=>page.waitForTimeout(n)
  const load=async prefs=>{
    await page.evaluate(app(prefs,data,{}))
    const groups=Object.entries(stills).sort((a,b)=>a[0].localeCompare(b[0]))
    for(let i=0;i<groups.length;i+=4)
      await page.evaluate(images=>globalThis.__longlongCodexPrism_2.pictures(images),Object.fromEntries(groups.slice(i,i+4)))
    await page.waitForFunction(()=>globalThis.__longlongCodexPrism_2.status().companions.members.every(m=>m.ready))
    await wait()
  }
  const pets=()=>page.locator('.petFriend:visible'),pet=i=>page.locator('[data-pet="'+keys[i]+'"]')
  const strip=page.locator('.strip'),editor=page.locator('.ProseMirror'),shelf=page.locator('[data-longlong-companions]')
  const tap=async name=>{await page.getByRole('button',{name,exact:true}).click();await wait(40)}
  const toggle=async name=>{await page.getByRole('switch',{name,exact:true}).click();await wait()}
  const config=async i=>{await pet(i).click({button:'right'});await wait(240)}
  const escape=async()=>{await page.keyboard.press('Escape');await wait(65)}
  const checkReady=async n=>{
    const c=(await state()).companions
    check(c.count===n&&c.members.every(m=>m.ready),'all visible WebP stickers ready '+n)
    same(await pets().count(),n,'visible companion count')
    same(await shelf.count(),n?1:0,'single shelf when enabled')
  }
  const drag=async(from,to)=>{
    const a=await pet(from).boundingBox(),b=typeof to==='number'?await pet(to).boundingBox():to
    const endX=b.x+(b.width||0)/2
    await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down()
    await page.mouse.move(endX,b.y+b.height/2,{steps:9})
    check(await pet(from).evaluate(e=>e.hasAttribute('data-lifted')),'drag captured '+from)
    if(typeof to==='number')check(await pet(to).evaluate(e=>!e.hasAttribute('data-catch')),'silent until impact '+to)
    await wait(165)
    await page.mouse.up();await wait(120)
    await page.waitForFunction(()=>!globalThis.__longlongCodexPrism_2.status().companions.falling)
  }
  const layout=()=>page.evaluate(()=>{
    const base=document.querySelector('[data-longlong-companions]'),surface=document.querySelector('[data-composer-surface-variant]').getBoundingClientRect()
    if(!base)return {hidden:true}
    const room=base.getBoundingClientRect(),bar=document.querySelector('[data-longlong-meter]').getBoundingClientRect()
    const controls=[...document.querySelectorAll('.controls button,[data-codex-composer]')].map(el=>el.getBoundingClientRect()).filter(b=>b.width>0)
    const members=[...base.shadowRoot.querySelectorAll('.petFriend:not([hidden])')].map(el=>el.getBoundingClientRect())
    const cross=(a,b)=>b.left<a.right&&b.right>a.left&&b.top<a.bottom&&b.bottom>a.top
    return {
      count:members.length,inside:members.every(p=>p.left>=room.left-0.5&&p.right<=room.right+0.5&&p.top>=0&&p.bottom<=surface.top+0.1),
      overlap:members.some(r=>controls.some(b=>cross(r,b))||cross(r,bar))||controls.some(b=>cross(b,bar)),
      clickable:members.every(p=>document.elementFromPoint(p.x+p.width/2,p.y+p.height/2)===base),
      collision:members.some((r,i)=>members.slice(i+1).some(b=>cross(r,b)&&Math.abs(b.y-r.y)<1))
    }
  })
  const checkLayout=async (label,n=4)=>{
    const result=await layout()
    check(result.count===n&&result.inside,'no cropped stickers '+label+' '+JSON.stringify(result))
    check(!result.overlap&&!result.collision,'separate native controls '+label)
    check(result.clickable,'clickable '+label)
  }
  const inPanel=async label=>{
    const ok=await page.locator('.panel').evaluate(p=>{const r=p.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&p.scrollWidth<=p.clientWidth+1})
    check(ok,'settings fit '+label)
  }
  const snap=async(name,h=220)=>{
    await page.mouse.move(12,26);await wait(230)
    await page.screenshot({path:path.join(root,name+'.png'),clip:{x:62,y:820-h,width:796,height:h}})
  }
  const cleanCache=async label=>{
    const result=await strip.evaluate(s=>{
      const el=s.querySelector('.part.cache'),c=getComputedStyle(el)
      return [el.hidden,el.querySelector('b').textContent,c.backgroundColor,c.backgroundImage,c.borderRadius,c.padding,c.boxShadow,
        getComputedStyle(el.querySelector('b')).color===getComputedStyle(s.querySelector('.speed b')).color]
    })
    same(result,[false,'99.6%','rgba(0, 0, 0, 0)','none','0px','0px','none',true],'no special cache background '+label)
  }
  await load({petX:658,petJournal:200861})
  await checkReady(4);await checkLayout('migrated')
  same((await state()).companions.members.map(m=>m.key),keys,'four correct members')
  await snap('companions-light')
  await strip.screenshot({path:path.join(root,'cache-light.png')})
  for(const dark of [false,true]){
    await page.evaluate(dark=>document.documentElement.classList.toggle('dark',dark),dark)
    await page.mouse.move(12,25);await wait(220)
    await cleanCache('idle '+dark)
    if(dark){await snap('companions-dark');await strip.screenshot({path:path.join(root,'cache-dark.png')})}
    await strip.hover();await wait(220);await cleanCache('hover '+dark)
    await strip.click();await wait(220);await cleanCache('active '+dark)
    await page.mouse.click(26,44);await wait()
    check(!(await state()).open,'outside dismisses details')
  }
  await page.evaluate(()=>document.documentElement.classList.remove('dark'))
  await config(2)
  const frequency=page.locator('.petFrequency')
  check(!await page.locator('.petPace').count(),'walking speed is fixed')
  check(await frequency.isVisible()&&await frequency.locator('[aria-pressed=true]').textContent()==='适中','default activity')
  for(const [text,key] of [['偶尔','rare'],['活跃','often'],['适中','normal']]){
    await tap(text);same((await state()).prefs.petFrequency,key,'activity frequency')
  }
  await tap('原地');check(await frequency.isVisible(),'activity applies to stationary hobbies')
  await tap('静止');check(!await frequency.isVisible(),'quiet suppresses scheduled activity')
  await tap('散步');check(await frequency.isVisible(),'activity controls restored')
  await inPanel('activity');await snap('companion-activity',742)
  await tap('贴图')
  check(await page.getByRole('button',{name:'Claude 贴图'}).getAttribute('aria-pressed')==='true','opens right-clicked character')
  const variants=new Set()
  for(const [i,character] of catalog.entries()){
    await tap(names[i]+' 贴图')
    const choices=page.locator('.petSticker:visible')
    same(await choices.count(),character.options.length,'all choices '+names[i])
    await page.waitForFunction(n=>[...document.querySelectorAll('[data-longlong-meter]')][0].shadowRoot.querySelectorAll('.petStickerGrid:not([hidden]) canvas[data-loaded]').length===n,character.options.length)
    for(const [j,[key,label]] of character.options.entries()){
      await tap(names[i]+' · '+label)
      const active=(await state()).companions.members[i]
      check(active.sticker===key&&active.ready,'loaded selected artwork '+key)
      check(await choices.nth(j).getAttribute('aria-pressed')==='true','selection marked '+key)
      const value=await pet(i).locator('canvas').evaluate(e=>e.toDataURL())
      variants.add(hash(value))
    }
  }
  same(variants.size,26,'26 visually distinct stickers')
  const saved=await state()
  same(saved.prefs.petLook,[9,1,11,1],'last selection saved per member')
  same(saved.prefs.petX,[658,-1,-1,-1],'migrated home still stored')
  same(saved.prefs.petJournal,200861,'no lost badges')
  await escape();await load(saved.prefs)
  same((await state()).companions.members.map(m=>m.sticker),saved.companions.members.map(m=>m.sticker),'reinstated stickers')
  await config(3);await tap(fullArt?'角色立绘':'动作画册')
  const portraits=new Set()
  for(const i of [3,2,1,0]){
    await tap(names[i]+(fullArt?' 立绘':' 画册'))
    for(const [j,name] of (fullArt?['立绘','正面','侧面','背面']:['挥手','递礼','接礼','道谢']).entries()){
      await tap(name)
      const gallery=page.locator('.petPaper canvas[data-loaded="'+i+'-'+j+'"]')
      await gallery.waitFor({state:'visible'})
      const content=await gallery.evaluate(c=>{const ctx=c.getContext('2d'),d=ctx.getImageData(0,0,c.width,c.height).data;let k=0;for(let i=0;i<d.length;i+=284)k=(Math.imul(k,31)^d[i])|0;return [k,c.width,c.height]})
      check(content[0]!==0&&(fullArt?content[1]>300&&content[2]>850:content[1]===232&&content[2]===232),'full quality '+names[i]+name)
      portraits.add(content.join('/'))
    }
  }
  same(portraits.size,16,'four illustrated views per member')
  await tap('伙伴')
  for(let i=0;i<4;i++){await tap(names[i]+' 出场');await checkReady(3-i)}
  check(await strip.isVisible(),'meter remains when all pets are off')
  await toggle('显示桌宠');await checkReady(1)
  for(let i=0;i<3;i++){await tap(names[i]+' 出场');await checkReady(2+i)}
  await toggle('显示桌宠');await checkReady(0);await tap('Gemini 出场');await checkReady(1)
  same((await state()).companions.character,'gemini','choose just one while disabled')
  for(const i of [0,2,3])await tap(names[i]+' 出场')
  await tap('重置站位');await escape()
  await checkReady(4)
  await editor.fill('这段草稿不会被改动。')
  for(const i of [0,1,2,3]){
    await pet(i).click();await wait()
    const s=await state()
    check(s.prefs.petJournal&(1<<(i?17+i:0)),'badge '+names[i])
    same(s.companions.members[i].pose,'pat','interaction feedback '+names[i])
  }
  await wait(440)
  for(const i of [0,1,2,3]){
    await pet(i).dblclick();await wait()
    same((await state()).prefs.petLook[i],0,'cycle through selection '+names[i])
  }
  await drag(0,1);await drag(2,0);await drag(3,2)
  const tower=await state()
  same(tower.companions.height,4,'tower of four')
  same(tower.companions.members.map(m=>m.depth),[1,0,2,3],'correct stacking order')
  check(tower.prefs.petJournal&(1<<22),'tower badge')
  await checkLayout('four stacked');await snap('companions-stack',420)
  await load(tower.prefs)
  same((await state()).companions.height,4,'stack persists after remount')
  await page.setViewportSize({width:400,height:355});await wait(130)
  same((await state()).companions.height,1,'short window expands stack to a row')
  await checkLayout('very short')
  await page.setViewportSize({width:920,height:820});await wait(130)
  same((await state()).companions.height,4,'stack reappears when space is restored')
  await drag(2,{x:258,y:667,width:0,height:12})
  same((await state()).companions.height,2,'unstack and carry companions above')
  check((await state()).prefs.petJournal&(1<<23),'split sticker stack badge')
  await config(1);await tap('重置站位')
  await tap('大号');await tap('布置');await tap('摆件 · 小电脑');await escape()
  await checkReady(4)
  same((await state()).companions.height,1,'reset flats')
  same((await editor.innerText()).trim(),'这段草稿不会被改动。','drag, swap and settings preserve draft')
  await editor.fill('多行内容不应被遮挡。\n'.repeat(11))
  for(const width of [320,355,360,390,410,470,512,600,710,830,1150,1707]){
    await page.setViewportSize({width,height:725});await wait(100)
    await checkLayout('width '+width)
    if([320,390,470,830,1707].includes(width)){
      await config(1);await inPanel('team '+width);await tap('贴图');await tap('Claude 贴图');await inPanel('stickers '+width)
      await tap(fullArt?'角色立绘':'动作画册');await inPanel('art '+width);await escape()
    }
  }
  await load({petBase:[1,0,0,3],petX:[0,1000,0,1000]})
  await checkLayout('safe handling of cycles and duplicate parents')
  await page.evaluate(()=>globalThis.__longlongCodexPrism_2.dispose())
  check(await strip.count()===0&&await shelf.count()===0,'all controls disposed')
  same(errors,[],'no browser errors');same(network,[],'fully offline, no network calls')
  console.log(count+' four-companion checks passed.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
