import express from "express";
import cors from "cors";
import multer from "multer";
import { config, table } from "./config.js";
import { setAttr } from "./db/repo.js";
import { requireAuth, verifyToken, requirePartner } from "./auth.js";
import { ingestPrescription, listPrescriptions, getFile } from "./services/ingest.js";
import { findMedicine } from "./services/rag.js";
import { speak } from "./services/tts.js";
import { getOrder, latestOrder, createOrder, resolveItems, handleShopResponse, handleDeliveryUpdate, handleRiderLocation, DEMO_LOCATION, distanceKm } from "./services/orders.js";
import { signUp, logIn, getMe, updateProfile, resetShareId, publicCard, addSymptom, listSymptoms, deleteSymptom } from "./services/accounts.js";
import { chat, resetSession } from "./agent/agent.js";
import { analyzeSymptom } from "./services/symptomAI.js";
import { bookAmbulance, currentAmbulance, nearestHospitals } from "./services/ambulance.js";
import { notifyFamily, familyLog } from "./services/family.js";
import { bookAppointment, listAppointments } from "./services/appointments.js";

// street address for a point (OpenStreetMap reverse geocoding), cached so we ask once per place
const addrCache = new Map();
async function streetAddress(p) {
  const key = `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;
  if (addrCache.has(key)) return addrCache.get(key);
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${p.lat}&lon=${p.lng}`, {
      headers: { "User-Agent": "medkit-demo/1.0", "Accept-Language": "en" }, signal: AbortSignal.timeout(6000),
    });
    const a = (await r.json()).address || {};
    const text = [a.house_number && a.road ? `${a.house_number} ${a.road}` : a.road, a.suburb || a.neighbourhood || a.quarter, a.city || a.town || a.village || a.state_district].filter(Boolean).join(", ");
    if (text) addrCache.set(key, text);
    return text || undefined;
  } catch {
    return undefined;
  }
}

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
  app.use(cors({ origin: (origin, cb) => cb(null, config.isAllowedOrigin(origin)) }));
  app.use(express.json({ limit: "1mb" }));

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

  // ---- Auth (public) ----
  app.post("/api/auth/signup", async (req, res) => res.json(await signUp(req.body || {})));
  app.post("/api/auth/login", async (req, res) => res.json(await logIn(req.body || {})));

  // ---- QR medical card (public, by share link) ----
  app.get("/api/public/card/:shareId", async (req, res) => res.json(await publicCard(req.params.shareId)));

  // ---- Partner webhooks (medShop, medBook): server-to-server ----
  app.post("/api/webhooks/shop-response", requirePartner, (req, res) => res.json(handleShopResponse(req.body || {})));
  app.post("/api/webhooks/delivery", requirePartner, async (req, res) => res.json(await handleDeliveryUpdate(req.body || {})));
  app.post("/api/webhooks/rider-location", requirePartner, async (req, res) => res.json(await handleRiderLocation(req.body || {})));

  // ---- Prescription images: <img> tags can't send headers, so the token comes in the URL ----
  app.get("/api/file", async (req, res) => {
    const auth = verifyToken(String(req.query.token || ""));
    const key = String(req.query.key || "");
    if (!auth) return res.status(401).json({ error: "Please log in" });
    if (!key.startsWith(`users/${auth.uid}/`)) return res.status(403).json({ error: "Not your file" });
    const f = await getFile(key);
    res.set("Content-Type", f.contentType || "application/octet-stream").send(f.body);
  });

  // ---- Everything below needs a logged-in user ----
  app.use("/api", requireAuth);

  // Profile
  app.get("/api/me", async (req, res) => res.json(await getMe(req.userId)));
  app.put("/api/me", async (req, res) => res.json(await updateProfile(req.userId, req.body)));
  app.post("/api/me/share", async (req, res) => res.json(await resetShareId(req.userId)));

  // Location from the browser (or the saved home location)
  app.post("/api/me/location", async (req, res) => {
    const { lat, lng, accuracy, source } = req.body || {};
    const loc = source === "demo" || !Number.isFinite(Number(lat))
      ? { ...DEMO_LOCATION, updatedAt: new Date().toISOString() }
      : { lat: Number(lat), lng: Number(lng), accuracy: Math.round(Number(accuracy) || 0), source: "browser", updatedAt: new Date().toISOString() };
    if (loc.source === "browser") { const addr = await streetAddress(loc); if (addr) loc.address = addr; }
    nearestHospitals(loc).catch(() => {}); // warm up, so an ambulance can be booked instantly
    await setAttr(table("users"), { userId: req.userId }, "location", loc);
    // demo pharmacies follow the patient: if none is nearby, medShop moves them close to this location
    if (loc.source === "browser") {
      await fetch(`${config.medshopUrl}/api/shops/near`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-Partner-Key": config.partnerKey }, body: JSON.stringify({ lat: loc.lat, lng: loc.lng }), signal: AbortSignal.timeout(10000),
      }).catch(() => {});
    }
    const shops = await fetch(`${config.medshopUrl}/api/shops`, { headers: { "X-Partner-Key": config.partnerKey }, signal: AbortSignal.timeout(3000) }).then((r) => r.json()).catch(() => []);
    const nearest = shops
      .filter((s) => s.lat)
      .map((s) => ({ name: s.name, distanceKm: distanceKm(loc, s) }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
    res.json({ location: loc, nearestShops: nearest });
  });

  // Emergency: nearest hospitals, ambulance (demo dispatch), family contact
  app.get("/api/emergency", async (req, res) => {
    const me = await getMe(req.userId);
    const loc = me.location?.lat ? me.location : DEMO_LOCATION;
    const [ambulance, hospitals, family] = await Promise.all([currentAmbulance(req.userId), nearestHospitals(loc), familyLog(req.userId)]);
    res.json({ ambulance, hospitals, family, location: loc });
  });
  app.get("/api/emergency/ambulance", async (req, res) => res.json(await currentAmbulance(req.userId)));
  app.post("/api/emergency/ambulance", async (req, res) => res.json(await bookAmbulance(req.userId, { reason: req.body?.reason })));

  // Family: messages the patient sends, and the log of updates sent to them
  app.get("/api/family", async (req, res) => res.json(await familyLog(req.userId)));
  app.post("/api/family/message", async (req, res) => {
    const text = String(req.body?.text || "").trim().slice(0, 500);
    if (text.length < 2) return res.status(400).json({ error: "Please write a message" });
    const me = await getMe(req.userId);
    res.json(await notifyFamily(req.userId, { kind: "message", force: true, subject: `Message from ${me.name}`, text: `${me.name} says: ${text}` }));
  });

  // Doctor appointments: a WhatsApp request to the clinic, the patient presses Send
  app.get("/api/appointments", async (req, res) => res.json(await listAppointments(req.userId)));
  app.post("/api/appointments", async (req, res) => {
    const b = req.body || {};
    res.json(await bookAppointment(req.userId, { reason: b.reason, when: b.when, doctor: b.doctor }));
  });

  // Symptoms (3D body map)
  app.get("/api/symptoms", async (req, res) => res.json(await listSymptoms(req.userId)));
  app.post("/api/symptoms", async (req, res) => res.json(await addSymptom(req.userId, req.body || {})));
  // AI body check: save the report and map it to a likely condition + medicine suggestions
  app.post("/api/symptoms/analyze", async (req, res) => {
    const body = req.body || {};
    const user = await getMe(req.userId);
    const [saved, analysis] = await Promise.all([addSymptom(req.userId, body), analyzeSymptom(req.userId, user, body)]);
    res.json({ symptom: saved, analysis });
  });
  app.delete("/api/symptoms/:symptomId", async (req, res) => {
    await deleteSymptom(req.userId, req.params.symptomId);
    res.json({ ok: true });
  });

  // Prescriptions (S3 + AI + DynamoDB)
  app.get("/api/prescriptions", async (req, res) => res.json(await listPrescriptions(req.userId)));
  app.post("/api/prescriptions", upload.single("file"), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: "No file uploaded (field name: file)" });
    const t0 = Date.now();
    const result = await ingestPrescription({ userId: req.userId, buffer: req.file.buffer, mimeType: req.file.mimetype });
    res.json({ ...result, tookMs: Date.now() - t0 });
  });
  app.get("/api/search", async (req, res) => res.json(await findMedicine(req.userId, String(req.query.q || ""))));

  // Agent
  app.post("/api/chat", async (req, res) => {
    const { sessionId, text, lang } = req.body || {};
    if (!sessionId || !text) return res.status(400).json({ error: "sessionId and text are required" });
    res.json(await chat({ sessionId: `${req.userId}:${sessionId}`, userId: req.userId, text: String(text).slice(0, 1000), lang }));
  });
  app.post("/api/chat/reset", (req, res) => {
    resetSession(`${req.userId}:${req.body?.sessionId}`);
    res.json({ ok: true });
  });

  // Voice (Amazon Polly)
  app.post("/api/tts", async (req, res) => {
    const audio = await speak(req.body?.text, req.body?.lang);
    res.set("Content-Type", "audio/mpeg").send(audio);
  });

  // Orders
  app.post("/api/orders", async (req, res) => {
    const items = await resolveItems(req.userId, req.body?.items);
    res.json(await createOrder(req.userId, items));
  });
  app.get("/api/orders/latest", async (req, res) => res.json((await latestOrder(req.userId)) || null));
  app.get("/api/orders/:orderId", async (req, res) => {
    const o = await getOrder(req.params.orderId);
    res.json(o && o.userId === req.userId ? o : null);
  });

  // Errors
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) console.error("❌", err.name, err.message);
    res.status(status).json({ error: err.message });
  });

  return app;
}
