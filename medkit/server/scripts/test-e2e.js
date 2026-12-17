// End-to-end test across all three apps (start them first: npm run dev at the repo root).
// Places an order through medKit, then plays the pharmacists (medShop API) and the rider (medBook API):
//   shop 1 -> can't deliver, shop 2 -> out of stock, shop 3 -> accepts, rider -> picks up -> on the way -> delivered.
// Usage: npm --prefix medkit/server run test:e2e
import { io } from "socket.io-client";
import { config } from "../src/config.js";

const KIT = `http://localhost:${config.port}`;
const SHOP = config.medshopUrl;
const BOOK = config.medbookUrl;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let token = "";
async function call(url, body, method = body ? "POST" : "GET") {
  const headers = {
    "Content-Type": "application/json",
    ...(token && url.startsWith(KIT) ? { Authorization: `Bearer ${token}` } : {}),
    ...(url.startsWith(BOOK) ? { "X-Partner-Key": config.partnerKey } : {}), // acting as the dispatch system
  };
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${url} -> ${r.status} ${d.error || ""}`);
  return d;
}

const health = await call(`${KIT}/api/health`);
const login = await call(`${KIT}/api/auth/login`, { email: config.demoEmail, password: config.demoPassword });
token = login.token;
const me = login.user;
console.log(`logged in as ${me.name}`);
// stand next to pharmacy 1, wherever the pharmacies are right now (they follow the patient's real location)
const shopsNow = await fetch(`${SHOP}/api/shops`, { headers: { "X-Partner-Key": config.partnerKey } }).then((r) => r.json());
const first = shopsNow.find((s) => s.shopId === "shop_1") || shopsNow[0];
await call(`${KIT}/api/me/location`, { lat: first.lat + 0.002, lng: first.lng + 0.002, accuracy: 20 });
console.log("medKit health:", JSON.stringify(health.partners));
if (!health.partners.medShop || !health.partners.medBook) throw new Error("medShop / medBook not running");

// Use a real medicine from the stored prescriptions
const [med] = await call(`${KIT}/api/search?q=thyroid`);
if (!med) throw new Error("No thyroid medicine stored. Run: npm run demo:reset");
console.log(`medicine: ${med.name} ${med.strength} (${med.medicineId})`);

// Listen to what the patient would hear
const updates = [];
const sock = io(KIT, { transports: ["websocket"] });
await new Promise((r) => sock.on("connect", r));
sock.emit("join", { room: `user:${me.userId}`, token });
sock.on("order:update", (u) => { updates.push(u); console.log(`  👵 [${u.status}] ${u.message}`); });
await sleep(300);

const order = await call(`${KIT}/api/orders`, { items: [{ medicineId: med.medicineId, quantity: 1 }] });
console.log("order:", order.orderId);

// Shops are asked nearest-first, so answer whichever shop currently has the request.
// shop 1 (nearest) is out of stock, shop 2 accepts
const answers = [{ inStock: false, canDeliver: true }, { inStock: true, canDeliver: true }];
// pharmacy owners sign in (demo accounts from medShop setup)
const ownerToken = {};
for (const email of ["citycare@gmail.com", "apollo@gmail.com"]) {
  const r = await call(`${SHOP}/api/auth/login`, { email, password: "123456" });
  ownerToken[r.shop.shopId] = r.token;
}
const asOwner = async (shopId, path, body) => {
  const r = await fetch(`${SHOP}${path}`, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken[shopId]}` }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json();
  if (!r.ok) throw new Error(`${path} -> ${r.status} ${d.error || ""}`);
  return d;
};
const shopIds = Object.keys(ownerToken);
const asked = new Set();
for (const answer of answers) {
  let pending;
  for (let i = 0; i < 40 && !pending; i++) {    // wait until a new shop received the request
    for (const shopId of shopIds) {
      if (asked.has(shopId)) continue;
      const reqs = await asOwner(shopId, "/api/owner/requests");
      pending = reqs.find((r) => r.orderId === order.orderId && r.state === "PENDING");
      if (pending) break;
    }
    if (!pending) await sleep(250);
  }
  if (!pending) throw new Error("no shop received the request");
  asked.add(pending.shopId);
  const r = await asOwner(pending.shopId, `/api/owner/requests/${pending.requestId}/answer`, { action: answer.inStock ? "available" : "unavailable" });
  const pics = r.items.filter((it) => it.imageUrl).length;
  console.log(`  🏪 ${pending.shopId} (${pending.distanceKm} km) answered ${JSON.stringify(answer)} -> ${r.state} | total ₹${r.total}, ${pics} image(s)`);
}

// Rider flow in medBook
let job;
for (let i = 0; i < 40 && !job; i++) {
  job = (await call(`${BOOK}/api/jobs`)).find((j) => j.orderId === order.orderId);
  if (!job) await sleep(250);
}
if (!job) throw new Error("medBook never received a delivery job");
console.log(`  🛵 job ${job.jobId} status ${job.status} rider ${job.riderName}`);
for (let i = 0, status = job.status; i < 6 && status !== "DELIVERED"; i++) {
  const j = await call(`${BOOK}/api/jobs/${job.jobId}/advance`, {}); // offer -> accept -> pickup -> on the way -> delivered
  status = j.status;
  console.log(`  🛵 rider -> ${j.status}`);
  await sleep(400);
}
await sleep(800);

const final = await call(`${KIT}/api/orders/${order.orderId}`);
const attempts = final.attempts.map((a) => a.outcome).join(",");
console.log(`\nmedKit order: ${final.status} | shop ${final.confirmedShopName} | total ₹${final.total} | attempts ${attempts} | delivery ${final.delivery?.status}`);
const ok = final.status === "DELIVERED" && attempts === "OUT_OF_STOCK,ACCEPTED"
  && updates.some((u) => u.status === "DELIVERED") && final.total > 0 && final.items.every((it) => it.imageUrl);
console.log(ok ? "\n✅ END-TO-END TEST PASSED" : "\n❌ END-TO-END TEST FAILED");
sock.close();
process.exit(ok ? 0 : 1);
