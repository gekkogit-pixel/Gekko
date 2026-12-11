// The waterline, the visible cliff face and its grassy crown share the same
// vertices as the physics banks. Surf travels along and across these contours.
let basaltShelves;
function coastShelves(){
  if(basaltShelves)return basaltShelves;
  const {north,south}=coastGeology();
  basaltShelves=[north,south].map((bank,side)=>{
    const sign=side?-1:1;
    const crown=bank.map(([x,y])=>[x,y+sign*(25+9*Math.sin(x/99))]);
    let distance=0;
    const knots=bank.map(([x,y],i)=>{
      const before=bank[Math.max(0,i-1)],after=bank[Math.min(bank.length-1,i+1)];
      if(i)distance+=Math.hypot(x-before[0],y-before[1]);
      const dx=after[0]-before[0],dy=after[1]-before[1],length=Math.hypot(dx,dy);
      return {x,y,s:distance,nx:sign*dy/length,ny:-sign*dx/length};
    });
    return {bank,crown,sign,knots};
  });
  return basaltShelves;
}
function coastPlacementRange(p,x){
  const [north,south]=coastShelves();
  const left=Math.max(0,x-p.w/2-5),right=Math.min(W,x+p.w/2+5);
  const i0=Math.max(0,Math.floor(left/12)),i1=Math.min(north.bank.length-1,Math.ceil(right/12));
  let top=-Infinity,bottom=Infinity,seaNorth=Infinity,seaSouth=-Infinity;
  for(let i=i0;i<=i1;i++){
    top=Math.max(top,north.crown[i][1]);bottom=Math.min(bottom,south.crown[i][1]);
    seaNorth=Math.min(seaNorth,north.bank[i][1]);seaSouth=Math.max(seaSouth,south.bank[i][1]);
  }
  const clearance=11;
  if(!p.marine)return [top+clearance+p.h,bottom-clearance];
  const origin=Math.max(0,Math.min(north.bank.length-1,Math.round(p.x/12)));
  return p.y<(north.bank[origin][1]+south.bank[origin][1])/2?
    [-Infinity,seaNorth-clearance]:[seaSouth+clearance+p.h,Infinity];
}
function shorePoint(knots,s){
  let lo=0,hi=knots.length-1;
  while(lo+1<hi){const mid=(lo+hi)>>1;if(knots[mid].s<=s)lo=mid;else hi=mid;}
  const a=knots[lo],b=knots[hi],t=Math.min(1,Math.max(0,(s-a.s)/(b.s-a.s)));
  const nx=a.nx+(b.nx-a.nx)*t,ny=a.ny+(b.ny-a.ny)*t,length=Math.hypot(nx,ny);
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,nx:nx/length,ny:ny/length};
}
function paintCoastShoals(ctx,shelves){
  const random=coastRandom();
  // Transparent glazes blend open water into the shallows. Break up the
  // depth contours around headlands so they don't read as painted stripes.
  for(const {bank,knots} of shelves){
    const inner=bank.slice().reverse();
    for(let layer=32;layer>0;layer--){
      const portion=layer/32;
      const outer=knots.map(k=>{
        const depth=portion*(130+21*Math.sin(k.s/175)+13*Math.sin(k.s/82+.8));
        return [k.x+k.nx*depth,k.y+k.ny*depth];
      });
      coastPath(ctx,[...outer,...inner],true);ctx.fillStyle='rgba(127,191,174,.041)';ctx.fill();
    }
    for(let s=20;s<knots.at(-1).s;s+=12+random()*38){
      const p=shorePoint(knots,s),d=20+random()**1.35*76;
      const x=p.x+p.nx*d,y=p.y+p.ny*d;
      ctx.fillStyle=random()>.46?'rgba(55,109,109,.14)':'rgba(191,208,170,.105)';
      const radius=4+random()**2*17;
      coastPath(ctx,[[x-radius,y],[x-radius*.4,y-radius*.29],[x+radius*.32,y-radius*.41],
        [x+radius,y-radius*.17],[x+radius*.53,y+radius*.12],[x-radius*.49,y+radius*.23]],true);ctx.fill();
    }
  }
}
function surfEase(a,b,value){
  const t=Math.max(0,Math.min(1,(value-a)/(b-a)));return t*t*(3-2*t);
}
function planBreakers(shelf,random){
  const packets=[],{knots}=shelf;
  for(let s=-40;s<knots.at(-1).s+70;){
    const span=132+random()*116,spacing=span*(.66+.22*random());
    const nodes=[],seed=random()*Math.PI*2;
    const count=40;
    for(let i=0;i<=count;i++){
      const u=i/count*2-1,k=shorePoint(knots,s+u*span*.5);
      // Overlapping crests arrive obliquely, so adjoining sections break
      // in succession. Each tapered end fades into the next stretch of coast.
      const edge=Math.sin(Math.PI*i/count);
      nodes.push({...k,u,edge,roll:.05*u+.028*Math.sin(u*4+seed)+.014*Math.sin(10*u+seed),
        scallop:.5+.5*Math.sin(18*u+seed+.9*Math.sin(u*6-seed))});
    }
    const flecks=[];
    for(let i=0;i<18;i++)flecks.push({node:2+Math.floor(random()*(count-3)),delay:random()*.22,
      length:1.3+random()*5.4,drift:random(),side:random()*2-1});
    packets.push({nodes,flecks,seed,period:7.3+random()*2.1,offset:random(),
      fetch:66+random()*58,x0:Math.min(...nodes.map(k=>k.x))-145,x1:Math.max(...nodes.map(k=>k.x))+145,
      y0:Math.min(...nodes.map(k=>k.y))-145,y1:Math.max(...nodes.map(k=>k.y))+145});
    s+=spacing;
  }
  return packets;
}
// Each pass fills a connected strip between two offsets on the wave profile.
// Foamy islands use subranges; they share the motion of the body beneath them.
function waveBand(ctx,nodes,start,end,near,far,color){
  if(end<=start)return;
  ctx.beginPath();
  for(let i=start;i<=end;i++){
    const p=nodes[i],d=p.depth+p[near],x=p.x+p.nx*d,y=p.y+p.ny*d;
    if(i===start)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }
  for(let i=end;i>=start;i--){
    const p=nodes[i],d=p.depth+p[far];ctx.lineTo(p.x+p.nx*d,p.y+p.ny*d);
  }
  ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
function rollBreaker(ctx,packet,phase,small){
  const {nodes,flecks,seed}=packet,n=nodes.length-1;
  const visibility=surfEase(0,.19,phase)*(1-surfEase(.78,1,phase));
  if(visibility<.008)return;
  const breaking=surfEase(.38,.68,phase),draining=surfEase(.66,1,phase);
  const height=small?.72:1;
  for(const p of nodes){
    const t=Math.max(0,Math.min(1,phase+p.roll)),impact=surfEase(.17,.71,t);
    const backwash=surfEase(.70,1,t),lobe=Math.sin(p.u*8+seed+phase*4);
    p.depth=2+(packet.fetch*(small?.64:1))*(1-impact)+backwash*(10+10*p.scallop)+
      (1-impact)*(7*p.u*p.u+3*lobe)+impact*(1-p.scallop)*2;
    const lip=p.edge*height*(2+breaking*(3.7+3*p.scallop));
    p.front=0;
    p.trough=-p.edge*(4+2*impact);
    p.crest=lip*(.73+.2*lobe);
    p.back=lip+p.edge*(8+6*breaking+8*backwash);
    p.wash=lip+p.edge*(15+breaking*11+backwash*12);
    p.lace=lip+p.edge*(2+4*p.scallop+2*backwash);
    p.highlight=lip+p.edge*(1.1+1.5*p.scallop);
  }
  const opacity=ctx.globalAlpha;
  ctx.globalAlpha=opacity*visibility*height;
  waveBand(ctx,nodes,0,n,'trough','crest','rgba(33,91,100,.18)');
  waveBand(ctx,nodes,0,n,'front','wash','rgba(128,201,189,.17)');
  waveBand(ctx,nodes,0,n,'front','back','rgba(154,219,201,.24)');
  waveBand(ctx,nodes,0,n,'front','crest','rgba(186,230,213,'+(.27+breaking*.36)+')');
  // The rush of foam fractures into short scalloped plates and pockets on
  // the retreat. The irregular gaps come from the envelope of this wave.
  let start=-1;
  for(let i=1;i<=n;i++){
    const p=nodes[i];
    const continuous=i<n && p.edge>.12 && (p.scallop+.38*p.edge)>(.57-.42*breaking+.60*draining);
    if(continuous && start<0)start=i-1;
    if(!continuous && start>=0){
      waveBand(ctx,nodes,start,i,'front','lace','rgba(224,241,220,'+(.19+.55*breaking)+')');
      waveBand(ctx,nodes,start,i,'crest','highlight','rgba(244,248,227,'+(.24+.55*breaking)+')');
      start=-1;
    }
  }
  for(const f of flecks){
    const p=nodes[f.node],life=(phase-.47-f.delay)/.4;
    if(life<=0||life>=1)continue;
    const drift=life*(7+17*f.drift),along=f.side*life*4,depth=p.depth+p.crest+drift;
    const x=p.x+p.nx*depth-p.ny*along,y=p.y+p.ny*depth+p.nx*along;
    const pulse=Math.sin(life*Math.PI);
    ctx.fillStyle='rgba(232,245,224,'+(.75*p.edge*pulse)+')';
    ctx.beginPath();ctx.ellipse(x,y,.6+f.length*pulse,.45+1.15*pulse,Math.atan2(-p.nx,p.ny),0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=opacity;
}
function wetCoastStone(index){
  const sprite=coastalSprite(index);
  if(sprite.wet)return sprite.wet;
  const {im}=sprite,w=im.width,h=im.height;
  const tile=document.createElement('canvas');tile.width=w;tile.height=h;
  const c=tile.getContext('2d'),original=im.getContext('2d').getImageData(0,0,w,h);
  const result=c.createImageData(w,h),src=original.data,dst=result.data;
  const alpha=(x,y)=>x<0||y<0||x>=w||y>=h?0:src[4*(y*w+x)+3]/255;
  const reflected=[125,157,146],water=[79,145,144],foam=[196,231,206];
  for(let x=0;x<w;x++){
    const worldLine=.69+.042*Math.sin(x/w*8)+.025*Math.cos(x/w*15);
    for(let y=0;y<h;){
      while(y<h&&!alpha(x,y))y++;
      const top=y;
      while(y<h&&alpha(x,y))y++;
      const bottom=y;
      for(let v=top;v<bottom;v++){
        const i=4*(v*w+x),local=(v-top+.5)/Math.max(1,bottom-top);
        const sub=Math.max(surfEase(worldLine-.025,worldLine+.055,v/h),
          .74*surfEase(.66,.94,local));
        // Replace the hard ink on the lit rim with a little reflected sky.
        // The exposed, shaded facets keep the illustration's own linework.
        const litRim=Math.max(0,alpha(x+3,v+3)-alpha(x-3,v-3))*(1-sub);
        const shadeRim=Math.max(0,alpha(x-2,v-2)-alpha(x+2,v+2))*(1-sub);
        const glint=.32*(1-surfEase(.002,.014,Math.abs(v/h-worldLine)))*alpha(x,v);
        for(let k=0;k<3;k++){
          const dry=src[i+k]+(reflected[k]-src[i+k])*(.49*litRim+.045)-4*shadeRim;
          const wet=dry+(water[k]-dry)*(.53*sub);
          dst[i+k]=wet+(foam[k]-wet)*glint;
        }
        dst[i+3]=src[i+3]*(1-.51*sub);
      }
    }
  }
  c.putImageData(result,0,0);
  sprite.wet={tile,contact:coastPebbleShadow(src,w,h,w,h,.15)};return sprite.wet;
}
function makeReefStamp(p){
  const {tile,contact}=wetCoastStone(p.index),density=2,pad=Math.max(7,p.h*.22);
  const stamp=document.createElement('canvas');
  stamp.width=Math.ceil((p.w+2*pad)*density);stamp.height=Math.ceil((p.h+2*pad)*density);
  const c=stamp.getContext('2d');c.scale(density,density);c.translate(pad,pad);
  c.save();c.scale(p.w/tile.width,p.h/tile.height);c.fillStyle='rgba(24,78,85,.24)';
  c.fill(contact);c.restore();
  c.imageSmoothingQuality='high';c.drawImage(tile,0,0,p.w,p.h);
  return {x:p.x-p.w/2-pad,y:p.y-p.h-pad,w:stamp.width/density,h:stamp.height/density,stamp};
}
const basaltSurf={
  packets:[],reefs:[],
  setReefs(props){this.reefs=props.map(makeReefStamp);},
  prepare(){
    const random=coastRandom();this.packets=coastShelves().map(s=>planBreakers(s,random));
  },
  paint(ctx,now,left,top,width,height,reduced){
    const right=left+width,bottom=top+height,time=reduced?3.4:now/1000;
    const first=Math.max(0,Math.floor(left/12)-1),last=Math.min(coastShelves()[0].bank.length-1,Math.ceil(right/12)+1);
    if(first>=last)return;
    for(const [side,shelf] of coastShelves().entries()){
      const {bank,sign}=shelf;
      let oceanVisible=false;
      for(let i=first;i<=last;i++)if(sign>0?bank[i][1]>=top:bank[i][1]<=bottom){oceanVisible=true;break;}
      if(!oceanVisible)continue;
      ctx.save();ctx.beginPath();
      const outside=sign>0?top-3:bottom+3;
      ctx.moveTo(bank[first][0],outside);
      for(let i=first;i<=last;i++)ctx.lineTo(...bank[i]);
      ctx.lineTo(bank[last][0],outside);ctx.closePath();ctx.clip();
      // Small drawn crescents pick up the wind offshore, on a wider, slower
      // rhythm than the whitewater at the cliff foot.
      for(let row=Math.floor(top/89)-1;row<=Math.ceil(bottom/89);row++){
        for(let col=Math.floor(left/144)-1;col<=Math.ceil(right/144);col++){
          const seed=Math.sin(row*91.7+col*58.13)*8732.1,frac=seed-Math.floor(seed);
          const angle=time*.65+seed,pulse=.5+.5*Math.sin(angle);
          const x=col*144+frac*91+10*Math.sin(angle*.91),y=row*89+37*Math.sin(seed)+3*Math.sin(angle);
          const k=bank[Math.min(bank.length-1,Math.max(0,Math.round(x/12)))];if((k[1]-y)*sign<65)continue;
          const span=8+24*frac+6*pulse;
          ctx.fillStyle='rgba(157,210,202,'+(.08+.17*pulse)+')';
          ctx.beginPath();ctx.moveTo(x-span,y+2);ctx.quadraticCurveTo(x+span*.15,y+2,x+span,y-3);
          ctx.quadraticCurveTo(x,y+7.2*pulse,x-span,y+2);ctx.fill();
        }
      }
      for(const packet of this.packets[side]){
        if(packet.x1<left || packet.x0>right || packet.y1<top || packet.y0>bottom)continue;
        const phase=time/packet.period+packet.offset;
        rollBreaker(ctx,packet,(phase+.46)%1,true);
        rollBreaker(ctx,packet,phase%1,false);
      }
      ctx.restore();
    }
    for(const reef of this.reefs)if(reef.x<right && reef.x+reef.w>left && reef.y<bottom && reef.y+reef.h>top)
      ctx.drawImage(reef.stamp,reef.x,reef.y,reef.w,reef.h);
  }
};
