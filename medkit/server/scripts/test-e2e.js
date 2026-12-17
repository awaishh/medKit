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

async function call(url, body, method = body ? "POST" : "GET") {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${url} -> ${r.status} ${d.error || ""}`);
  return d;
}

const health = await call(`${KIT}/api/health`);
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
sock.emit("join", { room: `user:${config.demoUserId}` });
sock.on("order:update", (u) => { updates.push(u); console.log(`  👵 [${u.status}] ${u.message}`); });
await sleep(300);

const order = await call(`${KIT}/api/orders`, { items: [{ medicineId: med.medicineId, quantity: 1 }] });
console.log("order:", order.orderId);

const answer = { shop_1: { inStock: true, canDeliver: false }, shop_2: { inStock: false, canDeliver: true }, shop_3: { inStock: true, canDeliver: true } };
for (const shopId of ["shop_1", "shop_2", "shop_3"]) {
  const requestId = `${order.orderId}__${shopId}`;
  for (let i = 0; i < 40; i++) {               // wait until medShop received the request
    const reqs = await call(`${SHOP}/api/shops/${shopId}/requests`);
    if (reqs.some((r) => r.requestId === requestId && r.state === "PENDING")) break;
    await sleep(250);
  }
  const r = await call(`${SHOP}/api/requests/${requestId}/respond`, answer[shopId]);
  console.log(`  🏪 ${shopId} answered ${JSON.stringify(answer[shopId])} -> ${r.state}`);
}

// Rider flow in medBook
let job;
for (let i = 0; i < 40 && !job; i++) {
  job = (await call(`${BOOK}/api/jobs`)).find((j) => j.orderId === order.orderId);
  if (!job) await sleep(250);
}
if (!job) throw new Error("medBook never received a delivery job");
console.log(`  🛵 job ${job.jobId} status ${job.status} rider ${job.riderName}`);
for (let i = 0; i < 3; i++) {
  const j = await call(`${BOOK}/api/jobs/${job.jobId}/advance`, {});
  console.log(`  🛵 rider -> ${j.status}`);
  await sleep(400);
}
await sleep(800);

const final = await call(`${KIT}/api/orders/${order.orderId}`);
const attempts = final.attempts.map((a) => a.outcome).join(",");
console.log(`\nmedKit order: ${final.status} | shop ${final.confirmedShopName} | attempts ${attempts} | delivery ${final.delivery?.status}`);
const ok = final.status === "DELIVERED" && attempts === "NO_DELIVERY,OUT_OF_STOCK,ACCEPTED" && updates.some((u) => u.status === "DELIVERED");
console.log(ok ? "\n✅ END-TO-END TEST PASSED" : "\n❌ END-TO-END TEST FAILED");
sock.close();
process.exit(ok ? 0 : 1);
