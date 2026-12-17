import { config, table } from "../config.js";
import { getItem } from "../db/repo.js";
import { runTurn } from "../ai/index.js";
import { findMedicine, listCurrentMedicines } from "../services/rag.js";
import { systemPrompt, factsBlock } from "./prompt.js";
import { tools, makeExecutor } from "./tools.js";

const sessions = new Map(); // sessionId -> { provider, messages }
const MAX_MESSAGES = 40;

// "what medicines do I take", "list all my tablets", "meri saari dawai"
const LIST_ALL = /\b(all|every|list|which|what)\b.*\b(medicines?|tablets?|pills?|dawai|dawa|goli)\b|\bsaari dawai\b/i;
// The message is about a medicine at all (so "nothing found" is worth telling the model)
const MEDICINE_TALK = /\b(medicines?|tablets?|pills?|capsules?|syrup|drops|dawai|dawa|goli|inhaler|injection|cream)\b/i;

export function resetSession(sessionId) {
  sessions.delete(sessionId);
}

/**
 * RAG step: retrieve the patient's relevant medicines for this message and
 * attach them as facts, so even a small local model answers from the prescription.
 */
async function retrieve(userId, text, turn) {
  if (LIST_ALL.test(text)) {
    const meds = await listCurrentMedicines(userId);
    turn.cards = meds;
    return factsBlock(meds, "all medicines in the latest prescription");
  }
  const matches = await findMedicine(userId, text);
  if (matches.length) {
    turn.cards = matches;
    return factsBlock(matches, "best matches for what the user said");
  }
  return MEDICINE_TALK.test(text) ? factsBlock([], null) : "";
}

export async function chat({ sessionId, userId, text, lang = "en-IN" }) {
  let s = sessions.get(sessionId);
  if (!s || s.provider !== config.llmProvider) {
    s = { provider: config.llmProvider, messages: [] };
    sessions.set(sessionId, s);
  }
  // Keep the context small for local models (system message stays first).
  if (s.messages.length > MAX_MESSAGES) {
    const head = config.llmProvider === "ollama" ? [s.messages[0]] : [];
    let tail = s.messages.slice(-24);
    while (tail.length && tail[0].role !== "user") tail = tail.slice(1);
    s.messages = [...head, ...tail];
  }

  const user = (await getItem(table("users"), { userId })) || { name: "Friend", age: "", caregiverName: "your family" };
  const turn = { cards: null, orderId: null };
  const facts = await retrieve(userId, text, turn);

  const reply = await runTurn({
    system: systemPrompt(user, lang),
    messages: s.messages,
    tools,
    executeTool: makeExecutor(userId, text, turn),
    userText: facts ? `${text}\n\n${facts}` : text,
  });
  return { reply: reply || "Sorry, could you say that again?", cards: turn.cards, orderId: turn.orderId };
}
