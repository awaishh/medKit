// Emergency: nearest hospitals (real OpenStreetMap data) and ambulance requests.
// An ambulance is requested with a ready-to-send WhatsApp message (patient details + location)
// to the ambulance service number; the patient presses Send. The family is told as well.
import crypto from "crypto";
import { config, table } from "../config.js";
import { getItem, setAttr } from "../db/repo.js";
import { getIO } from "../realtime/socket.js";
import { distanceKm } from "./orders.js";
import { currentLocation } from "./location.js";
import { needsEnglish, transliterateText } from "./english.js";
import { notifyFamily, whatsappLink } from "./family.js";

const hospitalCache = new Map();

const emit = (userId, a) => getIO().to(`user:${userId}`).emit("ambulance:update", a);

const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
const en = (t) => (t && needsEnglish(t) ? transliterateText(t) : t); // names and streets in English letters
const toHospital = (loc) => (x) => (x && x.name && x.lat != null ? { ...x, name: en(x.name), address: en(x.address), distanceKm: distanceKm(loc, x) } : null);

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

/** Current ambulance request (if any) for the user. */
export async function currentAmbulance(userId) {
  const u = await getItem(table("users"), { userId });
  return u?.ambulance || null;
}

const mapsLink = (p) => `https://maps.google.com/?q=${p.lat},${p.lng}`;

/**
 * Book an ambulance: a ready-to-send WhatsApp message to the ambulance service number with the
 * patient's details and location. The patient presses Send in WhatsApp. The family is told too.
 */
export async function bookAmbulance(userId, { reason = "" } = {}) {
  const user = (await getItem(table("users"), { userId })) || {};
  // where the patient is now; in an emergency we still send the request without it, and say so
  const home = await currentLocation(userId, user);
  const hospitals = home ? hospitalCache.get(`${home.lat.toFixed(2)},${home.lng.toFixed(2)}`) || [] : []; // already looked up when the location came in
  const address = home?.address || user.address || "";
  const why = String(reason || "").replace(/\s+/g, " ").trim().slice(0, 160);
  const lines = [
    "EMERGENCY: ambulance needed",
    `Patient: ${user.name || "medKit user"}${user.age ? `, ${user.age} years` : ""}${user.sex ? `, ${user.sex}` : ""}`,
    why && `What happened: ${why}`,
    user.bloodGroup && user.bloodGroup !== "Unknown" && `Blood group: ${user.bloodGroup}`,
    user.conditions && `Conditions: ${user.conditions}`,
    user.allergies && `Allergies: ${user.allergies}`,
    address && `Address: ${address}`,
    home ? `Location: ${mapsLink(home)}` : "Location: not shared, please call the patient",
    user.emergencyContactName && `Family contact: ${user.emergencyContactName}${user.emergencyContactPhone ? ` ${user.emergencyContactPhone}` : ""}`,
    hospitals[0] && `Nearest hospital: ${hospitals[0].name} (${hospitals[0].distanceKm} km)`,
    "Sent from medKit",
  ].filter(Boolean);
  const message = lines.join("\n");
  const a = {
    ambulanceId: `amb_${crypto.randomBytes(4).toString("hex")}`,
    status: "REQUESTED",
    via: "whatsapp",
    to: config.ambulanceWhatsapp,
    message,
    waLink: whatsappLink(config.ambulanceWhatsapp, message),
    family: user.emergencyContactName ? { name: user.emergencyContactName, phone: user.emergencyContactPhone || null } : null,
    nearestHospital: hospitals[0] ? { name: hospitals[0].name, distanceKm: hospitals[0].distanceKm, phone: hospitals[0].phone || null } : null,
    home: home ? { lat: home.lat, lng: home.lng, address } : { address },
    createdAt: new Date().toISOString(),
  };
  await setAttr(table("users"), { userId }, "ambulance", a);
  emit(userId, a);
  notifyFamily(userId, {
    kind: "ambulance", force: true,
    subject: `Ambulance requested for ${user.name || "your family member"}`,
    text: `${user.name || "Your family member"} asked for an ambulance through medKit${why ? ` (${why})` : ""}. ${home ? `Location: ${mapsLink(home)}${address ? ` (${address})` : ""}.` : address ? `Address: ${address}.` : ""} Please call them now.`,
  }).catch((e) => console.warn("family notify failed:", e.message));
  return a;
}
