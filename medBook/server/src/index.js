// medBook: the delivery partner system.
// medKit books a delivery job here; a free rider is assigned; the rider updates the
// status in the medBook website; medBook calls medKit back (webhook) on every step.
import express from "express";
import cors from "cors";
import http from "http";
import { Server } from "socket.io";
import { v4 as uuid } from "uuid";
import { config, T, put, get, scan } from "./db.js";

const app = express();
app.use(cors({ origin: config.webOrigin }));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: config.webOrigin } });

const NEXT = { ASSIGNED: "PICKED_UP", PICKED_UP: "ON_THE_WAY", ON_THE_WAY: "DELIVERED" };

function distanceKm(a, b) {
  if (!a?.lat || !b?.lat) return null;
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}
// City scooter: ~4 min per km in winter traffic, plus pickup time.
const rideMins = (km) => Math.min(120, Math.round(4 + (km ?? 3) * 4));

async function notifyMedKit(job) {
  if (!job.callbackUrl) return;
  try {
    await fetch(job.callbackUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: job.orderId, jobId: job.jobId, status: job.status,
        riderName: job.riderName, riderVehicle: job.riderVehicle, etaMins: job.etaMins, shopName: job.pickup?.shopName,
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (e) {
    console.error("medKit webhook failed:", e.message);
  }
}

async function saveAndBroadcast(job) {
  job.updatedAt = new Date().toISOString();
  await put(T.jobs, job);
  io.emit("job:update", job);
  await notifyMedKit(job);
}

async function assignRider(job) {
  const riders = (await scan(T.riders)).sort((a, b) => a.riderId.localeCompare(b.riderId));
  const free = riders.find((r) => r.status === "FREE");
  if (!free) return false;
  free.status = "BUSY";
  free.jobId = job.jobId;
  await put(T.riders, free);
  io.emit("rider:update", free);
  Object.assign(job, {
    status: "ASSIGNED", riderId: free.riderId, riderName: free.name, riderVehicle: free.vehicle,
    etaMins: 10 + rideMins(job.distanceKm), // reach the shop + pack + ride
  });
  job.history.push({ status: "ASSIGNED", at: new Date().toISOString() });
  return true;
}

app.get("/api/health", (_q, res) => res.json({ ok: true, service: "medBook" }));
app.get("/api/riders", async (_q, res) => res.json((await scan(T.riders)).sort((a, b) => a.riderId.localeCompare(b.riderId))));
app.get("/api/jobs", async (_q, res) =>
  res.json((await scan(T.jobs)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20)));

// medKit books a delivery
app.post("/api/jobs", async (q, res) => {
  const b = q.body || {};
  if (!b.orderId || !b.pickup || !b.drop) return res.status(400).json({ error: "orderId, pickup, drop required" });
  const job = {
    jobId: `job_${uuid().slice(0, 8)}`,
    orderId: b.orderId,
    pickup: b.pickup,
    drop: b.drop,
    items: b.items || [],
    distanceKm: b.distanceKm ?? distanceKm(b.pickup, b.drop),
    callbackUrl: b.callbackUrl,
    status: "NEW",
    history: [{ status: "NEW", at: new Date().toISOString() }],
    createdAt: new Date().toISOString(),
  };
  if (!(await assignRider(job))) {
    job.status = "WAITING_RIDER";
    job.history.push({ status: "WAITING_RIDER", at: new Date().toISOString() });
  }
  res.json({ ok: true, jobId: job.jobId, status: job.status });
  await saveAndBroadcast(job);
});

// rider taps the next step in the medBook website
app.post("/api/jobs/:jobId/advance", async (q, res) => {
  const job = await get(T.jobs, { jobId: q.params.jobId });
  if (!job) return res.status(404).json({ error: "job not found" });
  if (job.status === "WAITING_RIDER") {
    if (!(await assignRider(job))) return res.status(409).json({ error: "No rider is free yet" });
  } else {
    const next = NEXT[job.status];
    if (!next) return res.status(409).json({ error: `Job is already ${job.status}` });
    job.status = next;
    if (next === "PICKED_UP") job.etaMins = rideMins(job.distanceKm) + 2;
    if (next === "ON_THE_WAY") job.etaMins = rideMins(job.distanceKm);
    job.history.push({ status: next, at: new Date().toISOString() });
    if (next === "DELIVERED") {
      const rider = await get(T.riders, { riderId: job.riderId });
      if (rider) {
        rider.status = "FREE";
        delete rider.jobId;
        await put(T.riders, rider);
        io.emit("rider:update", rider);
      }
    }
  }
  await saveAndBroadcast(job);
  res.json(job);
});

app.use((err, _q, res, _n) => {
  console.error("❌", err.message);
  res.status(500).json({ error: err.message });
});

server.listen(config.port, () => console.log(`🛵 medBook server on http://localhost:${config.port}`));
