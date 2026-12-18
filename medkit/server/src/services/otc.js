// Common over-the-counter (OTC) products the assistant and the body check may suggest.
// All are in the medShop catalogue. Label doses only, always with "please consult your doctor".
export const OTC = [
  { name: "Dolo 650 mg", generic: "Paracetamol", for: "fever (bukhar, बुखार), headache (sar dard, सिर दर्द), body ache (badan dard), mild pain", note: "1 tablet up to 3 times a day, 6 hours apart; max 3 g a day" },
  { name: "Crocin 500 mg", generic: "Paracetamol", for: "fever (bukhar), headache (sar dard), mild pain", note: "1 tablet up to 4 times a day, 6 hours apart" },
  { name: "Volini Gel 30 g", generic: "Diclofenac gel", for: "muscle, joint, back, knee or neck pain (ghutne, kamar, gardan ka dard), sprain; applied on the skin, not for headache", note: "Apply a thin layer 3 times a day; not on broken skin" },
  { name: "Digene syrup", generic: "Antacid", for: "acidity, heartburn, gas (gas, khatti dakar, जलन), upper stomach discomfort", note: "10 ml after meals when needed" },
  { name: "Okacet 10 mg", generic: "Cetirizine", for: "allergy, sneezing (chheenk), runny nose (naak behna), itching (khujli), rash", note: "1 tablet at night; may cause sleepiness" },
  { name: "Otrivin 0.1% nasal drops", generic: "Xylometazoline", for: "blocked nose (naak band)", note: "2 drops per nostril up to twice a day, max 5 days" },
  { name: "Electral ORS", generic: "Oral rehydration salts", for: "loose motions (dast), dehydration, weakness from heat or vomiting (ulti)", note: "1 sachet in 1 litre of water, sip through the day" },
];

// Health conditions (from the profile) that rule an OTC product out, by generic name
const AVOID_WITH = {
  "Paracetamol": /liver|hepat|cirrhosis|alcohol/i,
  "Diclofenac gel": /kidney|renal|asthma|nsaid|aspirin|ibuprofen|diclofenac/i,
  "Xylometazoline": /blood pressure|hypertension|\bbp\b|heart|glaucoma|thyroid/i,
  "Antacid": /kidney|renal/i,
  "Cetirizine": /kidney|renal/i,
  "Oral rehydration salts": /kidney|renal|heart failure/i,
};

/** True if this product is fine with the patient's recorded allergies and conditions. */
export function otcSafeFor(user, o) {
  const allergy = String(user?.allergies || "").toLowerCase();
  if (allergy && allergy.includes(o.generic.toLowerCase().split(" ")[0])) return false;
  return !AVOID_WITH[o.generic]?.test(`${user?.conditions || ""} ${user?.allergies || ""}`);
}

/** The OTC list for this patient, unsafe ones removed. */
export const safeOtc = (user) => OTC.filter((o) => otcSafeFor(user, o));

// Matches any OTC brand or generic name in a reply (to make sure a doctor reminder follows it)
export const OTC_NAMES = new RegExp(
  `\\b(${[...new Set(OTC.flatMap((o) => [o.name.split(" ")[0], o.generic.split(" ")[0]]))].filter((w) => w !== "Oral").join("|")}|ORS)\\b`, "i");
