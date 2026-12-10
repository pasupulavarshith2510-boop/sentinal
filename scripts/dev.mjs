import { spawn } from "node:child_process";
const jobs = [
  ["--env-file-if-exists=.env", "server/start.mjs"],
  ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1"],
].map((args) => spawn(process.execPath, args, { stdio: "inherit" }));
function stop(code) {
  for (const job of jobs) job.kill();
  process.exit(code);
}
for (const job of jobs) job.once("exit", (code) => stop(code ?? 0));
process.on("SIGINT", () => stop(0));
