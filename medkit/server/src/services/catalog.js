// Medicines the partner pharmacies sell (from medShop's public catalogue), for orders of medicines
// that are NOT in the patient's prescriptions. The "used for" text comes from this fixed list,
// never from the language model.
import { config } from "../config.js";
import { needsEnglish, transliterateText } from "./english.js";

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
  "Diabetes care": "people with diabetes",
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
  "insulin-glargine": "diabetes (blood sugar), usually injected once a day at the same time",
  "insulin-aspart": "diabetes (blood sugar), injected just before meals",
  "human-insulin-r": "diabetes (blood sugar), injected about 30 minutes before meals",
  "pen-needles": "injecting insulin with an insulin pen",
  "band-aid": "small cuts and wounds", "dettol-liquid": "cleaning cuts and wounds", "betadine-ointment": "cuts, wounds and minor burns", soframycin: "skin infections and wounds",
  boroline: "dry skin, cracked lips and heels", "candid-powder": "fungal skin infections and itching", "cotton-roll": "cleaning wounds and first aid", thermometer: "checking body temperature",
};
// the same, in simple Hindi, for Hindi replies ("... के लिए ली जाती है")
const USE_HI = {
  "Fever & pain": "बुखार और बदन दर्द",
  Acidity: "एसिडिटी, गैस और सीने की जलन",
  Allergy: "छींक, बहती नाक और खुजली जैसी एलर्जी",
  "Cough & cold": "खाँसी और ज़ुकाम",
  Supplements: "विटामिन और मिनरल की कमी",
  Hydration: "दस्त या गर्मी के बाद पानी और नमक की कमी",
  "Eye care": "सूखी या जलन वाली आँखों",
  Thyroid: "थायरॉइड",
  Diabetes: "डायबिटीज़ (शुगर)",
  "Blood pressure": "हाई ब्लड प्रेशर",
  Cholesterol: "हाई कोलेस्ट्रॉल",
  Heart: "दिल की सुरक्षा",
  Antibiotic: "बैक्टीरिया के इन्फेक्शन",
  Breathing: "अस्थमा और साँस की तकलीफ़",
  "Women's care": "पीरियड्स और साफ़-सफ़ाई",
  "Diabetes care": "डायबिटीज़ के मरीज़ों",
  Stomach: "पेट की तकलीफ़",
  "First aid": "चोट, घाव और फ़र्स्ट एड",
  Skin: "त्वचा की तकलीफ़",
};
const USE_HI_BY_ID = {
  "otrivin-drops": "बंद या बहती नाक", "volini-gel": "मांसपेशियों और जोड़ों के दर्द (त्वचा पर लगाने)", "refresh-tears": "सूखी या जलन वाली आँखों",
  "benadryl-syrup": "खाँसी", "ascoril-ls": "बलगम वाली खाँसी",
  "whisper-xl": "पीरियड्स", "stayfree-secure": "पीरियड्स", "sofy-antibacteria": "पीरियड्स में ज़्यादा फ़्लो और रात",
  "carefree-liners": "पीरियड्स के बीच रोज़ की ताज़गी", "vwash-plus": "निजी साफ़-सफ़ाई", "meftal-spas": "पीरियड्स के दर्द और पेट की ऐंठन",
  combiflam: "दर्द, दाँत दर्द और बुखार", saridon: "सिर दर्द", disprin: "सिर दर्द और दर्द", "moov-spray": "कमर, मांसपेशियों और जोड़ों के दर्द (स्प्रे करने)",
  "vicks-vaporub": "बंद नाक और ज़ुकाम (छाती पर मलने)", strepsils: "गले की ख़राश", sinarest: "बहती या बंद नाक वाले ज़ुकाम", "honitus-syrup": "खाँसी",
  "eno-sachet": "एसिडिटी और गैस", gelusil: "एसिडिटी और सीने की जलन", imodium: "दस्त", cyclopam: "पेट दर्द और ऐंठन", "pudin-hara": "अपच और गैस",
  dulcolax: "कब्ज़", "domstal-10": "उल्टी और जी मिचलाने", "uprise-d3": "विटामिन D की कमी", zincovit: "कमज़ोरी और विटामिन की कमी", "revital-h": "रोज़ की ताक़त और विटामिन",
  "insulin-glargine": "डायबिटीज़ (शुगर), दिन में एक बार एक ही समय पर", "insulin-aspart": "डायबिटीज़ (शुगर), खाने से ठीक पहले",
  "human-insulin-r": "डायबिटीज़ (शुगर), खाने से लगभग 30 मिनट पहले", "pen-needles": "इंसुलिन पेन से इंजेक्शन लगाने",
  "band-aid": "छोटी चोट और घाव", "dettol-liquid": "चोट और घाव साफ़ करने", "betadine-ointment": "चोट, घाव और हल्की जलन", soframycin: "त्वचा के इन्फेक्शन और घाव",
  boroline: "रूखी त्वचा, फटे होंठ और एड़ियों", "candid-powder": "फ़ंगल इन्फेक्शन और खुजली", "cotton-roll": "घाव साफ़ करने और फ़र्स्ट एड", thermometer: "बुखार नापने",
};
// these need a doctor's prescription in India, so we never order them without one
const RX_CATEGORIES = new Set(["Thyroid", "Diabetes", "Blood pressure", "Cholesterol", "Heart", "Antibiotic", "Breathing"]);
const RX_IDS = new Set(["montair-lc"]);

