import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import WebSocket from 'ws';

test('Eight live WebSockets share the authoritative clock, field and results', {timeout:35000}, async t=>{
  const processServer=spawn(process.execPath,[fileURLToPath(new URL('./run.mjs',import.meta.url))],{
    env:{...process.env,PORT:'0',OVERDRIVE_STATS_DB:':memory:',OVERDRIVE_HOST:'127.0.0.1',OVERDRIVE_SITE_ORIGINS:'http://127.0.0.1:8785'},
  });
  t.after(()=>processServer.kill());
  const [log]=await once(processServer.stdout,'data');
  const endpoint='ws://'+String(log).trim().split(' ').at(-1)+'/v1';
  const clients=[];
  t.after(()=>clients.forEach(peer=>peer.terminate()));
  async function connect(credential=randomBytes(32).toString('base64url')){
    const ticketUrl=endpoint.replace('ws://','http://')+'/profile-ticket';
    const response=await fetch(ticketUrl,{method:'POST',headers:{Authorization:'Bearer '+credential}});
    assert.equal(response.status,200);
    const {ticket}=await response.json();
    const socket=new WebSocket(endpoint,{origin:'http://127.0.0.1:8785'}),packets=[];
    clients.push(socket);
    socket.on('message',message=>packets.push(JSON.parse(message)));
    await once(socket,'open');
    socket.send(JSON.stringify({type:'identify',payload:{ticket}}));
    return {credential,socket,send:(type,payload)=>socket.send(JSON.stringify({type,payload})),
      async until(type,match=()=>true){
        for(let attempt=0;attempt<400;attempt++){
          const packet=packets.find(entry=>entry.type===type && match(entry.payload));
          if(packet)return packet.payload;
          await new Promise(resolve=>setTimeout(resolve,20));
        }
        throw new Error('Missing packet: '+type);
      }};
  }
  const field=await Promise.all(Array.from({length:8},()=>connect()));
  const [owner,guest]=field;
  owner.send('create',{name:'Owner',access:'publica',circuitId:'bosque',limit:8,mode:'single',carModel:'azimute'});
  const {code}=await owner.until('room');
  await Promise.all(field.slice(1).map(async (peer,i)=>{
    peer.send('join',{code,name:'Player '+i,carModel:'fresta'});
    await peer.until('room');
  }));
  await owner.until('room',room=>room.players.length===8);
  for(const peer of field)peer.send('ready',{circuitId:'bosque'});
  await owner.until('room',room=>room.players.every(p=>p.ready));
  owner.send('start');
  const matches=await Promise.all(field.map(peer=>peer.until('match')));
  assert(matches.every(match=>match.id===matches[0].id && match.startEpoch===matches[0].startEpoch));
  const raceId=matches[0].id;
  const session=await owner.until('session');
  owner.socket.terminate();
  await guest.until('room',room=>room.players.some(p=>!p.connected));
  const resumed=await connect(owner.credential);
  resumed.send('resume',{token:session.token});
  assert.equal((await resumed.until('match')).id,raceId);
  const racing=await guest.until('snapshot',snapshot=>snapshot.elapsed>.2);
  assert.equal(racing.cars.length,8);
  for(const peer of [resumed,...field.slice(1)])peer.send('retire',{raceId});
  const results=await Promise.all([resumed,...field.slice(1)].map(peer=>peer.until('snapshot',s=>s.raceClosed)));
  for(const state of results)assert.deepEqual(state.results,results[0].results);
  resumed.send('statistics',{wins:1000,profile:guest.credential});
  const report=await resumed.until('statistics');
  assert.deepEqual(report.overall.map(s=>[s.source,s.starts,s.retired,s.wins]),[['lobby',1,1,0]]);
  assert(report.overall[0].timeMs>=200);
  assert.equal(report.tracks[0].circuit,'bosque');
  assert.equal(report.championships.length,0);
});
