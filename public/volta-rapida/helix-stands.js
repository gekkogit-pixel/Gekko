function helixSections(s){
  return s.kind==='finish'?{rows:4,cols:24}:{rows:3,cols:15};
}

const helixPodiumSteps=[{x:-36,h:20,place:2},{x:0,h:28,place:1},{x:36,h:15,place:3}];
function helixPodium(c,s){
  const base=4,front=14;
  helixBlock(c,s,0,0,s.width,s.depth,base,'#6e808a','#35434e','#46535d');
  function stepBox(x,width,depth,h){
    return [[x-width/2,-depth/2,h],[x+width/2,-depth/2,h],[x+width/2,depth/2,h],[x-width/2,depth/2,h]];
  }
  helixShadeObject(c,s.x,s.y,32,74,(m,cast)=>{
    const p=new Path2D();
    for(const {x,h} of helixPodiumSteps)helixCastPolygon(p,s,stepBox(x,36,2*front,base+h),cast);
    m.fill(p);
  });
  const cos=Math.cos(s.angle),sin=Math.sin(s.angle);
  // Draw from back to front in world space. Each number sits on the vertical
  // fascia, with its baseline following the same axis as the seats next door.
  for(const {x,h,place} of [...helixPodiumSteps].sort((a,b)=>(a.x-b.x)*sin)){
    helixBlock(c,s,x,0,36,front*2,h,place===1?'#e5d4a7':'#cbd6d8','#465762','#364854',base);
    const p=helixProject(s,x,front,base+h*.51);
    c.save();c.transform(cos,sin,0,1,p.x,p.y);
    c.font='bold '+Math.min(h*.93,18)+'px system-ui';c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#fcf5dd';c.fillText(String(place),0,0);c.restore();
  }
}
function helixTier(s,row,rows){
  return {y:-s.depth*.255+row*s.depth*.64/(rows-1),z:5+(rows-1-row)*4};
}
function helixDeck(c,s){
  const w=s.width,d=s.depth,{rows}=helixSections(s);
  c.save();c.lineJoin='round';c.lineCap='round';
  helixBlock(c,s,0,0,w,d,4,'#61687a','#344251','#88929a');
  // Bleachers rise towards the rear. Both end walls expose the tier profile.
  for(let row=0;row<rows;row++){
    const {y,z}=helixTier(s,row,rows),step=d*.64/(rows-1);
    helixBlock(c,s,0,y,w*.98,step-1,z,'#4d596a','#344456','#79828b');
    for(const [a,b] of [[-.47,-.183],[-.139,.139],[.183,.47]]){
      helixBlock(c,s,(a+b)*w/2,y-2,(b-a)*w,12,3,row%2?'#7e788d':'#696f86','#42445e','#9894a4',z);
      const rim=[helixProject(s,w*a,y+4,z+2),helixProject(s,w*b,y+4,z+2)];
      helixStroke(c,rim,'#b1a4b4',1.1);
    }
    for(const x of [-w*.161,w*.161]){
      for(const delta of [-.22,.20]){
        helixStroke(c,[helixProject(s,x-6.5,y+delta*step,z+.5),helixProject(s,x+6.5,y+delta*step,z+.5)],'#d2b58c',2);
      }
    }
  }
  const n=s.kind==='finish'?5:3;
  for(let i=0;i<=n;i++){
    const x=(i/n-.5)*w*.98;
    helixStroke(c,[helixProject(s,x,-d*.47),helixProject(s,x,-d*.47,34)],'#273747',4);
    helixStroke(c,[helixProject(s,x,-d*.47,15),helixProject(s,x,-d*.34,31)],'#a4b3b6',2);
  }
  // A standing-seam canopy with one restrained amber fascia, away from sightlines.
  for(let i=0;i<n;i++){
    const l=(i/n-.5)*w*.995,r=((i+1)/n-.5)*w*.995;
    const a=helixProject(s,l,-d*.54,39),b=helixProject(s,r,-d*.54,39),
      e=helixProject(s,l,-d*.411,30),f=helixProject(s,r,-d*.411,30);
    helixPolygon(c,[a,b,f,e],i%2?'#8291a1':'#91a1ac','#344959',1.65);
    for(let k=1;k<5;k++){
      const x=l+(r-l)*k/5;helixStroke(c,[helixProject(s,x,-d*.53,38),helixProject(s,x,-d*.412,30)],'#afbbc580',.95);
    }
    helixStroke(c,[e,f],'#ddbf8e',2.1);
  }
  for(let i=0;i<=9;i++){
    const x=w*(i/9-.5)*.97;
    helixStroke(c,[helixProject(s,x,d*.491,4),helixProject(s,x,d*.491,10)],'#80959b',1.65);
  }
  helixStroke(c,[helixProject(s,-w*.487,d*.491,10),helixProject(s,w*.487,d*.491,10)],'#bac5c1',1.5);
  c.restore();
}
