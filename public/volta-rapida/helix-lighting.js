// Floodlights, their illuminated footprints and their receivers share world coordinates.
function helixInSite(s,x,y){
  const dx=x-s.x,dy=y-s.y,c=Math.cos(s.angle),n=Math.sin(s.angle);
  return {x:c*dx+n*dy,y:-n*dx+c*dy};
}
function helixReserved(s,x,y,pad){
  const p=helixInSite(s,x,y);
  const publicFront=s.kind==='finish'||s.kind==='terrace'||s.kind==='pitHall';
  const rear=s.kind==='timing'?105:45;
  // Keep the entire view from seats and garage bays to the near kerb open.
  const front=publicFront?Math.hypot(s.gate.x-s.x,s.gate.y-s.y)-TRACK.halfWidth+23:s.depth*.5+30;
  return Math.abs(p.x)<s.width*.56+pad+12 && p.y>-s.depth*.5-rear-pad && p.y<front+pad;
}
function helixPlanLights(sites){
  const lamps=[],count=Math.ceil(TRACK.length/176),spacing=TRACK.length/count;
  for(let i=0;i<count;i++){
    let lamp;
    for(const shift of [0,-.19,.19,-.37,.37]){
      const gate=TRACK.pointAt((i+.5+shift)*spacing);
      for(const side of i%2?[1,-1]:[-1,1]){
        for(const offset of [186,215,244]){
          const nx=gate.ty*side,ny=-gate.tx*side;
          const x=gate.x+nx*offset,y=gate.y+ny*offset;
          const head={x:x-nx*18,y:y-48-ny*18};
          if(Math.abs(TRACK.offsetAt(x,y))<TRACK.halfWidth*2+8 ||
             Math.abs(TRACK.offsetAt(head.x,head.y))<TRACK.halfWidth+12 ||
             lamps.some(p=>Math.hypot(x-p.x,y-p.y)<94))continue;
          if(sites.some(s=>[0,.5,1].some(t=>helixReserved(s,x+(head.x-x)*t,y+(head.y-y)*t,19))))continue;
          lamp={x,y,head,gate,nx,ny,target:{x:gate.x-nx*20,y:gate.y-ny*20},warm:i%5===0};
          break;
        }
        if(lamp)break;
      }
      if(lamp)break;
    }
    if(lamp)lamps.push(lamp);
  }
  // The pit wall and the broadcast chicane can only be lit from one side.
  // Aim the outer bank across the far kerb while leaving the public frontage free.
  for(const [start,end] of [[.076,.139],[.396,.478]]){
    for(let s=start*TRACK.length;s<=end*TRACK.length;s+=120){
      const p=TRACK.pointAt(s),target={x:p.x-p.ty*73,y:p.y+p.tx*73};
      let best,score=Infinity;
      for(const lamp of lamps){
        if(lamp.crossAim)continue;
        const dx=target.x-lamp.x,dy=target.y-lamp.y,dist=Math.hypot(dx,dy);
        if(dist<80||dist>415||-(dx*lamp.nx+dy*lamp.ny)<dist*.52)continue;
        const cost=Math.hypot(lamp.gate.x-p.x,lamp.gate.y-p.y)+.35*Math.abs(dist-200);
        if(cost<score){score=cost;best=lamp;}
      }
      if(best)best.crossAim=target;
    }
  }
  return lamps;
}

const helixBeamTextures=[];
function helixLightTexture(warm){
  const index=Number(warm);
  if(helixBeamTextures[index])return helixBeamTextures[index];
  const tile=document.createElement('canvas');
  tile.width=256;tile.height=240;
  const c=tile.getContext('2d'),pixels=c.createImageData(tile.width,tile.height);
  for(let x=0;x<tile.width;x++){
    const t=x/(tile.width-1);
    const radius=.056+.94*Math.pow(t,.62);
    const axial=Math.exp(-.5*((t-.61)/.24)**2);
    for(let y=0;y<tile.height;y++){
      const v=(2*y/(tile.height-1)-1)/radius;
      const i=(y*tile.width+x)*4;
      pixels.data[i]=warm?244:199;
      pixels.data[i+1]=warm?223:218;pixels.data[i+2]=warm?192:236;
      pixels.data[i+3]=Math.round(255*helixBeamAlpha(t,v,axial));
    }
  }
  c.putImageData(pixels,0,0);helixBeamTextures[index]=tile;return tile;
}
function paintHelixLighting(c){
  // Optical axes start at the actual lamp heads. Broad asymmetric sports optics
  // overlap on the racing surface and fall off naturally beyond the far kerb.
  for(const light of helixLayout.lamps){
    helixGlow(c,light.x,light.y,helixSpillRadius,'rgba(154,178,189,.19)');
    for(const b of helixBanks(light)){
      c.save();c.translate(b.x,b.y);c.rotate(Math.atan2(b.sin,b.cos));c.globalAlpha=b.power;
      c.drawImage(helixLightTexture(light.warm),0,-b.width,b.length,2*b.width);c.restore();
    }
  }
}

