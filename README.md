<div align="center">

<img src="public/sentinal.svg" alt="Sentinal emblem" width="76" />

# SENTINAL

### Autonomous Emergency Response & Supply Chain Intelligence

**From fragmented emergency data to coordinated, actionable relief missions.**

[![Demo](https://img.shields.io/badge/Live_Demo-Sentinal-10b981?style=flat-square)](https://sentinal-command.vercel.app)
![Event](https://img.shields.io/badge/PromptWars-NIAT--CDU-2563eb?style=flat-square)
![AI](https://img.shields.io/badge/AI-Google_Gemini-4285F4?style=flat-square)
![Status](https://img.shields.io/badge/Status-Hackathon_Prototype-f59e0b?style=flat-square)

[Live demo](https://sentinal-command.vercel.app) · [Quick start](#quick-start) · [Judge demo](#two-minute-judge-demo) · [Architecture](#system-architecture) · [Quality assurance](#validation-and-evaluation)

**PromptWars × NIAT-CDU | 10 December 2026**  
Challenge 02 — Autonomous Emergency Response & Supply Chain Logistics Swarm

</div>

---

## The problem

During floods and other disasters, a supply warehouse may have enough stock while a nearby relief camp still goes without essential supplies. Road closures, vehicle failures, incomplete information and competing priorities make manual coordination difficult.

Emergency response requires more than locating resources on a map. It requires continually deciding **what to send, where to send it, which vehicle can carry it, and how to adapt when the original plan fails.**

## Our solution

Sentinal is an interactive, AI-assisted emergency operations command centre. Five specialised agents reconcile weather, resource demand, inventory, fleet readiness and route constraints to produce feasible relief missions. An operator approves dispatch, while the system responds to changing conditions and proposes revised routes.

Unlike a chatbot that merely describes what should happen, Sentinal converts coordinated decisions into stateful missions, inventory reservations, simulated vehicle movement and measurable delivery outcomes.

> **Autonomy with accountability:** the system plans and replans automatically; a human operator authorises initial and revised dispatches.

## At a glance

| 5 agents | 3 relief camps | 5 suppliers | 8 vehicles |
| :---: | :---: | :---: | :---: |
| **2,400** affected residents | **1,670** requested packs | **16** graph waypoints | **27** road segments |

All figures above describe the seeded Hyderabad flood exercise, not actual disaster statistics.

## Challenge-to-solution mapping

| Challenge requirement | Sentinal implementation |
| --- | --- |
| Monitor weather conditions | Open-Meteo current temperature, precipitation and wind, with source and timestamp |
| Track vehicle locations | Time-driven simulated GPS positions, route progress, ETA and vehicle availability |
| Identify available supplies | Supplier stock and camp demand reconciliation, including outstanding reservations |
| Determine feasible delivery routes | Hazard-weighted Dijkstra routing over a graph with closures and alternate paths |
| Coordinate orders and deliveries | Mission generation, capacity checks, reservations, operator approval and delivery settlement |
| Collaborative AI agents | Five specialised agent stages sharing consistent state; Gemini supports the command decision |
| Adapt to changing conditions | Incident-triggered review and replanning for road closures, flooding, breakdowns and shortages |

## Two-minute judge demo

1. Open the [live demo](https://sentinal-command.vercel.app) or run locally. Select **Reset demo** in Command centre to restore the seeded exercise.
2. Expand mission **MS-001**. Inspect its proposed cargo, vehicle, route and agent execution events. The green line is the primary route; dashed purple shows an alternative, when available.
3. Click **Approve**. The mission becomes **En route** and its simulated vehicle, progress and ETA update with elapsed time.
4. Before arrival, select **Simulate incident → Road closure → Automatic exercise target → Trigger incident**. The active route is reviewed, the road closure is displayed, and an alternative mission route is proposed.
5. Inspect **R2** and the route revision event. Approve the revised dispatch to resume movement.
6. Open **Fleet management** and **Analytics**. Observe delivery completion, inventory reconciliation and fulfilment calculated from the shared exercise state.

**What to look for:** the same mission survives an unexpected disruption without duplicating reservations, silently ignoring a closure or dispatching a revised route without approval. If no feasible route exists, the mission is held rather than forcing an invalid path.

## Core capabilities

- **Command centre:** geospatial view of warehouses, camps, vehicles, flood areas, closures, mission queue and operations indicators.
- **Agent activity:** real execution events with timestamps, triggers, input/output summaries, outcomes and status.
- **Supply network:** water, food and medical packs; supplier ledgers, camp demand, reserved stock and restocking.
- **Fleet management:** cargo compatibility, vehicle capacity, existing assignments, breakdowns, repairs and simulated travel.
- **Incident simulation:** test disruptions such as road closures, flooding, vehicle breakdowns, supply shortages and demand surges.
- **Analytics:** delivered resources, demand fulfilment, supply and fleet utilisation derived from current simulation data.
- **Repeatable exercise:** one-click reset, bundled offline basemap and deterministic planning fallback for unreliable connectivity.

## System architecture

```mermaid
flowchart TD
    A["Operator console"] <-->|JSON and state polling| B["Express API"]
    B --> C["Coordination workflow"]
    C --> W["Weather intelligence"]
    C --> S["Supply intelligence"]
    C --> F["Fleet intelligence"]
    W --> R["Route intelligence"]
    S --> R
    F --> R
    R --> D["Command agent"]
    D <-->|Validated candidates| G["Google Gemini"]
    D --> V["Mission reservation"]
    V --> H["Operator approval"]
    H --> T["Simulated travel and delivery"]
    T --> P["Versioned SQLite state"]
    P --> B
    B -->|New incident| C
```

The React client visualises the state and sends operator actions. The Express backend owns the coordination workflow, validation, routing and persistence. It calls Gemini and Open-Meteo server-side. The local SQLite snapshot is the shared state; hosted deployments persist that snapshot in private Vercel Blob.

## Five-agent workflow

| Agent | Tools and inputs | Output |
| --- | --- | --- |
| **Weather Intelligence** | Open-Meteo, exercise incidents, hazard flags | Weather context and hazardous segment assessment |
| **Supply Intelligence** | Camp demand, supplier stock, reservations | Feasible stock-to-demand allocations |
| **Fleet** | Capacity, cargo compatibility, waypoint, breakdown and assignment status | Available vehicles |
| **Route Intelligence** | Weighted road graph, eligible vehicles and supply allocations | Feasible pickup/delivery itineraries and alternative routes |
| **Command** | Validated candidate allocations and operational context | Gemini-assisted or deterministic mission selection |

The agents operate as specialised stages of a shared orchestration workflow, not five independent LLM instances. They exchange structured operational outputs and record execution events. The Command agent is the LLM-assisted component.

### How Gemini is grounded

1. Deterministic tools generate feasible allocations using current stock, remaining demand, vehicle constraints and valid pickup/delivery routes.
2. The Command agent shortlists up to 12 candidates from the highest feasible priority group.
3. Gemini receives weather, recent incidents, camp demand and candidate IDs, quantities and route costs.
4. A structured JSON response selects one existing candidate ID and a decision factor: urgent demand, shipment size or route cost.
5. The server validates the response against the shortlist. Gemini cannot invent cargo quantities, vehicles, coordinates or paths.

If no API key is configured, Gemini times out, or the response is invalid, the engine chooses a validated candidate locally. The UI explicitly identifies Gemini or deterministic mode.

### Routing and allocation

The route engine uses Dijkstra's algorithm on a bidirectional simulation graph. Each open edge has a cost:

```text
weighted_cost = estimated_distance_km × (1 + factor × hazard)
```

`factor` is `2` by default and `3` when valid Open-Meteo observations report `precipitation > 0`. Blocked edges are excluded. Routes must include the pickup site when cargo has not yet been collected. Alternatives are found by excluding individual primary segments and choosing the lowest-cost surviving itinerary.

The deterministic command policy prioritises the highest feasible camp severity, then ranks candidates by packs per weighted kilometre. This is a practical heuristic, not a claim of globally optimal disaster logistics.

### Disruption response

```mermaid
stateDiagram-v2
    [*] --> Proposed
    Proposed --> EnRoute: Operator approval
    EnRoute --> Delivered: Arrival and settlement
    EnRoute --> Review: Incident
    Review --> Revised: Feasible replacement route
    Review --> Held: No route or vehicle failure
    Revised --> EnRoute: Operator reapproval
    Held --> Review: Repair or changed conditions
    Delivered --> [*]
```

This is a conceptual mission lifecycle. Vehicle breakdowns preserve outstanding cargo reservations, repairs trigger route review, and isolated destinations remain held until an executable route is available.

### Operational integrity

- Reservations prevent simultaneous missions from claiming the same supplier stock or remaining camp demand.
- A vehicle cannot hold multiple open assignments; incompatible cargo and broken vehicles are excluded.
- Delivery settlement debits supplier stock, credits camp delivery and releases the vehicle together.
- Conditional writes reject stale or concurrent operator updates with HTTP 409.
- Invalid or unavailable AI responses fall back to validated deterministic candidates.
- Replanning pauses travel at the last reached waypoint and awaits renewed approval.

### Reliability and accessibility hardening

- Weather-driven replanning captures the effective time before external weather I/O so a waypoint boundary cannot inadvertently let a moving vehicle cross a newly blocked segment without reapproval.
- Malformed or empty Gemini responses trigger deterministic fallback; non-answer thought parts are excluded from response parsing.
- API commands are schema-validated with a 10 KB request limit, same-origin safeguards and optimistic concurrency checks. Credentials stay on the server.
- The client avoids unnecessary idle updates and hidden-tab polling; returning to a visible tab triggers an immediate refresh. Analytics is loaded separately from the main dashboard.
- Keyboard-accessible dialogs, a skip-to-content link, visible focus indicators, improved text contrast, reduced-motion support and labelled map controls support accessible operation.

## Technology stack

| Layer | Technologies |
| --- | --- |
| User interface | React 19, TypeScript, Vite |
| Design system | Tailwind CSS, native accessible Button & `<dialog>`, Lucide |
| Mapping | Leaflet, bundled SVG OpenStreetMap basemap |
| Backend | Node.js 24, Express 5 |
| Generative AI | Google Gemini API, structured JSON responses |
| Weather | Open-Meteo |
| Algorithms | Dijkstra, priority-based allocation, reservation ledger |
| Persistence | SQLite; private Vercel Blob for hosted snapshots |
| Analytics | Recharts |
| Testing | Node.js built-in test runner |
| Deployment | Vercel |

## Quick start

### Requirements

- Node.js 24.x
- pnpm 11.25.0
- Git
- Optional Gemini API key for LLM-assisted command selection
- Internet for live weather and Gemini (the core exercise has a deterministic fallback)

### Installation

```bash
git clone https://github.com/pasupulavarshith2510-boop/sentinal.git
cd sentinal
npm install -g pnpm@11.25.0
pnpm install --frozen-lockfile
pnpm dev
```

Open **http://127.0.0.1:5173**. Vite proxies API requests to Express on port 4100. SQLite is initialised automatically in the ignored `data/` directory.

### Enable Gemini (optional)

Copy `.env.example` to `.env` and supply your own credentials:

```dotenv
PORT=4100
GEMINI_API_KEY=your_api_key_here
GEMINI_MODEL=gemini-3.5-flash
SENTINAL_DB=data/sentinal.sqlite
```

Use a Gemini model available to your account. Restart the development server after changing configuration. Obtain an API key from [Google AI Studio](https://aistudio.google.com/apikey).

Never commit or share the actual key. Without a working key, Sentinal remains usable in deterministic mode.

### Build and test

```bash
pnpm test
pnpm run build
pnpm start
```

Production serves the client and API at **http://127.0.0.1:4100**.

## Repository structure

```text
sentinal/
├── api/
│   └── index.mjs          # Hosted Express entry point
├── public/
│   ├── sentinal.svg       # Brand emblem
│   └── map/              # Offline basemap and attribution
├── scripts/
│   └── dev.mjs            # Development launcher
├── server/
│   ├── agents.mjs         # Agent coordination, Gemini, incident handling
│   ├── app.mjs            # Express API and validation
│   ├── domain.mjs         # Routing, offers, reservations and travel
│   ├── weather.mjs        # Weather retrieval and caching
│   ├── seed.mjs           # Hyderabad exercise
│   ├── start.mjs          # Production server
│   └── store.mjs          # SQLite and hosted snapshot persistence
├── src/
│   ├── App.tsx            # Command centre and operator workflow
│   ├── Map.tsx            # Geographic visualisation
│   ├── Analytics.tsx      # Operational metrics
│   ├── panels.tsx         # Supply, fleet and agent panels
│   ├── mapLayers.ts        # Map-layer rendering utilities
│   ├── metrics.ts          # Derived operational metrics
│   ├── useSimulation.ts    # Simulation state and polling lifecycle
│   └── components/       # Reusable interface components
├── tests/                 # Automated regression tests
├── .env.example           # Public configuration template
├── package.json
├── pnpm-lock.yaml
└── vercel.json
```

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api` | Read exercise state, settle completed trips and refresh weather when due |
| POST | `/api` | Perform a validated, versioned operator action |

Supported action types: `coordinate`, `approve`, `incident`, `repair`, `restock`, `cancel`, `reset`.

Example request to initiate coordination:

```json
{
  "type": "coordinate",
  "version": 1
}
```

Use the current version from GET rather than assuming version 1. A stale version returns HTTP 409 and requires refreshing the state.

## Deployment

Import the repository into Vercel as a Vite project using Node.js 24 and branch `main`. Connect a **private Vercel Blob** store to the project. Vercel provides `BLOB_READ_WRITE_TOKEN` server-side. Configure the optional Gemini environment variables and redeploy.

The hosted function loads a SQLite snapshot into a temporary directory, applies the operation and conditionally persists the snapshot using an ETag. A missing Blob configuration returns HTTP 503 instead of silently losing exercise data. This architecture is appropriate for a small shared demo, not a high-volume operational dispatch service.

## Validation and evaluation

The repository includes automated tests covering:

| Test area | Coverage |
| --- | --- |
| Routing | Hazard-weighted paths, blocked roads, disconnected graph |
| Allocation | Capacity, stock, remaining demand and duplicate assignment constraints |
| Mission lifecycle | Approval, simulated travel, exactly-once delivery settlement |
| Multi-agent coordination | Initial proposal, disruption, replanning, breakdown and repair |
| Gemini | Valid candidate selection, thought-part filtering, empty candidates and fallback |
| Weather | Cache/staleness behaviour and waypoint-boundary regression |
| API | Persistence, stale-write rejection, invalid commands, restock bounds, cancellation constraints and reset |
| Seed | Expected exercise population, fleet and suppliers |

### Latest reported local QA checkpoint — 10 December 2026

| Check | Result |
| --- | --- |
| Automated regression suite | 20 passed, 0 failed, 0 skipped |
| TypeScript | 0 errors; strict checks passed |
| Production build | Passed |
| Dependency audit | `pnpm audit` (`--prod` and full): 0 known vulnerabilities found |
| Browser mission lifecycle | Dispatch, incident-triggered route revision, reapproval and delivery verified |
| Additional browser scenarios | Breakdown, repair, cancellation, shortage, demand surge, restocking and refresh persistence verified |
| Browser errors | No console/page errors or failed HTTP requests observed in inspected sessions |
| Accessibility | Keyboard and responsive UI inspection; improved focus, contrast and map controls |

These results describe the final checked-in candidate. Re-run the commands against the exact checked-out revision to reproduce the results. The local Gemini tests used mocked responses and deterministic fallback because an API key was not configured in that environment. A live Gemini request requires valid server-side credentials.

```bash
pnpm test
pnpm exec tsc --noEmit
pnpm run build
pnpm audit --prod
```

No unmeasured accuracy, response-time savings or real-world impact figures are claimed.

Suggested evaluation criteria during the demo: valid routes avoid closed segments, proposed loads fit capacity, reservations remain consistent, delivery changes the ledger once, and incident-driven revisions require approval.

## Impact and future scope

Sentinal demonstrates how structured AI decisions and deterministic logistics tools can give relief coordinators a common operational view, reduce manual reconciliation and support faster adaptation when conditions change.

A production system would require validated road and hazard feeds, verified supplier inventories, actual GPS telemetry, authenticated multi-role access, independent exercises, durable event retention, background processing, stronger availability guarantees and integration with emergency authorities.

## Limitations and responsible use

- All relief camps, stock levels, vehicle positions, hazard incidents and delivery confirmations are simulated.
- Open-Meteo conditions are external weather model data, not verified field reports or official emergency alerts. Exercise flooding determines simulated hazard penalties.
- Waypoint distances are approximate; the graph does not model all streets or turn restrictions.
- The simulated travel rate is 15 seconds per estimated kilometre, not a real ETA.
- The hosted demo uses a shared operator role; anyone with access can alter or reset that exercise.
- Sentinal is a hackathon prototype, **not a certified emergency-dispatch system**. Routes must not be treated as verified safe in a real disaster. Human authorities remain responsible for operational decisions.

## Development and verification

Sentinal was developed during PromptWars × NIAT-CDU using AI-assisted engineering tools. Codex supported the initial full-stack implementation and subsequent engineering hardening; FreeBuff contributed interface refinements; Google Antigravity supported the final code review, browser verification, accessibility polish and targeted regression fixes. Changes were reviewed against the original working implementation, with the final emphasis on correctness, reproducibility and maintaining a reliable demonstration.

## Credits

- [Google Gemini](https://ai.google.dev/) — LLM-assisted command selection
- [Open-Meteo](https://open-meteo.com/) — weather conditions
- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) — map data; see [basemap attribution](public/map/ATTRIBUTION.txt)
- [Leaflet](https://leafletjs.com/) — map rendering

**Built for PromptWars × NIAT-CDU, hosted on Hack2skill.**

<div align="center">

**SENTINAL — Coordinated intelligence when it matters most.**

</div>
