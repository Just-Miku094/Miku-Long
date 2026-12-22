// Compiled into the local meter. This function runs in a dedicated, non-privileged world.
(function startMeter(sheetText,initial,first,testing,createCompanions,catalog,stills,createMotion,createActions,frames,createCenter,createOverview,createJournal,createWriter,createModelPlot,lines,layer,kit) {
  'use strict';
  const key='__longlongCodexPrism_2';
  const composerPage=!testing && !layer && window===window.top && /^app:\/\/-\/index\.html(?:[?#].*)?$/.test(location.href);
  if (layer ? (window!==window.top||location.href!=='about:blank'||!window.chrome?.webview) : !testing&&!composerPage) return {active:false};
  if (globalThis[key]) globalThis[key].dispose();
  const defaults={theme:'auto',hue:'blue',design:'prism',style:'vial',dock:'auto',mount:'native',compact:false,material:matchMedia('(prefers-reduced-transparency: reduce)').matches?'mist':'glass',motion:true,speed:true,cache:true,quota:true,threshold:85,centerWidth:432,dashboard:true,homeArchived:true,homeNet:false,homeTwin:true,journalMode:'local',journalModel:'',journalFollow:''};
  const unpack=value=>value?.summary?{...value.summary,trend:value.trend,signals:value.signals,routeTag:value.routeTag}:value;
  let prefs={...defaults,...initial}, data=unpack(first), disposed=false, changed=false, exit=false, center=null, studio=null;
  if(!['plain','mist','glass'].includes(prefs.material))prefs.material=defaults.material;
  let anchor=null, currentRow=null, editor=null, scheduled=0, open=false, settings=false, petPage=false, lastUpdate=Date.now(), lastInput=null;
  let minimum=0, lastPayload='', lastPalette='', revision=0, measured='';
  let queued=false;
  const scope=new AbortController();
  function listen(node,type,fn,capture=false){node.addEventListener(type,fn,{capture,signal:scope.signal})}
  function el(tag,cls,parent,text) {
    const item=document.createElement(tag);
    if(cls)item.className=cls;
    if(text!==undefined)item.textContent=text;
    if(parent)parent.append(item);
    return item;
  }
  function attr(node,attrs){for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));return node}
  function css(node,styles){for(const [k,v] of Object.entries(styles))node.style.setProperty(k,v,'important')}
  function button(parent,cls,title,action,label) {
    const b=attr(el('button',cls,parent,label),{type:'button',title,'aria-label':title});
    if(action) listen(b,'click',ev=>{ev.preventDefault();ev.stopPropagation();action(ev)});
    return b;
  }
  function icon(node,name,cls='') {
    const paths={
      cog:'M9.3 3.1 10 1.8h4l.7 1.3.4 1.6 1.6.9 1.7-.5 1.5-.1 2 3.5-1 1.2-1.3 1.2v2.2l1.3 1.2 1 1.2-2 3.5-1.5-.1-1.7-.5-1.6.9-.4 1.6-.7 1.3h-4l-.7-1.3-.4-1.6-1.6-.9-1.7.5-1.5.1-2-3.5 1-1.2 1.3-1.2v-2.2L3.1 9.7l-1-1.2 2-3.5 1.5.1 1.7.5 1.6-.9.4-1.6ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
      close:'M6 6l12 12M6 18 18 6',back:'M19 12H5m7-7-7 7 7 7',arrow:'m5 15 7-7 7 7',
      dock:'M4 5h16v14H4z M4 9h16 M9 14h6',
      sidebar:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM14.5 4v16',
      pin:'m15 3 6 6m-5-5-7 5-3-.3-2 2 9.3 9.3 2-2-.3-3 5-7M9 15l-6 6',
      trend:'M3 18 10 11l4 4 7-9m-6 0h6v6',
      quota:'M3 16a9.5 9.5 0 1 1 18 0M12 14l4-5M5 19h14',
      pets:'M5 10Q3 5 7 4q3 0 3 4c0 3-3 4-5 2ZM14 8q0-4 3-4 4 1 2 6c-2 2-5 1-5-2ZM8 14q4-6 8 0 7 7 0 7-4-2-8 0-7 0 0-7ZM3 12l1 2m17-2-1 2',
      pulse:'M2 12h5l3-8 4 16 3-8h5',
      expand:'M14 4h6v6M20 4l-7 7M4 14v6h6m-6 0 7-7',
      shrink:'M20 10h-6V4m0 6 7-7M10 20v-6H4m6 0-7 7',
      chart:'M4 20V5m0 15h16M9 16v-4m5 4V5m5 11V9',
      clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
      next:'m9 6 6 6-6 6',prev:'m15 6-6 6 6 6',
      studio:'m12 2 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 17l9 5 9-5',
      find:'M17 17l5 5M19 11A8 8 0 1 1 3 11a8 8 0 0 1 16 0Z',
      palette:'M12 3a9 9 0 1 0 0 18q4 0 2-4t3-3q5 1 4-4a9 9 0 0 0-9-7Zm-5 7v.1m4-3v.1m5 2v.1M7 15v.1',
      image:'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M16 8v.1',
      wand:'M5 19l11-11 2 2L7 21zM6 4v6M3 7h6M17 15v6m-3-3h6M17 2v3m-1.5-1.5h3',
      reset:'M4 11a8 8 0 1 1 2 6M4 5v6h6'
    };
    const svg=attr(document.createElementNS('http://www.w3.org/2000/svg','svg'),{viewBox:'0 0 24 24','aria-hidden':'true',class:cls,fill:'none',stroke:'currentColor','stroke-width':name==='cog'?1.7:2,'stroke-linecap':'round','stroke-linejoin':'round'});
    svg.append(attr(document.createElementNS(svg.namespaceURI,'path'),{d:paths[name]})); node.append(svg);return svg;
  }
  const host=attr(el('div'),{'data-longlong-meter':'2','contenteditable':'false'});
  css(host,{'align-self':'center','position':'relative','pointer-events':'auto','height':'26px','min-width':'0','display':'block','overflow':'visible','isolation':'isolate','line-height':'1','box-sizing':'border-box','margin':'0','padding':'0','border':'0','z-index':'1','-webkit-app-region':'no-drag'});
  const shadow=host.attachShadow({mode:testing?'open':'closed'});
  const sheet=new CSSStyleSheet(); sheet.replaceSync(sheetText);shadow.adoptedStyleSheets=[sheet];
  const strip=button(shadow,'strip','查看当前会话用量，右键打开计数器设置',()=>open?close(false):show(false));
  attr(strip,{'aria-expanded':'false','aria-haspopup':'dialog','aria-controls':'ll-panel'});
  const primary=el('span','part primary',strip);
  const parts={},refs={}, gauges=[];
  function gauge(parent){
    const vial=attr(el('span','vial',parent),{'aria-hidden':'true'});
    el('span','fluid',vial);el('span','marks',vial);
    const round=attr(el('span','round',parent),{'aria-hidden':'true'});
    gauges.push([vial,round]);
  }
  function field(parent,name,tag='span',cls=''){return refs[name]=el(tag,cls,parent,'—')}
  function set(name,text){ if(refs[name].textContent!==String(text))refs[name].textContent=text }
  gauge(primary);field(primary,'percent','b');
  for(const [name,title] of [['total','Token'],['cache','缓存'],['speed',''],['limits','余量']]){
    const item=parts[name]=el('span','part '+name,strip);
    if(title) parts[name+'Label']=el('span','label',item,title);
    if(name==='limits'){
      field(item,'s1','span','label');field(item,'q1','b');field(item,'s2','span','label weekly');field(item,'q2','b');
    }else field(item,name,'b');
  }
  icon(strip,'arrow','chevron');
  const panel=attr(el('div','panel',shadow),{id:'ll-panel',role:'dialog','aria-labelledby':'ll-title',popover:'manual',tabindex:'-1'});
  const header=el('div','header',panel);
  attr(el('h2','',header,'当前会话'),{id:'ll-title'});
  el('span','tag',header,'TOKENS');
  el('span','spacer',header);
  field(header,'stamp','span','mini');
  function centerEntry(parent){
    const hotkey=layer?'':' (Alt+Shift+P)';
    const b=button(parent,'icon centerEntry','打开右侧控制中心'+hotkey,()=>show('center'));
    icon(b,'sidebar');el('span','',b,'控制中心');
  }
  centerEntry(header);
  const x=button(header,'icon','收起详情，保留小条 (Esc)',()=>close(true));icon(x,'close');
  const stats=el('div','stats',panel);
  const deck=el('div','deck',panel);
  const column=el('aside','instrument',deck);
  const readout=el('div','gaugeTitle',column);
  el('span','',readout,'Miku-Long').title='Miku-Long · 上下文占用';field(readout,'vialPct','b');
  const stage=el('div','stage',column);
  const glass=attr(el('div','glassTube',stage),{role:'button',title:'移动鼠标或点一下，拨动液面','aria-label':'拨动试管液面'});
  const liquid=el('div','water',glass);
  const fill=el('div','waterFill',liquid);
  const specks=el('div','bubbles',fill);
  const noise=k=>{const r=Math.sin(k*13.841+83.531)*4567.195;return r-Math.floor(r)};
  for(let i=0;i<51;i++){
    const b=el('i','',specks);
    const size=.75+noise(6*i+1)*1.8;
    b.style.cssText='left:'+(6+noise(6*i+2)*85)+'%;width:'+size+'px;height:'+size+'px;animation-duration:'+(4.3+noise(6*i+3)*6)+'s;animation-delay:-'+(.8+noise(6*i+4)*9)+'s;opacity:'+(0.23+noise(6*i+5)*.63);
    b.style.top=(1+noise(6*i+6)*96)+'%';
  }
  el('div','surface',liquid);el('div','specular',glass);
  // A spring chain across the meniscus. Only the water surface moves. Its
  // mean displacement stays at zero and the actual token count never changes.
  function interactiveVial(){
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const ns='http://www.w3.org/2000/svg';
    const svg=attr(document.createElementNS(ns,'svg'),{class:'movingSurface',viewBox:'0 -24 40 48',preserveAspectRatio:'none','aria-hidden':true});
    const surface=attr(document.createElementNS(ns,'path'),{class:'vialRim'});
    const gleam=attr(document.createElementNS(ns,'path'),{class:'vialGleam'});
    svg.append(surface,gleam);liquid.append(svg);
    const glow=el('i','waterGlow',fill);
    const bubbles=Array.from({length:14},()=>el('i','waterPop',fill));
    const N=21,mid=(N-1)/2;
    const h=new Float32Array(N),v=new Float32Array(N);
    let frame=0,prev=0,prior=null,tail=0,step=0,active=[],spin=0;
    function enabled(){
      return open&&!settings&&!center?.active&&!document.hidden&&!disposed&&prefs.motion&&!motion.matches&&
        prefs.design==='prism'&&prefs.style==='vial'&&data.context?.percent>0&&liquid.offsetHeight>3;
    }
    function clear(){
      if(frame)cancelAnimationFrame(frame);
      frame=prev=tail=step=0;prior=null;h.fill(0);v.fill(0);
      liquid.removeAttribute('data-wave');fill.style.removeProperty('clip-path');
      for(const b of active)b.el.hidden=true;
      active=[];glow.style.opacity='0';
    }
    function solve(){
      let mean=0;
      for(let i=0;i<N;i++){
        const d=h[Math.max(0,i-1)]+h[Math.min(N-1,i+1)]-2*h[i];
        v[i]=(v[i]+.31*d-.036*h[i])*.909;
        mean+=v[i]/N;
      }
      for(let i=0;i<N;i++){v[i]-=mean;h[i]+=v[i]}
    }
    function paint(now){
      if(!enabled())return clear();
      const ms=prev?Math.max(1,Math.min(56,now-prev)):16;
      prev=now;step+=ms;
      while(step>=12){step-=12;solve()}
      let extent=0;
      for(const y of h)extent=Math.max(extent,Math.abs(y));
      const amount=liquid.offsetHeight;
      const scale=Math.min(1,Math.min(amount*.6,16)/Math.max(.001,extent));
      const clip=[],front=[],back=[];
      for(let i=0;i<N;i++){
        const x=i/(N-1),y=h[i]*scale,r=Math.sqrt(Math.max(0,1-(x*2-1)**2))*Math.min(4.25,amount*.26);
        clip.push(x*100+'% '+(20+y).toFixed(2)+'px');
        back.push((x*40)+' '+(y-r).toFixed(2));
        front.push((x*40)+' '+(y+r).toFixed(2));
      }
      fill.style.clipPath='polygon('+clip.join(',')+',100% 100%,0 100%)';
      surface.setAttribute('d','M'+back.join('L')+'L'+front.slice().reverse().join('L')+'Z');
      gleam.setAttribute('d','M'+front.join('L'));
      for(let i=active.length-1;i>=0;i--){
        const b=active[i];b.life+=ms;
        b.y-=ms*b.speed;b.x+=b.vx*ms;b.vx*=.945;
        if(b.y<1||b.life>b.end){b.el.hidden=true;active.splice(i,1);continue}
        b.el.style.transform='translate('+(b.x+1.1*Math.sin(b.life*.011+i))+'px,'+(20+b.y)+'px) scale('+b.size+')';
        b.el.style.opacity=String(.85*(1-b.life/b.end));
      }
      tail=Math.max(0,tail-ms);glow.style.opacity=String(.62*Math.min(1,tail/270));
      if(tail||active.length||extent>.065)frame=requestAnimationFrame(paint);
      else clear();
    }
    function push(x,y,tap){
      const now=performance.now(),w=liquid.offsetWidth;
      const old=prior&&now-prior.time<140?prior:null;
      const dx=old?(x-old.x)*w:0,dy=old?y-old.y:0;
      const strength=tap?8:Math.min(4,.75+Math.hypot(dx,dy)*.19);
      const reach=Math.max(.18,1-Math.abs(y)/150);
      for(let i=0;i<N;i++){
        const local=Math.exp(-(((i-x*(N-1))/3.9)**2));
        const force=local*strength*reach+(i-mid)/mid*(dx*.09+(.5-x)*strength*.52);
        v[i]=Math.max(-6,Math.min(6,v[i]+force));
      }
      if(y>=0&&(!old||tap||Math.hypot(dx,dy)>2)){
        for(let i=0;i<(tap?6:1);i++){
          const b=bubbles[(spin++)%bubbles.length];
          active=active.filter(p=>p.el!==b);b.hidden=false;
          active.push({el:b,x:x*w-2,y,life:0,end:460+Math.random()*440,
            speed:.039+Math.random()*.06,vx:(Math.random()-.5)*.065+dx*.002,size:.45+Math.random()*.67});
        }
      }
      prior={x,y,time:now};tail=400;
      glow.style.transform='translate('+(x*w-16)+'px,'+(20+y-16)+'px)';
      liquid.setAttribute('data-wave','');
      if(!frame)frame=requestAnimationFrame(paint);
    }
    function touch(e){
      if(!enabled())return;
      const r=liquid.getBoundingClientRect();
      push(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),e.clientY-r.top,e.type==='pointerdown');
    }
    listen(glass,'pointermove',touch);listen(glass,'pointerdown',touch);
    listen(glass,'pointerleave',()=>{prior=null});
    listen(glass,'keydown',e=>{
      if(enabled()&&!e.repeat&&(e.key==='Enter'||e.key===' ')){e.preventDefault();push(.34,liquid.offsetHeight*.6,true)}
    });
    listen(motion,'change',sync);
    function sync(){
      const on=!!prefs.motion&&!motion.matches&&prefs.style==='vial'&&data.context?.percent>0;
      attr(glass,{tabindex:on?'0':'-1','aria-disabled':!on});
      if(!on||prefs.design!=='prism')clear();
    }
    return {sync,clear};
  }
  const fluid=interactiveVial();
  for(let i=1;i<=3;i++){
    const line=field(stage,'tick'+i,'span','tickMark');
    line.style.bottom=(i*25)+'%';
  }
  const bull=el('div','radial',stage);field(bull,'radialValue','b');
  field(column,'gaugeRate','span','gaugeRate');
  const body=el('div','readings',deck);
  const deskHead=el('div','deskHead',body);
  el('h2','',deskHead,'上下文窗口');el('span','spacer',deskHead);
  const toggleShape=button(deskHead,'shapePill','切换试管或圆环',()=>change('style',prefs.style==='vial'?'ring':'vial'));
  el('i','',toggleShape);field(toggleShape,'visualName');
  centerEntry(deskHead);
  const deskClose=button(deskHead,'icon deskX','收起详情，保留小条 (Esc)',()=>close(true));icon(deskClose,'close');
  const summary=el('div','headline',body);
  field(summary,'ctxMain','strong');field(summary,'ctxLeft','span','subtitle');el('span','spacer',summary);field(summary,'ctxUsed','span','countMono');
  const modelRow=el('div','modelRow',body);el('i','',modelRow);field(modelRow,'modelName','b');
  const usageTrack=el('div','composition',body);
  const legend=el('div','legend',body);
  const segments=[];
  for(const [i,label] of ['新输入','缓存输入','输出'].entries()) {
    const part=el('i','split part'+i,usageTrack),key=el('span','legendItem',legend);
    el('i','part'+i,key);el('span','',key,label);
    segments.push({part,key});
  }
  const marker=el('i','marker',usageTrack);
  field(legend,'exactLeft','span','exactLeft');
  const miniGrid=el('div','miniGrid',body);
  for(const [key,name,suffix,tip] of [
    ['instant','速率','tok/s','按最近一次输出和生成用时估算，含推理。'],
    ['first','上轮首字','s','最近一轮完成时记录的首个 Token 延迟。'],
    ['recentHit','缓存','','最近一次请求的输入缓存命中率。']
  ]){
    const cell=el('div','miniCell',miniGrid);cell.title=tip;
    el('div','caption',cell,name);
    const inline=el('div','inlineValue',cell);field(inline,key,'b');
    if(suffix) el('span','unit',inline,suffix);
    if(key==='recentHit')field(inline,'aggregateHit','span','unit');
  }
  const lower=el('div','lower',body);
  const rowTitle=el('div','deskSub',lower);el('h3','',rowTitle,'Codex');
  field(rowTitle,'health','span','health');el('span','spacer',rowTitle);field(rowTitle,'timestamp','span','micro');
  const tabList=attr(el('div','tabList',lower),{role:'group','aria-label':'用量明细'});
  const tabs=[],pages=[];
  function selectPage(i) {
    for(let j=0;j<tabs.length;j++) {tabs[j].setAttribute('aria-pressed',String(j===i));pages[j].hidden=j!==i}
    if(open)position();
  }
  for(const [i,text] of ['剩余额度','会话累计','本次请求'].entries()) {
    tabs.push(button(tabList,'pageButton',text,()=>selectPage(i),text));
    pages.push(el('div','meterPage',lower));
  }
  for(const i of [1,2]) {
    const line=el('div','quotaRow',pages[0]);
    field(line,'qlabel'+i);
    refs['qbar'+i]=el('i','',el('div','track',line));field(line,'qleft'+i,'b');
    field(line,'qreset'+i,'span','micro');
  }
  for(const idx of [1,2]){
    const grid=el('div','summaryGrid',pages[idx]);
    for(const [key,label] of [['all','合计'],['in','输入'],['hit','含缓存'],['out','输出'],['reason','含推理']]){
      const slot=el('div','',grid);el('span','micro',slot,label);field(slot,'p'+idx+key,'b');
    }
  }
  selectPage(0);
  const ctx=el('section','context',stats);
  gauge(ctx);
  const metrics=el('div','context-copy',ctx);
  const ctxTop=el('div','context-top',metrics);
  el('h3','',ctxTop,'上下文占用');field(ctxTop,'pct','strong');
  field(metrics,'fraction','div','fraction');field(metrics,'remaining','div','note');
  function section(label,main,cls) {
    const s=el('section','',stats), row=el('div','heading',s);
    el('h3','',row,label);field(row,main,main==='quotaTime'?'span':'strong',cls);return s;
  }
  const speeds=section('最近输出均速','rate','accent');
  const times=field(speeds,'duration','div','note details');
  times.title='按最近一次有计时信息的生成记录估算，已尽量扣除工具等待时间。';
  const counts=section('会话累计','sum','');
  const list=el('div','details',counts);
  for(const [k,n] of [['input','输入（含缓存）'],['cached','缓存命中'],['output','输出（含推理）'],['reason','其中推理']]){
    const row=el('div','line',list); const name=el('span','',row,n);
    if(k==='cached')field(name,'hit','span','cache-note');
    field(row,k,'b',k==='cached'?'accent':'');
  }
  el('p','note details',counts,'累计包含多次请求中重复使用的上下文。');
  const limits=section('剩余额度','quotaTime','mini');
  const windows=el('div','details',limits);
  for(const i of [1,2]){
    const row=el('div','limit',windows);
    field(row,'name'+i,'span','name');field(row,'limit'+i,'strong');
    refs['track'+i]=el('i','',el('span','track',row));
    field(row,'time'+i,'span','note');
  }
  const footer=el('div','foot',stats);
  const dock=button(footer,'plain','切换位置',()=>{change('dock',prefs.dock==='top'?'auto':'top');close(false)});
  icon(dock,'dock');field(dock,'dockLabel');
  button(footer,'plain muted exit','隐藏计数器，Codex 继续运行',()=>{exit=true;close(false);host.style.setProperty('visibility','hidden','important')},'退出计数器');

  const options=el('div','options',panel);
  const petOptions=el('div','petOptions',panel);
  petOptions.hidden=true;
  const appearance=el('section','',options);
  el('h3','',appearance,'计数器配色');
  const palette=el('div','palettes',appearance);
  const controls=[];
  for(const [value,text,color] of [['jade','青玉','#149d88'],['blue','蓝晶','#408be2'],['violet','紫曜','#9367dc'],['amber','琥珀','#db8423']]){
    const b=button(palette,'palette',text,()=>change('hue',value));
    el('i','',b).style.background='linear-gradient(150deg, color-mix(in srgb,'+color+' 63%,white), '+color+' 60%,color-mix(in srgb,'+color+' 78%,black))';
    el('span','',b,text);controls.push({b,key:'hue',value});
  }
  function choices(parent,key,title,items){
    const row=el('div','option '+key,parent);el('span','',row,title);
    const group=attr(el('div','group',row),{role:'group','aria-label':title});
    for(const [value,text] of items){
      const b=button(group,'choice',text,()=>change(key,value),text);
      controls.push({b,key,value});
    }
  }
  choices(appearance,'theme','外观',[['auto','跟随 Codex'],['light','浅色'],['dark','深色']]);
  choices(appearance,'design','面板布局',[['prism','双栏'],['classic','经典']]);
  choices(appearance,'style','上下文指示器',[['vial','动态试管'],['ring','圆环']]);
  function toggle(parent,key,name) {
    const row=el('div','option',parent);el('span','',row,name);
    const b=attr(button(row,'toggle',name,()=>change(key,!prefs[key])),{role:'switch'});
    controls.push({b,key});
  }
  choices(appearance,'material','面板材质',[['plain','纯色'],['mist','雾面'],['glass','玻璃']]);
  toggle(appearance,'motion','液面动效');
  const arrangement=el('section','',options);
  if(layer||composerPage){
    choices(arrangement,'mount','窗口连接',[['native','自动适配'],['follow','独立跟随']]);
    const mode=el('p','note',arrangement);
    if(composerPage)mode.textContent='已通过本机调试连接嵌入 Codex 输入框。';
    else layer.onMount=(attached,fallback)=>{
      mode.textContent=attached?'已嵌入 Codex 窗口，随窗口一起移动。':fallback?'当前窗口可能遮住桌宠，已自动切换到独立跟随。':'移动窗口时暂时收起，松手后恢复。';
    };
  }
  choices(arrangement,'dock','显示位置',[['auto','输入框'],['line','独立一行'],['top','顶栏']]);
  toggle(arrangement,'compact','只显示上下文');toggle(arrangement,'cache','缓存命中率');
  toggle(arrangement,'speed','输出速度');toggle(arrangement,'quota','剩余额度');
  toggle(arrangement,'dashboard','主页总统计');
  const notice=el('section','',options);
  choices(notice,'threshold','变色提醒',[[75,'75%'],[80,'80%'],[85,'85%'],[90,'90%'],[0,'关']]);
  el('p','note',notice,'达到阈值时改变试管颜色，不自动压缩会话。');
  const foot=el('div','foot',options);
  button(foot,'plain muted reset','恢复默认',()=>{prefs={...defaults,studio:prefs.studio,...companions?.preserve()};changed=true;revision++;refresh(true);schedule();report()},'恢复默认');
  button(foot,'plain muted exit','退出计数器',()=>{exit=true;close(false);host.style.setProperty('visibility','hidden','important');report()},'退出计数器');
  button(foot,'plain','完成',()=>close(true),'完成');

  function update(values,quiet=false){
    if(!Object.keys(values).some(k=>prefs[k]!==values[k]))return;
    Object.assign(prefs,values);changed=true;revision++;
    if(!quiet){refresh(true);schedule()}
    report();
  }
  function change(k,v){update({[k]:v})}
  // DOM rectangles are viewport CSS pixels. A nested CSS zoom (unlike the
  // OS display scale or browser zoom) also scales CSS lengths we write back.
  // Convert once, in the coordinate space of the element being positioned.
  const zoomOf=node=>node?.currentCSSZoom||1;
  function frameOf(anchor,owner=anchor){
    const z=zoomOf(owner),v=window.visualViewport;
    let left=v?.offsetLeft||0,top=v?.offsetTop||0;
    let right=left+(v?.width||innerWidth),bottom=top+(v?.height||innerHeight);
    const pane=anchor?.closest('[data-app-shell-main-pane]');
    const b=pane?.getBoundingClientRect();
    if(b?.width>0&&b.height>0){
      left=Math.max(left,b.left);right=Math.min(right,b.right);
      top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom);
    }
    function rect(node){
      const b=node.getBoundingClientRect();
      if(z===1)return b;
      return {left:b.left/z,right:b.right/z,top:b.top/z,bottom:b.bottom/z,width:b.width/z,height:b.height/z};
    }
    return {z,rect,left:left/z,right:right/z,top:top/z,bottom:bottom/z,
      width:Math.max(0,(right-left)/z),height:Math.max(0,(bottom-top)/z)};
  }
  const panelFrame=()=>frameOf(anchor,panel);
  const companions=createCompanions?.({
    el,attr,css,button,listen,choices,toggle,update,show,schedule,defaults,catalog,stills,createMotion,createActions,frames,
    prefs:()=>prefs,stage:petOptions,sheet,testing,layer,frameOf,zoomOf,
    finish:()=>close(true),
    isDark:()=>host.hasAttribute('data-dark'),isOpen:()=>open&&(!center?.active||petPage)
  });
  const nfmt=new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
  const num=n=>Number.isFinite(n)?nfmt.format(n):'—';
  const pct=(n,d=0)=>!Number.isFinite(n)?'—':n>0 && n<.5*10**-d?'<'+(10**-d)+'%':n<100&&n>100-.5*10**-d?'>'+ (100-10**-d)+'%':Number(n.toFixed(d))+'%';
  function short(n){
    if(!Number.isFinite(n))return '—';
    let i=0;while(n>=999.5 && i<4){n/=1000;i++}
    return (i===0?num(n):String(Number(n.toFixed(n>=100?0:n>=10?1:2))))+['','K','M','B','T'][i];
  }
  const pad=n=>String(n).padStart(2,'0');
  function time(ms,day){
    if(!ms)return '—';
    const d=new Date(ms);
    return (day?pad(d.getMonth()+1)+'/'+pad(d.getDate())+' ':'')+pad(d.getHours())+':'+pad(d.getMinutes())+(day?'':':'+pad(d.getSeconds()));
  }
  function windowName(m,tiny){
    if(m===10080)return tiny?'周':'每周';
    if(m%1440===0)return m/1440+(tiny?'d':' 天');
    if(m%60===0)return m/60+(tiny?'h':' 小时');
    return m+(tiny?'m':' 分钟');
  }
  function tone(el,n){
    el.classList.toggle('metric-low',n!=null && n<=10);
    el.classList.toggle('metric-warn',n!=null && n>10 && n<=20);
  }
  function humanModel(raw,effort){
    const s=String(raw||'');
    const pretty=s.match(/^gpt-/i)?s.replace(/^gpt-/i,'GPT-').replace(/-(?=[a-z])/gi,' ').replace(/ [a-z]/g,m=>m.toUpperCase()):s;
    const mode=({persistent:'持久',minimal:'最低',low:'低',medium:'中',high:'高',xhigh:'极高',max:'最高'})[effort];
    return (pretty||'Codex')+(mode?'  ('+mode+')':'');
  }
  function kilo(value){
    if(!Number.isFinite(value))return '—';
    return value<1000?num(value):Number((value/1000).toFixed(1))+'k';
  }
  // Move only the highlight on the top edge. No full-panel repaints on
  // pointer movement, no polling or animation loop when the pointer rests.
  function lightRim(node){
    const edge=attr(el('div','glassEdge',node),{'aria-hidden':true});
    const gleam=el('span','',edge);
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    let last=-1;
    listen(node,'pointermove',ev=>{
      if(ev.pointerType==='touch'||prefs.material!=='glass'||reduce.matches||Math.abs(ev.clientX-last)<5)return;
      const box=node.getBoundingClientRect();
      if(!box.width)return;
      last=ev.clientX;
      gleam.style.transform='translate3d('+Math.round(ev.clientX-box.x-box.width*.18)+'px,0,0)';
    });
  }
  lightRim(panel);
  const overview=createOverview({shadow,panel,layer,el,attr,css,button,listen,icon,report,schedule,num,pct,short,time,windowName,humanModel,
    update,lightRim,createJournal,createWriter,createModelPlot,lines,sticker:(canvas,key)=>companions?.sticker(canvas,key),
    prefs:()=>prefs,data:()=>data,close:()=>close(true),dismiss:()=>close(false),back:()=>show('center','trend',center.resumePin),
    activating,frameOf,panelFrame,floor:()=>companions?.floor(),reposition:()=>{if(open)position()}});
  if(kit)studio=kit.boot({kit,host,shadow,panel,strip,parts,primary,refs,layer,signal:scope.signal,testing,
    meterDefaults:defaults,
    el,attr,css,button,listen,icon,update,schedule,frameOf,panelFrame,position,report,short,pct,num,time,humanModel,
    prefs:()=>prefs,data:()=>data,editor:()=>editor,anchor:()=>anchor,isHome:()=>homeView,
    route:()=>!homeView&&Date.now()>=confirmBy&&(!activeKey()||keyOf(data)===activeKey())?keyOf(data):null,
    select:(id,keep=center.pinned)=>show('center',id,keep),close:()=>close(false),pinned:()=>center.pinned,
    isOpen:()=>open,inCenter:()=>center.active});
  center=createCenter({panel,studio,options,petOptions,layer,el,attr,button,listen,icon,defaults,overview:()=>show('overview'),
    num,pct,short,time,tone,humanModel,windowName,update,prefs:()=>prefs,data:()=>data,
    select:page=>show('center',page,center.pinned),small:()=>show(false),close:()=>close(true),position,panelFrame});
  function deckMode(){
    const wide=prefs.design==='prism';
    const side=center.active||overview.expanded;
    host.dataset.design=prefs.design;
    panel.toggleAttribute('data-wide',wide&&!side);
    header.hidden=side||wide;
    stats.hidden=side||wide;deck.hidden=side||!wide;
    if(side){panel.setAttribute('aria-labelledby',overview.expanded?'ll-overview-title':'ll-center-title');panel.removeAttribute('aria-label');return}
    if(wide) {panel.removeAttribute('aria-labelledby');panel.setAttribute('aria-label','上下文窗口')}
    else {panel.setAttribute('aria-labelledby','ll-title');panel.removeAttribute('aria-label')}
  }
  function renderDeck(c,u,r,q) {
    deckMode();
    const latest=data.request||{},ttft=data.completed_turn||{};
    const rate=Number.isFinite(r.estimated_tokens_per_second)?r.estimated_tokens_per_second.toFixed(1):'—';
    const p=pct(c.percent);
    set('vialPct',p);set('ctxMain',p);set('radialValue',p);set('gaugeRate',rate==='—'?rate:rate+' tok/s');
    set('visualName',prefs.style==='vial'?'实体试管':'用量圆环');
    stage.toggleAttribute('data-round',prefs.style==='ring');
    for(let i=1;i<=3;i++)set('tick'+i,c.window?kilo(c.window*i/4):'—');
    set('ctxLeft',Number.isFinite(c.percent)?'已用 · '+pct(Math.max(0,100-c.percent))+' 剩余':'等待记录');
    set('ctxUsed',kilo(c.used)+' / '+kilo(c.window));
    refs.ctxUsed.title=num(c.used)+' / '+num(c.window)+' tokens';
    set('modelName',humanModel(data.model,data.reasoning_effort));refs.modelName.title=data.model||'尚无模型记录';
    const valid=c.window>0 && c.used>=0 && latest.input!=null && latest.cached_input!=null && latest.output!=null && latest.input>=latest.cached_input && latest.input+latest.output===c.used;
    const amounts=valid?[latest.input-latest.cached_input,latest.cached_input,latest.output]:[c.used||0,0,0];
    let from=0;
    segments.forEach(({part,key},i)=>{
      const amount=amounts[i],x=c.window?100*from/c.window:0;
      const width=Math.max(0,Math.min(100-x,c.window?100*amount/c.window:0));
      part.style.left=x+'%';part.style.width=width+'%';
      part.hidden=width<=0;key.hidden=!valid;
      key.title=num(amount)+' tokens';part.title=(valid?['新输入','缓存输入','输出'][i]:'已用')+' '+num(amount);
      from+=amount;
    });
    marker.hidden=!prefs.threshold;marker.style.left=prefs.threshold+'%';
    marker.title='变色提醒 '+prefs.threshold+'%';
    set('exactLeft',c.remaining!=null?'剩 '+num(c.remaining):data.status||'暂无记录');
    refs.exactLeft.title='剩余可用上下文，不是账户额度';
    set('instant',rate);refs.instant.parentNode.parentNode.title=refs.duration.textContent;
    const first=ttft.time_to_first_token_ms;
    set('first',Number.isFinite(first)?(first/1000).toFixed(2):'—');
    refs.first.parentNode.parentNode.title=ttft.recorded_at_ms?'上轮首个 Token 延迟，记录于 '+time(ttft.recorded_at_ms,true):'本地暂无已完成轮次的首个 Token 计时';
    set('recentHit',pct(latest.cache_hit_percent,1));
    set('aggregateHit',u.cache_hit_percent==null?'':'累计 '+pct(u.cache_hit_percent,1));
    set('timestamp',data.updated_ms?'更新于 '+time(data.updated_ms,false):'等待本地记录');
    refs.timestamp.title='额度记录 '+time(q.last_record_ms,true)+(data.thread_suffix?'  ·  会话尾号 '+data.thread_suffix:'');
    const remaining=[];
    for(const i of [1,2]){
      const limit=(i===1?q.primary:q.secondary)||{},n=limit.remaining_percent,m=limit.window_minutes||(i===1?300:10080);
      if(Number.isFinite(n))remaining.push(n);
      set('qlabel'+i,windowName(m,false));
      set('qleft'+i,pct(n,1));
      const reset=limit.expired?'待更新':limit.resets_at?time(limit.resets_at*1000,true)+' 重置':'暂无记录';
      set('qreset'+i,reset);refs['qreset'+i].title='按本会话最近一次记录，'+reset;
      refs['qbar'+i].style.width=(n||0)+'%';
      for(const k of ['qleft','qbar'])tone(refs[k+i],n);
    }
    const least=remaining.length?Math.min(...remaining):null;
    set('health',least==null?'待更新':least<=0?'已用完':least<=10?'偏低':least<=25?'留意':'充裕');
    tone(refs.health,least);
    refs.health.title='基于本会话最新记录，取各时段的较低剩余比例';
    for(const idx of [1,2]){
      const values=idx===1?u:latest;
      const val={all:idx===1?u.total:c.used,in:values.input,hit:values.cached_input,out:values.output,reason:values.reasoning_output};
      for(const [key,n] of Object.entries(val)){
        set('p'+idx+key,num(n));
        refs['p'+idx+key].title=num(n)+' tokens';
      }
    }
    if(prefs.design==='prism') {
      set('cache',pct(latest.cache_hit_percent??u.cache_hit_percent,1));
      set('speed',rate==='—'?rate:rate+' tok/s');
      parts.cache.title='本次请求的缓存命中率，累计 '+pct(u.cache_hit_percent,1);
    } else parts.cache.title='累计缓存命中率';
  }
  function theme() {
    const root=document.documentElement,native=root.dataset.theme,skin=root.dataset.mlSkin;
    const system=skin?['obsidian','charcoal'].includes(skin):native==='dark'||native!=='light'&&
      (root.classList.contains('dark')||!root.classList.contains('light')&&getComputedStyle(document.body).colorScheme==='dark');
    const dark=prefs.theme==='auto'?system:prefs.theme==='dark';
    const current=prefs.hue+dark+prefs.motion+prefs.material+'|'+(skin||'');
    if(lastPalette===current)return;
    lastPalette=current;
    for(const target of overview.homeHost?[host,overview.homeHost]:[host]){
      if(skin)target.dataset.mlPalette=skin;else target.removeAttribute('data-ml-palette');
      target.dataset.theme=prefs.hue;target.toggleAttribute('data-dark',dark);target.toggleAttribute('data-still',!prefs.motion);
      if(prefs.material==='plain')target.removeAttribute('data-frost');
      else target.dataset.frost=prefs.material;
    }
    companions?.theme(dark);
  }
  function refresh(force=false) {
    theme();
    const stamp=JSON.stringify(data);
    if(!force && stamp===lastPayload)return;lastPayload=stamp;measured='';
    for(const [v,r] of gauges){v.hidden=prefs.style!=='vial';r.hidden=!v.hidden}
    for(const {b,key,value} of controls) {
      if(value===undefined)b.setAttribute('aria-checked',String(!!prefs[key]));
      else b.setAttribute('aria-pressed',String(prefs[key]===value));
      b.disabled=(key==='motion'&&prefs.style!=='vial')||(['quota','speed','cache'].includes(key)&&prefs.compact)||
        (['petSnow','petSocial','petUnsteady'].includes(key)&&(!prefs.petEffects||matchMedia('(prefers-reduced-motion: reduce)').matches))||
        (['petSocial','petUnsteady'].includes(key)&&prefs.petIdle==='quiet')||
        (key==='petSocial'&&!prefs.petFaces)||(key==='petUnsteady'&&prefs.petDrop==='instant');
    }
    const c=data.context||{},u=data.cumulative||{},r=data.recent||{},q=data.limits||{};
    const percent=pct(c.percent);
    host.style.setProperty('--amount',Math.max(0,Math.min(100,c.percent||0))+'%');
    host.toggleAttribute('data-empty',!(c.percent>0));
    host.dataset.level=prefs.threshold && c.percent>=prefs.threshold?(c.percent>=95?'high':'warn'):'ok';
    strip.toggleAttribute('data-alert',host.dataset.level!=='ok');
    const rate=Number.isFinite(r.estimated_tokens_per_second)?r.estimated_tokens_per_second.toFixed(1):'—';
    set('percent',percent);set('pct',percent);set('total',short(u.total));set('cache',pct(u.cache_hit_percent,1));
    set('speed',rate==='—'?rate:rate+' t/s');set('stamp',data.updated_ms?time(data.updated_ms,false):'');
    refs.stamp.title=data.updated_ms?'记录时间 '+time(data.updated_ms,true)+'  ·  会话尾号 '+data.thread_suffix:'尚无用量记录';
    set('fraction',num(c.used)+' / '+num(c.window));
    set('remaining',c.remaining!=null?'剩余约 '+num(c.remaining)+' tokens':data.updated_ms?'暂未记录上下文容量':data.status||'等待本地会话记录');
    set('rate',rate==='—'?rate:rate+' tokens/s');
    set('duration',r.milliseconds?num(r.output_tokens)+' 个输出 Token  ·  '+(r.milliseconds/1000).toFixed(2)+' 秒  ·  '+(r.includes_reasoning?'含推理':'不含推理')+'  ·  估算':'等待有计时信息的输出记录');
    set('sum',num(u.total));set('input',num(u.input));set('hit',pct(u.cache_hit_percent,1));set('cached',num(u.cached_input));set('output',num(u.output));set('reason',num(u.reasoning_output));
    set('quotaTime',q.last_record_ms?'按本会话最近一次记录':'本会话暂无额度记录');
    refs.quotaTime.title='记录时间  '+time(q.last_record_ms,true);
    for(const i of [1,2]){
      const limit=(i===1?q.primary:q.secondary)||{},n=limit.remaining_percent,m=limit.window_minutes||(i===1?300:10080);
      set('s'+i,windowName(m,true));set('name'+i,windowName(m,false));
      set('q'+i,pct(n,1));set('limit'+i,pct(n,1));
      set('time'+i,limit.expired?'到期，等待更新':limit.resets_at?time(limit.resets_at*1000,true)+' 重置':'暂无记录');
      refs['track'+i].style.width=(n||0)+'%';
      for(const k of ['q','limit','track'])tone(refs[k+i],n);
    }
    set('dockLabel',prefs.dock==='top'?'嵌入输入框':'移到会话顶栏');
    renderDeck(c,u,r,q);
    studio?.refresh();
    fluid.sync();
    if(center.active)center.render();
    companions?.refresh(data);
    strip.title='上下文 '+percent+'  ·  累计 '+num(u.total)+' tokens\n单击查看明细，右键打开设置';
    strip.setAttribute('aria-label','当前会话上下文 '+percent+'，单击查看用量详情');
    schedule();
  }
  function position(){
    if(!open||!panel.isConnected)return;
    const frame=panelFrame(),{z,left,top,right,bottom,width:W,height:H}=frame;
    const gap=W<480?5:10;
    panel.style.maxWidth=Math.max(0,Math.floor(W-2*gap))+'px';
    if(overview.expanded)return overview.position(frame);
    if(center.active)return center.position(anchor,strip,frame);
    const b=strip.getBoundingClientRect();
    const above=b.top/z-top-14,below=bottom-b.bottom/z-14,up=above>=below;
    panel.style.maxHeight=Math.max(0,Math.min(H-2*gap,Math.max(110,Math.max(above,below)-3)))+'px';
    // The opening transform scales the painted box for 200 ms. Anchor to
    // the layout box so a later usage sample cannot correct that scale.
    const width=panel.offsetWidth,height=panel.offsetHeight;
    const x=Math.max(left+gap,Math.min(right-width-gap,(b.left+b.width/2)/z-width/2));
    const y=Math.max(top+gap,Math.min(bottom-height-gap,up?b.top/z-height-7:b.bottom/z+7));
    panel.style.left=Math.round(x)+'px';panel.style.top=Math.round(y)+'px';
    panel.style.transformOrigin=up?'center bottom':'center top';
  }
  function show(config=false,page='trend',pinned=false,fromCenter=center.active){
    if(!host.isConnected||exit)return;
    if(!open)lastInput=document.activeElement===host?strip:document.activeElement;
    // Switching an already visible surface should not replay its entrance zoom.
    panel.toggleAttribute('data-switching-view',open);
    // All entry points resolve to a single page. No miniature settings stack.
    if(config===true||config==='pets'){
      page=config===true?'settings':'pets';
      pinned=center.pinned;config='center';
    }
    const side=config==='center';
    if(side&&studio&&!studio.allowed(page))page='settings';
    overview.mode(config==='overview',fromCenter);
    if(side)center.show(page,pinned);else center.hide(config==='overview'&&fromCenter);
    open=true;settings=side&&(page==='pets'||page==='settings');
    petPage=side&&page==='pets'&&!!companions;
    deckMode();
    companions?.panel(!side||petPage,petPage);
    strip.setAttribute('aria-expanded','true');
    if(!panel.matches(':popover-open'))panel.showPopover();
    panel.scrollTop=0;position();
    if(side)center.focus();else panel.focus({preventScroll:true});
    report();
  }
  function close(restore){
    if(!open)return overview.endDay(restore);
    open=false;
    fluid.clear();
    companions?.panel(false,false);
    if(panel.matches(':popover-open'))panel.hidePopover();
    overview.mode(false,false);
    center.hide();
    strip.setAttribute('aria-expanded','false');
    if(restore) (lastInput?.isConnected && lastInput!==document.body?lastInput:strip).focus({preventScroll:true});
    lastInput=null;report();schedule();
  }
  listen(strip,'contextmenu',e=>{e.preventDefault();e.stopPropagation();show(true)});
  for(const event of ['pointerdown','mousedown','click','dblclick','contextmenu'])listen(shadow,event,e=>e.stopPropagation());
  listen(document,'pointerdown',e=>{
    if(studio?.stageOpen())return;
    if(open&&!center.pinned&&!e.composedPath().includes(host))close(false);
    else if(overview.reading&&!e.composedPath().includes(overview.homeHost||host))overview.endDay();
  },true);
  listen(document,'keydown',e=>{
    if(e.isComposing||e.keyCode===229||e.defaultPrevented)return;
    if(!exit&&host.isConnected&&studio?.key(e)){e.preventDefault();e.stopImmediatePropagation();return}
    if(!layer&&!exit&&host.isConnected&&e.altKey&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&
        (e.code==='KeyP'||e.key?.toLowerCase()==='p')){
      e.preventDefault();e.stopImmediatePropagation();
      if(!e.repeat){if(center.active)close(!center.pinned||e.composedPath().includes(host));else show('center')}
      return;
    }
    if(center.pinned&&!e.composedPath().includes(host))return;
    if(e.key==='Escape'&&(open||overview.reading||e.composedPath().includes(host)||e.composedPath().includes(overview.homeHost))){
      if(overview.escape(e)){e.preventDefault();e.stopImmediatePropagation();return}
      if(open){e.preventDefault();e.stopImmediatePropagation();close(true)}
    }
  },true);
  listen(shadow,'keydown',e=>e.stopPropagation());
  // Focus can move to a screenshot tool, the desktop, or a native Codex
  // control. Only a deliberate dismissal in the page should close the card.
  listen(document,'visibilitychange',()=>{host.toggleAttribute('data-paused',document.hidden);if(!document.hidden)schedule()});
  listen(window,'resize',schedule);
  if(window.visualViewport)for(const event of ['resize','scroll'])listen(window.visualViewport,event,schedule);
  if(document.fonts)listen(document.fonts,'loadingdone',()=>{measured='';schedule()});
  const watch=new ResizeObserver(schedule);
  let watchedPane=null;
  const controlsWatch=new Set();
  const changes=new MutationObserver(records=>{
    if(records.some(r=>r.target!==host&&r.target!==overview.homeHost))schedule();
  });
  // Keep only display snapshots. A sidebar marker can choose a previously
  // received snapshot, never a path or thread for the native reader to open.
  const recent=new Map();
  const rowSelector='[data-app-action-sidebar-thread-row]';
  const activeSelector=rowSelector+'[data-app-action-sidebar-thread-active="true"]';
  const emptyHome={selection:'none',thread_suffix:'',status:'请在 Codex 打开本地会话'};
  let nav=null,expected=null,homeView=false,confirmBy=0;
  const keyOf=d=>d?.selection==='current'&&d.thread_suffix&&Number.isInteger(d.routeTag)?d.thread_suffix+'/'+d.routeTag:null;
  function activeKey(){
    const row=nav?.querySelector(activeSelector);
    const id=row?.getAttribute('data-app-action-sidebar-thread-id')?.match(/^local:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i)?.[1]?.toLowerCase();
    if(!id)return null;
    // Same discriminator as Stats.RouteTag(). Never export the sidebar ID.
    let tag=2166136261;
    for(let i=0;i<id.length;i++)tag=Math.imul(tag^id.charCodeAt(i),16777619)>>>0;
    return id.slice(-8)+'/'+tag;
  }
  function remember(d){
    const k=keyOf(d);
    if(!k)return;
    recent.delete(k);
    if(d.updated_ms||d.context?.used!=null)recent.set(k,d);
    if(recent.size>12)recent.delete(recent.keys().next().value);
  }
  function resume(k){
    const saved=recent.get(k);
    if(!saved)return {selection:'current',status:'正在读取本地会话用量'};
    remember(saved);
    const limits={...saved.limits};
    for(const name of ['primary','secondary']){
      const q=limits[name];
      if(q?.resets_at&&q.resets_at*1000<=Date.now())limits[name]={...q,remaining_percent:null,expired:true};
    }
    return {...saved,limits};
  }
  function watchSidebar(node){
    if(nav===node)return;
    selection.disconnect();nav=node;
    if(nav)selection.observe(nav,{subtree:true,childList:true,attributes:true,attributeFilter:[
      'data-app-action-sidebar-thread-active','data-app-action-sidebar-thread-id']});
  }
  function activating(action){
    // A new sidebar can replace the one that we observed at startup.
    // Wait for actual selection before changing the displayed counters.
    if(action.closest('nav'))watchSidebar(action.closest('nav'));
    confirmBy=Date.now()+750;
    report();schedule();
  }
  function syncRoute(body){
    if(layer||!body?.isConnected)return;
    if(!nav?.isConnected)watchSidebar(document.querySelector('nav '+activeSelector)?.closest('nav')||
        document.querySelector('nav '+rowSelector)?.closest('nav'));
    const home=overview.homeSurface(body);
    const target=home?null:activeKey();
    if(homeView===home&&expected===target)return;
    const entering=home&&!homeView;
    homeView=home;expected=target;
    if(!target&&!home)confirmBy=Date.now()+750;
    report();
    if(entering&&keyOf(data)){
      data=emptyHome;confirmBy=Date.now()+1500;
    }else if(target&&target!==keyOf(data)){
      data=resume(target);confirmBy=Date.now()+1500;
    }else return;
    refresh();
  }
  const selection=new MutationObserver(records=>{
    if(records.some(r=>r.type==='attributes'||[...r.addedNodes,...r.removedNodes].some(n=>
      n.nodeType===1&&(n.matches(rowSelector)||n.querySelector(activeSelector))))){
      syncRoute(anchor);schedule();
    }
  });
  function accept(value){
    const next=unpack(value),k=keyOf(next);
    if(!layer){
      remember(next);
      syncRoute(anchor);
      // Delayed commits (including A -> B -> C) must not paint a different
      // local conversation over the active row. An unmarked view falls
      // back to the verified native selection.
      if(k&&(homeView&&next.updated_ms||expected&&expected!==k))return false;
      if(expected&&!k&&Date.now()<confirmBy)return false;
      confirmBy=0;
    }
    data=next;return true;
  }
  if(!layer)remember(data);
  // There can be a gap between removing one React composer and mounting
  // its successor. Observe insertions only during that gap, not message edits.
  const mounting=new MutationObserver(records=>{
    if(records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&
        (n.matches('[data-codex-composer]')||n.querySelector('[data-codex-composer]')))))schedule();
  });
  const colors=new MutationObserver(()=>theme());
  colors.observe(document.documentElement,{attributes:true,attributeFilter:['class','style','data-theme','data-ml-skin']});
  function schedule(){
    if(!scheduled&&!disposed&&!exit)scheduled=requestAnimationFrame(()=>{scheduled=0;layout()});
  }
  function measure(width) {
    parts.total.hidden=prefs.compact;parts.cache.hidden=prefs.compact||!prefs.cache;
    parts.speed.hidden=prefs.compact||!prefs.speed;parts.limits.hidden=prefs.compact||!prefs.quota;
    parts.totalLabel.hidden=parts.cacheLabel.hidden=parts.limitsLabel.hidden=false;
    const prism=prefs.design==='prism';
    refs.s2.hidden=refs.q2.hidden=prism&&width<420;
    if(prism){
      parts.limitsLabel.hidden=true;
      parts.totalLabel.hidden=true;
      parts.total.hidden=prefs.compact||width<413;
      gauges[0][0].hidden=true;gauges[0][1].hidden=false;
    }
    strip.toggleAttribute('data-tight',width<400);
    strip.querySelector('.chevron').style.removeProperty('display');
    for(const k of (prism?['total','cache','speed','limits']:['limitsLabel','totalLabel','cache','speed','limits','total'])){
      if(strip.scrollWidth<=strip.clientWidth+1)break;
      parts[k].hidden=true;
    }
    if(strip.scrollWidth>strip.clientWidth+1)strip.querySelector('.chevron').style.display='none';
    else strip.querySelector('.chevron').style.removeProperty('display');
  }
  function connect(parent,before,kind,width,height=26,font=0){
    if(!parent || width<86)return detach();
    const moved=host.parentNode!==parent || host.dataset.placement!==kind;
    const top=kind==='top',own=kind==='line';
    const rounded=Math.floor(width);
    const shape=[kind,rounded,height,font].join('/');
    if(moved||minimum!==shape) {
      minimum=shape;
      css(host,{'position':top?'fixed':'relative','top':top?'5px':'auto','left':top?'50%':'auto','transform':top?'translateX(-50%)':'none',
        'z-index':top?'295':'1','width':rounded+'px','height':height+'px','flex':'0 0 '+(own?height:rounded)+'px',
        'max-width':top?'60vw':'100%','margin':own?'0 auto 7px':'0','align-self':'center'});
      host.style.setProperty('--strip-height',height+'px');
      if(font)host.style.setProperty('--strip-font',font+'px');
      else host.style.removeProperty('--strip-font');
      host.dataset.placement=kind;
      if(host.parentNode!==parent) {
        // Reflowing from inline to a separate row must not restart the
        // active tab, chart, drawer, or a journal opened from that drawer.
        const focused=shadow.activeElement,scroll=panel.scrollTop;
        if(host.isConnected&&parent.moveBefore)parent.moveBefore(host,before);
        else parent.insertBefore(host,before);
        if(open&&!panel.matches(':popover-open'))panel.showPopover();
        if(open)panel.scrollTop=scroll;
        if(focused&&shadow.activeElement!==focused)focused.focus({preventScroll:true});
      }
    }
    if(host.style.visibility==='hidden'&&!exit)host.style.removeProperty('visibility');
    if(measured!==shape){measure(rounded);measured=shape}
    companions?.layout(editor,anchor);
    overview.layout(anchor,open);
    if(open)position();
  }
  function detach(){
    studio?.detach();close(false);overview.detach();companions?.detach();if(host.parentNode)host.remove();minimum=0;
  }
  function layout(){
    if(disposed || exit || !document.body)return;
    if(layer){
      const box=layer.fit(prefs);
      if(!box)return detach();
      anchor=editor=layer.rim;
      if(host.parentNode!==document.body)document.body.append(host);
      css(host,{'position':'fixed','top':box.y+'px','left':box.x+'px','width':box.width+'px','height':'26px',
        'transform':'none','display':'block','z-index':'3'});
      host.dataset.placement=box.kind;
      host.toggleAttribute('data-layer',true);
      const stamp='native/'+box.kind+'/'+box.width;
      if(measured!==stamp){measure(box.width);measured=stamp}
      companions?.layout(editor,anchor);
      overview.layout(anchor,open);
      if(open)position();
      return;
    }
    const candidates=[...document.querySelectorAll('[data-codex-composer][contenteditable="true"]')].filter(e=>e.clientWidth>120 && e.getBoundingClientRect().bottom>0);
    const main=candidates.find(e=>e===document.activeElement)||candidates.sort((a,b)=>b.getBoundingClientRect().bottom-a.getBoundingClientRect().bottom)[0];
    const rows=main?.closest('[data-composer-rows]'),body=rows?.closest('[data-composer-body]');
    if(!body || rows.parentNode!==body || body.getBoundingClientRect().width<140){
      editor=null;anchor=null;currentRow=null;watch.disconnect();controlsWatch.clear();changes.disconnect();
      mounting.observe(document.body,{childList:true,subtree:true});
      if(body)watch.observe(body);
      return detach();
    }
    mounting.disconnect();syncRoute(body);
    const lead=rows.querySelector('[data-composer-leading-controls]'),trail=rows.querySelector('[data-composer-trailing-controls]');
    const row=lead?.parentNode;
    const pane=body.closest('[data-app-shell-main-pane]');
    if(main!==editor || anchor!==body || row!==currentRow || pane!==watchedPane){
      if(main!==editor&&lastPayload&&!expected&&!homeView){confirmBy=Date.now()+750;report()}
      watch.disconnect();controlsWatch.clear();changes.disconnect();editor=main;anchor=body;currentRow=row;
      watch.observe(body);watch.observe(rows);
      watchedPane=pane;
      if(pane)watch.observe(pane);
      if(row)watch.observe(row);
      changes.observe(rows,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-expanded','data-state','data-composer-rows','hidden']});
      if(row)changes.observe(row,{attributes:true,attributeFilter:['class','style','hidden']});
    }
    studio?.layout();
    const control='button,[role=button],select,[role=combobox]';
    const buttons=new Set(rows.querySelectorAll(control));
    for(const node of controlsWatch)if(!buttons.has(node)){watch.unobserve(node);controlsWatch.delete(node)}
    for(const node of buttons)if(!controlsWatch.has(node)){watch.observe(node);controlsWatch.add(node)}
    const frame=frameOf(body),rowWidth=Math.min(frame.rect(rows).width,frame.width);
    if(prefs.dock==='top'&&innerWidth>630){
      return connect(document.body,null,'top',prefs.compact?100:Math.max(95,Math.min(innerWidth-675,506)));
    }
    const rowStyle=row&&getComputedStyle(row);
    if(prefs.dock==='auto' && row && row===trail?.parentNode && rowStyle.display==='flex' && !row.contains(main)){
      const local=frameOf(row),rect=local.rect(row);
      const visible=group=>[...group.querySelectorAll(control)].filter(node=>node.getClientRects().length&&node.offsetWidth&&node.offsetHeight);
      const left=visible(lead),right=visible(trail);
      const edges=()=>({
        l:Math.max(local.left,...left.map(e=>local.rect(e).right)),
        r:Math.min(local.right,...right.map(e=>local.rect(e).left))
      });
      if(left.length&&right.length&&rect.height>=22&&rect.height<=56){
        const {l,r}=edges(),gap=parseFloat(rowStyle.columnGap)||0;
        const over=Math.max(0,...right.map(e=>local.rect(e).right-rect.right));
        const available=Math.floor(r-l-over-Math.max(14,2*gap+4));
        const neighbor=right[0],controlHeight=Math.min(rect.height,local.rect(neighbor).height);
        const height=Math.min(34,Math.max(21,Math.round(controlHeight-2)));
        const fontSize=parseFloat(getComputedStyle(neighbor).fontSize);
        const font=fontSize>13&&height>=26?Math.min(15.5,fontSize-.5):0;
        if(available>=(prefs.compact?100:108)){
          connect(row,trail,'inline',prefs.compact?100:Math.min(available,Math.round(510*(font||12.5)/12.5)),height,font);
          const m=local.rect(host),after=edges(),bar=local.rect(row);
          if(m.left>=after.l+2&&m.right<=after.r-2&&m.top>=bar.top-1&&m.bottom<=bar.bottom+1&&
              m.width>=86&&row.scrollWidth<=row.clientWidth+1)return;
        }
      }
    }
    connect(body,rows,'line',prefs.compact?100:Math.min(510,rowWidth-24));
  }
  const watchdog=setInterval(()=>{
    if(!layer&&Date.now()-lastUpdate>16000)dispose();
    else if(!document.hidden&&(!host.isConnected||!editor?.isConnected))schedule();
  },2500);
  function dispose(){
    if(disposed)return;disposed=true;
    clearInterval(watchdog);scope.abort();watch.disconnect();changes.disconnect();colors.disconnect();
    mounting.disconnect();selection.disconnect();recent.clear();
    if(scheduled)cancelAnimationFrame(scheduled);
    detach();studio?.dispose();overview.dispose();companions?.dispose();delete globalThis[key];
  }
  function status(){
    return {active:host.isConnected && Boolean(host.offsetWidth),focused:document.hasFocus(),placement:host.dataset.placement||'none',open:open||overview.reading||!!studio?.stageOpen(),
      switching:Date.now()<confirmBy,overview:overview.request(),preload:overview.preload(),journal:overview.journalRequest(),center:center.active?center.page:null,assistant:studio?.request()?.id||0,settings:settings&&open,petPage:petPage&&open,companions:companions?.status(),exit,changed,revision,prefs:changed?prefs:null,available:!!document.querySelector('[data-codex-composer]')};
  }
  function tick(payload,request,saved,totals,entry,assistant){
    lastUpdate=Date.now();
    if(saved===revision)changed=false;
    if(exit)return status();
    if(payload){if(accept(payload))overview.checkRoute();else payload=null}
    if(!host.isConnected||!editor?.isConnected)layout();
    else if(!open&&(payload||overview.request()))schedule();
    if(payload)refresh();
    if(assistant)studio?.receive(assistant);
    if(totals)overview.receive(totals);
    if(entry||payload)overview.receiveJournal(entry);
    companions?.check();
    if(request==='show')show(false);
    if(request==='center')show('center');
    if(request==='settings')show(true);
    if(request==='pets')show('pets');
    if(request==='close'){studio?.dismissStage();close(false)}
    return status();
  }
  function pictures(batch){
    lastUpdate=Date.now();
    companions?.supply(batch);
    return status();
  }
  // Coalesce each gesture. The isolated composer binding takes only an
  // empty wake-up pulse. The worker still reads its own verified selection.
  function report(){
    if(queued||disposed)return;
    queued=true;
    queueMicrotask(()=>{
      queued=false;
      if(disposed)return;
      if(layer)layer.report({open:open||overview.reading||!!studio?.stageOpen(),exit,overview:overview.request(),preload:overview.preload(),journal:overview.journalRequest(),revision,prefs:changed?prefs:null});
      else if(typeof globalThis.__longlongMeterWake2==='function'){
        try{globalThis.__longlongMeterWake2('')}catch{ /* connection was closed */ }
      }
    });
  }
  globalThis[key]={tick,dispose,status,pictures,assistant:()=>studio?.request()||null};
  if(layer)layer.bind(tick,pictures,schedule,scope.signal,(native,fallback)=>layer.onMount(native,fallback));
  refresh(true);layout();
  return status();
})
