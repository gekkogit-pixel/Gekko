import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {openStatistics,trackRace} from './statistics.mjs';
import {profileTickets} from './profile.mjs';
import {makeLobbies} from './lobbies.mjs';
import {seriesResults} from './championship.mjs';

const participants=['Ada','Bob','Cris','Dani'].map((profile,i)=>({profile,pid:'seat'+i,name:'Driver',carModel:'agulha'}));
const calendar=['bosque','helix','serpentina','basalto'];
function race(store,source,mode,circuit,round,seriesId){
  const match={id:[source,mode,circuit,round].join('-'),startEpoch:123000,queued:source==='queue',players:participants,circuitId:circuit,mode};
  const series=mode==='grandPrix'?{id:seriesId,round}:null;
  const recorder=trackRace(store,match,participants,series,()=>[8,7,6,5]);
  recorder.best('seat0',{time:24.755});
  recorder.best('seat0',{time:28.99});
  const results=participants.map((p,i)=>({id:8-i,pid:p.pid,place:i+1,time:i===3?null:55+i}));
  const snapshot={raceClosed:true,elapsed:60,results,cars:results.map(row=>({
    id:row.id,finishedAt:row.time,retiredAt:row.time===null?30:null
  }))};
  recorder.sample(snapshot);
  recorder.sample(snapshot);
  return results;
}

test('Server ledger survives reopening, separates four formats, and counts each official result once',t=>{
  const dir=mkdtempSync(join(tmpdir(),'overdrive-stats-')),file=join(dir,'stats.sqlite');
  let store=openStatistics(file);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  for(const source of ['lobby','queue']){
    race(store,source,'single',source==='lobby'?'bosque':'helix',0);
    const id=source+'-series';
    const stages=calendar.map((c,i)=>race(store,source,'grandPrix',c,i,id));
    const rows=seriesResults(participants,stages,'grandPrix').standings.map(row=>({
      ...row,profile:participants.find(p=>p.pid===row.pid).profile
    }));
    store.finishChampionship(id,rows,4);
    store.finishChampionship(id,rows,4);
    // Re-delivering an entire result cannot add time or another start.
    race(store,source,'grandPrix',calendar[0],0,id);
  }
  store.close();
  store=openStatistics(file);
  const winner=store.read('Ada'),second=store.read('Bob'),last=store.read('Dani');
  assert.equal(winner.overall.length,4);
  for(const source of ['lobby','queue']){
    const races=winner.overall.find(x=>x.source===source && x.mode==='grandPrix');
    assert.deepEqual([races.starts,races.finishes,races.wins,races.podiums,races.average,races.timeMs],[4,4,4,4,1,220000]);
    assert.equal(winner.tracks.filter(x=>x.source===source && x.mode==='grandPrix').length,4);
    assert(winner.tracks.every(x=>x.bestLapMs===24755));
    const championship=winner.championships.find(x=>x.source===source);
    assert.deepEqual([championship.starts,championship.finishes,championship.wins,championship.podiums,championship.average],[1,1,1,1,1]);
    assert.equal(second.championships.find(x=>x.source===source).average,2);
    assert.equal(last.championships.find(x=>x.source===source).average,null);
  }
  assert(second.overall.every(x=>x.wins===0 && x.average===2 && x.podiums===x.starts));
  assert(last.overall.every(x=>x.wins===0 && x.podiums===0 && x.retired===x.starts && x.timeMs===30000*x.starts));
  assert.deepEqual(store.read('unknown'),{overall:[],tracks:[],championships:[]});
});

test('Admission tickets expire, are single use and retain a stable identity independent of room and name',()=>{
  let time=0;
  const tickets=profileTickets(()=>time),credential=randomBytes(32).toString('base64url');
  const first=tickets.issue(credential),profile=tickets.consume(first);
  assert(profile && profile!==credential);
  assert.equal(tickets.consume(first),null);
  assert.equal(tickets.consume(tickets.issue(credential)),profile);
  const late=tickets.issue(credential);
  time+=30000;
  assert.equal(tickets.consume(late),null);
  assert.notEqual(tickets.consume(tickets.issue(randomBytes(32).toString('base64url'))),profile);
});

test('One profile can enter only once, secure resume, and the final departure saves its retirement',async t=>{
  const statistics=openStatistics(':memory:');t.after(()=>statistics.close());
  let time=1000;
  const server=makeLobbies({statistics,now:()=>time,send:(p,type,data)=>p?.events.push([type,data])});
  const client=profile=>({profile,events:[]}),a=client('same'),duplicate=client('same'),b=client('other');
  const data=(p,type)=>p.events.findLast(e=>e[0]===type)?.[1];
  const send=(p,type,payload)=>server.receive(p,type,payload);
  const profile={name:'Same nickname',carModel:'agulha'};
  await send(a,'queue-enter',{...profile,mode:'single'});
  await send(duplicate,'queue-enter',{...profile,mode:'grandPrix'});
  assert.equal(data(duplicate,'error').key,'profileBusy');
  await send(a,'queue-cancel');
  await send(a,'create',{...profile,limit:3,circuitId:'helix',access:'publica',mode:'single'});
  const {code}=data(a,'room');
  await send(b,'resume',{token:data(a,'session').token});
  assert(b.events.some(([type])=>type==='expired'));
  await send(b,'join',{...profile,code});
  for(const p of [a,b])await send(p,'ready',{circuitId:'helix'});
  await send(a,'start');
  const {id}=data(a,'match');
  await send(a,'statistics',{wins:999,raceId:id});
  await send(a,'leave');await send(b,'leave');server.advance();
  for(const p of [a,b]){
    const rows=statistics.read(p.profile).overall;
    assert.deepEqual(rows.map(r=>[r.starts,r.finishes,r.retired,r.wins]),[[1,0,1,0]]);
  }
});

