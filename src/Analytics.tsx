import { Boxes, LocateFixed, Radio } from "lucide-react";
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
import { cargo } from "./types";
import { stats } from "./panels";
export default function Analytics({ s }: { s: State }) {
  const a = stats(s),
    chart = cargo.map((k) => ({
      name: k,
      Demand: s.camps.reduce((n, c) => n + c.demand[k], 0),
      Delivered: s.camps.reduce((n, c) => n + c.delivered[k], 0),
      Stock: s.suppliers.reduce((n, w) => n + w.stock[k], 0),
    }));
  return (
    <div className="page-stack">
      <div className="metric-strip">
        {[
          ["Fulfilment", a.fulfil + "%"],
          ["Delivered packs", a.delivered],
          [
            "Assigned fleet",
            Math.round((a.active.length / s.vehicles.length) * 100) + "%",
          ],
          ["Replanning events", s.replans],
        ].map(([l, v]) => (
          <div className="panel stat" key={l}>
            <small>{l}</small>
            <b>{v}</b>
          </div>
        ))}
      </div>
      <section className="panel">
        <header className="panel-head">
          <div className="panel-title">
            <Boxes size={18} />
            <h2>Resource balance</h2>
          </div>
          <span className="soft-count">Supply packs</span>
        </header>
        <div className="chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart}>
              <CartesianGrid
                vertical={false}
                stroke="#29343d"
                strokeDasharray="3 4"
              />
              <XAxis dataKey="name" stroke="#95a4ae" />
              <YAxis stroke="#95a4ae" />
              <Tooltip
                contentStyle={{ background: "#17222b", borderColor: "#33434c" }}
              />
              <Legend />
              <Bar dataKey="Demand" fill="#f4b265" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Stock" fill="#63a9da" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Delivered" fill="#51d7a7" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section className="panel">
        <header className="panel-head">
          <div className="panel-title">
            <LocateFixed size={18} />
            <h2>Mission performance</h2>
          </div>
        </header>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Mission</th>
                <th>Route length</th>
                <th>Route progress</th>
                <th>Revisions</th>
                <th>Delivery status</th>
              </tr>
            </thead>
            <tbody>
              {s.missions.map((m: Mission) => (
                <tr key={m.id}>
                  <td>{m.id}</td>
                  <td>{m.route.km} km</td>
                  <td>{Math.floor(m.progress * 100)}%</td>
                  <td>{m.revision - 1}</td>
                  <td>{m.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <header className="panel-head">
          <div className="panel-title">
            <Radio size={18} />
            <h2>Network shortages</h2>
          </div>
        </header>
        {chart.map((row) => (
          <div className="data-row" key={row.name}>
            {row.name}
            <span>
              {Math.max(0, row.Demand - row.Delivered - row.Stock)} packs short
            </span>
          </div>
        ))}
      </section>
    </div>
  );
}
