# medKit — Implementation Guide (phase by phase)

How to use this file: do **one phase per session**. Each phase has a **Goal**, the **steps**, key **code**, and a **✅ Done when** test. Tick it off in [PROGRESS.md](PROGRESS.md) before moving on.

> In a new Claude session, say: *"Read PLAN.md, ARCHITECTURE.md, PROGRESS.md and implement Phase N."*

All server code uses **ES modules** (`"type": "module"`), **AWS SDK for JavaScript v3** (S3, DynamoDB, Polly; region `ap-southeast-2`) and **`@google/genai`** for Gemini. Ollama is called over plain HTTP.

---

## Phase 0 — Setup
Follow [AWS_SETUP.md](AWS_SETUP.md) → "Remaining steps".

✅ **Done when:** `aws configure get region --profile medkit` prints `ap-southeast-2`, `node -v` is ≥ 20, and `server/.env` has your Gemini key. (Ollama is optional.)

---

## Phase 1 — Project skeleton + health check

### Steps
```cmd
cd d:\hackathon-winter-aws\server
npm init -y
npm i express cors dotenv multer socket.io uuid @aws-sdk/client-s3 @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb @aws-sdk/client-polly @google/genai
npm i -D nodemon
```
`server/.env` already exists. Add these to `server/package.json`:
```json
{
  "type": "module",
  "scripts": {
    "dev": "nodemon src/index.js",
    "check": "node scripts/check.js",
    "db:create": "node scripts/create-tables.js",
    "db:seed": "node scripts/seed.js",
    "ingest": "node scripts/ingest-file.js",
    "reembed": "node scripts/reembed.js",
    "chat": "node scripts/chat-cli.js"
  }
}
```

### `src/config.js`
```js
import "dotenv/config";
const e = process.env;
export const config = {
  region: e.AWS_REGION || "ap-southeast-2",
  bucket: e.S3_BUCKET,
  tablePrefix: e.DDB_TABLE_PREFIX || "medkit_",
  llmProvider: e.LLM_PROVIDER || "gemini",
  ocrProvider: e.OCR_PROVIDER || "gemini",
  embedProvider: e.EMBED_PROVIDER || "gemini",
  embedDims: Number(e.EMBED_DIMENSIONS || 768),
  geminiKey: e.GEMINI_API_KEY,
  geminiChatModel: e.GEMINI_CHAT_MODEL || "gemini-2.5-flash",
  geminiEmbedModel: e.GEMINI_EMBED_MODEL || "gemini-embedding-001",
  ollamaUrl: e.OLLAMA_URL || "http://localhost:11434",
  ollamaChatModel: e.OLLAMA_CHAT_MODEL || "qwen3:8b",
  ollamaVisionModel: e.OLLAMA_VISION_MODEL || "qwen2.5vl:7b",
  ollamaEmbedModel: e.OLLAMA_EMBED_MODEL || "nomic-embed-text",
  pollyVoice: e.POLLY_VOICE_ID || "Kajal",
  pollyEngine: e.POLLY_ENGINE || "neural",
  pollyLang: e.POLLY_LANGUAGE || "en-IN",
  port: Number(e.PORT || 4000),
  webOrigin: e.WEB_ORIGIN || "http://localhost:5173",
  shopTimeoutSec: Number(e.SHOP_TIMEOUT_SECONDS || 60),
  demoUserId: e.DEMO_USER_ID || "user_kamla",
};
export const table = (name) => `${config.tablePrefix}${name}`;
```

### `src/aws/clients.js`
```js
import { S3Client } from "@aws-sdk/client-s3";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { PollyClient } from "@aws-sdk/client-polly";
import { config } from "../config.js";

const region = config.region; // credentials come from AWS_PROFILE=medkit automatically
export const s3 = new S3Client({ region });
export const ddbRaw = new DynamoDBClient({ region });
export const ddb = DynamoDBDocumentClient.from(ddbRaw, { marshallOptions: { removeUndefinedValues: true } });
export const polly = new PollyClient({ region });
```

