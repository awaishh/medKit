// medBook: the delivery partner system ("Captain" rider app).
// medKit books a delivery job here; it is OFFERED to an on-duty rider, who accepts or declines
// in the rider app; the rider then picks up and delivers. Every step is sent back to medKit (webhook).
import express from "express";
import cors from "cors";
import http from "http";
import crypto from "crypto";
import { Server } from "socket.io";
import { v4 as uuid } from "uuid";
import { config, T, put, get, scan, setFields } from "./db.js";

const app = express();
const LAN = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+):3002$/;
const corsOrigin = (origin, cb) => cb(null, !origin || origin === config.webOrigin || LAN.test(origin));
app.disable("x-powered-by");
app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: "100kb" }));
app.use((_q, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" });
  next();
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: corsOrigin } });

const OFFER_SECONDS = Number(process.env.OFFER_SECONDS || 30);
const SECRET = process.env.MEDBOOK_SECRET || crypto.createHash("sha256").update(`medbook:${config.partnerKey}`).digest("hex");
const SESSION_DAYS = 7;
const safeEqual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
/** medKit (and test scripts) only: server-to-server calls carry the shared partner key. */
function partner(req, res, next) {
  if (!safeEqual(req.headers["x-partner-key"] || "", config.partnerKey)) return res.status(401).json({ error: "Partner key required" });
  next();
}

