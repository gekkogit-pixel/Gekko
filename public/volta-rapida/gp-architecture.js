// Contraponto uses one parallel camera. Turning a footprint on the site plan never turns its verticals.
const gpBrands=[
  {name:'Pinhal',trade:'PNEUS',bg:'#173e38',ink:'#fff4d5',accent:'#b5da6b'},
  {name:'Meridiano',trade:'CRONO',bg:'#21354c',ink:'#faf0d5',accent:'#ffb65c'},
  {name:'Vela',trade:'ENERGIA',bg:'#efe9d3',ink:'#183e4d',accent:'#d86636'},
  {name:'Arco',trade:'FREIOS',bg:'#963e30',ink:'#fff0d7',accent:'#ffc56c'},
  {name:'Lastro',trade:'LUBRIFICANTES',bg:'#193c56',ink:'#fff3db',accent:'#5fc8c0'}
];
function gpLogo(c,index,w,h){
  const b=gpBrands[index],u=h*.37;
  c.fillStyle=b.bg;c.fillRect(-w/2,-h/2,w,h);
  c.save();c.translate(-w*.32,0);c.scale(u,u);c.lineWidth=.19;c.lineCap='round';c.lineJoin='round';
  const path=(points,color,closed=true)=>{c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));if(closed){c.closePath();c.fillStyle=color;c.fill();}else{c.strokeStyle=color;c.stroke();}};
  if(index===0){
    for(let j=0;j<3;j++)path([[-.88+j*.19,.7-j*.5],[0,-.04-j*.5],[.88-j*.19,.7-j*.5],[0,.30-j*.50]],j===1?b.ink:b.accent);
  }else if(index===1){
    c.strokeStyle=b.accent;c.beginPath();c.arc(0,.12,.72,-1.85,3.95);c.stroke();path([[-.25,-.91],[.24,-.91]],b.ink,false);path([[0,-.85],[0,-.67]],b.ink,false);path([[-.45,.34],[0,.13],[.41,-.39]],b.ink,false);
  }else if(index===2){
    path([[-.85,.52],[.18,-1],[-.06,.52]],b.ink);path([[.09,.53],[.34,-.58],[.86,.53]],b.accent);path([[-.90,.68],[.88,.68],[.57,.91],[-.52,.91]],b.ink);
  }else if(index===3){
    c.strokeStyle=b.accent;c.lineWidth=.28;c.beginPath();c.arc(0,0,.73,.3,5.77);c.stroke();c.strokeStyle=b.ink;c.lineWidth=.17;c.beginPath();c.arc(0,0,.38,.3,5.6);c.stroke();path([[.21,-.77],[.69,-.69],[.9,-.22],[.52,-.13]],b.ink);
  }else{
    c.beginPath();c.moveTo(.12,-.98);c.bezierCurveTo(.36,-.49,.92,.16,.65,.60);c.bezierCurveTo(.39,1.06,-.37,.97,-.56,.55);c.bezierCurveTo(-.76,.14,-.14,-.64,.12,-.98);c.fillStyle=b.accent;c.fill();path([[-.43,.52],[.18,.19],[.48,.13]],b.bg,false);
  }
  c.restore();const x=-w*.135;
  c.fillStyle=b.ink;c.textAlign='left';c.textBaseline='middle';c.font='italic 800 '+h*.60+'px Arial';c.fillText(b.name,x,-h*.11,w*.60);
  c.fillStyle=index===2?b.ink:b.accent;c.font='700 '+h*.23+'px Arial';c.fillText(b.trade.split('').join(' '),x,h*.30,w*.57);
}
const gpElevation=.73, gpArtCache=new Map();
function gpGeometry(site){
  const c=Math.cos(site.angle),s=Math.sin(site.angle),marks=[],volumes=[],feet=[];
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  function project(x,y,z=0){return [c*x-s*y,s*x+c*y-z*gpElevation];}
  function include(p){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1]);return p;}
  const ink='#35484a';
  function mark(points,fill,line,width=1){
    const pts=points.map(v=>include(project(...v)));marks.push({pts,fill,line,width});
  }
  function perimeter(x,y,w,d,r=0){
    const l=x-w/2,t=y-d/2,b=t+d,k=l+w;
    return r?[[l+r,t],[k-r,t],[k,t+r],[k,b-r],[k-r,b],[l+r,b],[l,b-r],[l,t+r]]:[[l,t],[k,t],[k,b],[l,b]];
  }
  function deck(x,y,w,d,z,fill,line=null,r=0,width=.85){
    mark(perimeter(x,y,w,d,r).map(a=>[...a,z]),fill,line,width);
  }
  function side(points,color,stroke=ink,weight=.9){mark(points,color,stroke,weight);}
  function line(points,color,width=1){mark(points,null,color,width);}
  function block(x,y,w,d,low,top,roof,wall,corner=1,shadow=true){
    const poly=perimeter(x,y,w,d,Math.min(corner,w/4,d/4));
    if(shadow)volumes.push(poly.map(v=>[...v,top*.65]));
    if(low===0)feet.push(poly.map(v=>[...v,0]));
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],dx=c*(b[0]-a[0])-s*(b[1]-a[1]);
      if(dx>=-.001)continue;
      const dy=s*(b[0]-a[0])+c*(b[1]-a[1]);
      const shade=Array.isArray(wall)?wall[dy<0?1:0]:wall;
      const face=[[...a,low],[...b,low],[...b,top],[...a,top]];
      const weight=Math.min(.85,d*.085);
      if(low===0){
        side(face,shade,null);
        line([face[1],face[2],face[3],face[0]],ink,weight);
      }else side(face,shade,ink,weight);
    }
    deck(x,y,w,d,top,roof,ink,corner,Math.min(1.05,d*.085));
  }
  function badge(x,y,z,w,h,index){
    const center=include(project(x,y,z)),angle=site.angle+(c<0?Math.PI:0);
    const radius=Math.hypot(w,h)*.5;
    include([center[0]-radius,center[1]-radius]);include([center[0]+radius,center[1]+radius]);
    marks.push({center,angle,w,h,index});
  }
  function disc(x,y,z,rx,ry,fill,stroke=ink){
    const polygon=Array.from({length:24},(_,i)=>{const a=i*Math.PI/12;return [x+rx*Math.cos(a),y+ry*Math.sin(a),z];});
    side(polygon,fill,stroke,.72);
  }
  function stripe(x,y,w,d,z,color){deck(x,y,w,d,z,color);}
  function grille(x,y,w,d,z){
    deck(x,y,w,d,z,'#546364','#394b4c',1);
    for(let v=-d/2+1.5;v<d/2;v+=2.5)stripe(x,y+v,w-2,.7,z+.1,'#afbab3');
  }
  function hvac(x,y,w,d,z){
    block(x,y,w,d,z,z+3,['#c9c9b5','#a5b1a6'],['#8e998e','#79877f'],1.2,false);
    const rr=Math.min(w*.32,d*.34);
    disc(x,y,z+3.2,rr,rr,'#6d7a75');
    for(let i=0;i<5;i++){const a=i*1.257;line([[x,y,z+3.4],[x+Math.cos(a)*rr*.83,y+Math.sin(a)*rr*.83,z+3.4]],'#b1b9a9',1);}
    disc(x,y,z+3.5,rr*.23,rr*.23,'#d3ceaf',null);
  }
  function glass(x,y,w,d,z){
    deck(x,y,w,d,z,['#305763','#6a9896'],'#374f53',1.2);
    for(let u=-w/2+10;u<w/2-1;u+=12)stripe(x+u,y,1,d-1,z+.2,'#a9b8ae');
    line([[x-w*.45,y-d*.25,z+.2],[x+w*.43,y-d*.25,z+.2]],'#bad8cb',.8);
  }
  return {site,project,marks,volumes,feet,block,deck,side,line,badge,disc,stripe,grille,hvac,glass,
    bounds:()=>({left:Math.floor(minX)-3,top:Math.floor(minY)-3,right:Math.ceil(maxX)+3,bottom:Math.ceil(maxY)+3})};
}
const gpWalls=['#cebc9e','#a59e8c'],gpTeal=['#46858a','#2d626d'];
function gpControlTower(g){
  const {block,deck,stripe,glass,hvac,grille}=g;
  block(0,8,86,84,0,4,'#b4ac94',['#938773','#998e79'],6);
  block(0,8,76,75,4,9,'#c3bba1',gpWalls,5);
  block(0,7,54,54,9,40,'#c3cbb9',gpWalls,3);
  for(const z of [17,26,35])block(0,7,56,56,z,z+2,'#539197',gpTeal,3,false);
  block(0,2,82,65,40,45,'#e1d4ae',gpWalls,5);
  block(0,2,76,58,45,63,'#86a7a1',['#4d7f88','#315568'],6);
  for(let x=-30;x<=30;x+=12)block(x,30,1.8,1.7,45,62,'#cbccb4','#b0b6a5',0,false);
  block(0,2,85,66,63,67,['#e4ddc6','#b9c6b7'],gpTeal,6,false);
  glass(-8,-.5,46,21,67.2);hvac(27,6,13,14,67.2);grille(22,-12,16,9,67.2);
}
function gpClubhouse(g){
  const {block,glass,hvac,stripe,deck,facade}=g;
  block(0,3,165,94,0,5,'#c6bda6',gpWalls,7);
  block(-4,1,148,80,5,20,'#b8bbbb',['#90aaa2','#768c89'],7);
  block(-4,1,154,84,20,24,['#ebdfbe','#b7c3b4'],gpTeal,7,false);
  block(-12,-3,94,45,24,34,'#98b3a7',['#517c81','#39656f'],5);
  block(-12,-3,101,50,34,37,['#efe7ca','#b6c6b9'],gpWalls,5,false);
  glass(-11,-3,68,22,37.3);
  for(const x of [-59,52])hvac(x,28,14,12,24.2);
  for(let i=0;i<5;i++)stripe(-60+i*26,-33,16,1.3,24.2,'#95a79c');
}
function gpVehicle(g,x,y,w,d,kind){
  const {block,deck,side,line,stripe}=g;
  const team=kind==='team';
  const roof=team?['#647585','#344d64']:['#fff4d9','#d3d3bf'];
  const accent=team?'#e4b86a':'#d97944';
  const body=team?['#40556b','#344355']:['#dfd9c4','#aaa99b'];
  const front=y-d*.5,rear=y+d*.5,mid=y+d*.11,box=d*.70,h=team?17:12;
  // Wheel contact patches extend along each side. The tops of all tyres are directly above their feet.
  for(const a of [-1,1])for(const b of [front+d*.17,rear-d*.15]){
    block(x+a*w*.455,b,w*.13,d*.115,0,4,'#435055',['#2e3436','#333c41'],2,false);
  }
  block(x,y,w*.88,d*.93,2,5,'#49585b','#364348',2);
  block(x,mid,w*.96,box,4,h,roof,body,2.5);
  block(x,mid,w*.97,box,6,8,accent,accent,2,false);
  // Raised equipment case and independent cab; layer the closer piece last.
  function cargo(){
    block(x,mid,w,box,8,h+1,roof,body,2.5,false);
    for(const sign of [-1,1]){
      const u=x+sign*w*.5;
      if(Math.sin(g.site.angle)*sign<=0)continue;
      for(let k=0;k<2;k++){
        const v=mid-box*.35+k*box*.25;
        side([[u,v,10],[u,v+box*.16,10],[u,v+box*.16,h-2],[u,v,h-2]],'#586d73','#64756d',.6);
      }
      line([[u,mid-box*.46,9],[u,mid+box*.46,9]],accent,1.6);
    }
    deck(x,mid,w*.86,box-4,h+1.1,roof,'#b1b6a6',1.8);
    for(const dx of [-.34,.34])stripe(x+w*dx,mid,1.2,box*.86,h+1.2,accent);
    for(let j=0;j<4;j++)stripe(x,mid+box*(j/5-.29),w*.8,.7,h+1.2,'#92a09a');
  }
  function cab(){
    const cy=front+d*.145,len=d*.28,ch=13;
    block(x,cy,w*.9,len,3,ch,roof,body,3,true);
    deck(x,cy-len*.19,w*.74,len*.28,ch+.1,['#739791','#305460'],'#3c5053',1.5);
    deck(x,cy+len*.16,w*.77,len*.33,ch+.3,roof,'#b2b8a9',1.7);
    stripe(x,cy-len*.40,w*.69,1.1,ch+.2,accent);
    for(const sign of [-1,1]){
      block(x+sign*w*.47,cy-len*.08,3,3.2,ch-3,ch-1,'#55696a','#34484c',.6,false);
      stripe(x+sign*w*.3,front+2.9,w*.14,2.1,ch+.2,'#f9e9ab');
      stripe(x+sign*w*.32,rear-2.1,w*.14,2,h+1.2,'#a94738');
    }
  }
  if(Math.cos(g.site.angle)>=0){cab();cargo();}else{cargo();cab();}
}
const gpTvLens=grandPrix?pressLens(gpOperations.find(s=>s.asset===4)):null;
function gpMarquee(g){
  const {block,stripe}=g;
  block(0,0,42,38,0,4,'#bfb9a0',gpWalls,2);
  block(0,-2,35,29,4,15,'#a6b6ad',gpTeal,2);
  block(0,-2,42,36,15,18,['#fcdfa8','#d39769'],gpWalls,2,false);
  for(const x of [-12,0,12])stripe(x,-2,2,33,18.1,'#c37b4c');
}
function gpTiming(g){
  const {block,stripe}=g;
  block(0,0,25,34,0,4,'#b9b8a3',gpWalls,3);
  block(0,0,12,14,4,33,'#879994',gpTeal,1);
  block(0,0,23,20,24,56,'#405963',['#304852','#273e47'],1.5);
  for(const z of [30,36,42,48])block(0,0,23.3,20.4,z,z+1.5,'#d7ac63','#d7ac63',1,false);
  block(0,0,27,22,55,59,'#ded8bc',gpTeal,2,false);
}
function gpEntry(g){
  const {block,stripe}=g;
  for(const x of [-35,-12,12,35]){
    block(x,0,4,20,0,20,'#a6b5ac',gpTeal,1);
    block(x,5,8,7,0,7,'#b2c1b5','#648286',1);
  }
  block(0,0,85,23,20,23,['#ebddbb','#becdc0'],gpTeal,2);
  for(const x of [-26,0,26])stripe(x,0,13,2,23.2,'#d78255');
}
function gpBillboard(g){
  const {block,badge}=g,i=g.site.brand;
  for(const x of [-49,49])block(x,0,4.2,6,0,10,'#a5b2a5','#617576',1);
  block(0,0,136,24,9,12,'#e6e0ca','#52686a',2);
  badge(0,0,12.2,132,21,i);
}
function gpStandRoof(g){
  const {block,side,line}=g,w=g.site.width,d=g.site.depth,span=w*.985/5;
  const back=-d*.62,front=-d*.39;
  for(let i=0;i<=5;i++){
    const x=(i-2.5)*span;
    block(x,back+2,3.6,4,0,26,'#c3cbbb','#57777b',.6);
    line([[x,back+2,24],[x,front,12]],'#56777b',2);
  }
  for(let i=0;i<5;i++){
    const x=(i-2.5)*span;
    const ridge=[x,back+2,27],next=[x+span,back+2,27];
    const arc=(u,near)=>[x+span*u,near?front-4*Math.sin(Math.PI*u):back+3*Math.sin(Math.PI*u),near?13-3*Math.sin(Math.PI*u):27-10*Math.sin(Math.PI*u)];
    const points=Array.from({length:13},(_,j)=>j/12);
    side([...points.map(u=>arc(u,false)),...points.slice().reverse().map(u=>arc(u,true))],['#fff0d1','#d3c9ae'],'#7c8377',.8);
    const mid=arc(.5,true);
    side([ridge,...points.slice(1).map(u=>arc(u,false)),next,mid],['#e4d9be','#fbf1dc'],null);
    line(points.map(u=>arc(u,true)),'#d47d53',1.6);
    line([ridge,mid,next],'#c9bea5',.7);
  }
}
function gpModel(s){
  const g=gpGeometry(s);
  if(s.asset!=null){
    if(s.asset===0||s.asset===1)gpVehicle(g,0,0,s.w*.90,s.h*.91,s.asset===0?'team':'service');
    else [,,gpMarquee,gpTiming,,gpEntry][s.asset](g);
  }
  else if(s.kind==='finish')gpStandRoof(g);
  else ({sponsor:gpBillboard,lounge:gpClubhouse,tower:gpControlTower})[s.kind](g);
  return g;
}
function gpCompileSite(s){
  const g=gpModel(s),bounds=g.bounds(),w=bounds.right-bounds.left,h=bounds.bottom-bounds.top;
  // Rasterize once above gameplay zoom. Moving the camera never rerasterizes signs or architecture.
  const density=Math.max(4,Math.min(6,1920/Math.max(w,h)));
  const art=document.createElement('canvas');art.width=Math.ceil(w*density);art.height=Math.ceil(h*density);
  const c=art.getContext('2d');c.scale(density,density);c.translate(-bounds.left,-bounds.top);c.lineJoin='round';c.lineCap='round';
  for(const m of g.marks){
    if(m.center){c.save();c.translate(...m.center);c.rotate(m.angle);gpLogo(c,m.index,m.w,m.h);c.restore();continue;}
    c.beginPath();m.pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if(m.fill){
      c.closePath();
      if(Array.isArray(m.fill)){
        const a=m.pts[0],others=m.pts.slice(1),b=others.reduce((best,p)=>Math.hypot(p[0]-a[0],p[1]-a[1])>Math.hypot(best[0]-a[0],best[1]-a[1])?p:best);
        const ramp=c.createLinearGradient(...a,...b);ramp.addColorStop(0,m.fill[0]);ramp.addColorStop(1,m.fill[1]);c.fillStyle=ramp;
      }else c.fillStyle=m.fill;
      c.fill();
    }
    if(m.line){c.strokeStyle=m.line;c.lineWidth=m.width;c.stroke();}
  }
  return {art,bounds,w,h,angle:g.site.angle,shadow:structureShadowPath(g.volumes,g.site.angle),contact:structureShadowPath(g.feet)};
}
// Hand-painted faces were registered in the same world projection as these shadow volumes.
const gpVenueSheet=new Image();
if(grandPrix)gpVenueSheet.src='./gp-autodromo.webp?v=3';
const gpPaintedFrames={
  pits:{source:[4,4,1407,1012],dest:[-188,-200,375,372]},
  broadcast:{source:[4,1139,1269,1022],dest:[-45,-38,90,65]},
  rescue:{source:[1416,4,819,1130],dest:[-44,-85,86,113]},
  ambulance:{source:[1278,1139,677,362],dest:[-32,36,67,32]}
};
function gpIllustration(s){
  const frames=[gpPaintedFrames[s.kind]];
  let volumes,contact,angle=s.angle;
  if(s.kind==='pits'){
    // Register the shadow to the illustrated plinth in source pixels. The walls
    // rise above these same feet. The sprite is already oriented on the map.
    const {source:[,,sw,sh],dest:[x,y,w,h]}=frames[0];
    const toGround=(u,v,z)=>[x+w*u/sw,y+h*v/sh,z];
    const base=[[2,785],[1138,127],[1402,377],[1402,404],[325,1009],[248,1010],[7,805]];
    const walls=[[14,780],[1136,124],[1385,374],[1385,397],[322,990],[251,990]];
    const foot=base.map(([u,v])=>toGround(u,v,2.6));
    volumes=[foot,walls.map(([u,v])=>toGround(u,v,33))];
    contact=structureShadowPath([foot.map(([u,v])=>[u,v,0])]);
    angle=0;
  }
  if(s.kind==='broadcast')volumes=[roofFootprint(-33,-17,36,16,11,11)];
  if(s.kind==='rescue'){
    frames.push(gpPaintedFrames.ambulance);
    volumes=[roofFootprint(-65,-36,23,35,14,14),roofFootprint(38,-30,64,30,6.5,6.5)];
  }
  const left=Math.min(...frames.map(f=>f.dest[0])),top=Math.min(...frames.map(f=>f.dest[1]));
  const right=Math.max(...frames.map(f=>f.dest[0]+f.dest[2])),bottom=Math.max(...frames.map(f=>f.dest[1]+f.dest[3]));
  return {frames,bounds:{left,top,right,bottom},w:right-left,h:bottom-top,angle,shadow:structureShadowPath(volumes,angle),contact};
}
function gpPaintIllustration(c,s,m){
  for(const f of m.frames)c.drawImage(gpVenueSheet,...f.source,s.x+f.dest[0],s.y+f.dest[1],f.dest[2],f.dest[3]);
  if(s.kind==='pits'){
    const {dest:[x,y,w,h]}=gpPaintedFrames.pits;
    c.save();c.translate(s.x+x,s.y+y);c.scale(w/1407,h/1012);
    // The roof plaque has its own planar lettering, aligned to the steel rim.
    c.transform(179/120,-96/120,25/22,27/22,508,655);
    gpLogo(c,0,120,22);c.restore();
  }
}
function gpPrepareDetails(c){
  gpArtCache.clear();
  for(const site of [...gpSites,...gpOperations]){
    if(site.kind==='terrace')continue;
    if(site.asset===4){
      const {x,y,w,h}=pressPlate(site);
      gpArtCache.set(site,{art:pressStudioImage,bounds:{left:x-site.x,top:y-site.y},w,h});
      paintPressGround(c,site);continue;
    }
    const cache=Object.hasOwn(gpPaintedFrames,site.kind)?gpIllustration(site):gpCompileSite(site);gpArtCache.set(site,cache);
    c.save();c.translate(site.x,site.y);c.rotate(cache.angle);
    if(cache.contact){
      c.save();c.shadowColor='rgba(37,43,36,.48)';c.shadowBlur=3.5;
      c.fillStyle='#777c69';c.fill(cache.contact);c.restore();
    }
    c.fillStyle='rgba(34,53,50,.31)';c.fill(cache.shadow);c.restore();
  }
}
function paintGpDetail(c,left,top,w,h){
  for(const t of gpPlanted){
    const x=t.x-t.w*woodlandFrames[t.id][4],y=t.y-t.h;
    if(x+t.w<left||y+t.h<top||x>left+w||y>top+h)continue;
    paintWoodlandTree(c,t);
  }
  for(const [s,m] of gpArtCache){
    const x=s.x+m.bounds.left,y=s.y+m.bounds.top;
    if(x+m.w<left||y+m.h<top||x>left+w||y>top+h)continue;
    if(m.frames)gpPaintIllustration(c,s,m);
    else c.drawImage(m.art,x,y,m.w,m.h);
  }
}

