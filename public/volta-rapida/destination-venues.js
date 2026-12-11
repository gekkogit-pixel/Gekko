function districtSeatOffset(o,u){
  return destinationId==='tramway'&&Math.abs(u)>o.width*.22?4:0;
}
function districtStand(c,o,shadow){
  if(civic){drawCivicStand(c,o,shadow);return;}
  const p=districtPalette,w=o.width,h=o.depth,rows=o.kind==='finish'?4:3,step=h/rows;
  const city=destinationId==='tramway',space=!city;
  const banks=city?3:2,seat=city?['#a3634f','#c7976d']:['#688b98','#bbc9bd'];
  const volumes=[];
  for(let k=0;k<rows;k++){
    const i=Math.cos(o.angle)>=0?k:rows-1-k;
    for(let j=0;j<banks;j++){
      const cell=w/banks,margin=city?3.2:6,u=-w/2+j*cell+margin;
      const offset=districtSeatOffset(o,u+cell*.5),y=-h/2+i*step+offset,z=(rows-i)*(space?5.6:5);
      if(shadow){volumes.push(districtFoot(u,y,cell-2*margin,step,z*.74));continue;}
      districtBlock(c,o,u,y,cell-2*margin,step,z,seat[i%2],city?'#8a6655':p.ink);
      districtLine(c,[districtLocal(o,u+1,y+step-2,z),districtLocal(o,u+cell-2*margin-1,y+step-2,z)],p.trim,1.3);
    }
  }
  const rear=-h/2,rail=rows*5,count=city?14:9;
  const pts=[];
  for(let j=0;j<=count;j++){
    const u=-w/2+3+(w-6)*j/count,y=rear+districtSeatOffset(o,u),post=city?16:10;
    if(shadow){if(j%2===0)volumes.push(districtFoot(u-1.8,y-1.8,3.6,3.6,(rail+post)*.69));continue;}
    districtLine(c,[districtLocal(o,u,y,rail),districtLocal(o,u,y,rail+post)],p.ink,city?2.5:2);
    const peak=districtLocal(o,u,y,rail+post);pts.push(peak);
    if(city && j%2===0)districtOval(c,peak[0],peak[1]-1,2.6,3,'#ccad79');
    if(space&&j%3===0)districtLine(c,[districtLocal(o,u,y,rail-2),districtLocal(o,u+7,y,rail+7)],'#749497',2.0);
  }
  if(shadow){
    if(space)for(const sign of [-1,1])volumes.push(districtFoot(sign*(w*.5-15)-8,rear-4,16,14,(rail+4)*.74));
    districtCast(c,o,volumes);districtStripContacts(o,w,h);return;
  }
  districtLine(c,pts,city?'#547160':'#4c6975',2.5);
  if(space){
    for(const sign of [-1,1]){
      const u=sign*(w*.5-15),y=rear+3;
      districtBlock(c,o,u-8,y-7,16,14,rail+4,'#d6dbcf','#6b8490');
      const pos=districtLocal(o,u,y,rail+6);districtOval(c,...pos,3,2.4,'#de924e');
    }
  }
  const y=h/2+12;
  c.save();c.translate(o.x,o.y);c.rotate(o.angle);districtBox(c,-59,y-6,118,14,p.accent,2);
  c.translate(0,y+1);if(Math.cos(o.angle)<0)c.rotate(Math.PI);
  c.fillStyle='#fff2ce';c.textAlign='center';c.textBaseline='middle';c.font='bold 9px system-ui';
  c.fillText(city?'◆   COPPER LINE':'✦   MERIDIAN LABS',0,0);c.restore();
}
function districtPress(c,o,shadow){
  if(civic){if(!shadow)drawCivicPress(c,o);return;}
  if(shadow){
    paintPressGround(c,o);districtStripContacts(o,48,25);
  }else drawPressPlate(c,o);
}
function capsulePath(w,h){
  const path=new Path2D();path.roundRect(-w/2,-h/2,w,h,h/2);return path;
}
function districtActivityGround(c,o){
  if(!o)return;
  c.save();c.translate(o.x,o.y);const w=o.width,h=o.depth;
  if(destinationId==='velodrome'){
    for(const [inset,col] of [[0,'#657b67'],[3,'#ead6a9'],[9,'#aa7754'],[18,'#c69463'],[32,'#d8ad78'],[49,'#72a7a2'],[56,'#90a77b']]){
      c.fillStyle=col;c.fill(capsulePath(w-inset*2,h-inset*2));
    }
    for(const [inset,col] of [[23,'#9e5243'],[39,'#4c787d'],[45,'#f4dfb3']]){
      c.strokeStyle=col;c.lineWidth=1.8;c.stroke(capsulePath(w-inset*2,h-inset*2));
    }
    districtLine(c,[[0,-h/2+10],[0,-h/2+49]],'#f0ede2',4);
    // Riders circulate on the banking; a separate mechanics' apron occupies the infield.
    districtBox(c,-w*.23,-h*.10,w*.38,h*.24,'#b8b699',8);
    districtBox(c,-w*.23+2,-h*.10+2,w*.38-4,h*.24-4,'#d6cbb3',6);
    for(let j=0;j<4;j++){
      const x=-w*.20+j*27;districtLine(c,[[x,-6],[x,13],[x+10,13]],'#f0e5bc',1.6);
    }
    const stand={tile:6,x:-w*.13,y:8,drawWidth:56,drawHeight:34};
    const tent={tile:7,x:w*.06,y:12,drawWidth:53,drawHeight:39};
    for(const item of [stand,tent])districtIllustration(c,item,true);
    for(const item of [stand,tent])districtIllustration(c,item,false);
    c.fillStyle='#59765e';c.textAlign='center';c.font='bold 12px system-ui';c.fillText('CIVIC  •  VELODROME',4,47);
    for(let i=0;i<5;i++){
      const x=-w*.23+i*25;districtLine(c,[[x,-h/2+14],[x,-h/2+20]],'#e7cc93',1.6);
    }
  }else{
    districtBox(c,-w/2,-h/2,w,h,'#af9f8e',18);districtBox(c,-w/2+3,-h/2+3,w-6,h-6,'#c7b8a1',16);
    for(let y=-h/2+10;y<h/2-5;y+=9)for(let x=-w/2+9;x<w/2-17;x+=20){
      const off=Math.round((y+h/2)/9)%2*6;districtLine(c,[[x+off,y],[x+11+off,y]],'#b6a995',1);
    }
    c.rotate(-.20);
    for(const yy of [-9,9]){
      for(let x=-w*.39;x<=w*.39;x+=11)districtLine(c,[[x,yy-3],[x,yy+3]],'#8d806c',2);
      districtLine(c,[[-w*.41,yy],[w*.41,yy]],'#706e67',3);districtLine(c,[[-w*.41,yy-1],[w*.41,yy-1]],'#dedaca',1);
    }
    for(const side of [-1,1]){
      const end=side*w*.41;
      districtBox(c,end-3,-13,6,26,'#645d51',1);
      for(const y of [-9,9])districtBox(c,end-4,y-2.5,8,5,'#a47957',1);
      // Short double-ended terminal; both lines finish at a physical buffer.
      const u=side*w*.22;districtLine(c,[[u+4,22],[u+18,32]],'#645e4c60',2.5);
      districtLine(c,[[u+4,22],[u+4,-1],[u-1,-5]],'#4f655e',2.4);
      districtOval(c,u+4,22,2.3,1.2,'#627067');
    }
    districtLine(c,[[-w*.22,-5],[0,0],[w*.22,-5]],'#63736b',.9);
    c.fillStyle='#776755';c.font='bold 11px system-ui';c.textAlign='center';c.fillText('JUNCTION  •  07',2,42);
  }
  c.restore();
}
function drawDistrictAnimation(c,now,left,top,width,height,reduced){
  const a=raceDistrict.activity,o=destinationId==='spaceport'?raceDistrict.art.find(s=>s.tile===0):a;
  if(!o || Math.abs(o.x-left-width/2)>width/2+(o.width||220) || Math.abs(o.y-top-height/2)>height/2+280)return;
  const t=reduced?0:now*.001;c.save();c.translate(o.x,o.y);
  if(destinationId==='velodrome'){
    for(let k=0;k<5;k++){
      const inset=20+k*2.5,r=o.depth/2-inset,d=o.width-o.depth,total=2*d+2*Math.PI*r;
      let s=(t*(48+k*.6)+k*27+(k>2?150:0))%total,x,y,angle;
      if(s<d){x=-d/2+s;y=-r;angle=0;}
      else if((s-=d)<Math.PI*r){angle=-Math.PI/2+s/r;x=d/2+Math.cos(angle)*r;y=Math.sin(angle)*r;angle+=Math.PI/2;}
      else if((s-=Math.PI*r)<d){x=d/2-s;y=r;angle=Math.PI;}
      else{s-=d;angle=Math.PI/2+s/r;x=-d/2+Math.cos(angle)*r;y=Math.sin(angle)*r;angle+=Math.PI/2;}
      c.save();c.translate(x,y);c.rotate(angle);c.scale(1.28,1.28);
      const pedal=Math.sin(5*t+k*1.9),jersey=['#237b83','#bf5b40','#e4b858','#548369','#566f9a'][k];
      c.lineCap='round';
      for(const axle of [-5.5,5.5]){
        districtLine(c,[[axle-2.5,0],[axle+2.5,0]],'#39423f',1.55);
        districtLine(c,[[axle-1.7,-.18],[axle+1.8,-.18]],'#9faaa2',.52);
      }
      districtLine(c,[[-5.5,0],[-.5,-.65],[3.9,0],[5.5,0]],'#d3bb83',1.12);
      for(const side of [-1,1]){
        districtLine(c,[[-2,side*.58],[-.4+side*pedal,side*1.65],[.6+side*pedal,side*1.55]],'#414d51',1.18);
        districtLine(c,[[.5,side*1.05],[2.8,side*1.52],[3.7,side*1.19]],'#c99972',.88);
      }
      districtOval(c,-.6,0,2.75,1.85,jersey);districtOval(c,1.8,0,1.65,1.32,'#f0e0bb');
      districtLine(c,[[1,-.35],[2.3,-.35]],jersey,.56);c.restore();
    }
  }else if(destinationId==='tramway'){
    const x=Math.sin(t*.15)*o.width*.24,offset=-.2;
    c.translate(x*Math.cos(offset),x*Math.sin(offset));
    const obj={x:0,y:8,drawWidth:97,drawHeight:47,tile:1};
    districtIllustration(c,obj,true);districtIllustration(c,obj,false);
  }else{
    const h=o.drawHeight,w=o.drawWidth;
    for(let i=0;i<5;i++){
      const u=(t*.36+i/5)%1;
      c.globalAlpha=(1-u)*.43;districtOval(c,w*.23+u*18,-h*.29-u*14,2.4+u*4.8,1.8+u*3.4,'#ebf7e9');
    }
  }
  c.restore();
}
function bakeRaceDistrict(c){
  districtActivityGround(c,raceDistrict.activity);
  if(destinationId==='spaceport'){
    const launch=raceDistrict.art.find(s=>s.tile===0);
    c.save();c.translate(launch.x,launch.y-launch.drawWidth*.115);
    const r=launch.drawWidth*.57;
    districtOval(c,0,1,r,r*.38,'#97a399');districtOval(c,0,0,r-2,r*.38-2,'#c4c8b8');
    c.beginPath();c.ellipse(0,0,r-6,r*.38-5,0,0,Math.PI*2);
    c.strokeStyle='#d9954d';c.lineWidth=2.6;c.setLineDash([10,8]);c.stroke();c.setLineDash([]);
    for(let i=0;i<8;i++)districtLine(c,[[r*.33+i*2.8,11],[r*.33+i*2.8-6,20]],'#72827d',1.8);
    c.restore();
  }
  const items=districtScenery.objects;
  function paint(o,shade){
    if(o.woodland)paintWoodlandTree(c,o.woodland,shade);
    else if(o.kind==='art')districtIllustration(c,o,shade);
    else districtHerbs(c,o,shade);
  }
  // Civic trees cast into the woodland mask; the press deck casts onto its own apron.
  for(const o of items)if(!o.tree && !(civic&&o.tile===12))paint(o,true);
  for(const o of [raceDistrict.finish,raceDistrict.terrace]){
    c.save();c.translate(o.x,o.y);c.rotate(o.angle);
    districtBox(c,-o.width/2-9,-o.depth/2-11,o.width+18,o.depth+38,districtPalette.edge,7);
    districtBox(c,-o.width/2-7,-o.depth/2-9,o.width+14,o.depth+34,districtPalette.paving,5);c.restore();
    districtStand(c,o,true);districtStand(c,o,false);
  }
  districtPress(c,raceDistrict.camera,true);districtPress(c,raceDistrict.camera,false);
  for(const o of items)if(o.kind!=='art')paint(o,false);
  releaseDistrictMasks();
}
function tramOnDeck(car){
  return crossing.layer(car.progress)===1 && Math.hypot(car.x-crossing.x,car.y-crossing.y)<crossing.halfSpan+crossing.halfWidth+76;
}
function tramBridgeDeck(c,cars,elapsed){
  const {x,y,tx,ty,halfWidth:w,halfSpan:l}=crossing;
  c.save();c.translate(x,y);c.transform(tx,ty,-ty,tx,0,0);
  const deck=c.createLinearGradient(-l,0,l,0);
  for(const [at,col] of [[0,'#525b5e'],[.25,'#626665'],[.75,'#626665'],[1,'#525b5e']])deck.addColorStop(at,col);
  c.fillStyle=deck;c.fillRect(-l,-w,2*l,2*w);
  for(const side of [-1,1]){
    const back=side*w;districtLine(c,[[-l,back],[l,back]],'#814e3d',8);
    districtLine(c,[[-l,back-1.7],[l,back-1.7]],'#dab58b',3.5);
    for(let u=-l+6;u<l;u+=18)districtLine(c,[[u,back-3.5],[u,back+2]],'#a5785d',2);
    districtLine(c,[[-l,side*(w-8)],[l,side*(w-8)]],'#e2d5b6',2);
  }
  const clip=new Path2D();clip.rect(-l,-w,2*l,2*w);c.clip(clip);
  c.transform(tx,-ty,ty,tx,-tx*x-ty*y,ty*x-tx*y);
  skidTrails.draw(c,true,x-250,y-250,500,500);
  for(const v of cars)if(!isRetired(v)&&crossing.layer(v.progress)===-1&&Math.hypot(v.x-x,v.y-y)<260){
    c.save();c.globalAlpha*=raceCarOpacity(v,elapsed);coastCarGhost(c,v);c.restore();
  }
  c.restore();
  for(const v of cars)if(!isRetired(v)&&tramOnDeck(v))paintCar(c,v,elapsed);
}
function tramBridgeBase(c){
  const {x,y,tx,ty,halfWidth:w,halfSpan:l}=crossing;
  const o={x,y,angle:Math.atan2(ty,tx)};
  const corners=[[-l,-w],[l,-w],[l,w],[-l,w]].map(([u,v])=>districtLocal(o,u,v));
  districtPoly(c,corners.map(([x,y])=>[x+13,y+13]),'#333a464d');
  for(const side of [-1,1])for(const end of [-1,1])
    districtBlock(c,o,end*(l-8)-9,side*(w+5)-6,18,12,7,'#c09a79','#945f48');
}

