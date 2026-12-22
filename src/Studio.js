// Miku-Long workbench. One settings boundary, one focus model and one drawer.
// No document from a file or model is ever interpreted as executable code.
(function createStudio(api){
  'use strict';
  const {kit,signal,el,attr,button,listen,icon,layer,prefs,update,select,shadow,panel}=api;
  const {schema}=kit;
  const keys=['look','work','system','wall','pets','ai'];
  const titles=['外观','工作区','系统','壁纸','桌宠','助手'];
  const optional=[null,null,null,'walls','petTools','assist'];
  const defaults={},controls=[],groups=[],pages=[];
  const fallbackAccent='#5379f6';
  for(const [key,rule] of Object.entries(schema))defaults[key]=Array.isArray(rule)?rule[0]:rule==='color'?fallbackAccent:rule==='font'?'':rule;
  function valid(rule,v){
    if(Array.isArray(rule))return typeof rule[0]==='string'?rule.includes(v):Number.isInteger(v)&&v>=rule[1]&&v<=rule[2];
    if(rule==='color')return typeof v==='string'&&/^#[\da-f]{6}$/i.test(v);
    if(rule==='font')return typeof v==='string'&&/^[\p{L}\p{N} _.-]{0,64}$/u.test(v);
    return typeof rule==='boolean'&&typeof v==='boolean';
  }
  function safe(obj,partial=false){
    const next=partial?{}:{...defaults};
    for(const [key,rule] of Object.entries(schema))if(valid(rule,obj?.[key]))next[key]=obj[key];
    return next;
  }
  let cfg=safe(prefs().studio),lastRaw=prefs().studio;
  const store=kit.storage(api);
  let active=false,built=false,section=-1,drawer,root,results,search,showClear,banner,message,revert,undo=null,timeout=0;
  let pause=false,low=false,battery=null,visible=document.hasFocus(),batteryRequested=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const modules=[];
  const lang=()=>{
    const name=cfg.language==='auto'?(navigator.language||'en'):cfg.language;
    if(/^zh/i.test(name))return /TW|HK|Hant/i.test(name)?'zh-TW':'zh-CN';
    return /^pt/i.test(name)?'pt-BR':name.split('-')[0];
  };
  function t(value){
    const list=kit.locale[value];
    return Array.isArray(list)?(list[kit.locale.languages.indexOf(lang())]||value):value;
  }
  function set(changes,other={},quiet=false){
    const next={...cfg,...safe(changes,true)};
    if(JSON.stringify(next)===JSON.stringify(cfg)&&!Object.keys(other).length)return;
    if(next.language!==cfg.language&&built)rebuild();
    update({...other,studio:next},quiet);
    if(quiet)refresh();
  }
  function notice(text,back,delay=back?6000:3500){
    if(!banner||signal.aborted)return;
    clearTimeout(timeout);undo=back||null;
    message.textContent=t(text);
    revert.hidden=!back;
    banner.hidden=false;
    timeout=setTimeout(dismiss,delay);
  }
  function dismiss(){clearTimeout(timeout);undo=null;if(banner)banner.hidden=true}
  function doUndo(){
    const previous=undo;
    dismiss();previous?.();
  }
  function apply(changes,more={},description='设置已更新',afterUndo){
    const before={},original={};
    for(const key of Object.keys(changes))before[key]=cfg[key];
    for(const key of Object.keys(more))original[key]=prefs()[key];
    set(changes,more);
    notice(description,()=>{set(before,original);afterUndo?.()});
  }
  function control(node,refresh){controls.push({node,refresh});return node}
  function group(page,title,hint='',terms=''){
    const index=keys.indexOf(page);
    const node=el('section','mlGroup',pages[index]);
    const heading=el('h3','mlHeading',node,t(title));
    heading.id='ml-section-'+groups.length;node.setAttribute('aria-labelledby',heading.id);
    if(hint)note(node,hint);
    groups.push({node,index,terms:[terms,title,hint].join(' ').toLowerCase()});
    return node;
  }
  function row(parent,title,description){
    const line=el('div','mlRow',parent);
    const label=el('div','mlLabel',line);
    el('span','',label,t(title));
    if(description)note(label,description);
    return line;
  }
  function note(parent,text){return el('p','mlNote',parent,t(text))}
  function flex(parent,cls=''){return el('div','mlFlex '+cls,parent)}
  function action(parent,title,fn,cls='',shape){
    const b=button(parent,'mlAction '+cls,t(title),fn);
    if(shape)icon(b,shape);
    el('span','',b,t(title));return b;
  }
  function flag(parent,key,title,hint='',fn){
    const line=row(parent,title,hint);
    const on=()=>key in schema?cfg[key]:prefs()[key];
    const b=attr(button(line,'mlSwitch',t(title),()=>fn?fn(!on()):key in schema?set({[key]:!on()}):update({[key]:!on()})),{role:'switch','data-setting':key});
    return control(b,()=>b.setAttribute('aria-checked',!!on()));
  }
  function choice(parent,key,title,items,fn,cls=''){
    const wrap=el('div','mlChoice '+cls,parent);
    if(title)el('div','mlLabel',wrap,t(title));
    const grid=attr(el('div','mlOptions',wrap),{role:'group','aria-label':t(title||key),'data-setting':key});
    const list=Array.isArray(items)?items:Object.entries(items);
    grid.style.setProperty('--count',Math.min(4,list.length));
    for(const [value,label] of list){
      const b=attr(button(grid,'mlOption',t(label),()=>fn?fn(value):key in schema?set({[key]:value}):update({[key]:value})),{'data-value':value});
      el('span','',b,t(label));
      control(b,()=>b.setAttribute('aria-pressed',(key in schema?cfg[key]:prefs()[key])===value));
    }
    return grid;
  }
  function range(parent,key,title,unit='%',minStep=1,minimum){
    const line=row(parent,title);
    const [start,min,max]=schema[key];
    const slider=attr(el('input','mlRange',line),{type:'range','aria-label':t(title),'data-setting':key,min,max,step:minStep});
    const reset=button(line,'mlReadout',t('恢复默认值'),()=>set({[key]:start}));
    const change=()=>{
      let n=+slider.value;
      if(minimum&&n&&n<minimum)n=cfg[key]>=minimum?0:minimum;
      set({[key]:n});
    };
    listen(slider,'input',change);listen(slider,'change',change);
    return control(slider,()=>{
      slider.value=cfg[key];
      reset.textContent=minimum&&!cfg[key]?t('跟随'):cfg[key]+unit;
      slider.setAttribute('aria-valuetext',reset.textContent);
    });
  }
  function dropdown(parent,key,title,items,fn){
    const line=row(parent,title);
    const input=attr(el('select','mlInput',line),{'aria-label':t(title),'data-setting':key});
    for(const [k,name] of Object.entries(items))attr(el('option','',input,t(name)),{value:k});
    listen(input,'change',()=>fn?fn(input.value):set({[key]:input.value}));
    return control(input,()=>{input.value=key in schema?cfg[key]:prefs()[key]});
  }
  function download(blob,name){
    const url=URL.createObjectURL(blob);
    const a=attr(el('a','',shadow),{href:url,download:name,rel:'noreferrer'});
    a.hidden=true;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
  }
  async function copy(text){
    if(!text)return;
    try{await navigator.clipboard.writeText(text);notice('已复制')}
    catch{notice('剪贴板不可用，请选中文字后复制')}
  }
  function pick(parent,title,types,fn,cls='',multiple=false){
    const picker=attr(el('input','',parent),{type:'file',accept:types,'aria-label':t(title)});
    picker.hidden=true;picker.multiple=multiple;
    listen(picker,'change',async()=>{
      const files=[...picker.files];picker.value='';
      if(!files.length)return;
      try{await fn(multiple?files:files[0])}catch{notice('文件读取失败，请检查文件格式和大小')}
    });
    return action(parent,title,()=>picker.click(),cls);
  }
  function go(id){if(allowed(id))select(id==='system'?'settings':id)}
  const ui={...api,studioDefaults:defaults,cfg:()=>cfg,set,apply,store,t,notice,control,group,row,flex,note,action,flag,choice,range,dropdown,
    download,copy,pick,go,active:()=>active,page:()=>keys[section],paused:()=>pause,saving:()=>low,
    compactMotion:()=>cfg.motionMode==='reduce'||cfg.motionMode!=='full'&&reduced.matches||low};
  // Keep independent modules so a reduced integration never needs to inspect
  // the host page. The stage accepts only files explicitly opened by the user.
  const insights=kit.insights(ui),skin=kit.skin(ui),stage=kit.stage(ui);
  const assist=kit.assist({...ui,stage}),work=kit.work({...ui,stage,assist});
  stage.bind(assist);
  modules.push(insights,skin,stage,assist,work);
  function recomputePower(force=false){
    const reduce=cfg.saver==='always'||cfg.saver==='auto'&&!!battery&&(!battery.charging&&battery.level<=.35);
    const inactive=document.hidden||!visible;
    if(force||pause!==inactive||reduce!==low){
      pause=inactive;low=reduce;
      api.host.toggleAttribute('data-ml-save',low);
      for(const m of modules)m.power?.();
    }
    if(!batteryRequested&&cfg.saver==='auto'&&navigator.getBattery&&(cfg.wall!=='none'||cfg.ripple||cfg.flow||cfg.shimmer)){
      batteryRequested=true;
      navigator.getBattery().then(value=>{
        if(signal.aborted)return;
        battery=value;
        for(const key of ['chargingchange','levelchange'])listen(battery,key,()=>recomputePower());
        recomputePower();
      }).catch(()=>{});
    }
  }
  listen(document,'visibilitychange',()=>{visible=document.hasFocus();recomputePower()});
  listen(window,'blur',()=>{visible=false;recomputePower()});
  listen(window,'focus',()=>{visible=true;recomputePower()});
  listen(reduced,'change',()=>recomputePower(true));
  function settings(){
    const moduleGroup=group('system','可选模块','立即停用并隐藏对应页面，6 秒内可以撤销。','隐藏 模块 modules');
    for(const [i,key] of optional.entries())if(key){
      flag(moduleGroup,key,titles[i],['','','','暂停所有壁纸','同时切换桌宠显示','停用草稿、翻译和模型增强'][i],
        v=>apply({[key]:v},{},v?'已启用模块':'已停用模块'));
    }
    const system=group('system','语言与性能','','language power');
    dropdown(system,'language','工作台语言',{'zh-CN':'简体中文',auto:'跟随系统',en:'English','zh-TW':'繁體中文',ja:'日本語',ko:'한국어',es:'Español',fr:'Français',de:'Deutsch',tr:'Türkçe',vi:'Tiếng Việt','pt-BR':'Português (BR)'});
    choice(system,'saver','省电模式',{auto:'低电量',always:'常开',never:'关闭'});
    choice(system,'motionMode','界面动画',{auto:'跟随系统',reduce:'减少',full:'完整'});
    choice(system,'fps','动态场景帧率',{'15':'15','30':'30','60':'60'});
    note(system,'窗口失焦时暂停动态场景。省电时停用粒子、模糊和指针特效。');
    const settings=group('system','配置与快照','仅包含工作台外观与偏好。排除本地素材、对话、个人分组和模型线路。','偏好 再加载 export import backup');
    const privateFields=['drafts','translateTitles','translateStatus','strictFocus','partitions','effortMemory'];
    const portable=()=>{
      const settings={...cfg};
      for(const key of privateFields)delete settings[key];
      if(settings.wall==='custom')settings.wall='none';
      return {format:'Miku-Long.Studio',version:1,settings};
    };
    const restore=(values,description)=>{
      const options=safe(values,true);
      for(const k of privateFields)delete options[k];
      if(options.wall==='custom')delete options.wall;
      if(!Object.keys(options).length)throw Error();
      skin.stopWatching();apply(options,{},description);
    };
    const history=el('div','mlList',settings);
    let historyEpoch=0;
    async function snapshots(){
      const epoch=++historyEpoch;
      const saved=await store.get('preferences.backups');
      if(epoch!==historyEpoch||!history.isConnected)return;
      history.replaceChildren();
      if(!Array.isArray(saved))return;
      for(const item of saved.slice(0,5))if(item?.version===1&&Number.isFinite(item.at)){
        const line=row(history,new Date(item.at).toLocaleString(lang()),t('本机快照'));
        action(line,'恢复',()=>{try{restore(item.settings,'已恢复快照')}catch{notice('文件读取失败，请检查文件格式和大小')}});
        action(line,'删除',async()=>{
          await store.put('preferences.backups',saved.filter(i=>i?.at!==item.at));
          snapshots();
        });
      }
    }
    const tools=flex(settings);
    action(tools,'保存快照',async()=>{
      const list=await store.get('preferences.backups');
      const entry={...portable(),at:Date.now()};
      const ok=await store.put('preferences.backups',[entry,...(Array.isArray(list)?list:[])].slice(0,5));
      notice(ok?'已保存，保留最近 5 份':'当前只能在本次窗口保留');
      snapshots();
    },'mlPrimary');
    action(tools,'导出',()=>download(new Blob([JSON.stringify(portable(),null,2)],{type:'application/json'}),'Miku-Long.studio.json'));
    pick(tools,'导入','.json,application/json',async file=>{
      if(file.size>32768)throw Error();
      const src=JSON.parse(await file.text());
      if(src?.format!=='Miku-Long.Studio'||src.version!==1||!src.settings||typeof src.settings!=='object')throw Error();
      restore(src.settings,'已导入可识别的工作台设置');
    });
    action(tools,'重置工作台',()=>{skin.stopWatching();apply(defaults,{},'已恢复工作台默认值')});
    const local=group('system','本机记录','清除工作台保存的草稿、壁纸、项目分组、推理记忆和快照。关闭相应的记录开关，保留 Codex 文件和每日手记。');
    let until=0;
    const warning='5 秒内再点一次，永久清除这些记录';
    const erase=action(local,'清除本机记录',async()=>{
      if(Date.now()>until||banner.hidden||message.textContent!==t(warning)){
        until=Date.now()+5000;notice(warning,null,5000);return;
      }
      until=0;erase.disabled=true;
      ++historyEpoch;
      set({drafts:false,partitions:false,effortMemory:false,...(cfg.wall==='custom'?{wall:'none'}:{})});
      for(const m of modules)m.forget?.();
      const ok=await store.erase();
      if(signal.aborted)return;
      erase.disabled=false;history.replaceChildren();
      if(!ok)snapshots();
      notice(ok?'已清除工作台本机记录':'当前设备未能写入更改');
    });
    // No launch-time network access or downloads. Choose the release feed
    // first and open it only on an explicit click.
    const releases=group('system','版本与反馈','Miku-Long · 2.18.0');
    choice(releases,'release','更新通道',{stable:'正式版',beta:'含预览版'});
    const link=attr(el('a','mlAction',releases,t('前往 GitHub 查看更新')),{target:'_blank',rel:'noopener noreferrer'});
    control(link,()=>{link.href='https://github.com/Just-Miku094/Miku-Long/releases'+(cfg.release==='stable'?'/latest':'')});
    control(history,()=>{if(!history.dataset.loaded&&section===2&&active){history.dataset.loaded='1';snapshots()}});
  }
  function rebuild(){
    if(!built)return;
    built=false;controls.length=groups.length=0;
    pages.forEach(p=>p.replaceChildren());
  }
  function build(){
    if(built)return;
    built=true;
    search.placeholder=t('搜索')+'  /';
    search.setAttribute('aria-label',t('搜索全部设置与工具'));
    root.lang=lang();banner.lang=lang();
    revert.textContent=t('撤销');
    if(layer)for(const key of ['look','work','wall','ai']){
      const n=group(key,'需要内嵌模式','普通启动时，工作台不会改动 Codex 页面。请从已绑定的 Codex 图标重新启动。');
      n.classList.add('mlNotice');
    }
    for(const m of modules)m.build?.();
    settings();
    for(const g of groups)g.terms+=' '+(g.node.textContent+' '+titles[g.index]+' '+t(titles[g.index])).toLowerCase();
  }
  const nameOf=id=>id==='settings'?'system':id;
  const pageId=index=>keys[index]==='system'?'settings':keys[index];
  let selected='',priorScroll=0,searching=false,lastFilter='';
  function allowed(id){
    const key=optional[keys.indexOf(nameOf(id))];
    return !key||cfg[key]!==false;
  }
  let navState='';
  function updateNav(){
    const state=lang()+'|'+drawer.pages.map(([id])=>allowed(id)||selected===id?'1':'0').join('');
    if(state===navState)return;
    navState=state;
    drawer.header.querySelector('h2').textContent=t('控制中心');
    drawer.header.querySelector('.centerSmall span').textContent=t('小窗');
    drawer.shell.lang=lang();
    const compact=!lang().startsWith('zh');
    drawer.nav.toggleAttribute('data-long-labels',compact);
    let n=0;
    for(const [i,button] of drawer.tabs.entries()){
      const [id,label]=drawer.pages[i];
      button.hidden=!allowed(id)&&selected!==id;
      const title=t(label);
      button.querySelector('span').textContent=title;
      attr(button,{title:title+' · '+(button.hidden?'':++n),'aria-label':title});
    }
  }
  function clearSearch(restore=true){
    search.value='';
    showClear.hidden=true;
    drawer.body.removeAttribute('data-filter');
    results.hidden=true;results.replaceChildren();lastFilter='';
    if(searching&&restore)drawer.body.scrollTop=priorScroll;
    searching=false;
  }
  function find(){
    const query=search.value.trim().toLowerCase();
    if(!query){clearSearch();return}
    if(!built)build();
    if(query===lastFilter)return;
    lastFilter=query;
    if(!searching)priorScroll=drawer.body.scrollTop;
    searching=true;
    drawer.body.setAttribute('data-filter','');
    showClear.hidden=results.hidden=false;results.replaceChildren();
    const words=query.split(/\s+/);
    const matches=(label)=>words.every(term=>label.toLowerCase().includes(term));
    const groupLinks=groups.map(g=>({id:pageId(g.index),label:g.node.querySelector('h3').textContent,node:g.node,terms:g.terms}));
    // Search the original meter and pet controls too. Index labels and named
    // choices only, never drafts, model replies, project names or filenames.
    const builtIn=[];
    for(const [id,parent] of [['settings',drawer.options],['pets',drawer.petOptions]]){
      for(const node of parent.querySelectorAll('.option')){
        const label=node.firstElementChild?.textContent?.trim();if(!label)continue;
        const choices=Array.from(node.querySelectorAll('.choice'),n=>n.textContent).join(' ');
        const synonyms=node.matches('.threshold')?' 阈值 threshold':node.matches('.petFrequency')?' 活动 频率 frequency':'';
        builtIn.push({id,node,label,terms:label+' '+choices+synonyms+' '+(id==='settings'?'计数器 设置 meter':'桌宠 pet')});
      }
    }
    const index=[...drawer.pages.filter(x=>x[3]).map(([id,name])=>({id,label:t(name),terms:t(name)+' '+name+' '+
      ({trend:'用量 速度 趋势 请求 输入 输出 usage tokens trend',quota:'额度 重置 剩余 quota',pets:'桌宠 互动 频率 玩具 图鉴 伙伴 角色 成就 造型 动作 GPT pet',settings:'计数器 位置 上下文 试管 圆环 玻璃 变色 缓存 主题 设置 meter'}[id]||'')})),
      ...builtIn,...groupLinks];
    for(const item of index){
      if(!allowed(item.id)||!matches(item.terms))continue;
      if(item.node&&query===t(drawer.pages.find(x=>x[0]===item.id)[1]).toLowerCase()&&item.node.matches('.option'))continue;
      const section=t(drawer.pages.find(x=>x[0]===item.id)[1]);
      const b=button(results,'mlResult',item.label,()=>{
        const option=[...(item.node?.querySelectorAll('.mlRow,.mlChoice,.mlFlex')||[])].find(n=>matches(n.textContent));
        clearSearch();select(item.id);
        const target=option||item.node;
        const sub=target?.closest('.petPane');
        if(sub?.hidden){
          const n=[...drawer.petOptions.querySelectorAll('.petPane')].indexOf(sub);
          drawer.petOptions.querySelectorAll('.petNav button')[n]?.click();
        }
        if(target){
          target.scrollIntoView({block:'center',inline:'nearest'});
          const focus=target.querySelector('button:not([disabled]),select,input:not([hidden]),textarea');
          focus?.focus({preventScroll:true});
          if(!ui.compactMotion())target.animate([{backgroundColor:'var(--hover)'},{backgroundColor:'transparent'}],{duration:920});
        }
      });
      icon(b,drawer.pages.find(x=>x[0]===item.id)[2]);
      el('span','',b,item.label);
      if(item.node)el('small','',b,section);
    }
    if(!results.childElementCount)el('p','mlEmpty',results,t('没有匹配的功能'));
    drawer.body.scrollTop=0;
  }
  function updateUI(){
    if(!active)return;
    updateNav();
    if(section<0||keys[section]==='pets'){root.hidden=true;return}
    build();
    if(keys[section]==='system'){
      // Keep the meter's settings and its footer in the original order.
      if(root.parentNode!==drawer.options)drawer.options.insertBefore(root,drawer.options.querySelector('.foot'));
    }else if(root.parentNode!==drawer.body)drawer.body.append(root);
    root.hidden=false;
    pages.forEach((n,i)=>n.hidden=section!==i);
    for(const c of controls)c.refresh();
    for(const m of modules)m.render?.();
  }
  function mount(shell){
    drawer=shell;
    const field=el('div','mlSearch');
    shell.spacer.replaceWith(field);
    icon(field,'find');
    search=attr(el('input','',field),{type:'text',placeholder:t('搜索')+'  /',autocomplete:'off',maxlength:64,spellcheck:false,'aria-label':t('搜索全部设置与工具')});
    listen(search,'input',find);
    listen(search,'keydown',e=>{
      if(e.isComposing)return;
      if(e.key==='Enter'||e.key==='ArrowDown'){
        e.preventDefault();
        const first=results.querySelector('button');
        if(e.key==='Enter')first?.click();else first?.focus();
      }
    });
    showClear=button(field,'icon',t('清空搜索'),()=>{clearSearch();search.focus()});
    showClear.hidden=true;icon(showClear,'close');
    root=el('div','mlStudio',shell.body);root.hidden=true;
    for(const id of keys){
      const page=attr(el('div','mlPage',root),{id:'ml-'+id,role:id==='system'?'group':'tabpanel','aria-labelledby':'ll-tab-'+(id==='system'?'settings':id)});
      pages.push(page);
    }
    results=el('div','mlResults',shell.body);results.hidden=true;
    listen(results,'keydown',e=>{
      if(e.key==='ArrowUp'||e.key==='ArrowDown'){
        e.preventDefault();
        if(e.key==='ArrowUp')(e.target.previousElementSibling||search).focus();
        else e.target.nextElementSibling?.focus();
      }
    });
    banner=attr(el('div','mlBanner',shell.shell),{role:'status','aria-live':'polite'});
    message=el('span','',banner);revert=button(banner,'mlAction','撤销',doUndo,'撤销');
    banner.hidden=true;
    for(const m of modules)m.mount?.(shell);
  }
  function visibleNow(id){
    if(selected!==id&&!undo)dismiss();
    clearSearch();
    active=!!id;selected=id;section=keys.indexOf(nameOf(id));
    if(!active){
      dismiss();root.hidden=true;
      if(root.parentNode!==drawer.body)drawer.body.append(root);
    }else updateUI();
    if(id!=='settings'&&root.parentNode!==drawer.body){root.hidden=true;drawer.body.append(root)}
    for(const m of modules)m.page?.(nameOf(id));
  }
  function key(e){
    if(stage.key?.(e))return true;
    if(stage.opened())return false;
    if(assist.key?.(e)||work.key?.(e))return true;
    const inHere=e.composedPath().includes(api.host);
    if(e.altKey&&e.shiftKey&&!e.metaKey&&!e.ctrlKey&&e.code==='KeyM'){
      if(!e.repeat){if(active&&selected==='look')api.close();else select('look')}
      return true;
    }
    if(!api.inCenter()||!inHere)return false;
    if(e.key==='Escape'&&searching){clearSearch();drawer.tabs.find(b=>b.dataset.page===selected)?.focus();return true}
    if(e.composedPath()[0].matches?.('textarea,input,select,[contenteditable=true]'))return false;
    if(e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return false;
    if(e.key==='/'){search.focus();return true}
    if(/^[1-8]$/.test(e.key)){
      const tab=drawer.tabs.filter(b=>!b.hidden)[+e.key-1];if(!tab)return false;
      select(tab.dataset.page);return true;
    }
    return false;
  }
  function refresh(){
    const changed=lastRaw!==prefs().studio;
    if(changed){
      cfg=safe(prefs().studio);lastRaw=prefs().studio;
      recomputePower();
    }
    for(const m of modules)m.refresh?.(changed);
    if(active)updateUI();
  }
  function layout(){for(const m of modules)m.layout?.()}
  function detach(){for(const m of modules)m.detach?.()}
  function dispose(){dismiss();for(const m of modules)m.dispose?.()}
  recomputePower(true);
  return {mount,allowed,priorPosition:()=>searching?priorScroll:null,forecast:insights.forecast,request:assist.request,receive:assist.receive,visible:visibleNow,searching:()=>searching,stageOpen:stage.opened,dismissStage:()=>stage.close(false),key,refresh,layout,detach,dispose};
})
