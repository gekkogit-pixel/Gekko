// World-space handling profile. Future cars can override these three values.
const roadCar={acceleration:189,topSpeed:574,turn:1};
// Keep the existing steering and grip curve tied to actual road speed.
const fullUndersteerSpeed=410;
// World distance has a fixed scale, so future vehicle top speeds convert too.
const kilometersPerHour=205/574;
const maxDraftBonus=.02;
const handbrake={straightBrake:55,cornerBrake:12,topSpeedBrake:98,turnRate:2.32,turnScale:.80,redirectedGripEnergy:.70};

function angleBetween(target,current){
  const delta=target-current;
  return Math.atan2(Math.sin(delta),Math.cos(delta));
}

function asphaltTurnRate(speed,turn,sliding){
  return (sliding?handbrake.turnRate*handbrake.turnScale:1.94-1.12*Math.min(1,speed/fullUndersteerSpeed))*turn;
}

function driveCar(car,{throttle,steer,drift},dt,wake=0){
  const {topSpeed,acceleration,turn}=car.spec;
  const grass=Math.max(0,Math.min(1,(Math.abs(car.lane)-TRACK.halfWidth+2)/13));
  const speed=Math.hypot(car.vx,car.vy);
  const ratio=Math.min(1,speed/fullUndersteerSpeed);
  const forwardBefore=car.vx*Math.cos(car.a)+car.vy*Math.sin(car.a);
  if(drift && !car.handbrakeHeld)car.driftGesture=(car.driftGesture??0)+1;
  car.handbrakeHeld=!!drift;
  const sliding=drift && grass<.5;
  const turnRate=asphaltTurnRate(speed,turn,sliding)*(1-.26*grass);
  const steering=steer*turnRate*Math.min(1,speed/95)*(forwardBefore<0?-1:1);
  car.steeringAngle=steer*(.48-.24*ratio+(sliding?.11:0));
  car.a+=((speed>4?steering:0)+car.spin)*dt;
  car.spin*=Math.exp(-dt*(sliding?2.25:2.9));

  const fx=Math.cos(car.a),fy=Math.sin(car.a);
  let forward=car.vx*fx+car.vy*fy;
  let sideways=car.vy*fx-car.vx*fy;
  // Power tapers as the car approaches its rated top speed.
  const opposing=forward*throttle<0;
  car.motorLoad=opposing?0:Math.abs(throttle);
  const power=opposing?365:acceleration*(1-.70*Math.min(1,Math.abs(forward)/topSpeed)**2);
  forward+=throttle*power*dt;
  if(sliding){
    const corner=Math.min(1,2*Math.abs(steer));
    const baseBrake=handbrake.straightBrake+(handbrake.cornerBrake-handbrake.straightBrake)*corner;
    // Most of the extra braking is felt on entry; it fades as the slide slows.
    const speedFraction=Math.min(1,speed/topSpeed);
    const brake=(baseBrake+handbrake.topSpeedBrake*speedFraction**2)*dt;
    forward=Math.sign(forward)*Math.max(0,Math.abs(forward)-brake);
  }
  // Grass adds smooth, continuous rolling resistance without changing the
  // car's power or handling on asphalt. The exponential decay keeps the
  // slowdown frame-rate independent and still lets the car remain steerable.
  const draft=throttle>0 && !sliding && !grass && forward>0 ? wake : 0;
  const drag=(throttle===0?.46:.085*(1-.10*draft))+grass*2.1;
  forward*=Math.exp(-drag*dt);
  sideways*=Math.exp(-dt*grass*2.1);
  const cornerLoad=Math.min(1,Math.abs(steer)*ratio);
  const grip=sliding?2.1:(9.7-4.7*grass)*(1-.34*cornerLoad);
  const wanted=sideways*(1-Math.exp(-grip*dt));
  const correction=(sliding?590:510-285*grass)*dt;
  const lateralBeforeGrip=sideways;
  sideways-=Math.sign(wanted)*Math.min(correction,Math.abs(wanted));
  if(sliding && forward>0){
    // As the tires realign, redirect some of the lost lateral energy down the
    // car's axis. Keep the lateral slip itself and fade this out near a stop.
    const scrubbed=lateralBeforeGrip*lateralBeforeGrip-sideways*sideways;
    const redirected=handbrake.redirectedGripEnergy*Math.min(1,forward/80);
    forward=Math.sqrt(forward*forward+scrubbed*redirected);
  }

  const baseLimit=car.speedLimit ?? topSpeed;
  // Bleed off only surplus actually earned in the wake when pulling out.
  const carried=Math.min(speed/baseLimit-1,car.draftBonus??0);
  car.draftBonus=Math.max(draft*maxDraftBonus,carried-.04*dt);
  const speedLimit=baseLimit*(1+car.draftBonus);
  forward=Math.max(-topSpeed*.30,Math.min(Math.max(topSpeed,speedLimit),forward));
  car.vx=fx*forward-fy*sideways;
  car.vy=fy*forward+fx*sideways;
  const limit=speedLimit/Math.max(speedLimit,Math.hypot(car.vx,car.vy));
  car.vx*=limit;
  car.vy*=limit;
  car.braking=(opposing && throttle<0 || sliding) && Math.hypot(car.vx,car.vy)<speed;
  car.previousBrakeLeaderId=car.brakeLeaderId;
  car.brakeLeaderId=null;
  car.x+=car.vx*dt;
  car.y+=car.vy*dt;
  car.drifting=sliding && Math.abs(sideways)>26 && speed>95;
}

