// Inked scenery stays upright in world space. The static terrain pass also
// projects the silhouettes onto the sand from the common upper-left light.
const canyonArt = {
  geology: {cols:4, tile:360, frames:[[356,265],[356,355],[356,253],[356,261],[356,262],[356,306],[356,302],[356,277],[356,283],[356,276],[356,194],[356,194]]},
  stones: {cols:4, tile:288, frames:[[284,172],[284,229],[284,176],[284,224],[284,212],[284,175],[284,217],[284,197],[284,214],[284,248],[284,204],[284,218]]},
  flora: {cols:4, tile:288, frames:[[284,217],[284,279],[284,248],[284,280],[215,284],[284,256],[284,232],[284,269],[284,220],[240,284],[284,237],[284,225],[284,213],[284,228],[265,284],[284,222]]},
  canopy: {cols:4, tile:288, frames:[[284,191],[284,192],[284,218],[284,241],[247,284],[284,210],[284,250],[284,260],[284,222],[284,279],[284,233],[284,239],[284,242],[284,212],[284,255],[284,233]]},
  scrub: {cols:4, tile:288, frames:[[284,255],[284,271],[284,263],[220,284],[203,284],[284,230],[284,259],[274,284],[284,238],[280,284],[284,241],[284,239],[284,255],[284,258],[284,278],[284,243]]},
  sites: {cols:2, tile:416, frames:[[412,380],[233,412],[412,311],[412,392]]},
  photographer: {cols:1, tile:540, pad:0, frames:[[385,540]], lift:[.34]},
  pressdeck: {cols:1, tile:680, pad:0, frames:[[680,458]]},
  ground: {cols:3, tile:396, frames:[[392,293],[392,329],[392,307],[392,330],[392,285],[392,319]]},
};
canyonArt.geology.detail={frames:[
  [3,3,761,578],[770,3,764,771],[1540,3,761,553],[3,780,763,571],
  [772,780,763,574],[1541,780,746,671],[3,1457,742,662],[751,1457,768,616]
]};
canyonArt.stones.detail={frames:[
  [3,3,624,379],[633,3,621,493],[1260,3,623,389],[3,502,623,492],
  [632,502,616,466],[1254,502,622,387],[3,1000,625,469],[634,1000,625,436],
  null,[3,1475,618,534],[627,1475,620,445],[1253,1475,619,474]
]};
const plantSheets=[canyonArt.flora,canyonArt.canopy,canyonArt.scrub];
const canopySpecies=[0,1,2,3,15];
const lushTreeSpecies=new Set([0,1,3,15]);
const canyonTreeAtlas={};
for(const [row,sheet] of plantSheets.entries()){
  const frames=[];
  for(const [col,index] of canopySpecies.entries()){
    const [w,h]=sheet.frames[index];
    frames[index]=[col*492+3,row*492+3,Math.round(w*1.6875),Math.round(h*1.6875)];
  }
  sheet.detail={frames,canopy:true,get image(){return canyonTreeAtlas.image;}};
}
const canyonImages = serpentina ? [...Object.entries(canyonArt),['arvores-cartoon',canyonTreeAtlas],
  ['crags-hd',canyonArt.geology.detail],['boulders-hd',canyonArt.stones.detail]].map(([name,sheet])=>{
  sheet.image=new Image();
  sheet.image.src='./serpentina-'+name+'.webp?v=5';
  return sheet.image;
}) : [];

function canyonStamp(ctx,sheet,index,x,y,width,height,anchorX=.5,anchorY=.5,image=sheet.image){
  const left=x-anchorX*width,top=y-anchorY*height;
  const detail=image===sheet.image && (sheet.detail?.canopy || width>=105) && sheet.detail?.frames[index];
  if(detail){
    // The new masters already carry one fine, painted contour.
    ctx.drawImage(sheet.detail.image,...detail,left,top,width,height);
    return;
  }
  const [sw,sh]=sheet.frames[index];
  const inset=sheet.pad??2;
  const sx=(index%sheet.cols)*sheet.tile+inset,sy=Math.floor(index/sheet.cols)*sheet.tile+inset;
  ctx.drawImage(image,sx,sy,sw,sh,left,top,width,height);
}

function readCactusContours(ink,sheet){
  const contours={};
  for(const index of [5,6]){
    const [w,h]=sheet.frames[index];
    const pixels=ink.getImageData(index%sheet.cols*sheet.tile+2,Math.floor(index/sheet.cols)*sheet.tile+2,w,h).data;
    const edge=[];
    for(let x=0;x<w;x+=2){
      let top=0,bottom=h-1;
      while(top<h && pixels[(top*w+x)*4+3]<96)top++;
      while(bottom>=top && pixels[(bottom*w+x)*4+3]<96)bottom--;
      edge.push(top>bottom?null:[x/w,(bottom+1)/h,(bottom+1-top)/h]);
    }
    contours[index]=edge;
  }
  return contours;
}

function prepareCanyonShadowMasks(){
  for(const sheet of Object.values(canyonArt)){
    if(sheet===canyonArt.ground || sheet===canyonArt.pressdeck)continue;
    const mask=document.createElement('canvas');
    mask.width=sheet.image.naturalWidth;mask.height=sheet.image.naturalHeight;
    const ink=mask.getContext('2d');
    ink.drawImage(sheet.image,0,0);
    if(sheet===canyonArt.geology || sheet.detail?.canopy){
      // Project the same silhouette the player sees on the track.
      for(const [i,source] of sheet.detail.frames.entries()){
        if(!source)continue;
        const x=i%sheet.cols*sheet.tile+2,y=Math.floor(i/sheet.cols)*sheet.tile+2;
        const [w,h]=sheet.frames[i];
        ink.clearRect(x,y,w,h);
        ink.drawImage(sheet.detail.image,...source,x,y,w,h);
        if(sheet.detail.canopy){
          sheet.trunkFeet??=[];
          sheet.trunkFeet[i]=measureTreeFoot(ink,x,y,w,h);
        }
      }
    }
    ink.globalCompositeOperation='source-in';
    ink.fillStyle='#553e46';ink.fillRect(0,0,mask.width,mask.height);
    sheet.shadow=mask;
    if(plantSheets.includes(sheet))sheet.cactusEdges=readCactusContours(ink,sheet);
    if(sheet===canyonArt.geology){
      // Sample the actual toe of each column of rock. This includes the small
      // stones in front of a spire, but excludes the underside of a high cap.
      const feet=document.createElement('canvas');feet.width=mask.width;feet.height=mask.height;
      const base=feet.getContext('2d'),data=ink.getImageData(0,0,mask.width,mask.height);
      const contact=base.createImageData(mask.width,mask.height);
      for(const [i,[sw,sh]] of sheet.frames.entries()){
        const left=i%sheet.cols*sheet.tile+2,top=Math.floor(i/sheet.cols)*sheet.tile+2;
        for(let u=0;u<sw;u++){
          let lowest=sh-1;
          const alphaAt=v=>4*((top+v)*mask.width+left+u)+3;
          while(lowest>=0 && data.data[alphaAt(lowest)]<95)lowest--;
          if(lowest<sh*.68)continue;
          for(let v=Math.max(0,lowest-Math.ceil(sh*.13));v<=lowest;v++){
            const k=alphaAt(v);
            contact.data[k-3]=78;contact.data[k-2]=53;contact.data[k-1]=43;
            contact.data[k]=data.data[k];
          }
        }
      }
      base.putImageData(contact,0,0);sheet.feet=feet;
    }
  }
}

function releaseCanyonShadowMasks(){
  for(const sheet of Object.values(canyonArt)){
    if(!sheet.shadow)continue;
    sheet.shadow.width=1;
    delete sheet.shadow;
    if(sheet.feet){sheet.feet.width=1;delete sheet.feet;}
    delete sheet.cactusEdges;
  }
}

// Cross sections measured in the ground plane: centre, two radii, elevation.
// Each shaft, cap and loose boulder has its own foot. Their shadows join on
// the sand without darkening twice where they overlap.
function cragSections(index){
  function stack(x,y,r,height){
    return [[x,y,r*.82,.077,0],[x,y-.025,r*.43,.049,height*.42],
      [x,y-.045,r*.45,.053,height*.77],[x,y-.045,r,.080,height*.92],
      [x,y-.054,r*.80,.060,height]];
  }
  function boulder(x,y,r,h){
    return [[x,y,r,.055,0],[x+r*.08,y-.025,r*.80,.050,h*.63],
      [x+r*.22,y-.048,r*.42,.037,h]];
  }
  // Each ledge contributes its full face to the cast, including the right rim.
  if(index===0)return [[
    [.50,.864,.494,.128,0],[.49,.848,.445,.108,.27],
    [.49,.839,.434,.098,.31],[.49,.818,.358,.091,.33],
    [.50,.795,.333,.081,.55],[.50,.786,.316,.066,.59],
    [.51,.765,.243,.060,.61],[.51,.744,.223,.057,.83]
  ]];
  if(index===5)return [stack(.18,.882,.173,.53),stack(.501,.895,.253,1.02),
    stack(.848,.87,.150,.49),boulder(.34,.952,.125,.16),boulder(.71,.943,.15,.22)];
  if(index===1)return [[ [.48,.875,.48,.108,0],[.57,.84,.344,.082,.35],
    [.73,.815,.195,.060,.68],[.879,.78,.058,.034,1.02] ]];
  if(index===7)return [
    [[.43,.88,.42,.091,0],[.51,.86,.28,.07,.30],[.62,.83,.15,.049,.60],[.69,.81,.040,.026,.78]],
    [[.68,.86,.22,.081,0],[.71,.85,.16,.057,.46],[.82,.81,.063,.043,.98]],
    [[.18,.91,.16,.07,0],[.26,.87,.065,.043,.29],[.29,.86,.018,.022,.40]],
    boulder(.59,.948,.11,.15),boulder(.77,.915,.14,.25),boulder(.90,.905,.095,.14)];
  return null;
}

