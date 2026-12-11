export const pointsByPlace:readonly number[];
export const grandPrixPoints:readonly number[];
export type ChampionshipResult = { pid:string; name:string; place:number; time:number|null };
export function scoreChampionship(
  field:readonly Pick<ChampionshipResult,"pid"|"name">[],
  stages:readonly (readonly ChampionshipResult[])[], points?:readonly number[]
):{
  rounds:(ChampionshipResult & {points:number})[][];
  standings:{pid:string;name:string;place:number;points:number;completed:number}[];
};
