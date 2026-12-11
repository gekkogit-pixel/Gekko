import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {drawCircuits} from './championship.mjs';
import {makeLobbies} from './lobbies.mjs';

const {scoreChampionship,grandPrixPoints}=createRequire(import.meta.url)('../../public/volta-rapida/championship-points.js');
const field=[{pid:'a',name:'A'},{pid:'b',name:'B'}];
function score(a,b){
  return scoreChampionship(field,a.map(([pa,ta],i)=>[
    {...field[0],place:pa,time:ta},
    {...field[1],place:b[i][0],time:b[i][1]},
  ]));
}
const ranks=places=>places.map(place=>[place,place===8?null:100]);

test('Grand Prix score awards the configured points and excludes DNFs',()=>{
  const all=Array.from({length:8},(_,i)=>({pid:String(i),name:String(i)}));
  const race=all.map((driver,i)=>({...driver,place:i+1,time:i===4?null:60+i}));
  const {rounds,standings}=scoreChampionship(all,[race]);
  assert.deepEqual(grandPrixPoints,[10,8,6,5,4,3,2,1]);
  assert.deepEqual(rounds[0].map(driver=>driver.points),[10,8,6,5,0,3,2,1]);
  assert.equal(standings[7].pid,'4');
  assert.equal(scoreChampionship(all,[race],[99]).standings[0].points,99);
});

test('Ties compare wins, seconds, thirds, all later places and complete championship time',()=>{
  for(const [a,b] of [
    [[1,4,4,8],[2,3,3,8]],
    [[2,2,5,8],[3,3,2,8]],
    [[3,3,3,7],[4,4,5,3]],
    [[4,4,7,7],[5,5,6,6]],
  ]){
    const {standings}=score(ranks(a),ranks(b));
    assert.equal(standings[0].points,standings[1].points);
    assert.equal(standings[0].pid,'a');
    assert.deepEqual(standings.map(row=>row.place),[1,2]);
  }
  const first=[[1,120],[2,120],[1,120],[2,120]];
  const second=[[2,110],[1,110],[2,110],[1,110]];
  assert.equal(score(first,second).standings[0].pid,'b');
  // Comparable placings, but neither driver has a complete time.
  const incomplete=score([[1,120],[2,120],[3,120],[7,null]],[[2,110],[3,110],[1,110],[8,null]]);
  assert.deepEqual(incomplete.standings.map(row=>row.place),[1,1]);
});

test('A draw consumes every circuit in its pool before repeating',()=>{
  for(const routes of [['a'],['a','b'],['a','b','c'],['a','b','c','d','e']]){
    for(let i=0;i<12;i++){
      const drawn=drawCircuits(routes,4);
      assert.equal(drawn.length,4);
      const expected=Math.min(4,routes.length);
      assert.equal(new Set(drawn.slice(0,expected)).size,expected);
      if(routes.length===2)assert.equal(new Set(drawn.slice(2)).size,2);
      if(routes.length>1)assert(drawn.every((id,j)=>j===0 || id!==drawn[j-1]));
    }
  }
});

test('Lobby Grand Prix preserves the ordered plan and roster through a driver leaving, then returns to the original lobby',async()=>{
  let now=1e4;
  const lobby=makeLobbies({now:()=>now,send:(peer,type,payload)=>peer?.events.push({type,payload})});
  const [host,guest,departing,outside]=Array.from({length:4},()=>({events:[]}));
  const send=(peer,type,payload)=>lobby.receive(peer,type,payload);
  const latest=(peer,type)=>peer.events.findLast(e=>e.type===type)?.payload;
  const advance=(ms=1)=>{now+=ms;lobby.advance();};
  await send(host,'create',{name:'Owner',carModel:'agulha',access:'publica',mode:'single',limit:8,circuitId:'bosque'});
  const {code}=latest(host,'room');
  for(const [i,p] of [guest,departing].entries())await send(p,'join',{name:'Guest '+i,carModel:'pingo',code});
  await send(host,'configure',{mode:'grandPrix',randomize:true});
  assert.equal(new Set(latest(guest,'room').plan).size,4);
  const plan=['bosque','helix','serpentina','basalto'];
  await send(host,'configure',{plan});
  await send(guest,'configure',{plan:[...plan].reverse()});
  assert.equal(latest(guest,'error').key,'invalidRoomRequest');
  assert.deepEqual(latest(guest,'room').plan,plan);
  for(const p of [host,guest,departing])await send(p,'ready',{circuitId:plan[0]});
  await send(host,'start');
  await send(outside,'join',{name:'Late',carModel:'lotus',code});
  assert.equal(latest(outside,'error').key,'roomAlreadyRacing');
  for(let n=0;n<4;n++){
    const present=n===0?[host,guest,departing]:[host,guest];
    for(const p of present)await send(p,'ready',{circuitId:plan[n]});
    advance();
    const match=latest(guest,'match');
    assert.equal(match.circuitId,plan[n]);
    assert.equal(match.players.length,3);
    if(!n){
      lobby.disconnect(departing);
      advance(12500);
      assert.equal(latest(guest,'snapshot').raceClosed,false);
    }
    for(const p of [host,guest])await send(p,'retire',{raceId:match.id});
    advance();
    const round=latest(guest,'room').series;
    assert.equal(round.round,n+1);
    assert.equal(round.phase,n===3?'final':'between');
    assert.equal(round.latestRound.length,3);
    assert(round.latestRound.every(row=>row.points===0 && row.time===null));
    if(n<3)advance(12000);
  }
  const final=latest(host,'room').series;
  await send(host,'grand-prix-lobby',{seriesId:final.id});
  assert.equal(latest(host,'room').code,code);
  assert.equal(latest(host,'room').series,undefined);
  assert.equal(latest(guest,'room').series.phase,'final');
  await send(host,'configure',{plan:[...plan].reverse()});
  assert.deepEqual(latest(host,'room').plan,[...plan].reverse());
  advance(45000);
  assert.equal(latest(guest,'room').series,undefined);
});
