import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../server/seed.mjs";
import {
  shortest,
  reserveOffer,
  fleetTool,
  routingTool,
  supplyTool,
  approve,
  settle,
  available,
} from "../server/domain.mjs";
const offer = (s) => routingTool(s, supplyTool(s), fleetTool(s))[0];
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
