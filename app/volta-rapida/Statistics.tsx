"use client";
import {useState} from "react";
import {text,type Language,type MessageKey} from "../../public/volta-rapida/i18n";
import {playableCircuits} from "./circuits";
import type {RaceMode} from "./rooms";
import type {StatisticsReport,StatCategory} from "./statisticsTypes";
import styles from "./racer.module.css";

type View="statsOverview"|"statsTracks"|"statsChampionships";
type Metric={label:MessageKey;value:string|number};

function lapTime(ms:number,language:Language){
  const seconds=new Intl.NumberFormat(language,{minimumIntegerDigits:2,minimumFractionDigits:3,maximumFractionDigits:3});
  return Math.floor(ms/60000)+":"+seconds.format(ms%60000/1000);
}

function raceTime(ms:number,language:Language){
  const units=(value:number,unit:string)=>new Intl.NumberFormat(language,{style:"unit",unit,unitDisplay:"narrow"}).format(value);
  const seconds=Math.floor(ms/1000),minutes=Math.floor(seconds/60),hours=Math.floor(minutes/60);
  if(hours)return units(hours,"hour")+" "+units(minutes%60,"minute");
  if(minutes)return units(minutes,"minute")+" "+units(seconds%60,"second");
  return units(seconds,"second");
}

export function Statistics({report,status,language}:{report:StatisticsReport|null;status:"loading"|"lost"|"ready";language:Language}){
  const [source,setSource]=useState<StatCategory>("lobby");
  const [mode,setMode]=useState<RaceMode>("single");
  const [view,setView]=useState<View>("statsOverview");
  const [track,setTrack]=useState(playableCircuits[0].id);
  const t=(key:MessageKey)=>text(language,key);
  const overview=report?.overall.find(row=>row.source===source && row.mode===mode);
  const race=view==="statsTracks"?report?.tracks.find(row=>row.source===source && row.mode===mode && row.circuit===track):overview;
  const gp=view==="statsChampionships";
  const totals=gp?report?.championships.find(row=>row.source===source):race;
  const starts=totals?.starts??0,wins=totals?.wins??0,podiums=totals?.podiums??0;
  const percentage=(count:number)=>starts?new Intl.NumberFormat(language,{style:"percent",maximumFractionDigits:1}).format(count/starts):"—";
  const metrics:Metric[]=[{label:gp?"statsGpStarts":"statsStarts",value:starts}];
  if(view!=="statsTracks")metrics.push({label:gp?"statsGpFinishes":"statsFinishes",value:totals?.finishes??0});
  metrics.push({label:"statsWins",value:wins},{label:"statsWinRate",value:percentage(wins)},{label:"statsPodiums",value:podiums});
  if(view==="statsOverview")metrics.push({label:"statsPodiumRate",value:percentage(podiums)});
  metrics.push({label:gp?"statsGpAverage":"statsAverage",value:totals?.average==null?"—":new Intl.NumberFormat(language,{maximumFractionDigits:2}).format(totals.average)});
  if(view==="statsOverview")metrics.push({label:"statsAbandons",value:race?.retired??0},{label:"statsTime",value:raceTime(race?.timeMs??0,language)});
  if(view==="statsTracks")metrics.push({label:"statsLap",value:race?.bestLapMs?lapTime(race.bestLapMs,language):"—"});
  const views:View[]=mode==="grandPrix"?["statsOverview","statsTracks","statsChampionships"]:["statsOverview","statsTracks"];
  return <div className={styles.stats}>
    <div className={styles.statsFilters}>
      <fieldset><legend>{t("statsOrigin")}</legend><div>{(["lobby","queue"] as const).map(key=>
        <button type="button" key={key} aria-pressed={source===key} onClick={()=>setSource(key)}>{t(key)}</button>)}</div></fieldset>
      <fieldset><legend>{t("statsMode")}</legend><div>{(["single","grandPrix"] as const).map(key=>
        <button type="button" key={key} aria-pressed={mode===key} onClick={()=>{
          setMode(key);if(key==="single" && gp)setView("statsOverview");
        }}>{t(key==="single"?"singleRace":key)}</button>)}</div></fieldset>
    </div>
    <div className={styles.statsViews} role="group" aria-label={t("statsViews")}>{views.map(key=>
      <button type="button" key={key} aria-pressed={view===key} onClick={()=>setView(key)}>{t(key)}</button>)}</div>
    {view==="statsTracks" && <label className={styles.field}>{t("circuit")}
      <select value={track} onChange={event=>setTrack(event.target.value)}>{playableCircuits.map(circuit=>
        <option key={circuit.id} value={circuit.id}>{t(circuit.nameKey)}</option>)}</select></label>}
    {!report?<p className={styles.statsNote} role="status">{t(status==="lost"?"statsOffline":"statsLoading")}</p>:<>
      <dl className={styles.statGrid}>{metrics.map(({label,value})=>
        <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}</dl>
      {!starts && <p className={styles.statsNote}>{t("statsEmpty")}</p>}
    </>}
  </div>;
}

