// A low-resolution clearance map keeps the continuous woodland out of aprons,
// maintenance paths, sightlines, and the entire accessible runoff.
function helixWoodland(walks,yards,sites,lamps,specimens){
  const step=8,cols=Math.ceil(W/step),rows=Math.ceil(H/step),canvas=document.createElement('canvas');
  canvas.width=cols;canvas.height=rows;const c=canvas.getContext('2d',{willReadFrequently:true});
  c.scale(1/step,1/step);c.lineJoin='round';c.lineCap='round';
  c.lineWidth=2*(TRACK.halfWidth*2+42);c.stroke(TRACK.path);
  for(const path of walks.paths){
    if(!path.length)continue;
    c.beginPath();c.moveTo(path[0].x,path[0].y);
    for(const p of path.slice(1))c.lineTo(p.x,p.y);c.lineWidth=29;c.stroke();
  }
  for(const s of [...sites,...yards]){
    const isYard=s.items!==undefined,w=isYard?111:s.width*.57+15,d=isYard?61:s.depth*.5+26;
    const sight=['finish','terrace','pitHall'].includes(s.kind);
    const front=sight?Math.hypot(s.x-s.gate.x,s.y-s.gate.y)-TRACK.halfWidth+9:d;
    c.save();c.translate(s.x,s.y);c.rotate(s.angle);c.fillRect(-w,-d,w*2,front+d);c.restore();
    // The screen-north projection of a high roof also needs a clear outline.
    if(!isYard){const tall=s.kind==='timing'?87:s.kind==='helix'?70:40;
      c.save();c.translate(s.x,s.y-tall*.62);c.rotate(s.angle);c.fillRect(-w,-d,2*w,2*d);c.restore();}
  }
  for(const p of specimens){
    const box=helixSheets.botany[p.name],h=p.w*box[3]/box[2],foot=helixPlantFeet[p.name]??.5;
    c.beginPath();c.ellipse(p.x+(.5-foot)*p.w,p.y-h*.48,p.w*.37,h*.35,0,0,2*Math.PI);c.fill();
  }
  for(const l of lamps){
    c.beginPath();c.moveTo(l.x,l.y);c.lineTo(l.head.x,l.head.y);c.lineWidth=34;c.stroke();
  }
  const bits=c.getImageData(0,0,cols,rows).data,dist=new Float32Array(cols*rows);
  for(let i=0;i<dist.length;i++)dist[i]=bits[i*4+3]>0?0:15000;
  const diag=step*Math.SQRT2;
  for(let i=0;i<dist.length;i++){
    const x=i%cols;let d=dist[i];
    if(x)d=Math.min(d,dist[i-1]+step);if(i>=cols){
      d=Math.min(d,dist[i-cols]+step);
      if(x)d=Math.min(d,dist[i-cols-1]+diag);if(x+1<cols)d=Math.min(d,dist[i-cols+1]+diag);
    }dist[i]=d;
  }
  for(let i=dist.length-1;i>=0;i--){
    const x=i%cols;let d=dist[i];
    if(x+1<cols)d=Math.min(d,dist[i+1]+step);if(i<dist.length-cols){
      d=Math.min(d,dist[i+cols]+step);
      if(x)d=Math.min(d,dist[i+cols-1]+diag);if(x+1<cols)d=Math.min(d,dist[i+cols+1]+diag);
    }dist[i]=d;
  }
  const clearance=(x,y)=>dist[Math.min(rows-1,Math.max(0,Math.floor(y/step)))*cols+Math.min(cols-1,Math.max(0,Math.floor(x/step)))];
  const rand=helixRandom(301833),trees=[],bins=new Map();
  const names=['woodOak','woodCedar','woodDune','woodHornbeam','woodSpruce','woodLime'];
  for(let row=-2;row<H/53+3;row++)for(let col=-2;col<W/73+3;col++){
    const x=col*73+(row&1)*36+(rand()-.5)*28,mid=row*53+(rand()-.5)*20;
    const w=117+32*rand(),pocket=Math.sin(x*.0047+mid*.0029)+.55*Math.cos(mid*.0074);
    const hue=rand(),name=hue<(pocket>.6?.20:.045)?(rand()>.45?'woodCopper':'woodMaple'):names[Math.floor(rand()*names.length)];
    const rect=helixSheets.botany[name],h=w*rect[3]/rect[2],r=Math.hypot(w,h)*.49;
    const d=clearance(x,mid),scallop=10+9*Math.sin(.014*x+.009*mid)+7*Math.cos(.011*mid-.018*x);
    if(d<r+scallop)continue;
    const tree={x,y:mid+h*.5,name,w,mirror:rand()<.5,rise:.43,botanical:true,interior:d>r+scallop+110};
    trees.push(tree);const key=Math.floor(x/150)+','+Math.floor(mid/150);
    if(!bins.has(key))bins.set(key,[]);bins.get(key).push({x,y:mid,w,h});
  }
  function occupied(x,y,w,h){
    const cy=y-h*.5,gx=Math.floor(x/150),gy=Math.floor(cy/150);
    for(let j=gy-1;j<=gy+1;j++)for(let i=gx-1;i<=gx+1;i++){
      const group=bins.get(i+','+j);if(!group)continue;
      if(group.some(t=>Math.abs(t.x-x)<(t.w+w)*.44&&Math.abs(t.y-cy)<(t.h+h)*.44))return true;
    }
    return false;
  }
  // Only the small interstices behind overlapping crowns get forest floor.
  const floor=c.createImageData(cols,rows);
  for(let i=0;i<dist.length;i++){
    const t=Math.max(0,Math.min(1,(dist[i]-85)/57));
    floor.data[4*i]=23;floor.data[4*i+1]=44;floor.data[4*i+2]=44;
    floor.data[4*i+3]=Math.round(232*t*t*(3-2*t));
  }
  c.putImageData(floor,0,0);
  return {trees,occupied,clearance,paintFloor(ctx){ctx.drawImage(canvas,0,0,cols*step,rows*step);}};
}
