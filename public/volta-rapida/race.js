// Positions are measured from the start line, including the negative distance
// occupied by the grid. A single centreline serves both bots and standings.
const raceCourse=destination?OverdriveCourses[destinationId]:helix?OverdriveCourses.helix:grandPrix?OverdriveCourses.contraponto:basalt?OverdriveCourses.basalto:serpentina?OverdriveCourses.serpentina:OverdriveCourses.bosque;
const raceCourseId=Object.keys(OverdriveCourses).find(id=>OverdriveCourses[id]===raceCourse);
let raceLaps=raceCourse.laps;
let raceLength=raceLaps*TRACK.length;
function configureRaceDistance(laps){
  raceLaps=laps;
  raceLength=laps*TRACK.length;
}
// These are driving decisions. Grip, power, brakes and steering come from driveCar.
const difficultySettings={
  facil:{topSpeed:roadCar.topSpeed*.94,corneringBudget:helix?230:grandPrix?195:365,braking:255,previewTime:.44,driftTime:.17,precision:.4},
  medio:{topSpeed:roadCar.topSpeed*.97,corneringBudget:helix?365:grandPrix?290:530,braking:280,previewTime:.48,driftTime:.22,precision:.65},
  dificil:{topSpeed:roadCar.topSpeed,corneringBudget:545,braking:310,previewTime:.56,driftTime:.28,precision:.84},
  muitoDificil:{topSpeed:roadCar.topSpeed,corneringBudget:grandPrix || helix?510:770,braking:330,previewTime:.78,driftTime:.34,precision:1}
};
// Expert drivers lift by different amounts in sweepers and tight corners.
const expertCornerLift = .22;
const expertPaceSpread = .17;
const expertLiftScale = helix ? 1 : .45;
const opponentPaint=[
  ['#285b84','#5195c8','#87c6e6','#234561','#e8f2e8'],
  ['#aa7925','#e5b748','#fae184','#6e501e','#fff5cb'],
  ['#3c6c42','#6ea76b','#add77f','#32543a','#ebedac'],
  ['#624777','#a377b3','#c6a5ce','#51395f','#ece0c6'],
  ['#a85932','#e39656','#ffc58b','#7b432b','#fff0c9'],
  ['#277275','#52aaa1','#99d9c2','#225253','#ecf0c7'],
  ['#60667a','#b9bec5','#eef0ec','#434b5e','#363b53']
];
// Alternate columns at equal intervals, with room between bumpers in each file.
const gridSpacing=Math.ceil(OverdriveCars.maxLength*.77);
const gridLead=-Math.ceil(OverdriveCars.maxLength*.7+25);
const gridLane=Math.ceil(OverdriveCars.maxWidth);
const samplesPerLap=Math.ceil(TRACK.length/6);
const sampleDistance=TRACK.length/samplesPerLap;
const raceRoute=Array.from({length:samplesPerLap},(_,i)=>TRACK.pointAt(startDistance+i*sampleDistance));

const gateCount=timingGates.length;
const gateSpacing=TRACK.length/gateCount;

function routeIndex(index){
  return ((index%samplesPerLap)+samplesPerLap)%samplesPerLap;
}

function racePoint(progress,lane){
  const p=TRACK.pointAt(startDistance+progress);
  return {x:p.x+p.ty*lane,y:p.y-p.tx*lane,a:Math.atan2(p.ty,p.tx),curvature:p.curvature};
}

function recoverVehicle(driver,now){
  if(raceTerminal(driver) || Math.hypot(driver.vx,driver.vy)*kilometersPerHour>=20 ||
    driver.recoveryUntil>now || driver.recoveryCooldown>now)return false;
  const point=racePoint(driver.progress,0);
  Object.assign(driver,{x:point.x,y:point.y,a:point.a,lane:0,vx:0,vy:0,spin:0,
    drifting:false,handbrakeHeld:false,braking:false,previousBrakeLeaderId:null,brakeLeaderId:null,
    viewOffsetX:0,viewOffsetY:0,viewOffsetAngle:0,
    recoveryUntil:now+2,recoveryCooldown:now+6,recoveryOverlaps:new Set()});
  return true;
}

function gridPosition(slot){
  return startingPosition(gridLead-slot*gridSpacing,slot%2?-gridLane:gridLane);
}

function trialStartPosition(){
  const approach=raceCourse.trialRunUp ?? Math.min(3000,TRACK.length*.24);
  return startingPosition(-approach,0);
}

function startingPosition(progress,lane){
  return {...racePoint(progress,lane),progress,lane,standing:progress,
    checkpoint:0,routeGate:Math.floor(progress/gateSpacing),finishedAt:Infinity,lapStartedAt:0,lastLapTime:null,lapEndedAt:null,
    motionHistory:[{distance:progress,time:0}],gapTo:null,gap:null,
    vx:0,vy:0,spin:0,drifting:false,handbrakeHeld:false};
}

// Find the nearest centreline point within the current timing sector.
function measureRaceProgress(x,y,from,to){
  let distance=Infinity,progress=from*sampleDistance;
  for(let i=from;i<to;i++){
    const a=raceRoute[routeIndex(i)], b=raceRoute[routeIndex(i+1)];
    const dx=b.x-a.x,dy=b.y-a.y;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)));
    const squared=(x-a.x-t*dx)**2+(y-a.y-t*dy)**2;
    if(squared<distance){
      distance=squared;
      progress=(i+t)*sampleDistance;
    }
  }
  return progress;
}

