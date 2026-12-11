// Baked daylight scenery. Light and vertical elevation remain in world coordinates.
function districtRandom(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function districtLine(c,p,color,width){
  c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.strokeStyle=color;c.lineWidth=width;c.lineJoin='round';c.stroke();
}
function districtPoly(c,p,color,edge){
  c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  c.fillStyle=color;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1.35;c.stroke();}
}
function districtOval(c,x,y,rx,ry,color){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);c.fillStyle=color;c.fill();
}
function districtBox(c,x,y,w,h,color,r=0){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
}
function districtLocal(site,x,y,z=0){
  const cs=Math.cos(site.angle),sn=Math.sin(site.angle);
  return [site.x+cs*x-sn*y,site.y+sn*x+cs*y-z];
}
function districtPlane(c,o,left,back,right,front,z,paint,edge){
  districtPoly(c,[[left,back],[right,back],[right,front],[left,front]].map(([x,y])=>districtLocal(o,x,y,z)),paint,edge);
}
function districtBlock(c,o,x,y,w,d,height,roof,wall){
  const b=[[x,y],[x+w,y],[x+w,y+d],[x,y+d]],top=b.map(([u,v])=>districtLocal(o,u,v,height)),feet=b.map(([u,v])=>districtLocal(o,u,v));
  for(let i=0;i<4;i++){const j=(i+1)%4;if(feet[j][0]>feet[i][0])continue;
    districtPoly(c,[feet[i],feet[j],top[j],top[i]],wall); // exposed face, no black line at its foundation
    districtLine(c,[top[i],feet[i]],wall,1.4);
  }
  districtPoly(c,top,roof,districtPalette.ink);
}
function districtCast(c,o,volumes){
  c.save();c.translate(o.x,o.y);c.rotate(o.angle);
  c.fillStyle='#26352f50';c.fill(structureShadowPath(volumes,o.angle));c.restore();
}
function districtFoot(x,y,w,d,h){
  return [[x,y,h],[x+w,y,h],[x+w,y+d,h],[x,y+d,h]];
}
const districtScenery={objects:[],collision:new Map(),sprites:new Map()};
function districtCollider(x,y,radius){
  const map=districtScenery.collision;
  for(let i=Math.floor((x-radius-50)/160);i<=Math.floor((x+radius+50)/160);i++)
    for(let j=Math.floor((y-radius-50)/160);j<=Math.floor((y+radius+50)/160);j++){
      const key=i+','+j;if(!map.has(key))map.set(key,[]);map.get(key).push({x,y,radius});
    }
}
function districtGroundContacts(x,y){return districtScenery.collision.get(Math.floor(x/160)+','+Math.floor(y/160))??[];}
function districtStripContacts(site,width,depth){
  const r=Math.min(depth*.45,22);
  for(let u=-width/2+r;u<width/2;u+=Math.max(8,1.55*r)){
    const [x,y]=districtLocal(site,u,0);districtCollider(x,y,r);
  }
}
function districtSource(tile){
  if(civic && tile===2)return [civicImages.landmarks,civicFrames.landmarks[0]];
  if(civic && tile===12)return [civicImages.press,civicFrames.press];
  return tile<6?[districtSheet,districtSprites[destinationId][tile]]:[districtExtraSheet,districtExtraSprites[destinationId][tile-6]];
}
function districtSprite(tile){
  const cache=districtScenery.sprites;
  if(cache.has(tile))return cache.get(tile);
  const [sheet,[sx,sy,w,h]]=districtSource(tile);
  const art=document.createElement('canvas');art.width=w;art.height=h;
  const c=art.getContext('2d');c.drawImage(sheet,sx,sy,w,h,0,0,w,h);
  const shadow=document.createElement('canvas');shadow.width=w;shadow.height=h;
  const s=shadow.getContext('2d');s.drawImage(art,0,0);s.globalCompositeOperation='source-in';
  s.fillStyle='#253b33';s.fillRect(0,0,w,h);
  // Use the actual base of a leaning trunk for vehicle contacts.
  const strip=Math.max(8,Math.round(h*.075)),pixels=c.getImageData(0,h-strip,w,strip).data;
  let sum=0,count=0;
  for(let i=0;i<w*strip;i++)if(pixels[i*4+3]>100){sum+=i%w;count++;}
  const entry={art,shadow,footX:count?sum/count/w:.5};cache.set(tile,entry);return entry;
}
const chooseDistrictTree=woodlandPicker(810);
function districtTreeContact(o){
  const root=civic?civicTrunkX[civicTreeShape(o.tile)]:districtSprite(o.tile).footX;
  const x=o.x+(root-.5)*o.drawWidth;
  if(!civic){
    const coast=destinationId==='spaceport';
    const family=coast?(o.tile===4||o.tile===10?woodlandSpecies.wind:woodlandSpecies.broad)
      :o.tile===4?woodlandSpecies.column:o.tile===9?woodlandSpecies.warm:woodlandSpecies.broad;
    const id=chooseDistrictTree(family,x,o.y);
    o.woodland=fitWoodlandTree(id,x,o.y,o.x-o.drawWidth/2,o.y-o.drawHeight,o.x+o.drawWidth/2);
  }
  districtCollider(x,o.y-1,o.drawWidth*.065);
}
function drawDistrictArt(c,left,top,width,height){
  // Only visible illustrations are sampled from the original Full HD sheets.
  // The ground, contact shadows and planting have already been painted once.
  for(const o of districtScenery.objects){
    if(o.kind!=='art')continue;
    const margin=o.tree?o.drawWidth*.16:0;
    if(o.x+o.drawWidth/2+margin<left||o.x-o.drawWidth/2-margin>left+width||o.y<top||o.y-o.drawHeight-margin>top+height)continue;
    if(o.woodland){paintWoodlandTree(c,o.woodland);continue;}
    if(o.tree){paintCivicTree(c,o.tree,left+width/2,top+height/2);continue;}
    const [sheet,rect]=districtSource(o.tile);
    c.drawImage(sheet,...rect,o.x-o.drawWidth/2,o.y-o.drawHeight,o.drawWidth,o.drawHeight);
  }
}
function releaseDistrictMasks(){
  for(const [key,value] of districtScenery.sprites){
    if(destinationId==='tramway' && (key===1||key==='projection1'))continue;
    for(const layer of value.art?[value.art,value.shadow]:[value]){layer.width=0;layer.height=0;}
    districtScenery.sprites.delete(key);
  }
}
// The fountain's ground ellipse is tangent to its visible stone rim.
// A continuous sweep joins it to the upper rim's projection in one shadow mask.
function joinCivicFountainShadow(layer,art,shear){
  const w=art.width,h=art.height,rx=.487*w,ry=.166*h,wall=.36*h;
  layer.setTransform(rx,0,0,ry,w*.5,h*.829);
  layer.beginPath();layer.moveTo(0,0);layer.lineTo(shear*wall/rx,.38*wall/ry);
  layer.strokeStyle='#263830';layer.lineWidth=2;layer.lineCap='round';layer.stroke();
}
function districtIllustration(c,o,shade){
  const {art,shadow}=districtSprite(o.tile),w=o.drawWidth,h=o.drawHeight;
  if(shade){
    // Project the continuous alpha silhouette in one pass. Sweep the feet onto the
    // receiving plane so separated supports stay attached without striping the shadow.
    const key='projection'+o.tile;
    let mask=districtScenery.sprites.get(key);
    if(!mask){
      const sw=shadow.width,sh=shadow.height,base=sh-3;
      const flat=document.createElement('canvas');flat.width=sw+sh;flat.height=sh*2;
      const layer=flat.getContext('2d');
      const shear=(destinationId==='spaceport'&&o.tile===0)?.52:.43;
      const foot=Math.floor(sh*.80);
      for(let i=0;i<=16 && !(civic && o.tile===5);i++){
        const f=i/16,b=1-1.38*f;
        layer.setTransform(1,0,-shear*f,b,shear*base*f,base*(1-b));
        layer.drawImage(shadow,0,foot,sw,sh-foot,0,foot,sw,sh-foot);
      }
      layer.setTransform(1,0,-shear,-.38,shear*base,1.38*base);
      if(civic && o.tile===5){
        // Project only the elevated wheels and their pedestal here. The stone
        // basin has its own ground footprint and must not also be flipped flat.
        const wheelFoot=sh*.91; // ground underneath the sculpture, inside the basin
        layer.setTransform(1,0,-shear,-.38,shear*wheelFoot,1.38*wheelFoot);
        layer.save();layer.beginPath();
        for(const cx of [.334,.664]){
          layer.moveTo((cx+.238)*sw,.253*sh);
          layer.ellipse(cx*sw,.253*sh,.238*sw,.252*sh,0,0,Math.PI*2);
        }
        layer.rect(.255*sw,.446*sh,.493*sw,.178*sh);
        layer.clip();layer.drawImage(shadow,0,0);layer.restore();
        joinCivicFountainShadow(layer,art,shear);
      }else layer.drawImage(shadow,0,0);
      layer.resetTransform();layer.globalCompositeOperation='source-in';layer.fillStyle='#263830';layer.fillRect(0,0,flat.width,flat.height);
      mask=flat;districtScenery.sprites.set(key,mask);
    }
    c.save();c.globalAlpha=.33;c.drawImage(mask,o.x-w/2,o.y-h,w*mask.width/art.width,h*mask.height/art.height);c.restore();
  }else c.drawImage(art,o.x-w/2,o.y-h,w,h);
}
function districtHerbs(c,o,shade){
  const {x,y,size,seed}=o,rand=districtRandom(seed),count=10+seed%6;
  c.save();c.translate(x,y);
  if(shade){districtOval(c,size*.15,size*.10,size*.41,size*.13,'#3449343d');}
  else{
    const colors=destinationId==='velodrome'?['#77955e','#839d63','#9daf70','#adb880']:['#648b71','#729981','#91aa86','#a7b990'];
    for(let j=0;j<count;j++){
      const root=(rand()-.5)*size*.45,tip=root+(rand()-.5)*size*.76,h=(.14+rand()*.41)*size;
      c.fillStyle=colors[j%4];c.beginPath();c.moveTo(root-1,0);c.quadraticCurveTo(root+1,-h*.82,tip,-h);c.quadraticCurveTo(root+3,-h*.3,root+2,.3);c.fill();
      if(j%5===0){districtOval(c,tip,-h,1.1,2.6,'#ccbc89');}
    }
  }
  c.restore();
}
async function districtGround(c){
  const p=districtPalette,rand=districtRandom(destinationId==='velodrome'?419:destinationId==='tramway'?647:982);
  const base=c.createLinearGradient(0,0,W,H);base.addColorStop(0,p.light);base.addColorStop(.55,p.ground);base.addColorStop(1,p.dark);
  c.fillStyle=base;c.fillRect(0,0,W,H);
  districtPavement(c,rand);
  for(let i=0;i<W*H/1050;i++){
    const x=rand()*W,y=rand()*H;c.globalAlpha=.065+rand()*.10;
    districtLine(c,[[x,y],[x+4+rand()*9,y-1.7]],rand()>.5?'#f7eec9':'#567461',1+rand()*1.5);
  }
  c.globalAlpha=1;
  c.strokeStyle=p.edge;c.lineWidth=2*TRACK.halfWidth+36;c.stroke(TRACK.path);
  c.strokeStyle=p.paving;c.lineWidth=2*TRACK.halfWidth+28;c.stroke(TRACK.path);
  for(const s of raceDistrict.sites){
    if(s.kind==='art' && (destinationId==='spaceport'?s.tile>=4:[3,4].includes(s.tile)))continue;
    const point=s.gate;c.save();c.globalAlpha=.85;
    const walk=s.walk??[[s.x,s.y],[point.x,point.y]];
    districtLine(c,walk,p.edge,17);districtLine(c,walk,p.paving,14);c.restore();
  }
  const items=districtScenery.objects;
  if(civic)await plantCivicPark(c,rand);else placeDistrictOutbuildings(c,rand);
  for(const o of raceDistrict.art){
    const tree=(destinationId==='spaceport'?o.tile>=4:[3,4].includes(o.tile));
    if(!tree){
      if(destinationId!=='spaceport'||o.tile!==0){
        districtBox(c,o.x-o.drawWidth*.59,o.y-o.drawWidth*.17,o.drawWidth*1.18,o.drawWidth*.33,p.edge,8);
        districtBox(c,o.x-o.drawWidth*.59+2,o.y-o.drawWidth*.17+2,o.drawWidth*1.18-4,o.drawWidth*.33-4,p.paving,6);
      }
      districtStripContacts(o,o.drawWidth*.80,Math.min(65,o.drawWidth*.25));
    }else districtTreeContact(o);
    items.push(o);
  }
  if(civic)items.push(civicCameraArt(raceDistrict.camera));
  items.sort((a,b)=>a.y-b.y);
}

