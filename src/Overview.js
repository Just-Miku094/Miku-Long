// The landing card and expanded dashboard share state and the same DOM.
// Only a numeric project, an allowed period, archive switch and refresh
// counter ever cross into the local reader. Daily navigation is offline.
(function createOverview(api){
  'use strict';
  const {shadow,panel,layer,el,attr,button,listen,icon,report,schedule,num,pct,short,time,windowName,humanModel,prefs,data,update,reposition}=api;
  // Give Codex's landing page ownership of the compact card. Only the
  // detached Windows view needs a popover in its private document.
  const homeHost=layer?null:attr(el('div'),{'data-longlong-home':'','contenteditable':'false'});
  const homeTree=layer?shadow:homeHost.attachShadow({mode:shadow.mode});
  if(homeHost){
    api.css(homeHost,{position:'absolute',left:'0',top:'0',width:'0',height:'0',display:'block',
      padding:'0',margin:'0',border:'0',overflow:'visible','pointer-events':'none','z-index':'1','-webkit-app-region':'no-drag'});
    homeTree.adoptedStyleSheets=shadow.adoptedStyleSheets;
    for(const event of ['pointerdown','mousedown','click','dblclick','contextmenu','keydown'])listen(homeTree,event,e=>e.stopPropagation());
  }
  const dock=attr(el('div','overviewDock',homeTree),{role:'region','aria-label':'主页用量统计'});
  if(layer)dock.setAttribute('popover','manual');
  api.lightRim(dock);
  const card=el('div','overviewCard',dock);
  const peek=button(dock,'overviewPeek','展开本机总统计',toggleWidth);
  icon(peek,'chart');el('b','',peek,'本机总统计');
  const peekCount=el('span','',peek);
  el('span','spacer',peek);icon(peek,'expand');
  let tab=0,project=0,days=0,expanded=false,landing=false,info=null,available=false;
  let wide=false,compactWidth=0,motion=null,painted=false;
  const reports=new Map();
  let fromCenter=false,refresh=0,pending=false,book=0,timer=0;
  const net=()=>!!prefs().homeNet;
  const metric=u=>Math.max(0,(u?.tokens||0)-(net()?u?.cached||0:0));
  const archive=()=>prefs().homeArchived!==false;
  const head=el('div','ovHead',card);
  const back=button(head,'icon','返回控制中心',backPage);icon(back,'back');
  const brand=attr(el('h2','',head,'本机总统计'),{id:'ll-overview-title'});
  const stamp=el('span','ovSmall',head);el('span','spacer',head);
  const close=button(head,'icon','收起总统计',()=>expanded?api.close():endDay(true));icon(close,'close');
  const bar=el('div','ovBar',card);
  const tabs=attr(el('div','ovGroup',bar),{role:'group','aria-label':'总统计页面'});
  const tabButtons=['概览','模型','额度'].map((name,i)=>button(tabs,'','统计 · '+name,()=>select(i),name));
  const groups=attr(el('select','ovProject',bar),{'aria-label':'筛选项目',title:'按工作目录筛选项目，右侧数字为所选时段用量'});
  attr(el('option','',groups,'全部项目'),{value:0});
  listen(groups,'change',()=>{project=Number(groups.value);requestUpdate()});
  const ranges=attr(el('div','ovGroup ovRanges',bar),{role:'group','aria-label':'统计时段'});
  const rangeButtons=[0,30,7].map(n=>button(ranges,'',n?'最近 '+n+' 天':'全部时间',()=>{
    if(n!==days){days=n;requestUpdate()}
  },n?n+' 天':'全部'));
  const expand=button(bar,'icon ovExpand','展开本机总统计',toggleWidth);icon(expand,'expand');
  attr(expand,{'aria-expanded':false});attr(peek,{'aria-expanded':false});
  const controls=el('div','ovControls',card);
  const scope=attr(el('div','ovGroup ovScope',controls),{role:'group','aria-label':'Token 统计方式'});
  const metrics=['总量','扣缓存'].map((name,i)=>button(scope,'',i?'只扣除已记录的缓存输入，不能据此推算账单':'包含缓存输入的总用量',()=>{
    if(net()===!!i)return;
    update({homeNet:!!i},true);render();schedule();
  },name));
  const archiveBtn=button(controls,'ovAux ovArchive','切换是否包含本机可读的归档',()=>{
    update({homeArchived:!archive()},true);requestUpdate();
  });
  icon(archiveBtn,'dock');const archText=el('span','',archiveBtn);
  el('span','spacer',controls);
  const diaryBtn=button(controls,'ovAux ovDiary','打开今日手记',()=>openDay(info?.today));icon(diaryBtn,'pets');el('span','',diaryBtn,'手记');
  const twin=button(controls,'ovAux ovTwin','切换双栏概览',()=>{
    update({homeTwin:!prefs().homeTwin},true);render();schedule();
  });
  icon(twin,'sidebar');const twinText=el('span','',twin);
  const sync=button(controls,'ovAux ovSync','刷新本机记录',()=>{
    if(pending)return;
    refresh++;reports.clear();pending=true;render();report();schedule();
  });
  icon(sync,'reset');const syncLabel=el('span','',sync,'刷新');
  const note=attr(el('div','ovLoading',card),{role:'status'});
  const pages=tabButtons.map(()=>el('div','ovPage',card));
  const [summary,models,limits]=pages;
  summary.classList.add('ovSummary');
  const left=el('div','ovLeft',summary);
  const grid=el('div','ovGrid',left);
  const values=['主会话','消息数','Token 总量','活跃天数','缓存命中率','最常用模型'].map(label=>{
    const tile=el('div','ovTile',grid),name=el('div','ovSmall',tile,label);
    const value=el('b','',tile),hint=el('div','ovHint',tile);
    return {tile,value,hint,name};
  });
  const heatTitle=el('div','ovHeatTitle',left);
  const heatLabel=el('b','',heatTitle);
  const heatDetail=button(heatTitle,'ovSmall','查看选中日期的手记',()=>openDay(items[selected]?.key));
  const plot=attr(el('div','ovHeat',left),{tabindex:0,role:'slider','aria-label':'每日 Token 用量，方向键切换日期，回车打开手记','aria-valuemin':1});
  const axis=attr(el('div','ovAxis ovSmall',left),{'aria-hidden':true});
  const breakdown=el('div','ovBreakdown ovSmall',left);
  const fun=button(left,'ovBook','换一种趣味换算',()=>{book=(book+1)%books.length;writeBook()});
  icon(fun,'dock');const funLabel=el('span','',fun);
  const aside=el('div','ovAside',summary);
  const teaser=button(aside,'ovTeaser','读当天的伙伴手记',()=>openDay(items[selected]?.key||info?.today));
  const avatar=attr(el('canvas','',teaser),{width:160,height:160,'aria-hidden':true});
  const desc=el('div','',teaser),byline=el('b','',desc),sentence=el('span','',desc);
  icon(teaser,'next');
  const preview=el('div','ovPreview',aside);
  const previewTitle=el('div','ovSnap',preview);
  el('b','',previewTitle,'额度快照');
  const detail=button(previewTitle,'ovAux','查看额度详情',()=>select(2),'详情');icon(detail,'next');
  const glance=el('div','ovGlance',preview);
  const split=el('div','ovMainSplit',aside);
  const splitLine=el('div','ovSnap',split);
  el('b','',splitLine,'Token 分布');
  const splitTotal=el('span','ovSmall',splitLine);
  const splitRail=el('div','jShareRail',split),splitBar=el('i','',splitRail);
  const splitNumbers=el('div','ovSnap ovSmall',split);
  const mainVal=el('span','',splitNumbers),subVal=el('span','',splitNumbers);
  const footer=el('div','ovFoot',card);
  const footnote=el('span','',footer,'本机已保存会话 · 跨账号汇总');
  const mark=el('span','',footer);
  const engine={...api,metric,net};
  const journal=api.createJournal({...engine,card,beforeDetail});
  const modelPlot=api.createModelPlot({...engine,root:models});
  const books=[['龙龙手记',100000,'本'],['哈吉咪的便签',1000,'张'],['克劳德的工作周报',5000,'份'],['大肥鱼的菜单',2000,'份']];
  let items=[],selected=-1,groupKey='';
  function writeBook(){
    const [title,budget,unit]=books[book],n=metric(info.usage);
    fun.hidden=n===0;
    const amount=n/budget;
    const count=amount>=100?num(amount):amount<.01?'不到 0.01':String(Number(amount.toFixed(2)));
    funLabel.textContent='相当于 '+count+' '+unit+'《'+title+'》';
    fun.title='趣味换算，每'+unit+'按 '+num(budget)+' 个 Token 估算。点一下换一种。';
  }
  function select(i){
    if(i!==tab)modelPlot.clear();
    tab=i;render();resetScroll();schedule();
  }
  // Both paths keep the card in its original parent. Save only navigation
  // state. The summary, its charts and the current filters stay mounted.
  const viewport=()=>expanded?panel:dock;
  let summaryPage=null,dayPage=null;
  function resetScroll(){viewport().scrollTop=0}
  function bookmark(fallback){
    const focus=card.getRootNode().activeElement;
    return {top:viewport().scrollTop,focus:card.contains(focus)?focus:fallback};
  }
  function resume(page,focus){
    if(!page)return;
    viewport().scrollTop=page.top;
    if(focus){
      const target=page.focus?.offsetWidth?page.focus:!peek.hidden&&!expanded?peek:tabButtons[tab];
      target.focus({preventScroll:true});
    }
  }
  function beforeDetail(button){
    dayPage=bookmark(button);
    resetScroll();
  }
  function openDay(date){
    if(journal.active||info?.state!=='ready'||!date)return;
    const page=bookmark(tab===0?plot:diaryBtn);
    if(expanded)page.y=panel.offsetTop-api.panelFrame().top;
    page.list=models.querySelector('.ovModels').scrollTop;
    journal.sync(info);
    journal.start(date);
    if(!journal.active)return;
    summaryPage=page;
    resetScroll();clock();report();schedule();
    back.focus({preventScroll:true});
  }
  function updateHeader(){
    const reading=journal.active;
    const detail=journal.posting||journal.editing;
    back.hidden=!reading&&!fromCenter;
    const name=detail?'返回手记':reading?'返回'+tabButtons[tab].textContent:'返回控制中心';
    attr(back,{title:name,'aria-label':name});
    close.hidden=!expanded&&!detail;
    const label=expanded?'收起总统计':'关闭手记，返回总统计';
    attr(close,{title:label,'aria-label':label});
    brand.textContent=journal.posting?'分享卡':journal.editing?'手记语录':reading?'每日手记':'本机总统计';
    if(reading)stamp.textContent=journal.posting?'':(net()?'扣除已记录缓存':'全部 Token')+' · '+(archive()?'含归档':'未归档');
    else stamp.textContent=info?.state==='ready'?time(info.recorded_ms,false)+' 更新':'';
    viewport().toggleAttribute('data-journal',reading);
    viewport().toggleAttribute('data-postcard',journal.posting);
  }
  journal.change=()=>{
    updateHeader();
    reposition?.();
    if(journal.posting)back.focus({preventScroll:true});
    else if(dayPage&&!journal.editing){resume(dayPage,true);dayPage=null}
    schedule();
  };
  function endDay(focus=false){
    if(!journal.active)return;
    const page=summaryPage;
    summaryPage=dayPage=null;
    journal.end();
    if(!expanded){peek.hidden=dock.dataset.size!=='peek';card.hidden=!peek.hidden}
    if(page?.dirty)render();
    else{updateHeader();clock()}
    if(page&&tab===1)models.querySelector('.ovModels').scrollTop=page.list;
    resume(page,focus);report();schedule();
  }
  function backPage(){
    if(journal.editing)return journal.closeEditor();
    if(journal.posting)return journal.restore(info);
    if(journal.active)return endDay(true);
    api.back();
  }
  function escape(){
    if(journal.active){backPage();return true}
    if(tab===1&&(expanded||available)&&modelPlot.escape())return true;
    if(wide&&available){toggleWidth();return true}
    return false;
  }
  function inspect(n){
    if(!items.length)return;
    const i=Math.max(0,Math.min(items.length-1,n));
    if(selected>=0)items[selected]?.node.removeAttribute('data-selected');
    selected=i;const {node,key,value}=items[i];
    node.setAttribute('data-selected','');
    const label=key+'  ·  '+(value==null?'无记录':num(value)+' tokens');
    heatDetail.textContent=label+'  ›';
    attr(plot,{'aria-valuemax':items.length,'aria-valuenow':i+1,'aria-valuetext':label});
    journal.teaser(info,key,avatar,byline,sentence);
  }
  listen(plot,'pointermove',e=>{
    const i=Number(e.target.dataset.index);
    if(Number.isInteger(i)&&i!==selected)inspect(i);
  });
  listen(plot,'click',e=>{
    const i=Number(e.target.dataset.index);
    if(Number.isInteger(i)){inspect(i);openDay(items[i]?.key)}
  });
  listen(plot,'keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();openDay(items[selected]?.key);return}
    const n=({ArrowLeft:selected-(days?1:7),ArrowRight:selected+(days?1:7),ArrowUp:selected-1,ArrowDown:selected+1,Home:0,End:items.length-1})[e.key];
    if(Number.isInteger(n)){e.preventDefault();inspect(n)}
  });
  function calendar(){
    const to=Date.parse(info.today+'T00:00:00Z');
    if(!Number.isFinite(to)){plot.hidden=heatTitle.hidden=axis.hidden=true;return}
    plot.hidden=heatTitle.hidden=false;
    axis.hidden=!days;
    axis.replaceChildren();
    const length=days||176+new Date(to).getUTCDay();
    const old=items[selected]?.key;
    const dates=Array.from({length},(_,i)=>new Date(to-(length-1-i)*86400000).toISOString().slice(0,10));
    const dayValue=key=>info.heat[key]==null?null:metric(info.details?.[key]?.usage||{tokens:info.heat[key]});
    const peak=Math.max(1,...dates.map(key=>dayValue(key)||0));
    const fragment=document.createDocumentFragment();
    items=[];selected=-1;
    plot.toggleAttribute('data-bars',days>0);
    plot.style.setProperty('--ov-cols',String(days||26));
    heatLabel.textContent=days?'最近 '+days+' 天':'近 26 周';
    for(let i=0;i<length;i++){
      const key=dates[i],value=dayValue(key);
      if(days&&(i===0||i===length-1||i===Math.floor(length/2)))el('span','',axis,key.slice(5).replace('-','/'));
      const node=attr(el('i','',fragment),{'data-index':i,'aria-hidden':true});
      if(value!=null){
        const ratio=Math.sqrt(value/peak);
        node.style.setProperty('--intensity',(20+ratio*80)+'%');
        node.style.setProperty('--day-height',Math.max(3,value/peak*100)+'%');
        node.toggleAttribute('data-used',value>0);
      }
      items.push({node,key,value});
    }
    plot.replaceChildren(fragment);
    const prior=items.findIndex(r=>r.key===old);
    inspect(prior<0?items.length-1:prior);
  }
  function tileMetric(i,text,detail,exact){
    const {tile,value,hint}=values[i];
    value.textContent=text;hint.textContent=detail;
    tile.title=exact||[text,detail].join(' · ');
  }
  function drawSummary(){
    const u=info.usage,top=info.models[0];
    const total=metric(u),sub=metric({tokens:info.agent_tokens,cached:info.agent_cached}),main=Math.max(0,total-sub);
    const share=total>0?100*sub/total:null;
    const history=info.archived_sessions||0;
    values[2].name.textContent=net()?'扣缓存后':'Token 总量';
    tileMetric(0,num(info.sessions),num(info.agents)+' 个子智能体会话',
      '主会话 '+num(info.sessions)+'，其中归档 '+num(archive()?history:0)+'，子智能体会话 '+num(info.agents));
    tileMetric(1,num(info.messages),'用户与助手');
    tileMetric(2,short(total),share==null?'暂无用量':'主 '+pct(100-share)+' · 子 '+pct(share),
      '合计 '+num(total)+' tokens，主会话 '+num(main)+'，子智能体 '+num(sub));
    tileMetric(3,num(info.active),'按本地日期');
    tileMetric(4,pct(u.cache,1),'按输入量加权','命中 '+num(u.cached)+'，记录了缓存的输入 '+num(u.known));
    tileMetric(5,top?humanModel(top.model):'—',top?num(top.usage.requests)+' 次请求':'暂无模型记录');
    splitTotal.textContent=short(total);
    splitRail.toggleAttribute('data-empty',!total);
    splitBar.style.width=(total?100*main/total:0)+'%';
    mainVal.textContent='主会话 '+short(main);
    subVal.textContent='子智能体 '+short(sub);
    breakdown.replaceChildren();
    breakdown.hidden=!(u.tokens>0&&u.input+u.output===u.tokens);
    if(!breakdown.hidden){
      for(const [label,v] of [[net()?'扣缓存输入':'输入',net()?Math.max(0,u.input-u.cached):u.input],
         [net()?'已扣缓存':'其中缓存',u.known?u.cached:null],['输出',u.output]]){
        const item=el('span','',breakdown,label+' ');
        el('b','',item,v==null?'—':num(v));
      }
    }
    calendar();writeBook();drawLimits(glance,true);
  }
  function drawLimits(container,mini){
    container.replaceChildren();
    const q=info.limits;
    if(!q?.last_record_ms||!(q.primary||q.secondary)){
      el('p','ovLoading',container,'所选范围暂无 Codex 额度记录');
      return;
    }
    const row=el('div','ovSnap ovQuotaCaption',container);
    el('span','ovSmall',row,time(q.last_record_ms,true)+' 记录');
    const badge=el('b','ovBadge',row);
    let min=null;
    for(const v of [q.primary,q.secondary]){
      if(!v)continue;
      const expired=v.expired||v.resets_at>0&&v.resets_at*1000<=Date.now();
      const left=expired?null:v.remaining_percent;
      if(left!=null)min=Math.min(min??100,left);
      const box=el('div','ovLimit',container);
      const label=el('div','ovSnap',box);
      el('b','',label,windowName(v.window_minutes,false));
      const n=el('strong','',label,left==null?'待更新':pct(left,1)+' 剩余');
      if(left!=null&&left<=15)n.className='metric-low';
      const track=el('div','track',box);
      el('i','',track).style.width=(left||0)+'%';
      const remaining=v.resets_at?Math.max(0,Math.ceil((v.resets_at*1000-Date.now())/60000)):0;
      const d=Math.floor(remaining/1440),h=Math.floor(remaining%1440/60),m=remaining%60;
      const eta=(d?d+' 天 ':'')+(h?h+' 小时 ':'')+(!d?m+' 分钟':'');
      const text=!v.resets_at?'未记录重置时间':expired?'已到重置时间，等待新记录':eta.trim()+' 后重置';
      const hint=el('div','ovSmall ovLimitTime',box,text);
      if(v.resets_at){
        const label=time(v.resets_at*1000,true);
        if(!mini)el('span','',hint,label);
        hint.title=label;
      }
    }
    badge.dataset.level=min==null?'pending':min<=15?'low':min<=35?'warn':'ok';
    badge.textContent=min==null?'待更新':min<=15?'偏低':min<=35?'余量偏紧':'充裕';
    if(!mini)el('p','ovSmall ovTip',container,'显示所选本地会话中最近记录的 Codex 额度。刷新只重新读取本机文件，切换过账号时记录可能来自其他账号。');
  }
  function clock(){
    if(timer)clearTimeout(timer);
    timer=0;
    if(info?.state!=='ready'||journal.active||tab===1||!expanded&&!available)return;
    timer=setTimeout(()=>{
      if(info?.state==='ready'&&!journal.active&&(expanded||available)){
        if(tab===0)drawLimits(glance,true);
        if(tab===2)drawLimits(limits,false);
        clock();
      }
    },Math.max(1500,60025-Date.now()%60000));
  }
  function query(){return {project,days,archived:archive(),refresh}}
  function key(q){return [q.days,q.project,q.archived??true,q.refresh||0].join('/')}
  function render(){
    painted=true;
    if(journal.active){summaryPage.dirty=true;journal.sync(info);return}
    card.toggleAttribute('data-twin',prefs().homeTwin!==false);
    tabButtons.forEach((b,i)=>attr(b,{'aria-pressed':tab===i}));
    rangeButtons.forEach((b,i)=>attr(b,{'aria-pressed':days===[0,30,7][i]}));
    metrics.forEach((b,i)=>attr(b,{'aria-pressed':net()===!!i}));
    scope.hidden=tab===2;
    twin.hidden=tab!==0;
    twinText.textContent=prefs().homeTwin?'双栏':'单栏';
    attr(twin,{'aria-pressed':prefs().homeTwin!==false});
    sync.disabled=pending;syncLabel.textContent=pending?'刷新中':'刷新';
    const ready=info?.state==='ready';
    const history=(info?.archived_sessions||0)+(info?.archived_agents||0);
    attr(archiveBtn,{'aria-pressed':archive()});
    archText.textContent=archive()?'含归档':'未归档';
    archiveBtn.title=(archive()?'本次统计包含 ':'本次统计排除 ')+num(history)+' 个归档会话，含子智能体。点此切换。';
    diaryBtn.disabled=!ready;
    note.hidden=ready;
    note.textContent=info?.state==='unavailable'?'暂时无法读取本机用量。可点刷新重试。':'正在汇总本机用量…';
    pages.forEach((page,i)=>page.hidden=!ready||tab!==i);
    peekCount.textContent=ready?num(info.sessions)+' 个主会话  ·  '+short(metric(info.usage))+' tokens':'';
    mark.textContent=ready?num(info.usage.requests)+' 次请求':'';
    footnote.textContent='本机已保存会话 · 跨账号汇总'+(ready&&net()&&info.usage.known<info.usage.input&&tab!==2?' · 仅扣已知缓存':'');
    footnote.title=ready?'汇总本机已索引且可读的会话，不含仅保存在云端的记录。'+
      (info.skipped?'有 '+num(info.skipped)+' 条索引缺少可读取的本地文件。':''):'';
    updateHeader();clock();
    if(!ready)return;
    const key=JSON.stringify([net(),info.projects]);
    if(groupKey!==key){
      groupKey=key;
      while(groups.options.length>1)groups.remove(1);
      for(const p of [...info.projects].sort((a,b)=>Number(!!b.current)-Number(!!a.current)||metric(b)-metric(a))){
        const label=(p.current?'● ':'')+p.name+(p.tokens==null?'':'  ·  '+short(metric(p)));
        attr(el('option','',groups,label),{value:p.key});
      }
    }
    if(project&&!info.projects.some(item=>item.key===project)){
      project=0;requestUpdate();return;
    }
    groups.value=String(project);
    journal.sync(info);
    if(tab===0)drawSummary();
    if(tab===1)modelPlot.render(info);
    if(tab===2)drawLimits(limits,false);
  }
  function requestUpdate(){
    info=reports.get(key(query()))||null;modelPlot.clear();render();report();schedule();
  }
  function receive(value){
    if((value.refresh||0)!==refresh)return;
    const id=key(value);
    const previous=reports.get(id);
    if(previous&&previous.recorded_ms>value.recorded_ms)return;
    if(value.state==='ready'){
      reports.delete(id);reports.set(id,value);
      if(reports.size>6)reports.delete(reports.keys().next().value);
    }
    if(id!==key(query()))return;
    pending=false;
    if(journal.active&&value.state!=='ready')return;
    const first=!info;
    info=value;render();schedule();
    if(first&&!expanded&&!available)report();
  }
  function conceal(){
    stopMotion();
    if(homeHost)homeHost.remove();
    else if(dock.matches(':popover-open'))dock.hidePopover();
  }
  function mode(next,center){
    endDay();
    available=false;conceal();expanded=next;
    fromCenter=expanded&&center;
    panel.toggleAttribute('data-overview',expanded);
    expand.hidden=expanded;
    if(expanded){panel.append(card);card.hidden=false;render()}
    else{
      updateHeader();clock();painted=false;
      if(card.parentNode!==dock)dock.append(card);
    }
  }
  function position(frame){
    const {width:W,height:H}=frame,gap=Math.min(12,Math.floor(W*.025));
    // A report opened from the control center keeps its top edge too.
    const top=summaryPage?Math.max(gap,Math.min(summaryPage.y,H-gap-240)):gap;
    panel.style.maxHeight=Math.max(0,H-gap-top)+'px';
    panel.style.setProperty('--ov-room',panel.style.maxHeight);
    panel.style.left=(frame.left+Math.max(0,Math.round((W-panel.offsetWidth)/2)))+'px';
    panel.style.top=(frame.top+(summaryPage?top:Math.max(gap,Math.round((H-panel.offsetHeight)/2))))+'px';
    panel.style.transformOrigin='center';
  }
  function request(){
    return expanded||available?query():null;
  }
  // Warm the first report once, even when Codex restores a conversation.
  // A dormant home page never starts the periodic refresh loop.
  function preload(){
    return prefs().dashboard&&!info&&!expanded&&!available?query():null;
  }
  const homeKinds=new Set(['home','new','landing','start','centered-home']);
  const homeContainers='[class~="group/home-composer-layout"],[class~="group/work-home-content"],.home-composer-anchor,[class~="sm:home-composer-centered"]';
  const blocked='[data-question-open="true"],.composer-question-open,[hidden],[inert],[aria-hidden="true"]';
  let current=null,departing=null,retry=0;
  function endNavigation(){
    if(retry)clearTimeout(retry);
    retry=0;departing=null;
  }
  // On a cold thread load Codex can leave the old composer mounted until
  // the new page is ready. Only a plain activation of a conversation counts.
  function navigate(e){
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.isComposing)return;
    if(e.type==='keydown'?e.key!=='Enter'||e.repeat:e.button!==0)return;
    const action=e.target.closest?.('button,a,[role="button"],[role="menuitem"]');
    if(!action?.matches('[data-app-action-sidebar-thread-row],a[href^="/local/"]')||
        action.matches('[disabled],[aria-disabled="true"]'))return;
    api.activating(action);
    if(!landing)return;
    departing=current;
    leave();
    // If the host cancels navigation (e.g. a confirmation), allow the
    // same untouched page to recover. The normal route change cancels this.
    retry=setTimeout(()=>{
      retry=0;
      if(action.isConnected&&action.matches('[data-app-action-sidebar-thread-active="true"],[aria-current="page"]'))return;
      endNavigation();schedule();
    },1600);
  }
  if(!layer){
    listen(document,'click',navigate,true);
    listen(document,'keydown',navigate,true);
  }
  function homePage(anchor,surfaceOnly=false){
    if((!surfaceOnly&&!prefs().dashboard)||!anchor?.isConnected||anchor.closest(blocked))return null;
    const root=anchor.closest('[data-codex-composer-root]');
    const placed=anchor.closest('[data-composer-placement]');
    const placement=root?.getAttribute('data-composer-placement')??placed?.getAttribute('data-composer-placement');
    const d=data();
    const blank=d.selection==='none'&&!d.thread_suffix;
    if(layer)return blank&&placement==='home'?root:null;
    // An absent local record also occurs on settings, remote sessions and
    // during navigation. Require positive evidence in this composer's branch.
    if(placement&&!homeKinds.has(placement))return null;
    const container=anchor.closest(homeContainers);
    if(departing===anchor||!container&&!homeKinds.has(placement))return null;
    // A model refresh alone must not discard an open journal editor.
    if(!surfaceOnly&&!expanded&&!journal.active&&!blank&&!(d.selection==='current'&&!d.updated_ms&&!d.turn?.state&&homeKinds.has(placement)))return null;
    return container||root||placed;
  }
  const branch=new Set();
  const routeWatch=new MutationObserver(records=>{
    // Only the composer ancestry is observed. Ignore messages, our own
    // insertions, and unrelated siblings in the workspace or app shell.
    const moved=records.some(r=>r.type==='childList'&&[...r.removedNodes].some(n=>branch.has(n)));
    if(!moved&&!records.some(r=>r.type==='attributes'||available&&[...r.removedNodes].includes(homeHost)))return;
    const anchor=current;
    if(departing&&(!anchor?.isConnected||records.some(r=>r.attributeName==='data-composer-placement'&&
        !homeKinds.has(r.target.getAttribute('data-composer-placement')))))endNavigation();
    checkRoute();
    if(moved&&anchor?.isConnected)watchRoute(anchor,true);
    schedule();
  });
  function watchRoute(anchor,force=false){
    if(!force&&current===anchor)return;
    if(current!==anchor)endNavigation();
    routeWatch.disconnect();branch.clear();current=anchor;
    for(let node=anchor;node;node=node.parentElement){
      branch.add(node);
      routeWatch.observe(node,{childList:true,attributes:true,attributeFilter:[
        'data-composer-placement','data-question-open','inert','aria-hidden','hidden','class']});
      if(node===document.body)break;
    }
  }
  function leave(){
    const dismiss=expanded&&!fromCenter;
    if(!expanded)endDay();
    landing=available=false;conceal();
    if(dismiss)api.dismiss();
    clock();report();
  }
  function checkRoute(){
    if((landing||available||expanded&&!fromCenter)&&!homePage(current))leave();
  }
  function stopMotion(){
    if(!motion)return;
    motion.reveal.cancel();motion.arrow.cancel();motion=null;
  }
  function toggleWidth(){
    if(!available||expanded||!current)return;
    const before=motion?motion.from+(motion.to-motion.from)*(motion.reveal.effect.getComputedTiming().progress||0):dock.offsetWidth;
    stopMotion();wide=!wide;
    const title=wide?'收起本机总统计':'展开本机总统计';
    attr(expand,{title,'aria-label':title,'aria-expanded':wide});
    attr(peek,{'aria-expanded':wide});
    expand.replaceChildren();icon(expand,wide?'shrink':'expand');
    dock.scrollTop=0;
    // Only reveal the new right edge. The heading, origin and left grid
    // stay in the same layout and the content is never scaled like an image.
    if(wide)layout(current,false);
    const full=dock.offsetWidth,to=wide?full:compactWidth;
    const animate=prefs().motion!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(animate&&Math.abs(to-before)>2&&dock.animate){
      const timing={duration:210,easing:'cubic-bezier(.2,.68,.22,1)'};
      const mask=n=>'inset(-32px '+(full-n)+'px -32px -32px round 17px)';
      const reveal=dock.animate([{clipPath:mask(before)},{clipPath:mask(to)}],timing);
      const arrow=expand.animate([{transform:'translateX('+(before-full)+'px)'},{transform:'translateX('+(to-full)+'px)'}],timing);
      motion={from:before,to,reveal,arrow};
      reveal.finished.then(()=>{
        if(motion?.reveal!==reveal)return;
        stopMotion();
        if(available&&!wide){layout(current,false);if(!peek.hidden)peek.focus({preventScroll:true})}
      },()=>{});
    }else if(!wide)layout(current,false);
    (peek.hidden?expand:peek).focus({preventScroll:true});
  }
  function layout(anchor,open){
    watchRoute(anchor);
    const page=homePage(anchor);
    if(!page){
      if(landing||available||expanded&&!fromCenter)leave();
      return;
    }
    landing=true;
    if(open){
      if(available){available=false;report();clock()}
      return conceal();
    }
    const surface=anchor.closest('[data-composer-surface-variant]')||anchor;
    const root=anchor.closest('[data-codex-composer-root]');
    const pane=surface.closest('[data-app-shell-main-pane]')||document.body;
    const frame=api.frameOf(surface,layer?dock:page),rect=frame.rect(surface);
    const gap=pane===document.body?10:12;
    const maxWidth=Math.round(Math.min(1232,Math.max(1040,frame.width*.73)));
    // The editor can still have its previous minimum width while a file
    // pane is opening. Its rectangle must never override the pane edges.
    let left=Math.max(Math.ceil(frame.left+gap),Math.round(rect.left+Math.max(0,(rect.width-maxWidth)/2)));
    let right=frame.right-gap;
    let start=layer?12:Math.max(56,Math.ceil(frame.top+10));
    const band=root&&frame.rect(root);
    let floor=Math.min(frame.bottom,rect.top,(api.floor()??Infinity)/frame.z,band?.top>0&&rect.top-band.top<130?band.top:rect.top)-15;
    // Some Codex layouts clip their own landing column, or have an open
    // file pane. Stay inside that boundary, including at non-integer zoom.
    if(!layer)for(let n=page;n&&n!==pane&&n!==document.body;n=n.parentElement){
      const style=getComputedStyle(n);
      if(style.overflowX==='visible'&&style.overflowY==='visible')continue;
      const box=frame.rect(n);
      if(style.overflowX!=='visible'&&box.width>0){left=Math.max(left,Math.ceil(box.left));right=Math.min(right,box.right)}
      if(style.overflowY!=='visible'&&box.height>0){start=Math.max(start,Math.ceil(box.top));floor=Math.min(floor,box.bottom)}
    }
    const width=Math.min(maxWidth,Math.floor(right-left));
    compactWidth=Math.min(width,Math.round(Math.min(maxWidth*.65,Math.max(445,Math.min(510,width*.85),width*.68))));
    // Reserve the app's own heading and workspace bar. Read rectangles only.
    if(!layer){
      for(const node of pane.querySelectorAll('h1,h2,[role=heading],[data-composer-workspace],[data-workspace-selector],[data-composer-project]')){
        const b=frame.rect(node);
        if(node.closest('aside,nav,[aria-hidden=true]')||b.width<1||b.height<1||b.right<left||b.left>left+width||b.top>=floor||b.bottom<=start)continue;
        if(b.top-start>floor-b.bottom)floor=b.top-12;
        else start=b.bottom+12;
      }
    }
    const room=Math.floor(floor-start);
    const canFit=width>=200&&room>=44;
    if(available!==canFit){available=canFit;report();clock()}
    if(!canFit)return conceal();
    const stretch=wide||!!motion;
    const target=stretch?width:compactWidth;
    const size=stretch?room<543?'short':'full':room<239||target<426?'peek':room<402||target<490?'mini':room<543?'short':'full';
    dock.dataset.size=size;
    dock.toggleAttribute('data-low',room<195);
    dock.toggleAttribute('data-stretch',stretch);
    dock.toggleAttribute('data-roomy',stretch&&width>=756);
    dock.style.setProperty('--ov-compact',compactWidth+'px');
    dock.toggleAttribute('data-spark',size==='mini'&&target>=465&&room>=329);
    dock.toggleAttribute('data-note',size==='short'&&(stretch||room>=467));
    peek.hidden=journal.active||size!=='peek';card.hidden=!peek.hidden;
    const mount=homeHost?homeHost.parentNode!==page:!dock.matches(':popover-open');
    if(mount&&homeHost)page.append(homeHost);
    const origin=homeHost?frame.rect(homeHost):{left:0,top:0};
    const inset=Math.round(Math.min(Math.max(0,(room-585)/2),48));
    dock.style.setProperty('--ov-room',(room-inset)+'px');
    Object.assign(dock.style,{width:target+'px',left:(left-origin.left)+'px',maxHeight:(room-inset)+'px',top:(start+inset-origin.top)+'px'});
    if(mount){
      if(!painted)render();
      else if(info?.state==='ready'&&tab!==1)drawLimits(tab===0?glance:limits,tab===0);
      if(layer)dock.showPopover();
    }
  }
  function detach(){endDay();watchRoute(null);conceal();available=landing=false;clock()}
  function dispose(){endNavigation();stopMotion();routeWatch.disconnect();reports.clear();if(timer)clearTimeout(timer);journal.dispose()}
  function journalRequest(){return journal.request(expanded||available)}
  function receiveJournal(entry){
    journal.receive(entry);
    if(entry?.book&&summaryPage)summaryPage.dirty=true;
    if(entry?.book&&info?.state==='ready'&&!journal.active&&tab===0&&selected>=0)inspect(selected);
  }
  return {homeHost,get expanded(){return expanded},get fromCenter(){return fromCenter},get reading(){return journal.active&&available},endDay,
    request,preload,receive,journalRequest,receiveJournal,checkRoute,homeSurface:anchor=>!!homePage(anchor,true),
    layout,mode,position,detach,escape,dispose};
})
