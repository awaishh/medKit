import express from "express";
import cors from "cors";
import multer from "multer";
import { config, table } from "./config.js";
import { getItem, setAttr } from "./db/repo.js";
import { ingestPrescription, listPrescriptions, getFile } from "./services/ingest.js";
import { findMedicine } from "./services/rag.js";
import { speak } from "./services/tts.js";
import { getOrder, latestOrder, createOrder, resolveItems, handleShopResponse, handleDeliveryUpdate, DEMO_LOCATION, distanceKm } from "./services/orders.js";
import { chat, resetSession } from "./agent/agent.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

async function ping(url) {
  try {
    const r = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

export function createApp() {
  const app = express();
  // Browser calls come from the medKit website; partner webhooks are server-to-server.
  app.use(cors({ origin: config.webOrigin }));
  app.use(express.json({ limit: "1mb" }));

  const userId = (req) => req.query.userId || req.body?.userId || config.demoUserId;

  app.get("/api/health", async (_req, res) =>
    res.json({
      ok: true,
      service: "medKit",
      region: config.region,
      providers: { llm: config.llmProvider, ocr: config.ocrProvider, embed: config.embedProvider },
      models: config.llmProvider === "ollama"
        ? { chat: config.ollamaChatModel, vision: config.ollamaVisionModel, embed: config.ollamaEmbedModel }
        : { chat: config.geminiChatModel, embed: config.geminiEmbedModel },
      partners: { medShop: await ping(config.medshopUrl), medBook: await ping(config.medbookUrl) },
      shopTimeoutSec: config.shopTimeoutSec,
    })
  );

  // ---- User ----
  app.get("/api/user", async (req, res) => {
    const user = await getItem(table("users"), { userId: userId(req) });
    if (!user) return res.status(404).json({ error: "User not found. Run: npm run setup" });
    res.json(user);
  });

  // Patient's live location from the browser (or the demo home location)
  app.post("/api/user/location", async (req, res) => {
    const { lat, lng, accuracy, source } = req.body || {};
    const loc = source === "demo" || !Number.isFinite(Number(lat))
      ? { ...DEMO_LOCATION, updatedAt: new Date().toISOString() }
      : { lat: Number(lat), lng: Number(lng), accuracy: Math.round(Number(accuracy) || 0), source: "browser", updatedAt: new Date().toISOString() };
    await setAttr(table("users"), { userId: userId(req) }, "location", loc);
    const shops = await fetch(`${config.medshopUrl}/api/shops`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json()).catch(() => []);
    const nearest = shops
      .filter((s) => s.lat)
      .map((s) => ({ name: s.name, distanceKm: distanceKm(loc, s) }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
    res.json({ location: loc, nearestShops: nearest });
  });

  // ---- Prescriptions (S3 + AI + DynamoDB) ----
  app.get("/api/prescriptions", async (req, res) => res.json(await listPrescriptions(userId(req))));

  app.post("/api/prescriptions", upload.single("file"), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: "No file uploaded (field name: file)" });
    const t0 = Date.now();
    const result = await ingestPrescription({ userId: userId(req), buffer: req.file.buffer, mimeType: req.file.mimetype });
    res.json({ ...result, tookMs: Date.now() - t0 });
  });

  app.get("/api/file", async (req, res) => {
    const key = String(req.query.key || "");
    if (!key.startsWith("users/")) return res.status(400).json({ error: "bad key" });
    const f = await getFile(key);
    res.set("Content-Type", f.contentType || "application/octet-stream").send(f.body);
  });

  app.get("/api/search", async (req, res) => res.json(await findMedicine(userId(req), String(req.query.q || ""))));

  // ---- Agent ----
  app.post("/api/chat", async (req, res) => {
    const { sessionId, text, lang } = req.body || {};
    if (!sessionId || !text) return res.status(400).json({ error: "sessionId and text are required" });
    res.json(await chat({ sessionId, userId: userId(req), text: String(text).slice(0, 1000), lang }));
  });
  app.post("/api/chat/reset", (req, res) => {
    resetSession(req.body?.sessionId);
    res.json({ ok: true });
  });

  // ---- Voice (Amazon Polly) ----
  app.post("/api/tts", async (req, res) => {
    const audio = await speak(req.body?.text, req.body?.lang);
    res.set("Content-Type", "audio/mpeg").send(audio);
  });

  // ---- Orders ----
  app.post("/api/orders", async (req, res) => {
    const items = await resolveItems(userId(req), req.body?.items);
    res.json(await createOrder(userId(req), items));
  });
  app.get("/api/orders/latest", async (req, res) => res.json((await latestOrder(userId(req))) || null));
  app.get("/api/orders/:orderId", async (req, res) => res.json((await getOrder(req.params.orderId)) || null));

  // ---- Partner webhooks (medShop, medBook) ----
  app.post("/api/webhooks/shop-response", (req, res) => res.json(handleShopResponse(req.body || {})));
  app.post("/api/webhooks/delivery", async (req, res) => res.json(await handleDeliveryUpdate(req.body || {})));

  // ---- Errors ----
  app.use((err, _req, res, _next) => {
    console.error("❌", err.name, err.message);
    res.status(500).json({ error: err.message });
  });

  return app;
}
