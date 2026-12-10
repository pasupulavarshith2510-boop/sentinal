import express from "express";
import { categories, seed } from "./seed.mjs";
import {
  action,
  coordinate,
  incidentTypes,
  refreshWeather,
} from "./agents.mjs";
import { settle, tracker } from "./domain.mjs";
import { weatherRefreshMs } from "./weather.mjs";
import { withState } from "./store.mjs";
const actions = new Set([
  "reset",
  "coordinate",
  "approve",
  "cancel",
  "repair",
  "restock",
  "incident",
]);
const identifier = (value) =>
  typeof value === "string" && value.length > 0 && value.length <= 80;

function validCommand(body) {
  if (!body || !actions.has(body.type) || !identifier(body.version))
    return false;
  switch (body.type) {
    case "incident":
      return (
        incidentTypes.includes(body.incident) &&
        (body.target === undefined ||
          body.target === "" ||
          identifier(body.target))
      );
    case "restock":
      return (
        identifier(body.id) &&
        categories.includes(body.category) &&
        Number.isInteger(body.qty) &&
        body.qty > 0 &&
        body.qty <= 10000
      );
    case "approve":
    case "cancel":
    case "repair":
      return identifier(body.id);
    default:
      return true;
  }
}

export function createApp(deps) {
  const app = express();
  app.use((req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    next();
  });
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
          ["cross-site", "same-site"].includes(req.headers["sec-fetch-site"]) ||
          (req.headers.origin &&
            URL.parse(req.headers.origin)?.host !== req.get("host")))
      )
        return res
          .status(400)
          .json({ error: "Use a same-origin JSON request." });
      if (write && !validCommand(req.body))
        return res.status(400).json({ error: "Invalid simulation command." });
      const { state, version } = await withState(async (s, version) => {
        if (write && req.body.version !== version)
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
        if (
          !write &&
          Date.now() - (s.weather.checked ?? 0) >= weatherRefreshMs(s.weather)
        ) {
          await refreshWeather(s, deps?.weather);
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
  app.use((err, req, res, _next) => {
    if (err.type === "entity.parse.failed")
      return res.status(400).json({ error: "Invalid JSON body." });
    if (err.type === "entity.too.large")
      return res.status(413).json({ error: "Request body exceeds 10 KB." });
    const status = err.status || 500;
    if (status >= 500)
      console.error("Simulation request failed", err.name, err.code ?? "");
    res.status(status).json({
      error:
        status === 409 || status === 400
          ? err.message
          : "Simulation storage is temporarily unavailable. Please retry.",
    });
  });
  return app;
}
export default createApp();
