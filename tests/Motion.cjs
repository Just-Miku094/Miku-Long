// Deterministic checks for trajectory and contact timing without a display.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict')
const api=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/Motion.js'),'utf8'))()
const close=(a,b,tol=1e-6)=>Math.abs(a-b)<tol
let paths=0
let seed=1060438
const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
for(const mode of ['natural','bouncy']){
 for(const height of [48,100,240,640,860,1200,2600]){
  for(let i=0;i<95;i++){
   const start={x:rand()*1300,y:rand()*height},goal={x:220+rand()*750,y:rand()*Math.min(height,264)}
   if(i%5===0)start.y=height
   if(i%8===0)goal.y=0
   const from={...start},to={...goal}
   const arc=api.plan(from,to,{x:(rand()-.5)*3500,y:(rand()-.5)*3300},mode,height,48+rand()*48)
   assert(arc.time>0&&arc.time<=arc.end&&arc.end<3.1)
   for(const hz of [30,60,144]){
    for(let t=0;t<arc.end;t+=1/hz){
      const p=arc.at(t)
      assert(p.x>=Math.min(start.x,goal.x)-.001&&p.x<=Math.max(start.x,goal.x)+.001,'horizontal overshoot')
      assert(p.y>=-.001&&p.y<=height+.001,'vertical overshoot')
      if(t>arc.time)assert(p.y>=goal.y-.001,'no penetration')
      // Like the renderer, mutate both positions to verify the snapshot boundary.
      from.x=p.x;from.y=p.y;to.y+=.0001
    }
    for(const t of arc.contacts){
      const p=arc.at(t);assert(close(p.y,goal.y)&&close(p.x,goal.x),'contact')
      assert(close(p.y,arc.at(t-1e-7).y,.001)&&close(p.y,arc.at(t+1e-7).y,.001),'contact continuous')
    }
    assert(close(arc.at(0).x,start.x)&&close(arc.at(0).y,start.y),'never teleport on first frame')
    const rest=arc.at(4);assert(close(rest.x,goal.x)&&close(rest.y,goal.y)&&rest.done)
   }
   assert(arc.heights.every((h,i)=>i===0||h<arc.heights[i-1]))
   paths++
  }
 }
}
const rest={x:0,y:0},a=api.plan({x:0,y:500},rest,rest,'natural',600)
const b=api.plan({x:0,y:500},rest,rest,'bouncy',600)
assert(a.time>.55&&a.time<.76&&a.heights.length===2&&b.heights[0]>a.heights[0]*1.5)
assert(close(500-a.at(a.time*.5).y,125),'gravity increases speed')
assert(a.time>api.plan({x:0,y:90},rest,rest,'natural',600).time,'higher takes longer')
assert(a.time<api.plan({x:0,y:500},rest,{x:0,y:780},'natural',600).time,'upward release gains height')
assert(a.time>api.plan({x:0,y:500},rest,{x:0,y:-750},'natural',600).time,'downward release speeds landing')
let samples=[]
api.track(samples,0,30,0);api.track(samples,60,60,35);api.track(samples,120,125,85)
assert(api.velocity(samples,85).x>900&&api.velocity(samples,85).y>950)
assert(api.velocity(samples,210).x===0&&api.velocity(samples,210).y===0)
api.track(samples,172,132,580)
assert(api.velocity(samples,582).x>1020&&api.velocity(samples,698).x===0,'flick after a long hold, stop after release')
for(const size of [23,49,70,96])for(let n=1;n<=4;n++)for(const side of [1,-1]){
  const bounds={left:0,right:530,top:680}
  for(let i=0;i<100;i++){
    const x=rand()*530,y=i<25?680:rand()*680,stack=api.carry(x,y,n,bounds,size*.92,side)
    assert(stack.length===n&&close(stack[0].x,x)&&close(stack[0].y,y))
    assert(stack.every(p=>p.x>=0&&p.x<=530&&p.y>=0&&p.y<=680))
    for(let j=1;j<n;j++){
      assert(close(Math.hypot(stack[j].x-stack[j-1].x,stack[j].y-stack[j-1].y),size*.92),'never merge near either wall')
    }
  }
}
for(const side of [-1,1])for(let i=0;i<=120;i++){
  const t=i/120,limits={left:0,right:990,top:630}
  const stack=api.carry(side===1?240:750,620,4,limits,64,side,t)
  assert(stack.every(p=>p.x>=0&&p.x<=990&&p.y<=630&&p.y>=0))
  for(let j=1;j<stack.length;j++)assert(close(Math.hypot(stack[j].x-stack[j-1].x,stack[j].y-stack[j-1].y),64))
  if(i===60)assert(close(stack[0].x,stack[3].x)&&stack[3].y<stack[0].y)
}
// The same throw over an empty pane and over every possible head below
// the departure point has identical positions and velocities until impact.
const pane={left:-2500,right:2500,top:1150}
let casts=0
for(const sign of [-1,1])for(const hz of [30,60,144])for(let i=0;i<120;i++){
 const start={x:20,y:330+rand()*430}
 const flight=api.cast(start,{x:sign*(880+rand()*840),y:rand()*1200-380},pane)
 const floor=flight.meet([]),under=[64,128,192].map(y=>({x:20,y,radius:34,target:'below'}))
 const through=flight.meet(under)
 assert(through.target===null&&close(through.x,floor.x)&&close(through.time,floor.time))
 assert(Math.sign(through.vx)===sign&&Math.abs(through.vx)>500&&through.vy<0)
 const y=64+(i%3)*64
 const time=flight.meet([{x:0,y,radius:5000,target:'test'}]).time
 const point=flight.at(time),q={x:point.x,y,radius:34,target:'receiver'}
 let last=-1
 for(let t=0;t<=flight.time+1/hz;t+=1/hz){
   const hit=flight.meet([q],last)
   assert(close(flight.at(t).vx,flight.vx)&&close(flight.at(t).x,20+flight.vx*Math.min(t,flight.time)),'no slowing before contact')
   if(hit.time<=t){
     assert(hit.target==='receiver'&&close(hit.time,time)&&close(hit.y,y)&&hit.vy<0)
     break
   }
   last=t
 }
 assert(!flight.meet([{...q,x:q.x+34.1}]).target,'a near miss must fly past')
 assert(!flight.meet([q],time+.0001).target,'never catch retroactively')
 const bounce=api.rebound(point,{x:q.x+22,y},point,i%2?'natural':'bouncy',pane.top)
 assert(close(bounce.at(0).x,point.x)&&close(bounce.at(0).y,point.y),'preserve point of contact')
 for(let t=0;t<bounce.end;t+=1/hz)assert(bounce.at(t).y>=y-.001)
 assert(close(bounce.at(3).x,q.x+22)&&close(bounce.at(3).y,y))
 casts++
}
const low=api.cast({x:0,y:10},{x:1770,y:1390},pane)
assert(low.at(.09).y>64&&!low.meet([{x:95,y:64,radius:80,target:'wrong'}]).target,'no catches on ascent')
for(const sign of [-1,1]){
 const thrown=api.cast({x:0,y:940},{x:sign*1750,y:1100},{left:-400,right:400,top:990})
 const boundary=400/Math.abs(thrown.vx)
 assert(close(thrown.at(boundary).x,400*sign)&&thrown.at(boundary+.001).vx*sign<0)
 for(let t=0;t<=thrown.time;t+=.001){
  const p=thrown.at(t);assert(Math.abs(p.x)<=400.001&&p.y<=990.001&&p.y>=-.001)
 }
}
for(const hz of [30,60,144]){
 let s={angle:18,velocity:80},past=false
 for(let i=0;i<2*hz;i++){s=api.swing(s.angle,s.velocity,-8,1/hz);if(s.angle< -10)past=true}
 assert(past&&close(s.angle,-8,.01),'natural settling across refresh rates')
}
assert(close(api.pace(0),0)&&close(api.pace(.5),.5)&&close(api.pace(1),1))
let returns=0,wallHits=0
for(const width of [320,621,1000,1500,2500])for(const height of [110,350,960])for(const sign of [-1,1]){
 const outer={left:-width*.5,right:width*.5,top:height}
 const w=Math.min(width*.35,311)
 const rim={lo:-w,hi:w,centres:[-w,w],gap:73}
 for(let i=0;i<100;i++){
   const start={x:i<10?sign*width*.5:(rand()-.5)*width,y:rand()*height}
   const v={x:i%7===0?0:sign*(100+rand()*1740),y:rand()*2450-1180}
   const arc=api.toss(start,v,outer,70,rim)
   const p=arc.at(0),end=arc.at(arc.time)
   assert(close(p.x,start.x)&&close(p.y,start.y),'no jump on throw at pane edges')
   assert(arc.time<=3&&close(end.y,0)&&end.x>=rim.lo-.01&&end.x<=rim.hi+.01,'returns to the actual input')
   if(arc.turn!=null){
     const a=arc.at(arc.turn-1e-8),b=arc.at(arc.turn)
     assert(Math.hypot(a.x-b.x,a.y-b.y)<.002,'continuous across the edge')
     assert(rim.centres.every(x=>Math.abs(end.x-x)>rim.gap-.01),'returns into empty space')
     returns++
   }
   if(arc.walls.length)wallHits++
   for(let t=0;t<arc.time;t+=.016){
     const s=arc.at(t)
     assert(s.x>=outer.left&&s.x<=outer.right&&s.y>=0&&s.y<=height+.01)
   }
 }
}
for(const right of [false,true]){
 const geo={lo:0,hi:622,size:70,distance:73,groups:[0,177,357,439].map((home,id)=>({id,home:right?622-home:home,stack:[id]}))}
 for(const tower of [false,true]){
   if(tower)geo.groups[1].stack.push(4)
   const path=api.outing(geo,geo.groups[0],{tempo:'calm',enabled:true})
   assert(close(Math.abs(path.dx),622),'full shelf is walkable past three neighbours')
   const alone=api.outing({...geo,groups:geo.groups.slice(0,1)},geo.groups[0],{tempo:'calm',enabled:true})
   assert(close(path.leg,alone.leg),'walking past a pet does not change the pace')
   const dest=path.sample(1)
   assert(close(dest.x,path.dx)&&close(dest.y,0),'walk ends on the floor')
   let before=path.sample(0),behind=0
   for(let i=1;i<=500;i++){
     const p=path.sample(i/500)
     assert(p.y===0&&close(p.x,alone.sample(i/500).x),'walk stays level across the other pets')
     if(p.kind==='pass')behind++
     assert(Math.abs(p.x-before.x)<6,'continuous walking')
     assert(right?p.x<=before.x:p.x>=before.x)
     before=p
   }
   assert(behind>0,'walker passes behind neighbours')
 }
}
// Count real steps per second at cruise. Each strip contains a left
// and right contact, so a complete cycle counts as two steps.
const rates=[]
for(const id of [0,1,2,3])for(const size of [30,49,70,96]){
 const group={id,home:0,stack:[id]}
 const scene={lo:0,hi:9*size,size,distance:size+3,groups:[group]}
 for(const tempo of ['slow','calm','brisk',undefined]){
   // Old saved speeds can no longer override the relaxed walk.
   const path=api.outing(scene,group,{enabled:true,tempo})
   assert(close(path.leg,api.outing(scene,group,{enabled:true}).leg))
   const at=s=>path.sample(s/path.leg).x
   assert(close(at(path.leg),9*size)&&close(at(0),0),'same distance at every speed')
   const speed=at(3)-at(2)
   const rate=2*speed/path.cycleLength
   assert(close(at(4)-at(3),speed),'steady speed')
   assert(at(.1)<speed*.025&&path.dx-at(path.leg-.1)<speed*.025,'start and stop gently')
   assert(close((2*path.dx/path.cycleLength)%1,0),'rest with feet together')
   assert(rate>=1.97&&rate<=2.4,'relaxed cadence for all sizes')
   if(size===70&&tempo===undefined)rates.push(rate.toFixed(2))
 }
}
console.log('Walking steps per second at cruise '+rates)
// A missed frame, a wall reflection and an actor in the distance must
// not move physical contact earlier or make one collision count twice.
let sideChecks=0
for(const sign of [1,-1])for(const size of [35,49,70,96])for(const hz of [5,24,60,120,165]){
 const board={left:-460,right:460,top:590}
 const origin={x:0,y:size*.07}
 const speed=650,touch=.072
 const body={x:sign*(size*.65+speed*touch)},later={x:body.x+13*sign}
 const arc=api.cast(origin,{x:sign*speed,y:187},board,size,true)
 const batch=[later,body]
 let contact=null
 for(let t=0;t<1;t+=1/hz){
   contact=arc.sideHit(batch,t-1/hz,t)
   if(contact)break
   assert(t<touch,'late impact')
 }
 assert(contact&&close(contact.time,touch)&&contact.target===body&&contact.dir===sign)
 assert(!arc.sideHit([body],contact.time),'no duplicate on next frame')
 assert(!arc.sideHit([body],-1,touch-.0001),'no anticipation')
 assert(!api.cast({x:0,y:size},{x:sign*speed,y:90},board,size,true).sideHit([body]),'above a head')
 assert(!api.cast({x:0,y:10},{x:sign*224,y:55},board,size,true).sideHit([{x:sign*size*.71}]),'gentle')
 assert(!api.cast({x:0,y:10},{x:0,y:0},board,size,true).sideHit([body]),'vertical')
 const edge=api.cast({x:sign*450,y:0},{x:sign*924,y:255},board,size,true)
 const rebound=edge.sideHit([{x:sign*(460-size*.65-45)}])
 assert(rebound&&rebound.dir===-sign&&rebound.time>edge.walls[0].t,'wall return responds on actual contact')
 sideChecks++
}
console.log(paths+' return paths, '+casts+' throws, 3200 tower positions, 3000 edge cases ('+returns+' returns, '+wallHits+' wall hits), '+sideChecks+' side collisions and full-width walks passed.')
