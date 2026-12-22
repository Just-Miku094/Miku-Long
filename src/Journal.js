// Local journal. Its phrase book has no access to editor text or to chat
// transcripts. Substitutions come exclusively from one day's numeric summary.
(function createJournal(api){
  'use strict';
  const {card,lines,el,attr,button,listen,icon,sticker,metric,net,num,short,pct,schedule}=api;
  const DAY=86400000;
  const stamp=key=>Date.parse(key+'T00:00:00Z');
  const shift=(key,n)=>new Date(stamp(key)+DAY*n).toISOString().slice(0,10);
  const hour=h=>String(h).padStart(2,'0')+':00';
  const shades=[
    ['#795fc4','#c2a7fb','#eee7ff'],['#9160c7','#b981fb','#f5e4ff'],
    ['#b55130','#f59b72','#ffe8da'],['#2964aa','#74b1fb','#e0efff']
  ];
  const surface=el('div','jView',card);surface.hidden=true;
  const paper=el('div','jPaper',surface);
  const tools=el('div','jTools',paper);
  const dates=el('div','jDates',tools);
  const prev=button(dates,'icon','前一天',()=>move(-1));icon(prev,'prev');
  const dateLabel=el('b','',dates);
  const next=button(dates,'icon','后一天',()=>move(1));icon(next,'next');
  const now=button(tools,'jToday jSubtle','回到今天',()=>choose(report.today),'今天');
  el('span','spacer',tools);
  const edit=button(tools,'jSubtle jEditButton','管理个人语录',()=>toggleWriter(!writer.open),'语录');
  const postButton=button(tools,'jPostButton','制作不含项目、账号、模型或额度的分享卡',share);
  icon(postButton,'expand');el('span','',postButton,'分享卡');
  const hero=el('div','jHero',paper);
  const avatarButton=button(hero,'jAvatar','更换手记伙伴',cycleVoice);
  const avatar=attr(el('canvas','',avatarButton),{width:260,height:260,'aria-hidden':true});
  icon(avatarButton,'reset','jSwap');
  const message=el('div','jWords',hero);
  const byline=el('div','jByline',message);
  const author=el('b','',byline);
  const say=button(byline,'jAgain','换一句手记',cycleQuote);icon(say,'reset');el('span','',say,'换一句');
  const prose=attr(el('p','',message),{'aria-live':'polite'});
  const actors=['gpt','gemini','claude','deepseek'];
  const writer=api.createWriter({...api,paper,preview:draft=>{
    if(!day||!active||posting)return;
    prose.textContent=draft?fill(draft,day):text;
    author.textContent=lines[speaker].name+(draft?' · 预览':' 的手记');
  }});
  const grid=el('div','jGrid',paper);
  const kpis=['Token 总量','请求次数','消息数','缓存命中'].map(name=>{
    const cell=el('div','',grid);
    return {label:el('span','ovSmall',cell,name),value:el('b','',cell)};
  });
  const split=el('div','jSplit',paper);
  const shares=el('div','ovSnap',split);
  const mainLabel=el('span','',shares),agentLabel=el('span','',shares);
  const track=el('div','jShareRail',split),mainPart=el('i','',track);
  const details=el('div','ovSnap ovSmall',split);
  const counts=el('span','',details),streak=el('span','',details);
  const wrap=el('div','jActivity',paper);
  const top=el('div','ovSnap',wrap);
  el('b','',top,'分时用量');
  const cursor=el('span','ovSmall',top);
  const hours=attr(el('div','jHours',wrap),{role:'slider',tabindex:0,'aria-label':'本地时间每小时用量','aria-valuemin':0,'aria-valuemax':23});
  const columns=Array.from({length:24},(_,i)=>{
    const col=attr(el('span','',hours),{'data-hour':i});
    return {col,fill:el('i','',col)};
  });
  const axis=el('div','ovAxis ovSmall',wrap);
  for(const n of [0,6,12,18,24])el('span','',axis,hour(n));
  const foot=el('div','jFoot ovSmall',paper);
  const footLabel=el('span','',foot);
  el('span','',foot,'按本机时间 · 在本机排版');
  const print=el('div','jPrint',surface);
  print.hidden=true;
  const cardImage=attr(el('canvas','jPostcard',print),{width:1240,height:1016,role:'img','aria-label':'Miku-Long 每日手记分享卡'});
  const printTools=el('div','jPrintTools',print);
  const status=attr(el('span','ovSmall',printTools),{role:'status'});
  const copy=button(printTools,'jPostButton','复制分享卡图片',copyCard,'复制图片');
  const canCopy=!!navigator.clipboard?.write&&!!window.ClipboardItem&&!!ClipboardItem.supports?.('image/png');
  copy.hidden=!canCopy;
  let report=null,key='',speaker=0,turn=0,day=null,selectedHour=-1,posting=false,active=false;
  let firstKey='',text='',lastDate='',onChange=()=>{};
  const observer=new MutationObserver(()=>{if(posting)paintCard()});
  observer.observe(avatar,{attributes:true,attributeFilter:['data-loaded','data-error']});
  function summary(r,date){
    const entry=r.details?.[date],u=entry?.usage;
    const hasData=entry!=null,recorded=u!=null&&u.requests>0;
    const value=metric(u||{tokens:r.heat?.[date]||0});
    const amounts=Array.from({length:24},(_,i)=>metric({tokens:entry?.hours?.[i]||0,cached:entry?.cached_hours?.[i]||0}));
    const peak=Math.max(...amounts),h=peak>0?amounts.indexOf(peak):-1;
    let chain=0;
    while(chain<182&&r.details?.[shift(date,-chain)])chain++;
    const agent=metric({tokens:entry?.agent_tokens||0,cached:entry?.agent_cached||0});
    return {hasData,recorded,value,amounts,peak,h,chain,agent,main:Math.max(0,value-agent),u,
      sessions:entry?.sessions||0,agents:entry?.agents||0,messages:entry?.messages||0};
  }
  function options(day){
    const {u,h,chain,agents,messages,recorded}=day;
    return recorded?[
      h>=0&&'peak',agents>0&&'agents',u.known>0&&Number.isFinite(u.cache)&&u.cached>0&&'cache',
      chain>=2&&'streak',u.output>0&&'output','calls'
    ].filter(Boolean):[messages>0?'messages':'rest'];
  }
  function fill(phrase,day){
    const {u,peak,h,chain,agents,messages}=day;
    const facts={hour:hour(h)+'–'+hour(h+1),peak:short(peak),count:num(u?.requests||0),cache:pct(u?.cache,1),
      cached:short(u?.cached),days:num(chain),agents:num(agents),msgs:num(messages),output:short(u?.output)};
    return phrase.replace(/\{([a-z]+)\}/g,(_,k)=>facts[k]??'—');
  }
  function quote(speaker,day,date,turn){
    const choices=options(day),extra=writer.custom(actors[speaker],choices,turn);
    if(extra?.line)return fill(extra.line,day);
    turn=extra?.turn??turn;
    const seed=Math.floor(stamp(date)/DAY)+speaker*7;
    const choice=choices[(seed+turn)%choices.length];
    const pool=lines[speaker].lines[choice];
    return fill(pool[(seed+Math.floor(turn/choices.length))%pool.length],day);
  }
  function toggleWriter(open,focus=true){
    if(open)api.beforeDetail(edit);
    writer.open=open;
    for(const part of [grid,split,wrap,foot,postButton,say])part.hidden=open;
    edit.textContent=open?'返回':'语录';
    attr(edit,{'aria-expanded':open,'aria-label':open?'返回手记':'管理个人语录'});
    turn=0;
    if(active&&day)write();
    if(focus){edit.focus({preventScroll:true});onChange();schedule()}
  }
  function receive(event){
    writer.receive(event);
    if(event?.book&&active&&!posting&&day){turn=0;write();schedule()}
  }
  function cycleVoice(){
    speaker=(speaker+1)%lines.length;turn=0;write();onChange();
  }
  function cycleQuote(){turn++;write();onChange()}
  function write(){
    const role=lines[speaker],colour=shades[speaker];
    surface.style.setProperty('--j-hue',colour[0]);
    surface.style.setProperty('--j-bright',colour[1]);
    sticker(avatar,day.recorded?role.sticker:role.rest);
    author.textContent=role.name+' 的手记';
    text=quote(speaker,day,key,turn);prose.textContent=text;
    if(writer.open)writer.sync(actors[speaker],options(day));
    if(posting)paintCard();
  }
  function inspect(h){
    const i=Math.min(23,Math.max(0,h));
    columns[selectedHour]?.col.removeAttribute('data-pick');
    selectedHour=i;columns[i].col.setAttribute('data-pick','');
    const desc=hour(i)+'–'+hour(i+1)+'  ·  '+num(day.amounts[i])+' tokens';
    cursor.textContent=desc;attr(hours,{'aria-valuenow':i,'aria-valuetext':desc});
  }
  function hover(e){
    const box=hours.getBoundingClientRect();
    if(box.width)inspect(Math.floor(24*(e.clientX-box.left)/box.width));
  }
  listen(hours,'pointermove',hover);listen(hours,'click',hover);
  listen(hours,'keydown',e=>{
    const n=({ArrowLeft:selectedHour-1,ArrowRight:selectedHour+1,Home:0,End:23})[e.key];
    if(Number.isInteger(n)){e.preventDefault();inspect(n)}
  });
  function draw(){
    day=summary(report,key);
    const u=day.u;
    prev.disabled=key<=firstKey;next.disabled=now.disabled=key>=report.today;
    dateLabel.textContent=key;
    kpis[0].label.textContent=net()?'扣缓存后':'Token 总量';
    const values=[short(day.value),num(u?.requests||0),num(day.messages),pct(u?.cache,1)];
    for(let i=0;i<4;i++)kpis[i].value.textContent=values[i];
    kpis[0].value.title=num(day.value)+' tokens';
    mainLabel.textContent='主会话  '+short(day.main);
    agentLabel.textContent='子智能体  '+short(day.agent);
    track.toggleAttribute('data-empty',!day.value);
    mainPart.style.width=(day.value?day.main/day.value*100:0)+'%';
    counts.textContent=num(day.sessions)+' 个主会话 · '+num(day.agents)+' 个子智能体';
    streak.textContent=day.chain?'所选范围内连续 '+num(day.chain)+' 天有记录':'这一天没有本地记录';
    for(const [i,{col,fill}] of columns.entries()){
      const amount=day.amounts[i];
      fill.style.height=(amount?Math.max(3,amount/day.peak*100):0)+'%';
      col.toggleAttribute('data-peak',day.h===i);
      col.title=hour(i)+'–'+hour(i+1)+' · '+num(amount)+' tokens';
    }
    inspect(lastDate===key&&selectedHour>=0?selectedHour:Math.max(0,day.h));
    lastDate=key;
    footLabel.textContent=day.h>=0?'最高用量时段 '+hour(day.h)+'–'+hour(day.h+1):day.recorded?'扣除缓存后用量为 0':'没有可用的请求记录';
    if(net()&&u&&u.known<u.input)footLabel.textContent+=' · 仅扣已知缓存';
    write();
  }
  function choose(date){
    key=date<firstKey?firstKey:date>report.today?report.today:date;
    turn=0;speaker=(Math.floor(stamp(key)/DAY)+3)%lines.length;
    draw();onChange();schedule();
  }
  function move(n){choose(shift(key,n))}
  function start(date){
    if(!report||!Number.isFinite(stamp(date)))return;
    active=true;posting=false;surface.hidden=paper.hidden=false;print.hidden=true;
    choose(date);
  }
  function end(){
    active=posting=false;surface.hidden=print.hidden=true;paper.hidden=false;
    if(writer.open)toggleWriter(false,false);
  }
  function sync(r){
    if(posting)return; // Keep the image stable during a screenshot.
    report=r;
    const n=r.days||176+new Date(stamp(r.today)).getUTCDay();
    firstKey=shift(r.today,1-n);
    if(active){
      surface.hidden=false;
      if(!key||key<firstKey||key>r.today)choose(r.today);
      else draw();
    }
  }
  function share(){
    if(!day||!active)return;
    api.beforeDetail(postButton);
    posting=true;paper.hidden=true;print.hidden=false;
    status.textContent='卡片包含所选日期、用量和手记文字，请先检查再分享。';
    paintCard();onChange();schedule();
  }
  function restore(latest){
    posting=false;paper.hidden=false;print.hidden=true;
    if(latest!==report)sync(latest);
    onChange();schedule();
  }
  async function copyCard(e){
    if(!posting||!e.isTrusted||!canCopy)return;
    try{
      copy.disabled=true;
      const capture=new Promise((resolve,reject)=>cardImage.toBlob(b=>b?resolve(b):reject(new Error('PNG unavailable')),'image/png'));
      await navigator.clipboard.write([new ClipboardItem({'image/png':capture})]);
      status.textContent='分享卡已复制。';
    }catch{status.textContent='当前窗口无法复制图片，可以直接截图。'}
    finally{copy.disabled=false}
  }
  // The card is drawn from an explicit list of shareable facts. No DOM
  // capture, application screenshot, model identifier, account or folder.
  function paintCard(){
    const c=cardImage.getContext('2d');
    const role=lines[speaker],[accent,light,pale]=shades[speaker];
    const dark='#20263c',soft='#65718b';
    function write(t,x,y,size,weight=500,fill=dark,align='left',width=560){
      c.font=weight+' '+size+'px "Segoe UI Variable Text","Segoe UI","Microsoft YaHei UI",sans-serif';
      c.textAlign=align;c.fillStyle=fill;c.fillText(t,x,y,width);
    }
    function box(x,y,w,h,r,color){
      c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
    }
    function star(x,y,r){
      c.fillStyle=accent;c.beginPath();c.moveTo(x,y-r);c.quadraticCurveTo(x,y,x+r,y);
      c.quadraticCurveTo(x,y,x,y+r);c.quadraticCurveTo(x,y,x-r,y);c.quadraticCurveTo(x,y,x,y-r);c.fill();
    }
    // Long personal entries should stay legible on a shared image.
    c.font='540 16px "Segoe UI Variable Text","Segoe UI","Microsoft YaHei UI",sans-serif';
    const rows=[''];
    for(const ch of text){
      const i=rows.length-1,trial=rows[i]+ch;
      if(rows[i]&&c.measureText(trial).width>548&&!/[。！？、，…,.!?]/.test(ch))rows.push(ch);
      else rows[i]=trial;
    }
    const extra=23*(rows.length-1);
    if(cardImage.height!==1016+extra*2)cardImage.height=1016+extra*2;
    c.save();c.setTransform(2,0,0,2,0,0);
    const bg=c.createLinearGradient(40,0,600,430);bg.addColorStop(0,'#fcfdff');bg.addColorStop(.8,pale);bg.addColorStop(1,'#f8faff');
    c.fillStyle=bg;c.fillRect(0,0,620,508+extra);
    c.fillStyle=light+'28';c.beginPath();c.arc(507,99,82,0,Math.PI*2);c.fill();
    star(41,34,11);star(51,24,4);
    write('Miku-Long',62,40,18,750,accent);
    write('每日手记',174,39,13,600,soft);
    write(key,590,39,14,600,soft,'right');
    write(net()?'扣除已记录缓存的 Token':'当日 Token 总量',32,86,14,550,soft);
    write(num(day.value),30,142,47,710,dark,'left',361);
    write(num(day.sessions)+' 个主会话     /     '+num(day.agents)+' 个子智能体',33,172,14,550,accent);
    const art=day.recorded?role.sticker:role.rest;
    if(avatar.dataset.loaded===art)c.drawImage(avatar,422,32,166,166);
    else star(505,111,36);
    star(417,84,8);star(576,156,10);star(400,103,4);
    box(24,200,572,178,17,'#ffffffdc');
    for(const [i,[caption,value]] of [
      ['消息数',num(day.messages)],['请求数',num(day.u?.requests||0)],['缓存命中率',pct(day.u?.cache,1)],['用量峰值',day.h<0?'—':hour(day.h)]
    ].entries()){
      write(caption,45+140*i,227,12,550,soft);
      write(value,45+140*i,254,21,660,dark,'left',120);
    }
    for(let i=0;i<24;i++){
      const v=day.amounts[i],h=v?Math.max(4,62*v/day.peak):3;
      const fill=i===day.h?accent:v?light:'#e2e6ef';
      box(45+i*22.36,337-h,15,h,3,fill);
    }
    for(const [i,t] of ['00','06','12','18','24'].entries())write(t,46+i*131,359,11,540,soft);
    write(role.name+' 的手记',33,410,14,650,accent);
    rows.forEach((line,i)=>write(line,33,440+23*i,16,540,dark,'left',555));
    c.translate(0,extra);
    box(33,454,554,1,0,accent+'2c');
    const credit='CrossPet (lokicorvus) · ZipZipPipe'+(speaker===3?' · 上善无形':'');
    write('角色贴图  '+credit+'   /   Miku-Long 缩放排版',33,474,10.6,510,soft,'left',412);
    write('CC BY-NC-SA 4.0',588,474,10.6,620,soft,'right');
    write('github.com/lokicorvus/crosspet',33,490,10.3,500,soft);
    write('creativecommons.org/licenses/by-nc-sa/4.0/',588,490,10.3,500,soft,'right');
    c.restore();
    cardImage.setAttribute('aria-label','Miku-Long · '+key+' · '+num(day.value)+' tokens · '+role.name+' · '+text);
  }
  function teaser(r,date,target,byline,sentence){
    const d=summary(r,date),index=(Math.floor(stamp(date)/DAY)+3)%lines.length;
    const role=lines[index];
    sticker(target,d.recorded?role.sticker:role.rest);
    byline.textContent=role.name+' · '+(date===r.today?'今日手记':date.slice(5).replace('-','/')+' 手记');
    sentence.textContent=quote(index,d,date,0);
    sentence.title=sentence.textContent;
  }
  return {sync,start,end,teaser,restore,request:writer.request,receive,
    closeEditor:()=>toggleWriter(false),get editing(){return writer.open},dispose:()=>observer.disconnect(),
    set change(fn){onChange=fn},get active(){return active},get posting(){return posting}};
})
