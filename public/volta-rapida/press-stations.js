// Surveyed against the native cutouts. Keep the deck fixed in world perspective
// and derive the flash and shutter position from the illustrated front lens rim.
const pressStudios={
  counterpoint:{width:77,ratio:590/477,lens:[.50,.018],angle:-Math.PI/2,feet:[.025,.955,.965]},
  helix:{width:91,ratio:517/550,lens:[.661,.166],angle:.34,feet:[.01,.985,.945]},
  tramway:{width:93,ratio:566/517,lens:[.237,.045],angle:-2.65,feet:[.018,.98,.955]},
  spaceport:{width:100,ratio:563/556,lens:[.896,.039],angle:-.40,feet:[.024,.977,.945]}
};
const pressStudioId=grandPrix?'counterpoint':helix?'helix':destinationId;
const pressStudio=pressStudios[pressStudioId];
const pressStudioImage=pressStudio?new Image():null;
if(pressStudioImage)pressStudioImage.src='./press-'+pressStudioId+'.webp';

function pressPlate(site){
  const w=pressStudio.width,h=w*pressStudio.ratio;
  return {x:site.x-w/2,y:site.y-h*.75,w,h};
}
function pressLens(site){
  const {x,y,w,h}=pressPlate(site),[u,v]=pressStudio.lens;
  return {x:x+u*w,y:y+v*h,angle:pressStudio.angle};
}
function drawPressPlate(c,site){
  const {x,y,w,h}=pressPlate(site);
  c.drawImage(pressStudioImage,x,y,w,h);
}
let pressSilhouette;
function drawPressCast(c,site,dx,dy){
  if(!pressSilhouette){
    pressSilhouette=document.createElement('canvas');
    pressSilhouette.width=pressStudioImage.naturalWidth;
    pressSilhouette.height=pressStudioImage.naturalHeight;
    const m=pressSilhouette.getContext('2d');
    m.drawImage(pressStudioImage,0,0);
    m.globalCompositeOperation='source-in';m.fillStyle=helix?'#101b29':'#263932';
    m.fillRect(0,0,pressSilhouette.width,pressSilhouette.height);
  }
  const {x,y,w,h}=pressPlate(site);
  const [left,right,toe]=pressStudio.feet;
  c.save();c.translate(x,y);c.fillStyle=helix?'#101b29':'#263932';
  const back=h*.61,front=h*toe,rise=h*.11;
  // Fill the strip swept out by the low deck, starting at both feet.
  const base=roofFootprint(left*w,back,right*w,front,rise,rise*.55);
  const points=base.map(([u,v,z])=>[u+dx*z,v+dy*z]);
  c.beginPath();c.moveTo(left*w,front);c.lineTo(left*w,back);
  for(const p of points)c.lineTo(...p);
  c.lineTo(right*w,front);c.closePath();c.fill();
  // Project the actual operator, camera and rail as one silhouette off the deck.
  c.translate(0,h*.79);c.transform(1,0,-dx*.52,-dy*.52,0,0);
  c.drawImage(pressSilhouette,0,-h*.79,w,h);
  c.restore();
}
function paintPressGround(c,site){
  if(helix){
    helixShadeObject(c,site.x,site.y,pressStudio.width*.72,pressStudio.width*.7,
      (m,cast)=>drawPressCast(m,site,cast.x,cast.y));
    return;
  }
  const size=Math.ceil(pressStudio.width*3);
  const mask=document.createElement('canvas');mask.width=mask.height=size;
  const m=mask.getContext('2d');m.translate(size/2-site.x,size/2-site.y);
  drawPressCast(m,site,SUN_SHADOW.x,SUN_SHADOW.y);
  c.save();c.globalAlpha*=.31;c.drawImage(mask,site.x-size/2,site.y-size/2);c.restore();
}
