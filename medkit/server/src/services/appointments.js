// Doctor appointments: a ready-to-send WhatsApp message (patient details, reason, preferred time,
// current medicines) to the doctor's own WhatsApp number when we have it, else the clinic line.
// The patient presses Send in WhatsApp.
//
// "Your doctors": doctors the patient saved, plus the doctors on their prescriptions and earlier
// bookings, so a repeat appointment is one tap: most bookings are with a doctor already seen.
import crypto from "crypto";
import { config, table } from "../config.js";
import { getItem, setAttr, queryByUser } from "../db/repo.js";
import { getIO } from "../realtime/socket.js";
import { whatsappLink } from "./family.js";

const emit = (userId, a) => getIO().to(`user:${userId}`).emit("appointment:update", a);
const clean = (x, n) => String(x || "").replace(/\s+/g, " ").trim().slice(0, n);
const key = (name = "") => name.toLowerCase().replace(/^dr\.?\s*/, "").replace(/[^a-z]/g, "");
export const drName = (name = "") => (/^dr\.?\s/i.test(name) ? name.replace(/^dr\.?\s*/i, "Dr. ") : `Dr. ${name}`);
const httpError = (status, message) => Object.assign(new Error(message), { status });

/** Past appointment requests, newest first. */
export async function listAppointments(userId) {
  const u = await getItem(table("users"), { userId });
  return u?.appointments || [];
}

/**
 * The patient's doctors: saved ones first (most recently booked on top), then doctors found on
 * prescriptions or earlier bookings that are not saved yet.
 */
export async function listDoctors(userId, user) {
  const u = user || (await getItem(table("users"), { userId })) || {};
  const saved = (u.doctors || []).map((d) => ({ ...d, saved: true }));
  const known = new Set(saved.map((d) => key(d.name)));
  const found = [];
  const add = (name, extra) => {
    const k = key(name);
    if (!k || known.has(k)) return;
    known.add(k);
    found.push({ id: `found_${k}`, name: drName(clean(name, 60)), saved: false, ...extra });
  };
  const rxs = (await queryByUser(table("prescriptions"), userId).catch(() => [])).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  for (const rx of rxs) add(rx.doctorName, { clinic: rx.clinic || null, source: "prescription", lastSeen: rx.date || null });
  for (const a of u.appointments || []) add(a.doctor, { source: "booking", lastSeen: a.createdAt?.slice(0, 10) || null });
  if (u.doctorName) add(u.doctorName, { source: "profile" });
  saved.sort((a, b) => (b.lastBooked || b.createdAt || "").localeCompare(a.lastBooked || a.createdAt || ""));
  return [...saved, ...found];
}

/** Save a doctor (new, or an update of a saved one) with an optional WhatsApp number and clinic. */
export async function saveDoctor(userId, body = {}) {
  const user = (await getItem(table("users"), { userId })) || {};
  const name = clean(body.name, 60);
  if (name.replace(/^dr\.?\s*/i, "").length < 2) throw httpError(400, "Please enter the doctor's name");
  const phone = String(body.phone || "").replace(/\D/g, "").slice(-10);
  if (body.phone && phone.length !== 10) throw httpError(400, "The WhatsApp number must have 10 digits");
  const list = [...(user.doctors || [])];
  const i = list.findIndex((d) => d.id === body.id || key(d.name) === key(name));
  const doctor = {
    ...(i >= 0 ? list[i] : { id: `doc_${crypto.randomBytes(4).toString("hex")}`, createdAt: new Date().toISOString() }),
    name: drName(name),
    clinic: clean(body.clinic, 80) || null,
    speciality: clean(body.speciality, 40) || null,
    phone: phone || null,
  };
  if (i >= 0) list[i] = doctor; else list.push(doctor);
  await setAttr(table("users"), { userId }, "doctors", list.slice(0, 20));
  return doctor;
}

export async function deleteDoctor(userId, id) {
  const user = (await getItem(table("users"), { userId })) || {};
  await setAttr(table("users"), { userId }, "doctors", (user.doctors || []).filter((d) => d.id !== id));
  return { ok: true };
}