// Find a smooth line within the drivable width. The cost penalizes rapid
// heading changes across several samples, so shallow bends can share a chord.
function buildRacingLine(maxLane=TRACK.halfWidth-31,lengthWeight=.05){
  const count=Math.ceil(TRACK.length/28);
  const spacing=TRACK.length/count;
  const nodes=Array.from({length:count},(_,i)=>TRACK.pointAt(startDistance+i*spacing));

  const offsets=new Float64Array(count), momentum=new Float64Array(count);
  const next=new Float64Array(count), xs=new Float64Array(count), ys=new Float64Array(count);
  const wrap=i=>(i+count)%count;
  for(let pass=0;pass<760;pass++){
    nodes.forEach((node,i)=>{
      xs[i]=node.x+node.ty*momentum[i];
      ys[i]=node.y-node.tx*momentum[i];
    });
    nodes.forEach((node,i)=>{
      const a=wrap(i-2),b=wrap(i-1),c=wrap(i+1),d=wrap(i+2);
      const gx=xs[a]-4*xs[b]+6*xs[i]-4*xs[c]+xs[d];
      const gy=ys[a]-4*ys[b]+6*ys[i]-4*ys[c]+ys[d];
      // Favor shorter paths as well as smooth turns, to bring the line
      // toward the inside of the apex without introducing sharp changes.
      const chordX=2*xs[i]-xs[b]-xs[c];
      const chordY=2*ys[i]-ys[b]-ys[c];
      const gradient=(gx+lengthWeight*chordX)*node.ty-(gy+lengthWeight*chordY)*node.tx+.00035*momentum[i];
      next[i]=Math.max(-maxLane,Math.min(maxLane,momentum[i]-.055*gradient));
    });
    const boost=pass/(pass+3);
    for(let i=0;i<count;i++){
      momentum[i]=next[i]+boost*(next[i]-offsets[i]);
      offsets[i]=next[i];
    }
  }
  return progress=>{
    const index=Math.floor(progress/spacing);
    const t=progress/spacing-index;
    const i=((index%count)+count)%count;
    const a=offsets[wrap(i-1)],b=offsets[i],c=offsets[wrap(i+1)],d=offsets[wrap(i+2)];
    const lane=b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
    return Math.max(-maxLane,Math.min(maxLane,lane));
  };
}

const racingLineAt=buildRacingLine();
const linePoints=raceRoute.map((_,i)=>{
  const progress=i*sampleDistance;
  return racePoint(progress,racingLineAt(progress));
});

function lineCurvature(index,radius){
  const a=linePoints[routeIndex(index-radius)],b=linePoints[routeIndex(index)],c=linePoints[routeIndex(index+radius)];
  const first=Math.atan2(b.y-a.y,b.x-a.x),second=Math.atan2(c.y-b.y,c.x-b.x);
  return angleBetween(second,first)/(Math.hypot(b.x-a.x,b.y-a.y)+Math.hypot(c.x-b.x,c.y-b.y))*2;
}

const lineCurve=raceRoute.map((_,i)=>lineCurvature(i,8)*.7+lineCurvature(i,15)*.3);

// Each driver has favourite corners. Build the throttle choices once so the
// steering forecast and the actual car use the same corner-entry technique.
const expertThrottle=opponentPaint.map((_,slot)=>Float32Array.from(lineCurve,(_,i)=>{
  const curve=lineCurve[routeIndex(i+22)];
  const bend=Math.min(1,Math.max(0,(Math.abs(curve)-.00075)/.0028));
  const tight=Math.min(1,Math.abs(curve)/.006);
  const id=slot+1;
  const cornerCost=id%2===0?tight:1-tight;
  const weakerSide=(curve>0)===(id%3===0);
  const sideCost=weakerSide ? .55 : 0;
  return 1-bend*expertLiftScale*(expertCornerLift+expertPaceSpread*(cornerCost+sideCost));
}));

// Measure bend demand along the driven line. A brief kink between two usable
// kerbs needs less steering than a sustained bend of the same peak curvature.
const bendDemand=lineCurve.map((curve,i)=>Math.abs(curve)*.36+
  Math.abs(lineCurvature(i,18))*.40+Math.abs(lineCurvature(i,29))*.24);
const lineStep=linePoints.map((p,i)=>{
  const next=linePoints[routeIndex(i+1)];
  return Math.hypot(next.x-p.x,next.y-p.y);
});

function prepareSpeedLimits(settings){
  const limits=bendDemand.map(curve=>Math.min(settings.topSpeed,
    Math.sqrt(settings.corneringBudget/Math.max(.0001,curve))));
  // Walk backwards around the loop to brake before bends, including the seam.
  for(let i=2*samplesPerLap-1;i>=0;i--){
    const index=routeIndex(i),next=limits[routeIndex(i+1)];
    limits[index]=Math.min(limits[index],Math.sqrt(next*next+2*settings.braking*lineStep[index]));
  }
  return limits;
}
const difficultyProfiles=Object.fromEntries(Object.entries(difficultySettings).map(([key,settings])=>
  [key,{...settings,limits:prepareSpeedLimits(settings)}]));

const opponentNameCatalog={
  masculine:[
    'Jacob','Michael','Joshua','Matthew','Daniel','Christopher','Andrew','Ethan','Joseph','William',
    'Anthony','David','Alexander','Nicholas','Ryan','Tyler','James','John','Jonathan','Noah',
    'Brandon','Christian','Dylan','Samuel','Benjamin','Nathan','Zachary','Logan','Justin','Gabriel',
    'Austin','Kevin','Elijah','Caleb','Robert','Thomas','Jordan','Cameron','Jack','Hunter'
  ],
  feminine:['Emily','Madison','Emma','Olivia','Hannah','Abigail','Isabella','Samantha','Elizabeth','Ashley']
};

function raceNameKey(name){
  return name.trim().normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
}

function racePlayerNames(players){
  const reserved=new Set(players.map(player=>raceNameKey(player.name)));
  const used=new Set();
  return players.map(({name})=>{
    let display=name;
    for(let suffix=2;used.has(raceNameKey(display));suffix++){
      display=name+' '+suffix;
      while(reserved.has(raceNameKey(display))) display=name+' '+(++suffix);
    }
    used.add(raceNameKey(display));
    return display;
  });
}

