import { config } from "../config.js";
import * as gemini from "./gemini.js";
import * as ollama from "./ollama.js";

// Provider switch: set LLM_PROVIDER / OCR_PROVIDER / EMBED_PROVIDER in server/.env
const pick = (p) => (p === "gemini" ? gemini : ollama);

export const readPrescription = (buf, mime) => pick(config.ocrProvider).readPrescription(buf, mime);
export const embed = (text) => pick(config.embedProvider).embed(text);
export const runTurn = (args) => pick(config.llmProvider).runTurn(args);
export const completeJSON = (prompt, schema) => pick(config.llmProvider).completeJSON(prompt, schema);