### `src/ai/util.js`
```js
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function withRetry(fn, tries = 4) {           // handles Gemini 429 / 503
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) {
      const code = e.status ?? e.code;
      if (i >= tries - 1 || ![429, 500, 503].includes(code)) throw e;
      await sleep(2000 * 2 ** i);
    }
  }
}
export function parseJson(text) {
  const s = text.indexOf("{"), e = text.lastIndexOf("}");
  return JSON.parse(text.slice(s, e + 1));
}
export const stripThinking = (t = "") => t.replace(/<think(ing)?>[\s\S]*?<\/think(ing)?>/g, "").trim();
```

### `scripts/check.js`: tests each service, prints ✅/❌
```js
import { HeadBucketCommand } from "@aws-sdk/client-s3";
import { ListTablesCommand } from "@aws-sdk/client-dynamodb";
import { SynthesizeSpeechCommand } from "@aws-sdk/client-polly";
import { GoogleGenAI } from "@google/genai";
import { s3, ddbRaw, polly } from "../src/aws/clients.js";
import { config } from "../src/config.js";

const check = async (name, fn) => {
  try { console.log(`✅ ${name}`, (await fn()) ?? ""); }
  catch (e) { console.log(`❌ ${name}: ${e.name ?? ""} ${e.message}`); }
};
const ai = new GoogleGenAI({ apiKey: config.geminiKey });

console.log(`Region: ${config.region}`);
await check("S3 bucket", () => s3.send(new HeadBucketCommand({ Bucket: config.bucket })).then(() => config.bucket));
await check("DynamoDB", () => ddbRaw.send(new ListTablesCommand({})).then((r) => r.TableNames));
await check("Polly", async () => {
  const r = await polly.send(new SynthesizeSpeechCommand({ Text: "Hello from medKit", VoiceId: config.pollyVoice, Engine: config.pollyEngine, OutputFormat: "mp3" }));
  return `${(await r.AudioStream.transformToByteArray()).length} bytes of audio`;
});
await check("Gemini chat", async () => (await ai.models.generateContent({ model: config.geminiChatModel, contents: "Reply with just: OK" })).text.trim());
await check("Gemini embeddings", async () => {
  const r = await ai.models.embedContent({ model: config.geminiEmbedModel, contents: "thyroid tablet", config: { outputDimensionality: config.embedDims } });
  return `dims=${r.embeddings[0].values.length}`;
});
await check("Ollama (optional)", async () => {
  const r = await fetch(`${config.ollamaUrl}/api/tags`);
  return (await r.json()).models.map((m) => m.name).join(", ");
});
```

### Minimal `src/index.js`
```js
import express from "express";
import cors from "cors";
import http from "http";
import { config } from "./config.js";
import { initSocket } from "./realtime/socket.js";

const app = express();
app.use(cors({ origin: config.webOrigin }));
app.use(express.json());
app.get("/api/health", (_, res) => res.json({ ok: true, region: config.region, llm: config.llmProvider }));

const server = http.createServer(app);
initSocket(server);   // Phase 6 fills this in; for now it can just create the io server
server.listen(config.port, () => console.log(`medKit server on :${config.port}`));
```

✅ **Done when:** `npm run check` shows ✅ for S3, DynamoDB (empty list), Polly, Gemini chat and Gemini embeddings (`dims=768`). Ollama shows ✅ only if installed; ❌ is fine otherwise. Also, `npm run dev` → http://localhost:4000/api/health returns `ok:true`.

---

## Phase 2 — Database tables + seed data

### `scripts/create-tables.js`
```js
import { CreateTableCommand, waitUntilTableExists } from "@aws-sdk/client-dynamodb";
import { ddbRaw } from "../src/aws/clients.js";
import { table } from "../src/config.js";

const defs = [
  { name: "users", pk: "userId" },
  { name: "prescriptions", pk: "userId", sk: "rxId" },
  { name: "medicines", pk: "userId", sk: "medicineId" },
  { name: "shops", pk: "shopId" },
  { name: "orders", pk: "orderId" },
];
for (const d of defs) {
  const TableName = table(d.name);
  const KeySchema = [{ AttributeName: d.pk, KeyType: "HASH" }];
  const AttributeDefinitions = [{ AttributeName: d.pk, AttributeType: "S" }];
  if (d.sk) { KeySchema.push({ AttributeName: d.sk, KeyType: "RANGE" }); AttributeDefinitions.push({ AttributeName: d.sk, AttributeType: "S" }); }
  try {
    await ddbRaw.send(new CreateTableCommand({ TableName, KeySchema, AttributeDefinitions, BillingMode: "PAY_PER_REQUEST" }));
    await waitUntilTableExists({ client: ddbRaw, maxWaitTime: 60 }, { TableName });
    console.log("created", TableName);
  } catch (e) {
    if (e.name === "ResourceInUseException") console.log("exists", TableName); else throw e;
  }
}
```