function keepInsideMap(car){
  const axes=carAxes(car);
  const marginX=projectionRadius(axes,1,0),marginY=projectionRadius(axes,0,1);
  const x=Math.max(marginX,Math.min(W-marginX,car.x));
  const y=Math.max(marginY,Math.min(H-marginY,car.y));
  if(x!==car.x) car.vx*=-.24;
  if(y!==car.y) car.vy*=-.24;
  car.x=x;car.y=y;
}

function sweepRail(segment,x,y,dx,dy,radius){
  const {a,b,nx,ny}=segment;
  let hit=null;
  function consider(t,normalX,normalY){
    if(t>=0 && t<=1 && (!hit || t<hit.t)) hit={t,nx:normalX,ny:normalY};
  }

  const offset=railOffset(segment,x,y);
  const clearance=Math.hypot(offset.x,offset.y);
  if(clearance>1e-6 && clearance<radius && offset.x*dx+offset.y*dy<0){
    return {t:0,nx:offset.x/clearance,ny:offset.y/clearance};
  }

  // Test both faces, then the rounded ends of the finite wall segment.
  const distance=(x-a.x)*nx+(y-a.y)*ny;
  const normalTravel=dx*nx+dy*ny;
  const side=Math.sign(distance);
  if(side*normalTravel<0 && Math.abs(distance)>=radius){
    const t=(side*radius-distance)/normalTravel;
    const along=((x+dx*t-a.x)*segment.dx+(y+dy*t-a.y)*segment.dy)/segment.lengthSquared;
    if(along>=0 && along<=1) consider(t,side*nx,side*ny);
  }

  const travelSquared=dx*dx+dy*dy;
  for(const end of [a,b]){
    const rx=x-end.x,ry=y-end.y;
    const along=rx*dx+ry*dy;
    const outside=rx*rx+ry*ry-radius*radius;
    const discriminant=along*along-travelSquared*outside;
    if(along>=0 || outside<0 || discriminant<0) continue;
    const t=(-along-Math.sqrt(discriminant))/travelSquared;
    consider(t,(rx+t*dx)/radius,(ry+t*dy)/radius);
  }
  return hit;
}

function keepOutsideRails(car,oldX,oldY){
  resolveRailContacts(car,oldX,oldY,trackBarriers,trackWallWidth/2);
}