function paintCragShadow(ctx,sections,x,y,w,h,ax,ay){
  const path=new Path2D();
  function sectionRing([u,v,rx,ry,z]){
    const points=[];
    for(let i=0;i<16;i++){
      const t=i*Math.PI/8;
      points.push([x+(u-ax+rx*Math.cos(t))*w+z*h*SUN_SHADOW.x,
        y+(v-ay+ry*Math.sin(t))*h+z*h*SUN_SHADOW.y]);
    }
    return points;
  }
  function convexFace(points){
    points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    function chain(ordered){
      const result=[];
      for(const p of ordered){
        while(result.length>1){
          const a=result[result.length-2],b=result[result.length-1];
          if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
          result.pop();
        }
        result.push(p);
      }
      result.pop();return result;
    }
    const hull=chain(points).concat(chain(points.reverse()));
    path.moveTo(...hull[0]);for(let i=1;i<hull.length;i++)path.lineTo(...hull[i]);
    path.closePath();
  }
  for(const solid of sections){
    let prev=sectionRing(solid[0]);
    for(const level of solid.slice(1)){
      const next=sectionRing(level);convexFace([...prev,...next]);prev=next;
    }
  }
  ctx.save();ctx.fillStyle='rgba(83,54,49,.34)';ctx.filter='blur(1.7px)';ctx.fill(path);ctx.restore();
}

// Side profiles follow the exposed sandstone edges in the artwork. Coordinates
// are fractions of its painted width/height. Only the vertical part of a
// leaning slab's apparent rise displaces its cast in the sun direction.
function paintSandstoneProfile(ctx,index,x,y,w,h,ax,ay){
  const cast=new Path2D();
  function extrude(outline,baseline,verticalFraction,depth){
    const face=new Path2D();
    for(const [i,[u,v]] of outline.entries()){
      const z=Math.max(0,baseline-v)*verticalFraction*h;
      const px=x+(u-ax)*w+SUN_SHADOW.x*z,py=y+(v-ay)*h+(1+SUN_SHADOW.y)*z;
      if(i===0)face.moveTo(px,py);else face.lineTo(px,py);
    }
    face.closePath();
    // Sweep the profile back through the depth of the slab. A single fill
    // keeps intersecting faces at the same opacity and preserves the archway.
    const steps=Math.ceil(depth*h);
    for(let i=0;i<=steps;i++)
      cast.addPath(face,new DOMMatrix().translate(0,-depth*h*i/steps));
  }
  if(index===6){
    // The back blade recedes into the sand plane as it leans. Its tip lands
    // to the right of the front two in a short fan, with a shared broad base.
    extrude([[.015,.94],[.085,.69],[.34,.32],[.45,.22],[.48,.22],
      [.66,.065],[.81,.008],[.83,.014],[.77,.28],[.64,.55],[.54,.88],[.40,.96]],.94,.725,.085);
    extrude([[.233,.96],[.344,.72],[.51,.59],[.645,.48],[.825,.408],
      [.892,.414],[.875,.475],[.76,.715],[.59,.935],[.44,.976]],.96,.68,.075);
    extrude([[.56,.968],[.65,.82],[.77,.716],[.90,.637],[.973,.627],
      [.993,.647],[.956,.755],[.85,.923],[.77,.97]],.973,.62,.058);
  }else{
    // One continuous stone vault. Trace the outside, then return through the
    // underside between the feet so the thick lintel and both haunches cast.
    extrude([[.007,.948],[.048,.77],[.101,.70],[.103,.51],[.152,.417],
      [.16,.285],[.218,.207],[.325,.156],[.397,.084],[.54,.026],
      [.656,.013],[.739,.05],[.776,.146],[.885,.215],[.904,.266],
      [.876,.396],[.875,.519],[.918,.599],[.924,.721],[.984,.852],
      [.991,.954],[.876,.987],[.706,.978],[.602,.93],[.614,.85],
      [.654,.796],[.674,.647],[.655,.542],[.608,.465],[.541,.413],
      [.472,.430],[.401,.489],[.348,.566],[.316,.665],[.321,.756],
      [.350,.822],[.374,.939],[.305,.98],[.173,.988],[.07,.978]],.97,.76,.090);
  }
  ctx.save();ctx.fillStyle='rgba(83,54,49,.34)';ctx.filter='blur(1.7px)';ctx.fill(cast);ctx.restore();
}

function canyonShadow(ctx,sheet,index,x,y,w,h,anchorX,anchorY){
  if(sheet===canyonArt.geology){
    if(w>95){
      ctx.save();ctx.globalAlpha*=.22;
      const d=h*.042;
      canyonStamp(ctx,sheet,index,x+SUN_SHADOW.x*d,y+d,w,h,anchorX,anchorY,sheet.feet);
      ctx.restore();
    }
    if(index===4 || index===6){paintSandstoneProfile(ctx,index,x,y,w,h,anchorX,anchorY);return;}
    const sections=cragSections(index);
    if(sections){paintCragShadow(ctx,sections,x,y,w,h,anchorX,anchorY);return;}
  }
  // Both winch houses are baked with the cableway in one cast silhouette.
  if(sheet===canyonArt.sites && index===0)return;
  if(sheet===canyonArt.sites && index===3){
    // Ground plan, not a reflection of the illustrated front elevation.
    const world=shape=>shape.map(([u,v,z])=>[(u-anchorX)*w,(v-anchorY)*h,z*h]);
    ctx.save();ctx.translate(x,y);
    ctx.save();ctx.translate((.51-anchorX)*w,(.83-anchorY)*h);
    ctx.scale(w*.48,h*.23);
    const shade=ctx.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,'rgba(83,57,48,.19)');shade.addColorStop(1,'rgba(83,57,48,0)');
    ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
    const feet=[[.062,.965],[.493,.48],[.941,.973]],heights=[.29,.36,.28];
    const poles=feet.map(([u,v],i)=>world(roofFootprint(u-.024,v-.019,u+.024,v+.019,heights[i])));
    // The three corners of the fabric are tied to the posts. Each edge
    // bows inward and sags between its ties, as in the painted canopy.
    const cloth=[];
    for(let i=0;i<3;i++){
      const j=(i+1)%3;
      for(let k=0;k<9;k++){
        const t=k/9,bow=Math.sin(t*Math.PI);
        const u=feet[i][0]*(1-t)+feet[j][0]*t,v=feet[i][1]*(1-t)+feet[j][1]*t;
        cloth.push([u+(.5-u)*.11*bow,v+(.83-v)*.13*bow,
          heights[i]*(1-t)+heights[j]*t-.042*bow]);
      }
    }
    // Clay jars sit on the sand, independent of the shade sail.
    const jar=(cx,cy,rx,ry,height)=>Array.from({length:14},(_,i)=>{
      const a=i*Math.PI/7;return [cx+rx*Math.cos(a),cy+ry*Math.sin(a),height];
    });
    paintStructureShadow(ctx,[...poles,world(jar(.35,.95,.089,.042,.105)),
      world(jar(.495,.976,.072,.032,.075))],0,[world(cloth)]);
    ctx.restore();return;
  }
  const stone=sheet===canyonArt.geology || sheet===canyonArt.stones;
  const plant=!stone && sheet!==canyonArt.sites && sheet!==canyonArt.photographer;
  // Height above the footprint, independent of how much floor is visible.
  const lift=sheet.lift[index];
  ctx.save();
  if(sheet.cactusEdges?.[index]){
    // Each pad cluster casts from its own lower profile, including the small
    // pads at the sides. The swept strips form one patch of shade.
    const silhouette=new Path2D();
    let last=null;
    for(const edge of sheet.cactusEdges[index]){
      if(!edge){last=null;continue;}
      const [u,v,thickness]=edge;
      const bx=x+(u-anchorX)*w,by=y+(v-anchorY)*h;
      const reach=2.5+thickness*h*lift*1.12;
      const tipX=bx+reach*SUN_SHADOW.x,tipY=by+reach*SUN_SHADOW.y;
      if(last){
        // Re-entrant pad edges can fold the sweep over itself. Keep all
        // faces wound alike so their overlap cannot punch a hole in the cast.
        const forward=(bx-last.bx)*SUN_SHADOW.y>=(by-last.by)*SUN_SHADOW.x;
        const a=forward?last:{bx,by,tipX,tipY},b=forward?{bx,by,tipX,tipY}:last;
        silhouette.moveTo(a.bx-SUN_SHADOW.x,a.by-SUN_SHADOW.y);
        silhouette.lineTo(b.bx-SUN_SHADOW.x,b.by-SUN_SHADOW.y);
        silhouette.lineTo(b.tipX,b.tipY);silhouette.lineTo(a.tipX,a.tipY);silhouette.closePath();
      }
      last={bx,by,tipX,tipY};
    }
    ctx.fillStyle='rgba(79,54,46,.35)';ctx.fill(silhouette);
    ctx.restore();return;
  }
  if(plant && lift<=.25){
    // Low foliage spreads from a broad root bed. Its cast retains the tips of
    // the leaves and clears the leeward edge even on a small tuft.
    const base=y+(.91-anchorY)*h;
    ctx.fillStyle='rgba(81,58,43,.24)';
    ctx.beginPath();ctx.ellipse(x+( .5-anchorX)*w,base,w*.28,h*.078,0,0,Math.PI*2);ctx.fill();
    const reach=Math.max(3,h*lift*1.15);
    ctx.globalAlpha*=.40;
    canyonStamp(ctx,sheet,index,x+reach*SUN_SHADOW.x,base+reach*SUN_SHADOW.y,w*.95,h*.58,anchorX,.82,sheet.shadow);
    ctx.restore();return;
  }
  if(lift<=.20 && !plant){
    // Low walls, paving and rosettes shadow the ground immediately beside
    // their footprint. Most of this offset silhouette is under the artwork.
    const offset=h*lift;
    ctx.globalAlpha*=.32;
    canyonStamp(ctx,sheet,index,x+offset*SUN_SHADOW.x,y+offset*SUN_SHADOW.y,w,h,anchorX,anchorY,sheet.shadow);
    ctx.restore();
    return;
  }
  const wood=sheet.trunkFeet?.[index];
  const footX=wood?.u??anchorX,footY=wood?.v??(stone ? .90 : lift<=.20 ? .89 : .96);
  ctx.translate(x+(footX-anchorX)*w,y+(footY-anchorY)*h);
  if(plant){
    ctx.fillStyle='rgba(77,48,42,.24)';
    const rooted=lift>.40;
    ctx.beginPath();ctx.ellipse(wood?0:w*.025,0,w*(wood?.rx??(rooted?.087:.22)),h*(rooted?.032:.085),.1,0,Math.PI*2);ctx.fill();
  }
  ctx.transform(.94,0,-lift*SUN_SHADOW.x,-lift*SUN_SHADOW.y,0,0);
  ctx.globalAlpha*=plant?.34:.28;
  canyonStamp(ctx,sheet,index,0,0,w,h,footX,footY,sheet.shadow);
  ctx.restore();
}

