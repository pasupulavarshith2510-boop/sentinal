export type Cargo = "Water" | "Food" | "Medical";
export type Stock = Record<Cargo, number>;
export type Node = { id: string; name: string; lat: number; lng: number };
export type Edge = {
  id: string;
  a: string;
  b: string;
  km: number;
  hazard: number;
  blocked: boolean;
};
export type Supplier = { id: string; name: string; node: string; stock: Stock };
export type Camp = {
  id: string;
  name: string;
  node: string;
  priority: "Critical" | "High" | "Moderate";
  residents: number;
  demand: Stock;
  delivered: Stock;
};
export type Vehicle = {
  id: string;
  kind: string;
  capacity: number;
  accepts: Cargo[];
  broken: boolean;
  node: string;
};
export type Route = { path: string[]; km: number; cost: number };
export type Mission = {
  id: string;
  supplier: string;
  camp: string;
  vehicle: string;
  category: Cargo;
  qty: number;
  status: "Awaiting approval" | "En route" | "Held" | "Delivered" | "Cancelled";
  route: Route;
  alternative: Route | null;
  progress: number;
  position: [number, number];
  eta: number;
  revision: number;
  reason: string;
  created: number;
};
export type Event = {
  id: number;
  agent: "Weather" | "Supply" | "Fleet" | "Route" | "Command";
  action: string;
  input: string;
  output: string;
  at: number;
  status: string;
  /** Present when the command agent records which reasoning path ran. */
  mode?: "Deterministic" | "Gemini";
  /** Present when the event belongs to a specific mission. */
  mission?: string;
};
export type Incident = {
  id: number;
  type: string;
  detail: string;
  edge?: string;
  node?: string;
  at: number;
};
export type State = {
  version: string;
  scenario: string;
  nodes: Record<string, Node>;
  edges: Edge[];
  suppliers: Supplier[];
  camps: Camp[];
  vehicles: Vehicle[];
  missions: Mission[];
  events: Event[];
  incidents: Incident[];
  replans: number;
  mode: "Deterministic" | "Gemini";
  weather: {
    source: string;
    temp?: number;
    rain?: number;
    wind?: number;
    time?: string;
  };
};
export const cargo: Cargo[] = ["Water", "Food", "Medical"];
export const openMission = (m: Mission) =>
  ["Awaiting approval", "En route", "Held"].includes(m.status);

type CommandArgs =
  | [type: "reset" | "coordinate"]
  | [type: "approve" | "cancel" | "repair", data: { id: string }]
  | [type: "restock", data: { id: string; category: Cargo; qty: number }]
  | [type: "incident", data: { incident: string; target: string }];

export type Run = (...args: CommandArgs) => Promise<boolean>;
