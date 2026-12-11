// Venues use screen-parallel projection. The road's normal sets the audience direction;
// walls rise vertically on screen regardless of the direction of their footprint.
const districtPalettes={
  velodrome:{ground:'#94ab79',light:'#aebe88',dark:'#7a966d',paving:'#d8cbb2',edge:'#a6a28c',wood:'#be9166',ink:'#375750',accent:'#247f77',trim:'#f8dfac',kerb:'#398c83'},
  tramway:{ground:'#b1ab93',light:'#c4bba1',dark:'#a19e83',paving:'#d4c7b3',edge:'#b09d89',wood:'#ac7658',ink:'#453f38',accent:'#9a473b',trim:'#f5d2a2',kerb:'#9a503c'},
  spaceport:{ground:'#99b6a0',light:'#b0c5aa',dark:'#82a38e',paving:'#d9ddd1',edge:'#a9b7ac',wood:'#90a8a0',ink:'#354e54',accent:'#ce693c',trim:'#f8e8bb',kerb:'#db7947'}
};
const districtPalette=destination && districtPalettes[destinationId];
const civic=destinationId==='velodrome';
const districtSheet=destination ? new Image() : null;
const districtExtraSheet=destination ? new Image() : null;
if(destination){
  districtSheet.src='./'+destinationId+'-scenery.webp?v=1';
  districtExtraSheet.src='./'+destinationId+'-district.webp?v=1';
}

function planRaceDistrict(){
  const sites=[],reservations=[];
  const plans={
    velodrome:{finish:[0,-1],terrace:[.47,1],camera:.65,items:[[0,.915,228],[1,.15,134],[2,.705,178],[3,.31,110],[4,.595,111],[5,.835,120]]},
    tramway:{finish:[0,1],terrace:[.51,1],camera:.82,items:[[0,.165,255],[2,.74,143],[5,.46,168],[3,.95,132],[4,.35,91]]},
    spaceport:{finish:[0,-1],terrace:[.62,1],camera:.335,items:[[0,.76,174],[1,.965,260],[2,.395,199],[3,.55,170],[4,.25,150],[5,.85,106]]}
  };
  const plan=plans[destinationId];
  function free(x,y,hx,hy,roadMargin=16){
    if(x-hx<16 || y-hy<16 || x+hx>W-16 || y+hy>H-16)return false;
    if(reservations.some(r=>Math.abs(x-r.x)<hx+r.hx+13 && Math.abs(y-r.y)<hy+r.hy+13))return false;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
      if(Math.abs(TRACK.offsetAt(x+i*hx,y+j*hy))<TRACK.halfWidth+roadMargin)return false;
    return true;
  }
  function reserve(x,y,hx,hy){reservations.push({x,y,hx,hy});}
  function pick(kind,fraction,width,depth,offsetY=0,side=1,align=false,roadMargin=15){
    for(const df of [0,.012,-.012,.028,-.028,.052,-.052,.082,-.082,.12,-.12,.18,-.18]){
      const distance=(fraction+df+1)%1*TRACK.length, gate=TRACK.pointAt(startDistance+distance);
      for(const sign of [side,-side]){
        // Local positive Y faces the track. Reversing banks reverses both horizontal axes.
        const angle=Math.atan2(gate.ty,gate.tx)+(sign===1?0:Math.PI),c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
        const hx=(align?c*width+s*depth:width)/2,hy=(align?s*width+c*depth:depth)/2;
        for(const gap of [50,90,147,210,285,385,480]){
          const reach=TRACK.halfWidth+gap+Math.abs(gate.ty)*hx+Math.abs(gate.tx)*hy;
          const x=gate.x+sign*gate.ty*reach,y=gate.y-sign*gate.tx*reach;
          if(!free(x,y-offsetY,hx+10,hy+7,roadMargin))continue;
          reserve(x,y-offsetY,hx+10,hy+7);
          const obj={kind,x,y,width,depth,angle:align?angle:0,distance,gate,routes:[],artAngle:0,artSize:width};
          sites.push(obj);return obj;
        }
      }
    }
    throw new Error('No clear footprint for '+destinationId+' '+kind);
  }
  const finish=pick('finish',plan.finish[0],civic?582:346,civic?158:86,0,plan.finish[1],true);
  const terrace=pick('terrace',plan.terrace[0],civic?352:240,civic?119:69,0,plan.terrace[1],true);
  const camera=pick('broadcast',plan.camera,civic?163:pressStudio.width+8,civic?122:pressStudio.width*pressStudio.ratio,civic?31:pressStudio.width*pressStudio.ratio*.25,1);
  if(civic)camera.walk=civicPressWalk(camera);
  const lens=civic?civicCameraArt(camera).lens:pressLens(camera);
  let activity;
  if(destinationId!=='spaceport'){
    const isVelo=destinationId==='velodrome', anchor=destination.vertices[isVelo?4:9];
    const w=isVelo?610:445,h=isVelo?326:164;
    // Find an uninterrupted, connected plot in the infield, near the spectator side.
    const central=new Path2D(TRACK.path);
    const test=document.createElement('canvas').getContext('2d');
    let best=null;
    for(let y=170;y<H-160;y+=35)for(let x=240;x<W-235;x+=35){
      if(!test.isPointInPath(central,x,y,'evenodd') || !free(x,y,w/2+20,h/2+23,24))continue;
      const edge=Math.abs(TRACK.offsetAt(x,y));
      const score=Math.abs(edge-(w*.4+115))+.16*Math.hypot(x-anchor[0],y-anchor[1]);
      if(!best || score<best.score)best={x,y,score};
    }
    if(best){activity={...best,width:w,depth:h,kind:'activity'};reserve(best.x,best.y,w/2+20,h/2+23);}
    else activity=pick('activity',.26,w,h);
  }
  const art=plan.items.map(([tile,fraction,w])=>{
    const shape=civic?civicTreeShape(tile):undefined;
    const r=shape!==undefined?civicFrames.woodland[shape]:civic&&tile===2?civicFrames.landmarks[0]:districtSprites[destinationId][tile];
    const h=w*r[3]/r[2]*(shape!==undefined?1:tile===0 && destinationId==='spaceport'?.88:.74);
    const o=pick('art',fraction,w+24,h+24,h*.36);
    Object.assign(o,{tile,drawWidth:w,drawHeight:h});return o;
  });
  return {sites,finish,terrace,camera,lens,activity,art,reservations,free,reserve,facilities:[terrace,camera]};
}
const raceDistrict=destination ? planRaceDistrict() : null;

