// Compile the original, transparent ImageGen sheets to WebP. No retouching,
// clipping, resizing, alpha changes or rearranging: each cell is drawn at run time.
// Pass --idle-only to rebuild just the idle, rest and office sheets.
const fs=require('node:fs'),path=require('node:path'),sharp=require(process.env.SHARP_MODULE||'sharp')
const original=path.resolve(process.argv.slice(2).find(arg=>arg!=='--idle-only')||path.join(__dirname,'../artifacts/action-originals'))
const dir=path.join(__dirname,'../assets/gijinka/actions')
const ids=['gpt','gemini','claude','deepseek']
const map={'lift-sun':['gpt-lift','claude-lift'],'lift-moon':['gemini-lift','deepseek-lift'],
  tumble:['sitdown','rise'].flatMap(a=>ids.map(key=>key+'-'+a)),
  home:['sit','nap'].flatMap(a=>ids.map(key=>key+'-'+a))}
for(const key of ids){
  map['walk-'+key]=Array.from({length:8},(_,i)=>key+'-step'+i)
  map['social-'+key]=Array.from({length:8},(_,i)=>key+'-social'+i)
  map['recover-'+key]=Array.from({length:8},(_,i)=>key+'-recover'+i)
}
// Register feet against the final standing pose. The sitting and kneeling
// poses have a wider silhouette, but must stay shorter than the standing one.
const recoveryScale={
  'recover-gpt':[455,455,444,433,433,433,433,433],
  'recover-gemini':[456,430,430,430,430,432,430,430],
  'recover-claude':[479,479,479,479,462,445,424,424],
  'recover-deepseek':[413,413,413,413,413,413,413,413]
}
for(const [group,cast] of Object.entries({sun:['gpt','claude'],moon:['gemini','deepseek']})){
  for(const phase of ['air','land'])map[phase+'-'+group]=cast.flatMap(id=>Array.from({length:4},(_,i)=>id+'-'+phase+i))
}
for(const id of ids)for(const kind of ['idle','rest']){
  map[kind+'-'+id]=Array.from({length:8},(_,i)=>id+'-'+kind+i)
}
map['office-claude']=Array.from({length:8},(_,i)=>'claude-office'+i)
const median=arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)]
function measure(a,w,h,x0,y0,x1,y1,walk,standing){
  const rows=[]
  for(let y=y0;y<y1;y++){
    let lo=x1,hi=x0,n=0
    for(let x=x0;x<x1;x++)if(a[y*w+x]>=118){lo=Math.min(lo,x);hi=Math.max(hi,x);n++}
    if(n>=4)rows.push([y,lo,hi])
  }
  if(rows.length<(y1-y0)*.3)throw Error('Empty cell at '+x0+','+y0)
  const L=Math.min(...rows.map(r=>r[1])),R=Math.max(...rows.map(r=>r[2]))
  const T=rows[0][0],B=rows.at(-1)[0],H=B-T+1
  const center=walk?median(rows.filter(([y])=>y>T+H*.17&&y<T+H*.38).map(([,l,r])=>(l+r)/2)):(R+L)/2
  const x=Math.max(x0,L-3),y=Math.max(y0,T-3),width=Math.min(x1,R+4)-x,height=Math.min(y1,B+4)-y
  if(standing){
    // The last few rows contain both planted shoes, even when a wing opens
    // or a bubble grows at the edge. Keep their midpoint fixed for the clip.
    // Only sample the middle of each cell. The white dragon's tail can
    // touch the same baseline as her shoes.
    const mid=(x0+x1)/2,reach=(x1-x0)*.145
    const feet=median(rows.slice(-6).map(([y])=>{
      let l=Math.ceil(mid-reach),r=Math.floor(mid+reach)
      while(l<r&&a[y*w+l]<118)l++
      while(r>l&&a[y*w+r]<118)r--
      if(r<=l)throw Error('Missing planted shoes at '+x0+','+y)
      return (l+r)/2
    }))
    if(L<=x0||R>=x1-1||T<=y0||B>=y1-1)throw Error('No clear gutter at '+x0+','+y0)
    return [x,y,width,height,Math.round(feet-x),B-y+1]
  }
  // An asymmetric tail should not push the head sideways between steps.
  const anchor=Math.max(width*.5-Math.max(0,(H-width)*.5),Math.min(center-x,width*.5+Math.max(0,(H-width)*.5)))
  return [x,y,width,height,Math.round(anchor),B-y+1]
}
;(async()=>{
  fs.mkdirSync(dir,{recursive:true})
  const idleOnly=process.argv.includes('--idle-only')
  const frames=idleOnly?JSON.parse(fs.readFileSync(path.join(dir,'frames.json'),'utf8')):{}
  for(const [label,keys] of Object.entries(map)){
    const standing=/^(idle|rest|office)-/.test(label)
    if(idleOnly&&!standing)continue
    const source=label==='recover-claude'?'recover-claude-v3':label
    const file=path.join(original,source+'.png'),out=path.join(dir,'anim-'+label+'.webp')
    const picture=sharp(file),{width:w,height:h,hasAlpha}=await picture.metadata()
    if(!hasAlpha)throw Error('Missing transparency in '+file)
    const a=await picture.clone().extractChannel(3).raw().toBuffer()
    const pair=keys.length===2,n=pair?2:4,m=pair?1:2
    const row=r=>r===1&&label==='land-moon'?438:label==='home'&&r===1?Math.round(h*.53):Math.round(h*r/m)
    // The lower row has a narrower clear gutter between the dragon and cat.
    const edge=(column,r)=>label==='tumble'?[0,r?441:446,r?875:885,1316,w][column]:Math.round(w*column/n)
    const cells=keys.map((key,i)=>measure(a,w,h,edge(i%n,Math.floor(i/n)),row(Math.floor(i/n)),
      edge(i%n+1,Math.floor(i/n)),row(Math.floor(i/n)+1),label.startsWith('walk-'),standing))
    // Keep under the desktop resource cap without reducing alpha quality.
    const quality=label==='social-gemini'?90:94
    const outInfo=await picture.webp({quality,alphaQuality:100,effort:5}).toFile(out)
    if(outInfo.size>=800000||!a.equals(await sharp(out).extractChannel(3).raw().toBuffer()))throw Error('Invalid embedded texture '+file)
    for(const [i,key] of keys.entries()){
      const fixed=label==='tumble'||label.startsWith('land-')||label.startsWith('air-')
      // Both rows use stationary feet. A changing silhouette must not make
      // the body grow or shrink from one cel to the next.
      const register=standing?[Math.max(...cells.flatMap(c=>[c[3],2*c[4],2*(c[2]-c[4])]))]:
        label.startsWith('social-')?[Math.max(...cells.map(c=>c[3]))]:recoveryScale[label]?[recoveryScale[label][i]]:
        fixed?[label==='tumble'?490:label.startsWith('air-')?420:434]:[]
      frames[key]=['anim-'+label,...cells[i],...register]
    }
    console.log(label,outInfo.size, cells.map(c=>c.slice(2,5).join('/')).join(' '))
  }
  fs.writeFileSync(path.join(dir,'frames.json'),JSON.stringify(frames,null,2)+'\n')
})().catch(e=>{console.error(e);process.exitCode=1})
