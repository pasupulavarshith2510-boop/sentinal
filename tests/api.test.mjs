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
    const requests = await Promise.all([
      post({ version: s.version, type: "approve", id }),
      post({ version: s.version, type: "approve", id }),
    ]);
    assert.deepEqual(requests.map((r) => r.status).sort(), [200, 409]);
    const approved = await (await fetch(url)).json();
    assert.equal(approved.missions[0].status, "En route");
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