// Low-profile venue lights face the occupied footprint from its perimeter.
// A long grandstand has a bank for each section of seats, mounted on the fascia.
function helixVenueLamps(districts){
  const lights=[];
  for(const s of [...helixLayout.stands,...districts.yards]){
    const w=s.width??202,d=s.depth??106,stand=s.kind==='finish'||s.kind==='terrace';
    const rise=({timing:85,pitHall:100,club:48,helix:64,finish:38,terrace:38,podium:24,partner:14})[s.kind]??44;
    const cos=Math.cos(s.angle),sin=Math.sin(s.angle);
    function mount(x,y,z,tx,ty,hw,hd,fascia=false){
      const foot=gpLocal(s,x,y),aim=gpLocal(s,tx,ty);
      // Penumbra extends a short distance past the paving and falls to zero.
      const edge=stand?36:29,rx=hw*1.45+edge,ry=hd*1.45+edge;
      const dx=Math.abs(cos)*rx+Math.abs(sin)*ry,dy=Math.abs(sin)*rx+Math.abs(cos)*ry;
      lights.push({...foot,head:{x:foot.x,y:foot.y-z},height:z,angle:s.angle,fascia,
        optic:{...aim,cos,sin,hw,hd,edge,rise,x0:aim.x-dx,x1:aim.x+dx,y0:aim.y-dy,y1:aim.y+dy}});
    }
    if(stand){
      const n=s.kind==='finish'?5:3,span=w/n;
      for(let i=0;i<n;i++){
        const x=(i+.5-n/2)*span;
        mount(x,-d*.411,30,x,0,span*.45,d*.48,true);
      }
    }else if(s.kind==='pitHall'){
      const span=w/4;
      for(let i=0;i<4;i++){
        const x=(i-1.5)*span;
        // Light the mechanics from the garage lintel, keeping the bays open.
        mount(x,d*.16,26,x,5,span*.50,d*.57,true);
      }
    }else{
      // End lamps light the central bays as well as the two entrances.
      const n=Math.max(2,Math.ceil(w/105)),span=w/n;
      for(let i=0;i<n;i++){
        const x=(i+.5-n/2)*span,side=i%2?1:-1;
        const lx=i===0?-w*.5-3:i===n-1?w*.5+3:x;
        mount(lx,side*d*.46,18,x,0,span*.46,d*.49);
      }
    }
  }
  return lights;
}
function helixVenueEnergy(lamp,x,y){
  const o=lamp.optic,dx=x-o.x,dy=y-o.y;
  const u=(dx*o.cos+dy*o.sin)/(1.45*o.hw+o.edge),v=(dy*o.cos-dx*o.sin)/(1.45*o.hd+o.edge);
  const r=u*u+v*v;
  if(r>=1)return 0;
  const near=Math.max(0,1-Math.hypot(x-lamp.x,y-lamp.y)/(2*(o.hw+o.hd)));
  return (1-r*r)*(1-r*r)*(.85+.34*near);
}
function helixVenueFixture(c,lamp){
  const {x,y,head,angle,fascia}=lamp;
  if(!fascia){
    helixEllipse(c,x,y,2.7,1.35,'#283443');
    helixStroke(c,[{x,y},head],'#263745',2.6);
    helixStroke(c,[{x:x-.6,y:y-1},{x:head.x-.6,y:head.y}],'#7a8992',.85);
  }
  c.save();c.translate(head.x,head.y);c.rotate(angle);
  gpBox(c,-4.8,-1.65,9.6,3.3,1,'#354352');
  c.fillStyle='#fff3cd';c.fillRect(-3.7,-.75,7.4,1.5);
  helixGlow(c,0,0,10,'rgba(255,234,188,.22)');c.restore();
}