### `scripts/seed.js`
```js
// users: { userId:"user_kamla", name:"Kamla Devi", age:72, language:"en-IN",
//          address:"B-12, Lajpat Nagar, Delhi", caregiverName:"Amit", caregiverPhone:"+91-XXXXXXXXXX" }
// shops:
//  { shopId:"shop_1", name:"City Care Pharmacy",  priority:1, etaMins:30, autoMode:false, inventory:{ "thyronorm 50 mcg":10, "metformin 500 mg":50 } }
//  { shopId:"shop_2", name:"Winter Well Chemist", priority:2, etaMins:35, autoMode:false, inventory:{ "metformin 500 mg":20 } }
//  { shopId:"shop_3", name:"Apollo Medicos",      priority:3, etaMins:40, autoMode:false, inventory:{ "thyronorm 50 mcg":40, "amlodipine 5 mg":30 } }
// PutCommand (from @aws-sdk/lib-dynamodb) for each
```

### `src/db/repo.js`
`putItem(tableName, item)`, `getItem(tableName, key)`, `queryByUser(tableName, userId)` (`KeyConditionExpression: "userId = :u"`), `scanAll(tableName)`, `updateOrder(orderId, patch)`, using `PutCommand`, `GetCommand`, `QueryCommand`, `ScanCommand` and `UpdateCommand` from `@aws-sdk/lib-dynamodb`.

✅ **Done when:** `npm run db:create && npm run db:seed` succeeds, and in the console (region **Sydney**) DynamoDB → Tables → `medkit_shops` → **Explore items** shows the 3 shops.

---

## Phase 3 — Prescription ingestion (S3 → Gemini vision → DynamoDB)

### Sample prescriptions (create them yourself)
Type them in Word/Google Docs/Canva and export as PNG, or handwrite and photograph. Save to `samples/`.

**`samples/rx_old.png`**
```
Dr. R. Mehta, MD (Medicine)        City Clinic, Delhi
Date: 10/05/2026
Patient: Kamla Devi   Age: 72 F
Rx
1. Tab. Thyronorm 25 mcg     1-0-0   before breakfast   x 90 days
2. Tab. Metformin 500 mg     1-0-1   after meals        x 90 days
```
**`samples/rx_latest.png`**
```
Dr. S. Sharma, MD (Endocrinology)   Life Hospital, Delhi
Date: 02/11/2026
Patient: Kamla Devi   Age: 72 F
Rx
1. Tab. Thyronorm 50 mcg     1-0-0   empty stomach, before breakfast  x 30 days
2. Tab. Metformin 500 mg     1-0-1   after meals                      x 30 days
3. Tab. Amlodipine 5 mg      0-0-1   at night                         x 30 days
4. Tab. Shelcal (Calcium+D3) 0-1-0   after lunch                      x 30 days
```

### The extraction prompt: `src/ai/prompts.js`
```js
export const EXTRACT_PROMPT = `
You are reading a photo of an Indian medical prescription.
Return ONLY valid JSON (no markdown) in exactly this shape:
{
  "rawText": string,                    // all text you can read, line by line
  "doctorName": string|null, "clinic": string|null,
  "date": "YYYY-MM-DD"|null,            // Indian DD/MM/YYYY -> convert
  "patientName": string|null,
  "medicines": [{
    "name": string,                     // brand as written, e.g. "Thyronorm"
    "genericName": string|null,         // e.g. "Levothyroxine"
    "conditionHint": string|null,       // plain words, e.g. "thyroid"
    "strength": string|null,            // "50 mcg"
    "form": "tablet"|"capsule"|"syrup"|"injection"|"other",
    "dosage": string|null,              // "1 tablet"
    "frequency": string|null,           // expand 1-0-1 -> "twice daily (morning and night)"
    "instructions": string|null,        // "before breakfast"
    "durationDays": number|null,
    "confidence": "high"|"medium"|"low" // how sure you are you read it correctly
  }]
}
If unsure about a field use null. Never invent medicines that are not on the page.`;
```