// where the captain really is: the phone's location (or where their last delivery ended). No made-up spot.
const riderSpot = (r) => (r?.lat && r.locatedAt ? { lat: r.lat, lng: r.lng } : null);
// where the ride to the pharmacy starts: the captain's location; if that is unknown (location off)
// or in another city, about a kilometre from the pharmacy so the demo ride still makes sense
function startFor(r, pickup) {
  const spot = riderSpot(r);
  return !spot || distanceKm(spot, pickup) > 15 ? { lat: pickup.lat + 0.0078, lng: pickup.lng - 0.0062 } : spot;
}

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
// Signed token {rid, sid, exp}; the session id must also be live on the rider, so "Log out" really ends it.
const tokenFor = (riderId, sid, exp) => { const p = Buffer.from(JSON.stringify({ rid: riderId, sid, exp })).toString("base64url"); return `${p}.${sign(p)}`; };
function verify(token = "") {
  const [p, s] = String(token).split(".");
  if (!p || !s || !safeEqual(s, sign(p))) return null;
  try { const d = JSON.parse(Buffer.from(p, "base64url").toString()); return d.exp > Date.now() ? d : null; } catch { return null; }
}
async function sessionRider(token) {
  const d = verify(token);
  if (!d) return null;
  const rider = await get(T.riders, { riderId: d.rid });
  return rider?.sessions?.[d.sid] > Date.now() ? { rider, sid: d.sid } : null;
}
async function newSession(rider) {
  const sid = crypto.randomBytes(12).toString("base64url");
  const exp = Date.now() + SESSION_DAYS * 864e5;
  rider.sessions = { ...Object.fromEntries(Object.entries(rider.sessions || {}).filter(([, e]) => e > Date.now())), [sid]: exp };
  if (rider.createdAt && !(await get(T.riders, { riderId: rider.riderId }))) await put(T.riders, rider); // brand-new sign-up
  else await setFields(T.riders, { riderId: rider.riderId }, { sessions: rider.sessions });
  return tokenFor(rider.riderId, sid, exp);
}
async function auth(req, res, next) {
  const s = await sessionRider((req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
  if (!s) return res.status(401).json({ error: "Please log in" });
  req.rider = s.rider;
  req.sid = s.sid;
  next();
}
// lock an email for 5 minutes after 5 wrong passwords
const failures = new Map();
const norm = (e = "") => String(e).trim().toLowerCase();
const publicRider = (r) => { if (!r) return r; const { passwordHash, sessions, ...rest } = r; return rest; }; // never send password hashes
// what a rider may see of a job: never the customer's delivery PIN or medKit's webhook address
const riderJob = (j) => { if (!j) return j; const { pin, callbackUrl, declinedBy, pinTries, ...rest } = j; return rest; };

// live updates go only to the rider concerned (rooms need a valid session)
io.on("connection", (sock) => sock.on("join", async ({ token } = {}) => {
  const s = await sessionRider(token).catch(() => null);
  if (s) sock.join(`rider:${s.rider.riderId}`);
}));
const toRider = (riderId, event, data) => riderId && io.to(`rider:${riderId}`).emit(event, data);

// passwords: scrypt with a random salt
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(String(pw), salt, 64).toString("hex")}`;
}
function checkPassword(pw, stored = "") {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const a = crypto.scryptSync(String(pw), salt, 64), b = Buffer.from(hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function notifyMedKit(job) {
  if (!job.callbackUrl) return;
  try {
    await fetch(job.callbackUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Partner-Key": config.partnerKey },
      body: JSON.stringify({
        orderId: job.orderId, jobId: job.jobId, status: job.status,
        riderName: job.riderName, riderVehicle: job.riderVehicle, etaMins: job.etaMins, shopName: job.pickup?.shopName,
        pin: job.pin,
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
  // the rider it was offered to, the rider doing it, and the rider who just lost the offer
  const view = riderJob(job);
  for (const rid of new Set([job.offeredTo, job.riderId, job.lastOfferedTo].filter(Boolean))) toRider(rid, "job:update", view);
  if (notify) await notifyMedKit(job);
}
const step = (job, status) => { job.status = status; job.history.push({ status, at: new Date().toISOString() }); };

// ---------- offering a job to riders ----------
const offerTimers = new Map();

async function offerNext(job) {
  clearTimeout(offerTimers.get(job.jobId));
  job.lastOfferedTo = job.offeredTo; // so that rider's app hears the offer is gone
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
  job.offeredAt = Date.now();
  job.offerExpiresAt = job.offeredAt + OFFER_SECONDS * 1000;
  job.riderStart = startFor(r, job.pickup);
  job.toPickupKm = Math.max(0.3, distanceKm(job.riderStart, job.pickup) || 1.2);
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
  await setFields(T.riders, { riderId: rider.riderId }, { status: "BUSY", jobId: job.jobId });
  toRider(rider.riderId, "rider:update", publicRider(rider));
  Object.assign(job, {
    riderId: rider.riderId, riderName: rider.name, riderVehicle: rider.vehicle, acceptedAt: new Date().toISOString(),
    etaMins: rideMins(job.toPickupKm) + 3 + rideMins(job.distanceKm),
    promisedMins: rideMins(job.toPickupKm) + 3 + rideMins(job.distanceKm) + 10,
    pin: job.pin || String(crypto.randomInt(1000, 10000)), // customer reads this out at the door
    riderStart: job.riderStart || startFor(rider, job.pickup),
  });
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
    rider.lat = job.drop.lat;
    rider.lng = job.drop.lng;
    rider.locatedAt = new Date().toISOString(); // the captain is at the customer's door now
    await setFields(T.riders, { riderId: rider.riderId }, { status: "FREE", lat: rider.lat, lng: rider.lng, locatedAt: rider.locatedAt }, ["jobId"]);
    toRider(rider.riderId, "rider:update", publicRider(rider));
  }
  retryWaiting().catch(() => {});
}

// ---------- routes ----------
app.get("/api/health", (_q, res) => res.json({ ok: true, service: "medBook" }));
app.get("/api/riders", partner, async (_q, res) => res.json((await scan(T.riders)).map(publicRider).sort((a, b) => a.riderId.localeCompare(b.riderId))));
app.get("/api/jobs", partner, async (_q, res) => res.json((await scan(T.jobs)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30)));

// rider auth: email + password
app.post("/api/auth/signup", async (q, res) => {
  const { name, email, password, vehicle } = q.body || {};
  const e = norm(email);
  if (String(name || "").trim().length < 2) return res.status(400).json({ error: "Please enter your name" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return res.status(400).json({ error: "Please enter a valid email" });
  if (String(password || "").length < 6) return res.status(400).json({ error: "Password must be at least 6 characters" });
  if ((await scan(T.riders)).some((r) => r.email === e)) return res.status(409).json({ error: "This email is already registered. Please log in." });
  const rider = {
    riderId: `rider_${uuid().slice(0, 6)}`, name: String(name).trim(), email: e, passwordHash: hashPassword(password),
    vehicle: vehicle ? `Scooter · ${String(vehicle).toUpperCase()}` : "Scooter", status: "FREE", online: false, createdAt: new Date().toISOString(),
  };
  const token = await newSession(rider);
  res.json({ token, rider: publicRider(rider) });
});
app.post("/api/auth/login", async (q, res) => {
  const e = norm(q.body?.email);
  const f = failures.get(e);
  if (f?.until > Date.now()) return res.status(429).json({ error: `Too many wrong attempts. Try again in ${Math.ceil((f.until - Date.now()) / 60000)} min.` });
  const rider = (await scan(T.riders)).find((r) => r.email === e);
  if (!rider || !checkPassword(q.body?.password, rider.passwordHash)) {
    const n = (f?.count || 0) + 1;
    failures.set(e, n >= 5 ? { count: 0, until: Date.now() + 5 * 60 * 1000 } : { count: n });
    return res.status(401).json({ error: n >= 5 ? "Too many wrong attempts. This account is locked for 5 minutes." : "Wrong email or password" });
  }
  failures.delete(e);
  const token = await newSession(rider);
  res.json({ token, rider: publicRider(rider) });
});
app.post("/api/auth/logout", auth, async (q, res) => {
  delete q.rider.sessions[q.sid];
  // logging out of the last open session also ends the shift (unless a delivery is in progress)
  const stillSignedIn = Object.values(q.rider.sessions).some((e) => e > Date.now());
  await setFields(T.riders, { riderId: q.rider.riderId }, { sessions: q.rider.sessions, ...(q.rider.status === "FREE" && !stillSignedIn ? { online: false } : {}) });
  res.json({ ok: true });
});

// the logged-in rider
app.get("/api/me", auth, async (q, res) => {
  const done = (await scan(T.jobs))
    .filter((j) => j.riderId === q.rider.riderId && j.status === "DELIVERED")
    .sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt));
  const jobs = done.filter((j) => j.deliveredAt?.slice(0, 10) === today());
  const earnings = jobs.reduce((s, j) => s + (j.payout?.total || 0), 0);
  const onTime = jobs.length ? Math.round((100 * jobs.filter((j) => (j.tripMins || 0) <= (j.promisedMins || 60)).length) / jobs.length) : 100;
  res.json({
    rider: publicRider({ ...q.rider, ...riderSpot(q.rider) }),
    today: { earnings, trips: jobs.length, onTime, jobs: jobs.map(riderJob) },
    history: done.slice(0, 50).map(riderJob),
    lifetime: { trips: done.length, earnings: done.reduce((s, j) => s + (j.payout?.total || 0), 0) },
  });
});
app.post("/api/me/duty", auth, async (q, res) => {
  q.rider.online = !!q.body?.online;
  await setFields(T.riders, { riderId: q.rider.riderId }, { online: q.rider.online });
  toRider(q.rider.riderId, "rider:update", publicRider(q.rider));
  if (q.rider.online) retryWaiting().catch(() => {});
  res.json(publicRider(q.rider));
});
// the rider app reports the phone's current location while idle
app.post("/api/me/location", auth, async (q, res) => {
  const lat = Number(q.body?.lat), lng = Number(q.body?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return res.status(400).json({ error: "lat, lng required" });
  // idle position only: during a trip the ride itself moves the captain
  if (await setFields(T.riders, { riderId: q.rider.riderId }, { lat, lng, locatedAt: new Date().toISOString() }, [], { status: "FREE" })) {
    Object.assign(q.rider, { lat, lng });
  }
  res.json(publicRider({ ...q.rider, ...riderSpot(q.rider) }));
});
// current offer or active trip for this rider
app.get("/api/me/job", auth, async (q, res) => {
  const all = await scan(T.jobs);
  const job = all.find((j) => j.riderId === q.rider.riderId && ["ASSIGNED", "PICKED_UP", "ON_THE_WAY"].includes(j.status))
    || all.find((j) => j.status === "OFFERED" && j.offeredTo === q.rider.riderId);
  res.json(riderJob(job) || null);
});

// medKit books a delivery
app.post("/api/jobs", partner, async (q, res) => {
  const b = q.body || {};
  if (!b.orderId || !b.pickup || !b.drop) return res.status(400).json({ error: "orderId, pickup, drop required" });
  if ([b.pickup, b.drop].some((p) => !Number.isFinite(Number(p.lat)) || !Number.isFinite(Number(p.lng)))) {
    return res.status(400).json({ error: "pickup and drop need lat and lng" });
  }
  // medKit retries when a reply is lost: one order never gets two jobs
  const existing = (await scan(T.jobs)).find((j) => j.orderId === b.orderId && j.status !== "DELIVERED");
  if (existing) return res.json({ ok: true, jobId: existing.jobId, status: existing.status });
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
  res.json(riderJob(job));
});

// live position from the rider app; forwarded to medKit so the patient sees the scooter move
const lastForward = new Map();
app.post("/api/jobs/:jobId/location", auth, async (q, res) => {
  const { lat, lng, heading, remainingKm, etaMins, leg } = q.body || {};
  if (typeof lat !== "number" || typeof lng !== "number") return res.status(400).json({ error: "lat, lng required" });
  const job = await get(T.jobs, { jobId: q.params.jobId });
  if (!job || job.riderId !== q.rider.riderId || !["ASSIGNED", "PICKED_UP", "ON_THE_WAY"].includes(job.status)) return res.status(409).json({ error: "Not your active job" });
  await setFields(T.riders, { riderId: q.rider.riderId }, { lat, lng, locatedAt: new Date().toISOString() });
  const live = { jobId: job.jobId, orderId: job.orderId, lat, lng, heading, remainingKm, etaMins, leg, at: Date.now() };
  toRider(q.rider.riderId, "job:location", live);
  res.json({ ok: true });
  // tell medKit, at most once a second
  if (job.callbackUrl && Date.now() - (lastForward.get(job.jobId) || 0) > 1000) {
    lastForward.set(job.jobId, Date.now());
    fetch(job.callbackUrl.replace(/\/delivery$/, "/rider-location"), {
      method: "POST", headers: { "Content-Type": "application/json", "X-Partner-Key": config.partnerKey }, body: JSON.stringify(live), signal: AbortSignal.timeout(4000),
    }).catch(() => {});
  }
});

// road route between two points (OpenStreetMap data via the public OSRM server), cached
const routeCache = new Map();
app.get("/api/route", auth, async (q, res) => {
  const parse = (v) => String(v || "").split(",").map(Number);
  const [aLat, aLng] = parse(q.query.from), [bLat, bLng] = parse(q.query.to);
  if ([aLat, aLng, bLat, bLng].some((n) => !Number.isFinite(n))) return res.status(400).json({ error: "from=lat,lng&to=lat,lng" });
  const key = [aLat, aLng, bLat, bLng].map((n) => n.toFixed(5)).join(",");
  if (routeCache.has(key)) return res.json(routeCache.get(key));
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${aLng},${aLat};${bLng},${bLat}?overview=full&geometries=geojson&steps=true`;
    const r = await fetch(url, { headers: { "User-Agent": "medbook-demo" }, signal: AbortSignal.timeout(8000) });
    const d = await r.json();
    const route = d.routes?.[0];
    if (!route) throw new Error(d.code || "no route");
    const out = {
      source: "osrm",
      coords: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      distanceKm: Math.round(route.distance / 100) / 10,
      steps: route.legs[0].steps.map((st) => ({
        type: st.maneuver.type, modifier: st.maneuver.modifier || "", name: st.name || "", exit: st.maneuver.exit,
        at: [st.maneuver.location[1], st.maneuver.location[0]], distance: st.distance,
      })),
    };
    routeCache.set(key, out);
    res.json(out);
  } catch (e) {
    // offline fallback: a straight line
    res.json({ source: "straight", coords: [[aLat, aLng], [bLat, bLng]], distanceKm: distanceKm({ lat: aLat, lng: aLng }, { lat: bLat, lng: bLng }), steps: [] });
  }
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
  res.json(riderJob(job));
});
app.post("/api/jobs/:jobId/deliver", auth, async (q, res) => {
  const job = await get(T.jobs, { jobId: q.params.jobId });
  if (!job || !mine(job, q.rider) || !["PICKED_UP", "ON_THE_WAY"].includes(job.status)) return res.status(409).json({ error: "Order is not out for delivery" });
  if ((job.pinTries || 0) >= 5) return res.status(429).json({ error: "Too many wrong PINs. Please call the customer or support." });
  if (job.pin && String(q.body?.pin || "") !== job.pin) {
    job.pinTries = (job.pinTries || 0) + 1;
    await put(T.jobs, job);
    return res.status(400).json({ error: `Wrong PIN. Ask the customer for the 4-digit delivery PIN (${5 - job.pinTries} tries left).` });
  }
  await deliver(job);
  res.json(riderJob(job));
});

// generic next step (used by tests / dashboards): OFFERED → ASSIGNED → PICKED_UP → ON_THE_WAY → DELIVERED
app.post("/api/jobs/:jobId/advance", partner, async (q, res) => {
  const job = await get(T.jobs, { jobId: q.params.jobId });
  if (!job) return res.status(404).json({ error: "job not found" });
  if (job.status === "WAITING_RIDER") {
    // nobody on duty: hand it straight to any free captain so scripted demos keep moving
    const r = (await scan(T.riders)).filter((x) => x.status === "FREE").sort((a, b) => a.riderId.localeCompare(b.riderId))[0];
    if (!r) return res.status(409).json({ error: "No free captain" });
    job.riderStart = startFor(r, job.pickup);
    job.toPickupKm = Math.max(0.3, distanceKm(job.riderStart, job.pickup) || 1.2);
    job.payout = payoutFor(job);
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
