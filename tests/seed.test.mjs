import test from "node:test";
import assert from "node:assert/strict";
import { seed } from "../server/seed.mjs";
test("Hyderabad exercise has the specified population, fleet and suppliers", () => {
  const s = seed();
  assert.equal(s.camps.length, 3);
  assert.equal(s.suppliers.length, 5);
  assert.equal(s.vehicles.length, 8);
  assert.equal(
    s.camps.reduce((n, c) => n + c.residents, 0),
    2400,
  );
  for (const e of s.edges) {
    assert.ok(s.nodes[e.a] && s.nodes[e.b] && e.km > 0);
  }
});
