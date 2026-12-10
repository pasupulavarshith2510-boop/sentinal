import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../server/seed.mjs";
import {
  shortest,
  alternate,
  itinerary,
  reserveOffer,
  fleetTool,
  routingTool,
  supplyTool,
  approve,
  settle,
  available,
} from "../server/domain.mjs";
const offer = (s) => routingTool(s, supplyTool(s), fleetTool(s))[0];
test("observed rain increases the cost of flagged roads without closing them", () => {
  const s = {
    nodes: { a: {}, b: {}, c: {} },
    edges: [
      { id: "direct", a: "a", b: "b", hazard: 1, km: 1 },
      { id: "ac", a: "a", b: "c", hazard: 0, km: 1.75 },
      { id: "cb", a: "c", b: "b", hazard: 0, km: 1.75 },
    ],
  };
  assert.equal(shortest(s, "a", "b").cost, 3);
  s.weather = { source: "Open-Meteo", rain: 1 };
  assert.deepEqual(shortest(s, "a", "b").path, ["a", "c", "b"]);
  assert.ok(s.edges.every((e) => !e.blocked));
  s.edges[1].blocked = true;
  assert.equal(shortest(s, "a", "b").km, 1);
});
test("the alternate includes pickup and destination over open segments", () => {
  const s = seed(),
    start = "sec",
    pickup = "nam",
    end = "cha";
  const primary = itinerary(s, start, pickup, end);
  const other = alternate(s, start, pickup, end, primary);
  assert.ok(other);
  assert.notDeepEqual(other.path, primary.path);
  assert.equal(other.path[0], start);
  assert.ok(other.path.includes(pickup));
  assert.equal(other.path.at(-1), end);
  for (let i = 1; i < other.path.length; i++)
    assert.ok(
      s.edges.some(
        (e) =>
          !e.blocked &&
          [e.a, e.b].includes(other.path[i - 1]) &&
          [e.a, e.b].includes(other.path[i]),
      ),
    );
});
test("weighted routing avoids hazards, excludes closures and reports disconnected destinations", () => {
  const s = {
    nodes: { a: {}, b: {}, c: {} },
    edges: [
      { id: "ab", a: "a", b: "b", km: 2, hazard: 1 },
      { id: "ac", a: "a", b: "c", km: 1.4, hazard: 0 },
      { id: "cb", a: "c", b: "b", km: 1.4, hazard: 0 },
    ],
  };
  assert.deepEqual(shortest(s, "a", "b").path, ["a", "c", "b"]);
  s.edges[1].blocked = true;
  assert.deepEqual(shortest(s, "a", "b").path, ["a", "b"]);
  s.edges[0].blocked = true;
  assert.equal(shortest(s, "a", "b"), null);
});
test("reservations cannot double-book a vehicle or exceed stock, camp demand or capacity", () => {
  const s = seed(),
    o = offer(s),
    w = s.suppliers.find((w) => w.id === o.supplier);
  assert.throws(() => reserveOffer(s, { ...o, qty: 10000 }));
  reserveOffer(s, o);
  assert.equal(available(s, w, o.category), w.stock[o.category] - o.qty);
  assert.throws(() => reserveOffer(s, o));
});
test("a medical van cannot carry water and broken vehicles cannot dispatch", () => {
  const s = seed(),
    o = offer(s);
  assert.throws(() =>
    reserveOffer(s, { ...o, vehicle: "HYD-03", category: "Water" }),
  );
  const m = reserveOffer(s, o);
  s.vehicles.find((v) => v.id === m.vehicle).broken = true;
  assert.throws(() => approve(s, m.id));
});
test("only approval starts travel and delivery settles once", () => {
  const s = seed(),
    m = reserveOffer(s, offer(s)),
    c = s.camps.find((c) => c.id === m.camp);
  settle(s, Date.now() + 1e7);
  assert.equal(c.delivered[m.category], 0);
  approve(s, m.id);
  assert.throws(() => approve(s, m.id));
  settle(s, Date.now() + 1e7);
  settle(s, Date.now() + 2e7);
  assert.equal(c.delivered[m.category], m.qty);
  assert.equal(fleetTool(s).length, 8);
});
