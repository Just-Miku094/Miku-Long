// Render the README heading and links from local HTML. The shipped character
// files are referenced unchanged. No real editor window or network is used.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const root=path.resolve(__dirname,'..')
const file=name=>pathToFileURL(path.join(root,name)).href
const stickers=['gpt-reset','gemini-drawing','claude-reading-2','deepseek-eat']
const glyphs={
  download:'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  sparkle:'M10 4C10 10 7 13 2 13c5 0 8 3 8 8 0-5 3-8 8-8-5 0-8-3-8-9ZM19 2v6m-3-3h6',
  source:'M7 6l-6 6 6 6m10-12 6 6-6 6m-3-14-4 16'
}
const icon=id=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${glyphs[id]}"/></svg>`
const sparkle=(x,y,k,c,angle=0)=>`<path fill="${c}" d="M0-25Q2-2 21 0Q2 2 0 25Q-2 2-21 0Q-2-2 0-25" transform="translate(${x} ${y}) rotate(${angle}) scale(${k})"/>`
const art=`<!doctype html><html lang="zh-Hans"><meta charset="utf-8">
<style>
* {box-sizing:border-box}
body{margin:0;font-family:"Noto Sans SC","Microsoft YaHei",sans-serif;font-weight:700;color:#332951}
#hero{position:relative;width:1200px;height:338px;isolation:isolate;overflow:hidden;border-radius:34px;
 background:radial-gradient(ellipse at 90% 100%,#e0f7ff 1%,transparent 50%),radial-gradient(ellipse at 4% 0,#fff6fb 3%,transparent 57%),
 linear-gradient(110deg,#fff3e9 0,#f2eafe 43%,#e1ddff 77%,#edf1ff);box-shadow:inset 0 0 0 1.7px #6a53961c}
#hero::before{content:'';position:absolute;inset:0;z-index:-2;background:radial-gradient(#7d65cb2b 1.3px,transparent 1.6px) 4px 3px / 22px 22px;mask-image:linear-gradient(55deg,#000,transparent 26%,#000 57%,#000)}
.decor{position:absolute;width:100%;height:100%;inset:0;z-index:-1}
.mark{position:absolute;display:flex;align-items:center;gap:11px;left:61px;top:59px;color:#74619f;font:750 24px/1 "Segoe UI","Noto Sans SC",sans-serif;letter-spacing:1px}
.mark svg{width:30px;height:30px}
h1{position:absolute;top:106px;left:54px;font:750 80px/1.1 'Segoe UI',sans-serif;letter-spacing:-2px;margin:0;color:#3e3066;transform:rotate(-2.5deg);-webkit-text-stroke:.5px currentColor;filter:drop-shadow(0 5px #fff) drop-shadow(0 3px #cfb6ee)}
h1 em{font-style:normal;color:#8057c2}
.tag{position:absolute;top:31px;left:331px;width:83px;height:82px;transform:rotate(10deg)}
h2{position:absolute;left:59px;top:222px;font-size:35px;letter-spacing:-1px;font-weight:820;margin:0;display:flex;align-items:baseline;gap:11px;line-height:1.3}
h2 span{font-family:'Segoe UI',sans-serif;font-size:40px;letter-spacing:-1.9px;font-weight:750}
#crew{position:absolute;top:0;left:486px;width:680px;height:230px}
.member{position:absolute;object-fit:contain;object-position:center bottom;bottom:-1px;height:186px;filter:drop-shadow(0 4px 0 #fff) drop-shadow(0 6px 5px #5a438131)}
.member:nth-child(1){left:5px;width:190px}
.member:nth-child(2){left:179px;width:177px;bottom:2px}
.member:nth-child(3){left:347px;width:165px}
.member:nth-child(4){left:498px;width:167px}
#meter{position:absolute;top:229px;left:495px;width:653px;height:64px;display:flex;align-items:center;justify-content:space-evenly;border-radius:100px;background:#ffffffed;box-shadow:0 4px 0 #c6c3e8,0 14px 30px #5950a01c,inset 0 0 0 2px #fff;color:#716b8a;font-size:21px;font-weight:600;z-index:-1}
#meter span{display:flex;align-items:center;gap:9px}
#meter i{width:2px;height:18px;background:#dfdeeb;border-radius:4px}
#meter b{color:#3c345b;font:750 25px/1.05 "Segoe UI",sans-serif;letter-spacing:-.5px}
#meter .small{font-size:20px;gap:5px}
#meter .ring{width:27px;height:27px;border-radius:50%;background:conic-gradient(#9360da 52%,#eae5f4 0);mask-image:radial-gradient(transparent 8px,black 9px)}
#meter .pulse{color:#9d78d4}
nav{display:flex;gap:12px;margin-top:20px}
a{height:40px;min-width:116px;padding:0 12px;border-radius:12px;background:#f2edfd;color:#5d4190;display:inline-flex;align-items:center;justify-content:center;gap:7px;font-size:15.5px;font-weight:650;box-shadow:inset 0 0 0 1px #d1c2eb}
#download{background:#6745a7;color:#fff;box-shadow:none}
#source{background:#ebf5ff;color:#355d84;box-shadow:inset 0 0 0 1px #c8def3}
</style>
<section id="hero">
 <svg class="decor" viewBox="0 0 1200 338">
   <path d="M-5 285Q85 259 129 340L-5 345ZM820 339Q867 291 927 309Q985 292 1007 324Q1081 277 1136 290Q1155 241 1206 251V349Z" fill="#fff" opacity=".46"/>
   <path d="M-18 247C83 155 -29 57 116 7Q145 -4 171 -6M289 167C475 310 364 -6 520 58S564 -49 796 27M1128 9Q1247 65 1148 151" stroke="#ac8fd5" stroke-width="2" stroke-dasharray="3 9" stroke-linecap="round" fill="none" opacity=".6"/>
   <path d="M36 305Q167 283 320 293T445 280" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".8"/>
   <g fill="#b397e9"><circle cx="431" cy="61" r="5"/><circle cx="455" cy="180" r="4"/><circle cx="633" cy="31" r="4"/><circle cx="1159" cy="183" r="5"/></g>
   ${[[43,116,.49,'#f7bf53',8],[309,185,.36,'#f0a8ba'],[472,83,.94,'#fac46a',10],[443,112,.48,'#fff'],[1155,72,.8,'#9978e1',12],[1011,111,.51,'#fff'],[825,48,.6,'#fff'],[700,56,.6,'#f6aa8e'],[468,271,.66,'#a88ae1'],[1166,218,.48,'#f6b96b'],[750,316,.4,'#fff']].map(args=>sparkle(...args)).join('')}
   <path d="M491 154q-24 -22 -30 -13q-5 11 30 13m3 -6q-17 -31 -8 -32q10 -2 8 32" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
 </svg>
 <div class="mark"><svg viewBox="0 0 30 30"><rect width="30" height="30" rx="10" fill="#8561c8"/><path d="m7 10 5 5-5 5m9 0h7" fill="none" stroke="white" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></svg>妈妈coding</div>
 <h1>Miku-<em>Long</em></h1>
 <img class="tag" src="${file('marketplace/plugins/longlong-meter/assets/dragon.png')}">
 <h2><span>Codex Token</span>计数器</h2>
 <div id="crew">${stickers.map(s=>`<img class="member" src="${file('assets/gijinka/stickers/'+s+'.webp')}">`).join('')}</div>
 <div id="meter"><span>5h <b>86%</b></span><i></i><span class="small"><svg width="25" height="22" viewBox="0 0 25 22"><path d="M1 12h5l4-9 5 16 4-10 2 3h3" stroke="#946cdb" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><b>72.0</b>tok/s</span><i></i><span>缓存 <b>98.5%</b></span><i></i><span><div class="ring"></div><b>52%</b></span></div>
</section>
<nav>
 <a id="download">${icon('download')}下载插件</a>
 <a id="sparkle">${icon('sparkle')}智能体安装</a>
 <a id="source">${icon('source')}自改指南</a>
</nav></html>`
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'})
 try{
   const page=await browser.newPage({viewport:{width:1200,height:430},deviceScaleFactor:2})
   await page.goto(file('README.md'))
   await page.route('http*://**',route=>route.abort())
   await page.setContent(art)
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images,i=>i.decode()))})
   for(const [id,name] of Object.entries({hero:'Miku-Long',download:'Download',sparkle:'Install',source:'Customize'})){
     const el=page.locator('#'+id)
     console.log(name,await el.boundingBox())
     await el.screenshot({path:path.join(root,'docs',name+'.png'),omitBackground:true})
   }
   if(process.argv.includes('--preview'))await page.screenshot({path:path.join(root,'artifacts','readme-check.png'),scale:'css'})
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
