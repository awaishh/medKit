// medBook: the delivery partner system ("Captain" rider app).
// medKit books a delivery job here; it is OFFERED to an on-duty rider, who accepts or declines
// in the rider app; the rider then picks up and delivers. Every step is sent back to medKit (webhook).
import express from "express";
import cors from "cors";
import http from "http";
import crypto from "crypto";
import { Server } from "socket.io";
import { v4 as uuid } from "uuid";
import { config, T, put, get, scan } from "./db.js";

const app = express();
const LAN = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+):3002$/;
const corsOrigin = (origin, cb) => cb(null, !origin || origin === config.webOrigin || LAN.test(origin));
app.use(cors({ origin: corsOrigin }));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: corsOrigin } });

const OFFER_SECONDS = Number(process.env.OFFER_SECONDS || 30);
const DEMO_OTP = "1234"; // no email service in the demo: the OTP is shown on screen
const SECRET = process.env.MEDBOOK_SECRET || "medbook-dev-secret";

// ---------- helpers ----------
function distanceKm(a, b) {
  if (!a?.lat || !b?.lat) return null;
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}
const rideMins = (km) => Math.max(2, Math.min(120, Math.round(1 + (km ?? 3) * 3)));
const orderCode = (orderId) => `MED-${parseInt(orderId.replace(/\D/g, "").slice(-4) || "0", 10).toString().padStart(4, "0")}`;
const today = () => new Date().toISOString().slice(0, 10);

// payout: ₹30 + ₹10 per km of the whole trip, plus a ₹15 priority bonus for prescription medicine
function payoutFor(job) {
  const km = Math.round(((job.toPickupKm || 0) + (job.distanceKm || 0)) * 10) / 10;
  const base = Math.round(30 + 10 * km);
  const bonus = 15;
  return { km, base, bonus, total: base + bonus };
}