/** Which doctor a chat message means: one named in it, else the last one booked, else the latest prescription's. */
export async function pickDoctor(userId, text = "", user) {
  const doctors = await listDoctors(userId, user);
  const t = ` ${String(text).toLowerCase().replace(/[^a-z\s]/g, " ")} `;
  return doctors.find((d) => key(d.name).length > 2 && d.name.replace(/^dr\.?\s*/i, "").toLowerCase().split(/\s+/).some((w) => w.length > 2 && t.includes(` ${w} `)))
    || doctors[0] || null;
}

export async function bookAppointment(userId, { reason = "", when = "", doctor = "", doctorId = "", oneTime = null } = {}) {
  const user = (await getItem(table("users"), { userId })) || {};
  const doctors = await listDoctors(userId, user);
  // a one-time booking: details typed in for this request only, never added to "Your doctors"
  if (oneTime) {
    const name = clean(oneTime.name, 60);
    if (name.replace(/^dr\.?\s*/i, "").length < 2) throw httpError(400, "Please enter the doctor's name");
    const phone = String(oneTime.phone || "").replace(/\D/g, "").slice(-10);
    if (phone.length !== 10) throw httpError(400, "Please enter the doctor's 10-digit WhatsApp number");
    oneTime = { name: drName(name), clinic: clean(oneTime.clinic, 80) || null, phone, once: true };
  }
  // the doctor: chosen from the list, else a name typed in, else the one the reason mentions or the usual one
  let doc = oneTime || (doctorId && doctors.find((d) => d.id === doctorId))
    || (clean(doctor, 60) && (doctors.find((d) => key(d.name) === key(doctor)) || { name: drName(clean(doctor, 60)) }))
    || (await pickDoctor(userId, reason, user));

  // booking a doctor from a prescription (or typed in) saves them, so next time they are one tap away
  if (doc && !doc.saved && !doc.once) doc = { ...(await saveDoctor(userId, { name: doc.name, clinic: doc.clinic })), saved: true };

  const meds = (await queryByUser(table("medicines"), userId).catch(() => []))
    .sort((a, b) => (b.prescriptionDate || "").localeCompare(a.prescriptionDate || ""));
  const latest = meds.filter((m) => m.prescriptionDate === meds[0]?.prescriptionDate).slice(0, 6);
  const why = clean(reason, 200);
  const time = clean(when, 60);
  const address = user.location?.address || user.address || "";
  const to = doc?.phone || config.doctorWhatsapp; // the doctor's own WhatsApp if saved, else the clinic line

  const message = [
    "Doctor appointment request",
    doc && `Doctor: ${doc.name}${doc.clinic ? ` (${doc.clinic})` : ""}`,
    `Patient: ${user.name || "medKit user"}${user.age ? `, ${user.age} years` : ""}${user.sex ? `, ${user.sex}` : ""}`,
    user.phone && `Phone: ${user.phone}`,
    why && `Reason: ${why}`,
    `Preferred time: ${time || "Earliest available"}`,
    user.conditions && `Conditions: ${user.conditions}`,
    user.allergies && `Allergies: ${user.allergies}`,
    latest.length && `Current medicines: ${latest.map((m) => `${m.name} ${m.strength || ""}`.trim()).join(", ")}`,
    address && `Address: ${address}`,
    "Please reply with a time. Sent from medKit",
  ].filter(Boolean).join("\n");

  const a = {
    appointmentId: `apt_${crypto.randomBytes(4).toString("hex")}`,
    status: "REQUESTED",
    via: "whatsapp",
    to,
    doctorId: doc?.id || null,
    doctor: doc?.name || null,
    clinic: doc?.clinic || null,
    reason: why || null,
    when: time || "Earliest available",
    message,
    waLink: whatsappLink(to, message),
    createdAt: new Date().toISOString(),
  };
  // remember when this doctor was last booked, so they stay at the top of the list
  const fresh = (await getItem(table("users"), { userId })) || {};
  const savedDoctors = (fresh.doctors || []).map((d) => (doc && d.id === doc.id ? { ...d, lastBooked: a.createdAt } : d));
  await setAttr(table("users"), { userId }, "doctors", savedDoctors);
  await setAttr(table("users"), { userId }, "appointments", [a, ...(fresh.appointments || [])].slice(0, 10));
  emit(userId, a);
  return a;
}