function resolveRailContacts(car,oldX,oldY,barriers,wallRadius=0){
  const shape=OverdriveCars.sizeForModel(car.carModel);
  const radius=shape.halfWidth+wallRadius;
  const segments=barriers.nearby(oldX,oldY,car.x,car.y,shape.halfLength+wallRadius+2);
  if(crossing && barriers===runoffBarriers){
    const level=crossing.layer(car.progress);
    if(level)for(const segment of segments)if(segment.level===-level)segments.delete(segment);
  }
  if(!segments.size) return;
  const fx=Math.cos(car.a),fy=Math.sin(car.a);
  const bumpers=shape.bumpers;
  let x=oldX,y=oldY,dx=car.x-oldX,dy=car.y-oldY;
  let normalSpeedRemoved=0;
  function stopInward(nx,ny){
    const inward=car.vx*nx+car.vy*ny;
    if(inward>=0) return;
    car.vx-=nx*inward;
    car.vy-=ny*inward;
    normalSpeedRemoved-=inward;
  }

  // Sweep the bumpers even after a pack collision displaces the car. Spend
  // the remaining movement along the wall instead of snapping it back.
  for(let pass=0;pass<3 && Math.hypot(dx,dy)>1e-6;pass++){
    let hit=null;
    for(const end of bumpers){
      const px=x+fx*end,py=y+fy*end;
      for(const segment of segments){
        const contact=sweepRail(segment,px,py,dx,dy,radius);
        if(contact && (!hit || contact.t<hit.t)) hit=contact;
      }
    }
    if(!hit){x+=dx;y+=dy;break;}
    const {t,nx,ny}=hit;
    x+=dx*t+nx*.02; y+=dy*t+ny*.02;
    const normal=dx*nx+dy*ny;
    dx=(dx-normal*nx)*(1-t);
    dy=(dy-normal*ny)*(1-t);
    stopInward(nx,ny);
  }

  // Steering at rest can rotate a bumper into a post without moving the
  // centre. Resolve that small overlap from the side the car approached.
  for(let pass=0;pass<3;pass++){
    let corrected=false;
    for(const end of bumpers){
      const px=x+fx*end,py=y+fy*end;
      let closest=null;
      for(const segment of segments){
        const offset=railOffset(segment,px,py);
        const distance=Math.hypot(offset.x,offset.y);
        if(distance<radius && (!closest || distance<closest.distance))
          closest={segment,offset,distance};
      }
      if(!closest) continue;
      const {segment,offset,distance}=closest;
      const side=Math.sign((oldX-segment.a.x)*segment.nx+(oldY-segment.a.y)*segment.ny)||1;
      const nx=distance>1e-6?offset.x/distance:segment.nx*side;
      const ny=distance>1e-6?offset.y/distance:segment.ny*side;
      x+=nx*(radius-distance+.02); y+=ny*(radius-distance+.02);
      stopInward(nx,ny);
      corrected=true;
    }
    if(!corrected) break;
  }
  car.x=x; car.y=y;
  if(normalSpeedRemoved>0){
    let retained=.86;
    if(barriers===trackBarriers){
      // The wall already stopped inward motion. Scrub tangential speed in
      // proportion to that impulse, including when the driver keeps pushing.
      const tangentSpeed=Math.hypot(car.vx,car.vy);
      retained=tangentSpeed>0?Math.max(0,1-.18*normalSpeedRemoved/tangentSpeed):0;
    }
    car.vx*=retained;
    car.vy*=retained;
  }
}

function resolveRaceEnvironment(car,oldX,oldY){
  keepInsideMap(car);
  keepOutsideRails(car,oldX,oldY);
  keepOutsideScenery(car,oldX,oldY);
  resolveRailContacts(car,oldX,oldY,waterBarriers());
  // Keep the last constraint on the hidden boundary even if contact with
  // a trunk, the river, or another car displaced the vehicle this step.
  resolveRailContacts(car,oldX,oldY,runoffBarriers);
}

// Build both banks once from the same functions used to draw the water.
// Where asphalt crosses the stream it forms a bridge, so the banks stop
// before reaching the road and resume on the other side.
let cachedWaterBarriers;
function waterBarriers(){
  if(cachedWaterBarriers)return cachedWaterBarriers;
  if(destination || grandPrix || helix)return cachedWaterBarriers=makeTrackBarriers([]);
  if(basalt){const {north,south}=coastGeology();return cachedWaterBarriers=makeTrackBarriers([north,south]);}
  const paths=[];
  for(const side of [-1,1]){
    let path=[];
    for(let x=0;x<=W+4;x+=4){
      const px=Math.min(x,W),y=streamY(px)+side*streamHalf(px);
      if(Math.abs(TRACK.offsetAt(px,y))>TRACK.halfWidth+25){
        path.push([px,y]);
      }else{
        if(path.length>1)paths.push(path);
        path=[];
      }
    }
    if(path.length>1)paths.push(path);
  }
  cachedWaterBarriers=makeTrackBarriers(paths);
  return cachedWaterBarriers;
}

