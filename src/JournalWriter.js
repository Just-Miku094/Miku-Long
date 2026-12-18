// The browser can edit a private draft locally. Its only route to a model
// is a fixed operation with an enumerated actor, topic and selected model id.
(function createWriter(api){
  'use strict';
  const {paper,el,button,attr,listen,prefs,update,data,report,schedule,preview}=api;
  const topics={
    calls:['请求次数','龙龙把 {count} 次请求收进了星星罐。','count'],
    any:['通用随笔','今天也想在你的书签里留一颗星。'],
    peak:['最忙时段','{hour} 最热闹，我记下了 {peak} 个 Token。','hour','peak'],
    cache:['缓存命中','缓存命中率是 {cache}，一共命中了 {cached} 个 Token。','cache','cached'],
    agents:['小助手','今天有 {agents} 个小助手来帮忙。','agents'],
    output:['输出量','今天写下了 {output} 个 Token。','output'],
    streak:['连续记录','这是有记录的第 {days} 天。','days'],
    messages:['仅有消息','{msgs} 条消息先收好，用量还没记下来。','msgs'],
    rest:['休息日','这页留着画一只睡着的小龙。']
  };
  const messages={
    book:'文库格式有误。已保留原文件，请检查 journal-lines.json。',
    full:'文库已满，请先整理 journal-lines.json。',busy:'文库正在更新，请稍后再保存。',
    write:'无法写入本地文库，草稿仍在。',invalid:'请检查文字和占位符。',
    offline:'连接不上本机 MAGPIE，请检查网关是否已启动。仍可手写。',
    auth:'网关需要授权。请在 MAGPIE 中检查设置，这里不接收密钥。',
    timeout:'等待超时，未自动重试。',limit:'当前线路暂时限流，请稍后再试。',
    empty:'网关没有可用的模型。',route:'请重新读取模型并选择线路。',
    format:'返回的句子或占位符不合要求，未采用。',failed:'这次请求未完成，草稿仍在。',
    saved:'已收进本机文库，换一句时也能读到。',duplicate:'这句话已经收录过了。',
    written:'上方是本机预览，喜欢的话再收进文库。'
  };
  const root=attr(el('div','jWriter',paper),{'aria-label':'手记语录编辑器'});root.hidden=true;
  const head=el('div','jWriterHead',root);
  const modes=el('div','ovGroup jModes',head);
  const tabs=[['local','本地文库'],['follow','跟随会话'],['fixed','固定模型']].map(([id,label])=>{
    const tab=button(modes,'',label,()=>{
      if(pending||id===mode())return;
      update({journalMode:id},true);notice='';render();
    },label);
    tab.dataset.mode=id;return tab;
  });
  const count=el('span','ovSmall',head);
  const gateway=el('div','jGateway',root);
  const gatewayHead=el('div','jProfile',gateway);
  const provider=el('b','',gatewayHead,'MAGPIE');
  const state=el('span','ovSmall',gatewayHead);
  const row=el('div','jRouteRow',gateway);
  const route=attr(el('select','jChoice jRoute',row),{'aria-label':'模型线路'});
  const connect=button(row,'jSubtle jConnect','从本机 MAGPIE 读取模型列表',e=>start(e,'models'),'读取模型');
  const make=button(row,'jPostButton jMake','用选定线路发起一次独立请求',e=>start(e,'make'),'写一句');
  el('div','ovSmall',gateway,'每次点「写一句」可能消耗额度。只发角色与句式，不发草稿、用量、项目或对话。');
  const compose=el('div','jCompose',root);
  const topicRow=el('div','jTopicRow',compose);
  const topic=attr(el('select','jChoice jTopic',topicRow),{'aria-label':'适用场景'});
  const slots=el('div','jSlots',topicRow);
  const length=el('span','ovSmall',topicRow);
  const input=attr(el('textarea','jDraft',compose),{rows:2,maxlength:96,spellcheck:false,autocomplete:'off','aria-label':'语录草稿'});
  const foot=el('div','jWriterFoot',root);
  const status=attr(el('span','ovSmall',foot),{role:'status'});
  const save=button(foot,'jPostButton jSave','只保存到本机个人文库',e=>start(e,'save'),'收进文库');
  let pending=null,next=0,models=null,entries=[],error='',notice='',actor='',choices='',routeKey='';
  const drafts=new Map();
  const mode=()=>prefs().journalMode||'local';
  const choice=()=>mode()==='fixed'?'journalModel':'journalFollow';
  const draftKey=()=>actor+'/'+topic.value;
  const current=()=>data()?.selection==='none'?'':String(data()?.model||'').trim();
  const local=()=>mode()==='local';
  function routeOptions(){
    gateway.hidden=local();
    const key=JSON.stringify([mode(),current(),prefs()[choice()],models]);
    if(key===routeKey||local())return;
    routeKey=key;
    const follow=mode()==='follow',model=current();
    const ids=(models||[]).filter(id=>!follow||model&&(id===model||!model.includes('/')&&id.endsWith('/'+model)));
    // Where several providers serve the same name, only reuse an explicitly
    // chosen provider. A missing fixed route is never silently substituted.
    const known=prefs()[choice()]||'';
    const sibling=follow&&known.includes('/')&&model&&!model.includes('/')?known.split('/')[0]+'/'+model:'';
    const picked=ids.includes(known)?known:ids.includes(sibling)?sibling:
      follow&&ids.length===1&&!known?ids[0]:'';
    let note='';
    if(follow&&!model)note='当前页没有会话模型，可切换到固定模型。';
    else if(follow&&models&&!ids.length)note='没有匹配 '+model+' 的线路。';
    else if(!models)note=follow?'当前模型 · '+model:'选择专门写手记的模型。';
    else if(follow&&ids.length>1)note=model+' 有 '+ids.length+' 条同名线路，请确认选择。';
    else if(known&&!picked)note='记住的线路不可用，请重新选择。';
    else note=follow?'当前模型 · '+model:'记住本机选择，切换会话不影响它。';
    state.textContent=note;
    route.replaceChildren();
    attr(el('option','',route,models?'选择线路':'尚未读取模型'),{value:''});
    for(const id of ids)attr(el('option','',route,id),{value:id});
    route.value=picked;route.title=picked;
    connect.textContent=models?'刷新模型':'读取模型';
    provider.title='127.0.0.1:3425';
  }
  function valid(){
    const text=input.value.trim();
    if(!text||text.length>96||/[<>\p{Cc}\p{Cf}\u2028\u2029\u0060]|(?:https?|file|data|javascript):|www\.|^[/\\]/iu.test(text))return false;
    const allowed=topics[topic.value].slice(2),tokens=text.match(/\{[a-z]+\}/g)||[];
    const body=text.replace(/\{[a-z]+\}/g,'').trim();
    return !!body&&!/[{}]/.test(body)&&(!allowed.length||tokens.length>0)&&tokens.every(t=>allowed.includes(t.slice(1,-1)));
  }
  function render(){
    if(root.hidden)return;
    routeOptions();
    for(const tab of tabs){tab.disabled=!!pending;tab.setAttribute('aria-pressed',tab.dataset.mode===mode())}
    count.textContent='个人文库 · '+entries.length+' 句';
    route.disabled=!!pending||route.options.length<2;
    connect.disabled=!!pending;
    make.disabled=!!pending||!route.value;
    make.textContent=pending?.action==='make'?'正在写…':'写一句';
    input.readOnly=topic.disabled=!!pending;
    length.textContent=input.value.length+' / 96';
    const ok=valid();
    save.disabled=!!pending||!ok||!!error;
    const instruction=input.value.trim()&&!ok?'请用单行纯文字，只保留本场景的占位符。':
      topics[topic.value].length>2?'点击上方占位符即可插入。数字会在本机填好。':'这句随笔不需要填数字。';
    status.textContent=pending?({save:'正在收录…',make:'正在等伙伴写一句…',models:'正在读取本机模型…'})[pending.action]:
      messages[error]||messages[notice]||instruction;
    status.toggleAttribute('data-alert',!!error||!!notice&&!['saved','duplicate','written'].includes(notice));
    preview(ok?input.value.trim():'');
    schedule();
  }
  function start(e,action){
    if(!e.isTrusted||root.hidden||pending)return;
    const request={id:++next,action};
    if(action==='save'){
      if(!valid()||error)return;
      Object.assign(request,{actor,topic:topic.value,text:input.value.trim()});
    }else if(local())return;
    else if(action==='make'){
      // A model can change between opening the form and the click.
      const before=route.value;
      routeOptions();
      if(!before||before!==route.value||!models?.includes(before)){render();return}
      Object.assign(request,{actor,topic:topic.value,model:before});
      update({[choice()]:before},true);
    }
    pending=request;notice='';render();report();
  }
  function onInput(){
    drafts.set(draftKey(),input.value);notice='';render();
  }
  listen(input,'input',onInput);
  for(const event of ['beforeinput','input','paste','copy','cut','keyup','keypress','compositionstart','compositionend'])
    listen(input,event,e=>e.stopPropagation());
  listen(route,'change',()=>{update({[choice()]:route.value},true);notice='';render()});
  function reload(){
    const [,hint,...fields]=topics[topic.value];
    slots.replaceChildren();
    for(const name of fields){
      const token='{'+name+'}';
      button(slots,'jSlot','插入 '+token,()=>{
        if(pending||input.value.length+token.length-(input.selectionEnd-input.selectionStart)>96)return;
        input.setRangeText(token,input.selectionStart,input.selectionEnd,'end');input.focus();onInput();
      },token);
    }
    input.placeholder=hint;
    input.value=drafts.get(draftKey())||'';
    notice='';render();
  }
  listen(topic,'change',reload);
  function sync(name,options){
    const change=name!==actor;
    actor=name;
    const set=Object.keys(topics).filter(k=>k==='any'||options.includes(k));
    const allowed=set.join(',');
    if(change||choices!==allowed){
      const old=topic.value;
      choices=allowed;topic.replaceChildren();
      for(const k of set)attr(el('option','',topic,topics[k][0]),{value:k});
      topic.value=set.includes(old)?old:options.includes('calls')?'calls':options[0]||'any';
      reload();
    }else render();
  }
  function receive(event){
    if(event?.book){
      entries=event.book.entries||[];error=event.book.error||'';
    }
    if(event?.result&&pending&&event.id===pending.id){
      const reply=event.result,request=pending;
      pending=null;
      if(request.action==='models')models=reply.code==='listed'?reply.models:null;
      if(reply.code==='written'){
        const slot=request.actor+'/'+request.topic;
        drafts.set(slot,reply.text);
        if(slot===draftKey())input.value=reply.text;
      }
      notice=reply.code==='listed'?'':reply.code;
      report();
    }
    render();
  }
  function custom(name,options,turn){
    const pool=entries.filter(line=>line.actor===name&&(line.topic==='any'||options.includes(line.topic)));
    if(!pool.length)return null;
    if(turn%2)return {turn:Math.floor(turn/2)};
    return {line:pool[pool.length-1-Math.floor(turn/2)%pool.length].text};
  }
  return {sync,receive,custom,request:visible=>pending||(visible?{}:null),
    set open(value){root.hidden=!value;if(!value)notice=''},
    get open(){return !root.hidden},get busy(){return !!pending}};
})
