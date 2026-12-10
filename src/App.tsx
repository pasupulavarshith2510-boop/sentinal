import { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  Boxes,
  BrainCircuit,
  Check,
  ChevronRight,
  CloudRain,
  FlaskConical,
  GitBranch,
  LayoutDashboard,
  Loader2,
  Menu,
  PackageCheck,
  RefreshCcw,
  RotateCcw,
  Route,
  TriangleAlert,
  Truck,
  Users,
  Waves,
  X,
  Zap,
} from "lucide-react";
import type { State } from "./types";
import { AgentRoster, Feed, Fleet, Missions, Supply } from "./panels";
import type { Run } from "./types";
import { stats } from "./metrics";
import { useSimulation } from "./useSimulation";
import OpsMap from "./Map";
import { Badge, Button, num, time } from "./ui";
const Analytics = lazy(() => import("./Analytics"));

const pages = [
  ["Command centre", LayoutDashboard],
  ["Supply network", Boxes],
  ["Fleet management", Truck],
  ["Agent activity", BrainCircuit],
  ["Analytics", BarChart3],
] as const;

const descriptions = [
  "Live coordination of relief operations across Hyderabad.",
  "Supplier stock, camp demand and reserved relief supplies.",
  "Vehicle positions, cargo capacity and dispatch assignments.",
  "Recorded tool calls, inputs and decisions from all five agents.",
  "Fulfilment, fleet usage and mission performance for this exercise.",
];

const incidents = [
  ["Road closure", Route, "Close a road segment and replan affected missions."],
  ["Flooding", Waves, "Add hazard weight to a road, so routes avoid it."],
  ["Vehicle breakdown", Truck, "Hold a vehicle and the cargo it carries."],
  ["Supply shortage", Boxes, "Remove half of one unreserved stock category."],
  ["Demand surge", Users, "Add 100 water packs to a camp request."],
] as const;

function Clock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="clock">
      {time(now)} <em>IST</em>
    </span>
  );
}

function IncidentForm({
  s,
  run,
  close,
  busy,
}: {
  s: State;
  run: Run;
  close: () => void;
  busy: boolean;
}) {
  const [kind, setKind] = useState("Road closure");
  const [target, setTarget] = useState("");
  const options: [string, string][] =
    kind === "Flooding" || kind === "Road closure"
      ? s.edges
          .filter((e) => !e.blocked)
          .map((e) => [
            e.id,
            s.nodes[e.a].name +
              " – " +
              s.nodes[e.b].name +
              (e.hazard ? " · flood penalty " + e.hazard : ""),
          ])
      : kind === "Vehicle breakdown"
        ? s.vehicles
            .filter((v) => !v.broken)
            .map((v) => {
              const m = s.missions.find(
                (m) => m.vehicle === v.id && m.status === "En route",
              );
              return [v.id, v.id + " · " + v.kind + (m ? " · " + m.id : "")];
            })
        : kind === "Supply shortage"
          ? s.suppliers.map((w) => [w.id, w.name])
          : s.camps.map((c) => [c.id, c.name + " · " + c.priority]);
  const moving = s.missions.find((m) => m.status === "En route");
  const hint =
    kind === "Road closure" || kind === "Flooding"
      ? target
        ? "The selected segment changes, then every mission that uses it is replanned from its last reached waypoint."
        : moving
          ? "The next segment of " +
            moving.id +
            " changes, then the route is recalculated from the last reached waypoint."
          : "The next proposed segment or first open segment changes. Missions that use it will be replanned."
      : kind === "Vehicle breakdown"
        ? "The vehicle stops where it is. Its cargo stays reserved until a repair completes."
        : kind === "Supply shortage"
          ? "Only unreserved stock is removed, so active reservations stay valid."
          : "The camp demand register increases, and coordination looks for extra supply.";
  return (
    <>
      <div className="incident-grid">
        {incidents.map(([label, Icon, desc]) => (
          <button
            key={label}
            type="button"
            aria-pressed={kind === label}
            className={"incident-option" + (kind === label ? " chosen" : "")}
            onClick={() => {
              setKind(label);
              setTarget("");
            }}
          >
            <Icon size={17} />
            <div>
              <b>{label}</b>
              <small>{desc}</small>
            </div>
            <span className="radio">{kind === label && <i />}</span>
          </button>
        ))}
      </div>
      <label className="target-field">
        <span>Affected target</span>
        <select value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">Automatic exercise target</option>
          {options.map(([id, name]) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <p className="target-hint">
        <TriangleAlert size={13} /> {hint}
      </p>
      <div className="modal-actions">
        <Button onClick={close} variant="ghost">
          Cancel
        </Button>
        <Button
          variant="amber"
          disabled={busy}
          onClick={async () => {
            if (await run("incident", { incident: kind, target })) close();
          }}
        >
          <Zap size={14} />
          Trigger incident
        </Button>
      </div>
    </>
  );
}

function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
}) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = d.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={d}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === d.current) close();
      }}
    >
      <div className="modal-inner">
        <header className="panel-head">
          <div className="panel-title">
            <Zap size={17} />
            <h2>{title}</h2>
          </div>
          <div className="panel-tools">
            <button
              type="button"
              className="icon"
              aria-label="Close dialog"
              onClick={close}
            >
              <X size={17} />
            </button>
          </div>
        </header>
        {children}
      </div>
    </dialog>
  );
}

