// Seats are surveyed on each venue's own decks. People are drawn in world
// coordinates so their feet follow the benches while their bodies stay vertical.
function raceAudienceSeats(site){
  if(civic)return civicSeating(site).seats;
  const main=site===finishStand;
  const random=districtRandom(Math.round(site.x+site.y*53));
  const seats=[],angle=site.angle??0,w=site.width,d=site.depth;
  const styles=main?[0,1,4,5,8,9]:[2,3,6,7,10,11];
  function seat(x,y,i,col,z=0,size=1){
    let k=Math.floor(random()*styles.length);
    if(styles[k]===seats.at(-1)?.model)k=(k+1+Math.floor(random()*5))%6;
    seats.push({x,y,z,i,col,model:styles[k],scale:size*(.945+random()*.105),seed:Math.floor(random()*4800)});
  }
  function local(u,v,z,i,col,size){
    const [x,y]=districtLocal({x:site.x,y:site.y,angle},u,v,z);
    seat(x,y,i,col,z,size);
  }
  if(basalt){
    for(const p of coastSpectators(site))seat(site.x+p.x,site.y+p.y+9,p.row,p.col,0,main?.97:.90);
  }else if(destination){
    const rows=main?4:3,cols=main?22:15;
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      const u=((j+.5)/cols-.5)*w;
      if(destinationId==='spaceport'?Math.abs(u)<8:Math.abs(Math.abs(u)-w/6)<6)continue;
      local(u,-d/2+(i+.56)*d/rows+districtSeatOffset(site,u),(rows-i)*(destinationId==='spaceport'?5.6:5),i,j,.88);
    }
  }else if(helix||grandPrix){
    const {rows,cols}=helix?helixSections(site):{rows:main?4:3,cols:main?24:15};
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      const u=(j+.5-cols/2)*w*(helix?.92:.91)/cols;
      if(Math.abs(Math.abs(u)-w*(helix?.161:.16))<8)continue;
      const tier=helix?helixTier(site,i,rows):{y:-d*.28+i*d*.65/(rows-1),z:0};
      local(u,tier.y+3,tier.z,i,j,.96);
    }
  }else if(main){
    for(let i=0;i<site.rows;i++)for(let block=0;block<site.sections;block++)for(let j=0;j<site.seats;j++){
      local((block-1)*194+(j-4.5)*17.5+(i%2?1:-1),-d/2+29+i*32,0,i,j+block*site.seats,1);
    }
  }else{
    for(let i=0;i<3;i++)for(let j=0;j<10;j++)
      local((j-4.5)*18.5-2+(i%2?1:-1),-48+i*36,0,i,j,.98);
  }
  return seats.sort((a,b)=>(a.y+a.z)-(b.y+b.z));
}

const raceAudiences=new Map();
function prepareRaceAudience(site){
  const seats=raceAudienceSeats(site);
  const audience={seats};
  if(helix){
    const left=Math.floor(Math.min(...seats.map(p=>p.x))-22),top=Math.floor(Math.min(...seats.map(p=>p.y))-50);
    const width=Math.ceil(Math.max(...seats.map(p=>p.x))+22-left),height=Math.ceil(Math.max(...seats.map(p=>p.y))+18-top);
    const surface=document.createElement('canvas');surface.width=width*2;surface.height=height*2;
    audience.lighting={left,top,width,height,surface};
  }
  raceAudiences.set(site,audience);
}
function drawRaceAudience(ctx,site,motion){
  const {seats,lighting}=raceAudiences.get(site);
  if(!lighting){drawSupporterPoses(ctx,seats,motion);return;}
  // Apply the track's actual floodlight exposure only to the live audience.
  const {surface,left,top,width,height}=lighting,b=surface.getContext('2d');
  b.setTransform(2,0,0,2,-left*2,-top*2);b.clearRect(left,top,width,height);
  drawSupporterPoses(b,seats,motion);
  const {image,step}=helixNightField;
  b.globalCompositeOperation='source-atop';
  b.drawImage(image,left/step,top/step,width/step,height/step,left,top,width,height);
  b.globalCompositeOperation='source-over';
  ctx.drawImage(surface,left,top,width,height);
}
