<div align="center">
  <img src="public/sentinal.svg" alt="Sentinal emblem" width="76" />
  <h1>SENTINAL</h1>
  <p><strong>Autonomous Emergency Response &amp; Supply Chain Intelligence</strong></p>
  <p>From fragmented emergency data to coordinated, actionable relief missions.</p>
  <p>
    <a href="https://sentinal-command.vercel.app">Live demo</a> ·
    <a href="#quick-start">Quick start</a> ·
    <a href="#two-minute-judge-walkthrough">2-minute demo</a> ·
    <a href="#system-architecture">Architecture</a>
  </p>
  <p>PromptWars × NIAT-CDU | Challenge 02 — Autonomous Emergency Response &amp; Supply Chain Logistics Swarm</p>
</div>

## The problem

During floods and other disasters, a supply warehouse may hold enough stock while a nearby relief camp still goes without essential supplies. Road closures, vehicle breakdowns, incomplete information and competing priorities make manual coordination error-prone.

Emergency response requires more than locating resources on a map. It requires continually deciding what to send, where to send it, which vehicle can carry it, and how to adapt safely when the original plan fails.

## Our solution

Sentinal is an interactive, AI-assisted emergency operations command centre for a Hyderabad flood-response exercise. Five specialised agent stages reconcile weather context, camp demand, supplier inventory, fleet readiness and road constraints to produce feasible relief missions. An operator approves every initial and revised dispatch, while the system responds automatically to changing conditions.

**Autonomy with accountability:** the system plans and replans automatically; a human operator authorises initial and revised dispatches.

### At a glance

| 5 agents | 3 relief camps | 5 suppliers | 8 vehicles |
| --- | --- | --- | --- |
| **2,400** affected residents | **1,670** requested packs | **16** graph waypoints | **27** road segments |

*All figures above describe the seeded Hyderabad flood exercise, not real disaster statistics.*

### Challenge-to-solution mapping

| Challenge requirement | Sentinal implementation |
| --- | --- |
| Monitor weather conditions | Open-Meteo current temperature, precipitation and wind, with source, timestamp, 15-minute valid cache and 1-minute offline retry |
| Track vehicle locations | Elapsed-time simulated GPS positions, route progress, ETA and vehicle availability |
| Identify available supplies | Supplier stock and camp demand reconciliation, subtracting active reservations |
| Determine feasible delivery routes | Hazard-weighted Dijkstra routing over a graph excluding closed roads, plus alternate paths |
| Coordinate orders and deliveries | Mission generation, capacity and cargo checks, reservations, operator approval and atomic delivery settlement |
| Collaborative AI agents | Five specialised agent stages sharing consistent versioned state; Google Gemini supports command selection |
| Adapt to changing conditions | Incident-triggered review and replanning for road closures, flooding, breakdowns, supply shortages and demand surges |

## Two-minute judge walkthrough

