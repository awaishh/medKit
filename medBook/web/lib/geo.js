// Small geometry helpers for following a route polyline ([[lat,lng], ...]).

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;

/** metres between two [lat,lng] points */
export function meters(a, b) {
  const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** compass bearing in degrees from a to b */
export function bearing(a, b) {
  const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]));
  const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** cumulative distance (m) at each vertex */
export function cumulative(coords) {
  const out = [0];
  for (let i = 1; i < coords.length; i++) out.push(out[i - 1] + meters(coords[i - 1], coords[i]));
  return out;
}

/** point, heading and vertex index at `dist` metres along the line */
export function pointAt(coords, cum, dist) {
  const total = cum[cum.length - 1] || 0;
  const d = Math.max(0, Math.min(dist, total));
  let i = 1;
  while (i < cum.length - 1 && cum[i] < d) i++;
  const a = coords[i - 1] || coords[0], b = coords[i] || coords[0];
  const seg = cum[i] - cum[i - 1] || 1;
  const t = Math.min(1, Math.max(0, (d - cum[i - 1]) / seg));
  return { pos: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], heading: bearing(a, b), index: i };
}

/** distance along the line of each step's maneuver point */
export function stepDistances(coords, cum, steps) {
  return steps.map((s) => {
    let best = 0, bestD = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const d = meters(coords[i], s.at);
      if (d < bestD) { bestD = d; best = i; }
    }
    return cum[best];
  });
}

/** human text for an OSRM maneuver */
export function instruction(step, place) {
  if (!step) return { text: `Head to ${place}`, icon: "straight" };
  const name = step.name ? ` onto ${step.name}` : "";
  const m = step.modifier;
  const dir = m.includes("left") ? "left" : m.includes("right") ? "right" : m === "uturn" ? "uturn" : "straight";
  const turnWord = m.startsWith("slight") ? "Bear" : m.startsWith("sharp") ? "Turn sharp" : "Turn";
  switch (step.type) {
    case "arrive": return { text: `Arrive at ${place}`, icon: "arrive" };
    case "roundabout":
    case "rotary": return { text: `At the roundabout, take exit ${step.exit || 1}${name}`, icon: "roundabout" };
    case "continue":
    case "new name": return { text: `Continue${step.name ? ` on ${step.name}` : " straight"}`, icon: "straight" };
    case "merge": return { text: `Merge${name}`, icon: dir };
    case "fork": return { text: `Keep ${dir === "straight" ? "straight" : dir}${name}`, icon: dir };
    case "end of road": return { text: `At the end of the road, turn ${dir}${name}`, icon: dir };
    default:
      if (m === "uturn") return { text: `Make a U-turn${name}`, icon: "uturn" };
      if (dir === "straight") return { text: `Go straight${name}`, icon: "straight" };
      return { text: `${turnWord} ${m.replace(/^(slight|sharp) /, "")}${name}`, icon: dir };
  }
}

export const fmtDist = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`);
// city scooter speed for ETAs (km/h)
export const etaMins = (m) => Math.max(1, Math.round(m / 1000 / 22 * 60));
