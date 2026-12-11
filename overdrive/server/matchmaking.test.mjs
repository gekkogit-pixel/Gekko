import assert from 'node:assert/strict';
import test from 'node:test';
import {makeLobbies} from './lobbies.mjs';

function setup(){
  let clock=0;
  const server=makeLobbies({now:()=>clock,send:(peer,type,payload)=>peer?.events.push({type,payload})});
  const clients=Array.from({length:5},()=>({events:[]}));
  const group=clients.slice(0,4);
  const [a,b,c,d,e]=clients;
  const send=(peer,type,payload)=>server.receive(peer,type,payload);
  const messages=(peer,type)=>peer.events.filter(event=>event.type===type);
  const last=(peer,type)=>messages(peer,type).at(-1)?.payload;
  const enter=(peer,mode)=>send(peer,'queue-enter',{mode,name:'Pilot '+clients.indexOf(peer),carModel:'azimute'});
  function advance(ms=10){clock+=ms;server.advance();}
  async function start(){
    const room=last(a,'room');
    for(const peer of group)await send(peer,'ready',{circuitId:room.circuitId});
    advance();
    const match=last(a,'match');
    assert.equal(match.players.length,4);
    for(const peer of group)assert.deepEqual(last(peer,'match'),match);
    return match;
  }
  async function finish(match){
    for(const peer of group)await send(peer,'retire',{raceId:match.id});
    advance();
    return last(a,'room').series;
  }
  const vote=(peer,accept,id=last(a,'room').series.id)=>send(peer,'queue-vote',{seriesId:id,accept});
  return {a,b,c,d,e,group,enter,send,last,messages,advance,start,finish,vote,disconnect:server.disconnect};
}

test('Separate FIFO queues, cancellation, admission exclusivity and unanimous rematch',async()=>{
  const {a,b,c,d,e,group,enter,send,last,start,finish,vote}=setup();
  for(const peer of [a,b,c])await enter(peer,'single');
  await enter(a,'grandPrix');
  await enter(d,'grandPrix');
  assert.equal(last(a,'queue-search').count,3);
  assert.equal(last(d,'queue-search').count,1);
  await send(b,'queue-cancel');
  assert.equal(last(a,'queue-search').count,2);
  await send(d,'queue-cancel');
  await enter(d,'single');
  await enter(b,'single');
  assert.equal(last(a,'room').mode,'single');
  const match=await start();
  await enter(a,'grandPrix');
  assert.equal(last(a,'error').key,'invalidRoomRequest');
  await send(e,'join',{code:last(a,'room').code,name:'Other',carModel:'azimute'});
  assert.equal(last(e,'error').key,'roomNotFound');
  const series=await finish(match);
  for(const p of group.slice(0,3))await vote(p,true);
  await vote(a,true);
  assert.equal(last(a,'room').series.accepted.length,3);
  assert.equal(last(a,'match').id,match.id);
  await vote(group[3],true);
  const rematch=await start();
  assert.notEqual(last(a,'room').series.id,series.id);
  assert.notEqual(rematch.id,match.id);
  assert.deepEqual(rematch.players,match.players);
  await finish(rematch);
  await vote(a,true,series.id);
  assert.equal(last(a,'room').series.accepted.length,0);
  await vote(b,false);
  for(const p of group)assert.equal(last(p,'queue-ended').reason,'queueVoteDeclined');
});

test('Grand Prix prepares four distinct rounds and votes after the fourth',async()=>{
  const {a,group,enter,start,finish,advance,last,vote}=setup();
  for(const peer of group)await enter(peer,'grandPrix');
  const tracks=new Set();
  for(let round=1;round<=4;round++){
    const match=await start();
    tracks.add(match.circuitId);
    const series=await finish(match);
    assert.equal(series.round,round);
    assert.equal(series.phase,round===4?'vote':'between');
    if(round<4){
      await vote(a,true);
      assert.equal(last(a,'room').series.accepted.length,0);
      advance(12000);
    }
  }
  assert.equal(tracks.size,4);
  advance(30000);
  assert.equal(last(a,'queue-ended').reason,'queueVoteExpired');
  assert.equal(a.member,null);
});

test('Disconnects remove searches and cancel an already open rematch vote',async()=>{
  const {a,b,c,d,e,group,enter,start,finish,disconnect,last,vote}=setup();
  await enter(a,'single');await enter(e,'single');disconnect(e);
  assert.equal(last(a,'queue-search').count,1);
  for(const peer of [b,c,d])await enter(peer,'single');
  await finish(await start());
  await vote(a,true);
  disconnect(d);
  for(const p of group.slice(0,3)){
    assert.equal(last(p,'queue-ended').reason,'queueVoteDisconnected');
    assert.equal(p.member,null);
  }
});

