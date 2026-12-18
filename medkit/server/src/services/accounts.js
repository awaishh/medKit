// Sign up / log in / profile / shareable QR medical card.
import { v4 as uuid } from "uuid";
import { table } from "../config.js";
import { putItem, getItem, deleteItem, queryByUser } from "../db/repo.js";
import { hashPassword, verifyPassword, signToken, normalizePhone, normalizeEmail, newShareId } from "../auth.js";
import { listCurrentMedicines } from "./rag.js";

const T = { users: table("users"), logins: table("logins"), symptoms: table("symptoms") };

// Filled on the profile page (not at sign-up). REQUIRED ones are needed for a complete profile.
export const PROFILE_FIELDS = [
  "name", "phone", "age", "sex", "bloodGroup", "address", "allergies", "conditions",
  "emergencyContactName", "emergencyContactPhone", "emergencyContactEmail", "familyUpdates", "caregiverName", "caregiverPhone",
  "doctorName", "language",
];
export const REQUIRED_FIELDS = ["name", "age", "sex", "address", "emergencyContactName", "emergencyContactPhone"];
const SEX = ["Female", "Male", "Other"];
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Unknown"];

const httpError = (status, message) => Object.assign(new Error(message), { status });

export function publicUser(u) {
  if (!u) return null;
  const { passwordHash, ...rest } = u;
  const missing = REQUIRED_FIELDS.filter((f) => rest[f] === undefined || rest[f] === null || rest[f] === "");
  return { ...rest, profileComplete: missing.length === 0, missingFields: missing };
}

export async function signUp({ name, email, password }) {
  name = String(name || "").trim();
  const e = normalizeEmail(email);
  if (name.length < 2) throw httpError(400, "Please enter your name");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw httpError(400, "Please enter a valid email address");
  if (String(password || "").length < 6) throw httpError(400, "Password must be at least 6 characters");
  if (await getItem(T.logins, { loginKey: `email:${e}` })) throw httpError(409, "This email is already registered. Please log in.");

  const userId = `user_${uuid().slice(0, 8)}`;
  const shareId = newShareId();
  const user = { userId, name, email: e, language: "en-IN", shareId, createdAt: new Date().toISOString() };
  await putItem(T.users, user);
  await putItem(T.logins, { loginKey: `email:${e}`, userId, passwordHash: hashPassword(password) });
  await putItem(T.logins, { loginKey: `share:${shareId}`, userId });
  return { token: signToken(userId), user: publicUser(user) };
}

export async function logIn({ email, password }) {
  const login = await getItem(T.logins, { loginKey: `email:${normalizeEmail(email)}` });
  if (!login || !verifyPassword(password, login.passwordHash)) throw httpError(401, "Wrong email or password");
  const user = await getItem(T.users, { userId: login.userId });
  return { token: signToken(login.userId), user: publicUser(user) };
}
export const getMe = async (userId) => publicUser(await getItem(T.users, { userId }));

export async function updateProfile(userId, body = {}) {
  const user = await getItem(T.users, { userId });
  if (!user) throw httpError(404, "User not found");
  for (const f of PROFILE_FIELDS) {
    if (!(f in body)) continue;
    let v = body[f];
    if (v === null || v === undefined || String(v).trim() === "") { delete user[f]; continue; }
    v = String(v).trim().slice(0, 300);
    if (f === "age") {
      const n = parseInt(v, 10);
      if (!(n >= 1 && n <= 120)) throw httpError(400, "Age must be between 1 and 120");
      v = n;
    }
    if (f === "sex" && !SEX.includes(v)) throw httpError(400, "Please choose Female, Male or Other");
    if (f === "bloodGroup" && !BLOOD.includes(v)) throw httpError(400, "Unknown blood group");
    if (f === "emergencyContactEmail") {
      v = normalizeEmail(v);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw httpError(400, "Please enter a valid email for the emergency contact");
    }
    if (f === "familyUpdates" && !["On", "Off"].includes(v)) throw httpError(400, "Family updates must be On or Off");
    const isPhone = f === "phone" || f.endsWith("Phone");
    if (isPhone && normalizePhone(v).length !== 10) throw httpError(400, "Phone numbers must have 10 digits");
    if (isPhone) v = normalizePhone(v);
    user[f] = v;
  }
  // a location worked out from the old home address is out of date: look it up again next time
  if ("address" in body && user.location?.source !== "browser") delete user.location;
  user.updatedAt = new Date().toISOString();
  await putItem(T.users, user);
  return publicUser(user);
}

/** New QR link; the old one stops working. */
export async function resetShareId(userId) {
  const user = await getItem(T.users, { userId });
  if (user.shareId) await deleteItem(T.logins, { loginKey: `share:${user.shareId}` });
  user.shareId = newShareId();
  await putItem(T.logins, { loginKey: `share:${user.shareId}`, userId });
  await putItem(T.users, user);
  return publicUser(user);
}

/** What anyone with the QR code can see: an emergency medical card (no address, no login data). */
export async function publicCard(shareId) {
  const link = await getItem(T.logins, { loginKey: `share:${shareId}` });
  if (!link) throw httpError(404, "This medical card link is not valid any more.");
  const u = await getItem(T.users, { userId: link.userId });
  const [medicines, symptoms] = await Promise.all([listCurrentMedicines(u.userId), listSymptoms(u.userId)]);
  return {
    name: u.name, age: u.age, sex: u.sex, bloodGroup: u.bloodGroup,
    allergies: u.allergies, conditions: u.conditions, doctorName: u.doctorName,
    emergencyContactName: u.emergencyContactName, emergencyContactPhone: u.emergencyContactPhone,
    caregiverName: u.caregiverName, caregiverPhone: u.caregiverPhone,
    medicines: medicines.map((m) => ({ name: m.name, strength: m.strength, frequency: m.frequency, instructions: m.instructions, doctorName: m.doctorName, prescriptionDate: m.prescriptionDate })),
    recentSymptoms: symptoms.slice(0, 5),
    updatedAt: u.updatedAt || u.createdAt,
  };
}

// ---------- symptom log (3D body map) ----------
export async function addSymptom(userId, { part, kind, severity, note }) {
  part = String(part || "").trim().slice(0, 60);
  if (!part) throw httpError(400, "Please choose where it hurts");
  const s = {
    userId,
    symptomId: `${new Date().toISOString()}#${uuid().slice(0, 6)}`,
    part,
    kind: String(kind || "Pain").slice(0, 40),
    severity: Math.max(1, Math.min(10, parseInt(severity, 10) || 5)),
    note: String(note || "").trim().slice(0, 500),
    createdAt: new Date().toISOString(),
  };
  await putItem(T.symptoms, s);
  return s;
}

export async function listSymptoms(userId) {
  const items = await queryByUser(T.symptoms, userId);
  return items.sort((a, b) => b.symptomId.localeCompare(a.symptomId)).map(({ userId: _u, ...s }) => s);
}

export const deleteSymptom = (userId, symptomId) => deleteItem(T.symptoms, { userId, symptomId });
