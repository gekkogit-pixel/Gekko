/* Race formats and per-circuit personal replays. Ghosts never enter the simulated field. */
var OverdriveSolo = (() => {
  const trialLaps = 3;
  const recordKey = track => 'overdrive.time-trial.v1.' + track;
  const eliminationLaps = entrants => 2 + Math.floor((entrants - 2) / 2);
  const round = (n, precision) => Math.round(n * precision) / precision;

  function validLap(lap) {
    if (!lap || !Number.isFinite(lap.time) || lap.time <= 0 || typeof lap.model !== 'string' ||
        !Array.isArray(lap.sectors) || lap.sectors.length !== 3 ||
        !lap.sectors.every(n => Number.isFinite(n) && n > 0) ||
        Math.abs(lap.sectors.reduce((a,b)=>a+b,0)-lap.time)>.002 ||
        !Array.isArray(lap.samples) || lap.samples.length < 2 || lap.samples.length > 8200) return false;
    let last = -1;
    for (const p of lap.samples) {
      if (!Array.isArray(p) || p.length !== 7 || !p.every(Number.isFinite) || p[0] < last) return false;
      last = p[0];
    }
    return lap.samples[0][0] === 0 && Math.abs(last-lap.time) <= .002;
  }

  function storedBest(track) {
    try {
      const lap=JSON.parse(localStorage.getItem(recordKey(track)));
      return validLap(lap) ? lap : null;
    } catch { return null; }
  }

  const pending=new Map();
  function readBest(track) {
    const stored=storedBest(track), queued=pending.get(track);
    return queued && (!stored || queued.time<stored.time) ? queued : stored;
  }

  function storeBest(track,lap,onFailure) {
    const queued=pending.get(track);
    if(queued && queued.time<=lap.time)return;
    pending.set(track,lap);
    const write=()=>{
      try {
        const best=storedBest(track);
        if(!best || lap.time<best.time)localStorage.setItem(recordKey(track),JSON.stringify(lap));
      } catch { onFailure?.(); }
      finally { if(pending.get(track)===lap)pending.delete(track); }
    };
    // Two open races in the same browser can finish on the same tick.
    if(globalThis.navigator?.locks) navigator.locks.request(recordKey(track),write).catch(write);
    else write();
  }

  // Time, position, heading, wheel angle and distance along this lap.
  function pose(t, x, y, car, distance, jump = false) {
    return [round(t,1000), round(x,10), round(y,10), round(car.a,1000),
      round(car.steeringAngle || 0,1000), round(distance,10), Number(jump)];
  }

  function ghostAt(lap, t) {
    if (!lap || t < 0 || t > lap.time) return null;
    const samples = lap.samples;
    let lo = 0, hi = samples.length - 1;
    while (lo + 1 < hi) {
      const m = (lo + hi) >>> 1;
      if (samples[m][0] <= t) lo = m; else hi = m;
    }
    const a = samples[lo], b = samples[hi];
    const f = b[6] ? Number(t >= b[0]) : Math.min(1,Math.max(0,(t-a[0])/(b[0]-a[0] || 1)));
    const mix = i => a[i] + f*(b[i]-a[i]);
    const turn = Math.atan2(Math.sin(b[3]-a[3]),Math.cos(b[3]-a[3]));
    return {x:mix(1), y:mix(2), a:a[3]+f*turn, steeringAngle:mix(4), progress:mix(5),
      carModel:lap.model, livery:lap.livery, lapGhost:true};
  }

  function createLapRecorder(track, car, gates, length, {maxLaps=Infinity, trialClock=false, onRemoteBest}={}) {
    const ends = [Math.round(gates/3),Math.round(2*gates/3),gates];
    const recorder = {best:onRemoteBest ? null : readBest(track), reference:null, started:null, laps:[], split:null,
      storageFailed:false, ghost:time => recorder.started===null ? null : ghostAt(recorder.reference,time-recorder.started)};
    let samples = [], sectors = [], highestGate = -1, interval = .05;
    function open(at, x, y) {
      recorder.started = at;
      recorder.reference = recorder.best;
      samples = [pose(0,x,y,car,0)];
      sectors = [];
      interval = .05;
    }
    function save(time) {
      const candidate = {time,model:car.carModel,livery:car.livery,sectors:[...sectors],samples};
      const disk = onRemoteBest ? null : readBest(track);
      if (disk && (!recorder.best || disk.time < recorder.best.time)) recorder.best = disk;
      const record = !recorder.best || time < recorder.best.time;
      if (record) {
        recorder.best = candidate;
        recorder.storageFailed=false;
        if(onRemoteBest) onRemoteBest(candidate);
        else storeBest(track,candidate,()=>{recorder.storageFailed=true;});
      }
      recorder.laps.push({time,sectors:[...sectors],record});
    }
    car.onTimingGate = (gate, at, x, y) => {
      if (gate <= highestGate || recorder.laps.length >= maxLaps) return;
      highestGate = gate;
      if (gate === 0) {
        if(trialClock) car.lapStartedAt=at;
        open(at,x,y);
        return;
      }
      if (recorder.started === null) return;
      const localGate = (gate-1)%gates+1, sector = ends.indexOf(localGate);
      if (sector < 0) return;
      const total = at-recorder.started, segment = total-sectors.reduce((a,b)=>a+b,0);
      sectors.push(segment);
      const reference = recorder.reference;
      recorder.split = {sector:sector+1,time:segment,delta:reference ? segment-reference.sectors[sector] : null};
      if (sector !== 2) return;
      samples.push(pose(total,x,y,car,length));
      save(total);
      if (recorder.laps.length < maxLaps) open(at,x,y);
    };
    recorder.sample = (time, jump = false) => {
      if (recorder.started === null || recorder.laps.length >= maxLaps) return;
      const t = time-recorder.started;
      if (!jump && t-samples[samples.length-1][0] < interval) return;
      // Bound storage for very long attempts, retaining the finish-line sample and recoveries.
      if (samples.length >= 8100) {
        samples = samples.filter((p,i) => !(i%2) || p[6] || samples[i+1]?.[6]);
        if (samples.length >= 8100) samples = samples.filter((_,i)=>!(i%2));
        interval *= 2;
      }
      samples.push(pose(t,car.x,car.y,car,car.progress-recorder.laps.length*length,jump));
    };
    car.lapRecorder=recorder;
    return recorder;
  }

  function createTrial(track,car,gates,length){
    return createLapRecorder(track,car,gates,length,{maxLaps:trialLaps,trialClock:true});
  }

  function createElimination(entrants, gates) {
    // Put the duel's finish on the start stripe for either odd or even grids.
    const laps = eliminationLaps(entrants);
    const event = {remaining:entrants, next:entrants>2 ? laps-1-(entrants-3)/2 : null, last:null};
    event.step = (drivers, time) => {
      const field = drivers.filter(d=>!isRetired(d));
      // A voluntary retirement already removed one competitor. Skip that cut
      // so the scheduled final lap still starts at the finish stripe.
      if (event.next !== null && field.length < event.remaining) event.next += (event.remaining-field.length)/2;
      event.remaining = field.length;
      if (field.length <= 2) event.next = null;
      if (field.length === 1 && !raceTerminal(field[0])) { field[0].finishedAt = time; return; }
      if (event.next === null || !field.some(d=>d.routeGate >= Math.round(event.next*gates))) return;
      const out = raceOrder(field).at(-1);
      out.eliminated = true;
      retireDriver(out,time);
      event.remaining--;
      event.last = {driver:out,at:time};
      event.next = event.remaining > 2 ? event.next+.5 : null;
    };
    return event;
  }
  return {trialLaps,eliminationLaps,readBest,validLap,storeBest,createLapRecorder,createTrial,createElimination};
})();
if (typeof module !== 'undefined') module.exports = OverdriveSolo;
