// Local file workbench. A File/Blob is a capability: never resolve a path
// from chat, load remote links, execute HTML or retain opened files on disk.
(function createStage(ui){
  'use strict';
  const {shadow,host,signal,el,attr,button,icon,listen,group,action,note,pick,flex,notice,frameOf,
    anchor,editor,download,copy,t,layer}=ui;
  const extensions='.png,.jpg,.jpeg,.gif,.webp,.avif,.bmp,.svg,.mp4,.webm,.ogg,.mp3,.wav,.m4a,.flac,.pdf,.csv,.tsv,.json,.jsonl,.txt,.log,.md,.html,.htm,.css,.js,.ts,.py,.cs,.go,.rs,.xml,.toml,.yml,.yaml,.diff,.patch,.ttf,.otf,.woff,.woff2';
  const maxText=3*1024*1024;
  const entries=[];
  let api=null,session=null,restoreScroll=null,stage,head,fileName,maximize,tabs,toolbar,screen,status,foot,basket,tabBank,bankNote,
    active=null,full=false,generation=0,serial=0,media=null,url='',font=null,returnTo=null,tool='rect',
    hue='#e4564b',captured=null,stageCanvas=null,stageImage=null,fit=true,zoom=1,basketOpen=false,feedbackTimer=0;
  let folder=null,folderAction=null,folderLabel=null,thumbs=null,showImages=null;
  function folderInfo(){
    if(!folderAction)return;
    const caption=t(folder?'断开目录':'选预览目录');
    folderAction.querySelector('span').textContent=caption;
    attr(folderAction,{title:caption,'aria-label':caption});
    folderLabel.textContent=folder?folder.name+' · '+t('按住 Alt 点击对话中的相对文件路径。'):t('可选。只读，关闭窗口后失效。');
  }
  async function chooseFolder(e){
    if(!e.isTrusted||layer)return;
    if(folder){folder=null;folderInfo();return}
    try{
      const handle=await window.showDirectoryPicker({mode:'read',id:'miku-long-view'});
      if(signal.aborted||!handle||handle.kind!=='directory')return;
      folder=handle;folderInfo();
    }catch(err){if(err.name!=='AbortError')notice('此窗口无法授权文件夹，请直接选择文件')}
  }
  function localPath(node){
    // Paths are hints, never authority. Only relative segments are traversed
    // through the folder handle picked for this window. No path goes to C#.
    if(!folder||node.closest('pre,[contenteditable=true]'))return;
    const href=node.getAttribute('href');
    let raw=href||node.textContent;
    if(!raw||raw.length>512||/[\r\n]/.test(raw))return;
    try{raw=decodeURIComponent(raw.trim().replace(/^file:\/\/\//i,'').split(/[?#]/)[0])}catch{return}
    raw=raw.replace(/\\/g,'/').replace(/:\d+(?::\d+)?$/,'').replace(/^\.\//,'');
    if(/^[a-z]:\//i.test(raw)||raw.startsWith('/')&&!raw.startsWith('//')){
      const parts=raw.split('/'),index=parts.findLastIndex(part=>part.toLowerCase()===folder.name.toLowerCase());
      if(index<0)return;
      raw=parts.slice(index+1).join('/');
    }
    const segments=raw.split('/');
    if(segments.length>25||segments.some(p=>!p||/[:\x00-\x1F*?"<>|]|[. ]$/.test(p)||p.startsWith('.')))return;
    if(!/\.[a-z\d]{1,9}$/i.test(segments.at(-1)))return;
    return segments;
  }
  async function openLocal(e){
    if(!folder||!e.altKey||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||!e.isTrusted)return;
    const node=e.target.closest?.('a[href],code,[data-file-reference]');
    if(!node?.closest('[data-turn-transcript],[data-final-response],[data-markdown-text-tone]')||!editor()?.closest('[data-includes-composer],[data-app-shell-main-pane]')?.contains(node))return;
    const path=localPath(node);
    if(!path)return;
    e.preventDefault();e.stopImmediatePropagation();
    const selected=folder,session=ui.route();
    try{
      let directory=selected;
      for(const part of path.slice(0,-1))directory=await directory.getDirectoryHandle(part);
      const file=await (await directory.getFileHandle(path.at(-1))).getFile();
      if(folder!==selected||signal.aborted||session!==ui.route())return;
      await addFiles([file],path.join('/'));
    }catch{
      if(!signal.aborted&&folder===selected&&session===ui.route()){
        ui.go('work');notice('目录内找不到对应文件，请手动选择');
      }
    }
  }
  if(!layer)listen(document,'click',openLocal,true);
  function build(){
    const section=group('work','本地检视台','拖入文件或点选打开。可预览、对比、圈选批注。仅在当前窗口保留，最多 12 项。','omni gallery stage 表格 图片 video pdf csv json 音频 font');
    const controls=flex(section);
    openButton(controls);
    action(controls,'对比文本',()=>openDiff());
    if(!layer){
      showImages=action(controls,'会话图库',gallery);
      thumbs=attr(el('div','mlImageGrid',section),{id:'ml-gallery','aria-label':t('会话图库'),role:'group'});
      attr(showImages,{'aria-controls':'ml-gallery','aria-expanded':false});thumbs.hidden=true;
    }
    const zone=attr(el('div','mlDrop',section,t('放下图片、视频、音频、表格、代码或字体')),{role:'region','aria-label':t('拖放文件')});
    attr(zone,{tabindex:0,title:t('点此区域后按 Ctrl + V 粘贴截图')});
    note(section,'点此区域后按 Ctrl + V 粘贴截图');
    listen(zone,'click',()=>zone.focus({preventScroll:true}));
    listen(zone,'paste',pasteImage);
    dropZone(zone);
    if(!layer&&typeof window.showDirectoryPicker==='function'){
      const pair=flex(section,'mlDirectory');
      folderAction=action(pair,'选预览目录',chooseFolder);folderLabel=note(pair,'');folderInfo();
    }
    tabBank=el('div','mlList',section);
    bankNote=note(section,'');
    const row=flex(section);
    action(row,'查看批注',()=>{if(entries.length){basketOpen=true;open(active||entries[0])}else notice('请先打开图片')});
    action(row,'移除全部',()=>{close();entries.length=0;active=null;bank()});
    bank();
  }
  function openButton(parent){
    return pick(parent,'打开文件',extensions,addFiles,'mlPrimary',true);
  }
  function pasteImage(e){
    // An explicit paste in the focused drop zone or viewer is the entire
    // permission boundary. Never read clipboard text or poll the system.
    if(!e.isTrusted||e.defaultPrevented||e.target.closest?.('textarea,input,[contenteditable=true]'))return;
    const files=[...(e.clipboardData?.files||[])].filter(f=>/^image\/(png|jpeg|webp|bmp|gif)$/i.test(f.type));
    if(!files.length)return;
    e.preventDefault();e.stopPropagation();addFiles(files);
  }
  function dropZone(node){
    listen(node,'dragover',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();e.stopPropagation();node.toggleAttribute('data-over',true)}});
    listen(node,'dragleave',()=>node.removeAttribute('data-over'));
    listen(node,'drop',e=>{
      e.preventDefault();e.stopPropagation();node.removeAttribute('data-over');
      const files=[...e.dataTransfer.files];
      if(files.length)addFiles(files);
    });
  }
  function info(text,timeout=0){
    if(!status||!stage.matches(':popover-open'))return notice(text);
    clearTimeout(feedbackTimer);status.textContent=t(text);
    if(timeout)feedbackTimer=setTimeout(()=>{if(active)status.textContent=active.info||''},timeout);
  }
  function bank(){
    if(!tabBank)return;
    tabBank.replaceChildren();
    for(const item of entries){
      const row=flex(tabBank,'mlBankItem');
      action(row,item.name,()=>open(item),'mlName','image');
      const b=button(row,'icon',t('移除'),()=>remove(item));icon(b,'close');
    }
    bankNote.textContent=entries.length?entries.length+' / 12 · '+allNotes().length+' '+t('条批注'):'';
  }
  function remove(item){
    const index=entries.indexOf(item);if(index<0)return;
    entries.splice(index,1);
    if(item===active){
      active=entries[Math.min(index,entries.length-1)]||null;
      if(stage?.matches(':popover-open'))active?open(active):close();
    }else if(stage?.matches(':popover-open')){drawTabs();drawBasket()}
    bank();
  }
  function typeOf(file){
    const ext=file.name.split('.').pop().toLowerCase();
    if(/^(jpg|jpeg|png|webp|gif|avif|bmp|svg)$/.test(ext))return 'image';
    if(/^(mp4|webm)$/.test(ext))return 'video';
    if(/^(mp3|wav|ogg|m4a|flac)$/.test(ext))return 'audio';
    if(/^(otf|ttf|woff2?)$/.test(ext))return 'font';
    if(/^(json|jsonl|csv|tsv|pdf)$/.test(ext))return ext;
    if(/^(html|htm)$/.test(ext))return 'html';
    return 'text';
  }
  function add(file,name,kind,extra={}){
    if(entries.length>=12)return;
    const item={id:++serial,file,name:name.slice(0,160),kind,marks:[],undone:[],...extra};
    entries.push(item);return item;
  }
  async function addFiles(files,path=''){
    let first=null,ignored=0;
    for(const file of files.slice(0,12)){
      const kind=typeOf(file);
      if(!file.size||file.size>1024*1024*1024||entries.length>=12||
          !['video','audio','pdf','image','font'].includes(kind)&&file.size>maxText||
          ['image','font'].includes(kind)&&file.size>48*1024*1024){ignored++;continue}
      const item=add(file,file.name,kind,{path});
      first=first||item;
    }
    bank();if(first)open(first);
    if(ignored||files.length>12)info('部分文件为空、过大或超出 12 项。文本上限 3 MB，图片和字体 48 MB，媒体和 PDF 1 GB。');
  }
  function openText(value,name){
    if(typeof value!=='string'||!value)return;
    const item=add(null,name||'Text','text',{text:value.slice(0,maxText),sourceText:true});
    if(!item)return notice('最多保留 12 项，请先移除其他文件');
    bank();open(item);
  }
  function openDiff(left='',right='',sourceText=false){
    const item=add(null,t('文本对比'),'compare',{sourceText,left:left.slice(0,160000),right:right.slice(0,160000)});
    if(!item)return notice('最多保留 12 项，请先移除其他文件');
    bank();open(item);
  }
  // Capture a still only after a click. Grid previews use small local canvases
  // and cannot cause remote image loads or bypass a cross-origin canvas check.
  function still(node,size,pixels){
    const w=node.videoWidth||node.naturalWidth,h=node.videoHeight||node.naturalHeight;
    if(!w||!h)return null;
    const canvas=el('canvas'),scale=Math.min(1,size/Math.max(w,h),Math.sqrt(pixels/(w*h)));
    canvas.width=Math.max(1,Math.floor(w*scale));canvas.height=Math.max(1,Math.floor(h*scale));
    try{
      const ctx=canvas.getContext('2d');ctx.drawImage(node,0,0,canvas.width,canvas.height);
      ctx.getImageData(0,0,1,1);return canvas;
    }catch{return null}
  }
  function inspectStill(img,name,video=false){
    if(!img?.isConnected)return info('当前会话没有已加载的可用图片');
    const dup=!video&&entries.find(x=>x.imageRef?.deref()===img&&x.source===(img.currentSrc||img.src));
    if(dup)return open(dup);
    const used=entries.reduce((n,x)=>n+(x.bitmap?x.bitmap.width*x.bitmap.height:0),0);
    const left=24000000-used;
    if(entries.length>=12||left<262144)return info('最多保留 12 项，请先移除其他文件');
    const bitmap=still(img,3072,Math.min(6000000,left));
    if(!bitmap)return info('图库已满或图片受来源限制，请从本地打开');
    const item=add(null,name,'image',video?{bitmap}:{bitmap,imageRef:new WeakRef(img),source:img.currentSrc||img.src});
    bank();open(item);
  }
  function clearGallery(){
    if(!thumbs)return;
    thumbs.hidden=true;thumbs.replaceChildren();
    showImages.setAttribute('aria-expanded','false');
  }
  function gallery(){
    if(!thumbs.hidden){clearGallery();return}
    const scope=editor()?.closest('[data-includes-composer],[data-app-shell-main-pane]');
    if(!scope)return notice('当前会话没有已加载的可用图片');
    const images=[...scope.querySelectorAll('[data-turn-transcript] img,[data-final-response] img,[data-user-message-bubble] img')]
      .filter(n=>n.complete&&n.naturalWidth>=48&&n.naturalHeight>=48&&n.getClientRects().length).slice(-36);
    if(!images.length)return notice('当前会话没有已加载的可用图片');
    const label=i=>t('会话图片')+' '+(i+1);
    if(images.length===1)return inspectStill(images[0],label(0));
    for(const [i,img] of images.entries()){
      const mini=still(img,200,28000);
      if(!mini)continue;
      const ref=new WeakRef(img),src=img.currentSrc||img.src;
      const entry=button(thumbs,'mlThumb',label(i),()=>{
        const target=ref.deref();
        if(!target?.isConnected||(target.currentSrc||target.src)!==src){
          clearGallery();notice('当前会话没有已加载的可用图片');return;
        }
        inspectStill(target,label(i));
      });
      entry.append(mini);el('span','',entry,String(i+1));
    }
    if(!thumbs.childElementCount)return notice('图库已满或图片受来源限制，请从本地打开');
    thumbs.hidden=false;showImages.setAttribute('aria-expanded','true');
    thumbs.scrollIntoView({block:'nearest'});
  }
  function ensure(){
    if(stage)return;
    stage=attr(el('section','mlStage',shadow),{popover:'manual',role:'dialog','aria-label':t('本地检视台'),tabindex:-1});
    head=el('div','mlStageHead',stage);
    icon(head,'image');fileName=el('strong','',head);
    maximize=button(head,'icon',t('切换全屏'),()=>{full=!full;place()});icon(maximize,'expand');
    icon(button(head,'icon',t('关闭检视台'),close),'close');
    tabs=attr(el('div','mlStageTabs',stage),{role:'tablist','aria-label':t('打开的文件')});
    toolbar=flex(stage,'mlTools');
    const center=el('div','mlStageCenter',stage);
    screen=attr(el('div','mlViewport',center),{tabindex:0});
    basket=el('aside','mlBasket',center);
    foot=el('div','mlStageFoot',stage);
    status=attr(el('span','',foot),{role:'status'});
    openButton(foot);
    action(foot,'批注',()=>{basketOpen=!basketOpen;drawBasket();resizeImage()});
    listen(stage,'paste',pasteImage);
    dropZone(stage);
    listen(document,'pointerdown',e=>{
      if(stage.matches(':popover-open')&&!e.composedPath().includes(host))close(false);
    },true);
    listen(window,'resize',place);
  }
  function place(){
    if(!stage?.matches(':popover-open')||!anchor())return;
    const f=frameOf(anchor(),stage),gap=f.width<520?5:12;
    const big=full||f.width<740;
    const width=Math.floor(Math.min(f.width-gap*2,big?f.width:Math.max(600,Math.min(990,f.width*.68))));
    const height=Math.max(100,f.height-gap*2);
    stage.toggleAttribute('data-wideview',big);
    maximize.setAttribute('aria-pressed',full);
    Object.assign(stage.style,{left:(f.right-gap-width)+'px',top:(f.top+gap)+'px',width:width+'px',height:height+'px'});
    resizeImage();
  }
  function clear(){
    ++generation;
    clearTimeout(feedbackTimer);
    if(media){media.pause();media.removeAttribute('src');media.load();media=null}
    if(font){document.fonts.delete(font);font=null}
    if(url){URL.revokeObjectURL(url);url=''}
    stageImage=stageCanvas=captured=null;
    if(screen){screen.replaceChildren();toolbar.replaceChildren();basket.replaceChildren();status.textContent=''}
  }
  function close(restore=true){
    if(!stage?.matches(':popover-open'))return;
    clear();stage.hidePopover();
    if(restoreScroll?.node.isConnected)restoreScroll.node.scrollTop=restoreScroll.y;
    restoreScroll=null;
    ui.panel.removeAttribute('data-viewing');ui.panel.inert=false;
    if(restore){
      const target=returnTo?.isConnected?returnTo:ui.inCenter()?ui.panel.querySelector('[role=tab][aria-selected=true]'):editor();
      target?.focus({preventScroll:true});
    }
    returnTo=null;bank();ui.report();
  }
  function drawTabs(){
    tabs.replaceChildren();
    for(const item of entries){
      const b=attr(button(tabs,'mlFileTab',item.name,()=>open(item),item.name),{role:'tab','aria-selected':item===active});
      listen(b,'keydown',e=>{
        if(e.key==='Delete')remove(item);
        if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
          e.preventDefault();open(entries[(entries.indexOf(item)+(e.key==='ArrowRight'?1:-1)+entries.length)%entries.length]);
        }
      });
    }
  }
  async function open(item){
    if(!item||signal.aborted||!host.isConnected)return;
    ensure();clear();active=item;
    const id=generation;
    if(!stage.matches(':popover-open')){
      const scroll=ui.panel.querySelector('.centerScroll');
      restoreScroll=scroll&&ui.inCenter()?{node:scroll,y:scroll.scrollTop}:null;
      returnTo=shadow.activeElement;ui.panel.setAttribute('data-viewing','');ui.panel.inert=true;
      stage.showPopover();ui.report();
    }
    fileName.textContent=item.name;fileName.title=item.name;
    drawTabs();drawBasket();place();stage.focus({preventScroll:true});
    const selected=tabs.querySelector('[aria-selected=true]');
    if(selected)tabs.scrollLeft=Math.max(0,selected.offsetLeft-tabs.offsetLeft-16);
    screen.scrollTop=screen.scrollLeft=0;
    const {kind,file}=item;
    status.textContent=item.info=kind.toUpperCase()+(file?' · '+(file.size/1024).toFixed(1)+' KB':'');
    try{
      if(kind==='image')await imageView(item,id);
      else if(kind==='audio'||kind==='video'||kind==='pdf')await mediaView(item,id);
      else if(kind==='font')await fontView(item,id);
      else if(kind==='compare')diffView(item);
      else{
        const text=item.text??await file.text();
        if(id!==generation)return;
        if(text.slice(0,1024).includes('\0'))throw Error();
        item.text=text;textView(item);
      }
    }catch{if(id===generation)info('格式不支持或文件读取失败，请换一个文件')}
    if(id!==generation)return;
    if(item.path)action(toolbar,'复制相对路径',()=>copy(item.path));
    if(kind!=='compare')action(toolbar,'插入引用',()=>{
      if(api?.insert('「'+(item.path||item.name)+'」'))close(false);
      else info('当前输入框不可用');
    });
    action(toolbar,'移除',()=>remove(item));
  }
  async function mediaView(item,id){
    const {file,kind}=item;
    if(kind==='pdf'){
      const signature=await file.slice(0,5).text();
      if(id!==generation)return;
      if(signature!=='%PDF-')throw Error();
    }
    url=URL.createObjectURL(kind==='pdf'?file.slice(0,file.size,'application/pdf'):file);
    if(kind==='pdf'){
      const doc=attr(el('object','mlPdf',screen),{data:url,type:'application/pdf'});
      note(doc,'客户端未提供 PDF 阅读器，请使用系统阅读器。');
      action(toolbar,'另存副本',()=>download(file,item.name));
    }else{
      media=attr(el(kind,'mlMedia',screen),{controls:'',preload:kind==='video'?'auto':'metadata',src:url,playsinline:''});
      listen(media,'error',()=>{if(generation===id)info('此素材无法播放，请更换格式')});
      if(kind==='video'){
        const grab=action(toolbar,'批注当前帧',()=>{
          if(id!==generation||!media||media.readyState<2)return;
          media.pause();
          inspectStill(media,item.name+' · '+media.currentTime.toFixed(2)+'s.png',true);
        });
        grab.disabled=true;listen(media,'loadeddata',()=>{grab.disabled=false});
      }else if(file.size<=16*1024*1024&&typeof OfflineAudioContext==='function'){
        const view=action(toolbar,'音频波形',()=>waveform(item,id,view));view.disabled=true;
        listen(media,'loadedmetadata',()=>{if(id===generation)view.disabled=!media||!Number.isFinite(media.duration)||media.duration<=0||media.duration>600});
      }
      for(const rate of [.75,1,1.25,1.5,2])action(toolbar,rate+'×',()=>media.playbackRate=rate);
      listen(media,'loadedmetadata',()=>{if(generation===id&&Number.isFinite(media.duration))info(item.info+' · '+media.duration.toFixed(1)+' s')});
    }
  }
  async function waveform(item,id,button){
    if(button.disabled||id!==generation)return;
    button.disabled=true;
    const player=media;
    try{
      // Decode on demand, without creating a live system audio output.
      const bytes=await item.file.arrayBuffer();
      if(generation!==id)return;
      const decoded=await new OfflineAudioContext(1,1,12000).decodeAudioData(bytes);
      if(generation!==id||!player)return;
      const source=decoded.getChannelData(0),steps=460,step=source.length/steps;
      const graph=el('div','mlWave',screen);
      const plot=attr(el('canvas','',graph),{width:920,height:180,'aria-hidden':true});
      const ctx=plot.getContext('2d');
      ctx.fillStyle=getComputedStyle(button).color;
      for(let i=0;i<steps;i++){
        let max=0;
        const end=Math.floor((i+1)*step);
        for(let k=Math.floor(i*step);k<end;k++)max=Math.max(max,Math.abs(source[k]));
        const h=Math.max(1,Math.min(90,Math.ceil(max*88)));
        ctx.fillRect(i*2,90-h,1,h*2);
      }
      const seek=attr(el('input','mlRange',graph),{type:'range',min:0,max:player.duration,value:player.currentTime,step:.025,'aria-label':t('音频波形')});
      listen(seek,'input',()=>{player.currentTime=+seek.value});
      listen(player,'timeupdate',()=>{seek.value=player.currentTime});
      player.classList.add('mlWithWave');
    }catch{if(generation===id){button.disabled=false;info('此素材无法播放，请更换格式')}}
  }
  async function fontView(item,id){
    const family='MLPreview'+item.id;
    const loaded=await new FontFace(family,await item.file.arrayBuffer()).load();
    if(id!==generation)return;
    font=loaded;document.fonts.add(loaded);
    const sample=attr(el('textarea','mlFontSample',screen),{'aria-label':t('字体预览'),spellcheck:false});
    sample.style.fontFamily=family+', system-ui';
    sample.value='Miku-Long\n星光落进输入框。\nThe quick brown fox jumps over the lazy dog.\n0123456789  <>!=  fi fl';
    const size=attr(el('input','mlRange',toolbar),{type:'range',min:12,max:110,value:38,'aria-label':t('字号')});
    listen(size,'input',()=>sample.style.fontSize=size.value+'px');
  }
  function delimited(text,separator){
    const rows=[];let field='',row=[],quote=false,fields=0,limited=false;
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(ch==='"'&&(quote||!field)){
        if(quote&&text[i+1]==='"'){field+='"';i++}
        else quote=!quote;
      }else if(!quote&&(ch===separator||ch==='\n'||ch==='\r')){
        if(row.length<100)row.push(field);else limited=true;
        field='';fields++;
        if(ch!==separator){
          rows.push(row);row=[];
          if(ch==='\r'&&text[i+1]==='\n')i++;
        }
        if(fields>=100000||rows.length>=20000){limited=true;break}
      }else field+=ch;
    }
    if(field||row.length){if(row.length<100)row.push(field);rows.push(row)}
    return {rows,limited};
  }
  function tableView(rows,limited=false){
    const wrap=el('div','mlTableWrap',screen);
    const top=flex(wrap),prev=action(top,'上一页',()=>{index=Math.max(0,index-1);render()}),
      label=el('span','mlNote',top),next=action(top,'下一页',()=>{index++;render()});
    const input=attr(el('input','mlInput',top),{type:'search',placeholder:t('筛选行'),'aria-label':t('筛选行')});
    const table=el('table','mlTable',wrap);
    let index=0,filtered=rows.slice(1);
    function render(){
      table.replaceChildren();
      const count=Math.max(1,Math.ceil(filtered.length/60));
      index=Math.min(count-1,index);
      prev.disabled=!index;next.disabled=index>=count-1;
      label.textContent=(index+1)+' / '+count+' · '+filtered.length+(limited?' · '+t('部分数据'):'');
      const portion=[rows[0]||[],...filtered.slice(index*60,index*60+60)];
      for(const [i,values] of portion.entries()){
        const tr=el('tr','',table);
        for(const value of values.slice(0,100)){
          const text=String(value??'');const cell=el(i?'td':'th','',tr,text.slice(0,1200));
          if(text.length>100)cell.title=text.slice(0,4000);
        }
      }
    }
    listen(input,'input',()=>{
      const q=input.value.toLowerCase();index=0;
      filtered=rows.slice(1).filter(line=>line.some(x=>String(x).toLowerCase().includes(q)));
      render();
    });render();
  }
  function textView(item){
    const {text,kind}=item;
    function raw(){
      screen.replaceChildren();el('pre','mlTextView',screen,text);
    }
    function pretty(){
      screen.replaceChildren();
      try{
        if(kind==='csv'||kind==='tsv'){
          const {rows,limited}=delimited(text.replace(/^\uFEFF/,''),kind==='csv'?',':'\t');
          tableView(rows,limited);
        }else if(kind==='json'||kind==='jsonl'){
          const arr=kind==='json'?JSON.parse(text):text.trim().split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line));
          if(Array.isArray(arr)&&arr.length&&arr.every(x=>x&&typeof x==='object'&&!Array.isArray(x))){
            const keys=new Set();
            for(const obj of arr.slice(0,2000))for(const k of Object.keys(obj))if(keys.size<100)keys.add(k);
            const cols=[...keys],limit=Math.min(20000,Math.floor(100000/Math.max(1,cols.length)));
            const rows=arr.slice(0,limit).map(obj=>cols.map(col=>{
              const v=Object.hasOwn(obj,col)?obj[col]:'';
              return typeof v==='object'?JSON.stringify(v):v;
            }));
            tableView([cols,...rows],arr.length>limit||keys.size===100);
          }else el('pre','mlTextView',screen,JSON.stringify(arr,null,2));
        }else if(kind==='html'){
          // Inert templates do not fetch resources. Copy plain text and
          // structural elements only. No attributes, URLs, styles or scripts.
          const parser=el('template');
          parser.innerHTML=text;
          const article=el('article','mlArticle',screen);
          let left=18000;
          function visit(node,into,depth){
            if(depth>32||left--<=0)return;
            if(node.nodeType===3){into.append(document.createTextNode(node.textContent));return}
            if(node.nodeType!==1||/^(script|style|svg|iframe|object|embed|template|noscript|form|link|meta|base|audio|video|img)$/i.test(node.tagName))return;
            const name=node.tagName.toLowerCase();
            const dest=/^(p|ul|ol|li|b|i|em|strong|code|pre|h[1-6]|table|thead|tbody|tr|th|td|div|br|span|blockquote|hr)$/.test(name)?el(name,'',into):into;
            for(const child of node.childNodes)visit(child,dest,depth+1);
          }
          for(const child of parser.content.childNodes)visit(child,article,0);
        }else if(/\.(patch|diff)$/i.test(item.name)||/^diff --git /m.test(text)){
          for(const line of text.split('\n').slice(0,3500))el('div','mlDiff '+(line.startsWith('+')?'add':line.startsWith('-')?'del':''),screen,line);
        }else raw();
      }catch{raw();info('无法解析结构，已显示原文')}
    }
    action(toolbar,'格式化',pretty);action(toolbar,'原文',raw);
    action(toolbar,'复制文字',()=>copy(text));
    action(toolbar,'对比',()=>openDiff(text,'',item.sourceText));
    pretty();
  }
  // Exact line LCS within a bounded matrix. For large inputs preserve common
  // boundaries and label the unmatched middle as two blocks, never drop text.
  function diff(a,b){
    let l=0,r=0;
    while(l<a.length&&l<b.length&&a[l]===b[l])l++;
    while(r<Math.min(a.length,b.length)-l&&a[a.length-1-r]===b[b.length-1-r])r++;
    const A=a.slice(l,a.length-r),B=b.slice(l,b.length-r),n=A.length,m=B.length;
    const rows=a.slice(0,l).map(line=>['',line]);
    const coarse=(n+1)*(m+1)>1800000;
    if(coarse){
      for(const line of A)rows.push(['del',line]);
      for(const line of B)rows.push(['add',line]);
    }else{
      const stride=m+1,d=new Uint32Array((n+1)*stride);
      for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--){
        const k=i*stride+j;
        d[k]=A[i]===B[j]?1+d[k+stride+1]:Math.max(d[k+1],d[k+stride]);
      }
      let i=0,j=0;
      while(i<n||j<m){
        if(i<n&&j<m&&A[i]===B[j]){rows.push(['',A[i++]]);j++}
        else if(i<n&&(j===m||d[(i+1)*stride+j]>=d[i*stride+j+1]))rows.push(['del',A[i++]]);
        else rows.push(['add',B[j++]]);
      }
    }
    for(const line of a.slice(a.length-r))rows.push(['',line]);
    return {rows,coarse};
  }
  function diffView(item){
    const header=el('div','mlDiffEditors',screen);
    const output=el('div','mlDiffBody',screen);
    for(const key of ['left','right']){
      const side=el('div','',header),title=t(key==='left'?'原文':'修改后');
      const input=attr(el('textarea','mlText',side),{rows:6,maxlength:160000,placeholder:title,'aria-label':title,spellcheck:false});
      input.value=item[key];
      listen(input,'input',()=>{item[key]=input.value});
      pick(side,'选择文本',extensions,async file=>{
        if(file.size>maxText)throw Error();
        const value=await file.text();
        if(value.length>160000)return info('每侧最多 160000 字符');
        input.value=item[key]=value;
      });
    }
    function compare(){
      output.replaceChildren();
      const {rows,coarse}=diff(...[item.left,item.right].map(s=>s.replace(/\r\n?/g,'\n').split('\n')));
      let a=1,b=1;
      const preview=rows.map(([kind,line])=>[(kind==='add'?'':String(a++)).padStart(4)+' '+(kind==='del'?'':String(b++)).padStart(4)+'  '+(kind==='add'?'+':kind==='del'?'-':' ')+' '+line,kind]);
      const count=rows.reduce((s,[k])=>{if(k)s[k]++;return s},{add:0,del:0});
      info('+'+count.add+'  −'+count.del+(coarse?' · '+t('大文本按块比较'):''));
      let start=0;
      function chunk(){
        for(const [line,kind] of preview.slice(start,start+800))el('div','mlDiff '+kind,output,line);
        start+=800;
        if(start<preview.length)action(output,'加载更多',e=>{e.currentTarget.remove();chunk()});
      }
      chunk();
    }
    action(toolbar,'比较',compare,'mlPrimary');
    action(toolbar,'交换',()=>{[item.left,item.right]=[item.right,item.left];open(item)});
    if(item.left||item.right)compare();
  }
  function allNotes(){
    return entries.flatMap(item=>item.marks.map((mark,i)=>({item,mark,n:i+1})));
  }
  function noteText(){
    return allNotes().map(({item,mark,n})=>{
      const first=mark.points[0],last=mark.points.at(-1);
      const pct=pt=>pt.map(x=>(x*100).toFixed(1)+'%').join(', ');
      return item.name+' #'+n+' ['+pct(first)+(mark.tool==='pin'?'':' → '+pct(last))+'] '+(mark.text||t('请查看标记处'));
    }).join('\n');
  }
  function drawBasket(){
    basket.hidden=!basketOpen;basket.replaceChildren();
    if(!basketOpen)return;
    const header=flex(basket);el('b','',header,t('批注篮'));
    icon(button(header,'icon',t('收起'),()=>{basketOpen=false;drawBasket();resizeImage()}),'close');
    const notes=allNotes();
    if(!notes.length)note(basket,'在图片上画框、标点或涂画，再写下意见。');
    for(const {item,mark,n} of notes){
      const box=el('div','mlMark',basket);
      const top=flex(box);action(top,item.name+' · '+n,()=>open(item),'mlName');
      const drop=button(top,'icon',t('删除批注'),()=>{
        item.marks.splice(item.marks.indexOf(mark),1);
        item.undone=[];drawBasket();drawMarks();bank();
      });icon(drop,'close');
      const edit=attr(el('textarea','mlText',box),{rows:2,maxlength:800,'aria-label':t('批注')+' '+n,placeholder:t('添加意见')});
      edit.value=mark.text;
      listen(edit,'input',()=>mark.text=edit.value);
    }
    if(notes.length){
      const tools=flex(basket);
      action(tools,'复制批注',()=>copy(noteText()));
      action(tools,'插入批注',()=>{if(api.insert(noteText()))close(false);else info('当前输入框不可用')},'mlPrimary');
      action(tools,'导出文本',()=>download(new Blob([noteText()],{type:'text/plain'}),'Miku-Long-notes.txt'));
    }
  }
  function resizeImage(){
    if(!stageCanvas||!stageImage)return;
    const w=stageCanvas.width,h=stageCanvas.height;
    const scale=fit?Math.min(1,Math.max(60,screen.clientWidth-28)/w,Math.max(60,screen.clientHeight-28)/h):zoom;
    stageCanvas.style.width=(w*scale)+'px';
    stageCanvas.style.height=(h*scale)+'px';
    if(fit)zoom=scale;
    info(w+' × '+h+'  ·  '+Math.round(scale*100)+'% · '+active.marks.length+' '+t('条批注'));
  }
  function drawMarks(){
    if(!stageCanvas||!stageImage)return;
    const ctx=stageCanvas.getContext('2d'),w=stageCanvas.width,h=stageCanvas.height;
    ctx.clearRect(0,0,w,h);ctx.drawImage(stageImage,0,0,w,h);
    const size=Math.max(2,Math.round(Math.max(w,h)/375));
    ctx.lineWidth=size;ctx.lineJoin=ctx.lineCap='round';
    const list=captured?[...active.marks,captured.mark]:active.marks;
    for(const [i,m] of list.entries()){
      const [x,y]=m.points[0],last=m.points.at(-1);
      ctx.strokeStyle=ctx.fillStyle=m.color;
      if(m.tool==='rect')ctx.strokeRect(x*w,y*h,(last[0]-x)*w,(last[1]-y)*h);
      if(m.tool==='pen'){
        ctx.beginPath();ctx.moveTo(w*x,h*y);
        for(const p of m.points)ctx.lineTo(w*p[0],h*p[1]);
        ctx.stroke();
      }
      const radius=size*4.1;
      const mx=Math.max(radius,Math.min(w-radius,x*w)),my=Math.max(radius,Math.min(h-radius,h*y));
      ctx.beginPath();ctx.arc(mx,my,radius,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff';ctx.font='bold '+(5*size)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(String(i+1),mx,my,radius*1.65);
    }
  }
  async function imageView(item,id){
    let img=item.bitmap;
    if(!img){
      img=el('img');url=URL.createObjectURL(item.file);img.src=url;await img.decode();
    }
    if(generation!==id)return;
    const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
    if(!(w>0&&h>0))throw Error();
    const scale=Math.min(1,4096/Math.max(w,h),Math.sqrt(10000000/(w*h)));
    stageImage=img;fit=true;
    const area=el('div','mlImageArea',screen);
    stageCanvas=attr(el('canvas','mlAnnotate',area),{width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale)),'aria-label':t('图片批注画布')});
    const buttons=[];
    for(const [mode,label] of [['rect','框选'],['pen','画笔'],['pin','标点']]){
      const b=action(toolbar,label,()=>{
        tool=mode;buttons.forEach(n=>n.setAttribute('aria-pressed',n===b));
      });
      buttons.push(b);b.setAttribute('aria-pressed',mode===tool);
    }
    const color=attr(el('input','mlColor',toolbar),{type:'color',value:hue,'aria-label':t('标记颜色')});
    listen(color,'input',()=>hue=color.value);
    const change=direction=>{
      const mark=(direction?item.undone:item.marks).pop();if(!mark)return;
      (direction?item.marks:item.undone).push(mark);drawMarks();drawBasket();resizeImage();bank();
    };
    action(toolbar,'撤销',()=>change(false));action(toolbar,'重做',()=>change(true));
    for(const [name,ratio] of [['−',.8],['适应',0],['+',1.25]])action(toolbar,name,()=>{
      fit=ratio===0;if(!fit)zoom=Math.max(.05,Math.min(4,zoom*ratio));resizeImage();
    });
    action(toolbar,'导出 PNG',()=>{
      try{stageCanvas.toBlob(blob=>{if(blob)download(blob,item.name.replace(/\.[^.]+$/,'')+'-review.png')},'image/png')}
      catch{info('此图不支持导出')}
    },'mlPrimary');
    if(globalThis.ClipboardItem&&navigator.clipboard?.write)action(toolbar,'复制图片',async e=>{
      if(!e.isTrusted||generation!==id)return;
      try{
        const picture=new Promise((resolve,reject)=>stageCanvas.toBlob(b=>b?resolve(b):reject(Error()),'image/png'));
        await navigator.clipboard.write([new ClipboardItem({'image/png':picture})]);
        if(generation===id)info('已复制',2500);
      }catch{if(generation===id)info('此图不支持导出')}
    });
    const point=e=>{
      const b=stageCanvas.getBoundingClientRect();
      return [Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))];
    };
    listen(stageCanvas,'pointerdown',e=>{
      if(e.button!==0||captured)return;
      if(allNotes().length>=100)return info('批注篮已满');
      e.preventDefault();stageCanvas.setPointerCapture(e.pointerId);
      captured={pointer:e.pointerId,mark:{tool,points:[point(e)],color:hue,text:''}};
      drawMarks();
    });
    listen(stageCanvas,'pointermove',e=>{
      if(!captured||captured.pointer!==e.pointerId)return;
      const {mark}=captured;
      if(mark.tool==='pen'&&mark.points.length<3000)mark.points.push(point(e));
      if(mark.tool==='rect')mark.points[1]=point(e);
      drawMarks();
    });
    listen(stageCanvas,'pointerup',e=>{
      if(!captured||captured.pointer!==e.pointerId)return;
      const {mark}=captured;captured=null;
      if(mark.tool==='rect')mark.points[1]=point(e);
      item.marks.push(mark);item.undone=[];basketOpen=true;
      drawMarks();drawBasket();resizeImage();bank();
      const boxes=basket.querySelectorAll('textarea');
      boxes[allNotes().findIndex(x=>x.mark===mark)]?.focus();
    });
    for(const ev of ['pointercancel','lostpointercapture'])listen(stageCanvas,ev,()=>{if(captured){captured=null;drawMarks()}});
    drawMarks();resizeImage();
    if(scale<1)info(t('已缩放')+' · '+stageCanvas.width+' × '+stageCanvas.height);
  }
  function key(e){
    if(!stage?.matches(':popover-open'))return false;
    if(e.key==='Escape'||e.altKey&&e.shiftKey&&['KeyM','KeyP'].includes(e.code)){close();return true}
    if(e.key==='Tab'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      const stops=[...stage.querySelectorAll('button,input,textarea,select,[tabindex],video,audio')]
        .filter(n=>n!==stage&&!n.disabled&&n.tabIndex>=0&&n.getClientRects().length);
      if(!stops.length)return false;
      const first=stops[0],last=stops.at(-1),current=shadow.activeElement;
      if(!stage.contains(current)||current===stage||current===(e.shiftKey?first:last)){
        (e.shiftKey?last:first).focus();return true;
      }
    }
    return false;
  }
  function detach(){
    clearGallery();close(false);
    // Release conversation-derived images as soon as the view is detached.
    for(let i=entries.length-1;i>=0;i--)if(entries[i].imageRef||entries[i].sourceText)entries.splice(i,1);
    if(!entries.includes(active))active=null;
    bank();
  }
  function layout(){
    const key=ui.route();
    if(session!==key){
      clearGallery();
      if(entries.some(item=>item.imageRef||item.sourceText)){
        if(active?.imageRef||active?.sourceText)close(false);
        for(let i=entries.length-1;i>=0;i--)if(entries[i].imageRef||entries[i].sourceText)entries.splice(i,1);
        if(!entries.includes(active))active=null;
        bank();
      }
      session=key;
    }
    place();
  }
  return {build,key,openText,close,page(name){if(name!=='work')clearGallery()},opened:()=>!!stage?.matches(':popover-open'),bind:assist=>{api=assist},layout,refresh:()=>{if(!layer)layout()},detach,dispose(){clear();folder=null;entries.length=0;stage?.remove()}};
})
