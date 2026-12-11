// Each cell is a complete, weight-bearing pose. Feet share their floor marks across
// the entire sit/stand blend. A seated hip is farther back than a standing hip.
const civicCrowdFrames={phases:24,levels:10,width:32,height:54,anchor:41,zoom:2};
// Intermediate poses only last a fraction of a second. Two transitions share a sheet row.
const civicPoseRows=Array.from({length:civicCrowdFrames.levels},(_,level)=>{
  const {levels,phases}=civicCrowdFrames;
  return {start:level===0?0:phases+(level-1)*phases/2,count:level===0||level===levels-1?phases:phases/2};
});
const civicOutfits=[
  ['#fff1d5','#c9ad8b','#39445e','#485b6b','#e6ae85','sailor'],
  ['#397e78','#285458','#c8b78f','#304a5d','#a87453','polo'],
  ['#e9d6ad','#bda687','#247b79','#554b48','#bd885f','band'],
  ['#889eb8','#596f88','#efe2c5','#4a5157','#bb8d69','polo'],
  ['#eee0c2','#bcaa8b','#bd6446','#405572','#a97956','cuff'],
  ['#e0a142','#ae7138','#535e77','#615361','#d4ac89','scarf'],
  ['#f0d4ac','#ba9471','#8a705f','#546b74','#be8d64','cuff'],
  ['#40517d','#303d5e','#d55a44','#4a5352','#b67e58','band'],
  ['#a7ac78','#787e58','#f6dfb6','#675343','#a57553','sailor'],
  ['#358382','#295d62','#f1dcae','#465662','#b5825e','polo'],
  ['#e6aa42','#ac7338','#8e4e43','#535e69','#ba825e','cuff'],
  ['#d77d63','#a25448','#eee0bd','#445564','#ba8665','scarf']
];
const civicHeadCrops=[
  [.18,.00,.66,.55],[.23,.00,.55,.53],[.14,.00,.72,.56],[.14,.00,.73,.55],
  [.22,.00,.56,.56],[.15,.00,.69,.52],[.26,.00,.68,.55],[.18,.00,.72,.53],
  [.18,.00,.64,.53],[.22,.00,.57,.52],[.11,.00,.78,.56],[.19,.00,.66,.54]
];
const supporterPortraits={backs:new Image(),fronts:new Image()};
supporterPortraits.backs.src='./civic-fans.webp?v=1';
function civicPortrait(index,heading){
  const lateral=Math.abs(Math.sin(heading))>.5,front=Math.cos(heading)>.05;
  const artIndex=index-index%4+(lateral?2:0)+index%2;
  const [x,y,w,h]=front?parkFrontHeads[artIndex]:civicFrames.fans[artIndex];
  const [left,top,width,height]=front?[0,0,1,1]:civicHeadCrops[artIndex];
  const img=document.createElement('canvas');
  img.width=Math.ceil(width*w);img.height=Math.ceil(height*h);
  const c=img.getContext('2d');
  if(lateral&&Math.sin(heading)>0){c.translate(img.width,0);c.scale(-1,1);}
  if(!front){
    c.beginPath();c.moveTo(0,0);c.lineTo(img.width,0);c.lineTo(img.width,img.height*.79);
    c.quadraticCurveTo(img.width*.63,img.height*1.15,img.width*.36,img.height*.97);
    c.lineTo(0,img.height*.79);c.closePath();c.clip();
  }
  c.drawImage(front?supporterPortraits.fronts:supporterPortraits.backs,x+left*w,y+top*h,width*w,height*h,0,0,img.width,img.height);
  return img;
}
// Accent jerseys belong to each host venue. Other spectators keep their casual clothes.
const spectatorKits={
  woods:[['#759263','#4c6954','#f4dcab']],serpentina:[['#d69358','#9e6344','#f3d390'],['#617f86','#415e64','#ead1a5']],
  basalt:[['#71959c','#4f707b','#f2d497'],['#be7854','#8f5648','#efe2bc']],
  gp:[['#478797','#326074','#e9c265'],['#c87354','#965540','#f6dfb1']],
  helix:[['#8f98b7','#606c8b','#f2d285'],['#70a6a1','#467c7b','#ebd7b1']],
  tramway:[['#a96748','#804c39','#dfbd8f']],spaceport:[['#58869a','#3d6277','#ebe2c7']],
  velodrome:[]
};
function venueJerseys(){
  return spectatorKits[destinationId || (helix?'helix':grandPrix?'gp':basalt?'basalt':serpentina?'serpentina':'woods')];
}
function civicFanPose(c,index,face,heading,lift,phase){
  const uniform=civicOutfits[index];
  const [shirt,fold,trim]=(venueJerseys()[index%6]??uniform);
  const [,,,pants,skin,pattern]=uniform;
  const edge='#45433a',sole='#e4d5b4';
  const sideView=Math.abs(Math.sin(heading))>.5;
  const sway=Math.sin(phase),beat=(1-Math.cos(phase))*.5;
  const action=index%4,seat=1-lift;
  const forward=[-Math.sin(heading),Math.cos(heading)],right=[-forward[1],forward[0]];
  // Horizontal section through the body; screen vertical remains vertical for both terraces.
  const p=(u,v,z)=>[u*right[0]+v*forward[0],(u*right[1]+v*forward[1])*.68-z];
  const weight=sway*(.24+1.05*lift);
  const hipV=-2.6+6.15*lift,hipZ=6.45+5.65*lift+.54*lift*beat;
  const mid=p(weight,hipV+.75,hipZ+3.8),top=p(weight,hipV+.95+.65*sway+.82*seat,hipZ+8);
  const hip=p(0,hipV,hipZ);
  const shoulder=sideView?3.65:4.45;
  const line=(points,color,width)=>districtLine(c,points,color,width);
  const limb=(points,color,width)=>{
    line(points,edge,width+1.15);line(points,color,width);
  };
  const oval=(at,rx,ry,color)=>districtOval(c,...at,rx,ry,color);
  c.lineCap='round';c.lineJoin='round';
  function leg(s){
    const shoe=p(s*3.05,4.15+.95*s,0),ankle=p(s*3.05,3.55+.95*s,1.6);
    const knee=p(s*(2.95+.55*seat),3.75+seat*(3.7+.6*s),6.25+.32*lift);
    const thigh=p(s*2.1,hipV,hipZ+.2),shorts=index===2||index===7;
    oval([shoe[0]+.55,shoe[1]+.85],2.3,1,'#4c48354d');
    limb([knee,ankle],shorts?skin:pants,2.45);
    limb([thigh,knee],pants,3.2);
    line([[thigh[0]-.64,thigh[1]+.8],[knee[0]-.62,knee[1]+.04]],'#dfd0b84a',.67);
    const toe=p(s*3.05,6.60+.95*s,.15);
    limb([ankle,toe],'#5a564e',2.45);
    line([[shoe[0]-.7,shoe[1]+.76],[toe[0]+.35,toe[1]+.7]],sole,.75);
  }
  const far=right[1]>0?-1:1;
  function arm(s){
    const shoulderPt=[top[0]+s*shoulder*(right[0]>=0?1:-1)*(sideView?.79:1),top[1]+s*right[1]*1.2+.5];
    const energetic=action!==1||s===(index%2?1:-1),reach=lift*(energetic?1:.32);
    const elbow=p(s*(4.6+reach*(action===2?2:1.4)),hipV+2.4+2.15*seat,hipZ+3.7+reach*(4.8+1.4*beat));
    let hand;
    if(action===0 || action===3){
      hand=p(s*(3.0+reach*(1.4-3.8*beat)),hipV+5+1.9*seat,hipZ+2.0+reach*((action===3?7.1:10.2)+2.2*beat));
    }else{
      hand=p(s*(3.4+reach*(action===2?3.25:2.2)+reach*1.5*sway),hipV+4.7+1.7*seat,
        hipZ+2.3+reach*(13.8+2.4*beat));
    }
    const seam=[shoulderPt[0]*.44+elbow[0]*.56,shoulderPt[1]*.44+elbow[1]*.56];
    limb([seam,elbow,hand],skin,1.85);
    limb([shoulderPt,seam],shirt,2.75);
    if(pattern==='band'||pattern==='sailor')line([seam,[seam[0]*.8+shoulderPt[0]*.2,seam[1]*.8+shoulderPt[1]*.2]],trim,2.55);
    oval(hand,1.43,1.48,edge);oval([hand[0]-.09,hand[1]-.12],1.02,1.08,skin);
  }
  const floor=p(0,4.7,0);
  oval([floor[0]+1.2,floor[1]+.9],4.9,1.35,'#514a3526');
  leg(far);leg(-far);arm(far);
  const half=sideView?3.9:4.6,waist=half*.79;
  const g=c.createLinearGradient(mid[0]-half,mid[1]-1,mid[0]+half,mid[1]+1.6);
  g.addColorStop(0,shirt);g.addColorStop(.48,shirt);g.addColorStop(1,fold);
  c.beginPath();c.moveTo(top[0]-half*.58,top[1]-.65);
  c.quadraticCurveTo(top[0]-half*1.18,top[1]-.3,mid[0]-half,mid[1]);
  c.lineTo(hip[0]-waist,hip[1]+.7);c.quadraticCurveTo(hip[0],hip[1]+2,hip[0]+waist,hip[1]+.6);
  c.lineTo(mid[0]+half,mid[1]);c.quadraticCurveTo(top[0]+half*1.14,top[1]-.55,top[0]+half*.55,top[1]-.62);
  c.closePath();c.fillStyle=g;c.fill();c.lineWidth=.83;c.strokeStyle=edge;c.stroke();
  if(pattern==='sailor'||pattern==='band'){
    const count=pattern==='sailor'?3:1;
    for(let i=0;i<count;i++){
      const y=mid[1]-.9+i*1.85;
      line([[mid[0]-half*.86,y],[mid[0],y+.65],[mid[0]+half*.83,y+.17]],trim,count===1?1.85:.78);
    }
  }else if(pattern==='scarf'){
    districtPoly(c,[[top[0]-2.2,top[1]+.1],[top[0]+2.1,top[1]+.2],[top[0]+1.4,top[1]+3.5]],trim);
  }else if(pattern==='polo'){
    line([[top[0]-2.0,top[1]],[top[0],top[1]+.65],[top[0]+2,top[1]]],trim,.82);
  }
  const neck=p(weight,hipV+.86+.45*sway,hipZ+9.8);
  oval(neck,1.8,2,skin);
  const headW=sideView?7.5:7.9,headH=headW*face.height/face.width;
  const hx=neck[0]+forward[0]*.31,hy=neck[1]+.72;
  // Heads carry a contact outline at the silhouette. Printed clothing and limbs use the same scale.
  c.save();c.translate(hx,hy);c.rotate(sway*(seat*.052+lift*.025));
  c.drawImage(face,-headW/2,-headH,headW,headH);c.restore();
  arm(-far);
}
let civicSupporterArt;
async function prepareRaceSupporters(){
  const sites=[finishStand,terrace];
  for(const site of sites)prepareRaceAudience(site);
  await supporterPortraits.backs.decode();
  if(sites.some(site=>Math.cos(site.angle??0)>.05)){
    supporterPortraits.fronts.src='./crowd-faces.webp?v=1';
    await supporterPortraits.fronts.decode();
  }
  const {levels,phases,width,height,anchor,zoom}=civicCrowdFrames;
  const crowd=[];
  for(let k=0;k<civicOutfits.length;k++){
    const sheet=document.createElement('canvas');
    const side=[2,3,6,7,10,11].includes(k);
    const heading=sites[Number(side)].angle??0;
    const face=civicPortrait(k,heading);
    sheet.width=width*zoom*phases;sheet.height=height*zoom*(levels/2+1);
    const b=sheet.getContext('2d');b.imageSmoothingQuality='high';
    for(const [level,row] of civicPoseRows.entries())for(let i=0;i<row.count;i++){
      const slot=row.start+i;
      b.setTransform(zoom,0,0,zoom,zoom*((slot%phases)*width+width/2),zoom*(Math.floor(slot/phases)*height+anchor));
      civicFanPose(b,k,face,heading,level/(levels-1),i*2*Math.PI/row.count);
    }
    crowd.push(sheet);
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  civicSupporterArt=crowd;
}
function drawSupporterPoses(c,seats,motion){
  const {levels,phases,width,height,anchor,zoom}=civicCrowdFrames;
  for(const seat of seats){
    const {x,y,i,col,seed}=seat;
    const age=motion.age-(col%6)*.055-i*.045-(seed%9)*.027;
    const lift=easeCrowd(age/(.55+seed%8*.035))*(1-easeCrowd((motion.release-(seed%7)*.074)/1.26));
    // Keep each clock continuous as the fan rises. Add cycles only while the crowd is active.
    const activeTime=Math.max(0,Math.min(age,Math.max(0,age-motion.release)));
    const settling=motion.release>0 && age>0 ? .44*(1-Math.exp(-motion.release/.44)) : 0;
    const extra=(Number.isFinite(activeTime)?activeTime:0)+settling;
    const t=motion.clock*(.14+seed%5*.014)+extra*(.72+seed%7*.086)+seed*.131;
    const level=Math.round(lift*(levels-1)*(seed%11===0?.64:seed%5===0?.84:1));
    const row=civicPoseRows[level],slot=row.start+((Math.floor(t*row.count)%row.count)+row.count)%row.count;
    const size=seat.scale;
    c.drawImage(civicSupporterArt[seat.model],(slot%phases)*width*zoom,Math.floor(slot/phases)*height*zoom,width*zoom,height*zoom,
      x-width*size/2,y-anchor*size,width*size,height*size);
  }
}
