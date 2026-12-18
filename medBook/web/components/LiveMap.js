"use client";
import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const icon = (html, size = 34) => L.divIcon({ className: "", html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

const RIDER = icon(
  `<div class="rider-pin"><div class="rider-cone"></div><div class="rider-dot"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 3l7 17-7-4-7 4z" fill="#f8c537"/></svg></div></div>`,
  44,
);
const SHOP = icon(`<div class="stop-pin stop-shop"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#141414" stroke-width="2.4" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg></div>`);
const HOME = icon(`<div class="stop-pin stop-home"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"><path d="M4 11l8-7 8 7v9H4z"/></svg></div>`);

/**
 * One map for the whole app. Screens float over it.
 * rider: {pos:[lat,lng], heading}; pickup/drop: [lat,lng]
 * lines: [{coords, color, dashed, faded}]
 * fit: {key, points, top, bottom}: fits once per key
 * follow: {top, bottom}: keeps the rider centred in the visible area between overlays
 */
export default function LiveMap({ rider, pickup, drop, lines = [], fit, follow }) {
  const el = useRef(null);
  const map = useRef(null);
  const L_ = useRef({ lines: [] });
  const fitKey = useRef("");

  useEffect(() => {
    const m = L.map(el.current, { zoomControl: false, attributionControl: true, zoomSnap: 0.25 }).setView([22.6, 79.0], 5); // all of India until the real position arrives
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => { ro.disconnect(); m.remove(); map.current = null; L_.current = { lines: [] }; fitKey.current = ""; };
  }, []);

  // stops
  const stopKey = `${pickup}|${drop}`;
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    L_.current.pickup?.remove();
    L_.current.drop?.remove();
    L_.current.pickup = pickup ? L.marker(pickup, { icon: SHOP, zIndexOffset: 200 }).addTo(m) : null;
    L_.current.drop = drop ? L.marker(drop, { icon: HOME, zIndexOffset: 200 }).addTo(m) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopKey]);

  // route lines (cheap to redraw)
  const lineKey = lines.map((l) => `${l.coords?.length}:${l.coords?.[0]}:${l.color}:${l.faded}`).join("|");
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    L_.current.lines.forEach((l) => l.remove());
    L_.current.lines = [];
    for (const l of lines) {
      if (!l.coords?.length) continue;
      if (!l.dashed && !l.faded) L_.current.lines.push(L.polyline(l.coords, { color: "#ffffff", weight: 9, opacity: 0.9, lineCap: "round", lineJoin: "round" }).addTo(m));
      L_.current.lines.push(
        L.polyline(l.coords, {
          color: l.faded ? "#9b9a94" : l.color || "#141414", weight: l.faded ? 5 : 6, opacity: l.faded ? 0.55 : 1,
          dashArray: l.dashed ? "1 11" : null, lineCap: "round", lineJoin: "round",
        }).addTo(m),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineKey]);

  // rider marker
  useEffect(() => {
    const m = map.current;
    if (!m || !rider?.pos) return;
    if (!L_.current.rider) L_.current.rider = L.marker(rider.pos, { icon: RIDER, zIndexOffset: 1000 }).addTo(m);
    else L_.current.rider.setLatLng(rider.pos);
    const cone = L_.current.rider.getElement()?.querySelector(".rider-dot svg");
    if (cone) cone.style.transform = `rotate(${rider.heading || 0}deg)`;
  }, [rider?.pos?.[0], rider?.pos?.[1], rider?.heading]);

  // fit to points once per key
  useEffect(() => {
    const m = map.current;
    if (!m || !fit?.key || fit.key === fitKey.current) return;
    const pts = (fit.points || []).filter(Boolean);
    if (!pts.length) return;
    fitKey.current = fit.key;
    if (pts.length === 1) m.setView(pts[0], 16, { animate: true });
    else m.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [36, fit.top ?? 100], paddingBottomRight: [36, fit.bottom ?? 300], maxZoom: 17, animate: true });
  });

  // follow the rider, keeping it in the clear area between the top card and the bottom sheet
  useEffect(() => {
    const m = map.current;
    if (!m || !follow || !rider?.pos) return;
    const z = Math.max(m.getZoom(), 16.5);
    const shift = ((follow.bottom ?? 0) - (follow.top ?? 0)) / 2; // px the clear area's centre sits above the map centre
    const p = m.project(rider.pos, z).add([0, shift]);
    const target = m.unproject(p, z);
    if (m.getZoom() !== z) m.setView(target, z, { animate: false });
    else m.panTo(target, { animate: false });
  }, [follow?.top, follow?.bottom, rider?.pos?.[0], rider?.pos?.[1]]);

  return <div ref={el} className="absolute inset-0 z-0" />;
}
