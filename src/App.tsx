import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Activity,
  BarChart3,
  Boxes,
  BrainCircuit,
  Check,
  ChevronRight,
  CloudRain,
  FlaskConical,
  LayoutDashboard,
  Loader2,
  Menu,
  PackageCheck,
  PanelLeft,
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
import { Feed, Fleet, Missions, stats, Supply } from "./panels";
import type { Run } from "./panels";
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
  "Manage supplier stock, camp demand and reserved relief supplies.",
  "Track vehicle positions, cargo capacity and dispatch assignments.",
  "Inspect agent inputs, tool results and coordination decisions.",
  "Monitor resource fulfilment and mission performance across the exercise.",
];
const incidents = [
  ["Road closure", Route, "Block a road and recalculate affected routes."],
  ["Flooding", Waves, "Increase the hazard penalty on a road."],
  ["Vehicle breakdown", Truck, "Hold a vehicle and its assigned cargo."],
  ["Supply shortage", Boxes, "Remove half of one unreserved stock category."],
  ["Demand surge", Users, "Add 100 water packs to a camp request."],
] as const;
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
  const [kind, setKind] = useState("Road closure"),
    [target, setTarget] = useState("");
  const options =
    kind === "Flooding" || kind === "Road closure"
      ? s.edges
          .filter((e) => !e.blocked)
          .map((e) => [e.id, s.nodes[e.a].name + " – " + s.nodes[e.b].name])
      : kind === "Vehicle breakdown"
        ? s.vehicles.filter((v) => !v.broken).map((v) => [v.id, v.id])
        : kind === "Supply shortage"
          ? s.suppliers.map((w) => [w.id, w.name])
          : s.camps.map((c) => [c.id, c.name]);
  return (
    <>
      <div className="incident-choices">
        {incidents.map(([label, Icon, desc]) => (
          <button
            key={label}
            className={kind === label ? "chosen" : ""}
            onClick={() => {
              setKind(label);
              setTarget("");
            }}
          >
            <Icon size={18} />
            <div>
              <b>{label}</b>
              <small>{desc}</small>
            </div>
            <span className="radio">{kind === label && <i />}</span>
          </button>
        ))}
      </div>
      <label className="target">
        Affected target
        <select value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">Automatic exercise target</option>
          {options.map(([id, name]) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <div className="modal-actions">
        <Button onClick={close}>Cancel</Button>
        <Button
          variant="amber"
          disabled={busy}
          onClick={async () => {
            if (await run("incident", { incident: kind, target })) close();
          }}
        >
          <Zap size={15} />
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
          <h2>{title}</h2>
          <button className="icon" aria-label="Close dialog" onClick={close}>
            <X size={18} />
          </button>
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
  const a = stats(s),
    cards = [
      {
        name: "Affected residents",
        value: num(s.camps.reduce((n, c) => n + c.residents, 0)),
        note: s.camps.length + " relief camps",
        Icon: Users,
        color: "purple",
      },
      {
        name: "Resource demand",
        value: num(a.demand - a.delivered),
        note: "Outstanding packs",
        Icon: Boxes,
        color: "amber",
      },
      {
        name: "Deliveries",
        value: num(a.completed),
        note:
          s.missions.filter((m) => m.status === "En route").length +
          " missions en route",
        Icon: PackageCheck,
        color: "blue",
      },
      {
        name: "Available vehicles",
        value: a.available,
        denom: " / " + s.vehicles.length,
        note: "Ready for assignment",
        Icon: Truck,
        color: "mint",
      },
      {
        name: "Demand fulfilment",
        value: a.fulfil + "%",
        note: num(a.delivered) + " packs delivered",
        Icon: Activity,
        color: "cyan",
      },
    ];
  const latest = s.incidents.at(-1);
  return (
    <div className="page-stack">
      <div className="kpis">
        {cards.map(({ name, value, note, Icon, color, denom }) => (
          <div className="kpi" key={name}>
            <div className="kpi-label">
              <Icon size={16} className={color} />
              <span>{name}</span>
            </div>
            <b>
              {value}
              <em>{denom}</em>
            </b>
            <small>{note}</small>
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        <OpsMap s={s} />
        <Feed events={s.events} onView={go} />
      </div>
      <div className="notice">
        <span className="alert-icon">
          <TriangleAlert size={17} />
        </span>
        <strong>Priority alert</strong>
        <span>{latest?.detail ?? "No active incidents"}</span>
        <button onClick={alerts}>
          Incident log <ChevronRight size={14} />
        </button>
      </div>
      <Missions {...{ s, run, busy }} />
      <div className="weather-strip">
        <CloudRain size={17} />
        <b>Weather intelligence</b>
        {s.weather.source === "Open-Meteo" ? (
          <span>
            Open-Meteo · {s.weather.temp} °C · {s.weather.rain} mm precipitation
            · {s.weather.wind} km/h wind · {s.weather.time?.replace("T", " ")}{" "}
            IST
          </span>
        ) : (
          <span>Open-Meteo unavailable · Simulated hazard reports in use</span>
        )}
      </div>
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
  const [page, setPage] = useState(pageFromHash),
    [s, setS] = useState<State | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [modal, setModal] = useState(""),
    [mobile, setMobile] = useState(false),
    [now, setNow] = useState(Date.now());
  const lock = useRef(false),
    seq = useRef(0);
  const read = useCallback(async () => {
    if (lock.current) return;
    const tag = ++seq.current;
    try {
      const r = await fetch("/api", { cache: "no-store" });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || "Cannot load simulation.");
      if (tag === seq.current) {
        setS(data);
        setError("");
      }
    } catch (e) {
      if (tag === seq.current)
        setError(e instanceof Error ? e.message : "Connection lost.");
    }
  }, []);
  useEffect(() => {
    read();
    const id = setInterval(() => setNow(Date.now()), 1000);
    const sync = () => setPage(pageFromHash());
    window.addEventListener("hashchange", sync);
    return () => {
      clearInterval(id);
      window.removeEventListener("hashchange", sync);
    };
  }, [read]);
  const moving = !!s?.missions.some((m) => m.status === "En route");
  useEffect(() => {
    const id = setInterval(
      () => {
        if (!document.hidden) read();
      },
      moving ? 3000 : 30000,
    );
    return () => clearInterval(id);
  }, [moving, read]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 4200);
    return () => clearTimeout(id);
  }, [notice]);
  const go = (p: number) => {
    window.location.hash = pages[p][0].toLowerCase().replaceAll(" ", "-");
    setPage(p);
    setMobile(false);
  };
  const run: Run = async (type, data = {}) => {
    if (!s || lock.current) return false;
    lock.current = true;
    seq.current++;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, ...data, version: s.version }),
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.error || "Request failed.");
      setS(result);
      setNotice(
        (
          {
            approve: "Dispatch approved",
            reset: "Exercise reset",
            incident: "Incident applied · agents reviewed the plan",
            coordinate: "Coordination complete",
            repair: "Vehicle repaired",
            restock: "Inventory updated",
            cancel: "Reservation released",
          } as Record<string, string>
        )[type],
      );
      return true;
    } catch (e) {
      const message = e instanceof Error ? e.message : "Update failed.";
      lock.current = false;
      await read();
      setError(message);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const nav = (i: number) => {
    const [name, Icon] = pages[i];
    return (
      <button
        key={name}
        aria-current={page === i ? "page" : undefined}
        className={"nav-item " + (page === i ? "selected" : "")}
        onClick={() => go(i)}
      >
        <Icon size={17} />
        {name}
      </button>
    );
  };
  const close = () => {
    if (!busy) setModal("");
  };
  return (
    <div className="shell">
      {mobile && (
        <button
          aria-label="Close navigation"
          className="scrim"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={mobile ? "sidebar show" : "sidebar"}>
        <div className="brand">
          <img src="/sentinal.svg" alt="" />
          <strong>
            Sentinal<span>.</span>
          </strong>
        </div>
        <div className="nav-body">
          <div className="nav-group">Operations</div>
          {[0, 1, 2].map(nav)}
          <div className="nav-group">Intelligence</div>
          {[3, 4].map(nav)}
        </div>
        <div className="side-bottom">
          <div className="scenario-box">
            <span className="scenario-icon">
              <Waves size={17} />
            </span>
            <div>
              <small>Active scenario</small>
              <b>Hyderabad floods</b>
            </div>
          </div>
          <button disabled={busy || !s} onClick={() => run("reset")}>
            <RotateCcw size={15} />
            Reset demo
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="top">
          <button
            className="mobile-toggle icon"
            aria-label="Open navigation"
            onClick={() => setMobile(true)}
          >
            <Menu size={19} />
          </button>
          <div className="crumb">
            <PanelLeft size={14} />
            <span>Workspace</span>
            <ChevronRight size={12} />
            <b>{pages[page][0]}</b>
          </div>
          <div className="top-right">
            <span className={"online " + (!s || error ? "offline" : "")}>
              <i />
              {!s ? "Connecting" : error ? "Check status" : "System online"}
            </span>
            <span className="clock">
              {time(now)} <em>IST</em>
            </span>
            <span className="avatar" title="Exercise operator">
              OP
            </span>
          </div>
        </header>
        <main>
          <div className="heading">
            <div>
              <div className="location">
                <span className="pulse-mark" />
                Hyderabad operations
                <span className="exercise-label">Simulation</span>
              </div>
              <h1>{pages[page][0]}</h1>
              <p>{descriptions[page]}</p>
            </div>
            <Button
              variant="amber"
              disabled={busy || !s}
              onClick={() => setModal("Simulate incident")}
            >
              <Zap size={16} />
              Simulate incident
            </Button>
          </div>
          {error && (
            <div role="alert" className="error">
              {error}
              <Button onClick={() => read()}>
                <RefreshCcw size={14} />
                Retry
              </Button>
            </div>
          )}
          {!s ? (
            <div className="panel loading">
              <Loader2 className="spin" />
              Loading exercise state…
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
                <Feed events={s.events} full />
              ) : (
                <Suspense
                  fallback={
                    <div className="panel loading">Loading analytics…</div>
                  }
                >
                  <Analytics s={s} />
                </Suspense>
              )}
              <footer>
                <span>
                  <FlaskConical size={13} />
                  Simulated exercise <i /> {s.mode} coordination
                </span>
                <span>Estimated routes · For demonstration only</span>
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
            <div className="incident-log">
              {[...s.incidents].reverse().map((i) => (
                <div key={i.id}>
                  <TriangleAlert size={16} />
                  <p>
                    <b>{i.type}</b>
                    <span>{i.detail}</span>
                  </p>
                  <time>{time(i.at)}</time>
                </div>
              ))}
            </div>
          )}
          {error && <p className="error">{error}</p>}
        </Modal>
      )}
      {(busy || notice) && (
        <div className="toast" role="status">
          {busy ? <Loader2 size={16} className="spin" /> : <Check size={16} />}{" "}
          {busy ? "Processing simulation update…" : notice}
        </div>
      )}
    </div>
  );
}