function createOpponents(difficulty,{count=opponentPaint.length,reservedNames=[],assignNames=true}={}){
  const profile=difficultyProfiles[difficulty];
  const reserved=new Set(reservedNames.map(raceNameKey));
  const available=assignNames?Object.values(opponentNameCatalog).flat().filter(name=>!reserved.has(raceNameKey(name))):[];
  return opponentPaint.slice(0,count).map((paint,index)=>{
    const slot=index;
    const [name]=available.splice(Math.floor(Math.random()*available.length),1);
    return {...gridPosition(slot), id:index+1, name, paint, profile,spec:roadCar,speedLimit:profile.topSpeed,driftUntil:0,driftReady:0,stalledSince:null,reverseUntil:0,escapeDirection:1,
      cornerThrottle:profile.precision===1?expertThrottle[index]:null,
      pace:1+([.01,-.007,-.038,.023,-.015,.004,-.026][index])*(1.35-profile.precision),
      reaction:.10-.08*profile.precision+(index*5%7)*.019,
      startLane:slot%2?-gridLane:gridLane, lineBias:[32,-32,17,-17,42,-42,0][index]};
  });
}

function circuitGap(a,b){
  const gap=a-b;
  return gap-Math.round(gap/TRACK.length)*TRACK.length;
}

// If contact sends a bot behind a visible wall, follow the runoff to its
// nearest opening using ordinary forward or reverse input.
function wallExitControls(bot){
  const progress=((bot.progress%TRACK.length)+TRACK.length)%TRACK.length;
  const halfWidth=OverdriveCars.sizeForModel(bot.carModel).halfWidth;
  if(!bot.wallExit){
    if(Math.abs(bot.lane)<TRACK.halfWidth+halfWidth) return null;
    const wall=curveWalls.find(([from,to,side=1,setback=0])=>
      progress>=from && progress<=to && side*bot.lane>TRACK.halfWidth+setback+halfWidth);
    if(!wall) return null;
    const [from,to,side=1,setback=0]=wall;
    const direction=progress-from<to-progress?-1:1;
    const edge=direction<0?from:to;
    bot.wallExit={direction,side,setback,end:bot.progress+edge-progress+direction*55};
  }
  const {direction,side,setback,end}=bot.wallExit;
  if(direction*(bot.progress-end)>=0){
    bot.wallExit=null;
    return null;
  }
  const distance=bot.progress+direction*34;
  const gate=timingGates[(Math.floor(distance/gateSpacing)%gateCount+gateCount)%gateCount];
  const limit=side>0?gate.max:-gate.min;
  const lane=side*(TRACK.halfWidth+setback+limit)/2;
  const next=racePoint(distance,lane);
  const heading=bot.a+(direction<0?Math.PI:0);
  const error=angleBetween(Math.atan2(next.y-bot.y,next.x-bot.x),heading);
  return {throttle:direction,steer:direction*Math.max(-1,Math.min(1,3.2*error)),drift:false};
}

// A stopped car needs a committed route around it. Keep the choice until
// the rear bumper is past it, including across the timing-line seam.
function planTrafficPass(bot,traffic,elapsed,speed,normalLane){
  if(elapsed<1 || Math.abs(bot.lane)>TRACK.halfWidth){
    bot.trafficPass=null;return null;
  }
  const own=OverdriveCars.sizeForModel(bot.carModel);
  const limit=TRACK.halfWidth-own.halfWidth-7;
  let pass=bot.trafficPass,blocker=pass && traffic.find(c=>c.id===pass.id);
  if(blocker){
    const gap=circuitGap(blocker.progress,bot.progress);
    const length=own.halfLength+blocker.length;
    const open=Math.abs(pass.lane-blocker.lane)>=own.halfWidth+blocker.width+2;
    const pullingAway=blocker.speed>85 && gap>(pass.moving?pass.approach+70:length+32);
    if(!open || gap < -length-14 || pullingAway)blocker=null;
  }
  if(!blocker){
    bot.trafficPass=null;
    const horizon=100+speed*(.52+.35*bot.profile.precision);
    let nearest=horizon;
    for(const c of traffic){
      const gap=circuitGap(c.progress,bot.progress);
      if(c.id===bot.id || gap<=1 || gap>=nearest)continue;
      // Without the actual footprint, use the normal following distance.
      if(!Number.isFinite(c.length) || !Number.isFinite(c.width))continue;
      if(c.speed>48){
        // Commit before reaching the bumper and only when actually gaining.
        // Cars drawing alongside from behind never trigger a lane change.
        if(bot.profile.precision<1 || elapsed<7 || gap<own.halfLength+c.length+55 ||
          speed<c.speed+28 || gap>(speed-c.speed)*1.5+own.halfLength+c.length)continue;
      }
      const corridor=bot.lane+(normalLane-bot.lane)*Math.min(1,gap/(45+speed*.5));
      if(Math.min(Math.abs(c.lane-bot.lane),Math.abs(c.lane-corridor))>own.halfWidth+c.width+7)continue;
      blocker=c;nearest=gap;
    }
    if(!blocker)return null;
  }
  // If traffic has pushed us to the other side, take the opening already
  // there instead of repeatedly reversing to cross the entire queue.
  const reselect=!bot.trafficPass || (pass.lane-blocker.lane)*(bot.lane-blocker.lane)<0 &&
    Math.abs(bot.lane-blocker.lane)>own.halfWidth*.9;
  if(reselect){
    const nearest=circuitGap(blocker.progress,bot.progress);
    const clearance=own.halfWidth+blocker.width+20;
    const lengthForTurn=own.halfLength+blocker.length+65;
    let best=null;
    const candidates=[blocker.lane-clearance,blocker.lane+clearance,-limit,limit];
    for(const candidate of candidates){
      const lane=Math.max(-limit,Math.min(limit,candidate));
      const side=Math.sign(lane-blocker.lane);
      if(side*(lane-blocker.lane)<own.halfWidth+blocker.width+4)continue;
      let cost=Math.abs(lane-normalLane)*.35+Math.abs(lane-bot.lane);
      if(nearest<lengthForTurn && side*(bot.lane-blocker.lane)<-9)cost+=120;
      const occupied=traffic.some(c=>{
        if(c.id===bot.id || c.id===blocker.id)return false;
        const gap=circuitGap(c.progress,bot.progress);
        const rearRoom=own.halfLength+c.length+1+Math.max(0,c.speed-speed)*.65;
        return gap<=nearest+75 && gap>=-rearRoom && Math.abs(c.lane-lane)<own.halfWidth+c.width+8;
      });
      if(!occupied && (!best || cost<best.cost))best={lane,cost};
    }
    if(best && (!bot.trafficPass || Math.abs(best.lane-pass.lane)>6)){
      pass=bot.trafficPass={id:blocker.id,lane:best.lane,backing:false,moving:blocker.speed>48,approach:nearest};
    }
    if(!bot.trafficPass)return null;
  }
  const gap=circuitGap(blocker.progress,bot.progress),length=own.halfLength+blocker.length;
  const side=Math.sign(pass.lane-blocker.lane);
  const beside=side*(bot.lane-blocker.lane)>own.halfWidth+blocker.width+5;
  if(pass.movedAt===undefined || bot.progress>pass.movedFrom+9 || speed>35){
    pass.movedAt=elapsed;pass.movedFrom=bot.progress;
  }
  // At an angle, bumpers can still touch when their centres look clear.
  const wedged=elapsed-pass.movedAt>.85 && gap>-length*.5 && gap<length+30;
  if(!pass.backing && blocker.speed<20 && speed<22 && (wedged || !beside && gap>0 && gap<length+9)){
    pass.backing=true;
    pass.backLane=Math.max(-limit,Math.min(limit,bot.lane-side*12));
  }
  // A diagonal escape across the full nose needs more run-up than one
  // starting on the same side. Otherwise reversing can repeat in place.
  const turningRoom=42+Math.max(0,Math.abs(pass.lane-bot.lane)-30)*1.15;
  if(pass.backing && (gap>length+turningRoom || gap<-length || gap<0 && beside || blocker.speed>35)){
    pass.backing=false;pass.movedAt=elapsed;pass.movedFrom=bot.progress;
  }
  const reverse=pass.backing && !traffic.some(c=>{
    if(c.id===bot.id || Math.abs(bot.lane-c.lane)>own.halfWidth+c.width+4)return false;
    const rear=circuitGap(bot.progress,c.progress);
    return rear>0 && rear<own.halfLength+c.length+6+Math.min(45,c.speed*.32);
  });
  // Only shed the closing speed that would use up the remaining space
  // before our wheels have cleared the car ahead.
  const lateralRoom=Math.max(0,own.halfWidth+blocker.width+5-side*(bot.lane-blocker.lane));
  const timeToClear=.22+Math.sqrt(lateralRoom/160);
  const entrySpeed=blocker.speed+Math.max(0,gap-length-4)/timeToClear;
  const doorToDoor=Math.abs(gap)<length && side*(bot.lane-blocker.lane)>minDoorOffset*(own.halfWidth+blocker.width) &&
    Math.cos(bot.a-(blocker.heading??bot.a))>minDoorAlignment;
  return {lane:pass.lane,id:pass.id,gap,beside:beside || doorToDoor,entrySpeed,backLane:pass.backLane,reverse};
}