### `src/ai/gemini.js` (OCR + embeddings; the agent part comes in Phase 5)
```js
import { GoogleGenAI } from "@google/genai";
import { config } from "../config.js";
import { EXTRACT_PROMPT } from "./prompts.js";
import { withRetry, parseJson } from "./util.js";

const ai = new GoogleGenAI({ apiKey: config.geminiKey });

export async function readPrescription(buffer, mimeType) {   // image/jpeg, image/png, application/pdf
  const res = await withRetry(() => ai.models.generateContent({
    model: config.geminiChatModel,
    contents: [{ role: "user", parts: [
      { inlineData: { mimeType, data: buffer.toString("base64") } },
      { text: EXTRACT_PROMPT },
    ] }],
    config: { responseMimeType: "application/json", temperature: 0 },
  }));
  return parseJson(res.text);
}

export async function embed(text) {
  const r = await withRetry(() => ai.models.embedContent({
    model: config.geminiEmbedModel, contents: text,
    config: { outputDimensionality: config.embedDims },
  }));
  return r.embeddings[0].values;
}
```

### `src/ai/ollama.js` (local backup, same functions)
```js
import { config } from "../config.js";
import { EXTRACT_PROMPT } from "./prompts.js";
import { parseJson } from "./util.js";

export async function post(path, body) {
  const r = await fetch(`${config.ollamaUrl}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`Ollama ${r.status}: ${await r.text()}`);
  return r.json();
}

export async function readPrescription(buffer) {             // images only (no PDF)
  const r = await post("/api/chat", {
    model: config.ollamaVisionModel, stream: false, format: "json", options: { temperature: 0 },
    messages: [{ role: "user", content: EXTRACT_PROMPT, images: [buffer.toString("base64")] }],
  });
  return parseJson(r.message.content);
}

export async function embed(text) {
  const r = await post("/api/embed", { model: config.ollamaEmbedModel, input: text });
  return r.embeddings[0];                                    // nomic-embed-text = 768 dims
}
```

### `src/ai/index.js`: the switch
```js
import { config } from "../config.js";
import * as gemini from "./gemini.js";
import * as ollama from "./ollama.js";

const pick = (p) => (p === "ollama" ? ollama : gemini);
export const readPrescription = (buf, mime) => pick(config.ocrProvider).readPrescription(buf, mime);
export const embed = (text) => pick(config.embedProvider).embed(text);
export const runTurn = (args) => pick(config.llmProvider).runTurn(args);   // added in Phase 5
```

### `src/services/ingest.js`: the pipeline
1. Upload the file to S3 at key `users/{userId}/rx/{uuid}.{ext}` (`PutObjectCommand`).
2. `data = await readPrescription(buffer, mimeType)`
3. `rxId = \`${data.date ?? today}#rx_${uuid().slice(0,8)}\``
4. For each medicine:
   `searchText = "Thyronorm (Levothyroxine) 50 mcg tablet for thyroid. 1 tablet once daily morning before breakfast. Prescribed by Dr. S. Sharma on 2026-11-02."`
   `embedding = await embed(searchText)`. Store `embedProvider: config.embedProvider` too.
5. Put the prescription item (`rawText`, `s3Key`, `status`: `NEEDS_REVIEW` if any medicine has `confidence:"low"`, else `PROCESSED`) and the medicine items into DynamoDB.
6. Return `{ rxId, ...data }`.

Routes: `POST /api/prescriptions` (multer memory storage, field `file`, max 8 MB) and `GET /api/prescriptions`.
CLI: `scripts/ingest-file.js` → `npm run ingest -- ../samples/rx_latest.png`.
`scripts/reembed.js`: for every medicine, recompute `embedding` from `searchText` with the current `EMBED_PROVIDER`.

✅ **Done when:** ingesting both samples prints the read text + JSON; DynamoDB `medkit_medicines` has 6 items, each with a 768-number `embedding`; S3 has 2 files under `users/user_kamla/rx/`.

