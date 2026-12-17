// Seeds the demo patient. (Shops live in medShop, riders in medBook.)
import { putItem } from "../src/db/repo.js";
import { config, table } from "../src/config.js";

const user = {
  userId: config.demoUserId,
  name: "Kamla Devi",
  age: 72,
  language: "en-IN",
  address: "B-12, Lajpat Nagar, New Delhi",
  caregiverName: "Amit",
  caregiverPhone: "+91-90000-00000",
};

await putItem(table("users"), user);
console.log("✅ user", user.name);