// Alternative inputs for the same car: grip, powered drift with two turn-in
// points, or braking on entry. Reach scales the steering look-ahead distance.
const gripPass={reach:1,drift:false,brake:false};
const attackPass={reach:.83,drift:true,brake:false};
const earlyTurnPass={reach:1.2,drift:true,brake:false};
const cornerEntry={reach:1,drift:true,brake:true};
// Compare the usual smooth line with a shorter legal line near the kerbs.
// Delaying the inside clipping point also gives the bot a straighter exit.
const kerbPass={reach:1.12,brake:false,apexDelay:0};
const exitPass={reach:.72,brake:false,apexDelay:Math.round(65/sampleDistance)};
const expertLines=[gripPass,attackPass,earlyTurnPass,cornerEntry,kerbPass,exitPass];
const shortLineAt=buildRacingLine(TRACK.halfWidth-OverdriveCars.maxWidth*.5-2,.8);
const apexLanes=raceRoute.map((_,i)=>shortLineAt(i*sampleDistance));

function projectedInputs(bot,index,profile,bias,plan){
  const speed=Math.hypot(bot.vx,bot.vy);
  const power=bot.cornerThrottle?.[routeIndex(index)]??1;
  const far=(45+Math.min(245,speed*profile.previewTime))*plan.reach;
  const ahead=routeIndex(index+Math.round(far/sampleDistance));
  const axis=raceRoute[ahead],kerb=plan.apexDelay!==undefined;
  const point=kerb?axis:linePoints[ahead];
  const curve=lineCurve[routeIndex(index+15)],near=lineCurve[routeIndex(index+7)];
  const offset=kerb?apexLanes[routeIndex(ahead-plan.apexDelay)]:
    bias*(1-.72*Math.min(1,Math.abs(curve)/.0035))*(1-.68*profile.precision);
  const dx=point.x+axis.ty*offset-bot.x,dy=point.y-axis.tx*offset-bot.y;
  const bearing=Math.atan2(dy,dx);
  if(kerb){
    // Aim the velocity vector at the exit. Once the chassis has rotated
    // enough, release the handbrake and let the tyres pull it into line.
    const travel=Math.atan2(bot.vy,bot.vx);
    const slip=angleBetween(bot.a,travel);
    const omega=2*speed*Math.sin(angleBetween(bearing,travel))/Math.max(45,Math.hypot(dx,dy));
    const gripRate=asphaltTurnRate(speed,bot.spec.turn,false);
    const yaw=omega+3*(.2*omega-slip);
    const drift=speed>145 && Math.abs(yaw)>gripRate*(bot.handbrakeHeld ? .80 : 1.18);
    const steer=drift?Math.sign(yaw):Math.max(-1,Math.min(1,yaw/gripRate));
    return {throttle:power,steer,drift};
  }
  const error=angleBetween(bearing,bot.a);
  const grip=gripSteer(bot,bearing,speed,curve);
  const turn=near*.4+curve*.6;
  const demand=Math.abs(turn)*speed;
  const available=asphaltTurnRate(speed,bot.spec.turn,false);
  const drift=plan.drift && speed>145 && error*turn>0 && Math.abs(error)>.085 &&
    (demand>available*.92 || Math.abs(error)>.55) && Math.abs(error)<1.4;
  const steer=drift?Math.max(-1,Math.min(1,error*3.55)):grip;
  const throttle=plan.brake?Math.max(-1,Math.min(1,1+(profile.limits[routeIndex(index)]-speed)/20)):1;
  return {throttle:Math.min(power,throttle),steer,drift};
}

