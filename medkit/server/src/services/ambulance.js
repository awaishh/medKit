// Emergency: nearest hospitals (real OpenStreetMap data) and a demo ambulance dispatch.
// There is no real ambulance partner, so the dispatch is simulated and always shown next to "Call 108".
// The ambulance drives the real road route (OSRM) from the hospital to the patient, live on the map.
import crypto from "crypto";
import { table } from "../config.js";
import { getItem, setAttr } from "../db/repo.js";
import { getIO } from "../realtime/socket.js";
import { DEMO_LOCATION, distanceKm } from "./orders.js";
import { notifyFamily } from "./family.js";

const live = new Map(); // userId -> timer handles of a running dispatch
const hospitalCache = new Map();

const emit = (userId, a) => getIO().to(`user:${userId}`).emit("ambulance:update", a);
const save = (userId, a) => setAttr(table("users"), { userId }, "ambulance", a);

const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
const toHospital = (loc) => (x) => (x && x.name && x.lat != null ? { ...x, distanceKm: distanceKm(loc, x) } : null);

// Overpass: hospitals with phone / emergency tags. All mirrors are asked at once; the first valid answer wins.
async function fromOverpass(loc) {
  const q = `[out:json][timeout:12];(node["amenity"="hospital"](around:8000,${loc.lat},${loc.lng});way["amenity"="hospital"](around:8000,${loc.lat},${loc.lng}););out center tags 40;`;
  const ask = async (url) => {
    const r = await fetch(url, { method: "POST", body: new URLSearchParams({ data: q }), headers: { "User-Agent": "medkit-demo/1.0" }, signal: AbortSignal.timeout(18000) });
    const d = await r.json(); // mirrors that are overloaded send an HTML page, which fails here
    if (!Array.isArray(d.elements)) throw new Error("bad answer");
    return d.elements.map((e) => {
      const t = e.tags || {};
      return {
        name: t.name, lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon,
        phone: t.phone || t["contact:phone"] || null, emergency: t.emergency === "yes",
        address: [t["addr:street"], t["addr:suburb"] || t["addr:city"]].filter(Boolean).join(", ") || null,
      };
    });
  };
  return Promise.any(OVERPASS.map(ask));
}

// Fallback: OpenStreetMap place search for "hospital" in a box around the patient.
async function fromNominatim(loc) {
  const d = 0.06;
  const box = [loc.lng - d, loc.lat + d, loc.lng + d, loc.lat - d].join(",");
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&q=hospital&limit=15&extratags=1&bounded=1&viewbox=${box}`, {
    headers: { "User-Agent": "medkit-demo/1.0", "Accept-Language": "en" }, signal: AbortSignal.timeout(10000),
  });
  return (await r.json())
    .filter((x) => x.type === "hospital" && x.name && !/^hospital$/i.test(x.name))
    .map((x) => ({
      name: x.name, lat: Number(x.lat), lng: Number(x.lon),
      phone: x.extratags?.phone || x.extratags?.["contact:phone"] || null, emergency: x.extratags?.emergency === "yes",
      address: x.display_name?.split(",").slice(1, 3).join(",").trim() || null,
    }));
}

/** Hospitals around the patient, nearest first (emergency departments slightly preferred). */
export async function nearestHospitals(loc) {
  const key = `${loc.lat.toFixed(2)},${loc.lng.toFixed(2)}`;
  if (hospitalCache.has(key)) return hospitalCache.get(key);
  // ask both at once: the detailed Overpass answer if it comes within 6 s, else the quick place search
  const quick = fromNominatim(loc).catch(() => []);
  const detailed = fromOverpass(loc).catch(() => null);
  let raw = await Promise.race([detailed, new Promise((r) => setTimeout(() => r(null), 6000))]);
  if (!raw?.length) raw = await quick;
  if (!raw.length) raw = (await detailed) || [];
  if (!raw.length) console.warn("hospital lookup found nothing");
  const seen = new Set();
  const list = raw.map(toHospital(loc)).filter((h) => h && !seen.has(h.name) && seen.add(h.name))
    .sort((a, b) => (a.distanceKm - (a.emergency ? 0.5 : 0)) - (b.distanceKm - (b.emergency ? 0.5 : 0)))
    .slice(0, 6);
  if (list.length) hospitalCache.set(key, list);
  return list;
}

async function roadRoute(from, to) {
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`, {
      headers: { "User-Agent": "medkit-demo/1.0" }, signal: AbortSignal.timeout(8000),
    });
    const route = (await r.json()).routes?.[0];
    if (!route) throw new Error("no route");
    return { coords: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]), km: route.distance / 1000, mins: Math.max(3, Math.round(route.duration / 60)) };
  } catch {
    const km = distanceKm(from, to);
    return { coords: [[from.lat, from.lng], [to.lat, to.lng]], km, mins: Math.max(3, Math.round(km * 2.5)) };
  }
}

