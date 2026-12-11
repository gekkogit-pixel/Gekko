function gpArrangeOperations(){
  const list=[];
  function place(parentKind,asset,w,h,options){
    const parent=gpSites.find(s=>s.kind===parentKind);
    for(const [localX,localY,turn=0] of options){
      const {x,y}=gpLocal(parent,localX,localY),angle=parent.angle+turn;
      const facility={x,y,angle,width:w+10,depth:h+10};
      if(!gpRoomForAnnex(facility,parent))continue;
      const join=gpLocal(parent,Math.min(parent.width/2,Math.max(-parent.width/2,localX)),
        Math.min(parent.depth/2,Math.max(-parent.depth/2,localY)));
      let clear=true;
      for(let t=0;t<=1;t+=.125)if(Math.abs(TRACK.offsetAt(join.x+(x-join.x)*t,join.y+(y-join.y)*t))<TRACK.halfWidth+78)clear=false;
      if(clear){list.push({...facility,asset,w,h,join,parent});return;}
    }
  }
  function gpRoomForAnnex(f,parent){
    const half=Math.hypot(f.width,f.depth)/2+10;
    if(f.x<half||W-f.x<half||f.y<half||H-f.y<half)return false;
    for(const x of [-.5,0,.5])for(const y of [-.5,0,.5]){
      const p=gpLocal(f,x*f.width,y*f.depth);
      if(Math.abs(TRACK.offsetAt(p.x,p.y))<TRACK.halfWidth*2+5)return false;
    }
    return [...gpSites.filter(s=>s!==parent),...list].every(s=>Math.hypot(s.x-f.x,s.y-f.y)>half+Math.hypot(s.width,s.depth)*.5);
  }
  place('pits',0,33,141,[[-110,-180,Math.PI/2],[110,-175,Math.PI/2],[-250,-55],[245,0]]);
  place('pits',1,31,104,[[90,-175,Math.PI/2],[-247,-25],[249,0],[0,-231,Math.PI/2]]);
  place('tower',3,38,43,[[-140,10],[139,7],[0,-158],[-154,-36],[138,-48]]);
  place('broadcast',4,74,70,[[94,12],[-98,-3],[3,-100]]);
  place('finish',5,97,54,[[90,-137],[-150,-135],[-301,-30],[300,-28]]);
  place('terrace',2,57,61,[[-177,10],[176,5],[0,-120]]);
  return list;
}
const gpOperations=grandPrix?gpArrangeOperations():[];
function gpPavement(c){
  // A single paddock serves the pit building and its two transporters.
  const pit=gpLayout.facilities[0],roster=gpOperations.filter(s=>s.parent===pit);
  const corners=[pit,...roster].flatMap(s=>[-1,1].flatMap(i=>[-1,1].map(j=>gpLocal(s,i*(s.width/2+8),j*(s.depth/2+8)))));
  corners.sort((a,b)=>a.x-b.x||a.y-b.y);
  function hull(points){
    const chain=[];
    for(const p of points){
      while(chain.length>1){
        const a=chain.at(-2),b=chain.at(-1);
        if((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)>0)break;
        chain.pop();
      }
      chain.push(p);
    }
    chain.pop();return chain;
  }
  const apron=[...hull(corners),...hull(corners.slice().reverse())];
  c.save();c.beginPath();apron.forEach(({x,y},i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  c.lineWidth=6;c.lineJoin='round';c.strokeStyle='#bdc5b7';c.stroke();c.fillStyle='#84918e';c.fill();c.restore();
  // Keep team traffic and spectator entrances on separate aprons.
  for(const part of gpOperations){
    const pedestrian=part.asset===5||part.asset===2||part.asset===3;
    c.save();c.lineCap='round';
    for(const [color,width] of [[pedestrian?'#adb3a2':'#8c9998',pedestrian?24:40],[pedestrian?'#d7d0b8':'#717d7d',pedestrian?21:36]]){
      c.beginPath();c.moveTo(part.join.x,part.join.y);c.lineTo(part.x,part.y);c.lineWidth=width;c.strokeStyle=color;c.stroke();
    }
    c.translate(part.x,part.y);c.rotate(part.angle);
    const w=part.w,h=part.h;
    if(part.asset===4){
      gpBox(c,-27,-25,54,50,4,'#89958a','#718179');
      gpBox(c,-25,-23,50,46,3,'#c4c5af');
      for(const bx of [-21,21])gpBox(c,bx-1,16,2,4,1,'#e2bd79');
    }else gpBox(c,-w/2-8,-h/2-7,w+16,h+15,4,pedestrian?'#d7d0b8':'#7c8987');
    if(part.asset<2){
      c.strokeStyle='#e9dcb3';c.lineWidth=1.8;c.strokeRect(-w/2-4,-h/2-3,w+8,h+6);
    }
    c.restore();
  }
  c.save();c.translate(pit.x,pit.y);c.rotate(pit.angle);
  const w=pit.width,d=pit.depth,front=d*.5;
  gpBox(c,-w*.57,front-10,w*1.14,58,4,'#687778');
  c.strokeStyle='#ddd7b9';c.lineWidth=2;c.setLineDash([12,8]);c.beginPath();c.moveTo(-w*.55,front+26);c.lineTo(w*.55,front+26);c.stroke();c.setLineDash([]);
  c.fillStyle='#263f48';c.fillRect(-w*.52,front+45,w*1.04,4);
  c.fillStyle='#e5d9bd';c.fillRect(-w*.52,front+41,w*1.04,4);
  for(let i=0;i<6;i++){
    const x=(i-2.5)*w/6;
    c.fillStyle='#eadc9f';c.fillRect(x-15,front+2,30,2);
    c.fillStyle=i%2?'#217c80':'#dc704a';c.fillRect(x-15,front+4,30,4);
  }
  c.restore();
}
function gpSafetyRails(c){
  // These steel and tyre faces sit on the existing physical runoff boundary.
  const ranges=[[.06,.112,1],[.18,.262,1],[.328,.365,0],[.40,.462,1],[.55,.608,1],[.65,.709,0],[.769,.808,0],[.916,.951,1]];
  for(const [from,to,side] of ranges){
    const points=runoffBarriers.paths[side],start=Math.ceil(from*points.length),stop=Math.floor(to*points.length);
    const rail=new Path2D();rail.moveTo(points[start].x,points[start].y);
    for(let i=start+1;i<=stop;i++)rail.lineTo(points[i].x,points[i].y);
    c.save();c.translate(3.5,5);c.strokeStyle='rgba(36,55,53,.31)';c.lineWidth=7;c.stroke(rail);c.restore();
    for(const [color,width] of [['#3e5054',5.7],['#d7ddd5',3.3],['#71848a',1.2]]){
      c.strokeStyle=color;c.lineWidth=width;c.stroke(rail);
    }
    for(let i=start;i<stop;i+=8){const p=points[i];c.fillStyle='#526367';c.fillRect(p.x-1.6,p.y-1.6,3.2,3.2);}
  }
  // Distance panels are course furniture; labels are measured in world-scale metres.
  const metresPerUnit=205/3.6/574;
  for(const [apex,side] of [[.229,1],[.654,-1],[.929,1]]){
    for(const value of [50,25]){
      const s=TRACK.length*apex-value/metresPerUnit,p=TRACK.pointAt(s),a=Math.atan2(p.ty,p.tx);
      const off=TRACK.halfWidth+83;
      const x=p.x+p.ty*side*off,y=p.y-p.tx*side*off;
      if(Math.abs(TRACK.offsetAt(x,y))<TRACK.halfWidth+46)continue;
      c.save();c.translate(x,y);c.rotate(Math.cos(a)<0?a+Math.PI:a);
      gpBox(c,-12+3,-6+4,24,13,2,'#556954');gpBox(c,-12,-6,24,13,2,'#f2efdd','#445555');
      c.font='bold 10px Arial';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#263f47';c.fillText(String(value),0,1);
      c.restore();
    }
  }
}

