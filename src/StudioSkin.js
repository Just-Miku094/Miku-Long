// The active composer owns the window palette. Media and typography stay in the conversation.
// A constructed sheet and owned attributes make teardown independent of React.
(function createSkin(api){
  'use strict';
  const {cfg,el,attr,listen,group,row,flex,note,flag,action,choice,range,pick,control,t,notice,apply,set,
    editor,store,signal,layer,paused,saving,compactMotion,isHome}=api;
  const palettes={
    obsidian:['#0d0d10','#1b1b21','#eeeef3','#b4b4c3','#33333c','#0b0b0e'],
    charcoal:['#211d1c','#302a28','#fff4e6','#d4c5bb','#4c433d','#191615'],
    crystal:['#ecf4fb','#fafdff','#182d40','#405973','#c3d5e7','#e2edf7'],
    alabaster:['#f7f4ec','#fffef9','#302c26','#645647','#ded6c6','#efece2']
  };
  const colors={blue:'#4d88fc',jade:'#16ac91',violet:'#9877ec',amber:'#e0982d',rose:'#e07293'};
  const scenes={
    tide:['#9adbea','#4378ae','#153969'],dusk:['#f3bbab','#936cbd','#25305f'],
    polar:['#112741','#103744','#141830'],lotus:['#ffede5','#e4b1c7','#9e86b8'],
    rain:['#586984','#35425f','#192540'],stars:['#2d2855','#171d40','#0a112a'],
    nebula:['#0a0a0e','#0f101a','#17263c'],moon:['#121530','#514e88','#182648'],
    forest:['#071d26','#195353','#082b35'],clouds:['#142046','#635688','#d8898c']
  };
  const daylight={
    nebula:['#eef6ff','#e9f1fc','#a9d2ef'],moon:['#94c5e4','#edc4c4','#9cabd6'],
    forest:['#a5d6e2','#c2edda','#7cb1aa'],clouds:['#86c7ef','#ffe5c5','#f7cdce']
  };
  const dark=matchMedia('(prefers-color-scheme: dark)');
  let pane=null,styles=null,wall=null,media=null,veil=null,canvas=null,currentWall='',hint=null,
    mediaURL='',source=null,mediaEpoch=0,raf=0,stamp='',layoutStamp='',clock=0,last=0,frame=0,cursor=null,sparkle=null;
  let pointer={x:.54,y:.5},target={...pointer},prevRect=null;
  const resize=new ResizeObserver(()=>{sizeScene();paint()});
  const themeObserver=new MutationObserver(()=>{if(cfg().skin!=='native'||wall||api.page()==='wall')sync()});
  const supported=/^(image\/(jpeg|png|webp|avif|gif)|video\/(mp4|webm))$/;
  function color(){return colors[cfg().accent]||cfg().customAccent}
  function nativeDark(){
    const root=document.documentElement;
    const mode=root.getAttribute('data-theme');
    return mode==='dark'||mode!=='light'&&(root.classList.contains('dark')||
      !root.classList.contains('light')&&dark.matches);
  }
  function selected(){
    return cfg().skin==='auto'?(nativeDark()?'obsidian':'crystal'):cfg().skin;
  }
  function darkScene(){
    const mode=selected();
    return mode==='native'?nativeDark():mode==='obsidian'||mode==='charcoal';
  }
  let watched=null,watchButton=null,watchJob=0,watchVersion=0,lastCSS='';
  async function parseVariables(file){
    if(file.size>16384)throw Error();
    const text=(await file.text()).replace(/\/\*[\s\S]*?\*\//g,''),values={};
    for(const [,key,value] of text.matchAll(/--ml-(accent|text-font|code-font|text-size|line-height)\s*:\s*([^;{}]+)(?=;|})/gi)){
      const v=value.trim().replace(/^['"]|['"]$/g,'');
      if(key==='accent'&&/^#[a-f0-9]{6}$/i.test(v)){values.customAccent=v;values.accent='custom'}
      if(key.endsWith('font')&&/^[\p{L}\p{N} ._-]{1,64}$/u.test(v))values[key==='text-font'?'textFont':'codeFont']=v;
      if(key==='text-size'&&/^(1[1-9]|2[0-6])px$/.test(v))values.textSize=parseInt(v,10);
      if(key==='line-height'&&/^(1[2-9]\d|2[01]\d|220)%$/.test(v))values.lineHeight=parseInt(v,10);
    }
    return values;
  }
  function statusWatch(){
    if(!watchButton)return;
    const title=t(watched?'停止同步':'跟随样式文件');
    watchButton.querySelector('span').textContent=title;
    attr(watchButton,{title,'aria-label':title,'aria-pressed':!!watched});
  }
  function stopWatching(){
    watchVersion++;clearTimeout(watchJob);watchJob=0;watched=null;lastCSS='';statusWatch();
  }
  async function readStyle(first=false){
    clearTimeout(watchJob);watchJob=0;
    if(!watched||signal.aborted||!first&&paused())return;
    const current=++watchVersion;
    try{
      const file=await watched.getFile();
      if(current!==watchVersion||signal.aborted)return;
      if(!/\.css$/i.test(file.name)||file.size>16384)throw Error();
      const signature=file.lastModified+'/'+file.size;
      if(first||lastCSS!==signature){
        const values=await parseVariables(file);
        if(current!==watchVersion||signal.aborted)return;
        lastCSS=signature;
        if(!Object.keys(values).length)notice('没有支持的样式变量');
        else if(first)apply(values);
        else set(values);
      }
    }catch{
      if(current===watchVersion){stopWatching();notice('文件读取失败，请检查文件格式和大小')}
      return;
    }
    if(current===watchVersion&&watched&&!signal.aborted&&!paused()&&!saving())
      watchJob=setTimeout(readStyle,2350);
  }
  async function pickStyle(e){
    if(!e.isTrusted)return;
    if(watched)return stopWatching();
    try{
      const version=watchVersion;
      const [file]=await window.showOpenFilePicker({multiple:false,types:[{accept:{'text/css':['.css']}}]});
      if(signal.aborted||version!==watchVersion||!file)return;
      watched=file;statusWatch();readStyle(true);
    }catch(err){if(err?.name!=='AbortError')notice('文件读取失败，请检查文件格式和大小')}
  }
  // Only reset visual preferences. Keep the module switches, accessibility settings,
  // workspace, meter placement, pets, saved media, snapshots and drafts.
  function restoreAppearance(){
    const pickDefaults=(values,keys)=>Object.fromEntries(keys.map(k=>[k,values[k]]));
    const appearance=pickDefaults(api.studioDefaults,[
      'skin','accent','customAccent','corners','bubble','dualTone','atmosphere','flow','ripple',
      'caret','shimmer','spark','quietView','uiFont','textFont','codeFont','terminalFont',
      'uiSize','textSize','codeSize','terminalSize','lineHeight','ligatures','wall',
      'opacity','blur','dim','mask','saturation','wallFit','wallFocus','wallMotion','wallSpeed','wallPointer'
    ]);
    const meter=pickDefaults(api.meterDefaults,['theme','hue','material','design','style','motion']);
    const handle=watched,signature=lastCSS;
    stopWatching();++mediaEpoch;clearEffects();
    apply(appearance,meter,'已恢复原始外观',()=>{
      if(!handle||signal.aborted||watched)return;
      watched=handle;lastCSS=signature;statusWatch();readStyle();
    });
  }
  function build(){
    const first=group('look','一键场景','','preset reset restore 重置 还原 恢复默认');
    const head=el('div','mlSceneHead',first);
    head.append(first.querySelector('h3'));
    const restore=action(head,'恢复原始外观',restoreAppearance,'mlRestore','reset');
    restore.title=t('恢复主题、字体、光效、壁纸和计数器样式，保留其他设置。');
    const presets=flex(first,'mlPresets');
    const scenesByName=[
      ['专注',{skin:'alabaster',wall:'none',bubble:'native',flow:false,spark:false,quietView:true,atmosphere:false},{hue:'amber',theme:'light',material:'plain'}],
      ['极光',{skin:'obsidian',walls:true,wall:'polar',bubble:'aura',opacity:76,mask:32,atmosphere:true,accent:'jade',quietView:false},{hue:'jade',theme:'dark',material:'glass'}],
      ['海盐',{skin:'crystal',walls:true,wall:'tide',opacity:46,mask:55,bubble:'prism',accent:'blue',quietView:false},{hue:'blue',theme:'light',material:'glass'}],
      ['晚霞',{skin:'charcoal',walls:true,wall:'dusk',opacity:74,mask:45,bubble:'aura',accent:'rose',quietView:false},{hue:'violet',theme:'dark',material:'mist'}]
    ];
    for(const [i,[name,c,p]] of scenesByName.entries()){
      const b=action(presets,name,()=>apply(c,p,'已应用场景'),'mlPreset');
      b.style.setProperty('--p1',['#fff9ea','#16485e','#b1dbf2','#b3729f'][i]);
      b.style.setProperty('--p2',['#d0b483','#49dda9','#547bd2','#ffba8d'][i]);
    }
    const look=group('look','窗口主题','侧栏、标题栏和会话同步换色。选「原生」保留其他外观设置。','theme skin');
    const skin=choice(look,'skin','',{native:'原生',auto:'跟随',obsidian:'黑曜石',charcoal:'暖炭',crystal:'水晶',alabaster:'雪花石'},v=>{
      const theme=['obsidian','charcoal'].includes(v)?'dark':['crystal','alabaster'].includes(v)?'light':'auto';
      set({skin:v},{theme});
    },'mlSwatches');
    for(const node of skin.children){
      const [base,face,ink,muted,border]=palettes[node.dataset.value]||[];
      node.style.setProperty('--swatch',base?'linear-gradient(125deg,'+ink+' 0 16%,'+border+' 16% 24%,'+face+' 24% 52%,'+base+' 52%)':
        node.dataset.value==='auto'?'linear-gradient(115deg,#f3f6fc 50%,#21283c 50%)':'linear-gradient(135deg,var(--rail),var(--white))');
    }
    const palette=choice(look,'accent','强调色',{blue:'蓝',jade:'绿',violet:'紫',amber:'琥珀',rose:'玫瑰',custom:'自选'},v=>{
      set({accent:v},['blue','jade','violet','amber'].includes(v)?{hue:v}:{});
    },'mlColors');
    for(const item of palette.children)control(item,()=>item.style.setProperty('--dot',colors[item.dataset.value]||cfg().customAccent));
    const pickLine=row(look,'自定义颜色');
    const picker=attr(el('input','mlColor',pickLine),{type:'color','aria-label':t('自定义颜色')});
    control(picker,()=>{picker.value=cfg().customAccent;pickLine.hidden=cfg().accent!=='custom'});
    listen(picker,'change',()=>set({customAccent:picker.value}));
    choice(look,'corners','圆角',{square:'方正',soft:'柔和',round:'圆润'});
    choice(look,'bubble','消息气泡',{native:'原生',prism:'棱镜',aura:'光晕'});
    flag(look,'dualTone','权限图标双色');
    flag(look,'quietView','专注阅读','淡化未悬停的消息操作按钮。');
    const effects=group('look','光影与输入','','ambient effects');
    for(const [key,title] of [['atmosphere','环境光'],['ripple','点击涟漪'],['flow','输入框流光'],['caret','平滑光标'],['spark','打字星屑'],['shimmer','主页辉光']])flag(effects,key,title);
    const fonts=group('look','排版','使用系统已安装的字体，留空或点数值恢复默认。','font css terminal');
    for(const [id,title] of [['ui','界面'],['text','正文'],['code','代码'],['terminal','终端']]){
      const key=id+'Font',line=row(fonts,title);
      const box=attr(el('input','mlInput',line),{type:'text',placeholder:t('系统字体'),maxlength:'64','aria-label':t(title)+' '+t('字体')});
      listen(box,'change',()=>{
        const value=box.value.trim();
        if(!/^[\p{L}\p{N} ._-]{0,64}$/u.test(value)){notice('请输入一个字体名称');box.value=cfg()[key];return}
        set({[key]:value});
      });
      control(box,()=>{if(!box.matches(':focus'))box.value=cfg()[key]});
      range(fonts,id+'Size',t(title)+' '+t('字号'),'px',1,11);
    }
    range(fonts,'lineHeight','正文行距','%',5,120);
    flag(fonts,'ligatures','代码连字');
    const tokens=group('look','样式变量','仅导入下列变量，不执行其他 CSS 规则。','custom.css');
    note(tokens,'--ml-accent · --ml-text-font · --ml-code-font · --ml-text-size · --ml-line-height');
    const imports=flex(tokens);
    pick(imports,'导入变量','.css,text/css',async file=>{
      const version=watchVersion,values=await parseVariables(file);
      if(signal.aborted||version!==watchVersion)return;
      if(!Object.keys(values).length)return notice('没有支持的样式变量');
      stopWatching();apply(values);
    });
    if(!layer&&typeof window.showOpenFilePicker==='function'){
      watchButton=action(imports,'跟随样式文件',pickStyle);
      note(tokens,'只读此窗口选择的 CSS 文件，回到窗口时同步。');
      statusWatch();
    }
    stopPreview();thumbs.length=0;thumbTone=null;
    const gallery=group('wall','场景画廊','悬停预览，点击应用。星潮、月泊、流萤、云屿跟随窗口明暗。','wallpaper');
    const grid=choice(gallery,'wall','',{nebula:'星潮',moon:'月泊',forest:'流萤',clouds:'云屿',tide:'潮汐',dusk:'日落',polar:'极光',lotus:'花雨',rain:'听雨',stars:'星轨',custom:'本地',none:'关闭'},null,'mlGallery');
    for(const node of grid.children){
      const name=node.dataset.value;
      if(scenes[name])thumbnail(node,name);
      else node.classList.add('mlMediaSlot');
    }
    const line=flex(gallery);
    pick(line,'选择图片或视频','image/jpeg,image/png,image/webp,image/gif,image/avif,video/webm,video/mp4',async file=>{
      if(!supported.test(file.type)||!file.size||file.size>160*1024*1024)throw Error();
      const epoch=++mediaEpoch;
      const ok=await store.put('wall.media',file.slice(0,file.size,file.type));
      if(signal.aborted||epoch!==mediaEpoch)return;
      removeMedia();
      source=file;
      currentWall='';
      set({wall:'custom'});sync();
      notice(ok?'已保存在当前设备':'当前只能在本次窗口保留');
    },'mlPrimary');
    action(line,'移除素材',async()=>{
      removeMedia();source=null;
      if(cfg().wall==='custom')set({wall:'none'});
      const ok=await store.put('wall.media');
      notice(ok?'已移除本地壁纸':'当前设备未能写入更改');
    });
    hint=note(gallery,'JPG · PNG · WebP · GIF · AVIF · MP4 · WebM  /  160 MB');
    const optics=group('wall','画面调节','','optics');
    choice(optics,'wallFit','适配方式',{cover:'铺满',contain:'完整',tile:'平铺'});
    for(const [key,label,unit] of [['opacity','不透明度'],['blur','模糊','px'],['dim','护眼遮罩'],['mask','对话页蒙版'],['saturation','饱和度'],['wallFocus','水平焦点']])range(optics,key,label,unit);
    const motion=group('wall','场景互动','','scene');
    flag(motion,'wallMotion','启用动态效果');flag(motion,'wallPointer','跟随鼠标');
    range(motion,'wallSpeed','播放速度');
  }
  function addSheet(text){
    if(!text){if(styles)document.adoptedStyleSheets=document.adoptedStyleSheets.filter(s=>s!==styles);styles=null;return}
    if(!styles){
      styles=new CSSStyleSheet();document.adoptedStyleSheets=[...document.adoptedStyleSheets,styles];
    }
    styles.replaceSync(text);
  }
  // Theme aliases are resolved on the element that defines them. Apply the base
  // colors on the document root, before Codex derives its shell and fade colors.
  // Never replace data-theme, native classes, inline styles or user preferences.
  function windowRules(p,accent){
    const [bg,box,ink,soft,border,chrome]=p;
    const night=['obsidian','charcoal'].includes(selected());
    const surface=night?'dark':'light',scope='html:root[data-ml-skin]';
    const css=[],tokens=['color-scheme:'+surface+'!important'];
    const link='color-mix(in srgb,'+accent+(cfg().accent==='custom'?' 30%,':' 55%,')+ink+')';
    const over=ink+(night?'13':'0e'),down=ink+(night?'21':'19');
    function use(value,names){
      for(const name of names.split(/\s+/))if(name)tokens.push('--'+name+':'+value+'!important');
    }
    use(bg,'codex-base-surface app-color-background-surface color-surface color-token-main-surface-primary '+
      'color-token-bg-primary color-surface-primary chat-background-color smoothing-background-color wb-surface-primary');
    use(chrome,'app-color-background-shell app-color-background-application-menu wallpaper-chrome-fill '+
      'app-shell-sidebar-docked-background app-shell-page-window-fill color-token-side-bar-background codex-titlebar-tint');
    use(box,'app-color-background-surface-under app-color-background-control app-color-background-editor-opaque '+
      'app-color-background-card app-color-background-elevated-primary app-color-background-elevated-primary-opaque '+
      'app-color-background-elevated-secondary app-color-background-elevated-secondary-opaque '+
      'app-color-background-elevated-tertiary-opaque app-shell-sidebar-popover-background color-background-panel '+
      'color-background-control-opaque color-background-composer-action-bar color-background-callout-surface '+
      'color-surface-secondary color-surface-tertiary color-token-bg-secondary color-token-main-surface-secondary '+
      'color-token-composer-background user-message-background-color color-background-user-message '+
      'composer-background-color codeblock-background-color menu-background-color input-soft-background-color wb-surface-secondary');
    use(ink,'codex-base-ink app-color-text-foreground app-color-text-primary-solid app-color-icon-primary '+
      'app-color-text-button-secondary app-color-text-button-tertiary app-color-background-button-primary '+
      'color-text color-text-emphasis color-text-primary color-token-foreground color-token-text-primary '+
      'color-text-user-message user-message-text-color wallpaper-sidebar-text wb-text-primary');
    use(bg,'app-color-text-button-primary');
    use(soft,'app-color-text-secondary app-color-text-foreground-secondary app-color-text-foreground-tertiary '+
      'app-color-icon-secondary app-color-icon-tertiary app-color-foreground-application-menu '+
      'color-token-text-secondary color-token-text-tertiary color-text-secondary color-text-tertiary '+
      'color-text-mode-toggle-inactive wb-text-secondary wb-text-tertiary');
    use(border,'app-color-border app-color-border-light app-color-border-application-menu-separator '+
      'app-shell-sidebar-divider app-shell-sidebar-popover-border color-token-border color-token-border-default '+
      'color-token-input-border color-border-primary menu-separator-background-color');
    use(ink+'4d','app-color-border-heavy');
    use(over,'app-color-background-button-secondary app-color-background-button-primary-hover '+
      'app-color-background-button-tertiary-hover color-token-list-hover-background menu-item-background-color');
    use(down,'app-color-background-button-secondary-hover app-color-background-button-secondary-active '+
      'app-color-background-button-tertiary-active app-color-background-button-primary-active');
    use(link,'app-color-text-accent app-color-icon-accent color-text-accent color-token-text-link-foreground '+
      'color-token-text-link color-token-text-accent app-color-border-focus');
    use(accent+'28','app-color-background-accent app-color-background-accent-hover color-background-text-selection');
    use(accent+'40','app-color-background-accent-active');
    // Neutral utilities such as icons use the opposite gray ramp in dark mode.
    // Honor the client's fixed grays when present and interpolate on older builds.
    for(const n of [0,25,50,75,100,150,200,250,300,350,400,450,500,550,600,650,700,750,800,850,900,925,950,975,1000]){
      use('var(--gray-fixed-'+(night?1000-n:n)+',color-mix(in srgb,'+bg+','+ink+' '+n/10+'%))','gray-'+n);
    }
    css.push(scope+'{'+tokens.join(';')+';background-color:'+chrome+'!important;color:'+ink+'!important}');
    const shell=(targets,style)=>css.push(scope+' :is('+targets+'){'+style+'}');
    shell('body,[data-app-shell-frame],.app-shell-left-panel,[data-sidebar-navigation-root]',
      'background:'+chrome+'!important;color:'+ink+'!important');
    shell('[data-app-shell-main-surface],[data-app-shell-main-pane]',
      'background-color:'+bg+'!important;color:'+ink+'!important');
    // The upper fade uses currentColor. The two lower pseudo-elements and
    // the footer use --color-surface. Keep the fades so text scrolls under them.
    shell('[class*="var(--app-shell-content-fade)"]','color:'+bg+'!important');
    shell('[data-thread-composer-backdrop],[class*="footer-"]:has([data-thread-composer-backdrop])',
      '--color-surface:'+bg+'!important');
    // Windows draws the minimize / maximize / close glyphs itself. Supply a
    // locally contrasting backing only over the area reserved by the OS.
    if(nativeDark()!==night&&navigator.windowControlsOverlay?.visible){
      const plate=night?'#656978':'#7d8190';
      shell('[data-app-shell-frame] > [class*="app-shell-application-menu-height"]',
        'background:linear-gradient(to right,'+chrome+' calc(env(titlebar-area-width,100%) - 24px),'+
        plate+' env(titlebar-area-width,100%))!important');
    }
    return css.join('\n');
  }
  function rules(p){
    const c=cfg(),accent=color(),radius={square:6,soft:16,round:26}[c.corners];
    const base='[data-ml-conversation]',root=[],css=[];
    const rule=(target,style)=>{
      if(style)css.push(target.split(',').map(x=>base+' '+x).join(',')+'{'+style+'}');
    };
    if(wall)root.push('isolation:isolate');
    if(p){
      const [bg,box,ink,soft,border]=p;
      css.push(windowRules(p,accent));
      if(selected()==='obsidian'&&(!wall||currentWall==='ambient')){
        // A quiet pool of light below the reading area, without an animation loop.
        root.push('background-image:radial-gradient(ellipse 67% 39% at 29% 106%,#36798e91,transparent),'+
          'radial-gradient(ellipse 65% 37% at 77% 104%,#1b51998a,transparent)!important');
      }
      root.push('background-color:'+bg+'!important','color:'+ink+'!important');
      rule('[data-composer-surface-variant]','background:'+box+'!important;border:1px solid '+border+'!important;color:'+ink+'!important');
      rule('[data-model-selection-label],[data-codex-composer],[data-final-response],[data-markdown-text-tone]','color:'+ink+'!important');
      const onArt=wall&&currentWall!=='ambient'&&c.opacity>0&&c.mask<100&&!isHome();
      const secondary=onArt?'color-mix(in srgb,'+soft+' 72%,'+ink+')':soft;
      if(onArt)for(const token of ['app-color-text-secondary','app-color-text-foreground-secondary',
        'color-token-text-secondary','color-text-secondary'])root.push('--'+token+':'+secondary+'!important');
      rule('[data-activity-title]','color:'+secondary+'!important');
      rule('[data-codex-composer]:empty::before','color:'+soft+'!important');
      rule('[data-user-message-bubble]','background-color:'+box+'!important;color:'+ink+'!important');
      rule('[data-turn-transcript] kbd','border-radius:5px;background:'+box+';border:1px solid '+border+';color:'+ink);
    }
    if(p||c.corners!=='soft')rule('[data-composer-surface-variant],[data-user-message-bubble]','border-radius:'+radius+'px!important');
    if(c.accent!=='blue'||p){
      root.push('accent-color:'+accent);
      rule('[data-codex-composer]','caret-color:'+accent+'!important');
      rule('[data-composer-surface-variant]:focus-within','outline:1px solid '+accent+'80!important;outline-offset:1px');
    }
    if(c.bubble!=='native'){
      const bg=p?.[1]||'Canvas';
      const tint='color-mix(in srgb,'+accent+' 15%,'+bg+')';
      rule('[data-user-message-bubble]','background:linear-gradient(115deg,'+tint+','+bg+')!important;color:'+(p?.[2]||'CanvasText')+'!important;box-shadow:inset 0 0 0 1px '+accent+'40'+(c.bubble==='aura'?',0 4px 28px '+accent+'38':'')+'!important;border-radius:'+radius+'px!important');
    }
    if(c.flow||c.atmosphere){
      rule('[data-composer-surface-variant]','box-shadow:0 5px 32px '+accent+'29,0 0 0 1px '+accent+'52!important');
      if(c.flow)rule('[data-composer-surface-variant]:focus-within','box-shadow:-7px 3px 22px '+accent+'40,9px -3px 21px #a779f53b!important;transition:box-shadow .32s');
    }
    if(c.dualTone)rule('[data-composer-leading-controls] [aria-haspopup] svg','color:'+accent+'!important;fill:'+accent+'29!important');
    if(c.quietView)rule('[data-virtualized-turn]:not(:hover):not(:focus-within) [data-message-actions]','opacity:.18;transition:opacity .2s');
    function font(id,targets){
      const name=c[id+'Font'],size=c[id+'Size'],mono=id==='code'||id==='terminal';
      let style='';
      if(name)style+='font-family:"'+name+'",'+(mono?'monospace':'system-ui')+'!important;';
      if(size)style+='font-size:'+Math.max(11,size)+'px!important;';
      if(id==='text'&&c.lineHeight)style+='line-height:'+Math.max(120,c.lineHeight)+'%!important;';
      if(mono&&c.ligatures)style+='font-variant-ligatures:common-ligatures contextual!important;font-feature-settings:"calt","liga"!important;';
      if(id==='ui')root.push(style);
      rule(targets,style);
    }
    font('ui','[data-activity-title],[data-composer-body] button,[data-model-selection-label]');
    font('text','[data-markdown-text-tone],[data-markdown-text-tone] p,[data-turn-transcript] p,[data-user-message-bubble],[data-codex-composer]');
    font('code','[data-turn-transcript] pre,[data-turn-transcript] code,[data-markdown-text-tone] code');
    font('terminal','[data-terminal] pre,[data-exec-output],[data-command-output] code');
    if(root.some(Boolean))css.unshift(base+'{'+root.join(';')+'}');
    return css.join('\n');
  }
  function removeMedia(){
    ++mediaEpoch;
    if(media){
      if(media.tagName==='VIDEO'){media.pause();media.removeAttribute('src');media.load()}
      else media.removeAttribute('src');
      media.remove();media=null;
    }
    if(mediaURL)URL.revokeObjectURL(mediaURL);
    mediaURL='';
  }
  function resetWall(){
    stop();removeMedia();resize.disconnect();
    wall?.remove();canvas=veil=wall=null;currentWall='';last=clock=0;
  }
  function mediaStyle(){
    if(!media)return;
    const c=cfg(),video=media.tagName==='VIDEO',tile=c.wallFit==='tile'&&!video;
    if(video)media.playbackRate=c.wallSpeed/100;
    Object.assign(media.style,{width:'100%',height:'100%',position:'absolute',inset:'0',background:''});
    if(tile){
      media.style.backgroundImage='url("'+mediaURL+'")';media.style.backgroundRepeat='repeat';media.style.backgroundPosition='center';
      media.style.objectPosition='99999px 0';media.style.objectFit='none';
      if(!media.hasAttribute('src'))media.src=mediaURL;
    }else{
      media.style.objectFit=c.wallFit==='contain'?'contain':'cover';
      media.style.objectPosition=c.wallFocus+'% 50%';
      if(!media.hasAttribute('src'))media.src=mediaURL;
    }
    if(video){
      if(movingWall())media.play().catch(()=>{});
      else media.pause();
    }
  }
  async function loadMedia(){
    const epoch=++mediaEpoch;
    const file=source||await store.get('wall.media');
    if(epoch!==mediaEpoch||!wall||signal.aborted)return;
    if(!(file instanceof Blob)||!supported.test(file.type)){
      if(hint)hint.textContent=t('请先选择本地图片或视频');
      return;
    }
    const video=file.type.startsWith('video/');
    mediaURL=URL.createObjectURL(file);
    media=el(video?'video':'img','');
    if(video){media.muted=true;media.loop=true;media.playsInline=true;media.preload='auto'}
    media.onerror=()=>{
      if(epoch===mediaEpoch&&hint)hint.textContent=t('此素材无法播放，请更换格式');
    };
    wall.prepend(media);mediaStyle();
    sync();
    if(hint)hint.textContent=(video?t('本地视频'):t('本地图片'))+' · '+(file.size/1048576).toFixed(1)+' MB';
  }
  function ensureWall(name){
    if(!name){if(wall)resetWall();return}
    if(wall?.isConnected&&currentWall===name)return;
    resetWall();currentWall=name;
    wall=attr(el('div','',pane),{'aria-hidden':true,'data-ml-background':name,inert:''});
    wall.style.cssText='position:'+(pane===document.body?'fixed':'absolute')+';inset:0;z-index:-1;pointer-events:none!important;overflow:hidden;contain:strict;border-radius:inherit;';
    if(scenes[name]){
      canvas=el('canvas','',wall);
      canvas.style.cssText='width:100%;height:100%;display:block;';
      resize.observe(wall);
    }
    veil=el('div','',wall);
    veil.style.cssText='position:absolute;inset:0;pointer-events:none;';
    if(name==='custom')loadMedia();
    sizeScene();
  }
  function sizeScene(){
    if(!canvas)return;
    const scale=Math.min(1.35,window.devicePixelRatio||1,1600/Math.max(1,wall.clientWidth),1150/Math.max(1,wall.clientHeight));
    const w=Math.max(1,Math.round(wall.clientWidth*scale)),h=Math.max(1,Math.round(wall.clientHeight*scale));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  }
  // Small gallery canvases and the full-size wall share one renderer. Only a
  // hovered or keyboard-focused thumbnail can have a frame pending.
  const thumbs=[];
  let thumbTone=null;
  function refreshThumbs(){
    if(!api.active()||api.page()!=='wall'||thumbTone===darkScene())return;
    thumbTone=darkScene();
    for(const {surface,name} of thumbs)drawScene(surface,name,4,.55,.4,true);
  }
  let preview=null,previewFrame=0,previewStart=0,previewLast=0;
  function stopPreview(){
    if(previewFrame)cancelAnimationFrame(previewFrame);
    previewFrame=0;previewStart=previewLast=0;
    if(preview?.node.isConnected)drawScene(preview.surface,preview.name,4,.55,.4,true);
    preview=null;
  }
  function previewTick(now){
    previewFrame=0;
    if(!preview||!preview.node.isConnected||!animate()||!api.active()||api.page()!=='wall'||!preview.node.getClientRects().length)return stopPreview();
    if(!previewStart)previewStart=now;
    if(now-previewLast>=1000/Math.min(24,Number(cfg().fps))-1){
      previewLast=now;
      const time=(now-previewStart)/1000;
      drawScene(preview.surface,preview.name,4+time*cfg().wallSpeed/55,.55+Math.sin(time*.9)*.15,.4+Math.sin(time*.61)*.095,true);
    }
    previewFrame=requestAnimationFrame(previewTick);
  }
  function thumbnail(node,name){
    const surface=attr(el('canvas','mlWallThumb'),{'aria-hidden':'true',width:216,height:132});
    node.prepend(surface);thumbs.push({surface,name});
    const begin=()=>{
      if(!animate()||preview?.node===node||layer)return;
      stopPreview();preview={node,surface,name};
      previewFrame=requestAnimationFrame(previewTick);
    };
    listen(node,'pointerenter',e=>{if(e.pointerType!=='touch')begin()});
    listen(node,'focus',()=>{if(node.matches(':focus-visible'))begin()});
    for(const type of ['pointerleave','blur','pointercancel'])listen(node,type,()=>{if(preview?.node===node)stopPreview()});
  }
  function paint(){
    if(!canvas||!scenes[currentWall]||wall.style.opacity==='0')return;
    const follow=cfg().wallPointer;
    pointer.x+=((follow?target.x:.55)-pointer.x)*.09;
    pointer.y+=((follow?target.y:.4)-pointer.y)*.09;
    drawScene(canvas,currentWall,clock/1000,pointer.x,pointer.y,false);
  }
  function drawScene(surface,name,time,px,py,small){
    const ctx=surface.getContext('2d',{alpha:false});if(!ctx)return;
    const w=surface.width,h=surface.height,unit=Math.min(w,h),x=px*w,y=py*h;
    const night=darkScene(),focus=small?0:(cfg().wallFocus-50)/100;
    const [a,b,d]=(!night&&daylight[name])||scenes[name],gradient=ctx.createLinearGradient(0,0,w*.14,h);
    gradient.addColorStop(0,a);gradient.addColorStop(.58,b);gradient.addColorStop(1,d);
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
    // Stable placement avoids flicker when a paused scene is repainted or resized.
    function noise(seed){const v=Math.sin(seed*41.13+7.72)*13731.713;return v-Math.floor(v)}
    function disk(cx,cy,r,tone){
      ctx.fillStyle=tone;ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();
    }
    function glow(cx,cy,r,tone){
      const m=ctx.createRadialGradient(cx,cy,0,cx,cy,r);
      m.addColorStop(0,tone);m.addColorStop(1,tone.slice(0,7)+'00');
      ctx.fillStyle=m;ctx.fillRect(cx-r,cy-r,r*2,r*2);
    }
    function wave(base,amp,phase,fill){
      ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(0,h);
      const distance=Math.max(5,w/112);
      for(let u=0;u<w+distance;u+=distance){
        const angle=u/w*6.283;
        const displacement=Math.sin(phase+angle)*.62+Math.sin(2.26*angle-phase*1.61)*.38;
        const ripple=!small&&cfg().wallPointer?Math.exp(-Math.abs(u-x)/120)*.68*(pointer.y-.6):0;
        ctx.lineTo(u,base+amp*(displacement+ripple));
      }
      ctx.lineTo(w,h);ctx.fill();
    }
    if(name==='nebula'){
      // Luminous point waves, projected toward the horizon. The text area is
      // deliberately quiet. A pointer moves the crest, never the reading plane.
      glow(w*(.22+focus*.4),h*.99,h*.68,night?'#1ec2bf53':'#48c9b357');
      glow(w*(.83+focus*.3),h*.94,h*.56,night?'#437eff76':'#6b8ff466');
      glow(x,h*.88,unit*.45,'#7585ee24');
      const rows=small?13:29,cols=small?62:Math.max(68,Math.min(172,Math.ceil(w/7)));
      const crest=small ? .56:.73;
      for(let row=0;row<rows;row++){
        const z=row/rows,span=.86+.39*z;
        ctx.fillStyle=night?(row%4?'#97e4ff':'#c3caff'):(row%4?'#005f8c':'#4a49a0');
        ctx.globalAlpha=(small ? .37:.095)+.17*z;
        ctx.beginPath();
        for(let col=0;col<=cols;col++){
          const u=(col/cols-.5)*span+.5;
          const q=Math.sin(u*7.5+z*3.5+time*.32+(px-.5)*.83)*.54+
            Math.sin(u*14.1-z*4+time*.43)*.31+(py-.5)*.36*Math.cos(u*5);
          const radius=(small ? .63:.72)+.47*z;
          const yy=h*(crest+.36*z*z+q*(small ? .16:.093));
          ctx.rect(u*w,yy,radius,radius);
        }
        ctx.fill();
      }
      ctx.globalAlpha=1;
      for(let j=0;j<(small?14:53);j++){
        const k=noise(j*9+1),u=noise(j*6+2);
        disk(w*u,h*(.1+.85*k)+Math.sin(j+time*.5)*unit*.008,unit*.001+.45,night?'#b6dbff3d':'#579acd66');
      }
      return;
    }
    if(name==='moon'){
      // Keep the moon and its reflection in the margin on a wide conversation.
      const wide=small?0:Math.max(0,Math.min(1,(w/h-1.1)/.32));
      const span=focus<0 ? .32-.24*wide:1.14+.32*wide;
      const mx=w*(.29-.166*wide+focus*span+.038*(px-.5));
      const my=h*(.245+.048*(py-.5)),r=unit*(small ? .109:.079);
      const water=h*.68;
      glow(mx,my,unit*.48,night?'#b8aeff75':'#fff0bece');glow(w*.23,h*.59,unit*.44,night?'#ed9cd363':'#fef5da96');
      for(let j=0;j<(small?28:98);j++){
        const k=noise(j*.5),u=noise(j*11+2);
        ctx.globalAlpha=.45+.28*Math.sin(j+time*.68);
        disk(w*u,h*k*.51,noise(j*7)*1.1+.35,'#fff5ff');
      }
      ctx.globalAlpha=1;
      glow(mx,my,r*1.95,'#eee0ff80');
      disk(mx,my,r,'#fff2d8');disk(mx-r*.04,my-r*.02,r*.97,'#fff9ee');
      for(let j=0;j<3;j++){
        ctx.beginPath();ctx.moveTo(0,water);
        for(let i=0;i<=130;i++){
          const u=i/130,v=u*10+2.7*j+px*.1*j;
          const q=Math.sin(v)*.061+Math.cos(v*2.35+.2)*.034+Math.sin(v*4.3)*.016+noise(i+j)*.009;
          ctx.lineTo(u*w,h*(.493+j*.071+q));
        }
        ctx.lineTo(w,water);ctx.lineTo(0,water);ctx.fillStyle=(night?['#454379','#302f5b','#1c2143']:['#9a9ec3','#7e8db0','#566b91'])[j];ctx.fill();
      }
      const lake=ctx.createLinearGradient(0,water,0,h);
      lake.addColorStop(0,night?'#505489':'#b7cae3');lake.addColorStop(.16,night?'#343861':'#849fc7');lake.addColorStop(1,night?'#0e1731':'#5677a4');
      ctx.fillStyle=lake;ctx.fillRect(0,water,w,h-water);
      glow(mx,water,unit*.27,'#e9deff42');
      for(let j=0;j<(small?54:210);j++){
        const z=noise(j*3),u=noise(j+80),v=noise(j*.9);
        const cx=mx+(u-.5)*(r*1.55+z*unit*.21)+Math.sin(j+time*(.57+v))*r*.2;
        ctx.globalAlpha=(1-z)*(.16+v*.7);
        ctx.fillStyle='#ffe9d0';ctx.fillRect(cx,water+z*(h-water),r*(.13+v*.36),.8+v*1.1);
      }
      ctx.globalAlpha=1;return;
    }
    if(name==='forest'){
      glow(w*(.42+focus*.45),h*.48,h*.69,night?'#55b09594':'#fbffe2a9');glow(w*.62,h*.6,h*.35,night?'#d0dd8359':'#fff9d7ac');
      // Three overlapping rows of fir silhouettes with increasingly wide boughs.
      for(let j=0;j<3;j++){
        const count=(small?12:27)-j*3;
        ctx.fillStyle=(night?['#113e42b8','#092d33e5','#071d29']:['#79afa5','#518a89','#305b65'])[j];ctx.beginPath();
        for(let i=-1;i<=count;i++){
          const u=i/count,tx=w*u+(px-.5)*(j+1)*unit*.018;
          const size=h*(.245+.26*noise(i*4+j)*(.4+Math.abs(u-.48))+Math.abs(u-.5)*.45);
          const bottom=h*(.76+j*.145),ty=bottom-size;
          ctx.moveTo(tx,ty);
          const tiers=small?7:12;
          for(let n=1;n<=tiers;n++){
            const ratio=n/tiers,half=ratio*size*(.13+.036*noise(i*7+n));
            ctx.lineTo(tx-half,ty+ratio*size);ctx.lineTo(tx-half*.47,ty+(ratio-.029)*size);
          }
          ctx.lineTo(tx-size*.17,bottom);ctx.lineTo(tx+size*.17,bottom);
          for(let n=tiers;n>=1;n--){
            const ratio=n/tiers,half=ratio*size*(.13+.032*noise(i*23+n));
            ctx.lineTo(tx+half*.45,ty+(ratio-.029)*size);ctx.lineTo(tx+half,ty+ratio*size);
          }
          ctx.closePath();
        }
        ctx.fill();
        ctx.fillRect(0,h*(.76+j*.145),w,h*.3);
        if(j<2){
          const fog=ctx.createLinearGradient(0,h*(.51+j*.145),0,h*(.78+j*.145));
          fog.addColorStop(0,night?'#78cdad00':'#cbf8df00');fog.addColorStop(1,night?'#78cdad70':'#cbf8dfa8');
          ctx.fillStyle=fog;ctx.fillRect(0,0,w,h);
        }
      }
      for(let j=0;j<(small?20:54);j++){
        const z=noise(j*.6),u=noise(j*4),v=noise(j*5+2),phase=time*(.25+z*.46)+j;
        const cx=w*u+Math.sin(phase)*unit*.032+(px-.5)*z*unit*.058,cy=h*(.18+v*.74)+Math.cos(phase*.83)*unit*.042;
        ctx.globalAlpha=.68+.32*Math.sin(phase*1.42);glow(cx,cy,(.012+z*.016)*unit+3,night?'#e2ff8290':'#fff8bf99');
        disk(cx,cy,Math.max(.72,unit*.0016)+z*.95,'#ecffab');
      }
      ctx.globalAlpha=1;return;
    }
    if(name==='clouds'){
      const sx=w*(.36+focus*.45+(px-.5)*.045),sy=h*.33+(py-.5)*unit*.045;
      glow(sx,sy,unit*.4,night?'#f4b4e58c':'#fff6cfee');disk(sx,sy,unit*.087,night?'#ffdece':'#fffdf0');
      if(night)for(let i=0;i<35;i++)disk(w*noise(i),h*noise(i*7)*.4,.5+noise(i*2),'#fff9dd8c');
      for(let j=0;j<4;j++){
        const grad=ctx.createLinearGradient(0,h*(.31+j*.128),0,h*(.68+j*.115));
        grad.addColorStop(0,(night?['#f2acba','#c688ac','#9f87be','#646ca4']:['#fffaff','#fff6de','#ffe6da','#c9d6fb'])[j]);
        grad.addColorStop(1,(night?['#946a9c','#725997','#494e82','#282d54']:['#ffe3cb','#e5c9e1','#b8cae8','#95b9e3'])[j]);
        ctx.fillStyle=grad;ctx.beginPath();
        const count=Math.max(7,Math.ceil(w/h*8));
        const dir=j%2?-1:1,drift=(time*.01+j*.43)*dir;
        for(let i=0;i<count*2;i++){
          const cx=(((i/count+drift)%2+2)%2-.5)*w;
          if(cx<-.34*h||cx>w+.34*h)continue;
          const cy=h*(.57+j*.135+.055*Math.sin(cx/w*7+2*j)),r=h*(.099+.114*noise(i*1.7+j));
          ctx.moveTo(cx+r,cy);ctx.arc(cx,cy,r,0,Math.PI*2);
          ctx.rect(cx-r,cy,r*2,h-cy);
        }
        ctx.fill();
      }
      for(let i=0;i<4;i++){
        const cx=w*(.58+i*.044)+Math.cos(time*.22)*unit*.038,cy=h*(.257-.035*Math.sin(i*1.7))+Math.sin(time*.3+i)*unit*.009;
        const size=unit*(i===1 ? .016:.012),flap=size*(.35+Math.sin(time*1.4+i)*.23);
        ctx.beginPath();ctx.moveTo(cx-size,cy-flap);ctx.quadraticCurveTo(cx-size*.42,cy-flap,cx,cy);
        ctx.quadraticCurveTo(cx+size*.42,cy-flap,cx+size,cy-flap);ctx.strokeStyle=night?'#262046b8':'#504d78a8';ctx.lineWidth=Math.max(.95,unit*.0018);ctx.stroke();
      }
      return;
    }
    if(name==='tide'||name==='dusk'){
      const warm=name==='dusk';
      glow(x*.64+w*.18,y*.38+h*.18,h*.52,warm?'#ffcc99dd':'#c1fffeb0');
      if(warm){ctx.beginPath();ctx.arc(.7*w,.38*h,Math.min(w,h)*.082,0,Math.PI*2);ctx.fillStyle='#fff3d499';ctx.fill()}
      for(let i=0;i<8;i++)wave(h*(.49+i*.067),h*(warm?.115:.074),time*(warm?.07:.26)+i*.82,
        warm?['#9f648740','#452e733d','#241c552a'][i%3]:['#8cfdfc57','#2ebee958','#132e7254'][i%3]);
    }else if(name==='polar'){
      for(let i=0;i<3;i++){
        const base=i*.086+.19;
        const beam=ctx.createLinearGradient(0,h*base,0,h*(base+.49));
        beam.addColorStop(0,'#65efc700');beam.addColorStop(.35,['#33deb93d','#45bcec38','#9967e63d'][i]);beam.addColorStop(1,'#44afec00');
        wave(base*h,h*.19,time*.21+i*.86,beam);
      }
      glow(x,y,h*.59,'#45fdc63b');glow(.12*w,h*.6,h*.57,'#9699ec45');
    }else if(name==='stars'){glow(x,y,h*.73,'#996cfc4c');glow(w*.23,h*.13,w*.37,'#65caff36')}
    if(name!=='tide'&&name!=='dusk'){
      const petals=name==='lotus',drops=name==='rain';
      const n=petals?37:drops?100:112;
      for(let i=0;i<n;i++){
        const k=1+(i%5)/5,ratio=(i*43.8511)%1;
        let px=((i*.618034+time*(petals?.009:drops?-.018:.0005)*k+1)%1+1)%1*w;
        let py=((ratio+time*(drops?.24:petals?.021:.00045)*k)%1)*(h+40)-20;
        if(petals){
          px+=Math.sin(time*.75+i)*21;
          ctx.beginPath();ctx.ellipse(px,py,5*k,2.35*k,time*.57+i,0,Math.PI*2);ctx.fillStyle='#fff4ee9c';ctx.fill();
        }else if(drops){
          ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px-4*k,py+13*k);ctx.strokeStyle='#cce6ff4d';ctx.stroke();
        }else{
          ctx.beginPath();ctx.arc(px,py,.75*k,0,Math.PI*2);ctx.fillStyle='rgba(238,248,255,'+(.54+.34*Math.sin(i+time*.85))+')';ctx.fill();
        }
      }
    }
  }
  function animate(){return !paused()&&!compactMotion()&&cfg().wallMotion}
  function movingWall(){return wall?.isConnected&&wall.style.opacity!=='0'&&animate()}
  function stop(){if(raf)cancelAnimationFrame(raf);raf=0;last=0}
  function run(now){
    raf=0;
    if(!canvas||!movingWall())return;
    const dt=now-last;
    if(dt>=1000/Number(cfg().fps)-1){
      clock+=Math.min(dt,80)*cfg().wallSpeed/100;last=now;paint();
    }
    raf=requestAnimationFrame(run);
  }
  function sync(){
    if(!animate())stopPreview();
    refreshThumbs();
    if(!pane||layer||signal.aborted)return;
    const c=cfg(),p=palettes[selected()],tone=color(),home=isHome();
    const scene=c.walls&&c.wall!=='none'?c.wall:c.atmosphere||home&&c.shimmer?'ambient':'';
    ensureWall(scene);
    if(!c.caret&&!c.spark&&!c.ripple)clearEffects();
    const style=rules(p),root=document.documentElement;
    if(stamp!==style){addSheet(style);stamp=style}
    if(p){
      if(root.getAttribute('data-ml-skin')!==selected())root.setAttribute('data-ml-skin',selected());
    }else root.removeAttribute('data-ml-skin');
    if(pane.hasAttribute('data-ml-conversation')!==!!style)pane.toggleAttribute('data-ml-conversation',!!style);
    if(!wall)return;
    const glow='radial-gradient(ellipse at 52% 84%,'+tone+'40,transparent 64%)';
    if(scene==='ambient'){
      wall.style.background=glow;wall.style.opacity=1;veil.style.background='none';
    }else{
      wall.style.background=home&&c.shimmer?glow:'none';
      // Keep incompatible wallpapers (e.g. a white photo on Obsidian) from
      // washing out text. Preserve the user's opacity and mask slider values.
      const night=darkScene();
      const opposed=night?['lotus','tide','dusk']:['polar','stars','rain','dusk'];
      const opacity=(c.opacity/100)*(home?1:1-c.mask/100);
      const constrained=scene==='custom'||opposed.includes(scene)||!night&&c.dim>32;
      wall.style.opacity=opacity;
      const cap=night ? .24 : .29;
      const bright=night&&['moon','clouds'].includes(scene)||!night&&['moon','forest'].includes(scene);
      const guard=constrained?1-cap/(cap+(1-cap)*opacity):bright&&!home?Math.max(0,opacity-.28)*.76:0;
      const style='saturate('+c.saturation+'%)'+(c.blur&&!saving()?' blur('+c.blur+'px)':'');
      for(const element of [canvas,media])if(element){
        element.style.filter=style;
        element.style.transform=c.blur&&!saving()?'scale(1.065)':'none';
      }
      const base=p?.[0]||(night?'#181818':'#ffffff');
      const shade=alpha=>base+Math.round(alpha*255).toString(16).padStart(2,'0');
      let tint='rgba(7,13,27,'+c.dim/100+')';
      if(guard){
        const cover=shade(guard);
        tint='linear-gradient('+cover+','+cover+'),'+tint;
      }
      // Bound bright moving details behind the text. Use the host column
      // width so the feather tracks zoom and the sidebar without a layout read.
      // Compose with the existing veil, leaving gallery samples and home alone.
      if(!home&&opacity>0){
        const limit=p?(night ? .24:.196):(night ? .19:.14);
        const inkGuard=1-Math.pow(1+Math.pow(opacity/limit,4),-.25);
        if(inkGuard>guard+.002){
          const cover=shade((inkGuard-guard)/(1-guard));
          const edge='max(0px,calc(50% - var(--thread-content-max-width,768px) / 2 - 24px))';
          const outer='max(0px,calc('+edge+' - 160px))';
          tint='linear-gradient(to right,'+base+'00 '+outer+','+cover+' '+edge+','+
            cover+' calc(100% - '+edge+'),'+base+'00 calc(100% - '+outer+')),'+tint;
        }
      }
      veil.style.background=tint;
    }
    mediaStyle();paint();
    if(canvas&&movingWall()){if(!raf)raf=requestAnimationFrame(run)}
    else stop();
  }
  function detach(){
    stopPreview();themeObserver.disconnect();resetWall();addSheet('');stamp=layoutStamp='';
    document.documentElement.removeAttribute('data-ml-skin');
    if(pane)pane.removeAttribute('data-ml-conversation');
    pane=null;clearEffects();
  }
  function clearEffects(){
    cursor?.remove();cursor=prevRect=null;sparkle?.remove();sparkle=null;
    if(frame)cancelAnimationFrame(frame);frame=0;
  }
  function layout(force=false){
    if(layer)return;
    const e=editor(),next=e?.closest('[data-includes-composer]')||e?.closest('[data-app-shell-main-pane]')||(e?document.body:null);
    if(next!==pane){
      detach();pane=next;
      if(!pane)return;
      themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['class','data-theme']});
      force=true;
    }
    const current=String(isHome());
    if(force||current!==layoutStamp||wall&&!wall.isConnected){layoutStamp=current;sync()}
  }
  function burst(x,y,typing){
    if(!pane||paused()||compactMotion())return;
    if(!sparkle?.isConnected){
      sparkle=attr(el('div','',document.body),{inert:'','aria-hidden':'true','data-ml-effects':''});
      sparkle.style.cssText='pointer-events:none;position:fixed;inset:0;z-index:290;overflow:clip;contain:strict';
    }
    if(sparkle.childElementCount>24)return;
    const count=typing?4:1;
    for(let i=0;i<count;i++){
      const dot=el('span','',sparkle);
      dot.style.cssText='display:block;position:absolute;left:'+x+'px;top:'+y+'px;pointer-events:none;border-radius:50%;width:5px;height:5px;'+
        (typing?'background:'+color():'width:28px;height:28px;border:1px solid '+color());
      const theta=(i+Math.random()*.5)*1.57;
      const to=typing?'translate('+Math.sin(theta)*21+'px,'+(Math.cos(theta)*16-9)+'px) scale(.1)':'translate(-50%,-50%) scale(1.6)';
      const anim=dot.animate([{opacity:.82,transform:'translate(-50%,-50%) scale(.4)'},{opacity:0,transform:to}],{duration:390,easing:'ease-out'});
      anim.oncancel=anim.onfinish=()=>dot.remove();
    }
  }
  function caret(typed){
    const c=cfg();
    if(!editor()||document.activeElement!==editor()||(!c.caret&&!c.spark)||paused()||compactMotion()){cursor?.remove();prevRect=null;return}
    if(frame)cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      frame=0;
      const sel=document.getSelection();
      const e=editor();
      if(!e||!sel?.rangeCount||!sel.isCollapsed||!e.contains(sel.anchorNode))return;
      const box=sel.getRangeAt(0).getBoundingClientRect(),view=e.getBoundingClientRect();
      if(!box.height||box.top<view.top-1||box.bottom>view.bottom+1)return;
      if(c.caret&&prevRect){
        cursor?.remove();
        cursor=attr(el('span','',document.body),{'aria-hidden':'true'});
        cursor.style.cssText='position:fixed;pointer-events:none;z-index:290;top:'+box.y+'px;left:'+box.x+'px;width:2px;height:'+box.height+'px;background:'+color();
        const dx=Math.max(-90,Math.min(90,prevRect.x-box.x)),dy=Math.max(-34,Math.min(34,prevRect.y-box.y));
        const bar=cursor;
        bar.animate([{opacity:.75,transform:'translate('+dx+'px,'+dy+'px)'},{opacity:0,transform:'none'}],{duration:145,easing:'ease-out'}).onfinish=()=>bar.remove();
      }
      if(typed&&c.spark)burst(box.left,box.top+box.height*.5,true);
      prevRect=box;
    });
  }
  if(!layer){
    listen(dark,'change',sync);
    if(navigator.windowControlsOverlay){
      const overlay=navigator.windowControlsOverlay;
      let visible=overlay.visible;
      listen(overlay,'geometrychange',()=>{
        if(overlay.visible===visible)return;
        visible=overlay.visible;if(palettes[selected()])sync();
      });
    }
    listen(document,'pointermove',e=>{
      if(!cfg().wallPointer||!canvas||!movingWall())return;
      const b=wall.getBoundingClientRect();
      if(b.width&&b.height&&e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom)target={x:(e.clientX-b.left)/b.width,y:(e.clientY-b.top)/b.height};
    });
    listen(document,'pointerdown',e=>{if(cfg().ripple&&e.button===0&&pane?.contains(e.target)&&!e.composedPath().includes(api.host))burst(e.clientX,e.clientY,false)},true);
    listen(document,'selectionchange',()=>{if(cfg().caret)caret(false)});
    listen(document,'input',e=>{if(e.target===editor()&&!e.isComposing&&(cfg().spark||cfg().caret))caret(true)},true);
  }
  return {build,layout,stopWatching,render:refreshThumbs,page(id){if(id!=='wall')stopPreview();else refreshThumbs()},forget(){source=null;removeMedia();stopWatching()},power(){sync();if(watched)readStyle()},refresh:changed=>{if(changed)layout(true)},detach,dispose:()=>{stopWatching();source=null;detach()}};
})