const canyonCells=new Map();
const canyonCellSize=160;
const canyonPoint=(x,y)=>({x:140+x*canyonScale,y:290+y*canyonScale});
const cableStations=[canyonPoint(425,512),canyonPoint(555,234)];
const cableWheels=[];

function canyonColliders(x,y){
  return canyonCells.get(Math.floor(x/canyonCellSize)+','+Math.floor(y/canyonCellSize)) ?? [];
}

function registerCanyonProp(x,y,radius){
  const obstacle={x,y,radius},extent=radius+40;
  for(let j=Math.floor((y-extent)/canyonCellSize);j<=Math.floor((y+extent)/canyonCellSize);j++){
    for(let i=Math.floor((x-extent)/canyonCellSize);i<=Math.floor((x+extent)/canyonCellSize);i++){
      const key=i+','+j;
      if(!canyonCells.has(key)) canyonCells.set(key,[]);
      canyonCells.get(key).push(obstacle);
    }
  }
}

// Wide sand flats join the canyon's clay terraces. The illustrated strata
// and small surface marks are separate so neither has to be stretched.
function canyonSandShelf(ctx,x,y,span,rise,tilt,random){
  const crest=new Path2D(),lip=new Path2D();
  const bend=.12+random()*.30, peak=.45+random()*.35;
  crest.moveTo(-span*.52,0);
  crest.bezierCurveTo(-span*.28,-rise*bend,-span*.23,-rise,span*.05,-rise*peak);
  crest.bezierCurveTo(span*.24,-rise*(peak-.12),span*.32,-rise*.15,span*.5,-rise*.22);
  lip.addPath(crest);
  lip.bezierCurveTo(span*.23,rise*.08,span*.20,-rise*.28,span*.03,-rise*.39);
  lip.bezierCurveTo(-span*.20,-rise*.60,-span*.29,rise*.09,-span*.52,0);
  lip.closePath();
  ctx.save();ctx.translate(x,y);ctx.rotate(tilt);
  ctx.fillStyle='rgba(150,90,67,.115)';ctx.fill(lip);
  ctx.strokeStyle='rgba(255,221,165,.33)';ctx.lineWidth=1.8;ctx.lineCap='round';ctx.stroke(crest);
  ctx.restore();
}

// Dry clay contracts into irregular plates. Adjacent plates share a bisector;
// only the interior seeds are drawn, leaving broken edges against the sand.
function canyonClay(ctx,random,span){
  const seeds=[];
  for(let j=-2;j<=2;j++)for(let i=-3;i<=3;i++){
    seeds.push({x:(i+j%2*.35+random()*.78)*span/6,y:(j+random()*.76)*span/8,
      interior:Math.abs(j)<2 && Math.abs(i)<3});
  }
  const stain=ctx.globalAlpha;
  for(const a of seeds){
    const feather=1-Math.hypot(a.x/(span*.47),a.y/(span*.23));
    if(!a.interior || feather<=0)continue;
    // Guard the edge of the seed field; a nearly collinear neighbour at the
    // fringe must not produce a long pointed plate through the next cluster.
    const reach=span*.20;
    let poly=[[a.x-reach,a.y-reach],[a.x+reach,a.y-reach],
      [a.x+reach,a.y+reach],[a.x-reach,a.y+reach]];
    for(const b of seeds){
      if(a===b)continue;
      const dx=b.x-a.x,dy=b.y-a.y,mx=(a.x+b.x)*.5,my=(a.y+b.y)*.5;
      const clipped=[];
      let prev=poly[poly.length-1],pd=(prev[0]-mx)*dx+(prev[1]-my)*dy;
      for(const pt of poly){
        const d=(pt[0]-mx)*dx+(pt[1]-my)*dy;
        if((pd<=0)!==(d<=0)){
          const k=pd/(pd-d);
          clipped.push([prev[0]+(pt[0]-prev[0])*k,prev[1]+(pt[1]-prev[1])*k]);
        }
        if(d<=0)clipped.push(pt);
        prev=pt;pd=d;
      }
      poly=clipped;
    }
    ctx.beginPath();ctx.moveTo(...poly[0]);
    for(let i=1;i<poly.length;i++)ctx.lineTo(...poly[i]);
    ctx.closePath();ctx.lineJoin='round';
    ctx.globalAlpha=stain*(.28+feather*.72);
    ctx.fillStyle=random()<.54?'#d79975':'#efd0a2';ctx.fill();
    ctx.lineWidth=1.15;ctx.strokeStyle='#9b6958';ctx.stroke();
  }
  ctx.globalAlpha=stain;
}

function canyonRelief(ctx){
  const layer=document.createElement('canvas');
  layer.width=Math.ceil(W/6);layer.height=Math.ceil(H/6);
  const brush=layer.getContext('2d'),pixels=brush.createImageData(layer.width,layer.height);
  const random=meadowRandom(51,17,4883);
  const field=Float32Array.from({length:128*128},()=>random());
  function noise(x,y){
    const ix=Math.floor(x),iy=Math.floor(y),i=ix&127,j=(iy&127)*128,k=((iy+1)&127)*128;
    const fx=x-ix,fy=y-iy,s=fx*fx*(3-2*fx),t=fy*fy*(3-2*fy);
    const a=field[j+i]*(1-s)+field[j+((i+1)&127)]*s;
    const b=field[k+i]*(1-s)+field[k+((i+1)&127)]*s;
    return a+(b-a)*t;
  }
  for(let col=0;col<layer.width;col++){
    const x=col*6,river=streamY(x);
    for(let row=0;row<layer.height;row++){
      const y=row*6,fold=noise(x/660,y/440),drain=noise(x/175+7,y/123);
      const light=fold*25+drain*5;
      const clay=noise(x/1140+12,y/940);
      const shelf=noise(x/340+fold*2.7,y/208+fold*1.8)+.10*drain;
      const slip=Math.min(1,Math.max(0,(shelf-.51)*22));
      const bank=Math.max(0,1-Math.abs(y-river)/(130+fold*158));
      const west=(1-Math.min(1,x/(W*.69)))*(.48+.52*fold);
      const sunbelt=Math.max(0,1-Math.hypot((x-W*.69)/2450,(y-H*.73)/1430));
      const offset=(row*layer.width+col)*4;
      pixels.data[offset]=185+light+clay*21-bank*13+west*6+sunbelt*11+slip*8;
      pixels.data[offset+1]=125+light+clay*27+bank*14-west*21+sunbelt*20+slip*9;
      pixels.data[offset+2]=86+light*.80+clay*18+bank*13-west*14+sunbelt*8+slip*8;
      pixels.data[offset+3]=255;
    }
  }
  brush.putImageData(pixels,0,0);ctx.drawImage(layer,0,0,W,H);
  // Place nested lee slopes on the open uplands and leave the wash flat.
  for(let i=0;i<170;i++){
    const x=random()*W,y=random()*H;
    if(Math.abs(y-streamY(x))<230 || noise(x/550,y/610)<.43)continue;
    const span=85+random()*255,tilt=-.48+noise(x/1100,y/680)*.68;
    canyonSandShelf(ctx,x,y,span,span*(.08+random()*.12),tilt,random);
    if(random()<.57)canyonSandShelf(ctx,x+span*.17,y+13,span*.59,span*.068,tilt+.025,random);
  }
  for(let i=0;i<1260;i++){
    const x=random()*W,y=random()*H;
    const bed=noise(x/650+11,y/390);
    const nearWater=Math.abs(y-streamY(x))<210;
    const kind=nearWater?1:bed<.31?2:bed<.54?3:bed<.77?0:4;
    const width=kind===2?57+random()*132:kind===0?29+random()*58:15+random()*35;
    ctx.save();ctx.translate(x,y);
    // Keep highlights facing the same light even where sediment changes bearing.
    ctx.rotate((noise(x/550,y/420)-.5)*.58+(random()-.5)*.22);
    ctx.globalAlpha=kind===2?.22+random()*.14:.46+random()*.26;
    if(kind===2)canyonClay(ctx,random,width);
    else{
      const height=width*(.46+random()*.18);
      if(!canyonTerraceOverlap(x,y,width*.58,height*.70))canyonStamp(ctx,canyonArt.ground,kind,0,0,width,height);
    }
    ctx.restore();
  }
  canyonStream(ctx,random);
}

