// The composer remains the source of truth. No automatic sends, simulated
// Enter, model enumeration beyond visible menus or private conversation reads.
(function createAssist(ui){
  'use strict';
  const {cfg,set,el,attr,listen,button,icon,flag,choice,dropdown,range,action,note,flex,row,group,control,notice,report,
    shadow,host,signal,layer,store,editor,route,data,close,pinned,go,active,page,frameOf,stage,t}=ui;
  let stopPreviewButton=null,stopChatButton=null,liveText='',liveNode=null,outputTools=null,localTools=[],streamToggle=null;
  let modelLabel=null,menuObserver=null,menuTimeout=0,selectedMenu=null,menuSheet=null,modelTrigger=null,modelWaiting=false,sliderUI=null,
    draftBox=null,draftStamp=null,draftJob=0,draftKey='',draftText='',readID=0,
    dock=null,guard=null,picker=null,shelf=null,selected='',marked='',dismissed='',
    input=null,answer=null,target=null,modelList=null,modelNote=null,provider='magpie',modelGo=[],request=null,seq=0,waitTimer=0,
    chatArea=null,conversation=null,chatInput=null,chatButton=null,chatStatus=null,chatModel='',original='',toolOrigin='',contexts=[],translationCache=new Map(),lastLang='',translationBusy=false,translationAgain=false,translationEpoch=0,
    translateObserver=null,translationTimer=0,translations=new Map();
  const selectors='[data-composer-trailing-controls] button[data-selected-reasoning-effort],[data-composer-trailing-controls] button[aria-haspopup="menu"]:has([data-model-selection-label])';
  const shortcuts=[['/compact','压缩上下文'],['/plan','计划模式'],['/btw','旁侧提问'],['/learn','记录经验'],['/grill-me','追问需求']];
  const targets={zh:'中文',en:'English',ja:'日本語',ko:'한국어',fr:'Français',de:'Deutsch',es:'Español',pt:'Português',tr:'Türkçe',vi:'Tiếng Việt'};
  const normalize=text=>String(text||'').replace(/\u200b/g,'').trim();
  function raw(){
    const node=editor();
    return node?String(node.innerText??node.textContent).replace(/[\u200b\uFEFF]/g,'').replace(/\r\n/g,'\n'):'';
  }
  function rich(e){return !!e?.querySelector('img,[data-mention],[data-attachment],[contenteditable="false"],[data-node-view-wrapper]')}
  function hasContent(e){
    return !!normalize(raw())||rich(e);
  }
  function insert(text,mode='append',check=null){
    const e=editor();
    if(layer||!e?.isConnected||!e.isContentEditable||!text||text.length>32000)return false;
    if(check!==null&&route()!==check){notice('会话已切换，请重新确认');return false}
    if(mode==='empty'&&hasContent(e)){notice('输入框已有内容，请先处理现有草稿');return false}
    if(mode==='replace'&&(raw()!==original||route()!==toolOrigin||rich(e))){
      notice('草稿已变化，保留原文。可以复制预览结果。');return false;
    }
    const old=raw();
    e.focus({preventScroll:true});
    const range=document.createRange();range.selectNodeContents(e);
    if(mode!=='replace')range.collapse(false);
    const selection=document.getSelection();
    selection.removeAllRanges();selection.addRange(range);
    const value=(mode==='append'&&normalize(old)?'\n':'')+text;
    let ok=false;
    try{ok=document.execCommand('insertText',false,value)}catch{}
    if(!ok||raw()===old&&normalize(value)!==normalize(old)){
      notice('当前编辑器未接受插入，可以改用复制');return false;
    }
    hide();if(!pinned())close();return true;
  }
  function command(name){
    if(name==='/compact'||shortcuts.some(([s])=>s===name)){
      if(!insert(name+' ','empty')&&hasContent(editor())){
        if(picker?.matches(':popover-open')){picker.replaceChildren();note(picker,'输入框已有内容，请先处理现有草稿');action(picker,'复制',()=>ui.copy(name))}
      }
    }
  }
  function effortKey(){
    const name=normalize(modelTrigger?.querySelector('[data-model-selection-label]')?.textContent||data().model);
    return /^[\p{L}\d._() -]{1,85}$/u.test(name)?'effort.'+name.toLowerCase():'';
  }
  function getTrigger(){
    return editor()?.closest('[data-composer-rows]')?.querySelector(selectors);
  }
  // Keep native labels, roles and hit boxes. Only a pointer-transparent key
  // face tilts. Each opening owns its listeners, rows and one style sheet.
  let menuLife=null,sliderLife=null,tiltFrame=0,litKey=null,point=null,knownKeys=[],levelNodes=[],keyGroups=[];
  const capProps=['--ml-rx','--ml-ry','--ml-lx','--ml-ly'];
  function restKey(){
    if(tiltFrame)cancelAnimationFrame(tiltFrame);tiltFrame=0;point=null;
    if(litKey){
      for(const name of capProps)litKey.style.removeProperty(name);
      litKey.removeAttribute('data-ml-lit');litKey=null;
    }
  }
  function removeKeys(){
    restKey();menuLife?.abort();menuLife=null;
    for(const node of knownKeys)node.removeAttribute('data-ml-key');
    for(const group of keyGroups)group.removeAttribute('data-ml-grid');
    knownKeys=[];keyGroups=[];
    selectedMenu?.removeAttribute('data-ml-models');
    if(menuSheet)document.adoptedStyleSheets=document.adoptedStyleSheets.filter(s=>s!==menuSheet);
    menuSheet=null;
  }
  function removeEffort(){
    sliderLife?.abort();sliderLife=null;
    for(const node of levelNodes)node.removeAttribute('data-ml-level');
    sliderUI?.remove();sliderUI=null;levelNodes=[];
  }
  function clearMenus(){
    const restore=!!selectedMenu&&dock?.isConnected&&!signal.aborted;
    modelWaiting=false;menuObserver?.disconnect();menuObserver=null;clearTimeout(menuTimeout);
    removeKeys();removeEffort();selectedMenu=modelTrigger=null;
    if(restore)updateShelf();
  }
  function keyStyles(keys){
    const still=ui.compactMotion();
    return `
    [data-ml-models]{
      --mk-surface:var(--app-color-background-elevated-primary-opaque,var(--color-surface-elevated,Canvas));
      --mk-ink:var(--app-color-text-foreground,var(--color-text,CanvasText));
      --mk-accent:var(--color-text-accent,light-dark(#2866b9,#90c1ff));
      --mk-tint:color-mix(in srgb,var(--mk-accent) 16%,var(--mk-surface));
      --mk-line:color-mix(in srgb,var(--mk-ink) 16%,transparent);
      width:min(444px,calc(100vw - 30px),var(--radix-popper-available-width,100vw))!important;
      max-width:calc(100vw - 30px)!important;min-width:0!important;
      max-height:min(72vh,536px,var(--radix-popper-available-height,100vh))!important;
      overflow:auto!important;overscroll-behavior:contain;scrollbar-width:thin;
      color:var(--mk-ink)!important;background:var(--mk-surface)!important;
      border:1px solid var(--mk-line)!important;border-radius:16px!important;
      padding:8px!important;box-sizing:border-box!important;
      box-shadow:0 14px 42px #080e201f,inset 0 1px 0 #ffffff15;
    }
    [data-ml-grid]{
      display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(168px,100%),1fr));
      align-items:stretch;gap:6px;grid-auto-flow:row;
    }
    [data-ml-grid]>:not([data-ml-key]){grid-column:1/-1}
    [data-ml-grid]>:is([role=menuitemradio],[role=menuitem],[role=radio],[role=option]):is(:disabled,[aria-disabled=true],[data-disabled]){
      color:color-mix(in srgb,var(--mk-ink) 55%,var(--mk-surface))!important;
      border:0!important;background:transparent!important;text-align:start;padding:5px 12px;
    }
    [data-ml-models] [data-ml-level]{
      display:flex!important;align-items:center;gap:8px;text-align:start;width:100%!important;min-width:0;
      min-height:34px;padding:6px 12px!important;border:0!important;box-sizing:border-box;
      color:var(--mk-ink)!important;background:transparent!important;border-radius:9px!important;
      font:500 13px/1.4 system-ui,sans-serif;cursor:pointer;outline-offset:-2px;
    }
    [data-ml-models] [data-ml-level]:is(:hover,[data-highlighted],:focus-visible){
      background:color-mix(in srgb,var(--mk-ink) 7%,transparent)!important;
    }
    [data-ml-models] [data-ml-level]:is([aria-checked=true],[aria-selected=true],[data-state=checked]){
      color:var(--mk-accent)!important;background:var(--mk-tint)!important;font-weight:650;
    }
    [data-ml-models] [data-ml-level]:focus-visible{outline:2px solid var(--mk-accent)!important}
    [data-ml-models] [data-ml-effort]>span{font-weight:600;color:var(--mk-accent)}
    [data-ml-models] [data-ml-key]{
      position:relative;isolation:isolate;display:flex!important;align-items:center;gap:6px;
      width:auto!important;min-width:0!important;min-height:57px;height:auto!important;
      padding:15px 12px 12px!important;box-sizing:border-box!important;
      text-align:start;white-space:normal!important;overflow-wrap:anywhere;word-break:normal;
      color:var(--mk-ink)!important;border:0!important;background:none!important;
      border-radius:11px!important;margin:0!important;cursor:pointer;outline-offset:-1px;
      font:550 13px/1.4 system-ui,sans-serif;
      --mk-face:color-mix(in srgb,var(--mk-ink) 4%,var(--mk-surface));
      --mk-edge:var(--mk-line);--mk-fg:color-mix(in srgb,var(--mk-ink) 63%,transparent);
    }
    [data-ml-models] [data-ml-key]::before{
      content:attr(data-ml-key) / "";position:absolute;right:10px;top:5px;color:var(--mk-fg);
      font:600 9px/1 ui-monospace,Consolas,monospace;letter-spacing:.4px;pointer-events:none
    }
    [data-ml-models] [data-ml-key]::after{
      content:"";position:absolute;pointer-events:none;z-index:-1;inset:1px;
      border:1px solid var(--mk-edge);border-radius:10px;background:var(--mk-face);
    }
    [data-ml-models] [data-ml-key]:is(:hover,[data-highlighted],:focus-visible){
      --mk-face:color-mix(in srgb,var(--mk-accent) 10%,var(--mk-surface));--mk-edge:var(--mk-accent);--mk-fg:var(--mk-accent)
    }
    [data-ml-models] [data-ml-key]:is([aria-checked=true],[aria-selected=true],[data-state=checked]){
      --mk-face:var(--mk-tint);--mk-edge:var(--mk-accent);--mk-fg:var(--mk-accent);font-weight:650
    }
    [data-ml-models] [data-ml-key]:focus-visible{outline:2px solid var(--mk-accent)!important}
    [data-ml-models] [data-ml-key]:active{--mk-face:color-mix(in srgb,var(--mk-accent) 24%,var(--mk-surface))}
    `+(keys?`
    [data-ml-models=keys] [data-ml-key]::after{
      inset:2px 3px 6px;border-radius:10px;
      --mk-bump:color-mix(in srgb,var(--mk-ink) 13%,var(--mk-surface));
      background:
        radial-gradient(ellipse 65% 130% at var(--ml-lx,34%) var(--ml-ly,0%),light-dark(#ffffffb8,#ffffff14),transparent 86%),
        linear-gradient(169deg,#ffffff0a 35%,#17213806),var(--mk-face);
      box-shadow:inset 0 1px 0 light-dark(#fff,#ffffff14),0 3px 0 var(--mk-bump),0 5px 4px #07112727;
    }
    [data-ml-models=keys] [data-ml-key]:active::after{
      box-shadow:inset 0 1px 3px #17213821,0 1px 0 var(--mk-bump)
    }
    `+(still?'':`
    @media(prefers-reduced-motion:no-preference){
      [data-ml-models=keys] [data-ml-key]::after{
        transform:perspective(440px) rotateX(var(--ml-rx,3deg)) rotateY(var(--ml-ry,0deg));
        transition:transform .24s cubic-bezier(.19,1.45,.36,1),box-shadow .13s,border-color .16s
      }
      [data-ml-models=keys] [data-ml-key][data-ml-lit]::after{transition-duration:.09s}
      [data-ml-models=keys] [data-ml-key]:active::after{
        transition-duration:.065s;transform:perspective(440px) translateY(2px) rotateX(-2deg) scale(.98)
      }
    }`):'')+`
    @media(forced-colors:active){
      [data-ml-models] [data-ml-key]::after{border-color:ButtonText;box-shadow:none}
      [data-ml-models] [data-ml-key]:is([aria-selected=true],[aria-checked=true],[data-highlighted],:focus-visible){outline:2px solid Highlight!important}
    }`;
  }
  function keyLights(menu){
    const life=menuLife=new AbortController();
    function move(e){
      const item=e.target.closest?.('[data-ml-key]');
      if(!item||!knownKeys.includes(item)||e.pointerType==='touch'||ui.compactMotion()||ui.paused())return restKey();
      if(litKey!==item){restKey();litKey=item;item.setAttribute('data-ml-lit','')}
      point={x:e.clientX,y:e.clientY};
      if(tiltFrame)return;
      tiltFrame=requestAnimationFrame(()=>{
        tiltFrame=0;
        if(!litKey?.isConnected||!point||ui.paused()||ui.compactMotion())return restKey();
        const b=litKey.getBoundingClientRect(),part=(v,w)=>Math.min(1,Math.max(0,v/Math.max(w,1)));
        const x=part(point.x-b.left,b.width),y=part(point.y-b.top,b.height);
        const values=[(6-y*10).toFixed(1)+'deg',((x-.5)*5).toFixed(1)+'deg',Math.round(x*100)+'%',Math.round(y*100)+'%'];
        capProps.forEach((name,n)=>litKey.style.setProperty(name,values[n]));
      });
    }
    const opts={signal:life.signal,passive:true};
    menu.addEventListener('pointermove',move,opts);
    for(const type of ['pointerleave','pointercancel','scroll'])menu.addEventListener(type,restKey,opts);
    window.addEventListener('blur',restKey,opts);
  }
  function sameNodes(a,b){return a.length===b.length&&a.every((n,i)=>n===b[i])}
  function decorateMenu(){
    if(!modelWaiting||!cfg().assist||!modelTrigger?.isConnected)return clearMenus();
    const controls=modelTrigger.getAttribute('aria-controls');
    const direct=controls&&document.getElementById(controls);
    const menus=[...document.querySelectorAll('[role=menu],[role=listbox]')].filter(n=>n.getClientRects().length&&n.getAttribute('data-state')!=='closed');
    const menu=(direct&&menus.includes(direct)?direct:null)||menus.find(n=>n.getAttribute('aria-labelledby')&&n.getAttribute('aria-labelledby')===modelTrigger.id)||
      (menus.length===1&&modelTrigger.getAttribute('aria-expanded')==='true'?menus[0]:null);
    if(!menu){
      if(selectedMenu)clearMenus();return;
    }
    if(selectedMenu&&selectedMenu!==menu)return clearMenus();
    selectedMenu=menu;
    if(dock?.matches(':popover-open'))dock.hidePopover();
    const c=cfg();
    if(modelTrigger.getAttribute('aria-expanded')==='false')return clearMenus();
    const choices=[...menu.querySelectorAll('[role=menuitemradio],[role=menuitem],[role=option],[role=radio]')].filter(n=>
      n.closest('[role=menu],[role=listbox]')===menu&&n.getAttribute('aria-disabled')!=='true'&&!n.matches(':disabled,[data-disabled]')&&
      !n.closest('[inert],[hidden],[aria-hidden=true]')&&n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden');
    if(c.modelView!=='native'){
      const cards=choices.filter(n=>n.matches('[data-model-id],[data-model],[data-model-selection]')||/^(?:gpt|o[1-9]|codex|auto\b|claude\b|gemini\b|deepseek\b)/i.test(normalize(n.textContent)));
      const groups=[...new Set(cards.map(n=>n.parentElement))];
      if(!sameNodes(cards,knownKeys)||!sameNodes(groups,keyGroups)){
        removeKeys();
        if(cards.length>=2){
          knownKeys=cards;keyGroups=groups;
          menuSheet=new CSSStyleSheet();
          const keys=c.modelView==='keys';
          menuSheet.replaceSync(keyStyles(keys));
          document.adoptedStyleSheets=[...document.adoptedStyleSheets,menuSheet];
          menu.setAttribute('data-ml-models',c.modelView);
          groups.forEach(group=>group.setAttribute('data-ml-grid',''));
          cards.forEach((item,i)=>item.setAttribute('data-ml-key',String(i+1).padStart(2,'0')));
          if(keys)keyLights(menu);
        }
      }
    }
    if(c.effortBar){
      const levels=choices.filter(n=>n.hasAttribute('data-reasoning-effort')||/^(minimal|low|medium|high|xhigh|extra high|max|persistent|最低|低|中|高|极高|最高|持久)$/i.test(normalize(n.innerText)));
      if(levels.length<2){removeEffort();return}
      const checked=levels.findIndex(n=>n.getAttribute('aria-checked')==='true'||n.getAttribute('aria-selected')==='true');
      const value=modelTrigger.getAttribute('data-selected-reasoning-effort');
      const selected=checked>=0?checked:value?levels.findIndex(n=>n.getAttribute('data-reasoning-effort')===value):-1;
      const description=n=>normalize(n.innerText||n.getAttribute('data-reasoning-effort'));
      function labelSlider(slider,label){
        const value=description(levels[+slider.value]);
        if(label.textContent!==value)label.textContent=value;
        slider.setAttribute('aria-valuetext',value);
      }
      if(sliderUI?.isConnected&&sameNodes(levels,levelNodes)){
        const slider=sliderUI.querySelector('input');
        if(selected>=0&&slider.dataset.observed!==String(selected)&&!slider.matches(':active')){
          slider.dataset.observed=String(selected);
          slider.value=selected;labelSlider(slider,sliderUI.querySelector('span'));
        }
        return;
      }
      removeEffort();
      levelNodes=levels;
      for(const node of levels)node.setAttribute('data-ml-level','');
      const life=sliderLife=new AbortController();
      const attach=(node,event,fn,capture=false)=>node.addEventListener(event,fn,{signal:life.signal,capture});
      sliderUI=attr(el('div','',menu),{'data-ml-effort':''});
      sliderUI.style.cssText='display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:10px;min-width:0;font:12px/1.4 system-ui;border-top:1px solid var(--mk-line,#8197a433)';
      const slider=attr(el('input','',sliderUI),{type:'range',min:0,max:levels.length-1,value:Math.max(0,selected),'aria-label':t('推理强度')});
      slider.style.cssText='flex:1 1 108px;width:0;min-width:min(72px,100%);margin:0;accent-color:var(--mk-accent,#4f8fec);cursor:pointer';
      const label=el('span','',sliderUI,selected<0?t('选择'):normalize(levels[selected].innerText));
      label.style.cssText='max-width:100%;overflow-wrap:anywhere';
      slider.dataset.observed=String(selected);
      if(selected>=0)labelSlider(slider,label);
      for(const ev of ['pointerdown','keydown','click'])attach(slider,ev,e=>{if(e.key!=='Escape'&&e.key!=='Tab')e.stopPropagation()});
      attach(slider,'input',()=>labelSlider(slider,label));
      attach(slider,'change',()=>{const n=levels[+slider.value];if(n?.isConnected&&menu.contains(n))n.click()});
      if(c.effortMemory){
        const key=effortKey(),container=sliderUI;
        const labelOf=n=>normalize(n.getAttribute('data-reasoning-effort')||n.innerText).slice(0,32);
        if(key){
          for(const n of levels)attach(n,'click',()=>{if(cfg().effortMemory&&cfg().assist)store.put(key,labelOf(n))},true);
          store.get(key).then(value=>{
            if(!value||signal.aborted||sliderUI!==container)return;
            const remembered=levels.find(n=>labelOf(n)===value);
            if(!remembered||remembered===levels[selected])return;
            const use=attr(el('button','',container,t('上次选择')+' · '+value),{type:'button'});
            attach(use,'click',e=>{e.preventDefault();e.stopPropagation();if(remembered.isConnected&&menu.contains(remembered))remembered.click()});
            use.style.cssText='color:inherit;background:#78a7ff24;max-width:100%;overflow-wrap:anywhere;border:0;cursor:pointer;font:inherit;border-radius:6px;padding:4px 7px';
          });
        }
      }
    }
  }
  function watchMenu(trigger){
    if(!cfg().assist||cfg().modelView==='native'&&!cfg().effortBar)return;
    clearMenus();modelTrigger=trigger;modelWaiting=true;
    menuObserver=new MutationObserver(records=>{
      if(!selectedMenu||!selectedMenu.isConnected||!modelTrigger?.isConnected||records.some(r=>
        r.target===modelTrigger||selectedMenu.contains(r.target)&&!sliderUI?.contains(r.target)))decorateMenu();
    });
    menuObserver.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-expanded','data-state','aria-controls','aria-checked','aria-selected','aria-disabled','hidden','aria-hidden','data-disabled','data-model-id','data-reasoning-effort','data-selected-reasoning-effort']});
    menuTimeout=setTimeout(()=>{if(!selectedMenu)clearMenus()},2500);
    queueMicrotask(decorateMenu);
  }
  function openModel(){
    const trigger=getTrigger();
    if(!trigger||trigger.disabled){notice('当前客户端没有可用的模型菜单');return}
    if(!pinned())close();
    trigger.focus({preventScroll:true});watchMenu(trigger);
    // The native trigger owns both opening and selection.
    trigger.click();
    requestAnimationFrame(()=>{
      if(trigger.isConnected&&trigger.getAttribute('aria-expanded')!=='true'&&!selectedMenu){
        trigger.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',code:'ArrowDown',bubbles:true,cancelable:true}));
      }
    });
  }
  function draftID(){
    const value=route();
    return cfg().assist&&cfg().drafts&&value?'draft.'+value:'';
  }
  async function loadDraft(){
    if(!draftBox)return;
    const epoch=++readID,key=draftID();
    const snapshot=key?await store.get(key):null;
    if(epoch!==readID||signal.aborted||key!==draftID())return;
    const text=typeof snapshot?.text==='string'?snapshot.text.slice(0,24000):'';
    draftBox.value=text;
    draftBox.hidden=!text;
    draftStamp.textContent=!key?t('需在已识别的本地会话中开启'):text?
      t('本地草稿')+' · '+new Date(snapshot.at).toLocaleString()+(store.temporary?' · '+t('仅本次窗口'):''):t('本会话暂无草稿');
  }
  async function flush(){
    clearTimeout(draftJob);draftJob=0;
    if(!draftKey)return;
    const key=draftKey,text=draftText;
    draftKey=draftText='';
    if(!cfg().assist||!cfg().drafts)return;
    await store.put(key,text?{text,at:Date.now()}:undefined);
    if(active()&&page()==='ai'&&key===draftID())loadDraft();
  }
  function capture(event){
    const key=draftID();
    if(!key||event.target!==editor()||event.isComposing)return;
    if(draftKey&&key!==draftKey)flush();
    const text=raw();
    if(text.length>24000){
      clearTimeout(draftJob);draftKey=draftText='';
      if(draftStamp)draftStamp.textContent=t('超出 24000 字符，已暂停草稿保存');
      return;
    }
    draftKey=key;draftText=normalize(text)?text:'';
    clearTimeout(draftJob);
    draftJob=setTimeout(flush,350);
  }
  function clearDraft(){
    clearTimeout(draftJob);draftKey=draftText='';readID++;
    if(draftBox)draftBox.value='';
  }
  function busyUI(){
    const chat=request?.action==='chat',work=!!request&&!chat&&request.action!=='models';
    for(const b of modelGo)b.disabled=!!request;
    if(streamToggle)streamToggle.disabled=!!request;
    if(stopPreviewButton)stopPreviewButton.hidden=!request||chat;
    if(stopChatButton)stopChatButton.hidden=!chat;
    if(conversation)conversation.setAttribute('aria-busy',String(chat));
    if(answer){
      answer.readOnly=work;answer.setAttribute('aria-busy',String(work));
      for(const b of outputTools?.querySelectorAll('button')||[])b.disabled=work||answer.hidden;
    }
    for(const b of localTools)b.disabled=work;
  }
  function release(){
    clearTimeout(waitTimer);request=null;
    if(liveNode&&!liveText){liveNode.previousElementSibling?.remove();liveNode.remove()}
    liveNode?.removeAttribute('data-ml-stream');liveNode=null;liveText='';
    busyUI();
  }
  function cancel(user=false){
    if(!request)return;
    const chat=request.action==='chat';
    const note=chat?chatStatus:modelNote;
    if(user&&note)note.textContent=t(liveText?'已停止，保留已收到的文字':'已停止');
    release();report();
  }
  function clearChat(){
    if(request?.action==='chat')cancel();
    contexts=[];chatModel='';
    if(conversation)conversation.replaceChildren();
    if(chatInput)chatInput.value='';
    if(chatStatus)chatStatus.textContent='';
  }
  function renderChat(force=true){
    if(!conversation)return;
    const bottom=conversation.scrollTop+conversation.clientHeight>=conversation.scrollHeight-24;
    const top=conversation.scrollTop;
    conversation.replaceChildren();
    for(const {question,answer} of contexts){
      el('p','mlQuestion',conversation,question);
      el('p','mlReply',conversation,answer);
    }
    if(request?.action==='chat'){
      el('p','mlQuestion',conversation,request.text);
      liveNode=attr(el('p','mlReply',conversation,liveText),{'data-ml-stream':''});
    }
    conversation.scrollTop=force||bottom?conversation.scrollHeight:top;
  }
  function clearAssistant(all=true){
    if(all)clearChat();
    if(request?.action!=='chat')cancel();
    original=toolOrigin=selected='';
    if(input)input.value='';
    if(answer){answer.value='';answer.hidden=true}
    if(modelNote)modelNote.textContent='';
    busyUI();
  }
  function seed(text,source=false){
    go('ai');
    clearAssistant(false);
    const value=String(text||'');
    if(value.length>8000){
      input.scrollIntoView({block:'nearest'});input.focus({preventScroll:true});
      notice('超过 8000 字符，请选择较短的段落。已保留原文。');return;
    }
    input.value=value;
    if(source){original=raw();toolOrigin=route()}
    input.scrollIntoView({block:'nearest'});input.focus({preventScroll:true});
  }
  function preview(value){
    if(String(value||'').length>16000){
      answer.hidden=true;answer.value='';notice('结果过长，请分段处理');return;
    }
    answer.value=String(value||'');
    answer.hidden=!answer.value;busyUI();
    if(!answer.hidden&&active()&&page()==='ai')answer.scrollIntoView({block:'nearest'});
  }
  const templates=[
    ['实现功能','请先了解现有实现和限制，然后完成以下需求。保留既有行为，补充必要的测试，并说明验证结果和未覆盖的边界。'],
    ['定位问题','请根据以下现象先复现并定位原因，再做最小修复。说明触发条件、改动和回归验证结果。'],
    ['审阅代码','请审阅以下内容。优先指出实际风险、复现条件和缺少的测试，给出文件位置与修复建议。'],
    ['制定计划','请把这个目标拆成可验证的步骤，并列出依赖、风险和验收条件。在开始实施前先给我方案。']
  ];
  function enhance(i){
    const text=normalize(input.value);
    if(!text)return notice('请先输入需要处理的文字');
    const index=i??(/bug|问题|错误|失败|异常|报错|修复|崩溃/i.test(text)?1:/review|审查|审阅/i.test(text)?2:/计划|规划|plan\b/i.test(text)?3:0);
    preview(t(templates[index][1])+'\n\n'+text);
  }
  function send(actionName,e){
    if(!cfg().assist||layer||request||!e.isTrusted)return;
    const models=actionName==='models',chat=actionName==='chat';
    if(chat&&!cfg().sideChat)return;
    const text=normalize(chat?chatInput.value:input.value),model=modelList.value;
    if(!models&&(!text||!model)){notice('请先输入文字并选择模型');return}
    if(!models&&text.length>8000){notice('超过 8000 字符，请选择较短的段落。已保留原文。');return}
    request={id:++seq,action:actionName};
    if(provider!=='magpie')request.provider=provider;
    if(!models)Object.assign(request,{text,model,target:cfg().translation,stream:cfg().streaming});
    if(chat){
      if(model!==chatModel){contexts=[];chatModel=model}
      request.style=cfg().chatStyle;
      request.history=[];
      let left=12000;
      for(const turn of contexts.slice(-3).reverse()){
        left-=turn.question.length+turn.answer.length;
        if(left<0)break;
        request.history.unshift(turn);
      }
    }
    liveText='';liveNode=null;
    if(!models&&!chat){answer.value='';answer.hidden=true}
    busyUI();
    modelNote.textContent=t(models?'正在读取本机模型列表…':'已发送预览框文字，正在等待结果…');
    if(chat){chatStatus.textContent=t('等待回复…');modelNote.textContent='';renderChat()}
    waitTimer=setTimeout(()=>{
      if(!request)return;
      const id=request.id;
      receive({id,result:{code:'timeout'}});
    },request.stream?96000:36000);
    report();
  }
  function receive(message){
    if(!request||message?.id!==request.id||!message.result)return;
    const sent=request,{code,text,models}=message.result;
    if(code==='progress'){
      if(!sent.stream||sent.action==='models'||typeof text!=='string'||!text||text.length>16000||!text.startsWith(liveText))return;
      const chat=sent.action==='chat';
      if(!chat&&normalize(input.value)!==sent.text){cancel();return}
      const first=!liveText;
      liveText=text;
      const area=chat?conversation:answer;
      const top=area.scrollTop,bottom=top+area.clientHeight>=area.scrollHeight-26;
      if(chat){
        if(!liveNode?.isConnected)renderChat(false);
        else liveNode.textContent=text;
      }else{
        answer.value=text;answer.hidden=false;
        if(first&&active()&&page()==='ai')answer.scrollIntoView({block:'nearest'});
      }
      if(first)(chat?chatStatus:modelNote).textContent=t('正在接收…');
      area.scrollTop=bottom||first?area.scrollHeight:top;
      return;
    }
    const partial=!!liveText,follow=!partial||answer.scrollTop+answer.clientHeight>=answer.scrollHeight-24;
    const scrollBefore=answer.scrollTop;
    const ok=code==='ready'&&typeof text==='string'&&!!text.trim()&&text.length<=16000;
    release();
    if(code==='listed'&&Array.isArray(models)){
      modelList.replaceChildren();
      for(const name of models.slice(0,500))attr(el('option','',modelList,name),{value:name});
      if(models.includes(data().model))modelList.value=data().model;
      if(chatModel&&chatModel!==modelList.value)clearChat();
      modelNote.textContent=t('选择线路后再发送');
    }else if(ok){
      if(sent.action==='chat'){
        contexts.push({question:sent.text,answer:text});contexts=contexts.slice(-10);
        if(normalize(chatInput.value)===sent.text)chatInput.value='';
        chatStatus.textContent='';renderChat(!partial);
      }else if(normalize(input.value)!==sent.text){modelNote.textContent=t('文字已改动，已忽略旧结果')}
      else{
        if(partial){answer.value=text;answer.hidden=false;answer.scrollTop=follow?answer.scrollHeight:scrollBefore}
        else preview(text);
        modelNote.textContent=answer.hidden?'':t('已返回预览，尚未插入');
      }
    }else modelNote.textContent=t(({timeout:'请求超时',empty:'没有可用模型',offline:'无法连接本机服务',route:'请刷新模型列表',auth:'当前线路要求鉴权',limit:'请求过于频繁'})[code]||'未取得可用结果');
    if(!ok&&partial)modelNote.textContent=t('回复中断，已保留部分文字');
    if(sent.action==='chat'&&!ok){chatStatus.textContent=modelNote.textContent;modelNote.textContent=''}
    busyUI();
    report();
  }
  function guess(text){
    return /[\u3040-\u30ff]/.test(text)?'ja':/[\uac00-\ud7af]/.test(text)?'ko':/[\u3400-\u9fff]/.test(text)?'zh':'en';
  }
  async function translateLocal(text,manual){
    const sourceLanguage=guess(text),targetLanguage=cfg().translation;
    if(sourceLanguage===targetLanguage)return text;
    const key=[sourceLanguage,targetLanguage,text].join('\0');
    if(translationCache.has(key))return translationCache.get(key);
    if(!globalThis.Translator)throw Error();
    const pair={sourceLanguage,targetLanguage},epoch=translationEpoch;
    if(await Translator.availability(pair)!=='available')throw Error();
    if(!manual&&(!cfg().assist||!cfg().translateTitles&&!cfg().translateStatus))return '';
    const translator=await Translator.create({...pair,signal});
    try{
      const result=await translator.translate(text,{signal});
      if(epoch!==translationEpoch||signal.aborted)return '';
      if(translationCache.size>=100)translationCache.delete(translationCache.keys().next().value);
      translationCache.set(key,result);return result;
    }finally{translator.destroy()}
  }
  function clearTranslations(){
    translationEpoch++;translationAgain=false;
    translations.forEach(marker=>marker.remove());translations.clear();
    translationCache.clear();
    translateObserver?.disconnect();translateObserver=null;clearTimeout(translationTimer);translationTimer=0;
  }
  function queueTranslate(){
    if(translationTimer||!cfg().assist||layer)return;
    if(translationBusy){translationAgain=true;return}
    translationTimer=setTimeout(scanTranslation,450);
  }
  function translationNodes(){
    const c=cfg(),list=[];
    if(c.translateTitles)list.push(...document.querySelectorAll('nav [data-app-action-sidebar-thread-row] [data-thread-title],nav [data-app-action-sidebar-thread-title],[data-thread-title]'));
    if(c.translateStatus)list.push(...document.querySelectorAll('[data-includes-composer] [data-activity-title]'));
    return [...new Set(list)].filter(n=>n.getClientRects().length&&!n.closest('[contenteditable=true]')).slice(0,45);
  }
  async function scanTranslation(){
    translationTimer=0;
    if(!globalThis.Translator||translationBusy||signal.aborted||!cfg().assist)return;
    translationBusy=true;
    try{
      const nodes=translationNodes(),pair=cfg().translation,epoch=translationEpoch;
      for(const [n,m] of translations)if(!nodes.includes(n)){m.remove();translations.delete(n)}
      for(const n of nodes){
        if(signal.aborted||!cfg().assist||epoch!==translationEpoch)break;
        const text=normalize(n.textContent);
        const existing=translations.get(n);
        if(existing&&existing.title===text&&existing.isConnected)continue;
        if(existing){translations.delete(n);existing.remove()}
        if(!text||text.length>180)continue;
        const result=await translateLocal(text,false);
        if(!result||text===result||!n.isConnected||normalize(n.textContent)!==text||pair!==cfg().translation||epoch!==translationEpoch||
           !cfg().assist||!cfg().translateTitles&&!cfg().translateStatus)continue;
        const marker=translations.get(n)||attr(el('small'),{'data-ml-local-translation':''});
        marker.title=text;marker.textContent=result;
        marker.style.cssText='display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit;opacity:.78;font-size:.88em;';
        if(marker.previousElementSibling!==n)n.after(marker);
        translations.set(n,marker);
      }
    }catch{if(target)target.textContent=t('系统缺少对应的离线语言包，未发送任何内容')}
    finally{translationBusy=false;if(translationAgain&&translateObserver){translationAgain=false;queueTranslate()}}
  }
  function syncTranslation(){
    const c=cfg();
    if(!c.assist||layer||!c.translateTitles&&!c.translateStatus){clearTranslations();return}
    if(!globalThis.Translator){if(target)target.textContent=t('此客户端没有离线翻译引擎');return}
    const signature=[c.translation,c.translateTitles,c.translateStatus].join('/');
    if(lastLang!==signature){clearTranslations();lastLang=signature}
    if(!translateObserver){
      translateObserver=new MutationObserver(queueTranslate);
      translateObserver.observe(document.body,{childList:true,subtree:true,characterData:true});
    }
    queueTranslate();
  }
  function build(){
    // A language change rebuilds labels. Keep unsent work and the selected
    // service in memory only, without re-fetching its model catalogue.
    const previous=input?{text:input.value,result:answer.value,draft:chatInput?.value||'',
      model:modelList.value,ids:[...modelList.options].map(x=>x.value).filter(Boolean)}:null;
    const model=group('ai','模型与推理','沿用 Codex 当前提供的模型和推理档位。菜单没有对应选项时保留原样。','LLM 3d keyboard');
    modelLabel=el('b','mlModelName',model);
    choice(model,'modelView','选择器样式',{native:'原生',tiles:'平面键盘',keys:'立体键帽'});
    flag(model,'effortBar','推理强度滑杆');
    const memory=flag(model,'effortMemory','记住手动选择的强度','再次打开滑杆时，可一键使用该模型上次的档位。');
    control(memory,()=>memory.parentElement.hidden=!cfg().effortBar);
    action(flex(model),'打开模型菜单',openModel,'mlPrimary','wand');
    const shortcutsGroup=group('ai','输入助手','所有插入都停留在输入框，由你决定是否发送。原生命令以当前客户端支持情况为准。','slash prompt 快捷');
    flag(shortcutsGroup,'contextMenu','会话右键菜单','按住 Shift 可使用原生菜单。');
    flag(shortcutsGroup,'commands','显示输入工具按钮');
    flag(shortcutsGroup,'suggest','输入建议','输入 / 时显示可用模板和命令。');
    flag(shortcutsGroup,'guard','上下文提醒','达到阈值后提示压缩，保留现有草稿。');
    range(shortcutsGroup,'guardAt','提醒阈值');
    const buttons=flex(shortcutsGroup);
    for(const [name,title] of shortcuts){
      const b=action(buttons,name,()=>command(name));b.title=t(title);
    }
    const drafts=group('ai','本地草稿','仅为已识别的本地会话保留最近的纯文字输入，最多 24000 字符。保存在此设备的应用存储中，关闭开关不会删除。','draft');
    flag(drafts,'drafts','保护输入草稿','仅手动恢复到空白输入框。');
    draftStamp=note(drafts,'');
    draftBox=attr(el('textarea','mlText',drafts),{'aria-label':t('本地草稿'),readonly:'',rows:3});draftBox.hidden=true;
    const edit=flex(drafts);
    action(edit,'恢复草稿',()=>{if(draftID()&&draftBox.value)insert(draftBox.value,'empty',route())});
    action(edit,'删除当前草稿',async()=>{const key=draftID();if(!key)return;clearDraft();await store.put(key);loadDraft()});
    let confirmUntil=0;
    action(edit,'清空全部草稿',async()=>{
      if(Date.now()>confirmUntil){confirmUntil=Date.now()+5000;notice('5 秒内再点一次，清空此窗口存储中的全部草稿');return}
      confirmUntil=0;clearDraft();
      const ok=await store.clear('draft.');loadDraft();
      notice(ok?'已清空本地草稿':'当前设备未能写入更改');
    });
    const box=group('ai','提示词工坊','先预览，再决定是否放入输入框。模板在本机处理。','增强 翻译 笔记');
    const top=flex(box);
    action(top,'读取当前输入',()=>seed(raw(),true));
    action(top,'清空',()=>clearAssistant(false));
    input=attr(el('textarea','mlText',box),{rows:4,maxlength:8000,placeholder:t('粘贴文字或读取当前输入'),spellcheck:false,'aria-label':t('待处理文字')});
    listen(input,'input',()=>{
      if(request&&['enhance','translate'].includes(request.action)){cancel();modelNote.textContent=t('文字已改动，已忽略旧结果')}
      answer.hidden=true;answer.value='';busyUI();
    });
    const quick=flex(box);
    action(quick,'本地增强',()=>enhance(),'mlPrimary','wand');
    for(const [i,[label]] of templates.entries())action(quick,label,()=>enhance(i));
    dropdown(box,'translation','翻译到',targets);
    const local=flex(box);
    action(local,'离线翻译',async()=>{
      const v=normalize(input.value);if(!v)return notice('请先输入需要处理的文字');
      try{const result=await translateLocal(v,true);if(normalize(input.value)===v)preview(result)}
      catch{notice('系统缺少对应的离线语言包，未发送任何内容')}
    });
    action(local,'交给当前 Codex',()=>{
      const text=normalize(input.value);if(!text)return;
      preview(t('请将以下文字翻译为{lang}，保留代码和专有名词，只返回译文。').replace('{lang}',targets[cfg().translation])+'\n\n'+text);
    });
    const warning=note(box,'模型服务为可选项。点击发送会把文字交给所选模型，可能经过外部服务并消耗额度。');
    localTools=[...quick.querySelectorAll('button'),...local.querySelectorAll('button')];
    if(!layer)streamToggle=flag(box,'streaming','流式显示','旁聊、翻译和增强会逐段显示。不兼容时可关闭后再发送。');
    const remote=row(box,'本机服务');
    const services={magpie:'MAGPIE · 3425',ollama:'Ollama · 11434',lmstudio:'LM Studio · 1234',vllm:'vLLM · 8000'};
    const engine=attr(el('select','mlInput',remote),{'aria-label':t('本机服务')});
    for(const [id,label] of Object.entries(services))attr(el('option','',engine,label),{value:id});
    engine.value=provider;
    listen(engine,'change',()=>{
      if(!Object.hasOwn(services,engine.value)||request)return;
      provider=engine.value;
      clearChat();modelNote.textContent='';
      modelList.replaceChildren();
      attr(el('option','',modelList,t('尚未连接')),{value:''});
    });
    const gateway=flex(box);
    modelGo=[action(gateway,'读取模型列表',e=>send('models',e)),engine];
    modelList=attr(el('select','mlInput',gateway),{'aria-label':t('选择模型')});
    modelGo.push(modelList);
    attr(el('option','',modelList,t('尚未连接')),{value:''});
    if(layer)gateway.hidden=remote.hidden=warning.hidden=true;
    const run=flex(box);
    modelGo.push(action(run,'发送并增强',e=>send('enhance',e)),action(run,'发送并翻译',e=>send('translate',e)));
    stopPreviewButton=action(run,'停止',()=>cancel(true),'mlStop');stopPreviewButton.hidden=true;
    if(layer)run.hidden=true;
    modelNote=attr(note(box,''),{role:'status'});
    answer=attr(el('textarea','mlText',box),{rows:5,maxlength:16000,'aria-label':t('预览结果')});
    answer.hidden=true;
    const tools=outputTools=flex(box);
    action(tools,'复制结果',()=>ui.copy(answer.value));
    action(tools,'追加到输入框',()=>insert(answer.value));
    action(tools,'替换读取的原文',()=>{if(original)insert(answer.value,'replace');else notice('请先读取当前输入')});
    if(!layer){
      const chat=group('ai','独立旁聊','共用上方选择的模型。仅发送这里的文字与至多三轮旁聊，不读取主会话。关闭面板、切换会话或模型时清空。','pure spark');
      flag(chat,'sideChat','启用旁聊');
      chatArea=el('div','mlChat',chat);
      choice(chatArea,'chatStyle','',{pure:'简洁 · Pure',spark:'灵感 · Spark'});
      conversation=attr(el('div','mlHistory',chatArea),{role:'log','aria-live':'polite'});
      chatInput=attr(el('textarea','mlText',chatArea),{rows:3,maxlength:8000,placeholder:t('在这里单独提问'),'aria-label':t('旁聊问题')});
      const bar=flex(chatArea);
      chatButton=action(bar,'发送旁聊',e=>send('chat',e),'mlPrimary');modelGo.push(chatButton);
      stopChatButton=action(bar,'停止',()=>cancel(true),'mlStop');stopChatButton.hidden=true;
      action(bar,'清空旁聊',clearChat);
      chatStatus=attr(note(chatArea,''),{role:'status'});
      listen(modelList,'change',clearChat);
      control(chatArea,()=>chatArea.hidden=!cfg().sideChat);
      renderChat();
    }
    if(previous){
      input.value=previous.text;answer.value=previous.result;answer.hidden=!previous.result;
      if(chatInput)chatInput.value=previous.draft;
      if(previous.ids.length){
        modelList.replaceChildren();
        for(const value of previous.ids)attr(el('option','',modelList,value),{value});
        modelList.value=previous.model;
      }
    }
    busyUI();
    if(request)(request.action==='chat'?chatStatus:modelNote).textContent=t(liveText?'正在接收…':request.action==='models'?'正在读取本机模型列表…':'等待回复…');
    const languages=group('ai','标题与活动摘要','只使用客户端已安装的离线语言包，保留原文。仅处理可见标题和活动标签。','translation');
    flag(languages,'translateTitles','翻译会话标题');
    flag(languages,'translateStatus','翻译公开活动标签');
    target=note(languages,globalThis.Translator?'已检测到系统翻译接口':'此客户端没有离线翻译引擎');
    action(flex(languages),'检查语言包',async()=>{
      try{
        if(!globalThis.Translator)throw Error();
        const targetLanguage=cfg().translation;
        const result=await Translator.availability({sourceLanguage:targetLanguage==='en'?'zh':'en',targetLanguage});
        target.textContent=t(result==='available'?'离线翻译可用':'系统缺少对应的离线语言包，未发送任何内容');
      }catch{target.textContent=t('此客户端没有离线翻译引擎')}
    });
  }
  function flyout(cls){
    return attr(el('div','mlFlyout '+cls,shadow),{popover:'manual',role:'group'});
  }
  function hide(){
    if(picker?.matches(':popover-open'))picker.hidePopover();
    picker?.replaceChildren();selected='';
  }
  function place(node,x,y){
    if(!editor()?.isConnected||!host.isConnected)return;
    if(!node.matches(':popover-open'))node.showPopover();
    const f=frameOf(editor(),node);
    Object.assign(node.style,{left:Math.max(f.left+4,Math.min(f.right-node.offsetWidth-6,x/f.z))+'px',
      top:Math.max(f.top+5,Math.min(f.bottom-node.offsetHeight-6,y/f.z))+'px'});
  }
  function menu(x,y,text='',suggestion=false){
    if(!cfg().assist||layer)return;
    picker??=flyout('mlQuick');
    hide();selected=text;
    const textValue=selected;
    if(selected){
      action(picker,'复制所选文字',()=>{ui.copy(textValue);hide()});
      action(picker,'翻译或增强选区',()=>{hide();seed(textValue)});
      action(picker,'检视选区',()=>{hide();stage.openText(textValue,'Selection')});
    }
    if(!suggestion){
      action(picker,'增强当前输入',()=>{hide();seed(raw(),true)},'','wand');

      action(picker,'切换模型',()=>{hide();openModel()});
    }
    for(const [name,title] of shortcuts){
      const b=action(picker,title,()=>{
        if(suggestion&&raw().trim()==='/'){original=raw();toolOrigin=route();insert(name+' ','replace')}
        else command(name);
      });
      el('code','',b,name);
    }
    if(suggestion)for(const [label,text] of templates)action(picker,label,()=>{
      if(raw().trim()!=='/')return hide();
      original=raw();toolOrigin=route();insert(t(text)+'\n\n','replace');
    });
    place(picker,x,y);
  }
  function updateShelf(){
    if(layer)return;
    const c=cfg(),e=editor(),now=data().context?.percent;
    const high=c.guard&&Number.isFinite(now)&&now>=c.guardAt&&data().selection==='current';
    const ident=(route()||'')+'/'+c.guardAt;
    if(!high)dismissed='';
    // Our flyout is in the browser top layer. Give native composer popups
    // priority even when they live outside the composer in a React portal.
    const popup=selectedMenu?.isConnected||e?.closest('[data-composer-rows]')?.querySelector(
      'button[aria-expanded=true],[aria-haspopup][data-state=open]');
    if(popup||!c.assist||!e?.isConnected||!host.isConnected||!c.commands&&(!high||dismissed===ident)){
      if(dock?.matches(':popover-open'))dock.hidePopover();
      return;
    }
    if(!dock){
      dock=flyout('mlShelf');
      shelf=button(dock,'icon',t('输入助手'),()=>{
        const r=dock.getBoundingClientRect();menu(r.left,r.top-282);
      });icon(shelf,'wand');
      guard=action(dock,'压缩',()=>command('/compact'),'mlWarn');
      const cancel=button(dock,'icon',t('暂时忽略'),()=>{dismissed=(route()||'')+'/'+cfg().guardAt;updateShelf()});
      icon(cancel,'close');
    }
    const b=(e.closest('[data-composer-surface-variant]')||e).getBoundingClientRect();
    guard.hidden=dock.lastChild.hidden=!high||dismissed===ident;shelf.hidden=!c.commands;
    guard.querySelector('span').textContent=Math.round(now||0)+'% · '+t('压缩');
    const right=innerWidth-b.right>dock.offsetWidth+40&&b.width>420;
    place(dock,right?b.right+7:b.right-(high?153:46),right?b.top+10:b.top-40);
  }
  function routeSync(){
    const id=route()||'';
    if(marked===id)return;
    flush();hide();clearAssistant();clearMenus();marked=id;
    if(draftBox)draftBox.value='';
    if(active())loadDraft();
  }
  function layout(){
    if(layer)return;
    if(cfg().assist&&(cfg().translateTitles||cfg().translateStatus)&&!translateObserver&&globalThis.Translator&&editor()?.isConnected)syncTranslation();
    routeSync();
    updateShelf();
  }
  function refresh(changed){
    if(changed){
      clearMenus();
      if(!cfg().drafts||!cfg().assist)clearDraft();
      if(!cfg().assist){hide();clearAssistant()}
      if(!cfg().sideChat||!cfg().assist)clearChat();
      if(active())loadDraft();
      syncTranslation();
    }
    layout();
  }
  function key(e){
    if(e.key==='Escape'&&picker?.matches(':popover-open')){hide();editor()?.focus({preventScroll:true});return true}
    if(e.key==='Escape'&&selectedMenu){clearMenus();return false}
    if(cfg().assist&&e.key==='Tab'&&e.target===editor()&&picker?.matches(':popover-open')){
      picker.querySelector('button')?.focus();return true;
    }
    return false;
  }
  if(!layer){
    listen(document,'pointerdown',e=>{
      if(!e.composedPath().includes(host))hide();
      const trigger=e.target.closest?.(selectors);
      if(trigger&&trigger===getTrigger())watchMenu(trigger);
      else if(modelWaiting&&!selectedMenu?.contains(e.target))clearMenus();
    },true);
    listen(document,'keydown',e=>{
      if(['Enter',' ','ArrowDown'].includes(e.key)&&e.target===getTrigger())watchMenu(e.target);
    },true);
    listen(document,'contextmenu',e=>{
      if(!cfg().assist||!cfg().contextMenu||e.shiftKey||e.defaultPrevented||e.composedPath().includes(host))return;
      const area=editor()?.closest('[data-includes-composer],[data-app-shell-main-pane]')||document.body;
      if(!area.contains(e.target)||!e.target.closest('[data-turn-transcript],[data-codex-composer],[data-final-response],[data-markdown-text-tone],[data-user-message-bubble]'))return;
      const text=window.getSelection()?.toString()||'';
      e.preventDefault();e.stopPropagation();menu(e.clientX,e.clientY,text);
    },true);
    listen(document,'input',e=>{
      if(e.target!==editor()||e.isComposing)return;
      capture(e);
      if(!cfg().assist||!cfg().suggest)return;
      if(raw().trim()==='/'){
        const b=e.target.getBoundingClientRect();menu(b.left,b.top-325,'',true);
      }else hide();
    },true);
    listen(document,'compositionend',e=>capture(e),true);
    listen(document,'focusout',e=>{if(e.target===editor()&&draftKey)flush()},true);
    listen(window,'blur',flush);
  }
  function detach(){
    hide();flush();clearAssistant();clearMenus();clearTranslations();
    if(dock?.matches(':popover-open'))dock.hidePopover();
  }
  return {build,layout,refresh,insert,seed,key,detach,receive,request:()=>request,dispose:detach,
    forget(){clearDraft();clearMenus()},
    power(){restKey();if(menuSheet)menuSheet.replaceSync(keyStyles(cfg().modelView==='keys'))},
    render(){
      if(!modelLabel)return;
      const trigger=getTrigger(),name=trigger?.querySelector('[data-model-selection-label]')?.textContent;
      modelLabel.textContent=name||ui.humanModel(data().model,data().reasoning_effort);
    },
    page(id){
      if(id==='ai')loadDraft();
      if(!id)clearAssistant();
    }};
})
