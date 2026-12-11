// Ground irradiance and shadow transmission are baked when the circuit loads.
// Each bank can remove only its own light at the receiving patch of ground.
const helixOpticalBanks=new WeakMap();
function helixBanks(lamp){
  if(helixOpticalBanks.has(lamp))return helixOpticalBanks.get(lamp);
  const banks=[];
  function add(p,focus,width,power){
    const dx=p.x-lamp.head.x,dy=p.y-lamp.head.y,d=Math.hypot(dx,dy);
    banks.push({x:lamp.head.x,y:lamp.head.y,cos:dx/d,sin:dy/d,length:d/focus,width,power});
  }
  add(lamp.target,.60,260,.90);
  add({x:lamp.gate.x+lamp.nx*63+lamp.gate.tx*23,y:lamp.gate.y+lamp.ny*63+lamp.gate.ty*23},.61,238,.39);
  if(lamp.crossAim)add(lamp.crossAim,.60,205,.37);
  helixOpticalBanks.set(lamp,banks);return banks;
}
function helixBeamAlpha(t,v,axial){
  if(t<=0||t>=1||Math.abs(v)>=1)return 0;
  const gate=Math.min(1,t/.055,(1-t)/.12);
  const main=148*(1-v*v)**2*axial;
  const shaft=62*Math.max(0,1-Math.abs(v)*2.7)**2*Math.exp(-t*5);
  return (main+shaft)*gate/255;
}
function helixIrradiance(lamp,x,y){
  if(lamp.optic)return helixVenueEnergy(lamp,x,y);
  const radius=helixSpillRadius,dx=x-lamp.x,dy=y-lamp.y;
  let energy=.19*Math.max(0,1-Math.hypot(dx,dy)/radius);
  for(const b of helixBanks(lamp)){
    const ex=x-b.x,ey=y-b.y,t=(ex*b.cos+ey*b.sin)/b.length;
    if(t<=0||t>=1)continue;
    const v=(-ex*b.sin+ey*b.cos)/(b.width*(.056+.94*t**.62));
    energy+=b.power*helixBeamAlpha(t,v,Math.exp(-.5*((t-.61)/.24)**2));
  }
  return energy;
}
const helixSpillRadius=238;
let helixReceivers;
function helixPrepareReceivers(venueLamps){
  if(helixReceivers)return helixReceivers;
  const step=12,cols=Math.ceil(W/step),rows=Math.ceil(H/step),total=new Float32Array(cols*rows);
  const venueExposure=new Float32Array(cols*rows),venueGround=new Float32Array(cols*rows);
  const fields=[...helixLayout.lamps,...venueLamps].map(lamp=>{
    let xl=lamp.x-helixSpillRadius,xr=lamp.x+helixSpillRadius,yt=lamp.y-helixSpillRadius,yb=lamp.y+helixSpillRadius;
    if(lamp.optic){
      const o=lamp.optic;xl=o.x0;xr=o.x1;yt=o.y0-o.rise;yb=o.y1;
    }else for(const b of helixBanks(lamp))for(const t of [0,1])for(const side of [-1,1]){
      const x=b.x+b.length*t*b.cos-side*b.width*b.sin,y=b.y+b.length*t*b.sin+side*b.width*b.cos;
      xl=Math.min(xl,x);xr=Math.max(xr,x);yt=Math.min(yt,y);yb=Math.max(yb,y);
    }
    const x0=Math.max(0,Math.floor(xl/step)),y0=Math.max(0,Math.floor(yt/step));
    const w=Math.min(cols,Math.ceil(xr/step)+1)-x0,h=Math.min(rows,Math.ceil(yb/step)+1)-y0;
    const energy=new Float32Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const wx=(x0+x+.5)*step,wy=(y0+y+.5)*step,at=(y0+y)*cols+x0+x;
      const val=helixIrradiance(lamp,wx,wy);
      energy[y*w+x]=val;total[at]+=val;
      if(lamp.optic){
        venueGround[at]+=val;
        // Roofs and upper storeys project north of their ground footprints.
        const h=lamp.optic.rise;
        venueExposure[at]+=Math.max(val,helixVenueEnergy(lamp,wx,wy+h*.5),helixVenueEnergy(lamp,wx,wy+h));
      }
    }
    return {lamp,x0,y0,w,h,energy};
  });
  for(const f of fields){
    const mask=document.createElement('canvas');mask.width=f.w;mask.height=f.h;
    const ctx=mask.getContext('2d'),data=ctx.createImageData(f.w,f.h);
    for(let y=0;y<f.h;y++)for(let x=0;x<f.w;x++){
      const i=y*f.w+x,e=f.energy[i],sum=total[(y+f.y0)*cols+x+f.x0];
      // Wide fixtures and bounce light fill most of a venue's penumbra.
      const direct=f.lamp.optic ? e*.32 : e;
      data.data[4*i+3]=255*helixLostLight(direct,sum);
    }
    ctx.putImageData(data,0,0);f.mask=mask;
  }
  helixReceivers={step,cols,rows,total,fields,venueLamps,venueExposure,venueGround};return helixReceivers;
}
function helixLostLight(blocked,total){
  return .83*blocked/(.195+total)*Math.min(1,blocked/.125);
}

