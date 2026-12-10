import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Warehouse,
  Tent,
  Truck,
  TriangleAlert,
  Plus,
  Minus,
  Scan,
  Layers3,
  LocateFixed,
  MapPin,
  Radio,
  CloudRain,
  Expand,
  Shrink,
} from "lucide-react";
import "leaflet/dist/leaflet.css";
import type { State } from "./types";
import { openMission } from "./types";
type LayerKey = "network" | "routes" | "facilities" | "vehicles" | "hazards";
export default function OpsMap({ s }: { s: State }) {
  const host = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    overlays = useRef<L.LayerGroup | null>(null);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
      network: true,
      routes: true,
      facilities: true,
      vehicles: true,
      hazards: true,
    }),
    [menu, setMenu] = useState(false),
    [wide, setWide] = useState(false);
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
    overlays.current = L.layerGroup().addTo(m);
    fit();
    const ro = new ResizeObserver(() => {
      m.invalidateSize();
      fit();
    });
    ro.observe(host.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    if (!wide) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setWide(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [wide]);
  useEffect(() => {
    const group = overlays.current;
    if (!group) return;
    group.clearLayers();
    const pt = (id: string): L.LatLngTuple => [
      s.nodes[id].lat,
      s.nodes[id].lng,
    ];
    const marker = (
      pos: L.LatLngTuple,
      style: string,
      Icon: typeof Truck,
      label: string,
      offset: L.PointTuple = [13, 13],
    ) => {
      const html = renderToStaticMarkup(
        <span className={"pin " + style}>
          <Icon size={15} strokeWidth={2.3} />
        </span>,
      );
      const el = document.createElement("span");
      el.textContent = label;
      L.marker(pos, {
        title: label,
        icon: L.divIcon({
          className: "marker-wrap",
          html,
          iconSize: [26, 26],
          iconAnchor: offset,
        }),
      })
        .bindPopup(el)
        .addTo(group);
    };
    for (const e of s.edges) {
      if (layers.network || (layers.hazards && e.blocked))
        L.polyline([pt(e.a), pt(e.b)], {
          color: e.blocked && layers.hazards ? "#f17b73" : "#6b8992",
          weight: e.blocked && layers.hazards ? 3 : 1,
          opacity: e.blocked ? 0.9 : 0.32,
          dashArray: e.blocked ? "5 6" : undefined,
        })
          .bindTooltip(
            s.nodes[e.a].name +
              " – " +
              s.nodes[e.b].name +
              " · " +
              e.km +
              " km" +
              (e.blocked ? " · Closed" : ""),
          )
          .addTo(group);
      if (e.blocked && layers.hazards) {
        const a = pt(e.a),
          b = pt(e.b);
        marker(
          [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
          "danger",
          TriangleAlert,
          "Closed road · " + s.nodes[e.a].name + " / " + s.nodes[e.b].name,
        );
      }
    }
    if (layers.hazards)
      for (const i of s.incidents.filter(
        (i) => i.type === "Flooding" && i.node,
      )) {
        const [y, x] = pt(i.node!);
        L.polygon(
          [
            [y + 0.007, x - 0.009],
            [y + 0.009, x + 0.002],
            [y + 0.004, x + 0.012],
            [y - 0.006, x + 0.011],
            [y - 0.009, x - 0.002],
            [y - 0.004, x - 0.013],
          ],
          {
            color: "#f27868",
            weight: 1.4,
            dashArray: "4 5",
            fillColor: "#e7634c",
            fillOpacity: 0.14,
          },
        )
          .bindTooltip("Simulated flood zone")
          .addTo(group);
      }
    if (layers.routes)
      for (const m of s.missions.filter(openMission)) {
        if (m.alternative)
          L.polyline(m.alternative.path.map(pt), {
            color: "#c2a9ff",
            weight: 2.5,
            dashArray: "6 6",
            opacity: 0.8,
          })
            .bindTooltip("Alternative · " + m.alternative.km + " km")
            .addTo(group);
        if (m.status !== "Held") {
          L.polyline(m.route.path.map(pt), {
            color: "#0a231e",
            weight: 7,
            opacity: 0.85,
          }).addTo(group);
          L.polyline(m.route.path.map(pt), {
            color: "#58ecaa",
            weight: 3.6,
            opacity: 1,
          })
            .bindTooltip(
              m.id +
                " · " +
                m.status +
                " · " +
                Math.floor(m.progress * 100) +
                "% · " +
                m.route.km +
                " km estimated",
            )
            .addTo(group);
        }
      }
    if (layers.facilities) {
      s.suppliers.forEach((w) =>
        marker(pt(w.node), "depot", Warehouse, w.name),
      );
      s.camps.forEach((c) =>
        marker(pt(c.node), "camp", Tent, c.name + " camp · " + c.priority),
      );
    }
    if (layers.vehicles)
      for (const [index, v] of s.vehicles.entries()) {
        const m = s.missions.find((m) => m.vehicle === v.id && openMission(m));
        const p = m?.position ?? pt(v.node);
        marker(
          p,
          v.broken ? "danger" : "vehicle",
          Truck,
          v.id + " · " + (v.broken ? "Breakdown" : (m?.status ?? "Available")),
          m?.status === "En route" ? [9, 9] : index >= 5 ? [24, 32] : [-7, 26],
        );
      }
  }, [s, layers]);
  return (
    <section className={"panel map-card " + (wide ? "expanded" : "")}>
      <header className="panel-head">
        <div className="panel-title">
          <LocateFixed size={18} />
          <h2>Operations map</h2>
        </div>
        <div className="map-tools">
          <span className="live">
            <i />
            Live view
          </span>
          <button
            className="icon"
            aria-label={wide ? "Close expanded map" : "Expand map"}
            onClick={() => setWide(!wide)}
          >
            {wide ? <Shrink size={16} /> : <Expand size={16} />}
          </button>
        </div>
      </header>
      <div className="map-stage">
        <div ref={host} className="leaf-map" />
        <div className="map-tag">
          <MapPin size={13} /> Hyderabad, IN
        </div>
        <div className="map-controls">
          <button title="Zoom in" onClick={() => map.current?.zoomIn()}>
            <Plus />
          </button>
          <button title="Zoom out" onClick={() => map.current?.zoomOut()}>
            <Minus />
          </button>
          <button title="Fit exercise area" onClick={fit}>
            <Scan />
          </button>
          <button
            title="Map layers"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <Layers3 />
          </button>
        </div>
        {menu && (
          <div className="layer-menu">
            {Object.entries(layers).map(([key, v]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={v}
                  onChange={() => setLayers({ ...layers, [key]: !v })}
                />
                {key}
              </label>
            ))}
          </div>
        )}
        <span
          className="map-weather"
          title={
            s.weather.time
              ? "Current weather · " + s.weather.time + " IST"
              : "Weather service unavailable"
          }
        >
          <CloudRain size={12} />
          {s.weather.source === "Open-Meteo"
            ? s.weather.temp + " °C · Open-Meteo"
            : "Weather offline"}
        </span>
        <span className="map-caption">
          <Radio size={11} /> Estimated routes
        </span>
      </div>
      <div className="legend">
        <span>
          <i className="square mint" />
          Supplier
        </span>
        <span>
          <i className="square blue" />
          Relief camp
        </span>
        <span>
          <i className="square amber" />
          Vehicle
        </span>
        <span>
          <i className="line mint" />
          Mission route
        </span>
        <span>
          <i className="line purple" />
          Alternate
        </span>
        <span>
          <i className="line red" />
          Closure
        </span>
      </div>
    </section>
  );
}
