// Seeds the demo patient with a login (mobile 9000000001, PIN 1234) and a full profile.
// (Shops live in medShop, riders in medBook.)
import { putItem, getItem } from "../src/db/repo.js";
import { config, table } from "../src/config.js";
import { hashPassword, newShareId } from "../src/auth.js";

const existing = await getItem(table("users"), { userId: config.demoUserId });
const shareId = existing?.shareId || newShareId();

const user = {
  ...(existing || {}),
  userId: config.demoUserId,
  name: "Kamla Devi",
  phone: config.demoPhone,
  age: 72,
  sex: "Female",
  bloodGroup: "B+",
  language: "en-IN",
  address: "B-12, Lajpat Nagar, New Delhi",
  allergies: "Sulfa drugs",
  conditions: "Hypothyroidism, Type 2 diabetes, High blood pressure",
  doctorName: "Dr. S. Sharma",
  caregiverName: "Amit",
  caregiverPhone: "9000000002",
  emergencyContactName: "Amit (son)",
  emergencyContactPhone: "9000000002",
  shareId,
  createdAt: existing?.createdAt || new Date().toISOString(),
};

await putItem(table("users"), user);
await putItem(table("logins"), { loginKey: `phone:${config.demoPhone}`, userId: user.userId, passwordHash: hashPassword(config.demoPin) });
await putItem(table("logins"), { loginKey: `share:${shareId}`, userId: user.userId });
console.log(`✅ user ${user.name}: log in with ${config.demoPhone} / PIN ${config.demoPin}`);
