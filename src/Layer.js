// Geometry adapter for a self-contained WebView2. The layer owns its empty
// document. No access to the desktop page, clipboard, draft or user account.
(function createLayer(placement,channel){
  'use strict';
  channel=channel||window.chrome.webview;
  const frame=document.createElement('div'),rim=document.createElement('div');
  frame.setAttribute('data-codex-composer-root','');
  frame.style.cssText='position:fixed;height:1px;pointer-events:none;overflow:visible;isolation:isolate';
  rim.setAttribute('data-composer-surface-variant','local');
  rim.style.cssText='display:block;position:relative;width:100%;height:1px;pointer-events:none';
  frame.append(rim);document.body.append(frame);
  let current=placement,previous='',last='',chip=null;
  function set(box){
    if(!box)return;
    current=box;
    frame.dataset.composerPlacement=box.page||'unknown';
    document.documentElement.classList.toggle('dark',!!box.dark);
  }
  set(placement);
  function fit(prefs){
    const b=current;
    if(!b)return null;
    const z=b.zoom||1,w=b.w/z,x=(b.x-b.left)/z,floor=(b.floor-b.top)/z;
    const inline=prefs.dock==='auto'&&b.gap/z>=104;
    // The native chip is a small island above the composer, not a full-width row.
    chip=b.chipWidth>0?{x:b.chipX/z,w:b.chipWidth/z,y:b.chipTop/z,h:b.chipHeight/z}:null;
    const onTop=(prefs.dock==='top'&&innerWidth>=340)||(!inline&&!!chip);
    const kind=onTop?'top':inline?'inline':'line';
    const width=Math.floor(Math.min(inline?b.gap/z:w-10,innerWidth-10,prefs.compact?100:510));
    if(width<86||w<135)return null;
    const center=inline?(b.center-b.left)/z:x+w/2;
    const y=inline?(b.row-b.top)/z-13:onTop?4:floor-30;
    const base=kind==='line'?floor-33:floor;
    const stamp=[base,x,w].join('/');
    if(stamp!==previous){
      previous=stamp;
      frame.style.left=x+'px';frame.style.top=base+'px';frame.style.width=w+'px';
    }
    const left=Math.min(innerWidth-width-2,Math.max(2,Math.round(center-width/2)));
    const top=Math.max(1,Math.min(innerHeight-27,y));
    const key=[kind,left,top,width,base].join('/');
    if(key!==last){
      last=key;
      channel.postMessage({layout:{x:left,y:top,width,height:26,base,kind}});
    }
    return {x:left,y:top,width,kind};
  }
  function clip(){
    if(!chip)return '';
    const x=chip.x-1,y=chip.y-1,w=chip.w+2,h=chip.h+2,r=h/2;
    // Mask only the rounded native text while a companion strolls behind it.
    return 'path(evenodd, "M-8192 -8192H8192V8192H-8192Z M'+(x+r)+' '+y+'h'+(w-2*r)+
      'a'+r+' '+r+' 0 0 1 0 '+h+'h'+(2*r-w)+'a'+r+' '+r+' 0 0 1 0 '+(-h)+'Z")';
  }
  function bind(tick,pictures,schedule,signal,mode){
    channel.addEventListener('message',e=>{
      const m=e.data;
      if(m.images){pictures(m.images);return}
      if(m.scene){set(m.scene);mode?.(!!m.scene.attached,!!m.scene.fallback);schedule()}
      if(m.typed)rim.dispatchEvent(new Event('input',{bubbles:true}));
      const s=tick(m.usage||null,m.command,m.saved,m.overview,m.journal);
      if(m.inspect&&s?.companions){
        const c=s.companions;
        channel.postMessage({report:{count:c.count,loaded:c.members.filter(h=>h.ready).length,
          pets:c.enabled,frequency:c.frequency,carry:c.carrying,falling:c.falling}});
      }
    },{signal});
  }
  return {fit,rim,bind,clip,request:key=>channel.postMessage({picture:key}),report:state=>channel.postMessage({state})};
})
