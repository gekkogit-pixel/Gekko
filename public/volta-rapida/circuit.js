// Define each circuit by tangent bends on its centreline, in travelling order.
// Both boundaries, kerbs and collisions use the same perpendicular half-width.
function makeCircuit(width, bends) {
  const halfWidth = width / 2;
  const path = new Path2D();
  const arcs = bends.map(([x, y, radius, start, sweep]) => {
    if (radius <= halfWidth || !sweep || Math.abs(sweep) >= Math.PI * 2)
      throw new Error('A bend needs enough radius for the inside edge.');
    const end = start + sweep;
    return {x, y, radius, start, end, sweep,
      ax:x + radius * Math.cos(start), ay:y + radius * Math.sin(start),
      bx:x + radius * Math.cos(end), by:y + radius * Math.sin(end)};
  });
  const lines = arcs.map((arc, i) => {
    const next = arcs[(i + 1) % arcs.length];
    const dx = next.ax - arc.bx, dy = next.ay - arc.by;
    return {x:arc.bx, y:arc.by, dx, dy, length:Math.hypot(dx,dy)};
  });
  path.moveTo(arcs[0].ax, arcs[0].ay);
  for (const arc of arcs) {
    path.lineTo(arc.ax, arc.ay);
    path.arc(arc.x, arc.y, arc.radius, arc.start, arc.end, arc.sweep < 0);
  }
  path.closePath();

  // Positive offsets are on the left of travel. The closest point is on a bend or a straight.
  function offsetAt(x, y) {
    let nearest = Infinity, side = 1;
    for (const line of lines) {
      if (!line.length) continue;
      const rx = x - line.x, ry = y - line.y;
      const t = Math.max(0, Math.min(1, (rx * line.dx + ry * line.dy) / (line.length ** 2)));
      const d = Math.hypot(rx - t * line.dx, ry - t * line.dy);
      if (d < nearest) {
        nearest = d;
        side = rx * line.dy - ry * line.dx >= 0 ? 1 : -1;
      }
    }
    const circle = 2 * Math.PI;
    for (const arc of arcs) {
      const rx = x - arc.x, ry = y - arc.y;
      const direction = Math.sign(arc.sweep);
      const angle = ((Math.atan2(ry, rx) - arc.start) * direction % circle + circle) % circle;
      if (angle > Math.abs(arc.sweep)) continue;
      const offset = (Math.hypot(rx, ry) - arc.radius) * direction;
      if (Math.abs(offset) < nearest) {
        nearest = Math.abs(offset);
        side = Math.sign(offset);
      }
    }
    return side * nearest;
  }
  const parts = [];
  let length = 0;
  for (const [i, arc] of arcs.entries()) {
    const arcLength = Math.abs(arc.sweep) * arc.radius;
    parts.push({start:length, end:length + arcLength, arc});
    length += arcLength;
    parts.push({start:length, end:length + lines[i].length, line:lines[i]});
    length += lines[i].length;
  }
  function pointAt(distance) {
    const s = ((distance % length) + length) % length;
    const part = parts.find(piece => piece.end > s) || parts[0];
    const local = s - part.start;
    if (part.arc) {
      const arc = part.arc, sign = Math.sign(arc.sweep);
      const angle = arc.start + sign * local / arc.radius;
      return {x:arc.x + Math.cos(angle)*arc.radius, y:arc.y + Math.sin(angle)*arc.radius,
        tx:-sign*Math.sin(angle), ty:sign*Math.cos(angle), curvature:sign/arc.radius};
    }
    const line = part.line, tx = line.dx/line.length, ty = line.dy/line.length;
    return {x:line.x + tx*local, y:line.y + ty*local, tx, ty, curvature:0};
  }
  function straightDistance(i,x,y){
    const line=lines[i];
    return parts[i*2+1].start+((x-line.x)*line.dx+(y-line.y)*line.dy)/line.length;
  }
  return {halfWidth,path,arcs,offsetAt,length,pointAt,straightDistance};
}

