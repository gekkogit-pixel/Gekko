// World-space direction opposite the sun in the upper-left.
const SUN_SHADOW = { x: 1, y: 1, color: '#213322' };

// Each vertex records a point on the ground and the height above it.
// Rotate the sunlight into object space so rotating a building never rotates the sun.
function structureShadowPath(volumes, angle=0, openRoofs=[]) {
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const dx=SUN_SHADOW.x*cos+SUN_SHADOW.y*sin,dy=SUN_SHADOW.y*cos-SUN_SHADOW.x*sin;
  const outline=new Path2D();
  function face(points){
    let area=0;
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length];
      area+=a[0]*b[1]-b[0]*a[1];
    }
    if(area<0) points=points.slice().reverse();
    outline.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)outline.lineTo(...points[i]);
    outline.closePath();
  }
  for(const volume of volumes){
    const foot=volume.map(([x,y])=>[x,y]);
    const top=volume.map(([x,y,h])=>[x+dx*h,y+dy*h]);
    face(top);
    for(let i=0;i<foot.length;i++){
      const j=(i+1)%foot.length;
      face([foot[i],foot[j],top[j],top[i]]);
    }
  }
  for(const roof of openRoofs)face(roof.map(([x,y,h])=>[x+dx*h,y+dy*h]));
  return outline;
}
function paintStructureShadow(ctx, volumes, angle=0, openRoofs=[]) {
  const outline=structureShadowPath(volumes,angle,openRoofs);
  ctx.save();
  // Feather the distant edge just enough to sit on grass or sand at race zoom.
  ctx.filter='blur(1.4px)';
  ctx.fillStyle=serpentina?'rgba(83,53,51,.35)':'rgba(29,45,37,.38)';
  ctx.fill(outline);
  ctx.restore();
}

function roofFootprint(left, back, right, front, rearHeight, frontHeight=rearHeight) {
  return [[left,back,rearHeight],[right,back,rearHeight],[right,front,frontHeight],[left,front,frontHeight]];
}

function castShadow(ctx, height, silhouette, opacity = .42) {
  ctx.save();
  ctx.translate(SUN_SHADOW.x * height, SUN_SHADOW.y * height);
  ctx.fillStyle = SUN_SHADOW.color;
  ctx.globalAlpha *= opacity;
  silhouette(ctx);
  ctx.restore();
}

function paintTrackBarriers(ctx){
  ctx.save();
  ctx.lineCap='round';
  ctx.lineJoin='round';
  for(const points of trackBarriers.paths){
    const wall=new Path2D();
    wall.moveTo(points[0].x,points[0].y);
    for(const p of points.slice(1)) wall.lineTo(p.x,p.y);
    castShadow(ctx,5,shade=>{
      shade.strokeStyle=SUN_SHADOW.color;
      shade.lineWidth=trackWallWidth;
      shade.stroke(wall);
    });
    ctx.strokeStyle='#83877b';
    ctx.lineWidth=trackWallWidth;
    ctx.stroke(wall);
    ctx.strokeStyle='#a6aaa0';
    ctx.lineWidth=7;
    ctx.stroke(wall);
    ctx.save();
    ctx.translate(-1,-1);
    ctx.strokeStyle='#dbd9c8';
    ctx.lineWidth=3;
    ctx.stroke(wall);
    ctx.restore();

    // Small joints in the concrete caps, spaced by distance along the wall.
    let untilJoint=18;
    ctx.strokeStyle='#73796e';
    ctx.lineWidth=1;
    ctx.beginPath();
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
      const nx=-dy/length,ny=dx/length;
      while(untilJoint<length){
        const t=untilJoint/length,x=a.x+t*dx,y=a.y+t*dy;
        ctx.moveTo(x+nx*3,y+ny*3);
        ctx.lineTo(x-nx*3,y-ny*3);
        untilJoint+=24;
      }
      untilJoint-=length;
    }
    ctx.stroke();
  }
  ctx.restore();
}

