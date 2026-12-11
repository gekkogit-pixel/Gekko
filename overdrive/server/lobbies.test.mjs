import assert from 'node:assert/strict';
import test from 'node:test';
import {makeLobbies} from './lobbies.mjs';

function setup(){
  let time=10000;
  const lobby=makeLobbies({now:()=>time,send:(client,type,payload)=>client?.events.push({type,payload})});
  const peer=()=>({events:[],close(){this.closed=true;}});
  const last=(p,type)=>p.events.findLast(event=>event.type===type)?.payload;
  const create=(client,changes={})=>lobby.receive(client,'create',{
    name:'Owner',carModel:'agulha',access:'publica',mode:'single',limit:8,circuitId:'bosque',...changes,
  });
  const join=(client,code,name,password)=>lobby.receive(client,'join',{name,code,password,carModel:'azimute'});
  return {lobby,peer,last,create,join,advance(ms){time+=ms;lobby.advance();}};
}
test('A full field stays authoritative after an owner disconnects and can race again',async()=>{
  const {lobby,peer,last,create,join,advance}=setup();
  const players=Array.from({length:9},peer), [owner,guest]=players;
  await create(owner);
  const {code}=last(owner,'room');
  for(let i=1;i<players.length;i++)await join(players[i],code,'Driver '+i);
  assert.equal(last(guest,'room').players.length,8);
  assert.equal(last(players[8],'error').key,'roomFull');
  await lobby.receive(guest,'configure',{limit:8,circuitId:'helix',mode:'single'});
  assert.equal(last(guest,'error').key,'invalidRoomRequest');
  for(const player of players.slice(0,8))await lobby.receive(player,'ready',{circuitId:'bosque'});
  await lobby.receive(owner,'start');
  const match=last(guest,'match');
  assert.equal(match.players.length,8);
  await lobby.receive(guest,'snapshot',{raceId:match.id,raceClosed:true,cars:[]});
  advance(4500);
  const before=last(guest,'snapshot');
  await lobby.receive(guest,'input',{raceId:match.id,seq:1,controls:{throttle:1,steer:0,drift:false}});
  lobby.disconnect(owner);
  for(let i=0;i<20;i++)advance(50);
  const moved=last(guest,'snapshot');
  assert(moved.elapsed>before.elapsed);
  assert(!moved.raceClosed);
  const carId=8-match.players.findIndex(p=>p.pid===last(guest,'room').me);
  assert.notEqual(moved.cars.find(car=>car.id===carId).x,before.cars.find(car=>car.id===carId).x);
  const resume=peer();
  await lobby.receive(resume,'resume',{token:last(owner,'session').token});
  assert.equal(last(resume,'match').id,match.id);
  assert.equal(last(resume,'room').players.length,8);
  await lobby.receive(resume,'leave');
  assert.equal(last(guest,'room').owner,last(guest,'room').me);
  for(const player of players.slice(1,8))await lobby.receive(player,'retire',{raceId:match.id});
  advance(50);
  const completed=last(guest,'snapshot');
  assert(completed.raceClosed);
  assert.equal(completed.results.length,8);
  assert(completed.results.every(result=>result.time===null));
  await lobby.receive(guest,'return',{raceId:match.id});
  await lobby.receive(guest,'configure',{limit:7,circuitId:'helix',mode:'grandPrix'});
  assert.equal(last(guest,'room').mode,'grandPrix');
  await lobby.receive(guest,'start');
  assert.equal(last(guest,'match').id,match.id);
  await lobby.receive(guest,'configure',{limit:7,circuitId:'helix',mode:'single'});
  for(const player of players.slice(1,8))await lobby.receive(player,'ready',{circuitId:'helix'});
  await lobby.receive(guest,'start');
  assert.notEqual(last(guest,'match').id,match.id);
  assert.equal(last(guest,'room').code,code);
  assert.equal(last(guest,'match').circuitId,'helix');
});

test('Private lobbies require the password and expire after the last player disconnects',async()=>{
  const {lobby,peer,last,create,join,advance}=setup();
  const owner=peer(),guest=peer(),directory=peer();
  await create(owner,{access:'privada',password:'test-only-password'});
  const {code}=last(owner,'room');
  await lobby.receive(directory,'directory');
  assert.deepEqual(last(directory,'directory'),[]);
  await join(guest,code,'Guest','test-wrong-password');
  assert.equal(last(guest,'error').key,'invalidRoomPassword');
  await join(guest,code,'Guest','test-only-password');
  assert.equal(last(guest,'room').code,code);
  lobby.disconnect(owner);
  advance(12500);
  assert.equal(last(guest,'room').owner,last(guest,'room').me);
  lobby.disconnect(guest);
  advance(12500);
  const later=peer();
  await join(later,code,'Late driver','test-only-password');
  assert.equal(last(later,'error').key,'roomNotFound');
});
