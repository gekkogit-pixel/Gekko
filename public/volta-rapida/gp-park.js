// Contraponto race campus. Distances are fractions of the selected centreline.
const gpSites=[];
function gpLocal(site,x,y){
  const c=Math.cos(site.angle),s=Math.sin(site.angle);
  return {x:site.x+c*x-s*y,y:site.y+s*x+c*y};
}
function gpRoomFor(site){
  // Check the whole apron against the two adjacent branches of the course.
  const samples=Math.max(4,Math.ceil((site.width+18)/36));
  for(let i=0;i<=samples;i++)
    for(const y of [-site.depth/2-10,0,site.depth/2+10]){
      const p=gpLocal(site,(i/samples-.5)*(site.width+18),y);
      if(p.x<12||p.x>W-12||p.y<12||p.y>H-12||Math.abs(TRACK.offsetAt(p.x,p.y))<TRACK.halfWidth*2+9)return false;
    }
  return gpSites.every(other=>Math.hypot(site.x-other.x,site.y-other.y)>
    Math.hypot(site.width,site.depth)/2+Math.hypot(other.width,other.depth)/2+14);
}
function gpPlace(kind,fraction,side,setback,width,depth,brand=null){
  for(const delta of [0,.009,-.009,.02,-.02,.036,-.036,.05,-.05,.08,-.08,.12,-.12]){
    for(const flank of [side,-side])for(const extra of [0,38,82]){
      const distance=(fraction+delta+1)%1*TRACK.length,gate=TRACK.pointAt(distance);
      const angle=Math.atan2(gate.ty,gate.tx)+(flank<0?Math.PI:0);
      const site={kind,distance,gate,angle,artAngle:angle-Math.PI/2,width,depth,brand,
        x:gate.x+gate.ty*flank*(setback+extra),y:gate.y-gate.tx*flank*(setback+extra),routes:[]};
      if(gpRoomFor(site)){gpSites.push(site);return site;}
    }
  }
  throw new Error('No clear position for '+kind);
}
function gpPlan(){
  const finish=gpPlace('finish',0,1,276,464,152);
  const pits=gpPlace('pits',.025,-1,295,405,185);
  const terrace=gpPlace('terrace',.285,-1,260,258,103);
  const photographer=gpPlace('broadcast',.475,1,233,114,88);
  const tower=gpPlace('tower',.093,-1,261,99,115);
  const lounge=gpPlace('lounge',.695,1,280,181,117);
  const rescue=gpPlace('rescue',.795,-1,275,153,103);
  for(const [i,fraction] of [.138,.354,.534,.643,.925].entries())
    gpPlace('sponsor',fraction,i%2===0?1:-1,210,142,28,i);
  return {finish,terrace,photographer,facilities:[pits,tower,terrace,photographer,lounge,rescue,...gpSites.filter(s=>s.kind==='sponsor')]};
}
const gpLayout=grandPrix?gpPlan():null;
function gpBox(ctx,x,y,w,h,r,fill,stroke){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.lineWidth=1.6;ctx.strokeStyle=stroke;ctx.stroke();}
}
function gpTurf(ctx){
  const gradient=ctx.createLinearGradient(0,0,W*.65,H);
  gradient.addColorStop(0,'#829a69');gradient.addColorStop(.5,'#91a977');gradient.addColorStop(1,'#738e69');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,W,H);
  ctx.save();ctx.beginPath();
  for(let x=-H;x<W+H;x+=158){ctx.moveTo(x,0);ctx.lineTo(x+78,0);ctx.lineTo(x+H*.29+78,H);ctx.lineTo(x+H*.29,H);ctx.closePath();}
  ctx.fillStyle='rgba(222,235,164,.08)';ctx.fill();ctx.restore();
  // The painted outer lane and runoffs widen only at real braking zones.
  ctx.lineJoin='round';ctx.strokeStyle='#bec6b8';ctx.lineWidth=TRACK.halfWidth*2+42;ctx.stroke(TRACK.path);
  ctx.strokeStyle='#457370';ctx.lineWidth=TRACK.halfWidth*2+36;ctx.stroke(TRACK.path);
  for(const [from,to,side,color] of [[.16,.276,1,'#24797b'],[.30,.421,-1,'#476776'],[.422,.485,1,'#aa5e40'],[.638,.719,1,'#297570'],[.813,.891,-1,'#536b79'],[.91,.964,-1,'#a45943']]){
    const a=TRACK.length*from,b=TRACK.length*to,len=b-a;
    const boundary=(s,t)=>{const p=TRACK.pointAt(s),e=Math.sin(Math.PI*(s-a)/len)**.75;
      const available=side===1?timingGates[Math.floor(s/TRACK.length*timingGates.length)%timingGates.length].max:-timingGates[Math.floor(s/TRACK.length*timingGates.length)%timingGates.length].min;
      const width=TRACK.halfWidth+3+Math.max(0,Math.min(74,available-TRACK.halfWidth-4))*e*t;
      return [p.x+side*p.ty*width,p.y-side*p.tx*width];};
    const count=Math.ceil(len/13);
    function band(start,end,low,high,fill){
      ctx.beginPath();
      for(let i=0;i<=count;i++){const p=boundary(start+(end-start)*i/count,high);if(i===0)ctx.moveTo(...p);else ctx.lineTo(...p);}
      for(let i=count;i>=0;i--)ctx.lineTo(...boundary(start+(end-start)*i/count,low));
      ctx.closePath();ctx.fillStyle=fill;ctx.fill();
    }
    band(a,b,0,1,color);band(a,b,.73,.77,'#e3d9ae');
    for(let s=a+22;s<b-12;s+=34){
      ctx.beginPath();ctx.moveTo(...boundary(s,.2));ctx.lineTo(...boundary(s+11,.64));ctx.strokeStyle='#f0e4c4a3';ctx.lineWidth=2;ctx.stroke();
    }
  }
}
function gpKerbs(ctx){
  const step=8,samples=Math.ceil(TRACK.length/step);
  for(let i=0;i<samples;i++){
    const s=i*TRACK.length/samples,p=TRACK.pointAt(s);
    if(Math.abs(p.curvature)<.0018)continue;
    // Inside the bend only. Two painted blocks per colour.
    const side=-Math.sign(p.curvature),q=TRACK.pointAt(s+TRACK.length/samples+.2);
    ctx.beginPath();
    for(const [j,[node,offset]] of [[p,79],[q,79],[q,70],[p,70]].entries()){
      const x=node.x+node.ty*offset*side,y=node.y-node.tx*offset*side;
      if(j)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    }
    ctx.closePath();ctx.fillStyle=(i>>1)%2?'#dd6045':'#fff2da';ctx.fill();
  }
}
function gpApron(ctx,site){
  ctx.save();ctx.translate(site.x,site.y);
  const w=site.width,d=site.depth;
  if(site.kind==='tower'){
    // Shallow concrete kerb has its own contact edge, even on the sunlit side.
    ctx.save();ctx.translate(2.3*SUN_SHADOW.x,2.3*SUN_SHADOW.y);ctx.rotate(site.angle);
    ctx.shadowColor='rgba(39,50,40,.40)';ctx.shadowBlur=2.5;
    gpBox(ctx,-w/2-9,-d/2-8,w+18,d+26,8,'#687965');
    ctx.restore();
  }
  ctx.rotate(site.angle);
  if(site.kind!=='sponsor'){
    gpBox(ctx,-w/2-9,-d/2-8,w+18,d+26,8,'#798580');
    gpBox(ctx,-w/2-6,-d/2-5,w+12,d+19,5,'#a5aca2');
    if(site.kind==='pits'){
      for(let i=0;i<6;i++){
        const x=(i-2.5)*w/6;
        gpBox(ctx,x-19,d*.40,38,23,2,'#516466','#e6dab2');
        ctx.fillStyle='#f9b865';ctx.fillRect(x-14,d*.40+3,9,2);
      }
    }
  }
  if(site.kind==='finish'||site.kind==='terrace'){
    const rise=site.kind==='finish'?25:18;
    ctx.fillStyle='rgba(34,53,51,.31)';
    ctx.fill(structureShadowPath([roofFootprint(-w*.495,-d*.49,w*.495,d*.48,rise,5)],site.angle));
  }
  ctx.restore();
}
const gpPlanted=[];
function gpTreeLine(ctx){
  let seed=43473;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const planted=[],lastOfType=new Map();
  for(let i=0;i<3400 && planted.length<135;i++){
    const x=55+random()*(W-110),y=65+random()*(H-130),offset=Math.abs(TRACK.offsetAt(x,y));
    if(offset<200 || offset>760 || planted.some(t=>Math.hypot(x-t.x,y-t.y)<102))continue;
    const allowed=woodlandFrames.map((_,t)=>t).filter(t=>!(lastOfType.get(t)??[]).some(p=>Math.hypot(x-p.x,y-p.y)<1400));
    if(!allowed.length)continue;
    if([...gpSites,...gpOperations].some(s=>Math.hypot(s.x-x,s.y-y)<Math.hypot(s.width,s.depth)/2+100))continue;
    const type=allowed[Math.floor(random()*allowed.length)],box=woodlandFrames[type];
    const w=Math.min(109,(60+random()*31)*box[2]/box[3]),h=w*box[3]/box[2];
    if(Math.abs(TRACK.offsetAt(x,y-h*.52))<TRACK.halfWidth*2+Math.hypot(w,h)*.49+6)continue;
    const tree={x,y,w,h,id:type};planted.push(tree);
    if(!lastOfType.has(type))lastOfType.set(type,[]);lastOfType.get(type).push(tree);
  }
  // Keep the existing planting and fill the distant outer landscape with
  // overlapping canopies. The infield only receives isolated additions.
  const choose=woodlandPicker(190),family=[...woodlandSpecies.broad,...woodlandSpecies.pine];
  const bins=new Map(),cell=120;
  function remember(t){
    const key=Math.floor(t.x/cell)+','+Math.floor(t.y/cell);
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(t);
  }
  function neighbours(x,y,r){
    const result=[];
    for(let j=Math.floor((y-r)/cell);j<=Math.floor((y+r)/cell);j++)
      for(let i=Math.floor((x-r)/cell);i<=Math.floor((x+r)/cell);i++)
        result.push(...(bins.get(i+','+j)??[]));
    return result;
  }
  planted.forEach(remember);
  for(let row=0;row<=H/57;row++)for(let col=0;col<=W/66;col++){
    const x=(col+(row%2)*.5+(random()-.5)*.60)*66;
    const y=(row+(random()-.5)*.55)*57;
    const outside=!ctx.isPointInPath(TRACK.path,x,y);
    const offset=Math.abs(TRACK.offsetAt(x,y));
    if(offset<(outside?340:290))continue;
    if(!outside && random()>.25)continue;
    if([...gpSites,...gpOperations].some(s=>Math.hypot(s.x-x,s.y-y)<Math.hypot(s.width,s.depth)/2+100))continue;
    const nearby=neighbours(x,y,125);
    if(nearby.some(t=>Math.hypot(x-t.x,y-t.y)<(outside?48:120)))continue;
    const id=choose(family,x,y),box=woodlandFrames[id],h=(outside?100:72)+random()*(outside?45:24);
    const w=Math.min(outside?150:110,h*box[2]/box[3]);
    if(Math.abs(TRACK.offsetAt(x,y-h*.5))<TRACK.halfWidth*2+Math.hypot(w,h)*.5+18)continue;
    const tree={x,y,w,h,id};planted.push(tree);remember(tree);
  }
  gpPlanted.length=0;gpPlanted.push(...planted.sort((a,b)=>a.y-b.y));
  for(const t of gpPlanted)paintWoodlandTree(ctx,t,true);
}
function gpGround(ctx){
  gpTurf(ctx);
  gpTreeLine(ctx);
  gpSafetyRails(ctx);
  for(const site of gpSites)gpApron(ctx,site);
  gpPavement(ctx);
}
function gpStandBase(c,s){
  const w=s.width,d=s.depth,main=s.kind==='finish',rows=main?4:3;
  gpBox(c,-w*.5,-d*.50,w,d,main?8:20,'#62757a');
  gpBox(c,-w*.485,-d*.47,w*.97,d*.91,main?6:16,'#c5d0ca');
  for(let j=0;j<rows;j++){
    const y=-d*.28+j*d*.65/(rows-1);
    gpBox(c,-w*.465,y-10,w*.93,17,3,j%2===0?'#227c81':'#377a8c');
    gpBox(c,-w*.465,y+4,w*.93,3,1,'#234954');
  }
  for(const f of [-.16,.16])for(let i=0;i<rows*2;i++){
    const y=-d*.34+i*d*.78/(rows*2);
    gpBox(c,w*f-4,y,8,d*.60/(rows*2),1,'#e9dec0');
  }
  if(!main){
    gpBox(c,-w*.47,-d*.49,w*.94,13,4,'#df704c','#744e42');
    for(let k=0;k<9;k++)gpBox(c,(k-4)*w*.105-2,-d*.53,4,17,1,'#e6cfa9');
  }
}
function gpStandDeck(ctx,s){
  ctx.save();ctx.translate(s.x,s.y);ctx.rotate(s.angle);gpStandBase(ctx,s);ctx.restore();
}
