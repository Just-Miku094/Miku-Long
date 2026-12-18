// The stacked columns retain the same scale when a model is highlighted.
// Only recorded daily totals are plotted. An empty day sits on the baseline.
(function createModelPlot(api){
  'use strict';
  const {root,el,attr,button,listen,icon,num,short,pct,humanModel,metric,net,schedule}=api;
  const svgNs='http://www.w3.org/2000/svg';
  const svg=(p,t,a)=>{const e=attr(document.createElementNS(svgNs,t),a);p.append(e);return e};
  const chart=el('section','mpChart',root);
  const line=el('div','mpHeader',chart),label=el('strong','',line);
  const readout=el('span','ovSmall',line);
  const plot=attr(el('div','mpPlot',chart),{tabindex:0,role:'slider','aria-label':'模型每日用量，左右键选日期','aria-valuemin':1});
  const bars=el('div','mpBars',plot);
  const art=svg(plot,'svg',{viewBox:'0 0 720 124',preserveAspectRatio:'none','aria-hidden':true});
  const trace=svg(art,'path',{class:'mpTrace','vector-effect':'non-scaling-stroke'});
  const dot=el('i','mpPeak',plot);
  const hover=el('div','mpCursor',plot);
  const axis=el('div','ovAxis ovSmall mpDates',chart);
  const focus=el('div','mpFocus',root),marker=el('i','mpSwatch',focus),caption=el('b','',focus);
  const reset=button(focus,'mpReset','恢复全部模型',()=>{choose('');plot.focus({preventScroll:true})},'恢复全览');
  const list=el('div','ovModels',root);
  const head=el('div','ovModelLine ovSmall',list);
  const headings=['模型','请求','Token','缓存率'].map(s=>el('span','',head,s));
  const body=el('div','mpRows',list);
  const more=button(root,'mpMore','切换全部模型',()=>{all=!all;rows();schedule()});
  const tip=el('p','ovSmall ovTip',root);
  const empty=el('div','ovLoading',root,'这段时间没有模型用量记录');
  const palette=['#559ff6','#a98af2','#39bfa8','#ec9b59','#e07fa5','#8cba54','#6982df','#d48369'];
  let modelList=[],days=[],cols=[],current='',selected=-1,all=false,report=null,limit=1,haveChart=false;
  const colours=new Map();
  function colour(id){
    if(!colours.has(id))colours.set(id,palette[colours.size%palette.length]);
    return colours.get(id);
  }
  function inspect(n){
    if(!days.length)return;
    selected=Math.max(0,Math.min(n,days.length-1));
    const at=days[selected],all=at.values.reduce((a,b)=>a+b,0);
    const index=modelList.findIndex(m=>m.model===current);
    const value=index<0?all:at.values[index];
    const desc=at.date.slice(5).replace('-','/')+'  ·  '+num(value)+' tokens';
    readout.textContent=desc;
    readout.title=at.date+'，'+(index<0?'全部模型':humanModel(current))+' '+num(value)+' tokens';
    hover.style.left=((selected+.5)/days.length*100)+'%';
    attr(plot,{'aria-valuemax':days.length,'aria-valuenow':selected+1,'aria-valuetext':readout.title});
  }
  function pointer(e){
    const b=plot.getBoundingClientRect();
    if(b.width)inspect(Math.floor((e.clientX-b.left)/b.width*days.length));
  }
  listen(plot,'pointermove',pointer);listen(plot,'click',pointer);
  listen(plot,'keydown',e=>{
    const n=({ArrowLeft:selected-1,ArrowRight:selected+1,Home:0,End:days.length-1})[e.key];
    if(Number.isInteger(n)){e.preventDefault();inspect(n)}
  });
  function draw(){
    const idx=modelList.findIndex(m=>m.model===current),m=modelList[idx];
    focus.hidden=!m;
    if(m){
      const v=metric(m.usage),base=metric(report.usage);
      marker.style.background=colour(current);
      caption.textContent=humanModel(m.model)+'  ·  '+short(v)+(base>0?'  ·  '+pct(100*v/base,1):'');
      caption.title='统计时段内共 '+num(v)+' tokens';
    }
    for(const [i,row] of [...body.children].entries()){
      row.setAttribute('aria-pressed',String(i===idx));row.toggleAttribute('data-dim',idx>=0&&i!==idx);
    }
    if(!haveChart)return;
    const series=days.map(d=>m?d.values[idx]:d.sum),highest=Math.max(0,...series),peak=series.indexOf(highest);
    label.textContent=(m?humanModel(m.model):'每日用量')+' · 近 '+days.length+' 天';
    label.title=label.textContent+(highest?'，峰值 '+days[peak].date+' · '+num(highest)+' tokens':'');
    plot.style.setProperty('--mp-line',m?colour(m.model):'var(--brand)');
    let d='';
    for(let i=0;i<days.length;i++){
      const x=(i+.5)/days.length*720,y=124*(1-series[i]/limit);
      d+=(i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2);
      for(const seg of cols[i].children)seg.style.opacity=idx<0?'.84':Number(seg.dataset.model)===idx?'1':'.12';
    }
    trace.setAttribute('d',d);
    dot.hidden=highest===0;
    dot.style.left=(peak+.5)/days.length*100+'%';
    dot.style.bottom=highest/limit*100+'%';
    inspect(selected);
  }
  function choose(id){
    current=id===current?'':id;
    if(!all&&modelList.findIndex(m=>m.model===current)>=6){all=true;rows()}
    else draw();
    schedule();
  }
  function rows(){
    const old=body.getRootNode().activeElement?.dataset?.model;
    body.replaceChildren();
    const total=metric(report.usage);
    for(const [i,m] of modelList.slice(0,all?undefined:6).entries()){
      const v=metric(m.usage),share=total>0?100*v/total:0;
      const row=attr(el('button','ovModelLine',body),{type:'button','data-row':i,'data-model':m.model,
        title:'聚焦 '+humanModel(m.model)+' · '+num(v)+' tokens · '+pct(share,1),
        'aria-label':'聚焦模型 '+humanModel(m.model)+'，'+num(v)+' tokens'});
      const name=el('span','mpName',row),nameLine=el('b','',name);
      const swatch=el('i','mpSwatch',nameLine);
      swatch.style.background=colour(m.model);
      el('span','',nameLine,humanModel(m.model));
      const track=el('div','track',name);
      Object.assign(el('i','',track).style,{width:share+'%',background:colour(m.model)});
      el('span','',row,num(m.usage.requests));
      const cell=el('span','mpNumbers',row);
      el('strong','',cell,short(v));el('small','',cell,pct(share,1));
      el('span','',row,pct(m.usage.cache,1));
      if(old===m.model)row.focus({preventScroll:true});
    }
    more.hidden=modelList.length<=6;
    more.textContent=all?'收起列表':'再看 '+num(modelList.length-6)+' 个模型';
    draw();
  }
  listen(body,'click',e=>{
    const row=e.target.closest('button[data-row]');
    if(row)choose(row.dataset.model);
  });
  function render(info){
    report=info;modelList=info.models;
    if(!modelList.some(m=>m.model===current))current='';
    const old=days[selected]?.date;
    const end=Date.parse(info.today+'T00:00:00Z');
    const n=info.days===7?7:30;
    haveChart=Number.isFinite(end)&&modelList.some(m=>m.series);
    empty.hidden=!!modelList.length;
    list.hidden=tip.hidden=!empty.hidden;
    chart.hidden=!haveChart;
    headings[2].textContent=net()?'扣缓存':'Token';
    tip.textContent='按请求次数排序。点模型行可单独查看趋势，再点一次或按 Esc 恢复。'+
      (info.days===0?'图表展示近 30 天，列表汇总全部时间。':'');
    bars.replaceChildren();axis.replaceChildren();cols=[];days=[];
    if(haveChart){
      for(let i=0;i<n;i++){
        const date=new Date(end-(n-1-i)*86400000).toISOString().slice(0,10);
        const values=modelList.map(m=>{
          const [tokens,cached]=m.series?.[date]||[0,0];
          return metric({tokens,cached});
        });
        days.push({date,values,sum:values.reduce((a,b)=>a+b,0)});
      }
      limit=Math.max(1,...days.map(d=>d.sum))*1.09;
      for(const [i,d] of days.entries()){
        const col=el('div','mpCol',bars);
        cols.push(col);
        col.title=d.date+' · '+num(d.sum)+' tokens';
        for(const [k,v] of d.values.entries()){
          if(v<=0)continue;
          const seg=attr(el('i','',col),{'data-model':k});
          seg.style.height=v/limit*100+'%';seg.style.background=colour(modelList[k].model);
          seg.title=d.date+'  '+humanModel(modelList[k].model)+'  '+num(v)+' tokens';
        }
        if(!i||i===n-1||i===Math.floor(n/2))el('span','',axis,d.date.slice(5).replace('-','/'));
      }
      selected=days.findIndex(d=>d.date===old);
      if(selected<0)selected=days.length-1;
    }
    rows();
  }
  function clear(){current='';all=false;selected=-1}
  function escape(){if(!current)return false;choose('');return true}
  return {render,clear,escape};
})
