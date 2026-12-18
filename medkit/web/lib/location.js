"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

// The patient's current location, shared by every page. Reported to the server when the app opens
// and every few minutes, so orders, ambulance and hospitals always start from where the patient is.
const EVENT = "medkit-location";
let last = null;     // { location, nearestShops } from the server
let pending = null;

function readPosition() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null), // turned off or denied: the server falls back to the last location or the home address
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

/** Read the location now and tell the server. Calls made at the same time share one request. */
export function reportLocation() {
  if (!pending) {
    pending = (async () => {
      const pos = await readPosition();
      const r = await api("/api/me/location", { method: "POST", body: JSON.stringify(pos || {}) }).catch(() => null);
      if (r) {
        last = { ...r, gps: !!pos };
        window.dispatchEvent(new Event(EVENT));
      }
      pending = null;
      return last;
    })();
  }
  return pending;
}

/** The latest location result; re-renders when a new one comes in. */
export function useLocation() {
  const [loc, setLoc] = useState(last);
  useEffect(() => {
    const on = () => setLoc(last);
    window.addEventListener(EVENT, on);
    if (last) setLoc(last);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return loc;
}

/** Mounted once in the app layout: keeps the server's copy of the patient's location fresh. */
export function LocationSync() {
  useEffect(() => {
    reportLocation();
    const t = setInterval(reportLocation, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, []);
  return null;
}
