import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../server/seed.mjs";
import { coordinate, action, refreshWeather } from "../server/agents.mjs";
import { edgeFor, active, MS_PER_KM } from "../server/domain.mjs";
const deps = {
  weather: async () => ({ source: "Unavailable" }),
  choose: async (s, o) => ({
    offer: o[0],
    mode: "Deterministic",
    reason: "Test ranking",
  }),
};
test("cancelling releases the allocation without settling a delivery", async () => {
  const s = seed();
  await coordinate(s, "Reset", deps);
  const m = s.missions[0],
    stock = structuredClone(s.suppliers),
    camps = structuredClone(s.camps);
  await action(s, { type: "cancel", id: m.id }, deps);
  await assert.rejects(action(s, { type: "approve", id: m.id }, deps));
  await coordinate(s, "Next mission", deps);
  assert.equal(s.missions[0].vehicle, m.vehicle);
  assert.equal(s.missions[0].qty, m.qty);
  assert.equal(s.missions[0].camp, m.camp);
  assert.deepEqual(s.suppliers, stock);
  assert.deepEqual(s.camps, camps);
  assert.equal(s.missions.filter(active).length, 1);
});
test("empty stock records an explicit no-plan outcome", async () => {
  const s = seed();
  for (const w of s.suppliers) w.stock = { Food: 0, Water: 0, Medical: 0 };
  await coordinate(s, "Empty ledgers", deps);
  assert.equal(s.missions.length, 0);
  assert.equal(s.events[0].action, "No executable plan");
});
test("five agents propose, operator dispatches, closure triggers a new route and approval", async () => {
  const s = seed();
  await coordinate(s, "Reset", deps);
  assert.equal(new Set(s.events.map((e) => e.agent)).size, 5);
  const m = s.missions[0],
    old = m.route.path.slice();
  await action(s, { type: "approve", id: m.id }, deps);
  await action(s, { type: "incident", incident: "Road closure" }, deps);
  assert.equal(m.status, "Awaiting approval");
  assert.notDeepEqual(m.route.path, old);
  assert.equal(s.replans, 1);
  assert.ok(
    m.route.path
      .slice(1)
      .every((p, i) => !edgeFor(s, m.route.path[i], p).blocked),
  );
  assert.equal(s.missions.filter(active).length, 1);
  await action(s, { type: "approve", id: m.id }, deps);
  assert.equal(m.status, "En route");
});
test("breakdown holds cargo; repair requests approval; isolated camp reports no valid route", async () => {
  const s = seed();
  await coordinate(s, "Init", deps);
  const m = s.missions[0];
  await action(
    s,
    { type: "incident", incident: "Vehicle breakdown", target: m.vehicle },
    deps,
  );
  assert.equal(m.status, "Held");
  await action(s, { type: "repair", id: m.vehicle }, deps);
  assert.equal(m.status, "Awaiting approval");
  const camp = s.camps.find((c) => c.id === m.camp);
  for (const e of s.edges.filter((e) => [e.a, e.b].includes(camp.node)))
    e.blocked = true;
  await coordinate(s, "Closures", deps);
  assert.equal(m.status, "Held");
  assert.match(m.reason, /No valid route/);
});
test("shortage respects reserved stock and a demand surge adds actual packs", async () => {
  const s = seed();
  await coordinate(s, "Init", deps);
  const m = s.missions[0];
  await action(
    s,
    { type: "incident", incident: "Supply shortage", target: m.supplier },
    deps,
  );
  assert.ok(
    s.suppliers.find((w) => w.id === m.supplier).stock[m.category] >= m.qty,
  );
  const before = s.camps[0].demand.Water;
  await action(s, { type: "incident", incident: "Demand surge" }, deps);
  assert.equal(s.camps[0].demand.Water, before + 100);
});

test("weather latency cannot move a vehicle across a newly closed road", async (t) => {
  const s = seed();
  await coordinate(s, "Initial proposal", deps);
  const m = s.missions[0];
  await action(s, { type: "approve", id: m.id }, deps);
  const [start, end] = m.route.path;
  let clock = m.started + edgeFor(s, start, end).km * MS_PER_KM - 100;
  t.mock.method(Date, "now", () => clock);
  await action(
    s,
    { type: "incident", incident: "Road closure" },
    {
      ...deps,
      weather: async () => {
        clock += 2000;
        return { source: "Unavailable" };
      },
    },
  );
  assert.equal(m.status, "Awaiting approval");
  assert.equal(m.revision, 2);
  assert.equal(m.route.path[0], start);
  assert.ok(edgeFor(s, start, end).blocked);
  assert.ok(
    m.route.path
      .slice(1)
      .every((n, i) => !edgeFor(s, m.route.path[i], n).blocked),
  );
});

test("repairing a disconnected vehicle updates the hold reason only once", async () => {
  const s = seed();
  await coordinate(s, "Reset", deps);
  const m = s.missions[0];
  await action(
    s,
    { type: "incident", incident: "Vehicle breakdown", target: m.vehicle },
    deps,
  );
  const camp = s.camps.find((c) => c.id === m.camp);
  for (const edge of s.edges.filter((e) => [e.a, e.b].includes(camp.node)))
    edge.blocked = true;
  await action(s, { type: "repair", id: m.vehicle }, deps);
  assert.equal(m.status, "Held");
  assert.match(m.reason, /No valid route/);
  const revision = m.revision;
  await coordinate(s, "Review", { ...deps, plan: false });
  assert.equal(m.revision, revision);
});

test("weather refresh transitioning to rain triggers route review without moving across boundary", async (t) => {
  const s = seed();
  s.weather = { source: "Open-Meteo", temp: 28, rain: 0, wind: 8, checked: 0 };
  // Flag a segment on the initial route with flood hazard so rain changes optimal path
  await coordinate(s, "Init", {
    ...deps,
    weather: async () => ({ source: "Open-Meteo", temp: 28, rain: 0, wind: 8 }),
  });
  const m = s.missions[0];
  await action(s, { type: "approve", id: m.id }, deps);
  const [start, nextNode] = m.route.path;
  const firstEdge = edgeFor(s, start, nextNode);
  firstEdge.hazard = 6;
  let clock = m.started + firstEdge.km * MS_PER_KM - 100;
  t.mock.method(Date, "now", () => clock);
  await refreshWeather(s, async () => {
    clock += 2000;
    return { source: "Open-Meteo", temp: 25, rain: 4, wind: 14 };
  });
  assert.equal(s.weather.rain, 4);
  assert.equal(m.status, "Awaiting approval");
  assert.equal(m.revision, 2);
  assert.equal(m.route.path[0], start);
  assert.notEqual(m.route.path[1], nextNode);
});
