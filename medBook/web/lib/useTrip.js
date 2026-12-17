"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { cumulative, pointAt, stepDistances, instruction, etaMins } from "@/lib/geo";

const ll = (p) => (p?.lat != null ? [p.lat, p.lng] : null);

/** Fetch a road route between two {lat,lng} points (falls back to a straight line on the server). */
export function useRoute(from, to) {
  const [route, setRoute] = useState(null);
  const key = from && to ? `${from.lat},${from.lng};${to.lat},${to.lng}` : "";
  useEffect(() => {
    if (!key) { setRoute(null); return; }
    let live = true;
    api(`/api/route?from=${from.lat},${from.lng}&to=${to.lat},${to.lng}`)
      .then((r) => live && setRoute(r))
      .catch(() => live && setRoute({ coords: [ll(from), ll(to)], steps: [], distanceKm: null }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return route;
}

/**
 * Simulated GPS: the captain rides along the road route.
 * leg "pickup": captain's start → pharmacy; leg "drop": pharmacy → customer.
 * Position is saved per job+leg so a page reload carries on where it was.
 */
export function useTrip(job, leg) {
  const from = leg === "pickup" ? job?.riderStart : leg === "drop" ? job?.pickup : null;
  const to = leg === "pickup" ? job?.pickup : leg === "drop" ? job?.drop : null;
  const route = useRoute(from, to);
  const storeKey = job && leg ? `medbook_trip_${job.jobId}_${leg}` : "";

  const geo = useMemo(() => {
    if (!route?.coords?.length) return null;
    const cum = cumulative(route.coords);
    return { coords: route.coords, cum, total: cum[cum.length - 1], stepAt: stepDistances(route.coords, cum, route.steps || []), steps: route.steps || [] };
  }, [route]);

  const [dist, setDist] = useState(0);
  const distRef = useRef(0);
  const [paused, setPaused] = useState(false);

  // restore progress
  useEffect(() => {
    const saved = storeKey ? Number(sessionStorage.getItem(storeKey) || 0) : 0;
    distRef.current = saved;
    setDist(saved);
  }, [storeKey]);

  // ride: a demo ride takes about 30 seconds whatever the distance
  useEffect(() => {
    if (!geo || paused) return;
    const speed = Math.min(140, Math.max(35, geo.total / 30)); // metres per second (sped up)
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const next = Math.min(geo.total, distRef.current + (speed * (now - last)) / 1000);
      last = now;
      if (next !== distRef.current) {
        distRef.current = next;
        setDist(next);
        sessionStorage.setItem(storeKey, String(Math.round(next)));
      }
    }, 100);
    return () => clearInterval(id);
  }, [geo, paused, storeKey]);

  const state = useMemo(() => {
    if (!geo || !job || !leg) return null;
    const p = pointAt(geo.coords, geo.cum, dist);
    const remaining = Math.max(0, geo.total - dist);
    // next maneuver ahead of us (skip the "depart" step)
    let k = geo.steps.findIndex((s, i) => i > 0 && geo.stepAt[i] > dist + 5);
    if (k === -1) k = geo.steps.length - 1;
    const step = geo.steps[k];
    const toStep = step ? Math.max(0, geo.stepAt[k] - dist) : remaining;
    return {
      coords: geo.coords,
      pos: p.pos,
      heading: p.heading,
      ahead: [p.pos, ...geo.coords.slice(p.index)],
      behind: [...geo.coords.slice(0, p.index), p.pos],
      remaining,
      eta: etaMins(remaining),
      next: instruction(step, leg === "pickup" ? job.pickup.shopName : job.drop.name),
      toStep,
      arrived: remaining < 25,
      progress: geo.total ? dist / geo.total : 1,
      straight: route?.source === "straight",
    };
  }, [geo, dist, job, leg, route?.source]);

  // send the position to the server every 1.5 s (forwarded to medKit)
  const stRef = useRef(state);
  stRef.current = state;
  useEffect(() => {
    if (!job || !leg) return;
    const send = () => {
      const s = stRef.current;
      if (!s) return;
      api(`/api/jobs/${job.jobId}/location`, {
        method: "POST",
        body: JSON.stringify({ lat: s.pos[0], lng: s.pos[1], heading: Math.round(s.heading), remainingKm: Math.round(s.remaining / 100) / 10, etaMins: s.eta, leg }),
      }).catch(() => {});
    };
    send();
    const id = setInterval(send, 1500);
    return () => clearInterval(id);
  }, [job?.jobId, leg]); // eslint-disable-line react-hooks/exhaustive-deps

  const skip = () => { if (geo) { distRef.current = geo.total; setDist(geo.total); sessionStorage.setItem(storeKey, String(Math.round(geo.total))); } };
  return { ...state, ready: !!state, paused, setPaused, skip };
}
