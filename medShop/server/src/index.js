// medShop: the pharmacy partner system.
// medKit sends order requests here; the pharmacist accepts/declines in the medShop website;
// medShop calls medKit back (webhook) with the answer, price and product images.
import express from "express";
import cors from "cors";
import http from "http";
import crypto from "crypto";
import { Server } from "socket.io";
import { config, T, put, get, scan } from "./db.js";
import { CATALOG, matchCatalog } from "./catalog.js";

const app = express();
app.use(cors({ origin: config.webOrigin }));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: config.webOrigin } });
// ---- owner accounts (email + password, provisioned in setup.js) ----
const SECRET = process.env.MEDSHOP_SECRET || "medshop-dev-secret";
const sign = (p) => crypto.createHmac("sha256", SECRET).update(p).digest("base64url");
const tokenFor = (shopId) => { const p = Buffer.from(JSON.stringify({ sid: shopId, exp: Date.now() + 30 * 864e5 })).toString("base64url"); return `${p}.${sign(p)}`; };
function verify(token = "") {
  const [p, sg] = String(token).split(".");
  if (!p || !sg || sg !== sign(p)) return null;
  try { const d = JSON.parse(Buffer.from(p, "base64url").toString()); return d.exp > Date.now() ? d : null; } catch { return null; }
}
function checkPassword(pw, stored = "") {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const a = crypto.scryptSync(String(pw), salt, 64), b = Buffer.from(hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
async function owner(req, res, next) {
  const d = verify((req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
  if (!d) return res.status(401).json({ error: "Please sign in" });
  req.shop = await get(T.shops, { shopId: d.sid });
  if (!req.shop) return res.status(401).json({ error: "Shop not found" });
  next();
}
// never send the owner's email or password hash to the public
const publicShop = (s) => { if (!s) return s; const { passwordHash, ownerEmail, ...rest } = s; return rest; };

// sockets: the owner's room needs a token; the public catalogue room only gets stock updates
io.on("connection", (s) => s.on("join", ({ room: r, token } = {}) => {
  if (!r) return;
  if (r.startsWith("catalog:")) return s.join(r);
  const d = verify(token);
  if (d && r === `shop:${d.sid}`) s.join(r);
}));

const room = (shopId) => `shop:${shopId}`;
const emit = (r) => io.to(room(r.shopId)).emit("request:update", r);
const emitShop = (s) => { const p = publicShop(s); io.to(room(s.shopId)).emit("shop:update", p); io.to(`catalog:${s.shopId}`).emit("shop:update", p); };
// same 4 digits as the rider app's MED-xxxx for the same medKit order
const orderCode = (orderId) => `ORD-${parseInt(String(orderId).replace(/\D/g, "").slice(-4) || "0", 10).toString().padStart(4, "0")}`;
const imageUrl = (id) => `${config.webOrigin}/medicines/${id}.svg`;

/** Attach catalogue info (id, price, image) to items sent by medKit. */
function enrichItems(items = []) {
  return items.map((it) => {
    const c = matchCatalog(it.name, it.strength);
    return c
      ? { ...it, catalogId: c.id, price: c.price, pack: c.pack, form: c.form, imageUrl: imageUrl(c.id) }
      : { ...it, catalogId: null };
  });
}
const total = (items) => items.reduce((sum, it) => sum + (it.price || 0) * (it.quantity || 1), 0);
const hasStock = (shop, items) => items.every((it) => it.catalogId && (shop.inventory?.[it.catalogId] ?? 0) >= (it.quantity || 1));

app.get("/api/health", (_q, res) => res.json({ ok: true, service: "medShop" }));

// ---- catalogue ----
app.get("/api/catalog", (_q, res) => res.json(CATALOG.map((c) => ({ ...c, imageUrl: imageUrl(c.id) }))));

// ---- shops ----
app.get("/api/shops", async (_q, res) => res.json((await scan(T.shops)).map(publicShop).sort((a, b) => a.priority - b.priority)));

// Demo: keep the two partner pharmacies near the patient. medKit calls this with the patient's
// browser location; if no shop is within 8 km, the shops move to about 0.5 km and 1.4 km away,
// onto real streets (OpenStreetMap reverse geocoding) with real street addresses.
const km = (a, b) => {
  const R = 6371, r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const offset = (p, kmNorth, kmEast) => ({ lat: p.lat + kmNorth / 111, lng: p.lng + kmEast / (111 * Math.cos((p.lat * Math.PI) / 180)) });
async function streetAt(p) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&addressdetails=1&lat=${p.lat}&lon=${p.lng}`, {
      headers: { "User-Agent": "medshop-demo/1.0", "Accept-Language": "en" }, signal: AbortSignal.timeout(6000),
    });
    const d = await r.json();
    const a = d.address || {};
    const parts = [a.road, a.suburb || a.neighbourhood || a.quarter, a.city || a.town || a.village || a.state_district].filter(Boolean);
    const snapped = { lat: Number(d.lat), lng: Number(d.lon) };
    return { address: parts.join(", ") || d.display_name, ...(km(p, snapped) < 0.3 ? snapped : p) };
  } catch {
    return { address: "Near your area", ...p };
  }
}
const SPOTS = { shop_1: [0.32, 0.32], shop_2: [-1.0, -1.0] }; // km north, km east of the patient
app.post("/api/shops/near", async (q, res) => {
  const p = { lat: Number(q.body?.lat), lng: Number(q.body?.lng) };
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return res.status(400).json({ error: "lat, lng required" });
  const shops = await scan(T.shops);
  if (shops.some((s) => s.lat && km(p, s) < 8)) return res.json({ moved: false });
  for (const s of shops) {
    const [n, e] = SPOTS[s.shopId] || [0.6 * s.priority, -0.4 * s.priority];
    const spot = await streetAt(offset(p, n, e));
    Object.assign(s, { lat: Math.round(spot.lat * 1e6) / 1e6, lng: Math.round(spot.lng * 1e6) / 1e6, address: spot.address });
    await put(T.shops, s);
    emitShop(s);
    await new Promise((r) => setTimeout(r, 1100)); // OpenStreetMap asks for at most one lookup a second
  }
  console.log("📍 pharmacies moved near the patient:", shops.map((s) => `${s.name} (${s.address})`).join(" | "));
  res.json({ moved: true, shops: shops.map(publicShop) });
});

app.get("/api/shops/:shopId", async (q, res) => {
  const s = await get(T.shops, { shopId: q.params.shopId });
  s ? res.json(publicShop(s)) : res.status(404).json({ error: "shop not found" });
});

// ---- owner portal ----
app.post("/api/auth/login", async (q, res) => {
  const email = String(q.body?.email || "").trim().toLowerCase();
  const shop = (await scan(T.shops)).find((s) => s.ownerEmail === email);
  if (!shop || !checkPassword(q.body?.password, shop.passwordHash)) return res.status(401).json({ error: "Wrong email or password" });
  res.json({ token: tokenFor(shop.shopId), shop: publicShop(shop) });
});
app.get("/api/owner/me", owner, (q, res) => res.json(publicShop(q.shop)));

// orders for this pharmacy, newest first
app.get("/api/owner/requests", owner, async (q, res) => {
  const list = (await scan(T.requests)).filter((r) => r.shopId === q.shop.shopId);
  res.json(list.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).slice(0, 60));
});

// stock of one medicine
app.patch("/api/owner/stock", owner, async (q, res) => {
  const { catalogId, qty } = q.body || {};
  if (!CATALOG.some((c) => c.id === catalogId)) return res.status(400).json({ error: "unknown medicine" });
  const s = q.shop;
  s.inventory = { ...(s.inventory || {}), [catalogId]: Math.max(0, Math.min(999, parseInt(qty, 10) || 0)) };
  await put(T.shops, s);
  emitShop(s);
  res.json(publicShop(s));
});

const missingStock = (shop, items) => items.filter((it) => !it.catalogId || (shop.inventory?.[it.catalogId] ?? 0) < (it.quantity || 1));
async function moveStock(shop, items, sign) {
  for (const it of items) {
    if (it.catalogId && shop.inventory?.[it.catalogId] !== undefined) {
      shop.inventory[it.catalogId] = Math.max(0, shop.inventory[it.catalogId] + sign * (it.quantity || 1));
    }
  }
  await put(T.shops, shop);
  emitShop(shop);
}

// the owner ticks "Med available to customer" (or marks the order not available)
// action: "available" | "unavailable" | "undo" (counter orders only: untick)
app.post("/api/owner/requests/:requestId/answer", owner, async (q, res) => {
  const r = await get(T.requests, { requestId: q.params.requestId });
  if (!r || r.shopId !== q.shop.shopId) return res.status(404).json({ error: "Order not found" });
  const action = q.body?.action;
  if (action === "available") {
    const missing = missingStock(q.shop, r.items);
    if (missing.length) return res.status(409).json({ error: `Not enough stock: ${missing.map((m) => m.name).join(", ")}` });
  }

  if (r.source === "counter") {
    if (action === "available" && r.state === "PENDING") { await moveStock(q.shop, r.items, -1); r.state = "READY"; }
    else if (action === "undo" && r.state === "READY") { await moveStock(q.shop, r.items, +1); r.state = "PENDING"; }
    else if (action === "unavailable" && r.state === "PENDING") r.state = "DECLINED";
    else return res.status(409).json({ error: "This order was already answered" });
    r.respondedAt = new Date().toISOString();
    await put(T.requests, r);
    emit(r);
    return res.json(r);
  }

  // medKit delivery order: tell medKit (it then books the rider, or tries the next pharmacy)
  if (action === "undo") return res.status(409).json({ error: "The customer has already been told. This order can't be changed." });
  const out = await respond(r.requestId, { inStock: action === "available", canDeliver: true });
  res.status(out.status).json(out.body);
});

// ---- counter pickup orders from the public catalogue ----
app.post("/api/shops/:shopId/counter-orders", async (q, res) => {
  const shop = await get(T.shops, { shopId: q.params.shopId });
  if (!shop) return res.status(404).json({ error: "shop not found" });
  const { customerName, phone } = q.body || {};
  if (String(customerName || "").trim().length < 2) return res.status(400).json({ error: "Please enter your name" });
  if (String(phone || "").replace(/\D/g, "").length < 8) return res.status(400).json({ error: "Please enter a valid phone number" });
  const items = (q.body?.items || []).map((it) => {
    const c = CATALOG.find((x) => x.id === it.catalogId);
    return c && { catalogId: c.id, name: c.brand, strength: c.strength, pack: c.pack, price: c.price, imageUrl: imageUrl(c.id), quantity: Math.max(1, Math.min(10, parseInt(it.quantity, 10) || 1)) };
  }).filter(Boolean);
  if (!items.length) return res.status(400).json({ error: "Add at least one medicine" });
  const r = {
    requestId: `counter_${crypto.randomUUID().slice(0, 8)}`,
    code: `ORD-${crypto.randomInt(1000, 10000)}`,
    source: "counter",
    shopId: shop.shopId,
    items,
    total: total(items),
    patientName: String(customerName).trim(),
    phone: String(phone).trim(),
    state: "PENDING",
    receivedAt: new Date().toISOString(),
  };
  await put(T.requests, r);
  io.to(room(r.shopId)).emit("request:new", r);
  res.json({ ok: true, requestId: r.requestId, code: r.code });
});

// ---- order requests (called by medKit) ----
app.post("/api/requests", async (q, res) => {
  const b = q.body || {};
  if (!b.orderId || !b.shopId || !b.callbackUrl) return res.status(400).json({ error: "orderId, shopId, callbackUrl required" });
  const shop = await get(T.shops, { shopId: b.shopId });
  if (!shop) return res.status(404).json({ error: "shop not found" });
  const items = enrichItems(b.items);
  const r = {
    requestId: `${b.orderId}__${b.shopId}`,
    orderId: b.orderId,
    code: orderCode(b.orderId),
    source: "medkit",
    phone: b.patientPhone,
    shopId: b.shopId,
    items,
    total: total(items),
    patientName: b.patientName,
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
  io.to(room(r.shopId)).emit("request:new", r);
  res.json({ ok: true, requestId: r.requestId });

  if (shop.autoMode) {
    setTimeout(() => {
      respond(r.requestId, { inStock: hasStock(shop, items), canDeliver: true, auto: true })
        .catch((e) => console.error("auto reply failed", e.message));
    }, 3000);
  }
});

async function respond(requestId, { inStock, canDeliver, auto = false }) {
  const r = await get(T.requests, { requestId });
  if (!r) return { status: 404, body: { error: "request not found" } };
  if (r.state !== "PENDING" || Date.now() > r.expiresAt) {
    if (r.state === "PENDING") { r.state = "EXPIRED"; await put(T.requests, r); emit(r); }
    return { status: 409, body: { error: "This request has expired", state: r.state } };
  }
  const shop = await get(T.shops, { shopId: r.shopId });
  let ack = { ok: false };
  try {
    const resp = await fetch(r.callbackUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
  r.answer = { inStock: !!inStock, canDeliver: !!canDeliver, auto };
  r.respondedAt = new Date().toISOString();
  await put(T.requests, r);
  emit(r);
  return { status: 200, body: r };
}

// medKit: "you took too long"
app.post("/api/requests/:requestId/expire", async (q, res) => {
  const r = await get(T.requests, { requestId: q.params.requestId });
  if (r && r.state === "PENDING") { r.state = "EXPIRED"; await put(T.requests, r); emit(r); }
  res.json({ ok: true });
});

// medKit: "the customer's order is confirmed with you" -> reduce stock
app.post("/api/requests/:requestId/confirm", async (q, res) => {
  const r = await get(T.requests, { requestId: q.params.requestId });
  if (!r) return res.status(404).json({ error: "request not found" });
  r.state = "CONFIRMED";
  await put(T.requests, r);
  const shop = await get(T.shops, { shopId: r.shopId });
  if (shop) {
    for (const it of r.items) {
      if (it.catalogId && shop.inventory?.[it.catalogId] !== undefined) {
        shop.inventory[it.catalogId] = Math.max(0, shop.inventory[it.catalogId] - (it.quantity || 1));
      }
    }
    await put(T.shops, shop);
    emitShop(shop);
  }
  emit(r);
  res.json({ ok: true });
});

app.use((err, _q, res, _n) => {
  console.error("❌", err.message);
  res.status(500).json({ error: err.message });
});

server.listen(config.port, () => console.log(`🏪 medShop server on http://localhost:${config.port}`));
