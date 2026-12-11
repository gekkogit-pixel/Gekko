export type SoloMode = "quick" | "timeTrial" | "elimination";
export const trialLaps: number;
export function eliminationLaps(entrants: number): number;
export function readBest(circuit: string): {time: number} | null;
