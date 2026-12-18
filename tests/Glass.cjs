// Synthetic pages with deliberately colourful backdrops. No real Codex
// window, user wallpaper, web requests or clipboard access.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {frame,app,example}=require('./Fixture.cjs')
const output=path.resolve(__dirname,'../artifacts/glass')
fs.mkdirSync(output,{recursive:true})
;(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
  try{
    const p=await browser.newPage({viewport:{width:1120,height:860},deviceScaleFactor:1.5})
    p.setDefaultTimeout(4500)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message));p.on('request',()=>errors.push('network'))
    await p.setContent(frame)
    await p.addStyleTag({content:'.sky{position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse 46% 84% at 8% 29%,#83d8ed,transparent),radial-gradient(ellipse 33% 58% at 81% 60%,#b9acfc,transparent),linear-gradient(114deg,#d3e5ff,#f5f6ff 54%,#ded4ff)}'+
      '.dark .sky{background:radial-gradient(ellipse 48% 70% at 12% 50%,#185e88,transparent),radial-gradient(ellipse 37% 71% at 78% 86%,#522371,transparent),linear-gradient(130deg,#081623,#111020)}'+
      '.sky::after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 77% 46% at 23% 113%,transparent 99.5%,#f7ffff54 99.7%,transparent 100%),radial-gradient(ellipse 60% 83% at 100% 105%,transparent 99.2%,#fff3 99.45%,transparent 99.75%)}'})
    await p.evaluate(()=>document.body.prepend(Object.assign(document.createElement('div'),{className:'sky'})))
    await p.clock.install({time:new Date('2026-12-16T06:40:55Z')})
    await p.clock.pauseAt(new Date('2026-12-16T06:41:00Z'))
    const step=ms=>p.clock.runFor(ms)
    const ui=s=>p.locator(s)
    const tap=async s=>{await ui(s).click();await step(220)}
    const capture=async name=>{
      await p.mouse.move(0,0);await step(450)
      const b=await ui('.panel').boundingBox()
      const base=await ui('.wrapper').boundingBox()
      const left=Math.min(b.x,base.x)-26,right=Math.max(b.x+b.width,base.x+base.width)+26
      await p.screenshot({path:path.join(output,name+'.png'),clip:{x:left,y:b.y-24,width:right-left,height:860-b.y+24},animations:'disabled'})
    }
    const visual=()=>ui('.panel').evaluate(el=>{
      const c=getComputedStyle(el),root=el.getRootNode(),h=root.host
      return {material:h.dataset.frost||'plain',blur:c.backdropFilter,colour:c.backgroundColor,
        edge:getComputedStyle(el.querySelector('.glassEdge')).display,
        sheen:el.querySelector('.glassEdge span').style.transform,
        sharp:getComputedStyle(el.querySelector('.miniGrid')).backdropFilter,
        strip:getComputedStyle(root.querySelector('.strip .cache')).boxShadow}
    })
    await p.evaluate(app({pets:false,material:'glass'},example,{}))
    await step(290);await tap('.strip')
    const original=await visual()
    assert.match(original.blur,/blur\(21px\)/)
    assert.equal(original.sharp,'none');assert.equal(original.strip,'none')
    assert.match(original.colour,/rgba\(/)
    await capture('GlassLight')
    const b=await ui('.panel').boundingBox()
    await p.mouse.move(b.x+63,b.y+14)
    const at=(await visual()).sheen
    await p.mouse.move(b.x+360,b.y+14)
    assert.notEqual(at,(await visual()).sheen,'pointer affects rim only')
    await p.emulateMedia({reducedMotion:'reduce'})
    const stopped=(await visual()).sheen
    await p.mouse.move(b.x+190,b.y+14)
    assert.equal(stopped,(await visual()).sheen)
    await p.emulateMedia({reducedMotion:'no-preference'})
    await p.evaluate(()=>document.documentElement.classList.add('dark'))
    await step(300)
    await capture('GlassDark')
    await ui('.panel').evaluate(el=>el.getRootNode().host.setAttribute('data-layer',''))
    assert.equal((await visual()).blur,'none','separate WebView has a solid backing')
    await ui('.panel').evaluate(el=>el.getRootNode().host.removeAttribute('data-layer'))
    await p.getByRole('button',{name:'计数器设置',exact:true}).click()
    await step(300)
    const pick=async value=>{await ui('.option.material button').nth(value).click();await step(180)}
    await pick(0)
    assert.equal((await visual()).material,'plain');assert.equal((await visual()).edge,'none')
    await pick(1)
    assert.equal((await visual()).material,'mist');assert.equal((await visual()).blur,'none')
    assert.equal((await visual()).edge,'block')
    await pick(2)
    assert.match((await visual()).blur,/blur/)
    assert.equal(await p.evaluate(()=>globalThis.__longlongCodexPrism_2.status().prefs.material),'glass')
    await p.getByRole('button',{name:'完成',exact:true}).click()
    await step(300)
    const same=await ui('.panel').boundingBox()
    assert.equal(same.width,b.width);assert.equal(same.height,b.height)
    await p.evaluate(()=>globalThis.__longlongCodexPrism_2.tick(null,'center'))
    await step(320)
    assert.match((await visual()).blur,/blur/)
    await tap('.openOverview')
    await step(200)
    assert.match((await visual()).blur,/blur/)
    await p.evaluate(()=>globalThis.__longlongCodexPrism_2.dispose())
    assert.deepEqual(errors,[])
    console.log('PASS light and dark glass, preferences, reduced motion, native fallback, shared surfaces and unchanged layout')
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