// Forecast on a disposable car using the live physics. Hard checks whether
// full throttle fits inside the kerbs; expert compares progress and exit speed
// after each manoeuvre. A local lookup keeps the probe on the correct branch.
function trialLine(bot,startIndex,plan,expert){
  const probe={x:bot.x,y:bot.y,a:bot.a,vx:bot.vx,vy:bot.vy,spin:bot.spin,lane:bot.lane,
    spec:bot.spec,speedLimit:bot.speedLimit,draftBonus:bot.draftBonus,handbrakeHeld:bot.handbrakeHeld,
    cornerThrottle:bot.cornerThrottle};
  const shape=OverdriveCars.sizeForModel(bot.carModel);
  const dt=expert?1/24:1/16,profile=bot.profile;
  const steps=expert?36:18;
  let index=startIndex,edgeCost=0;
  for(let step=0;step<steps;step++){
    driveCar(probe,projectedInputs(probe,index,profile,bot.lineBias,plan),dt);
    // Project onto the nearby centreline using its tangent. A second
    // iteration handles tight radii where the inner lane is much shorter.
    for(let iteration=0;iteration<2;iteration++){
      const road=raceRoute[routeIndex(index)];
      const dx=probe.x-road.x,dy=probe.y-road.y;
      const offset=dx*road.ty-dy*road.tx;
      const distance=(dx*road.tx+dy*road.ty)/Math.max(.4,1+road.curvature*offset);
      index+=Math.round(distance/sampleDistance);
    }
    const road=raceRoute[routeIndex(index)];
    probe.lane=(probe.x-road.x)*road.ty-(probe.y-road.y)*road.tx;
    const across=Math.abs(Math.cos(probe.a)*road.ty-Math.sin(probe.a)*road.tx);
    const over=Math.abs(probe.lane)+shape.halfWidth+across*shape.halfLength-(TRACK.halfWidth-3);
    if(over>0){
      if(!expert)return -Infinity;
      edgeCost+=over*dt*16;
    }
  }
  // Keep enough room to slow for a tightening exit beyond the preview.
  const exit=profile.limits[routeIndex(index)];
  const speed=Math.hypot(probe.vx,probe.vy);
  if(!expert)return exit>=profile.limits[routeIndex(index-10)] || speed<exit+15?0:-Infinity;
  const road=raceRoute[routeIndex(index)];
  const exitSpeed=probe.vx*road.tx+probe.vy*road.ty;
  const lateralSpeed=probe.vx*road.ty-probe.vy*road.tx;
  const exitRunoff=Math.max(0,Math.abs(probe.lane+.35*lateralSpeed)+shape.halfWidth-TRACK.halfWidth+3);
  const overspeed=exit<profile.limits[routeIndex(index-10)]?Math.max(0,speed-exit-15):0;
  return (index-startIndex)*sampleDistance+(probe.x-road.x)*road.tx+(probe.y-road.y)*road.ty+
    .35*exitSpeed-edgeCost-2*exitRunoff-overspeed*.55;
}

function gripSteer(car,bearing,speed,curve){
  const error=angleBetween(bearing,car.a);
  const slip=speed>95?angleBetween(car.a,Math.atan2(car.vy,car.vx)):0;
  return Math.max(-1,Math.min(1,error*2.8+slip*.36+curve*speed*.46));
}

