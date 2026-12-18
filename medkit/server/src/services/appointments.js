// Doctor appointments: a ready-to-send WhatsApp message (patient details, reason, preferred time,
// current medicines) to the clinic number. The patient presses Send in WhatsApp.
import crypto from "crypto";
import { config, table } from "../config.js";
import { getItem, setAttr, queryByUser } from "../db/repo.js";
import { getIO } from "../realtime/socket.js";
import { whatsappLink } from "./family.js";

const emit = (userId, a) => getIO().to(`user:${userId}`).emit("appointment:update", a);
const clean = (x, n) => String(x || "").replace(/\s+/g, " ").trim().slice(0, n);

/** Past appointment requests, newest first. */
export async function listAppointments(userId) {
  const u = await getItem(table("users"), { userId });
  return u?.appointments || [];
}

export async function bookAppointment(userId, { reason = "", when = "", doctor = "" } = {}) {
  const user = (await getItem(table("users"), { userId })) || {};
  const meds = (await queryByUser(table("medicines"), userId).catch(() => []))
    .sort((a, b) => (b.prescriptionDate || "").localeCompare(a.prescriptionDate || ""));
  // the doctor: asked for, else the one in the profile, else the one on the latest prescription
  const doc = clean(doctor, 60) || user.doctorName || meds[0]?.doctorName || "";
  const latest = meds.filter((m) => m.prescriptionDate === meds[0]?.prescriptionDate).slice(0, 6);
  const why = clean(reason, 200);
  const time = clean(when, 60);
  const address = user.location?.address || user.address || "";

  const message = [
    "Doctor appointment request",
    `Patient: ${user.name || "medKit user"}${user.age ? `, ${user.age} years` : ""}${user.sex ? `, ${user.sex}` : ""}`,
    user.phone && `Phone: ${user.phone}`,
    doc && `Doctor: ${/^dr\.?\s/i.test(doc) ? doc : `Dr. ${doc}`}`,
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
    to: config.doctorWhatsapp,
    doctor: doc || null,
    reason: why || null,
    when: time || "Earliest available",
    message,
    waLink: whatsappLink(config.doctorWhatsapp, message),
    createdAt: new Date().toISOString(),
  };
  await setAttr(table("users"), { userId }, "appointments", [a, ...(user.appointments || [])].slice(0, 10));
  emit(userId, a);
  return a;
}
