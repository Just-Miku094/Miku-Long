// Use the supplied CrossPet poses without changing source pixels. Never read editor text.
(function createCompanions(api) {
  'use strict';
  const {el,attr,css,button,listen,choices,toggle,update,show,schedule,defaults,catalog,stills,prefs,createMotion,
         stage,options,appearance,sheet,testing,isDark,isOpen}=api;
  const motion=createMotion();
  const fullArt=!stills.poseGallery;
  const ids=[0,1,2,3],names=['GPT','Gemini','Claude','DeepSeek'],avatars=['gpt-dragon','gemini','claude','deepseek'];
  const icons=['无','薄荷盆栽','星光罐','小电脑','木屋','热可可','小火箭','水晶球','晚安灯','满月','雪松','蓝水晶'];
  const colors=['#c49ae7','#8483fb','#f69b5e','#65aefa'];
  const journal=[
    ['摸摸龙角','轻点 GPT 龙'],['换个表情','双击 GPT 龙切换到下一张贴图'],['长按问好','按住 GPT 龙一小会儿'],
    ['搬个家','拖动一位伙伴换个位置'],['飞高高','把桌宠向上提起一段距离'],['左岸','拖到输入框最左侧'],
    ['右岸','拖到输入框最右侧'],['小键盘','在输入框打字'],['初雪','打开飘雪后打字'],
    ['微缩花园','在布置页放一件摆件'],['一起玩','点一下输入框旁的摆件'],['水晶收藏','摆上蓝水晶'],
    ['午后小憩','等一位伙伴自己睡着'],['早安','轻点休息中的伙伴'],fullArt?['侧面剪影','在角色立绘里看看侧面']:['接住心意','在动作画册里看看接礼'],
    fullArt?['转过身','在角色立绘里看看背面']:['谢谢你','在动作画册里看看道谢'],['一起工作','和伙伴们一起开始一次任务'],['收工啦','在这里等一次任务完成'],
    ['星光','轻点 Gemini'],['橘子糖','轻点 Claude'],['小浪花','轻点 DeepSeek'],
    ['叠叠乐','拖到另一位伙伴身上'],['彩虹塔','把四位都叠起来'],['分头行动','从塔上拖下一位伙伴']
  ];
  const blank=()=>[-1,-1,-1,-1];
  Object.assign(defaults,{pets:true,petMask:15,petX:blank(),petBase:blank(),petSize:'medium',petSignals:true,
                         petDrop:'natural',petIdle:'walk',petFrequency:'normal',petSocial:true,petUnsteady:true,
                         petFaces:true,petEffects:true,petSnow:false,petToy:0,petLook:[0,0,0,0],petJournal:0});
  const opt=prefs();
  for(const [k,val] of Object.entries(defaults))if(opt[k]===undefined)opt[k]=val;
  if(!Array.isArray(opt.petX))opt.petX=[opt.petX,-1,-1,-1];
  const chosen=i=>Boolean(prefs().petMask&(1<<i));
  const look=i=>catalog[i].options[prefs().petLook[i]]||catalog[i].options[0];
  const clamp=(n,lo,hi)=>Math.min(Math.max(n,lo),hi);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const effects=()=>!reduced.matches&&prefs().petEffects;
  const physics=()=>!reduced.matches&&prefs().petDrop!=='instant';
  const canRoam=()=>!reduced.matches&&prefs().petIdle!=='quiet';
  let input=null,body=null,lastLayout='',geo=null,drag=null,disposed=false,visible=false;
  let timer=0,deadline=0,lastType=0,lastTask=0,working=false,lastThread=null,taskKey=null;
  let snowAt=0,focusId=0,writerId=-1,section=0,angle=0,selected=0;
  // Scale the gaps between activities, never a walk, an airborne arc, a nap,
  // or how fast a friend gets back on her feet.
  const interval=ms=>Math.round(ms*(prefs().petFrequency==='rare'?2.6:prefs().petFrequency==='often' ? .51 : 1));
  let frequency=opt.petFrequency,nextIdle=Date.now()+interval(3510),idleCursor=-1,roam=null,flightFrame=0,lastFrame=0;
  let nextSolo=0;
  let nextVisit=Date.now()+interval(15200+Math.random()*5100),lastSender=-1,social=null;
  let wobble=null,unstableAt=0;
  let flights=[],airborne=false,pinned=null,pane=null;
  let workspace=null,workspaceOffset=0,workspaceLeft=0;
  // Only the visible variants are decoded. The cache holds small static sticker
  // bitmaps, never full-size portraits. A late decode cannot replace a newer choice.
  const waiters=new Map(),bitmaps=new Map();
  const art=api.createActions(api.frames,catalog,decode,bitmaps);
  const poses=()=>prefs().petFaces&&!reduced.matches;
  function supply(batch){
    for(const [key,bytes] of Object.entries(batch)){
      stills[key]=bytes;
      if(waiters.has(key)){waiters.get(key).finish(bytes);waiters.delete(key)}
    }
  }
  async function decode(key,mini){
    let body=stills[key];
    if(body===undefined){
      if(!waiters.has(key)){
        let finish;const ready=new Promise(done=>{finish=done});
        waiters.set(key,{ready,finish});
        api.layer?.request(key);
      }
      body=await waiters.get(key).ready;
    }
    if(!body||disposed)return null;
    const raw=Uint8Array.fromBase64?Uint8Array.fromBase64(body):Uint8Array.from(atob(body),ch=>ch.charCodeAt(0));
    const blob=new Blob([raw],{type:'image/webp'});
    return createImageBitmap(blob,mini?{resizeHeight:256,resizeQuality:'high'}:{});
  }
  function sticker(a,key){
    if(a.dataset.source===key)return;
    a.dataset.source=key;
    art.prime(key);
    if(!bitmaps.has(key))bitmaps.set(key,decode(key,true).catch(()=>null));
    bitmaps.get(key).then(bmp=>{
      if(disposed||a.dataset.source!==key)return;
      // Keep showing the last valid frame on a missing or undecodable sheet.
      if(!bmp||!bmp.width||!bmp.height){
        a.dataset.error=key;
        if(!a.dataset.loaded&&api.frames[key]){
          const i=catalog.findIndex(row=>key.startsWith(row.key+'-'));
          if(i>=0)sticker(a,look(i)[0]);
        }
        return;
      }
      const c=a.getContext('2d');
      const scale=Math.min(a.width/bmp.width,a.height/bmp.height),w=bmp.width*scale,h=bmp.height*scale;
      c.imageSmoothingQuality='high';c.globalCompositeOperation='copy';
      try{c.drawImage(bmp,(a.width-w)/2,a.height-h,w,h)}
      finally{c.globalCompositeOperation='source-over'}
      delete a.dataset.error;
      a.dataset.loaded=key;
    });
  }
  const shelf=attr(el('div'),{'data-longlong-companions':'1','contenteditable':'false'});
  shelf.toggleAttribute('data-layer',!!api.layer);
  css(shelf,{'display':'block','position':'relative','box-sizing':'border-box','padding':'0','border':'0','margin':'0','width':'100%','min-width':'0','max-width':'100%',
             'flex':'0 0 auto','pointer-events':'none','overflow':'visible','isolation':'isolate','z-index':'1','line-height':'1'});
  const shadow=shelf.attachShadow({mode:testing?'open':'closed'});
  shadow.adoptedStyleSheets=[sheet];
  const group=attr(el('div','petGarden',shadow),{role:'group','aria-label':'AI 娘桌宠'});
  const canvas=(parent,cls='',w=160,h=w)=>{
    const a=el('canvas',cls,parent);a.width=w;a.height=h;a.setAttribute('aria-hidden','true');return a;
  };
  function addAccent(parent){
    const accent=attr(el('i','petAccent',parent),{'aria-hidden':true});
    el('b','petSeal',accent,'封号！');
  }
  function setDetail(parent,detail,signals){
    // The short dialogue is scripted. Its timing depends only on the cel.
    const stamp=detail==='stamp'&&signals;
    if(stamp||(effects()&&detail&&detail!=='stamp'))parent.dataset.detail=detail;
    else if(parent.dataset.detail)delete parent.dataset.detail;
    return signals&&detail==='question'?'中文？':'';
  }
  const toy=button(group,'petPiece','摆件',()=>{
    discover(10);const lead=heroes.find(h=>chosen(h.id));
    react(lead,'happy',1200);hop(toy,7);burst(lead);
  });
  const trinket=canvas(toy,'',96,101);
  // The same buttons remain in their original shadow tree during capture.
  // In the top layer only those buttons receive pointer events.
  const skyLayer=el('div','petAir',group);
  const rail=el('div','petRail',skyLayer);
  const heroes=ids.map(id=>{
    const btn=attr(el('button','petFriend',rail),{type:'button','data-pet':avatars[id],
      'aria-label':(id?names[id]+' 娘':'GPT 龙')+'，轻点互动，双击换贴图，拖动摆放，右键设置',
      'aria-keyshortcuts':'ArrowLeft ArrowRight ArrowUp ArrowDown'});
    btn.style.setProperty('--pet-color',colors[id]);
    el('i','petShadow',btn);
    const figure=canvas(btn,'petSprite',232);
    addAccent(btn);
    const signal=attr(el('span','petSignal',btn),{'aria-hidden':true});
    const finger=el('span','petHint',btn,names[id]);
    return {id,btn,figure,signal,finger,x:0,y:0,homeX:0,homeY:0,rotation:0,root:id,depth:0,
            react:0,prevClick:0,flight:null,impact:null,recovery:null,hover:false,label:btn.getAttribute('aria-label'),
            asleep:false,napAt:0,wakeAt:0,habitAt:0,habit:null,repertoire:[],lastHabit:null,
            habitWindow:Math.max(...Object.values(art.pastimes[id]).map(c=>c.at(-1).until))+150};
  });
  const present=canvas(rail,'petPresent',96);
  const crown=button(rail,'petCrown','推倒彩虹塔',()=>startTopple(false),'');
  present.hidden=crown.hidden=true;
  const particles=attr(el('div','petFx',group),{'aria-hidden':true});
  const flakes=Array.from({length:14},()=>el('i','petFlake',particles));
  let nextFlake=0;
  const gateway=button(options,'petLaunch','AI 娘桌宠设置',()=>show('pets'));
  options.insertBefore(gateway,appearance);
  const lineup=el('span','petChips',gateway);
  const minis=ids.map(()=>canvas(lineup,'',88));
  el('b','',gateway,'AI 娘桌宠');
  const summary=el('span','petCount',gateway);
  el('span','petNext',gateway,'›');
  const nav=attr(el('div','petNav',stage),{role:'group','aria-label':'桌宠设置分类'});
  const tabs=[],pages=[];
  let pictureToken=0,previewTimer=0;
  function cancelPreview(){
    ++pictureToken;clearTimeout(previewTimer);previewTimer=0;
  }
  for(const [i,name] of ['伙伴','贴图','布置','互动图鉴',fullArt?'角色立绘':'动作画册'].entries()){
    tabs.push(button(nav,'',name,()=>{tab(i);schedule()},name));
    pages.push(el('div','petPane',stage));
  }
  function tab(i,replay=-1){
    if(section===4)cancelPreview();
    section=i;
    for(let j=0;j<pages.length;j++){
      pages[j].hidden=i!==j;
      tabs[j].setAttribute('aria-pressed',String(j===i));
    }
    if(i===1)renderChoices();
    if(i===4){
      // Enter on a still. Preview buttons are specific to the character,
      // and only an explicit click should replay a scene.
      if(replay>=0)angle=replay+4;
      else if(angle>=viewNames.length)angle=0;
      renderStill();
    }
    if(stage.parentNode)stage.parentNode.scrollTop=0;
  }
  tab(0);
  const team=el('section','petTeam',pages[0]);
  toggle(team,'pets','显示桌宠');
  const view=el('div','petView',team);
  const sky=el('div','petSky',view);
  el('span','petMoon',sky);
  const stars=[[8,28,9],[31,15,7],[17,54,12],[26,41,5],[6,69,5],[36,52,8],[83,17,9],[96,37,5],[72,38,15],[89,53,7],[63,17,6],[66,68,10],[53,10,4]];
  for(const [x,y,d] of stars){const s=el('i','',sky);s.style.cssText='left:'+x+'%;top:'+y+'%;width:'+d+'px;height:'+d+'px'}
  el('div','petClouds far',sky);el('div','petClouds',sky);
  const cards=el('div','petCards',view);
  function choose(i) {
    const a=prefs(),next=a.pets?a.petMask^(1<<i):1<<i;
    const bases=a.petBase.map((base,j)=>j===i||base===i?-1:base);
    update({pets:next!==0,petMask:next||a.petMask,petBase:bases});
  }
  const portraits=ids.map(i=>{
    const card=button(cards,'petCard',names[i]+' 出场',()=>choose(i));
    card.style.setProperty('--pet-color',colors[i]);
    const portrait=canvas(card,'',172);
    el('span','',card,names[i]);el('i','petCheck',card,'✓');
    return {card,portrait};
  });
  const help=el('p','note petHelp',team);
  const tips=el('details','petTips',team);
  const intro=el('summary','',tips);
  el('b','',intro,'怎么玩');
  el('span','',intro,'点播动作 · 叠罗汉 · 互动图鉴');
  const samples=el('div','petSamples',tips);
  el('p','note',tips,'点上面的动作就能试播。更多动作在「'+tabs[4].textContent+'」里，选好角色后再点动作名就能重播。');
  el('p','note',tips,'收起面板，拖到同伴头顶停稳再松手。叠满四层以后点彩虹，就能把她们推倒。双击可以换贴图。');
  el('p','note',tips,'「散步」和「原地」都保留闲时动作。活动频率控制她们多久玩一次。「静止」会暂停闲时活动。');
  button(tips,'plain','去互动图鉴看解锁方法',()=>{tab(3);tabs[3].focus({preventScroll:true})},'查看互动图鉴 ›');
  const prefsArea=el('section','petPrefs',pages[0]);
  choices(prefsArea,'petSize','大小',[['small','迷你'],['medium','标准'],['large','大号']]);
  choices(prefsArea,'petIdle','闲时',[['walk','散步'],['stay','原地'],['quiet','静止']]);
  choices(prefsArea,'petFrequency','活动频率',[['rare','偶尔'],['normal','适中'],['often','活跃']]);
  choices(prefsArea,'petDrop','松手后',[['natural','自然'],['bouncy','弹跳'],['instant','即时']]);
  toggle(prefsArea,'petFaces','表情回应');
  toggle(prefsArea,'petSignals','状态提示');
  toggle(prefsArea,'petSocial','伙伴互动');
  toggle(prefsArea,'petUnsteady','偶尔倒塔');
  toggle(prefsArea,'petEffects','互动特效');
  toggle(prefsArea,'petSnow','打字飘雪');
  const modeNote=el('p','note petHelp',prefsArea);
  // Sticker selection is explicit and persistent for each character.
  function characterPicker(parent,type,render) {
    const labels=attr(el('div','petSelectors',parent),{role:'group','aria-label':'选择角色'});
    const items=ids.map(i=>button(labels,'',names[i]+' '+type,()=>{selected=i;render();schedule()},names[i]));
    return ()=>items.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
  }
  const collection=el('section','petCollection',pages[1]);
  const pickCharacter=characterPicker(collection,'贴图',renderChoices);
  const choiceHeading=el('div','heading',collection);
  const choiceName=el('h3','',choiceHeading);
  const choiceCount=el('span','mini',choiceHeading);
  const looks=catalog.map(({options},i)=>{
    const grid=el('div','petStickerGrid',collection);
    const choices=options.map(([key,label],j)=>{
      const b=button(grid,'petSticker',names[i]+' · '+label,()=>selectLook(i,j));
      const art=canvas(b,'',176);
      el('span','',b,label);el('i','petCheck',b,'✓');
      return {art,key,b};
    });
    return {grid,choices};
  });
  const attribution=el('p','note petAttribution',collection);
  function selectLook(i,j){
    const choice=prefs().petLook.slice();choice[i]=j;
    update({petLook:choice});
  }
  function renderChoices(){
    pickCharacter();
    const i=selected;
    looks.forEach(({grid},n)=>{grid.hidden=i!==n});
    looks[i].choices.forEach(({art,key,b},n)=>{
      sticker(art,key);
      b.setAttribute('aria-pressed',String(look(i)[0]===key));
    });
    choiceName.textContent='已选 · '+look(i)[1];
    choiceCount.textContent=(chosen(i)&&prefs().pets?'出场中':'未出场')+'  ·  '+looks[i].choices.length+' 张';
    attribution.textContent='CrossPet (lokicorvus)  ·  CC BY-NC-SA 4.0\n'+
      ['GPT 设定来自 ZipZipPipe','Gemini 采用社区猫耳形象','Claude 采用社区橙花形象','原型上善无形，鲸鱼娘设定来自 ZipZipPipe'][i];
  }
  const decor=el('section','petDecor',pages[2]);
  const line=el('div','heading',decor);
  el('h3','',line,'像素摆件');
  const toyName=el('span','mini',line);
  const tray=el('div','petTray',decor);
  const ornaments=icons.map((name,i)=>{
    const cell=button(tray,'petOrnament','摆件 · '+name,()=>{update({petToy:i});if(i)discover(9);if(i===11)discover(11)});
    let face;
    if(i)face=canvas(cell,'',96,101);else el('span','petNone',cell,'∅');
    el('span','',cell,name);
    return {cell,face};
  });
  el('p','note petHelp',decor,'摆件放在左侧。天黑后会亮灯，点一下还有小回应。');
  const book=el('section','petBook',pages[3]);
  const stats=el('div','heading',book);
  el('h3','',stats,'互动图鉴');
  const reached=el('span','petAchieved',stats);
  const shelfTrack=el('div','track',book),progress=el('i','',shelfTrack);
  const badges=el('div','petBadges',book);
  const hint=attr(el('p','note petHelp',book,'点任意一项查看解锁方法。'),{'aria-live':'polite'});
  const records=journal.map(([name,desc],i)=>{
    const row=button(badges,'petRecord',name+' · '+desc,()=>{hint.textContent=desc+'。'});
    el('span','',row,name);return row;
  });
  function drawBook(){
    const mask=prefs().petJournal;
    let count=0;
    records.forEach((r,i)=>{
      const done=!!(mask & (1<<i));
      r.toggleAttribute('data-done',done);
      if(done)count++;
    });
    reached.textContent=count+' / '+journal.length;
    progress.style.width=(100*count/journal.length)+'%';
  }
  function discover(i){
    const bit=1<<i;
    if(prefs().petJournal & bit)return;
    update({petJournal:prefs().petJournal|bit},true);drawBook();
  }
  // Manual still gallery. The source files stay unchanged. The view rectangles
  // follow the three illustrations on each of the four original reference sheets.
  const gallery=el('section','petGallery',pages[4]);
  const pickGallery=characterPicker(gallery,fullArt?'立绘':'画册',()=>{angle=0;renderStill()});
  const paper=el('div','petPaper',gallery);
  const illustration=attr(canvas(paper,'',600,860),{role:'img'});
  illustration.removeAttribute('aria-hidden');
  const previewOverlay=el('div','petDemoLayer',paper);
  addAccent(previewOverlay);
  const previewLine=el('span','petSignal',previewOverlay);
  const artMessage=el('span','note',paper,'载入中');
  const viewpoints=attr(el('div','petAngles',gallery),{role:'group','aria-label':fullArt?'查看角色立绘与三视图':'查看角色动作'});
  const viewNames=fullArt?['立绘','正面','侧面','背面']:['挥手','递礼','接礼','道谢'];
  const angles=viewNames.map((label,i)=>button(viewpoints,'',label,()=>{
    angle=i;if(i>1)discover(i===2?14:15);renderStill();
  },label));
  const titles={
    stretch:'伸懒腰',starlight:'捧星星',flutter:'扇翅膀',nod:'打瞌睡',
    groom:'洗脸',paint:'画彩虹',curious:'追尾巴',peekaboo:'躲猫猫',
    read:'翻书',tea:'喝茶',hairpin:'理发饰',cherish:'抱书',office:'小电脑',
    snack:'吃饭',bubbles:'吹泡泡',wag:'摆尾巴',cheeks:'捧脸'
  };
  const demos=attr(el('div','petDemos',gallery),{role:'group','aria-label':'预览闲时动作'});
  const maxClips=Math.max(...art.pastimes.map(clips=>Object.keys(clips).length));
  const previews=Array.from({length:maxClips},(_,n)=>button(demos,'','预览',()=>{angle=n+4;renderStill()}));
  for(const [i,scene] of ['starlight','paint','office','bubbles'].entries()){
    const label=names[i]+' · '+titles[scene];
    button(samples,'','点播 '+label,()=>{
      selected=i;tab(4,Object.keys(art.pastimes[i]).indexOf(scene));
      previews[angle-4]?.focus({preventScroll:true});
    },label);
  }
  const caption=el('p','note petCredit',gallery);
  const credit=el('p','note petCredit',gallery);
  const rights=el('p','note petCredit',gallery);
  const cuts=[[0,222,392,600],[0,228,379,600],[0,226,378,600],[0,212,389,600]];
  async function previewClip(i,name,token){
    const clip=art.pastimes[i][name];
    const sprites=await Promise.all(clip.map(beat=>{
      const key=art.key(i,beat.frame);
      art.prime(key);
      return bitmaps.get(key);
    }));
    if(disposed||token!==pictureToken)return;
    if(sprites.some(b=>!b))throw Error('missing idle pose');
    const ctx=illustration.getContext('2d');
    illustration.width=sprites[0].width;illustration.height=sprites[0].height;
    illustration.dataset.loaded=i+'-'+name;
    artMessage.hidden=true;illustration.hidden=false;
    const start=performance.now();
    function paint(){
      previewTimer=0;
      if(disposed||!isOpen()||document.hidden||token!==pictureToken)return;
      const elapsed=performance.now()-start;
      const n=reduced.matches?clip.findIndex(b=>name==='office'?b.detail==='stamp':/[37]$/.test(b.frame)):
        clip.findIndex(b=>b.until>elapsed);
      if(n<0)return;
      ctx.clearRect(0,0,illustration.width,illustration.height);
      ctx.drawImage(sprites[n],0,0);
      illustration.dataset.frame=clip[n].frame;
      previewLine.textContent=setDetail(previewOverlay,clip[n].detail,true);
      if(!reduced.matches&&n<clip.length-1)previewTimer=setTimeout(paint,Math.ceil(clip[n].until-elapsed));
    }
    paint();schedule();
  }
  async function renderStill(){
    cancelPreview();
    const token=pictureToken,i=selected,j=angle;
    delete illustration.dataset.frame;
    previewLine.textContent=setDetail(previewOverlay,null,false);
    pickGallery();
    angles.forEach((b,n)=>b.setAttribute('aria-pressed',String(j===n)));
    const routines=Object.keys(art.pastimes[i]);
    demos.style.setProperty('--actions',routines.length);
    previews.forEach((b,n)=>{
      b.hidden=n>=routines.length;
      if(b.hidden)return;
      b.textContent=titles[routines[n]];
      attr(b,{title:'预览'+b.textContent,'aria-label':'预览'+b.textContent,'aria-pressed':j===n+4});
    });
    paper.toggleAttribute('data-preview',j>=4);
    caption.textContent=names[i]+'  ·  '+['白发龙娘','蓝紫猫耳','橙花发饰','蓝发鲸鱼娘'][i];
    credit.textContent=(i===3?'上善无形原作，ZipZipPipe 改编':'ZipZipPipe')+'  ·  Gender Swap AI';
    rights.textContent=j?'三视图由 Gender Swap AI 提供，供非商业参考':i===3?'CC BY-NC-SA 4.0  ·  原图未修改':'非商业参考  ·  保留作者署名';
    illustration.setAttribute('aria-label',names[i]+' '+(viewNames[j]||titles[routines[j-4]]));
    artMessage.hidden=false;artMessage.textContent='载入中';illustration.hidden=true;
    let bmp;
    try{
      if(!fullArt||j>=4){
        credit.textContent='贴图原作 CrossPet · 动作改编 Miku-Long';
        rights.textContent='CC BY-NC-SA 4.0 · 署名 · 非商业 · 相同方式共享';
        if(j>=4){
          caption.textContent=names[i]+'  ·  '+titles[routines[j-4]]+(reduced.matches?'  ·  静态预览':'  ·  再点一次重播');
          await previewClip(i,routines[j-4],token);
          return;
        }
        const frame=art.key(i,['social3','social2','social6','social7'][j]);
        art.prime(frame);
        const sprite=await bitmaps.get(frame);
        if(disposed||token!==pictureToken)return;
        if(!sprite)throw Error('missing action');
        illustration.width=sprite.width;illustration.height=sprite.height;
        illustration.getContext('2d').drawImage(sprite,0,0);
        illustration.dataset.loaded=i+'-'+j;
        artMessage.hidden=true;illustration.hidden=false;schedule();return;
      }
      bmp=await decode(catalog[i].key+(j?'-angles':''),false);
      if(disposed||token!==pictureToken)return;
      if(!bmp)throw Error('missing picture');
      const start=j?Math.round(cuts[i][j-1]*bmp.width/600):0;
      const end=i===3&&j===2?Math.round(1084*bmp.width/1536):j?Math.round(cuts[i][j]*bmp.width/600):bmp.width;
      illustration.width=end-start;illustration.height=bmp.height;
      const ctx=illustration.getContext('2d');
      ctx.save();
      if(i===3&&j>1){
        // DeepSeek's side-view tail extends into the space below the rear
        // figure's hand. Follow the white space on the source sheet.
        const edge=j===2?0:illustration.width;
        ctx.beginPath();ctx.moveTo(edge,0);
        for(const [x,y] of [[996,0],[996,543],[1080,546],[1080,564],[1060,606],[1014,660],[996,700],[996,1024]])
          ctx.lineTo(x*bmp.width/1536-start,y*bmp.height/1024);
        ctx.lineTo(edge,illustration.height);ctx.closePath();ctx.clip();
      }
      ctx.drawImage(bmp,start,0,end-start,bmp.height,0,0,end-start,bmp.height);
      ctx.restore();
      illustration.dataset.loaded=i+'-'+j;
      artMessage.hidden=true;illustration.hidden=false;schedule();
    }catch{if(token===pictureToken)artMessage.textContent='图片暂时不可用'}
    finally{bmp?.close()}
  }
  const foot=el('div','foot petFooter',stage);
  button(foot,'plain muted','重置站位',resetSpots,'重置站位');
  button(foot,'plain','完成桌宠设置',api.finish,'完成');
  // Roots use normalized horizontal homes. A base reference points to the next
  // character below. A malformed or unavailable link must never create a cycle.
  function roots(bases) {
    const parent=blank(),used=new Set();
    for(const i of ids.filter(chosen)){
      const base=bases[i];
      if(!ids.includes(base)||!chosen(base)||base===i||used.has(base))continue;
      let cursor=base;
      while(parent[cursor]!==-1)cursor=parent[cursor];
      if(cursor===i)continue;
      parent[i]=base;used.add(base);
    }
    return ids.filter(i=>chosen(i)&&parent[i]===-1).map(i=>{
      const stack=[i];let n=i;
      while((n=parent.indexOf(n))!==-1)stack.push(n);
      return stack;
    });
  }
  const observer=new ResizeObserver(schedule);
  const shell=new MutationObserver(schedule);
  function playfield(){
    const s=shelf.getBoundingClientRect();
    const p=pane?.isConnected&&pane.getBoundingClientRect();
    // A real conversation excludes the sidebar, title bar and split editor.
    // Some Codex versions expose only the composer, in which case use the viewport.
    const usable=p&&p.height>geo.size&&p.width>=geo.w&&p.top<s.bottom-geo.size&&p.right>s.left&&p.left<s.right;
    const left=usable?Math.max(0,p.left):0,right=usable?Math.min(innerWidth,p.right):innerWidth;
    const top=usable?Math.max(0,p.top):0;
    const r={x:s.left,y:s.bottom,left:left-s.left+geo.w/2+2,right:right-s.left-geo.w/2-2,
      top:Math.max(0,s.bottom-top-geo.size-3)};
    if(airborne&&(!pinned||pinned.x!==r.x||pinned.y!==r.y)){
      rail.style.transform='translate3d('+r.x+'px,'+r.y+'px,0)';
      pinned=r;
    }
    return r;
  }
  function openAir(){
    if(airborne||!visible||!shelf.isConnected)return;
    skyLayer.setAttribute('popover','manual');
    try{
      skyLayer.showPopover();
      airborne=true;playfield();
    }catch{skyLayer.removeAttribute('popover')}
  }
  function closeAir(){
    if(!airborne)return;
    airborne=false;pinned=null;
    if(skyLayer.matches(':popover-open'))skyLayer.hidePopover();
    skyLayer.removeAttribute('popover');
    rail.style.removeProperty('transform');
  }
  function release() {
    if(!drag)return;
    const {lead,pointer}=drag;drag=null;
    if(lead.btn.hasPointerCapture(pointer))lead.btn.releasePointerCapture(pointer);
    for(const h of heroes){
      h.btn.removeAttribute('data-lifted');
      if(!h.rotation)h.btn.removeAttribute('data-pin');
    }
    arm();
  }
  function stopMotion(){
    endVisit();cancelWobble();crown.hidden=true;
    if(flightFrame)cancelAnimationFrame(flightFrame);
    flightFrame=lastFrame=0;flights=[];roam=null;closeAir();
    for(const h of heroes){
      h.flight=h.impact=h.glide=null;h.step=null;h.idlePose=null;h.action=null;
      clearRipple(h);clearRecovery(h);clearCrossing(h);h.habit=null;
      h.btn.removeAttribute('data-falling');h.btn.removeAttribute('data-walk');h.btn.removeAttribute('data-pin');
      if(geo&&chosen(h.id)){move(h,h.homeX,h.homeY);tilt(h,0)}
    }
  }
  function clearTimer(){
    if(timer)clearTimeout(timer);timer=0;deadline=0;
  }
  function hide() {
    workspace=null;workspaceOffset=workspaceLeft=0;
    css(shelf,{position:'relative',width:'100%'});shelf.style.removeProperty('translate');shelf.removeAttribute('data-workspace-rim');
    release();stopMotion();clearTimer();cancelEffects();observer.disconnect();shell.disconnect();shelf.remove();visible=false;geo=null;lastLayout='';pane=null;
    for(const h of heroes){h.react=0;h.hover=false}
  }
  function detach(){
    hide();
    input=null;body=null;
  }
  function blocked(){
    return !!body?.closest('[data-question-open="true"],.composer-question-open,[inert],[aria-hidden="true"]');
  }
  // The landing composer has a computer / project strip above the input.
  // It may be a sibling of the visible surface or of an outer drop target.
  // Inspect geometry and roles only. Never inspect the folder or draft text.
  function workspaceBand(surface){
    const root=surface.closest('[data-codex-composer-root]');
    if(api.layer)return root;
    const placement=root?.getAttribute('data-composer-placement');
    const landing=!!placement&&placement!=='thread';
    const r=surface.getBoundingClientRect();
    const reserved=shelf.isConnected&&!workspace?shelf.getBoundingClientRect().height:0;
    const explicit='[data-workspace],[data-composer-workspace],[data-workspace-selector],[data-composer-project],[data-project-picker]';
    for(let p=surface,i=0;p&&i<8&&p!==document.body;i++,p=p.parentElement){
      for(let a=p.previousElementSibling;a;a=a.previousElementSibling){
        if(a===shelf||a.hidden||a.matches('[role=timer],[role=status]'))continue;
        const box=a.getBoundingClientRect();
        if(!box.height||!box.width)continue;
        const gap=r.top-box.bottom;
        if(box.height<16||box.height>110||gap>reserved+32||gap< -48)break;
        if(box.right<r.left+30||box.left>r.right-30||a.querySelector('[role=timer],[contenteditable=true]'))break;
        if(a.matches(explicit)||a.querySelector(explicit))return a;
        if(a.hasAttribute('data-above-composer-portal')&&placement==='thread')break;
        const icons=a.querySelectorAll('svg').length;
        if((landing||!placement||icons>=2)&&box.width>=r.width*.45&&
           (icons>=2||a.matches('button,[role=button]')||a.querySelector('button,[role=button]')))return a;
        break;
      }
      if(p===root&&!landing)break;
      if(p===root?.parentElement)break;
    }
    // Some builds combine the workspace strip and the input in one wrapper.
    if(landing&&root)return root;
    return null;
  }
  function alignWorkspace(surface){
    if(!workspace)return;
    const r=surface.getBoundingClientRect(),row=workspace.getBoundingClientRect();
    const floor=Math.min(r.top,row.height&&row.top<r.top&&r.top-row.top<130?row.top:r.top);
    const s=shelf.getBoundingClientRect();
    const offset=workspaceOffset+floor-s.bottom,left=workspaceLeft+r.left-s.left;
    if(Math.abs(offset-workspaceOffset)>.05||Math.abs(left-workspaceLeft)>.05){
      workspaceOffset=offset;workspaceLeft=left;
      shelf.style.setProperty('translate',left+'px '+offset+'px');
    }
  }
  function place(transition=false){
    const p=prefs(),surface=body.closest('[data-composer-surface-variant]')||body;
    const parent=surface.parentElement;
    if(!p.pets||!parent||blocked()||input?.isConnected!==true||parent===document.body && !testing)return hide();
    const band=workspaceBand(surface),changed=band!==workspace;
    if(changed){
      if(workspace&&workspace!==parent&&workspace!==surface)observer.unobserve(workspace);
      workspace=band;workspaceOffset=workspaceLeft=0;
      shelf.style.removeProperty('translate');
      css(shelf,{position:band?'absolute':'relative',width:'100%'});
      shelf.toggleAttribute('data-workspace-rim',!!band);
      if(band)shelf.style.setProperty('height','0px');
    }
    const r=surface.getBoundingClientRect();
    const bandRect=band?.getBoundingClientRect();
    const floor=bandRect?.height&&r.top-bandRect.top<130?Math.min(bandRect.top,r.top):r.top;
    const width=Math.floor(Math.min(r.width,innerWidth-4)),spare=band?
      Math.floor(Math.min(r.top,floor)-28):innerHeight-r.height-145;
    if(width<148||spare<39||r.bottom<1||r.top>innerHeight)return hide();
    const toyWidth=p.petToy&&width>=244?Math.min(42,Math.floor(width*.12)):0;
    const inset=Math.min(22,Math.round(width*.035)),start=inset+toyWidth+(toyWidth?8:0);
    const room=width-start-inset;
    let stacks=roots(p.petBase);
    let height=Math.max(...stacks.map(g=>g.length));
    if(38*(1+.92*(height-1))>spare){stacks=ids.filter(chosen).map(i=>[i]);height=1}
    const size=Math.max(23,Math.min(({small:49,medium:70,large:96})[p.petSize]||70,
        Math.floor(room/stacks.length-2),Math.floor(spare/(1+.92*(height-1)))));
    const w=size,stride=Math.floor(.92*size),shelfHeight=size+stride*(height-1);
    const lo=start+w/2,hi=width-inset-w/2;
    const key=JSON.stringify([width,stacks,size,lo,hi,p.petX,p.petToy,p.petSize,!!band]);
    const mount=shelf.parentNode!==parent || shelf.nextSibling!==surface;
    if(mount){
      release();stopMotion();
      parent.insertBefore(shelf,surface);
      pane=surface.closest('[data-app-action-timeline-scroll],[data-mcp-app-scroll-host],[data-includes-composer],[data-app-shell-main-pane]');
      observer.disconnect();observer.observe(parent);observer.observe(surface);
      shell.disconnect();
      shell.observe(parent,{attributes:true,childList:true,attributeFilter:['data-question-open','aria-hidden','inert','data-composer-placement']});
      const root=surface.closest('[data-codex-composer-root]');
      if(root&&root!==parent)shell.observe(root,{attributes:true,childList:true,attributeFilter:['data-composer-placement']});
      if(parent!==surface)shell.observe(surface,{attributes:true,attributeFilter:['data-composer-surface-variant','inert']});
    }
    if(band&&(mount||changed))observer.observe(band);
    if(api.layer)rail.style.clipPath=api.layer.clip();
    if(!mount&&!changed&&!transition&&key===lastLayout&&visible){
      alignWorkspace(surface);
      if(airborne){playfield();if(drag?.moved)dragPoint(drag,drag.cx,drag.cy,false)}
      return;
    }
    const moving=transition||drag||flights.length||roam||heroes.some(h=>h.recovery);
    if(!moving&&geo)stopMotion();
    const oldRect=moving?shelf.getBoundingClientRect():null;
    lastLayout=key;visible=true;
    css(shelf,{'height':(band?0:shelfHeight)+'px',width:band?width+'px':'100%'});
    alignWorkspace(surface);
    shelf.style.setProperty('--pet-size',size+'px');
    shelf.style.setProperty('--pet-width',w+'px');
    shelf.toggleAttribute('data-short',size<=40);
    toy.hidden=!toyWidth;
    toy.style.left=inset+'px';toy.style.width=toyWidth+'px';
    const gap=Math.min(w+Math.min(w*.5,26),room/stacks.length);
    const groups=stacks.map((stack,i)=>{
      const id=stack[0],x=p.petX[id];
      const target=x>=0?lo+(hi-lo)*x/1000:stacks.length===1?lo+(hi-lo)*.88:hi-(stacks.length-1-i)*gap;
      return {id,stack,target,home:target,fixed:x>=0};
    }).sort((a,b)=>a.target-b.target||Number(b.fixed)-Number(a.fixed)||a.id-b.id);
    const distance=Math.min(w+3,(hi-lo)/Math.max(1,groups.length-1));
    let last=lo-distance;
    for(const g of groups){g.home=Math.max(last+distance,g.home);last=g.home}
    last=hi+distance;
    for(const g of groups.slice().reverse()){g.home=Math.min(last-distance,g.home);last=g.home}
    geo={size,w,stride,lo,hi,groups,distance,height,width};
    if(height!==4)cancelWobble();
    if(roam){
      const trip=roam,i=groups.findIndex(g=>g.id===trip.group[0].id);
      // Wrapping the input or rearranging another group must not interrupt
      // a visit. Only shorten the route when its available space shrinks.
      if(i<0||groups[i].stack.length!==trip.group.length||groups[i].stack.some((id,d)=>trip.group[d].id!==id)){
        stopRoam(trip.group);
      }else{
        const time=trip.hold||performance.now(),actor=trip.group[0];
        const t=clamp(Math.min((time-trip.start)/1000,trip.duration-(time-trip.start)/1000)/trip.leg,0,1);
        const route=motion.outing(geo,groups[i],{...trip.options,side:trip.side});
        const pose=route.sample(t);
        trip.shift={start:time,x:actor.x-groups[i].home-pose.x,y:actor.y-pose.y};
        trip.path=route;trip.dx=route.dx;
      }
    }
    for(const h of heroes)h.btn.hidden=!chosen(h.id);
    const after=moving?shelf.getBoundingClientRect():null;
    for(const g of groups)g.stack.forEach((i,d)=>{
      const h=heroes[i];h.root=g.id;h.depth=d;
      h.btn.dataset.depth=String(d);
      h.btn.toggleAttribute('data-crown',d===3);
      h.btn.style.zIndex=String(2+d);
      h.homeX=g.home;h.homeY=d*stride;
      if(visiting(h))return;
      if(!moving)move(h,h.homeX,h.homeY);
      else {
        move(h,h.x+oldRect.left-after.left,h.y+after.bottom-oldRect.bottom);
        if(!transition&&!h.flight&&!drag?.moving.includes(h))glideHome(h);
      }
    });
    if(roam)walkFrame(roam.hold||performance.now(),true);
    if(airborne)playfield();
    if(drag?.moved)dragPoint(drag,drag.cx,drag.cy,false);
    if(flights.length)correctFlights();
    focusId=ids.find(chosen);
    if(working)discover(16);
    arm();
  }
  function layout(editor,anchor){
    if(input!==editor || body!==anchor){detach();input=editor;body=anchor}
    place();
  }
  function check() {
    if(!body||!input?.isConnected)return;
    if(!prefs().pets || blocked()){if(visible)hide();return}
    if(!shelf.isConnected || !visible || !shelf.nextSibling?.contains(body)||workspace&&!workspace.isConnected)schedule();
    else if(workspace)alignWorkspace(body.closest('[data-composer-surface-variant]')||body);
    if(lastNight!==night())theme(isDark());
  }
  function move(h,x,y) {
    h.x=x;h.y=y;
    h.btn.style.transform='translate3d('+(x-geo.w/2).toFixed(2)+'px,'+(-y).toFixed(2)+'px,0)';
  }
  // Keep text out of other faces, including when passengers fan out sideways.
  function positionBubbles(){
    if(!geo)return;
    const top=geo.height===4&&!wobble&&!drag&&!flights.length&&!isOpen()&&heroes.find(h=>h.depth===3);
    crown.hidden=!top;
    if(top)crown.style.transform='translate3d('+(top.x-geo.w*.59)+'px,'+(-top.y-geo.size*.82)+'px,0)';
    const left=airborne&&pinned?pinned.left-geo.w/2:0,right=airborne&&pinned?pinned.right+geo.w/2:geo.width;
    const w=geo.w;
    for(const h of heroes) {
      if(!chosen(h.id)||h.signal.hidden)continue;
      const wide=h.signal.textContent.length>1&&h.btn.dataset.pose!=='work';
      const space=wide?Math.min(54,16+h.signal.textContent.length*11):19;
      const limit=w*.33+space;
      const fits=dir=>{
        if(dir===1?right-h.x<limit:h.x-left<limit)return false;
        return !heroes.some(other=>chosen(other.id)&&other!==h&&Math.abs(other.y-h.y-5)<w*.43&&
          (other.x-h.x)*dir>0&&(other.x-h.x)*dir<limit+w*.34);
      };
      const desired=['brace','caught'].includes(h.btn.dataset.pose)?-1:1;
      const side=fits(desired)?desired:fits(-desired)?-desired:0;
      h.btn.toggleAttribute('data-left-badge',side<0);
      h.btn.toggleAttribute('data-right-badge',side>0&&wide);
      h.btn.toggleAttribute('data-hide-badge',!side&&!!drag?.moving.includes(h)&&drag.lead!==h);
    }
  }
  function tilt(h,degrees) {
    if(Math.abs(degrees)<.025)degrees=0;
    if(!degrees&&!h.flight&&!drag?.moving.includes(h))h.btn.removeAttribute('data-pin');
    if(h.rotation===degrees)return;
    h.rotation=degrees;
    h.figure.style.rotate=degrees?degrees.toFixed(2)+'deg':'';
  }
  function resetSpots(){
    release();stopMotion();lastLayout='';
    update({petBase:blank(),petX:blank()});
  }
  function cancelWobble(){
    unstableAt=0;
    if(!wobble)return;
    for(const h of wobble.stack){
      move(h,h.homeX,h.homeY);tilt(h,0);
    }
    wobble=null;arm();
  }
  const canSlip=()=>prefs().petUnsteady&&canRoam()&&physics()&&effects();
  function startTopple(automatic){
    unstableAt=0;
    if(wobble||drag||flights.length||!visible||geo?.height!==4||isOpen()||document.hidden)return;
    const stack=geo.groups[0].stack.map(i=>heroes[i]);
    if(automatic&&(!canSlip()||stack.some(h=>h.asleep||h.hover)||shadow.activeElement===crown))return;
    stopRoam(stack);endVisit();
    for(const h of stack){
      disconnect(h);h.habit=null;h.prevClick=0;
      move(h,h.homeX,h.homeY);tilt(h,0);
      if(h.asleep)resetRhythm(h,Date.now());
    }
    const side=stack[0].x>geo.width/2?-1:1;
    crown.hidden=true;
    if(!physics()||!effects()){scatter(stack,side);return}
    wobble={start:performance.now(),stack,side};
    for(const h of stack)if(poses())art.prime(art.key(h.id,'recover0'));
    tickMotion();arm();
  }
  function wobbleFrame(now){
    const {start,stack,side}=wobble;
    const t=clamp((now-start)/740,0,1);
    // A small correcting lean first, then the upper layers tip past balance.
    const lean=side*Math.sin(t*2.5*Math.PI)*(.2+.8*t)*motion.smooth(Math.min(1,t*7));
    for(const [depth,h] of stack.entries()){
      const weight=depth/3;
      const x=clamp(h.homeX+lean*geo.w*.38*weight,geo.w/2,geo.width-geo.w/2);
      move(h,x,h.homeY-geo.size*.05*weight*lean*lean);
      tilt(h,lean*(depth===0&&h.id===3?0:2+weight*11));
    }
    if(t<1)return true;
    wobble=null;scatter(stack,side);return false;
  }
  function scatter(stack,side){
    if(!geo||geo.height!==4)return;
    const {lo,hi,w}=geo,origin=stack[0].homeX;
    const coords=blank(),rim={lo,hi,gap:w+5,centres:[origin]};
    // Pick open destinations before launching. A sibling passes through a
    // different layer in flight without snapping back onto a former support.
    for(const [depth,h] of stack.entries()){
      const dir=depth%2?side:-side;
      const aim=origin+dir*w*(depth===3?2.68:1.28);
      const x=depth?motion.openSpot(aim,rim,dir):origin;
      if(depth)rim.centres.push(x);
      coords[h.id]=Math.round(1000*clamp((x-lo)/Math.max(1,hi-lo),0,1));
    }
    update({petBase:blank(),petX:coords});
    place(true);
    if(!geo||!visible)return;
    const animate=physics()&&effects();
    const field=playfield();
    for(const [depth,h] of stack.entries()){
      const dir=Math.sign(h.homeX-h.x)||-side;
      if(!animate){
        move(h,h.homeX,h.homeY);tilt(h,0);
      }else if(!depth){
        glideHome(h);
        startRecovery(h,-side,.48,performance.now(),field);
      }else{
        launch([h],{x:dir*(220+depth*110),y:150+depth*68},null,false,{scatter:true});
      }
    }
    nextIdle=Date.now()+interval(5400);
    nextVisit=Math.max(nextVisit,Date.now()+6000);
    arm();
  }
  function tickMotion(){
    if(!flightFrame&&visible&&!isOpen()&&!disposed&&!document.hidden)flightFrame=requestAnimationFrame(onMotionFrame);
  }
  function glideHome(h){
    const distance=Math.hypot(h.x-h.homeX,h.y-h.homeY);
    if(distance<.5||reduced.matches||isOpen()||!visible){
      h.glide=null;move(h,h.homeX,h.homeY);tilt(h,0);return;
    }
    h.glide={x:h.x,y:h.y,angle:h.rotation,start:performance.now(),duration:clamp(120+distance*1.35,150,420)};
    tickMotion();
  }
  const visiting=h=>!!roam?.group.includes(h);
  function stopRoam(keep=[]){
    if(!roam)return;
    if(keep.length&&!keep.some(visiting))return;
    const rolling=roam;roam=null;
    for(const h of rolling.group){
      clearCrossing(h);
      h.btn.removeAttribute('data-walk');h.step=null;h.idlePose=null;
      if(!keep.includes(h)&&!h.flight)glideHome(h);
    }
    arm();
  }
  function disconnect(h){
    if(h.ripple){move(h,h.x,h.y+(h.ripple.offset||0));clearRipple(h)}
    if(h.recovery){move(h,h.x+h.recovery.dx,h.y+h.recovery.dy);clearRecovery(h)}
    if(h.flight){
      const flight=h.flight;
      flight.parts=flight.parts.filter(p=>p.h!==h);
      if(!flight.parts.length)flights=flights.filter(f=>f!==flight);
    }
    h.flight=h.impact=h.glide=null;h.react=0;h.action=null;
    h.btn.removeAttribute('data-falling');
  }
  // Hands have left the pet, but no station or supporting partner has been
  // chosen yet. Only an actual descending contact can create a stack.
  function surfaces(exclude=[]){
    const platforms=[];
    for(const g of geo.groups){
      const i=g.stack.findLast(i=>!heroes[i].flight&&!exclude.includes(heroes[i])&&!drag?.moving.includes(heroes[i]));
      if(i===undefined)continue;
      const target=heroes[i];
      if(target.crossing||(target.recovery&&!target.recovery.solid))continue;
      platforms.push({target,x:target.x,y:target.y+geo.stride,radius:geo.w*.485});
    }
    return platforms;
  }
  function rim(moving){
    return {lo:geo.lo,hi:geo.hi,gap:geo.w+3,
      centres:geo.groups.filter(g=>!moving.includes(heroes[g.id])).map(g=>g.home)};
  }
  function drop(d,v){
    const h=d.lead,field=playfield();
    const arc=motion.toss(h,v,field,geo.size,rim(d.moving));
    const sameColumn=surfaces(d.moving).filter(p=>Math.abs(p.x-h.x)<=p.radius)
      .sort((a,b)=>Math.abs(a.x-h.x)-Math.abs(b.x-h.x))[0];
    // Deliberately placing a friend directly on another's body still works.
    // A moving throw never uses this assist, even when the column is occupied.
    if(!physics()||(!arc.vx&&Math.abs(v.y)<275&&sameColumn&&h.y<sameColumn.y)){
      commit(h,h.x,sameColumn?.target,d.moving);
      return;
    }
    launch(d.moving,v,null,false,{cast:arc});
  }
  function touch(f,hit,now){
    const moving=f.parts.map(p=>p.h);
    // A hard vertical drop that just grazes a shoulder can nudge one
    // neighbour. Nothing propagates, even if two neighbours are in reach.
    if(!f.bumped&&!hit.target&&f.lead.id!==3&&effects()&&hit.vy< -720&&Math.abs(hit.vx)<-hit.vy*.48){
      const near=singleBodies().map(h=>({h,d:Math.abs(hit.x-h.x)}))
        .filter(o=>o.d<=geo.size*.93).sort((a,b)=>a.d-b.d)[0];
      if(near){
        const strength=clamp(-hit.vy/1550,.35,1);
        const height=Math.min(playfield().top,geo.size*strength*(.38-.22*near.d/geo.size));
        if(near.h.id===3){
          startRecovery(near.h,Math.sign(near.h.x-hit.x)||1,strength,now,playfield());
        }else if(height>1){
          pulse(near.h,now,height);
          react(near.h,'dizzy',570);
        }
      }
    }
    flights=flights.filter(o=>o!==f);
    for(const h of moving)h.flight=null;
    const coast=hit.target||hit.returning?0:clamp(hit.vx*.043,-geo.w*.72,geo.w*.72);
    commit(f.lead,hit.x+coast,hit.target,moving,{x:hit.vx,y:hit.vy},{hit,now});
  }
  function launch(moving,velocity,target=null,quiet=false,air=null){
    if(!moving.length)return;
    const lead=moving[0];
    for(const h of moving)disconnect(h);
    if(!physics()||document.hidden||isOpen()||!visible){
      for(const h of moving){move(h,h.homeX,h.homeY);tilt(h,0)}
      if(!quiet&&!isOpen()&&!document.hidden)land({lead,target,parts:moving.map(h=>({h})),plan:{impact:0}},performance.now());
      if(!flights.length&&!drag)closeAir();
      arm();return;
    }
    openAir();
    const field=playfield(),start=performance.now();
    const to={x:lead.homeX,y:lead.homeY};
    const plan=air?.cast||(air?.hit?motion.rebound(lead,to,air.hit,prefs().petDrop,field.top,geo.size):
      motion.plan(lead,to,velocity,prefs().petDrop,field.top,geo.size));
    const f={lead,plan,start,target,quiet,contact:0,x:lead.homeX,y:lead.homeY,parts:[],vx:velocity.x,scatter:!!air?.scatter};
    if(air?.cast){
      f.free=true;f.last=-1;f.field=field;
      if(effects()&&poses()&&moving.length===1&&Math.abs(plan.vx)>250)art.prime(art.key(lead.id,'sitdown'));
    }
    for(const h of moving){
      h.flight=f;h.btn.setAttribute('data-falling','');
      if(!quiet&&poses()){
        art.prime(art.key(h.id,'land0'));
        art.prime(art.key(h.id,'air0'));
        h.action=air?.hit?'land1':'air0';
      }
      const dx=h.x-lead.x,dy=h.y-lead.y;
      f.parts.push({h,angle:Math.atan2(dx,dy),radius:Math.hypot(dx,dy),rotation:h.rotation});
    }
    flights.push(f);
    if(air?.hit){
      land(f,air.now);f.contact=1;
      if(!quiet&&lead.id===3&&!target&&effects())whaleRipple(f,air.now);
    }
    tickMotion();arm();
  }
  function correctFlights(){
    for(const f of flights.slice()){
      if(f.free){
        const field=playfield();
        const old=f.field;
        if(old.left!==field.left||old.right!==field.right||old.top!==field.top){
          const v=f.plan.at(Math.max(0,(performance.now()-f.start)/1000));
          f.plan=motion.toss(f.lead,{x:v.vx,y:v.vy},field,geo.size,rim(f.parts.map(p=>p.h)),true);
          f.field=field;f.start=performance.now();f.last=-1;
        }
        continue;
      }
      if(Math.abs(f.lead.homeX-f.x)<.5&&Math.abs(f.lead.homeY-f.y)<.5)continue;
      const moving=f.parts.map(p=>p.h).filter(h=>chosen(h.id));
      const elapsed=Math.max(0,(performance.now()-f.start)/1000),a=f.plan.at(elapsed),b=f.plan.at(elapsed+.01);
      if(moving.length)launch(moving,{x:(b.x-a.x)*100,y:(b.y-a.y)*100},f.target,f.quiet||!!f.contact,{scatter:f.scatter});
    }
  }
  function land(f,now){
    const {target,parts,lead,plan}=f;
    if(f.quiet)return;
    const group=geo.groups.find(g=>g.id===lead.root);
    const chain=group?group.stack.map(i=>heroes[i]):parts.map(p=>p.h);
    const strength=clamp(plan.impact/1420,.2,1);
    const tower=chain.length===4;
    if(target){
      for(const h of chain){
        if(h.depth>=lead.depth)continue;
        const lag=(lead.depth-h.depth-1)*44;
        if(h.recovery?.solid)clearRecovery(h);
        if(physics()&&!h.flight&&h.id!==3)h.impact={start:now+lag,weight:strength,sign:h.depth%2?-1:1,carrying:true};
        react(h,h===target?'caught':'brace',1230+lag);
      }
    }
    for(const {h} of parts){
      if(physics()){
        const plant=plan.plant||.095;
        const final=plan.contacts?.length>1?plan.contacts.at(-1)-plan.time:plant;
        h.impact={start:now+Math.max(0,h.depth-lead.depth)*29,weight:strength,sign:h.id%2?-1:1,
          carrying:false,plant,final,heavy:strength>.47&&h===parts.at(-1).h,
          duration:Math.max(.49,final+.235)};
      }
      react(h,target?(h.depth===3?'crown':'perch'):'landed',target?1340:875);
    }
    if(target&&tower)burst(chain.at(-1),true);
    else if(target||strength>.46)burst(lead);
    if(physics())tickMotion();
  }
  // A single travelling pulse for DeepSeek's first contact with the input
  // rim. Its bounces, stacked landings and other pets cannot start a pulse.
  function whaleRipple(f,now){
    const origin=f.lead.x,amplitude=clamp(f.plan.impact/1490,.18,1);
    for(const g of geo.groups){
      const dist=Math.abs(g.home-origin),base=heroes[g.id];
      const attenuation=1-.54*clamp(dist/Math.max(geo.size,geo.width*.87),0,1);
      const wave=geo.size*(.048+.32*amplitude)*attenuation;
      const headroom=Math.max(0,playfield().top-base.y-(g.stack.length-1)*geo.stride);
      for(const i of g.stack){
        const h=heroes[i];
        if(i===3||h.flight&&h.flight!==f||drag?.moving.includes(h))continue;
        const height=Math.min(headroom,wave*(h.flight===f ? .58 : 1));
        if(height<1)continue;
        pulse(h,now+18+Math.min(300,dist*.43)+(h.flight===f?40*h.depth:0),height);
      }
    }
    tickMotion();
  }
  function pulse(h,at,height){
    h.ripple={at,height,span:Math.sqrt(8*height/1740)*1000,offset:0};
    h.btn.setAttribute('data-ripple','');
  }
  // Only a planted, unstacked body can be knocked down. A throw cannot
  // derail a walk, push over a tower, or knock down the same friend twice.
  function singleBodies(){
    return geo.groups.filter(g=>g.stack.length===1).map(g=>heroes[g.id])
      .filter(h=>!h.flight&&!h.glide&&(!h.recovery||h.recovery.solid)&&!h.impact&&!h.ripple&&!visiting(h)&&!drag?.moving.includes(h));
  }
  function startRecovery(h,sign,weight,now,field,landed=false){
    // DeepSeek is a solid obstacle. Only her eyes, chopsticks and tail react.
    const solid=h.id===3,fixed=!poses();
    const height=solid||landed?0:Math.min(field.top,geo.size*(.08+weight*.19));
    const slide=solid?0:Math.min(Math.max(0,sign*((sign>0?field.right:field.left)-h.x)),geo.size*(.09+weight*.14));
    wake(h);h.react=h.prevClick=0;
    h.recovery={start:now,landed:now+Math.sqrt(8*height/1800)*1000,sign,weight,dx:0,dy:0,
      solid,fixed,height,slide,assistAt:null,frame:null,pose:null,settled:solid};
    h.btn.toggleAttribute('data-tumble',!solid);
    if(!fixed)art.prime(art.key(h.id,'recover0'));
    recoveryPose(h,now);
    tickMotion();arm();
  }
  function knock(f,hit,now,field){
    const h=hit.target,sign=hit.dir,speed=Math.abs(hit.vx);
    const weight=clamp(speed/1110,.32,1);
    startRecovery(h,sign,weight,now,field);
    // DeepSeek takes no momentum. Send the thrower back a little farther.
    const outgoing=h.id===3?{x:-sign*clamp(speed*.53,170,560),y:225+145*weight}:
      {x:-sign*clamp(speed*.34,115,408),y:185+133*weight};
    f.bumped=true;f.start=now;f.last=-1;f.vx=outgoing.x;
    f.parts[0].rotation=f.lead.rotation;
    f.plan=motion.toss(hit,outgoing,field,geo.size,rim([f.lead]),true);
    arm();
  }
  function helpHint(h,waiting){
    if(waiting===h.btn.hasAttribute('data-await-help'))return;
    h.btn.toggleAttribute('data-await-help',waiting);
    h.btn.setAttribute('aria-label',waiting?'Gemini 趴在地上，点一下扶她起来，也可以拖动她':h.label);
    h.finger.textContent=waiting?'点一下扶起':names[h.id]+' · '+look(h.id)[1];
  }
  function clearRecovery(h){
    if(!h.recovery)return;
    h.recovery=null;h.figure.style.removeProperty('translate');
    h.btn.removeAttribute('data-tumble');h.btn.removeAttribute('data-recovery');
    helpHint(h,false);tilt(h,0);
  }
  // Click to help. A press followed by a drag remains an ordinary pickup.
  // Do not allow the helping click to count toward the double-click sticker.
  function helpUp(h){
    const a=h.recovery;
    if(!a)return false;
    if(h.id===1&&!a.fixed&&a.assistAt==null){
      const elapsed=performance.now()-a.landed;
      if(elapsed<art.waitForHelp){
        a.assistAt=Math.max(390,elapsed);
        helpHint(h,false);wake(h);arm();
      }
    }
    h.prevClick=0;
    return true;
  }
  // Once the initial impulse settles, switch sprites only on keyframes.
  // Gemini can wait for help without a ten-second animation-frame loop.
  function recoveryPose(h,now){
    const a=h.recovery,t=now-a.landed;
    const stage=art.recovery(h.id,t,a.assistAt,a.fixed);
    if(!stage){clearRecovery(h);return Infinity}
    if(a.frame!==stage.frame||a.pose!==stage.pose){
      a.frame=stage.frame;a.pose=stage.pose;
      h.btn.dataset.recovery=a.pose;
    }
    helpHint(h,h.id===1&&!a.fixed&&a.assistAt==null&&t>=145&&t<art.waitForHelp);
    const next=a.assistAt!=null&&t<a.assistAt?Math.min(a.assistAt,stage.until):stage.until;
    return Math.max(1,next-t);
  }
  function recoveryMotion(h,now){
    const a=h.recovery;
    if(a.settled)return false;
    const down=(now-a.landed)/1000;
    const u=clamp((now-a.start)/Math.max(a.landed-a.start,1),0,1);
    a.dy=4*u*(1-u)*a.height;
    a.dx=a.sign*a.slide*motion.smooth(u)*(1-motion.smooth(clamp((down-.22)/.52,0,1)));
    if(down>=.74){
      a.settled=true;a.dx=a.dy=0;h.figure.style.removeProperty('translate');tilt(h,0);
      return false;
    }
    h.figure.style.translate=a.dx.toFixed(2)+'px '+(-a.dy).toFixed(2)+'px';
    const angle=down<0?Math.sin(Math.PI*u*.8)*15:9*Math.exp(-10*down)*Math.cos(24*down);
    tilt(h,angle*a.weight*a.sign);
    return true;
  }
  function clearRipple(h){
    if(!h.ripple)return;
    h.ripple=null;h.btn.style.removeProperty('translate');h.btn.removeAttribute('data-ripple');
  }
  function rippleFrame(h,now){
    const r=h.ripple,t=(now-r.at)/r.span;
    if(t>=1){clearRipple(h);return false}
    if(t>=0){
      r.offset=4*t*(1-t)*r.height;
      h.btn.style.translate='0 '+(-r.offset).toFixed(2)+'px';
    }
    return true;
  }
  function onMotionFrame(now){
    flightFrame=0;
    if(!visible||!geo||disposed||document.hidden||isOpen())return;
    const dt=Math.min(.05,Math.max(0,(now-(lastFrame||now-16))/1000));
    lastFrame=now;
    let more=false;
    if(wobble&&wobbleFrame(now))more=true;
    if(social&&visitFrame(now))more=true;
    const field=airborne?playfield():null;
    if(drag?.moved&&field){
      const d=drag;
      if(!d.latched||d.turn||d.originX!==field.x||d.originY!==field.y)dragPoint(d,d.cx,d.cy,false);
      const speed=motion.velocity(d.samples,now);
      const wanted=reduced.matches?0:clamp(speed.x*.012-d.sign*9,-26,21);
      const {angle,velocity}=motion.swing(d.swing,d.swingV,wanted,dt);
      d.swing=angle;d.swingV=velocity;
      for(const [i,h] of d.moving.entries())tilt(h,d.swing*(i%2?-.44:1));
      more=!d.latched||!!d.turn||Math.abs(d.swing-wanted)>.035||Math.abs(d.swingV)>.06||Math.abs(speed.x)>1;
    }
    for(const f of flights.slice()){
      const t=Math.max(0,(now-f.start)/1000);
      const hit=f.free?f.plan.meet(surfaces(),f.last):null;
      const side=hit&&!f.bumped&&Math.abs(f.vx)>400&&f.parts.length===1&&effects()&&
        f.plan.sideHit(singleBodies(),f.last,Math.min(t,hit.time));
      const contact=hit&&t>=hit.time;
      const p=side||(contact?hit:f.plan.at(t));
      if(hit){p.phase=hit.time?clamp(t/hit.time,0,1):1;f.last=t}
      const firstContact=p.contact&&!f.contact;
      if(firstContact)land(f,now);
      if(p.contact!==f.contact){f.contact=p.contact;arm()}
      const mix=motion.smooth(p.phase);
      for(const [index,{h,angle,radius,rotation}] of f.parts.entries()){
        if(!f.quiet&&!p.contact&&poses()){
          const action=art.inAir(t,hit?.time??f.plan.time,p.vy??0);
          if(h.action!==action){h.action=action;arm()}
        }
        // Unfold through an arc, retaining the separation of carried members.
        const reach=radius*(1-mix)+(f.free?index*geo.stride:h.homeY-f.y)*mix;
        const turn=angle*(1-mix);
        const dy=Math.min(reach*Math.cos(turn),field.top-p.y);
        const dx=Math.sign(turn)*Math.sqrt(Math.max(0,reach*reach-dy*dy));
        const x=p.x+dx+(f.free?0:h.homeX-f.x)*mix;
        const y=p.y+dy;
        move(h,clamp(x,field.left,field.right),clamp(y,0,field.top));
        if(!p.contact)tilt(h,rotation*(1-mix)+Math.sin(p.phase*Math.PI)*clamp(-(p.vx??f.vx)*.005,-8,8));
        if(p.done){
          h.flight=null;h.btn.removeAttribute('data-falling');
          move(h,h.homeX,h.homeY);if(!h.impact)tilt(h,0);
        }
      }
      if(f.scatter&&firstContact&&f.lead.id===3&&effects())whaleRipple(f,now);
      if(f.scatter&&p.done&&effects()){
        const h=f.lead;
        h.impact=null;h.action=null;
        startRecovery(h,Math.sign(f.vx)||1,.44,now,field,true);
      }
      if(side){knock(f,side,now,field);more=true;continue}
      if(contact){touch(f,hit,now);more=true;continue}
      if(p.done){flights=flights.filter(item=>item!==f);arm()}else more=true;
    }
    if(airborne&&!drag?.moved&&!flights.length)closeAir();
    for(const h of heroes){
      if(h.ripple&&rippleFrame(h,now))more=true;
      if(h.recovery&&recoveryMotion(h,now))more=true;
      if(h.glide&&!h.flight){
        const a=h.glide,t=clamp((now-a.start)/a.duration,0,1),k=1-motion.smooth(t);
        move(h,h.homeX+(a.x-h.homeX)*k,h.homeY+(a.y-h.homeY)*k);
        tilt(h,a.angle*k);
        if(t>=1)h.glide=null;else more=true;
      }
      if(h.impact){
        const a=h.impact,t=(now-a.start)/1000;
        if(t>=(a.duration||.51)){
          if(h.action){h.action=null;arm()}
          h.impact=null;tilt(h,0);
          if(!h.flight&&!h.glide)move(h,h.homeX,h.homeY);
        }else{
          if(!a.carrying&&poses()){
            const action=art.onGround(t,a);
            if(h.action!==action){h.action=action;arm()}
          }
          if(t>=0){
            const wave=Math.exp(-7.8*t)*Math.sin(30*t)*a.weight;
            tilt(h,wave*a.sign*(a.carrying?10:7));
            if(!h.flight&&!h.glide&&a.carrying){
              const down=h.depth?Math.max(0,wave)*geo.size*.09:0;
              move(h,h.homeX+wave*a.sign*3.8,h.homeY-down);
            }
          }
          more=true;
        }
      }
    }
    if(roam&&!roam.hold){walkFrame(now);if(roam)more=true}
    positionBubbles();
    if(more)tickMotion();else lastFrame=0;
  }
  function commit(h,x,target,moving=[h],velocity={x:0,y:0},landing=null){
    if(!geo)return;
    const a=prefs(),coords=a.petX.slice(),bases=blank();
    // Rebuild from the visible stacks. This also drops invalid or circular links.
    for(const g of geo.groups)g.stack.forEach((i,d)=>{if(d)bases[i]=g.stack[d-1]});
    const previous=bases[h.id];
    bases[h.id]=target?.id??-1;
    const normalize=x=>Math.round(1000*clamp((x-geo.lo)/Math.max(1,geo.hi-geo.lo),0,1));
    for(const g of geo.groups)if(!moving.includes(heroes[g.id]))coords[g.id]=normalize(g.home);
    coords[h.id]=normalize(target?x:motion.openSpot(x,rim(moving),Math.sign(velocity.x)));
    if(target){
      const anchor=heroes[target.root];
      coords[anchor.id]=normalize(visiting(target)?anchor.x:anchor.homeX);
      if(visiting(target))stopRoam(roam.group);
    }
    const stack=roots(bases).find(g=>g.includes(h.id))||[h.id];
    const newTower=target&&stack.length===4&&geo.height<4;
    update({petBase:bases,petX:coords});
    discover(3);
    if(coords[h.id]<36)discover(5);
    if(coords[h.id]>964)discover(6);
    if(previous>=0&&!target)discover(23);
    if(target){
      if(stack.length>=2)discover(21);
      if(stack.length===4)discover(22);
    }
    place(true);
    if(!visible||!geo)return;
    for(const other of heroes){
      if(!chosen(other.id)||moving.includes(other)||other.flight||drag?.moving.includes(other)||visiting(other))continue;
      if(!other.impact)glideHome(other);
    }
    if(previous>=0&&target?.id!==previous&&!heroes[previous].flight){
      const base=heroes[previous];
      react(base,'relief',970);
      if(physics())hop(base.figure,Math.min(8,geo.size*.115));
    }
    launch(moving,velocity,target,false,landing);
    // One draw for a newly completed stack, never on reload or resize.
    unstableAt=newTower&&geo.height===4&&canSlip()&&Math.random()<.2?Date.now()+4300+Math.random()*2300:0;
    nextIdle=Date.now()+interval(3600);
    arm();
  }
  function begin(e,h){
    if(e.button!==0||!e.isPrimary||drag||!geo)return;
    e.preventDefault();e.stopPropagation();
    cancelWobble();
    const stack=geo.groups.find(g=>g.id===h.root)?.stack;
    if(!stack)return;
    if(stack.some(id=>heroes[id].socialFrame))endVisit();
    const moving=[];
    for(const id of stack.slice(stack.indexOf(h.id))){
      if(heroes[id].flight!==h.flight)break;
      moving.push(heroes[id]);
    }
    const caught=moving.some(o=>o.flight);
    for(const item of moving){
      if(!item.recovery)disconnect(item);
      // Freeze exactly what is on screen, even during a work or idle pose.
      item.grabLook=item.figure.dataset.loaded||item.figure.dataset.source||look(item.id)[0];
    }
    const s=shelf.getBoundingClientRect();
    const hit={lead:h,moving,px:e.clientX,py:e.clientY,cx:e.clientX,cy:e.clientY,
      grabX:e.clientX-s.left-h.x,grabY:s.bottom-e.clientY-h.y,sourceY:h.y,
      pointer:e.pointerId,moved:false,caught,asleep:h.asleep,samples:[],swing:h.rotation,swingV:0,side:0};
    hit.sign=hit.grabX< -geo.w*.11?-1:1;
    hit.start=Date.now();hit.held=false;
    drag=hit;
    h.btn.setPointerCapture(e.pointerId);
    motion.track(hit.samples,e.clientX,-e.clientY,performance.now());
    if(caught)dragPoint(hit,e.clientX,e.clientY,false);
    wake(h);
  }
  function takeOverRecovery(d){
    const a=d.lead.recovery;
    if(!a)return;
    d.grabX-=a.dx;d.grabY-=a.dy;
    disconnect(d.lead);
  }
  function dragPoint(d,cx,cy,track=true){
    if(!geo||!visible)return;
    d.cx=cx;d.cy=cy;
    if(!d.moved){
      d.moved=true;
      endVisit();
      takeOverRecovery(d);
      stopRoam(d.moving);
      openAir();
      art.attach(d,poses());
      for(const h of d.moving)h.btn.setAttribute('data-lifted','');
    }
    const field=playfield();
    d.originX=field.x;d.originY=field.y;
    // Settle into a collar hold instead of snapping the pointer or body.
    const now=performance.now();
    const p=reduced.matches?1:motion.smooth(clamp((now-d.pin.start)/145,0,1));
    d.latched=p===1;
    const x=clamp(cx-field.x-(d.grabX*(1-p)+d.pin.x*geo.size*p),field.left,field.right);
    const y=clamp(field.y-cy-(d.grabY*(1-p)+d.pin.y*geo.size*p),0,field.top);
    if(y-d.sourceY>geo.size*.6)discover(4);
    if(track)motion.track(d.samples,cx,-cy,now);
    const span=(d.moving.length-1)*geo.stride,left=x-field.left,right=field.right-x;
    const room=d.side===1?right:left,other=d.side===1?left:right;
    if(!d.turn&&field.top-y>=span)d.side=0;
    else if(!d.side)d.side=right>=left?1:-1;
    else if(!d.turn&&room<span+geo.w*1.45&&other>room+geo.w*.65){
      d.side=-d.side;
      if(!reduced.matches&&y>=span&&field.top-y<span*.9)d.turn={start:now};
    }
    const turn=d.turn?clamp((now-d.turn.start)/285,0,1):1;
    if(turn===1)d.turn=null;
    const points=motion.carry(x,y,d.moving.length,field,geo.stride,d.side,turn);
    d.moving.forEach((h,i)=>move(h,points[i].x,points[i].y));
    positionBubbles();
    if(track)tickMotion();
    if(d.lead.btn.dataset.pose!=='lift')arm();
  }
  function shift(e){
    if(!drag||e.pointerId!==drag.pointer||!geo)return;
    e.preventDefault();e.stopPropagation();
    if(!drag.moved&&Math.hypot(e.clientX-drag.px,e.clientY-drag.py)<4)return;
    const raw=e.getCoalescedEvents?.();
    if(raw?.length>1){
      const now=performance.now();
      for(const p of raw){
        const t=now-Math.max(0,e.timeStamp-p.timeStamp);
        if(t>drag.samples.at(-1).t&&t<now)motion.track(drag.samples,p.clientX,-p.clientY,t);
      }
    }
    dragPoint(drag,e.clientX,e.clientY);
  }
  function end(e){
    if(!drag||e.pointerId!==drag.pointer)return;
    e.stopPropagation();
    if(e.type!=='pointerup'){cancel();return}
    const d=drag;
    if((d.moved||Math.hypot(e.clientX-d.px,e.clientY-d.py)>=4)&&(e.clientX!==d.cx||e.clientY!==d.cy)){
      dragPoint(d,e.clientX,e.clientY);
    }
    release();
    if(d.moved){
      d.lead.prevClick=0;
      drop(d,motion.velocity(d.samples,performance.now()));
    }else{
      if(helpUp(d.lead))return;
      for(const h of d.moving)if(!visiting(h))glideHome(h);
      if(d.held)react(d.lead,'happy',800);
      else greet(d.lead,d.asleep);
    }
  }
  function cancel(){
    if(!drag)return;
    const d=drag;release();
    if(d.moved&&geo)launch(d.moving,{x:0,y:0},null,true);
    else if(geo)for(const h of d.moving)if(!visiting(h)&&!h.recovery)glideHome(h);
  }
  function keys(e,h){
    if(!geo)return;
    e.stopPropagation();
    if(e.key==='Escape'){cancel();return}
    if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'){e.preventDefault();selected=h.id;show('pets');return}
    if(!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Home'].includes(e.key))return;
    e.preventDefault();endVisit();cancelWobble();wake(h);
    if(drag)return;
    if(e.key==='Home'){resetSpots();return}
    if(e.key==='ArrowDown'&&!h.depth)return;
    const g=geo.groups.find(g=>g.id===h.root);
    const moving=g.stack.slice(g.stack.indexOf(h.id)).map(i=>heroes[i]);
    stopRoam(moving);
    const other=geo.groups.filter(g=>g.id!==h.root).map(g=>heroes[g.stack.at(-1)]).filter(h=>!h.flight&&(!h.recovery||h.recovery.solid))
        .sort((a,b)=>Math.abs(a.x-h.x)-Math.abs(b.x-h.x))[0];
    if(e.key==='ArrowUp'){if(other)commit(h,h.x,other,moving);else cycle(h);return}
    commit(h,h.x+(e.key==='ArrowLeft'?-1:1)*(e.key==='ArrowDown'?geo.size:24),null,moving);
  }
  for(const h of heroes){
    const b=h.btn;
    listen(b,'pointerdown',e=>begin(e,h));
    listen(b,'pointermove',shift);
    listen(b,'pointerenter',()=>{h.hover=true;if(roam?.group.includes(h))roam.hold=performance.now()});
    listen(b,'pointerleave',()=>{h.hover=false;if(roam?.group.includes(h)&&roam.hold){roam.start+=performance.now()-roam.hold;roam.hold=0;tickMotion()}});
    for(const kind of ['pointerup','pointercancel','lostpointercapture'])listen(b,kind,end);
    listen(b,'click',e=>{e.stopPropagation();e.preventDefault();if(e.detail===0)greet(h,h.asleep)});
    listen(b,'contextmenu',e=>{e.preventDefault();e.stopPropagation();cancel();selected=h.id;show('pets')});
    listen(b,'keydown',e=>keys(e,h));
  }
  for(const kind of ['pointerdown','pointermove','pointerup','mousedown','mouseup','dblclick','contextmenu','click','keydown','keyup','dragstart'])
    listen(shadow,kind,e=>{e.stopPropagation();if(kind==='mousedown'||kind==='dragstart')e.preventDefault()});
  listen(window,'blur',cancel);
  listen(window,'keydown',e=>{
    if(drag&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancel()}
  },true);
  listen(window,'scroll',()=>{if(drag?.moved)tickMotion()},true);
  function cancelEffects(){
    for(const a of group.getAnimations({subtree:true}))a.cancel();
  }
  function hop(node,height=10){
    if(!effects()||document.hidden||!visible)return;
    for(const a of node.getAnimations())a.cancel();
    node.animate([{translate:'0 0',offset:0,easing:'cubic-bezier(.25,.85,.4,1)'},{translate:'0 -'+height+'px',offset:.4,easing:'cubic-bezier(.5,0,.8,.5)'},{translate:'0 0',offset:.77},{translate:'0 -2px',offset:.89},{translate:'0 0'}],{duration:490});
  }
  function flake(x,y,style,delay=0){
    const e=flakes[nextFlake++%flakes.length];
    e.getAnimations().forEach(a=>a.cancel());
    const snow=style==='snow',r=Math.random();
    e.textContent=snow?(r>.54?'❄':'•'):'✦';
    e.style.color=snow?(isDark()?'#d9f5ff':'#79b9eb'):colors[style];
    e.style.left=Math.round(x)+'px';e.style.bottom=Math.round(y)+'px';
    e.style.fontSize=(7+6*r)+'px';
    const drift=Math.round((Math.random()-.5)*(snow?32:75));
    const dy=snow?Math.floor(y-3):-10-Math.round(12*r);
    e.animate([{opacity:0,transform:'translate(0,0) rotate(0)'},{opacity:1,offset:.23},{opacity:.94,offset:.65},
      {opacity:0,transform:'translate('+drift+'px,'+dy+'px) rotate(130deg)'}],{duration:snow?940:670,delay,easing:'ease-out'});
  }
  function burst(h,rainbow=false){
    if(!visible||!geo||!effects()||document.hidden||isOpen())return;
    for(let i=0;i<(rainbow?14:5);i++){
      flake(h.x-4+Math.sin(i*5)*geo.w*.54,h.y+geo.size*(.6+Math.random()*.28),rainbow?i%4:h.id,i*30);
    }
  }
  function react(h,kind,duration){
    wake(h);h.mood=kind;h.react=Date.now()+duration;
  }
  function cycle(h){
    const i=h.id;
    selectLook(i,(prefs().petLook[i]+1)%catalog[i].options.length);
    if(i===0)discover(1);
    react(h,'changed',1200);
  }
  function greet(h,asleep){
    if(!h||!geo||helpUp(h))return;
    if(h.socialFrame)endVisit();
    const now=Date.now();
    discover(h.id===0?0:17+h.id);
    if(asleep)discover(13);
    if(now-h.prevClick<410){
      h.prevClick=0;cycle(h);return;
    }
    h.prevClick=now;react(h,'pat',1180);burst(h);
  }
  function clearCrossing(h){
    h.crossing=null;
    h.btn.removeAttribute('data-crossing');
  }
  // The full rim is walkable. Only pausing at the destination needs a free spot.
  function excursion(){
    const now=Date.now();
    nextIdle=now+interval(1850);
    if(!canRoam()||!geo||roam||flights.length||drag||wobble||isOpen())return;
    const all=geo.groups;
    for(let k=0;k<all.length;k++){
      const i=idleCursor=(idleCursor+1)%all.length,g=all[i];
      const group=g.stack.map(i=>heroes[i]);
      if(group.some(h=>h.hover||h.glide||h.impact||h.recovery||h.ripple||h.react>now||h.asleep||h.habit||h.socialFrame||
          (h.id===writerId&&now-lastType<820)||h.napAt-now<8500||shadow.activeElement===h.btn))continue;
      const h=group[0],visits=h.visits||0;
      const options={alternate:visits%2===1,
        enabled:prefs().petIdle==='walk'&&group.length<=2,inset:visits%3===0?0:Math.random()};
      const path=motion.outing(geo,g,options);
      const {dx,side,leg}=path;
      const pause=1.17+Math.random()*.92+(dx?0:.73);
      const kind=(visits+h.id)%4;
      const duration=2*leg+pause;
      if(group.some(actor=>actor.napAt<now+duration*1000+150))continue;
      roam={start:performance.now(),group,dx,leg,hold:0,kind,duration,side,path,options};
      nextIdle=now+duration*1000+interval((working?5100:3850)+Math.random()*3550);
      h.visits=visits+1;
      for(const actor of group){
        actor.btn.setAttribute('data-walk',dx?'walk':'stay');
        actor.idlePose=dx&&!actor.depth?'walk':actor.depth?'ride':'idle';
        actor.step=2;actor.facing=side;
        if(poses()){
          if(dx&&!actor.depth)art.prime(art.key(actor.id,'step0'));
          art.prime(art.key(actor.id,'sit'));
        }
      }
      tickMotion();break;
    }
  }
  function walkFrame(now,relayout=false){
    const trip=roam;
    if(trip.hold&&!relayout)return;
    const {group,dx,leg,duration,kind,side}=trip;
    const time=Math.max(0,(now-trip.start)/1000);
    if(time>=duration){
      for(const h of group){
        clearCrossing(h);
        h.btn.removeAttribute('data-walk');h.idlePose=null;h.step=null;
        move(h,h.homeX,h.homeY);tilt(h,0);
      }
      roam=null;if(airborne&&!drag?.moved&&!flights.length)closeAir();arm();return;
    }
    const t=clamp(Math.min(time,duration-time)/leg,0,1);
    const sample=trip.path.sample(t),back=time>duration-leg;
    const travelling=!!dx&&t<1;
    const distance=Math.abs(back?dx-sample.x:sample.x)/trip.path.cycleLength;
    const phase=distance*2*Math.PI;
    const cross=sample.kind==='pass'?'pass':null;
    const ease=trip.shift?1-motion.smooth(clamp((now-trip.shift.start)/370,0,1)):0;
    const beat=Math.sin(Math.PI*time/duration);
    const envelope=motion.smooth(clamp(Math.min(time,duration-time)/.26,0,1));
    const rest=motion.smooth(clamp((Math.min(time,duration-time)-leg+.16)/.33,0,1));
    for(const [i,h] of group.entries()){
      const old=h.idlePose,frame=h.step;
      if(h.crossing!==cross){
        if(!cross)clearCrossing(h);
        else {h.btn.dataset.crossing=cross;h.crossing=cross}
      }
      // Each gait is sampled by distance, so slowing down at the end of a
      // walk also slows the feet. Passengers ride instead of walking in air.
      h.step=(Math.floor(distance*8+.5)+2)%8;
      h.facing=back?-side:side;
      const still=group.length===1||i===group.length-1;
      const gesture=still?['sit','sit','peek','wave'][(kind+i)%4]:'ponder';
      h.idlePose=travelling?(i?'ride':'walk'):rest>.38?gesture:'idle';
      if((old!==h.idlePose||(travelling&&!i&&frame!==h.step))&&h.react<=Date.now()&&!drag?.moving.includes(h))display(h,h.idlePose);
      const rock=Math.sin(time*3.15-i*.51);
      const tip=still?Math.sin(time*2.55+i*.41)*2.75:rock*1.05;
      const lean=travelling?(h.facing*(.82+.72*Math.sin(phase-i*.62))):tip;
      const sway=dx?0:rock*beat*(i?2.7:1.25);
      const bounce=travelling?Math.cos(phase)**2*geo.size*(poses() ? .005 : .018):
          ((kind===3&&still)?Math.sin(Math.PI*clamp((time-leg)/.62,0,1))**2*geo.size*.068:0);
      const px=h.homeX+sample.x+sway+(trip.shift?.x||0)*ease;
      const py=h.homeY+sample.y+bounce*envelope+(trip.shift?.y||0)*ease;
      move(h,clamp(px,geo.lo,geo.hi),Math.max(0,py));
      tilt(h,lean*envelope+(i ? .75*rock*beat : 0));
    }
  }
  const expressions={
    landed:[4,0,5,0],dizzy:[6,1,7,1],perch:[7,1,5,0],crown:[7,1,8,0],
    brace:[5,0,7,1],caught:[3,1,6,1],happy:[3,1,5,0],pat:[4,1,5,0],
    work:[2,0,1,0],typing:[1,1,2,0],sleep:[4,0,4,0],walk:[2,0,6,1],
    ponder:[5,0,3,0],wave:[4,1,5,0],peek:[7,1,1,1],relief:[3,0,5,1]
  };
  const answers={
    perch:['好高','喵～','坐稳啦','嘿嘿'],caught:['稳了','接到了','好重','撑住'],
    brace:['唔！','喵！','嘿咻','咕噜'],crown:['登顶！','登顶！','登顶！','登顶！'],
    relief:['呼～','喵呜','轻了！','噗噜']
  };
  function endVisit(){
    if(!social)return;
    for(const h of [social.sender,social.receiver]){
      h.socialFrame=null;h.socialFace=0;
    }
    social=null;present.hidden=true;arm();
  }
  function tryVisit(now){
    // Look for a close neighbour, including the next layer of a tower. Never
    // recall a walker, interrupt a recovery or ask a sleeping friend to join.
    nextVisit=now+interval(3250+Math.random()*1400);
    if(drag||wobble||flights.length||now-lastType<820)return;
    const free=h=>chosen(h.id)&&!h.hover&&!h.asleep&&!h.habit&&!h.impact&&!h.glide&&!h.recovery&&
      !h.ripple&&!h.flight&&!visiting(h)&&h.react<=now&&h.napAt>now+3300&&shadow.activeElement!==h.btn;
    const cast=heroes.filter(free);
    if(cast.length<2)return;
    const start=lastSender===-1?Math.floor(Math.random()*4):(lastSender+1)%4;
    for(let offset=0;offset<4;offset++){
      const sender=heroes[(start+offset)%4];
      if(!cast.includes(sender))continue;
      const neighbours=cast.filter(h=>{
        if(sender===h)return false;
        if(sender.root===h.root)return Math.abs(sender.depth-h.depth)===1;
        if(h.depth!==sender.depth)return false;
        return !heroes.some(o=>chosen(o.id)&&o.depth===h.depth&&!visiting(o)&&(o.x-h.x)*(o.x-sender.x)<0);
      });
      if(!neighbours.length)continue;
      const receiver=neighbours[Math.floor(Math.random()*neighbours.length)];
      const stacked=sender.root===receiver.root;
      const face=stacked?(sender.x>geo.width/2?-1:1):Math.sign(receiver.x-sender.x)||1;
      sender.socialFace=face;receiver.socialFace=stacked?face:-face;
      lastSender=sender.id;
      const waveOnly=!stacked&&Math.abs(sender.x-receiver.x)>geo.w*5.5;
      social={sender,receiver,stacked,face,waveOnly,start:performance.now()};
      nextVisit=now+interval(38500+Math.random()*23500);
      if(!waveOnly)art.gift(present,sender.id);
      for(const h of [sender,receiver])art.prime(art.key(h.id,'social0'));
      visitFrame(social.start);tickMotion();return;
    }
  }
  function visitFrame(now){
    const {sender:a,receiver:b,face,stacked,start}=social;
    const beat=art.exchange(now-start,social.waveOnly);
    if(!beat||!chosen(a.id)||!chosen(b.id)||!poses()||!canRoam()||!effects()||!prefs().petSocial){
      endVisit();return false;
    }
    if(a.socialFrame!==beat.sender||b.socialFrame!==beat.receiver){
      a.socialFrame=beat.sender;b.socialFrame=beat.receiver;arm();
    }
    present.hidden=beat.size<=0;
    if(!present.hidden){
      const u=geo.size,t=beat.t,arc=4*t*(1-t),d=Math.max(13,u*.28);
      const from=a.x+face*.28*u,to=b.x+b.socialFace*(t<1 ? .23 : .12+.11*beat.size)*u;
      const x=from+(to-from)*t+(stacked?face*u*.53*arc:0);
      const y=a.y+(b.y-a.y)*t+u*.49+(stacked?0:arc*Math.min(.69*u,Math.abs(b.x-a.x)*.29));
      present.style.width=present.style.height=d+'px';
      present.style.transform='translate3d('+(x-d/2)+'px,'+(-y+d/2)+'px,0) rotate('+
        (face*arc*(t-.5)*82)+'deg) scale('+beat.size+')';
    }
    return true;
  }
  function display(h,pose){
    const normal=look(h.id)[0],variant=expressions[pose==='bounce'?h.mood:pose]?.[h.id];
    const changing=poses()&&!isOpen();
    const switchPose=changing&&variant!==undefined;
    const carried=pose==='lift'||pose==='fall';
    const picture=pose==='sleep'&&!heroes.some(p=>chosen(p.id)&&p.root===h.root&&p.depth>h.depth)?'nap':
      pose==='sit'?'sit':pose==='walk'&&h.step!=null?'step'+h.step:null;
    const pastime=changing&&h.habit&&pose===h.habit.pose?h.habit.beat:null;
    const action=changing&&(h.socialFrame||h.recovery?.frame||((h.flight||h.impact)&&h.action)||pastime?.frame);
    const key=action?art.key(h.id,action):carried&&h.grabLook?h.grabLook:changing&&picture?art.key(h.id,picture):
      switchPose?catalog[h.id].options[variant][0]:normal;
    const reverse=(pose==='walk'&&h.facing>0)||(h.socialFrame&&h.socialFace<0);
    h.figure.style.scale=changing&&reverse?'-1 1':'';
    sticker(h.figure,key);
    const line=setDetail(h.btn,pastime?.detail,prefs().petSignals);
    h.btn.toggleAttribute('data-relaxed',changing&&canRoam()&&(pose==='idle'||pose==='work')&&!visiting(h)&&!h.flight&&!h.impact&&!drag?.moving.includes(h));
    const msg=line||answers[pose]?.[h.id]||({pat:'♥',changed:'✓',sleep:'Zᶻ',typing:'⌨',work:'•••',happy:'✦',
          landed:'♪',dizzy:'★',wave:'♫',ponder:'…',peek:'♡',sob:'呜…',reach:'扶扶',thanks:'谢谢',reassured:'好啦',
          helped:'♥',brave:'没事',unfazed:'嗯？'})[pose];
    const visible=!!msg&&(prefs().petSignals||pose==='pat'||pose==='changed');
    if(h.btn.dataset.pose!==pose||h.signal.textContent!==(msg||'')){
      h.btn.dataset.pose=pose;
      if(visible&&effects()&&!isOpen()&&!document.hidden){
        h.signal.getAnimations().forEach(a=>a.cancel());
        h.signal.animate([{translate:'0 3px',scale:'.75',opacity:0},{translate:'0 -1.5px',scale:'1.07',opacity:1,offset:.58},
                          {translate:'0 0',scale:'1',opacity:1}],{duration:195,easing:'ease-out'});
      }
    }
    h.signal.hidden=!visible;
    if(h.signal.textContent!==(msg||''))h.signal.textContent=msg||'';
  }
  // One shared timer for all badges, sleep and the next idle action.
  function arm(delay=0){
    if(!visible||disposed||document.hidden||isOpen())return;
    const due=Date.now()+delay;
    if(timer&&deadline<=due)return;
    clearTimer();deadline=due;timer=setTimeout(render,delay);
  }
  // Every actor owns a sleep and a hobby clock. An input event, task change,
  // panel dismissal or pat must never wake all four together.
  const rhythms=[
    {awake:57,nap:44,first:5.7,delay:6.8},
    {awake:114,nap:28,first:1.4,delay:5.4},
    {awake:142,nap:39,first:7.8,delay:8.1},
    {awake:80,nap:36,first:3.9,delay:6.1}
  ];
  function nextHabit(h,now,first=false){
    const tempo=rhythms[h.id];
    // Leave the first walker free to set out at her usual pace.
    const initial=h.id===focusId?Math.max(5,tempo.first):tempo.first;
    return now+interval(1000*(first?initial+Math.random()*.85:tempo.delay+Math.random()*4.6));
  }
  function startHabit(h,now){
    // Draw without replacement for each actor. A new round never starts
    // with the routine that just ended, even after a long nap.
    const clips=art.pastimes[h.id];
    if(!h.repertoire.length){
      h.repertoire=Object.keys(clips).filter(name=>clips[name].every(b=>api.frames[art.key(h.id,b.frame)]));
    }
    if(!h.repertoire.length){h.habitAt=Infinity;return}
    const choices=h.repertoire.filter(name=>name!==h.lastHabit);
    const pose=choices[Math.floor(Math.random()*choices.length)]||h.repertoire[0];
    h.repertoire.splice(h.repertoire.indexOf(pose),1);
    h.lastHabit=pose;
    const clip=clips[pose],end=now+clip.at(-1).until;
    h.habit={pose,start:now,end,clip};
    h.habitAt=nextHabit(h,end);
    nextSolo=now+Math.max(1050,interval(1350+Math.random()*380));
  }
  function resetRhythm(h,now){
    const tempo=rhythms[h.id];
    const alone=(prefs().petMask&(prefs().petMask-1))===0;
    h.asleep=false;h.habit=null;
    h.habitAt=nextHabit(h,now,!h.napAt);
    h.napAt=now+1000*((alone?83:tempo.awake)+Math.random()*6);
  }
  function wake(h){
    const now=Date.now();
    if(h)resetRhythm(h,now);
    if(!roam)nextIdle=now+interval(3250+Math.random()*1550);
    arm();
  }
  function routines(now,typing){
    const cast=heroes.filter(h=>chosen(h.id));
    if(!canRoam()){
      for(const h of cast){h.asleep=false;h.habit=null;h.napAt=0}
      return Infinity;
    }
    let sleeping=cast.filter(h=>h.asleep).length;
    const limit=Math.max(1,Math.floor(cast.length/2));
    // A pair with one member busy cannot exchange a gift. Reserve the
    // short lead-in to a visit instead of repeatedly missing one another.
    const reserve=!social&&!typing&&prefs().petSocial&&effects()&&
      cast.filter(h=>!h.asleep&&!h.hover&&!visiting(h)).length===2;
    let next=Infinity;
    for(const h of cast){
      const tempo=rhythms[h.id];
      if(!h.napAt)resetRhythm(h,now);
      if(h.asleep){
        if(now<h.wakeAt){next=Math.min(next,h.wakeAt);continue}
        --sleeping;resetRhythm(h,now);
        if(!cast.some(o=>o.root===h.root&&o.depth>h.depth))h.habit={pose:'sit',end:now+2100+Math.random()*870};
      }
      const busy=h.flight||h.impact||h.glide||h.ripple||h.recovery||h.socialFrame||wobble||drag?.moving.includes(h)||
        visiting(h)||h.react>now||(typing&&h.id===writerId);
      if(now>=h.napAt){
        if(busy||h.hover||(working&&h.id===focusId)||sleeping>=limit){
          h.napAt=now+2800+Math.random()*2200;
        }else{
          sleeping++;h.habit=null;h.asleep=true;
          h.wakeAt=now+1000*(tempo.nap+Math.random()*7);
          next=Math.min(next,h.wakeAt);discover(12);continue;
        }
      }
      next=Math.min(next,h.napAt);
      if(h.habit&&(busy||now>=h.habit.end||!poses()))h.habit=null;
      if(!poses())continue;
      if(!h.habit&&now>=h.habitAt){
        if(busy||h.hover||drag||flights.length||h.napAt<=now+h.habitWindow||cast.filter(o=>o.habit?.clip).length>=2){
          h.habitAt=now+960+Math.random()*920;
        }else if(reserve&&nextVisit-now<h.habitWindow)h.habitAt=Math.max(now,nextVisit)+260+Math.random()*550;
        else if(now<nextSolo)h.habitAt=nextSolo+Math.random()*550;
        else startHabit(h,now);
      }
      if(h.habit?.clip){
        // Sample wall time at the next cel boundary. No continuous paint
        // loop and no replay of missed frames when the client was busy.
        const beat=h.habit.clip.find(b=>b.until>now-h.habit.start);
        h.habit.beat=beat;
        next=Math.min(next,h.habit.start+beat.until);
      }else next=Math.min(next,h.habit?h.habit.end:h.habitAt);
    }
    return next;
  }
  function render(){
    timer=deadline=0;
    if(!visible||!geo||disposed||document.hidden||isOpen())return;
    const now=Date.now(),paintTime=performance.now(),typing=now-lastType<820;
    if(working&&now-lastTask>=120000)working=false;
    if(drag&&!drag.held&&now-drag.start>=350){
      takeOverRecovery(drag);
      drag.held=true;if(drag.lead.id===0)discover(2);drag.lead.btn.setAttribute('data-lifted','');
      art.attach(drag,poses());
    }
    let next=routines(now,typing);
    if(unstableAt){
      if(now>=unstableAt)startTopple(true);
      else next=Math.min(next,unstableAt);
    }
    if(drag&&!drag.held)next=Math.min(next,drag.start+350);
    if(working)next=Math.min(next,lastTask+120000);
    if(typing)next=Math.min(next,lastType+820);
    const idle=!drag&&!wobble&&!flights.length&&heroes.some(h=>chosen(h.id)&&!h.asleep)&&canRoam();
    if(idle&&!social&&poses()&&effects()&&prefs().petSocial&&ids.filter(chosen).length>1){
      if(now>=nextVisit)tryVisit(now);
      next=Math.min(next,nextVisit);
    }
    if(idle&&now>=nextIdle)excursion();
    if(idle)next=Math.min(next,nextIdle);
    for(const h of heroes){
      if(!chosen(h.id))continue;
      if(h.recovery)next=Math.min(next,now+recoveryPose(h,paintTime));
      const reacting=now<h.react,held=(drag?.moved||drag?.held)&&drag.moving.includes(h);
      const flight=h.flight;
      const pose=held?'lift':flight&&!flight.contact?'fall':
        flight?.contact&&!flight.quiet?'bounce':h.recovery?h.recovery.pose:h.socialFrame?'exchange':reacting?h.mood:h.asleep?'sleep':
        visiting(h)?h.idlePose:typing&&h.id===writerId?'typing':
        h.habit?.pose||(working&&h.id===focusId?'work':'idle');
      display(h,pose);
      if(reacting)next=Math.min(next,h.react);
    }
    positionBubbles();
    if(Number.isFinite(next))arm(Math.max(16,next-now));
  }
  const clearReactions=()=>{for(const h of heroes)h.react=0};
  function availableHelper(){
    const free=h=>chosen(h.id)&&!h.flight&&!h.impact&&!h.recovery&&!h.socialFrame&&!wobble&&!visiting(h)&&!drag?.moving.includes(h);
    const now=Date.now();
    return heroes.find(h=>free(h)&&h.react<=now&&!h.asleep&&!h.habit)||heroes.find(h=>free(h)&&h.react<=now&&!h.asleep)||
      (ids.filter(chosen).length===1?heroes.find(free):null);
  }
  listen(document,'input',e=>{
    if(!visible||e.target!==input||document.hidden)return;
    const now=Date.now();lastType=now;
    const writer=availableHelper();writerId=writer?.id??-1;
    if(writer){writer.react=0;resetRhythm(writer,now)}
    arm();discover(7);
    if(prefs().petSnow&&effects()&&now-snowAt>105&&geo){
      snowAt=now;discover(8);
      for(let i=0;i<4;i++)flake(geo.lo+Math.random()*(geo.hi-geo.lo),geo.size*.94+Math.random()*12,'snow',i*47);
    }
  },true);
  listen(document,'visibilitychange',()=>{
    if(document.hidden){cancelPreview();release();stopMotion();clearTimer();cancelEffects()}
    else {schedule();wake()}
  });
  listen(reduced,'change',()=>{lastLayout='';release();stopMotion();cancelEffects();schedule();refreshControls();wake()});
  function onTask(data){
    const now=Date.now(),thread=data.thread_suffix||'',event=data.turn||{};
    const same=lastThread!==null&&thread===lastThread&&!!thread;
    const next=thread+'/'+event.state+'/'+event.at_ms;
    const fresh=ts=>Number.isFinite(ts)&&ts<=now+2000&&now-ts<120000;
    if(taskKey!==next||event.state==='working'&&fresh(data.updated_ms)&&data.updated_ms>lastTask){
      if(lastThread!==thread){working=false;lastTask=0;clearReactions()}
      if(event.state==='working'&&(fresh(event.at_ms)||fresh(data.updated_ms))){
        const starting=!working;
        working=true;
        lastTask=Math.min(now,Math.max(event.at_ms||0,data.updated_ms||0));
        // A live counter refresh is not user input. Continuously resetting
        // nextIdle here used to suppress all visits during long Codex tasks.
        if(visible){discover(16);if(starting)wake(heroes[focusId]);else arm()}
      }else if(event.state==='done'&&same&&taskKey!==next&&fresh(event.at_ms)&&visible){
        working=false;discover(17);
        const helper=availableHelper();
        if(helper){react(helper,'happy',1550);burst(helper,true)}
        else arm();
      }else{working=false;arm()}
      taskKey=next;lastThread=thread;
    }
  }
  function night(){const hour=new Date().getHours();return hour>=18||hour<6}
  let lastNight=null,lastControls='';
  function theme(dark){
    shelf.toggleAttribute('data-dark',dark);
    shelf.dataset.theme=prefs().hue;
    const n=night();
    shelf.toggleAttribute('data-night',n);
    if(n!==lastNight){
      lastNight=n;
      ornaments.forEach(({face},i)=>{if(face)pixelArt(face,i,n)});
      if(prefs().petToy)pixelArt(trinket,prefs().petToy,n);
    }
  }
  function refreshControls(){
    const p=prefs();
    summary.textContent=p.pets?ids.filter(chosen).length+' 位出场':'已关闭';
    for(const i of ids){
      const [key,label]=look(i),h=heroes[i],{card,portrait}=portraits[i];
      card.setAttribute('aria-pressed',String(chosen(i)&&p.pets));
      minis[i].hidden=p.pets&&!chosen(i);
      minis[i].style.opacity=p.pets?'1':'.48';
      sticker(portrait,key);sticker(minis[i],key);
      if(!h.figure.dataset.source||isOpen()||!p.petFaces||!p.pets||!chosen(i))sticker(h.figure,key);
      if(!h.btn.hasAttribute('data-await-help'))h.finger.textContent=names[i]+' · '+label;
    }
    if(section===1)renderChoices();
    help.textContent=p.pets?'双击换贴图，停稳松手叠起来，点彩虹就能推倒。哈吉咪趴着哭时，轻点扶她起来。「原地」保留小动作，「静止」暂停闲时活动。去「'+tabs[4].textContent+'」可以点播。':'打开开关恢复阵容，或点头像让一位伙伴单独出场。';
    modeNote.hidden=effects();
    modeNote.textContent=reduced.matches?'系统已开启减少动态效果，松手直接归位，暂停闲时活动。':'互动特效已关，侧撞、震动、送礼、自动倒塔和粒子特效已暂停。';
    ornaments.forEach(({cell},i)=>cell.setAttribute('aria-pressed',String(i===p.petToy)));
    toyName.textContent=icons[p.petToy];
    toy.title=icons[p.petToy];toy.setAttribute('aria-label',icons[p.petToy]);
    if(p.petToy)pixelArt(trinket,p.petToy,night());
    shelf.toggleAttribute('data-breathe',canRoam()&&poses());
    shelf.toggleAttribute('data-pet-fx',effects());
    previewOverlay.toggleAttribute('data-pet-fx',effects());
    if(!effects())cancelEffects();
    drawBook();
  }
  function refresh(data){
    const p=prefs(),controls=[p.pets,p.petMask,p.petLook,p.petIdle,p.petFrequency,p.petSocial,p.petUnsteady,p.petDrop,p.petFaces,p.petSignals,p.petEffects,p.petToy,p.petSize,p.petSnow].join('/');
    if(frequency!==p.petFrequency){
      frequency=p.petFrequency;
      const now=Date.now();
      nextIdle=now+interval(3510);
      nextVisit=now+interval(15200+Math.random()*5100);
      nextSolo=0;
      for(const h of heroes)if(h.napAt&&!h.asleep)h.habitAt=nextHabit(h,h.habit?.end||now);
    }
    if(controls!==lastControls){lastControls=controls;refreshControls()}
    onTask(data);
    if(!p.pets&&visible)hide();
    else arm();
  }
  return {
    theme,layout,check,refresh,detach,supply,sticker,
    floor:()=>visible&&geo&&shelf.isConnected?shelf.getBoundingClientRect().bottom-geo.size-(geo.height-1)*geo.stride:null,
    preserve:()=>({petJournal:prefs().petJournal}),
    panel(open,settings){
      cancelPreview();
      if(open){
        release();stopMotion();clearTimer();cancelEffects();
        for(const h of heroes){h.react=0;display(h,'idle')}
        if(settings){tab(0);drawBook()}
      }
      else wake();
    },
    dispose(){
      disposed=true;cancelPreview();detach();
      for(const entry of waiters.values())entry.finish(null);
      for(const pending of bitmaps.values())pending.then(bmp=>bmp?.close());
      waiters.clear();bitmaps.clear();
    },
    status(){
      const mounted=visible&&shelf.isConnected;
      const members=mounted?heroes.filter(h=>chosen(h.id)).map(h=>{
        const {x,y,width,height}=h.btn.getBoundingClientRect();
        return {key:avatars[h.id],pose:h.btn.dataset.pose,sticker:look(h.id)[0],asleep:h.asleep,
          pastime:h.habit?.beat?.frame||null,
          ripple:h.ripple?.offset||0,action:h.socialFrame||h.action||null,tumble:h.recovery?.solid?null:h.recovery?.frame||null,
          recovery:h.recovery?.pose||null,waiting:h.btn.hasAttribute('data-await-help'),
          helped:h.recovery?.assistAt!=null,crossing:h.crossing||null,
          ready:!!h.figure.dataset.loaded,shown:h.figure.dataset.loaded,depth:h.depth,bounds:{x,y,width,height},
          state:h.flight?'air':drag?.moving.includes(h)&&drag.moved?'held':h.recovery?(h.recovery.solid?'steady':'stumble'):h.impact?'contact':roam?.group.includes(h)?'visiting':'home'};
      }):[];
      const first=members[0];
      return {enabled:prefs().pets,visible:mounted,count:members.length,character:first?.key,pose:first?.pose,
        frequency:prefs().petFrequency,exchange:social?[social.sender.id,social.receiver.id]:null,wobbling:!!wobble,
        size:geo?.size||0,workspace:!!workspace,asleep:members.length>0&&members.every(m=>m.asleep),paused:document.hidden||isOpen(),animated:canRoam()||physics(),effects:effects(),falling:flights.length,carrying:!!drag?.moved,layer:airborne,excursion:!!roam,height:geo?.height||0,
        bounds:first?.bounds||null,members};
    }
  };
  // 14-pixel decorations. A second palette lights the ornaments after sunset.
  function pixelArt(canvas,index,night){
    const c=canvas.getContext('2d');
    const colors={b:night?'#494068':'#4c3b54',o:night?'#a05a64':'#c57950',w:'#ffefd7',p:'#f9a782',
      a:night?'#6ebee6':'#7acef5',s:night?'#6271d3':'#5483c7',g:night?'#60cda8':'#7cce7d',G:'#277f78',
      y:night?'#ffaa43':'#ea9347',Y:night?'#ffffac':'#ffe49a',v:'#a294ff'};
    const item=[
      [],
      ['........ggg','..gg...gwgg','..gwg..ggG','..gGg.gG','....GGG..gg','......G.ggG','......GGG','..bbbbbbbbbb','..bppooopobb','...bpoooobb','...bpoooobb','...bbbbbbbb'],
      ['......yy','.....yYYy','......yy','...bbbbbbbb','..baawwwwsab','..baywYYwyab','..bwyYYYYywb','..bayYYYYyab','..bayyYYyysb','..bawsyyswsb','...bbbbbbbb','....bbbbbb'],
      ['..........y','..bbbbbb.yYy','.bwabbbwb.y','.bwaasswb','.bwasaswb','.bwassswb','..bbbbbb','....bb','..bbbbbbbbb','.bwwwwwwwwb','.bpwwwwwwwb','..bbbbbbbb'],
      ['......bb','.....bppb','....bpoopb','...bpoooopb','..bpoooooopb','.bbbbbbbbbbbb','..bwbbwwbbwb','..bbyywwyybb','..bwbbwwbbwb','..bwwbbwwwwb','..bwwbbwwwwb','..bbbbbbbbbb'],
      ['.......s','...s..a','....a','.....s','.bbbbbbbbb','.bpppoppobbb','.bwoooooob.b','.bwoooooobbb','..booooob','bbbbbbbbbbbb','.bbbbbbbbbb'],
      ['.....bb','....bwwb','...bwaawb','...bwaawb','..bwwaawwb','..bwwbbwwb','..bwwbbwwb','.bpwwwwwwpb','.bppbbbbppb','.bbbyYYYbbb','...byYYyb','....byyb'],
      ['....bbbb','...bawavb','..bawaavvb','.bawawaavvb','.baaaaavvvb','.baaavvvsvb','..bvvvsvsb','...bssssb','....bbbb','...booppb','..bppooopb','..bbbbbbbb'],
      ['......yy','......yYyy','.......yy','....bbbbbb','...boooooob','..bowwwwwwob','..bowyyyywob','..bowyYYywob','..bowyYYywob','..bowyyyywob','...boooooob','..bbbbbbbbbb'],
      ['....yyyyyy','...yYYYYYYy','..yYYwwYYYYy','..yYwwYYYYYy','..yYYYYYYYYy','..yYYYYYYYYy','...yYYYYYYy','....yyyyyy','.....bbbb','.....boob','....boooob','...bbbbbbbb'],
      ['.....yy','....yYYy','.....yy','......G','.....GgG','....GgwgG','...GgygggG','....GgwgG','...GgggygG','..GgwgggggG','.....bb','....bbbbbb'],
      ['......ab','.....baab','....bawwab','...baawwaab','..baaaaaaasb','.baaaaaaasssb','..bsaaaasssb','...bssaassb','....bssssb','.....bssb','......bb','....bbbbbb']
    ][index];
    c.save();c.resetTransform();c.clearRect(0,0,canvas.width,canvas.height);
    c.scale(canvas.width/14,canvas.height/15);c.translate(0,15-item.length);
    item.forEach((row,y)=>[...row].forEach((v,x)=>{
      if(!colors[v])return;
      c.fillStyle=colors[v];c.fillRect(x,y,1.035,1.035);
      if(v!=='b'){c.fillStyle=x<7?'#ffffff1d':'#180e3116';c.fillRect(x,y,1,1)}
      if(v==='Y'&&night){c.fillStyle='#ffffc4';c.fillRect(x+.2,y+.1,.6,.6)}
    }));
    c.restore();
  }
})