// Resolve scenery contacts at ground level, preserving tangential motion.
function keepOutsideScenery(car,oldX,oldY){
  if(typeof nearbyTreeTrunks==='undefined' || !nearbyTreeTrunks) return;
  const shape=OverdriveCars.sizeForModel(car.carModel);
  const radius=shape.halfWidth;
  function impact(nx,ny){
    const normal=car.vx*nx+car.vy*ny;
    if(normal<0){
      car.vx-=normal*nx;
      car.vy-=normal*ny;
      car.vx*=.88; car.vy*=.88;
    }
  }
  for(const {x:cx,y:cy,radius:trunkRadius} of nearbyTreeTrunks(car.x,car.y)){
    const reach=radius+trunkRadius;
    if(Math.abs(car.x-cx)>reach+25 || Math.abs(car.y-cy)>reach+25) continue;
    const fx=Math.cos(car.a),fy=Math.sin(car.a);
    for(const end of shape.bumpers){
      const dx=car.x+fx*end-cx,dy=car.y+fy*end-cy;
      const d=Math.hypot(dx,dy);
      if(d>=reach) continue;
      const nx=d>1e-5?dx/d:Math.cos(car.a+Math.PI);
      const ny=d>1e-5?dy/d:Math.sin(car.a+Math.PI);
      car.x+=nx*(reach-d); car.y+=ny*(reach-d);
      impact(nx,ny);
    }
  }
}

function carAxes(car){
  const fx=Math.cos(car.a),fy=Math.sin(car.a);
  const shape=OverdriveCars.sizeForModel(car.carModel);
  return [{x:fx,y:fy,half:shape.halfLength},{x:-fy,y:fx,half:shape.halfWidth}];
}

function projectionRadius(axes,x,y){
  return axes.reduce((span,axis)=>span+axis.half*Math.abs(axis.x*x+axis.y*y),0);
}

// Counter immediate position corrections in the renderer. Race progress,
// collisions and speed still use the actual simulation state.
function smoothCarCorrection(car,dx,dy,angle=0,limit=24){
  const x=(car.viewOffsetX??0)-dx;
  const y=(car.viewOffsetY??0)-dy;
  const cap=limit/Math.max(limit,Math.hypot(x,y));
  car.viewOffsetX=x*cap;
  car.viewOffsetY=y*cap;
  car.viewOffsetAngle=Math.max(-.75,Math.min(.75,(car.viewOffsetAngle??0)-angle));
}

function separateCar(car,dx,dy){
  if(dx===0 && dy===0) return;
  car.x+=dx;
  car.y+=dy;
  smoothCarCorrection(car,dx,dy);
}

// Ordinary bumper contact blocks penetration. Braking in a connected file of
// cars also constrains the follower's actual velocity, keeping its heading.
function rearBumperContact(follower,leader,axes,followingAxes,along,lateral,alreadyFollowing,bumperPairs){
  const leaderSpeed=leader.vx*axes[0].x+leader.vy*axes[0].y;
  const followerSpeed=follower.vx*axes[0].x+follower.vy*axes[0].y;
  if(along<axes[0].half*.85 || along<Math.abs(lateral)*.86 || leaderSpeed < -4 || followerSpeed < -4) return false;

  // Move the following car just far enough along the leader's heading to
  // clear the overlap on one separating axis.
  const forward=axes[0];
  const dx=leader.x-follower.x,dy=leader.y-follower.y;
  let clearance=Infinity;
  for(const axis of [...axes,...followingAxes]){
    const rate=forward.x*axis.x+forward.y*axis.y;
    if(Math.abs(rate)<.001) continue;
    const span=projectionRadius(axes,axis.x,axis.y)+projectionRadius(followingAxes,axis.x,axis.y);
    const gap=(dx*axis.x+dy*axis.y)*Math.sign(rate);
    clearance=Math.min(clearance,(span-gap)/Math.abs(rate));
  }
  if(clearance>0)separateCar(follower,-forward.x*(clearance+.02),-forward.y*(clearance+.02));
  if(bumperPairs)bumperPairs.push({follower,leader,alreadyFollowing});
  else matchBumperBraking(follower,leader,alreadyFollowing);
  return true;
}