// Fillet each waypoint with a circular arc tangent to its two straights.
// Positive and negative turns share the same track-width and collision rules.
function tangentBends(vertices) {
  const bends = vertices.map(([x,y,radius],i) => {
    const before = vertices[(i+vertices.length-1)%vertices.length];
    const after = vertices[(i+1)%vertices.length];
    const incoming = Math.atan2(y-before[1],x-before[0]);
    const outgoing = Math.atan2(after[1]-y,after[0]-x);
    const sweep = Math.atan2(Math.sin(outgoing-incoming),Math.cos(outgoing-incoming));
    const trim = radius*Math.tan(Math.abs(sweep)/2);
    const start = incoming - Math.sign(sweep)*Math.PI/2;
    const cx = x-trim*Math.cos(incoming)-radius*Math.cos(start);
    const cy = y-trim*Math.sin(incoming)-radius*Math.sin(start);
    return {arc:[cx,cy,radius,start,sweep],trim};
  });
  for (let i=0;i<bends.length;i++) {
    const j=(i+1)%bends.length;
    if (bends[i].trim + bends[j].trim > Math.hypot(vertices[i][0]-vertices[j][0],vertices[i][1]-vertices[j][1]))
      throw new Error('Adjacent bends overlap: '+i+' and '+j);
  }
  return bends.map(bend=>bend.arc);
}
// Waypoints follow the Paint sketch. The lower straight crosses the red mark.
const sketchScale = 22;
const mapX = x => (x - 47) * sketchScale + 490;
const mapY = y => (y - 29) * sketchScale + 500;
const serpentina=typeof location!=='undefined' && /(?:^|[?&])circuit=serpentina(?:&|$)/.test(location.search);
const basalt=typeof location!=='undefined' && /(?:^|[?&])circuit=basalto(?:&|$)/.test(location.search);
const grandPrix=typeof location!=='undefined' && /(?:^|[?&])circuit=contraponto(?:&|$)/.test(location.search);
const helix=typeof location!=='undefined' && /(?:^|[?&])circuit=helix(?:&|$)/.test(location.search);
const destinationId=typeof location!=='undefined' && /[?&]circuit=(velodrome|tramway|spaceport)(?:&|$)/.exec(location.search)?.[1];
const destination=destinationId ? destinationCourses[destinationId] : null;
const woods=!destination && !serpentina && !basalt && !grandPrix && !helix;
const circuitName=destination?destination.name:helix?'Helix Downs':grandPrix?'Counterpoint':basalt?'Basalt Coast':serpentina?'Serpentine':'Whispering Woods';
const W=destination?destination.worldWidth:helix?4340:grandPrix?Math.ceil(gpX(449)+340):basalt?6000:serpentina?5640:3100, H=destination?destination.worldHeight:helix?3090:grandPrix?Math.ceil(gpY(216)+400):basalt?3672:serpentina?3680:3050;
const canyonScale=6.4;
// The vertices and tangent radii of the approved Serpentina drawing (option 03).
const serpentBends=[
  [101,453,29],[733,453,31],[797,397,27],[791,105,24],[748,54,24],[656,54,25],
  [608,96,22],[641,296,23],[614,359,20],[544,366,20],[500,325,21],[484,147,20],
  [450,108,20],[402,108,18],[369,150,20],[388,290,20],[357,340,18],[293,339,20],
  [263,302,19],[263,141,21],[221,82,23],[157,82,23],[118,128,22],[132,215,24],
  [80,256,21],[54,312,24],[54,394,24]
].map(([x,y,r])=>[140+x*canyonScale,290+y*canyonScale,r*canyonScale]);
const TRACK = destination ? makeCircuit(destination.width,tangentBends(destination.vertices)) : helix ? makeHelixCourse() : grandPrix ? makeGrandPrixCourse() : basalt ? makeCircuit(172.8,tangentBends(coastBends())) : serpentina ? makeCircuit(27*canyonScale,tangentBends(serpentBends)) : makeCircuit(180,tangentBends([
  [78,122,168],[117,122,156],[130,116,132],[124,103,145],
  [125,92,122],[139,87,139],[143,80,160],[135,68,150],
  [124,68,150],[111,69,166],[102,63,175],[100,48,132],
  [109,41,112],[125,38,102],[111,31,127],[101,29,142],
  [88,44,194],[84,60,172],[80,68,118],[79,80,129],
  [69,88,124],[69,99,124],[64,105,130],[53,105,139],
  [47,114,119],[50,120,126],[59,121,144],[69,119,114]
].map(([x,y,r])=>[mapX(x),mapY(y),r])));
const innerEdge = -TRACK.halfWidth, outerEdge = TRACK.halfWidth;
const firstBend = TRACK.arcs[0];
const startDistance = destination?destination.origin:(grandPrix||helix)?0:basalt?TRACK.straightDistance(21,coastX(464.8123982242),coastY(287)):Math.abs(firstBend.sweep)*firstBend.radius + (serpentina?(TRACK.arcs[1].ax-firstBend.bx)/2:mapX(97.5)-firstBend.bx);
const grid = TRACK.pointAt(startDistance);
const crossing=destination?.bridge?tramwayCrossing(TRACK,destination.bridge):basalt?coastBridge(TRACK,startDistance):null;
function drivingLane(car){
  if(crossing){
    const level=crossing.layer(car.progress);
    if(destination && level){
      const p=TRACK.pointAt(startDistance+car.progress);
      return (car.x-p.x)*p.ty-(car.y-p.y)*p.tx;
    }
    if(level && Math.abs(car.x-crossing.x)<320 && Math.abs(car.y-crossing.y)<320)
      return level===1?crossing.x-car.x:crossing.y-car.y;
  }
  return TRACK.offsetAt(car.x,car.y);
}
// Use half a road width of runoff beyond each edge. Where two legs meet
// or the inside radius is smaller, stop at the verge's geometric limit.
function makeCourseRunoff(track,origin){
  const gateCount=Math.ceil(track.length/36);
  const samplesPerGate=Math.max(8,Math.ceil(720/track.halfWidth));
  const count=gateCount*samplesPerGate;
  const spacing=track.length/count;
  const samples=Array.from({length:count},(_,i)=>{
    const p=track.pointAt(origin+i*spacing);
    if(crossing){p.level=crossing.layer(i*spacing);p.deckDistance=crossing.deckDistance(i*spacing);}
    return p;
  });
  const desired=2*track.halfWidth;
  const clearance=track.halfWidth/30;
  // A sample farther than this cannot narrow either verge, since the
  // bisector distance is at least half the distance between the two samples.
  const cellSize=2*(desired+clearance);
  const bins=new Map();
  const cellKey=(x,y)=>x+','+y;
  for(const point of samples){
    const key=cellKey(Math.floor(point.x/cellSize),Math.floor(point.y/cellSize));
    if(!bins.has(key)) bins.set(key,[]);
    bins.get(key).push(point);
  }
  const limits=samples.map(point=>{
    const onBridge=crossing && point.deckDistance<crossing.halfSpan;
    let right=onBridge?track.halfWidth+4:desired,left=right;
    const col=Math.floor(point.x/cellSize),row=Math.floor(point.y/cellSize);
    for(let j=row-1;j<=row+1;j++) for(let i=col-1;i<=col+1;i++){
      const nearby=bins.get(cellKey(i,j));
      if(!nearby) continue;
      for(const other of nearby){
        if(point.level && other.level===-point.level)continue;
        const dx=other.x-point.x,dy=other.y-point.y;
        const across=dx*point.ty-dy*point.tx;
        if(Math.abs(across)<1e-5) continue;
        const limit=(dx*dx+dy*dy)/(2*Math.abs(across))-clearance;
        if(across>0) left=Math.min(left,limit);
        else right=Math.min(right,limit);
      }
    }
    return [right,left];
  });

  const widths=[0,1].map(side=>{
    const width=limits.map(pair=>pair[side]);
    // Ease both shoulders of a narrow verge without moving the limit out
    // into a neighboring leg. Wrap the passes around the start line.
    for(const direction of [1,-1]){
      for(let k=1;k<2*count;k++){
        const i=direction===1?k%count:(2*count-1-k)%count;
        const adjacent=(i-direction+count)%count;
        width[i]=Math.min(width[i],width[adjacent]+spacing*1.1);
      }
    }
    const radius=Math.max(1,Math.round(track.halfWidth*.4/spacing));
    return width.map((max,i)=>{
      let sum=0;
      for(let j=-radius;j<=radius;j++) sum+=width[(i+j+count)%count];
      return Math.min(max,sum/(2*radius+1));
    });
  });
  const paths=widths.map((width,side)=>{
    const sign=side===0?-1:1;
    return samples.map((p,i)=>[p.x+p.ty*sign*width[i],p.y-p.tx*sign*width[i]]);
  });

  // A timing line spans both runoffs. Its ends include a small margin for
  // collisions at the edge; tyre position never decides whether it counts.
  const tolerance=track.halfWidth/15;
  const gates=Array.from({length:gateCount},(_,i)=>{
    const sample=i*samplesPerGate;
    return {point:samples[sample],min:-widths[0][sample]-tolerance,max:widths[1][sample]+tolerance};
  });
  return {gates,barriers:makeTrackBarriers(paths,true, crossing?i=>samples[i].level:null)};
}

