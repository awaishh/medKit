// medShop: the pharmacy partner system.
// medKit sends order requests here; the pharmacist accepts/declines in the medShop website;
// medShop calls medKit back (webhook) with the answer.
import express from "express";
import cors from "cors";
import http from "http";
import { Server } from "socket.io";
import { config, T, put, get, scan } from "./db.js";

const app = express();
app.use(cors({ origin: config.webOrigin }));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: config.webOrigin } });
io.on("connection", (s) => s.on("join", ({ room } = {}) => room && s.join(room)));

const room = (shopId) => `shop:${shopId}`;
const itemKey = (it) => `${it.name} ${it.strength || ""}`.trim().toLowerCase();
const emit = (r) => io.to(room(r.shopId)).emit("request:update", r);

app.get("/api/health", (_q, res) => res.json({ ok: true, service: "medShop" }));

// ---- shops ----
app.get("/api/shops", async (_q, res) => res.json((await scan(T.shops)).sort((a, b) => a.priority - b.priority)));

app.get("/api/shops/:shopId", async (q, res) => {
  const s = await get(T.shops, { shopId: q.params.shopId });
  s ? res.json(s) : res.status(404).json({ error: "shop not found" });
});

app.patch("/api/shops/:shopId", async (q, res) => {
  const s = await get(T.shops, { shopId: q.params.shopId });
  if (!s) return res.status(404).json({ error: "shop not found" });
  if (typeof q.body?.autoMode === "boolean") s.autoMode = q.body.autoMode;
  await put(T.shops, s);
  io.to(room(s.shopId)).emit("shop:update", s);
  res.json(s);
});

app.get("/api/shops/:shopId/requests", async (q, res) => {
  const list = (await scan(T.requests)).filter((r) => r.shopId === q.params.shopId);
  res.json(list.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).slice(0, 8));
});

// ---- order requests (called by medKit) ----
app.post("/api/requests", async (q, res) => {
  const b = q.body || {};
  if (!b.orderId || !b.shopId || !b.callbackUrl) return res.status(400).json({ error: "orderId, shopId, callbackUrl required" });
  const shop = await get(T.shops, { shopId: b.shopId });
  if (!shop) return res.status(404).json({ error: "shop not found" });
  const r = {
    requestId: `${b.orderId}__${b.shopId}`,
    orderId: b.orderId,
    shopId: b.shopId,
    items: b.items || [],
    patientName: b.patientName,
    address: b.address,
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
      const inStock = r.items.every((it) => (shop.inventory?.[itemKey(it)] ?? 0) >= (it.quantity || 1));
      respond(r.requestId, { inStock, canDeliver: true, auto: true }).catch((e) => console.error("auto reply failed", e.message));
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
  // Tell medKit (webhook)
  let ack = { ok: false };
  try {
    const resp = await fetch(r.callbackUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId: r.orderId, shopId: r.shopId, inStock: !!inStock, canDeliver: !!canDeliver, etaMins: shop?.etaMins }),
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

// pharmacist clicks a button in the medShop website
app.post("/api/requests/:requestId/respond", async (q, res) => {
  const out = await respond(q.params.requestId, q.body || {});
  res.status(out.status).json(out.body);
});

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
      const k = itemKey(it);
      if (shop.inventory?.[k] !== undefined) shop.inventory[k] = Math.max(0, shop.inventory[k] - (it.quantity || 1));
    }
    await put(T.shops, shop);
    io.to(room(shop.shopId)).emit("shop:update", shop);
  }
  emit(r);
  res.json({ ok: true });
});

app.use((err, _q, res, _n) => {
  console.error("❌", err.message);
  res.status(500).json({ error: err.message });
});

server.listen(config.port, () => console.log(`🏪 medShop server on http://localhost:${config.port}`));
