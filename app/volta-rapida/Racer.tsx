"use client";

import { useCallback,useEffect,useRef,useState } from "react";
import { Menu,MenuHeader,type Difficulty,type MenuScreen } from "./Menu";
import type { SoloMode } from "../../public/volta-rapida/solo-modes";
import { accessForCode,cleanCode,type Match,type RoomEntry,type RoomSettings,type Snapshot,type RaceMode } from "./rooms";
import { GrandPrixCalendar } from "./GrandPrix";
import { OnlineSeries } from "./QueueStatus";
import { useRaceService } from "./useRaceService";
import { usePreferences } from "./preferences";
import { text,type MessageKey } from "../../public/volta-rapida/i18n";
import { read as readPaint } from "../../public/volta-rapida/car-paint";
import { carModels,isCarModel } from "../../public/volta-rapida/car-models";
import { useSoundtrack } from "./soundtrack";
import { findCircuit,playableCircuits } from "./circuits";
import { useFullscreen } from "./useFullscreen";
import styles from "./racer.module.css";

export function Racer({invite,standalone,initialCircuit,raceService}:{
  invite:string;standalone:boolean;initialCircuit?:string;raceService:string;
}){
  const [screen,setScreen]=useState<MenuScreen>(invite?"join":initialCircuit?"quick":"main");
  const [circuit,setCircuit]=useState(()=>findCircuit(initialCircuit));
  const requestedCircuit=useRef(circuit.id);
  const [frameReady,setFrameReady]=useState(false);
  const [frameProgress,setFrameProgress]=useState(0);
  const [loadFailed,setLoadFailed]=useState(false);
  const [menuReady,setMenuReady]=useState(false);
  const [soloRace,setSoloRace]=useState(false);
  const [active,setActive]=useState(false);
  const [starting,setStarting]=useState(false);
  const [noticeKey,setNotice]=useState<MessageKey|"">("");
  const [inviteLink,setInviteLink]=useState("");
  const [match,setMatch]=useState<Match|null>(null);
  const [hasRace,setHasRace]=useState(false);
  const latest=useRef<Snapshot|null>(null);
  const currentMatch=useRef<Match|null>(null);
  const lastRace=useRef("");
  const startedMatch=useRef("");
  const pendingStart=useRef<{id:string;online:boolean;timeout:number}|null>(null);
  const iframe=useRef<HTMLIFrameElement>(null);
  const connectedDocument=useRef<Document|null>(null);
  const port=useRef<MessagePort|null>(null);
  const {preferences,loaded,update}=usePreferences();
  const t=(key:MessageKey,values?:Record<string,number>)=>text(preferences.language,key,values);
  const {shell,expanded,scale,toggleFullscreen}=useFullscreen();
  const raceVisible=soloRace||active;
  const musicReady=useSoundtrack(preferences,loaded,circuit,raceVisible);
  const bootReady=frameReady && loaded && musicReady;
  const canNavigate=menuReady && !loadFailed;
  const loadingFraction=bootReady?1:.80*frameProgress+.12*Number(musicReady)+.04*Number(loaded);

  const selectCircuit=useCallback((id:string)=>{
    if(id===requestedCircuit.current)return;
    requestedCircuit.current=id;
    port.current?.close();port.current=null;
    setFrameReady(false);setFrameProgress(0);setLoadFailed(false);
    setCircuit(findCircuit(id));
  },[]);
  const post=useCallback((type:string,payload:unknown)=>port.current?.postMessage({type,payload}),[]);
  const clearStart=useCallback(()=>{
    if(pendingStart.current)clearTimeout(pendingStart.current.timeout);
    pendingStart.current=null;setStarting(false);
  },[]);
  const startFailed=useCallback((id:string)=>{
    if(pendingStart.current?.id!==id)return;
    if(pendingStart.current.online){
      currentMatch.current=null;setMatch(null);setActive(false);startedMatch.current="";
    }
    clearStart();post("return-menu",{});setNotice("startFailed");
  },[clearStart,post]);
  const waitForStart=useCallback((id:string,online:boolean)=>{
    if(pendingStart.current)clearTimeout(pendingStart.current.timeout);
    pendingStart.current={id,online,timeout:window.setTimeout(()=>startFailed(id),8000)};
    setStarting(true);
  },[startFailed]);
  const unlockFrame=useCallback(()=>{
    iframe.current?.contentWindow?.dispatchEvent(new Event("race-audio-unlock"));
  },[]);
  const endView=useCallback(()=>{
    currentMatch.current=null;startedMatch.current="";latest.current=null;
    clearStart();setMatch(null);setActive(false);post("return-menu",{});
  },[clearStart,post]);

  const online=["statistics","online","lobby","create","join","queue","queueSingle","queuePrix"].includes(screen);
  const service=useRaceService(raceService,online,{
    match(next){
      if(currentMatch.current?.id===next.id)return;
      latest.current=null;currentMatch.current=next;setMatch(next);setHasRace(true);lastRace.current=next.id;
      if(requestedCircuit.current!==next.circuitId){
        setActive(false);
        selectCircuit(next.circuitId);
      }
    },
    snapshot(state){
      if(state.raceId!==currentMatch.current?.id || (latest.current && state.frame<=latest.current.frame))return;
      latest.current=state;
      if(startedMatch.current===state.raceId)post("snapshot",state);
    },
    relay:post,
    returned(id){if(currentMatch.current?.id===id)endView();},
    left(){
      endView();setHasRace(false);setScreen(previous=>previous.startsWith("queue")?previous:"lobby");setInviteLink("");
    },
    queueEnded(mode,reason){
      endView();setHasRace(false);setScreen(mode==="single"?"queueSingle":"queuePrix");
      if(reason==="queueVoteDeclined" || reason==="queueVoteDisconnected" ||
        reason==="queueVoteExpired" || reason==="queueLoadFailed")setNotice(reason);
      else setNotice("");
    },
  });
  const {room,rooms,search,network,pending,error,clockOffset,send}=service;
  useEffect(()=>{
    if(screen!=="statistics" || network!=="connected")return;
    const refresh=()=>{if(!document.hidden)send("statistics");};
    refresh();
    document.addEventListener("visibilitychange",refresh);
    return ()=>document.removeEventListener("visibilitychange",refresh);
  },[screen,network,send]);
  const lobbyCircuit=room?.circuitId;
  useEffect(()=>{
    if(!room?.series)return;
    if(room.series.queued)setScreen(room.series.rounds===1?"queueSingle":"queuePrix");
    if(currentMatch.current && currentMatch.current.id===room.series.completedRaceId)endView();
  },[room,endView]);

  useEffect(()=>{
    if(!bootReady || menuReady)return;
    let frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>setMenuReady(true));});
    return ()=>cancelAnimationFrame(frame);
  },[bootReady,menuReady]);
  useEffect(()=>{
    if(!room || match || !lobbyCircuit)return;
    if(requestedCircuit.current!==lobbyCircuit){selectCircuit(lobbyCircuit);return;}
    if(frameReady && network==="connected" && !room.players.find(player=>player.pid===room.me)?.ready)
      send("ready",{circuitId:lobbyCircuit});
  },[room,match,lobbyCircuit,frameReady,network,selectCircuit,send]);

  useEffect(()=>{
    if(!match || !room || !frameReady || circuit.id!==match.circuitId || startedMatch.current===match.id)return;
    const player=match.players.findIndex(p=>p.pid===room.me);
    if(player<0)return;
    startedMatch.current=match.id;
    waitForStart(match.id,true);
    post("start",{match,id:8-player,offset:clockOffset});
    if(latest.current)post("snapshot",latest.current);
    if(!latest.current?.raceClosed)send("lap-request",{raceId:match.id});
  },[match,room,frameReady,circuit.id,clockOffset,waitForStart,post,send]);
  useEffect(()=>{
    if(match && clockOffset!==null)post("clock",{raceId:match.id,offset:clockOffset});
  },[match,clockOffset,post]);
  useEffect(()=>{
    if(frameReady && loaded)post("preferences",{...preferences,expanded,scale});
  },[preferences,loaded,expanded,scale,frameReady,post]);

  const connectFrame=useCallback(()=>{
    const frame=iframe.current,document=frame?.contentDocument;
    if(!frame?.contentWindow || !document || document.readyState!=="complete" ||
      !document.querySelector("#race-setup") || connectedDocument.current===document)return;
    if(new URL(document.URL).searchParams.get("circuit")!==requestedCircuit.current)return;
    connectedDocument.current=document;
    port.current?.close();
    const bus=new MessageChannel();
    port.current=bus.port1;
    bus.port1.onmessage=({data})=>{
      if(port.current!==bus.port1)return;
      const {type,payload}=data;
      if(type==="loading-progress")setFrameProgress(payload.progress);
      if(type==="load-failed")setLoadFailed(true);
      if(type==="connected")setFrameReady(true);
      if(type==="start-failed")startFailed(payload?.id);
      if(type==="race-started" && payload?.id===pendingStart.current?.id){
        const online=pendingStart.current?.online;
        clearStart();
        if(online)setActive(true);else setSoloRace(true);
      }
      if(type==="menu"){
        setSoloRace(false);
        setScreen(payload?.screen==="quick"?"quickSettings":payload?.screen==="circuits"?"quick":"main");
      }
      if(type==="fullscreen")void toggleFullscreen();
      if(["input","retire","recover","lap-request"].includes(type) && payload?.raceId===currentMatch.current?.id)send(type,payload);
      if(type==="race-home" && payload?.raceId===currentMatch.current?.id)send("return",payload);
    };
    frame.contentWindow.postMessage({type:"vr-connect"},location.origin,[bus.port2]);
    if(navigator.userActivation?.hasBeenActive)unlockFrame();
  },[clearStart,send,startFailed,toggleFullscreen,unlockFrame]);
  useEffect(()=>{
    const frame=iframe.current;
    frame?.addEventListener("load",connectFrame);
    let mounted=true;
    queueMicrotask(()=>{if(mounted)connectFrame();});
    return ()=>{mounted=false;frame?.removeEventListener("load",connectFrame);};
  },[connectFrame]);
  useEffect(()=>()=>{port.current?.close();clearTimeout(pendingStart.current?.timeout);},[]);
  useEffect(()=>{
    if(!raceVisible)return;
    iframe.current?.contentDocument?.querySelector("canvas")?.focus({preventScroll:true});
    const openMenu=(event:KeyboardEvent)=>{
      if(event.key!=="Escape" || event.repeat)return;
      event.preventDefault();post("open-race-menu",{});
    };
    window.addEventListener("keydown",openMenu);
    return ()=>window.removeEventListener("keydown",openMenu);
  },[post,raceVisible]);

  function navigate(next:MenuScreen){
    if(pendingStart.current && !pendingStart.current.online){clearStart();post("return-menu",{});}
    setNotice("");service.clearError();setInviteLink("");setScreen(next);
  }
  function startSolo(level:Difficulty,bots:number,carModel:string,mode:SoloMode){
    if(!bootReady || pendingStart.current || !isCarModel(carModel))return;
    const id=crypto.randomUUID();
    setNotice("");waitForStart(id,false);unlockFrame();
    post("solo-start",{id,difficulty:level,bots,carModel,livery:readPaint(carModel),mode});
  }
  function enter({name,password,code,access,host,carModel}:RoomEntry){
    if(!isCarModel(carModel) || pending || room)return;
    const clean=cleanCode(code);
    if(!host && !accessForCode(clean)){setNotice("roomNotFound");return;}
    setNotice("");
    service.enter(host?"create":"join",{
      name:name.trim() || t(host?"host":"driver"),password,code:clean,access,carModel,
      livery:readPaint(carModel),circuitId:circuit.id,limit:8,mode:"single",
    });
  }
  function searchMatch(mode:RaceMode,name:string,carModel:string){
    if(!isCarModel(carModel) || pending || room || search)return;
    setNotice("");
    service.enter("queue-enter",{mode,name:name.trim() || t("driver"),carModel,livery:readPaint(carModel)});
  }
  function configure(changes:Partial<RoomSettings> & {randomize?:boolean}){
    if(!room || network!=="connected")return;
    setNotice("");service.clearError();
    send("configure",changes);
  }
  async function copy(){
    if(!room)return;
    const url=new URL(location.href);url.searchParams.set("sala",room.code);url.searchParams.delete("circuit");
    try{await navigator.clipboard.writeText(url.href);setInviteLink("");setNotice("copied");}
    catch{setInviteLink(url.href);setNotice("");}
  }
  const notice=noticeKey||error;
  const menuControls={preferences,update,expanded,toggleFullscreen};
  const showLobby=canNavigate && room && !raceVisible;
  const showMenu=canNavigate && !raceVisible && !showLobby;
  const owner=room?.owner===room?.me;
  const ready=room?.players.filter(p=>p.connected) ?? [];

  return <div className={standalone?styles.standalone:undefined}><div ref={shell} lang={preferences.language}
    style={{"--fullscreen-scale":scale} as React.CSSProperties} className={styles.shell+(expanded?" "+styles.fullscreen:"")}
    onCopy={event=>{if(!(event.target instanceof HTMLInputElement))event.preventDefault();}}
    onCut={event=>{if(!(event.target instanceof HTMLInputElement))event.preventDefault();}}
    onDragStart={event=>event.preventDefault()}
    onKeyDown={event=>{if(!(event.target instanceof HTMLInputElement)&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="a")event.preventDefault();}}
    onContextMenu={event=>{if(event.target instanceof HTMLImageElement)event.preventDefault();}}>
    <link rel="preload" as="image" href="/volta-rapida/azimute-menu.webp" fetchPriority="low"/>
    <iframe ref={iframe} className={styles.game} title={t(circuit.nameKey)}
      src={`/volta-rapida/index.html?menu=1&circuit=${circuit.id}&v=130`} allow="autoplay; fullscreen"
      data-visible={raceVisible} inert={!raceVisible}/>
    <div hidden={!showMenu}>
      <Menu circuitId={circuit.id} circuitReady={bootReady} selectCircuit={selectCircuit} screen={screen} shown={showMenu}
        statistics={service.statistics} navigate={navigate} invite={invite} onlineAvailable={Boolean(raceService)} rooms={rooms}
        directoryStatus={network==="connected"?"ready":network==="lost"?"lost":"loading"}
        pending={pending} search={search} clockOffset={clockOffset} onSearch={searchMatch} onCancelSearch={()=>send("queue-cancel")} notice={notice?t(notice):""} starting={starting} onRace={startSolo} onRoom={enter} {...menuControls}/>
    </div>
    {showLobby && room.series && <div className={styles.menuShell} data-screen="activeLobby">
      <MenuHeader {...menuControls}/>
      <div className={styles.menuLayout}>
        <section className={styles.menuPanel+(room.series.rounds>1?" "+styles.gpPanel:"")} aria-label={t(room.series.rounds===1?"singleRace":"grandPrix")}>
          <h2>{t(room.series.rounds===1?"singleRace":"grandPrix")}</h2>
          <OnlineSeries room={room} language={preferences.language} offset={clockOffset} connected={network==="connected"}
            frameReady={frameReady} leave={()=>send("leave")}
            back={()=>send("grand-prix-lobby",{seriesId:room.series?.id})}
            watch={()=>send("view",{raceId:room.series?.raceId})}
            vote={accept=>send("queue-vote",{seriesId:room.series?.id,accept})}/>
        </section>
      </div>
    </div>}
    {showLobby && !room.series && <div className={styles.menuShell} data-screen="activeLobby">
      <MenuHeader {...menuControls}/>
      <div className={styles.menuLayout}>
        <section className={styles.menuPanel+" "+styles.lobby} aria-label={t("lobby")}>
          <button className={styles.back} disabled={network!=="connected"} onClick={()=>send("leave")}>‹ {t("leaveRoom")}</button>
          <h2>{t("lobby")}</h2>
          <div className={styles.menuStack}>
            <p className={styles.detail}>{t(room.access==="privada"?"privateRoom":"publicRoom")} · {room.players.length}/{room.limit} · {t(findCircuit(room.circuitId).nameKey)}</p>
            <ul className={styles.roomList}>{room.players.map(player=>
              <li key={player.pid}><span>{player.name} · {carModels.find(car=>car.id===player.carModel)?.name}</span>
                <span>{t(!player.connected?"reconnecting":player.pid===room.owner?"host":player.pid===room.me?"you":"driver")}</span></li>)}</ul>
            {owner && <fieldset className={styles.lobbySettings} disabled={room.racing || starting || network!=="connected"}>
              {room.mode==="single" && <label className={styles.field}>{t("circuit")}<select aria-label={t("circuit")} value={room.circuitId} onChange={event=>configure({circuitId:event.target.value})}>
                {playableCircuits.map(track=><option value={track.id} key={track.id}>{t(track.nameKey)}</option>)}
              </select></label>}
              <label className={styles.field}>{t("playerCapacity")}<select aria-label={t("playerCapacity")} value={room.limit} onChange={event=>configure({limit:Number(event.target.value)})}>
                {Array.from({length:7},(_,i)=>i+2).map(limit=><option key={limit} disabled={limit<room.players.length}>{limit}</option>)}
              </select></label>
              <label className={styles.field}>{t("raceFormat")}<select aria-label={t("raceFormat")} value={room.mode} onChange={event=>configure({mode:event.target.value as RoomSettings["mode"]})}>
                <option value="single">{t("singleRace")}</option><option value="grandPrix">{t("grandPrix")}</option>
              </select></label>
            </fieldset>}
            {!owner && <p className={styles.detail}>{t(room.mode==="single"?"singleRace":"grandPrix")}</p>}
            {room.mode==="grandPrix" && room.plan && <GrandPrixCalendar calendar={room.plan} language={preferences.language}
              disabled={network!=="connected" || starting || room.racing}
              onChange={owner?plan=>configure({plan}):undefined} onDraw={owner?()=>configure({randomize:true}):undefined}/>}
            {owner && <button className={styles.primary}
              disabled={network!=="connected" || room.racing || ready.length<2 || ready.some(p=>!p.ready) || !frameReady || starting}
              onClick={()=>{unlockFrame();setNotice("");send("start");}}>
              {starting?t("preparing"):t(room.racing?"racing":room.mode==="grandPrix"?"gpStart":"startRace")}
            </button>}
            {room.racing && hasRace && !starting && <button className={styles.primary} disabled={network!=="connected"}
              onClick={()=>{if(lastRace.current)send("view",{raceId:lastRace.current});}}>{t("returnRace")}</button>}
            <button className={styles.secondary} onClick={copy}>{t("copyInvite")}</button>
            {inviteLink && <input aria-label={t("inviteCode")} value={inviteLink} readOnly onFocus={event=>event.target.select()}/>}
            {network!=="connected" && <p role="status">{t("reconnecting")}</p>}
            {notice && <p className={styles.notice} role="status">{t(notice)}</p>}
          </div>
        </section>
      </div>
    </div>}
    {active && network!=="connected" && <p className={styles.raceConnection} role="status">{t("reconnecting")}</p>}
    <div className={styles.boot} data-complete={canNavigate} aria-hidden={canNavigate}>
      <div>
        <img src="/volta-rapida/overdrive-mark.webp" alt="Overdrive" width={1080} height={720} fetchPriority="high"/>
        {!loadFailed && <progress max={1} value={loadingFraction} aria-label={t("loading")}/>}
        {loadFailed && <><p role="status">{t("loadFailed")}</p>
          <button className={styles.secondary} onClick={()=>location.reload()}>{t("retry")}</button></>}
      </div>
    </div>
  </div></div>;
}
