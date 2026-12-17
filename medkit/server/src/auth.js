// Simple, dependency-free auth: scrypt password hashes + HMAC-signed tokens.
import crypto from "crypto";
import { config } from "./config.js";

const secret = config.authSecret;
if (secret === "dev-only-secret") console.warn("⚠️  AUTH_SECRET is not set in medkit/server/.env, using a dev-only secret");

/** Server-to-server calls (medShop / medBook webhooks) must carry the shared partner key. */
export function requirePartner(req, res, next) {
  const got = Buffer.from(String(req.headers["x-partner-key"] || ""));
  const want = Buffer.from(config.partnerKey);
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return res.status(401).json({ error: "Partner key required" });
  next();
}

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pw), salt, 32);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

export function verifyPassword(pw, stored = "") {
  const [s, h] = stored.split(":");
  if (!s || !h) return false;
  const hash = crypto.scryptSync(String(pw), Buffer.from(s, "hex"), 32);
  const expected = Buffer.from(h, "hex");
  return hash.length === expected.length && crypto.timingSafeEqual(hash, expected);
}

const sign = (payload) => crypto.createHmac("sha256", secret).update(payload).digest("base64url");

export function signToken(userId, days = 30) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Date.now() + days * 864e5 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token = "") {
  const [payload, sig] = String(token).split(".");
  if (!payload || !sig) return null;
  const good = sign(payload);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

/** Express middleware: sets req.userId or answers 401. */
export function requireAuth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const data = verifyToken(token);
  if (!data) return res.status(401).json({ error: "Please log in" });
  req.userId = data.uid;
  next();
}

export const normalizePhone = (p = "") => String(p).replace(/\D/g, "").slice(-10);
export const normalizeEmail = (e = "") => String(e).trim().toLowerCase();
export const newShareId = () => crypto.randomBytes(9).toString("base64url");