function Dashboard({
  s,
  run,
  busy,
  go,
  alerts,
}: {
  s: State;
  run: Run;
  busy: boolean;
  go: () => void;
  alerts: () => void;
}) {
  const a = stats(s);
  const residents = s.camps.reduce((n, c) => n + c.residents, 0);
  const enRoute = s.missions.filter((m) => m.status === "En route").length;
  const { assigned, broken } = a;
  const cards = [
    {
      name: "Affected residents",
      value: num(residents),
      note: s.camps.length + " relief camps",
      Icon: Users,
      tone: "t-info",
    },
    {
      name: "Outstanding packs",
      value: num(a.demand - a.delivered),
      note: num(a.demand) + " packs requested",
      Icon: Boxes,
      tone: "t-warn",
    },
    {
      name: "Deliveries",
      value: num(a.completed),
      note: enRoute + " mission" + (enRoute === 1 ? "" : "s") + " en route",
      Icon: PackageCheck,
      tone: "t-teal",
    },
    {
      name: "Fleet ready",
      value: a.available,
      denom: " / " + s.vehicles.length,
      note: assigned + " assigned · " + broken + " unavailable",
      Icon: Truck,
      tone: "t-ok",
    },
    {
      name: "Demand fulfilment",
      value: a.fulfil + "%",
      note: num(a.delivered) + " packs received",
      Icon: Activity,
      tone: "t-teal",
    },
    {
      name: "Route revisions",
      value: num(s.replans),
      note: "Replanning events recorded",
      Icon: GitBranch,
      tone: "t-violet",
    },
  ];
  const latest = s.incidents.at(-1);
  return (
    <div className="page-stack">
      <div className="kpis">
        {cards.map(({ name, value, note, Icon, tone, denom }) => (
          <div className={"kpi " + tone} key={name}>
            <div className="kpi-head">
              <Icon size={15} />
              <span className="kpi-label">{name}</span>
            </div>
            <div className="kpi-value">
              {value}
              {denom && <em>{denom}</em>}
            </div>
            <div className="kpi-foot">{note}</div>
          </div>
        ))}
      </div>

      <div className="ops-grid">
        <OpsMap s={s} />
        <div className="side-stack">
          <section className="alert-card">
            <div className="alert-head">
              <TriangleAlert size={14} />
              Priority alert
              <Badge tone="red">Exercise</Badge>
            </div>
            <div className="alert-body">
              <div>
                <b>{latest?.detail ?? "No active incidents"}</b>
                <p>
                  {latest
                    ? latest.type +
                      " · reported " +
                      time(latest.at) +
                      " IST · simulated report"
                    : "The exercise has no incidents recorded."}
                </p>
              </div>
            </div>
            <div className="alert-actions">
              <Button size="sm" variant="ghost" onClick={alerts}>
                Incident log <ChevronRight size={12} />
              </Button>
              <span className="weather">
                <CloudRain size={13} />
                {s.weather.source === "Open-Meteo"
                  ? s.weather.temp +
                    " °C · " +
                    s.weather.rain +
                    " mm · " +
                    s.weather.wind +
                    " km/h · " +
                    (s.weather.time?.replace("T", " ") ?? "") +
                    " IST"
                  : "Weather source offline"}
              </span>
            </div>
          </section>
          <Feed events={s.events} onView={go} />
        </div>
      </div>

      <Missions {...{ s, run, busy }} />
    </div>
  );
}

