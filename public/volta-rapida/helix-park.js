// Helix Downs. The site footprints and the lighting rig are laid out against
// the actual road, including the neighbouring leg across each hairpin.
function planHelixVenue(){
  const finish=gpPlace('finish',0,1,282,430,128);
  const podiumWidth=133,podiumDepth=62;
  // Share the side of the finish concourse and line up its track-facing edge.
  const podium={...gpLocal(finish,-finish.width*.56-podiumWidth/2-4,(finish.depth-podiumDepth)/2),
    kind:'podium',angle:finish.angle,width:podiumWidth,depth:podiumDepth};
  const terrace=gpPlace('terrace',.565,-1,266,280,100);
  const pits=gpPlace('pitHall',.105,-1,296,480,142);
  const control=gpPlace('timing',.176,-1,258,116,100);
  const camera=gpPlace('broadcast',.375,1,212,82,74);
  const club=gpPlace('club',.704,-1,288,210,137);
  const sculpture=gpPlace('helix',.825,1,261,116,108);
  const facilities=[terrace,pits,control,camera,club,sculpture];
  for(const [i,f] of [.054,.279,.489,.652,.932].entries())
    facilities.push(gpPlace('partner',f,i%2?1:-1,207,112,20,i%3));
  const stands=[finish,...facilities,podium];
  const lamps=helixPlanLights(stands);
  const lens=pressLens(camera);
  return {finish,terrace,pits,control,camera,club,sculpture,podium,facilities,stands,lamps,lens};
}
const helixLayout=helix?planHelixVenue():null;

