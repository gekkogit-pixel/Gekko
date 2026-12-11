// Centreline from route proposal 03. Distances in the drawing are scaled uniformly.
const basaltScale=5.70374617126;
const coastX=u=>140+u*basaltScale,coastY=v=>215+v*basaltScale;
const coastVertices=[
  [583,485],[583,124],[536,67],[435,48],[393,88],[405,152],[365,188],[313,155],
  [281,72],[191,48],[102,79],[48,145],[60,220],[149,225],[199,190],[245,208],
  [228,257],[151,282],[128,330],[164,367],[239,362],[314,287],[774,287],
  [839,219],[803,164],[712,152],[682,106],[718,52],[839,63],[935,139],
  [953,242],[921,324],[841,378],[804,461],[712,529],[639,537]
];
function coastBends(){
  return coastVertices.map(([x,y],i,points)=>{
    const [ax,ay]=points[(i+points.length-1)%points.length],[bx,by]=points[(i+1)%points.length];
    const incoming=Math.atan2(y-ay,x-ax),outgoing=Math.atan2(by-y,bx-x);
    const tan=Math.abs(Math.tan((outgoing-incoming)/2));
    const shorter=Math.min(Math.hypot(x-ax,y-ay),Math.hypot(bx-x,by-y));
    const trim=Math.min(.49*shorter,Math.max(.44*shorter,22*tan));
    return [coastX(x),coastY(y),basaltScale*trim/tan];
  });
}
function coastBridge(track,origin){
  const x=coastX(583),y=coastY(287);
  const fromStart=i=>(track.straightDistance(i,x,y)-origin+track.length)%track.length;
  const deck=fromStart(0),under=fromStart(21);
  const distance=(s,at)=>Math.abs(((((s-at+track.length/2)%track.length)+track.length)%track.length)-track.length/2);
  return {x,y,deck,under,halfSpan:track.halfWidth*2+32,halfWidth:track.halfWidth+6,
    layer(s){return distance(s,deck)<580?1:distance(s,under)<580?-1:0;},
    deckDistance(s){return distance(s,deck);}
  };
}
// Both the paint and the physical shoreline use these exact polylines.
let coastGeography;
function coastGeology(){
  if(coastGeography)return coastGeography;
  const samples=Array.from({length:Math.ceil(TRACK.length/14)},(_,i)=>TRACK.pointAt(i*14));
  const north=[],south=[];
  for(let x=0;x<=W;x+=12){
    const swell=18*Math.sin(x/161)+9*Math.sin(x/83)+4*Math.cos(x/37);
    let min=H,max=0;
    for(const p of samples){
      const r=222+28*Math.sin(p.x/420)+11*Math.cos(p.y/150),dx=x-p.x;
      if(Math.abs(dx)>r)continue;
      const dy=Math.sqrt(r*r-dx*dx);min=Math.min(min,p.y-dy);max=Math.max(max,p.y+dy);
    }
    north.push([x,min===H?null:min-swell]);south.push([x,max===0?null:max+swell]);
  }
  // The starting straight sits on a headland with a light and a boathouse.
  // Extend the cap around them before rounding the bay mouths.
  for(const [i,p] of south.entries()){
    if(p[1]===null)continue;
    const dx=(p[0]-grid.x+100)/720;
    if(Math.abs(dx)<1)p[1]=Math.max(p[1],grid.y+240+300*(1-dx*dx)**2);
  }
  for(const bank of [north,south]){
    const first=bank.findIndex(p=>p[1]!==null),last=bank.findLastIndex(p=>p[1]!==null);
    for(let i=0;i<first;i++)bank[i][1]=bank[first][1]+(i-first)*(bank===north?-.5:.35);
    for(let i=last+1;i<bank.length;i++)bank[i][1]=bank[last][1]+(i-last)*(bank===north?-.44:.4);
    // At the end of a peninsula a vertical slice can jump to an entirely
    // different branch. Bound its slope from both directions, then round
    // the headland, always leaving clearance for the racing surface.
    const sign=bank===south?1:-1,heights=bank.map(p=>p[1]*sign);
    for(let i=1;i<heights.length;i++)heights[i]=Math.max(heights[i],heights[i-1]-16);
    for(let i=heights.length-2;i>=0;i--)heights[i]=Math.max(heights[i],heights[i+1]-16);
    for(let i=0;i<bank.length;i++){
      let total=0,weight=0;
      for(let k=-8;k<=8;k++){
        const w=9-Math.abs(k);weight+=w;total+=w*heights[Math.max(0,Math.min(i+k,heights.length-1))];
      }
      bank[i][1]=sign*(total/weight+9+4*Math.sin(i/8));
    }
  }
  coastGeography={north,south};return coastGeography;
}
function coastIsWater(x,y){
  const {north,south}=coastGeology(),i=Math.max(0,Math.min(north.length-2,Math.floor(x/12))),t=Math.min(1,Math.max(0,(x-north[i][0])/12));
  return y<north[i][1]*(1-t)+north[i+1][1]*t || y>south[i][1]*(1-t)+south[i+1][1]*t;
}
