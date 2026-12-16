// Capture the native tag and input rectangles before mounting the meter.
// Test the flat and nested composer trees without touching any real draft.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const {app,frame}=require('./Fixture.cjs')
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const out=path.resolve(__dirname,'../artifacts/prism')
fs.mkdirSync(out,{recursive:true})
let n=0
function check(ok,message){assert.ok(ok,message);n++}
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 try{
  const page=await browser.newPage({viewport:{width:1000,height:846},deviceScaleFactor:1.5})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>errors.push(r.url()))
  await page.setContent(frame)
  await page.addStyleTag({content:'.wrapper{top:62%;bottom:auto;transform:translate(-50%,-50%)}.workspace{background:#eff0f1;display:flex;align-items:center;gap:14px;padding:0 15px;height:44px;margin:0 14px;border-radius:17px 17px 0 0}.workspace button{display:flex;align-items:center;gap:7px;font:14px "Microsoft Yahei UI";border:0;background:none;color:#282c31}.workspace svg{width:18px;height:18px;stroke:currentColor;stroke-width:1.65;fill:none}.wrapper [data-composer-surface-variant]{border-radius:20px}'})
  await page.evaluate(()=>{
    const wrapper=document.querySelector('.wrapper')
    window.bar=document.createElement('section')
    bar.className='workspace'
    const icons=['M4 5h16v11H4z M2 20l2-4h16l2 4z','M2 6q0-2 2-2h5l3 3h8q2 0 2 2v10H2z M2 11h20']
    bar.innerHTML=['此计算机','codex'].map((name,i)=>'<button><svg viewBox="0 0 24 24"><path d="'+icons[i]+'"/></svg>'+name+'</button>').join('')
    window.hits=[0,0]
    ;[...bar.children].forEach((b,i)=>b.onclick=()=>hits[i]++)
    wrapper.prepend(bar)
  })
  const read=()=>page.evaluate(()=>{
   const b=window.bar.getBoundingClientRect(),s=document.querySelector('[data-composer-surface-variant]').getBoundingClientRect()
   const c=globalThis.__longlongCodexPrism_2?.status().companions
   const rim=document.querySelector('[data-longlong-companions]')?.getBoundingClientRect()
   return {y:b.y,bottom:b.bottom,editor:s.y,gap:s.y-b.bottom,workspace:c?.workspace,h:c?.height,base:c?.members.map(m=>m.bounds.y+m.bounds.height),
    xError:rim?rim.left-s.left:null,
    hit:[...bar.children].every(e=>{const a=e.getBoundingClientRect();return document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)?.closest('button')===e})}
  })
  const checkBand=async(label,original=null)=>{
    await page.waitForTimeout(165)
    const r=await read()
    const text=label+' '+JSON.stringify(r)
    check(r.workspace&&r.hit,'workspace buttons reachable '+text)
    check(Math.abs(r.gap)<.45,'no height inserted between row and input '+text)
    check(Math.abs(r.xError)<.45,'match horizontal origin '+text)
    if(original)check(Math.abs(r.y-original.y)<.55&&Math.abs(r.editor-original.editor)<.55,'native composer stays put '+text)
    check(r.base.length===4&&Math.abs(Math.max(...r.base)-r.y)<.6,'feet at native workspace edge '+text)
    await page.getByRole('button',{name:'此计算机',exact:true}).click()
    await page.getByRole('button',{name:'codex',exact:true}).click()
  }
  for(const layout of ['plain','nested','portal','tagged']){
    await page.evaluate(layout=>{
      globalThis.__longlongCodexPrism_2?.dispose()
      const wrapper=document.querySelector('.wrapper')
      const surface=document.querySelector('[data-composer-surface-variant]')
      wrapper.replaceChildren(bar,surface)
      bar.toggleAttribute('data-composer-workspace',layout==='tagged')
      bar.toggleAttribute('data-above-composer-portal',layout==='portal')
      if(layout==='plain')wrapper.removeAttribute('data-composer-placement')
      else {
        wrapper.dataset.composerPlacement=layout==='tagged'?'thread':'home'
        const target=document.createElement('section')
        target.dataset.codexComposerReferenceDropTarget=''
        const inner=document.createElement('div')
        inner.style.position='relative'
        if(layout==='portal'){
          inner.style.cssText='display:flex;flex-direction:column;align-items:center;position:relative'
          surface.style.cssText='width:calc(100% - 33px);margin-left:17px'
        }else surface.style.cssText=''
        target.append(inner);inner.append(surface);wrapper.append(target)
      }
    },layout)
    await page.setViewportSize({width:1000,height:846});await page.waitForTimeout(80)
    const before=await read()
    await page.evaluate(app({petIdle:'quiet',petBase:[1,3,0,-1],petX:[420,420,420,420]}))
    await checkBand(layout,before)
    check((await read()).h===4,'full tower')
    if(layout==='nested'){
      await page.mouse.move(12,12)
      await page.screenshot({path:path.join(out,'Workspace-anchored.png'),clip:{x:100,y:137,width:800,height:488}})
      const top=await page.locator('[data-pet=claude]').boundingBox()
      await page.mouse.move(top.x+35,top.y+35);await page.mouse.down()
      await page.mouse.move(255,80,{steps:6});await page.waitForTimeout(220)
      const held=await page.locator('[data-pet=claude]').boundingBox()
      check(Math.abs(held.x+35-255)<12&&Math.abs(held.y+35-80)<12,'top layer keeps the workspace grab aligned')
      await page.keyboard.press('Escape');await page.mouse.up();await page.waitForTimeout(1150)
      check((await read()).h===4,'cancelled lift preserves the tower')
      await checkBand('after drag',before)
    }
    await page.locator('.ProseMirror').fill('第一行\n第二行\n第三行');await checkBand(layout+' taller')
    await page.locator('.ProseMirror').fill('')
    await page.setViewportSize({width:482,height:642});await checkBand(layout+' narrow')
    await page.evaluate(()=>{bar.style.height='61px'});await checkBand(layout+' tag wrap')
    await page.evaluate(()=>{bar.style.height='44px'})
  }
  // Keep the ordinary thread timer outside the pets, as requested.
  await page.evaluate(()=>{
    bar.removeAttribute('data-composer-workspace')
    bar.setAttribute('role','timer')
    document.querySelector('.wrapper').dataset.composerPlacement='thread'
    const wrap=document.querySelector('.wrapper')
    wrap.style.cssText='top:auto;bottom:16px;transform:translateX(-50%)'
    globalThis.__longlongCodexPrism_2.tick(null)
  })
  await page.setViewportSize({width:1000,height:846});await page.waitForTimeout(180)
  const timer=await read()
  check(!timer.workspace&&timer.gap>245,'normal status retained above the tower')
  assert.deepEqual(await page.evaluate(()=>window.hits),[17,17])
  assert.deepEqual(errors,[])
  console.log(n+' anchoring checks and 34 native button clicks passed.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
