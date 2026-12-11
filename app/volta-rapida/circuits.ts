import { bosque, serpentina, basalto, contraponto, helix, velodrome, tramway, spaceport } from "../../public/volta-rapida/course-settings";

export type Circuit = {
  id: string;
  nameKey: "woodsName" | "serpentName" | "basaltName" | "counterpointName" | "helixName" | "velodromeName" | "tramwayName" | "spaceportName";
  laps: number;
  available: boolean;
  preview: { image: string };
  music?: { file: string; gain: number };
};
export const forestCircuit: Circuit = {
  id: "bosque",
  ...bosque,
  preview: { image: "/volta-rapida/circuit-previews/bosque.webp" },
  available: true,
  music: { file: "bosque-theme.wav", gain: .52 },
};
export const serpentCircuit: Circuit = {
  id: "serpentina",
  ...serpentina,
  available: true,
  preview: { image: "/volta-rapida/circuit-previews/serpentina.webp" },
  music: { file: "serpentina-theme.wav", gain: .50 },
};
const basaltCircuit: Circuit = {
  id: "basalto", ...basalto, available: true,
  preview: { image: "/volta-rapida/circuit-previews/basalto.webp" },
  music: { file: "basalt-coast.wav", gain: .51 },
};
const grandPrixCircuit: Circuit = {
  id: "contraponto", ...contraponto, available: true,
  preview: { image: "/volta-rapida/circuit-previews/contraponto.webp" },
  music: { file: "contraponto-theme.wav", gain: .49 },
};
const helixCircuit: Circuit = {
  id: "helix", ...helix, available: true,
  preview: { image: "/volta-rapida/circuit-previews/helix.webp" },
  music: { file: "helix-downs.wav", gain: .50 },
};
export const circuits: readonly Circuit[] = [forestCircuit, serpentCircuit, basaltCircuit, grandPrixCircuit, helixCircuit,
  { id: "velodrome", ...velodrome, available: true, preview: { image: "/volta-rapida/circuit-previews/velodrome.webp" }, music: { file: "velodrome-theme.wav", gain: .50 } },
  { id: "tramway", ...tramway, available: true, preview: { image: "/volta-rapida/circuit-previews/tramway.webp" }, music: { file: "tramway-theme.wav", gain: .50 } },
  { id: "spaceport", ...spaceport, available: true, preview: { image: "/volta-rapida/circuit-previews/spaceport.webp" }, music: { file: "spaceport-theme.wav", gain: .50 } },
];
export const playableCircuits = circuits.filter(circuit => circuit.available);

export function findCircuit(id?: string) {
  return playableCircuits.find(circuit => circuit.id === id) ?? forestCircuit;
}