function opponentControls(bot,traffic,elapsed,wake=0){
  if(elapsed<bot.reaction) return {throttle:0,steer:0,drift:false};
  const {profile}=bot;
  const speed=Math.hypot(bot.vx,bot.vy);
  const wallExit=wallExitControls(bot);
  if(wallExit) return wallExit;
  const index=Math.round(bot.progress/sampleDistance);
  const far=45+Math.min(245,speed*profile.previewTime);
  const corner=lineCurve[routeIndex(index+7)];
  const deepCorner=lineCurve[routeIndex(index+15)];
  // Leave the grid in two files. Shift both files with the racing line rather
  // than converging on the same apex while the rows are still alongside.
  const gridExit=Math.max(0,Math.min(1,Math.max((bot.progress-520)/650,(elapsed-6)/2)));
  const merge=gridExit*gridExit*(3-2*gridExit);
  const upcomingBend=Math.min(1,Math.abs(deepCorner)/.0035);
  const lineBias=bot.lineBias*(1-.72*upcomingBend)*(1-.68*profile.precision);
  const ideal=racingLineAt(bot.progress+far),targetLane=ideal+lineBias;
  const onGrass=Math.abs(bot.lane)>TRACK.halfWidth;
  const recovering=Math.abs(bot.lane)>TRACK.halfWidth*.95;
  const gridLine=bot.startLane+ideal*.29;
  const laneLimit=TRACK.halfWidth-OverdriveCars.sizeForModel(bot.carModel).halfWidth-7;
  const normalLane=Math.max(-laneLimit,Math.min(laneLimit,gridLine+(targetLane-gridLine)*merge));
  const pass=planTrafficPass(bot,traffic,elapsed,speed,normalLane);
  const reach=pass?Math.min(far,Math.max(38,pass.gap*.56)):recovering?Math.min(72,far):far;
  const next=racePoint(bot.progress+reach,pass?pass.lane:recovering?0:normalLane);
  const bearing=Math.atan2(next.y-bot.y,next.x-bot.x);
  const steerError=angleBetween(bearing,bot.a);
  const sample=routeIndex(Math.floor((bot.progress+9)/sampleDistance));
  let target=profile.limits[sample]*bot.pace;
  if(profile.limits[sample]>=profile.topSpeed-.01)target*=1+maxDraftBonus*wake;
  let holdPower=false,expertInput=null;
  if(profile.precision>=.8 && !pass && !recovering && merge===1 && speed>200 &&
    (profile.precision===1 || speed>target-20 || Math.abs(corner)*speed>.78)){
    if(!(bot.nextGripCheck>elapsed)){
      if(profile.precision===1){
        let best=-Infinity;
        const previousPlan=bot.cornerPlan;
        for(const plan of expertLines){
          const score=trialLine(bot,index,plan,true)+(plan===previousPlan?2:0);
          if(score>best){best=score;bot.cornerPlan=plan;}
        }
      }else bot.clearOnGrip=trialLine(bot,index,gripPass,false)===0;
      bot.nextGripCheck=elapsed+.12;
    }
    if(profile.precision===1)expertInput=projectedInputs(bot,index,profile,bot.lineBias,bot.cornerPlan);
    holdPower=expertInput?!bot.cornerPlan.brake:bot.clearOnGrip;
    if(holdPower)target=profile.topSpeed*(1+maxDraftBonus*wake);
  }else bot.nextGripCheck=0;
  if(recovering) target=Math.min(target,onGrass?145:220);
  if(Math.abs(steerError)>(expertInput?1.65:1.02))target=Math.min(target,115);
  if(pass && !pass.beside)target=Math.min(target,Math.max(83,pass.entrySpeed));
  // Following uses the same brakes as corner entry. Leave cars in the
  // neighboring lane free to draw alongside and pass.
  const own=OverdriveCars.sizeForModel(bot.carModel);
  for(const other of traffic){
    if(other.id===bot.id || pass?.id===other.id)continue;
    const gap=circuitGap(other.progress,bot.progress);
    const followingSpace=own.halfLength+(other.length??own.halfLength)+6+speed*.085;
    if(gap<=0 || gap>followingSpace+speed*speed/(2*profile.braking))continue;
    const lateral=other.lane-bot.lane;
    // During the release, check the intended merge as well as the current file.
    const sweep=merge<1 && !pass?(normalLane-bot.lane)*Math.min(1,gap/far):0;
    const mergeMargin=elapsed<6 && speed>100?13:3;
    const lateralRoom=own.halfWidth+(other.width??own.halfWidth)+mergeMargin;
    if(Math.abs(lateral)>=lateralRoom && Math.abs(lateral-sweep)>=lateralRoom)continue;
    // Several stopped cars can be abreast. While steering past the group,
    // keep enough crawl speed to turn if the chosen exit clears this car too.
    if(pass && other.speed<48 && Math.abs(pass.lane-other.lane)>own.halfWidth+other.width+5){
      target=Math.min(target,Math.max(55,gap*.65));
      continue;
    }
    // On the inside of a bend, the distance between bumpers is shorter
    // than the same interval measured down the centre of the road.
    const curve=raceRoute[routeIndex(index)].curvature;
    const distance=gap*Math.max(.55,Math.min(1,1+curve*(bot.lane+other.lane)*.5));
    // Once the noses overlap in separate files, the car on the inside is
    // alongside us. Applying the following brake here pins both cars together.
    if(distance<own.halfLength+(other.length??own.halfLength) &&
      Math.abs(lateral)>minDoorOffset*(own.halfWidth+(other.width??own.halfWidth)) &&
      Math.cos(bot.a-(other.heading??bot.a))>minDoorAlignment)continue;
    const room=distance-followingSpace;
    const safeSpeed=room>0
      ? Math.sqrt(other.speed*other.speed+2*profile.braking*room)
      : Math.max(0,other.speed+room*3);
    target=Math.min(target,safeSpeed);
  }

  if(pass?.reverse){
    const behind=racePoint(bot.progress-45,pass.backLane);
    const heading=Math.atan2(bot.y-behind.y,bot.x-behind.x);
    const signedSpeed=bot.vx*Math.cos(bot.a)+bot.vy*Math.sin(bot.a);
    return {throttle:Math.max(-1,Math.min(1,(-50-signedSpeed)/18)),
      steer:-Math.max(-1,Math.min(1,angleBetween(heading,bot.a)*2.4)),drift:false};
  }
  if(pass || speed>20 || target<25) bot.stalledSince=null;
  else if(bot.stalledSince===null) bot.stalledSince=elapsed;
  if(elapsed<bot.reverseUntil) return {throttle:-1,steer:bot.escapeDirection,drift:false};
  if(bot.stalledSince!==null && elapsed-bot.stalledSince>1.2){
    bot.stalledSince=null;
    bot.reverseUntil=elapsed+1.25;
    bot.escapeDirection=-Math.sign(steerError || 1);
    return {throttle:-1,steer:bot.escapeDirection,drift:false};
  }

  // Reserve the handbrake for sustained curvature near the apex.
  const turnDemand=(corner*.4+deepCorner*.6)*speed;
  const gripTurn=asphaltTurnRate(speed,bot.spec.turn,false);
  if(!holdPower && !pass && elapsed>=bot.driftReady && !recovering && speed>145 &&
     corner*deepCorner>0 && turnDemand*steerError>0 &&
     Math.abs(steerError)>.075 && Math.abs(steerError)<1.25 &&
     Math.abs(turnDemand)>gripTurn*(1.12-.23*profile.precision)){
    bot.driftUntil=elapsed+profile.driftTime;
    bot.driftReady=bot.driftUntil+.12*(1-profile.precision);
  }
  const drift=!holdPower && elapsed<bot.driftUntil && !recovering && corner*steerError>0 && Math.abs(steerError)>.055;
  // Keep power through the apex when the line opens on exit. Only ease off
  // when approaching an actual speed constraint, including slower traffic.
  const trim=1+(target-speed)/20;
  // A small overshoot is handled by easing off, without touching the brake.
  const request=target>80 && speed-target<15 ? Math.max(.06,trim) : trim;
  const throttle=Math.max(speed<9?0:-1,Math.min(1,target<8?-speed/26:request));
  const steer=drift || pass || recovering?Math.max(-1,Math.min(1,steerError*(drift?3.55:2.8))):
    gripSteer(bot,bearing,speed,deepCorner);
  const inputs=expertInput?{...expertInput,throttle:Math.min(expertInput.throttle,throttle)}:{throttle,steer,drift};
  if(bot.cornerThrottle && !expertInput && merge===1 && !pass && !recovering){
    inputs.throttle=Math.min(inputs.throttle,bot.cornerThrottle[routeIndex(index)]);
  }
  return inputs;
}

