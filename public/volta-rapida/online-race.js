/* The dedicated service owns timing, the field and results. This client only predicts presentation. */
const onlineRace = (() => {
  const step=1/60, idle={throttle:0,steer:0,drift:false};
  let port,match,field,receivedFrame,startAt,serverStartEpoch,clockOffset,snapshotAt;
  let lastInput='',sentAt=0,inputSeq=0,retirement=null;
  const lobbyButton=document.querySelector('#online-lobby');
  lobbyButton.onclick=returnHome;
  const replayChunkSize=256;
  let incomingReplay=null,localBestTime=Infinity,nextReplayRequest=0;

  function receiveLapPart(part){
    if(!match || part?.raceId!==match.id || part.id!==car.id || part.model!==car.carModel ||
       !Number.isFinite(part.time) || part.time<=0 || part.time>=localBestTime ||
       !Number.isSafeInteger(part.total) || part.total<2 || part.total>8200 ||
       !Number.isSafeInteger(part.offset) || part.offset<0 || part.offset>=part.total || part.offset%replayChunkSize ||
       !Array.isArray(part.sectors) || part.sectors.length!==3 || !Array.isArray(part.samples) ||
       part.samples.length!==Math.min(replayChunkSize,part.total-part.offset))return;
    if(!incomingReplay || part.time<incomingReplay.time){
      incomingReplay={time:part.time,total:part.total,chunks:new Map()};
    }
    if(incomingReplay.time!==part.time || incomingReplay.total!==part.total)return;
    incomingReplay.chunks.set(part.offset,part.samples);
    if(incomingReplay.chunks.size!==Math.ceil(part.total/replayChunkSize))return;
    const samples=[];
    for(let offset=0;offset<part.total;offset+=replayChunkSize)samples.push(...incomingReplay.chunks.get(offset));
    incomingReplay=null;
    const lap={time:part.time,model:part.model,livery:car.livery,sectors:part.sectors,samples};
    if(!OverdriveSolo.validLap(lap))return;
    localBestTime=lap.time;
    OverdriveSolo.storeBest(raceCourseId,lap);
  }

  function send(type, payload) {
    port?.postMessage({ type, payload });
  }

  function reportStart(id, success) {
    send(success ? 'race-started' : 'start-failed',{id});
  }

  function prepareStart(id, action) {
    if (!externalMenu) {
      action();
      return;
    }
    try {
      action();
      pendingRacePresentation=id;
    } catch (error) {
      console.error('Falha ao preparar a largada',error);
      reportStart(id,false);
      pauseForMenu();
    }
  }

  function prepare(nextMatch,id,offset) {
    finishRetirement(false);
    match=nextMatch;
    soloActive=false;
    soloMode='quick';
    reset();
    const names=racePlayerNames(match.players);
    field=match.players.map((player,i)=>({
      ...gridPosition(i),id:8-i,spec:roadCar,name:names[i],
      livery:OverdrivePaint.normalize(player.carModel,player.livery),carModel:player.carModel,
      paint:i===0?playerPaint:opponentPaint[7-i],
    }));
    car=field.find(driver=>driver.id===id);
    bots=field.filter(driver=>driver!==car);
    incomingReplay=null;
    nextReplayRequest=0;
    localBestTime=OverdriveSolo.readBest(raceCourseId)?.time ?? Infinity;
    camera.x=car.x;camera.y=car.y;
    setup.hidden=true;
    gameApp.classList.remove('menu-scene');
    document.querySelector('.result-actions').hidden=true;
    document.querySelector('#online-result-actions').hidden=false;
    document.querySelector('#online-lobby').dataset.i18n=exitLabel();
    updateRaceLanguage();
    receivedFrame=-1;snapshotAt=0;
    clockOffset=Number.isFinite(offset)?offset:null;
    serverStartEpoch=match.startEpoch;
    startAt=performance.now()+4500;
    syncLaunch();
    positionEl.textContent=(1+bots.filter(driver=>aheadInRace(driver,car)).length)+' / '+field.length;
    lastInput='';sentAt=-Infinity;
    renderStandings(raceOrder(field),0);
    canvas.focus();
  }

  function drawLabels(ctx, local, opponents, left, top, width, height) {
    if (!field) return;
    ctx.save();
    const size = 12 * (window.devicePixelRatio || 1) / scale;
    ctx.font = '700 ' + size + 'px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const driver of [local,...opponents]) {
      if (isRetired(driver) || !driver.name || driver.x < left || driver.x > left + width || driver.y < top || driver.y > top + height) continue;
      const label = driver === local ? driver.name + translate('youTag') : driver.name;
      const w = Math.min(ctx.measureText(label).width, size * 13) + size;
      const y = driver.y - 38 - size / 2;
      ctx.fillStyle = '#20312aee';
      ctx.beginPath();
      ctx.roundRect(driver.x - w / 2, y - size * .72, w, size * 1.44, size * .35);
      ctx.fill();
      ctx.strokeStyle = (driver.paint ?? playerPaint)[2];
      ctx.lineWidth = size * .10;
      ctx.stroke();
      ctx.fillStyle = '#fff4df';
      ctx.fillText(label, driver.x, y, w - size * .6);
    }
    ctx.restore();
  }

  function tick(dt, now) {
    if (!match) return false;
    const controls = raceControls();
    retryRetirement(now);
    if (snapshotAt) {
      const remaining = Math.max(0, startAt - now);
      if (!raceClosed && now - snapshotAt < 450 && !done) {
        const signature = JSON.stringify(controls);
        if (now - sentAt > 250 || signature !== lastInput) {
          sentAt = now;
          lastInput = signature;
          send('input', { raceId: match.id, seq: ++inputSeq, controls });
        }
      }
      if (!remaining && !raceClosed && now - snapshotAt < 135) {
        const playable = Math.min(dt, (now - startAt) / 1000);
        const count = Math.max(1, Math.ceil(playable / step));
        for (let i = 0; i < count; i++) {
          const slice = playable / count;
          const wake=slipstreamAt(car,field,elapsed);
          // Predict contact against moving cars too, so the guest cannot
          // drive through a rival between authoritative server snapshots.
          for (const driver of bots) {
            if(isRetired(driver)) continue;
            driver.x += driver.vx * slice;
            driver.y += driver.vy * slice;
          }
          if(isRetired(car)) continue;
          const {x,y}=car;
          driveCar(car, done ? idle : controls, slice,wake);
          const bumperPairs=[];
          for (const driver of bots) {
            const ghost=car.recoveryUntil>elapsed || driver.recoveryUntil>elapsed ||
              car.recoveryOverlaps?.includes(driver.id) || driver.recoveryOverlaps?.includes(car.id);
            if(!isRetired(driver) && !ghost) carContact(car,driver,bumperPairs);
          }
          resolveBumperBraking(bumperPairs);
          resolveRaceEnvironment(car,x,y);
          car.lane=drivingLane(car);
        }
      }

      if (!remaining || isRetired(car) || raceClosed) updateRaceHud(now);
    }
    return true;
  }

  function receiveSnapshot(payload) {
    if (!match || payload.raceId !== match.id || payload.frame <= receivedFrame) return;
    const now = performance.now();
    const smooth = snapshotAt > 0 && now - snapshotAt < 500 && !payload.remaining;
    if (!snapshotAt && clockOffset===null) startAt=now+payload.remaining;
    if (!payload.remaining) startAt=Math.min(startAt,now);
    receivedFrame = payload.frame;
    snapshotAt = now;
    elapsed = payload.elapsed;
    raceClosed = payload.raceClosed;
    for (const state of payload.cars) {
      const driver = field.find(entry => entry.id === state.id);
      if (!driver) continue;
      const { x, y, a } = driver;
      Object.assign(driver, state, { finishedAt: state.finishedAt ?? Infinity });
      if (driver===car && (raceTerminal(driver) || raceClosed)) finishRetirement(true);
      if(driver===car && Number.isFinite(state.replayTime) && state.replayTime<localBestTime && now>=nextReplayRequest){
        nextReplayRequest=now+2500;
        send('lap-request',{raceId:match.id});
      }
      if (smooth) {
        // Keep the last drawn pose while applying the server state immediately.
        smoothCarCorrection(driver, state.x - x, state.y - y, angleBetween(state.a, a), 90);
      } else {
        driver.viewOffsetX = driver.viewOffsetY = driver.viewOffsetAngle = 0;
      }
    }
  }

  function syncLaunch() {
    if (clockOffset!==null && (!snapshotAt || performance.now()<startAt-300))
      startAt=serverStartEpoch-clockOffset-performance.timeOrigin;
  }

  addEventListener('message', async event => {
    if (port || event.source !== parent || event.origin !== location.origin || event.data?.type !== 'vr-connect') return;
    port = event.ports[0];
    if (!port) return;
    port.onmessage = async ({ data }) => {
      if (!ready && !(await gameReady)) return;
      if (data.type === 'solo-start' && externalMenu) {
        const {id, difficulty, bots, carModel = OverdriveCars.defaultModel, mode = "quick"} = data.payload ?? {};
        if (Object.hasOwn(difficultySettings,difficulty) && Number.isInteger(bots) && bots>=0 && bots<=opponentPaint.length
            && OverdriveCars.isCarModel(carModel) && ["quick","elimination","timeTrial"].includes(mode)) {
          prepareStart(id,()=>{
            stop();
            beginSolo(difficulty,bots,carModel,mode,data.payload.livery);
          });
        } else {
          reportStart(id,false);
        }
      }
      if (data.type === 'return-menu' && externalMenu) pauseForMenu();
      if (data.type === 'preferences' && externalMenu && data.payload) setRacePreferences(data.payload);
      if (data.type === 'start' && externalMenu) {
        const {match:nextMatch,id,offset}=data.payload;
        prepareStart(nextMatch.id,()=>prepare(nextMatch,id,offset));
      }
      if (data.type === 'snapshot') receiveSnapshot(data.payload);
      if (data.type === 'lap-replay') receiveLapPart(data.payload);
      if (data.type === 'clock' && data.payload.raceId===match?.id && Number.isFinite(data.payload.offset)){
        clockOffset=data.payload.offset;
        syncLaunch();
      }
      if (data.type === 'open-race-menu') openRaceMenu();
    };
    if (externalMenu) send('loading-progress',{progress:preparationProgress});
    if (ready || await gameReady) send('connected');
    else send('load-failed');
  });

  function stop() {
    finishRetirement(false);
    match = field = null;
  }

  function exitLabel(){
    if(match?.queued)return 'queueLeave';
    return match?.mode==='grandPrix'?'gpProgress':'returnLobby';
  }
  function returnHome() { if(match)send('race-home',{raceId:match.id}); }

  function finishRetirement(success) {
    retirement?.resolve(success);
    retirement = null;
  }

  function retryRetirement(now) {
    if (!retirement) return;
    if (now > retirement.deadline) { finishRetirement(false); return; }
    if (now - retirement.sent < 300) return;
    retirement.sent = now;
    send('retire', { raceId: match.id });
  }

  function retire() {
    if (!match || raceClosed || raceTerminal(car)) return Promise.resolve(true);
    return new Promise(resolve => {
      const now = performance.now();
      retirement = { resolve, deadline: now + 4800, sent: -Infinity };
      retryRetirement(now);
    });
  }

  return { tick, drawLabels, stop, retire, active: () => Boolean(match),
    returnHome, exitLabel, recover:()=>{if(match && elapsed>0 && !raceClosed)send('recover',{raceId:match.id});},
    reportStart, reportLoading: progress => send('loading-progress',{progress}),
    showMenu: screen => send('menu',{screen}),
    requestFullscreen: () => send('fullscreen'),
    launchTime: () => match ? startAt : 0 };
})();
