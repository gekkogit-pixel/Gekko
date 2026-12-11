import { readFileSync } from 'node:fs';
import { createContext, Script } from 'node:vm';
import { createRequire } from 'node:module';

const assets = new URL('../../public/volta-rapida/', import.meta.url);
const require = createRequire(assets);
export const courses = require('./course-settings.js');
export const cars = require('./car-models.js');
export const paint = require('./car-paint.js');

const contacts = JSON.parse(readFileSync(new URL('./contacts.json', import.meta.url)));
const sources = ['course-settings','car-models','basalt-course','gp-course','helix-course',
  'destination-courses','circuit','park','vehicle','race','solo-modes'];
const engine = new Script(sources.map(name => readFileSync(new URL(name+'.js',assets),'utf8')).join('\n')
  + '\n;({gridPosition,roadCar,opponentPaint,racePlayerNames,advanceRacers,updateIntervals,recoverVehicle,'
  + 'raceTerminal,raceOrder,retireDriver,createLap: (driver,callback)=>OverdriveSolo.createLapRecorder('
  + 'raceCourseId,driver,gateCount,TRACK.length,{maxLaps:raceLaps,onRemoteBest:callback}),warm:waterBarriers});',
  {filename:'overdrive-physics.js'});

const runtimes = new Map();
class Path2D {
  moveTo() {}
  lineTo() {}
  arc() {}
  closePath() {}
}
function runtime(circuitId) {
  if(runtimes.has(circuitId)) return runtimes.get(circuitId);
  const {woods,size,cells} = contacts[circuitId];
  const buckets = new Map(Object.entries(cells).map(([cell, entries]) => [
    cell, entries.map(([x,y,radius])=>({x,y,radius})),
  ]));
  function nearbyTreeTrunks(x,y) {
    if(!woods) return buckets.get(Math.floor(x/size)+','+Math.floor(y/size)) ?? [];
    const trunks=[];
    for(let row=Math.floor((y-43)/size);row<=Math.floor((y+43)/size);row++)
      for(let col=Math.floor((x-43)/size);col<=Math.floor((x+43)/size);col++){
        const bucket=buckets.get(col+','+row);
        if(bucket) trunks.push(...bucket);
      }
    return trunks;
  }
  const api=engine.runInContext(createContext({Path2D,location:{search:'?circuit='+circuitId},nearbyTreeTrunks}));
  api.warm();
  runtimes.set(circuitId,api);
  return api;
}
export function prepareCircuits() {
  for(const id of Object.keys(courses)) runtime(id);
}

const step=1/60;
const idle={throttle:0,steer:0,drift:false};
// Snapshot fields are presentation data. The simulation keeps the checkpoint,
// recovery state and contact solver in the dedicated process.
const replicated=['x','y','a','vx','vy','spin','lane','progress','standing','checkpoint',
  'draftBonus','drifting','handbrakeHeld','braking','brakeLeaderId','driftGesture','motorLoad',
  'steeringAngle','gap','gapTo','lapStartedAt','lapEndedAt','lastLapTime','recoveryUntil','retiredAt'];

export function createRace(match, publishLap) {
  const api=runtime(match.circuitId);
  const names=api.racePlayerNames(match.players);
  const drivers=new Map(match.players.map((player,i)=>{
    const driver={...api.gridPosition(i),id:8-i,spec:api.roadCar,name:names[i],carModel:player.carModel};
    api.createLap(driver,lap=>publishLap(player.pid,lap));
    return [player.pid,driver];
  }));
  const field=[...drivers.values()], inputs=new Map();
  let tick=0, frame=0, elapsed=0, nextIntervals=0, results=null;
  const duration=courses[match.circuitId].laps*150;
  return {
    match,
    order(){return api.raceOrder(field).map(driver=>driver.id);},
    get closed(){return results!==null;},
    input(pid,seq,controls,now){
      if(!drivers.has(pid) || seq<=(inputs.get(pid)?.seq ?? 0)) return;
      inputs.set(pid,{seq,controls,now});
    },
    clearInput(pid){inputs.delete(pid);},
    recover(pid,now){
      const driver=drivers.get(pid);
      if(!results && now>=match.startEpoch && driver && api.recoverVehicle(driver,elapsed)){
        driver.lapRecorder.sample(elapsed,true);
      }
    },
    retire(pid){
      const driver=drivers.get(pid);
      if(!results && driver) api.retireDriver(driver,elapsed);
      inputs.delete(pid);
    },
    advance(now){
      if(results) return;
      const target=Math.max(0,Math.floor((now-match.startEpoch)*.06));
      // Bound work per event-loop turn without skipping simulation steps.
      const end=Math.min(target,tick+12);
      const controls=new Map();
      for(const [pid,state] of inputs) if(now-state.now<600) controls.set(drivers.get(pid).id,state.controls);
      while(tick<end){
        elapsed=++tick*step;
        api.advanceRacers(field,car=>controls.get(car.id) ?? idle,step,elapsed);
        if(field.every(api.raceTerminal) || elapsed>=duration) break;
      }
      if(elapsed>=nextIntervals){api.updateIntervals(field,elapsed);nextIntervals=Math.floor(elapsed)+1;}
      if(field.every(api.raceTerminal) || elapsed>=duration){
        results=api.raceOrder(field).map((driver,i)=>({
          id:driver.id,name:driver.name,place:i+1,time:Number.isFinite(driver.finishedAt)?driver.finishedAt:null,
        }));
      }
    },
    snapshot(now){
      return {raceId:match.id,frame:frame++,remaining:Math.max(0,match.startEpoch-now),elapsed,startEpoch:match.startEpoch,
        raceClosed:results!==null,results,cars:field.map(driver=>{
          const state={id:driver.id,name:driver.name,finishedAt:Number.isFinite(driver.finishedAt)?driver.finishedAt:null,
            retiredAt:null,recoveryUntil:0,recoveryOverlaps:driver.recoveryOverlaps?.size?[...driver.recoveryOverlaps]:null,
            replayTime:driver.lapRecorder?.best?.time};
          for(const key of replicated) if(driver[key]!==undefined) state[key]=driver[key];
          return state;
        })};
    },
  };
}
