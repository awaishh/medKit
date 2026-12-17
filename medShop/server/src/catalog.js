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
  { id: "asthalin-inhaler", brand: "Asthalin", strength: "100 mcg", generic: "Salbutamol inhaler", form: "inhaler", category: "Breathing", pack: "200 doses", price: 160, color: "#2e86c1" },
  { id: "ors-electral", brand: "Electral", strength: "21.8 g", generic: "Oral rehydration salts", form: "sachet", category: "Hydration", pack: "1 sachet", price: 22, color: "#f1c40f" },
];

const norm = (s = "") => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Find the catalogue entry for an ordered item like {name: "Thyronorm", strength: "50 mcg"}. */
export function matchCatalog(name, strength) {
  const n = norm(name);
  const s = norm(strength);
  const byBrand = CATALOG.filter((c) => norm(c.brand) === n || norm(c.generic) === n);
  return byBrand.find((c) => norm(c.strength) === s) || (s ? null : byBrand[0]) || null;
}
