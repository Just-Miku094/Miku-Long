// Read only nodes mounted by Codex. Rows stay under their original React
// parents. Jump targets and tab handles never leave the renderer.
(function createWorkspace(ui){
  'use strict';
  const {cfg,editor,shadow,signal,el,attr,button,listen,icon,group,flag,choice,note,action,control,flex,store,
    t,layer,stage,notice,frameOf,anchor,route,close,pinned,active,page}=ui;
  const turnSelector='[data-local-conversation-user-anchor],[data-user-message-bubble],[data-message-author-role="user"]';
  const projectSel='[data-app-action-sidebar-project-row]';
  let area=null,scroller=null,rail=null,pop=null,railList=null,menuTimer=0,collapsed=false,
    outline=null,query=null,projectBox=null,vertical=null,paths={},loading=null,opened=false,
    lastSig='',lastTurns=[],scope=null,painted='',motion=0,mid=null,middleCursor=null,
    fixed=null,manual=false,wakeTimer=0,lastScope='',highlightA=null,highlightB=null,lastProjects='',projectEpoch=0;
  const folds=new Map(),tagged=new Set(),projectBadges=new Map(),openedGroups=new Set();
  const layoutObserver=new ResizeObserver(()=>moveRail());
  const watcher=new MutationObserver(records=>{
    if(records.every(r=>r.target.closest?.('[data-ml-code-tools]')))return;
    if(fixed!==null&&!manual&&scroller)scroller.scrollTop=fixed;
    queueScan();
  });
  function queueScan(){
    if(wakeTimer)return;
    wakeTimer=setTimeout(()=>{wakeTimer=0;scan()},126);
  }
  function turns(){
    if(!area)return [];
    const nodes=[];
    for(const node of area.querySelectorAll(turnSelector)){
      const root=node.closest('[data-virtualized-turn],[data-turn-key]')||node;
      if(nodes.some(n=>n.root===root||n.root.contains(root)||root.contains(n.root)))continue;
      const msg=root.querySelector('[data-user-message-bubble]')||node;
      const label=(msg.textContent||'').slice(0,300).replace(/\s+/g,' ').trim();
      if(!node.getClientRects().length||!label)continue;
      nodes.push({root,label:label.slice(0,120),index:nodes.length+1});
      if(nodes.length>=150)break;
    }
    return nodes;
  }
  function jump(item){
    if(!item?.root?.isConnected){lastSig='';renderOutline();return}
    unlock();
    item.root.scrollIntoView({block:'start',inline:'nearest',behavior:ui.compactMotion()?'instant':'smooth'});
    if(!ui.compactMotion())item.root.animate([{outline:'2px solid #6096ec92'},{outline:'2px solid #6096ec00'}],{duration:1050});
    hidePop();
    if(!pinned())close();
  }
  function step(offset){
    const list=turns();
    if(!list.length)return false;
    const top=(scroller?.getBoundingClientRect().top||0)+22;
    const first=list.findIndex(n=>n.root.getBoundingClientRect().top>top);
    const target=offset>0?(first<0?list.length-1:first):
      (list.findLast(n=>n.root.getBoundingClientRect().top<top-38)?.index-1||0);
    jump(list[Math.max(0,target)]);return true;
  }
  function fillOutline(box,list){
    if(!box)return;
    box.replaceChildren();
    for(const item of list){
      const b=button(box,'mlJump',item.label,()=>jump(item));
      el('small','',b,String(item.index).padStart(2,'0'));el('span','',b,item.label);
    }
    if(!list.length)note(box,'暂无可跳转的已加载轮次');
  }
  function renderOutline(force=false){
    if(!area||!opened&&(!active()||page()!=='work'))return;
    const list=turns(),filter=(query?.value||'').trim().toLowerCase();
    const sig=JSON.stringify([filter,list.map(x=>x.label)]);
    if(!force&&sig===lastSig&&list.every((x,i)=>lastTurns[i]?.root===x.root))return;
    lastSig=sig;lastTurns=list;
    if(active()&&page()==='work')fillOutline(outline,list.filter(n=>n.label.toLowerCase().includes(filter)));
    if(opened)fillOutline(railList,list);
  }
  function tabs(){
    return Array.from(document.querySelectorAll(
      '[data-app-shell-right-panel] [role=tab],[data-app-shell-side-panel] [role=tab],[data-side-panel] [role=tab],'+
      '[data-panel-tabs] [role=tab],[data-app-shell-right-panel-tabs] [role=tab],[data-right-panel] [role=tab],'+
      'main [role=tablist] [role=tab]'
    )).filter(n=>!area?.contains(n)&&!n.closest('[data-codex-composer-root],nav,[role=dialog]')&&n.getClientRects().length&&!n.disabled).slice(0,24);
  }
  function drawTabs(parent,list){
    for(const [i,tab] of list.entries()){
      const name=(tab.getAttribute('aria-label')||tab.innerText||tab.title||String(i+1)).slice(0,100);
      const b=attr(button(parent,'mlVTab',name,()=>{if(tab.isConnected)tab.click();queueScan()}),{'aria-pressed':tab.getAttribute('aria-selected')==='true'});
      el('b','',b,name.replace(/\s/g,'').slice(0,1).toUpperCase()||String(i+1));el('span','',b,name);
    }
  }
  function hidePop(){
    opened=false;clearTimeout(menuTimer);
    if(pop?.matches(':popover-open'))pop.hidePopover();
    railList?.replaceChildren();
  }
  function showPop(){
    if(!rail?.isConnected||!pop?.isConnected)return;
    clearTimeout(menuTimer);
    if(!pop.matches(':popover-open'))pop.showPopover();
    opened=true;moveRail();renderOutline(true);
  }
  function moveRail(){
    if(!rail?.matches(':popover-open')||!area||!anchor())return;
    const frame=frameOf(anchor(),rail),box=frame.rect(area),floor=frame.rect(anchor()).top;
    const top=Math.max(frame.top+44,box.top+38);
    const height=Math.max(0,Math.min(floor-25,frame.bottom-16)-top);
    const x=Math.min(box.right,frame.right)-rail.offsetWidth-6;
    rail.style.visibility=height<84||box.width<335||!rail.childElementCount?'hidden':'';
    Object.assign(rail.style,{left:x+'px',top:top+'px',maxHeight:height+'px'});
    if(opened){
      const width=Math.max(140,Math.min(290,x-frame.left-18));
      Object.assign(pop.style,{left:Math.max(frame.left+4,x-width-6)+'px',top:top+'px',width:width+'px',maxHeight:height+'px'});
    }
  }
  let railTabs=[],railSig='';
  function refreshRail(force=false){
    const c=cfg();
    if(layer||!area||!ui.host.isConnected||!(c.rail||c.tabs||c.scrollLock)){
      hidePop();
      if(rail?.matches(':popover-open'))rail.hidePopover();
      return;
    }
    if(!rail){
      rail=attr(el('div','mlRail',shadow),{popover:'manual',role:'toolbar','aria-label':t('快捷导轨')});
      pop=attr(el('section','mlFlyout',shadow),{popover:'manual','aria-label':t('会话大纲')});
      el('h3','mlHeading',pop,t('会话大纲'));railList=el('div','mlList',pop);
      for(const n of [pop,rail]){
        listen(n,'pointerenter',()=>clearTimeout(menuTimer));
        listen(n,'pointerleave',()=>{clearTimeout(menuTimer);menuTimer=setTimeout(hidePop,280)});
      }
    }
    const items=c.tabs?tabs():[];
    const sig=[langCode(),c.rail,c.tabs,c.scrollLock,collapsed,fixed!==null,items.map(x=>x.getAttribute('aria-selected')+x.textContent).join('|')].join();
    if(force||sig!==railSig||items.some((n,i)=>n!==railTabs[i])){
      railTabs=items;railSig=sig;rail.replaceChildren();
      function tool(name,shape,fn){
        const b=button(rail,'icon',t(name),fn);
        icon(b,shape);return b;
      }
      if(c.rail){
        const outlineButton=tool('会话大纲','sidebar',showPop);
        listen(outlineButton,'pointerenter',showPop);listen(outlineButton,'focus',showPop);
        tool('上一轮','arrow',()=>step(-1));tool('下一轮','arrow',()=>step(1)).classList.add('mlDown');
      }
      if(c.scrollLock){
        const lock=tool(fixed===null?'锁定阅读位置':'恢复滚动','pin',()=>{if(fixed===null)lockScroll();else unlock()});
        lock.setAttribute('aria-pressed',fixed!==null);
      }
      if(c.tabs&&items.length){
        tool(collapsed?'展开标签':'折叠标签',collapsed?'prev':'next',()=>{collapsed=!collapsed;refreshRail(true)});
        drawTabs(rail,items);
      }
      rail.toggleAttribute('data-expanded',!collapsed&&!!items.length);
    }
    if(rail.childElementCount&&!rail.matches(':popover-open'))rail.showPopover();
    if(!rail.childElementCount&&rail.matches(':popover-open'))rail.hidePopover();
    moveRail();
  }
  function langCode(){return cfg().language}
  function lockScroll(){
    if(!scroller)return;
    fixed=scroller.scrollTop;manual=false;refreshRail(true);
  }
  function unlock(){if(fixed!==null){fixed=null;manual=false;refreshRail(true)}}
  function userScroll(){if(fixed!==null){manual=true;unlock()}}
  function clearCode(){
    for(const [pre,tools] of folds){pre.removeAttribute('data-ml-folded');tools.remove()}
    folds.clear();
    for(const n of tagged)n.removeAttribute('data-ml-code');
    tagged.clear();
    if(highlightA){CSS.highlights.delete('ml-added');CSS.highlights.delete('ml-removed');highlightA=highlightB=null}
    if(scope){document.adoptedStyleSheets=document.adoptedStyleSheets.filter(s=>s!==scope);scope=null}
    painted='';
  }
  function scanCode(){
    const c=cfg();
    const signature=[c.fold,c.sticky,c.inlineDiff,c.codeWrap].join();
    if(signature!==painted){clearCode();painted=signature}
    if(!area||!(c.fold||c.sticky||c.inlineDiff||c.codeWrap))return;
    if(!scope){
      scope=new CSSStyleSheet();
      scope.replaceSync(
        '[data-ml-code-tools]{display:flex;align-items:center;gap:6px;padding:5px 8px;font:12px/1.4 system-ui;color:inherit;background:var(--color-token-main-surface-secondary,Canvas);border-radius:8px 8px 0 0;'+
        (c.sticky?'position:sticky;top:3px;z-index:1;':'')+'}'+
        '[data-ml-code-tools] button{border:0;padding:3px 8px;color:inherit;background:transparent;cursor:pointer;border-radius:6px;font:inherit}'+
        '[data-ml-code-tools] button:hover{background:color-mix(in srgb,currentColor 10%,transparent)}'+
        '[data-ml-code-tools] span{margin-inline-end:auto;overflow:hidden;text-overflow:ellipsis}'+
        '[data-ml-folded]{display:none!important}'+
        (c.codeWrap?'[data-ml-code],[data-ml-code] code{white-space:pre-wrap!important;overflow-wrap:anywhere!important}':'')+
        '::highlight(ml-added){background-color:#2eb77838}::highlight(ml-removed){background-color:#ed727633}'
      );
      document.adoptedStyleSheets=[...document.adoptedStyleSheets,scope];
    }
    for(const [pre,tools] of folds)if(!area.contains(pre)||pre.previousElementSibling!==tools){
      tools.remove();pre.removeAttribute('data-ml-folded');folds.delete(pre);
    }
    for(const n of tagged)if(!area.contains(n)){n.removeAttribute('data-ml-code');tagged.delete(n)}
    if(c.inlineDiff&&globalThis.Highlight&&CSS.highlights){
      if(!highlightA){
        CSS.highlights.set('ml-added',highlightA=new Highlight());
        CSS.highlights.set('ml-removed',highlightB=new Highlight());
      }
      highlightA.clear();highlightB.clear();
    }
    const pres=area.querySelectorAll('[data-turn-transcript] pre,[data-markdown-text-tone] pre,[data-final-response] pre,pre[data-diff]');
    for(const pre of [...pres].slice(-100)){
      if(pre.closest('[contenteditable=true],[data-codex-composer-root]'))continue;
      if(!tagged.has(pre)){pre.setAttribute('data-ml-code','');tagged.add(pre)}
      const code=pre.querySelector('code')||pre;
      const lang=(code.className||'').match(/(?:lang(?:uage)?-)([\w.+-]+)/)?.[1]||code.getAttribute('data-language')||pre.getAttribute('data-language')||'';
      const text=(code.textContent||'').slice(0,262144);
      if(highlightA&&(pre.hasAttribute('data-diff')||/^(diff|patch)$/i.test(lang)||/^(diff --git |@@ -|--- .*\n\+\+\+ )/m.test(text))){
        const lines=[...text.matchAll(/^[+-].+/gm)].filter(m=>!/^(\+\+\+|---)/.test(m[0])).slice(0,1200);
        const walker=document.createTreeWalker(code,NodeFilter.SHOW_TEXT);
        let start=0,n,line=0;
        while((n=walker.nextNode())&&line<lines.length){
          const end=start+n.length;
          while(line<lines.length&&lines[line].index<end){
            const item=lines[line],until=item.index+item[0].length;
            const r=new Range();r.setStart(n,Math.max(0,item.index-start));r.setEnd(n,Math.min(n.length,until-start));
            (item[0][0]==='+'?highlightA:highlightB).add(r);
            if(until>end)break;
            line++;
          }
          start=end;
        }
      }
      const count=text.split('\n').length;
      if(!(c.sticky||c.fold&&count>=8))continue;
      if(!folds.has(pre)){
        const tools=attr(el('div'),{'data-ml-code-tools':'',contenteditable:false});
        el('span','',tools);
        if(c.fold){
          const toggle=button(tools,'',t('折叠代码'),()=>{
            const hidden=pre.toggleAttribute('data-ml-folded');
            toggle.textContent=t(hidden?'展开':'折叠');toggle.setAttribute('aria-expanded',!hidden);
          },t('折叠'));
          toggle.setAttribute('aria-expanded','true');
        }
        button(tools,'',t('复制代码'),()=>ui.copy(code.innerText||code.textContent),t('复制'));
        button(tools,'',t('在检视台打开'),()=>stage.openText(code.textContent,lang||'code'),t('检视'));
        pre.before(tools);folds.set(pre,tools);
      }
      const info=folds.get(pre).firstChild,value=(lang||'Code')+' · '+count;
      if(info.textContent!==value)info.textContent=value;
    }
  }
  function projectKey(value){
    // Only a stable local discriminator is written to the group index.
    let x=2166136261,y=1013904223;
    for(let i=0;i<value.length;i++){
      x=Math.imul(x^value.charCodeAt(i),16777619);y=Math.imul(y^value.charCodeAt(i),2246822519);
    }
    return (x>>>0).toString(36)+'-'+(y>>>0).toString(36);
  }
  function projects(){
    return [...document.querySelectorAll(projectSel)].slice(0,200).map((node,index)=>{
      const name=node.getAttribute('data-app-action-sidebar-project-label')||node.getAttribute('aria-label')||node.textContent.trim();
      const id=node.getAttribute('data-app-action-sidebar-project-id');
      return {name:name.slice(0,90),key:id?projectKey(id):null,node,index};
    }).filter(p=>p.key);
  }
  function clearBadges(){
    for(const b of projectBadges.values())b.remove();
    projectBadges.clear();
  }
  function badges(list){
    for(const [node,b] of projectBadges)if(!node.isConnected||!paths[list.find(p=>p.node===node)?.key]?.group){b.remove();projectBadges.delete(node)}
    for(const item of list){
      const value=paths[item.key]?.group;
      if(!value)continue;
      let badge=projectBadges.get(item.node);
      if(!badge?.isConnected){
        badge=attr(el('small','',item.node),{'data-ml-partition':'',title:value});
        badge.style.cssText='display:inline-block;max-width:34%;padding:1px 5px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;pointer-events:none;border-radius:5px;background:#5487e324;font-size:10px;line-height:1.6;';
        projectBadges.set(item.node,badge);
      }
      const name=value.split('/').pop();
      if(badge.textContent!==name)badge.textContent=name;
      badge.title=value;
    }
  }
  async function readGroups(){
    if(!cfg().partitions||layer)return;
    if(!loading)loading=store.get('projects.tree').then(items=>{
      for(const [id,data] of Object.entries(items||{}).slice(0,500)){
        if(/^[0-9a-z]+-[0-9a-z]+$/.test(id)&&typeof data?.group==='string'&&data.group.split('/').length<=3&&data.group.length<=80)paths[id]={group:data.group,order:Number.isFinite(data.order)?data.order:999};
      }
    });
    await loading;
    if(!signal.aborted&&cfg().partitions)renderProjects(true);
  }
  async function saveGroups(){
    const id=++projectEpoch;renderProjects(true);
    const ok=await store.put('projects.tree',paths);
    if(id===projectEpoch&&!ok)notice('当前只能在本次窗口保留');
  }
  function renderProjects(force=false){
    if(!cfg().partitions||layer){clearBadges();projectBox?.replaceChildren();lastProjects='';return}
    const raw=projects();
    badges(raw);
    if(!projectBox||!active()||page()!=='work')return;
    const sig=JSON.stringify([raw.map(n=>n.key),paths]);
    if(!force&&lastProjects===sig)return;
    lastProjects=sig;
    projectBox.replaceChildren();
    if(!raw.length){note(projectBox,'展开 Codex 侧栏以载入项目');return}
    const order=a=>paths[a.key]?.order??a.index+10000;
    const ordered=raw.sort((a,b)=>order(a)-order(b));
    const tree=new Map([['',projectBox]]);
    let dragging=null;
    function into(path){
      if(tree.has(path))return tree.get(path);
      const parts=path.split('/'),label=parts.pop(),parent=into(parts.join('/'));
      const branch=el('details','mlBranch',parent);
      el('summary','',branch,label);
      branch.open=!openedGroups.has(path);
      listen(branch,'toggle',()=>{if(branch.isConnected)branch.open?openedGroups.delete(path):openedGroups.add(path)});
      tree.set(path,branch);return branch;
    }
    function move(index,dest){
      if(dest<0||dest>=ordered.length||index===dest)return;
      const [entry]=ordered.splice(index,1);ordered.splice(dest,0,entry);
      ordered.forEach((n,i)=>paths[n.key]={group:paths[n.key]?.group||'',order:i});saveGroups();
    }
    for(const [i,p] of ordered.entries()){
      const value=paths[p.key]?.group||'';
      const line=attr(el('div','mlProject',into(value)),{draggable:true});
      listen(line,'dragstart',e=>{dragging=i;e.dataTransfer.effectAllowed='move'});
      listen(line,'dragover',e=>{if(dragging!=null)e.preventDefault()});
      listen(line,'dragend',()=>{dragging=null});
      listen(line,'drop',e=>{if(dragging!=null){e.preventDefault();move(dragging,i);dragging=null}});
      const top=flex(line);
      action(top,p.name,()=>{projects().find(n=>n.key===p.key)?.node.click()},'mlProjectName');
      for(const [dir,label] of [[-1,'上移'],[1,'下移']]){
        const b=button(top,'icon'+(dir===1?' mlDown':''),t(label),()=>move(i,i+dir));
        icon(b,'arrow');b.disabled=i+dir<0||i+dir>=ordered.length;
      }
      const input=attr(el('input','mlInput',line),{type:'text',maxlength:80,placeholder:t('分区 / 小组 / 子组'),'aria-label':t('分区')+' '+p.name});
      input.value=value;
      listen(input,'change',()=>{
        const parts=input.value.split('/').map(x=>x.trim()).filter(Boolean);
        if(parts.length>3){input.value=value;return notice('最多三级分区')}
        paths[p.key]={group:parts.join('/'),order:order(p)};saveGroups();
      });
      listen(input,'keydown',e=>{if(e.key==='Enter'&&!e.isComposing)input.blur()});
    }
  }
  function build(){
    const tools=group('work','会话大纲','只列出 Codex 当前已加载的提问。切换会话即清空。','outline 跳转');
    query=attr(el('input','mlInput mlFull',tools),{placeholder:t('查找提问'),type:'search','aria-label':t('查找提问')});
    listen(query,'input',()=>renderOutline(true));
    outline=el('div','mlList mlTurns',tools);
    flag(tools,'rail','会话快捷导轨','悬停展开大纲');
    flag(tools,'jump','上下轮跳转','Alt + ↑ / ↓');
    flag(tools,'scrollLock','阅读锁按钮','点击导轨上的图钉固定当前位置，手动滚动时解锁。');
    const workspace=group('work','阅读与操作','','code 代码');
    flag(workspace,'sticky','代码标题栏吸顶');
    flag(workspace,'fold','折叠长代码');
    flag(workspace,'codeWrap','代码自动换行');
    flag(workspace,'inlineDiff','行内差异高亮','为已加载的补丁标记新增和删除行。');
    flag(workspace,'strictFocus','保持输入焦点','在回复区点击空白后恢复此前的输入焦点。');
    choice(workspace,'scroll','鼠标中键滚屏',{off:'关闭',both:'双模式',hold:'按住',toggle:'点按'});
    const tabsGroup=group('work','右侧标签','','tabs');
    flag(tabsGroup,'tabs','纵向标签栏','仅显示客户端当前打开的侧栏标签。');
    vertical=el('div','mlTabBank',tabsGroup);
    const projectGroup=group('work','项目分区','在工作台中整理侧栏项目。输入 / 分隔层级，拖动或按箭头排序。','sidebar project');
    flag(projectGroup,'partitions','启用本地分区','本机记录分区名、项目标识摘要及排序。');
    projectBox=el('div','mlProjectBox',projectGroup);
    action(flex(projectGroup),'清除分区',async()=>{
      const old=paths;paths={};openedGroups.clear();await saveGroups();
      notice('已清除分区',()=>{paths=old;saveGroups()});
    });
    control(projectBox,()=>{projectBox.hidden=!cfg().partitions});
    lastProjects='';lastSig='';
  }
  function stopMiddle(){
    if(motion)cancelAnimationFrame(motion);
    middleCursor?.remove();middleCursor=null;motion=0;mid=null;
  }
  function scrollStep(now){
    if(!mid||!scroller||!scroller.isConnected)return stopMiddle();
    const dy=mid.y-mid.start,dt=Math.min(32,now-mid.last);
    mid.last=now;
    if(Math.abs(dy)>6)scroller.scrollTop+=Math.sign(dy)*Math.min(2.8,Math.pow(Math.abs(dy)-6,1.27)/295)*dt;
    motion=requestAnimationFrame(scrollStep);
  }
  function startMiddle(e){
    if(mid){stopMiddle();e.preventDefault();return}
    if(e.button!==1||!scroller?.contains(e.target)||cfg().scroll==='off'||e.composedPath().includes(ui.host)||
       e.target.closest('a,button,[role=button],input,textarea,[contenteditable=true],[data-codex-composer-root]'))return;
    e.preventDefault();unlock();
    mid={start:e.clientY,y:e.clientY,last:performance.now(),time:performance.now(),moved:false};
    middleCursor=attr(el('div','',document.body,'↕'),{'data-ml-wheel':'','aria-hidden':true});
    middleCursor.style.cssText='position:fixed;z-index:298;pointer-events:none;transform:translate(-50%,-50%);background:#182640cc;color:white;border:1px solid #b2d1ed;border-radius:50%;font:18px/28px system-ui;text-align:center;width:30px;left:'+e.clientX+'px;top:'+e.clientY+'px';
    motion=requestAnimationFrame(scrollStep);
  }
  function scan(){
    if(!area)return;
    if(!area.isConnected)return detach();
    scanCode();renderOutline();refreshRail();renderProjects();
  }
  function watch(){
    watcher.disconnect();
    const c=cfg();
    if(!area)return;
    if(c.rail||c.sticky||c.fold||c.inlineDiff||c.codeWrap||c.scrollLock||active()&&page()==='work'){
      watcher.observe(area,{subtree:true,childList:true,characterData:c.inlineDiff||c.fold});
    }
    if(c.tabs||c.partitions){
      for(const root of [c.tabs&&document.querySelector('[data-app-shell-right-panel],[data-app-shell-side-panel],[data-side-panel],[data-right-panel],[data-panel-tabs]'),c.partitions&&document.querySelector('nav '+projectSel)?.closest('nav')]){
        if(root)watcher.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-selected','data-app-action-sidebar-project-id']});
      }
    }
  }
  function layout(force=false){
    if(layer)return;
    const e=editor(),node=e?.closest('[data-includes-composer]')||e?.closest('[data-app-shell-main-pane]')||e&&document.body;
    const viewport=e?.closest('[data-app-action-timeline-scroll]')||node?.querySelector('[data-app-action-timeline-scroll]')||node;
    const id=route()||'';
    if(area!==node||scroller!==viewport||lastScope!==id){
      detach();lastScope=id;area=node;scroller=viewport;
      if(!area)return;
      layoutObserver.observe(area);
      if(query)query.value='';
      force=true;
    }
    if(!area)return;
    if(force){
      if(!cfg().scrollLock)unlock();
      if(cfg().scroll==='off')stopMiddle();
      watch();scan();
      if(cfg().partitions)readGroups();
    }else if(cfg().rail||cfg().tabs||cfg().scrollLock)refreshRail();
  }
  function detach(){
    stopMiddle();hidePop();watcher.disconnect();layoutObserver.disconnect();
    if(rail?.matches(':popover-open'))rail.hidePopover();
    clearCode();clearBadges();clearTimeout(wakeTimer);wakeTimer=0;
    scroller=area=fixed=null;lastTurns=[];lastSig=lastProjects=railSig='';railTabs=[];
    outline?.replaceChildren();vertical?.replaceChildren();
  }
  function key(e){
    if(layer)return false;
    if(e.key==='Escape'){
      if(mid){stopMiddle();return true}
      if(opened){hidePop();return true}
    }
    if(cfg().jump&&e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&['ArrowUp','ArrowDown'].includes(e.key)&&
       !e.composedPath().some(a=>a.matches?.('input,select,textarea,[role=menu],[role=listbox]')))return step(e.key==='ArrowUp'?-1:1);
    if(['PageUp','PageDown','Home','End','ArrowDown','ArrowUp'].includes(e.key)&&!editor()?.contains(e.target))userScroll();
    return false;
  }
  if(!layer){
    listen(document,'pointerdown',e=>{
      if(opened&&!e.composedPath().includes(ui.host))hidePop();
      if(e.button!==0||!area?.contains(e.target)||e.composedPath().includes(ui.host))return;
      if(scroller===e.target)userScroll();
      if(!cfg().strictFocus||document.activeElement!==editor()||!e.target.matches('[data-app-action-timeline-scroll],[data-includes-composer],[data-turn-transcript]'))return;
      const current=editor();
      document.addEventListener('pointerup',up=>{
        if(current===editor()&&current?.isConnected&&document.getSelection()?.isCollapsed&&
           Math.hypot(e.clientX-up.clientX,e.clientY-up.clientY)<5&&document.activeElement===document.body)current.focus({preventScroll:true});
      },{once:true,capture:true,signal});
    },true);
    listen(document,'mousedown',startMiddle,true);
    listen(window,'mousemove',e=>{if(mid){mid.y=e.clientY;mid.moved||=Math.abs(mid.y-mid.start)>6}},true);
    listen(window,'mouseup',e=>{
      if(mid&&e.button===1&&(cfg().scroll==='hold'||cfg().scroll==='both'&&(mid.moved||performance.now()-mid.time>250)))stopMiddle();
    },true);
    listen(window,'blur',stopMiddle);
    for(const name of ['wheel','touchstart'])listen(document,name,e=>{if(scroller?.contains(e.target))userScroll()},true);
    listen(document,'scroll',e=>{
      if(e.target===scroller&&fixed!==null&&!manual&&Math.abs(scroller.scrollTop-fixed)>1)scroller.scrollTop=fixed;
    },true);
  }
  return {build,layout,detach,key,refresh:changed=>{if(changed)layout(true);else if(cfg().tabs)refreshRail()},
    forget(){++projectEpoch;paths={};loading=null;openedGroups.clear();clearBadges();lastProjects='';projectBox?.replaceChildren()},
    page(name){
      watch();
      if(name==='work'){
        renderOutline(true);renderProjects(true);
        vertical.replaceChildren();
        const list=tabs();if(list.length)drawTabs(vertical,list);else note(vertical,'未检测到可切换的侧栏标签');
      }else{outline?.replaceChildren();vertical?.replaceChildren();projectBox?.replaceChildren();lastProjects='';lastTurns=[];lastSig=''}
    },
    dispose(){detach();rail?.remove();pop?.remove()}
  };
})
