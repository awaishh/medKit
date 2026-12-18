// Keeps the patient's family in the loop: order and ambulance updates, and messages the patient asks
// the assistant to pass on. Email goes out through Amazon SES (automatic); every update also gets a
// WhatsApp link that opens a ready-to-send message (one tap, works without any setup).
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { config, table } from "../config.js";
import { getItem, setAttr } from "../db/repo.js";
import { getIO } from "../realtime/socket.js";

const ses = new SESv2Client({ region: config.region });
const LOG_SIZE = 30;

/** Who to tell: the emergency contact first, else the caregiver. */
export function familyContact(user) {
  const name = user.emergencyContactName || user.caregiverName;
  if (!name) return null;
  return {
    name,
    firstName: name.split(" ")[0],
    phone: user.emergencyContactName ? user.emergencyContactPhone : user.caregiverPhone,
    email: user.emergencyContactEmail || null,
  };
}

/** wa.me link with the message filled in (Indian numbers get the 91 country code). */
export function whatsappLink(phone, text) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10) digits = `91${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

async function sendEmail(to, subject, text) {
  if (!config.sesFrom) return { ok: false, reason: "Email is not set up (SES_FROM is empty)" };
  try {
    await ses.send(new SendEmailCommand({
      FromEmailAddress: `medKit <${config.sesFrom}>`,
      Destination: { ToAddresses: [to] },
      Content: { Simple: { Subject: { Data: subject, Charset: "UTF-8" }, Body: { Text: { Data: text, Charset: "UTF-8" } } } },
    }));
    return { ok: true };
  } catch (e) {
    // common in the SES sandbox: the recipient address isn't verified yet
    return { ok: false, reason: e.name === "MessageRejected" ? `SES rejected it: ${e.message}` : e.message };
  }
}

/**
 * Tell the family. kind: order | ambulance | message.
 * Respects the patient's "Send updates to family" setting, except for emergencies and messages they asked for.
 */
export async function notifyFamily(userId, { kind, subject, text, force = false }) {
  const user = await getItem(table("users"), { userId });
  if (!user) return null;
  const contact = familyContact(user);
  if (!contact) return { sent: false, reason: "No emergency contact in the profile" };
  if (!force && user.familyUpdates === "Off") return { sent: false, reason: "Family updates are turned off" };

  const body = `${text}\n\n— sent by medKit for ${user.name}`;
  const email = contact.email ? await sendEmail(contact.email, subject, body) : { ok: false, reason: "No email for the family contact" };
  const entry = {
    at: new Date().toISOString(),
    kind,
    to: contact.name,
    text,
    email: contact.email ? { to: contact.email, ok: email.ok, reason: email.reason } : null,
    whatsapp: contact.phone ? whatsappLink(contact.phone, `${text}\n— medKit for ${user.name}`) : null,
  };
  const log = [entry, ...(user.familyLog || [])].slice(0, LOG_SIZE);
  await setAttr(table("users"), { userId }, "familyLog", log);
  getIO().to(`user:${userId}`).emit("family:update", entry);
  if (!email.ok && contact.email) console.warn(`family email not sent: ${email.reason}`);
  return { sent: email.ok, ...entry };
}

export async function familyLog(userId) {
  const user = await getItem(table("users"), { userId });
  return { contact: user ? familyContact(user) : null, log: user?.familyLog || [], updates: user?.familyUpdates !== "Off" };
}