const {gates:timingGates,barriers:runoffBarriers}=makeCourseRunoff(TRACK,startDistance);

// The ranges follow the two marked inside kerbs, measured from the start.
// Take the finish at the same offset as the approach so the wall hugs the
// apex and stays on the asphalt boundary even where the radius is small.
function canyonWalls(){
  const ranges=[];
  let progress=-startDistance;
  TRACK.arcs.forEach((arc,i)=>{
    const end=progress+Math.abs(arc.sweep)*arc.radius;
    if([8,13,16].includes(i)){
      ranges.push([progress-18,end+18,-Math.sign(arc.sweep),12]);
    }
    const next=TRACK.arcs[(i+1)%TRACK.arcs.length];
    progress=end+Math.hypot(next.ax-arc.bx,next.ay-arc.by);
  });
  return ranges;
}
const curveWalls=(destination || grandPrix || basalt || helix)?[]:serpentina?canyonWalls():[[3170,4015],[5795,6640]];
const trackWallWidth=10;
const trackBarriers=makeTrackBarriers(curveWalls.map(([from,to,side=1,setback=0])=>{
  const steps=Math.ceil((to-from)/5);
  const points=[];
  for(let i=0;i<=steps;i++){
    const p=TRACK.pointAt(startDistance+from+(to-from)*i/steps);
    const offset=side*(TRACK.halfWidth+setback);
    const point=[p.x+p.ty*offset,p.y-p.tx*offset];
    if(points.length>=2){
      const [ax,ay]=points.at(-2),[bx,by]=points.at(-1);
      const cross=(bx-ax)*(point[1]-by)-(by-ay)*(point[0]-bx);
      if(Math.abs(cross)<1e-6) points.pop();
    }
    points.push(point);
  }
  return points;
}));