let helixNightField;
// Use the actual drawn silhouettes: a tall roof receives light at roof level,
// but the empty ground behind that roof receives only the local ground spill.
function helixOccupiedSurfaces(ctx,districts){
  paintHelixWalks(ctx,districts.walks.paths);
  helixConcourses(ctx);
  for(const yard of districts.yards){
    paintHelixYard(ctx,yard);
    for(const item of yard.items)helixPaintSprite(ctx,item,false);
  }
  for(const s of helixLayout.stands){
    if(s.kind==='finish'||s.kind==='terrace')helixDeck(ctx,s);else helixFacility(ctx,s);
  }
}
function paintHelixNightExposure(c,districts){
  // Grade the completed scenery, including textured buildings and foliage.
  // The track keeps its existing floodlit exposure. Beyond the kerb, the
  // transition and the real light reaching the ground determine the falloff.
  const {cols,rows,step,total,venueExposure,venueGround}=helixPrepareReceivers();
  const mask=document.createElement('canvas');mask.width=cols;mask.height=rows;
  const m=mask.getContext('2d',{willReadFrequently:true}),pixels=m.createImageData(cols,rows);
  const banks=document.createElement('canvas');banks.width=cols;banks.height=rows;
  const light=banks.getContext('2d'),lit=light.createImageData(cols,rows);
  const spill=light.createImageData(cols,rows);
  for(let i=0;i<total.length;i++){
    const k=4*i;pixels.data[k]=9;pixels.data[k+1]=31;pixels.data[k+2]=62;
    const fill=Math.min(1,venueExposure[i]/.86);
    pixels.data[k+3]=255*.65/(1+2.8*Math.max(0,total[i]-venueGround[i]));
    lit.data[k]=255;lit.data[k+1]=249;lit.data[k+2]=238;lit.data[k+3]=255*fill;
    spill.data[k]=255;spill.data[k+1]=249;spill.data[k+2]=238;
    spill.data[k+3]=255*.24*Math.min(1,venueGround[i]);
  }
  light.putImageData(lit,0,0);
  m.putImageData(pixels,0,0);m.scale(1/step,1/step);
  m.globalCompositeOperation='destination-out';m.lineJoin=m.lineCap='round';
  let previous=1;
  for(let band=17;band>=0;band--){
    const t=band/18,remaining=t*t*(3-2*t);
    m.lineWidth=2*(TRACK.halfWidth+18+108*t);
    m.strokeStyle='rgba(0,0,0,'+(1-remaining/previous)+')';m.stroke(TRACK.path);
    previous=remaining;
  }
  // Preserve the visible sources themselves. Light from doors and small
  // service beacons falls off within a few metres of the fixture.
  function practical(x,y,r,amount){helixGlow(m,x,y,r,'rgba(0,0,0,'+amount+')');}
  for(const lamp of helixLayout.lamps)practical(lamp.head.x,lamp.head.y,28,.97);
  for(const yard of districts.yards){
    for(const x of [-87,89]){const p=gpLocal(yard,x,44);practical(p.x,p.y-5,15,.68);}
    if(yard.landmark==='rescue'){
      const item=yard.items[0],ratio=item.w/420,left=item.x-item.w/2,top=item.y-item.w*helixSprite('rescue').ratio;
      for(const [x,y,r] of [[55,65,14],[55,89,14],[318,65,21],[329,112,49]])
        practical(left+x*ratio,top+y*ratio,r*ratio,.78);
    }
  }
  const pits=helixLayout.pits;
  for(let bay=0;bay<8;bay++)practical(pits.x+(bay-3.5)*pits.width*.98*.835/8,pits.y+28,29,.55);
  const fine=3,fw=Math.ceil(W/fine),fh=Math.ceil(H/fine);
  const wash=document.createElement('canvas');wash.width=fw;wash.height=fh;
  const l=wash.getContext('2d');l.scale(1/fine,1/fine);
  helixOccupiedSurfaces(l,districts);
  l.globalCompositeOperation='source-in';l.drawImage(banks,0,0,cols*step,rows*step);
  light.putImageData(spill,0,0);l.globalCompositeOperation='destination-over';l.drawImage(banks,0,0,cols*step,rows*step);
  const grade=document.createElement('canvas');grade.width=fw;grade.height=fh;
  const g=grade.getContext('2d',{willReadFrequently:true});g.drawImage(mask,0,0,cols*step/fine,rows*step/fine);
  g.globalCompositeOperation='destination-out';g.drawImage(wash,0,0);
  // The live crowd samples the same grade as the finished seating.
  helixNightField={image:grade,step:fine};
  c.save();c.globalCompositeOperation='multiply';c.imageSmoothingEnabled=true;
  c.drawImage(grade,0,0,fw*fine,fh*fine);
  // Relight the midtones, retaining ink, material colour and bright detail.
  c.globalCompositeOperation='soft-light';c.globalAlpha=.83;c.drawImage(wash,0,0,fw*fine,fh*fine);
  c.globalCompositeOperation='screen';c.globalAlpha=.027;c.drawImage(wash,0,0,fw*fine,fh*fine);c.restore();
}
function helixMast(c,lamp){
  const {x,y,head,nx,ny}=lamp;
  const knee={x:x-nx*3,y:y-35},base={x,y},ankle={x,y:y-2};
  const tip={x:head.x,y:head.y+1};
  const strut=(a,b,tint,thickness)=>helixStroke(c,[a,b],tint,thickness);
  c.save();c.lineCap='round';c.lineJoin='round';
  helixEllipse(c,x,y,8.2,4.3,'#354456');
  helixShadeObject(c,x,y,48,20,(m,cast)=>{
    m.lineCap='round';m.lineWidth=2.8;m.beginPath();m.moveTo(x,y);m.lineTo(head.x+cast.x*48,head.y+48+cast.y*48);m.stroke();
  },lamp);
  strut(ankle,knee,'#142734',6.8);strut(knee,tip,'#172b39',5.6);
  strut({x:x-1,y:y-2},{x:knee.x-1,y:knee.y},'#9aabb0',2.6);
  strut(knee,tip,'#9eafb4',2.7);
  strut({x:x-nx*1.2,y:y-26},{x:tip.x+nx*3,y:tip.y+ny*3},'#758695',1.6);
  gpBox(c,x-4.3,y-3,8.6,4.5,1.4,'#849294','#354756');
  gpBox(c,x-3.5,y-15,5.4,7,1.2,'#516373','#2d3c49');
  c.fillStyle='#d4a06e';c.fillRect(x-2.2,y-13,2.5,1.4);
  const angle=Math.atan2(-ny,-nx);
  c.translate(head.x,head.y);c.rotate(angle);c.scale(1.18,1.22);
  helixStroke(c,[{x:-2,y:-12},{x:-4,y:0},{x:-2,y:12}],'#293a4b',3);
  for(const side of [-1,1]){
    c.save();c.translate(0,side*6.4);c.rotate(side*.15);
    helixPolygon(c,[{x:-7,y:-5.5},{x:2,y:-6.8},{x:6.3,y:-4.4},{x:6.3,y:4.4},{x:2,y:6.6},{x:-7,y:4.7}],'#46576c','#172635',1.1);
    for(let i=0;i<3;i++)strut({x:-5+i*1.8,y:-4.2},{x:-5+i*1.8,y:4.1},'#788998',.65);
    gpBox(c,.5,-5,5.9,10,2,lamp.warm?'#ffebb9':'#e6f5fa');
    c.fillStyle='#fffbea';c.fillRect(3,-4,2,8);c.restore();
  }
  if(lamp.crossAim){
    gpBox(c,-5.5,-3.4,6.5,6.8,1.4,'#aec2cf','#344759');
    c.fillStyle='#fcf3d9';c.fillRect(-1,-2,2.1,4.3);
  }
  helixGlow(c,4,0,24,'rgba(227,242,249,.43)');c.restore();
}

