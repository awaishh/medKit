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
};
// a few medicines need a more precise description than their category
const USE_BY_ID = {
  "otrivin-drops": "a blocked or runny nose",
  "volini-gel": "muscle and joint pain (rubbed on the skin)",
  "refresh-tears": "dry or irritated eyes",
  "benadryl-syrup": "cough",
  "ascoril-ls": "cough with phlegm",
};
// these need a doctor's prescription in India, so we never order them without one
const RX_CATEGORIES = new Set(["Thyroid", "Diabetes", "Blood pressure", "Cholesterol", "Heart", "Antibiotic", "Breathing"]);
const RX_IDS = new Set(["montair-lc"]);

// words that describe the form, not the medicine ("eye drops", "nasal drops")
const FORM_WORDS = new Set(["drops", "syrup", "tablet", "tablets", "inhaler", "relief", "nasal", "complex", "sachet", "salts", "oral", "antacid"]);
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
    if (!brandHit && !genericHit) continue;
    const strengthHit = (c.strength.match(/\d+/) || [])[0] && words.has(c.strength.match(/\d+/)[0]);
    const score = (brandHit ? 3 : 0) + (genericHit ? 1 : 0) + (strengthHit ? 2 : 0);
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
