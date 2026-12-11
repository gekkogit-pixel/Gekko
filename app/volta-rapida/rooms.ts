export const playerLimit=8;
export type Access="publica" | "privada";
export type RaceMode="single" | "grandPrix";
export type PublicRoom={code:string;host:string;seats:number;limit:number;racing:boolean;circuitId:string};
export type Player={pid:string;name:string;carModel:string;connected:boolean;ready:boolean};
export type RoomSettings={circuitId:string;limit:number;mode:RaceMode;plan?:string[]};
export type QueueSearch={mode:RaceMode;since:number;count:number};
export type QueueSeries={
  id:string;phase:"preparing"|"racing"|"between"|"vote"|"closed"|"final";round:number;rounds:number;
  deadline:number;completedRaceId?:string;raceId?:string;accepted:string[];queued:boolean;calendar:string[];
  latestRound:{pid:string;name:string;place:number;time:number|null;points?:number}[];
  standings:{pid:string;name:string;place:number;points:number;completed:number}[];
};
export type Room=RoomSettings & {
  series?:QueueSeries;
  code:string;access:Access;owner:string;me:string;racing:boolean;players:Player[];
};
export type Match={
  id:string;startEpoch:number;circuitId:string;mode:RaceMode;
  players:{pid:string;name:string;carModel:string;livery?:string[]}[];
};
export type Snapshot={raceId:string;frame:number;raceClosed:boolean;cars:unknown[]};
export type RoomEntry={name:string;password:string;code:string;access:Access;host:boolean;carModel:string};

export function cleanCode(raw:string) {
  const value=raw.trim();
  try { return (new URL(value).searchParams.get("sala") ?? "").toLowerCase(); }
  catch { return value.toLowerCase(); }
}
export function accessForCode(code:string):Access|undefined {
  return /^[rp][a-f0-9]{24}$/.test(code) ? (code[0]==="p"?"privada":"publica") : undefined;
}