function refreshRacePosition(car){
  // The adjacent timing lines identify the correct stretch, including on
  // the grass in a hairpin where two stretches can be close together.
  const from=Math.floor(car.routeGate*gateSpacing/sampleDistance);
  const to=Math.ceil((car.routeGate+1)*gateSpacing/sampleDistance);
  car.progress=measureRaceProgress(car.x,car.y,from,to);
}

// Only route and direction determine a valid crossing. Every line spans
// the entire driveable width, including both sides of the grass runoff.
function crossTimingLine(index,oldX,oldY,x,y,direction){
  const {point,min,max}=timingGates[((index%gateCount)+gateCount)%gateCount];
  const before=(oldX-point.x)*point.tx+(oldY-point.y)*point.ty;
  const after=(x-point.x)*point.tx+(y-point.y)*point.ty;
  if(direction===1?before>=0 || after<0:before<0 || after>=0) return null;
  const t=before/(before-after);
  const offset=(oldX+(x-oldX)*t-point.x)*point.ty-(oldY+(y-oldY)*t-point.y)*point.tx;
  return offset>=min-1e-6 && offset<=max+1e-6?t:null;
}

function advanceRaceGates(car,oldX,oldY,elapsed,dt){
  if(Number.isFinite(car.finishedAt)) return;
  let lastCrossing=-1;
  while(true){
    const next=car.routeGate+1;
    const forward=crossTimingLine(next,oldX,oldY,car.x,car.y,1);
    const reverse=crossTimingLine(car.routeGate,oldX,oldY,car.x,car.y,-1);
    if(reverse!==null && reverse>lastCrossing && (forward===null || reverse<forward)){
      car.routeGate--;
      lastCrossing=reverse;
      continue;
    }
    if(forward===null || forward<=lastCrossing) break;
    car.routeGate=next;
    lastCrossing=forward;
    const crossedAt=Math.max(0,elapsed-dt*(1-forward));
    car.onTimingGate?.(next,crossedAt,oldX+(car.x-oldX)*forward,oldY+(car.y-oldY)*forward);
    if(next!==car.checkpoint+gateCount) continue;
    car.checkpoint=next;
    car.lastLapTime=crossedAt-car.lapStartedAt;
    car.lapEndedAt=car.lapStartedAt=crossedAt;
    if(next===raceLaps*gateCount){
      car.finishedAt=crossedAt;
      break;
    }
  }
}

function updateRacePosition(car,oldX,oldY,elapsed,dt){
  car.lane=drivingLane(car);
  if(Number.isFinite(car.finishedAt)) return;
  advanceRaceGates(car,oldX,oldY,elapsed,dt);
  refreshRacePosition(car);
  car.standing=Number.isFinite(car.finishedAt)?raceLength:Math.min(raceLength,car.progress);
  recordPassage(car,Number.isFinite(car.finishedAt)?car.finishedAt:elapsed);
}

function raceOrder(drivers){
  return [...drivers].sort((a,b)=>a===b?0:aheadInRace(a,b)?-1:1);
}

// Record where this driver actually was on the race clock. Sampling at 10 Hz
// retains stops and speed changes without storing an entire physics replay.
function recordPassage(car,time){
  const history=car.motionHistory, distance=car.standing;
  while(history.length && history[history.length-1].distance>distance) history.pop();
  let last=history[history.length-1];
  if(car.observedDistance!==distance){
    car.observedDistance=distance;
    car.arrivedAt=time;
  }else if(last && last.distance!==distance){
    // Store the exact onset of a stop between regular samples.
    last={distance,time:car.arrivedAt};
    history.push(last);
  }
  if(last && time-last.time<.1 && !raceTerminal(car)) return;
  if(last && distance===last.distance && history[history.length-2]?.distance===distance){
    last.time=time;
  }else history.push({distance,time});
}

function passageAt(car,distance,elapsed){
  const points=car.motionHistory;
  if(!points.length || distance<points[0].distance || distance>car.standing) return null;
  // First arrival at this point. If the leader parked here, the gap to a
  // pursuing car still reflects the leader's actual arrival and departure.
  let low=0,high=points.length;
  while(low<high){
    const mid=(low+high)>>>1;
    if(points[mid].distance<distance) low=mid+1;
    else high=mid;
  }
  const after=points[low]??{distance:car.standing,time:elapsed};
  if(after.distance===distance) return after.time;
  const before=points[low-1];
  if(!before) return null;
  const fraction=(distance-before.distance)/(after.distance-before.distance);
  return before.time+fraction*(after.time-before.time);
}

function updateIntervals(drivers,elapsed){
  const sorted=raceOrder(drivers);
  sorted.forEach((driver,index)=>{
    driver.gap=null;
    const ahead=sorted[index-1];
    driver.gapTo=ahead?.id??null;
    if(!ahead || raceTerminal(driver)) return;
    const passed=passageAt(ahead,driver.standing,elapsed);
    const arrived=passageAt(driver,driver.standing,elapsed);
    if(passed!==null && arrived!==null) driver.gap=Math.max(0,arrived-passed);
  });
}

