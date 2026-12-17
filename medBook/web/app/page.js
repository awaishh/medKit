"use client";
import { useEffect, useState } from "react";
import { api, getSocket } from "@/lib/api";

const STEPS = ["ASSIGNED", "PICKED_UP", "ON_THE_WAY", "DELIVERED"];
const STEP_LABEL = { NEW: "New", WAITING_RIDER: "Waiting for rider", ASSIGNED: "Rider assigned", PICKED_UP: "Picked up", ON_THE_WAY: "On the way", DELIVERED: "Delivered" };
const NEXT_BUTTON = {
  WAITING_RIDER: "🙋 Assign free rider",
  ASSIGNED: "📦 Picked up from shop",
  PICKED_UP: "🛵 Start ride: on the way",
  ON_THE_WAY: "✅ Delivered to customer",
};

const time = (iso) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "");

export default function Dispatch() {
  const [jobs, setJobs] = useState([]);
  const [riders, setRiders] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [online, setOnline] = useState(false);

  useEffect(() => {
    api("/api/jobs").then(setJobs).catch((e) => setError(e.message));
    api("/api/riders").then(setRiders).catch(() => {});
    const s = getSocket();
    const onJob = (j) => setJobs((list) => [j, ...list.filter((x) => x.jobId !== j.jobId)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    const onRider = (r) => setRiders((list) => list.map((x) => (x.riderId === r.riderId ? r : x)));
    const onConn = () => setOnline(true);
    const onDisc = () => setOnline(false);
    setOnline(s.connected);
    s.on("job:update", onJob);
    s.on("rider:update", onRider);
    s.on("connect", onConn);
    s.on("disconnect", onDisc);
    return () => {
      s.off("job:update", onJob);
      s.off("rider:update", onRider);
      s.off("connect", onConn);
      s.off("disconnect", onDisc);
    };
  }, []);

  async function advance(job) {
    setBusy(job.jobId);
    setError("");
    try {
      const j = await api(`/api/jobs/${job.jobId}/advance`, { method: "POST", body: "{}" });
      setJobs((list) => list.map((x) => (x.jobId === j.jobId ? j : x)));
    } catch (e) {
      setError(e.message);
    }
    setBusy("");
  }

  const active = jobs.filter((j) => j.status !== "DELIVERED");
  const done = jobs.filter((j) => j.status === "DELIVERED");

  return (
    <div className="layout">
      <aside>
        <h2>Riders <span className={`dot ${online ? "on" : ""}`} /></h2>
        {riders.map((r) => (
          <div key={r.riderId} className={`rider ${r.status}`}>
            <div className="rider-name">{r.name}</div>
            <div className="muted">{r.vehicle}</div>
            <div className="pill">{r.status === "FREE" ? "🟢 Free" : "🟠 On a delivery"}</div>
          </div>
        ))}
      </aside>

      <section>
        <h1>Delivery jobs</h1>
        <p className="sub">Jobs arrive from medKit when a pharmacy confirms an order. Each step is sent back to the patient instantly.</p>
        {error && <div className="error">⚠️ {error}</div>}
        {active.length === 0 && <div className="empty">No active deliveries. Waiting for medKit…</div>}

        {active.map((j) => {
          const stepIdx = STEPS.indexOf(j.status);
          return (
            <div key={j.jobId} className="job">
              <div className="job-top">
                <b>{j.jobId}</b>
                <span className="muted">order {j.orderId} · {time(j.createdAt)}</span>
              </div>
              <div className="route">
                <div><span className="tag">PICKUP</span> 🏪 <b>{j.pickup?.shopName}</b><div className="muted">{j.pickup?.address}</div></div>
                <div className="arrow">→</div>
                <div><span className="tag">DROP</span> 👵 <b>{j.drop?.name}</b><div className="muted">{j.drop?.address}</div></div>
              </div>
              <div className="trip">
                {j.distanceKm != null && <span>📏 {j.distanceKm} km</span>}
                {j.pickup?.lat && j.drop?.lat && (
                  <a target="_blank" rel="noreferrer"
                     href={`https://www.google.com/maps/dir/?api=1&origin=${j.pickup.lat},${j.pickup.lng}&destination=${j.drop.lat},${j.drop.lng}&travelmode=two-wheeler`}>
                    🗺️ Open route in Maps
                  </a>
                )}
              </div>
              <div className="items">
                {j.items.map((it) => (
                  <span key={it.medicineId} className="pkg">
                    {it.imageUrl ? <img src={it.imageUrl} alt={it.name} /> : "💊"} {it.name} {it.strength ?? ""} × {it.quantity}
                  </span>
                ))}
              </div>
              {j.riderName && <div className="who">Rider: <b>{j.riderName}</b> {j.etaMins ? `· ETA ~${j.etaMins} min` : ""}</div>}
              <ol className="progress">
                {STEPS.map((s, i) => <li key={s} className={i <= stepIdx ? "done" : ""}>{STEP_LABEL[s]}</li>)}
              </ol>
              {NEXT_BUTTON[j.status] && (
                <button className="next" disabled={busy === j.jobId} onClick={() => advance(j)}>{NEXT_BUTTON[j.status]}</button>
              )}
            </div>
          );
        })}

        {done.length > 0 && (
          <>
            <h2>Delivered today</h2>
            {done.map((j) => (
              <div key={j.jobId} className="job done-job">
                ✅ {j.items.map((it) => `${it.name} ${it.strength ?? ""}`).join(", ")} → {j.drop?.name} by {j.riderName} at {time(j.updatedAt)}
              </div>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
