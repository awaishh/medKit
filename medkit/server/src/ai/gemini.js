import { GoogleGenAI } from "@google/genai";
import { config } from "../config.js";
import { EXTRACT_PROMPT } from "./prompts.js";
import { withRetry, parseJson } from "./util.js";

let client;
const ai = () => {
  if (!config.geminiKey) throw new Error("GEMINI_API_KEY is missing in server/.env");
  return (client ??= new GoogleGenAI({ apiKey: config.geminiKey }));
};

export async function readPrescription(buffer, mimeType) {
  const res = await withRetry(() =>
    ai().models.generateContent({
      model: config.geminiChatModel,
      contents: [{ role: "user", parts: [
        { inlineData: { mimeType, data: buffer.toString("base64") } },
        { text: EXTRACT_PROMPT },
      ] }],
      config: { responseMimeType: "application/json", temperature: 0 },
    })
  );
  return parseJson(res.text);
}

export async function embed(text) {
  const r = await withRetry(() =>
    ai().models.embedContent({
      model: config.geminiEmbedModel,
      contents: text,
      config: { outputDimensionality: config.embedDims },
    })
  );
  return r.embeddings[0].values;
}

export async function runTurn({ system, messages, tools, executeTool, userText }) {
  messages.push({ role: "user", parts: [{ text: userText }] });
  const cfg = {
    systemInstruction: system,
    temperature: 0.2,
    tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parameters: t.schema })) }],
  };
  for (let i = 0; i < 6; i++) {
    const res = await withRetry(() => ai().models.generateContent({ model: config.geminiChatModel, contents: messages, config: cfg }));
    messages.push(res.candidates[0].content);
    const calls = res.functionCalls;
    if (!calls?.length) return res.text;
    const parts = [];
    for (const fc of calls) {
      let out;
      try {
        out = await executeTool(fc.name, fc.args || {});
      } catch (e) {
        out = { error: e.message };
      }
      parts.push({ functionResponse: { name: fc.name, response: out } });
    }
    messages.push({ role: "user", parts });
  }
  return "Sorry, I got confused. Could you say that again?";
}

export async function completeJSON(prompt, _schema) {
  const res = await withRetry(() => ai().models.generateContent({
    model: config.geminiChatModel,
    contents: prompt,
    config: { responseMimeType: "application/json", temperature: 0.1 },
  }));
  return parseJson(res.text);
}