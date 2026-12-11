// Atlas crops and the measured contact point at the foot of each trunk.
const woodlandFrames=[
  [2,2,295,251,0.514],
  [301,2,233,280,0.512],
  [538,2,299,238,0.509],
  [841,2,296,244,0.434],
  [1141,2,148,287,0.518],
  [1293,2,320,247,0.399],
  [2,296,227,273,0.495],
  [233,296,271,264,0.505],
  [508,296,304,261,0.496],
  [816,296,276,201,0.511],
  [1096,296,292,266,0.504],
  [1392,296,297,259,0.432],
  [2,590,265,277,0.294],
  [271,590,278,246,0.475],
  [553,590,314,253,0.495],
  [871,590,256,290,0.532],
  [2,2,313,221,0.323],
  [319,2,266,267,0.49],
  [589,2,293,267,0.5],
  [886,2,294,259,0.444],
  [1184,2,223,288,0.491],
  [1411,2,302,274,0.34],
  [2,297,295,274,0.473],
  [301,297,300,277,0.505],
  [605,297,304,271,0.489],
  [913,297,112,291,0.517],
  [1029,297,298,257,0.481],
  [1331,297,313,236,0.5],
  [2,592,296,287,0.45],
  [302,592,289,243,0.433],
  [595,592,288,284,0.5],
  [887,592,304,274,0.224]
];
const woodlandImages=[];
if(!serpentina&&!basalt){
  for(const file of ['civic-woodland.webp','woodland-seasonal.webp']){
    const image=new Image();image.src='./'+file+'?v=1';woodlandImages.push(image);
  }
}
const woodlandSpecies={
  broad:[0,2,3,5,6,8,10,12,13,14,16,17,19,20,22,27,28,29,31],
  pine:[1,15,18,21,27,30],
  warm:[7,9,11,13,19,23,24,26,29],
  column:[4,6,17,20,25],
  wind:[3,5,12,16,21,22,27,28,31]
};
function woodlandHash(x,y){
  let n=Math.imul(Math.round(x*7),73856093)^Math.imul(Math.round(y*7),19349663);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  return (n^(n>>>16))>>>0;
}
// Start with a seeded candidate and prefer a silhouette absent from the surrounding grove.
function woodlandPicker(radius){
  const cells=new Map();
  return function choose(family,x,y){
    const gx=Math.floor(x/radius),gy=Math.floor(y/radius),near=new Map();
    for(let j=gy-1;j<=gy+1;j++)for(let i=gx-1;i<=gx+1;i++){
      for(const p of cells.get(i+','+j)??[]){
        const d=(p.x-x)**2+(p.y-y)**2;
        if(d<radius*radius)near.set(p.id,Math.min(near.get(p.id)??Infinity,d));
      }
    }
    const offset=woodlandHash(x,y)%family.length;
    let best=family[offset],distance=-1;
    for(let k=0;k<family.length;k++){
      const id=family[(offset+k)%family.length],gap=near.get(id)??Infinity;
      if(gap>distance){best=id;distance=gap;}
      if(gap===Infinity)break;
    }
    const key=gx+','+gy;
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push({id:best,x,y});return best;
  };
}
const woodlandSprites=new Map();
// Locate a solid cross-section of wood just above the lowest opaque roots.
// On forked trunks the midpoint of the whole row can fall on bare ground.
function measureTreeFoot(ctx,sx,sy,w,h){
  const rgba=ctx.getImageData(sx,sy,w,h).data;
  function widestRun(y){
    let start=0,best=0,length=0;
    for(let x=0;x<=w;x++){
      if(x<w && rgba[(y*w+x)*4+3]>=160)continue;
      if(x-start>length){length=x-start;best=start;}
      start=x+1;
    }
    return {start:best,length};
  }
  let bottom=h-1;
  while(bottom>0 && widestRun(bottom).length<3)bottom--;
  const row=Math.max(0,bottom-Math.ceil(h*.022));
  const run=widestRun(row);
  return {u:(run.start+run.length/2)/w,v:(row+.5)/h,rx:Math.max(.018,run.length/(2*w))};
}
function woodlandSprite(id){
  if(woodlandSprites.has(id))return woodlandSprites.get(id);
  const [sx,sy,w,h,root]=woodlandFrames[id],source=woodlandImages[id>>4];
  const mask=document.createElement('canvas');mask.width=w;mask.height=h;
  const m=mask.getContext('2d');m.drawImage(source,sx,sy,w,h,0,0,w,h);
  m.globalCompositeOperation='source-in';m.fillStyle=helix?'#0a1421':'#263d32';m.fillRect(0,0,w,h);
  let image=source,box=[sx,sy,w,h];
  if(helix){
    image=document.createElement('canvas');image.width=w;image.height=h;
    const n=image.getContext('2d');n.drawImage(source,...box,0,0,w,h);
    // Cool moonlit fill retains the illustrated light and dark planes under venue lights.
    n.globalCompositeOperation='source-atop';n.fillStyle='rgba(12,34,54,.57)';n.fillRect(0,0,w,h);
    box=[0,0,w,h];
  }
  // The atlas includes transparent packing pixels below the illustrated roots.
  // Use a cross-section just inside solid wood so both passes share visible pixels
  // even when the ground texture and foreground sprite are sampled separately.
  const foot=measureTreeFoot(m,0,0,w,h);
  const art={image,box,mask,root,foot,ratio:h/w};
  woodlandSprites.set(id,art);return art;
}
// Preserve a planting's approved clearance and collision point even for a leaning tree.
function fitWoodlandTree(id,rootX,rootY,left,top,right){
  const [,,sw,sh,foot]=woodlandFrames[id];
  const scale=Math.min((rootY-top)/sh,(rootX-left)/(foot*sw),(right-rootX)/((1-foot)*sw));
  return {id,x:rootX,y:rootY,w:sw*scale,h:sh*scale};
}
function woodlandContact(tree,art,lean=0){
  const dy=(art.foot.v-1)*tree.h;
  return {x:tree.x+(art.foot.u-art.root)*tree.w+dy*lean,y:tree.y+dy};
}
function paintWoodlandContact(c,t,art,foot,color){
  c.save();c.translate(foot.x,foot.y);
  c.scale(Math.max(1.5,t.w*art.foot.rx*1.2),Math.max(1.6,t.h*.034));
  const tone=c.createRadialGradient(0,0,.19,0,0,1);
  tone.addColorStop(0,color);tone.addColorStop(1,'transparent');
  c.fillStyle=tone;c.fillRect(-1,-1,2,2);c.restore();
}
function paintWoodlandTree(ctx,tree,shadow=false){
  const {id,x,y,w,h}=tree,art=woodlandSprite(id);
  if(!shadow){ctx.drawImage(art.image,...art.box,x-w*art.root,y-h,w,h);return;}
  const foot=woodlandContact(tree,art);
  paintWoodlandContact(ctx,tree,art,foot,'rgba(41,57,40,.52)');
  ctx.save();ctx.translate(foot.x,foot.y);ctx.transform(1,0,-.49,-.39,0,0);
  ctx.globalAlpha*=.29;ctx.drawImage(art.mask,-w*art.foot.u,-h*art.foot.v,w,h);ctx.restore();
}
