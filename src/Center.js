// The drawer reuses the meter dialog, controls and message channel. Nothing is
// persisted here except the user's chosen width through the existing preferences.
(function createCenter(api){
  'use strict';
  const {panel,options,petOptions,layer,el,attr,button,listen,icon,defaults,prefs,
    num,pct,short,time,tone,humanModel,windowName,update,data,select,small,close,position}=api;
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const valid=n=>Number.isFinite(n)&&n>=0;
  function put(node,value){if(node.textContent!==value)node.textContent=value}
  function action(parent,cls,label,name,fn){
    const node=button(parent,cls,label,fn);icon(node,name);return node;
  }
  const shell=el('div','centerShell',panel);
  shell.hidden=true;
  const grip=attr(el('div','centerGrip',shell),{tabindex:0,role:'separator','aria-orientation':'vertical',
    'aria-valuemin':380,'aria-valuemax':560,'aria-label':'调整控制中心宽度',title:'拖动调整宽度，双击恢复默认宽度'});
  const header=el('div','centerHeader',shell);
  icon(el('span','centerMark',header),'pulse');
  attr(el('h2','',header,'控制中心'),{id:'ll-center-title'});
  el('span','centerName',header,'Miku-Long');
  const spacer=el('span','spacer',header);
  const pin=action(header,'icon centerPin','固定控制中心','pin',()=>setPinned(!pinned));
  pin.hidden=!!layer;
  const back=action(header,'icon centerSmall','回到小弹窗','sidebar',small);
  el('span','',back,'小窗');
  action(header,'icon centerClose','收起控制中心 (Esc)','close',close);
  const nav=attr(el('div','centerNav',shell),{role:'tablist','aria-label':'控制中心页面'});
  const body=el('div','centerScroll',shell);
  const usage=el('div','centerUsage',body),quota=el('div','centerQuota',body);
  let active=false,page='trend',pinned=false,drag=null,timer=0;
  // One flat set of peer pages. The workbench supplies content, not a
  // second navigation stack. A tab switch never opens an additional dialog.
  const pages=[
    ['trend','用量','trend',usage],['quota','额度','quota',quota],
    ...(api.studio?[['look','外观','palette'],['work','工作区','sidebar'],['wall','壁纸','image']]:[]),
    ['pets','桌宠','pets',petOptions],...(api.studio?[['ai','助手','wand']]:[]),['settings','设置','cog',options]
  ];
  const scrolls=new Map();
  let resumePin=false;
  body.append(petOptions,options);
  petOptions.hidden=options.hidden=true;
  const tabs=pages.map(([id,title,shape,pane],index)=>{
    const tab=action(nav,'centerTab',title,shape,()=>{
      if(id!==page||api.studio?.searching())select(id);
    });
    attr(tab,{id:'ll-tab-'+id,role:'tab','data-page':id,'aria-controls':pane?'ll-page-'+id:'ml-'+id});
    el('span','',tab,title);
    listen(tab,'keydown',e=>{
      if(e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return;
      const enabled=tabs.filter(b=>!b.hidden),idx=enabled.indexOf(tab),n=enabled.length;
      const next=({ArrowLeft:(idx+n-1)%n,ArrowRight:(idx+1)%n,Home:0,End:n-1})[e.key];
      if(Number.isInteger(next)){e.preventDefault();if(next!==idx)select(enabled[next].dataset.page)}
    });
    return tab;
  });
  function setPinned(value){
    pinned=!!value&&!layer;
    const title=pinned?'取消固定，点外面收起':'固定控制中心，打字时保持打开';
    attr(pin,{'aria-pressed':pinned,'aria-label':title,title});
  }
  api.studio?.mount({shell,body,nav,usage,quota,header,spacer,tabs,pages,options,petOptions});
  function focus(){tabs[pages.findIndex(p=>p[0]===page)]?.focus({preventScroll:true})}
  function show(id,keep){
    if(!active){
      panel.setAttribute('data-center','');
      shell.hidden=false;active=true;
    }else scrolls.set(page,api.studio?.priorPosition()??body.scrollTop);
    if(!pages.some(([key])=>key===id))id='trend';
    page=id;
    api.studio?.visible(id);
    setPinned(keep);
    pages.forEach(([key,,,pane],i)=>{
      const selected=key===page;
      attr(tabs[i],{'aria-selected':selected,tabindex:selected?0:-1});
      if(!pane)return;
      attr(pane,{id:'ll-page-'+key,role:'tabpanel','aria-labelledby':'ll-tab-'+key});
      pane.hidden=!selected;
    });
    clearInterval(timer);
    render();
    if(id==='quota')timer=setInterval(renderQuota,1000);
    body.scrollTop=scrolls.get(id)||0;
  }
  function hide(report=false){
    resumePin=!!report&&pinned;
    if(report&&active)scrolls.set(page,api.studio?.priorPosition()??body.scrollTop);
    else scrolls.clear();
    if(!active)return;
    clearInterval(timer);drag=null;active=false;api.studio?.visible('');setPinned(false);
    panel.removeAttribute('data-center');
    panel.removeAttribute('data-resizing');
    for(const key of ['height','max-height','width','transform-origin'])panel.style.removeProperty(key);
    shell.hidden=true;
  }

  // Keep the title bar and editor usable. A small window can scroll the body
  // independently. Never store the temporary width caused by zooming.
  function place(anchor,strip,frame){
    const {z,width:W,height:H}=frame,edge=W<480?5:10;
    const b=(anchor.closest('[data-composer-surface-variant]')||anchor).getBoundingClientRect();
    const width=Math.max(0,Math.min(Math.floor(W-2*edge),drag?.width??prefs().centerWidth));
    const x=frame.right-edge-width;
    const meter=strip.getBoundingClientRect();
    const top=Math.max(frame.top+edge,layer?edge:Math.min(44,Math.floor(H*.09)));
    let end=frame.bottom-edge;
    if(b.right/z>x&&b.top/z>top+105)end=Math.min(end,b.top/z-9);
    if(meter.right/z>x&&meter.top/z>top+105)end=Math.min(end,meter.top/z-9);
    if(b.right/z>x&&b.top/z<=top+105&&meter.top/z<=top+105)end=Math.max(top+95,frame.bottom-58);
    Object.assign(panel.style,{top:top+'px',left:x+'px',width:width+'px',
      height:Math.max(0,end-top)+'px',maxHeight:Math.max(0,frame.bottom-top-edge)+'px',transformOrigin:'right top'});
    grip.hidden=W-2*edge<=380;
    attr(grip,{'aria-valuenow':Math.round(width),'aria-valuemax':Math.min(560,Math.floor(W-2*edge))});
  }
  function maxWidth(){
    const {width}=api.panelFrame();
    return Math.min(560,Math.floor(width-(width<480?10:20)));
  }
  function commit(width){
    drag=null;panel.removeAttribute('data-resizing');
    update({centerWidth:clamp(Math.round(width),380,560)},true);
    position();
  }
  listen(grip,'pointerdown',e=>{
    if(e.button!==0||drag)return;
    e.preventDefault();
    const width=panel.offsetWidth;
    drag={id:e.pointerId,x:e.clientX,base:width,width,z:api.panelFrame().z};
    grip.setPointerCapture(e.pointerId);panel.setAttribute('data-resizing','');
  });
  listen(grip,'pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    drag.width=clamp(Math.round(drag.base+(drag.x-e.clientX)/drag.z),380,maxWidth());
    position();
  });
  listen(grip,'pointerup',e=>{if(drag?.id===e.pointerId)commit(drag.width)});
  listen(grip,'lostpointercapture',e=>{
    if(drag?.id!==e.pointerId)return;
    drag=null;panel.removeAttribute('data-resizing');position();
  });
  listen(grip,'dblclick',()=>commit(defaults.centerWidth));
  listen(grip,'keydown',e=>{
    const hand=panel.offsetWidth;
    const n=({Home:380,End:maxWidth(),ArrowLeft:hand+12,ArrowRight:hand-12,Enter:defaults.centerWidth})[e.key];
    if(Number.isFinite(n)){e.preventDefault();commit(Math.min(n,maxWidth()))}
  });

  const row=parent=>el('div','centerRow',parent);
  const minor=(parent,text)=>el('span','centerMinor',parent,text);
  const card=(parent,cls='')=>el('div','centerCard '+cls,parent);
  const title=(parent,text)=>el('h3','',parent,text);
  function track(parent){
    const bar=el('div','track',parent);
    return el('i','',bar);
  }
  function ledger(parent,labels){
    const grid=el('div','centerLedger',parent);
    return labels.map(label=>{
      const cell=el('div','',grid);
      minor(cell,label);return el('b','',cell,'—');
    });
  }
  function number(node,n,format=num){
    put(node,format(n));node.title=valid(n)?num(n)+' tokens':'暂无记录';
  }
  const model=row(usage),modelName=el('b','centerModel',model),stamp=minor(model);
  const overview=card(usage,'centerOverview');
  const ctx=el('div','centerContext',overview);
  const ctxPct=el('strong','',ctx);
  const capacity=el('div','centerCapacity',ctx);
  const ctxLine=row(capacity);title(ctxLine,'上下文占用');const ctxCount=minor(ctxLine);
  const level=track(capacity);
  const [tokens,cache,speed]=ledger(overview,['会话累计','累计命中率','输出估速']);
  const chart=card(usage,'centerChart');
  const chartHead=row(chart);title(chartHead,'用量趋势');
  const periods=attr(el('div','group',chartHead),{role:'group','aria-label':'请求范围'});
  let count=30,metric=0,points=[],picked=null,thread=null;
  const sizes=[10,30,60].map(n=>button(periods,'choice','最近 '+n+' 次请求',()=>{
    count=n;picked=null;renderTrend();
  },n+' 次'));
  const series=[
    {title:'总量',value:p=>p.tokens,note:'输入与输出之和，含缓存和推理'},
    {title:'新输入',value:p=>valid(p.cached)&&p.input>=p.cached?p.input-p.cached:null,note:'本次输入扣除缓存命中的部分'},
    {title:'输出',value:p=>p.output,note:'输出包含推理 Token'},
    {title:'缓存率',value:p=>valid(p.cached)&&p.input>0&&p.cached<=p.input?p.cached/p.input*100:null,note:'本次命中缓存的输入占比'}
  ];
  const seriesNav=attr(el('div','centerSeries',chart),{role:'group','aria-label':'趋势指标'});
  const switches=series.map(({title,note},i)=>{
    const b=button(seriesNav,'',title,()=>{metric=i;renderTrend()},title);
    b.title=note;return b;
  });
  const readout=row(chart);
  readout.classList.add('centerReadout');
  const big=el('strong','',readout),unit=minor(readout);
  el('span','spacer',readout);
  const pointStamp=minor(readout);
  const graph=el('div','centerGraph',chart);
  const axis=el('div','centerTicks',graph);
  const ticks=[0,1,2].map(()=>el('span','',axis));
  const plot=attr(el('div','centerPlot',graph),{role:'slider',tabindex:0,title:'点选或拖动查看每次请求，也可以用左右方向键',
    'aria-label':'逐次查看请求，左右键切换','aria-valuemin':1});
  const svg=(parent,tag,attrs={})=>{
    const node=attr(document.createElementNS('http://www.w3.org/2000/svg',tag),attrs);
    parent.append(node);return node;
  };
  const plane=svg(plot,'svg',{viewBox:'0 0 360 120',preserveAspectRatio:'none','aria-hidden':true});
  const grad=svg(svg(plane,'defs'),'linearGradient',{id:'ll-trend-fill',x1:0,x2:0,y1:0,y2:1});
  svg(grad,'stop',{offset:'0%','stop-color':'var(--tint)','stop-opacity':.32});
  svg(grad,'stop',{offset:'100%','stop-color':'var(--tint)','stop-opacity':.02});
  const fill=svg(plane,'path',{fill:'url(#ll-trend-fill)'});
  const line=svg(plane,'path',{stroke:'var(--tint)','stroke-width':2.6,
    'vector-effect':'non-scaling-stroke','stroke-linecap':'round','stroke-linejoin':'round',fill:'none'});
  const cursor=el('div','centerCursor',plot);
  const dot=el('i','',cursor);
  const captions=row(chart);captions.classList.add('centerAxis');
  const first=minor(captions),sample=minor(captions),last=minor(captions);
  const empty=el('div','centerEmpty',chart);
  icon(empty,'trend');const emptyLabel=el('b','',empty),emptyNote=minor(empty);
  const detail=el('div','centerDetail',chart);
  const selected=row(detail);
  const sampleName=el('b','',selected);
  el('span','spacer',selected);
  const live=button(selected,'centerLive','跳到最新请求',()=>{picked=null;inspect()},'最新');
  const previous=action(selected,'icon','上一次请求','prev',()=>move(-1));
  const next=action(selected,'icon','下一次请求','next',()=>move(1));
  const fields=ledger(detail,['输入','其中缓存','输出','其中推理']);
  const note=el('p','note centerNote',usage);
  const openTotals=action(usage,'openOverview','查看本机总统计','chart',api.overview);
  el('span','',openTotals,'本机总统计');el('span','spacer',openTotals);
  icon(openTotals,'next');
  const index=()=>{
    const i=points.findIndex(p=>p.at_ms===picked);
    return i<0?points.length-1:i;
  };
  const x=i=>points.length===1 ? .5 : i/(points.length-1);
  let scale=1;
  const format=n=>metric===3?pct(n,1):num(n);
  function inspect(){
    if(!points.length)return;
    const i=index(),pt=points[i],value=series[metric].value(pt);
    const latest=i===points.length-1;
    if(latest)picked=null;
    put(big,format(value));put(unit,metric===3?'命中':'tokens');
    const clock=time(pt.at_ms,true)+':'+time(pt.at_ms,false).slice(-2);
    put(pointStamp,clock);
    put(sampleName,latest?'本次请求':'请求 '+(i+1)+' / '+points.length);
    attr(plot,{'aria-valuenow':i+1,'aria-valuemax':points.length,
      'aria-valuetext':clock+'，'+series[metric].title+' '+format(value)});
    cursor.style.left=100*x(i)+'%';
    dot.hidden=!valid(value);
    dot.style.top=(valid(value)?100-100*value/scale:100)+'%';
    live.disabled=latest;put(live,latest?'跟随中':'回到最新');
    previous.disabled=i===0;next.disabled=latest;
    [pt.input,pt.cached,pt.output,pt.reasoning].forEach((n,i)=>number(fields[i],n));
  }
  function move(step){
    if(!points.length)return;
    picked=points[clamp(index()+step,0,points.length-1)].at_ms;
    inspect();
  }
  function scrub(e){
    if(!points.length)return;
    const b=plot.getBoundingClientRect();
    const i=Math.round(clamp((e.clientX-b.left)/b.width,0,1)*(points.length-1));
    if(i!==index()){picked=points[i].at_ms;inspect()}
  }
  listen(plot,'pointerdown',e=>{
    if(e.button!==0)return;
    plot.setPointerCapture(e.pointerId);scrub(e);
  });
  listen(plot,'pointermove',e=>{if(plot.hasPointerCapture(e.pointerId))scrub(e)});
  listen(plot,'keydown',e=>{
    const by=({ArrowLeft:-1,ArrowRight:1,ArrowUp:1,ArrowDown:-1,Home:-60,End:60})[e.key];
    if(Number.isInteger(by)){e.preventDefault();move(by)}
  });

  function renderTrend(){
    const d=data(),c=d.context||{},u=d.cumulative||{},rate=d.recent?.estimated_tokens_per_second;
    if(thread!==d.thread_suffix){picked=null;thread=d.thread_suffix}
    put(modelName,humanModel(d.model,d.reasoning_effort));modelName.title=modelName.textContent;
    put(stamp,d.updated_ms?'更新于 '+time(d.updated_ms,false):'等待会话记录');
    put(ctxPct,pct(c.percent));
    put(ctxCount,num(c.used)+' / '+num(c.window));
    ctx.title=valid(c.remaining)?'还可容纳约 '+num(c.remaining)+' tokens':'等待上下文记录';
    level.style.width=clamp(c.percent||0,0,100)+'%';
    number(tokens,u.total,short);put(cache,pct(u.cache_hit_percent,1));
    put(speed,valid(rate)?rate.toFixed(1)+' tok/s':'—');
    points=Array.isArray(d.trend)?d.trend.slice(-count).filter(p=>p?.at_ms>0&&valid(p.tokens)):[];
    sizes.forEach((b,i)=>attr(b,{'aria-pressed':[10,30,60][i]===count}));
    switches.forEach((b,i)=>attr(b,{'aria-pressed':metric===i}));
    const values=points.map(series[metric].value);
    const numbers=values.filter(valid);
    const has=!!numbers.length;
    graph.hidden=captions.hidden=!has;
    detail.hidden=readout.hidden=!points.length;
    empty.hidden=has;
    put(note,points.length?series[metric].note+'。按当前会话的请求先后排列，重复使用的上下文也会计入用量。':'只显示当前会话的本地用量记录。');
    if(!has){
      put(emptyLabel,points.length?'这些请求没有记录该指标':'还没有请求记录');
      put(emptyNote,points.length?'可以切换到总量或输出查看。':'本地会话有用量记录后，曲线会自动出现。');
      if(!points.length){picked=null;return}
    }else{
      const peak=Math.max(1,...numbers),step=10**Math.max(0,Math.floor(Math.log10(peak))-1);
      scale=metric===3?100:Math.ceil(peak/(step*2))*step*2;
      ticks.forEach((tick,i)=>put(tick,metric===3?(100-i*50)+'%':short(scale*(2-i)/2)));
      // Break the path at missing samples. Never interpolate a missing cache rate.
      const outline=[],area=[];
      for(let i=0;i<values.length;i++){
        if(!valid(values[i]))continue;
        const x0=360*x(i);
        let path='M'+x0+','+120*(1-values[i]/scale);
        while(i+1<values.length&&valid(values[i+1])){
          i++;path+=' L'+360*x(i)+','+120*(1-values[i]/scale);
        }
        outline.push(path+' l0,0');
        area.push(path+' V120 H'+x0+' Z');
      }
      attr(line,{d:outline.join(' ')});attr(fill,{d:area.join(' ')});
      const from=points[0].at_ms,to=points.at(-1).at_ms;
      const crossDay=new Date(from).toDateString()!==new Date(to).toDateString();
      put(first,points.length>1?time(from,crossDay):'');
      put(last,points.length>1?time(to,crossDay):'');
      put(sample,points.length===1?'已有 1 次请求':'最近 '+points.length+' 次');
    }
    inspect();
  }

  const quotaHead=row(quota);title(quotaHead,'剩余额度');
  const recorded=minor(quotaHead);
  const allowances=['primary','secondary'].map(key=>{
    const box=card(quota,'centerLimit');
    const main=el('div','centerLimitMain',box);
    const circle=el('div','centerWheel',main),remaining=el('b','',circle);
    const info=el('div','centerLimitInfo',main),top=row(info);
    const name=title(top,''),state=el('span','centerState',top);
    const message=el('div','centerUsed',info);
    const reset=row(box);reset.classList.add('centerReset');
    icon(reset,'clock');
    const deadline=minor(reset);el('span','spacer',reset);const countdown=el('b','',reset);
    return {key,box,name,state,remaining,message,circle,deadline,countdown};
  });
  const overall=card(quota,'centerTotals');
  const sumHead=row(overall);title(sumHead,'本会话累计');
  const sum=el('b','centerSum',sumHead);
  const totals=['输入','其中命中缓存','输出','其中推理'].map(label=>{
    const line=row(overall);minor(line,label);return el('b','',line);
  });
  el('p','note centerNote',quota,'额度取自本会话最近一次本地记录，按本机时间显示重置时刻。其他会话的使用可能尚未反映在这里。');
  function duration(seconds){
    const left=Math.ceil(seconds);
    if(left<=0)return '待更新';
    const days=Math.floor(left/86400),hours=Math.floor(left/3600)%24;
    const minutes=Math.floor(left/60)%60;
    if(days)return days+' 天 '+hours+' 小时';
    if(hours)return hours+' 小时 '+minutes+' 分';
    if(minutes)return minutes+' 分 '+left%60+' 秒';
    return left+' 秒';
  }
  function renderQuota(){
    const d=data(),q=d.limits||{},u=d.cumulative||{};
    put(recorded,q.last_record_ms?'记录于 '+time(q.last_record_ms,true):'本会话暂无记录');
    const now=Date.now()/1000;
    for(const [i,view] of allowances.entries()){
      const v=q[view.key]||{},until=v.resets_at,expires=Number.isFinite(until)&&until>0;
      const expired=v.expired||(expires&&until<=now);
      const left=expired||!valid(v.remaining_percent)||v.remaining_percent>100?null:v.remaining_percent;
      put(view.name,windowName(v.window_minutes||[300,10080][i],false)+'额度');
      put(view.remaining,pct(left,1));
      put(view.state,left==null?expired?'待更新':'暂无记录':left===0?'已用完':left<=10?'偏低':left<=20?'留意':'充裕');
      put(view.message,left==null?expired?'已到重置时间，等待新记录':'等待 Codex 提供额度信息':'剩余 '+pct(left,1)+'  ·  已用 '+pct(100-left,1));
      view.circle.style.setProperty('--left',(left||0)+'%');
      view.box.toggleAttribute('data-missing',left==null);
      tone(view.circle,left);tone(view.state,left);
      put(view.deadline,expires?time(until*1000,true)+(expired?' 已到期':' 重置'):'暂无重置时间');
      put(view.countdown,expires&&!expired?'还剩 '+duration(until-now):'');
    }
    api.studio?.forecast();
    number(sum,u.total);
    [u.input,u.cached_input,u.output,u.reasoning_output].forEach((n,i)=>number(totals[i],n));
  }
  function render(){
    if(page==='trend')renderTrend();
    else if(page==='quota')renderQuota();
  }
  return {get active(){return active},get page(){return page},get resumePin(){return resumePin},get pinned(){return pinned},
    show,hide,focus,position:place,render};
})
