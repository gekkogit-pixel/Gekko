// Both rear tyres and both bridge levels belong to the same handbrake gesture.
function createSkidTrails(){
  const lifetime=10000, active=new Map(), trails=new Set();
  function endStroke(trail,now){
    if(trail.wheels)trail.expires=now+lifetime;
    trail.wheels=null;
    trail.chunk=null;
  }
  function sample(driver,now){
    let trail=active.get(driver.id);
    const finished=raceTerminal(driver);
    const held=driver.handbrakeHeld??driver.drifting;
    if(trail && (!held || finished || driver.driftGesture!==trail.gesture || driver.recoveryUntil!==trail.recovery)){
      endStroke(trail,now);
      active.delete(driver.id);
      trail=null;
    }
    if(!held || finished || !driver.drifting || Math.abs(driver.lane)>TRACK.halfWidth){
      if(trail)endStroke(trail,now);
      return;
    }
    if(!trail){
      trail={id:driver.id,gesture:driver.driftGesture,recovery:driver.recoveryUntil,chunks:[],wheels:null,expires:Infinity};
      active.set(driver.id,trail);
      trails.add(trail);
    }
    const deck=!!crossing && (destination?tramOnDeck(driver):isOverCoastBridge(driver));
    const shape=OverdriveCars.sizeForModel(driver.carModel),rear=shape.length*.32,side=shape.width*.37;
    const fx=Math.cos(driver.a),fy=Math.sin(driver.a);
    const x=driver.x-rear*fx,y=driver.y-rear*fy;
    const wheels=[x-side*fy,y+side*fx,x+side*fy,y-side*fx];
    const prev=trail.wheels;
    trail.expires=Infinity;
    if(!prev || trail.deck!==deck || Math.hypot(wheels[0]-prev[0],wheels[1]-prev[1])>65){
      trail.chunk=null;
    }else{
      // Discard subpixel repeats between network updates without discarding accumulated motion.
      if(Math.max(Math.abs(wheels[0]-prev[0]),Math.abs(wheels[1]-prev[1]),Math.abs(wheels[2]-prev[2]),Math.abs(wheels[3]-prev[3]))<1)return;
      let chunk=trail.chunk;
      if(!chunk || chunk.count===64){
        chunk={path:new Path2D(),deck,count:0,left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity};
        trail.chunks.push(chunk);
        trail.chunk=chunk;
      }
      for(let i=0;i<4;i+=2){
        chunk.path.moveTo(prev[i],prev[i+1]);chunk.path.lineTo(wheels[i],wheels[i+1]);
        chunk.left=Math.min(chunk.left,prev[i],wheels[i]);chunk.top=Math.min(chunk.top,prev[i+1],wheels[i+1]);
        chunk.right=Math.max(chunk.right,prev[i],wheels[i]);chunk.bottom=Math.max(chunk.bottom,prev[i+1],wheels[i+1]);
      }
      chunk.count++;
    }
    trail.wheels=wheels;trail.deck=deck;
  }
  function expire(now){
    for(const trail of trails){
      if(now<trail.expires)continue;
      trails.delete(trail);
      if(active.get(trail.id)===trail)active.delete(trail.id);
    }
  }
  function draw(ctx,deck,left,top,width,height){
    if(!trails.size)return;
    ctx.save();
    ctx.strokeStyle='rgba(20,23,20,.48)';ctx.lineWidth=3.5;ctx.lineCap='round';ctx.lineJoin='round';
    for(const trail of trails)for(const c of trail.chunks){
      if(c.deck===deck && c.left<left+width+2 && c.right>left-2 && c.top<top+height+2 && c.bottom>top-2)ctx.stroke(c.path);
    }
    ctx.restore();
  }
  return {sample,expire,draw,clear(){active.clear();trails.clear();}};
}

