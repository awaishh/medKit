import { PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { v4 as uuid } from "uuid";
import { s3 } from "../aws/clients.js";
import { config, table } from "../config.js";
import { readPrescription, embed } from "../ai/index.js";
import { putItem, queryByUser } from "../db/repo.js";

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

/** Shrink big phone photos so local vision models stay fast. */
async function prepareImage(buffer, mimeType) {
  if (mimeType === "application/pdf") return { buffer, mimeType };
  try {
    const sharp = (await import("sharp")).default;
    const out = await sharp(buffer).rotate()
      .resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 }).toBuffer();
    return { buffer: out, mimeType: "image/jpeg" };
  } catch {
    return { buffer, mimeType };
  }
}

function normalizeDate(d) {
  if (!d || typeof d !== "string") return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const m = d.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/); // DD/MM/YYYY
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  return null;
}

const str = (v) => (v === null || v === undefined || v === "" || v === "null" ? undefined : String(v).trim());

// "Tab. Dolo 650 mg" with strength "650 mg" -> "Dolo" (shown as "Dolo 650 mg" with its strength)
function cleanName(name, strength) {
  let n = String(name).replace(/^\s*(tab|tabs|tablet|cap|caps|capsule|syp|syr|syrup|inj|oint|gel|drops?)\.?\s+/i, "").trim();
  if (strength) {
    const st = String(strength).trim();
    const esc = st.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    n = n.replace(new RegExp(`\\s*${esc}\\s*$`, "i"), "").trim() || n; // trailing copy of the strength
  }
  return n;
}

// Everyday words elderly patients use for common conditions (helps RAG match "sugar tablet" etc.)
const LAY_TERMS = [
  [/diabet|sugar|glucose|metformin|glycomet|glimepiride/i, "sugar, blood sugar, diabetes, madhumeh"],
  [/insulin|glargine|aspart|lispro|actrapid|lantus/i, "insulin, insulin injection, sugar injection, diabetes"],
  [/pressure|hypertens|\bbp\b|amlodipine|telmisartan|telma|losartan|losar/i, "BP, high blood pressure, heart, hypertension"],
  [/thyroid|levothyrox|thyronorm|eltroxin/i, "thyroid, thyroid tablet, hypothyroidism"],
  [/calcium|shelcal/i, "calcium, calcium tablet, vitamin D"],
  [/cholesterol|statin|atorva/i, "cholesterol, heart, lipid"],
  [/fever|paracetamol|dolo|crocin|calpol/i, "fever, temperature, headache, body ache, paracetamol"],
  [/acid|gastric|pantoprazole|\bpan\b|omeprazole|omez|digene/i, "acidity, gas, stomach, heartburn, acidity tablet"],
  [/allerg|cetirizine|okacet|fexofenadine|allegra|montelukast|montair|levocetirizine/i, "allergy, sneezing, runny nose, cold, allergy tablet"],
  [/cough|ascoril|benadryl|ambroxol/i, "cough, cough syrup, chest congestion"],
  [/antibiotic|infection|azithr|amoxicillin|augmentin/i, "antibiotic, infection, throat infection"],
  [/vitamin|limcee|becosules|neurobion|b-complex|multivitamin/i, "vitamin, vitamin tablet, supplement"],
  [/nasal|otrivin|xylometazoline/i, "nasal drops, nose drops, blocked nose"],
  [/gel|volini|diclofenac|ointment/i, "pain relief gel, muscle pain, sprain, apply on skin"],
];

// "1-0-1" style codes -> words, so answers are clear even if the model didn't expand them
const SLOT = ["morning", "afternoon", "night"];
export function expandFrequency(freq) {
  if (!freq) return freq;
  const m = String(freq).match(/^\s*(\d)\s*-\s*(\d)\s*-\s*(\d)\s*(.*)$/);
  if (!m) return freq;
  const doses = [m[1], m[2], m[3]].map(Number);
  const times = doses.map((d, i) => (d ? SLOT[i] : null)).filter(Boolean);
  const count = times.length;
  const word = count === 1 ? "once daily" : count === 2 ? "twice daily" : count === 3 ? "three times daily" : "as directed";
  const rest = m[4]?.trim();
  return `${word}${count ? ` (${times.join(", ")})` : ""}${rest ? `, ${rest}` : ""}`;
}

