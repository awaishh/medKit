// Medicines the partner pharmacies sell (from medShop's public catalogue), for orders of medicines
// that are NOT in the patient's prescriptions. The "used for" text comes from this fixed list,
// never from the language model.
import { config } from "../config.js";

let cache = { at: 0, items: [] };

export async function loadCatalog() {
  if (Date.now() - cache.at < 10 * 60 * 1000 && cache.items.length) return cache.items;
  try {
    const r = await fetch(`${config.medshopUrl}/api/catalog`, { signal: AbortSignal.timeout(4000) });
    const items = await r.json();
    if (Array.isArray(items)) cache = { at: Date.now(), items };
  } catch (e) {
    console.warn("catalogue not loaded:", e.message);
  }
  return cache.items;
}

// plain-words use of each kind of medicine
const USE = {
  "Fever & pain": "fever and body pain",
  Acidity: "acidity, gas and heartburn",
  Allergy: "allergies such as sneezing, a runny nose and itching",
  "Cough & cold": "cough and cold",
  Supplements: "vitamin and mineral support",
  Hydration: "replacing water and salts after loose motions or heat",
  "Eye care": "dry or irritated eyes",
  Thyroid: "thyroid problems",
  Diabetes: "diabetes (blood sugar)",
  "Blood pressure": "high blood pressure",
  Cholesterol: "high cholesterol",
  Heart: "heart protection",
  Antibiotic: "bacterial infections",
  Breathing: "asthma and breathing problems",
  "Women's care": "periods and personal hygiene",
  Stomach: "stomach problems",
  "First aid": "cuts, wounds and first aid",
  Skin: "skin problems",
};
// a few medicines need a more precise description than their category
const USE_BY_ID = {
  "otrivin-drops": "a blocked or runny nose",
  "volini-gel": "muscle and joint pain (rubbed on the skin)",
  "refresh-tears": "dry or irritated eyes",
  "benadryl-syrup": "cough",
  "ascoril-ls": "cough with phlegm",
  "whisper-xl": "periods", "stayfree-secure": "periods", "sofy-antibacteria": "heavy flow and overnight use during periods",
  "carefree-liners": "daily freshness between periods", "vwash-plus": "intimate hygiene", "meftal-spas": "period pain and stomach cramps",
  combiflam: "pain, toothache and fever", saridon: "headache", disprin: "headache and pain", "moov-spray": "back, muscle and joint pain (sprayed on the skin)",
  "vicks-vaporub": "a blocked nose and cold (rubbed on the chest)", strepsils: "a sore throat", sinarest: "cold with a runny or blocked nose", "honitus-syrup": "cough",
  "eno-sachet": "acidity and gas", gelusil: "acidity and heartburn", imodium: "loose motions", cyclopam: "stomach pain and cramps", "pudin-hara": "indigestion and gas",
  dulcolax: "constipation", "domstal-10": "vomiting and nausea", "uprise-d3": "low vitamin D", zincovit: "weakness and low vitamins", "revital-h": "daily energy and vitamins",
  "band-aid": "small cuts and wounds", "dettol-liquid": "cleaning cuts and wounds", "betadine-ointment": "cuts, wounds and minor burns", soframycin: "skin infections and wounds",
  boroline: "dry skin, cracked lips and heels", "candid-powder": "fungal skin infections and itching", "cotton-roll": "cleaning wounds and first aid", thermometer: "checking body temperature",
};
// these need a doctor's prescription in India, so we never order them without one
const RX_CATEGORIES = new Set(["Thyroid", "Diabetes", "Blood pressure", "Cholesterol", "Heart", "Antibiotic", "Breathing"]);
const RX_IDS = new Set(["montair-lc"]);

// words that describe the form, not the medicine ("eye drops", "nasal drops")
const FORM_WORDS = new Set(["drops", "syrup", "tablet", "tablets", "inhaler", "relief", "nasal", "complex", "sachet", "salts", "oral", "antacid", "spray", "cream", "ointment", "powder", "lozenges", "liquid", "chewable", "capsule", "vitamin", "sanitary", "liners", "adhesive", "bandages", "dissolving", "ayurvedic", "multivitamin", "fever"]);
const norm = (s = "") => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ");

/** Best catalogue match for what the user said ("order me dolo 650", "paracetamol chahiye"). */
export async function findInCatalog(text) {
  const t = ` ${norm(text)} `;
  const words = new Set(t.split(/\s+/).filter(Boolean));
  let best = null;
  for (const c of await loadCatalog()) {
    const brand = norm(c.brand).trim();
    const brandHit = brand.split(" ").every((w) => words.has(w)) || t.includes(` ${brand} `);
    const genericHit = norm(c.generic).split(" ").filter((w) => w.length > 4 && !FORM_WORDS.has(w)).some((w) => words.has(w));
    // everyday words for the product: "pads", "inhaler", "sore throat", "loose motions"
    const keywordHit = (c.keywords || []).some((k) => t.includes(` ${norm(k).trim()} `));
    if (!brandHit && !genericHit && !keywordHit) continue;
    const strengthHit = (c.strength.match(/\d+/) || [])[0] && words.has(c.strength.match(/\d+/)[0]);
    // the user said a strength ("500") and this pack is a different one ("250 mg"): a worse match
    const saidNumbers = [...words].filter((w) => /^\d+$/.test(w));
    const strengthMiss = saidNumbers.length && /\d/.test(c.strength) && !strengthHit;
    const score = (brandHit ? 3 : 0) + (genericHit ? 1 : 0) + (keywordHit ? 1.5 : 0) + (strengthHit ? 2 : 0) - (strengthMiss ? 2.5 : 0);
    if (!best || score > best.score) best = { c, score };
  }
  if (!best) return null;
  const c = best.c;
  return {
    ...c,
    use: USE_BY_ID[c.id] || USE[c.category] || c.category.toLowerCase(),
    rx: RX_CATEGORIES.has(c.category) || RX_IDS.has(c.id),
    label: `${c.brand} ${c.strength}`,
  };
}
