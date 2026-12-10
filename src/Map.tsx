import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import {
  CloudRain,
  Expand,
  Layers3,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Radio,
  Scan,
  Shrink,
  Tent,
  TriangleAlert,
  Truck,
  Warehouse,
} from "lucide-react";
import "leaflet/dist/leaflet.css";
import type { State } from "./types";
import { openMission } from "./types";

import {
  drawNetwork,
  drawRoutes,
  syncMarkers,
  type MapMarkers,
} from "./mapLayers";

type LayerKey = "network" | "routes" | "facilities" | "vehicles" | "hazards";
export default function OpsMap({ s }: { s: State }) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const groups = useRef<{ roads: L.LayerGroup; routes: L.LayerGroup } | null>(
    null,
  );
  const markers = useRef<MapMarkers>(new Map());
  const lastDraw = useRef("");
  const progressLines = useRef(new Map<string, L.Polyline>());
  const [ready, setReady] = useState(false);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    network: true,
    routes: true,
    facilities: true,
    vehicles: true,
    hazards: true,
  });
  const [menu, setMenu] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const layerMenuRef = useRef<HTMLDivElement>(null);
  const layerButtonRef = useRef<HTMLButtonElement>(null);

  const fit = () => {
    if (map.current && host.current) {
      map.current.fitBounds(
        [
          [17.369, 78.432],
          [17.45, 78.53],
        ],
        { padding: [18, 19], animate: false, maxZoom: 13 },
      );
    }
  };

  useEffect(() => {
    if (!host.current) return;
    const m = L.map(host.current, {
      attributionControl: true,
      zoomControl: false,
      zoomSnap: 0.1,
      zoomDelta: 0.5,
      minZoom: 10,
      maxZoom: 16,
      scrollWheelZoom: false,
      maxBounds: [
        [17.28, 78.33],
        [17.52, 78.63],
      ],
    });
    m.attributionControl.setPrefix(false);
    L.imageOverlay(
      "/map/hyderabad.svg",
      [
        [17.29, 78.345],
        [17.5, 78.62],
      ],
      {
        attribution:
          '<a href="https://openfreemap.org">OpenFreeMap</a> · <a href="https://openmaptiles.org">© OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      },
    ).addTo(m);
    map.current = m;
    groups.current = {
      roads: L.layerGroup().addTo(m),
      routes: L.layerGroup().addTo(m),
    };
    fit();
    const ro = new ResizeObserver(() => {
      m.invalidateSize();
    });
    ro.observe(host.current);
    // Vehicle markers glide between polls. Disable that while zooming so the
    // map itself stays crisp.
    const zooming = () => host.current?.classList.add("zooming");
    const zoomed = () => host.current?.classList.remove("zooming");
    m.on("zoomstart", zooming);
    m.on("zoomend", zoomed);
    setReady(true);
    return () => {
      ro.disconnect();
      m.off("zoomstart", zooming);
      m.off("zoomend", zoomed);
      m.remove();
      map.current = null;
      groups.current = null;
      markers.current.clear();
      progressLines.current.clear();
      lastDraw.current = "";
      setReady(false);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => {
      map.current?.invalidateSize();
    });
    return () => cancelAnimationFrame(frame);
  }, [ready, expanded]);

  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (
        target instanceof Node &&
        !layerMenuRef.current?.contains(target) &&
        !layerButtonRef.current?.contains(target)
      ) {
        setMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(false);
        layerButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menu]);

  useEffect(() => {
    if (!expanded || !panel.current) return;
    // Keep keyboard navigation inside the expanded map view and restore
    // previously interactive neighbours on close.
    const hidden: HTMLElement[] = [];
    let child: HTMLElement | null = panel.current;
    while (child?.parentElement && child !== document.body) {
      for (const sibling of child.parentElement.children) {
        if (
          sibling instanceof HTMLElement &&
          sibling !== child &&
          !sibling.inert
        ) {
          sibling.inert = true;
          hidden.push(sibling);
        }
      }
      child = child.parentElement;
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !menu) setExpanded(false);
    };
    document.addEventListener("keydown", escape);
    return () => {
      hidden.forEach((element) => {
        element.inert = false;
      });
      document.removeEventListener("keydown", escape);
      panel.current
        ?.querySelector<HTMLButtonElement>(".panel-tools button")
        ?.focus();
    };
  }, [expanded, menu]);

  function toggleMap() {
    setExpanded((current) => !current);
  }

  useEffect(() => {
    if (!ready || !groups.current || !map.current) return;
    // The snapshot version changes only on writes. Position and ETA advance
    // independently on read-only polls.
    const drawKey = [
      s.version,
      layers.network,
      layers.hazards,
      layers.routes,
    ].join("|");
    if (lastDraw.current !== drawKey) {
      drawNetwork(groups.current.roads, s, layers.network, layers.hazards);
      progressLines.current = drawRoutes(
        groups.current.routes,
        s,
        layers.routes,
      );
      lastDraw.current = drawKey;
    }
    for (const m of s.missions) {
      if (m.status === "En route") {
        const label = document.createElement("span");
        label.textContent = `${m.id} · ${m.status} · ${m.route.km} km estimated · ${Math.floor(m.progress * 100)}% travelled`;
        progressLines.current.get(m.id)?.setTooltipContent(label);
      }
    }
    syncMarkers(
      map.current,
      markers.current,
      s,
      layers.facilities,
      layers.vehicles,
    );
  }, [ready, s, layers]);

  const blocked = s.edges.filter((e) => e.blocked).length;
  const openRoutes = s.missions.filter(openMission).length;

  return (
    <section
      ref={panel}
      role={expanded ? "dialog" : undefined}
      aria-modal={expanded || undefined}
      aria-label="Operations map"
      className={"panel map-panel " + (expanded ? "expanded" : "")}
    >
      <header className="panel-head">
        <div className="panel-title">
          <LocateFixed size={16} />
          <h2>Operations map</h2>
          <span className="soft-count">
            {openRoutes} route{openRoutes === 1 ? "" : "s"}
          </span>
        </div>
        <div className="panel-tools">
          <span className="chip sim">Simulated</span>
          <button
            type="button"
            className="icon"
            aria-label={expanded ? "Close expanded map" : "Expand map"}
            aria-expanded={expanded}
            title={expanded ? "Close expanded map" : "Expand map"}
            onClick={toggleMap}
          >
            {expanded ? <Shrink size={15} /> : <Expand size={15} />}
          </button>
        </div>
      </header>
      <div className="map-stage">
        <svg
          aria-hidden="true"
          width="0"
          height="0"
          style={{ position: "absolute" }}
        >
          <defs>
            <symbol id="map-depot" viewBox="0 0 24 24">
              <Warehouse />
            </symbol>
            <symbol id="map-camp" viewBox="0 0 24 24">
              <Tent />
            </symbol>
            <symbol id="map-vehicle" viewBox="0 0 24 24">
              <Truck />
            </symbol>
            <symbol id="map-danger" viewBox="0 0 24 24">
              <TriangleAlert />
            </symbol>
          </defs>
        </svg>
        <div
          ref={host}
          className="leaf-map"
          role="region"
          aria-label="Hyderabad exercise map"
        />
        <div className="map-top">
          <div className="map-chips">
            <span className="map-chip">
              <MapPin size={12} /> Hyderabad, IN
            </span>
            <span className="map-chip live">
              <i /> Live view
            </span>
            {blocked > 0 && (
              <span className="map-chip warn">
                <TriangleAlert size={12} /> {blocked} closed
              </span>
            )}
          </div>
          <div className="map-tools">
            <button
              type="button"
              className="map-tool"
              aria-label="Zoom in"
              title="Zoom in"
              onClick={() => map.current?.zoomIn()}
            >
              <Plus size={15} />
            </button>
            <button
              type="button"
              className="map-tool"
              aria-label="Zoom out"
              title="Zoom out"
              onClick={() => map.current?.zoomOut()}
            >
              <Minus size={15} />
            </button>
            <button
              type="button"
              className="map-tool"
              aria-label="Fit exercise area"
              title="Fit exercise area"
              onClick={fit}
            >
              <Scan size={15} />
            </button>
            <button
              ref={layerButtonRef}
              type="button"
              className={"map-tool " + (menu ? "active" : "")}
              aria-label="Map layers"
              title="Map layers"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <Layers3 size={15} />
            </button>
          </div>
        </div>
        {menu && (
          <div
            ref={layerMenuRef}
            className="layer-menu"
            role="group"
            aria-label="Map layers"
          >
            <b>Layers</b>
            {Object.entries(layers).map(([key, value]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={value}
                  onChange={() => setLayers({ ...layers, [key]: !value })}
                />
                {key}
              </label>
            ))}
          </div>
        )}
        <span className="map-scale">
          <Radio size={10} /> Estimated routes · graph waypoints
        </span>
        <span
          className="map-weather"
          title={
            s.weather.time
              ? "Open-Meteo current conditions · " + s.weather.time + " IST"
              : "Weather service unavailable"
          }
        >
          <CloudRain size={11} />
          {s.weather.source === "Open-Meteo"
            ? s.weather.temp + " °C · Open-Meteo"
            : "Weather offline"}
        </span>
      </div>
      <div className="legend">
        <span>
          <i className="square blue" /> Supplier
        </span>
        <span>
          <i className="square mint" /> Relief camp
        </span>
        <span>
          <i className="square amber" /> Vehicle
        </span>
        <span>
          <i className="mint" /> Mission route
        </span>
        <span>
          <i className="dash" /> Alternate
        </span>
        <span>
          <i className="dash-red" /> Closure
        </span>
        <span>
          <i className="square red" /> Flood zone
        </span>
      </div>
    </section>
  );
}