function makeTrackBarriers(layout,closed=false,levelAt=null){
  const paths=layout.map(path=>path.map(([x,y])=>({x,y})));
  const cellSize=64;
  const cells=new Map();
  const cellKey=(x,y)=>x+','+y;
  paths.forEach(points=>{
    for(let index=0;index<points.length-(closed?0:1);index++){
      const a=points[index],b=points[(index+1)%points.length];
      const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
      const segment={a,b,dx,dy,nx:-dy/length,ny:dx/length,lengthSquared:length*length};
      if(levelAt)segment.level=levelAt(index);
      for(let x=Math.floor(Math.min(a.x,b.x)/cellSize);x<=Math.floor(Math.max(a.x,b.x)/cellSize);x++){
        for(let y=Math.floor(Math.min(a.y,b.y)/cellSize);y<=Math.floor(Math.max(a.y,b.y)/cellSize);y++){
          const key=cellKey(x,y);
          if(!cells.has(key)) cells.set(key,[]);
          cells.get(key).push(segment);
        }
      }
    }
  });

  function nearby(x1,y1,x2,y2,margin){
    const segments=new Set();
    for(let x=Math.floor((Math.min(x1,x2)-margin)/cellSize);x<=Math.floor((Math.max(x1,x2)+margin)/cellSize);x++){
      for(let y=Math.floor((Math.min(y1,y2)-margin)/cellSize);y<=Math.floor((Math.max(y1,y2)+margin)/cellSize);y++){
        const list=cells.get(cellKey(x,y));
        if(list) for(const segment of list) segments.add(segment);
      }
    }
    return segments;
  }
  return {paths,nearby};
}

function railOffset(segment,x,y){
  const {a,dx,dy,lengthSquared}=segment;
  const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/lengthSquared));
  return {x:x-a.x-t*dx,y:y-a.y-t*dy};
}
