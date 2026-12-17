// Health check: tests every service medKit uses and prints ✅ / ❌
import { HeadBucketCommand } from "@aws-sdk/client-s3";
import { ListTablesCommand } from "@aws-sdk/client-dynamodb";
import { s3, ddbRaw } from "../src/aws/clients.js";
import { config } from "../src/config.js";
import { speak } from "../src/services/tts.js";
import * as ollama from "../src/ai/ollama.js";
import * as gemini from "../src/ai/gemini.js";

const check = async (name, fn, optional = false) => {
  const t0 = Date.now();
  try {
    console.log(`✅ ${name}`, (await fn()) ?? "", `(${Date.now() - t0} ms)`);
  } catch (e) {
    console.log(`${optional ? "⚠️ " : "❌"} ${name}: ${e.message}`);
  }
};

console.log(`Region ${config.region} | LLM ${config.llmProvider} | OCR ${config.ocrProvider} | embeddings ${config.embedProvider}\n`);

await check("S3 bucket", () => s3.send(new HeadBucketCommand({ Bucket: config.bucket })).then(() => config.bucket));
await check("DynamoDB", () => ddbRaw.send(new ListTablesCommand({})).then((r) => (r.TableNames.length ? r.TableNames.join(", ") : "no tables yet (run npm run setup)")));
await check("Polly (Kajal)", async () => `${(await speak("Hello from medKit")).length} bytes of audio`);

await check("Ollama server", async () => {
  const r = await fetch(`${config.ollamaUrl}/api/tags`);
  const names = (await r.json()).models.map((m) => m.name);
  const need = [config.ollamaChatModel, config.ollamaVisionModel, config.ollamaEmbedModel];
  const missing = need.filter((n) => !names.some((x) => x === n || x === `${n}:latest`));
  if (missing.length) throw new Error(`missing models: ${missing.join(", ")} (run: ollama pull <name>)`);
  return names.join(", ");
}, config.llmProvider !== "ollama");
await check("Ollama embeddings", async () => `dims=${(await ollama.embed("thyroid tablet")).length}`, config.embedProvider !== "ollama");
await check("Ollama chat", async () => {
  const r = await ollama.post("/api/chat", { model: config.ollamaChatModel, stream: false, think: false, messages: [{ role: "user", content: "Reply with just: OK" }] });
  return r.message.content.trim().slice(0, 40);
}, config.llmProvider !== "ollama");

await check("Gemini embeddings", async () => `dims=${(await gemini.embed("thyroid tablet")).length}`, config.embedProvider !== "gemini");
