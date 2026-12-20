// medShop medicine catalogue (demo prices in INR, per strip / pack).
// Images are generated into medShop/web/public/medicines/<id>.svg by `npm run images`.
export const CATALOG = [
  // patient's prescription medicines
  { id: "thyronorm-25", brand: "Thyronorm", strength: "25 mcg", generic: "Levothyroxine", form: "tablet", category: "Thyroid", pack: "120 tablets", price: 165, color: "#7b4fc9" },
  { id: "thyronorm-50", brand: "Thyronorm", strength: "50 mcg", generic: "Levothyroxine", form: "tablet", category: "Thyroid", pack: "120 tablets", price: 190, color: "#5b3aa8" },
  { id: "metformin-500", brand: "Metformin", strength: "500 mg", generic: "Metformin", form: "tablet", category: "Diabetes", pack: "10 tablets", price: 32, color: "#1f7fbf" },
  { id: "amlodipine-5", brand: "Amlodipine", strength: "5 mg", generic: "Amlodipine", form: "tablet", category: "Blood pressure", pack: "15 tablets", price: 45, color: "#c0392b" },
  { id: "shelcal-500", brand: "Shelcal", strength: "500 mg", generic: "Calcium + Vitamin D3", form: "tablet", category: "Supplements", pack: "15 tablets", price: 120, color: "#e67e22" },
  // common medicines
  { id: "dolo-650", brand: "Dolo", strength: "650 mg", generic: "Paracetamol", form: "tablet", category: "Fever & pain", pack: "15 tablets", price: 34, color: "#2471a3" },
  { id: "crocin-500", brand: "Crocin", strength: "500 mg", generic: "Paracetamol", form: "tablet", category: "Fever & pain", pack: "15 tablets", price: 28, color: "#d35400" },
  { id: "pan-40", brand: "Pan", strength: "40 mg", generic: "Pantoprazole", form: "tablet", category: "Acidity", pack: "15 tablets", price: 155, color: "#b7950b" },
  { id: "telma-40", brand: "Telma", strength: "40 mg", generic: "Telmisartan", form: "tablet", category: "Blood pressure", pack: "30 tablets", price: 230, color: "#117a65" },
  { id: "atorva-10", brand: "Atorva", strength: "10 mg", generic: "Atorvastatin", form: "tablet", category: "Cholesterol", pack: "15 tablets", price: 115, color: "#884ea0" },
  { id: "ecosprin-75", brand: "Ecosprin", strength: "75 mg", generic: "Aspirin", form: "tablet", category: "Heart", pack: "14 tablets", price: 6, color: "#cb4335" },
  { id: "glycomet-gp1", brand: "Glycomet GP", strength: "1 mg", generic: "Glimepiride + Metformin", form: "tablet", category: "Diabetes", pack: "15 tablets", price: 98, color: "#2e86c1" },
  { id: "losar-50", brand: "Losar", strength: "50 mg", generic: "Losartan", form: "tablet", category: "Blood pressure", pack: "10 tablets", price: 62, color: "#a93226" },
  { id: "azithral-500", brand: "Azithral", strength: "500 mg", generic: "Azithromycin", form: "tablet", category: "Antibiotic", pack: "5 tablets", price: 119, color: "#1abc9c" },
  { id: "augmentin-625", brand: "Augmentin", strength: "625 mg", generic: "Amoxicillin + Clavulanic acid", form: "tablet", category: "Antibiotic", pack: "10 tablets", price: 223, color: "#16a085" },
  { id: "cetirizine-10", brand: "Okacet", strength: "10 mg", generic: "Cetirizine", form: "tablet", category: "Allergy", pack: "10 tablets", price: 18, color: "#5dade2" },
  { id: "allegra-120", brand: "Allegra", strength: "120 mg", generic: "Fexofenadine", form: "tablet", category: "Allergy", pack: "10 tablets", price: 210, color: "#8e44ad" },
  { id: "montair-lc", brand: "Montair LC", strength: "10 mg", generic: "Montelukast + Levocetirizine", form: "tablet", category: "Allergy", pack: "10 tablets", price: 185, color: "#2874a6" },
  { id: "becosules", brand: "Becosules", strength: "Z", generic: "Vitamin B-complex + Zinc", form: "capsule", category: "Supplements", pack: "20 capsules", price: 50, color: "#e74c3c" },
  { id: "neurobion-forte", brand: "Neurobion Forte", strength: "B12", generic: "Vitamin B1, B6, B12", form: "tablet", category: "Supplements", pack: "30 tablets", price: 42, color: "#c0392b" },
  { id: "limcee-500", brand: "Limcee", strength: "500 mg", generic: "Vitamin C", form: "tablet", category: "Supplements", pack: "15 tablets", price: 25, color: "#f39c12" },
  { id: "omez-20", brand: "Omez", strength: "20 mg", generic: "Omeprazole", form: "capsule", category: "Acidity", pack: "20 capsules", price: 70, color: "#27ae60" },
  { id: "digene-syrup", brand: "Digene", strength: "200 ml", generic: "Antacid gel", form: "syrup", category: "Acidity", pack: "200 ml bottle", price: 135, color: "#48c9b0" },
  { id: "ascoril-ls", brand: "Ascoril LS", strength: "100 ml", generic: "Ambroxol + Levosalbutamol", form: "syrup", category: "Cough & cold", pack: "100 ml bottle", price: 118, color: "#e59866" },
  { id: "benadryl-syrup", brand: "Benadryl", strength: "150 ml", generic: "Diphenhydramine", form: "syrup", category: "Cough & cold", pack: "150 ml bottle", price: 125, color: "#c0392b" },
  { id: "otrivin-drops", brand: "Otrivin", strength: "0.1%", generic: "Xylometazoline nasal drops", form: "drops", category: "Cough & cold", pack: "10 ml", price: 99, color: "#3498db" },
  { id: "refresh-tears", brand: "Refresh Tears", strength: "0.5%", generic: "Carboxymethylcellulose eye drops", form: "drops", category: "Eye care", pack: "10 ml", price: 145, color: "#1f618d" },
  { id: "volini-gel", brand: "Volini", strength: "30 g", generic: "Diclofenac pain relief gel", form: "gel", category: "Fever & pain", pack: "30 g tube", price: 145, color: "#c0392b" },
  { id: "asthalin-inhaler", brand: "Asthalin", strength: "100 mcg", generic: "Salbutamol inhaler", form: "inhaler", category: "Breathing", pack: "200 doses", price: 160, color: "#2e86c1", keywords: ["inhaler", "asthma", "pump", "saans"] },
  // insulin (prescription only) and pen needles
  { id: "insulin-glargine", brand: "Insulin Glargine", strength: "100 IU/ml", generic: "Long-acting insulin", form: "pen", category: "Diabetes", pack: "3 ml pen", price: 720, color: "#6c3483", keywords: ["insulin", "glargine", "long acting insulin", "basal insulin", "night insulin", "sugar injection"] },
  { id: "insulin-aspart", brand: "Insulin Aspart", strength: "100 IU/ml", generic: "Rapid-acting insulin", form: "pen", category: "Diabetes", pack: "3 ml pen", price: 560, color: "#d35400", keywords: ["insulin", "aspart", "rapid acting insulin", "fast acting insulin", "mealtime insulin", "sugar injection"] },
  { id: "human-insulin-r", brand: "Human Insulin", strength: "40 IU/ml", generic: "Regular (short-acting) insulin", form: "vial", category: "Diabetes", pack: "10 ml vial", price: 165, color: "#1f618d", keywords: ["insulin", "regular insulin", "human insulin", "insulin vial", "sugar injection"] },
  { id: "pen-needles", brand: "Pen Needles", strength: "4 mm", generic: "Insulin pen needles", form: "pads", category: "Diabetes care", pack: "10 needles", price: 180, color: "#566573", keywords: ["pen needles", "insulin needles", "needles", "needle"] },
  { id: "ors-electral", brand: "Electral", strength: "21.8 g", generic: "Oral rehydration salts", form: "sachet", category: "Hydration", pack: "1 sachet", price: 22, color: "#f1c40f" },

  // ---- more everyday medicines ----
  // fever, pain and periods
  { id: "paracetamol-500", brand: "Paracetamol", strength: "500 mg", generic: "Paracetamol", form: "tablet", category: "Fever & pain", pack: "10 tablets", price: 15, color: "#2e86c1", keywords: ["fever", "bukhar", "headache"] },
  { id: "calpol-650", brand: "Calpol", strength: "650 mg", generic: "Paracetamol", form: "tablet", category: "Fever & pain", pack: "15 tablets", price: 32, color: "#c0392b" },
  { id: "combiflam", brand: "Combiflam", strength: "400/325 mg", generic: "Ibuprofen + Paracetamol", form: "tablet", category: "Fever & pain", pack: "20 tablets", price: 45, color: "#e74c3c", keywords: ["ibuprofen", "body pain", "toothache"] },
  { id: "saridon", brand: "Saridon", strength: "Triple action", generic: "Paracetamol + Propyphenazone + Caffeine", form: "tablet", category: "Fever & pain", pack: "10 tablets", price: 42, color: "#d35400", keywords: ["headache", "sar dard"] },
  { id: "disprin", brand: "Disprin", strength: "350 mg", generic: "Aspirin (dissolving)", form: "tablet", category: "Fever & pain", pack: "10 tablets", price: 12, color: "#2874a6" },
  { id: "meftal-spas", brand: "Meftal Spas", strength: "250/10 mg", generic: "Mefenamic acid + Dicyclomine", form: "tablet", category: "Women's care", pack: "10 tablets", price: 48, color: "#a93226", keywords: ["period pain", "cramps", "periods", "menstrual"] },
  { id: "moov-spray", brand: "Moov", strength: "80 g", generic: "Pain relief spray", form: "spray", category: "Fever & pain", pack: "80 g spray", price: 210, color: "#1e8449", keywords: ["back pain", "spray", "muscle pain"] },
  // women's care
  { id: "whisper-xl", brand: "Whisper Ultra", strength: "XL", generic: "Sanitary pads", form: "pads", category: "Women's care", pack: "15 pads", price: 199, color: "#8e44ad", keywords: ["pads", "pad", "sanitary", "napkin", "periods", "period", "whisper"] },
  { id: "stayfree-secure", brand: "Stayfree Secure", strength: "XL", generic: "Sanitary pads", form: "pads", category: "Women's care", pack: "18 pads", price: 165, color: "#c2185b", keywords: ["pads", "pad", "sanitary", "napkin", "stayfree"] },
  { id: "sofy-antibacteria", brand: "Sofy Antibacteria", strength: "XL", generic: "Sanitary pads (overnight)", form: "pads", category: "Women's care", pack: "14 pads", price: 220, color: "#d81b60", keywords: ["pads", "night pads", "overnight", "sofy"] },
  { id: "carefree-liners", brand: "Carefree", strength: "Regular", generic: "Panty liners", form: "pads", category: "Women's care", pack: "20 liners", price: 95, color: "#5dade2", keywords: ["liners", "panty liner"] },
  { id: "vwash-plus", brand: "VWash Plus", strength: "100 ml", generic: "Intimate hygiene wash", form: "syrup", category: "Women's care", pack: "100 ml bottle", price: 210, color: "#7d3c98", keywords: ["intimate wash", "hygiene"] },
  // cough, cold and throat
  { id: "vicks-vaporub", brand: "Vicks VapoRub", strength: "25 ml", generic: "Menthol + Camphor rub", form: "gel", category: "Cough & cold", pack: "25 ml jar", price: 160, color: "#1a5276", keywords: ["vicks", "blocked nose", "cold rub"] },
  { id: "strepsils", brand: "Strepsils", strength: "Honey lemon", generic: "Throat lozenges", form: "tablet", category: "Cough & cold", pack: "8 lozenges", price: 40, color: "#f39c12", keywords: ["sore throat", "throat", "gala kharab", "lozenges"] },
  { id: "sinarest", brand: "Sinarest", strength: "Tablet", generic: "Paracetamol + Phenylephrine + Chlorpheniramine", form: "tablet", category: "Cough & cold", pack: "10 tablets", price: 60, color: "#2471a3", keywords: ["cold", "sardi", "zukam", "runny nose"] },
  { id: "honitus-syrup", brand: "Honitus", strength: "100 ml", generic: "Ayurvedic cough syrup", form: "syrup", category: "Cough & cold", pack: "100 ml bottle", price: 110, color: "#b9770e", keywords: ["cough", "khansi", "dry cough"] },
  // breathing (inhalers)
  { id: "levolin-inhaler", brand: "Levolin", strength: "50 mcg", generic: "Levosalbutamol inhaler", form: "inhaler", category: "Breathing", pack: "200 doses", price: 175, color: "#117a65", keywords: ["inhaler", "asthma", "pump", "saans"] },
  { id: "budecort-inhaler", brand: "Budecort", strength: "200 mcg", generic: "Budesonide inhaler", form: "inhaler", category: "Breathing", pack: "200 doses", price: 390, color: "#884ea0", keywords: ["inhaler", "asthma", "steroid inhaler"] },
  { id: "seroflo-inhaler", brand: "Seroflo", strength: "250 mcg", generic: "Salmeterol + Fluticasone inhaler", form: "inhaler", category: "Breathing", pack: "120 doses", price: 540, color: "#6c3483", keywords: ["inhaler", "asthma", "copd"] },
  { id: "foracort-inhaler", brand: "Foracort", strength: "200 mcg", generic: "Formoterol + Budesonide inhaler", form: "inhaler", category: "Breathing", pack: "120 doses", price: 480, color: "#1f618d", keywords: ["inhaler", "asthma"] },
  // antibiotics
  { id: "azithromycin-250", brand: "Azithromycin", strength: "250 mg", generic: "Azithromycin", form: "tablet", category: "Antibiotic", pack: "6 tablets", price: 72, color: "#16a085" },
  { id: "azee-500", brand: "Azee", strength: "500 mg", generic: "Azithromycin", form: "tablet", category: "Antibiotic", pack: "3 tablets", price: 70, color: "#138d75" },
  { id: "mox-500", brand: "Mox", strength: "500 mg", generic: "Amoxicillin", form: "capsule", category: "Antibiotic", pack: "10 capsules", price: 85, color: "#d4ac0d" },
  { id: "cifran-500", brand: "Cifran", strength: "500 mg", generic: "Ciprofloxacin", form: "tablet", category: "Antibiotic", pack: "10 tablets", price: 95, color: "#2e86c1" },
  { id: "flagyl-400", brand: "Flagyl", strength: "400 mg", generic: "Metronidazole", form: "tablet", category: "Antibiotic", pack: "15 tablets", price: 25, color: "#cb4335" },
  { id: "doxy-100", brand: "Doxy-1", strength: "100 mg", generic: "Doxycycline", form: "capsule", category: "Antibiotic", pack: "10 capsules", price: 110, color: "#7d6608" },
  // stomach and digestion
  { id: "eno-sachet", brand: "Eno", strength: "5 g", generic: "Fruit salt antacid", form: "sachet", category: "Acidity", pack: "6 sachets", price: 54, color: "#2980b9", keywords: ["gas", "acidity", "eno"] },
  { id: "gelusil", brand: "Gelusil MPS", strength: "Tablet", generic: "Antacid chewable", form: "tablet", category: "Acidity", pack: "15 tablets", price: 30, color: "#17a589", keywords: ["acidity", "heartburn", "jalan"] },
  { id: "imodium", brand: "Imodium", strength: "2 mg", generic: "Loperamide", form: "capsule", category: "Stomach", pack: "6 capsules", price: 45, color: "#1abc9c", keywords: ["loose motions", "loose motion", "dast", "diarrhoea", "diarrhea"] },
  { id: "cyclopam", brand: "Cyclopam", strength: "Tablet", generic: "Dicyclomine + Paracetamol", form: "tablet", category: "Stomach", pack: "10 tablets", price: 50, color: "#8e44ad", keywords: ["stomach pain", "pet dard", "cramps"] },
  { id: "pudin-hara", brand: "Pudin Hara", strength: "10 capsules", generic: "Mint oil (Ayurvedic)", form: "capsule", category: "Stomach", pack: "10 capsules", price: 30, color: "#27ae60", keywords: ["indigestion", "gas", "pet dard"] },
  { id: "dulcolax", brand: "Dulcolax", strength: "5 mg", generic: "Bisacodyl", form: "tablet", category: "Stomach", pack: "10 tablets", price: 40, color: "#e67e22", keywords: ["constipation", "kabz"] },
  { id: "domstal-10", brand: "Domstal", strength: "10 mg", generic: "Domperidone", form: "tablet", category: "Stomach", pack: "10 tablets", price: 35, color: "#3498db", keywords: ["vomiting", "ulti", "nausea"] },
  // vitamins
  { id: "uprise-d3", brand: "Uprise D3", strength: "60K", generic: "Vitamin D3 (Cholecalciferol)", form: "capsule", category: "Supplements", pack: "4 capsules", price: 120, color: "#f4d03f", keywords: ["vitamin d", "vitamin d3"] },
  { id: "zincovit", brand: "Zincovit", strength: "Tablet", generic: "Multivitamin + Zinc", form: "tablet", category: "Supplements", pack: "15 tablets", price: 105, color: "#229954", keywords: ["multivitamin", "zinc", "weakness"] },
  { id: "revital-h", brand: "Revital H", strength: "Capsule", generic: "Multivitamin + Ginseng", form: "capsule", category: "Supplements", pack: "30 capsules", price: 330, color: "#c0392b", keywords: ["multivitamin", "energy", "weakness"] },
  // first aid and skin
  { id: "band-aid", brand: "Band-Aid", strength: "Assorted", generic: "Adhesive bandages", form: "pads", category: "First aid", pack: "20 strips", price: 60, color: "#e59866", keywords: ["bandage", "band aid", "plaster", "cut", "chot"] },
  { id: "dettol-liquid", brand: "Dettol", strength: "125 ml", generic: "Antiseptic liquid", form: "syrup", category: "First aid", pack: "125 ml bottle", price: 90, color: "#1e8449", keywords: ["antiseptic", "dettol", "wound"] },
  { id: "betadine-ointment", brand: "Betadine", strength: "20 g", generic: "Povidone-iodine ointment", form: "gel", category: "First aid", pack: "20 g tube", price: 125, color: "#784212", keywords: ["wound", "cut", "burn", "antiseptic cream"] },
  { id: "soframycin", brand: "Soframycin", strength: "30 g", generic: "Framycetin skin cream", form: "gel", category: "Skin", pack: "30 g tube", price: 80, color: "#2471a3", keywords: ["skin infection", "wound cream", "cut"] },
  { id: "boroline", brand: "Boroline", strength: "20 g", generic: "Antiseptic cream", form: "gel", category: "Skin", pack: "20 g tube", price: 45, color: "#196f3d", keywords: ["dry skin", "cracked heels", "lips"] },
  { id: "candid-powder", brand: "Candid", strength: "100 g", generic: "Clotrimazole dusting powder", form: "sachet", category: "Skin", pack: "100 g", price: 150, color: "#5b2c6f", keywords: ["fungal", "itching", "rash", "khujli"] },
  { id: "cotton-roll", brand: "Absorbent Cotton", strength: "100 g", generic: "Cotton wool roll", form: "pads", category: "First aid", pack: "100 g roll", price: 55, color: "#85929e", keywords: ["cotton", "rui"] },
  { id: "thermometer", brand: "Digital Thermometer", strength: "Fast read", generic: "Fever thermometer", form: "pads", category: "First aid", pack: "1 piece", price: 199, color: "#34495e", keywords: ["thermometer", "temperature check"] },
];

const norm = (s = "") => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Find the catalogue entry for an ordered item like {name: "Thyronorm", strength: "50 mcg"}. */
export function matchCatalog(name, strength) {
  const n = norm(name);
  const s = norm(strength);
  const byBrand = CATALOG.filter((c) => norm(c.brand) === n || norm(c.generic) === n);
  const exact = byBrand.find((c) => norm(c.strength) === s);
  if (exact || !s) return exact || byBrand[0] || null;
  // insulin is sold in one strength; a prescription often writes the dose ("12 units") where the strength goes
  if (byBrand.length === 1 && /units?|iu/i.test(strength) && /IU\/ml/.test(byBrand[0].strength)) return byBrand[0];
  return null;
}