// The collision shoreline still uses streamY/streamHalf. The broken gravel
// bars lie on dry land. Reflections and little eddies stay inside the water.
function canyonStream(ctx,random){
  waterBand(ctx,0,W,15,0,'#c39876');
  for(let x=-60;x<W+60;x+=24+random()*65){
    const side=random()<.5?-1:1,w=24+random()*47;
    ctx.save();ctx.globalAlpha=.68;
    canyonStamp(ctx,canyonArt.ground,5,x,streamY(x)+side*(streamHalf(x)+14),w,w*.51);
    ctx.restore();
  }
  waterBand(ctx,0,W,3,0,'#e5c498');
  ctx.save();
  waterBand(ctx,0,W,0,0,'#77b1a5');
  ctx.clip();
  // Paint shallow shelves and deeper pools across a narrow strip rather than
  // outlining the whole river in parallel bands. Shoreline geometry stays exact.
  const ymin=880,ymax=1420,step=3;
  const strip=document.createElement('canvas');
  strip.width=Math.ceil(W/step);strip.height=Math.ceil((ymax-ymin)/step);
  const brush=strip.getContext('2d'),bed=brush.createImageData(strip.width,strip.height);
  for(let ix=0;ix<strip.width;ix++){
    const x=ix*step,mid=streamY(x),half=streamHalf(x);
    const thalweg=.22*Math.sin(x/117)+.14*Math.cos(x/51);
    for(let iy=Math.max(0,Math.floor((mid-half-ymin)/step)-2);
      iy<Math.min(strip.height,Math.ceil((mid+half-ymin)/step)+2);iy++){
      const v=(ymin+iy*step-mid)/half;
      const depth=Math.max(0,1-Math.abs(v-thalweg)*.95);
      const light=(1-Math.min(1,depth*1.48))**1.4;
      const streak=Math.sin(x/60+v*12+Math.sin(x/73)*1.6)*2.3+
        Math.cos(x/17-v*7)*1.8+Math.sin(x/172)*3;
      const i=(ix+iy*strip.width)*4;
      bed.data[i]=66+light*94+streak;
      bed.data[i+1]=141+light*53+streak;
      bed.data[i+2]=143+light*26+streak;
      bed.data[i+3]=255;
    }
  }
  brush.putImageData(bed,0,0);ctx.drawImage(strip,0,ymin,W,ymax-ymin);
  for(let x=0;x<W;x+=21+random()*73){
    const side=random()<.5?-1:1;
    const y=streamY(x)+side*(streamHalf(x)-4);
    ctx.globalAlpha=.21+random()*.26;
    canyonStamp(ctx,canyonArt.ground,5,x,y,21+random()*74,13+random()*17);
    ctx.globalAlpha=1;
    if(random()<.46){
      const px=x+random()*16,dy=side*(.21+random()*.49)*streamHalf(px);
      for(let k=0;k<2+random()*2;k++){
        const dx=px+random()*10+k*4,len=5+random()*21;
        const cy=streamY(dx)+dy+k*2.1;
        const ripple=new Path2D();ripple.moveTo(dx,cy);
        ripple.quadraticCurveTo(dx+len*.5,cy-1.7,dx+len,cy+(streamY(dx+len)-streamY(dx)));
        landscapePath(ctx,ripple,'#cce4ce42',1.3);
      }
    }
  }
  ctx.restore();
  streamMotion.captureBed(ctx);
}

function stationApron(ctx,point){
  const {x,y}=point;
  canyonStamp(ctx,canyonArt.ground,1,x-87,y+4,45,21);
  canyonStamp(ctx,canyonArt.ground,3,x+84,y-19,38,25);
  // A short paved threshold at the actual doorway, with a visible riser.
  // Leave the rest of the footing on sand so its shadow reads clearly.
  siteRect(ctx,x-61,y-2,54,14,3,'#966c4b');
  siteRect(ctx,x-62,y-4,54,13,3,'#dbaf7b');
  siteLine(ctx,[[x-59,y+7],[x-11,y+7]],'#ecc99b',1.7);
  siteLine(ctx,[[x-40,y-2],[x-42,y+6]],'#ae8359',1.15);
}

