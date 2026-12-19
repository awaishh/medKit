// medShop: the pharmacy partner system. Each pharmacy owner signs in to their own portal.
// medKit (server-to-server, with the shared partner key) sends order requests here; the owner ticks
// "available" or "not available" in the portal; medShop calls medKit back (webhook) with the answer.
import express from "express";
import cors from "cors";
import http from "http";
import crypto from "crypto";
import { Server } from "socket.io";
import { config, T, put, get, scan } from "./db.js";
import { CATALOG, matchCatalog } from "./catalog.js";
import { needsEnglish, transliterateText } from "./english.js";

const app = express();
app.disable("x-powered-by");
app.use(cors({ origin: config.webOrigin }));
app.use(express.json({ limit: "100kb" }));
app.use((_q, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" });
  next();
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: config.webOrigin } });

// ---------- secrets ----------
const SECRET = process.env.MEDSHOP_SECRET || crypto.createHash("sha256").update(`medshop:${config.partnerKey}`).digest("hex");
const SESSION_HOURS = 12;
const safeEqual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/** medKit only: server-to-server calls carry the shared partner key. */
function partner(req, res, next) {
  if (!safeEqual(req.headers["x-partner-key"] || "", config.partnerKey)) return res.status(401).json({ error: "Partner key required" });
  next();
}

