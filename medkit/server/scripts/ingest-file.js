// Usage: npm run ingest -- ../samples/rx_old.png ../samples/rx_latest.png
import { readFile } from "fs/promises";
import path from "path";
import { ingestPrescription } from "../src/services/ingest.js";
import { config } from "../src/config.js";

const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".pdf": "application/pdf" };
const files = process.argv.slice(2);
if (!files.length) {
  console.log("Usage: npm run ingest -- <image> [more images]");
  process.exit(1);
}

for (const f of files) {
  const t0 = Date.now();
  console.log(`\n📄 ${f} ...`);
  const r = await ingestPrescription({
    userId: config.demoUserId,
    buffer: await readFile(f),
    mimeType: MIME[path.extname(f).toLowerCase()] || "image/png",
  });
  console.log(`   ${r.doctorName} | ${r.date} | ${r.status} | ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const m of r.medicines) console.log(`   💊 ${m.name} ${m.strength ?? ""} | ${m.frequency ?? ""} | ${m.instructions ?? ""} [${m.confidence}]`);
}
