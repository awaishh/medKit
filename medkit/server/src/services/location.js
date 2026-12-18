// Where the patient is. Order of preference:
//   1. the phone/browser's live location (GPS), sent by the website
//   2. the last live location we had
//   3. the patient's own home address from the profile, turned into coordinates
// There is no made-up fallback: with none of these, features ask the patient to share their location.
import { table } from "../config.js";
import { getItem, setAttr } from "../db/repo.js";
import { englishAddress } from "./english.js";

const UA = { "User-Agent": "medkit-demo/1.0", "Accept-Language": "en" };
const addrCache = new Map();
const geoCache = new Map();

/** Coordinates -> short street address (OpenStreetMap). */
export async function streetAddress(p) {
  const key = `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;
  if (addrCache.has(key)) return addrCache.get(key);
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=en&lat=${p.lat}&lon=${p.lng}`, { headers: UA, signal: AbortSignal.timeout(6000) });
    const a = (await r.json()).address || {};
    const raw = [a.house_number && a.road ? `${a.house_number} ${a.road}` : a.road, a.suburb || a.neighbourhood || a.quarter, a.city || a.town || a.village || a.state_district].filter(Boolean).join(", ");
    const text = raw ? await englishAddress(raw) : ""; // e.g. a road named only in Hindi script
    if (text) addrCache.set(key, text);
    return text || undefined;
  } catch {
    return undefined;
  }
}

/** Home address text -> coordinates (OpenStreetMap), trying less detail until something matches. */
export async function geocodeAddress(address) {
  const text = String(address || "").trim();
  if (text.length < 4) return null;
  if (geoCache.has(text)) return geoCache.get(text);
  const parts = text.split(",").map((s) => s.trim()).filter(Boolean);
  for (let drop = 0; drop < Math.min(parts.length, 3); drop++) {
    const q = parts.slice(drop).join(", ");
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`, { headers: UA, signal: AbortSignal.timeout(6000) });
      const [hit] = await r.json();
      if (hit) {
        const loc = { lat: Number(hit.lat), lng: Number(hit.lon), address: text, source: "address" };
        geoCache.set(text, loc);
        return loc;
      }
    } catch {
      break; // the map service is unreachable: no point trying shorter versions
    }
  }
  return null;
}

/**
 * The patient's best known location, or null. Pass the user record if you already have it.
 * An address lookup is saved, so it happens once.
 */
export async function currentLocation(userId, user) {
  const u = user || (await getItem(table("users"), { userId })) || {};
  if (u.location?.lat && u.location.source !== "demo") return u.location;
  const fromAddress = await geocodeAddress(u.address);
  if (fromAddress) {
    const loc = { ...fromAddress, updatedAt: new Date().toISOString() };
    await setAttr(table("users"), { userId }, "location", loc).catch(() => {});
    return loc;
  }
  return null;
}

export const NO_LOCATION = "I need your location to do this. Please allow location in the browser, or add your home address in Profile.";
