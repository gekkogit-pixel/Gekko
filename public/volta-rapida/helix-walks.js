// Route the venue's pedestrian and service access around the real runoff
// and building footprints. Mark the walked cells before placing vegetation.
function helixPlanWalks(yards){
  const step=40,cols=Math.ceil(W/step),rows=Math.ceil(H/step),size=cols*rows;
  const blocked=new Uint8Array(size),joined=new Uint8Array(size),walked=new Set(),paths=[];
  const centre=id=>({x:(id%cols+.5)*step,y:(Math.floor(id/cols)+.5)*step});
  const idAt=p=>Math.floor(p.y/step)*cols+Math.floor(p.x/step);
  const main=helixLayout.stands.filter(s=>s.kind!=='partner');
  const venues=[...main.map(s=>({...s,hw:s.width*.55,hd:s.depth*.5+12})),
    ...yards.map(y=>({...y,hw:101,hd:53}))];
  for(let i=0;i<size;i++){
    const p=centre(i);
    blocked[i]=Math.abs(TRACK.offsetAt(p.x,p.y))<TRACK.halfWidth*2+31 || venues.some(s=>{
      const a=helixInSite(s,p.x,p.y);return Math.abs(a.x)<s.hw+5 && Math.abs(a.y)<s.hd+5;
    });
  }
  const edges=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]];
  function inBounds(col,row){return col>=0&&row>=0&&col<cols&&row<rows;}
  function insidePath(x,y,r){
    const cx=Math.floor(x/step),cy=Math.floor(y/step),n=Math.ceil((r+16)/step);
    for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){
      if(!inBounds(cx+i,cy+j))continue;
      const id=(cy+j)*cols+cx+i;
      if(walked.has(id)){
        const p=centre(id);if(Math.hypot(p.x-x,p.y-y)<r+35)return true;
      }
    }
    return false;
  }
  // Seed two actual gates at the northern and southern property boundaries.
  for(const id of [Math.round(cols*.47),(rows-1)*cols+Math.round(cols*.66)])if(!blocked[id])joined[id]=1;
  for(const s of venues){
    if(s.kind==='podium')continue; // Access is through the adjoining finish concourse.
    let best=null;
    const seen=new Int32Array(size);seen.fill(-2);
    const queue=new Int32Array(size);let n=0;
    for(const [dx,dy] of [[0,-1],[-1,0],[1,0],[0,1]]){
      const port=gpLocal(s,dx*s.hw,dy*s.hd);
      for(const gap of [32,52]){
        const p=gpLocal(s,dx*(s.hw+gap),dy*(s.hd+gap));
        const col=Math.floor(p.x/step),row=Math.floor(p.y/step),id=idAt(p);
        if(!inBounds(col,row)||blocked[id]||seen[id]!==-2)continue;
        seen[id]=-1;queue[n++]=id;
        if(!best)best={id,port};
      }
    }
    if(!best)continue;
    let end=-1;
    for(let i=0;i<n;i++){
      const id=queue[i],col=id%cols,row=Math.floor(id/cols);
      if(joined[id]){end=id;break;}
      for(const [dx,dy] of edges){
        if(!inBounds(col+dx,row+dy))continue;
        const next=id+dx+dy*cols;
        if(seen[next]!==-2||blocked[next]||(dx&&dy&&(blocked[id+dx]||blocked[id+dy*cols])))continue;
        seen[next]=id;queue[n++]=next;
      }
    }
    if(end===-1)end=best.id; // Independent first entrance inside the circuit.
    const steps=[];
    for(let id=end;id!==-1;id=seen[id]){
      joined[id]=1;walked.add(id);steps.push(centre(id));
    }
    const start=steps.at(-1),local=helixInSite(s,start.x,start.y);
    const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
    steps.push(gpLocal(s,clamp(local.x,-s.hw,s.hw),clamp(local.y,-s.hd,s.hd)));
    paths.push(steps);
  }
  return {paths,insidePath};
}
function paintHelixWalks(c,paths){
  const path=new Path2D();
  for(const p of paths){
    path.moveTo(p[0].x,p[0].y);
    for(let i=1;i<p.length-1;i++)path.quadraticCurveTo(p[i].x,p[i].y,(p[i].x+p[i+1].x)/2,(p[i].y+p[i+1].y)/2);
    path.lineTo(p.at(-1).x,p.at(-1).y);
  }
  c.save();c.lineJoin='round';c.lineCap='round';
  for(const [w,col] of [[18,'#1d3038'],[15,'#586366'],[12.5,'#3b4b52']]){
    c.lineWidth=w;c.strokeStyle=col;c.stroke(path);
  }
  for(const p of paths)for(let i=4;i<p.length-2;i+=6){
    const a=p[i],b=p[i+1],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;
    helixLampBollard(c,a.x+dy*10/d,a.y-dx*10/d);
  }
  c.restore();
}
