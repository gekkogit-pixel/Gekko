import type { Metadata } from "next";
import Link from "next/link";
import { Racer } from "./Racer";
import { playableCircuits } from "./circuits";

export const metadata: Metadata = {
  title: "Overdrive — Jogaço",
  description: "Dispute corridas em oito circuitos contra a máquina ou com amigos.",
};

import {raceOrigin} from "./raceOrigin";

function raceEndpoint(){
  const origin=raceOrigin();
  return origin?origin.replace(/^http/,"ws")+"/v1":"";
}

export default async function RacerPage({ searchParams }: { searchParams: Promise<{ sala?: string; play?: string; circuit?: string }> }) {
  const { sala, play, circuit } = await searchParams;
  const initialCircuit = playableCircuits.find(track=>track.id===circuit)?.id;
  const invite = typeof sala === "string" ? sala : "";
  if (play === "1") return <Racer raceService={raceEndpoint()} invite={invite} initialCircuit={initialCircuit} standalone />;
  return (
    <div className="game-page">
      <Link className="back" href="/">← Todos os jogos</Link>
      <h1 className="game-title">Overdrive</h1>
      <Racer raceService={raceEndpoint()} invite={invite} standalone={false} />
    </div>
  );
}