// words that describe the form, not the medicine ("eye drops", "nasal drops")
const FORM_WORDS = new Set(["drops", "syrup", "tablet", "tablets", "inhaler", "relief", "nasal", "complex", "sachet", "salts", "oral", "antacid", "spray", "cream", "ointment", "powder", "lozenges", "liquid", "chewable", "capsule", "vitamin", "sanitary", "liners", "adhesive", "bandages", "dissolving", "ayurvedic", "multivitamin", "fever"]);
const norm = (s = "") => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ");

// consonants only ("dolo" and "dalo" -> "dl"): Hindi speech-to-text spells brand names in many ways
// English spelling is written the way it sounds first ("crocin" -> "krosin", "pharma" -> "farma")
const skeleton = (w) => w.replace(/c(?=[eiy])/g, "s").replace(/c|q/g, "k").replace(/ph/g, "f").replace(/x/g, "ks").replace(/w/g, "v")
  .replace(/[aeiouy]/g, "").replace(/(.)\1+/g, "$1");

// everyday Hindi words for products and problems -> the English words the catalogue uses
const HI_WORDS = [
  [/पैड्?स?|पैड्ज़|नैपकिन/g, "pads"], [/सैनिटरी/g, "sanitary"], [/इनहेलर|इन्हेलर|पंप/g, "inhaler"], [/इंसुलिन|इन्सुलिन/g, "insulin"],
  [/सिर ?दर्द|सर ?दर्द/g, "headache"], [/पेट ?दर्द/g, "stomach pain"], [/कमर ?दर्द/g, "back pain"], [/बदन ?दर्द/g, "body pain"],
  [/खाँसी|खांसी/g, "cough"], [/सर्दी|ज़ुकाम|जुकाम/g, "cold"], [/गला ख़राब|गला खराब|गले में ख़राश|गले में खराश/g, "sore throat"],
  [/गैस/g, "gas"], [/एसिडिटी|जलन/g, "acidity"], [/दस्त|लूज़ मोशन|लूज मोशन/g, "loose motions"], [/कब्ज़|कब्ज/g, "constipation"],
  [/उल्टी/g, "vomiting"], [/बुखार|बुख़ार/g, "fever"], [/थर्मामीटर/g, "thermometer"], [/पट्टी|बैंडेज/g, "bandage"], [/रुई|कॉटन/g, "cotton"],
  [/विटामिन ?डी/g, "vitamin d"], [/मल्टीविटामिन/g, "multivitamin"], [/कमज़ोरी|कमजोरी/g, "weakness"], [/खुजली/g, "itching"], [/सुई|नीडल/g, "needles"],
];

/** Best catalogue match for what the user said ("order me dolo 650", "paracetamol chahiye", "डोलो 650 चाहिए"). */
export async function findInCatalog(text) {
  // Hindi script is matched in English letters too ("डोलो" -> "dolo", "पैड्स" -> "pads")
  const hindi = HI_WORDS.reduce((s, [re, en]) => s.replace(re, ` ${en} `), String(text));
  const latin = needsEnglish(text) ? transliterateText(hindi) : "";
  const t = ` ${norm(`${text} ${latin}`)} `;
  const words = new Set(t.split(/\s+/).filter(Boolean));
  const hindiSkeletons = new Set(norm(latin).split(/\s+/).filter((w) => /[a-z]/.test(w)).map(skeleton).filter((k) => k.length >= 2));
  let best = null;
  for (const c of await loadCatalog()) {
    const brand = norm(c.brand).trim();
    const exactBrand = brand.split(" ").every((w) => words.has(w)) || t.includes(` ${brand} `);
    // a Hindi spelling that sounds like the brand counts only together with the brand's strength ("डालो 650")
    const strengthNo = (c.strength.match(/\d+/) || [])[0];
    const looseBrand = !exactBrand && strengthNo && words.has(strengthNo) && brand.split(" ").every((w) => skeleton(w).length >= 2 && hindiSkeletons.has(skeleton(w)));
    const brandHit = exactBrand || looseBrand;
    const genericHit = norm(c.generic).split(" ").filter((w) => w.length > 4 && !FORM_WORDS.has(w)).some((w) => words.has(w));
    // everyday words for the product: "pads", "inhaler", "sore throat", "loose motions"
    // a longer phrase ("mealtime insulin") is a better match than one word ("insulin")
    const keywordWords = Math.max(0, ...(c.keywords || []).filter((k) => t.includes(` ${norm(k).trim()} `)).map((k) => norm(k).trim().split(/\s+/).length));
    const keywordHit = keywordWords > 0;
    if (!brandHit && !genericHit && !keywordHit) continue;
    const strengthHit = (c.strength.match(/\d+/) || [])[0] && words.has(c.strength.match(/\d+/)[0]);
    // the user said a strength ("500") and this pack is a different one ("250 mg"): a worse match
    const saidNumbers = [...words].filter((w) => /^\d+$/.test(w));
    const strengthMiss = saidNumbers.length && /\d/.test(c.strength) && !strengthHit;
    const score = (brandHit ? 3 : 0) + (genericHit ? 1 : 0) + (keywordHit ? 1 + 0.5 * keywordWords : 0) + (strengthHit ? 2 : 0) - (strengthMiss ? 2.5 : 0);
    if (!best || score > best.score) best = { c, score };
  }
  if (!best) return null;
  const c = best.c;
  return {
    ...c,
    use: USE_BY_ID[c.id] || USE[c.category] || c.category.toLowerCase(),
    useHi: USE_HI_BY_ID[c.id] || USE_HI[c.category] || USE_BY_ID[c.id] || USE[c.category] || c.category.toLowerCase(),
    rx: RX_CATEGORIES.has(c.category) || RX_IDS.has(c.id),
    label: `${c.brand} ${c.strength}`,
  };
}
