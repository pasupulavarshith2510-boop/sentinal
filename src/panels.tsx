import { useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  Boxes,
  BrainCircuit,
  Check,
  ChevronDown,
  ChevronRight,
  CloudRain,
  Database,
  GitBranch,
  Package,
  Route,
  Truck,
  Warehouse,
  Wrench,
  X,
} from "lucide-react";

import type { State, Event, Stock, Cargo } from "./types";
import { cargo, openMission } from "./types";
import { Badge, Button, num, time } from "./ui";
export type Run = (
  type: string,
  data?: Record<string, unknown>,
) => Promise<boolean>;
export const sum = (o: Stock) => Object.values(o).reduce((a, b) => a + b, 0);
export function stats(s: State) {
  const demand = s.camps.reduce((n, c) => n + sum(c.demand), 0),
    delivered = s.camps.reduce((n, c) => n + sum(c.delivered), 0);
  const active = s.missions.filter(openMission),
    available = s.vehicles.filter(
      (v) => !v.broken && !active.some((m) => m.vehicle === v.id),
    ).length;
  return {
    demand,
    delivered,
    active,
    available,
    fulfil: demand ? Math.round((delivered / demand) * 100) : 0,
    completed: s.missions.filter((m) => m.status === "Delivered").length,
  };
}
const agents = {
  Weather: [CloudRain, "sky"],
  Supply: [Boxes, "mint"],
  Fleet: [Truck, "amber"],
  Route: [GitBranch, "purple"],
  Command: [BrainCircuit, "cyan"],
} as const;
function AgentIcon({ name }: { name: string }) {
  const [Icon, color] = agents[name as keyof typeof agents] ?? agents.Command;
  return (
    <span className={"agent-icon " + color}>
      <Icon size={16} />
    </span>
  );
}
export function Feed({
  events,
  full = false,
  onView,
}: {
  events: Event[];
  full?: boolean;
  onView?: () => void;
}) {
  const [filter, setFilter] = useState("All");
  const filtered = events.filter(
    (e) => !full || filter === "All" || e.agent === filter,
  );
  return (
    <section className="panel feed">
      <header className="panel-head">
        <div className="panel-title">
          <Activity size={18} />
          <h2>Agent activity</h2>
        </div>
        {full ? (
          <select
            aria-label="Filter agent"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {["All", ...Object.keys(agents)].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        ) : (
          <span className="soft-count">5 agents</span>
        )}
      </header>
      <div className={"feed-list " + (full ? "full" : "")}>
        {filtered.slice(0, full ? 180 : 5).map((e) => (
          <div className="feed-row" key={e.id}>
            <AgentIcon name={e.agent} />
            <div className="feed-body">
              <div className="feed-meta">
                <strong>{e.agent} agent</strong>
                <time>{time(e.at)}</time>
              </div>
              <p>{e.action}</p>
              {full && (
                <>
                  <div className="event-detail">Input · {e.input}</div>
                  <div className="event-detail">Output · {e.output}</div>
                  <Badge tone={e.status === "Complete" ? "mint" : "amber"}>
                    {e.status}
                  </Badge>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      {!full && (
        <button className="feed-link" onClick={onView}>
          View execution log <ChevronRight size={14} />
        </button>
      )}
    </section>
  );
}
export function Missions({
  s,
  run,
  busy,
}: {
  s: State;
  run: Run;
  busy: boolean;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  return (
    <section className="panel missions">
      <header className="panel-head">
        <div className="panel-title">
          <Route size={18} />
          <h2>Mission queue</h2>
          <span className="soft-count">
            {s.missions.filter(openMission).length} open
          </span>
        </div>
        <Button disabled={busy} onClick={() => run("coordinate")}>
          <GitBranch size={14} />
          Create mission
        </Button>
      </header>
      {s.missions.length === 0 ? (
        <p className="empty">
          No missions yet. Create a mission to coordinate a dispatch.
        </p>
      ) : (
        s.missions.map((m) => {
          const c = s.camps.find((c) => c.id === m.camp)!,
            w = s.suppliers.find((w) => w.id === m.supplier)!;
          return (
            <div className="mission-wrap" key={m.id}>
              <div className="mission-row">
                <div className="shipment">
                  <span className="shipment-icon">
                    <Package size={19} />
                  </span>
                  <div>
                    <div className="mission-id">
                      {m.id} <span> / </span> {m.vehicle}
                    </div>
                    <strong>{c.name} relief camp</strong>
                  </div>
                </div>
                <div className="mission-meta">
                  {m.qty} {m.category.toLowerCase()} packs
                  <small>
                    {m.route.km} km · Rev {m.revision}
                  </small>
                </div>
                <Badge
                  tone={
                    m.status === "Awaiting approval"
                      ? "amber"
                      : m.status === "Held"
                        ? "red"
                        : m.status === "Cancelled"
                          ? "muted"
                          : "mint"
                  }
                >
                  {m.status}
                </Badge>
                <div className="mission-actions">
                  {m.status === "Awaiting approval" && (
                    <Button
                      variant="primary"
                      disabled={busy}
                      onClick={() => run("approve", { id: m.id })}
                    >
                      <Check size={14} />
                      Approve
                    </Button>
                  )}
                  <button
                    className="icon"
                    title={"Mission details " + m.id}
                    aria-expanded={expanded === m.id}
                    onClick={() => setExpanded(expanded === m.id ? null : m.id)}
                  >
                    <ChevronDown size={16} />
                  </button>
                </div>
              </div>
              {m.status === "En route" && (
                <div className="mission-progress">
                  <progress value={m.progress} max="1" />
                  <small>
                    {Math.floor(m.progress * 100)}% · {m.eta}s estimated
                  </small>
                </div>
              )}
              {(expanded === m.id || m.status === "Held") && (
                <div className="mission-details">
                  <p>{m.reason}</p>
                  <p>
                    {w.name} ·{" "}
                    {m.route.path.map((id) => s.nodes[id].name).join(" → ")}
                  </p>
                  {["Awaiting approval", "Held"].includes(m.status) && (
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => run("cancel", { id: m.id })}
                    >
                      <X size={13} />
                      Release reservation
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </section>
  );
}
export function Supply({
  s,
  run,
  busy,
}: {
  s: State;
  run: Run;
  busy: boolean;
}) {
  const [w, setW] = useState(s.suppliers[0].id),
    [k, setK] = useState<Cargo>("Water"),
    [qty, setQty] = useState("50");
  const held = (field: "camp" | "supplier", id: string, category: Cargo) =>
    s.missions
      .filter(
        (m) => openMission(m) && m[field] === id && m.category === category,
      )
      .reduce((n, m) => n + m.qty, 0);
  return (
    <div className="page-stack">
      <section className="panel">
        <header className="panel-head">
          <div className="panel-title">
            <Warehouse size={18} />
            <h2>Supplier inventory</h2>
          </div>
          <span className="soft-count">Available / reserved packs</span>
        </header>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Supplier</th>
                {cargo.map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.suppliers.map((w) => (
                <tr key={w.id}>
                  <td>
                    <strong>{w.name}</strong>
                    <small>
                      {w.id} · {s.nodes[w.node].name}
                    </small>
                  </td>
                  {cargo.map((k) => (
                    <td key={k}>
                      {w.stock[k] - held("supplier", w.id, k)}{" "}
                      <em>/ {held("supplier", w.id, k)}</em>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            run("restock", { id: w, category: k, qty: Number(qty) });
          }}
        >
          <label>
            Receive stock
            <select value={w} onChange={(e) => setW(e.target.value)}>
              {s.suppliers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Category
            <select value={k} onChange={(e) => setK(e.target.value as Cargo)}>
              {cargo.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Packs
            <input
              type="number"
              min="1"
              max="10000"
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </label>
          <Button disabled={busy}>
            <ArrowDownToLine size={15} />
            Receive
          </Button>
        </form>
      </section>
      <section className="panel">
        <header className="panel-head">
          <div className="panel-title">
            <Boxes size={18} />
            <h2>Relief camp demand</h2>
          </div>
          <span className="soft-count">Outstanding packs</span>
        </header>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Camp</th>
                <th>Priority</th>
                {cargo.map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.camps.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.name}</strong>
                    <small>{num(c.residents)} residents</small>
                  </td>
                  <td>
                    <Badge
                      tone={
                        c.priority === "Critical"
                          ? "red"
                          : c.priority === "High"
                            ? "amber"
                            : "muted"
                      }
                    >
                      {c.priority}
                    </Badge>
                  </td>
                  {cargo.map((k) => (
                    <td key={k}>
                      {c.demand[k] - c.delivered[k]}
                      <small>{held("camp", c.id, k)} reserved</small>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <header className="panel-head">
          <div className="panel-title">
            <Database size={18} />
            <h2>Shortage alerts</h2>
          </div>
        </header>
        {cargo.map((k) => {
          const missing = Math.max(
            0,
            s.camps.reduce((n, c) => n + c.demand[k] - c.delivered[k], 0) -
              s.suppliers.reduce((n, w) => n + w.stock[k], 0),
          );
          return (
            <div className="data-row" key={k}>
              {k}
              <Badge tone={missing ? "red" : "mint"}>
                {missing
                  ? num(missing) + " packs short"
                  : "Stock covers demand"}
              </Badge>
            </div>
          );
        })}
      </section>
      <Missions {...{ s, run, busy }} />
    </div>
  );
}
export function Fleet({ s, run, busy }: { s: State; run: Run; busy: boolean }) {
  return (
    <div className="page-stack">
      <section className="panel">
        <header className="panel-head">
          <div className="panel-title">
            <Truck size={18} />
            <h2>Vehicle assignments</h2>
          </div>
          <span className="soft-count">{s.vehicles.length} vehicles</span>
        </header>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Capacity</th>
                <th>Simulated GPS</th>
                <th>Mission / ETA</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {s.vehicles.map((v) => {
                const m = s.missions.find(
                    (m) => openMission(m) && m.vehicle === v.id,
                  ),
                  p = m?.position ?? [s.nodes[v.node].lat, s.nodes[v.node].lng];
                return (
                  <tr key={v.id}>
                    <td>
                      <strong>{v.id}</strong>
                      <small>{v.kind}</small>
                    </td>
                    <td>
                      {v.capacity} packs<small>{v.accepts.join(", ")}</small>
                    </td>
                    <td className="mono">
                      {p.map((x) => x.toFixed(4)).join(", ")}
                    </td>
                    <td>
                      {m?.id ?? "Unassigned"}
                      <small>
                        {m?.status === "En route" ? m.eta + "s remaining" : ""}
                      </small>
                    </td>
                    <td>
                      {v.broken ? (
                        <Button
                          disabled={busy}
                          onClick={() => run("repair", { id: v.id })}
                        >
                          <Wrench size={14} />
                          Repair
                        </Button>
                      ) : (
                        <Badge tone={m ? "amber" : "mint"}>
                          {m?.status ?? "Available"}
                        </Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <Missions {...{ s, run, busy }} />
    </div>
  );
}
