import {randomInt,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';

const {scoreChampionship}=createRequire(import.meta.url)('../../public/volta-rapida/championship-points.js');

export function drawCircuits(catalog, count=4){
  const unique=[...new Set(catalog)];
  if(!unique.length)throw new Error('No circuits available');
  const calendar=[];
  while(calendar.length<count){
    const pool=[...unique];
    if(pool.length>1 && calendar.length){
      // A fresh pool permits repeats, but avoid visiting the same circuit twice in a row.
      const previous=pool.indexOf(calendar.at(-1));
      const next=randomInt(pool.length-1);
      calendar.push(pool.splice(next>=previous?next+1:next,1)[0]);
    }
    while(pool.length && calendar.length<count)
      calendar.push(pool.splice(randomInt(pool.length),1)[0]);
  }
  return calendar;
}

export function makeSeries(calendar){
  return {id:randomUUID(),circuits:[...calendar],round:0,phase:'preparing',deadline:0,
    results:[],summary:{standings:[],latestRound:[]},accepted:new Set(),withdrawn:false};
}

export function seriesResults(field,results,mode){
  if(mode==='single')return {standings:[],latestRound:results.at(-1)};
  const {rounds,standings}=scoreChampionship(field,results);
  return {standings,latestRound:rounds.at(-1)};
}