function matchBumperBraking(follower,leader,alreadyFollowing){
  if(!leader.braking && leader.brakeLeaderId==null && !alreadyFollowing)return false;
  const newlyLinked=follower.brakeLeaderId!==leader.id;
  follower.brakeLeaderId=leader.id;
  const limit=Math.hypot(leader.vx,leader.vy),speed=Math.hypot(follower.vx,follower.vy);
  if(speed<=limit+1e-8)return newlyLinked;
  const scale=limit/speed;
  follower.vx*=scale;
  follower.vy*=scale;
  return true;
}

// Propagate an actual braking speed through a queue in the same physics
// step, regardless of the order in which the vehicle pairs were tested.
function resolveBumperBraking(pairs){
  for(let i=0;i<pairs.length;i++){
    let changed=false;
    for(const {follower,leader,alreadyFollowing} of pairs){
      if(matchBumperBraking(follower,leader,alreadyFollowing))changed=true;
    }
    if(!changed)break;
  }
}

const minDoorOffset=.74;
const minDoorAlignment=.88;

function applyDoorImpulse(car,axes,impulse){
  const [front,right]=axes;
  const forward=car.vx*front.x+car.vy*front.y;
  const limit=(car.speedLimit ?? car.spec?.topSpeed ?? roadCar.topSpeed)*(1+(car.draftBonus??0));
  const sideLimit=Math.sqrt(Math.max(0,limit*limit-forward*forward));
  const sideways=Math.max(-sideLimit,Math.min(sideLimit,car.vx*right.x+car.vy*right.y+impulse));
  car.vx=front.x*forward+right.x*sideways;
  car.vy=front.y*forward+right.y*sideways;
}

// Resolve a door rub across the two chassis. Removing closing velocity along
// each car's own lateral axis preserves the drive along both cars, even when
// one steers gently into the other for several seconds.
function rubCarSides(a,b,axesA,axesB,dx,dy,sideFace){
  const fa=axesA[0],fb=axesB[0],ra=axesA[1],rb=axesB[1];
  const length=Math.hypot(fa.x+fb.x,fa.y+fb.y);
  const tx=(fa.x+fb.x)/length,ty=(fa.y+fb.y)/length;
  const along=dx*tx+dy*ty,lateral=dy*tx-dx*ty;
  const sign=lateral>=0?1:-1,nx=-ty*sign,ny=tx*sign;
  const sideSpan=projectionRadius(axesA,nx,ny)+projectionRadius(axesB,nx,ny);
  if(!sideFace && Math.abs(lateral)<sideSpan*minDoorOffset)return false;

  // The outside tips of the bumpers taper into the flanks. Let a passing
  // nose run up that shoulder instead of catching on a rectangular corner.
  const foreSpan=projectionRadius(axesA,tx,ty)+projectionRadius(axesB,tx,ty);
  const bevel=Math.min(ra.half,rb.half)*.52;
  let clearance=sideSpan-Math.abs(lateral)-Math.max(0,bevel-(foreSpan-Math.abs(along)));
  for(const axis of [...axesA,...axesB]){
    const rate=axis.x*nx+axis.y*ny;
    if(Math.abs(rate)<.001)continue;
    const span=projectionRadius(axesA,axis.x,axis.y)+projectionRadius(axesB,axis.x,axis.y);
    clearance=Math.min(clearance,(span-Math.sign(rate)*(dx*axis.x+dy*axis.y))/Math.abs(rate));
  }
  if(clearance<=0)return true;
  const shift=Math.max(0,clearance-.04)*.5;
  separateCar(a,-nx*shift,-ny*shift);
  separateCar(b,nx*shift,ny*shift);
  const closing=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
  if(closing>0){
    const impulse=closing/((ra.x+rb.x)*nx+(ra.y+rb.y)*ny);
    applyDoorImpulse(a,axesA,-impulse);
    applyDoorImpulse(b,axesB,impulse);
  }
  return true;
}

