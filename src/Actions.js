// Action sheets share the original sticker cache and the same local-only
// delivery channel. Pack each sheet into aligned cells once, then release it.
(function createActions(frames,catalog,decode,cache){
  'use strict';
  const key=(id,action)=>catalog[id].key+'-'+action;
  const bySheet=new Map();
  for(const [k,[sheet]] of Object.entries(frames)){
    if(!bySheet.has(sheet))bySheet.set(sheet,[]);
    bySheet.get(sheet).push(k);
  }
  function unpack(image,cell,planted){
    if(!image)return null;
    const [,x,y,w,h,anchor,base,registration]=cell,side=232;
    const surface=new OffscreenCanvas(side,side),c=surface.getContext('2d');
    // Register the head and the planted shoe, not the outside of a waving
    // tail. This avoids a lateral wobble when the silhouette changes width.
    // Landing crouches and wind-blown hair have different heights. Keep a
    // constant pixel scale so a crouch shortens the body instead of enlarging it.
    const scale=Math.min(side/(registration|| (planted?Math.max(h,base+3):h)),side/(2*Math.max(anchor,w-anchor)));
    c.imageSmoothingQuality='high';
    c.drawImage(image,x,y,w,h,side*.5-anchor*scale,side-(planted?base:h)*scale,w*scale,h*scale);
    return surface.transferToImageBitmap();
  }
  function prime(k){
    if(cache.has(k)||!Object.hasOwn(frames,k))return;
    const sheet=frames[k][0],members=bySheet.get(sheet);
    const loaded=decode(sheet,false).then(image=>{
      const batch=new Map();
      try{
        for(const name of members)batch.set(name,unpack(image,frames[name],/-(step|idle|rest|office)\d+$/.test(name)));
      }finally{image?.close()}
      return batch;
    });
    for(const name of members)cache.set(name,loaded.then(all=>all.get(name)).catch(()=>null));
  }
  // Individual exposures in ms. A held expression, two strokes and a
  // swallow need different timing. Never run a bite or page turn in reverse.
  function clip(sheet,beats){
    let until=0;
    return beats.map(([i,ms,detail])=>({frame:sheet+i,until:until+=ms,detail}));
  }
  const pastimes=[
    {
      stretch:clip('idle',[[0,360],[1,460],[2,195],[3,790],[2,265],[1,320],[0,305]]),
      starlight:clip('idle',[[4,330],[5,350],[6,440],[7,960,'shine'],[6,280],[5,225],[4,330]]),
      flutter:clip('rest',[[0,260],[1,170],[2,140],[3,245],[2,155],[3,260],[2,170],[1,180],[0,260]]),
      nod:clip('rest',[[4,330],[5,540],[6,490],[7,950,'drop'],[6,155],[5,130],[4,440]])
    },
    {
      groom:clip('idle',[[0,275],[1,230],[2,205],[3,290],[2,235],[3,305],[2,240],[1,180],[0,330]]),
      paint:clip('idle',[[4,520],[5,245],[6,170],[7,670,'paint'],[6,200],[5,240],[4,365]]),
      curious:clip('rest',[[0,385],[1,130],[2,350],[3,780],[2,280],[1,125],[0,260]]),
      peekaboo:clip('rest',[[4,240],[5,190],[6,575],[7,490],[6,330],[7,460],[5,225],[4,260]])
    },
    {
      read:clip('idle',[[0,710],[1,335],[2,210],[3,845],[0,660]]),
      tea:clip('idle',[[4,300],[5,300],[6,620,'steam'],[7,715],[5,485],[4,355]]),
      hairpin:clip('rest',[[0,340],[1,285],[2,265],[3,660],[2,270],[1,205],[0,310]]),
      cherish:clip('rest',[[4,320],[5,355],[6,370],[7,950],[6,290],[5,265],[4,365]]),
      // A self-contained sight gag. The question and stamp are fixed cues.
      office:clip('office',[[0,330],[1,310],[2,210],[3,150],[2,170],[3,160],[2,280],
        [4,1140,'question'],[5,520,'angry'],[6,240,'slam'],[7,1120,'stamp'],[1,200],[0,270]])
    },
    {
      snack:clip('idle',[[0,425],[1,315],[2,185],[3,780],[0,325],[1,220],[2,145],[3,795]]),
      bubbles:clip('idle',[[4,355],[5,415],[6,415],[7,805],[5,460,'bubble'],[4,335,'bubble']]),
      wag:clip('rest',[[0,270],[1,175],[2,240],[3,340],[2,210],[3,350],[2,230],[1,140],[0,295]]),
      cheeks:clip('rest',[[4,335],[5,255],[6,435],[7,635],[6,235],[5,235],[4,350]])
    }
  ];
  const shoulder=[[.093,.562],[.142,.587],[.096,.57],[.143,.564]];
  function attach(d,active){
    if(d.pin)return;
    const h=d.lead,[dx,dy]=shoulder[h.id];
    d.pin={x:dx*d.sign,y:dy,start:performance.now()};
    h.btn.style.setProperty('--pin-x',(50+100*d.pin.x)+'%');
    h.btn.style.setProperty('--pin-y',(100-100*dy)+'%');
    h.btn.setAttribute('data-pin','');
    if(active){
      h.grabLook=key(h.id,'lift');
      prime(h.grabLook);
      prime(key(h.id,'air0'));prime(key(h.id,'land0'));
    }
  }
  // Make the gesture follow the simulated flight time. From a tiny lift,
  // proceed straight to the bracing frame. During a lob wait for the apex.
  function inAir(time,duration,vy){
    const left=duration-time;
    if(left<=Math.min(.082,duration*.3))return 'land0';
    if(time<Math.min(.084,duration*.21))return 'air0';
    if(vy>0||time<duration*.36)return 'air1';
    if(left<=Math.max(.155,duration*.31))return 'air3';
    return 'air2';
  }
  function onGround(t,contact){
    const {plant,heavy,final}=contact;
    if(t<0)return 'land0';
    if(t<plant*.37)return 'land1';
    if(heavy&&t<plant+.032)return 'land2';
    if(t<plant+.066)return 'land1';
    if(t<final-.025)return 'land0';
    if(t<final+.075&&final>plant+.14)return 'land1';
    return 'land3';
  }
  // Durations in ms after the feet (or bottom) touch the rim. Timelines use
  // elapsed time, so a missed paint or a busy client never prolongs a pose.
  const stage=(until,index,pose)=>({until,frame:typeof index==='number'?'recover'+index:index,pose});
  const dragon=[
    stage(165,'sitdown','stumble'),stage(415,0,'poise'),stage(640,1,'rise'),
    stage(815,2,'rise'),stage(1090,3,'smooth'),stage(1240,4,'smooth'),
    stage(1420,5,'patSkirt'),stage(1580,4,'smooth'),stage(1720,5,'patSkirt'),
    stage(1980,6,'brush'),stage(2510,7,'grace')
  ];
  const lady=[
    stage(165,'sitdown','stumble'),stage(535,0,'teary'),stage(725,1,'teary'),
    stage(1030,2,'wipe'),stage(1340,3,'resolve'),stage(1540,4,'rise'),
    stage(1730,5,'rise'),stage(2010,6,'proud'),stage(2670,7,'brave')
  ];
  const whale=[
    stage(145,0,'steady'),stage(340,1,'peekSide'),stage(635,2,'peekSide'),
    stage(1010,3,'unfazed'),stage(1260,4,'snack'),stage(1460,5,'snack'),
    stage(1640,6,'snack'),stage(2170,7,'chew')
  ];
  // Let Gemini reach out twice with a quieter pause between sobs. Her own
  // recovery always has a deadline, even when the help prompt is disabled.
  const waitForHelp=10000;
  const kitten=[
    stage(145,'sitdown','stumble'),stage(390,0,'pout'),stage(570,1,'flop'),
    stage(855,2,'sob'),stage(1090,3,'sob'),stage(1350,2,'sob'),stage(1590,3,'sob'),
    stage(1820,2,'sob'),stage(2030,1,'flop'),stage(3170,4,'reach'),
    stage(3550,1,'flop'),stage(3870,2,'sob'),stage(4080,3,'sob'),stage(4370,2,'sob'),
    stage(4580,3,'sob'),stage(4890,2,'sob'),stage(5530,1,'flop'),stage(5850,2,'sob'),
    stage(6150,3,'sob'),stage(6410,2,'sob'),stage(6780,1,'flop'),stage(8160,4,'reach'),
    stage(8650,1,'flop'),stage(8960,2,'sob'),stage(9210,3,'sob'),stage(9520,2,'sob'),
    stage(waitForHelp,1,'flop')
  ];
  const helpUp=[stage(175,4,'helped'),stage(395,5,'wipe'),stage(590,6,'rise'),stage(1420,7,'thanks')];
  const onMyOwn=[stage(470,5,'wipe'),stage(820,6,'rise'),stage(1550,7,'reassured')];
  const simple=[stage(350,'sitdown','stumble'),stage(620,'rise','rise'),stage(970,'land3','rise')];
  function recovery(id,t,assistAt=null,fixed=false){
    if(t<0)return stage(0,'air2','stumble');
    const find=(track,offset=0)=>{
      const s=track.find(s=>s.until>t-offset);
      return s&&offset?{...s,until:s.until+offset}:s;
    };
    if(fixed)return id===3?stageIfSteady(t):find(simple);
    if(id===0)return find(dragon);
    if(id===2)return find(lady);
    if(id===3)return find(whale);
    if(assistAt!=null&&assistAt<waitForHelp&&t>=assistAt)return find(helpUp,assistAt);
    return t<waitForHelp?find(kitten):find(onMyOwn,waitForHelp);
  }
  function stageIfSteady(t){return t<540?stage(540,0,'steady'):undefined}
  // The give and receive tracks have their own beats. Both share the moment
  // the little present leaves one palm and meets the other.
  function exchange(ms,waveOnly=false){
    if(waveOnly){
      if(ms>=2550)return null;
      const sender=ms<320?0:ms<600?1:ms<1150?3:ms<1370?1:ms<1870?3:0;
      const receiver=ms<630?0:ms<1040?4:ms<1630?3:ms<2050?7:0;
      return {sender:'social'+sender,receiver:'social'+receiver,size:0};
    }
    if(ms>=3040)return null;
    const sender=ms<270?0:ms<640?1:ms<1560?2:ms<1840?3:ms<2000?2:ms<2640?3:0;
    const receiver=ms<435?0:ms<1160?4:ms<1710?5:ms<2210?6:ms<2770?7:0;
    const blend=t=>Math.min(1,Math.max(0,t));
    const t=blend((ms-820)/790);
    const size=blend((ms-535)/190)*blend((1920-ms)/230);
    return {sender:'social'+sender,receiver:'social'+receiver,t,size};
  }
  function gift(canvas,id){
    const c=canvas.getContext('2d');
    c.setTransform(canvas.width/48,0,0,canvas.height/48,0,0);
    c.clearRect(0,0,48,48);c.lineJoin=c.lineCap='round';
    function path(data,fill,edge,width=2.4){
      const shape=new Path2D(data);
      c.fillStyle=fill;c.fill(shape);
      if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke(shape)}
    }
    function dot(x,y,r,fill){
      c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
    }
    if(id===0){
      path('M24 3 Q26 3 30 15 L43 19 Q46 20 35 29 L36 41 Q36 44 24 37 Q12 44 12 41 L13 29 Q2 20 5 19 L18 15 Q22 3 24 3','#ffdf76','#bb7824');
      path('M24 8 L26 17 L20 19Z','#fff8d9');dot(16,22,2.1,'#fff');
    }else if(id===1){
      path('M24 42 C-13 20 9 -6 24 12 C39 -6 61 20 24 42Z','#ff91b6','#bc487f');
      path('M9 20 Q10 11 17 13 Q13 15 13 20Z','#fff');dot(14,25,1.8,'#ffdeee');
    }else if(id===2){
      for(let i=0;i<6;i++){
        c.save();c.translate(24,24);c.rotate(i*Math.PI/3);
        path('M0 0 C-25 -25 25 -25 0 0','#ffe4c1','#c67340',2);c.restore();
      }
      dot(24,24,9,'#cb6327');dot(24,24,7,'#ffc251');dot(21,21,2.6,'#fff8bb');
    }else{
      path('M5 30 L15 11 Q24 0 33 11 L43 30 Q48 42 35 42 H13 Q0 42 5 30Z','#fffefa','#496080');
      path('M16 42 V30 Q24 28 32 30 V42Z','#334960');dot(16,23,2.1,'#314567');dot(32,23,2.1,'#314567');
      path('M21 24 Q24 28 27 24','#496080','#496080',1.6);
    }
  }
  return {key,prime,pastimes,attach,inAir,onGround,recovery,waitForHelp,exchange,gift};
})