---

## Phase 4 — RAG retrieval

### `src/services/rag.js`
```js
import { embed } from "../ai/index.js";
import { queryByUser } from "../db/repo.js";
import { table } from "../config.js";

const cosine = (a, b) => { let d = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return d / (Math.sqrt(na) * Math.sqrt(nb)); };
const strip = ({ embedding, searchText, ...m }) => m;

export async function findMedicine(userId, query, { k = 3, minScore = 0.35 } = {}) {
  const qv = await embed(query);
  const meds = await queryByUser(table("medicines"), userId);
  const scored = meds.map((m) => ({ ...m, score: cosine(qv, m.embedding) }))
                     .filter((m) => m.score >= minScore)
                     .sort((a, b) => b.score - a.score);
  const groups = new Map();
  for (const m of scored) {
    const key = (m.genericName || m.name).toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  const results = [...groups.values()].map((list) => {
    list.sort((a, b) => (b.prescriptionDate || "").localeCompare(a.prescriptionDate || ""));
    const [latest, ...older] = list;
    return { ...strip(latest), score: +latest.score.toFixed(3),
             previousVersions: older.map((o) => ({ strength: o.strength, doctorName: o.doctorName, prescriptionDate: o.prescriptionDate })) };
  });
  return results.sort((a, b) => b.score - a.score).slice(0, k);
}

export async function listCurrentMedicines(userId) {
  const meds = await queryByUser(table("medicines"), userId);
  const latestDate = meds.map((m) => m.prescriptionDate).sort().at(-1);
  return meds.filter((m) => m.prescriptionDate === latestDate).map(strip);
}
```
Debug route: `GET /api/debug/search?q=thyroid`.

✅ **Done when:** `q=thyroid` → **Thyronorm 50 mcg** (Dr. Sharma, 2026-11-02) with `previousVersions` [25 mcg]; `q=sugar` → Metformin; `q=BP` → Amlodipine. Tune `minScore` if results are empty or noisy.

---

## Phase 5 — Agent with tools (text first)

### `src/agent/prompt.js`
```js
export const systemPrompt = (user) => `
You are medKit, a warm, patient voice assistant for ${user.name}, age ${user.age}.
Today is ${new Date().toISOString().slice(0, 10)}.
STYLE: very short sentences, simple words, one question at a time. Replies are spoken aloud: no markdown, lists or emojis.
SAFETY RULES (must follow):
1. Only mention medicine names, strengths and doses that came from a tool result. Never guess.
2. Always cite: "In your prescription from <doctor> dated <date in words>...".
3. If previousVersions have a different strength, say the latest prescription is being used.
4. If nothing is found, say so kindly and suggest asking ${user.caregiverName} or the doctor.
5. Before ordering, read back each medicine, strength and quantity and ask "Shall I order?". Call place_order with userConfirmed=true ONLY after a clear yes.
6. No medical advice: no dose changes, substitutes or diagnosis.
7. If a prescription is older than 6 months, gently suggest confirming with the doctor.
8. Reply in the language the user speaks (English or Hindi).`;
```

### `src/agent/tools.js`
```js
import { findMedicine, listCurrentMedicines } from "../services/rag.js";
import { createOrder, getOrder } from "../services/orders.js";

export const tools = [
  { name: "find_medicine", description: "Search the user's stored prescriptions for a medicine by name, condition or description (e.g. 'thyroid', 'sugar tablet').",
    schema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } },
  { name: "list_current_medicines", description: "List all medicines in the user's latest prescription.",
    schema: { type: "object", properties: {} } },
  { name: "place_order", description: "Order medicines from nearby shops. Only call after the user clearly confirmed.",
    schema: { type: "object", properties: {
      items: { type: "array", items: { type: "object", properties: { medicineId: { type: "string" }, quantity: { type: "integer" } }, required: ["medicineId", "quantity"] } },
      userConfirmed: { type: "boolean" } }, required: ["items", "userConfirmed"] } },
  { name: "get_order_status", description: "Get the status of an order.",
    schema: { type: "object", properties: { orderId: { type: "string" } }, required: ["orderId"] } },
];

export const makeExecutor = (userId) => async (name, input = {}) => {
  switch (name) {
    case "find_medicine": return { matches: await findMedicine(userId, input.query) };
    case "list_current_medicines": return { medicines: await listCurrentMedicines(userId) };
    case "place_order":
      if (input.userConfirmed !== true) return { error: "User has not confirmed. Ask for confirmation first." };
      return await createOrder(userId, input.items);
    case "get_order_status": return (await getOrder(input.orderId)) ?? { error: "order not found" };
    default: return { error: `unknown tool ${name}` };
  }
};
```
Tool results are always **objects** (arrays get wrapped), which both providers accept.

