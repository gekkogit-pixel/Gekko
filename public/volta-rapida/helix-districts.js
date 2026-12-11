// Art is prepared during loading. Districts, cast shadows and pools are baked
// into the terrain once; spectators and the camera flash remain live.
const helixSprites=new Map();
function helixSprite(name){
  if(helixSprites.has(name))return helixSprites.get(name);
  for(const [sheet,rects] of Object.entries(helixSheets)){
    if(!rects[name])continue;
    const image=helixImages[sheet],box=rects[name];
    if(!image?.naturalWidth)return null;
    const mask=document.createElement('canvas');
    mask.width=Math.min(500,box[2]);mask.height=Math.max(1,Math.round(mask.width*box[3]/box[2]));
    const m=mask.getContext('2d');
    m.drawImage(image,...box,0,0,mask.width,mask.height);
    m.globalCompositeOperation='source-in';
    m.fillStyle='#0a1421';m.fillRect(0,0,mask.width,mask.height);
    const feet=[];
    if(sheet==='paddock'||sheet==='architecture'){
      const pixels=m.getImageData(0,0,mask.width,mask.height).data;
      for(let x=0;x<=mask.width;x+=3){
        const col=Math.min(x,mask.width-1);let y=mask.height-1;
        while(y>mask.height*.80 && pixels[(y*mask.width+col)*4+3]<110)y--;
        feet.push(y>mask.height*.80?{u:col/mask.width,v:(y+1)/mask.height-1}:null);
      }
    }
    const sprite={image,box,mask,feet,ratio:box[3]/box[2]};
    helixSprites.set(name,sprite);return sprite;
  }
  return null;
}
const helixPlantFeet={pine:.17,blackPine:.44,maple:.48,birch:.40,copper:.46,cedar:.52};
const helixInkCache=new Map();
function helixInked(name,art,width){
  const ref=Math.max(16,Math.round(width/8)*8),key=name+'/'+ref;
  if(helixInkCache.has(key))return helixInkCache.get(key);
  const scale=2,ink=1.05*scale,pad=4,tile=document.createElement('canvas');
  const w=ref*scale,h=Math.ceil(w*art.ratio);
  tile.width=w+pad*2;tile.height=h+pad*2;
  const b=tile.getContext('2d');b.imageSmoothingQuality='high';
  for(let k=0;k<8;k++){
    const a=k*Math.PI/4;b.drawImage(art.mask,pad+ink*Math.cos(a),pad+ink*Math.sin(a),w,h);
  }
  b.globalCompositeOperation='source-in';b.fillStyle='#203739';b.fillRect(0,0,tile.width,tile.height);
  b.globalCompositeOperation='destination-in';
  const fade=b.createLinearGradient(0,pad+h-5,0,pad+h+1);
  fade.addColorStop(0,'#000');fade.addColorStop(1,'transparent');b.fillStyle=fade;b.fillRect(0,0,tile.width,tile.height);
  b.globalCompositeOperation='source-over';b.drawImage(art.image,...art.box,pad,pad,w,h);
  const result={tile,pad:pad/w};helixInkCache.set(key,result);return result;
}
const helixTreeFamilies={
  pine:'wind',blackPine:'pine',cedar:'pine',birch:'broad',copper:'warm',maple:'warm',hornbeam:'column',cypress:'column',
  woodOak:'broad',woodCedar:'pine',woodDune:'wind',woodMaple:'warm',woodHornbeam:'broad',woodSpruce:'pine',woodLime:'broad',woodCopper:'warm'
};
const chooseHelixTree=woodlandPicker(260);
function helixPaintTree(c,item,shadow){
  if(!item.tree){
    const {x,y,name,w}=item,family=woodlandSpecies[helixTreeFamilies[name]];
    const id=chooseHelixTree(family,x,y),[,,sw,sh,foot]=woodlandFrames[id];
    const native=helixSheets.botany[name],plantHeight=w*native[3]/native[2];
    const scale=Math.min(w/sw,plantHeight/sh);
    const oldFoot=helixPlantFeet[name]??.5,anchor=item.mirror?1-oldFoot:oldFoot;
    const cx=x+(.5-anchor)*w;
    item.tree={id,x:cx+(foot-.5)*sw*scale,y,w:sw*scale,h:sh*scale};
  }
  const t=item.tree;
  if(!shadow){paintWoodlandTree(c,t);return;}
  const art=woodlandSprite(t.id),height=t.h*item.rise;
  const foot=woodlandContact(t,art);
  paintWoodlandContact(c,t,art,foot,'rgba(12,23,31,.35)');
  if(item.interior)return;
  helixShadeObject(c,t.x,t.y,height,t.w*.85,(m,direction)=>{
    m.save();m.translate(foot.x,foot.y);m.transform(1,0,-direction.x*item.rise,-direction.y*item.rise,0,0);
    m.drawImage(art.mask,-art.foot.u*t.w,-art.foot.v*t.h,t.w,t.h);m.restore();
  });
}
function helixPaintSprite(c,item,shadow){
  if(item.botanical&&!item.low){helixPaintTree(c,item,shadow);return;}
  if(item.model){helixDrawModel(c,item,shadow);return;}
  const {name,x,y,w}=item,art=helixSprite(name);
  if(!art)return;
  if(shadow && name==='rescue'){helixRescueShadow(c,item,art);return;}
  const h=w*art.ratio,anchor=item.mirror?1-(helixPlantFeet[name]??.5):(helixPlantFeet[name]??.5);
  const left=-anchor*w,height=h*(item.rise??.65);
  if(shadow){
    const tree=item.botanical&&!item.low;
    const foot=tree?Math.max(3,w*.049):w*.29;
    helixEllipse(c,x,y-.3,foot,Math.max(1.3,foot*.21),'rgba(12,23,31,.20)');
    if(item.interior)return;
    helixShadeObject(c,x,y,height,w*.85,(m,direction)=>{
      const cast={x:direction.x*height,y:direction.y*height};
      m.save();m.translate(x,y);
      if(art.feet.length){
        const edges=new Path2D();let last;
        for(const sample of art.feet){
          if(!sample){last=null;continue;}
          const p={x:left+(item.mirror?1-sample.u:sample.u)*w,y:sample.v*h};
          if(last){
            edges.moveTo(last.x,last.y);edges.lineTo(p.x,p.y);
            edges.lineTo(p.x-cast.x*p.y/h,-cast.y*p.y/h);
            edges.lineTo(last.x-cast.x*last.y/h,-cast.y*last.y/h);edges.closePath();
          }
          last=p;
        }
        m.fill(edges);
      }
      m.transform(1,0,-cast.x/h,-cast.y/h,0,0);
      if(item.mirror){m.scale(-1,1);m.drawImage(art.mask,-left-w,-h,w,h);}
      else m.drawImage(art.mask,left,-h,w,h);
      m.restore();
    });
    return;
  }
  const {tile,pad}=helixInked(name,art,w),gutter=pad*w;
  c.save();c.translate(x,y);
  if(item.mirror)c.scale(-1,1);
  c.drawImage(tile,(item.mirror?-left-w:left)-gutter,-h-gutter,w+2*gutter,h+2*gutter);c.restore();
}
function helixNightGround(c){
  const g=c.createLinearGradient(0,H,W,0);
  g.addColorStop(0,'#162932');g.addColorStop(.45,'#233b3c');g.addColorStop(1,'#152633');
  c.fillStyle=g;c.fillRect(0,0,W,H);
  // Quiet banks with contours and irregular gravel, away from the racing surface.
  c.save();c.lineCap='round';
  for(let k=-7;k<36;k++){
    const y=k*132;c.beginPath();c.moveTo(-50,y);
    c.bezierCurveTo(W*.27,y-350,W*.60,y+242,W+80,y-100);
    c.strokeStyle='rgba(111,153,131,.044)';c.lineWidth=40;c.stroke();
    c.strokeStyle='rgba(141,168,139,.06)';c.lineWidth=1.6;c.stroke();
  }
  const rand=helixRandom(19035);
  for(let i=0;i<6900;i++){
    const x=rand()*W,y=rand()*H,r=1+rand()*3.2;
    helixEllipse(c,x,y,r,r*.36,i%3?'#45605b44':'#0b1c2580',-.22);
  }
  c.restore();
}
function helixRandom(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function helixPlanDistricts(){
  const random=helixRandom(72593),sites=helixLayout.stands,lamps=helixLayout.lamps;
  const yards=[],plants=[],occupied=[];
  function room(x,y,r){
    if(x<r||x>W-r||y<r||y>H-r||Math.abs(TRACK.offsetAt(x,y))<TRACK.halfWidth*2+r+7)return false;
    if(sites.some(s=>helixReserved(s,x,y,r+10)) || lamps.some(l=>Math.hypot(x-l.x,y-l.y)<r+27))return false;
    return occupied.every(p=>Math.hypot(x-p.x,y-p.y)>p.r+r);
  }
  const services=[
    ['tickets','coffee'],['power','tools'],['marshal','radio'],['tents','coffee'],
    ['media','tools'],['radio','power'],['tickets','tents'],['marshal','tools']
  ];
  for(let i=0;i<26;i++){
    const u=(i+.31)/26;
    let yard;
    for(const advance of [0,.014,-.014])for(const side of i%3?[1,-1]:[-1,1]){
      if(yard)break;
      const gate=TRACK.pointAt((u+advance)*TRACK.length);
      for(const offset of [274,357,447,536]){
        const x=gate.x+gate.ty*side*offset,y=gate.y-gate.tx*side*offset;
        if(!room(x,y,119))continue;
        const angle=Math.atan2(gate.ty,gate.tx)+(side<0?Math.PI:0);
        yard={x,y,angle,kind:i%8,gate,items:[]};yards.push(yard);
        occupied.push({x,y,r:120});
        for(const [j,name] of services[yard.kind].entries()){
          const p=gpLocal(yard,j===0?-45:43,j===0?-3:0);
          const w={tools:37,radio:59,media:72,marshal:48,tents:76,tickets:45,coffee:49,power:51}[name];
          yard.items.push({name,...p,w,angle:yard.angle,model:true});
        }
        break;
      }
    }
  }
  const landmarks=[['fanPlaza',helixLayout.finish],['serviceAwning',helixLayout.pits],
    ['studio',helixLayout.camera],['rescue',helixLayout.terrace]];
  for(const [name,anchor] of landmarks){
    const order=yards.filter(y=>!y.landmark).sort((a,b)=>
      Math.hypot(a.x-anchor.x,a.y-anchor.y)-Math.hypot(b.x-anchor.x,b.y-anchor.y));
    const yard=order[0];if(!yard)continue;
    yard.landmark=name;yard.angle=0;
    // The old awards plaza keeps its original benches, paving and access.
    yard.items=name==='fanPlaza'?[]:[{name,x:yard.x,y:yard.y+16,w:name==='rescue'?164:151,rise:.59}];
  }
  const walks=helixPlanWalks(yards);
  const species=[
    ['pine',132],['blackPine',106],['cedar',102],['birch',121],['copper',132],['maple',48],['hornbeam',51],['cypress',39],
    ['heather',44],['grass',28],['olive',40],['lavender',34]
  ];
  const byName=new Map(),beds=[];
  // Reserve individual mature trees in clearings before packing the canopy.
  // A poor fit can move the planting along the circuit, never shrink the tree.
  for(let i=0;i<16;i++){
    const [name,width]=species[[0,3,4,2,1,7,5,6][i%8]],w=width*(.98+random()*.09);
    const rect=helixSheets.botany[name],h=w*rect[3]/rect[2],foot=helixPlantFeet[name]??.5;
    let planted=false;
    for(const advance of [0,.011,-.011,.027,-.027,.044]){
      const gate=TRACK.pointAt(((i+.35)/16+advance)*TRACK.length);
      for(const flank of i%2?[-1,1]:[1,-1])for(const offset of [245,314,385,456]){
        if(planted)break;
        const x=gate.x+gate.ty*flank*offset,y=gate.y-gate.tx*flank*offset;
        const cx=x+(.5-foot)*w,cy=y-h*.5,r=Math.hypot(w,h)*.48;
        if(!room(cx,cy,r)||!room(x,y,8)||walks.insidePath(cx,cy,r))continue;
        const plant={x,y,name,w,rise:.56,botanical:true};
        plants.push(plant);occupied.push({x:cx,y:cy,r});
        if(!byName.has(name))byName.set(name,[]);byName.get(name).push(plant);
        planted=true;
      }
      if(planted)break;
    }
  }
  const forest=helixWoodland(walks,yards,sites,lamps,plants);
  // An irregular network of small groves alternates with open spectator lawns.
  // Keep companion plantings close, but never repeat the same nearby silhouette.
  for(let k=0;k<2100;k++){
    const x=random()*W,y=random()*H;
    const tree=random()<.70;
    const batch=tree?Math.floor(random()*8):8+Math.floor(random()*4);
    const [name,width]=species[batch],w=width*(.85+random()*.31);
    const box=helixSheets.botany[name],h=w*box[3]/box[2];
    if(forest.occupied(x,y,w,h)||!room(x,y-h*.50,Math.max(w,h)*.36))continue;
    const r=w*(name==='pine'||name==='blackPine'?.81:.66);
    if(!room(x,y,r)||walks.insidePath(x,y,r*.83))continue;
    const twins=byName.get(name)??[],gap=tree?175:100;
    if(twins.some(p=>Math.hypot(x-p.x,y-p.y)<gap))continue;
    const plant={x,y,name,w,mirror:random()<.5,rise:tree?.56:.28,botanical:true,low:!tree};
    plants.push(plant);twins.push(plant);byName.set(name,twins);
    occupied.push({x,y,r:r*.85});
  }
  // Groups follow individual specimens instead of a regular scattering. Each
  // garden has an open side, a planted understory and a varied outline.
  for(const parent of plants.slice()){
    if(parent.w<36||random()>.60)continue;
    const items=[],heading=random()*Math.PI*2;
    for(let j=0;j<5;j++){
      const a=heading+(j-2)*.57,dist=parent.w*(.64+random()*.19);
      const x=parent.x+dist*Math.cos(a),y=parent.y+dist*.87*Math.sin(a);
      const name=['olive','lavender','grass','heather'][(j+Math.floor(random()*4))%4],w=16+random()*18,r=w*.55;
      if(!room(x,y,r)||walks.insidePath(x,y,r)||forest.occupied(x,y,w,w*.6))continue;
      const plant={x,y,name,w,mirror:random()<.5,rise:.29,botanical:true,low:true};
      plants.push(plant);occupied.push({x,y,r});items.push(plant);
    }
    if(items.length>=2)beds.push([parent,...items]);
  }
  return {yards,plants,walks,beds,forest};
}
function helixParkBoundaries(c){
  // Low steel protection along selected spectator/operations boundaries,
  // always outside the playable escape and outside the stands' sightlines.
  c.save();c.lineJoin='round';c.lineCap='round';
  for(const [frac,side,length] of [[.044,-1,205],[.095,1,230],[.208,-1,260],
    [.296,1,158],[.417,-1,190],[.51,1,161],[.617,-1,195],[.735,1,224],[.915,-1,170]]){
    let previous=null;
    for(let s=0;s<=length;s+=11){
      const p=TRACK.pointAt(frac*TRACK.length+s),x=p.x+p.ty*side*176,y=p.y-p.tx*side*176;
      if(Math.abs(TRACK.offsetAt(x,y))<169||helixLayout.stands.some(site=>helixReserved(site,x,y,9))){
        previous=null;continue;
      }
      const base={x,y},top={x,y:y-4.5};
      if(previous){
        helixStroke(c,[previous.base,base],'#1e303b',3.3);
        helixStroke(c,[previous.top,top],'#82929d',2.4);
        helixStroke(c,[{x:previous.top.x,y:previous.top.y+1.8},{x,y:y-2.7}],'#495a69',1.3);
      }
      if(s%33===0){
        helixStroke(c,[base,top],'#506571',2.1);
        if(s%66===0)helixEllipse(c,x,y-4.5,1.6,.9,'#d4b574');
      }
      previous={base,top};
    }
  }
  c.restore();
}
function helixLampBollard(c,x,y){
  helixGlow(c,x,y,15,'rgba(248,194,114,.19)');
  helixEllipse(c,x+1,y,3,1.5,'#182733');
  gpBox(c,x-1.8,y-7,3.6,7,1,'#293c46');
  c.fillStyle='#f6d294';c.fillRect(x-1.3,y-6,2.6,2.5);
}
function helixCrew(c,x,y,color){
  helixShadeObject(c,x,y,6,3.3,(m,v)=>{
    m.lineWidth=3;m.lineCap='round';m.beginPath();m.moveTo(x,y);m.lineTo(x+v.x*6,y+v.y*6);m.stroke();
  });
  helixEllipse(c,x,y-1.5,2.5,2,'#263340');
  helixEllipse(c,x,y-3,3.1,2.4,color);
  helixEllipse(c,x,y-5.4,1.8,2,'#c09b81');
  helixEllipse(c,x,y-6,1.85,1.55,'#555261');
}
function paintHelixYard(c,yard){
  const publicYard=yard.landmark?yard.landmark==='fanPlaza':[0,3,6].includes(yard.kind);
  c.save();c.translate(yard.x,yard.y);c.rotate(yard.angle);
  gpBox(c,-101,-51,202,106,13,publicYard?'#454e59':'#3a4854','#27343e');
  gpBox(c,-97,-47,194,98,10,publicYard?'#525963':'#414b54');
  if(publicYard){
    for(let x=-89;x<95;x+=13)helixStroke(c,[{x,y:-41},{x,y:47}],'#626772',.6);
    for(let y=-37;y<49;y+=14)helixStroke(c,[{x:-92,y},{x:92,y}],'#656974',.65);
    for(const x of [-72,68])for(const y of [22,40]){
      gpBox(c,x-10,y-2,20,4,1,'#af957c','#4b4544');
      c.fillStyle='#273941';c.fillRect(x-8,y+2,2,3);c.fillRect(x+6,y+2,2,3);
    }
    for(let j=0;j<6;j++)gpBox(c,-18+j*6,26,2.6,15,1,'#a09b8a');
  }else{
    for(let k=0;k<9;k++)helixStroke(c,[{x:-81+k*7,y:30},{x:-75+k*7,y:41}],'#c5ac6c',2);
    for(const x of [27,54,81])helixStroke(c,[{x,y:26},{x,y:39},{x:x+12,y:39}],'#b2b9b2',1.1);
    helixStroke(c,[{x:-93,y:-40},{x:90,y:-40},{x:90,y:20}],'#a2a6a4',1.6);
    for(let x=-90;x<91;x+=19)gpBox(c,x-1,-45,2,7,1,'#799095');
  }
  c.restore();
  if(publicYard){
    for(const [x,y,tint] of [[-44,11,'#c39467'],[14,22,'#958da7'],[18,17,'#b7b4a3']]){
      const p=gpLocal(yard,x,y);helixCrew(c,p.x,p.y,tint);
    }
  }
  for(const x of [-87,89]){
    const p=gpLocal(yard,x,44);helixLampBollard(c,p.x,p.y);
  }
}
function helixGardenBeds(c,beds){
  // Low mulch stays under each planting; the grass between stems is visible.
  for(const [, ...understory] of beds)for(const plant of understory){
    c.save();c.translate(plant.x,plant.y-1);c.scale(1,.29);
    const r=plant.w*.49,g=c.createRadialGradient(0,0,r*.3,0,0,r);
    g.addColorStop(0,'rgba(91,81,66,.44)');g.addColorStop(1,'rgba(68,67,55,0)');
    c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);c.restore();
  }
}
function paintHelixDistricts(c,{yards,plants,beds,forest}){
  helixGardenBeds(c,beds);
  for(const yard of yards)paintHelixYard(c,yard);
  const items=[...forest.trees,...plants,...yards.flatMap(y=>y.items)].sort((a,b)=>a.y-b.y);
  for(const item of items)helixPaintSprite(c,item,true);
  for(const item of items)helixPaintSprite(c,item,false);
}
function helixBuilding(c,s){
  const pit=s.kind==='pitHall',control=s.kind==='timing';
  if(!pit){
    const model={name:s.kind,x:s.x,y:s.y,angle:s.angle,w:control?99:181};
    helixDrawModel(c,model,true);helixDrawModel(c,model,false);return;
  }
  const art={name:s.kind,x:s.x,y:s.y+28,
    w:s.width*.98,rise:.54};
  helixPaintSprite(c,art,true);
  if(pit){
    // Each bay has a work box opening towards the track. The pit lane remains
    // free of light towers, their mounts and all service equipment.
    const bw=art.w*.835/8;
    c.save();c.translate(s.x,art.y+5);
    for(let i=0;i<8;i++){
      const x=(i-3.5)*bw;
      helixStroke(c,[{x:x-bw*.40,y:1},{x:x-bw*.40,y:23},{x:x+bw*.40,y:23},{x:x+bw*.40,y:1}],'#c2c4af',1.15);
      gpBox(c,x-6,6,12,9,1.7,'#24313d');
      c.fillStyle='#e9ce96';c.font='bold 7.5px system-ui';c.textAlign='center';c.fillText(String(i+1).padStart(2,'0'),x,13);
    }
    c.restore();
  }
  helixPaintSprite(c,art,false);
  if(pit){
    for(let bay=0;bay<8;bay++){
      const x=art.x+(bay-3.5)*art.w*.835/8;
      c.save();c.translate(x,art.y);c.scale(1,.46);
      helixGlow(c,0,0,18,'rgba(246,188,103,.27)');c.restore();
    }
    for(const [bay,step] of [[1,0],[3,1],[6,0]]){
      const x=art.x+(bay-3.5)*art.w*.835/8;
      helixCrew(c,x+11,art.y+14,step?'#b59679':'#b08b99');
      const item={name:'tools',x:x-14,y:art.y+7,w:13,model:true,angle:s.angle};
      helixPaintSprite(c,item,true);helixPaintSprite(c,item,false);
    }
  }
}
function helixSculpture(c,s){
  const curve=(t,phase,cast)=>{
    const a=t*6.65+phase,r=24-8*t,h=2+69*t;
    return {x:s.x+Math.sin(a)*r+(cast?h*cast.x:0),
      y:s.y+Math.cos(a)*r*.26+(cast?h*cast.y:-h)};
  };
  c.save();c.lineJoin='round';c.lineCap='round';
  helixShadeObject(c,s.x,s.y,71,42,(m,cast)=>{
    const shadow=new Path2D();
    for(const phase of [0,Math.PI]){
      const line=Array.from({length:40},(_,i)=>curve(i/39,phase,cast));
      shadow.moveTo(line[0].x,line[0].y);for(const p of line.slice(1))shadow.lineTo(p.x,p.y);
    }
    m.lineWidth=6;m.lineCap='round';m.stroke(shadow);
  });
  helixEllipse(c,s.x,s.y,42,16,'#777e8d');helixEllipse(c,s.x,s.y-3,42,15.5,'#3e5260');
  helixEllipse(c,s.x,s.y-3,33,11,'#617381');
  for(const phase of [0,Math.PI]){
    const p=curve(0,phase,false);helixEllipse(c,p.x,p.y,6,3,'#2a3846');
  }
  for(let i=0;i<39;i++)for(const phase of Math.cos(i/39*6.65)>0?[0,Math.PI]:[Math.PI,0]){
    const a=curve(i/39,phase,false),b=curve((i+1)/39,phase,false);
    helixStroke(c,[a,b],phase?'#477584':'#6e6487',7);
    helixStroke(c,[{x:a.x-1,y:a.y-1},{x:b.x-1,y:b.y-1}],phase?'#94caca':'#bdb0d0',3.5);
  }
  c.restore();
}
function helixBroadcast(c,site){
  paintPressGround(c,site);
  drawPressPlate(c,site);
}