function paintCircuit(ctx,startingSlots=[]) {
  ctx.lineCap = 'butt';
  function strokeTrack(color, lineWidth) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.stroke(TRACK.path);
  }

  const roadWidth = TRACK.halfWidth * 2;
  ctx.save();
  ctx.translate(SUN_SHADOW.x * 3, SUN_SHADOW.y * 3);
  ctx.globalAlpha = .27;
  strokeTrack(SUN_SHADOW.color, roadWidth + 12);
  ctx.restore();
  strokeTrack('#6b694b', roadWidth + 9);
  strokeTrack('#a5a17c', roadWidth + 5);
  strokeTrack('#ded5ae', roadWidth + 1);

  const asphalt = serpentina?ctx.createLinearGradient(0,0,W,H):ctx.createLinearGradient(130,0,1060,700);
  asphalt.addColorStop(0, helix?'#354555':serpentina?'#60585d':'#566062');
  asphalt.addColorStop(.42, helix?'#374655':serpentina?'#665e61':'#51595b');
  asphalt.addColorStop(1, helix?'#303f50':serpentina?'#4c4d56':'#495456');
  strokeTrack(asphalt, roadWidth - 4);

  // Put the painted kerbs just inside the playable circuit.
  for (const offset of [innerEdge + 4.5, outerEdge - 4.5]) {
    const kerbs = new Path2D();
    const tail = 16;
    for (const {x, y, start:angle, end, sweep, radius:axisRadius} of TRACK.arcs) {
      if (Math.abs(sweep) < .32) continue;
      const direction = Math.sign(sweep);
      const radius = axisRadius + direction * offset;
      const sx = x + Math.cos(angle) * radius;
      const sy = y + Math.sin(angle) * radius;
      kerbs.moveTo(sx + Math.sin(angle) * tail * direction, sy - Math.cos(angle) * tail * direction);
      kerbs.lineTo(sx, sy);
      kerbs.arc(x, y, radius, angle, end, direction < 0);
      kerbs.lineTo(x + Math.cos(end) * radius - Math.sin(end) * tail * direction,
        y + Math.sin(end) * radius + Math.cos(end) * tail * direction);
    }
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#35312a';
    ctx.stroke(kerbs);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#e7d9b7';
    ctx.stroke(kerbs);
    ctx.strokeStyle = destination?districtPalette.kerb:basalt?'#cb844c':serpentina?'#268077':'#c25d46';
    ctx.setLineDash([11, 11]);
    ctx.stroke(kerbs);
    ctx.setLineDash([]);
  }

  // Trace the two verges where they cross the river. Railings stay parallel
  // to traffic, and the road surface continues uninterrupted over the water.
  for (const side of (destination||grandPrix||basalt||helix)?[]:[-1,1]) {
    let run = [];
    function rail() {
      if (run.length < 2) { run=[]; return; }
      const railPath = new Path2D();
      railPath.moveTo(run[0].x,run[0].y);
      for(const p of run.slice(1))railPath.lineTo(p.x,p.y);
      landscapePath(ctx,railPath,'#574d41',8);
      landscapePath(ctx,railPath,'#c49a61',5);
      landscapePath(ctx,railPath,'#f4cf85',2);
      for(let j=0;j<run.length;j+=5){
        const p=run[j];ctx.fillStyle='#64553c';ctx.fillRect(p.x-4,p.y-4,8,8);
        ctx.fillStyle='#efce91';ctx.fillRect(p.x-3,p.y-4,6,5);
      }
      run=[];
    }
    for(let d=0;d<TRACK.length;d+=5){
      const p=TRACK.pointAt(d);
      const x=p.x+side*(TRACK.halfWidth+4)*p.ty, y=p.y-side*(TRACK.halfWidth+4)*p.tx;
      if(Math.abs(y-streamY(x))<=streamHalf(x)+11)run.push({x,y});
      else if(run.length)rail();
    }
    rail();
  }
  ctx.save();
  ctx.translate(grid.x,grid.y);
  ctx.rotate(Math.atan2(grid.ty,grid.tx));
  ctx.translate(-600,-600);
  const stripe = roadWidth / 20;
  ctx.fillStyle = '#403c36';
  ctx.fillRect(600 - stripe - 2, 600 - TRACK.halfWidth + 2, stripe * 2 + 4, roadWidth - 4);
  for (let row = 0; row < 20; row++) {
    for (let col = 0; col < 2; col++) {
      ctx.fillStyle = (row + col) % 2 ? '#393932' : '#e8dcb8';
      ctx.fillRect(600 + (col - 1) * stripe, 600 - TRACK.halfWidth + row * stripe, stripe, stripe);
    }
  }

  ctx.restore();ctx.save();ctx.translate(grid.x-600,grid.y-600);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#e4d5af7d';
  const boxFront=OverdriveCars.maxLength/2+4;
  const boxSide=OverdriveCars.maxWidth/2+4;
  for(const {x,y,a} of startingSlots){
    ctx.save();
    ctx.translate(x-grid.x+600,y-grid.y+600);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(5,-boxSide);
    ctx.lineTo(boxFront,-boxSide);
    ctx.lineTo(boxFront,boxSide);
    ctx.lineTo(5,boxSide);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

const playerPaint=['#ad403c','#ef7e64','#ff9a79','#702c2e','#ffd3ae'];

function carView(car,decay,steeringBlend){
  const dx=car.viewOffsetX??0,dy=car.viewOffsetY??0;
  const angle=car.viewOffsetAngle??0;
  car.viewOffsetX=dx*decay;
  car.viewOffsetY=dy*decay;
  car.viewOffsetAngle=angle*decay;
  const target=Number.isFinite(car.steeringAngle)?car.steeringAngle:0;
  const steering=car.viewSteeringAngle??0;
  car.viewSteeringAngle=steering+(target-steering)*steeringBlend;
  return {x:car.x+dx,y:car.y+dy,a:car.a+angle,paint:car.paint,name:car.name,lane:car.lane,progress:car.progress,
    retiredAt:car.retiredAt,finishedAt:car.finishedAt,carModel:car.carModel,livery:car.livery,steeringAngle:car.viewSteeringAngle,recoveryUntil:car.recoveryUntil};
}
