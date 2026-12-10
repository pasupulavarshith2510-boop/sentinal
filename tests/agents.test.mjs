import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../server/seed.mjs";
import { coordinate, action } from "../server/agents.mjs";
import { edgeFor, active } from "../server/domain.mjs";
const deps = {
  weather: async () => ({ source: "Unavailable" }),
  choose: async (s, o) => ({
    offer: o[0],
    mode: "Deterministic",
    reason: "Test ranking",
  }),
};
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
