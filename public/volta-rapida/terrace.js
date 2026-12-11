const finishApproach=TRACK.pointAt(startDistance-390);
const crowdWait=3200;
const crowdSettle=1800;
const finishCrowd={};
const northCrowd={};

function resetCrowds(){
  for(const crowd of [finishCrowd,northCrowd]){
    crowd.lap=0;
    crowd.started=-Infinity;
    crowd.passed=-Infinity;
  }
}

function cueCrowd(crowd,lap,now,approaching,passing){
  if(crowd.lap!==lap && (approaching || passing)){
    crowd.lap=lap;
    crowd.started=now;
    crowd.passed=-Infinity;
  }
  if(passing && crowd.lap===lap && crowd.passed===-Infinity){
    // A very slow approach can wind down before the driver finally arrives.
    if(now-crowd.started>=crowdWait+crowdSettle) crowd.started=now;
    crowd.passed=now;
  }
}

function crowdMotion(crowd,now,reduced){
  const timeout=crowd.started+crowdWait;
  const end=crowd.passed<=timeout && Number.isFinite(crowd.passed) ? crowd.passed+550 : timeout;
  const age=(now-crowd.started)/1000;
  const release=(now-end)/1000;
  if(reduced){
    return age>=0 && release<crowdSettle/1000 ? {clock:0,age:1.2,release:-1} : {clock:0,age:-1,release:0};
  }
  return {clock:now/1000,age:release<crowdSettle/1000?age:-1,release};
}

function easeCrowd(value){
  const t=Math.max(0,Math.min(1,value));
  return t*t*(3-2*t);
}

function drawNorthTerrace(ctx) {
  ctx.save();

  siteRect(ctx,-104,-80,204,123,5,'#887454');
  siteRect(ctx,-103,-79,202,117,4,'#475d50');
  siteRect(ctx,-101,-77,198,117,3,'#987445');

  for(let row=0;row<3;row++){
    const y=-72+row*36;
    siteRect(ctx,-97,y,190,35,2,'#684d34');
    siteRect(ctx,-96,y+5,188,25,2,row%2?'#b79260':'#c39c6a');
    siteRect(ctx,-96,y+6,188,2,1,'#ddc18a');
    siteLine(ctx,[[-95,y+23],[91,y+23]],'#a38157',1);
    for(const x of [-26,31]) siteLine(ctx,[[x,y+8],[x,y+21]],'#a38357',.8);
    siteRect(ctx,-95,y+30,186,3,1,'#7d5b39');
  }
  for(const x of [-101,97]){
    siteRect(ctx,x-2,-78,4,119,2,'#315046');
    for(const y of [-74,-38,-2,34]) roundedShape(ctx,x,y,2.6,2.2,'#c6c6a1');
  }
  ctx.restore();
}

let northTerraceLayer;
function prepareNorthTerrace(){
  const layer=document.createElement('canvas');
  layer.width=440;layer.height=260;
  const c=layer.getContext('2d');c.setTransform(2,0,0,2,220,170);drawNorthTerrace(c);
  return layer;
}
function paintNorthTerrace(ctx,motion){
  if(northTerraceLayer){
    ctx.save();ctx.translate(terrace.x,terrace.y);ctx.rotate(terrace.angle);
    ctx.drawImage(northTerraceLayer,-110,-85,220,130);ctx.restore();
  }
  if(basalt)paintCoastSite(ctx,terrace);
  drawRaceAudience(ctx,terrace,motion);
}

// Three seating blocks with two aisles, all facing the finish straight.
const finishStand=destination?raceDistrict.finish:helix?helixLayout.finish:grandPrix?gpLayout.finish:{x:grid.x,y:grid.y-292,width:594,depth:181,rows:5,sections:3,seats:10};

function insideFinishStand(x,y,margin) {
  return Math.abs(x-finishStand.x)<finishStand.width/2+margin &&
    Math.abs(y-finishStand.y)<finishStand.depth/2+margin;
}

function paintGrandstandShadows(ctx){
  if(destination || grandPrix || helix)return;
  if(basalt){paintCoastSite(ctx,finishStand,true);return;}
  const {x,y,width,depth}=finishStand;
  ctx.save();
  ctx.translate(x,y);
  paintStructureShadow(ctx,[roofFootprint(-width/2,-depth/2,width/2,depth/2,72,16)]);
  ctx.restore();
  ctx.save();
  ctx.translate(terrace.x,terrace.y);ctx.rotate(terrace.angle);
  paintStructureShadow(ctx,[roofFootprint(-104,-80,100,43,49,12)],terrace.angle);
  ctx.restore();
}

function paintFinishDeck(ctx) {
  const {width:w,depth:d,sections,rows}=finishStand;
  siteRect(ctx,-w/2,-d/2,w,d,9,'#857253');
  siteRect(ctx,-w/2+1,-d/2+1,w-2,d-6,8,'#475d50');
  siteRect(ctx,-w/2+5,-d/2+5,w-10,d-10,6,'#997749');
  for(let row=0;row<rows;row++){
    const y=-d/2+9+row*32;
    siteRect(ctx,-w/2+7,y,w-14,33,2,'#664b35');
    siteRect(ctx,-w/2+8,y+3,w-16,26,2,row%2?'#b79260':'#c39c6a');
    siteLine(ctx,[[-w/2+10,y+5],[w/2-10,y+5]],'#ddc18a',2);
    siteLine(ctx,[[-w/2+10,y+25],[w/2-10,y+25]],'#a38157',1);
    for(let i=1;i<sections;i++){
      const x=(i-sections/2)*194;
      siteRect(ctx,x-9,y+1,18,31,1,'#8d8570');
      siteLine(ctx,[[x-8,y+5],[x+8,y+5]],'#c6b9a0',1.65);
      siteLine(ctx,[[x-8,y+27],[x+8,y+27]],'#504d42',1.65);
    }
  }
  for(const x of [-w/2+5,w/2-5]){
    siteRect(ctx,x-2,-d/2+4,4,d-8,2,'#315046');
    for(let y=-d/2+11;y<d/2;y+=32) roundedShape(ctx,x,y,2.6,2.2,'#c6c6a1');
  }
  siteRect(ctx,-w/2+4,d/2-8,w-8,5,2,'#315046');
  for(let x=-w/2+14;x<w/2;x+=30) roundedShape(ctx,x,d/2-5,2.15,2,'#c6c6a1');
}

function prepareFinishStand(){
  const width=finishStand.width+22,height=finishStand.depth+22;
  const deck=document.createElement('canvas');deck.width=width*2;deck.height=height*2;
  const c=deck.getContext('2d');c.setTransform(2,0,0,2,width,height);
  paintFinishDeck(c);return {deck,width,height};
}
function paintFinishStand(ctx,layers,motion){
  if(layers)ctx.drawImage(layers.deck,finishStand.x-layers.width/2,finishStand.y-layers.height/2,layers.width,layers.height);
  if(basalt)paintCoastSite(ctx,finishStand);
  drawRaceAudience(ctx,finishStand,motion);
}
