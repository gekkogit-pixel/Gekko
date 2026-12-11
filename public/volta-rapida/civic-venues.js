// Anchor the surveyed artwork to its front feet. The painted camera looks
// across the course, towards the upper right in the fixed world view.
function civicCameraArt(site){
  const drawWidth=152,drawHeight=115,x=site.x+16,y=site.y+27;
  const lens={x:x+drawWidth*(.962-.5),y:y-drawHeight*.930,
    angle:Math.atan2(-.15*drawHeight,.34*drawWidth)};
  return {kind:'art',x,y,tile:12,drawWidth,drawHeight,lens};
}
function civicPressWalk(site){
  const art=civicCameraArt(site);
  const stairX=art.x-art.drawWidth*.39;
  const path=[[site.gate.x,site.gate.y]];
  function curve(cx,cy,dx,dy,x,y){
    const [ax,ay]=path.at(-1);
    for(let i=1;i<=10;i++){
      const t=i/10,u=1-t;
      path.push([u**3*ax+3*u*u*t*cx+3*u*t*t*dx+t**3*x,u**3*ay+3*u*u*t*cy+3*u*t*t*dy+t**3*y]);
    }
  }
  curve(site.gate.x-51,site.gate.y+19,site.x+107,site.y+37,site.x+52,site.y+48);
  curve(site.x+16,site.y+55,stairX,site.y+61,stairX,art.y+13);
  path.push([stairX,art.y]);return path;
}
function drawCivicPress(c,site){
  const o=civicCameraArt(site),w=o.drawWidth,h=o.drawHeight,left=o.x-w/2,top=o.y-h;
  // The access walk turns around the apron to meet the front stair.
  c.save();c.translate(left,top);
  districtBox(c,-6,h*.57,w*.83,h*.51,'#a6a288',6);
  districtBox(c,-4,h*.57+2,w*.83-4,h*.51-4,'#d4c7a8',5);
  for(const x of [.01,.74])for(const y of [.69,.98])
    districtCollider(left+w*x,top+h*y,5.2);
  districtStripContacts({x:left+w*.38,y:top+h*.84,angle:0},w*.76,h*.32);
  // The floor and supports share a single ground shadow with the projected
  // silhouettes of the rail, crew and long lens. Shadows on the deck are painted.
  const mask=document.createElement('canvas');mask.width=Math.ceil(w*1.6);mask.height=Math.ceil(h*1.7);
  const m=mask.getContext('2d');
  const z=h*.22,back=.68*h,front=.98*h;
  const supports=[];
  for(const x of [.008,.195,.455,.727])supports.push(districtFoot(x*w,front-2,.024*w,3,z));
  supports.push(districtFoot(.021*w,back,.03*w,3,z),districtFoot(.716*w,back,.03*w,3,z));
  const deck=districtFoot(.012*w,back,.74*w,front-back,z);
  m.fillStyle='#283c32';m.fill(structureShadowPath(supports,0,[deck]));
  m.setTransform(1,0,-.55,-.45,.55*h*.85,1.45*h*.85);
  const [sx,sy,sw,sh]=civicFrames.press;
  m.drawImage(civicImages.press,sx,sy,sw,sh*.63,0,0,w,h*.63);
  m.resetTransform();m.globalCompositeOperation='source-in';m.fillStyle='#283c32';m.fillRect(0,0,mask.width,mask.height);
  c.globalAlpha=.30;c.drawImage(mask,0,0);c.restore();
}
function civicSeating(o){
  if(o.seating)return o.seating;
  const main=o.kind==='finish',rows=main?5:4,sections=main?3:2,per=main?10:8;
  const aisle=main?17:18,bank=(o.width-18-aisle*(sections-1))/sections,step=(o.depth-12)/rows;
  const rise=main?9.5:8.7,bow=o.width*.031;
  const curve=u=>bow*(2*u/o.width)**2;
  const point=(u,v,z)=>districtLocal(o,u,v+curve(u),z);
  const seats=[],rand=districtRandom(main?93372:3758);
  for(let i=0;i<rows;i++)for(let s=0;s<sections;s++)for(let j=0;j<per;j++){
    const u=-o.width/2+9+s*(bank+aisle)+(j+.5)*bank/per+(i%2?.65:-.65);
    const v=-o.depth/2+5+(i+.55)*step,z=5+(rows-i)*rise;
    const [x,y]=point(u,v,z);
    // The finish crowd looks north. The east terrace has its own three-quarter artwork.
    const views=main?[0,1,4,5,8,9]:[2,3,6,7,10,11];
    let index=Math.floor(rand()*views.length);
    if(views[index]===seats.at(-1)?.model)index=(index+1+Math.floor(rand()*5))%6;
    const model=views[index];
    seats.push({u,v,z,x,y,i,col:j+s*per,model,seed:Math.floor(rand()*4800),scale:.94+rand()*.11});
  }
  // The frontmost row in screen space must occlude the bodies farther behind it.
  seats.sort((a,b)=>(a.y+a.z)-(b.y+b.z));
  o.seating={rows,sections,per,aisle,bank,step,rise,curve,point,seats};return o.seating;
}
function drawCivicStand(c,o,shadow){
  const {rows,sections,bank,aisle,step,rise,curve,point}=civicSeating(o);
  const w=o.width,rear=-o.depth/2+5,rail=5+rows*rise;
  const us=Array.from({length:25},(_,i)=>w*(i/24-.5));
  const posts=us.filter((_,i)=>i%2===0);
  if(shadow){
    const solid=[],railPieces=[];
    // Each section casts from its actual curved footprint. The upper tiers and rail
    // contribute their own height, without stacking opacity over the lower deck.
    for(let i=0;i<rows;i++)for(let j=1;j<us.length;j++){
      const a=us[j-1],b=us[j],v=rear+i*step,z=5+(rows-i)*rise;
      solid.push([[a,v+curve(a),z],[b,v+curve(b),z],[b,v+step+curve(b),z],[a,v+step+curve(a),z]]);
    }
    for(const u of posts)solid.push(districtFoot(u-1.8,rear+curve(u)-1.5,3.6,3,rail+16));
    for(let j=1;j<us.length;j++){
      const a=us[j-1],b=us[j];
      railPieces.push([[a,rear+curve(a),rail+15],[b,rear+curve(b),rail+15],
        [b,rear+curve(b)+1,rail+17],[a,rear+curve(a)+1,rail+17]]);
    }
    // The narrow rail is elevated; its gap stays open to light.

    c.save();c.translate(o.x,o.y);c.rotate(o.angle);c.fillStyle='#283b365a';
    c.fill(structureShadowPath(solid,o.angle,railPieces));c.restore();
    districtStripContacts(o,w,o.depth);return;
  }
  for(let k=0;k<rows;k++){
    const i=Math.cos(o.angle)>0?k:rows-1-k,v=rear+i*step,z=5+(rows-i)*rise;
    const outline=[...us.map(u=>[u,v]),...us.slice().reverse().map(u=>[u,v+step])];
    for(let j=0;j<outline.length;j++){
      const a=outline[j],b=outline[(j+1)%outline.length],pa=point(...a,0),pb=point(...b,0);
      if(pb[0]>pa[0])continue;
      districtPoly(c,[pa,pb,point(...b,z),point(...a,z)],i===0?'#446257':'#586f5e');
      if(i===0){
        districtLine(c,[point(...a,5),point(...b,5)],'#344f48',3);
        districtLine(c,[point(...a,z-5),point(...b,z-5)],'#8d9777',2);
        if(j%2===0)districtLine(c,[point(...a,3),point(...a,z-5)],'#354f48',2.4);
        if(a[1]===b[1] && Math.abs(a[0]-b[0])<w/12){
          const mid=(a[0]+b[0])/2,one=a[0]*.80+b[0]*.20,two=b[0]*.80+a[0]*.20;
          districtPoly(c,[point(one,a[1],z-10),point(two,a[1],z-10),point(two,a[1],13),point(one,a[1],13)],'#537165');
          districtLine(c,[point(one,a[1],z-10),point(two,a[1],z-10)],'#9ba48a',.9);
          if(j%4===1)for(let v=0;v<3;v++)districtLine(c,[point(mid-3.4,a[1],z-17-v*2.5),point(mid+3.4,a[1],z-17-v*2.5)],'#42584e',1.15);
        }
      }
    }
    districtPoly(c,outline.map(([u,d])=>point(u,d,z)),'#b7ac8b','#677668');
    for(let s=0;s<sections;s++){
      const x=-w/2+9+s*(bank+aisle);
      const sample=Array.from({length:9},(_,n)=>x+n*bank/8);
      {
        const a=v+step*.42;
        // A raised seat board supports a seated pelvis. Feet stay on the tread below.
        for(const u of [x+5,x+bank*.5,x+bank-5])
          districtLine(c,[point(u,a+2,z+.3),point(u,a+2,z+5.7)],'#766750',2);
        districtPoly(c,[...sample.map(u=>point(u,a+step*.18,z+5.8)),...sample.slice().reverse().map(u=>point(u,a+step*.18,z+4.1))],'#856346');
        districtPoly(c,[...sample.map(u=>point(u,a,z+5.8)),...sample.slice().reverse().map(u=>point(u,a+step*.18,z+5.8))],
          '#bc9669');
        districtLine(c,sample.map(u=>point(u,a+1,z+6.0)),'#dfc199',1);
      }
      if(s<sections-1)for(let n=0;n<3;n++){
        const d=v+n*step/3;
        districtLine(c,[point(x+bank+2,d,z),point(x+bank+aisle-2,d,z)],'#f0dfac',2);
      }
    }
    districtLine(c,us.map(u=>point(u,v+step-1,z)),'#e7d7ac',1.65);
  }
  for(const u of posts){
    districtLine(c,[point(u,rear,rail),point(u,rear,rail+16)],'#3f6259',2.8);
    districtOval(c,...point(u,rear,rail+16),2,1.65,'#c4ac72');
  }
  districtLine(c,us.map(u=>point(u,rear,rail+16)),'#5d7c6d',2.1);
  for(const u of [-w/2+14,w/2-14]){
    const [x,y]=point(u,rear,rail+15);
    c.beginPath();c.arc(x,y,6,0,2*Math.PI);c.strokeStyle='#bd9c5d';c.lineWidth=2;c.stroke();
    districtLine(c,[[x-4,y+2],[x+4,y-2]],'#d6b878',1.4);
  }
  c.save();c.translate(o.x,o.y);c.rotate(o.angle);c.translate(0,o.depth/2+9);
  districtBox(c,-59,-6,118,13,'#236b60',2);
  if(Math.cos(o.angle)<0)c.rotate(Math.PI);
  c.fillStyle='#fff0c8';c.textAlign='center';c.textBaseline='middle';c.font='bold 9px system-ui';c.fillText('◈   SPOKE WORKS',0,0);c.restore();
}
