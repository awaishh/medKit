import { embed } from "../ai/index.js";
import { queryByUser } from "../db/repo.js";
import { config, table } from "../config.js";

const cosine = (a, b) => {
  let d = 0, na = 0, nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return d / (Math.sqrt(na) * Math.sqrt(nb) || 1);
};

/** Compact view of a medicine for the LLM and the UI. */
export const brief = (m) => ({
  medicineId: m.medicineId,
  name: m.name,
  genericName: m.genericName,
  conditionHint: m.conditionHint,
  strength: m.strength,
  form: m.form,
  dosage: m.dosage,
  frequency: m.frequency,
  instructions: m.instructions,
  durationDays: m.durationDays,
  doctorName: m.doctorName,
  prescriptionDate: m.prescriptionDate,
});

/** Small boost when words of the query literally appear (e.g. the brand name). */
function keywordBoost(query, text = "") {
  const t = text.toLowerCase();
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  return Math.min(0.15, words.filter((w) => t.includes(w)).length * 0.08);
}

// a match this close needs no shared word; below it, it does. Gemini's scores run higher than the
// local model's (unrelated medicines reach ~0.78), so it needs a higher bar.
const SURE = config.embedProvider === "gemini" ? 0.85 : 0.75;
// words that say nothing about which medicine is meant
const STOP = /^(tablets?|medicines?|medications?|meds?|pills?|capsules?|my|me|i|need|want|give|please|order|some|the|for|and|with|from|that|this|what|which|have|take|is|of|a|an|to|in|on|dawai|dawa|dawaai|goli|ki|ka|ke|mujhe|meri|mera|chahiye|wali|wala)$/;

export async function findMedicine(userId, query, { k = 3 } = {}) {
  const meds = (await queryByUser(table("medicines"), userId)).filter((m) => Array.isArray(m.embedding));
  if (!meds.length) return [];
  const qv = await embed(query);

  const scored = meds
    .map((m) => ({ m, score: cosine(qv, m.embedding) + keywordBoost(query, m.searchText) }))
    .sort((a, b) => b.score - a.score);

  // Keep only strong matches, close to the best one (avoids "cough syrup" -> random tablets).
  // A middling score also needs a real word in common ("sugar" in "blood sugar, diabetes"): without one,
  // "sugar tablet" scores ~0.6 against every medicine and would return them all.
  const words = query.toLowerCase().split(/[^a-z0-9\u0900-\u097f]+/).filter((w) => w.length >= 2 && !STOP.test(w));
  const shares = (m) => words.some((w) => (m.searchText || "").toLowerCase().includes(w));
  const eligible = scored.filter((s) => s.score >= config.ragMinScore && (s.score >= SURE || shares(s.m)));
  if (!eligible.length) return [];
  const top = eligible[0].score;
  const kept = eligible.filter((s) => s.score >= top - 0.07);

  // Group the same medicine across prescriptions; the latest prescription wins.
  const groups = new Map();
  for (const s of kept) {
    const key = (s.m.genericName || s.m.name).toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  const results = [...groups.values()].map((list) => {
    list.sort((a, b) => (b.m.prescriptionDate || "").localeCompare(a.m.prescriptionDate || ""));
    const [latest, ...older] = list;
    return {
      ...brief(latest.m),
      score: +latest.score.toFixed(3),
      previousVersions: older.map((o) => ({ strength: o.m.strength, doctorName: o.m.doctorName, prescriptionDate: o.m.prescriptionDate })),
    };
  });
  return results.sort((a, b) => b.score - a.score).slice(0, k);
}

export async function listCurrentMedicines(userId) {
  const meds = await queryByUser(table("medicines"), userId);
  if (!meds.length) return [];
  const latestDate = meds.map((m) => m.prescriptionDate).sort().at(-1);
  return meds.filter((m) => m.prescriptionDate === latestDate).map(brief);
}