// One opaque union before applying alpha avoids bands where roof and supports overlap.
function helixCastPolygon(path,s,vertices,cast){
  const base=vertices.map(v=>gpLocal(s,v[0],v[1]));
  const top=base.map((p,i)=>({x:p.x+cast.x*vertices[i][2],y:p.y+cast.y*vertices[i][2]}));
  function face(points){
    let area=0;
    for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a.x*b.y-a.y*b.x;}
    if(area<0)points=points.slice().reverse();
    path.moveTo(points[0].x,points[0].y);
    for(const p of points.slice(1))path.lineTo(p.x,p.y);
    path.closePath();
  }
  face(base);face(top);
  for(let i=0;i<base.length;i++){const j=(i+1)%base.length;face([base[i],base[j],top[j],top[i]]);}
}
function helixVenueShadow(c,s){
  if(s.kind==='podium'){
    helixShadeObject(c,s.x,s.y,4,74,(m,cast)=>{
      const p=new Path2D(),hw=s.width/2,hd=s.depth/2;
      helixCastPolygon(p,s,[[-hw,-hd,4],[hw,-hd,4],[hw,hd,4],[-hw,hd,4]],cast);m.fill(p);
    });return;
  }
  if(['club','timing','pitHall','helix'].includes(s.kind))return;
  const w=s.width,d=s.depth,stand=s.kind==='finish'||s.kind==='terrace';
  const height=stand?35:s.kind==='broadcast'?4:13;
  helixShadeObject(c,s.x,s.y,height,Math.hypot(w,d)*.53,(m,cast)=>{
    const path=new Path2D();
    const box=(x,y,b,l,h,rear=h)=>helixCastPolygon(path,s,[[x-b/2,y-l/2,rear],[x+b/2,y-l/2,rear],[x+b/2,y+l/2,h],[x-b/2,y+l/2,h]],cast);
    if(stand){box(0,0,w*.99,d*.96,5,22);box(0,-d*.38,w*1.01,d*.18,29,35);}
    else if(s.kind==='broadcast')box(0,0,57,47,4);
    else box(0,0,w,12,13);
    m.fill(path);
  });
}
