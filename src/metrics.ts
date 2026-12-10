import { cargo, openMission, type State, type Stock } from "./types";
import { share } from "./ui";

export const sum = (o: Stock) => Object.values(o).reduce((a, b) => a + b, 0);

export function stats(s: State) {
  const demand = s.camps.reduce((n, c) => n + sum(c.demand), 0),
    delivered = s.camps.reduce((n, c) => n + sum(c.delivered), 0);
  const active = s.missions.filter(openMission),
    available = s.vehicles.filter(
      (v) => !v.broken && !active.some((m) => m.vehicle === v.id),
    ).length;
  return {
    demand,
    delivered,
    active,
    available,
    broken: s.vehicles.filter((v) => v.broken).length,
    assigned: s.vehicles.filter(
      (v) => !v.broken && active.some((m) => m.vehicle === v.id),
    ).length,
    fulfil: share(delivered, demand),
    completed: s.missions.filter((m) => m.status === "Delivered").length,
  };
}

export function supplyBalance(s: State) {
  return cargo.map((name) => ({
    name,
    Demand: s.camps.reduce((n, c) => n + c.demand[name], 0),
    Delivered: s.camps.reduce((n, c) => n + c.delivered[name], 0),
    Stock: s.suppliers.reduce((n, w) => n + w.stock[name], 0),
  }));
}