// A glazed summit-route plaque at the foot of the cableway.
function paintCanyonSign(ctx,x,y){
  ctx.save();ctx.translate(x,y);
  paintStructureShadow(ctx,[roofFootprint(-89,15,-79,20,20),roofFootprint(79,15,89,20,20)],
    0,[[[-103,16,9],[104,16,9],[104,16,32],[-103,16,32]]]);
  for(const post of [-84,84]){
    siteRect(ctx,post-5,-9,10,29,2,'#77523c');
    siteRect(ctx,post-5,8,5,12,2,'#a97d52');
  }
  siteRect(ctx,-104,-33,208,49,7,'#59493d');
  siteRect(ctx,-102,-31,204,44,6,'#dcbd83');
  siteRect(ctx,-99,-28,198,38,4,'#245652');
  ctx.strokeStyle='#e8c477';ctx.lineWidth=3.7;ctx.lineCap='round';ctx.beginPath();
  ctx.moveTo(-87,3);ctx.bezierCurveTo(-71,6,-67,-4,-78,-6);
  ctx.bezierCurveTo(-94,-10,-84,-23,-69,-19);ctx.stroke();
  ctx.fillStyle='#efcf82';ctx.beginPath();ctx.ellipse(-68,-19,5.8,3.7,.30,0,Math.PI*2);ctx.fill();
  ctx.font='bold 18px Verdana, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#f4e9bf';ctx.fillText('SERPENTINA',12,-8);
  for(const sx of [-95,95]){
    ctx.fillStyle='#d6b583';ctx.beginPath();ctx.arc(sx,-9,1.6,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}

// Keep the established footprint layout and its obstacle radii. Cosmetic
// variation uses a separate seed, so a change of brush cannot move a collider.
function layoutCanyonObjects(){
  const sign={x:grid.x-222,y:grid.y+231};
  const objects=[];
  const made=new Map();
  function place(kind,x,y,size,landmark=false){
    const height=size*([.70,.77,.72,.89,.70,.77,.80,.78,.85][kind]);
    const reach=size*.46;
    if(!landmark && (Math.abs(TRACK.offsetAt(x,y-height*.30))<TRACK.halfWidth+reach+6
      || Math.abs(y-streamY(x))<streamHalf(x)+reach
      || (Math.abs(x-sign.x)<110+reach && Math.abs(y-height*.38-sign.y)<38+height*.45)
      || inRaceFacility(x,y,size) || insideFinishStand(x,y,reach+9))) return;
    const cell=200,ix=Math.floor(x/cell),iy=Math.floor(y/cell);
    for(let ry=iy-2;ry<=iy+2;ry++) for(let rx=ix-2;rx<=ix+2;rx++){
      if((made.get(rx+','+ry)??[]).some(p=>Math.hypot(x-p.x,y-p.y)<(reach+p.reach)*.92)) return;
    }
    const prop={kind,x,y,size,height,reach};
    const key=ix+','+iy;
    if(!made.has(key)) made.set(key,[]);
    made.get(key).push(prop);objects.push(prop);
    const radii=[.34,.19,.29,.071,.23,.19,.39,.33,.26];
    prop.obstacle={x,y:y-height*(kind===3?.06:.19),radius:size*radii[kind]};
  }
  for(const station of cableStations){
    place(6,station.x,station.y,201,true);
  }
  // The stone lookouts occupy the central spurs, facing the switchbacks.
  for(const [kind,u,v,size] of [[8,321,227,155],[8,696,264,143],[7,346,503,140],[7,704,11,126]]){
    const point=canyonPoint(u,v);place(kind,point.x,point.y,size);
  }
  const random=meadowRandom(73,101,63204);
  for(let i=0;i<3000;i++){
    const x=random()*W,y=random()*H,off=Math.abs(TRACK.offsetAt(x,y)),r=random();
    // Exposed ridges carry outcrops. Pine groves gather on sheltered slopes and along the wash.
    const ridge=(Math.sin(x/390+y/242)+Math.cos(x/227-y/325)+2)/4;
    const riparian=Math.max(0,1-Math.abs(y-streamY(x))/540);
    const grove=(1-ridge)*.61+riparian*.36;
    const mesa=off>TRACK.halfWidth*2+90 && r<.035+.36*ridge*ridge;
    const flora=random();
    const kind=mesa?(random()<.63?0:1):flora<grove*.46?3:flora<grove*.90?2:flora<.71?4:5;
    const size=mesa?115+random()*197:kind===3?73+random()*77:kind===2?24+random()*49:21+random()*43;
    place(kind,x,y,size);
  }
  return objects;
}

// Reserve inaccessible ground for the broad landforms. Survey the footprint
// before choosing a size: a rock face must never cover a verge or a service road.
const canyonLandmarks=[
  [205,202,4,420], [41,179,7,305], [188,386,0,415],
  [339,390,2,350], [321,165,6,325], [434,243,1,286],
  [565,192,5,350], [712,207,3,395], [698,350,0,348],
  [661,10,1,305], [157,28,3,335], [527,531,6,315],
];

function canyonFormations(){
  const result=[];
  for(const [u,v,index,width] of canyonLandmarks){
    const origin=canyonPoint(u,v),[sw,sh]=canyonArt.geology.frames[index];
    let selected;
    for(const ratio of [1,.86,.72]){
      const w=width*ratio,h=w*sh/sw*.83;
      for(const [dx,dy] of [[0,0],[-65,0],[65,0],[0,-72],[0,72],[-115,55],[115,-55]]){
        const x=origin.x+dx,y=origin.y+dy;
        if(inRaceFacility(x,y-h*.25,w) || insideFinishStand(x,y,w*.55) ||
          cableStations.some(s=>Math.abs(s.x-x)<w*.5+95 && Math.abs(s.y-y)<h*.7+103))continue;
        let fits=true;
        for(const tx of [-.46,0,.46])for(const ty of [-.72,-.25,.17]){
          const px=x+w*tx,py=y+h*ty;
          if(Math.abs(TRACK.offsetAt(px,py))<TRACK.halfWidth*2+27 ||
            Math.abs(py-streamY(px))<streamHalf(px)+18 || py<12 || py>H-12)fits=false;
        }
        if(fits){selected={sheet:canyonArt.geology,index,x,y,w,h,anchorX:.5,anchorY:.78,depth:y+h*.22};break;}
      }
      if(selected)break;
    }
    if(selected)result.push(selected);
  }
  return result;
}

canyonArt.flora.roots=[.60,.50,.49,.48,.49,.48,.49,.49,.49,.51,.51,.49,.50,.49,.48,.52];
canyonArt.canopy.roots=[.57,.50,.46,.50,.44,.46,.50,.30,.47,.47,.50,.52,.57,.52,.51,.49];
canyonArt.scrub.roots=[.57,.37,.54,.58,.46,.40,.53,.35,.51,.40,.51,.56,.60,.44,.51,.43];
for(const sheet of plantSheets)sheet.lift=[.50,.48,.42,.50,.42,.23,.17,.35,.19,.30,.20,.17,.15,.18,.33,.42];
canyonArt.geology.lift=[.33,1.02,.18,.46,.44,1.02,.98,.98,.14,.15,.11,.045];
canyonArt.stones.lift=[.11,.16,.055,.18,.12,.09,.15,.065,.12,.12,.11,.16];
canyonArt.sites.lift=[.39,.43,.052,.36];

// Prefer a drawing that hasn't already appeared nearby for this species.
function canyonPlantSelector(){
  const seen=Array.from({length:16},()=>plantSheets.map(()=>[]));
  return (species,x,y)=>{
    const history=seen[species];
    const distances=history.map(points=>points.reduce((nearest,p)=>
      Math.min(nearest,(p.x-x)**2+(p.y-y)**2),Infinity));
    const choice=distances.indexOf(Math.max(...distances));
    history[choice].push({x,y});
    return plantSheets[choice];
  };
}
const canyonPlants={
  wash:[10,13,14,11], mesa:[4,6,7,9], basin:[5,8,11,12],
};
function canyonTerraceOverlap(x,y,halfWidth,halfHeight){
  // Separating axes of both the upright sprite bounds and the rotated apron.
  const dx=x-terrace.x,dy=y-terrace.y,c=Math.cos(terrace.angle),s=Math.sin(terrace.angle);
  const ac=Math.abs(c),as=Math.abs(s),w=terrace.width/2+9,h=terrace.depth/2+9;
  return Math.abs(dx)<halfWidth+w*ac+h*as && Math.abs(dy)<halfHeight+w*as+h*ac &&
    Math.abs(dx*c+dy*s)<w+halfWidth*ac+halfHeight*as &&
    Math.abs(dy*c-dx*s)<h+halfWidth*as+halfHeight*ac;
}
function clearOfCanyonTerrace(p){
  const lift=p.h*(p.sheet.lift[p.index]??0);
  const left=p.x-p.anchorX*p.w,top=p.y-p.anchorY*p.h;
  const w=p.w+lift*SUN_SHADOW.x,h=p.h+lift*SUN_SHADOW.y;
  return !canyonTerraceOverlap(left+w/2,top+h/2,w/2,h/2);
}
function describeCanyonProp(p,random,choosePlant){
  const {x,size,kind}=p;
  const supportY=p.y-p.height*(kind===3?.06:.19);
  let sheet,index,w,aspect=1,anchorX=.5,anchorY=.85,y=supportY;
  const wet=Math.abs(y-streamY(x))<260;
  const high=Math.sin(x/630+y/408)+Math.cos(x/313-y/710)>.2;
  const pick=pool=>pool[Math.floor(random()*pool.length)];
  if(kind<=1){
    sheet=canyonArt.stones;
    index=pick(wet?[1,2,4,6,8]:high?[0,3,5,7,10,11]:[0,1,2,5,6,7,8,9,10]);
    w=size*(kind===1?.80:1.05);
    aspect=.83;anchorY=.78;
  }else if(kind>=6){
    sheet=canyonArt.sites;
    index=kind===6?0:kind===8?2:3;w=size*(kind===6?.97:.94);
    aspect=kind===6?.84:.89;y=p.y;anchorY=.94;
  }else{
    sheet=canyonArt.flora;
    if(kind===3){
      index=wet?pick([0,2,2,3]):high?pick([3,4,4,7,1]):pick([0,1,4,15]);
      w=size*(index===4?.47:index===7?.67:1.03);
    }else if(kind===2){
      index=wet?pick([2,10,13,15]):high?pick([5,6,7,15]):pick([5,8,10,11,13]);
      w=size*1.08;
    }else if(kind===4 && random()<.57){
      sheet=random()<.40?canyonArt.geology:canyonArt.stones;
      index=sheet===canyonArt.geology?pick([8,9,10,11]):pick([1,3,4,5,6,7,10]);w=size*.97;anchorY=.77;
    }else{
      index=wet?pick([8,10,12,13,14]):high?pick([5,6,8,9,12,13]):pick([5,6,8,10,11,12,15]);
      w=size*.94;
    }
    if(sheet===canyonArt.flora){
      sheet=choosePlant(index,x,y);anchorX=sheet.roots[index];anchorY=.91;aspect=.85;
    }
  }
  if(sheet===canyonArt.stones && index===8){
    // Fallen wood belongs at tree scale, including its physical footprint.
    w=Math.min(59,w);p.obstacle.radius=Math.min(p.obstacle.radius,w*.25);
  }
  const [sw,sh]=sheet.frames[index],h=w*sh/sw*aspect;
  return {sheet,index,x,y,w,h,anchorX,anchorY,depth:y+h*(1-anchorY),obstacle:p.obstacle};
}

function canyonSatellites(ctx,props,random,choosePlant){
  const extra=[];
  // Reserve the opaque middle of every silhouette. Decorations can grow along
  // the foot of a ledge, but should never poke through a wall or another trunk.
  const occupied=new Map(),cell=128;
  function footprint(p){
    const large=p.sheet===canyonArt.sites || p.w>160;
    const cx=p.x+(.5-p.anchorX)*p.w,cy=p.y+(.55-p.anchorY)*p.h;
    return {cx,cy,rx:p.w*(large?.48:.37),ry:p.h*(large?.47:.35)};
  }
  function reserve(area){
    const {cx,cy,rx,ry}=area;
    for(let j=Math.floor((cy-ry)/cell);j<=Math.floor((cy+ry)/cell);j++){
      for(let i=Math.floor((cx-rx)/cell);i<=Math.floor((cx+rx)/cell);i++){
        const key=i+','+j;
        if(!occupied.has(key))occupied.set(key,[]);
        occupied.get(key).push(area);
      }
    }
  }
  function intersects(area){
    const {cx,cy,rx,ry}=area;
    for(let j=Math.floor((cy-ry)/cell);j<=Math.floor((cy+ry)/cell);j++){
      for(let i=Math.floor((cx-rx)/cell);i<=Math.floor((cx+rx)/cell);i++){
        for(const other of occupied.get(i+','+j)??[]){
          if(((cx-other.cx)/(rx+other.rx))**2+((cy-other.cy)/(ry+other.ry))**2<1)return true;
        }
      }
    }
    return false;
  }
  for(const p of props)reserve(footprint(p));
  for(const p of props){
    if(p.sheet===canyonArt.sites)continue;
    const wet=Math.abs(p.y-streamY(p.x))<188;
    const rock=p.sheet===canyonArt.geology || p.sheet===canyonArt.stones;
    const major=rock && p.w>110;
    const patch=rock?(major?3:1):wet?5:4;
    // Fine substrate under each group visually joins the feet to the surrounding soil.
    if(major || random()<.46){
      ctx.globalAlpha=major?.59:.46;
      // Talus and leaves have their own scale. Large buttes get more groups
      // of fragments at their foot instead of proportionally giant pebbles.
      const groups=major?4:1,spread=major?55:Math.min(42,p.w*.90);
      for(let j=0;j<groups;j++){
        const dx=major?(j/3-.5)*p.w*.94:p.w*.16;
        const dy=major?Math.sin(j*2.9)*13+5:p.h*.025;
        if(!canyonTerraceOverlap(p.x+dx,p.y+dy,spread*.5,spread*.26))
          canyonStamp(ctx,canyonArt.ground,patch,p.x+dx,p.y+dy,spread,spread*.52);
      }
    }
    const count=major?4+Math.floor(random()*4):random()<.44?1+Math.floor(random()*3):0;
    for(let i=0;i<count;i++){
      const a=random()*Math.PI*2,r=p.w*(.26+.46*random());
      const x=p.x+Math.cos(a)*r, y=p.y+Math.sin(a)*r*.56;
      const verge=Math.abs(TRACK.offsetAt(x,y))-TRACK.halfWidth;
      if(verge<12 || Math.abs(y-streamY(x))<streamHalf(x)+8 || inRaceFacility(x,y,12) || insideFinishStand(x,y,12))continue;
      if(major && Math.abs(x-p.x)<p.w*.45 && y<p.y+p.h*.13)continue;
      // Added upright plants and solid talus stay outside the driveable area.
      // Inside it, this layer contains only flat gravel and low ground cover.
      if(verge<TRACK.halfWidth+25){
        ctx.globalAlpha=.51;
        const w=19+random()*28,h=9+random()*17;
        if(!canyonTerraceOverlap(x,y,w*.5,h*.5))canyonStamp(ctx,canyonArt.ground,rock?3:4,x,y,w,h);
        continue;
      }
      const stone=rock && random()<.6;
      const pool=wet?canyonPlants.wash:rock?canyonPlants.mesa:canyonPlants.basin;
      const index=stone?8+Math.floor(random()*4):pool[Math.floor(random()*pool.length)];
      const sheet=stone?canyonArt.geology:choosePlant(index,x,y);
      const w=stone && major?16+random()*55:13+random()*24;
      const [sw,sh]=sheet.frames[index],h=w*sh/sw*.85;
      const candidate={sheet,index,x,y,w,h,anchorX:stone?.5:sheet.roots[index],anchorY:.88,depth:y+h*.12};
      const area=footprint(candidate);
      if(intersects(area) || !clearOfCanyonTerrace(candidate))continue;
      extra.push(candidate);
      reserve(area);
    }
  }
  // Reeds take root in sheltered bends in groups of different ages, mixed
  // with saltbush and low river stones. The driving shoulder stays clear.
  for(let spring=75;spring<W-80;spring+=92+random()*215){
    const side=random()<.5?-1:1,count=4+Math.floor(random()*6);
    for(let i=0;i<count;i++){
      const x=spring+(random()-.5)*116;
      const stone=random()<.22;
      const index=stone?4:random()<.62?14:13;
      const sheet=stone?canyonArt.stones:choosePlant(index,x,streamY(x));
      const w=stone?16+random()*28:19+random()*35;
      const [sw,sh]=sheet.frames[index],h=w*sh/sw*.84;
      const y=streamY(x)+side*(streamHalf(x)+9+random()*30)+(side>0?h*.94:0);
      if(Math.abs(TRACK.offsetAt(x,y))<TRACK.halfWidth*2+w ||
        inRaceFacility(x,y,w) || insideFinishStand(x,y,w))continue;
      const plant={sheet,index,x,y,w,h,anchorX:stone?.5:sheet.roots[index],anchorY:.93,depth:y+h*.07};
      const area=footprint(plant);
      if(intersects(area) || !clearOfCanyonTerrace(plant))continue;
      extra.push(plant);reserve(area);
    }
  }
  ctx.globalAlpha=1;
  return extra;
}

// The collision anchor stays at the foot. Test the crown and upper corners
// separately near an inside kerb so the asphalt never clips a treetop.
function fitCanyonVerge(prop){
  const {x,y,anchorX,anchorY}=prop;
  const room=Math.abs(TRACK.offsetAt(x,y))-TRACK.halfWidth;
  const reach=Math.hypot(prop.w,prop.h)+8;
  if(room>reach && !insideFinishStand(x,y,reach))return;
  for(let step=0;step<7;step++){
    const w=prop.w,h=prop.h;
    let fits=true;
    for(const u of [0,.25,.5,.75,1]){
      for(const v of [0,.25,.5,.75,1]){
        const px=x+(u-anchorX)*w,py=y+(v-anchorY)*h;
        if(Math.abs(TRACK.offsetAt(px,py))<TRACK.halfWidth+4 || insideFinishStand(px,py,4)){
          fits=false;break;
        }
      }
      if(!fits)break;
    }
    if(fits)break;
    prop.w*=.88;prop.h*=.88;
  }
  prop.depth=y+prop.h*(1-anchorY);
}

function canyonLookoutTrail(ctx,p){
  // Visitors reach the two lookouts on foot from a break in the roadside
  // shoulder. Keep the worn trail on the terrace containing its lookout.
  let nearest,dist=Infinity;
  for(let d=0;d<TRACK.length;d+=22){
    const q=TRACK.pointAt(d),dx=q.x-p.x,dy=q.y-p.y;
    const span=Math.hypot(dx,dy);
    if(span<dist){nearest=q;dist=span;}
  }
  const x=p.x,y=p.y+3,extent=Math.max(0,dist-TRACK.halfWidth-28);
  const tx=(nearest.x-p.x)/dist,ty=(nearest.y-p.y)/dist;
  const points=[];
  for(let i=0;i<=24;i++){
    const t=i/24,bow=Math.sin(t*Math.PI)*Math.min(extent*.22,49);
    const px=x+tx*t*extent-ty*bow,py=y+ty*t*extent+tx*bow;
    if(Math.abs(py-streamY(px))<streamHalf(px)+10)break;
    points.push([px,py]);
  }
  if(points.length<2)return;
  ctx.save();ctx.globalAlpha=.62;
  siteLine(ctx,points,'#bf9774',10);siteLine(ctx,points,'#e3bb91',7.5);
  ctx.restore();
}

function canyonRallyGround(ctx,props){
  // Sandy access paths link the spectator facilities to the two seating aisles.
  const {x,y,width,depth}=finishStand;
  for(const side of [-1,1]){
    const path=new Path2D();
    path.moveTo(x+side*(width*.5+65),y-depth/2-72);
    path.bezierCurveTo(x+side*(width*.5+101),y-25,x+side*(width*.5+55),y+depth*.52,x+side*(width*.26),y+depth*.52);
    landscapePath(ctx,path,'#ba9072',19);
    landscapePath(ctx,path,'#e0ba92',16);
  }
  for(const station of cableStations)stationApron(ctx,station);
  for(const p of props)if(p.sheet===canyonArt.sites && p.index===2)canyonLookoutTrail(ctx,p);
}

function paintFinishShelters(ctx){
  const {x,y,width}=finishStand;
  for(const side of [-1,1]){
    const sx=x+side*(width*.5+finishShelterOffset),sy=y+12;
    canyonStamp(ctx,canyonArt.ground,1,sx,sy,49,25);
    canyonShadow(ctx,canyonArt.sites,3,sx,sy,71,65,.5,.83);
    canyonStamp(ctx,canyonArt.sites,3,sx,sy,71,65,.5,.83);
  }
}
const finishShelterOffset=74;

// Keep native sprite detail on high-density displays without building a
// second full-size terrain. Foreground scenery stays in its original order.
const canyonRockDetails=[];
function prepareCanyonRockDetails(placed,sign){
  canyonRockDetails.length=0;
  const bounds=placed.map(p=>({x:p.x-p.anchorX*p.w,y:p.y-p.anchorY*p.h,w:p.w,h:p.h}));
  bounds.push({x:sign.x-108,y:sign.y-36,w:245,h:97});
  for(const [i,p] of placed.entries()){
    const source=p.sheet.detail?.frames[p.index];
    if(!source || (!p.sheet.detail.canopy && p.w<105))continue;
    const r=bounds[i],cx=r.x+r.w/2,cy=r.y+r.h/2;
    if(inRaceFacility(cx,cy,Math.max(r.w,r.h)+36) ||
      insideFinishStand(cx,cy,Math.max(r.w,r.h)*.55+100) ||
      Math.abs(TRACK.offsetAt(cx,cy))<TRACK.halfWidth+Math.hypot(r.w,r.h)*.5+20)continue;
    const cutouts=[];
    for(let j=i+1;j<bounds.length;j++){
      const b=bounds[j];
      if(b.x-2>=r.x+r.w || b.y-2>=r.y+r.h || b.x+b.w+2<=r.x || b.y+b.h+2<=r.y)continue;
      const clip=new Path2D();
      clip.rect(r.x,r.y,r.w,r.h);
      clip.rect(b.x-2,b.y-2,b.w+4,b.h+4);
      cutouts.push(clip);
    }
    if(p.sheet.detail.canopy){
      // Keep intersecting props in the baked depth order. Isolated trees can
      // go straight from the illustration to the screen, even at lower zoom.
      if(cutouts.length)continue;
      p.liveCanopy=true;
    }
    canyonRockDetails.push({...r,image:p.sheet.detail.image,source,cutouts,liveCanopy:p.liveCanopy});
  }
}
function paintCanyonRockDetails(ctx,left,top,width,height){
  for(const r of canyonRockDetails){
    if(!r.liveCanopy && scale<=1)continue;
    if(r.x>=left+width || r.y>=top+height || r.x+r.w<=left || r.y+r.h<=top)continue;
    if(r.cutouts.length){
      ctx.save();
      for(const path of r.cutouts)ctx.clip(path,'evenodd');
    }
    ctx.drawImage(r.image,...r.source,r.x,r.y,r.w,r.h);
    if(r.cutouts.length)ctx.restore();
  }
}

async function prepareCanyonGround(ctx){
  await Promise.all(canyonImages.map(image=>image.decode()));
  prepareCanyonShadowMasks();
  canyonRelief(ctx);
  const objects=layoutCanyonObjects(),formations=canyonFormations();
  const random=meadowRandom(57,193,22461);
  const choosePlant=canyonPlantSelector();
  const props=objects.map(p=>describeCanyonProp(p,random,choosePlant));
  // A small shrub can grow at a cliff's toe, but never through its face.
  const visible=props.filter(p=>{
    if(Math.abs(TRACK.offsetAt(p.x,p.y))<TRACK.halfWidth*2+p.w*.5+10)return true;
    const besideStand=Math.abs(Math.abs(p.x-finishStand.x)-finishStand.width*.5-finishShelterOffset)<p.w*.45+40 &&
      Math.abs(p.y-finishStand.y)<p.h*.4+49;
    if(besideStand)return false;
    return !formations.some(c=>Math.abs(p.x-c.x)<c.w*.46+p.w*.37 &&
      p.y>c.y-c.h*.78-p.h*.12 && p.y<c.y+c.h*.19+p.h*.55);
  });
  visible.push(...formations);
  for(const prop of visible){
    fitCanyonVerge(prop);
    if(plantSheets.includes(prop.sheet) && canopySpecies.includes(prop.index) && prop.w<78){
      // In a narrow planting pocket use low brush instead of a miniature adult tree.
      prop.index=prop.index===2?10:13;
      prop.sheet=choosePlant(prop.index,prop.x,prop.y);
      prop.anchorX=prop.sheet.roots[prop.index];
      const [sw,sh]=prop.sheet.frames[prop.index];
      prop.w=Math.min(52,prop.w);prop.h=prop.w*sh/sw*.85;
      fitCanyonVerge(prop);
    }
  }
  const approvedPositions=visible.filter(clearOfCanyonTerrace);
  // Keep the existing terrain dressing and scattered desert plants in place.
  // Remove the leafy trees before drawing, casting shade or adding obstacles.
  const satellites=canyonSatellites(ctx,approvedPositions,random,choosePlant);
  const placed=approvedPositions.filter(p=>!plantSheets.includes(p.sheet)||!lushTreeSpecies.has(p.index));
  for(const p of placed)if(p.obstacle)registerCanyonProp(p.obstacle.x,p.obstacle.y,p.obstacle.radius);
  canyonRallyGround(ctx,placed);
  const sign={x:grid.x-222,y:grid.y+231};
  placed.push(...satellites);
  placed.sort((a,b)=>a.depth-b.depth);
  prepareCanyonRockDetails(placed,sign);
  for(const p of placed){
    if(p.sheet===canyonArt.sites && p.index===0){
      const station=cableStations.findIndex(s=>s.x===p.x && s.y===p.y);
      if(station>=0)cableWheels[station]={x:p.x+(.811-p.anchorX)*p.w,y:p.y+(.226-p.anchorY)*p.h,w:p.w,h:p.h,site:p};
    }
  }
  return ()=>{
    paintCableShadows(ctx);
    paintCanyonPropShadows(ctx,placed);
    for(const p of placed)if(!p.liveCanopy)canyonStamp(ctx,p.sheet,p.index,p.x,p.y,p.w,p.h,p.anchorX,p.anchorY);
    paintCanyonSign(ctx,sign.x,sign.y);
  };
}

// Camera position in the new, rear-facing portrait. Both the shutter effect
// and the small recoil pivot share the centre of the lens rim.
const canyonPress={w:80*385/540,h:80,lensU:.515,lensV:.007};
function canyonLens(f){
  // The surveyed lens position also determines when the race leader triggers the camera.
  return {x:f.x-14.001,y:f.y-79.6};
}
function paintCanyonPhotographer(ctx,f,now,reduced){
  const p=canyonPress,{x,y}=photoLens;
  const elapsed=now-photo.burst,phase=(elapsed%cameraShotInterval)/cameraShotInterval;
  const kick=!reduced && elapsed>=0 && elapsed<cameraShotInterval*3 ? Math.sin(phase*Math.PI)*Math.exp(-phase*5) : 0;
  ctx.save();ctx.translate(x,y);ctx.scale(1+kick*.022,1-kick*.058);
  canyonStamp(ctx,canyonArt.photographer,0,0,0,p.w,p.h,p.lensU,p.lensV);
  ctx.restore();
}

function paintPressRigShadow(ctx,deckHeight){
  const {w,h,lensU,lensV}=canyonPress,shape=new Path2D();
  function point([u,v,z]){
    // The tall image also contains the length of the lens and the depth of
    // the stance. Neither of those dimensions raises the tripod head.
    const height=z*h*.74+deckHeight;
    return [(u-lensU)*w+SUN_SHADOW.x*height,(v-lensV)*h+(SUN_SHADOW.y+.38)*height];
  }
  function bar(a,b,ra,rb=ra){
    const [ax,ay]=point(a),[bx,by]=point(b),length=Math.hypot(bx-ax,by-ay);
    const nx=(by-ay)/length,ny=(ax-bx)/length;
    shape.moveTo(ax+nx*ra,ay+ny*ra);shape.lineTo(bx+nx*rb,by+ny*rb);
    shape.lineTo(bx-nx*rb,by-ny*rb);shape.lineTo(ax-nx*ra,ay-ny*ra);shape.closePath();
    for(const [x,y,r] of [[ax,ay,ra],[bx,by,rb]]){
      shape.moveTo(x+r,y);shape.arc(x,y,r,0,Math.PI*2);
    }
  }
  const head=[.515,.37,.51];
  for(const foot of [[.04,.892,0],[.96,.888,0],[.51,.47,0]])bar(foot,head,1.05,1.45);
  // Feet, legs and jacket lead into the operator's head and the viewfinder.
  for(const u of [.21,.69])bar([u,.97,0],[.49,.65,.25],2.7,4.8);
  bar([.49,.65,.25],[.51,.40,.50],6.9,6.4);
  bar([.51,.40,.50],[.51,.29,.55],5.8);
  // Keep the long barrel, flared lens hood and flash bracket distinct.
  bar([.514,.34,.55],[.514,.08,.57],4.4,4);
  bar([.514,.085,.57],[.514,.023,.57],4.1,5.7);
  bar([.42,.31,.54],[.345,.23,.59],1.4,2.6);
  ctx.save();ctx.fillStyle=deckHeight?'rgba(73,48,43,.40)':'rgba(61,43,36,.53)';
  ctx.filter=deckHeight?'blur(1.3px)':'blur(.65px)';ctx.fill(shape);ctx.restore();
}

function paintCanyonPressGround(ctx){
  ctx.save();ctx.translate(photoLens.x,photoLens.y);
  const deckScale=1.22;
  // The floor is suspended on three steel bents. Light passes between them.
  ctx.save();ctx.scale(deckScale,deckScale);
  canyonStamp(ctx,canyonArt.ground,1,3,86,128,28);
  const feet=[-67,-10,40].map(x=>roofFootprint(x-2,84,x+3,87,17));
  const stairs=roofFootprint(44,83,71,98,14,2);
  paintStructureShadow(ctx,[...feet,stairs],0,[roofFootprint(-72,24,72,86,20)]);
  ctx.restore();
  paintPressRigShadow(ctx,20*deckScale);
  const w=149*deckScale,h=w*458/680;
  canyonStamp(ctx,canyonArt.pressdeck,0,0,-1,w,h,.5,0);
  ctx.beginPath();ctx.moveTo(-w*.43,h*.065);ctx.lineTo(w*.43,h*.065);
  ctx.lineTo(w*.465,h*.616);ctx.lineTo(-w*.465,h*.616);ctx.closePath();ctx.clip();
  paintPressRigShadow(ctx,0);ctx.restore();
}

function paintGondola(ctx,line,dx,dy){
  // Capped trolley, curved roof, deep tinted glazing and an inset door.
  const cap=4/Math.hypot(dx,dy);
  siteLine(ctx,[[-dx*cap,-dy*cap],[dx*cap,dy*cap]],'#454441',3.4);
  siteLine(ctx,[[0,0],[2,6],[-1,10]],'#564e45',3.2);
  ctx.beginPath();ctx.moveTo(-14,11);ctx.quadraticCurveTo(-12,7,0,7);
  ctx.quadraticCurveTo(12,7,15,12);ctx.lineTo(14,25);
  ctx.quadraticCurveTo(13,30,1,30);ctx.quadraticCurveTo(-13,30,-14,26);
  ctx.closePath();ctx.fillStyle='#56453d';ctx.fill();
  siteRect(ctx,-12,12,25,15,4,line?'#c89040':'#bb634c');
  siteRect(ctx,-11,12,22,9,2,'#374f51');
  siteRect(ctx,-10,13,7,6,1,'#bddbd0');siteRect(ctx,-2,13,6,6,1,'#8eb7b5');
  siteRect(ctx,5,13,5,6,1,'#71979a');
  siteLine(ctx,[[-11,11],[-7,9],[5,9],[12,11]],'#e3c9a1',2.6);
  siteLine(ctx,[[-10,24],[2,25],[11,24]],'#eed4a2',1.5);
  siteLine(ctx,[[3,21],[3,27]],'#755d4c',1);
}

// The sheave is an upright circle seen in perspective. Every point on it has
// both a position in the illustration and a height above the receiving ground.
function sheavePoint(wheel,angle,radius=1){
  const u=radius*Math.cos(angle),v=radius*Math.sin(angle);
  return {x:wheel.x+wheel.w*(.145*u+.014*v),y:wheel.y-wheel.h*(.009*u+.193*v),
    z:wheel.h*(.34+.037*v)};
}
function cableContact(wheel,towards,offset,nx,ny){
  const horizontal=sheavePoint(wheel,0),vertical=sheavePoint(wheel,Math.PI/2);
  const a=nx*(horizontal.x-wheel.x)+ny*(horizontal.y-wheel.y);
  const b=nx*(vertical.x-wheel.x)+ny*(vertical.y-wheel.y);
  const half=Math.acos(Math.max(-1,Math.min(1,offset/Math.hypot(a,b))));
  const mid=Math.atan2(b,a);
  const p=sheavePoint(wheel,mid+half),q=sheavePoint(wheel,mid-half);
  return (p.x-q.x)*(towards.x-wheel.x)+(p.y-q.y)*(towards.y-wheel.y)>0?p:q;
}
const cableSpans=[];
function cableCurve(line){
  if(cableSpans[line])return cableSpans[line];
  const [a,b]=cableWheels,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
  const nx=-dy/len,ny=dx/len,offset=line*16-8;
  const p=cableContact(a,b,offset,nx,ny),q=cableContact(b,a,offset,nx,ny);
  // A little sag between two equally high terminals, in the same light.
  return cableSpans[line]={x1:p.x,y1:p.y,x2:q.x,y2:q.y,cx:(p.x+q.x)/2+16,cy:(p.y+q.y)/2+31,
    z1:p.z,z2:q.z,cz:(p.z+q.z)/2-12};
}
function projectCablePoint(x,y,z){
  return {x:x+SUN_SHADOW.x*z,y:y+(SUN_SHADOW.y+.62)*z};
}
let cableShadeMask,cabinShadeStamp;
function paintCableShadows(ctx){
  if(!cableWheels[0] || !cableWheels[1])return;
  // Opaque silhouettes are unioned before applying a single shadow opacity.
  const [a,b]=cableWheels;
  const pad=Math.ceil(Math.max(a.w,a.h,b.w,b.h)*1.6);
  const left=Math.floor(Math.min(a.x,b.x))-pad,top=Math.floor(Math.min(a.y,b.y))-pad;
  const mask=document.createElement('canvas');
  mask.width=Math.ceil(Math.abs(a.x-b.x))+2*pad;mask.height=Math.ceil(Math.abs(a.y-b.y))+2*pad;
  const ink=mask.getContext('2d');ink.translate(-left,-top);
  ink.strokeStyle=ink.fillStyle='#533533';ink.lineCap='round';ink.lineJoin='round';
  for(const wheel of cableWheels){
    const s=wheel.site;
    const roof=[[.04,.49,.29],[.31,.30,.37],[.70,.41,.37],[.59,.925,.29],[.045,.87,.29]];
    const deck=[[.36,.55,.14],[.96,.50,.14],[.96,.80,.14],[.84,.97,.14],[.38,.95,.14]];
    const winch=roofFootprint(.66,.49,.86,.63,.29);
    const plinths=[
      [[.071,.911,.039],[.164,.895,.039],[.191,.924,.039],[.170,.968,.039],[.074,.968,.039]],
      roofFootprint(.471,.929,.586,.989,.039),roofFootprint(.777,.915,.891,.967,.039)
    ];
    const volumes=[roof,deck,winch,...plinths].map(face=>face.map(([u,v,z])=>[
      s.x+(u-s.anchorX)*s.w,s.y+(v-s.anchorY)*s.h,z*s.h]));
    ink.fill(structureShadowPath(volumes));
    ink.beginPath();
    for(let i=0;i<=64;i++){
      const rim=sheavePoint(wheel,i*Math.PI/32);
      const p=projectCablePoint(rim.x,rim.y,rim.z);
      if(i===0)ink.moveTo(p.x,p.y);else ink.lineTo(p.x,p.y);
    }
    ink.closePath();ink.fill();
  }
  for(let line=0;line<2;line++){
    const {x1,y1,cx,cy,x2,y2,z1,cz,z2}=cableCurve(line);
    const p=projectCablePoint(x1,y1,z1),c=projectCablePoint(cx,cy,cz),q=projectCablePoint(x2,y2,z2);
    ink.lineWidth=2.5;ink.beginPath();ink.moveTo(p.x,p.y);ink.quadraticCurveTo(c.x,c.y,q.x,q.y);ink.stroke();
  }
  ctx.save();ctx.globalAlpha*=.35;ctx.filter='blur(1.15px)';ctx.drawImage(mask,left,top);ctx.restore();
  // The moving cabin may cast only onto exposed ground. Mask out the roofs
  // themselves as well as ground already shaded by a terminal or a cable.
  for(const {site:p} of cableWheels)canyonStamp(ink,p.sheet,p.index,p.x,p.y,p.w,p.h,p.anchorX,p.anchorY);
  const coverage=document.createElement('canvas');
  coverage.width=Math.ceil(mask.width/2);coverage.height=Math.ceil(mask.height/2);
  coverage.getContext('2d').drawImage(mask,0,0,mask.width/2,mask.height/2);
  cableShadeMask={coverage,left,top};
  cabinShadeStamp=document.createElement('canvas');cabinShadeStamp.width=38;cabinShadeStamp.height=24;
  mask.width=mask.height=1;
}

function paintCanyonPropShadows(ctx,props){
  // A canopy filters a little ambient light even in the shade of a station.
  // Both objects block the same sun. Attenuate the second cast in their union.
  const tile=document.createElement('canvas');
  const pen=tile.getContext('2d');
  for(const p of props){
    const cast=target=>canyonShadow(target,p.sheet,p.index,p.x,p.y,p.w,p.h,p.anchorX,p.anchorY);
    const nearTerminal=cableShadeMask && plantSheets.includes(p.sheet) && cableWheels.some(({site:s})=>
      Math.abs(p.x-s.x)<p.w+p.h+s.w*1.1 && Math.abs(p.y-s.y)<p.h*1.65+s.h*1.3);
    if(!nearTerminal){cast(ctx);continue;}
    const left=Math.floor(p.x-p.w*p.anchorX-6),top=Math.floor(p.y-p.h*p.anchorY-6);
    const reach=Math.ceil(p.h*p.sheet.lift[p.index]*1.3+12);
    const w=Math.ceil(p.w)+reach,h=Math.ceil(p.h)+reach;
    if(tile.width<w)tile.width=w;
    if(tile.height<h)tile.height=h;
    pen.clearRect(0,0,w,h);
    pen.save();pen.translate(-left,-top);cast(pen);pen.restore();
    const {coverage,left:mx,top:my}=cableShadeMask;
    pen.save();pen.globalCompositeOperation='destination-out';pen.globalAlpha=.82;
    pen.drawImage(coverage,(left-mx)/2,(top-my)/2,w/2,h/2,0,0,w,h);pen.restore();
    ctx.drawImage(tile,0,0,w,h,left,top,w,h);
  }
  tile.width=tile.height=1;
}

function paintCabinShade(ctx,x,y,height){
  // Use the roof attachment on the same projected curve as its cable.
  const center=projectCablePoint(x,y,height);
  const left=Math.floor(center.x)-19,top=Math.floor(center.y)-12;
  const ink=cabinShadeStamp.getContext('2d');
  ink.clearRect(0,0,38,24);ink.fillStyle='#533533';ink.beginPath();
  ink.ellipse(center.x-left,center.y-top,16,9,-.3,0,Math.PI*2);ink.fill();
  ink.globalCompositeOperation='destination-out';
  ink.drawImage(cableShadeMask.coverage,(left-cableShadeMask.left)/2,(top-cableShadeMask.top)/2,19,12,0,0,38,24);
  ink.globalCompositeOperation='source-over';
  ctx.save();ctx.globalAlpha*=.27;ctx.drawImage(cabinShadeStamp,left,top);ctx.restore();
}

function paintCableway(ctx,now,left,top,width,height,reduced){
  const [a,b]=cableStations;
  if(!cableWheels[0] || !cableWheels[1])return;
  if(left>b.x+100 || left+width<a.x-120 || top>a.y+60 || top+height<b.y-160) return;
  ctx.save();ctx.lineCap='round';
  const phase=reduced?.31:(1-Math.cos((now%48000)*Math.PI/24000))/2;
  for(let line=0;line<2;line++){
    const {x1,y1,cx,cy,x2,y2,z1,cz,z2}=cableCurve(line);
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.quadraticCurveTo(cx,cy,x2,y2);
    ctx.lineWidth=2.3;ctx.strokeStyle='#4c4544';ctx.stroke();
    const t=line?1-phase:phase,k=1-t;
    const x=k*k*x1+2*t*k*cx+t*t*x2,y=k*k*y1+2*t*k*cy+t*t*y2;
    const cableHeight=k*k*z1+2*k*t*cz+t*t*z2;
    paintCabinShade(ctx,x,y,cableHeight);
    ctx.save();ctx.translate(x,y);
    paintGondola(ctx,line,k*(cx-x1)+t*(x2-cx),k*(cy-y1)+t*(y2-cy));
    ctx.restore();
  }
  ctx.restore();
}