const STEP_TEXT = {
  REQUESTED: (a) => `Ambulance requested. Asking ${a.hospital.name}.`,
  ASSIGNED: (a) => `${a.hospital.name} has sent an ambulance. It will reach you in about ${a.etaMins} minutes.`,
  ON_THE_WAY: (a) => `The ambulance is on the way. About ${a.etaMins} minutes.`,
  ARRIVED: () => "The ambulance has arrived at your door.",
  CANCELLED: () => "The ambulance request was cancelled.",
};

function setStatus(userId, a, status) {
  a.status = status;
  a.message = STEP_TEXT[status](a);
  a.steps = [...(a.steps || []), { status, at: new Date().toISOString(), message: a.message }];
  emit(userId, a);
  return save(userId, a);
}

/** Current ambulance request (if any) for the user. */
export async function currentAmbulance(userId) {
  const u = await getItem(table("users"), { userId });
  return u?.ambulance || null;
}

/**
 * Book an ambulance to the patient's current location (demo dispatch).
 * Only one active request per patient: booking again returns the running one.
 */
export async function bookAmbulance(userId, { reason = "" } = {}) {
  const user = await getItem(table("users"), { userId });
  const active = user?.ambulance;
  if (active && !["ARRIVED", "CANCELLED"].includes(active.status)) return active;

  const home = user?.location?.lat ? user.location : DEMO_LOCATION;
  const hospitals = await nearestHospitals(home);
  const h = hospitals[0] || { name: "Nearest hospital", lat: home.lat + 0.018, lng: home.lng - 0.012, phone: null };
  const route = await roadRoute(h, home);
  const a = {
    ambulanceId: `amb_${crypto.randomBytes(4).toString("hex")}`,
    demo: true,
    reason: String(reason || "").slice(0, 200),
    hospital: { name: h.name, lat: h.lat, lng: h.lng, phone: h.phone || null },
    home: { lat: home.lat, lng: home.lng, address: home.address || user?.address || "" },
    unit: `Unit ${100 + crypto.randomInt(0, 900)}`,
    distanceKm: Math.round(route.km * 10) / 10,
    etaMins: route.mins,
    route: route.coords,
    createdAt: new Date().toISOString(),
  };
  await setStatus(userId, a, "REQUESTED");
  notifyFamily(userId, {
    kind: "ambulance", force: true,
    subject: `Ambulance requested for ${user?.name || "your family member"}`,
    text: `${user?.name || "Your family member"} asked for an ambulance through medKit${a.reason ? ` (${a.reason})` : ""}. Location: ${a.home.address || `${home.lat.toFixed(5)}, ${home.lng.toFixed(5)}`} (https://maps.google.com/?q=${home.lat},${home.lng}). Nearest hospital: ${a.hospital.name}. Please call them now.`,
  }).catch((e) => console.warn("family notify failed:", e.message));
  run(userId, a);
  return a;
}

// The demo dispatch: assigned after a few seconds, then drives the route (sped up), then arrives.
function run(userId, a) {
  stop(userId);
  const timers = [];
  live.set(userId, timers);
  timers.push(setTimeout(() => setStatus(userId, a, "ASSIGNED"), 4000));
  timers.push(setTimeout(async () => {
    await setStatus(userId, a, "ON_THE_WAY");
    const pts = a.route;
    const total = Math.max(20, Math.min(60, a.etaMins * 4)); // seconds on screen
    const startEta = a.etaMins;
    let i = 0;
    const n = Math.max(1, Math.round(total / 1.5));
    const iv = setInterval(async () => {
      i += 1;
      const k = Math.min(pts.length - 1, Math.round((i / n) * (pts.length - 1)));
      a.position = { lat: pts[k][0], lng: pts[k][1] };
      a.etaMins = Math.max(0, Math.round(startEta * (1 - i / n)));
      emit(userId, a);
      if (i >= n) {
        clearInterval(iv);
        a.position = { lat: a.home.lat, lng: a.home.lng };
        await setStatus(userId, a, "ARRIVED");
        live.delete(userId);
        const u = await getItem(table("users"), { userId });
        notifyFamily(userId, { kind: "ambulance", force: true, subject: "Ambulance has arrived", text: `The ambulance from ${a.hospital.name} has reached ${u?.name || "your family member"}.` }).catch(() => {});
      }
    }, 1500);
    timers.push(iv);
  }, 9000));
}

function stop(userId) {
  for (const t of live.get(userId) || []) { clearTimeout(t); clearInterval(t); }
  live.delete(userId);
}

export async function cancelAmbulance(userId) {
  const a = await currentAmbulance(userId);
  if (!a || ["ARRIVED", "CANCELLED"].includes(a.status)) return a;
  stop(userId);
  await setStatus(userId, a, "CANCELLED");
  notifyFamily(userId, { kind: "ambulance", force: true, subject: "Ambulance cancelled", text: "The ambulance request was cancelled from medKit." }).catch(() => {});
  return a;
}