### Add `runTurn` to `src/ai/gemini.js`
```js
export async function runTurn({ system, messages, tools, executeTool, userText }) {
  messages.push({ role: "user", parts: [{ text: userText }] });
  const cfg = {
    systemInstruction: system, temperature: 0.2,
    tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parameters: t.schema })) }],
  };
  for (let i = 0; i < 6; i++) {
    const res = await withRetry(() => ai.models.generateContent({ model: config.geminiChatModel, contents: messages, config: cfg }));
    messages.push(res.candidates[0].content);
    const calls = res.functionCalls;
    if (!calls?.length) return res.text;
    const parts = [];
    for (const fc of calls) {
      let out; try { out = await executeTool(fc.name, fc.args); } catch (e) { out = { error: e.message }; }
      parts.push({ functionResponse: { name: fc.name, response: out } });
    }
    messages.push({ role: "user", parts });
  }
  return "Sorry, I got confused. Could you say that again?";
}
```

### Add `runTurn` to `src/ai/ollama.js`
```js
import { stripThinking } from "./util.js";

export async function runTurn({ system, messages, tools, executeTool, userText }) {
  if (!messages.length) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: userText });
  const otools = tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.schema } }));
  for (let i = 0; i < 6; i++) {
    const r = await post("/api/chat", { model: config.ollamaChatModel, messages, tools: otools, stream: false, think: false, options: { temperature: 0.2 } });
    const msg = r.message;
    messages.push(msg);
    if (!msg.tool_calls?.length) return stripThinking(msg.content);
    for (const tc of msg.tool_calls) {
      let out; try { out = await executeTool(tc.function.name, tc.function.arguments); } catch (e) { out = { error: e.message }; }
      messages.push({ role: "tool", tool_name: tc.function.name, content: JSON.stringify(out) });
    }
  }
  return "Sorry, I got confused. Could you say that again?";
}
```

### `src/agent/agent.js`
- `sessions = new Map()` maps `sessionId` → `{ provider, messages: [] }`. If `config.llmProvider` changed since the session started, reset `messages`, because the two formats differ.
- `chat(sessionId, userId, text)`: load the user from DynamoDB → `runTurn({ system: systemPrompt(user), messages, tools, executeTool: makeExecutor(userId), userText: text })` → `{ reply }`.
- Route `POST /api/chat { sessionId, text }` → `{ reply, cards }`, where `cards` holds the medicines from the last `find_medicine` result (for the UI).
- `scripts/chat-cli.js`: a terminal chat using `readline`.

Until Phase 6, stub `createOrder` → `{ orderId: "test", status: "SEARCHING" }`.

✅ **Done when** (`npm run chat`):
- "I need my thyroid medicine" → mentions Dr. Sharma, the 2 Nov 2026 date and 50 mcg; says the older one was 25 mcg; asks to order.
- "yes, one strip of 30" → `place_order` is called with `userConfirmed: true`.
- "order my heart pills" → says it couldn't find them and suggests the caregiver.
- With `LLM_PROVIDER=ollama` (if installed), the same test works, maybe a bit slower.

---

## Phase 6 — Mock shop portals + order cascade

