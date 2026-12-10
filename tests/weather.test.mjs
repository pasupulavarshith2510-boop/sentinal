import test from "node:test";
import assert from "node:assert/strict";
import { createWeatherTool } from "../server/weather.mjs";

const observed = {
  temperature_2m: 26,
  precipitation: 1,
  wind_speed_10m: 12,
  time: "2026-12-10T12:00",
};
const noon = Date.parse("2026-12-10T12:00:00+05:30");

test("concurrent weather reads share one request and preserve its timestamp", async () => {
  let calls = 0,
    now = noon;
  const weather = createWeatherTool(
    async () => {
      calls++;
      return Response.json({ current: observed });
    },
    () => now,
  );
  const [a, b] = await Promise.all([weather(), weather()]);
  assert.equal(a.source, "Open-Meteo");
  assert.deepEqual(a, b);
  now += 30000;
  assert.equal((await weather()).checked, noon);
  assert.equal(calls, 1);
});
test("weather recovers after a failed request and rejects stale observations", async () => {
  let now = noon,
    calls = 0;
  const weather = createWeatherTool(
    async () => {
      if (++calls === 1) throw new Error("offline");
      return Response.json({ current: observed });
    },
    () => now,
  );
  assert.equal((await weather()).source, "Unavailable");
  now += 59000;
  assert.equal((await weather()).source, "Unavailable");
  assert.equal(calls, 1);
  now += 1000;
  assert.equal((await weather()).source, "Open-Meteo");
  now += 3 * 3600000;
  assert.equal((await weather()).source, "Unavailable");
});
test("invalid weather measurements never reach the planner", async () => {
  for (const invalid of [
    { time: "yesterday" },
    { precipitation: -1 },
    { wind_speed_10m: null },
  ]) {
    const weather = createWeatherTool(
      async () => Response.json({ current: { ...observed, ...invalid } }),
      () => noon,
    );
    assert.equal((await weather()).source, "Unavailable");
  }
});
