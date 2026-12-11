import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import {trackRace} from './statistics.mjs';
import {makeQueues,queueMode} from './matchmaking.mjs';
import {makeSeries,drawCircuits,seriesResults} from './championship.mjs';
import { cars, courses, paint, createRace } from './physics.mjs';

const derive=promisify(scrypt);
const token=()=>randomBytes(32).toString('base64url');
const validCircuit=id=>typeof id==='string' && Object.hasOwn(courses,id);
const validLimit=n=>Number.isInteger(n) && n>=2 && n<=8;
const validMode=m=>m==='single' || m==='grandPrix';
const grace=12000;
const lobbyTimeout=30*60*1000;
const roomLimit=128;
const raceLimit=32;
let kdfInFlight=0;

class Rejected extends Error {}
function requireThat(ok,key='invalidRoomRequest') { if(!ok) throw new Rejected(key); }
async function passwordKey(password,salt){
  requireThat(kdfInFlight<4,'tryLater');
  kdfInFlight++;
  try { return await derive(password,salt,32); }
  finally { kdfInFlight--; }
}

export function makeLobbies({send,now,statistics,maxRooms=roomLimit,maxRaces=raceLimit}){
  const rooms=new Map(), sessions=new Map(), directory=new Set();
  const admittingProfiles=new Set();
  function availableProfile(peer){
    if(!statistics)return true;
    return peer.profile && !admittingProfiles.has(peer.profile) && !queues.hasProfile(peer.profile)
      && ![...sessions.values()].some(member=>member.profile===peer.profile);
  }
  const seat=p=>({pid:p.pid,name:p.name,carModel:p.carModel,livery:p.livery});
  const activeCount=()=>[...rooms.values()].filter(r=>r.series || r.race && !r.race.closed).length;
  const queues=makeQueues({send,now,canMatch:()=>rooms.size<maxRooms && activeCount()<maxRaces,form:formSeries});
  function formSeries(mode,entries){
    const code=randomUUID();
    const room={code,queued:true,access:'privada',limit:4,mode,owner:null,players:[],race:null,touched:now()};
    rooms.set(code,room);
    for(const {peer,profile} of entries) attach(peer,room,profile,false);
    room.field=room.players.map(seat);
    restartSeries(room);
  }
  function restartSeries(room){
    room.series=makeSeries(room.queued?drawCircuits(Object.keys(courses),room.mode==='single'?1:4):room.plan);
    prepareRound(room);
  }
  function prepareRound(room){
    const series=room.series;
    room.circuitId=series.circuits[series.round];
    room.race=null;
    room.snapshot=null;
    series.phase='preparing';
    series.deadline=now()+45000;
    for(const player of room.players){player.ready=null;player.viewing=false;}
    publish(room,!room.queued);
  }
  function releaseSeries(room,reason){
    rooms.delete(room.code);
    for(const player of room.players){
      sessions.delete(player.token);
      if(player.peer)player.peer.member=null;
      send(player.peer,'queue-ended',{mode:room.mode,reason});
    }
  }
  function seriesState(room,series){
    const {id,phase,round,circuits,deadline,accepted,summary,completedRaceId}=series;
    return {id,phase,round:round+1,rounds:circuits.length,deadline,accepted:[...accepted],
      completedRaceId,raceId:phase==='racing'?room.race?.match.id:undefined,
      calendar:circuits,queued:Boolean(room.queued),...summary};
  }
  function abortPreparation(room){
    if(room.queued){releaseSeries(room,'queueLoadFailed');return;}
    room.series=null;
    room.race=null;
    room.snapshot=null;
    for(const player of room.players)send(player.peer,'error',{key:'queueLoadFailed'});
    publish(room);
  }
  function advanceSeries(room,time){
    const {series}=room;
    if(series.phase==='preparing'){
      const connected=room.players.filter(p=>p.peer);
      const everyoneReady=connected.length>0 && connected.every(p=>p.ready===room.circuitId);
      const originalFieldReady=connected.length===room.field.length;
      if(everyoneReady && (originalFieldReady || (!room.queued || series.round>0) && connected.length===room.players.length)){
        series.phase='racing';
        launch(room,room.field,connected);
      }else if(time>=series.deadline){
        const ready=connected.filter(p=>p.ready===room.circuitId);
        if(!ready.length || room.queued && series.round===0){
          abortPreparation(room);
        }else{
          series.phase='racing';
          launch(room,room.field,ready);
        }
      }
    }else if(series.phase==='between' && time>=series.deadline){
      series.round++;
      prepareRound(room);
    }else if(series.phase==='vote' && time>=series.deadline){
      releaseSeries(room,'queueVoteExpired');
    }else if(series.phase==='closed' && time>=series.deadline){
      releaseSeries(room,'queueVoteDisconnected');
    }
  }
  function finishSeriesRound(room){
    const {series}=room;
    series.results.push(room.snapshot.results.map(row=>({...row,pid:room.field[8-row.id].pid})));
    series.completedRaceId=room.race.match.id;
    series.summary=seriesResults(room.field,series.results,room.mode);
    for(const player of room.players)player.viewing=false;
    if(statistics && room.mode==='grandPrix' && series.round+1===series.circuits.length){
      const rows=series.summary.standings.filter(row=>series.profiles.has(row.pid))
        .map(row=>({...row,profile:series.profiles.get(row.pid)}));
      statistics.finishChampionship(series.id,rows,series.circuits.length);
    }
    if(series.round+1<series.circuits.length){
      series.phase='between';
      series.deadline=now()+12000;
    }else if(!room.queued){
      series.phase='final';
      series.deadline=now()+45000;
      room.completedSeries=series;
      room.series=null;
      room.circuitId=room.plan[0];
      for(const player of room.players)player.ready=null;
    }else if(series.withdrawn || room.players.some(p=>!p.peer)){
      series.phase='closed';
      series.deadline=now()+10000;
    }else{
      series.phase='vote';
      series.deadline=now()+30000;
    }
  }

  const list=()=>[...rooms.values()].filter(r=>r.access==='publica' && r.players.some(p=>p.peer))
    .map(r=>({code:r.code,host:r.players.find(p=>p.pid===r.owner)?.name ?? r.players[0].name,
      seats:r.players.length,limit:r.limit,racing:Boolean(r.series || r.race && !r.race.closed),circuitId:r.circuitId}));
  function broadcastDirectory(){
    const payload=list();
    for(const peer of directory)send(peer,'directory',payload);
  }
  function state(room,member){
    const final=room.completedSeries;
    const series=room.series ?? (final && member.dismissed!==final.id?final:null);
    return {code:room.code,access:room.access,owner:room.owner,circuitId:room.circuitId,
      limit:room.limit,mode:room.mode,plan:room.plan,series:series?seriesState(room,series):undefined,racing:Boolean(room.series || room.race && !room.race.closed),me:member.pid,
      players:room.players.map(p=>({pid:p.pid,name:p.name,carModel:p.carModel,connected:Boolean(p.peer),
        ready:p.ready===room.circuitId && Boolean(p.peer)}))};
  }
  function publish(room,listing=true){
    for(const member of room.players) send(member.peer,'room',state(room,member));
    if(listing)broadcastDirectory();
  }
  function sendMatch(room,member){
    const race=room.race;
    if(!race?.match.players.some(p=>p.pid===member.pid) || !member.viewing)return;
    send(member.peer,'match',race.match);
    send(member.peer,'snapshot',room.snapshot ?? race.snapshot(now()));
  }
  function finishRace(room){
    // Publish the final frame only after the stage and its championship have
    // been committed together. Capture viewers before advancing the series.
    const settle=()=>{
      room.recorder?.sample(room.snapshot);
      if(room.series?.phase==='racing')finishSeriesRound(room);
    };
    if(statistics)statistics.transaction(settle);
    else settle();
  }
  function remove(member){
    const room=member.room;
    if(room.series?.phase==='vote'){
      releaseSeries(room,'queueVoteDisconnected');
      return;
    }
    if(room.series)room.series.withdrawn=true;
    room.race?.retire(member.pid);
    sessions.delete(member.token);
    if(member.peer)member.peer.member=null;
    room.players=room.players.filter(p=>p!==member);
    if(!room.players.length){
      // The last departure can happen before the next simulation tick.
      if(room.race && !room.race.closed){
        room.race.advance(now());
        room.snapshot=room.race.snapshot(now());
        if(room.race.closed)finishRace(room);
        else room.recorder?.sample(room.snapshot);
      }
      rooms.delete(room.code);
    }
    else{
      if(room.owner===member.pid)room.owner=(room.players.find(p=>p.peer) ?? room.players[0]).pid;
      room.touched=now();
      publish(room,false);
    }
    if(!room.queued)broadcastDirectory();
  }
  function attach(peer,room,profile,notify=true){
    const member={...profile,profile:peer.profile,room,peer,pid:randomUUID(),token:token(),ready:null,viewing:false,dismissed:room.completedSeries?.id};
    peer.member=member;
    sessions.set(member.token,member);
    room.players.push(member);
    room.owner ??= member.pid;
    room.touched=now();
    send(peer,'session',{token:member.token});
    if(notify)publish(room);
  }
  function driverProfile(p){
    requireThat(cars.isCarModel(p.carModel) && typeof p.name==='string' && p.name.length<=24);
    const name=p.name.trim().replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim();
    requireThat(name.length>0);
    return {name,carModel:p.carModel,livery:paint.normalize(p.carModel,p.livery)};
  }
  const validControls = c=>c && [-1,0,1].includes(c.throttle) && [-1,0,1].includes(c.steer) && typeof c.drift==='boolean';
  async function receive(peer,type,p={}){
    try {
      if(type==='directory'){
        directory.add(peer);
        return send(peer,'directory',list());
      }
      if(type==='ping'){
        if(Number.isFinite(p.sent))send(peer,'pong',{sent:p.sent,serverTime:now()});
        return;
      }
      const member=peer.member;
      if(type==='queue-cancel'){queues.cancel(peer);return;}
      if(type==='queue-enter'){
        requireThat(!member && !peer.admitting && queueMode(p.mode));
        requireThat(availableProfile(peer),'profileBusy');
        queues.enqueue(peer,p.mode,driverProfile(p));
        return;
      }
      if(type==='resume'){
        if(member || peer.search || peer.admitting) return;
        const saved=typeof p.token==='string' && sessions.get(p.token);
        if(!saved || statistics && saved.profile!==peer.profile || (saved.expires && saved.expires<=now()))return send(peer,'expired');
        if(saved.peer && saved.peer!==peer){
          saved.peer.member=null;
          saved.peer.close(4001,'Session moved');
        }
        saved.peer=peer;
        saved.expires=null;
        saved.room.race?.clearInput(saved.pid);
        peer.member=saved;
        send(peer,'session',{token:saved.token});
        publish(saved.room);
        sendMatch(saved.room,saved);
        return;
      }
      if(type==='create' || type==='join'){
        requireThat(!member && !peer.search && !peer.admitting);
        requireThat(availableProfile(peer),'profileBusy');
        if(statistics)admittingProfiles.add(peer.profile);
        peer.admitting=true;
        try{
          const profile=driverProfile(p);
          if(type==='create'){
            requireThat(rooms.size<maxRooms,'tryLater');
            requireThat(validCircuit(p.circuitId) && validLimit(p.limit) && validMode(p.mode)
              && ['publica','privada'].includes(p.access));
            const salt=randomBytes(16);
            let secret=null;
            if(p.access==='privada'){
              requireThat(typeof p.password==='string' && p.password.length>=8 && p.password.length<=64,'invalidRoomPassword');
              secret=await passwordKey(p.password,salt);
            }
            if(peer.closed)return;
            requireThat(rooms.size<maxRooms,'tryLater');
            const code=(p.access==='privada'?'p':'r')+randomBytes(12).toString('hex');
            const room={code,access:p.access,limit:p.limit,mode:p.mode,circuitId:p.circuitId,salt,secret,
              owner:null,players:[],race:null,touched:now()};
            if(room.mode==='grandPrix'){room.plan=drawCircuits(Object.keys(courses),4);room.circuitId=room.plan[0];}
            rooms.set(code,room);
            attach(peer,room,profile);
            return;
          }
          const room=typeof p.code==='string' && rooms.get(p.code);
          requireThat(room && !room.queued,'roomNotFound');
          if(room.secret){
            requireThat(typeof p.password==='string' && p.password.length>=8 && p.password.length<=64,'invalidRoomPassword');
            requireThat(timingSafeEqual(room.secret,await passwordKey(p.password,room.salt)),'invalidRoomPassword');
          }
          if(peer.closed)return;
          requireThat(rooms.get(room.code)===room,'roomNotFound');
          requireThat(!room.series && (!room.race || room.race.closed),'roomAlreadyRacing');
          requireThat(room.players.length<room.limit,'roomFull');
          attach(peer,room,profile);
        }finally{peer.admitting=false;admittingProfiles.delete(peer.profile);}
        return;
      }
      requireThat(member);
      const room=member.room,race=room.race,racing=Boolean(race && !race.closed);
      if(type==='leave'){
        const voting=room.series?.phase==='vote';
        remove(member);
        if(!voting)send(peer,room.queued?'queue-ended':'left',{mode:room.mode,reason:'cancelled'});
        return;
      }
      if(type==='grand-prix-lobby'){
        if(room.completedSeries?.id===p.seriesId){member.dismissed=p.seriesId;publish(room,false);}
        return;
      }
      if(type==='queue-vote'){
        const series=room.series;
        if(series?.phase!=='vote' || p.seriesId!==series.id || typeof p.accept!=='boolean')return;
        if(now()>=series.deadline){releaseSeries(room,'queueVoteExpired');return;}
        if(!p.accept){releaseSeries(room,'queueVoteDeclined');return;}
        series.accepted.add(member.pid);
        if(series.accepted.size===4 && room.players.every(p=>p.peer))restartSeries(room);
        else publish(room,false);
        return;
      }
      if(type==='ready'){
        const previous=member.ready;
        if(p.circuitId===room.circuitId)member.ready=p.circuitId;
        if(previous!==member.ready)publish(room,false);
        return;
      }
      if(type==='configure'){
        requireThat(!room.series && room.owner===member.pid && !racing);
        const {circuitId=room.circuitId,limit=room.limit,mode=room.mode}=p;
        requireThat(validCircuit(circuitId) && validLimit(limit) && limit>=room.players.length && validMode(mode));
        if(p.plan!==undefined)requireThat(Array.isArray(p.plan) && p.plan.length===4 && p.plan.every(validCircuit));
        if(p.randomize!==undefined)requireThat(p.randomize===true && mode==='grandPrix');
        const plan=p.randomize?drawCircuits(Object.keys(courses),4):p.plan ?? room.plan
          ?? (mode==='grandPrix'?drawCircuits(Object.keys(courses),4):undefined);
        const next=mode==='grandPrix'?plan[0]:circuitId;
        if(room.circuitId!==next)for(const player of room.players)player.ready=null;
        Object.assign(room,{circuitId:next,plan,limit,mode,touched:now()});
        publish(room);
        return;
      }
      if(type==='start'){
        requireThat(!room.series && room.owner===member.pid && !racing && !room.queued);
        const field=room.players.filter(p=>p.peer);
        requireThat(field.length>=2 && field.every(p=>p.ready===room.circuitId),'waitingDrivers');
        requireThat(activeCount()<maxRaces,'tryLater');
        room.completedSeries=null;
        if(room.mode==='grandPrix'){
          room.field=field.map(seat);
          restartSeries(room);
        }else launch(room,field.map(seat),field);
        return;
      }
      if(!race || p.raceId!==race.match.id || !race.match.players.some(player=>player.pid===member.pid))return;
      if(type==='return' && room.queued){
        const mode=room.mode;
        remove(member);
        send(peer,'queue-ended',{mode,reason:'cancelled'});
        return;
      }
      if(type==='return'){
        race.retire(member.pid);
        member.viewing=false;
        send(peer,"returned",{raceId:race.match.id});
        publish(room,false);
      }
      if(type==='view'){member.viewing=true;sendMatch(room,member);}
      if(type==='retire')race.retire(member.pid);
      if(type==='recover')race.recover(member.pid,now());
      if(type==='input' && racing && member.viewing && Number.isSafeInteger(p.seq) && p.seq>0 && validControls(p.controls)){
        race.input(member.pid,p.seq,p.controls,now());
      }
      if(type==='lap-request' && member.viewing && now()>=(member.nextLap ?? 0)){
        member.nextLap=now()+2500;
        const best=room.best.get(member.pid);
        if(best)deliverLap(member,race.match.id,best);
      }
    }catch(error){
      if(!(error instanceof Rejected))console.error('Overdrive lobby command failed',type,error);
      send(peer,'error',{key:error instanceof Rejected?error.message:'tryLater'});
    }
  }
  function launch(room,field,ready=room.players){
    const match={id:randomUUID(),startEpoch:now()+4500,circuitId:room.circuitId,mode:room.mode,queued:Boolean(room.queued),players:field};
    room.best=new Map();
    room.race=createRace(match,(pid,lap)=>{
      room.best.set(pid,lap);
      room.recorder?.best(pid,lap);
      const player=room.players.find(p=>p.pid===pid);
      if(player?.viewing){
        player.nextLap=now()+2500;
        deliverLap(player,match.id,lap);
      }
    });
    if(statistics){
      const series=room.mode==='grandPrix'?room.series:null;
      if(series){
        series.profiles??=new Map();
        for(const p of ready)series.profiles.set(p.pid,p.profile);
      }
      room.recorder=trackRace(statistics,match,ready,series,()=>room.race.order());
    }
    for(const driver of field)if(!ready.some(p=>p.pid===driver.pid))room.race.retire(driver.pid);
    room.touched=now();
    room.snapshot=room.race.snapshot(now());
    room.nextFrame=now()+50;
    publish(room,!room.queued);
    for(const player of ready){player.viewing=true;sendMatch(room,player);}
  }
  function deliverLap(member,raceId,lap){
    const {time,model,sectors,samples}=lap;
    const id=8-member.room.race.match.players.findIndex(p=>p.pid===member.pid);
    for(let offset=0;offset<samples.length;offset+=256)
      send(member.peer,'lap-replay',{raceId,id,time,model,sectors,total:samples.length,offset,samples:samples.slice(offset,offset+256)});
  }
  function disconnect(peer){
    directory.delete(peer);
    queues.cancel(peer,false);
    const member=peer.member;
    if(!member || member.peer!==peer)return;
    member.room.race?.clearInput(member.pid);
    member.peer=null;
    if(member.room.series?.phase==='preparing')member.ready=null;
    if(member.room.series?.phase==='vote'){releaseSeries(member.room,'queueVoteDisconnected');return;}
    member.expires=now()+grace;
    publish(member.room);
  }
  function advance(){
    const time=now();
    for(const member of sessions.values()) if(member.expires && time>=member.expires)remove(member);
    for(const room of rooms.values()){
      if(room.completedSeries && time>=room.completedSeries.deadline){
        room.completedSeries=null;publish(room,false);
      }
      if(room.series && room.series.phase!=='racing'){advanceSeries(room,time);continue;}
      const race=room.race;
      if(race && !race.closed){
        race.advance(time);
        if(race.closed || time>=(room.nextFrame ?? 0)){
          room.nextFrame=time+50;
          room.snapshot=race.snapshot(time);
          const viewers=room.players.filter(player=>player.viewing);
          if(race.closed)finishRace(room);
          else room.recorder?.sample(room.snapshot);
          for(const player of viewers)send(player.peer,'snapshot',room.snapshot);
        }
        if(race.closed){
          room.touched=time;
          publish(room,!room.queued);
        }
      }else if(time-room.touched>lobbyTimeout){
        for(const player of [...room.players]){
          send(player.peer,'expired');
          remove(player);
        }
      }
    }
    queues.match();
  }
  return {receive,disconnect,advance};
}
