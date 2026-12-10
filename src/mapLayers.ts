import L from "leaflet";
import { cargo, openMission, type State } from "./types";

const point = (s: State, id: string): L.LatLngTuple => [
  s.nodes[id].lat,
  s.nodes[id].lng,
];

function label(text: string) {
  const element = document.createElement("span");
  element.textContent = text;
  return element;
}

type SymbolName = "danger" | "depot" | "camp" | "vehicle";
function pin(symbol: SymbolName, style = "", offset: L.PointTuple = [13, 13]) {
  // The symbol and class are chosen locally. All snapshot text uses textContent.
  return L.divIcon({
    className:
      symbol === "vehicle" ? "marker-wrap marker-glide" : "marker-wrap",
    html: `<span class="pin ${symbol} ${style}"><svg width="14" height="14" aria-hidden="true"><use href="#map-${symbol}"/></svg></span>`,
    iconSize: [26, 26],
    iconAnchor: offset,
  });
}

export function drawNetwork(
  group: L.LayerGroup,
  s: State,
  network: boolean,
  hazards: boolean,
) {
  group.clearLayers();
  for (const edge of s.edges) {
    const closed = edge.blocked && hazards;
    if (!network && !closed) continue;
    const a = point(s, edge.a),
      b = point(s, edge.b);
    const name = s.nodes[edge.a].name + " – " + s.nodes[edge.b].name;
    L.polyline([a, b], {
      color: closed ? "#ff6060" : edge.hazard ? "#b98a56" : "#4f7180",
      weight: closed ? 2.6 : 1,
      opacity: closed ? 0.95 : edge.hazard ? 0.5 : 0.34,
      dashArray: closed ? "5 6" : edge.hazard ? "3 6" : undefined,
    })
      .bindTooltip(
        label(
          name +
            " · " +
            edge.km +
            " km" +
            (edge.blocked
              ? " · closed"
              : edge.hazard
                ? " · flood penalty"
                : ""),
        ),
        { sticky: true },
      )
      .addTo(group);
    if (closed) {
      L.marker([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], {
        title: "Closed road · " + name,
        icon: pin("danger"),
      })
        .bindPopup(label("Closed segment · " + name))
        .addTo(group);
    }
  }
  if (!hazards) return;
  for (const incident of s.incidents) {
    if (incident.type !== "Flooding" || !incident.node) continue;
    const [y, x] = point(s, incident.node);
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
        color: "#ff6060",
        weight: 1.2,
        dashArray: "4 5",
        fillOpacity: 0.12,
        className: "flood-zone",
      },
    )
      .bindTooltip("Simulated flood zone · estimated area")
      .addTo(group);
  }
}

export function drawRoutes(group: L.LayerGroup, s: State, visible: boolean) {
  group.clearLayers();
  const lines = new Map<string, L.Polyline>();
  if (!visible) return lines;
  for (const m of s.missions.filter(openMission)) {
    if (m.status === "Held") {
      L.marker(point(s, m.route.path[0]), {
        title: m.id + " held",
        icon: pin("danger"),
      })
        .bindPopup(label(m.id + " · " + m.reason))
        .addTo(group);
      continue;
    }
    if (m.alternative) {
      L.polyline(
        m.alternative.path.map((n) => point(s, n)),
        {
          color: "#a996ff",
          weight: 2,
          dashArray: "6 7",
          opacity: 0.7,
          className: "alt-path",
        },
      )
        .bindTooltip(label("Alternative · " + m.alternative.km + " km"), {
          sticky: true,
        })
        .addTo(group);
    }
    const path = m.route.path.map((n) => point(s, n));
    L.polyline(path, {
      color: "#04231f",
      weight: 8,
      opacity: 0.9,
      interactive: false,
    }).addTo(group);
    const line = L.polyline(path, {
      color: "#2ee6c8",
      weight: 3.2,
      className: "route-path",
    })
      .bindTooltip(
        label(`${m.id} · ${m.status} · ${m.route.km} km estimated`),
        { sticky: true },
      )
      .addTo(group);
    lines.set(m.id, line);
  }
  return lines;
}

export type MapMarkers = Map<
  string,
  { marker: L.Marker; content: string; appearance: string }
>;
const parkedOffsets: L.PointTuple[] = [
  [4, 4],
  [22, 22],
  [4, 22],
  [22, 4],
];

export function syncMarkers(
  map: L.Map,
  entries: MapMarkers,
  s: State,
  facilities: boolean,
  vehicles: boolean,
) {
  const keep = new Set<string>();
  function update(
    id: string,
    title: string,
    position: L.LatLngTuple,
    symbol: SymbolName,
    style: string,
    content: string,
    offset: L.PointTuple = [13, 13],
  ) {
    keep.add(id);
    const appearance = [symbol, style, ...offset].join("|");
    const entry = entries.get(id);
    if (!entry) {
      const marker = L.marker(position, {
        title,
        icon: pin(symbol, style, offset),
        zIndexOffset: symbol === "vehicle" ? 200 : 0,
      })
        .bindPopup(label(content))
        .addTo(map);
      entries.set(id, { marker, content, appearance });
      return;
    }
    if (!entry.marker.getLatLng().equals(position))
      entry.marker.setLatLng(position);
    if (entry.content !== content) entry.marker.setPopupContent(label(content));
    if (entry.appearance !== appearance)
      entry.marker.setIcon(pin(symbol, style, offset));
    entry.appearance = appearance;
    entry.content = content;
  }
  if (facilities) {
    for (const w of s.suppliers) {
      update(
        w.id,
        w.name,
        point(s, w.node),
        "depot",
        "",
        [w.name, w.id, ...cargo.map((k) => k + " " + w.stock[k])].join(" · "),
      );
    }
    for (const c of s.camps) {
      const outstanding = cargo.reduce(
        (n, k) => n + c.demand[k] - c.delivered[k],
        0,
      );
      update(
        c.id,
        c.name + " relief camp",
        point(s, c.node),
        "camp",
        c.priority.toLowerCase(),
        `${c.name} relief camp · ${c.priority} priority · ${c.residents} residents · Outstanding ${outstanding} packs`,
      );
    }
  }
  if (vehicles) {
    const parked = new Map<string, number>();
    for (const v of s.vehicles) {
      const m = s.missions.find((m) => m.vehicle === v.id && openMission(m));
      const style = v.broken
        ? "broken"
        : m?.status === "En route"
          ? "moving"
          : "idle";
      const detail = m
        ? `${m.status} · ${m.id} · ${m.qty} packs`
        : v.broken
          ? "Breakdown"
          : `Available · ${v.capacity} packs capacity`;
      let offset: L.PointTuple | undefined;
      if (!m && !v.broken) {
        const slot = parked.get(v.node) ?? 0;
        offset = parkedOffsets[slot % parkedOffsets.length];
        parked.set(v.node, slot + 1);
      }
      update(
        v.id,
        v.id,
        m?.position ?? point(s, v.node),
        "vehicle",
        style,
        [v.id, v.kind, detail].join(" · "),
        offset,
      );
    }
  }
  for (const [id, entry] of entries) {
    if (keep.has(id)) continue;
    entry.marker.remove();
    entries.delete(id);
  }
}
