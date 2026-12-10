import express from "express";
import { seed } from "./seed.mjs";
import { action, assessWeather, coordinate } from "./agents.mjs";
import { settle, tracker } from "./domain.mjs";
import { withState } from "./store.mjs";
export function createApp(deps) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "10kb" }));
  app.all(["/api", "/api/"], async (req, res, next) => {
    try {
      if (!["GET", "POST"].includes(req.method)) return res.sendStatus(405);
      res.set("Cache-Control", "private, no-store");
      const write = req.method === "POST";
      if (
        write &&
        (!req.is("application/json") ||
          req.headers["sec-fetch-site"] === "cross-site")
      )
        return res
          .status(400)
          .json({ error: "Use a same-origin JSON request." });
      const { state, version } = await withState(async (s, version) => {
        if (write && (!req.body || req.body.version !== version))
          throw Object.assign(
            new Error(
              "Simulation changed. Review the current state and retry.",
            ),
            { status: 409 },
          );
        if (!s || (write && req.body.type === "reset")) {
          s = seed();
          await coordinate(s, "Scenario initialised", deps);
          return { state: s, save: true };
        }
        let changed = settle(s);
        if (!write && Date.now() - (s.weather.checked ?? 0) >= 900000) {
          await assessWeather(s, "Scheduled weather refresh", deps?.weather);
          changed = true;
        }
        if (write) await action(s, req.body, deps);
        return { state: s, save: changed || write };
      });
      const now = Date.now();
      res.json({
        ...state,
        version,
        missions: state.missions.map((m) => ({
          ...m,
          ...tracker(state, m, now),
        })),
      });
    } catch (e) {
      next(e);
    }
  });
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500)
      console.error("Simulation request failed", err.name, err.code ?? "");
    res.status(status).json({
      error:
        status < 500 || status === 503
          ? err.message
          : "Simulation storage is temporarily unavailable. Please retry.",
    });
  });
  return app;
}
export default createApp();