// The illustration contains two separate objects. Coordinates below are on
// its 420-wide reference drawing; the Y of a ground footprint is a tyre or
// post contact, while the crane is measured at its actual height in the image.
function helixRescueShadow(c,item,art){
  const scale=item.w/420,h=item.w*art.ratio;
  const left=item.x-item.w/2,top=item.y-h;
  const wheels=[[57,165,10],[168,165,9],[202,165,9],
    [57,106,9],[168,106,8],[202,106,8]];
  const chassis=[[7,104],[235,104],[237,155],[9,155]];
  const hut=[[254,164],[378,173],[412,155],[291,147]];
  function contact(points){
    c.beginPath();c.moveTo(...points[0]);
    for(const p of points.slice(1))c.lineTo(...p);
    c.closePath();c.fill();
  }
  c.save();c.translate(left,top);c.scale(scale,scale);
  c.fillStyle='rgba(8,15,23,.31)';
  contact(chassis);
  contact(hut);
  for(const [x,y,r] of wheels)helixEllipse(c,x,y-1,r,3.7,'rgba(6,12,19,.55)',-.08);
  for(const [x,y] of [[256,164],[377,174],[410,157],[320,178],[362,179]])
    helixEllipse(c,x,y,4.2,1.9,'rgba(6,12,19,.48)');
  c.restore();
  function castParts(m,project,eaveLight=false){
    m.lineJoin=m.lineCap='round';
    function face(vertices){
      if(eaveLight && vertices.every(p=>p[2]>=81))return;
      m.beginPath();
      vertices.forEach(([x,y,z],i)=>{
        const [px,py]=project(x,y,z);
        if(i)m.lineTo(px,py);else m.moveTo(px,py);
      });
      m.closePath();m.fill();
    }
    function solid(plan,bottom,heights){
      const base=plan.map(([x,y])=>[x,y,bottom]);
      const lid=plan.map(([x,y],i)=>[x,y,Array.isArray(heights)?heights[i]:heights]);
      face(base);face(lid);
      for(let i=0;i<plan.length;i++){const j=(i+1)%plan.length;face([base[i],base[j],lid[j],lid[i]]);}
    }
    solid(chassis,10,23);
    solid([[10,107],[76,107],[76,152],[10,152]],16,[36,50,50,36]);
    solid([[86,103],[236,103],[236,155],[86,155]],12,39);
    for(const [x,y,r] of wheels)solid([[x-r,y-2],[x-2,y+1],[x+r,y-2],[x+r*.6,y-5]],0,22);
    // Each endpoint is on the visible boom or chain. Its ground projection
    // stays independent of the truck body wherever there is air underneath.
    function boom(x,y,z,u,v,e,width){
      if(eaveLight && Math.min(z,e)>=81)return;
      m.beginPath();m.moveTo(...project(x,y+z,z));
      m.lineTo(...project(u,v+e,e));m.lineWidth=width;m.stroke();
    }
    boom(109,94,34,122,80,49,15);
    boom(122,80,49,220,68,61,12);
    boom(221,69,60,221,88,41,3.2);
    boom(221,88,41,222,95,34,4.5);
    // The eaves, ridge and rescue stretcher cast their own silhouettes.
    if(!eaveLight){
      solid(hut,0,[90,90,96,96]);
      face([[254,164,90],[320,162,120],[353,146,118],[291,147,96]]);
      face([[320,162,120],[378,173,90],[412,155,96],[353,146,118]]);
    }
    solid([[314,177],[365,178],[378,170],[324,170]],12,25);
  }
  helixShadeObject(c,item.x,item.y,scale*124,item.w*.70,(m,cast)=>{
    m.save();m.translate(left,top);m.scale(scale,scale);
    castParts(m,(x,y,z)=>[x+cast.x*z,y+cast.y*z]);
    m.restore();
  });
  // The amber work light already painted on the shelter eave lights a small
  // patch of paving. Remove only that light where the vehicle blocks it.
  const light=document.createElement('canvas');light.width=540;light.height=300;
  const b=light.getContext('2d');b.translate(65,0);
  b.save();b.translate(239,173);b.rotate(-.16);b.scale(1,.43);
  const glow=b.createRadialGradient(0,0,3,0,0,223);
  glow.addColorStop(0,'rgba(230,180,109,.27)');glow.addColorStop(.55,'rgba(222,175,117,.16)');
  glow.addColorStop(1,'rgba(220,176,119,0)');b.fillStyle=glow;b.fillRect(-223,-223,446,446);b.restore();
  const blocked=document.createElement('canvas');blocked.width=light.width;blocked.height=light.height;
  const mask=blocked.getContext('2d');mask.translate(65,0);
  castParts(mask,(x,y,z)=>{
    const factor=81/Math.max(6,81-z);
    return [279+(x-279)*factor,161+(y-161)*factor];
  },true);
  b.globalCompositeOperation='destination-out';b.filter='blur(2px)';b.drawImage(blocked,-65,0);
  c.drawImage(light,left-65*scale,top,light.width*scale,light.height*scale);
}
function helixContributors(x,y,height,radius){
  const {fields,step}=helixPrepareReceivers(),ranked=[];
  const reach=radius+height*1.85+step;
  for(const f of fields){
    if(x+reach<f.x0*step||x-reach>(f.x0+f.w)*step||y+reach<f.y0*step||y-reach>(f.y0+f.h)*step)continue;
    const ox=f.lamp.head.x,oy=f.lamp.head.y+(f.lamp.height??48),dx=x-ox,dy=y-oy,d=Math.hypot(dx,dy)||1;
    const factor=Math.min(1.85,d/Math.max(75,140-height*.34));
    const cast={x:dx/d*factor,y:dy/d*factor};
    const mid=helixIrradiance(f.lamp,x+cast.x*height*.45,y+cast.y*height*.45);
    let energy=Math.max(mid,helixIrradiance(f.lamp,x,y));
    if(radius>15 && d<860){
      const reach=radius*.70;
      energy=Math.max(energy,helixIrradiance(f.lamp,x-reach,y),helixIrradiance(f.lamp,x+reach,y),
        helixIrradiance(f.lamp,x,y-reach),helixIrradiance(f.lamp,x,y+reach));
    }
    if(energy>.012)ranked.push({f,energy,cast});
  }
  return ranked.sort((a,b)=>b.energy-a.energy).slice(0,3);
}
let helixShadowSurface;
function helixShadeObject(c,x,y,height,radius,paint,exclude){
  const lit=helixContributors(x,y,height,radius);
  if(!lit.length)return;
  const step=helixReceivers.step;
  helixShadowSurface??=document.createElement('canvas');
  for(const {f,cast} of lit){
    if(f.lamp===exclude)continue;
    const x0=Math.floor(x-radius+Math.min(0,cast.x*height))-3,y0=Math.floor(y-radius+Math.min(0,cast.y*height))-3;
    const w=Math.ceil(2*radius+Math.abs(cast.x*height))+8,h=Math.ceil(2*radius+Math.abs(cast.y*height))+8;
    const tile=helixShadowSurface;
    if(tile.width<w)tile.width=w;
    if(tile.height<h)tile.height=h;
    const m=tile.getContext('2d');
    m.save();m.clearRect(0,0,w,h);m.beginPath();m.rect(0,0,w,h);m.clip();
    m.translate(-x0,-y0);m.fillStyle=m.strokeStyle='#101b29';
    paint(m,cast);
    m.globalCompositeOperation='destination-in';
    m.drawImage(f.mask,f.x0*step,f.y0*step,f.w*step,f.h*step);
    m.restore();
    c.drawImage(tile,0,0,w,h,x0,y0,w,h);
  }
}