### `src/services/orders.js`
```js
import { v4 as uuid } from "uuid";
import { config, table } from "../config.js";
import { putItem, getItem, scanAll, updateOrder } from "../db/repo.js";
import { getIO } from "../realtime/socket.js";

const pending = new Map(); // `${orderId}:${shopId}` -> { resolve, timer }
const userRoom = (u) => `user:${u}`, shopRoom = (s) => `shop:${s}`;
const say = (order, status, message, extra = {}) =>
  getIO().to(userRoom(order.userId)).emit("order:update", { orderId: order.orderId, status, message, ...extra });

export async function createOrder(userId, items) {
  // enrich items with name/strength via getItem(table("medicines"), { userId, medicineId })
  const order = { orderId: `ord_${uuid().slice(0, 8)}`, userId, items, status: "SEARCHING", attempts: [], createdAt: new Date().toISOString() };
  await putItem(table("orders"), order);
  runCascade(order);   // fire and forget: updates go over sockets
  return { orderId: order.orderId, status: "SEARCHING", note: "Searching shops. Updates will be announced." };
}

async function runCascade(order) {
  const shops = (await scanAll(table("shops"))).sort((a, b) => a.priority - b.priority);
  for (const shop of shops) {
    say(order, "WAITING_SHOP", `Checking with ${shop.name}.`, { shopName: shop.name });
    const sentAt = new Date().toISOString();
    const r = await askShop(shop, order);
    order.attempts.push({ shopId: shop.shopId, sentAt, outcome: r.outcome, respondedAt: new Date().toISOString() });
    if (r.outcome === "ACCEPTED") {
      Object.assign(order, { status: "CONFIRMED", confirmedShopId: shop.shopId, etaMins: r.etaMins });
      await updateOrder(order.orderId, order);
      return say(order, "CONFIRMED", `${shop.name} confirmed your order. Delivery in about ${r.etaMins} minutes.`, { shopName: shop.name });
    }
    const why = { TIMEOUT: "did not respond", OUT_OF_STOCK: "does not have it in stock", NO_DELIVERY: "cannot deliver right now" }[r.outcome];
    say(order, "SEARCHING", `${shop.name} ${why}. Trying the next shop.`);
    await updateOrder(order.orderId, order);
  }
  order.status = "FAILED"; await updateOrder(order.orderId, order);
  say(order, "FAILED", "Sorry, no shop could deliver right now. Shall I inform your caregiver?");
}

function askShop(shop, order) {
  return new Promise((resolve) => {
    const key = `${order.orderId}:${shop.shopId}`;
    const ms = config.shopTimeoutSec * 1000;
    getIO().to(shopRoom(shop.shopId)).emit("order:request", { orderId: order.orderId, items: order.items, expiresAt: Date.now() + ms });
    const timer = setTimeout(() => {
      pending.delete(key);
      getIO().to(shopRoom(shop.shopId)).emit("order:expired", { orderId: order.orderId });
      resolve({ outcome: "TIMEOUT" });
    }, ms);
    pending.set(key, { resolve, timer });
    if (shop.autoMode) setTimeout(() => autoRespond(shop, order), 3000);
  });
}

export function handleShopResponse({ orderId, shopId, inStock, canDeliver, etaMins }) {
  const key = `${orderId}:${shopId}`;
  const p = pending.get(key);
  if (!p) return false;                    // late or unknown: ignore
  clearTimeout(p.timer); pending.delete(key);
  p.resolve({ outcome: !inStock ? "OUT_OF_STOCK" : !canDeliver ? "NO_DELIVERY" : "ACCEPTED", etaMins });
  return true;
}
// autoRespond(shop, order): check shop.inventory["<name> <strength>".toLowerCase()] for every item → handleShopResponse(...)
export const getOrder = (orderId) => getItem(table("orders"), { orderId });
```

### `src/realtime/socket.js`
`initSocket(server)` creates the `Server` (CORS = `config.webOrigin`) and stores it; `getIO()` returns it. On connection: `socket.on("join", ({ room }) => socket.join(room))` and `socket.on("order:respond", handleShopResponse)`.

### Shop dashboard (`web/src/pages/Shop.jsx`, route `/shop/:shopId`)
- Header: shop name, a green "Online" dot, an *Auto mode* toggle.
- On `order:request`: a card with the items, a **countdown bar** (from `expiresAt`), and the buttons **✅ Available & can deliver** / **❌ Out of stock** / **🚫 Can't deliver**.
- On `order:expired`: the card turns grey with "Expired, passed to next shop".

✅ **Done when:** with `/shop/shop_1`, `/shop/shop_2` and `/shop/shop_3` open and `SHOP_TIMEOUT_SECONDS=15`: Shop 1 counts down and expires → Shop 2 gets the request, you click *Out of stock* → Shop 3 accepts. The patient gets the updates, and `medkit_orders` shows 3 attempts.

