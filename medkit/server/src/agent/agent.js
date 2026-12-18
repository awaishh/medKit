import { config, table } from "../config.js";
import { getItem } from "../db/repo.js";
import { runTurn } from "../ai/index.js";
import { findMedicine, listCurrentMedicines } from "../services/rag.js";
import { systemPrompt, factsBlock } from "./prompt.js";
import { tools, makeExecutor, ASK_AMBULANCE } from "./tools.js";
import { bookAmbulance } from "../services/ambulance.js";
import { notifyFamily } from "../services/family.js";
import { latestOrder } from "../services/orders.js";

const sessions = new Map(); // sessionId -> { provider, messages }
const MAX_MESSAGES = 40;

// "what medicines do I take", "list all my tablets", "meri saari dawai"
const LIST_ALL = /\b(all|every|list|which|what)\b.*\b(medicines?|tablets?|pills?|dawai|dawa|goli)\b|\bsaari dawai\b/i;
// The message is about a medicine at all (so "nothing found" is worth telling the model)
const MEDICINE_TALK = /\b(medicines?|tablets?|pills?|capsules?|syrup|drops|dawai|dawa|goli|inhaler|injection|cream)\b/i;

// Signs of an emergency: the chat shows the emergency card (book ambulance / call 108 / tell family)
const EMERGENCY = /chest pain|heart attack|can'?t breathe|cannot breathe|breathless|trouble breathing|not breathing|fainted|faint|unconscious|collapsed|i fell|fell down|a fall|bleeding|stroke|seizure|fits|emergency|ambulance|seene (me|mein) dard|saans|behosh|gir (gaya|gayi|gai)|सीने में दर्द|सांस|बेहोश|गिर/i;
const YES_ONLY = /^\s*(yes|yeah|yep|ok|okay|sure|please|haan|han|ha|ji|haan ji|ha ji|हाँ|हां|जी)\b/i;
const textOf = (m) => (typeof m?.content === "string" ? m.content : (m?.parts || []).map((p) => p.text || "").join(" "));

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
  const turn = { cards: null, orderId: null, ambulance: false, family: null, emergency: EMERGENCY.test(text) };
  const lastBot = textOf([...s.messages].reverse().find((m) => m.role === "assistant" || m.role === "model"));
  const facts = await retrieve(userId, text, turn);

  const reply = await runTurn({
    system: systemPrompt(user, lang),
    messages: s.messages,
    tools,
    executeTool: makeExecutor(userId, text, turn),
    userText: facts ? `${text}\n\n${facts}` : text,
  });
  let answer = reply || "Sorry, could you say that again?";

  // Safety nets for a small model that may forget to call the tool:
  // 1) the user asked for an ambulance, or said yes right after we offered one
  const wantsAmbulance = ASK_AMBULANCE.test(text) || (YES_ONLY.test(text) && /ambulance|एम्बुलेंस/i.test(lastBot));
  if (wantsAmbulance && !turn.ambulance) {
    const a = await bookAmbulance(userId, { reason: text });
    turn.ambulance = true;
    answer = `I have booked an ambulance from ${a.hospital.name}. It should reach you in about ${a.etaMins} minutes. Please also call 108 now${user.emergencyContactName ? `, and I have told ${user.emergencyContactName.split(" ")[0]}` : ""}.`;
  }
  // 2) the user asked us to tell the family something
  const contactFirst = (user.emergencyContactName || "").split(" ")[0].replace(/[^\p{L}]/gu, "");
  const FAMILY = new RegExp(`\\b(tell|message|inform|update|let)\\b.*\\b(son|daughter|beta|beti|family|husband|wife|grandson|granddaughter${contactFirst ? `|${contactFirst}` : ""})\\b|(bata do|batao|bol do|khabar)`, "i");
  if (!turn.family && !turn.ambulance && FAMILY.test(text)) {
    const o = await latestOrder(userId);
    const status = o ? ` Latest medicine order: ${o.status.toLowerCase().replace(/_/g, " ")}${o.confirmedShopName ? ` with ${o.confirmedShopName}` : ""}.` : "";
    const r = await notifyFamily(userId, { kind: "message", force: true, subject: `Message from ${user.name}`, text: `${user.name} asked medKit to tell you: "${text}".${status}` });
    if (r?.to) {
      turn.family = r;
      if (!/sent|told|message/i.test(answer)) answer = `I have sent your message to ${r.to.split(" ")[0]}.`;
    }
  }
  if (turn.ambulance) turn.emergency = true;
  return { reply: answer, cards: turn.cards, orderId: turn.orderId, ambulance: turn.ambulance, emergency: turn.emergency, family: turn.family };
}
