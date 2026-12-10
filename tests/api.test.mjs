import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/app.mjs";
test("persistent API rejects stale writes, runs demo and resets", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sentinal-test-"));
  process.env.SENTINAL_DB = join(dir, "test.sqlite");
  const deps = {
    weather: async () => ({ source: "Unavailable" }),
    choose: async (s, o) => ({
      offer: o[0],
      mode: "Deterministic",
      reason: "Validated",
    }),
  };
  const server = createApp(deps).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const url = "http://127.0.0.1:" + server.address().port + "/api";
  const post = (body) =>
    fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  try {
    const s = await (await fetch(url)).json(),
      id = s.missions[0].id;
    for (const command of [
      { type: "incident", incident: "Demand surge", target: null },
      { type: "approve", id: [] },
      { type: "restock", qty: -1 },
      { type: "restock", id: "WH-01", category: "Water", qty: 10001 },
      { type: "restock", id: "WH-01", category: "Water", qty: 1.5 },
      { type: "unknown" },
      { type: "approve" },
    ])
      assert.equal(
        (await post({ version: s.version, ...command })).status,
        400,
      );
    assert.equal(
      (await post({ type: "approve", version: s.version, id: "unknown" }))
        .status,
      409,
    );
    assert.equal(
      (
        await post({
          type: "incident",
          version: s.version,
          incident: "Road closure",
          target: "nonexistent-edge",
        })
      ).status,
      409,
    );
    const invalidJSON = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });
    assert.equal(invalidJSON.status, 400);
    assert.deepEqual(await invalidJSON.json(), { error: "Invalid JSON body." });
    const oversized = await post({ note: "a".repeat(11000) });
    assert.equal(oversized.status, 413);
    const foreign = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://unrelated.example",
      },
      body: JSON.stringify({ type: "reset", version: s.version }),
    });
    assert.equal(foreign.status, 400);
    assert.equal((await (await fetch(url)).json()).version, s.version);
    const requests = await Promise.all([
      post({ version: s.version, type: "approve", id }),
      post({ version: s.version, type: "approve", id }),
    ]);
    assert.deepEqual(requests.map((r) => r.status).sort(), [200, 409]);
    const approved = await (await fetch(url)).json();
    assert.equal(approved.missions[0].status, "En route");
    assert.equal(
      (await post({ version: approved.version, type: "cancel", id })).status,
      409,
    );
    const closed = await (
      await post({
        version: approved.version,
        type: "incident",
        incident: "Road closure",
      })
    ).json();
    assert.equal(closed.missions[0].revision, 2);
    assert.equal(closed.missions[0].status, "Awaiting approval");
    const reset = await (
      await post({ version: closed.version, type: "reset" })
    ).json();
    assert.equal(reset.replans, 0);
    assert.equal(reset.missions.length, 1);
  } finally {
    await new Promise((r) => server.close(r));
    rmSync(dir, { recursive: true, force: true });
  }
});
