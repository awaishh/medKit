import dotenv from "dotenv";
import { fileURLToPath } from "url";

// Always load server/.env, no matter which folder the process starts in.
dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)), quiet: true });

const e = process.env;
export const config = {
  region: e.AWS_REGION || "ap-southeast-2",
  bucket: e.S3_BUCKET,
  tablePrefix: e.DDB_TABLE_PREFIX || "medkit_",

  llmProvider: e.LLM_PROVIDER || "ollama",
  ocrProvider: e.OCR_PROVIDER || "ollama",
  embedProvider: e.EMBED_PROVIDER || "ollama",
  embedDims: Number(e.EMBED_DIMENSIONS || 768),

  geminiKey: e.GEMINI_API_KEY,
  geminiChatModel: e.GEMINI_CHAT_MODEL || "gemini-2.5-flash",
  geminiEmbedModel: e.GEMINI_EMBED_MODEL || "gemini-embedding-001",

  ollamaUrl: e.OLLAMA_URL || "http://localhost:11434",
  ollamaChatModel: e.OLLAMA_CHAT_MODEL || "qwen3:4b-instruct",
  ollamaVisionModel: e.OLLAMA_VISION_MODEL || "qwen3-vl:4b-instruct",
  ollamaEmbedModel: e.OLLAMA_EMBED_MODEL || "nomic-embed-text",

  pollyVoice: e.POLLY_VOICE_ID || "Kajal",
  pollyEngine: e.POLLY_ENGINE || "neural",
  pollyLang: e.POLLY_LANGUAGE || "en-IN",

  port: Number(e.PORT || 4000),
  webOrigin: e.WEB_ORIGIN || "http://localhost:3000",
  // The website may also be opened from a phone on the same Wi-Fi (QR code), so allow LAN origins on :3000.
  isAllowedOrigin: (origin) =>
    !origin || origin === (e.WEB_ORIGIN || "http://localhost:3000") ||
    /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):3000$/.test(origin),
  publicUrl: e.PUBLIC_URL || `http://localhost:${e.PORT || 4000}`, // partners call our webhooks here
  medshopUrl: e.MEDSHOP_URL || "http://localhost:4001",
  medbookUrl: e.MEDBOOK_URL || "http://localhost:4002",
  shopTimeoutSec: Number(e.SHOP_TIMEOUT_SECONDS || 60),
  demoUserId: e.DEMO_USER_ID || "user_kamla",
  ragMinScore: Number(e.RAG_MIN_SCORE || 0.55),
  authSecret: e.AUTH_SECRET || "dev-only-secret",
  // shared secret for server-to-server calls with medShop and medBook (same value in all three .env files)
  partnerKey: e.PARTNER_KEY || "dev-partner-key",
  // verified Amazon SES sender address for family emails (empty = email off, WhatsApp links still work)
  sesFrom: e.SES_FROM || "",
  // WhatsApp number that receives ambulance requests
  ambulanceWhatsapp: e.AMBULANCE_WHATSAPP || "6201664423",
  // WhatsApp number of the clinic that receives doctor appointment requests
  doctorWhatsapp: e.DOCTOR_WHATSAPP || "6201664423",
  demoEmail: e.DEMO_EMAIL || "demo@gmail.com",
  demoPassword: e.DEMO_PASSWORD || "123456",
};

export const table = (name) => `${config.tablePrefix}${name}`;
