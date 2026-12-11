function districtPavement(c,r){
  const p=districtPalette, city=destinationId==='tramway';
  if(city){
    // Pedestrian streets form legible blocks around the tramway. The racing apron
    // is painted afterwards so service streets never interrupt its edge.
    c.fillStyle='#a7a498';c.fillRect(0,0,W,H);
    for(let x=0;x<W+320;x+=318)for(let y=0;y<H+240;y+=243){
      const green=((x/318)*7+(y/243)*3)%11<3;
      districtBox(c,x+8,y+8,301,227,green?'#a7ac83':'#d6c9b4',11);
      districtBox(c,x+15,y+16,287,209,green?'#9aa57e':['#c1b09c','#beae97','#cdbba1'][Math.floor(r()*3)],8);
      for(let k=0;k<9;k++)districtLine(c,[[x+24+k*30,y+9],[x+24+k*30,y+16]],'#b4a590',.9);
      if(green){
        districtLine(c,[[x+29,y+199],[x+101,y+199],[x+192,y+56],[x+281,y+56]],'#c9c2a0',7);
      }else{
        for(let j=0;j<3;j++){
          const bx=x+32+j*94;
          districtLine(c,[[bx,y+22],[bx+62,y+22]],'#d8cdb7',1.3);
          districtLine(c,[[bx+70,y+164],[bx+70,y+205]],'#b6a994',1);
        }
      }
      if(((x/318+y/243)%3)===0)for(let j=0;j<4;j++){
        districtBox(c,x+17+j*3.3,y-5,1.6,11,'#ddd2b8');
        districtBox(c,x-5,y+16+j*3.3,11,1.6,'#ddd2b8');
      }
    }
    for(let x=0;x<W;x+=318){districtLine(c,[[x-3,0],[x-3,H]],'#99978a',1.3);districtLine(c,[[x+2,0],[x+2,H]],'#dad2bc',1.1);}
  }else if(destinationId==='velodrome'){
    c.save();c.rotate(-.29);c.fillStyle='#faf7bd11';
    for(let x=-H;x<W+H;x+=158)c.fillRect(x,-W,77,H+2*W);c.restore();
  }else{
    // Contour bands of salt-tolerant grass along the edge of the launch site.
    for(let k=-2;k<11;k++){
      c.beginPath();const x=k*540;c.moveTo(x,-20);
      c.bezierCurveTo(x+360,H*.28,x-170,H*.62,x+170,H+20);
      c.strokeStyle=k%2?'#aabfa323':'#718e821e';c.lineWidth=k%2?106:53;c.stroke();
    }
  }
}
function placeDistrictOutbuildings(c,rand){
  const city=destinationId==='tramway',space=destinationId==='spaceport';
  const p=districtPalette,items=districtScenery.objects;
  const recent=new Map(),paths=raceDistrict.sites.filter(o=>o.gate && (o.kind!=='art'||(space?o.tile<4:![3,4].includes(o.tile))));
  function inWalk(x,y,width){
    return paths.some(o=>nearRoute(x,y,[[o.x,o.y],[o.gate.x,o.gate.y]],width+9));
  }
  function picture(tile,x,y,w,flatten,built=false){
    const rect=tile<6?districtSprites[destinationId][tile]:districtExtraSprites[destinationId][tile-6];
    const h=w*rect[3]/rect[2]*flatten;
    if(city){
      // Keep foundations and trellises inside their own parcel, clear of public streets.
      const lotX=Math.floor(x/318)*318,lotY=Math.floor(y/243)*243,foot=built?w*.61:w*.11;
      x=Math.max(lotX+19+foot,Math.min(lotX+299-foot,x));
      y=Math.max(lotY+19+(built?w*.25:4),Math.min(lotY+223-(built?w*.24:4),y));
    }
    if(!raceDistrict.free(x,y-h*.43,w*.53,h*.56,12)||inWalk(x,y,w*.38))return false;
    const all=recent.get(tile)??[],separation=built?(tile===7&&space?340:520):tile===11?285:365;
    if(all.some(a=>Math.hypot(a.x-x,a.y-y)<separation))return false;
    const o={kind:'art',tile,x,y,drawWidth:w,drawHeight:h};items.push(o);all.push(o);recent.set(tile,all);
    raceDistrict.reserve(x,y-h*.43,w*.48,h*.5);
    if(built){
      districtBox(c,x-w*.60,y-w*.22,w*1.2,w*.42,p.edge,5);
      districtBox(c,x-w*.60+1.6,y-w*.22+1.6,w*1.2-3.2,w*.42-3.2,p.paving,4);
      if(space)for(let j=0;j<3;j++)districtLine(c,[[x+w*.36+j*4,y+w*.15],[x+w*.36+j*4-3,y+w*.09]],'#cf994b',1.6);
      districtStripContacts({...o,angle:0},w*.72,Math.min(w*.27,34));
    }else if(tile===11){
      if(city)districtCollider(x,y-1,w*.27);
    }else{
      districtTreeContact(o);
      if(city){
        const foot=o.woodland.x;
        districtOval(c,foot,y,w*.17,w*.072,'#91917b');
        districtOval(c,foot,y-1,w*.14,w*.051,'#ada07d');
      }
    }
    return true;
  }
  for(let y=68;y<H-55;y+=city?116:118)for(let x=71;x<W-55;x+=city?145:128){
    let X=x+(rand()-.5)*88,Y=y+(rand()-.5)*72;
    if(city){if(X%318<47)X+=58;if(Y%243<43)Y+=54;}
    const road=Math.abs(TRACK.offsetAt(X,Y));
    if(road<TRACK.halfWidth+38)continue;
    const zone=Math.sin(X/301+Math.cos(Y/250))+.83*Math.cos(Y/271);
    const structure=city?zone>-.75:space?zone>.75:zone>1.02;
    if(structure){
      const start=Math.floor(rand()*3);
      for(let k=0;k<3;k++){
        const tile=6+(start+k)%3;
        const w=(city?[113,86,98]:space?[89,103,65]:[61,60,66])[tile-6]*(.91+.18*rand());
        if(picture(tile,X,Y,w,city?.72:space?.72:.66,true))break;
      }
      continue;
    }
    const trees=space?[5,9,4,10]:[3,10,4,9],first=Math.floor(rand()*trees.length);
    if((city||space)&&rand()<.32){
      picture(11,X,Y,city?46:42,.68);continue;
    }
    let placed=false;
    for(let k=0;k<trees.length;k++){
      const tile=trees[(first+k)%trees.length],w=(tile===9||tile===3?106:tile===4&&!space?88:91)*(.86+.26*rand());
      if(picture(tile,X,Y,w,.78)){placed=true;break;}
    }
    if(!placed && !picture(11,X,Y,48+rand()*17,.68) && !city && raceDistrict.free(X,Y-13,24,21,20) && !inWalk(X,Y,22)){
      items.push({kind:'shrub',x:X,y:Y,size:23+rand()*9,seed:Math.floor(rand()*90000)});
    }
  }
}

