// Coastal cutouts use separate atlases for rocks, landmarks and trees. Terrain, stone relief and the bridge deck are
// baked during loading. Only surf, driver silhouettes and race actors animate.
const coastArt=new Image(),coastCliffs=new Image(),coastTrees=new Image();
if(basalt)coastTrees.src='./basalto-arvores-cartoon.webp?v=2';
if(basalt)coastCliffs.src='./basalto-falesias.webp?v=2';
if(basalt)coastArt.src='./basalto-costa.webp?v=2';
const coastFrames=[[291,356],[356,259],[356,308],[356,244],[351,356],[356,290],
  [356,253],[356,297],[180,356],[356,328],[349,356],[356,272],[356,287],[222,356],[356,346],[356,224],[356,298],[356,330],[356,208],[334,356]];
// Source size and measured trunk contact within each packed 300px tile.
const coastTreeFrames=[[292,287,.533,.990],[292,250,.353,.988],[220,292,.478,.990],[292,268,.463,.989],[261,292,.676,.990],[292,198,.250,.985],[288,292,.482,.993],[292,237,.452,.987],[292,270,.458,.989],[292,221,.102,.986],[259,292,.381,.993],[280,292,.417,.990],[292,223,.592,.987],[292,278,.398,.993],[292,249,.612,.988],[292,287,.419,.990],[292,268,.712,.989],[292,248,.452,.988],[223,292,.564,.990],[292,271,.504,.993],[292,271,.442,.989],[292,239,.613,.987],[292,290,.664,.990],[292,212,.444,.986]];
const firstCoastTree=coastFrames.length;
coastFrames.push(...coastTreeFrames);
function isCoastTree(index){return index===4 || index===16 || index>=firstCoastTree;}
function coastTreeRoot(index){
  if(index===4)return [.267,.944];
  if(index===16)return [.152,.957];
  return coastTreeFrames[index-firstCoastTree].slice(2);
}
// Painted at higher resolution than the compact masks used for terrain shadows.
const coastForeground=[];
function coastTreeSource(index){
  const slot=index===4?0:index===16?1:index-firstCoastTree+2;
  const [w,h]=coastFrames[index];
  return [slot%6*464+3,Math.floor(slot/6)*464+3,Math.round(w*1.25),Math.round(h*1.25)];
}
function paintCoastForeground(ctx,left,top,width,height){
  for(const t of coastForeground){
    if(t.x+t.w<left || t.x>left+width || t.y+t.h<top || t.y>top+height)continue;
    ctx.drawImage(t.image,...t.source,t.x,t.y,t.w,t.h);
  }
}
const coastIndex=new Map(),coastSprites=new Map(),coastGhosts=new Map();
let coastDeck;
function coastColliders(x,y){return coastIndex.get(Math.floor(x/192)+','+Math.floor(y/192))??[];}
function coastSolid(x,y,radius){
  const reach=radius+70,ob={x,y,radius};
  for(let j=Math.floor((y-reach)/192);j<=Math.floor((y+reach)/192);j++){
    for(let i=Math.floor((x-reach)/192);i<=Math.floor((x+reach)/192);i++){
      const key=i+','+j;if(!coastIndex.has(key))coastIndex.set(key,[]);
      coastIndex.get(key).push(ob);
    }
  }
}
function coastRandom(){
  let value=0x47bc33;
  return ()=>{value=(Math.imul(value,1664525)+1013904223)>>>0;return value/4294967296;};
}
function coastPath(ctx,points,close=false){
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
  if(close)ctx.closePath();
}
function coastStroke(ctx,points,color,width){
  coastPath(ctx,points);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function coastLand(ctx){
  const shelves=coastShelves();
  const land=[...shelves[0].bank,...shelves[1].bank.slice().reverse()];
  const sea=ctx.createLinearGradient(0,0,W,H);
  sea.addColorStop(0,'#2f596c');sea.addColorStop(.48,'#377883');sea.addColorStop(1,'#305e70');
  ctx.fillStyle=sea;ctx.fillRect(0,0,W,H);
  ctx.save();ctx.lineJoin='round';
  paintCoastShoals(ctx,shelves);
  coastPath(ctx,land,true);
  const upland=ctx.createLinearGradient(W,0,0,H);
  upland.addColorStop(0,'#adb292');upland.addColorStop(.42,'#a7a585');upland.addColorStop(.75,'#a1a78d');upland.addColorStop(1,'#899c86');
  ctx.fillStyle=upland;ctx.fill();ctx.clip();
  // Broad wind-shaped changes in the turf read at driving zoom; details stay local.
  const rng=coastRandom();
  for(let i=0;i<850;i++){
    const x=rng()*W,y=rng()*H,rx=45+rng()*162,ry=rx*(.42+rng()*.2);
    ctx.save();ctx.translate(x,y);ctx.rotate(rng()*.7-.4);ctx.scale(rx,ry);
    const wash=ctx.createRadialGradient(0,0,.12,0,0,1);
    wash.addColorStop(0,i%3?'#647c6838':'#ceb99548');wash.addColorStop(1,'#9aa18b00');
    ctx.fillStyle=wash;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  for(let i=0;i<4900;i++){
    const x=rng()*W,y=rng()*H,r=15+rng()**2*90;
    ctx.fillStyle=['#858e7432','#c0b89434','#e1ceb329','#809b882b','#81877829'][i%5];
    ctx.beginPath();ctx.moveTo(x-r,y);
    ctx.bezierCurveTo(x-r*.15,y-r*.40,x+r*.74,y-r*.45,x+r,y-r*.18);
    ctx.bezierCurveTo(x+r*.6,y-r*.04,x-r*.27,y+r*.32,x-r,y);ctx.fill();
    if(i%2===0){
      ctx.fillStyle=i%4===0?'#717c704a':'#d3c6a991';
      for(let j=0;j<4;j++){const a=x+(rng()-.5)*r,b=y+(rng()-.5)*r*.34;
        ctx.beginPath();ctx.ellipse(a,b,1+rng()*4,.8+rng()*1.8,-.24,0,Math.PI*2);ctx.fill();}
    }
  }
  // A broken basalt shelf separates salt water, column faces and the grass cap.
  for(const {bank:shore,crown,sign} of shelves){
    coastPath(ctx,[...shore,...crown.slice().reverse()],true);ctx.fillStyle='#585e64';ctx.fill();
    for(let i=1;i<shore.length;i++){
      const a=shore[i-1],b=shore[i],c=crown[i],d=crown[i-1];
      const ch=Math.floor(16*rng());
      ctx.fillStyle='rgb('+(80+ch)+','+(86+ch)+','+(91+ch)+')';
      coastPath(ctx,[a,b,c,d],true);ctx.fill();
      if(i%2)coastStroke(ctx,[a,[d[0]+3,d[1]]],'#424f554d',2);
    }
    coastStroke(ctx,crown,'#666e69',5);coastStroke(ctx,crown.map(([x,y])=>[x,y+sign*2.6]),'#bdba98',3);
  }
  ctx.restore();
}
function coastalSprite(index){
  if(coastSprites.has(index))return coastSprites.get(index);
  const [w,h]=coastFrames[index],im=document.createElement('canvas');
  im.width=w;im.height=h;const ink=im.getContext('2d');
  if(isCoastTree(index)){
    ink.drawImage(coastTrees,...coastTreeSource(index),0,0,w,h);
  }else ink.drawImage(index<12?coastArt:coastCliffs,(index%4)*360+2,Math.floor((index%12)/4)*360+2,w,h,0,0,w,h);
  const shadow=document.createElement('canvas');shadow.width=w;shadow.height=h;
  const pen=shadow.getContext('2d');pen.drawImage(im,0,0);pen.globalCompositeOperation='source-in';
  pen.fillStyle='#273b42';pen.fillRect(0,0,w,h);
  const sprite={im,shadow};coastSprites.set(index,sprite);return sprite;
}
function coastDressing(){
  const props=[],bins=new Map(),rng=coastRandom();
  function place(index,x,y,w,marine=false){
    const [sw,sh]=coastFrames[index],h=w*sh/sw;
    const box={index,left:x-w*.52-4,right:x+w*.52+4,top:y-h-4,bottom:y+5};
    const rx=Math.floor(x/250),ry=Math.floor(y/250);
    if(Math.abs(TRACK.offsetAt(x,y-h*.46))<TRACK.halfWidth+Math.hypot(w,h)*.52+12 ||
      inRaceFacility(x,y-h*.45,Math.max(w,h)+18) || insideFinishStand(x,y-h*.45,Math.max(w,h)*.56+12))return false;
    if(!marine && (coastIsWater(x,y)||coastIsWater(x,y-h*.23)))return false;
    for(let row=ry-2;row<=ry+2;row++)for(let col=rx-2;col<=rx+2;col++)
      for(const p of bins.get(col+','+row)??[])if(box.left<p.right && box.right>p.left && box.top<p.bottom && box.bottom>p.top || p.index===index && Math.abs(box.left-p.left)<(index===17?320:165) && Math.abs(box.bottom-p.bottom)<(index===17?300:145))return false;
    const key=rx+','+ry;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(box);
    props.push({index,x,y,w,h,marine});
    return true;
  }
  function landmark(index,along,side,size,setback){
    const p=TRACK.pointAt(startDistance+along);
    for(const delta of [0,40,-40,80,-80,130,-130,200,-200,310,-310]){
      for(const extra of [0,45,95,145]){
        const x=p.x+p.ty*side*(setback+extra)+p.tx*delta,y=p.y-p.tx*side*(setback+extra)+p.ty*delta;
        if(place(index,x,y,size))return;
      }
    }
  }
  landmark(8,45,-1,94,392);landmark(9,-375,-1,124,298);
  landmark(2,6950,1,273,312);landmark(0,12400,-1,200,261);
  landmark(10,3600,1,248,280);landmark(2,15500,-1,200,286);
  // Each sector has its own cluster types: organ pipes, talus, headland pines and heath.
  const distr=[[0,1,7,10,12,19,6],[4,16,11,5,15,17,3],[1,6,3,10,12,14,19],[4,16,5,11,15,6,17]];
  for(let i=0;i<1120;i++){
    const x=rng()*W,y=rng()*H;
    const sector=Math.floor((Math.sin(x/675+y/580)+Math.cos(y/420-x/830)+2)*.999)%4;
    if(coastIsWater(x,y)){
      const shore=coastGeology(),u=Math.min(shore.north.length-1,Math.floor(x/12));
      if(Math.min(Math.abs(y-shore.north[u][1]),Math.abs(y-shore.south[u][1]))<110 && rng()<.42)
        place([0,7,13,18,19][Math.floor(rng()*5)],x,y,43+rng()*77,true);
      continue;
    }
    const types=distr[sector];
    for(let j=0;j<4+Math.floor(rng()*4);j++){
      let n=types[Math.floor(rng()*types.length)];
      if(n===17 && rng()>.24)n=[3,6,11,15,19][Math.floor(rng()*5)];
      const w=([140,110,189,67,105,33,64,51,100,120,136,39,146,61,171,51,117,47,59,75][n])*(.68+rng()*.69);
      place(n,x+(rng()-.5)*210,y+(rng()-.5)*156,w);
    }
  }
  const settled=settleCoastalProps(props);
  if(coastTrees.naturalWidth)variateCoastTrees(settled);
  return settled;
}
function variateCoastTrees(props){
  const types=[4,16,...coastTreeFrames.map((_,i)=>i+firstCoastTree)];
  const rng=coastRandom();
  for(let i=types.length-1;i>0;i--){
    const j=Math.floor(rng()*(i+1));[types[i],types[j]]=[types[j],types[i]];
  }
  let tree=0;
  for(const p of props){
    if(!isCoastTree(p.index))continue;
    p.index=types[tree++%types.length];
    const [w,h]=coastFrames[p.index],scale=Math.min(p.w/w,p.h/h);
    p.w=w*scale;p.h=h*scale;
  }
}
function settleCoastalProps(props){
  const fixed=[],moving=[];
  for(const p of props){
    // Only flat tide stones and kelp-covered reefs have a marine waterline.
    p.marine=p.marine && (p.index===7 || p.index===18);
    const [lo,hi]=coastPlacementRange(p,p.x);
    if(p.y>=lo && p.y<=hi && !overlapsCoastSite(p.x,p.y,p))fixed.push(p);
    else moving.push(p);
  }
  // Keep all already valid placements. Search along the same headland for
  // the closest free support when a full sprite would cross a cliff face.
  // Reserve the larger footprints first, including the seabird perches.
  moving.sort((a,b)=>(b.index===13)-(a.index===13) || b.w*b.h-a.w*a.h);
  for(const p of moving){
    let best=null,cost=Infinity;
    for(let step=0;step<=42;step++){
      const delta=step*32;if(delta*delta>=cost)break;
      for(const shift of step?[-delta,delta]:[0]){
        const x=p.x+shift;if(x<p.w/2 || x>W-p.w/2)continue;
        const [lo,hi]=coastPlacementRange(p,x);if(lo>hi)continue;
        const y0=Math.max(lo,Math.min(hi,p.y));
        const inward=p.marine?(lo===-Infinity?-1:1):(y0>=p.y?1:-1);
        for(const offset of [0,32,72,125,200,290,390,510]){
          const y=y0+offset*inward,distance=shift*shift+(p.y-y)**2;
          if(distance>=cost || y<lo || y>hi || y<0 || y>H)continue;
          if(Math.abs(TRACK.offsetAt(x,y-p.h*.46))<TRACK.halfWidth+Math.hypot(p.w,p.h)*.52+12 ||
             inRaceFacility(x,y-p.h*.45,Math.max(p.w,p.h)+18) || insideFinishStand(x,y-p.h*.45,Math.max(p.w,p.h)*.56+12))continue;
          if(overlapsCoastSite(x,y,p))continue;
          if(fixed.some(q=>Math.abs(x-q.x)<(p.w+q.w)*.52+8 && y-p.h-9<q.y && y+9>q.y-q.h))continue;
          best={...p,x,y};cost=distance;
        }
      }
    }
    if(best)fixed.push(best);
  }
  return fixed.sort((a,b)=>a.y-b.y);
}
function inkCoastProp(ctx,p){
  ctx.drawImage(coastalSprite(p.index).im,p.x-p.w/2,p.y-p.h,p.w,p.h);
}
function coastCast(ctx,{index,x,y,w,h}){
  const sprite=coastalSprite(index);
  if(!sprite.cast)sprite.cast=coastPropCast(sprite,index);
  ctx.save();ctx.globalAlpha=.35;
  ctx.drawImage(sprite.cast,x-w/2,y-h,sprite.cast.width*w/sprite.im.width,sprite.cast.height*h/sprite.im.height);
  ctx.restore();
}
async function prepareCoast(ctx){
  coastLand(ctx);const props=coastDressing();
  const land=props.filter(p=>!p.marine);
  basaltSurf.setReefs(props.filter(p=>p.marine));
  ctx.save();
  const [north,south]=coastShelves();
  coastPath(ctx,[...north.crown,...south.crown.slice().reverse()],true);ctx.clip();
  for(const p of land)coastCast(ctx,p);
  ctx.restore();
  await new Promise(r=>setTimeout(r,0));
  coastIndex.clear();
  coastForeground.length=0;
  for(const p of land){
    const {index,x,y,w,h}=p;
    if(isCoastTree(index)){
      coastForeground.push({image:coastTrees,source:coastTreeSource(index),x:x-w/2,y:y-h,w,h});
    }else if(coastRockFormations.has(index)){
      // These silhouettes carry a subpixel line at racing zoom. Sample the
      // original cutout just once instead of magnifying a baked terrain pixel.
      const image=coastalSprite(index).im;
      coastForeground.push({image,source:[0,0,image.width,image.height],x:x-w/2,y:y-h,w,h});
    }else inkCoastProp(ctx,p);
    if([5,7,11,15,18].includes(index))continue;
    if(isCoastTree(index)){
      const [u,v]=coastTreeRoot(index);
      coastSolid(x+(u-.5)*w,y+(v-1)*h,w*.095);
    }else if(index===8)coastSolid(x,y-h*.09,w*.28);
    else for(const side of [-1,1])coastSolid(x+side*w*.20,y-h*.18,w*.23);
  }
  coastDeck=buildCoastDeck();
}
function createDeckCanvas(){
  const result=document.createElement('canvas');
  result.width=Math.ceil((crossing.halfWidth+24)*2);result.height=Math.ceil((crossing.halfSpan+12)*2);
  return result;
}
function buildCoastDeck(){
  const tile=createDeckCanvas(),c=tile.getContext('2d'),w=crossing.halfWidth,h=crossing.halfSpan;
  c.translate(tile.width/2,tile.height/2);
  c.fillStyle='#414f55';c.fillRect(-w,-h,w*2,h*2);
  const surface=c.createLinearGradient(-w,0,w,0);surface.addColorStop(0,'#5c6b70');surface.addColorStop(.55,'#56656a');surface.addColorStop(1,'#49585e');
  c.fillStyle=surface;c.fillRect(2-w,-h,w*2-4,h*2);
  for(const edge of [-h+3,h-4]){c.fillStyle='#34454b';c.fillRect(4-w,edge,2*w-8,2);c.fillStyle='#869192';c.fillRect(4-w,edge+2,2*w-8,1);}
  for(const s of [-1,1]){
    const rail=s*(w-1);
    c.fillStyle='#99a29e';c.fillRect(s*w-4,-h,8,2*h);
    c.fillStyle='#42565c';c.fillRect(rail-3,-h,6,2*h);
    c.fillStyle='#e7d4aa';c.fillRect(rail-2.5,-h,3.5,2*h);
    for(const side of [-1,1]){
      const foot=side*(h-10);
      c.fillStyle='#495154';c.fillRect(rail-8,foot-12,17,25);
      c.fillStyle='#8b9190';c.fillRect(rail-9,foot-14,15,24);
      c.fillStyle='#d4c5a6';c.fillRect(rail-9,foot-14,14,5);
    }
    c.fillStyle='#c4d0c5';c.fillRect(s*(w-8)-1,-h,2,2*h);
    for(let y=-h+7;y<h;y+=24){
      c.fillStyle='#425358';c.fillRect(rail-4,y,9,7);
      c.fillStyle='#c4bea7';c.fillRect(rail-4,y,7,4);
    }
  }
  return tile;
}
function isOverCoastBridge(car){
  return crossing.layer(car.progress)===1 && Math.abs(car.x-crossing.x)<crossing.halfWidth+68 && Math.abs(car.y-crossing.y)<crossing.halfSpan+65;
}
function paintCoastApproach(ctx){
  const {x,y,halfWidth:w,halfSpan:h}=crossing;
  ctx.save();ctx.translate(x,y);
  const shadow=ctx.createLinearGradient(0,-h,0,h);shadow.addColorStop(0,'#35454c00');shadow.addColorStop(.26,'#26384251');shadow.addColorStop(.74,'#26384251');shadow.addColorStop(1,'#35454c00');
  ctx.fillStyle=shadow;ctx.fillRect(-w+11,-h+16,2*w+14,2*h);
  // Each exposed footing casts from the same corners as its basalt blocks.
  const abutmentCast=structureShadowPath([roofFootprint(-14,-21,15,20,17)]);
  for(const side of [-1,1])for(const end of [-1,1]){
    const bx=side*(w+3),by=end*(h-18);
    ctx.save();ctx.translate(bx,by);ctx.fillStyle='#34464b68';ctx.fill(abutmentCast);ctx.restore();
    for(let row=0;row<3;row++){
      const j=by-21+row*14;
      ctx.fillStyle=['#7b817b','#717978','#676f70'][row];ctx.fillRect(bx-14,j,29,13);
      ctx.fillStyle='#a5a89c';ctx.fillRect(bx-14,j,29,2);
      ctx.fillStyle='#5a6565';ctx.fillRect(bx+(row%2?5:-5),j+2,1.5,11);
    }
  }
  for(const pos of [-w-67,w+57]){
    ctx.save();ctx.translate(pos,0);ctx.strokeStyle='#efe5c4';ctx.lineWidth=3;ctx.lineJoin='round';
    coastPath(ctx,[[-6,-6],[1,0],[-6,6]]);ctx.stroke();ctx.restore();
  }
  ctx.restore();
}
function coastCarGhost(ctx,driver){
  const art=carArt.get(driver.carModel)??carArt.get(OverdriveCars.defaultModel);
  if(!art)return;
  if(!coastGhosts.has(art.id)){
    const sprite=document.createElement('canvas');sprite.width=art.image.naturalWidth+12;sprite.height=156;
    const mask=document.createElement('canvas');mask.width=art.image.naturalWidth;mask.height=144;
    const m=mask.getContext('2d');m.drawImage(art.image,0,0,mask.width,144);m.globalCompositeOperation='source-in';
    m.fillStyle='#fff4d2';m.fillRect(0,0,mask.width,144);
    const brush=sprite.getContext('2d');
    for(let i=0;i<8;i++)brush.drawImage(mask,6+4*Math.cos(i*Math.PI/4),6+4*Math.sin(i*Math.PI/4));
    m.fillStyle='#39747a';m.fillRect(0,0,mask.width,144);brush.drawImage(mask,6,6);
    brush.fillStyle='#fff4d2';coastPath(brush,[[sprite.width/2,32],[sprite.width/2+8,50],[sprite.width/2-8,50]],true);brush.fill();
    coastGhosts.set(art.id,sprite);
  }
  const sprite=coastGhosts.get(art.id),k=art.length/144;
  ctx.save();ctx.translate(driver.x,driver.y);ctx.rotate(driver.a+Math.PI/2);
  ctx.drawImage(sprite,-sprite.width*k/2,-sprite.height*k/2,sprite.width*k,sprite.height*k);ctx.restore();
}
function drawCoastCrossing(ctx,drivers,elapsed){
  const {x,y,halfWidth:w,halfSpan:h}=crossing;
  ctx.drawImage(coastDeck,x-coastDeck.width/2,y-coastDeck.height/2);
  ctx.save();ctx.beginPath();ctx.rect(x-w,y-h,w*2,h*2);ctx.clip();
  skidTrails.draw(ctx,true,x-w,y-h,w*2,h*2);ctx.restore();
  ctx.save();ctx.beginPath();ctx.rect(x-w-4,y-h,2*w+8,2*h);ctx.clip();
  for(const car of drivers)if(!isRetired(car) && crossing.layer(car.progress)===-1 &&
    Math.abs(car.x-x)<w+64 && Math.abs(car.y-y)<h+52){
    ctx.save();ctx.globalAlpha*=raceCarOpacity(car,elapsed);
    coastCarGhost(ctx,car);ctx.restore();
  }
  ctx.restore();
  for(const car of drivers)if(!isRetired(car) && isOverCoastBridge(car)){
    paintCar(ctx,car,elapsed);
  }
}
function paintCoastMapBridge(ctx,scale){
  const {x,y}=crossing,half=3.4/scale;
  coastStroke(ctx,[[x,y-half],[x,y+half]],'#213738',5.6/scale);
  coastStroke(ctx,[[x,y-half],[x,y+half]],'#e5bc80',2.5/scale);
}