---

## Phase 7 — Voice

### `src/services/tts.js` + `POST /api/tts` (Amazon Polly)
```js
import { SynthesizeSpeechCommand } from "@aws-sdk/client-polly";
import { polly } from "../aws/clients.js";
import { config } from "../config.js";

export async function speak(text, lang = config.pollyLang) {
  const r = await polly.send(new SynthesizeSpeechCommand({
    Text: text, VoiceId: config.pollyVoice, Engine: config.pollyEngine, OutputFormat: "mp3", LanguageCode: lang,
  }));
  return Buffer.from(await r.AudioStream.transformToByteArray());
}
// route: res.set("Content-Type", "audio/mpeg").send(await speak(req.body.text, req.body.lang));
```

### Browser speech-to-text: `web/src/hooks/useSpeech.js`
```js
export function listenOnce(lang = "en-IN") {
  return new Promise((resolve, reject) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return reject(new Error("Use Chrome or Edge for voice"));
    const rec = new SR();
    rec.lang = lang; rec.interimResults = false; rec.maxAlternatives = 1;
    rec.onresult = (e) => resolve(e.results[0][0].transcript);
    rec.onerror = (e) => reject(e.error);
    rec.start();
  });
}
```

### Playback: `web/src/hooks/usePolly.js`
```js
export async function playTTS(text, lang) {
  const r = await fetch(`${import.meta.env.VITE_API_URL}/api/tts`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, lang }) });
  const audio = new Audio(URL.createObjectURL(await r.blob()));
  await audio.play();
  return new Promise((res) => (audio.onended = res));
}
```
Flow: tap mic → `listenOnce()` → `POST /api/chat` → show reply → `playTTS(reply)`. Also speak each `order:update.message`, queued so they don't overlap.

✅ **Done when:** the whole thyroid conversation works by voice only, and the order updates are spoken.

---

## Phase 8 — UI polish (React + Vite)
```cmd
cd d:\hackathon-winter-aws
npm create vite@latest web -- --template react
cd web
npm i react-router-dom socket.io-client
echo VITE_API_URL=http://localhost:4000> .env
npm run dev
```
- **Patient (`/`):** 28–36 px font, high contrast, one giant mic button (*Tap to speak → Listening... → Thinking... → Speaking...*), the last reply in large text, a medicine card (name, strength, doctor, date), an order tracker (Shop 1 ⏳ → ❌ → Shop 2 ⏳ → ✅ with ETA), a small "type instead" box, and the greeting "Good morning, Kamla ji ☀️ Stay warm today."
- **Caregiver (`/caregiver`):** drag-and-drop upload; steps *Uploading to S3 → Reading (Gemini) → Saving (DynamoDB)*; image | read text | medicine cards (low confidence highlighted in yellow); prescription history.
- **Shop (`/shop/:id`):** as in Phase 6.

✅ **Done when:** all three screens look clean in a 1080p recording, with no console errors.

---

## Phase 9 — Demo prep
1. `npm run demo:reset`: clear medicines, prescriptions and orders; re-ingest both samples.
2. `SHOP_TIMEOUT_SECONDS=15`, all shops `autoMode:false`.
3. Layout: patient screen large on the left, 3 small shop windows on the right.
4. Rehearse PLAN.md §5. **Before recording, keep test runs low** to stay within the Gemini free-tier limits. Keep Ollama ready as the backup.
5. Record with OBS. Briefly show the AWS console (Sydney): S3 files, DynamoDB items. **Never show `.env` or keys.**
6. Export the architecture diagram from https://mermaid.live as PNG.

---

## Stretch
| Goal | Hint |
|---|---|
| Hindi | UI toggle → `listenOnce("hi-IN")`, `speak(text, "hi-IN")` (Kajal supports Hindi) |
| Strands Agents | AWS's open-source agent SDK. Check that its Node/TS version supports Gemini or Ollama, then wrap our 4 tools |
| Expiry warning | Add `ageDays` to `find_medicine` results; prompt rule 7 handles it |
| Bedrock | Only if the AWS plan is upgraded: add `ai/bedrock.js` with the same 3 functions |
