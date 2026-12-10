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
import { weatherTool } from "./weather.mjs";
export { weatherTool } from "./weather.mjs";

// Limit paid requests in one warm process. Validated local ranking remains
// available during bursts, including requests that later lose a version race.
const modelRequests = [];
function allowModelRequest(now) {
  while (modelRequests.length && now - modelRequests[0] >= 60_000)
    modelRequests.shift();
  if (modelRequests.length >= 8) return false;
  modelRequests.push(now);
  return true;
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
  if (!allowModelRequest(Date.now()))
    return {
      offer: first,
      mode: "Deterministic",
      reason:
        "Model request budget reached. Ranked validated allocations locally.",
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
      text = data?.candidates?.[0]?.content?.parts
        ?.filter((p) => !p.thought && typeof p.text === "string")
        .map((p) => p.text)
        .join(""),
      decision = text ? JSON.parse(text) : null;
    const offer = decision
      ? pool.find((o) => o.key === decision.key)
      : undefined;
    if (
      !offer ||
      !decision ||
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
  const reading = await weather();
  s.weather = { ...reading, checked: reading.checked ?? Date.now() };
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
      " open road segment(s) carry a flood penalty." +
      (s.weather.source === "Open-Meteo" && s.weather.rain > 0
        ? " Reported precipitation increases the exercise penalty on those segments."
        : ""),
  );
}
export async function refreshWeather(s, weather) {
  const effectiveAt = Date.now();
  const wet = s.weather.source === "Open-Meteo" && s.weather.rain > 0;
  await assessWeather(s, "Scheduled weather refresh", weather);
  if (wet !== (s.weather.source === "Open-Meteo" && s.weather.rain > 0)) {
    const revised = reviewRoutes(s, "Weather context changed", effectiveAt);
    log(
      s,
      "Command",
      "Weather review",
      "Updated routing penalty",
      revised
        ? revised + " revised mission(s) require review."
        : "Existing itineraries retained.",
    );
  }
}
export async function coordinate(
  s,
  trigger,
  { weather = weatherTool, choose = chooseOffer, plan = true } = {},
  effectiveAt = Date.now(),
) {
  await assessWeather(s, trigger, weather);
  const allocations = supplyTool(s);
  log(
    s,
    "Supply",
    "Inventory reconciled",
    `${s.suppliers.length} supplier ledgers · ${s.camps.length} demand registers`,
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
  const revised = reviewRoutes(s, trigger, effectiveAt);
  const offers = plan && !revised ? routingTool(s, allocations, fleet) : [];
  log(
    s,
    "Route",
    "Routes evaluated",
    "Dijkstra · " + s.edges.length + " weighted road segments",
    (plan && !revised
      ? offers.length + " feasible allocations. "
      : "Existing mission routes reviewed. ") +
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
    { mode: decision.mode, mission: m.id },
  );
}
function reviewRoutes(s, trigger, effectiveAt = Date.now()) {
  let revised = 0;
  for (const m of s.missions.filter(active)) {
    const v = s.vehicles.find((v) => v.id === m.vehicle),
      c = s.camps.find((c) => c.id === m.camp),
      w = s.suppliers.find((w) => w.id === m.supplier);
    const t = tracker(s, m, effectiveAt),
      remaining = m.route.path.slice(t.index),
      collected =
        m.collected || m.route.path.slice(0, t.index + 1).includes(w.node);
    const pickup = collected ? null : w.node;
    const next = itinerary(s, t.node, pickup, c.node);
    if (
      !v.broken &&
      m.status !== "Held" &&
      next &&
      next.path.join() === remaining.join()
    ) {
      // Keep the full approved itinerary while the tracker advances over it.
      if (m.status === "Awaiting approval") m.route = next;
      m.alternative = alternate(s, t.node, pickup, c.node, next);
      continue;
    }
    const holdReason = v.broken
      ? "Vehicle breakdown. Cargo reserved pending repair."
      : !next
        ? "No valid route. Cargo held at the last reached waypoint."
        : null;
    if (
      m.status === "Held" &&
      holdReason === m.reason &&
      m.route.path.length === 1
    )
      continue;
    v.node = t.node;
    m.collected = collected;
    m.started = 0;
    m.revision++;
    s.replans++;
    revised++;
    const feasible = v.broken ? null : next;
    m.route = feasible ?? { path: [v.node], km: 0, cost: 0 };
    m.alternative = feasible
      ? alternate(s, v.node, pickup, c.node, feasible)
      : null;
    m.status = holdReason ? "Held" : "Awaiting approval";
    m.reason =
      holdReason ??
      `Replanned from ${s.nodes[v.node].name} after ${trigger.toLowerCase()}.`;
    log(
      s,
      "Route",
      m.status === "Held" ? "Mission held" : "Route revised",
      m.id + " · " + trigger,
      m.reason,
      m.status === "Held" ? "Attention" : "Approval",
      { mission: m.id },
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
export function incident(s, type, target, effectiveAt = Date.now()) {
  requireRule(incidentTypes.includes(type), "Unknown incident type.");
  const m =
    s.missions.find((m) => m.status === "En route") ??
    s.missions.find((m) => m.status === "Awaiting approval");
  let detail, node, edge;
  if (type === "Road closure" || type === "Flooding") {
    const current = m ? tracker(s, m, effectiveAt).index : 0;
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
    const assignment = s.missions.find(
      (mission) => mission.vehicle === v.id && active(mission),
    );
    node = assignment ? tracker(s, assignment, effectiveAt).node : v.node;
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
    at: effectiveAt,
  });
}
export async function action(s, body, deps) {
  const { type, id } = body;
  if (type === "approve") return approve(s, id);
  if (type === "coordinate")
    return coordinate(s, "Operator coordination", deps);
  if (type === "incident") {
    // Freeze affected waypoint positions before weather or model I/O.
    const effectiveAt = Date.now();
    incident(s, body.incident, body.target, effectiveAt);
    return coordinate(s, body.incident, deps, effectiveAt);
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
      "Complete",
      { mission: id },
    );
    return;
  }
  throw Object.assign(new Error("Unknown action."), { status: 400 });
}