const sign = (p) => crypto.createHmac("sha256", SECRET).update(p).digest("base64url");
const tokenFor = (riderId) => { const p = Buffer.from(JSON.stringify({ rid: riderId, exp: Date.now() + 30 * 864e5 })).toString("base64url"); return `${p}.${sign(p)}`; };
function verify(token = "") {
  const [p, s] = String(token).split(".");
  if (!p || !s || s !== sign(p)) return null;
  try { const d = JSON.parse(Buffer.from(p, "base64url").toString()); return d.exp > Date.now() ? d : null; } catch { return null; }
}
async function auth(req, res, next) {
  const d = verify((req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
  if (!d) return res.status(401).json({ error: "Please log in" });
  req.rider = await get(T.riders, { riderId: d.rid });
  if (!req.rider) return res.status(401).json({ error: "Rider not found" });
  next();
}
const norm = (e = "") => String(e).trim().toLowerCase();
const publicRider = ({ ...r }) => r;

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

async function save(job, { notify = true } = {}) {
  job.updatedAt = new Date().toISOString();
  await put(T.jobs, job);
  io.emit("job:update", job);
  if (notify) await notifyMedKit(job);
}
const step = (job, status) => { job.status = status; job.history.push({ status, at: new Date().toISOString() }); };

// ---------- offering a job to riders ----------
const offerTimers = new Map();

async function offerNext(job) {
  clearTimeout(offerTimers.get(job.jobId));
  // only captains who are on duty get offers
  const riders = (await scan(T.riders)).filter((r) => r.online === true && r.status === "FREE" && !(job.declinedBy || []).includes(r.riderId));
  riders.sort((a, b) => a.riderId.localeCompare(b.riderId));
  const r = riders[0];
  if (!r) {
    step(job, "WAITING_RIDER");
    delete job.offeredTo;
    await save(job);
    return;
  }
  job.offeredTo = r.riderId;
  job.offerExpiresAt = Date.now() + OFFER_SECONDS * 1000;
  job.toPickupKm = 1.2; // demo: the rider starts about a kilometre from the pharmacy
  job.payout = payoutFor(job);
  job.code = job.code || orderCode(job.orderId);
  step(job, "OFFERED");
  await save(job);
  offerTimers.set(job.jobId, setTimeout(async () => {
    const fresh = await get(T.jobs, { jobId: job.jobId });
    if (fresh?.status === "OFFERED" && fresh.offeredTo === r.riderId) {
      fresh.declinedBy = [...(fresh.declinedBy || []), r.riderId];
      await offerNext(fresh);
    }
  }, OFFER_SECONDS * 1000));
}

async function retryWaiting() {
  for (const j of (await scan(T.jobs)).filter((x) => x.status === "WAITING_RIDER")) {
    j.declinedBy = [];
    await offerNext(j);
  }
}

async function accept(job, rider) {
  clearTimeout(offerTimers.get(job.jobId));
  rider.status = "BUSY";
  rider.jobId = job.jobId;
  await put(T.riders, rider);
  io.emit("rider:update", rider);
  Object.assign(job, { riderId: rider.riderId, riderName: rider.name, riderVehicle: rider.vehicle, acceptedAt: new Date().toISOString(), etaMins: 8 + rideMins(job.distanceKm) });
  delete job.offeredTo;
  step(job, "ASSIGNED");
  await save(job);
}

async function pickup(job) {
  step(job, "PICKED_UP");
  job.etaMins = rideMins(job.distanceKm) + 1;
  await save(job);
  step(job, "ON_THE_WAY");
  job.etaMins = rideMins(job.distanceKm);
  await save(job);
}

async function deliver(job) {
  step(job, "DELIVERED");
  job.deliveredAt = new Date().toISOString();
  job.tripMins = Math.max(1, Math.round((Date.parse(job.deliveredAt) - Date.parse(job.acceptedAt || job.createdAt)) / 60000));
  job.payout = payoutFor(job);
  await save(job);
  const rider = await get(T.riders, { riderId: job.riderId });
  if (rider) {
    rider.status = "FREE";
    delete rider.jobId;
    await put(T.riders, rider);
    io.emit("rider:update", rider);
  }
  retryWaiting().catch(() => {});
}

// ---------- routes ----------
app.get("/api/health", (_q, res) => res.json({ ok: true, service: "medBook" }));
app.get("/api/riders", async (_q, res) => res.json((await scan(T.riders)).sort((a, b) => a.riderId.localeCompare(b.riderId))));
app.get("/api/jobs", async (_q, res) => res.json((await scan(T.jobs)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30)));

// rider auth: email + OTP
app.post("/api/auth/signup", async (q, res) => {
  const { name, email, vehicle } = q.body || {};
  const e = norm(email);
  if (String(name || "").trim().length < 2) return res.status(400).json({ error: "Please enter your name" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return res.status(400).json({ error: "Please enter a valid email" });
  if ((await scan(T.riders)).some((r) => r.email === e)) return res.status(409).json({ error: "This email is already registered. Please log in." });
  const rider = { riderId: `rider_${uuid().slice(0, 6)}`, name: String(name).trim(), email: e, vehicle: vehicle || "Scooter", status: "FREE", online: false, createdAt: new Date().toISOString() };
  await put(T.riders, rider);
  res.json({ ok: true, demoOtp: DEMO_OTP });
});
app.post("/api/auth/request-otp", async (q, res) => {
  const e = norm(q.body?.email);
  if (!(await scan(T.riders)).some((r) => r.email === e)) return res.status(404).json({ error: "No captain account with this email. Please sign up." });
  res.json({ ok: true, demoOtp: DEMO_OTP });
});
app.post("/api/auth/verify", async (q, res) => {
  const e = norm(q.body?.email);
  const rider = (await scan(T.riders)).find((r) => r.email === e);
  if (!rider || String(q.body?.otp) !== DEMO_OTP) return res.status(401).json({ error: "Wrong code. Please try again." });
  res.json({ token: tokenFor(rider.riderId), rider: publicRider(rider) });
});

// the logged-in rider
app.get("/api/me", auth, async (q, res) => {
  const jobs = (await scan(T.jobs)).filter((j) => j.riderId === q.rider.riderId && j.status === "DELIVERED" && j.deliveredAt?.slice(0, 10) === today());
  const earnings = jobs.reduce((s, j) => s + (j.payout?.total || 0), 0);
  res.json({ rider: q.rider, today: { earnings, trips: jobs.length, onTime: jobs.length ? 100 : 100, jobs: jobs.sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt)) } });
});
app.post("/api/me/duty", auth, async (q, res) => {
  q.rider.online = !!q.body?.online;
  await put(T.riders, q.rider);
  io.emit("rider:update", q.rider);
  if (q.rider.online) retryWaiting().catch(() => {});
  res.json(q.rider);
});
// current offer or active trip for this rider
app.get("/api/me/job", auth, async (q, res) => {
  const all = await scan(T.jobs);
  const job = all.find((j) => j.riderId === q.rider.riderId && ["ASSIGNED", "PICKED_UP", "ON_THE_WAY"].includes(j.status))
    || all.find((j) => j.status === "OFFERED" && j.offeredTo === q.rider.riderId);
  res.json(job || null);
});

// medKit books a delivery
app.post("/api/jobs", async (q, res) => {
  const b = q.body || {};
  if (!b.orderId || !b.pickup || !b.drop) return res.status(400).json({ error: "orderId, pickup, drop required" });
  const job = {
    jobId: `job_${uuid().slice(0, 8)}`,
    orderId: b.orderId,
    code: orderCode(b.orderId),
    pickup: b.pickup,
    drop: b.drop,
    items: b.items || [],
    distanceKm: b.distanceKm ?? distanceKm(b.pickup, b.drop),
    callbackUrl: b.callbackUrl,
    status: "NEW",
    declinedBy: [],
    history: [{ status: "NEW", at: new Date().toISOString() }],
    createdAt: new Date().toISOString(),
  };
  res.json({ ok: true, jobId: job.jobId, status: "NEW" });
  await offerNext(job);
});

const mine = (job, rider) => job.riderId === rider.riderId || job.offeredTo === rider.riderId;

app.post("/api/jobs/:jobId/accept", auth, async (q, res) => {
  const job = await get(T.jobs, { jobId: q.params.jobId });
  if (!job || job.status !== "OFFERED" || job.offeredTo !== q.rider.riderId) return res.status(409).json({ error: "This order is no longer available" });
  await accept(job, q.rider);
  res.json(job);
});
app.post("/api/jobs/:jobId/decline", auth, async (q, res) => {
  const job = await get(T.jobs, { jobId: q.params.jobId });
  if (!job || job.offeredTo !== q.rider.riderId) return res.status(409).json({ error: "This order is no longer available" });
  job.declinedBy = [...(job.declinedBy || []), q.rider.riderId];
  await offerNext(job);
  res.json({ ok: true });
});
app.post("/api/jobs/:jobId/pickup", auth, async (q, res) => {
  const job = await get(T.jobs, { jobId: q.params.jobId });
  if (!job || !mine(job, q.rider) || job.status !== "ASSIGNED") return res.status(409).json({ error: "Order is not waiting for pickup" });
  await pickup(job);
  res.json(job);
});
app.post("/api/jobs/:jobId/deliver", auth, async (q, res) => {
  const job = await get(T.jobs, { jobId: q.params.jobId });
  if (!job || !mine(job, q.rider) || !["PICKED_UP", "ON_THE_WAY"].includes(job.status)) return res.status(409).json({ error: "Order is not out for delivery" });
  await deliver(job);
  res.json(job);
});

// generic next step (used by tests / dashboards): OFFERED → ASSIGNED → PICKED_UP → ON_THE_WAY → DELIVERED
app.post("/api/jobs/:jobId/advance", async (q, res) => {
  const job = await get(T.jobs, { jobId: q.params.jobId });
  if (!job) return res.status(404).json({ error: "job not found" });
  if (job.status === "WAITING_RIDER") {
    // nobody on duty: hand it straight to any free captain so scripted demos keep moving
    const r = (await scan(T.riders)).filter((x) => x.status === "FREE").sort((a, b) => a.riderId.localeCompare(b.riderId))[0];
    if (!r) return res.status(409).json({ error: "No free captain" });
    job.payout = payoutFor({ ...job, toPickupKm: (job.toPickupKm = 1.2) });
    await accept(job, r);
    return res.json(job);
  }
  if (job.status === "OFFERED") { const r = await get(T.riders, { riderId: job.offeredTo }); await accept(job, r); return res.json(job); }
  if (job.status === "ASSIGNED") { step(job, "PICKED_UP"); job.etaMins = rideMins(job.distanceKm) + 1; await save(job); return res.json(job); }
  if (job.status === "PICKED_UP") { step(job, "ON_THE_WAY"); job.etaMins = rideMins(job.distanceKm); await save(job); return res.json(job); }
  if (job.status === "ON_THE_WAY") { await deliver(job); return res.json(job); }
  res.status(409).json({ error: `Job is already ${job.status}` });
});

app.use((err, _q, res, _n) => {
  console.error("❌", err.message);
  res.status(500).json({ error: err.message });
});

server.listen(config.port, () => console.log(`🛵 medBook server on http://localhost:${config.port}`));
