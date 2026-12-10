import { Boxes, Radio, Route, Truck } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from "recharts";
import type { State, Mission } from "./types";
import { stats, sum, supplyBalance } from "./metrics";
import { num, share } from "./ui";

const tooltipStyle = {
  background: "#0b141c",
  border: "1px solid #263a48",
  borderRadius: 6,
  fontSize: 11,
  color: "#e7eef4",
} as const;

const missionOrder = [
  "Awaiting approval",
  "En route",
  "Held",
  "Delivered",
  "Cancelled",
];

export default function Analytics({ s }: { s: State }) {
  const a = stats(s);
  const balance = supplyBalance(s);
  const fleetData = [
    { name: "Ready", value: a.available, color: "#2ee6c8" },
    { name: "Assigned", value: a.assigned, color: "#f5b35f" },
    { name: "Breakdown", value: a.broken, color: "#ff6060" },
  ];

  const camps = s.camps.map((c) => {
    const demand = sum(c.demand),
      delivered = sum(c.delivered);
    return {
      name: c.name,
      Delivered: delivered,
      Outstanding: Math.max(0, demand - delivered),
      demand,
      pct: share(delivered, demand),
    };
  });

  const pipelines = missionOrder
    .map((status) => ({
      name: status,
      value: s.missions.filter((m) => m.status === status).length,
    }))
    .filter((row) => row.value > 0);
  const maxPipeline = Math.max(1, ...pipelines.map((p) => p.value));

  const vehicleTotal = Math.max(1, s.vehicles.length);
  return (
    <div className="page-stack">
      <div className="metric-row">
        {[
          [
            "Fulfilment",
            a.fulfil + "%",
            num(a.delivered) + " of " + num(a.demand) + " packs",
          ],
          [
            "Delivered packs",
            num(a.delivered),
            a.completed + " completed mission" + (a.completed === 1 ? "" : "s"),
          ],
          [
            "Assigned fleet",
            share(a.assigned, s.vehicles.length) + "%",
            a.assigned + " of " + s.vehicles.length + " vehicles",
          ],
          ["Route revisions", num(s.replans), "replanning events recorded"],
        ].map(([label, value, note]) => (
          <div className="metric" key={label}>
            <small>{label}</small>
            <b>{value}</b>
            <span>{note}</span>
          </div>
        ))}
      </div>

      <div className="charts">
        <section className="panel">
          <header className="panel-head">
            <div className="panel-title">
              <Boxes size={16} />
              <h2>Supply balance</h2>
            </div>
            <div className="panel-tools">
              <span className="soft-count">Packs by category</span>
            </div>
          </header>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={balance} barGap={2}>
                <CartesianGrid
                  vertical={false}
                  stroke="#1c2c38"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="name"
                  stroke="#6c7f8d"
                  tickLine={false}
                  axisLine={{ stroke: "#1c2c38" }}
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  stroke="#6c7f8d"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 10 }}
                  width={38}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: "rgba(255,255,255,0.03)" }}
                />
                <Legend
                  wrapperStyle={{ fontSize: 10, paddingTop: 6 }}
                  iconType="square"
                  iconSize={7}
                />
                <Bar
                  isAnimationActive={false}
                  dataKey="Demand"
                  fill="#f5b35f"
                  radius={[2, 2, 0, 0]}
                />
                <Bar
                  isAnimationActive={false}
                  dataKey="Stock"
                  fill="#5cb8ff"
                  radius={[2, 2, 0, 0]}
                />
                <Bar
                  isAnimationActive={false}
                  dataKey="Delivered"
                  fill="#2ee6c8"
                  radius={[2, 2, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <details className="chart-values">
            <summary>Supply balance figures</summary>
            <table className="data">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Demand</th>
                  <th>Stock</th>
                  <th>Delivered</th>
                </tr>
              </thead>
              <tbody>
                {balance.map((row) => (
                  <tr key={row.name}>
                    <th scope="row">{row.name}</th>
                    <td>{row.Demand}</td>
                    <td>{row.Stock}</td>
                    <td>{row.Delivered}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>

        <section className="panel">
          <header className="panel-head">
            <div className="panel-title">
              <Truck size={16} />
              <h2>Fleet status</h2>
            </div>
            <div className="panel-tools">
              <span className="soft-count">{s.vehicles.length} vehicles</span>
            </div>
          </header>
          <div className="donut-wrap">
            <div
              aria-hidden="true"
              className="fleet-donut"
              style={{
                background: `conic-gradient(#2ee6c8 0 ${(100 * a.available) / vehicleTotal}%, #f5b35f 0 ${(100 * (a.available + a.assigned)) / vehicleTotal}%, #ff6060 0)`,
              }}
            />
            <div className="stat-legend">
              {fleetData.map((row) => (
                <div key={row.name}>
                  <i style={{ background: row.color }} />
                  {row.name}
                  <b>{row.value}</b>
                </div>
              ))}
              <div>
                <i style={{ background: "#33454f" }} />
                Total
                <b>{s.vehicles.length}</b>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="charts-lower">
        <section className="panel">
          <header className="panel-head">
            <div className="panel-title">
              <Radio size={16} />
              <h2>Camp fulfilment</h2>
            </div>
            <div className="panel-tools">
              <span className="soft-count">Delivered vs outstanding</span>
            </div>
          </header>
          <div className="bar-list">
            {camps.map((c) => (
              <div className="bar-item" key={c.name}>
                <span>
                  {c.name} · {c.pct}%
                </span>
                <div
                  className="bar-track"
                  title={
                    num(c.Delivered) +
                    " delivered · " +
                    num(c.Outstanding) +
                    " outstanding"
                  }
                >
                  <i
                    style={{
                      width: share(c.Delivered, c.demand) + "%",
                      background: "#2ee6c8",
                    }}
                  />
                  <i
                    style={{
                      width: share(c.Outstanding, c.demand) + "%",
                      background: "#3a4d59",
                    }}
                  />
                </div>
                <b>{num(c.demand)}</b>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <header className="panel-head">
            <div className="panel-title">
              <Route size={16} />
              <h2>Mission pipeline</h2>
            </div>
            <div className="panel-tools">
              <span className="soft-count">{s.missions.length} total</span>
            </div>
          </header>
          <div className="bar-list">
            {pipelines.length === 0 && (
              <p className="empty">No missions recorded in this exercise.</p>
            )}
            {pipelines.map((row) => (
              <div className="bar-item" key={row.name}>
                <span>{row.name}</span>
                <div className="bar-track">
                  <i
                    style={{
                      width: share(row.value, maxPipeline) + "%",
                      background:
                        row.name === "Held"
                          ? "#ff6060"
                          : row.name === "Awaiting approval"
                            ? "#f5b35f"
                            : row.name === "Delivered"
                              ? "#2ee6c8"
                              : row.name === "En route"
                                ? "#5cb8ff"
                                : "#3a4d59",
                    }}
                  />
                </div>
                <b>{row.value}</b>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="panel">
        <header className="panel-head">
          <div className="panel-title">
            <Route size={16} />
            <h2>Mission performance</h2>
          </div>
          <div className="panel-tools">
            <span className="soft-count">Estimated route distances</span>
          </div>
        </header>
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Mission performance"
        >
          <table className="data">
            <thead>
              <tr>
                <th>Mission</th>
                <th>Vehicle</th>
                <th>Camp</th>
                <th>Cargo</th>
                <th>Route length</th>
                <th>Progress</th>
                <th>Revisions</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {s.missions.map((m: Mission) => (
                <tr key={m.id}>
                  <td className="cell-strong">{m.id}</td>
                  <td className="cell-sub">{m.vehicle}</td>
                  <td>{m.camp}</td>
                  <td className="cell-sub">
                    {m.qty} {m.category.toLowerCase()}
                  </td>
                  <td className="cell-num">{m.route.km} km</td>
                  <td className="cell-num">{Math.floor(m.progress * 100)}%</td>
                  <td className="cell-num">{Math.max(0, m.revision - 1)}</td>
                  <td>
                    {m.status === "Held" ? (
                      <span className="state-dot red">{m.status}</span>
                    ) : (
                      <span
                        className={
                          "state-dot " +
                          (m.status === "Delivered"
                            ? "ok"
                            : m.status === "En route"
                              ? "teal"
                              : "amber")
                        }
                      >
                        {m.status}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {s.missions.length === 0 && (
                <tr>
                  <td colSpan={8} className="empty">
                    No missions recorded.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
