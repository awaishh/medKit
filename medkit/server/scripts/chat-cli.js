// Terminal chat with the running medKit server (start it first: npm run dev at the repo root).
// Interactive:   npm --prefix medkit/server run chat
// Scripted:      npm --prefix medkit/server run chat -- "I need my thyroid medicine" "yes, one strip"
import readline from "readline/promises";
import { config } from "../src/config.js";

const base = `http://localhost:${config.port}`;
const sessionId = `cli_${Date.now()}`;

// Log in as the demo patient
const login = await fetch(`${base}/api/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: config.demoEmail, password: config.demoPassword }),
}).then((r) => r.json());
if (!login.token) throw new Error(`Login failed: ${login.error}`);

async function ask(text) {
  const t0 = Date.now();
  const r = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${login.token}` },
    body: JSON.stringify({ sessionId, text }),
  });
  const d = await r.json();
  if (!r.ok) return console.log("❌", d.error);
  console.log(`🩺 ${d.reply}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  if (d.cards?.length) console.log("   cards:", d.cards.map((c) => `${c.name} ${c.strength ?? ""} [${c.doctorName}, ${c.prescriptionDate}]`).join(" | "));
  if (d.orderId) console.log("   order:", d.orderId);
}

const scripted = process.argv.slice(2);
if (scripted.length) {
  for (const t of scripted) {
    console.log(`\n👵 ${t}`);
    await ask(t);
  }
  process.exit(0);
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
console.log(`medKit chat → ${base}. Type "exit" to quit.`);
while (true) {
  const t = await rl.question("\n👵 ");
  if (!t || t.trim() === "exit") break;
  await ask(t);
}
rl.close();
process.exit(0);
