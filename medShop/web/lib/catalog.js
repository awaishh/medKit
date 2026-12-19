// Groups the catalogue's categories into the filter chips of the storefront.
export const CHIPS = [
  { key: "All", label: "All Medicines" },
  { key: "Pain Relief", label: "Pain Relief", cats: ["Fever & pain"] },
  { key: "Antibiotics", label: "Antibiotics", cats: ["Antibiotic"] },
  { key: "Diabetes & Heart", label: "Diabetes & Heart", cats: ["Diabetes", "Blood pressure", "Cholesterol", "Heart"] },
  { key: "Allergy & Cold", label: "Allergy & Cold", cats: ["Allergy", "Cough & cold", "Breathing"] },
  { key: "Vitamins", label: "Vitamins", cats: ["Supplements"] },
  { key: "Stomach", label: "Stomach & Hydration", cats: ["Acidity", "Hydration", "Stomach"] },
  { key: "Women", label: "Women's Care", cats: ["Women's care"] },
  { key: "FirstAid", label: "First Aid & Skin", cats: ["First aid", "Skin"] },
  { key: "Other", label: "Thyroid & Eye", cats: ["Thyroid", "Eye care"] },
];
export const chipOf = (category) => CHIPS.find((c) => c.cats?.includes(category))?.key || "Other";

export const LOW = 5;
export function stockState(qty = 0) {
  if (qty <= 0) return { key: "out", label: "Out of Stock", cls: "bg-rx-error-bg text-rx-error-ink" };
  if (qty <= LOW) return { key: "low", label: "Low Stock", cls: "bg-rx-warning-bg text-rx-warning-ink" };
  return { key: "in", label: "In Stock", cls: "bg-rx-success-bg text-rx-success-ink" };
}

export const sku = (index) => `SKU-${1042 + index * 23}`;
export const medName = (c) => `${c.brand} ${c.strength}`;
export const rupees = (n) => `₹${Number(n || 0).toFixed(2)}`;
