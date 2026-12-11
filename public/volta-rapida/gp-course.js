/* Survey coordinates of option 03 in the approved Grand Prix drawing, starting at the flag. */
const gpScale=9.5;
const gpCommands=[
  ["M",122,152],
  ["L",244,48],
  ["Q",260,35,280,34],
  ["L",397,23],
  ["C",427,20,451,39,449,61],
  ["C",447,81,430,91,409,88],
  ["L",369,82],
  ["C",351,79,341,86,340,99],
  ["C",339,111,348,118,357,124],
  ["C",369,134,367,147,352,151],
  ["C",338,155,325,142,311,140],
  ["C",294,137,285,147,281,163],
  ["C",278,176,268,184,251,186],
  ["L",69,212],
  ["C",44,215,24,203,24,183],
  ["C",24,168,29,154,35,143],
  ["C",45,126,44,116,39,102],
  ["C",34,87,39,73,53,65],
  ["C",67,55,86,60,94,73],
  ["C",106,94,90,126,74,151],
  ["L",65,167],
  ["C",56,185,69,197,86,183],
  ["L",122,152],
  ["Z"]
];
const gpX=x=>220+(x-24)*gpScale;
const gpY=y=>310+(y-20)*gpScale;

function makeGrandPrixCourse(){
  return makeSurveyedCourse(gpCommands,gpScale,gpX,gpY);
}

function makeSurveyedCourse(commands,scale,mapX,mapY){
  const nodes=[],segments=[],bins=new Map(),cell=256;
  let last;
  // De Casteljau evaluation keeps the specified corner radii and the exact
  // diagonal grid. Subdivide by length for accurate timing and contact queries.
  for(const [op,...v] of commands){
    if(op==='Z')continue;
    const control=[];
    for(let i=0;i<v.length;i+=2)control.push({x:mapX(v[i]),y:mapY(v[i+1])});
    if(op==='M'){last=control[0];continue;}
    const pts=[last,...control],tip=control.at(-1);
    let polygon=0;
    for(let i=1;i<pts.length;i++)polygon+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y);
    const steps=Math.ceil(polygon/9);
    for(let i=0;i<steps;i++){
      const t=i/steps;
      const mix=(a,b)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
      let level=pts;
      while(level.length>2)level=level.slice(1).map((b,j)=>mix(level[j],b));
      nodes.push(mix(level[0],level[1]));
    }
    last=tip;
  }
  // The hand-drawn cubic joins have small changes in tangent. Fair them
  // over a few drawing units before deriving the two offset safety limits.
  const raw=nodes.splice(0),dist=[0];
  for(let i=0;i<raw.length;i++){
    const a=raw[i],b=raw[(i+1)%raw.length];
    dist.push(dist[i]+Math.hypot(b.x-a.x,b.y-a.y));
  }
  const count=Math.ceil(dist.at(-1)/6),spacing=dist.at(-1)/count,uniform=[];
  for(let i=0,j=0;i<count;i++){
    const s=i*spacing;
    while(dist[j+1]<s)j++;
    const a=raw[j],b=raw[(j+1)%raw.length],t=(s-dist[j])/(dist[j+1]-dist[j]);
    uniform.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  }
  const sigma=4.5*scale/spacing,reach=Math.ceil(3*sigma);
  for(let i=0;i<count;i++){
    let x=0,y=0,total=0;
    for(let j=-reach;j<=reach;j++){
      const p=uniform[(i+j+count)%count],w=Math.exp(-.5*(j/sigma)**2);
      x+=p.x*w;y+=p.y*w;total+=w;
    }
    nodes.push({x:x/total,y:y/total});
  }
  const surface=new Path2D();
  for(let i=0;i<count;i++){
    const a=nodes[(i-1+count)%count],b=nodes[(i+1)%count],p=nodes[i];
    const norm=Math.hypot(b.x-a.x,b.y-a.y);
    p.tx=(b.x-a.x)/norm;p.ty=(b.y-a.y)/norm;
    if(i===0)surface.moveTo(p.x,p.y);else surface.lineTo(p.x,p.y);
  }
  surface.closePath();
  let length=0;
  for(let i=0;i<nodes.length;i++){
    const a=nodes[i],b=nodes[(i+1)%nodes.length];
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    const angle=Math.atan2(a.tx*b.ty-a.ty*b.tx,a.tx*b.tx+a.ty*b.ty);
    const edge={a,b,dx,dy,len,start:length,curvature:angle/len};
    segments.push(edge);length+=len;
    for(let col=Math.floor((Math.min(a.x,b.x)-cell)/cell);col<=Math.floor((Math.max(a.x,b.x)+cell)/cell);col++){
      for(let row=Math.floor((Math.min(a.y,b.y)-cell)/cell);row<=Math.floor((Math.max(a.y,b.y)+cell)/cell);row++){
        const key=col+','+row;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(edge);
      }
    }
  }
  function pointAt(distance){
    const s=((distance%length)+length)%length;
    let lo=0,hi=segments.length;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(segments[mid].start<=s)lo=mid;else hi=mid;}
    const {a,b,start,len,dx,dy,curvature}=segments[lo],t=(s-start)/len;
    // Position and tangent must describe the same curve: a chord position
    // paired with an interpolated tangent can pinch the inner runoff.
    const ax=a.tx*len,ay=a.ty*len,bx=b.tx*len,by=b.ty*len;
    const cx=3*dx-2*ax-bx,cy=3*dy-2*ay-by;
    const ex=ax+bx-2*dx,ey=ay+by-2*dy;
    const tx=ax+t*(2*cx+3*t*ex),ty=ay+t*(2*cy+3*t*ey),k=Math.hypot(tx,ty);
    return {x:a.x+t*(ax+t*(cx+t*ex)),y:a.y+t*(ay+t*(cy+t*ey)),tx:tx/k,ty:ty/k,curvature};
  }
  function offsetAt(x,y){
    let nearest=Infinity,sign=1;
    function search(edges){
      for(const {a,dx,dy,len} of edges){
        const ax=x-a.x,ay=y-a.y,t=Math.min(1,Math.max(0,(ax*dx+ay*dy)/(len*len)));
        const rx=ax-t*dx,ry=ay-t*dy,d2=rx*rx+ry*ry;
        if(d2<nearest){nearest=d2;sign=ax*dy-ay*dx>=0?1:-1;}
      }
    }
    search(bins.get(Math.floor(x/cell)+','+Math.floor(y/cell))??[]);
    if(nearest>cell*cell)search(segments);
    return sign*Math.sqrt(nearest);
  }
  return {length,path:surface,halfWidth:82,arcs:[],nodes,pointAt,offsetAt};
}