function helixPolygon(c,points,fill,edge,width=1.5){
  c.beginPath();c.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);
  c.closePath();c.fillStyle=fill;c.fill();
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function helixStroke(c,points,color,width){
  c.beginPath();c.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function helixEllipse(c,x,y,rx,ry,fill,rotation=0){
  c.beginPath();c.ellipse(x,y,rx,ry,rotation,0,Math.PI*2);c.fillStyle=fill;c.fill();
}
function helixGlow(c,x,y,r,color){
  const light=c.createRadialGradient(x,y,0,x,y,r);
  light.addColorStop(0,color);light.addColorStop(1,'rgba(0,0,0,0)');
  c.fillStyle=light;c.fillRect(x-r,y-r,r*2,r*2);
}
function helixVerge(c,from,to,side,outer,inner,fill){
  const pts=[],steps=Math.ceil((to-from)/10);
  for(const [offset,reverse] of [[outer,false],[inner,true]])for(let i=0;i<=steps;i++){
    const p=TRACK.pointAt(from+(to-from)*(reverse?steps-i:i)/steps);
    pts.push({x:p.x+p.ty*offset*side,y:p.y-p.tx*offset*side});
  }
  helixPolygon(c,pts,fill);
}
function paintHelixGround(c){
  helixNightGround(c);
  c.save();
  c.lineJoin='round';
  for(const [width,color] of [[TRACK.halfWidth*2+50,'#1a2839'],[TRACK.halfWidth*2+44,'#555579'],[TRACK.halfWidth*2+34,'#394655'],[TRACK.halfWidth*2+24,'#2a3847']]){
    c.lineWidth=width;c.strokeStyle=color;c.stroke(TRACK.path);
  }
  // Painted asphalt escapes follow the outside of the technical corners.
  for(const [a,b] of [[.205,.247],[.305,.347],[.451,.49],[.60,.645],[.718,.759],[.866,.908]]){
    const from=a*TRACK.length,to=b*TRACK.length,side=Math.sign(TRACK.pointAt((from+to)/2).curvature)||1;
    const outer=[];
    for(let s=from;s<to;s+=8){
      const t=(s-from)/(to-from),p=TRACK.pointAt(s),nx=p.ty*side,ny=-p.tx*side;
      const edge=149+35*Math.sin(t*Math.PI);
      const point={x:p.x+nx*edge,y:p.y+ny*edge};
      if(Math.abs(TRACK.offsetAt(point.x,point.y))>144)outer.push(point);
    }
    if(outer.length>3){
      const inner=[];
      for(let s=to;s>=from;s-=8){
        const p=TRACK.pointAt(s);inner.push({x:p.x+p.ty*side*147,y:p.y-p.tx*side*147});
      }
      // Light aggregate and combed bands distinguish gravel from the painted escape.
      helixPolygon(c,[...outer,...inner],'#565862');
      for(let s=from+8;s<to-4;s+=8){
        const p=TRACK.pointAt(s),reach=30*Math.sin(Math.PI*(s-from)/(to-from));
        for(let t=0;t<reach;t+=5.5){
          const offset=151+t;
          const x=p.x+p.ty*side*offset,y=p.y-p.tx*side*offset;
          if(Math.abs(TRACK.offsetAt(x,y))>=147)helixEllipse(c,x,y,1.4,.8,'#a59b9080');
        }
      }
      helixStroke(c,outer,'#84908d',1.8);
    }
    helixVerge(c,from,to,side,148,99,'#484c6d');
    helixVerge(c,from,to,side,145,141,'#9797ba');
    for(let s=from+22;s<to-30;s+=36){
      const u=TRACK.pointAt(s),v=TRACK.pointAt(s+19);
      helixStroke(c,[{x:u.x+u.ty*106*side,y:u.y-u.tx*106*side},{x:v.x+v.ty*133*side,y:v.y-v.tx*133*side}],'#8689a7',2.5);
    }
  }
  c.restore();
}

// Local XY follows the venue. Height always rises towards screen north.
function helixProject(s,x,y,z=0){const p=gpLocal(s,x,y);p.y-=z;return p;}
function helixBlock(c,s,x,y,w,d,h,roof,wall,front,base=0){
  const xy=[[x-w/2,y-d/2],[x+w/2,y-d/2],[x+w/2,y+d/2],[x-w/2,y+d/2]];
  const lower=xy.map(([a,b])=>helixProject(s,a,b,base));
  const upper=xy.map(([a,b])=>helixProject(s,a,b,base+h));
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    if(lower[j].x>=lower[i].x)continue;
    helixPolygon(c,[lower[i],lower[j],upper[j],upper[i]],i===2?front:wall,'#192936',1.45);
  }
  helixPolygon(c,upper,roof,'#1c2b3a',1.7);
  helixStroke(c,[upper[0],upper[1],upper[2]],'#9db9c266',1.4);
}
function helixBrand(c,x,y,brand,scale=1){
  const names=['PARALLAX','LUMEN ARC','SHIFTWORK'],colors=['#c9affa','#f6c87e','#8ee0cf'];
  c.save();c.translate(x,y);c.scale(scale,scale);c.fillStyle=colors[brand];c.strokeStyle=colors[brand];c.lineWidth=2;
  if(brand===0){
    for(const dx of [-3,2]){c.beginPath();c.moveTo(-43+dx,4);c.lineTo(-39+dx,-4);c.lineTo(-35+dx,-4);c.lineTo(-39+dx,4);c.fill();}
  }else if(brand===1){
    c.beginPath();c.arc(-38,1,5,Math.PI,2*Math.PI);c.stroke();c.fillRect(-44,3,12,1.5);
  }else{
    helixStroke(c,[{x:-43,y:4},{x:-39,y:-3},{x:-37,y:3},{x:-33,y:-4}],colors[brand],2);
  }
  c.fillStyle='#e6ebed';c.textAlign='left';c.textBaseline='middle';c.font='800 9px system-ui';c.fillText(names[brand],-28,0);c.restore();
}
function helixFacility(c,s){
  if(s.kind==='podium'){helixPodium(c,s);return;}
  const w=s.width,d=s.depth;
  c.save();c.translate(s.x,s.y);c.rotate(s.angle);
  if(s.kind==='helix'||s.kind==='club'){
    helixEllipse(c,0,0,w*.55,d*.53,'#4a565f');
    helixEllipse(c,0,0,w*.52,d*.49,'#344652');
  }else{
    gpBox(c,-w/2-9,-d/2-7,w+18,d+14,10,'#354450','#24343e');
    gpBox(c,-w/2-5,-d/2-3,w+10,d+6,8,'#46525e');
  }
  c.restore();
  if(['pitHall','timing','club'].includes(s.kind)){
    helixBuilding(c,s);
  }else if(s.kind==='helix'){
    helixSculpture(c,s);
  }else if(s.kind==='broadcast'){
    helixBroadcast(c,s);
  }else if(s.kind==='partner'){
    helixBlock(c,s,0,0,w,12,10,'#9aa6b2','#4d5b68','#334253');
    const p=helixProject(s,0,0,12);
    c.save();c.translate(p.x,p.y);c.rotate(s.angle+(Math.cos(s.angle)<0?Math.PI:0));
    gpBox(c,-w/2,-9,w,18,3,'#1e2d40','#8999a8');helixBrand(c,8,0,s.brand);c.restore();
  }
}

