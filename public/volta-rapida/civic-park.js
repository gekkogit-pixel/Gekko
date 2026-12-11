// Only the Civic frame loads this circuit's art.
const civicImages={};
if(destinationId==='velodrome')for(const name of ['landmarks','sprigs','press']){
  const image=new Image();image.src='./civic-'+name+'.webp?v='+(name==='landmarks'?2:1);civicImages[name]=image;
}
const civicBenches=[];
function civicBorderFlowers(c,site,style){
  const schemes={slat:['#727f67','#c1aece'],steel:['#798b60','#f4d58c'],timber:['#67866c','#dfac91'],
    stone:['#718879','#f3e8c0'],iron:['#6a8363','#a9afd2']};
  const [leaf,flower]=schemes[style],rand=districtRandom(Math.round(site.x*13+site.y));
  const bed=[];
  for(let i=0;i<9;i++){
    const u=(i-4)*4.6,v=-16+rand()*4;bed.push(districtLocal(site,u,v));
  }
  districtLine(c,bed,'#87906a',6.5);
  const stems=[];
  for(let n=0;n<40;n++){
    const [x,y]=districtLocal(site,(rand()-.5)*40,-13-rand()*7),h=2+rand()*5.2;
    stems.push({x,y,h,s:rand()>.5?1:-1,petal:rand()>.35});
  }
  for(const {x,y,h,s,petal} of stems.sort((a,b)=>a.y-b.y)){
    districtOval(c,x+.9,y+.9,2.3,1.05,'#53684e58');
    districtLine(c,[[x,y],[x+s*1.6,y-h*.6],[x+s*2.2,y-h]],leaf,1.3);
    if(petal)districtOval(c,x+s*2.2,y-h,1.35,h*.22,flower);
  }
}
function placeCivicBenches(c){
  // The seat's front is positive local Y; use the racing surface as its sightline.
  const designs=[
    [.075,-1,'slat'],[.196,1,'steel'],[.364,-1,'timber'],[.548,1,'stone'],[.786,1,'iron']
  ];
  for(const [fraction,side,style] of designs){
    for(const shift of [0,-.014,.014,-.033,.033]){
      const gate=TRACK.pointAt(startDistance+(fraction+shift)*TRACK.length);
      const reach=TRACK.halfWidth+35+Math.abs(gate.ty)*52+Math.abs(gate.tx)*45;
      const x=gate.x+side*gate.ty*reach,y=gate.y-side*gate.tx*reach;
      if(!raceDistrict.free(x,y,52,45,18))continue;
      const o={x,y,angle:Math.atan2(gate.y-y,gate.x-x)-Math.PI/2,style,gate};
      const length=style==='stone'?44:style==='timber'?52:48;
      civicBenches.push({...o,length});raceDistrict.reserve(x,y,52,45);
      const a=districtLocal(o,0,11),b=districtLocal(o,0,reach-TRACK.halfWidth-15);
      districtLine(c,[a,b],'#b6b18d',7);districtLine(c,[a,b],'#d1c8a7',5);
      c.save();c.translate(x,y);c.rotate(o.angle);
      districtBox(c,-length/2-7,-14,length+14,31,'#c9c4a6',7);
      districtBox(c,-length/2-5,-12,length+10,27,'#dcd3b4',6);c.restore();
      civicBorderFlowers(c,o,style);districtStripContacts(o,length,14);break;
    }
  }
}
function paintCivicBench(c,o,shadow){
  const {length:w,style}=o,wood=style==='timber'?'#a8794c':style==='stone'?'#cdbe9c':'#bd925f';
  const metal=style==='steel'?'#537984':'#4e6c5c',back=style==='stone'?13:18;
  if(shadow){
    const posts=[-w*.36,w*.36].flatMap(x=>[-5,5].map(y=>districtFoot(x-1.7,y-1.5,3.4,3,8)));
    const seat=districtFoot(-w/2,-6,w,14,8),rear=districtFoot(-w/2,-6,w,3,back);
    c.save();c.translate(o.x,o.y);c.rotate(o.angle);c.fillStyle='#344a3e54';
    c.fill(structureShadowPath(posts,o.angle,[seat,rear]));c.restore();return;
  }
  const point=(x,y,z)=>districtLocal(o,x,y,z);
  for(const x of [-w*.36,w*.36])for(const y of [-5,5])districtLine(c,[point(x,y,.4),point(x,y,8)],metal,style==='stone'?4.6:2.4);
  const drawBack=()=>{
    for(const x of [-w*.4,w*.4])districtLine(c,[point(x,-5,4),point(x,-6,back)],metal,2);
    for(const z of [back-5,back]){
      districtLine(c,[point(-w/2,-6,z),point(w/2,-6,z)],'#6d6048',3.9);
      districtLine(c,[point(-w/2+.4,-6,z+.5),point(w/2-.4,-6,z+.5)],style==='iron'?metal:wood,2.8);
    }
  };
  if(Math.cos(o.angle)>=0)drawBack();
  for(let i=0;i<(style==='timber'?2:3);i++){
    const pieces=style==='timber'?2:3,y=-6+14*i/pieces;
    districtPlane(c,o,-w/2,y,w/2,y+14/pieces-.6,8,wood,'#736852');
    districtLine(c,[point(-w/2+1,y+.5,8),point(w/2-1,y+.5,8)],style==='stone'?'#e4d7b8':'#d6b182',.8);
    for(const end of [-1,1])districtOval(c,...point(end*(w/2-3),y+1.6,8),.67,.55,'#72705d');
  }
  if(Math.cos(o.angle)<0)drawBack();
  if(style==='iron'||style==='steel')for(const x of [-w*.49,w*.49]){
    districtLine(c,[point(x,-5,12),point(x,3,13),point(x,7,12),point(x,7,8)],metal,1.65);
  }
}
// The bounds and trunk position come from each original painted silhouette.
// Both the planted specimens and the woodland use the same family of drawings.
const civicSpecimenShapes=[0,4,15,2,5,6,1,9,12,3,14,13];
function civicTreeShape(tile){
  if(tile===3)return 8;
  if(tile===4)return 11;
  return civicSpecimenShapes[tile-13];
}
function civicTreeForm(x,y,h,shape,seed,w){
  const random=districtRandom(seed),rect=civicFrames.woodland[shape];
  const width=w??h*rect[2]/rect[3]*(.89+random()*.21);
  const root=civicTrunkX[shape];
  const conifer=shape===1 || shape===15;
  const slender=shape===4 || shape===6;
  const sprigs=conifer?[5]:shape===11?[6]:[7,9].includes(shape)?[7,0]:[0,1,2,3,4];
  const lean=(random()-.5)*.15;
  const accents=[];
  // The newer paintings already include distinct foreground boughs in their own foliage colours.
  for(const side of shape<16?[-1,1]:[]){
    const b=sprigs[Math.floor(random()*sprigs.length)];
    // Vary the attachment on each side; narrower species branch lower down.
    const crownY=(conifer?.47:slender?.39:.26)+random()*.19;
    const widthFraction=(conifer?.27:.31)+random()*.11;
    accents.push({b,x:(.5+side*(conifer?.19:.29)-root)*width,
      y:-(1-crownY)*h,w:width*widthFraction,angle:side*(random()-.5)*.39});
  }
  const tone=random()<(conifer?.72:.30)?1:random()<.25?2:0;
  return {x,y,h,w:width,shape,root,lean,accents,tone,seed};
}
function prepareCivicFoliage(){
  // Colour washes are prepared once, so there are no per-tree filters in the race.
  const inks=[null,'#25585355','#b997501c'];
  return inks.map(ink=>{
    const sourceSheets={woodland:woodlandImages[0],seasonal:woodlandImages[1],sprigs:civicImages.sprigs};
    if(!ink)return sourceSheets;
    const sheets={};
    for(const name of ['woodland','seasonal','sprigs']){
      const source=sourceSheets[name],s=document.createElement('canvas');
      s.width=source.naturalWidth;s.height=source.naturalHeight;
      const ctx=s.getContext('2d');ctx.drawImage(source,0,0);
      ctx.globalCompositeOperation='source-atop';ctx.fillStyle=ink;ctx.fillRect(0,0,s.width,s.height);
      sheets[name]=s;
    }
    return sheets;
  });
}
let civicFoliage;
function paintCivicTree(c,t,viewX=t.x,viewY=t.y){
  const sheets=civicFoliage[t.tone];
  c.save();c.translate(t.x,t.y);c.transform(1,0,t.lean,1,0,0);
  c.drawImage(t.shape<16?sheets.woodland:sheets.seasonal,...civicFrames.woodland[t.shape],-t.root*t.w,-t.h,t.w,t.h);
  const parallaxX=1.6*Math.tanh((t.x-viewX)/310),parallaxY=1.0*Math.tanh((t.y-viewY)/255);
  for(const b of t.accents){
    const frame=civicFrames.sprigs[b.b],height=b.w*frame[3]/frame[2];
    c.save();c.translate(b.x+parallaxX,b.y+parallaxY);c.rotate(b.angle);
    c.drawImage(sheets.sprigs,...frame,-b.w/2,-height/2,b.w,height);c.restore();
  }
  c.restore();
}
function paintCivicTreeShadows(c,trees){
  // Project the same crown, boughs and leaning trunk from their actual root.
  // A single alpha mask keeps the shade soft where the canopies overlap.
  const mask=document.createElement('canvas');mask.width=Math.ceil(W/2);mask.height=Math.ceil(H/2);
  const m=mask.getContext('2d');m.scale(.5,.5);
  for(const t of trees){
    const art=woodlandSprite(t.shape),foot=woodlandContact(t,art,t.lean);
    paintWoodlandContact(m,t,art,foot,'#263e35');
    m.save();m.translate(foot.x,foot.y);m.transform(1,0,-.54,-.41,0,0);m.translate(-foot.x,-foot.y);
    paintCivicTree(m,t);m.restore();
  }
  m.resetTransform();m.globalCompositeOperation='source-in';m.fillStyle='#263e35';m.fillRect(0,0,mask.width,mask.height);
  c.save();c.globalAlpha=.30;c.drawImage(mask,0,0,W,H);c.restore();mask.width=mask.height=0;
}
function civicSpecimen(o){
  const shape=civicTreeShape(o.tile),seed=Math.round(o.x*157+o.y*83);
  return civicTreeForm(o.x+(civicTrunkX[shape]-.5)*o.drawWidth,o.y,o.drawHeight,shape,seed,o.drawWidth);
}
async function plantCivicPark(c,rand){
  const yieldForLoading=()=>globalThis.scheduler?.yield?globalThis.scheduler.yield():new Promise(resolve=>setTimeout(resolve,0));
  let lastYield=performance.now();
  placeCivicBenches(c);
  const paths=raceDistrict.sites.filter(o=>o.gate && !(o.kind==='art'&&[3,4].includes(o.tile)));
  const inWalk=(x,y,r)=>paths.some(o=>nearRoute(x,y,o.walk??[[o.x,o.y],[o.gate.x,o.gate.y]],r+10));
  // Each specimen occurs exactly once, including the two feature trees already in the landmark plan.
  const speciesWidths=[143,61,94,118,126,71,95,144,77,111,146,86];
  for(let i=0;i<12;i++){
    const tile=13+i,w=speciesWidths[i],r=civicFrames.woodland[civicTreeShape(tile)],h=w*r[3]/r[2];
    for(let j=0;j<45;j++){
      const s=((i+.5)/12+(j%2?-1:1)*Math.ceil(j/2)*.019)*TRACK.length;
      const p=TRACK.pointAt(startDistance+s),sign=(i+j)%2?1:-1,reach=TRACK.halfWidth+119+j%3*34;
      const x=p.x+sign*p.ty*reach,y=p.y-sign*p.tx*reach;
      if(!raceDistrict.free(x,y-h*.5,w*.56,h*.56,18)||inWalk(x,y-h*.4,w*.5))continue;
      const o={kind:'art',tile,x,y,drawWidth:w,drawHeight:h};
      districtScenery.objects.push(o);districtTreeContact(o);raceDistrict.reserve(x,y-h*.45,w*.54,h*.52);break;
    }
  }
  const terrain=document.createElement('canvas').getContext('2d'),trees=[],meadow=[];
  const reserved=raceDistrict.reservations;
  const outerTrees=[],neighbours=new Map();
  const families=[[0,8,14,3,6,12,5,16,17,20,22,27,28,31],[1,15,10,7,2,0,9,18,20,21,25,27,30],[2,11,13,6,4,3,8,16,19,22,23,24,26,28,29]];
  const spacing=48,rows=Math.ceil((H+200)/spacing),cols=Math.ceil((W+160)/spacing);
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const x=-80+(col+(row%2)*.48+(rand()-.5)*.94)*spacing+12*Math.sin(row*.7);
    const y=-14+(row+(rand()-.5)*.91)*spacing+10*Math.cos(col*.45);
    const isOuter=!terrain.isPointInPath(TRACK.path,x,y);
    const d=Math.abs(TRACK.offsetAt(x,y))-TRACK.halfWidth;
    if(d<72)continue;
    const wave=Math.sin(x/258+Math.cos(y/191))+.76*Math.cos(y/215);
    const dense=isOuter&&d>112+20*Math.sin(x/155)+14*Math.cos(y/226);
    if(!dense && rand()>(isOuter?.18:wave>.53?.28:.036)){
      if(rand()<.13 && x>0&&y>0&&x<W&&y<H&&raceDistrict.free(x,y,16,12,18)&&!inWalk(x,y,16))
        meadow.push({kind:'shrub',x,y,size:13+rand()*15,seed:Math.floor(rand()*0x7fffffff)});
      continue;
    }
    const seed=(Math.imul(row*cols+col+1,2654435761)^0x5ad5b369)>>>0;
    const family=families[wave<-.43?1:wave>.64?2:0],first=Math.floor(rand()*family.length);
    const nearby=new Set();
    for(let j=row-2;j<=row;j++)for(let i=col-2;i<=col+2;i++){
      const n=neighbours.get(j*cols+i);
      if(n&&Math.hypot(n.x-x,n.y-y)<106)nearby.add(n.shape);
    }
    const shape=family.map((_,k)=>family[(first+k)%family.length]).find(k=>!nearby.has(k))
      ??civicFrames.woodland.findIndex((_,k)=>!nearby.has(k));
    const h=(dense?105:70)+rand()*(dense?52:34);
    const t=civicTreeForm(x,y,h,shape<0?family[first]:shape,seed);
    // Reserve the entire painted silhouette as well as the root. Check road
    // clearance at the crown centre so the verge doesn't turn into a straight cut.
    const cx=x+(.5-t.root)*t.w-t.lean*h*.5,cy=y-h*.5,hx=t.w*.56+Math.abs(t.lean)*h/2,hy=h*.52;
    if(Math.abs(TRACK.offsetAt(cx,cy))<TRACK.halfWidth+Math.hypot(hx,hy)+15)continue;
    if(reserved.some(o=>Math.abs(cx-o.x)<o.hx+hx+10 && Math.abs(cy-o.y)<o.hy+hy+9))continue;
    if(inWalk(cx,cy,Math.max(hx,hy)))continue;
    trees.push(t);neighbours.set(row*cols+col,t);if(dense)outerTrees.push(t);
    if(d<TRACK.halfWidth+100)districtCollider(x,y,h*.052);
    if(performance.now()-lastYield>14){await yieldForLoading();lastYield=performance.now();}
  }
  trees.sort((a,b)=>a.y-b.y);
  const specimens=[...districtScenery.objects,...raceDistrict.art].filter(o=>civicTreeShape(o.tile)!==undefined);
  for(const o of specimens)o.tree=civicSpecimen(o);
  civicFoliage=prepareCivicFoliage();
  const litter=document.createElement('canvas');litter.width=litter.height=96;
  const bed=litter.getContext('2d'),moss=bed.createRadialGradient(48,48,4,48,48,47);
  moss.addColorStop(0,'#455f43aa');moss.addColorStop(.62,'#526b4980');moss.addColorStop(1,'#5f795400');
  bed.fillStyle=moss;bed.fillRect(0,0,96,96);
  for(const t of outerTrees)c.drawImage(litter,t.x-.72*t.w,t.y-.66*t.h,1.44*t.w,.89*t.h);
  paintCivicTreeShadows(c,[...trees,...specimens.map(o=>o.tree)]);
  for(const t of trees){
    paintCivicTree(c,t);
    if(performance.now()-lastYield>14){await yieldForLoading();lastYield=performance.now();}
  }
  for(const o of civicBenches)paintCivicBench(c,o,true);
  for(const o of civicBenches)paintCivicBench(c,o,false);
  districtScenery.objects.push(...meadow);
}

