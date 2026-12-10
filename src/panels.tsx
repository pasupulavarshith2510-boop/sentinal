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

import type { State, Event, Cargo, Run } from "./types";
import { cargo, openMission } from "./types";
import { Badge, Button, num, share, statusTone, time } from "./ui";
import { stats, sum, supplyBalance } from "./metrics";

const agents = {
  Weather: [CloudRain, "sky", "Conditions & hazards"],
  Supply: [Boxes, "mint", "Stock & demand"],
  Fleet: [Truck, "amber", "Vehicles & cargo"],
  Route: [GitBranch, "purple", "Graph & routing"],
  Command: [BrainCircuit, "cyan", "Allocation decision"],
} as const;

function AgentIcon({ name }: { name: Event["agent"] }) {
  const [Icon, color] = agents[name];
  return (
    <span className={"agent-avatar " + color}>
      <Icon size={14} />
    </span>
  );
}

export function AgentRoster({ events }: { events: Event[] }) {
  return (
    <div className="agent-roster">
      {Object.entries(agents).map(([name, [Icon, color, role]]) => {
        const last = events.find((e) => e.agent === name);
        return (
          <div className="agent-card" key={name}>
            <div className="agent-card-top">
              <span className={"agent-avatar " + color}>
                <Icon size={13} />
              </span>
              <b>{name} agent</b>
              {last && <time>{time(last.at)}</time>}
            </div>
            <small>{role}</small>
            <p>{last ? last.action : "No recorded execution"}</p>
            <div className="feed-tags">
              {last ? (
                <Badge tone={last.status === "Complete" ? "mint" : "amber"}>
                  {last.status}
                </Badge>
              ) : (
                <Badge tone="muted">Idle</Badge>
              )}
              <span className="chip">
                {events.filter((e) => e.agent === name).length} events
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Feed({
  events,
  full = false,
  onView,
  mode,
}: {
  events: Event[];
  full?: boolean;
  onView?: () => void;
  mode?: string;
}) {
  const [filter, setFilter] = useState("All");
  const filtered = events.filter(
    (e) => !full || filter === "All" || e.agent === filter,
  );
  const reporting = new Set(events.map((e) => e.agent)).size;
  return (
    <section className="panel feed">
      <header className="panel-head">
        <div className="panel-title">
          <Activity size={16} />
          <h2>{full ? "Execution log" : "Agent execution"}</h2>
        </div>
        <div className="panel-tools">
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
            <span className="soft-count">{reporting} agents</span>
          )}
        </div>
      </header>
      {full && (
        <div
          className="detail-grid"
          style={{
            padding: "9px 13px",
            borderBottom: "1px solid var(--line-soft)",
          }}
        >
          <div>
            <small>Events retained</small>
            <b>{num(events.length)}</b>
          </div>
          <div>
            <small>Agents reporting</small>
            <b>{reporting} / 5</b>
          </div>
          <div>
            <small>Latest decision path</small>
            <b>{mode ?? "—"}</b>
          </div>
          <div>
            <small>Shown</small>
            <b>{filtered.length}</b>
          </div>
        </div>
      )}
      <div
        tabIndex={0}
        role="region"
        aria-label="Recorded agent events"
        className={"feed-list " + (full ? "full" : "")}
      >
        {filtered.length === 0 && (
          <p className="feed-empty">No recorded agent events yet.</p>
        )}
        {filtered.slice(0, full ? 180 : 4).map((e, i) => (
          <div
            className={"feed-row" + (i === 0 && !full ? " new" : "")}
            key={e.id}
          >
            <AgentIcon name={e.agent} />
            <div className="feed-body">
              <div className="feed-meta">
                <span className="feed-who">
                  {e.agent} agent
                  <span> · {agents[e.agent][2]}</span>
                </span>
                <time>{time(e.at)}</time>
              </div>
              <div className="feed-action">{e.action}</div>
              <div className="feed-io">
                {full && (
                  <span>
                    <b>Trigger</b>
                    {e.input}
                  </span>
                )}
                <span>
                  <b>Output</b>
                  {e.output}
                </span>
              </div>
              {(full || e.mode || e.mission) && (
                <div className="feed-tags">
                  {e.mode && (
                    <span
                      className={
                        "chip " +
                        (e.mode === "Gemini" ? "gemini" : "deterministic")
                      }
                    >
                      {e.mode === "Gemini" ? "Gemini" : "Deterministic"}
                    </span>
                  )}
                  {e.mission && <span className="chip">{e.mission}</span>}
                  {full && (
                    <Badge tone={e.status === "Complete" ? "mint" : "amber"}>
                      {e.status}
                    </Badge>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      {!full && (
        <button type="button" className="feed-link" onClick={onView}>
          Open execution log <ChevronRight size={13} />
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
          <Route size={16} />
          <h2>Mission queue</h2>
          <span className="soft-count">
            {s.missions.filter(openMission).length} open
          </span>
        </div>
        <div className="panel-tools">
          <Button size="sm" disabled={busy} onClick={() => run("coordinate")}>
            <GitBranch size={13} />
            Create mission
          </Button>
        </div>
      </header>
      {s.missions.length === 0 ? (
        <p className="empty">
          No missions yet. Create a mission to coordinate a dispatch.
        </p>
      ) : (
        s.missions.map((m) => {
          const c = s.camps.find((c) => c.id === m.camp),
            w = s.suppliers.find((w) => w.id === m.supplier);
          if (!c || !w) return null;
          return (
            <div className="mission-wrap" key={m.id}>
              <div className="mission-row">
                <div className="shipment">
                  <span className="shipment-icon">
                    <Package size={16} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="mission-id">
                      {m.id} <span>/</span> {m.vehicle}
                    </div>
                    <strong>{c.name} relief camp</strong>
                  </div>
                </div>
                <div className="mission-kpis">
                  <div className="mission-kpi">
                    <small>Cargo</small>
                    <b>
                      {m.qty} {m.category.toLowerCase()}
                    </b>
                  </div>
                  <div className="mission-kpi">
                    <small>Route</small>
                    <b>{m.route.km} km</b>
                  </div>
                  <div className="mission-kpi">
                    <small>Revision</small>
                    <b>R{m.revision}</b>
                  </div>
                  <div className="mission-kpi">
                    <small>
                      {m.status === "En route" ? "ETA" : "Supplier"}
                    </small>
                    <b>{m.status === "En route" ? m.eta + " s" : w.id}</b>
                  </div>
                </div>
                <div className="mission-status">
                  <Badge tone={statusTone(m.status)}>{m.status}</Badge>
                </div>
                <div className="mission-actions">
                  {m.status === "Awaiting approval" && (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={busy}
                      onClick={() => run("approve", { id: m.id })}
                    >
                      <Check size={13} />
                      Approve
                    </Button>
                  )}
                  <button
                    type="button"
                    className="icon"
                    aria-label={"Mission details " + m.id}
                    title={"Mission details " + m.id}
                    aria-expanded={expanded === m.id}
                    onClick={() => setExpanded(expanded === m.id ? null : m.id)}
                  >
                    <ChevronDown size={15} />
                  </button>
                </div>
              </div>
              {m.status === "En route" && (
                <div className="mission-progress">
                  <span className="progress-track">
                    <i style={{ width: Math.round(m.progress * 100) + "%" }} />
                  </span>
                  <small>
                    {Math.floor(m.progress * 100)}% · {m.eta}s estimated
                  </small>
                </div>
              )}
              {(expanded === m.id || m.status === "Held") && (
                <div className="mission-details">
                  <p>{m.reason}</p>
                  <div className="route-line">
                    <span>{w.name}</span>
                    {m.route.path.map((id, index) => (
                      <span key={id + index}>
                        <ChevronRight size={11} style={{ verticalAlign: -1 }} />
                        {s.nodes[id]?.name ?? id}
                      </span>
                    ))}
                  </div>
                  <div className="detail-grid">
                    <div>
                      <small>Vehicle</small>
                      <b>{m.vehicle}</b>
                    </div>
                    <div>
                      <small>Category</small>
                      <b>{m.category}</b>
                    </div>
                    <div>
                      <small>Alternative</small>
                      <b>{m.alternative ? m.alternative.km + " km" : "None"}</b>
                    </div>
                    <div>
                      <small>Raised</small>
                      <b>{time(m.created)}</b>
                    </div>
                  </div>
                  {["Awaiting approval", "Held"].includes(m.status) && (
                    <div>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => run("cancel", { id: m.id })}
                      >
                        <X size={12} />
                        Release reservation
                      </Button>
                    </div>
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
  const [w, setW] = useState(s.suppliers[0]?.id ?? ""),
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
            <Warehouse size={16} />
            <h2>Supplier inventory</h2>
          </div>
          <div className="panel-tools">
            <span className="soft-count">Available / reserved packs</span>
          </div>
        </header>
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Supplier inventory"
        >
          <table className="data">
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
                    <span className="cell-strong">{w.name}</span>
                    <small className="cell-sub">
                      {w.id} · {s.nodes[w.node]?.name ?? w.node}
                    </small>
                  </td>
                  {cargo.map((k) => {
                    const reserved = held("supplier", w.id, k),
                      avail = w.stock[k] - reserved,
                      ratio = share(avail, w.stock[k] || 1);
                    return (
                      <td key={k} className="stock-cell">
                        <div className="stock-row">
                          <b>{num(avail)}</b>
                          <span>/ {num(reserved)} reserved</span>
                        </div>
                        <div className="meter">
                          <i
                            className={
                              ratio < 34 ? "red" : ratio < 70 ? "amber" : ""
                            }
                            style={{ width: ratio + "%" }}
                          />
                        </div>
                      </td>
                    );
                  })}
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
          <label className="field">
            <span>Receive stock</span>
            <select value={w} onChange={(e) => setW(e.target.value)}>
              {s.suppliers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Category</span>
            <select
              value={k}
              onChange={(e) => {
                const next = cargo.find((item) => item === e.target.value);
                if (next) setK(next);
              }}
            >
              {cargo.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Packs</span>
            <input
              type="number"
              min="1"
              max="10000"
              step="1"
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </label>
          <Button size="sm" type="submit" disabled={busy}>
            <ArrowDownToLine size={14} />
            Receive
          </Button>
        </form>
      </section>

      <section className="panel">
        <header className="panel-head">
          <div className="panel-title">
            <Boxes size={16} />
            <h2>Relief camp demand</h2>
          </div>
          <div className="panel-tools">
            <span className="soft-count">Outstanding / reserved</span>
          </div>
        </header>
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Relief camp demand"
        >
          <table className="data">
            <thead>
              <tr>
                <th>Camp</th>
                <th>Priority</th>
                {cargo.map((k) => (
                  <th key={k}>{k}</th>
                ))}
                <th>Fulfilment</th>
              </tr>
            </thead>
            <tbody>
              {s.camps.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="cell-strong">{c.name}</span>
                    <small className="cell-sub">
                      {c.id} · {num(c.residents)} residents
                    </small>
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
                  {cargo.map((k) => {
                    const reserved = held("camp", c.id, k);
                    const outstanding = Math.max(
                      0,
                      c.demand[k] - c.delivered[k] - reserved,
                    );
                    return (
                      <td key={k} className="stock-cell">
                        <div className="stock-row">
                          <b>{num(outstanding)}</b>
                          <span>/ {num(reserved)} reserved</span>
                        </div>
                        <div className="meter">
                          <i
                            className="info"
                            style={{
                              width:
                                share(c.delivered[k], c.demand[k] || 1) + "%",
                            }}
                          />
                        </div>
                      </td>
                    );
                  })}
                  <td className="stock-cell">
                    <div className="stock-row">
                      <b>{share(sum(c.delivered), sum(c.demand))}%</b>
                      <span>
                        {num(sum(c.delivered))} / {num(sum(c.demand))}
                      </span>
                    </div>
                    <div className="meter">
                      <i
                        style={{
                          width: share(sum(c.delivered), sum(c.demand)) + "%",
                        }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <header className="panel-head">
          <div className="panel-title">
            <Database size={16} />
            <h2>Network shortages</h2>
          </div>
          <div className="panel-tools">
            <span className="soft-count">Demand − delivered − stock</span>
          </div>
        </header>
        <div className="shortage-grid">
          {supplyBalance(s).map(
            ({
              name: k,
              Demand: demand,
              Delivered: delivered,
              Stock: stock,
            }) => {
              const missing = Math.max(0, demand - delivered - stock);
              return (
                <div
                  className={"shortage " + (missing ? "bad" : "good")}
                  key={k}
                >
                  <small>{k} packs</small>
                  <b>{missing ? num(missing) + " short" : "Covered"}</b>
                  <small>
                    {num(demand)} demand · {num(stock)} in stock
                  </small>
                </div>
              );
            },
          )}
        </div>
      </section>

      <Missions {...{ s, run, busy }} />
    </div>
  );
}

export function Fleet({ s, run, busy }: { s: State; run: Run; busy: boolean }) {
  const { assigned, broken, available } = stats(s);
  const capacity = s.vehicles.reduce((n, v) => n + v.capacity, 0);
  const metrics: [string, string | number, string][] = [
    ["Vehicles ready", available, "available for assignment"],
    ["Assigned", assigned, "operational and reserved"],
    ["Unavailable", broken, "breakdown, repair required"],
    ["Fleet capacity", num(capacity), "packs across all vehicles"],
  ];
  return (
    <div className="page-stack">
      <div className="metric-row">
        {metrics.map(([label, value, note]) => (
          <div className="metric" key={label}>
            <small>{label}</small>
            <b>{value}</b>
            <span>{note}</span>
          </div>
        ))}
      </div>

      <section className="panel">
        <header className="panel-head">
          <div className="panel-title">
            <Truck size={16} />
            <h2>Vehicle assignments</h2>
          </div>
          <div className="panel-tools">
            <span className="soft-count">
              {s.vehicles.length} vehicles · simulated GPS
            </span>
          </div>
        </header>
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Vehicle assignments"
        >
          <table className="data">
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Capacity & cargo</th>
                <th>Position</th>
                <th>Assignment</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {s.vehicles.map((v) => {
                const m = s.missions.find(
                  (m) => openMission(m) && m.vehicle === v.id,
                );
                const p = m?.position ?? [
                  s.nodes[v.node].lat,
                  s.nodes[v.node].lng,
                ];
                return (
                  <tr key={v.id}>
                    <td>
                      <span className="cell-strong">{v.id}</span>
                      <small>{v.kind}</small>
                    </td>
                    <td className="stock-cell">
                      <div className="stock-row">
                        <b>{m ? m.qty : 0}</b>
                        <span>/ {v.capacity} packs</span>
                      </div>
                      <div className="meter">
                        <i
                          className={m ? "amber" : ""}
                          style={{
                            width: share(m ? m.qty : 0, v.capacity) + "%",
                          }}
                        />
                      </div>
                      <small className="cell-sub">
                        {v.accepts.join(" · ")}
                      </small>
                    </td>
                    <td className="cell-num">
                      {p.map((x) => x.toFixed(4)).join(", ")}
                    </td>
                    <td>
                      {m ? (
                        <>
                          <span className="cell-strong">{m.id}</span>
                          <small>
                            {m.status === "En route"
                              ? m.eta + "s to " + m.camp
                              : m.status + " · " + m.camp}
                          </small>
                          {m.status === "En route" && (
                            <div className="meter">
                              <i
                                style={{
                                  width: Math.round(m.progress * 100) + "%",
                                }}
                              />
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="cell-sub">Unassigned</span>
                      )}
                    </td>
                    <td>
                      {v.broken ? (
                        <div
                          style={{
                            display: "flex",
                            gap: 8,
                            alignItems: "center",
                          }}
                        >
                          <span className="state-dot red">Breakdown</span>
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => run("repair", { id: v.id })}
                          >
                            <Wrench size={12} />
                            Repair
                          </Button>
                        </div>
                      ) : (
                        <span
                          className={
                            "state-dot " +
                            (m?.status === "En route"
                              ? "teal"
                              : m
                                ? "amber"
                                : "ok")
                          }
                        >
                          {m?.status ?? "Available"}
                        </span>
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