function helixConcourses(c){
  for(const s of [helixLayout.finish,helixLayout.pits,helixLayout.terrace,helixLayout.club]){
    const w=s.width,d=s.depth,apron=s.kind==='pitHall'?58:30;
    c.save();c.translate(s.x,s.y);c.rotate(s.angle);
    gpBox(c,-w*.56,-d/2-25,1.12*w,d+apron+31,17,'#293e47','#536368');
    gpBox(c,-w*.55,-d/2-19,1.1*w,d+apron+21,14,'#415058');
    if(s.kind==='pitHall'){
      // Service lane and separate working boxes open towards the racecourse.
      gpBox(c,-w*.54,d*.5+9,w*1.08,42,8,'#33414c');
      for(let x=-w*.48;x<w*.47;x+=34){
        c.fillStyle='#c4c6bd';c.fillRect(x,d*.5+29,15,1.8);
      }
      for(let i=0;i<8;i++){const x=(i-3.5)*w*.113;
        c.fillStyle=i%2?'#c4ad82':'#ac9cc4';c.fillRect(x-15,d*.5+6,30,2);}
    }else{
      for(let x=-w*.45;x<w*.48;x+=28){
        c.fillStyle='#708188';c.fillRect(x,d*.5+4,1.2,18);
        if(x>w*.42 || x<-w*.40){c.fillStyle='#d7ccaa';c.fillRect(x,d*.5+26,4,2);}
      }
      // Low planters and warm bollards flank the pedestrian entrances.
      for(const side of [-1,1]){
        const px=w*.49*side,y=d*.5+12;
        gpBox(c,px-12,y-5,24,10,4,'#899199','#283b45');
        for(const q of [-6,0,6])helixEllipse(c,px+q,y-2,4,3.5,q?'#627e69':'#708673');
        c.fillStyle='#e7d7a4';c.fillRect(px-1,y+6,2,3);
      }
    }
    c.restore();
  }
}
function paintHelixVenue(c){
  c.save();c.lineJoin='round';
  const n=Math.ceil(TRACK.length/9);
  for(let i=0;i<n;i++){
    const from=i*TRACK.length/n,p=TRACK.pointAt(from);
    if(Math.abs(p.curvature)<.0016)continue;
    helixVerge(c,from,from+TRACK.length/n+.35,-Math.sign(p.curvature),82,72,(i>>1)%2?'#ba82cd':'#e9e4da');
  }
  const districts=helixPlanDistricts();
  helixPrepareReceivers(helixVenueLamps(districts));
  districts.forest.paintFloor(c);
  paintHelixWalks(c,districts.walks.paths);
  helixConcourses(c);
  paintHelixLighting(c);
  const roadRandom=helixRandom(4028);
  for(let i=0;i<18000;i++){
    const p=TRACK.pointAt(roadRandom()*TRACK.length),offset=(roadRandom()*2-1)*(TRACK.halfWidth-11);
    const x=p.x+p.ty*offset,y=p.y-p.tx*offset;
    c.fillStyle=i%3?'rgba(21,37,56,.066)':'rgba(227,231,223,.075)';
    c.fillRect(x,y,roadRandom()*1.5+.6,1);
  }
  // The physical runoff boundary has low reflector posts in the braking zones.
  for(let s=0;s<TRACK.length;s+=66){
    const p=TRACK.pointAt(s);if(Math.abs(p.curvature)<.002)continue;
    const side=Math.sign(p.curvature),x=p.x+side*p.ty*157,y=p.y-side*p.tx*157;
    if(Math.abs(TRACK.offsetAt(x,y))<TRACK.halfWidth+38)continue;
    c.fillStyle='#293745';c.fillRect(x-2,y-6,4,7);c.fillStyle='#f1d6a1';c.fillRect(x-2,y-6,4,2.5);
  }
  helixParkBoundaries(c);
  paintHelixDistricts(c,districts);
  for(const s of helixLayout.stands)helixVenueShadow(c,s);
  for(const s of helixLayout.stands){
    if(s.kind==='finish'||s.kind==='terrace')helixDeck(c,s);else helixFacility(c,s);
  }
  for(const lamp of helixLayout.lamps)helixMast(c,lamp);
  for(const lamp of helixReceivers.venueLamps)helixVenueFixture(c,lamp);
  paintHelixNightExposure(c,districts);
  c.restore();
}

let helixBeam;
function paintHelixHeadlights(c,car){
  if(!helixBeam){
    const tile=document.createElement('canvas');tile.width=120;tile.height=76;
    const b=tile.getContext('2d');
    for(const y of [28,48]){
      b.save();b.beginPath();b.moveTo(2,y-2);b.lineTo(117,y-27);b.quadraticCurveTo(130,y,117,y+27);b.lineTo(2,y+2);b.clip();
      const wash=b.createRadialGradient(2,y,1,2,y,116);wash.addColorStop(0,'rgba(253,242,195,.30)');wash.addColorStop(.45,'rgba(218,239,247,.105)');wash.addColorStop(1,'rgba(200,229,244,0)');
      b.fillStyle=wash;b.fillRect(0,0,120,76);b.restore();
    }
    helixBeam=tile;
  }
  c.save();c.translate(car.x,car.y);c.rotate(car.a);
  c.drawImage(helixBeam,OverdriveCars.sizeForModel(car.carModel).halfLength-5,-38);c.restore();
}
