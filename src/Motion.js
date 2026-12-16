// Distance is in CSS pixels, time in seconds, positive y points up.
// Evaluate contacts analytically so frame skips never turn into tunnelling.
(function createMotion(){
  'use strict';
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const smooth=t=>t*t*(3-2*t);
  // Cruise between a short acceleration and deceleration. Velocity is
  // continuous at both joins and exactly zero at the turnaround.
  function pace(t,q=.16){
    t=clamp(t,0,1);
    return t<q?t*t/(2*q*(1-q)):t>1-q?1-(1-t)**2/(2*q*(1-q)):(t-q*.5)/(1-q);
  }
  // Exact solution of a damped angular spring. Mouse speed shifts its rest
  // angle. A sudden stop leaves the body swinging under the same fingertips.
  function swing(angle,velocity,goal,dt){
    const b=5,w=10.6,x=angle-goal,k=(velocity+b*x)/w;
    const d=Math.exp(-b*dt),c=Math.cos(w*dt),s=Math.sin(w*dt);
    return {angle:goal+d*(x*c+k*s),velocity:d*(velocity*c-(w*x+b*k)*s)};
  }
  function track(buffer,x,y,t){
    const prev=buffer[buffer.length-1];
    if(prev&&t<=prev.t){prev.x=x;prev.y=y;return}
    // A quick flick can get coalesced down to a single sample just after
    // holding still. Exclude the long pause from the release velocity.
    if(prev&&t-prev.t>95){
      buffer.length=0;
      buffer.push({x:prev.x,y:prev.y,t:t-48});
    }
    buffer.push({x,y,t});
    while(buffer.length>2&&buffer[1].t<t-95)buffer.shift();
    if(buffer.length>22)buffer.shift();
  }
  function velocity(buffer,now){
    const last=buffer[buffer.length-1];
    if(!last||now-last.t>100||buffer.length<2)return {x:0,y:0};
    const damp=clamp(1-(now-last.t-22)/78,0,1);
    // A short history ignores individual touchpad spikes without carrying
    // momentum through a deliberate pause before release.
    const first=buffer.find(s=>last.t-s.t<=95);
    const scale=1000*damp/Math.max(25,last.t-first.t);
    return {x:clamp((last.x-first.x)*scale,-1850,1850),y:clamp((last.y-first.y)*scale,-1550,1450)};
  }
  const gravityFor=unit=>clamp(2480*Math.sqrt(unit/70),2050,2880);
  // A free throw has no prescribed horizontal destination. The presence of
  // a pet below the path cannot alter its speed or choose a landing spot.
  function cast(from,v,field,unit=70,resume=false){
    const x0=clamp(from.x,field.left,field.right),y0=Math.max(0,from.y);
    const a=gravityFor(unit),roof=Math.max(y0,field.top);
    const vx=resume?v.x:Math.sign(v.x)*Math.max(0,Math.abs(v.x)-145)*.76;
    // A low side flick needs just enough lift to leave the rim. A stationary
    // release has no horizontal drift and a downward gesture stays downward.
    let vy=resume?v.y:clamp(v.y*.56,-850,825);
    if(!resume&&v.y>-90)vy=Math.max(vy,Math.abs(vx)*.32);
    if(!resume&&y0<12)vy=Math.max(vy,.5*a*.105-y0/.105);
    vy=Math.min(vy,Math.sqrt(Math.max(0,2*a*(roof-y0))));
    const crossing=y=>{
      const square=vy*vy+2*a*(y0-y);
      if(square<0 || (y>y0&&vy<=0))return Infinity;
      return (vy+Math.sqrt(square))/a;
    };
    const time=crossing(0);
    const segments=[{t:0,x:x0,v:vx}];
    if(field.right-field.left>1)for(let i=0;i<16;i++){
      const s=segments.at(-1);
      if(Math.abs(s.v)<1)break;
      const wall=s.v<0?field.left:field.right,t=s.t+(wall-s.x)/s.v;
      if(t>time)break;
      segments.push({t,x:wall,v:-s.v*.68});
    }
    function at(t){
      t=clamp(t,0,time);
      let n=segments.length-1;
      while(n&&segments[n].t>t)n--;
      const s=segments[n];
      return {x:clamp(s.x+s.v*(t-s.t),field.left,field.right),y:Math.max(0,y0+vy*t-.5*a*t*t),
              vx:s.v,vy:vy-a*t,phase:time?clamp(t/time,0,1):1,contact:0,done:false};
    }
    // Use the descending root at the exact crossing time. Even a whole frame
    // skipped at a high speed cannot tunnel through a head or snap backwards.
    function meet(surfaces,after=-1){
      let t=time,target=null;
      for(const h of surfaces){
        const hit=crossing(h.y);
        if(!Number.isFinite(hit)||hit<=after||hit>t||hit<0)continue;
        const p=at(hit);
        if(p.vy>=-.001||Math.abs(p.x-h.x)>h.radius)continue;
        t=hit;target=h.target;
      }
      return {...at(t),time:t,target};
    }
    // Test the near side of a body at the exact crossing, independently on
    // each side of a wall bounce. A jacket brushing over a head is a miss.
    // An arc starting inside another pet cannot invent an earlier contact.
    function sideHit(bodies,after=-1,until=time){
      let first=null;
      for(const [i,s] of segments.entries()){
        const end=Math.min(until,segments[i+1]?.t??time);
        if(end<=after||s.t>end||Math.abs(s.v)<Math.max(270,unit*4.1))continue;
        const dir=Math.sign(s.v);
        for(const body of bodies){
          const x=body.x-dir*unit*.65;
          const t=s.t+(x-s.x)/s.v;
          if(t<s.t||t<=after||t>end||first&&t>=first.time)continue;
          const p=at(t);
          if(p.y>unit*.54||Math.abs(p.vy)>Math.abs(s.v)*1.25)continue;
          first={...p,vx:s.v,time:t,target:body,dir};
        }
        if(first)break;
      }
      return first;
    }
    return {time,at,meet,sideHit,vx,vy,walls:segments.slice(1)};
  }
  function gaps(lo,hi,centres,gap){
    let slots=[[lo,hi]];
    for(const centre of centres){
      const min=centre-gap,max=centre+gap;
      slots=slots.flatMap(([a,b])=>b<=min||a>=max?[[a,b]]:
        [[a,Math.min(min,b)],[Math.max(a,max),b]].filter(([l,r])=>r>=l));
    }
    return slots;
  }
  function openSpot(x,rim,direction=0){
    const {lo,hi,centres,gap}=rim;
    const slots=gaps(lo,hi,centres,gap);
    const score=p=>Math.abs(p-x)+(direction*(p-x)<0?Math.min(gap*.26,Math.abs(p-x)*.28):0);
    let best=clamp(x,lo,hi),cost=Infinity;
    for(const [l,r] of slots){
      const p=clamp(x,l,r),d=score(p);
      if(d<cost){best=p;cost=d}
    }
    // Tight windows use the normal composer layout to distribute the deficit.
    return best;
  }
  // The conversation may be much wider than the input rim. A return from a
  // side wall is still a flight, never a second landing in empty space.
  function toss(from,v,field,unit,rim,resume=false){
    const raw=cast(from,v,field,unit,resume);
    const last=raw.at(raw.time);
    if(last.x>=rim.lo&&last.x<=rim.hi)return raw;
    const side=last.x<rim.lo?-1:1;
    const wall=raw.walls.at(-1);
    const heldOutside=side*(from.x-(side<0?rim.lo:rim.hi))>=0;
    const turn=wall&&side*(wall.x-last.x)>=0?wall.t:
      heldOutside&&side*raw.vx<=0?0:raw.time;
    const start=raw.at(turn),a=gravityFor(unit);
    const offset=Math.min(unit*.79,Math.abs(raw.vx)*.066);
    const aim=openSpot(side<0?rim.lo+offset:rim.hi-offset,rim,-side);
    const delta=aim-start.x;
    const floor=turn>=raw.time-1e-6;
    let up=floor?Math.max(248,Math.abs(start.vy)*.29):start.vy;
    const minimum=Math.min(.93,.18+Math.abs(delta)/1330);
    up=clamp(Math.max(up,.5*a*minimum-start.y/minimum),-1400,Math.sqrt(2*a*Math.max(0,field.top-start.y)));
    const duration=Math.max(.005,(up+Math.sqrt(Math.max(0,up*up+2*a*start.y)))/a);
    const arc=cast(start,{x:delta/duration,y:up},field,unit,true);
    const time=turn+arc.time;
    function at(t){
      const p=t<turn?raw.at(t):arc.at(t-turn);
      p.phase=time?clamp(t/time,0,1):1;
      p.returning=t>=turn;
      return p;
    }
    function meet(platforms,after=-1){
      if(after<turn){
        const direct=raw.meet(platforms,after);
        if(direct.target!=null&&direct.time<turn)return direct;
      }
      const p=arc.meet(platforms,after-turn);
      return {...p,time:p.time+turn,returning:true};
    }
    function sideHit(bodies,after=-1,until=time){
      if(after<turn){
        const arrival=raw.sideHit(bodies,after,Math.min(until,turn));
        if(arrival&&arrival.time<turn)return arrival;
      }
      if(until<turn)return null;
      const p=arc.sideHit(bodies,after-turn,until-turn);
      return p?{...p,time:p.time+turn,returning:true}:null;
    }
    return {at,meet,sideHit,time,turn,vx:raw.vx,vy:raw.vy,walls:raw.walls};
  }
  // Rebound begins at the real contact point. Centering on a supporter or
  // returning to an open spot on the rim happens only after that contact.
  function rebound(from,to,hit,mode,ceiling,unit=70){
    const x=from.x,y=from.y,dx=to.x-x,dy=to.y-y,a=gravityFor(unit);
    const lively=mode==='bouncy',impact=Math.abs(hit.vy);
    const heights=[],contacts=[0],plant=clamp(.04+impact/14000,.062,.137);
    let h=Math.min(unit*(lively?1.26:.64),impact*impact/(2*a)*(lively ? .148 : .058),
                   Math.max(0,ceiling-Math.max(y,to.y)));
    if(Math.abs(dx)>unit*.36)h=Math.min(Math.max(0,ceiling-Math.max(y,to.y)),Math.max(h,Math.min(unit*.76,Math.abs(dx)*.37)));
    for(let i=0;i<(lively?3:2)&&h>1.05;i++){
      heights.push(h);
      contacts.push(contacts.at(-1)+(i===0?plant:0)+2*Math.sqrt(2*h/a));
      h*=lively ? .16 : .085;
    }
    const shifting=Math.abs(dx)>unit*.36&&contacts.length>1;
    const settle=shifting?contacts[1]-plant:Math.abs(dx)+Math.abs(dy)<.5?0:clamp(.128+Math.abs(dx)/1040,.14,.62);
    const slope=clamp(hit.vx*settle*.4*Math.sign(dx),0,Math.abs(dx)*2.45)*Math.sign(dx);
    const end=Math.max(contacts.at(-1),settle);
    function at(t){
      if(t>=end)return {x:to.x,y:to.y,phase:1,contact:contacts.length,done:true};
      t=Math.max(0,t);
      let n=0;
      while(n<heights.length&&t>=contacts[n+1])n++;
      const start=n?contacts[n]:plant;
      const u=n<heights.length?Math.max(0,(t-start)/(contacts[n+1]-start)):0;
      const r=settle?clamp((shifting?t-plant:t)/settle,0,1):1,k=smooth(r);
      return {x:x+dx*k+slope*r*(1-r)*(1-r),y:y+dy*k+4*u*(1-u)*(heights[n]||0),phase:1,contact:n+1,done:false};
    }
    return {time:0,end,at,heights,contacts,impact,plant};
  }
  function plan(from,to,v,mode,ceiling,unit=70){
    // The caller writes each sample back to its live widget. Freeze the launch
    // and landing coordinates before creating the trajectory closure.
    from={x:from.x,y:from.y};to={x:to.x,y:to.y};
    const drift=to.x-from.x,drop=from.y-to.y;
    const lively=mode==='bouncy',a=gravityFor(unit);
    const wall=Number.isFinite(ceiling)?Math.max(from.y,to.y,ceiling):Math.max(from.y,to.y)+1000;
    const upCap=Math.sqrt(2*a*Math.max(0,wall-from.y));
    let launch=clamp(v.y*.46,-780,Math.min(710,upCap));
    // A nearby drop onto a taller stack or a long return from the edge needs
    // a short loft. Respect the top of the conversation even on small screens.
    const arc=drop<0?Math.min(unit*.34,Math.max(0,wall-to.y)):0;
    if(drop<0)launch=Math.max(launch,Math.sqrt(2*a*(-drop+arc)));
    const minimum=Math.max(.105,Math.min(.51,Math.abs(drift)/1160));
    const natural=(launch+Math.sqrt(Math.max(0,launch*launch+2*a*drop)))/a;
    const time=Math.max(minimum,natural);
    let gravity=a;
    if(time>natural+1e-6){
      launch=-drop/time+.5*a*time;
      if(launch>upCap){
        // At the upper boundary a long horizontal return has less air time.
        // Solve the limited-apex parabola directly instead of clipping frames.
        const rise=Math.sqrt(Math.max(0,wall-from.y)),fall=Math.sqrt(Math.max(0,wall-to.y));
        gravity=2*Math.pow((rise+fall)/time,2);
        launch=rise*Math.sqrt(2*gravity);
      }
    }
    const horizontal=clamp(v.x*time*.37*Math.sign(drift),0,Math.abs(drift)*1.6)*Math.sign(drift);
    const impact=Math.abs(launch-gravity*time),heights=[],contacts=[time];
    let end=time;
    let height=Math.min(Math.max(0,wall-to.y),unit*(lively?1.26:.64),Math.max(0,impact*impact/(2*a))*(lively ? .148 : .058));
    for(let i=0;i<(lively?3:2)&&height>1.05;i++){
      heights.push(height);
      end+=2*Math.sqrt(2*height/a);contacts.push(end);
      height*=lively ? .16 : .085;
    }
    function at(s){
      s=Math.max(0,s);
      if(s>=end)return {x:to.x,y:to.y,phase:1,contact:contacts.length,done:true};
      if(s<time){
        const phase=s/time;
        return {x:from.x+drift*smooth(phase)+horizontal*phase*(1-phase)*(1-phase),
          y:from.y+launch*s-.5*gravity*s*s,phase,contact:0,done:false};
      }
      let i=0;
      while(i+1<heights.length&&s>=contacts[i+1])i++;
      const u=(s-contacts[i])/(contacts[i+1]-contacts[i]);
      return {x:to.x,y:to.y+4*u*(1-u)*heights[i],phase:1,contact:i+1,done:false};
    }
    return {at,time,end,impact,heights,contacts};
  }
  // Fold a carried tower sideways when it reaches the top of the chat.
  // The held member continues to follow the pointer all the way to the edge.
  function carry(x,y,n,limits,stride,dir,turn=1){
    const {left,right,top}=limits;
    if(n===1)return [{x,y}];
    const span=(n-1)*stride,headroom=Math.min(span,Math.max(0,top-y));
    const leftRoom=x-left,rightRoom=right-x;
    const reach=Math.sqrt(Math.max(0,span*span-headroom*headroom));
    let side=dir||(rightRoom>=leftRoom?1:-1);
    if((side===1?rightRoom:leftRoom)<reach&&side*(leftRoom-rightRoom)>0)side=-side;
    // Swing under the hand when crossing the ceiling from one corner to
    // the other. Clamping each passenger separately would merge them.
    const angle=Math.acos(headroom/span);
    const turnAngle=angle+(1-smooth(clamp(turn,0,1)))*(2*Math.PI-2*angle);
    let dx=side*span*Math.sin(turnAngle),dy=span*Math.cos(turnAngle);
    const room=dx>0?rightRoom:leftRoom;
    if(Math.abs(dx)>room+.001){
      dx=Math.sign(dx)*room;
      const h=Math.sqrt(Math.max(0,span*span-room*room));
      dy=dy>=0&&h<=headroom?h:-Math.min(h,y);
    }
    if(dy < -y)dy=-y;
    return Array.from({length:n},(_,i)=>{
      const t=i/(n-1);
      return {x:clamp(x+dx*t,left,right),y:clamp(y+dy*t,0,top)};
    });
  }
  // Only a stop needs an open spot. Passing behind someone has no effect
  // on speed, step timing or height, even when several friends are stacked.
  function outing(geo,group,options){
    const {lo,hi,size,distance}=geo,home=group.home;
    const others=geo.groups.filter(g=>g!==group);
    const span=hi-lo;
    const stops=gaps(lo,hi,others.map(o=>o.home),distance);
    const ends=stops.flat().filter(x=>x>=lo&&x<=hi);
    const a=ends.length?Math.min(home,...ends):home,b=ends.length?Math.max(home,...ends):home;
    let side=options.side||(home-a>b-home?-1:1);
    if(!options.side&&options.alternate&&Math.min(home-a,b-home)>.31*span)side=-side;
    let aim=side<0?a:b;
    // Change the turnaround location a little without parking on a neighbour.
    const slot=stops.find(([l,r])=>l<=aim&&r>=aim);
    if(slot)aim-=side*Math.min((slot[1]-slot[0])*.72,Math.abs(aim-home)*.19)*(options.inset||0);
    if(!options.enabled||Math.abs(aim-home)<size*.38)aim=home;
    const length=Math.abs(aim-home),dx=aim-home;
    // Speed is measured in body lengths per second. A fixed pixel minimum
    // made the mini figures take much faster steps than the full-size cast.
    // Visits are scheduled separately. Each friend always walks at her own pace.
    const speed=size*[.95,1.065,.99,.90][group.id];
    const cruise=length/speed;
    const ramp=Math.min(.58,cruise*.3);
    const leg=length?Math.max(.62,cruise+ramp):.52;
    // One complete, two-step cycle. Finish the last half-stride smoothly
    // with the feet together before turning or sitting at the far end.
    const stride=.90*size;
    const cycles=length?Math.max(.5,Math.round(2*length/stride)*.5):0;
    const cycleLength=cycles?length/cycles:stride;
    function sample(t){
      if(!length||t>=1)return {x:dx,y:0,kind:'rest'};
      const x=dx*pace(t,ramp/leg);
      const behind=others.some(o=>Math.abs(o.home-home-x)<size);
      return {x,y:0,kind:behind?'pass':'walk'};
    }
    return {dx,side,leg,cycleLength,sample};
  }
  return {plan,track,velocity,carry,smooth,swing,cast,rebound,pace,outing,toss,openSpot};
})
