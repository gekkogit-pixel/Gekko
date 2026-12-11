import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';

// A ledger entry belongs to one official start. Retransmissions, reconnections
// and repeated result screens address the same entry.
export function openStatistics(filename){
  if(filename!==':memory:')mkdirSync(dirname(filename),{recursive:true});
  const db=new DatabaseSync(filename);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS championships(
      id TEXT PRIMARY KEY, source TEXT NOT NULL, started_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS championship_drivers(
      championship TEXT NOT NULL REFERENCES championships(id), profile TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0, place INTEGER,
      PRIMARY KEY(championship,profile)
    );
    CREATE INDEX IF NOT EXISTS championship_profile ON championship_drivers(profile);
    CREATE TABLE IF NOT EXISTS races(
      id TEXT PRIMARY KEY, source TEXT NOT NULL CHECK(source IN ('lobby','queue')),
      mode TEXT NOT NULL CHECK(mode IN ('single','grandPrix')), circuit TEXT NOT NULL,
      started_at INTEGER NOT NULL, championship TEXT REFERENCES championships(id), stage INTEGER
    );
    CREATE TABLE IF NOT EXISTS race_drivers(
      race TEXT NOT NULL REFERENCES races(id), profile TEXT NOT NULL, vehicle TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','finished','retired','interrupted')),
      place INTEGER, elapsed_ms INTEGER NOT NULL DEFAULT 0, best_lap_ms INTEGER,
      PRIMARY KEY(race,profile)
    );
    CREATE INDEX IF NOT EXISTS race_profile ON race_drivers(profile);
    UPDATE race_drivers SET status='interrupted' WHERE status='active';
  `);
  const championship=db.prepare('INSERT INTO championships VALUES(?,?,?) ON CONFLICT DO NOTHING');
  const championEntry=db.prepare('INSERT INTO championship_drivers(championship,profile) VALUES(?,?) ON CONFLICT DO NOTHING');
  const race=db.prepare('INSERT INTO races VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING');
  const entry=db.prepare('INSERT INTO race_drivers(race,profile,vehicle) VALUES(?,?,?) ON CONFLICT DO NOTHING');
  const update=db.prepare(`UPDATE race_drivers SET status=?,place=?,elapsed_ms=max(elapsed_ms,?)
    WHERE race=? AND profile=? AND status='active'`);
  const lap=db.prepare(`UPDATE race_drivers SET best_lap_ms=? WHERE race=? AND profile=?
    AND (best_lap_ms IS NULL OR best_lap_ms>?)`);
  const standing=db.prepare('UPDATE championship_drivers SET completed=?,place=? WHERE championship=? AND profile=?');
  let writing=false;
  function atomic(work){
    if(writing){work();return;}
    db.exec('BEGIN IMMEDIATE');
    writing=true;
    try{work();db.exec('COMMIT');}catch(error){db.exec('ROLLBACK');throw error;}
    finally{writing=false;}
  }
  function begin(match,participants,series){
    const source=match.queued?'queue':'lobby';
    const start=Math.round(match.startEpoch);
    atomic(()=>{
      if(series)championship.run(series.id,source,start);
      race.run(match.id,source,match.mode,match.circuitId,start,series?.id??null,series?series.round+1:null);
      for(const {profile,carModel} of participants){
        if(series)championEntry.run(series.id,profile);
        entry.run(match.id,profile,carModel);
      }
    });
  }
  function recordLap(raceId,profile,seconds){
    if(!Number.isFinite(seconds) || seconds<=0)return;
    const ms=Math.max(1,Math.round(seconds*1000));
    lap.run(ms,raceId,profile,ms);
  }
  function timing(raceId,rows){
    if(!rows.length)return;
    atomic(()=>{
      for(const {profile,status,place,elapsed} of rows)
        update.run(status,place,Math.round(elapsed*1000),raceId,profile);
    });
  }
  function finishChampionship(id,rows,rounds){
    atomic(()=>{
      for(const {profile,place,completed} of rows){
        // A championship classification requires at least one classified finish.
        standing.run(Number(completed===rounds),completed>0?place:null,id,profile);
      }
    });
  }
  const totals=`count(*) AS starts,count(place) AS finishes,
    sum(CASE WHEN place=1 THEN 1 ELSE 0 END) AS wins,
    sum(CASE WHEN place<=3 THEN 1 ELSE 0 END) AS podiums,
    avg(place) AS average,sum(status='retired') AS retired,
    sum(elapsed_ms) AS timeMs,min(best_lap_ms) AS bestLapMs`;
  const base=' FROM race_drivers JOIN races ON races.id=race_drivers.race WHERE profile=? GROUP BY source,mode';
  const overall=db.prepare('SELECT source,mode,'+totals+base);
  const tracks=db.prepare('SELECT source,mode,circuit,'+totals+base+',circuit');
  const grandsPrix=db.prepare(`SELECT source,count(*) AS starts,sum(completed) AS finishes,
    count(CASE WHEN place=1 THEN 1 END) AS wins,count(CASE WHEN place<=3 THEN 1 END) AS podiums,
    avg(place) AS average FROM championship_drivers JOIN championships ON championships.id=championship
    WHERE profile=? GROUP BY source`);
  function read(profile){
    return {overall:overall.all(profile),tracks:tracks.all(profile),championships:grandsPrix.all(profile)};
  }
  return {begin,recordLap,timing,finishChampionship,read,transaction:atomic,close:()=>db.close()};
}

// Only authoritative simulation snapshots reach this recorder. Checkpoint time
// sparingly during long races; persist a finish or retirement on its first tick.
export function trackRace(store,match,participants,series,officialOrder){
  store.begin(match,participants,series);
  const profiles=new Map(participants.map(p=>[p.pid,p.profile]));
  const active=new Map(match.players.flatMap((p,i)=>profiles.has(p.pid)?[[8-i,profiles.get(p.pid)]]:[]));
  let checkpoint=15;
  function sample(snapshot){
    if(!active.size)return;
    const due=snapshot.elapsed>=checkpoint;
    let order;
    const rows=[];
    for(const car of snapshot.cars){
      const profile=active.get(car.id);
      if(!profile)continue;
      const finished=Number.isFinite(car.finishedAt), retired=Number.isFinite(car.retiredAt)||snapshot.raceClosed;
      if(!finished && !retired && !due)continue;
      let place=null;
      if(finished){
        order??=snapshot.results?.map(row=>row.id)??officialOrder();
        place=order.indexOf(car.id)+1;
      }
      rows.push({id:car.id,profile,status:finished?'finished':retired?'retired':'active',
        elapsed:car.finishedAt??car.retiredAt??snapshot.elapsed,place});
    }
    store.timing(match.id,rows);
    for(const row of rows)if(row.status!=='active')active.delete(row.id);
    if(due)checkpoint=snapshot.elapsed+15;
  }
  function best(pid,lap){if(profiles.has(pid))store.recordLap(match.id,profiles.get(pid),lap.time);}
  return {sample,best};
}