export function buildSearchText(m) {
  const about = `${m.name} ${m.genericName || ""} ${m.conditionHint || ""}`;
  const lay = LAY_TERMS.filter(([re]) => re.test(about)).map(([, words]) => words).join(", ");
  return [
    `${m.name}${m.genericName ? ` (${m.genericName})` : ""} ${m.strength || ""} ${m.form || ""}`.trim(),
    m.conditionHint ? `for ${m.conditionHint}.` : "",
    lay ? `Also called: ${lay}.` : "",
    [m.dosage, m.frequency, m.instructions].filter(Boolean).join(", "),
    `Prescribed by ${m.doctorName || "the doctor"} on ${m.prescriptionDate}.`,
  ].filter(Boolean).join(" ");
}

export async function ingestPrescription({ userId, buffer, mimeType }) {
  if (!EXT[mimeType]) throw new Error(`Unsupported file type ${mimeType}. Use JPG, PNG, WEBP or PDF.`);
  const fileId = uuid().slice(0, 8);
  const s3Key = `users/${userId}/rx/${fileId}.${EXT[mimeType]}`;

  // 1. Store the original file in Amazon S3
  await s3.send(new PutObjectCommand({ Bucket: config.bucket, Key: s3Key, Body: buffer, ContentType: mimeType }));

  // 2. Read it (OCR + structuring) with the vision model
  const img = await prepareImage(buffer, mimeType);
  const data = await readPrescription(img.buffer, img.mimeType);

  const date = normalizeDate(data.date) || new Date().toISOString().slice(0, 10);
  const rxId = `${date}#rx_${fileId}`;
  const doctorName = str(data.doctorName);

  // 3. Build medicine records + embeddings for RAG
  const meds = [];
  const list = Array.isArray(data.medicines) ? data.medicines : [];
  for (const [i, raw] of list.entries()) {
    const name = str(raw?.name) && cleanName(str(raw.name), str(raw.strength));
    if (!name) continue;
    const m = {
      userId,
      medicineId: `med_${fileId}_${i + 1}`,
      rxId,
      name,
      genericName: str(raw.genericName),
      conditionHint: str(raw.conditionHint),
      strength: str(raw.strength),
      form: str(raw.form),
      dosage: str(raw.dosage),
      frequency: expandFrequency(str(raw.frequency)),
      instructions: str(raw.instructions),
      durationDays: Number.isFinite(Number(raw.durationDays)) ? Number(raw.durationDays) : undefined,
      confidence: str(raw.confidence) || "medium",
      doctorName,
      prescriptionDate: date,
    };
    m.searchText = buildSearchText(m);
    m.embedding = await embed(m.searchText);
    m.embedProvider = config.embedProvider;
    meds.push(m);
  }

  const status = meds.some((m) => m.confidence === "low") || !meds.length ? "NEEDS_REVIEW" : "PROCESSED";
  const prescription = {
    userId, rxId, s3Key, date, doctorName,
    clinic: str(data.clinic), patientName: str(data.patientName),
    rawText: str(data.rawText) || "", status,
    createdAt: new Date().toISOString(),
  };

  // 4. Save to DynamoDB
  await putItem(table("prescriptions"), prescription);
  for (const m of meds) await putItem(table("medicines"), m);

  return { ...prescription, medicines: meds.map(publicMedicine) };
}

export const publicMedicine = ({ embedding, searchText, userId, ...m }) => m;

export async function listPrescriptions(userId) {
  const [rxs, meds] = await Promise.all([
    queryByUser(table("prescriptions"), userId),
    queryByUser(table("medicines"), userId),
  ]);
  return rxs
    .sort((a, b) => b.rxId.localeCompare(a.rxId))
    .map((rx) => ({ ...rx, medicines: meds.filter((m) => m.rxId === rx.rxId).map(publicMedicine) }));
}

export async function getFile(key) {
  const r = await s3.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
  return { body: Buffer.from(await r.Body.transformToByteArray()), contentType: r.ContentType };
}