// ---------- owner sessions ----------
// Signed token {shop, sid, exp}. The session id must also be live on the shop record,
// so "Sign Out" really ends the session (and expired sessions are pruned).
const sign = (p) => crypto.createHmac("sha256", SECRET).update(p).digest("base64url");
function tokenFor(shopId, sid, exp) {
  const p = Buffer.from(JSON.stringify({ shop: shopId, sid, exp })).toString("base64url");
  return `${p}.${sign(p)}`;
}
function readToken(token = "") {
  const [p, sg] = String(token).split(".");
  if (!p || !sg || !safeEqual(sg, sign(p))) return null;
  try { const d = JSON.parse(Buffer.from(p, "base64url").toString()); return d.exp > Date.now() ? d : null; } catch { return null; }
}
async function sessionShop(token) {
  const d = readToken(token);
  if (!d) return null;
  const shop = await get(T.shops, { shopId: d.shop });
  return shop?.sessions?.[d.sid] > Date.now() ? { shop, sid: d.sid } : null;
}
async function owner(req, res, next) {
  const s = await sessionShop((req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
  if (!s) return res.status(401).json({ error: "Your session has ended. Please sign in again." });
  req.shop = s.shop;
  req.sid = s.sid;
  next();
}
function checkPassword(pw, stored = "") {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const a = crypto.scryptSync(String(pw), salt, 64), b = Buffer.from(hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// lock an email for 5 minutes after 5 wrong passwords
const failures = new Map(); // email -> {count, until}
const LOCK_AFTER = 5, LOCK_MS = 5 * 60 * 1000;

// what the owner is allowed to see
const ownerShop = (s) => {
  if (!s) return s;
  const { passwordHash, sessions, ...rest } = s;
  return rest;
};
const ownerRequest = (r) => {
  if (!r) return r;
  const { callbackUrl, customerLocation, ...rest } = r;
  return rest;
};
// what medKit gets in the shop list: location and name, no stock or owner details
const partnerShop = ({ shopId, name, address, lat, lng, priority, prepMins }) => ({ shopId, name, address, lat, lng, priority, prepMins });

// ---------- live updates (owner rooms need a valid session) ----------
io.on("connection", (s) => s.on("join", async ({ token } = {}) => {
  const sess = await sessionShop(token).catch(() => null);
  if (sess) s.join(`shop:${sess.shop.shopId}`);
}));
const room = (shopId) => `shop:${shopId}`;
const emit = (r) => io.to(room(r.shopId)).emit("request:update", ownerRequest(r));
const emitShop = (s) => io.to(room(s.shopId)).emit("shop:update", ownerShop(s));

// ---------- helpers ----------
// same 4 digits as the rider app's MED-xxxx for the same medKit order
const orderCode = (orderId) => `ORD-${parseInt(String(orderId).replace(/\D/g, "").slice(-4) || "0", 10).toString().padStart(4, "0")}`;
const imageUrl = (id) => `${config.webOrigin}/medicines/${id}.svg`;
function enrichItems(items = []) {
  return items.map((it) => {
    // a medicine medKit ordered straight from this catalogue carries its id ("cat_<id>")
    const direct = String(it.medicineId || "").startsWith("cat_") && CATALOG.find((x) => x.id === String(it.medicineId).slice(4));
    const c = direct || matchCatalog(it.name, it.strength);
    return c
      ? { ...it, catalogId: c.id, price: c.price, pack: c.pack, form: c.form, imageUrl: imageUrl(c.id) }
      : { ...it, catalogId: null };
  });
}
const total = (items) => items.reduce((sum, it) => sum + (it.price || 0) * (it.quantity || 1), 0);
const missingStock = (shop, items) => items.filter((it) => !it.catalogId || (shop.inventory?.[it.catalogId] ?? 0) < (it.quantity || 1));
// Changes to one pharmacy's record (stock, sessions, activity) run one at a time,
// so two updates at the same moment can't overwrite each other.
const locks = new Map();
async function withShop(shopId, fn) {
  const prev = locks.get(shopId) || Promise.resolve();
  let release;
  const mine = new Promise((r) => (release = r));
  locks.set(shopId, prev.then(() => mine));
  await prev;
  try {
    const shop = await get(T.shops, { shopId });
    if (!shop) return null;
    const out = await fn(shop);
    await put(T.shops, shop);
    emitShop(shop);
    return out ?? shop;
  } finally {
    release();
  }
}
function logActivity(shop, entry) {
  shop.activity = [{ at: new Date().toISOString(), ...entry }, ...(shop.activity || [])].slice(0, 40);
}

// ---------- public ----------
app.get("/api/health", (_q, res) => res.json({ ok: true, service: "medShop" }));
app.get("/api/catalog", (_q, res) => res.json(CATALOG.map((c) => ({ ...c, imageUrl: imageUrl(c.id) }))));

// ---------- owner portal ----------
app.post("/api/auth/login", async (q, res) => {
  const email = String(q.body?.email || "").trim().toLowerCase();
  const f = failures.get(email);
  if (f?.until > Date.now()) {
    return res.status(429).json({ error: `Too many wrong attempts. Try again in ${Math.ceil((f.until - Date.now()) / 60000)} min.` });
  }
  const shop = (await scan(T.shops)).find((s) => s.ownerEmail === email);
  if (!shop || !checkPassword(q.body?.password, shop.passwordHash)) {
    const n = (f?.count || 0) + 1;
    failures.set(email, n >= LOCK_AFTER ? { count: 0, until: Date.now() + LOCK_MS } : { count: n });
    return res.status(401).json({ error: n >= LOCK_AFTER ? "Too many wrong attempts. This account is locked for 5 minutes." : "Wrong email or password" });
  }
  failures.delete(email);
  const sid = crypto.randomBytes(12).toString("base64url");
  const exp = Date.now() + SESSION_HOURS * 3600 * 1000;
  const fresh = await withShop(shop.shopId, (s) => {
    const live = Object.fromEntries(Object.entries(s.sessions || {}).filter(([, e]) => e > Date.now()));
    s.sessions = { ...live, [sid]: exp };
    logActivity(s, { by: s.ownerEmail, action: "signin" });
  });
  res.json({ token: tokenFor(shop.shopId, sid, exp), expiresAt: exp, shop: ownerShop(fresh) });
});
app.post("/api/auth/logout", owner, async (q, res) => {
  await withShop(q.shop.shopId, (s) => {
    delete s.sessions?.[q.sid];
    logActivity(s, { by: s.ownerEmail, action: "signout" });
  });
  res.json({ ok: true });
});

app.get("/api/owner/me", owner, (q, res) => res.json(ownerShop(q.shop)));

// this pharmacy's orders only, newest first
app.get("/api/owner/requests", owner, async (q, res) => {
  const list = (await scan(T.requests)).filter((r) => r.shopId === q.shop.shopId);
  res.json(list.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).slice(0, 60).map(ownerRequest));
});

// change the stock of one medicine
app.patch("/api/owner/stock", owner, async (q, res) => {
  const { catalogId, qty } = q.body || {};
  const c = CATALOG.find((x) => x.id === catalogId);
  if (!c) return res.status(400).json({ error: "Unknown medicine" });
  const n = parseInt(qty, 10);
  if (!Number.isFinite(n) || n < 0 || n > 999) return res.status(400).json({ error: "Stock must be between 0 and 999" });
  const shop = await withShop(q.shop.shopId, (s) => {
    const from = s.inventory?.[catalogId] ?? 0;
    if (from === n) return;
    s.inventory = { ...(s.inventory || {}), [catalogId]: n };
    // one log line per medicine for quick +/- clicks in a row
    const last = s.activity?.[0];
    if (last?.action === "stock" && last.catalogId === catalogId && last.by === s.ownerEmail && Date.now() - Date.parse(last.at) < 60000) {
      Object.assign(last, { to: n, at: new Date().toISOString() });
    } else {
      logActivity(s, { by: s.ownerEmail, action: "stock", catalogId, name: `${c.brand} ${c.strength}`, from, to: n });
    }
  });
  res.json(ownerShop(shop));
});

// the owner ticks "Med available to customer", or marks the order not available
app.post("/api/owner/requests/:requestId/answer", owner, async (q, res) => {
  const r = await get(T.requests, { requestId: q.params.requestId });
  if (!r || r.shopId !== q.shop.shopId) return res.status(404).json({ error: "Order not found" });
  const available = q.body?.action === "available";
  if (!["available", "unavailable"].includes(q.body?.action)) return res.status(400).json({ error: "action must be available or unavailable" });
  if (available) {
    const missing = missingStock(q.shop, r.items);
    if (missing.length) return res.status(409).json({ error: `Not enough stock: ${missing.map((m) => m.name).join(", ")}` });
  }
  const out = await respond(r.requestId, { inStock: available, canDeliver: true, by: q.shop.ownerEmail });
  if (out.status === 200) {
    await withShop(q.shop.shopId, (s) => logActivity(s, { by: q.shop.ownerEmail, action: available ? "accepted" : "declined", code: r.code }));
  }
  res.status(out.status).json(out.status === 200 ? ownerRequest(out.body) : out.body);
});

// ---------- partner API (medKit, with the partner key) ----------
app.get("/api/shops", partner, async (_q, res) => res.json((await scan(T.shops)).map(partnerShop).sort((a, b) => a.priority - b.priority)));

// Demo: keep the two partner pharmacies near the patient. medKit calls this with the patient's
// browser location; if no shop is within 8 km, the shops move to about 0.5 km and 1.4 km away,
// onto real streets (OpenStreetMap reverse geocoding) with real street addresses.
const km = (a, b) => {
  const R = 6371, r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const offset = (p, kmNorth, kmEast) => ({ lat: p.lat + kmNorth / 111, lng: p.lng + kmEast / (111 * Math.cos((p.lat * Math.PI) / 180)) });
const FALLBACK_ADDRESS = "Near your area";
async function streetAt(p, tries = 2) {
  const got = await lookupStreet(p);
  if (got || tries <= 1) return got || { address: FALLBACK_ADDRESS, ...p };
  await new Promise((r) => setTimeout(r, 1500));
  return streetAt(p, tries - 1);
}
async function lookupStreet(p) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&addressdetails=1&accept-language=en&lat=${p.lat}&lon=${p.lng}`, {
      headers: { "User-Agent": "medshop-demo/1.0", "Accept-Language": "en" }, signal: AbortSignal.timeout(6000),
    });
    const d = await r.json();
    const a = d.address || {};
    const parts = [a.road, a.suburb || a.neighbourhood || a.quarter, a.city || a.town || a.village || a.state_district].filter(Boolean);
    const snapped = { lat: Number(d.lat), lng: Number(d.lon) };
    const found = parts.join(", ") || d.display_name;
    const address = found && needsEnglish(found) ? transliterateText(found) : found; // "चेशायर होम रोड" -> "Cheshire Home Road"
    return address ? { address, ...(km(p, snapped) < 0.3 ? snapped : p) } : null;
  } catch {
    return null;
  }
}
const SPOTS = { shop_1: [0.32, 0.32], shop_2: [-1.0, -1.0] }; // km north, km east of the patient
app.post("/api/shops/near", partner, async (q, res) => {
  const p = { lat: Number(q.body?.lat), lng: Number(q.body?.lng) };
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return res.status(400).json({ error: "lat, lng required" });
  const shops = await scan(T.shops);
  if (shops.some((s) => s.lat && km(p, s) < 8)) {
    // already nearby: just fill in any address the earlier lookup couldn't find, and put old ones in English
    res.json({ moved: false });
    for (const s of shops.filter((x) => needsEnglish(x.address))) {
      await withShop(s.shopId, (x) => { x.address = transliterateText(x.address); });
    }
    for (const s of shops.filter((x) => x.address === FALLBACK_ADDRESS)) {
      const spot = await lookupStreet(s);
      if (spot) await withShop(s.shopId, (x) => { x.address = spot.address; });
      await new Promise((r) => setTimeout(r, 1100));
    }
    return;
  }
  for (const s of shops) {
    const [n, e] = SPOTS[s.shopId] || [0.6 * s.priority, -0.4 * s.priority];
    const spot = await streetAt(offset(p, n, e));
    Object.assign(s, { lat: Math.round(spot.lat * 1e6) / 1e6, lng: Math.round(spot.lng * 1e6) / 1e6, address: spot.address });
    await withShop(s.shopId, (x) => { Object.assign(x, { lat: s.lat, lng: s.lng, address: s.address }); });
    await new Promise((r) => setTimeout(r, 1100)); // OpenStreetMap asks for at most one lookup a second
  }
  console.log("📍 pharmacies moved near the patient:", shops.map((s) => `${s.name} (${s.address})`).join(" | "));
  res.json({ moved: true, shops: shops.map(partnerShop) });
});

// medKit sends an order request to one pharmacy
app.post("/api/requests", partner, async (q, res) => {
  const b = q.body || {};
  if (!b.orderId || !b.shopId || !b.callbackUrl) return res.status(400).json({ error: "orderId, shopId, callbackUrl required" });
  const shop = await get(T.shops, { shopId: b.shopId });
  if (!shop) return res.status(404).json({ error: "shop not found" });
  const items = enrichItems(b.items);
  const r = {
    requestId: `${b.orderId}__${b.shopId}`,
    orderId: b.orderId,
    code: orderCode(b.orderId),
    shopId: b.shopId,
    items,
    total: total(items),
    patientName: b.patientName,
    phone: b.patientPhone,
    address: b.address,
    customerLocation: b.customerLocation,
    distanceKm: b.distanceKm,
    expiresAt: b.expiresAt,
    timeoutSec: b.timeoutSec,
    callbackUrl: b.callbackUrl,
    state: "PENDING",
    receivedAt: new Date().toISOString(),
  };
  await put(T.requests, r);
  io.to(room(r.shopId)).emit("request:new", ownerRequest(r));
  res.json({ ok: true, requestId: r.requestId });

  if (shop.autoMode) {
    setTimeout(() => {
      respond(r.requestId, { inStock: !missingStock(shop, items).length, canDeliver: true, by: "auto" })
        .catch((e) => console.error("auto reply failed", e.message));
    }, 3000);
  }
});

async function respond(requestId, { inStock, canDeliver, by }) {
  const r = await get(T.requests, { requestId });
  if (!r) return { status: 404, body: { error: "Order not found" } };
  if (r.state !== "PENDING" || Date.now() > r.expiresAt) {
    if (r.state === "PENDING") { r.state = "EXPIRED"; await put(T.requests, r); emit(r); }
    return { status: 409, body: { error: "Time is up: medKit has already asked the next pharmacy", state: r.state } };
  }
  const shop = await get(T.shops, { shopId: r.shopId });
  let ack = { ok: false };
  try {
    const resp = await fetch(r.callbackUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Partner-Key": config.partnerKey },
      body: JSON.stringify({
        orderId: r.orderId, shopId: r.shopId,
        inStock: !!inStock, canDeliver: !!canDeliver,
        prepMins: shop?.prepMins, items: r.items, total: r.total,
      }),
      signal: AbortSignal.timeout(8000),
    });
    ack = await resp.json();
  } catch (e) {
    return { status: 502, body: { error: `Could not reach medKit: ${e.message}` } };
  }
  r.state = !ack.ok ? "EXPIRED" : inStock && canDeliver ? "ACCEPTED" : "DECLINED";
  r.answer = { inStock: !!inStock, canDeliver: !!canDeliver };
  r.answeredBy = by;
  r.respondedAt = new Date().toISOString();
  await put(T.requests, r);
  emit(r);
  return { status: 200, body: r };
}

// medKit: "you took too long"
app.post("/api/requests/:requestId/expire", partner, async (q, res) => {
  const r = await get(T.requests, { requestId: q.params.requestId });
  if (r && r.state === "PENDING") { r.state = "EXPIRED"; await put(T.requests, r); emit(r); }
  res.json({ ok: true });
});

// medKit: "the customer's order is confirmed with you" -> reduce stock
app.post("/api/requests/:requestId/confirm", partner, async (q, res) => {
  const r = await get(T.requests, { requestId: q.params.requestId });
  if (!r) return res.status(404).json({ error: "request not found" });
  if (r.state === "CONFIRMED") return res.json({ ok: true });
  r.state = "CONFIRMED";
  await put(T.requests, r);
  await withShop(r.shopId, (shop) => {
    for (const it of r.items) {
      if (it.catalogId && shop.inventory?.[it.catalogId] !== undefined) {
        shop.inventory[it.catalogId] = Math.max(0, shop.inventory[it.catalogId] - (it.quantity || 1));
      }
    }
  });
  emit(r);
  res.json({ ok: true });
});

app.use((err, _q, res, _n) => {
  console.error("❌", err.message);
  res.status(500).json({ error: "Something went wrong" });
});

// Products added to the catalogue later get starting stock in every pharmacy (existing counts are never changed)
async function stockNewProducts() {
  for (const shop of await scan(T.shops)) {
    const missing = CATALOG.filter((c) => shop.inventory?.[c.id] === undefined);
    if (!missing.length) continue;
    await withShop(shop.shopId, (x) => {
      x.inventory = x.inventory || {};
      for (const c of missing) if (x.inventory[c.id] === undefined) x.inventory[c.id] = 10 + ((c.price * 7) % 31);
    });
    console.log(`📦 ${shop.name}: stocked ${missing.length} new products`);
  }
}

server.listen(config.port, () => {
  console.log(`🏪 medShop server on http://localhost:${config.port}`);
  stockNewProducts().catch((e) => console.warn("could not stock new products:", e.message));
  if (!process.env.PARTNER_KEY) console.warn("⚠️  PARTNER_KEY is not set: using a development key. Set the same PARTNER_KEY in medKit, medShop and medBook .env files.");
});
