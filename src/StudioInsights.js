(function createInsights(ui){
  'use strict';
  const {cfg,el,attr,group,flag,choice,primary,parts,strip,refs,pct,data,prefs,listen,t}=ui;
  const orders={usage:['primary','total','cache','speed','limits'],speed:['speed','cache','primary','total','limits'],limits:['limits','primary','speed','cache','total']};
  const cache=refs.recentHit?.closest('.miniCell');
  let drawer,graph,caption,path,forecastViews=[];
  function build(){
    const bar=group('system','用量条与预测','空间不足时仍会自动收起次要数据。','token quota cache');
    choice(bar,'stripOrder','靠前显示',{native:'默认',usage:'用量',speed:'速度',limits:'额度'});
    choice(bar,'cacheMode','缓存命中率',{native:'跟随样式',recent:'最近请求',all:'会话累计'});
    flag(bar,'trendSpark','输出速度趋势');
    flag(bar,'quotaProjection','额度消耗预估','基于同一重置周期的多条记录。');
  }
  function mount(shell){
    drawer=shell;
    if(!cache)return;
    attr(cache,{role:'button',tabindex:0,'aria-label':t('切换最近与累计缓存命中率')});
    const toggle=()=>ui.set({cacheMode:total()?'recent':'all'});
    listen(cache,'click',toggle);
    listen(cache,'keydown',e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();toggle()}
    });
  }
  function total(){return cfg().cacheMode==='all'||cfg().cacheMode==='native'&&prefs().design!=='prism'}
  function speed(){
    const samples=(data().signals?.speeds||[]).filter(s=>s?.ms>=150&&s.tokens>0&&Number.isFinite(s.tokens/s.ms)).slice(-24);
    if(!graph&&drawer){
      graph=el('section','mlTrend');
      drawer.usage.insertBefore(graph,drawer.usage.querySelector('.openOverview'));
      caption=el('div','mlFlex',graph);
      const svg=attr(document.createElementNS('http://www.w3.org/2000/svg','svg'),{viewBox:'0 0 340 54',preserveAspectRatio:'none','aria-hidden':true});
      path=attr(document.createElementNS(svg.namespaceURI,'path'),{stroke:'var(--tint)','stroke-width':2.3,fill:'none','stroke-linecap':'round','stroke-linejoin':'round','vector-effect':'non-scaling-stroke'});
      svg.append(path);graph.append(svg);
    }
    if(!graph)return;
    graph.hidden=!cfg().trendSpark||samples.length<2;
    if(graph.hidden)return;
    const speeds=samples.map(s=>s.tokens*1000/s.ms),peak=Math.max(...speeds);
    const avg=1000*samples.reduce((a,b)=>a+b.tokens,0)/samples.reduce((a,b)=>a+b.ms,0);
    caption.replaceChildren();
    el('b','',caption,t('输出速度')+' · '+samples.length);
    el('span','mlNote',caption,t('加权均速')+' '+avg.toFixed(1)+' tok/s');
    path.setAttribute('d',speeds.map((n,i)=>(i?'L':'M')+(5+i*330/(speeds.length-1)).toFixed(1)+' '+(49-44*n/peak).toFixed(1)).join(' '));
    graph.title=t('峰值')+' '+peak.toFixed(1)+' tok/s';
  }
  function prediction(key){
    const {signals,limits}=data();
    const v=limits?.[key],last=limits?.last_record_ms,now=Date.now();
    if(!v||!last||!Number.isFinite(v.remaining_percent)||v.remaining_percent<=0||v.expired||!(v.resets_at*1000>now))return '';
    const series=[];
    for(const item of (signals?.quota||[]).slice(-60)){
      const s=item?.[key];
      if(!s||!Number.isFinite(s.left)||s.left<0||s.left>100||s.window!==v.window_minutes||s.reset!==v.resets_at||
        !(item.at>0)||item.at>last||item.at>now+30000||item.at<(s.reset-60*s.window)*1000)continue;
      if(series.length&&s.left>series.at(-1).left)series.length=0;
      if(series.length&&item.at<=series.at(-1).at)continue;
      series.push({left:s.left,at:item.at});
    }
    if(series.length<3)return '';
    const a=series[0],b=series.at(-1),elapsed=b.at-a.at,spent=a.left-b.left;
    if(elapsed<120000||!(spent>=.25)||last!==b.at||now-b.at>Math.min(86400000,v.window_minutes*6000)||Math.abs(b.left-v.remaining_percent)>.02)return '';
    const ms=b.at+elapsed*b.left/spent-now;
    if(ms<=0)return '';
    const val=ms<3600000?Math.max(1,Math.round(ms/60000))+' '+t('分钟'):Math.round(ms/360000)/10+' '+t('小时');
    return (now+ms>=v.resets_at*1000?t('按近期速度，可用到重置'):t('按近期速度，预计还可用')+' '+val)+' · '+series.length+' '+t('条记录');
  }
  function forecast(){
    if(!drawer)return;
    if(!forecastViews.length)forecastViews=[...drawer.quota.querySelectorAll('.centerLimit')].map(card=>el('p','mlNote mlProjection',card));
    for(const [i,view] of forecastViews.entries()){
      const line=cfg().quotaProjection?prediction(['primary','secondary'][i]):'';
      view.hidden=!line;if(line!==view.textContent)view.textContent=line;
    }
  }
  function refresh(){
    const order=orders[cfg().stripOrder];
    for(const [k,node] of Object.entries({primary,total:parts.total,speed:parts.speed,cache:parts.cache,limits:parts.limits}))node.style.order=order?String(order.indexOf(k)+1):'';
    strip.querySelector('.chevron').style.order=order?'6':'';
    const recent=data().request?.cache_hit_percent,sum=data().cumulative?.cache_hit_percent;
    if(cfg().cacheMode!=='native'){
      const n=total()?sum:recent,other=total()?recent:sum;
      refs.cache.textContent=refs.recentHit.textContent=pct(n,1);
      refs.aggregateHit.textContent=other==null?'':(total()?t('最近'):t('累计'))+' '+pct(other,1);
      parts.cache.title=t(total()?'会话累计':'最近请求')+' · '+pct(n,1);
    }
    if(cache){
      cache.title=t('切换最近与累计缓存命中率')+' · '+parts.cache.title;
      attr(cache,{'aria-pressed':total()});
    }
    speed();forecast();
  }
  return {build,mount,refresh,forecast};
})
