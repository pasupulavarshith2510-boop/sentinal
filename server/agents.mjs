import {
  active,
  alternate,
  approve,
  available,
  edgeFor,
  fleetTool,
  itinerary,
  log,
  requireRule,
  reserveOffer,
  routingTool,
  supplyTool,
  tracker,
} from "./domain.mjs";
import { categories } from "./seed.mjs";
let weatherCache = null;
export async function weatherTool() {
  if (
    weatherCache &&
    Date.now() - weatherCache.checked <
      (weatherCache.value.source === "Open-Meteo" ? 900000 : 60000)
  )
    return weatherCache.value;
  let value;
  try {
    const res = await fetch(
      "https://api.open-meteo.com/v1/forecast?latitude=17.385&longitude=78.4867&current=temperature_2m,precipitation,wind_speed_10m&timezone=Asia%2FKolkata",
      { signal: AbortSignal.timeout(4000) },
    );
    if (!res.ok) throw Error();
    const { current: c } = await res.json();
    if (
      !c ||
      ![c.temperature_2m, c.precipitation, c.wind_speed_10m].every(
        Number.isFinite,
      )
    )
      throw Error();
    value = {
      source: "Open-Meteo",
      temp: c.temperature_2m,
      rain: c.precipitation,
      wind: c.wind_speed_10m,
      time: c.time,
    };
  } catch {
    value = { source: "Unavailable" };
  }
  weatherCache = { checked: Date.now(), value };
  return value;
}
export async function chooseOffer(s, offers) {
  const first = offers[0],
    pool = offers.filter((o) => o.rank === first.rank).slice(0, 12);
  if (!process.env.GEMINI_API_KEY)
    return {
      offer: first,
      mode: "Deterministic",
      reason: "Highest camp priority, then most packs per weighted kilometre.",
    };
  try {
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
    const context = {
      weather: s.weather,
      incidents: s.incidents.slice(-4),
      camps: s.camps.map((c) => ({
        name: c.name,
        id: c.id,
        priority: c.priority,
        demand: c.demand,
        delivered: c.delivered,
      })),
      candidates: pool.map(({ key, qty, route }) => ({
        key,
        qty,
        km: route.km,
        hazardWeightedCost: route.cost,
      })),
    };
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" +
        encodeURIComponent(model) +
        ":generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY,
        },
        signal: AbortSignal.timeout(7500),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text:
                    "Select a single feasible simulated relief allocation from candidates by urgency, load and route cost. Return its exact key and the dominant decision factor. " +
                    JSON.stringify(context),
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              properties: {
                key: { type: "STRING", enum: pool.map((o) => o.key) },
                factor: {
                  type: "STRING",
                  enum: ["urgent demand", "shipment size", "route cost"],
                },
              },
              required: ["key", "factor"],
            },
          },
        }),
      },
    );
    if (!res.ok) throw Error();
    const data = await res.json(),
      decision = JSON.parse(
        data.candidates[0].content.parts
          .filter((p) => !p.thought)
          .map((p) => p.text)
          .join(""),
      );
    const offer = pool.find((o) => o.key === decision.key);
    if (
      !offer ||
      !["urgent demand", "shipment size", "route cost"].includes(
        decision.factor,
      )
    )
      throw Error();
    return {
      offer,
      mode: "Gemini",
      reason:
        "Gemini selected this validated allocation for " +
        decision.factor +
        ".",
    };
  } catch {
    return {
      offer: first,
      mode: "Deterministic",
      reason:
        "Gemini unavailable or response invalid. Ranked validated allocations locally.",
    };
  }
}
export async function assessWeather(s, trigger, weather = weatherTool) {
  s.weather = { ...(await weather()), checked: Date.now() };
  const risky = s.edges.filter((e) => e.hazard > 0 && !e.blocked).length;
  log(
    s,
    "Weather",
    "Hazards assessed",
    trigger + " · " + s.incidents.length + " exercise reports",
    (s.weather.source === "Open-Meteo"
      ? s.weather.temp + " °C from Open-Meteo. "
      : "Live weather unavailable. ") +
      risky +
      " open road segment(s) carry a flood penalty.",
  );
}
export async function coordinate(
  s,
  trigger,
  { weather = weatherTool, choose = chooseOffer, plan = true } = {},
) {
  await assessWeather(s, trigger, weather);
  const allocations = supplyTool(s);
  log(
    s,
    "Supply",
    "Inventory reconciled",
    "5 supplier ledgers · 3 demand registers",
    allocations.length +
      " feasible stock and demand matches after reservations.",
  );
  const fleet = fleetTool(s);
  log(
    s,
    "Fleet",
    "Fleet checked",
    s.vehicles.length + " vehicles · capacity and cargo checks",
    fleet.length + " available for assignment.",
  );
  const revised = reviewRoutes(s, trigger);
  const offers = routingTool(s, allocations, fleet);
  log(
    s,
    "Route",
    "Routes evaluated",
    "Dijkstra · " + s.edges.length + " weighted road segments",
    offers.length +
      " feasible allocations. " +
      s.edges.filter((e) => e.blocked).length +
      " blocked segment(s) excluded.",
  );
  if (!plan || revised) {
    log(
      s,
      "Command",
      "Plan reviewed",
      trigger,
      revised
        ? revised + " mission update(s). Revised dispatches require approval."
        : "Existing allocation retained.",
    );
    return;
  }
  if (!offers.length) {
    log(
      s,
      "Command",
      "No executable plan",
      trigger,
      allocations.length && fleet.length
        ? "No valid route or compatible vehicle for remaining stock."
        : "No unreserved stock, outstanding demand or available vehicle.",
      "Attention",
    );
    return;
  }
  const decision = await choose(s, offers),
    m = reserveOffer(s, decision.offer);
  s.mode = decision.mode;
  m.reason = decision.reason;
  log(
    s,
    "Command",
    "Mission proposed",
    trigger + " · " + decision.mode,
    m.id +
      " reserves " +
      m.qty +
      " " +
      m.category.toLowerCase() +
      " packs. " +
      decision.reason,
    "Approval",
  );
}
function reviewRoutes(s, trigger) {
  let revised = 0;
  for (const m of s.missions.filter(active)) {
    const v = s.vehicles.find((v) => v.id === m.vehicle),
      c = s.camps.find((c) => c.id === m.camp),
      w = s.suppliers.find((w) => w.id === m.supplier);
    const t = tracker(s, m),
      remaining = m.route.path.slice(t.index),
      collected =
        m.collected || m.route.path.slice(0, t.index + 1).includes(w.node);
    let pickup = collected ? null : w.node;
    const next = itinerary(s, t.node, pickup, c.node);
    if (
      !v.broken &&
      m.status !== "Held" &&
      next &&
      next.path.join() === remaining.join()
    ) {
      m.alternative = alternate(s, t.node, pickup, c.node, next);
      continue;
    }
    if (m.status === "Held" && (v.broken || !next)) continue;
    v.node = t.node;
    m.collected = collected;
    m.started = 0;
    m.revision++;
    s.replans++;
    revised++;
    m.route = next ?? { path: [v.node], km: 0, cost: 0 };
    m.alternative = next ? alternate(s, v.node, pickup, c.node, next) : null;
    m.status = v.broken || !next ? "Held" : "Awaiting approval";
    m.reason = v.broken
      ? "Vehicle breakdown. Cargo reserved pending repair."
      : !next
        ? "No valid route. Cargo held at the last reached waypoint."
        : "Replanned from " +
          s.nodes[v.node].name +
          " after " +
          trigger.toLowerCase() +
          ".";
    log(
      s,
      "Route",
      m.status === "Held" ? "Mission held" : "Route revised",
      m.id + " · " + trigger,
      m.reason,
      m.status === "Held" ? "Attention" : "Approval",
    );
  }
  return revised;
}
export const incidentTypes = [
  "Road closure",
  "Flooding",
  "Vehicle breakdown",
  "Supply shortage",
  "Demand surge",
];
export function incident(s, type, target) {
  requireRule(incidentTypes.includes(type), "Unknown incident type.");
  const m =
    s.missions.find((m) => m.status === "En route") ??
    s.missions.find((m) => m.status === "Awaiting approval");
  let detail, node, edge;
  if (type === "Road closure" || type === "Flooding") {
    const current = m ? tracker(s, m).index : 0;
    const segment = m?.route.path[current + 1]
      ? edgeFor(s, m.route.path[current], m.route.path[current + 1])
      : null;
    const e = target
      ? s.edges.find((e) => e.id === target)
      : (segment ?? s.edges.find((e) => !e.blocked));
    requireRule(e && !e.blocked, "Select an open road segment.");
    if (type === "Road closure") e.blocked = true;
    else {
      e.hazard = Math.min(10, e.hazard + 2);
      node = e.b;
    }
    edge = e.id;
    detail =
      s.nodes[e.a].name +
      " – " +
      s.nodes[e.b].name +
      (type === "Flooding" ? " flood penalty increased" : " closed");
  } else if (type === "Vehicle breakdown") {
    const v =
      s.vehicles.find((v) => v.id === (target || m?.vehicle)) ??
      (!target ? s.vehicles.find((v) => !v.broken) : null);
    requireRule(v && !v.broken, "Select an operational vehicle.");
    v.broken = true;
    detail = v.id + " reported a breakdown";
    node = v.node;
  } else if (type === "Supply shortage") {
    const w = target
      ? s.suppliers.find((w) => w.id === target)
      : s.suppliers.find((w) => categories.some((k) => available(s, w, k) > 0));
    requireRule(w, "No available supplier.");
    const k = [...categories].sort(
        (a, b) => available(s, w, b) - available(s, w, a),
      )[0],
      loss = Math.ceil(available(s, w, k) / 2);
    requireRule(loss > 0, "No unreserved stock to reduce.");
    w.stock[k] -= loss;
    detail =
      w.name + " lost " + loss + " unreserved " + k.toLowerCase() + " packs";
    node = w.node;
  } else {
    const c = target ? s.camps.find((c) => c.id === target) : s.camps[0];
    requireRule(c, "Unknown camp.");
    c.demand.Water += 100;
    detail = c.name + " requested 100 additional water packs";
    node = c.node;
  }
  s.incidents.push({
    id: s.incidents.length + 1,
    type,
    detail,
    node,
    edge,
    at: Date.now(),
  });
}
export async function action(s, body, deps) {
  const { type, id } = body;
  if (type === "approve") return approve(s, id);
  if (type === "coordinate")
    return coordinate(s, "Operator coordination", deps);
  if (type === "incident") {
    incident(s, body.incident, body.target);
    return coordinate(s, body.incident, deps);
  }
  if (type === "repair") {
    const v = s.vehicles.find((v) => v.id === id);
    requireRule(v?.broken, "Vehicle is already operational.");
    v.broken = false;
    log(
      s,
      "Fleet",
      "Repair completed",
      v.id,
      "Vehicle returned to operational status.",
    );
    return coordinate(s, "Vehicle repair", deps);
  }
  if (type === "restock") {
    const w = s.suppliers.find((w) => w.id === id);
    requireRule(
      w &&
        categories.includes(body.category) &&
        Number.isInteger(body.qty) &&
        body.qty > 0 &&
        body.qty <= 10000,
      "Choose a supplier, category and 1–10,000 packs.",
    );
    w.stock[body.category] += body.qty;
    log(
      s,
      "Supply",
      "Stock received",
      w.name,
      body.qty + " " + body.category + " packs added.",
    );
    return coordinate(s, "Inventory receipt", deps);
  }
  if (type === "cancel") {
    const m = s.missions.find((m) => m.id === id);
    requireRule(
      m && ["Awaiting approval", "Held"].includes(m.status),
      "Only pending or held missions can be released.",
    );
    m.status = "Cancelled";
    log(
      s,
      "Command",
      "Reservation released",
      id,
      "Stock and vehicle allocation released.",
    );
    return;
  }
  throw Object.assign(new Error("Unknown action."), { status: 400 });
}
