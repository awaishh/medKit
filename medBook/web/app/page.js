"use client";
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { api, getSocket } from "@/lib/api";
import { riderPosition } from "@/lib/rider";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false, loading: () => <div className="maploading">Loading map…</div> });

const STATUS = {
  WAITING_RIDER: { chip: "Finding rider", action: "Assign a free rider" },
  ASSIGNED: { chip: "Going to pickup", action: "Picked up the order" },
  PICKED_UP: { chip: "At pickup", action: "Start ride" },
  ON_THE_WAY: { chip: "On the way", action: "Complete delivery" },
  DELIVERED: { chip: "Delivered" },
};
const fare = (km) => Math.round(25 + (km || 2) * 8);
const time = (iso) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "");

export default function RiderApp() {
  const [jobs, setJobs] = useState([]);
  const [riders, setRiders] = useState([]);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [online, setOnline] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    api("/api/jobs").then(setJobs).catch((e) => setError(e.message));
    api("/api/riders").then(setRiders).catch(() => {});
    const s = getSocket();
    const onJob = (j) => {
      setJobs((l) => [j, ...l.filter((x) => x.jobId !== j.jobId)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      if (j.status !== "DELIVERED") setSelected((cur) => cur || j.jobId);
    };
    const onRider = (r) => setRiders((l) => l.map((x) => (x.riderId === r.riderId ? r : x)));
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    setOnline(s.connected);
    s.on("job:update", onJob);
    s.on("rider:update", onRider);
    s.on("connect", on);
    s.on("disconnect", off);
    return () => {
      s.off("job:update", onJob);
      s.off("rider:update", onRider);
      s.off("connect", on);
      s.off("disconnect", off);
    };
  }, []);

  const active = jobs.filter((j) => j.status !== "DELIVERED");
  const done = jobs.filter((j) => j.status === "DELIVERED");
  const job = jobs.find((j) => j.jobId === selected) || active[0] || null;
  const rider = useMemo(() => (job ? riderPosition(job, now) : null), [job, now]);
  const earnings = done.reduce((s, j) => s + fare(j.distanceKm), 0);

  async function advance() {
    if (!job) return;
    setBusy(true);
    setError("");
    try {
      const j = await api(`/api/jobs/${job.jobId}/advance`, { method: "POST", body: "{}" });
      setJobs((l) => l.map((x) => (x.jobId === j.jobId ? j : x)));
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  const st = job ? STATUS[job.status] || {} : {};

  return (
    <div className="app">
      <header className="rbar">
        <div className="rlogo"><img src="/logo.svg" alt="" /><span className="word">med<b>Book</b></span><span className="tag">Rider</span></div>
        <div className="rstats">
          <div><small>Today's earnings</small><b>₹{earnings}</b></div>
          <div><small>Trips</small><b>{done.length}</b></div>
        </div>
        <span className={`ronline ${online ? "on" : ""}`}>{online ? "● ON DUTY" : "○ OFFLINE"}</span>
      </header>

      <div className="rmain">
        <section className="rmap">
          <MapView
            pickup={job ? { ...job.pickup, label: `Pickup · ${job.pickup?.shopName}` } : null}
            drop={job ? { ...job.drop, label: `Drop · ${job.drop?.name}` } : null}
            rider={job && job.status !== "DELIVERED" ? rider : null}
          />
          {job && job.status !== "DELIVERED" && (
            <div className="rfloat">
              <span className="chip">{st.chip}</span>
              {job.etaMins ? <b>{job.etaMins} min</b> : null}
              {job.distanceKm != null && <span>· {job.distanceKm} km</span>}
            </div>
          )}
        </section>

        <aside className="rpanel">
          {error && <div className="rerr">{error}</div>}

          {!job && (
            <div className="rwait">
              <div className="pulse" />
              <h2>Looking for deliveries…</h2>
              <p>Stay online. New medicine deliveries from medKit appear here.</p>
            </div>
          )}

          {job && (
            <div className="trip">
              <div className="triphead">
                <div>
                  <div className="tripkind">{job.status === "DELIVERED" ? "Trip completed" : "Medicine delivery"}</div>
                  <div className="tripid">#{job.jobId.replace("job_", "").toUpperCase()} · {time(job.createdAt)}</div>
                </div>
                <div className="tripfare">₹{fare(job.distanceKm)}<small>you earn</small></div>
              </div>

              <div className="stops">
                <div className="stop">
                  <span className="dot green" />
                  <div><small>PICKUP</small><b>{job.pickup?.shopName}</b><div>{job.pickup?.address}</div></div>
                </div>
                <div className="stopline" />
                <div className="stop">
                  <span className="dot red" />
                  <div><small>DROP</small><b>{job.drop?.name}</b><div>{job.drop?.address}</div></div>
                </div>
              </div>

              <div className="pkgs">
                {job.items.map((it) => (
                  <div key={it.medicineId} className="pkg">
                    {it.imageUrl ? <img src={it.imageUrl} alt="" /> : <span>💊</span>}
                    <div><b>{it.name} {it.strength ?? ""}</b><small>qty {it.quantity}</small></div>
                  </div>
                ))}
              </div>

              {job.riderName && (
                <div className="riderline">
                  <div className="avatar">{job.riderName[0]}</div>
                  <div><b>{job.riderName}</b><small>{job.riderVehicle}</small></div>
                  {job.pickup?.lat && job.drop?.lat && (
                    <a target="_blank" rel="noreferrer"
                       href={`https://www.google.com/maps/dir/?api=1&origin=${job.pickup.lat},${job.pickup.lng}&destination=${job.drop.lat},${job.drop.lng}&travelmode=two-wheeler`}>
                      Navigate
                    </a>
                  )}
                </div>
              )}

              {st.action && (
                <button className="rbtn" disabled={busy} onClick={advance}>{busy ? "Updating…" : st.action}</button>
              )}
              {job.status === "DELIVERED" && <div className="rdone">✓ Delivered at {time(job.updatedAt)}</div>}
            </div>
          )}

          {active.length > 1 && (
            <div className="queue">
              <h3>Other active trips</h3>
              {active.filter((j) => j.jobId !== job?.jobId).map((j) => (
                <button key={j.jobId} className="qitem" onClick={() => setSelected(j.jobId)}>
                  <b>{j.pickup?.shopName} → {j.drop?.name}</b>
                  <span>{STATUS[j.status]?.chip}</span>
                </button>
              ))}
            </div>
          )}

          <div className="fleet">
            <h3>Riders</h3>
            {riders.map((r) => (
              <div key={r.riderId} className="fleetrow">
                <div className="avatar small">{r.name[0]}</div>
                <div className="grow"><b>{r.name}</b><small>{r.vehicle}</small></div>
                <span className={`fstate ${r.status}`}>{r.status === "FREE" ? "Available" : "On trip"}</span>
              </div>
            ))}
          </div>

          {done.length > 0 && (
            <div className="history">
              <h3>Completed today</h3>
              {done.slice(0, 5).map((j) => (
                <button key={j.jobId} className="hrow" onClick={() => setSelected(j.jobId)}>
                  <span>{j.pickup?.shopName} → {j.drop?.name}</span>
                  <b>₹{fare(j.distanceKm)}</b>
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