1. Open [the live demo](https://sentinal-command.vercel.app) or run locally. Click **Reset demo** in **Command centre** to restore the seeded Hyderabad exercise (`2,400` affected residents, `1,670` requested packs, `8` vehicles). Five agent events record the initial proposal.
2. Expand **MS-001** in the **Mission queue**. Inspect its proposed cargo, vehicle, waypoint sequence and rationale. The solid green map line is the primary route; dashed purple shows the lowest-cost alternate path.
3. Click **Approve**. The mission changes to **En route** (`15` seconds per estimated kilometre), and simulated vehicle position, progress and ETA advance with elapsed time.
4. Before arrival, open **Simulate incident → Road closure → Automatic exercise target → Trigger incident**. The active route is reviewed from the last reached waypoint, the red closure marker appears, and a replacement route avoiding the blocked segment is proposed.
5. Inspect **R2** and the route-revision event. Because the itinerary changed, the mission waits in **Awaiting approval**. Click **Approve** to resume travel.
6. Open **Fleet management** and **Analytics** to observe delivery completion, inventory settlement and fulfilment calculated from the shared persisted ledger.
7. Test **Vehicle breakdown** and **Repair**, **Supply shortage**, **Demand surge**, **Receive stock** in **Supply network**, or **Release reservation** (`Cancelled`) on pending/held missions.

*What to look for:* a mission survives disruption without duplicating reservations, crossing a closed road, or dispatching a revised route without renewed operator approval. If all paths to a camp are closed or a vehicle breaks down, the mission enters **Held** with an explicit reason rather than forcing an invalid route.

## Core capabilities

- **Command centre:** geospatial map of suppliers, camps, vehicles, flood zones, road closures and alternate routes, with expandable map dialog, layer toggles, priority alert, live agent execution feed and mission queue.
- **Agent activity:** live five-agent roster and execution log (retaining the latest `180` events) with timestamps, triggers, input/output summaries, mission links, decision mode badges (`Gemini` / `Deterministic`) and statuses.
- **Supply network:** Water, Food and Medical pack ledgers, camp demand vs delivered meters, active reservations, network shortage summary and supplier restocking (`1–10,000` packs).
- **Fleet management:** vehicle class (`Cargo truck`, `Relief van`, `Medical van`), capacity, cargo compatibility, coordinates, live assignment progress and breakdown repair.
- **Incident simulation:** road closures, flooding hazard escalations, vehicle breakdowns, unreserved supply shortages and camp demand surges.
- **Analytics:** fulfilment KPIs, supply balance bar chart (with accessible tabular values), fleet status donut, camp fulfilment bars, mission pipeline and mission performance table.

## System architecture

```mermaid
flowchart TD
    A["Operator console (React + TypeScript)"] <-->|JSON and state polling| B["Express 5 API"]
    B --> C["Coordination workflow"]
    C --> W["Weather intelligence"]
    C --> S["Supply intelligence"]
    C --> F["Fleet intelligence"]
    W --> R["Route intelligence"]
    S --> R
    F --> R
    R --> D["Command agent"]
    D <-->|Shortlisted candidate IDs| G["Google Gemini API"]
    D --> V["Reservation & mission proposal"]
    V --> H["Operator approval"]
    H --> T["Simulated travel & settlement"]
    T --> P["Versioned SQLite / Blob state"]
    P --> B
    B -->|Incident or weather shift| C
```

The React client visualises state and submits versioned operator actions. The Express backend owns coordination, validation, routing, weather/Gemini calls and atomic persistence. Local development persists state in SQLite (`data/sentinal.sqlite`); hosted Vercel deployments persist the SQLite snapshot in private Vercel Blob using conditional ETag writes.

### Five-agent workflow

| Agent | Inputs and tools | Output |
| --- | --- | --- |
| **Weather Intelligence** | Open-Meteo Hyderabad current conditions (`temperature_2m`, `precipitation`, `wind_speed_10m`), exercise incidents, edge hazard flags | Weather source/timestamp validation and count of open hazardous segments |
| **Supply Intelligence** | Camp demand, supplier stock, active mission reservations | Feasible supplier/camp/category allocations and available quantities |
| **Fleet** | Vehicle capacity, accepted cargo categories, current waypoint, breakdown status, active assignments | Eligible vehicles and arrival delivery confirmation |
| **Route Intelligence** | Bidirectional weighted road graph, eligible fleet, supply allocations | Hazard-aware Dijkstra pickup/delivery itineraries and lowest-cost alternate routes |
| **Command** | Outputs from all four agents, priority ranking, operational context | Validated Gemini-assisted or deterministic mission proposal (`Awaiting approval`) |

### How Gemini is grounded

1. Deterministic tools generate all feasible allocations respecting remaining stock, unmet camp demand, vehicle capacity, cargo compatibility (`Medical` vans carry medical cargo only) and open routes.
2. The Command agent restricts the candidate pool to the highest feasible camp priority tier and shortlists up to `12` candidate keys.
3. Gemini receives weather summary, the latest `4` incidents, camp priorities/demand/delivered counts, and shortlisted candidate keys with quantities, kilometres and weighted costs.
4. A structured JSON response schema constrains Gemini to select one existing candidate `key` and one `factor` (`"urgent demand"`, `"shipment size"`, or `"route cost"`).
5. The server validates the selection against the candidate list and recomputes/rechecks route, capacity and reservations. Gemini cannot invent inventory, vehicles, coordinates or paths.

If `GEMINI_API_KEY` is unset, the per-process rate limit (`8` calls/minute) is reached, the request times out (`7.5s`), or the model response is invalid, the Command agent falls back automatically to deterministic ranking (`packs / (1 + route.cost)`) and labels the decision path in the UI and execution log.

### Routing and disruption response

The route engine runs Dijkstra's algorithm on a bidirectional graph. Blocked edges are excluded. Each open edge cost is:

`weighted_cost = estimated_distance_km × (1 + factor × hazard)`

`factor` is `2` by default and `3` when valid Open-Meteo observations report `precipitation > 0`. Weather alone never closes roads or changes physical distances. Routes must visit the pickup supplier when cargo is not yet collected. Alternate paths exclude individual primary segments and choose the lowest-cost surviving itinerary.

```mermaid
stateDiagram-v2
    [*] --> AwaitingApproval
    AwaitingApproval --> EnRoute: Operator approval
    EnRoute --> Delivered: Arrival & atomic settlement
    EnRoute --> Review: Incident or rain shift
    Review --> AwaitingApproval: Revised feasible route
    Review --> Held: Vehicle breakdown or no valid route
    Held --> Review: Repair or condition change
    AwaitingApproval --> Cancelled: Release reservation
    Held --> Cancelled: Release reservation
    Delivered --> [*]
```

## Security and operational integrity

- **Server-side credentials & input validation:** `GEMINI_API_KEY` and `BLOB_READ_WRITE_TOKEN` stay server-side. `POST /api` enforces `10 KB` JSON limits, `sec-fetch-site` and `Origin` same-origin checks, strict command schemas, and integer restock bounds (`1–10,000`).
- **Concurrency & invariants:** conditional writes (`version` in SQLite, `ifMatch` ETag in Vercel Blob) reject stale or concurrent mutations with HTTP `409` and refresh client state. `effectiveAt` freezes vehicle waypoint positions prior to async weather/model calls so a vehicle cannot cross a newly closed road during network latency.
- **Reservation & settlement integrity:** open missions reserve full load against both supplier stock and camp demand; supply shortages only deduct unreserved stock; no vehicle can hold two open assignments; delivery debits stock, credits camp delivery and frees the vehicle atomically.
- **Weather validation:** rejects invalid measurements, negative precipitation/wind, non-ISO timestamps and observations older than `2` hours; deduplicates concurrent refreshes.

## Technology stack

| Layer | Technologies |
| --- | --- |
| User interface | React 19, TypeScript (strict), Vite 6 |
| Styling & controls | Tailwind CSS, native accessible buttons and `<dialog>`, Lucide icons |
| Mapping | Leaflet, bundled offline Hyderabad OpenStreetMap SVG basemap |
| Backend | Node.js 24, Express 5 |
| Generative AI | Google Gemini REST API (`generateContent` with JSON `responseSchema`) |
| Weather | Open-Meteo current forecast API |
| Persistence | `node:sqlite`; private Vercel Blob for hosted snapshots |
| Analytics | Recharts (lazy-loaded chunk) |
| Testing | Node.js built-in test runner (`node --test`) |
| Deployment | Vercel |

## Quick start

### Requirements

- Node.js `24.x`
- pnpm `11.25.0` (`npm install -g pnpm@11.25.0`)
- Optional `GEMINI_API_KEY` for Gemini-assisted command selection

### Installation and local run

```sh
git clone https://github.com/pasupulavarshith2510-boop/sentinal.git
cd sentinal
pnpm install --frozen-lockfile
pnpm dev
```

Open `http://127.0.0.1:5173`. Vite proxies `/api` to Express on port `4100`. The SQLite database is created automatically in the ignored `data/` directory on first access.

### Enable Gemini (optional)

Copy `.env.example` to `.env` and configure a server-side key:

```env
PORT=4100
GEMINI_API_KEY=your_api_key_here
GEMINI_MODEL=gemini-3.5-flash
SENTINAL_DB=data/sentinal.sqlite
```

Restart the server after updating `.env`. Never commit `.env` or share credentials. Without a working key, Sentinal runs in validated deterministic mode.

### Build, test and audit

```sh
pnpm test
pnpm run build
pnpm start
pnpm audit
```

`pnpm start` serves the built production client and API at `http://127.0.0.1:4100`.

## Repository structure

```text
sentinal/
├── api/
│   └── index.mjs              # Vercel serverless Express entry point
├── public/
│   ├── sentinal.svg           # Brand emblem
│   ├── fonts/                 # Self-hosted Barlow Condensed font and OFL licence
│   └── map/                   # Offline Hyderabad SVG basemap and attribution
├── scripts/
│   └── dev.mjs                # Local dev launcher (Express + Vite)
├── server/
│   ├── agents.mjs             # Five-agent coordination, Gemini selection, incident review
│   ├── app.mjs                # Express API, validation, same-origin checks
│   ├── domain.mjs             # Dijkstra routing, offers, reservations, travel, settlement
│   ├── seed.mjs               # Seeded Hyderabad flood exercise
│   ├── start.mjs              # Local production server
│   ├── store.mjs              # SQLite + conditional Vercel Blob persistence
│   └── weather.mjs            # Open-Meteo client, caching and observation validation
├── src/
│   ├── Analytics.tsx          # Lazy-loaded charts and performance tables
│   ├── App.tsx                # Command centre shell, navigation, incident modal
│   ├── Map.tsx                # Operations map, controls, layers and expanded view
│   ├── mapLayers.ts           # Leaflet network, route and marker synchronisation
│   ├── metrics.ts             # Shared supply balance and KPI calculations
│   ├── panels.tsx             # Mission queue, supply network, fleet and agent panels
│   ├── styles.css             # Command centre dark theme and responsive rules
│   ├── types.ts               # Strict TypeScript domain contracts
│   ├── ui.tsx                 # Shared formatting and badge helpers
│   ├── useSimulation.ts       # Polling, visibility refresh and versioned command hook
│   └── components/ui/         # Native Button component
├── tests/
│   ├── agents.test.mjs        # Coordination, breakdown/repair, boundary timing tests
│   ├── api.test.mjs           # HTTP validation, concurrency (409), persistence tests
│   ├── domain.test.mjs        # Routing, capacity, reservation and settlement tests
│   ├── gemini.test.mjs        # Candidate grounding, thought filtering and fallback tests
│   ├── seed.test.mjs          # Hyderabad scenario invariants
│   └── weather.test.mjs       # Cache, coalescing, failure recovery and validation tests
├── .env.example
├── package.json
├── pnpm-lock.yaml
└── vercel.json
```

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api` | Settle completed trips, refresh weather if stale, and return current versioned state |
| `POST` | `/api` | Execute a validated, version-checked operator action |

Supported `POST` action types: `coordinate`, `approve`, `incident`, `repair`, `restock`, `cancel`, `reset`. Stale `version` values return HTTP `409`.

## Deployment

Import the repository into Vercel as a Vite project using Node.js 24 and production branch `main`. Connect a **private Vercel Blob** store before deploying (Vercel supplies `BLOB_READ_WRITE_TOKEN` server-side). Optionally configure `GEMINI_API_KEY` and `GEMINI_MODEL` in Vercel Environment Variables and redeploy. Missing Blob configuration in production returns HTTP `503` so state is never silently dropped across cold starts.

## Validation and verification

- **Automated tests (`pnpm test`):** `20` passing tests across `6` test files covering weighted routing, capacity/reservation invariants, atomic settlement, five-agent orchestration, waypoint-boundary timing under weather/model latency, Gemini candidate validation and fallback, Open-Meteo error recovery and HTTP API concurrency (`409`).
- **Type safety & bundle (`pnpm run build`):** strict TypeScript (`tsc --noEmit` with `noUnusedLocals` and `noUnusedParameters`) and Vite production bundle with lazy-loaded Recharts (`Analytics` chunk).
- **Dependency audit (`pnpm audit`):** `0` known vulnerabilities across production and development dependencies.

## Scope, limitations and responsible use

- All relief camps, stock levels, vehicle GPS positions, hazard incidents and delivery confirmations are simulated.
- Open-Meteo observations are external weather model data with a source timestamp used only to adjust the simulated flood penalty.
- Waypoint distances are approximate (`15` seconds per km simulated travel); street turn restrictions and live traffic feeds are omitted.
- The demo uses a single shared operator role; anyone with access can alter or reset the shared exercise. Production deployment would require authentication, role-based access, isolated sessions and verified field telemetry.
- Sentinal is a competition prototype and must not be used for real-world emergency dispatch.

## Development notes

- **Initial baseline:** established the Hyderabad flood exercise, five-agent backend, SQLite/Blob persistence, Leaflet basemap and automated tests.
- **Hardening & visual refinement:** added Open-Meteo caching/validation, live route progress tooltips, strict TypeScript checks, waypoint-boundary timing protection, repair hold-reason fixes and split frontend/server modules (`weather.mjs`, `mapLayers.ts`, `metrics.ts`, `useSimulation.ts`).
- **Final Antigravity engineering & QA pass:** resolved expanded map stacking and viewport containment, fixed map layer popover occlusion and Escape/outside-click dismissal, eliminated duplicate `<select>` dropdown carets, restored mission status badge visibility at `<= 1280px` and mobile widths, improved `--ink-3` contrast for WCAG AA compliance, formatted weather timestamps, added `visibilitychange` state refresh, guarded edge-case nullability, and added regression tests for `refreshWeather` boundary safety, Gemini `thought`-part filtering and API command bounds.

## Credits

- **Google Gemini** — structured JSON command selection
- **Open-Meteo** — current weather conditions
- **OpenStreetMap contributors / OpenFreeMap / OpenMapTiles** — basemap data ([attribution](public/map/ATTRIBUTION.txt))
- **Leaflet** — interactive map rendering

Built for **PromptWars × NIAT-CDU**.
