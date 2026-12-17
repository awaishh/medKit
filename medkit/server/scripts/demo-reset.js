// Clears prescriptions, medicines and orders for the demo user.
// Add --ingest to re-ingest the sample prescriptions afterwards.
import { readFile } from "fs/promises";
import { fileURLToPath } from "url";
import { queryByUser, scanAll, deleteItem } from "../src/db/repo.js";
import { ingestPrescription } from "../src/services/ingest.js";
import { config, table } from "../src/config.js";

const userId = config.demoUserId;
for (const rx of await queryByUser(table("prescriptions"), userId)) await deleteItem(table("prescriptions"), { userId, rxId: rx.rxId });
for (const m of await queryByUser(table("medicines"), userId)) await deleteItem(table("medicines"), { userId, medicineId: m.medicineId });
for (const o of (await scanAll(table("orders"))).filter((o) => o.userId === userId)) await deleteItem(table("orders"), { orderId: o.orderId });
for (const s of await queryByUser(table("symptoms"), userId)) await deleteItem(table("symptoms"), { userId, symptomId: s.symptomId });
console.log("🧹 cleared prescriptions, medicines, orders and symptoms");

if (process.argv.includes("--ingest")) {
  for (const name of ["rx_old.png", "rx_latest.png"]) {
    const file = fileURLToPath(new URL(`../../../samples/${name}`, import.meta.url)); // repo-root/samples
    const r = await ingestPrescription({ userId, buffer: await readFile(file), mimeType: "image/png" });
    console.log(`📄 ${name}: ${r.medicines.length} medicines (${r.date})`);
  }
}
