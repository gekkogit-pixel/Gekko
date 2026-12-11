import {useEffect,useState} from "react";
import {text,type Language} from "../../public/volta-rapida/i18n";
import type {QueueSearch,Room} from "./rooms";
import {GrandPrixResults} from "./GrandPrix";
import {findCircuit} from "./circuits";
import styles from "./racer.module.css";

function useClock(offset:number|null){
  const clock=()=>performance.timeOrigin+performance.now()+(offset??0);
  const [now,setNow]=useState(clock);
  useEffect(()=>{
    setNow(clock());
    const timer=setInterval(()=>setNow(clock()),250);
    return ()=>clearInterval(timer);
  },[offset]);
  return now;
}

export function QueueProgress({search,language,offset,cancel}:{
  search:QueueSearch;language:Language;offset:number|null;cancel:()=>void;
}){
  const now=useClock(offset);
  const seconds=Math.max(0,Math.floor((now-search.since)/1000));
  const time=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
  return <div className={styles.menuStack}>
    <p className={styles.detail} role="status">{text(language,"queueFound",{count:search.count})}</p>
    <progress className={styles.queueProgress} value={search.count} max={4} aria-label={text(language,"queueFound",{count:search.count})}/>
    <p className={styles.detail}>{text(language,"queueElapsed",{time})}</p>
    <button className={styles.secondary} type="button" onClick={cancel}>{text(language,"queueCancel")}</button>
  </div>;
}

export function OnlineSeries({room,language,offset,connected,vote,leave,back,watch,frameReady}:{
  room:Room;language:Language;offset:number|null;connected:boolean;
  vote:(accept:boolean)=>void;leave:()=>void;back:()=>void;watch:()=>void;frameReady:boolean;
}){
  const now=useClock(offset);
  const series=room.series!;
  const countdown=Math.max(0,Math.ceil((series.deadline-(now||series.deadline))/1000));
  const accepted=series.accepted.includes(room.me);
  const times=new Intl.NumberFormat(language,{minimumFractionDigits:2,maximumFractionDigits:2});
  const championship=series.rounds>1;
  const summary=series.phase==="between" || series.phase==="vote" || series.phase==="closed" || series.phase==="final";
  return <div className={styles.menuStack}>
    {championship && <p className={styles.detail}>{text(language,"queueRound",{n:series.round,total:series.rounds})} · {text(language,findCircuit(series.calendar[series.round-1]).nameKey)}</p>}
    {summary && championship && <GrandPrixResults series={series} me={room.me} language={language}/>}
    {summary && !championship && <ol className={styles.roomList}>
      {series.latestRound.map((row,i)=><li key={row.pid}>
        <span>{i+1}. {row.name}</span>
        <span>{row.time===null?text(language,"dnf"):times.format(row.time)+" s"}</span>
      </li>)}
    </ol>}
    {!connected && <p role="status">{text(language,"reconnecting")}</p>}
    {series.phase==="preparing" && <p role="status">{text(language,frameReady?"queueWaiting":"loadingCircuit")}</p>}
    {series.phase==="between" && <p role="status">{text(language,"queueNextRound",{n:countdown})}</p>}
    {series.phase==="closed" && <p role="status">{text(language,"queueVoteDisconnected")}</p>}
    {series.phase==="vote" && <>
      <p className={styles.detail} role="status">{text(language,"queueAccepted",{count:series.accepted.length})}</p>
      <p className={styles.detail}>{text(language,"queueVoteTime",{n:countdown})}</p>
      <div className={styles.queueActions}>
        <button type="button" className={styles.secondary} disabled={!connected} onClick={()=>vote(false)}>{text(language,"queueDecline")}</button>
        <button type="button" className={styles.primary} disabled={!connected || accepted || countdown===0} onClick={()=>vote(true)}>{text(language,accepted?"queueVoted":"again")}</button>
      </div>
    </>}
    {series.raceId && <button type="button" className={styles.primary} disabled={!connected} onClick={watch}>{text(language,"returnRace")}</button>}
    {series.phase==="final" && <button type="button" className={styles.primary} disabled={!connected} onClick={back}>{text(language,"returnLobby")}</button>}
    {series.phase!=="final" && series.phase!=="vote" && <button type="button" className={styles.secondary} disabled={!connected} onClick={leave}>
      {text(language,series.queued?"queueBack":"gpWithdraw")}
    </button>}
  </div>;
}