export default function App() {
  const pageFromHash = () =>
    Math.max(
      0,
      pages.findIndex(
        ([name]) =>
          name.toLowerCase().replaceAll(" ", "-") ===
          window.location.hash.slice(1),
      ),
    );
  const [page, setPage] = useState(pageFromHash);
  const [modal, setModal] = useState("");
  const [mobile, setMobile] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const rail = useRef<HTMLElement>(null);
  const { s, busy, error, notice, read, run } = useSimulation();
  useEffect(() => {
    const sync = () => setPage(pageFromHash());
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    if (!mobile) return;
    const focusFrame = requestAnimationFrame(() => {
      rail.current?.querySelector<HTMLButtonElement>(".nav-item.selected")?.focus();
    });
    const media = window.matchMedia("(max-width: 960px)");
    const close = () => setMobile(false);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    media.addEventListener("change", close);
    window.addEventListener("keydown", escape);
    return () => {
      cancelAnimationFrame(focusFrame);
      media.removeEventListener("change", close);
      window.removeEventListener("keydown", escape);
      menuButton.current?.focus();
    };
  }, [mobile]);

  const go = (p: number) => {
    window.location.hash = pages[p][0].toLowerCase().replaceAll(" ", "-");
    setPage(p);
    setMobile(false);
  };

  const nav = (i: number) => {
    const [name, Icon] = pages[i];
    return (
      <button
        key={name}
        type="button"
        aria-current={page === i ? "page" : undefined}
        className={"nav-item " + (page === i ? "selected" : "")}
        onClick={() => go(i)}
      >
        <Icon size={16} />
        {name}
      </button>
    );
  };

  const close = () => {
    if (!busy) setModal("");
  };

  return (
    <div className="shell">
      <a
        href="#main-content"
        className="skip-link"
        inert={mobile}
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
      >
        Skip to main content
      </a>
      {mobile && (
        <button
          type="button"
          aria-label="Close navigation"
          className="scrim"
          onClick={() => setMobile(false)}
        />
      )}
      <aside
        ref={rail}
        id="operator-navigation"
        className={mobile ? "rail show" : "rail"}
      >
        <div className="brand">
          <img src="/sentinal.svg" alt="" />
          <div>
            <strong>
              Sentinal<span>.</span>
            </strong>
            <small>Relief coordination</small>
          </div>
          {mobile && (
            <button
              type="button"
              className="icon rail-close"
              aria-label="Close navigation"
              onClick={() => setMobile(false)}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <nav className="nav-body" aria-label="Operations">
          <div className="nav-group">Operations</div>
          {[0, 1, 2].map(nav)}
          <div className="nav-group">Intelligence</div>
          {[3, 4].map(nav)}
        </nav>
        <div className="rail-foot">
          <div className="scenario">
            <span className="scenario-icon">
              <Waves size={16} />
            </span>
            <div>
              <small>Active scenario</small>
              <b>Hyderabad floods</b>
            </div>
          </div>
          <button
            type="button"
            className="rail-reset"
            disabled={busy || !s}
            onClick={() => run("reset")}
          >
            <RotateCcw size={14} />
            Reset demo
          </button>
          <div className="rail-meta">
            <span>{s?.mode ?? "…"}</span>
            <span>{s ? "v" + s.version.slice(0, 6) : "—"}</span>
          </div>
        </div>
      </aside>

      <div className="workspace" inert={mobile}>
        <header className="topbar">
          <button
            type="button"
            className="mobile-toggle btn-icon"
            ref={menuButton}
            aria-label="Open navigation"
            aria-controls="operator-navigation"
            aria-expanded={mobile}
            onClick={() => setMobile(true)}
          >
            <Menu size={18} />
          </button>
          <div className="crumb">
            <span>Exercise</span>
            <ChevronRight size={11} />
            <span>Hyderabad floods</span>
            <ChevronRight size={11} />
            <b>{pages[page][0]}</b>
          </div>
          <div className="top-meta">
            <span className={"status-chip " + (!s || error ? "offline" : "")}>
              <i />
              {!s ? "Connecting" : error ? "State stale" : "Simulation live"}
            </span>
            <Clock />
            <span className="operator" title="Exercise operator">
              <span>OP</span>
              <div>
                <b>Duty operator</b>
                <small>Exercise control</small>
              </div>
            </span>
          </div>
        </header>

        <main id="main-content" tabIndex={-1}>
          <div className="page-head">
            <div>
              <div className="eyebrow">
                <span className="pulse-mark" />
                Hyderabad operations
                <span className="exercise-label">Simulation</span>
              </div>
              <h1>{pages[page][0]}</h1>
              <p className="lede">{descriptions[page]}</p>
            </div>
            <div className="head-actions">
              <Button
                size="sm"
                variant="ghost"
                disabled={busy || !s}
                onClick={() => run("reset")}
              >
                <RotateCcw size={13} />
                Reset
              </Button>
              <Button
                variant="amber"
                size="sm"
                disabled={busy || !s}
                onClick={() => setModal("Simulate incident")}
              >
                <Zap size={14} />
                Simulate incident
              </Button>
            </div>
          </div>

          {error && (
            <div role="alert" className="error-bar">
              <TriangleAlert size={15} />
              {error}
              <Button size="sm" variant="ghost" onClick={() => read()}>
                <RefreshCcw size={13} />
                Retry
              </Button>
            </div>
          )}

          {!s ? (
            <div className="panel loading">
              <Loader2 className="spin" size={15} />
              Loading exercise state
            </div>
          ) : (
            <>
              {page === 0 ? (
                <Dashboard
                  {...{ s, run, busy }}
                  go={() => go(3)}
                  alerts={() => setModal("Incident log")}
                />
              ) : page === 1 ? (
                <Supply {...{ s, run, busy }} />
              ) : page === 2 ? (
                <Fleet {...{ s, run, busy }} />
              ) : page === 3 ? (
                <div className="page-stack">
                  <AgentRoster events={s.events} />
                  <Feed events={s.events} full mode={s.mode} />
                </div>
              ) : (
                <Suspense
                  fallback={
                    <div className="panel loading">Loading analytics</div>
                  }
                >
                  <Analytics s={s} />
                </Suspense>
              )}
              <footer className="legal">
                <span>
                  <FlaskConical size={12} />
                  Simulated exercise
                </span>
                <span>{s.mode} coordination</span>
                <span>
                  Estimated routes · not verified for real emergencies
                </span>
              </footer>
            </>
          )}
        </main>
      </div>

      {modal && s && (
        <Modal title={modal} close={close}>
          {modal === "Simulate incident" ? (
            <IncidentForm {...{ s, run, close, busy }} />
          ) : (
            <div className="log-list">
              {[...s.incidents].reverse().map((i) => (
                <div className="log-item" key={i.id}>
                  <TriangleAlert size={15} />
                  <p>
                    <b>{i.type}</b>
                    <span>{i.detail}</span>
                  </p>
                  <time>{time(i.at)}</time>
                </div>
              ))}
            </div>
          )}
          {error && (
            <p role="alert" className="error-bar">
              {error}
            </p>
          )}
        </Modal>
      )}

      {(busy || notice) && (
        <div className="toast" role="status">
          {busy ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
          {busy ? "Processing simulation update" : notice}
        </div>
      )}
    </div>
  );
}
