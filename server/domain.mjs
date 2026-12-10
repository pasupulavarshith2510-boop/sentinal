import { categories } from "./seed.mjs";
export const active = (m) =>
  ["Awaiting approval", "En route", "Held"].includes(m.status);
export function requireRule(condition, message) {
  if (!condition) throw Object.assign(new Error(message), { status: 409 });
}
export const edgeFor = (s, a, b) =>
  s.edges.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
const round = (n) => Math.round(n * 100) / 100;
// Rain increases the exercise penalty only on roads already flagged by the
// simulation. An observation alone never closes a road or changes its distance.
const hazardFactor = (s) =>
  s.weather?.source === "Open-Meteo" && s.weather.rain > 0 ? 3 : 2;

export function shortest(s, start, end, exclude = null) {
  const best = new Map([[start, 0]]),
    prev = new Map(),
    pending = new Set(Object.keys(s.nodes));
  const factor = hazardFactor(s);
  while (pending.size) {
    let next = null,
      min = Infinity;
    for (const id of pending)
      if ((best.get(id) ?? Infinity) < min) {
        next = id;
        min = best.get(id);
      }
    if (!next) break;
    if (next === end) {
      const path = [end];
      let km = 0;
      while (path[0] !== start) {
        const before = prev.get(path[0]);
        km += edgeFor(s, before, path[0]).km;
        path.unshift(before);
      }
      return { path, km: round(km), cost: round(min) };
    }
    pending.delete(next);
    for (const e of s.edges) {
      if (e.blocked || e.id === exclude || (next !== e.a && next !== e.b))
        continue;
      const to = e.a === next ? e.b : e.a,
        cost = min + e.km * (1 + e.hazard * factor);
      if (pending.has(to) && cost < (best.get(to) ?? Infinity)) {
        best.set(to, cost);
        prev.set(to, next);
      }
    }
  }
  return null;
}
export function itinerary(s, start, pickup, end, exclude = null) {
  const first = shortest(s, start, pickup ?? start, exclude),
    last = shortest(s, pickup ?? start, end, exclude);
  if (!first || !last) return null;
  return {
    path: [...first.path, ...last.path.slice(1)],
    km: round(first.km + last.km),
    cost: round(first.cost + last.cost),
  };
}
export function alternate(s, start, pickup, end, route) {
  const choices = route.path
    .slice(1)
    .map((n, i) =>
      itinerary(s, start, pickup, end, edgeFor(s, n, route.path[i]).id),
    )
    .filter(Boolean);
  return choices.sort((a, b) => a.cost - b.cost)[0] ?? null;
}
export function reserved(s, field, id, category) {
  return s.missions
    .filter((m) => active(m) && m[field] === id && m.category === category)
    .reduce((n, m) => n + m.qty, 0);
}
export function available(s, w, k) {
  return w.stock[k] - reserved(s, "supplier", w.id, k);
}
export function outstanding(s, c, k) {
  return c.demand[k] - c.delivered[k] - reserved(s, "camp", c.id, k);
}
export function fleetTool(s) {
  return s.vehicles.filter(
    (v) =>
      !v.broken && !s.missions.some((m) => active(m) && m.vehicle === v.id),
  );
}
export function supplyTool(s) {
  return s.camps.flatMap((c) =>
    categories.flatMap((k) =>
      s.suppliers
        .map((w) => ({
          c,
          k,
          w,
          units: Math.min(outstanding(s, c, k), available(s, w, k)),
        }))
        .filter((x) => x.units > 0),
    ),
  );
}
export function routingTool(s, allocations, fleet) {
  const ranks = { Critical: 0, High: 1, Moderate: 2 },
    offers = [];
  // Cargo categories and co-located vehicles share the same pickup itinerary.
  const routes = new Map();
  for (const { c, k, w, units } of allocations)
    for (const v of fleet) {
      if (!v.accepts.includes(k)) continue;
      const key = [v.node, w.node, c.node].join("/");
      if (!routes.has(key))
        routes.set(key, itinerary(s, v.node, w.node, c.node));
      const route = routes.get(key);
      if (route) {
        const qty = Math.min(units, v.capacity);
        offers.push({
          key: [c.id, k, w.id, v.id].join("/"),
          camp: c.id,
          supplier: w.id,
          vehicle: v.id,
          category: k,
          qty,
          route,
          rank: ranks[c.priority],
          score: qty / (1 + route.cost),
        });
      }
    }
  return offers.sort(
    (a, b) =>
      a.rank - b.rank || b.score - a.score || a.key.localeCompare(b.key),
  );
}
export function log(
  s,
  agent,
  action,
  input,
  output,
  status = "Complete",
  extra = {},
) {
  s.events.unshift({
    id: ++s.serial,
    agent,
    action,
    input,
    output,
    status,
    at: Date.now(),
    ...extra,
  });
  s.events = s.events.slice(0, 180);
}
export function reserveOffer(s, offer) {
  const w = s.suppliers.find((w) => w.id === offer.supplier),
    c = s.camps.find((c) => c.id === offer.camp),
    v = fleetTool(s).find((v) => v.id === offer.vehicle);
  requireRule(
    w && c && v && v.accepts.includes(offer.category),
    "Vehicle is unavailable or incompatible.",
  );
  requireRule(
    Number.isInteger(offer.qty) &&
      offer.qty > 0 &&
      offer.qty <=
        Math.min(
          v.capacity,
          available(s, w, offer.category),
          outstanding(s, c, offer.category),
        ),
    "Allocation exceeds available stock, demand or capacity.",
  );
  const route = itinerary(s, v.node, w.node, c.node);
  requireRule(route, "No valid route to the relief camp.");
  const m = {
    id: "MS-" + String(s.missions.length + 1).padStart(3, "0"),
    camp: c.id,
    supplier: w.id,
    vehicle: v.id,
    category: offer.category,
    qty: offer.qty,
    route,
    alternative: alternate(s, v.node, w.node, c.node, route),
    status: "Awaiting approval",
    created: Date.now(),
    revision: 1,
    collected: v.node === w.node,
    started: 0,
    reason: "Inventory, vehicle and route verified.",
  };
  s.missions.unshift(m);
  return m;
}
export const MS_PER_KM = 15000;
export function tracker(s, m, now = Date.now()) {
  const path = m.route.path;
  const distance =
    m.status === "Delivered"
      ? m.route.km
      : m.status === "En route"
        ? Math.min(m.route.km, Math.max(0, (now - m.started) / MS_PER_KM))
        : 0;
  let left = distance,
    idx = 0;
  while (idx < path.length - 1) {
    const km = edgeFor(s, path[idx], path[idx + 1]).km;
    if (left + 0.00001 < km) break;
    left -= km;
    idx++;
  }
  const a = s.nodes[path[idx]],
    b = s.nodes[path[idx + 1]] ?? a;
  const f =
    idx < path.length - 1
      ? Math.max(0, Math.min(1, left / edgeFor(s, a.id, b.id).km))
      : 0;
  return {
    node: a.id,
    index: idx,
    position: [a.lat + (b.lat - a.lat) * f, a.lng + (b.lng - a.lng) * f],
    progress:
      m.status === "Delivered" ? 1 : distance / Math.max(m.route.km, 0.01),
    eta: Math.max(0, Math.ceil(((m.route.km - distance) * MS_PER_KM) / 1000)),
  };
}
export function settle(s, now = Date.now()) {
  let changed = false;
  for (const m of s.missions.filter((m) => m.status === "En route")) {
    if (now - m.started < m.route.km * MS_PER_KM) continue;
    const w = s.suppliers.find((w) => w.id === m.supplier),
      c = s.camps.find((c) => c.id === m.camp),
      v = s.vehicles.find((v) => v.id === m.vehicle);
    requireRule(
      w && c && v && w.stock[m.category] >= m.qty,
      "Reserved inventory unavailable.",
    );
    w.stock[m.category] -= m.qty;
    c.delivered[m.category] += m.qty;
    v.node = c.node;
    m.status = "Delivered";
    m.finished = now;
    m.collected = true;
    log(
      s,
      "Fleet",
      "Delivery confirmed",
      m.id + " · " + v.id,
      m.qty +
        " " +
        m.category.toLowerCase() +
        " packs received at " +
        c.name +
        ".",
      "Complete",
      { mission: m.id },
    );
    changed = true;
  }
  return changed;
}
export function approve(s, id) {
  const m = s.missions.find((m) => m.id === id);
  requireRule(
    m?.status === "Awaiting approval",
    "Mission is no longer awaiting approval.",
  );
  const v = s.vehicles.find((v) => v.id === m.vehicle),
    w = s.suppliers.find((w) => w.id === m.supplier),
    c = s.camps.find((c) => c.id === m.camp);
  requireRule(
    v &&
      !v.broken &&
      v.capacity >= m.qty &&
      v.accepts.includes(m.category) &&
      !s.missions.some((x) => x !== m && active(x) && x.vehicle === v.id),
    "Vehicle assignment conflict.",
  );
  requireRule(
    available(s, w, m.category) >= 0 && outstanding(s, c, m.category) >= 0,
    "Reservation conflict.",
  );
  requireRule(
    m.route.path
      .slice(1)
      .every((p, i) => !edgeFor(s, p, m.route.path[i]).blocked),
    "Route changed. Coordinate a new plan.",
  );
  m.status = "En route";
  m.started = Date.now();
  log(
    s,
    "Command",
    "Dispatch approved",
    m.id + " · operator approval",
    v.id + " dispatched to " + c.name + ".",
    "Complete",
    { mission: m.id },
  );
}
