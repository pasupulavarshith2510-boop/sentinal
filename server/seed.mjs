export const categories = ["Water", "Food", "Medical"];
const points = {
  beg: ["Begumpet", 17.445, 78.472],
  sec: ["Secunderabad", 17.439, 78.501],
  ban: ["Banjara Hills", 17.418, 78.44],
  khi: ["Khairatabad", 17.412, 78.463],
  mus: ["Musheerabad", 17.421, 78.506],
  nar: ["Narayanguda", 17.398, 78.489],
  lak: ["Lakdikapul", 17.404, 78.465],
  nam: ["Nampally", 17.389, 78.468],
  koti: ["Koti", 17.385, 78.486],
  mal: ["Malakpet", 17.374, 78.505],
  cha: ["Chaderghat", 17.382, 78.498],
  afz: ["Afzal Gunj", 17.374, 78.478],
  mehd: ["Mehdipatnam", 17.395, 78.439],
  amb: ["Amberpet", 17.393, 78.524],
  osm: ["Osmania", 17.414, 78.521],
  abid: ["Abids", 17.392, 78.477],
};
export function seed() {
  const nodes = Object.fromEntries(
    Object.entries(points).map(([id, [name, lat, lng]]) => [
      id,
      { id, name, lat, lng },
    ]),
  );
  const links =
    "ban-beg beg-sec sec-mus mus-osm osm-amb amb-cha amb-mal mus-nar nar-cha nar-koti nar-abid abid-koti abid-nam koti-cha cha-mal koti-afz afz-mal nam-afz nam-lak lak-khi khi-ban lak-mehd mehd-nam khi-beg lak-abid ban-mehd sec-osm".split(
      " ",
    );
  const edges = links.map((id) => {
    const [a, b] = id.split("-"),
      u = nodes[a],
      v = nodes[b];
    const km = Number(
      (Math.hypot((u.lat - v.lat) * 111, (u.lng - v.lng) * 106) * 1.16).toFixed(
        2,
      ),
    );
    return {
      id,
      a,
      b,
      km,
      hazard: id === "cha-mal" ? 1 : 0,
      blocked: id === "sec-osm",
    };
  });
  const supplier = (id, name, node, Water, Food, Medical) => ({
    id,
    name,
    node,
    stock: { Water, Food, Medical },
  });
  const suppliers = [
    supplier("WH-01", "Nampally Central Depot", "nam", 380, 240, 65),
    supplier("WH-02", "Secunderabad Logistics", "sec", 260, 310, 30),
    supplier("WH-03", "Banjara Medical Stores", "ban", 60, 80, 160),
    supplier("WH-04", "Amberpet Distribution", "amb", 180, 180, 25),
    supplier("WH-05", "Mehdipatnam Stores", "mehd", 130, 210, 40),
  ];
  const camps = [
    ["RC-01", "Chaderghat", "cha", "Critical", 1050, 420, 270, 100],
    ["RC-02", "Musheerabad", "mus", "High", 800, 250, 200, 65],
    ["RC-03", "Begumpet", "beg", "Moderate", 550, 180, 150, 35],
  ].map(([id, name, node, priority, residents, Water, Food, Medical]) => ({
    id,
    name,
    node,
    priority,
    residents,
    demand: { Water, Food, Medical },
    delivered: { Water: 0, Food: 0, Medical: 0 },
  }));
  const vehicles = [
    "nam",
    "sec",
    "ban",
    "amb",
    "mehd",
    "nam",
    "sec",
    "ban",
  ].map((node, i) => ({
    id: "HYD-" + String(i + 1).padStart(2, "0"),
    node,
    kind: ["Cargo truck", "Relief van", "Medical van", "Cargo truck"][i % 4],
    capacity: [140, 85, 60, 120][i % 4],
    accepts:
      i % 4 === 2
        ? ["Medical"]
        : i % 4 === 1
          ? ["Food", "Medical"]
          : ["Water", "Food", "Medical"],
    broken: false,
  }));
  return {
    nodes,
    edges,
    suppliers,
    camps,
    vehicles,
    missions: [],
    events: [],
    incidents: [
      {
        id: 1,
        type: "Flooding",
        detail: "Simulated floodplain near Chaderghat",
        node: "cha",
        at: Date.now(),
      },
      {
        id: 2,
        type: "Road closure",
        detail: "Secunderabad – Osmania closed",
        edge: "sec-osm",
        at: Date.now(),
      },
    ],
    mode: "Deterministic",
    weather: { source: "Unavailable" },
    serial: 0,
    replans: 0,
    scenario: "Hyderabad floods",
  };
}
