import { config } from "../config.js";
import { OCR_PROMPT, STRUCTURE_PROMPT } from "./prompts.js";
import { parseJson, stripThinking } from "./util.js";

export async function post(path, body, timeoutMs = 240000) {
  let r;
  try {
    r = await fetch(`${config.ollamaUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new Error(`Cannot reach Ollama at ${config.ollamaUrl}. Is the Ollama app running? (${e.message})`);
  }
  if (!r.ok) throw new Error(`Ollama ${r.status}: ${await r.text()}`);
  return r.json();
}

/**
 * Two steps, which small local models handle much better than one:
 *  1. vision model reads the text from the photo (OCR)
 *  2. chat model turns that text into structured JSON
 * Images only (no PDF).
 */
export async function readPrescription(buffer, mimeType) {
  if (mimeType === "application/pdf") throw new Error("Local vision can't read PDFs. Upload a photo (JPG/PNG) instead.");
  const ocr = await post("/api/chat", {
    model: config.ollamaVisionModel,
    stream: false,
    think: false, // thinking makes qwen3-vl reason for minutes
    options: { temperature: 0, num_ctx: 4096 }, // 4k context keeps it 100% on a 6 GB GPU
    messages: [{ role: "user", content: OCR_PROMPT, images: [buffer.toString("base64")] }],
  });
  const text = stripThinking(ocr.message?.content);
  if (!text) throw new Error("The vision model could not read any text from this image.");

  const r = await post("/api/chat", {
    model: config.ollamaChatModel,
    stream: false,
    format: "json",
    options: { temperature: 0, num_ctx: 8192 },
    messages: [{ role: "user", content: STRUCTURE_PROMPT(text) }],
  });
  const data = parseJson(r.message?.content);
  data.rawText = data.rawText || text;
  return data;
}

export async function embed(text) {
  const r = await post("/api/embed", { model: config.ollamaEmbedModel, input: text }, 60000);
  return r.embeddings[0];
}

/** One user turn with tool calling. `messages` is kept by the caller between turns. */
export async function runTurn({ system, messages, tools, executeTool, userText }) {
  if (!messages.length) messages.push({ role: "system", content: system });
  else messages[0] = { role: "system", content: system };
  messages.push({ role: "user", content: userText });

  const otools = tools.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.schema },
  }));

  for (let i = 0; i < 6; i++) {
    const r = await post("/api/chat", {
      model: config.ollamaChatModel,
      messages,
      tools: otools,
      stream: false,
      think: false,
      // replies are 1-4 sentences: the cap and repeat penalty stop a small model from looping forever
      options: { temperature: 0.2, num_ctx: 8192, num_predict: 400, repeat_penalty: 1.15 },
    });
    const msg = r.message;
    messages.push({ role: "assistant", content: msg.content || "", tool_calls: msg.tool_calls });
    if (!msg.tool_calls?.length) return stripThinking(msg.content);

    for (const tc of msg.tool_calls) {
      let out;
      try {
        out = await executeTool(tc.function.name, tc.function.arguments || {});
      } catch (e) {
        out = { error: e.message };
      }
      messages.push({ role: "tool", tool_name: tc.function.name, content: JSON.stringify(out) });
    }
  }
  return "Sorry, I got confused. Could you say that again?";
}

/** One-shot JSON answer from the chat model. Pass a JSON schema to have Ollama enforce it while generating. */
export async function completeJSON(prompt, schema) {
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await post("/api/chat", {
      model: config.ollamaChatModel,
      stream: false,
      format: schema || "json",
      options: { temperature: attempt ? 0 : 0.1, num_ctx: 8192 },
      messages: [{ role: "user", content: prompt }],
    });
    try {
      return parseJson(r.message?.content);
    } catch (e) {
      lastErr = e; // retry once
    }
  }
  throw lastErr;
}