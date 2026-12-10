import express from "express";
import { resolve } from "node:path";
import app from "./app.mjs";
app.use(express.static("dist"));
app.get("/{*path}", (req, res) => res.sendFile(resolve("dist/index.html")));
app.listen(Number(process.env.PORT || 4100), "127.0.0.1", () =>
  console.log(
    "Sentinal API ready on http://127.0.0.1:" + (process.env.PORT || 4100),
  ),
);
