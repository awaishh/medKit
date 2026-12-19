"use client";
import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const pin = (cls, label) =>
  L.divIcon({ className: "", html: `<div class="mk mk-${cls}"><span>${label}</span></div>`, iconSize: [36, 44], iconAnchor: [18, 42] });
const riderIcon = (emoji) => L.divIcon({ className: "", html: `<div class="mk-rider">${emoji}</div>`, iconSize: [40, 40], iconAnchor: [20, 20] });

/** Leaflet map with pickup, drop and an optional moving rider. Coordinates: {lat, lng}. */
export default function MapView({ pickup, drop, rider, route, height = "100%", pickupEmoji = "🏪", riderEmoji = "🛵" }) {
  const el = useRef(null);
  const map = useRef(null);
  const layers = useRef({});
  const bounds = useRef(null); // the trip's area, re-fitted whenever the map's box changes size

  useEffect(() => {
    map.current = L.map(el.current, { zoomControl: true, attributionControl: true }).setView([22.6, 79.0], 5); // all of India until the markers arrive
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current);
    // the box often starts at 0 px and grows: re-fit the trip instead of letting Leaflet shift the view
    const ro = new ResizeObserver(() => {
      const m = map.current;
      if (!m) return;
      m.invalidateSize({ pan: false });
      if (bounds.current && el.current.clientWidth > 0) m.fitBounds(bounds.current, { animate: false });
    });
    ro.observe(el.current);
    return () => { ro.disconnect(); map.current.remove(); map.current = null; };
  }, []);

  // pickup / drop / route: refit when the trip changes
  const tripKey = `${pickup?.lat},${pickup?.lng}|${drop?.lat},${drop?.lng}|${route?.length || 0}`;
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    for (const k of ["pickup", "drop", "route"]) { layers.current[k]?.remove(); delete layers.current[k]; }
    if (pickup?.lat) layers.current.pickup = L.marker([pickup.lat, pickup.lng], { icon: pin("pickup", pickupEmoji) }).addTo(m).bindTooltip(pickup.label || "Pickup");
    if (drop?.lat) layers.current.drop = L.marker([drop.lat, drop.lng], { icon: pin("drop", "🏠") }).addTo(m).bindTooltip(drop.label || "Drop");
    if (pickup?.lat && drop?.lat) {
      layers.current.route = route?.length > 1
        ? L.polyline(route, { color: "#ff5c39", weight: 4, opacity: 0.85 }).addTo(m)
        : L.polyline([[pickup.lat, pickup.lng], [drop.lat, drop.lng]], { color: "#111", weight: 4, dashArray: "8 8", opacity: 0.75 }).addTo(m);
      bounds.current = L.latLngBounds([[pickup.lat, pickup.lng], [drop.lat, drop.lng]]).pad(0.6);
      if (el.current.clientWidth > 0) m.fitBounds(bounds.current, { animate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripKey]);

  // rider: move smoothly on every update
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!rider?.lat) { layers.current.rider?.remove(); delete layers.current.rider; return; }
    if (!layers.current.rider) layers.current.rider = L.marker([rider.lat, rider.lng], { icon: riderIcon(riderEmoji), zIndexOffset: 1000 }).addTo(m);
    else layers.current.rider.setLatLng([rider.lat, rider.lng]);
  }, [rider?.lat, rider?.lng]);

  // isolation keeps Leaflet's layers (z-index up to 1000) inside the map, under the page's floating reply box
  return <div ref={el} style={{ height, width: "100%", position: "relative", zIndex: 0, isolation: "isolate" }} />;
}
