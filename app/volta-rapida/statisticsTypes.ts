export type StatCategory="lobby"|"queue";
export type Placements={starts:number;finishes:number;wins:number;podiums:number;average:number|null};
export type RaceStatistics=Placements & {source:StatCategory;mode:"single"|"grandPrix";timeMs:number;retired:number;bestLapMs:number|null};
export type StatisticsReport={
  overall:RaceStatistics[];
  tracks:(RaceStatistics & {circuit:string})[];
  championships:(Placements & {source:StatCategory})[];
};

