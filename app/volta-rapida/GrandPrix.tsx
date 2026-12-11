import {text,type Language} from "../../public/volta-rapida/i18n";
import {CircuitPreview} from "./CircuitPicker";
import {findCircuit,playableCircuits} from "./circuits";
import type {QueueSeries} from "./rooms";
import styles from "./racer.module.css";

export function GrandPrixCalendar({calendar,language,onChange,onDraw,disabled}:{
  calendar:string[];language:Language;onChange?:(tracks:string[])=>void;onDraw?:()=>void;disabled?:boolean;
}){
  return <fieldset className={styles.gpCalendar} disabled={disabled}>
    <legend>{text(language,"gpCalendar")}</legend>
    <ol>
      {calendar.map((id,i)=>{
        const circuit=findCircuit(id);
        const label=text(language,"gpStage",{n:i+1});
        return <li key={i}>
          <CircuitPreview circuit={circuit}/>
          <div><span>{label}</span>{onChange
            ? <select aria-label={label} value={id}
                onChange={event=>onChange(calendar.map((old,stage)=>stage===i?event.target.value:old))}>
                {playableCircuits.map(track=><option value={track.id} key={track.id}>{text(language,track.nameKey)}</option>)}
              </select>
            : <strong>{text(language,circuit.nameKey)}</strong>}
          </div>
        </li>;
      })}
    </ol>
    {onDraw && <button type="button" className={styles.secondary} onClick={onDraw}>{text(language,"gpDraw")}</button>}
  </fieldset>;
}

export function GrandPrixResults({series,language,me}:{
  series:QueueSeries;language:Language;me:string;
}){
  const final=series.round===series.rounds;
  const leaders=series.standings.filter(row=>row.place===1 && row.completed>0);
  const names=leaders.map(row=>row.name);
  const podium=new Intl.ListFormat(language).format(names);
  const time=new Intl.NumberFormat(language,{minimumFractionDigits:2,maximumFractionDigits:2});
  return <div className={styles.gpResults} key={series.completedRaceId}>
    {final && <div className={styles.gpWinner}>
      <p>{text(language,names.length>1?"gpCoWinners":names.length?"gpWinner":"gpNoWinner")}</p>
      {names.length>0 && <strong>{podium} · {text(language,"queuePoints",{n:leaders[0].points})}</strong>}
    </div>}
    <div className={styles.gpTables}>
      <section>
        <h3>{text(language,"gpRaceResults")}</h3>
        <table>
          <thead><tr>
            <th scope="col">{text(language,"driver")}</th>
            <th scope="col">{text(language,"gpTime")}</th>
            <th scope="col">{text(language,"gpPoints")}</th>
          </tr></thead>
          <tbody>{series.latestRound.map(row=><tr key={row.pid} data-self={row.pid===me}>
            <th scope="row">{row.place}. {row.name}</th>
            <td>{row.time===null?text(language,"dnf"):time.format(row.time)+" s"}</td>
            <td>{row.points}</td>
          </tr>)}</tbody>
        </table>
      </section>
      <section>
        <h3>{text(language,final?"gpFinal":"gpStandings")}</h3>
        <table>
          <thead><tr><th scope="col">{text(language,"driver")}</th><th scope="col">{text(language,"gpPoints")}</th></tr></thead>
          <tbody>{series.standings.map(row=><tr key={row.pid} data-self={row.pid===me} data-leader={row.place===1 && row.completed>0}>
            <th scope="row">{row.place}. {row.name}</th><td>{row.points}</td>
          </tr>)}</tbody>
        </table>
      </section>
    </div>
    {!final && <div className={styles.gpNext}>
      <CircuitPreview circuit={findCircuit(series.calendar[series.round])}/>
      <div>
        <strong>{text(language,"gpNext",{track:text(language,findCircuit(series.calendar[series.round]).nameKey)})}</strong>
        <p>{text(language,series.rounds-series.round===1?"gpOneLeft":"gpRemaining",{n:series.rounds-series.round})}</p>
      </div>
    </div>}
  </div>;
}