function advanceField(car,bots,controls,dt,elapsed,afterStep){
  const drivers=[car,...bots];
  if(dt<=0) return;
  const substeps=Math.ceil(dt*60);
  const step=dt/substeps;
  for(let i=0;i<substeps;i++){
    const clock=elapsed-dt+(i+1)*step;
    advanceRacers(drivers,()=>controls,step,clock);
    afterStep?.(drivers,clock);
  }
}

// Measure bumper clearance in the leading car's slipstream, using the same
// pre-step poses for the whole field. Only the strongest single wake applies.
function slipstreamAt(car,field,elapsed){
  if(raceTerminal(car) || car.recoveryUntil>elapsed || Math.abs(car.lane)>TRACK.halfWidth)return 0;
  const pace=Math.hypot(car.vx,car.vy);
  if(pace<120 || car.vx*Math.cos(car.a)+car.vy*Math.sin(car.a)<pace*.91)return 0;
  const own=OverdriveCars.sizeForModel(car.carModel);
  let best=0;
  for(const lead of field){
    if(lead===car || raceTerminal(lead) || lead.recoveryUntil>elapsed || Math.abs(lead.lane)>TRACK.halfWidth)continue;
    const routeGap=circuitGap(lead.progress,car.progress);
    if(routeGap<=0 || routeGap>OverdriveCars.maxLength*4)continue;
    const speed=Math.hypot(lead.vx,lead.vy);
    if(speed<120)continue;
    const tx=lead.vx/speed,ty=lead.vy/speed;
    if(tx*Math.cos(lead.a)+ty*Math.sin(lead.a)<.96 || (tx*car.vx+ty*car.vy)/pace<.96)continue;
    const dx=lead.x-car.x,dy=lead.y-car.y,shape=OverdriveCars.sizeForModel(lead.carModel);
    const gap=dx*tx+dy*ty-shape.halfLength-own.halfLength;
    const range=1.75*shape.length,side=Math.abs(dx*ty-dy*tx)/shape.halfWidth;
    if(gap<0 || gap>=range || side>=1)continue;
    const distance=Math.max(0,(gap-.20*shape.length)/(range-.20*shape.length));
    const airflow=Math.min(1,(Math.min(speed,pace)-120)/180);
    best=Math.max(best,(1-distance*distance*(3-2*distance))*(1-side*side)*airflow);
  }
  return best;
}

function advanceRacers(drivers,controlsFor,dt,elapsed){
  drivers=drivers.filter(driver=>!isRetired(driver));
  const movement=drivers.map(driver=>({x:driver.x,y:driver.y,wake:slipstreamAt(driver,drivers,elapsed)}));
  const traffic=drivers.filter(driver=>!Number.isFinite(driver.finishedAt) && !(driver.recoveryUntil>elapsed)).map(driver=>{
    const size=OverdriveCars.sizeForModel(driver.carModel);
    const road=raceRoute[routeIndex(Math.round(driver.progress/sampleDistance))];
    const fx=Math.cos(driver.a),fy=Math.sin(driver.a);
    const along=Math.abs(fx*road.tx+fy*road.ty),across=Math.abs(fx*road.ty-fy*road.tx);
    return {id:driver.id,progress:driver.progress,lane:driver.lane,heading:driver.a,speed:Math.hypot(driver.vx,driver.vy),
      width:size.halfWidth*along+size.halfLength*across,length:size.halfLength*along+size.halfWidth*across};
  });
  for(const [i,driver] of drivers.entries()){
    if(Number.isFinite(driver.finishedAt)){
      driveCar(driver,{throttle:0,steer:0,drift:false},dt);
      continue;
    }
    const wake=movement[i].wake;
    const controls=driver.profile?opponentControls(driver,traffic,elapsed,wake):controlsFor(driver);
    driveCar(driver,controls,dt,wake);
  }
  const bumperPairs=[];
  for(let a=0;a<drivers.length;a++){
    for(let b=a+1;b<drivers.length;b++){
      const first=drivers[a],second=drivers[b];
      const ghost=first.recoveryUntil>elapsed || second.recoveryUntil>elapsed;
      const reach=OverdriveCars.sizeForModel(first.carModel).radius+OverdriveCars.sizeForModel(second.carModel).radius;
      const near=Math.hypot(first.x-second.x,first.y-second.y)<reach;
      for(const [owner,other] of [[first,second],[second,first]]){
        if(!owner.recoveryOverlaps)continue;
        if(ghost && near)owner.recoveryOverlaps.add(other.id);
        if(!near)owner.recoveryOverlaps.delete(other.id);
      }
      if(ghost || first.recoveryOverlaps?.has(second.id) || second.recoveryOverlaps?.has(first.id))continue;
      carContact(first,second,bumperPairs);
    }
  }
  resolveBumperBraking(bumperPairs);
  drivers.forEach((driver,i)=>{
    const {x,y}=movement[i];
    resolveRaceEnvironment(driver,x,y);
    updateRacePosition(driver,x,y,elapsed,dt);
    driver.lapRecorder?.sample(elapsed);
  });
}

function isRetired(driver){ return Number.isFinite(driver?.retiredAt); }
function raceTerminal(driver){ return isRetired(driver) || Number.isFinite(driver.finishedAt); }
function retireDriver(driver,when=elapsed){
  if(raceTerminal(driver)) return;
  Object.assign(driver,{retiredAt:when,vx:0,vy:0,spin:0,drifting:false,motorLoad:0,handbrakeHeld:false,gap:null,gapTo:null});
}
function aheadInRace(a,b){
  if(isRetired(a)!==isRetired(b)) return !isRetired(a);
  if(isRetired(a)) return a.retiredAt>b.retiredAt || (a.retiredAt===b.retiredAt && a.id<b.id);
  if(a.finishedAt!==b.finishedAt) return a.finishedAt<b.finishedAt;
  return a.standing>b.standing || (a.standing===b.standing && a.id<b.id);
}

function leadingProgress(car,bots){
  let leader=Number.isFinite(car.finishedAt)?-Infinity:car.standing;
  for(const bot of bots){
    if(!raceTerminal(bot)) leader=Math.max(leader,bot.standing);
  }
  return leader;
}