function carContact(a,b,bumperPairs){
  if(crossing && crossing.layer(a.progress)*crossing.layer(b.progress)===-1)return;
  if(Number.isFinite(a.finishedAt) || Number.isFinite(b.finishedAt)) return;
  const dx=b.x-a.x,dy=b.y-a.y;
  const reach=OverdriveCars.sizeForModel(a.carModel).radius+OverdriveCars.sizeForModel(b.carModel).radius;
  const followsB=b.id!=null && (a.previousBrakeLeaderId===b.id || a.brakeLeaderId===b.id);
  const followsA=a.id!=null && (b.previousBrakeLeaderId===a.id || b.brakeLeaderId===a.id);
  // Retain an already braking pair across the solver's tiny separation gap.
  const slack=(followsB || followsA) ? .12 : 0;
  if(dx*dx+dy*dy>(reach+slack)**2) return;
  const axesA=carAxes(a),axesB=carAxes(b);
  let depth=Infinity,nx=0,ny=0;
  for(const axis of [...axesA,...axesB]){
    const along=dx*axis.x+dy*axis.y;
    const ra=projectionRadius(axesA,axis.x,axis.y);
    const rb=projectionRadius(axesB,axis.x,axis.y);
    const overlap=ra+rb-Math.abs(along);
    if(overlap<=-slack) return;
    if(overlap<depth){
      depth=overlap;
      const sign=along>=0?1:-1;
      nx=axis.x*sign;
      ny=axis.y*sign;
    }
  }

  // A nose alongside a rear quarter can be well behind the other centre.
  // Only treat it as a bumper hit when the separating face points fore/aft.
  const aligned=Math.cos(a.a-b.a);
  const faceA=Math.abs(nx*axesA[0].x+ny*axesA[0].y);
  const faceB=Math.abs(nx*axesB[0].x+ny*axesB[0].y);
  if(depth>0 && aligned>minDoorAlignment && rubCarSides(a,b,axesA,axesB,dx,dy,Math.max(faceA,faceB)<.55))return;
  if(aligned>.38 && Math.min(faceA,faceB)>.70){
    const forward=dx*axesB[0].x+dy*axesB[0].y;
    if(forward>0){
      if(rearBumperContact(a,b,axesB,axesA,forward,dx*axesB[1].x+dy*axesB[1].y,followsB,bumperPairs)) return;
    }else if(rearBumperContact(b,a,axesA,axesB,-dx*axesA[0].x-dy*axesA[0].y,-dx*axesA[1].x-dy*axesA[1].y,followsA,bumperPairs)) return;
  }
  if(depth<=0)return;

  const closing=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
  const correction=Math.max(0,depth-.12)*.5;
  separateCar(a,-nx*correction,-ny*correction);
  separateCar(b,nx*correction,ny*correction);
  if(closing<=0) return;

  // Match normal speeds without a rebound. Tangential travel continues
  // along the other car and each driver's steering still controls yaw.
  const impulse=closing*.5;
  const incidence=Math.max(faceA,faceB);
  const loss=Math.min(.022,closing*(.000004+.000075*incidence*incidence));
  slideAlongCar(a,-nx*impulse,-ny*impulse,loss);
  slideAlongCar(b,nx*impulse,ny*impulse,loss);
}

function slideAlongCar(car,ix,iy,loss){
  const speed=Math.hypot(car.vx,car.vy);
  const fx=Math.cos(car.a),fy=Math.sin(car.a);
  const forward=car.vx*fx+car.vy*fy;
  car.vx+=ix;
  car.vy+=iy;
  const after=car.vx*fx+car.vy*fy;
  if(forward>=0 && after<0){
    car.vx-=after*fx;
    car.vy-=after*fy;
  }
  const limit=Math.max(speed*(1-loss),Math.min(55,Math.hypot(ix,iy)));
  const scale=Math.min(1-loss,limit/Math.max(.01,Math.hypot(car.vx,car.vy)));
  car.vx*=scale;
  car.vy*=scale;
}
