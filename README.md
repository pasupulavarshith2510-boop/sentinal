# Sentinal

A Hyderabad flood-response exercise for coordinating supply packs, relief camps and vehicle dispatches. Start at **Command centre**. A seeded run creates a real pending mission through the five-agent workflow. The operator approves every initial or revised dispatch.

## Run locally

Use Node.js 24 and pnpm 11.25.0. With Node and npm installed, `npm install -g pnpm@11.25.0` installs the matching package manager.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open **http://127.0.0.1:5173**. Vite proxies `/api` to Express on port 4100. The SQLite database is created in the ignored `data/` directory on first access. The bundled OpenStreetMap basemap works offline.

For Gemini, copy `.env.example` to `.env`, set `GEMINI_API_KEY` on the server and restart. Set `GEMINI_MODEL` to a Flash model available to that account. With no key, a timeout, or an invalid model response, the command agent uses deterministic ranking. The UI identifies the mode used for the latest proposal. A failed weather request displays the source as unavailable.

```sh
pnpm test
pnpm run build
pnpm start
```

The production server serves the built client and API at **http://127.0.0.1:4100**.

## Two-minute demo

1. Click **Reset demo**. The simulation seeds three camps, five suppliers, eight vehicles, 2,400 affected residents and 1,670 requested packs. Five agent events record the new proposal.
2. Expand **MS-001** in the mission queue. Inspect its cargo, vehicle and waypoint sequence. The solid green map line is the proposed route. The dashed purple line is an alternate.
3. Click **Approve**. The mission changes to **En route**. Vehicle positions, ETA and progress advance with elapsed time. Each estimated kilometre takes 15 seconds in the exercise.
4. Before delivery, select **Simulate incident → Road closure → Automatic exercise target → Trigger incident**. This closes the next segment of the moving mission. Look for **Rev 2**, the red closure, a new green route and a route-revision event. The revised dispatch waits for approval.
5. Approve again. Open **Fleet management** to follow the truck. Once the trip finishes, **Analytics** shows delivered packs, fleet utilisation and fulfilment from the same persisted state.
6. Try the other incident types or add stock in **Supply network**. A breakdown holds the load, and **Repair** recomputes its route. If all connections to a camp close, the queue explains the hold. **Reset demo** restores the starting exercise in one click.

## Architecture

| Component                          | Responsibility                                                                                              |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| React, TypeScript, Vite            | Responsive operator console, mission approval, incident controls and live state polling                     |
| Tailwind, shadcn/ui Button, Lucide | Keyboard-accessible controls, status treatments and map symbols                                             |
| Leaflet and OpenStreetMap          | Offline Hyderabad basemap, simulated fleet, warehouses, camps, flood areas, closures and alternative routes |
| Express                            | Same-origin JSON actions, input validation, server-side weather and Gemini requests                         |
| SQLite                             | Atomic versioned simulation snapshot shared by all five agents                                              |
| Recharts                           | Demand, stock and delivery comparisons calculated from the current ledger                                   |

### Agent tools and execution

- **Weather Intelligence** takes Open-Meteo's Hyderabad current conditions and exercise incident reports. It records the weather source and counts hazardous open segments. Weather is fetched during coordination and refreshed every 15 minutes while the dashboard is open. Exercise flooding controls the road penalties.
- **Supply Intelligence** joins camp demand to supplier stock by category and subtracts outstanding reservations. Its output contains feasible supplier/camp/category combinations and available quantities.
- **Fleet** reads vehicle class, capacity, current waypoint, breakdown status and existing assignments. It returns eligible vehicles and confirms delivery on arrival.
- **Route Intelligence** runs Dijkstra over a bidirectional graph. Blocked edges are excluded. Edge cost is estimated distance multiplied by `1 + 2 × hazard`. Alternative routes are found by excluding individual primary segments and choosing the lowest-cost surviving itinerary. Pickup and destination are both required.
- **Command** combines the outputs and restricts proposals to the highest feasible priority. Gemini may choose only from a short list of validated allocation IDs and decision factors. The server derives all quantities, coordinates, paths and results. Deterministic mode ranks loads by packs per weighted kilometre. Each run logs its trigger, inputs, outputs, status and timestamp.

### Inventory, travel and concurrency

An outstanding mission reserves its full load against both the supplier and the camp. Stock remains in the reserved ledger until receipt. Delivery debits the supplier, credits the camp and releases the vehicle together. A released reservation restores availability. Medical vans accept medical cargo only. No vehicle can hold two open assignments.

Vehicle movement follows elapsed wall time. A read or write settles completed trips, even after a browser closes. Replanning pauses travel at the last reached graph waypoint. The new route must pass through the pickup site if the vehicle has yet to reach it. The route progress bar resets for the revised leg.

`GET /api` reads the shared exercise. `POST /api` accepts a current `version` and one of `coordinate`, `approve`, `incident`, `repair`, `restock`, `cancel` or `reset`. Conditional writes reject stale or concurrent operator actions with HTTP 409. The UI refreshes state and displays the conflict.

## Vercel

Import the repository as a Vite project with Node.js 24 and production branch `main`. Connect a **private Vercel Blob** store to the project before deployment. Vercel provides the server-only `BLOB_READ_WRITE_TOKEN`. Optionally configure the Gemini variables in the project environment and redeploy.

The function in `api/index.mjs` exposes the same Express app as local development. Each hosted request opens a private SQLite snapshot in a temporary directory. State changes write the snapshot back to private Blob using a conditional ETag. Reads bypass the Blob cache. A missing store produces a 503 so the dashboard cannot silently lose its state after a cold start. This small shared-exercise design trades throughput for simple durable deployment.

## Scope and limitations

All camps, supplies, hazards, vehicles, GPS positions and delivery confirmations are simulated. A pack is a standard loading unit across categories. The graph uses approximate waypoint distances, omits street turn restrictions and has no live road-closure feed. Routes are estimates for demonstrations and cannot certify real-world emergency access. Open-Meteo current conditions are external model data with a source timestamp, independent of the exercise.

The demo has a shared operator role. Anyone with access to the deployment can change or reset the same simulation. Long-running operational use would need authentication, separate exercises, durable event retention, background execution and verified field data. The activity log retains the latest 180 agent events. Weather and Gemini require network access. Delivery needs only the persisted exercise state and clock.

The basemap carries attribution in the map and in [the map source notes](public/map/ATTRIBUTION.txt). Dependencies, build products, working databases, logs and credentials are excluded from Git.
