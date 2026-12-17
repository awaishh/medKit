"use client";
import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const dot = (cls) => L.divIcon({ className: "", html: `<div class="${cls}"></div>`, iconSize: [26, 26], iconAnchor: [13, 13] });

/**
 * Light street map with two points and a route line.
 * a / b: {lat,lng}; style: "dashed" | "solid"; colors for the markers and line.
 */
export default function TripMap({ a, b, via, viaClass = "pin-yellow", aClass = "pin-rider", bClass = "pin-yellow", line = "#141414", dashed = false, padTop = 80, padBottom = 260 }) {
  const el = useRef(null);
  const map = useRef(null);
  const layers = useRef([]);

  useEffect(() => {
    map.current = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([28.57, 77.235], 15);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map.current);
    const ro = new ResizeObserver(() => map.current?.invalidateSize());
    ro.observe(el.current);
    return () => { ro.disconnect(); map.current.remove(); map.current = null; };
  }, []);

  const key = `${a?.lat},${a?.lng}|${via?.lat},${via?.lng}|${b?.lat},${b?.lng}|${viaClass}|${aClass}|${bClass}|${line}|${dashed}`;
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    layers.current.forEach((l) => l.remove());
    layers.current = [];
    if (a?.lat && b?.lat) {
      const pts = [a, via, b].filter((p) => p?.lat).map((p) => [p.lat, p.lng]);
      layers.current.push(L.polyline(pts, { color: line, weight: 5, opacity: 0.95, dashArray: dashed ? "2 10" : null, lineCap: "round" }).addTo(m));
      m.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [40, padTop], paddingBottomRight: [40, padBottom], maxZoom: 16 });
    } else if (a?.lat) {
      m.setView([a.lat, a.lng], 15);
    }
    if (via?.lat) layers.current.push(L.marker([via.lat, via.lng], { icon: dot(viaClass) }).addTo(m));
    if (a?.lat) layers.current.push(L.marker([a.lat, a.lng], { icon: dot(aClass), zIndexOffset: 500 }).addTo(m));
    if (b?.lat) layers.current.push(L.marker([b.lat, b.lng], { icon: dot(bClass) }).addTo(m));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, padTop, padBottom]);

  return <div ref={el} className="absolute inset-0 z-0" />;
}
