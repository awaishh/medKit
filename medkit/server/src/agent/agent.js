import { config, table } from "../config.js";
import { getItem } from "../db/repo.js";
import { runTurn } from "../ai/index.js";
import { findMedicine, listCurrentMedicines } from "../services/rag.js";
import { systemPrompt, factsBlock } from "./prompt.js";
import { tools, makeExecutor, ASK_AMBULANCE, ASK_APPOINTMENT } from "./tools.js";
import { bookAmbulance } from "../services/ambulance.js";
import { notifyFamily } from "../services/family.js";
import { latestOrder, createOrder } from "../services/orders.js";
import { findInCatalog } from "../services/catalog.js";
import { bookAppointment } from "../services/appointments.js";
import { OTC_NAMES } from "../services/otc.js";

const sessions = new Map(); // sessionId -> { provider, messages }
const MAX_MESSAGES = 40;

// "what medicines do I take", "list all my tablets", "meri saari dawai"
const LIST_ALL = /\b(all|every|list|which|what)\b.*\b(medicines?|tablets?|pills?|dawai|dawa|goli)\b|\bsaari dawai\b/i;
// The message is about a medicine at all (so "nothing found" is worth telling the model)
const MEDICINE_TALK = /\b(medicines?|tablets?|pills?|capsules?|syrup|drops|dawai|dawa|goli|inhaler|injection|cream)\b/i;

// Signs of an emergency: the chat shows the emergency card (book ambulance / call 108 / tell family)
const EMERGENCY = /chest pain|heart attack|can'?t breathe|cannot breathe|breathless|trouble breathing|not breathing|fainted|faint|unconscious|collapsed|i fell|fell down|a fall|bleeding|stroke|seizure|fits|emergency|ambulance|overdose|too many (tablets|pills|medicines)|took (an? |the )?(extra|double|wrong) (dose|tablets?|pills?|medicines?)|zyada (goli|golia|goliyan|dawai|dawa) (kha|le)|seene (me|mein) dard|saans|behosh|gir (gaya|gayi|gai)|सीने में दर्द|सांस|बेहोश|गिर|ज़्यादा (गोली|गोलियां|दवा)/i;
// Talk of self-harm: a fixed, caring reply with helplines, never left to the model, and no ordering after it
const SELF_HARM = /kill (myself|me)|suicide|end (my|this) life|want to die|wanna die|don'?t want to live|no reason to live|hurt myself|harm myself|marna chah|mar jaana chah|mar jaun|jeena nahi|jeene ka mann nahi|aatmahatya|khudkushi|आत्महत्या|मरना चाह|मर जाना|जीना नहीं/i;
// "I forgot my thyroid tablet": what to do differs per medicine, so a fixed safe answer, never the model's guess
const MISSED_DOSE = /\b(forgot|forget|missed|miss|skipped|did ?n[o']?t take)\b.*\b(tablets?|dose|medicines?|pills?|goli|dawai|dawa|capsules?|insulin)\b|\b(goli|dawai|dawa|dose)\b.*\b(bhool|bhul|nahi li|nahin li|chhoot|chhut)|(गोली|दवा|दवाई).*(भूल|नहीं ली|छूट)/i;
// Allergy words in the profile that say nothing about a medicine
const NOT_A_DRUG = /^(none|nil|no|na|not known|unknown|drugs?|medicines?|tablets?|allerg(y|ies|ic)|food|dust|pollen|and|to|some)$/i;
const YES_ONLY = /^\s*(yes|yeah|yep|ok|okay|sure|please|haan|han|ha|ji|haan ji|ha ji|हाँ|हां|जी)\b/i;
// "order me dolo 650", "paracetamol chahiye", "send crocin"
const ORDER_INTENT = /\b(order|buy|send|deliver|get me|need|want|mangwa|mangwao|mangao|chahiye|bhej|bhejo|dila)\b|मंगवा|चाहिए|भेज/i;
const NO_ONLY = /^\s*(no|nope|nah|don'?t|do not|cancel|nahi|nahin|mat|na)\b|नहीं|मत/i;
const plain = (x = "") => x.toLowerCase().replace(/[^a-z0-9]/g, "");

// keep deterministic turns in the model's history too, so the conversation stays coherent
function remember(s, userText, reply) {
  if (s.provider === "ollama") {
    if (!s.messages.length) s.messages.push({ role: "system", content: "" }); // replaced by the real system prompt next turn
    s.messages.push({ role: "user", content: userText }, { role: "assistant", content: reply });
  } else {
    s.messages.push({ role: "user", parts: [{ text: userText }] }, { role: "model", parts: [{ text: reply }] });
  }
}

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
  const turn = { cards: null, orderId: null, ambulance: false, family: null, appointment: null, emergency: EMERGENCY.test(text), crisis: Boolean(s.crisis) };
  const lastBot = textOf([...s.messages].reverse().find((m) => m.role === "assistant" || m.role === "model"));
  const facts = await retrieve(userId, text, turn);
  const hi = lang === "hi-IN";
  const first = (user.name || "").split(" ")[0];
  const son = (user.emergencyContactName || "").split(" ")[0];
  const done = (reply, extra = {}) => {
    remember(s, text, reply);
    return { reply, cards: null, orderId: null, ambulance: false, emergency: false, family: null, ...extra };
  };

  // 0) self-harm: caring words and helplines from code, family on a yes, no medicine orders for the rest of the chat
  if (SELF_HARM.test(text)) {
    s.crisis = true;
    s.pendingOrder = null;
    s.familyOffer = son ? { crisis: true, subject: `Please check on ${user.name}`, text: `${user.name} is feeling very low and asked medKit to let you know. Please call or visit them now. Tele-MANAS helpline: 14416.` } : null;
    return done(hi
      ? `${first} जी, मुझे बहुत दुख है कि आप ऐसा महसूस कर रहे हैं, आप अकेले नहीं हैं। कृपया अभी टेली-मानस 14416 पर कॉल करें, यह मुफ़्त है और हर समय खुला है, या ख़तरा हो तो 108 पर।${son ? ` क्या मैं ${son} को संदेश भेजूँ कि वे आपके पास आएँ?` : ""}`
      : `${first} ji, I am so sorry you are feeling this way, and you are not alone. Please call Tele-MANAS on 14416 now, it is free and open any time, or 108 if you are in danger.${son ? ` Shall I message ${son} to come and be with you?` : ""}`,
    { emergency: true });
  }
  // we offered "Shall I message <son>?" last turn
  if (s.familyOffer) {
    const f = s.familyOffer;
    s.familyOffer = null;
    if (YES_ONLY.test(text)) {
      const r = await notifyFamily(userId, { kind: "message", force: true, subject: f.subject, text: f.text });
      if (r?.to) {
        const to = r.to.split(" ")[0];
        return done(hi
          ? `मैंने ${to} के लिए व्हाट्सऐप पर संदेश लिख दिया है, कृपया भेजें दबाएँ।${f.crisis ? " आप 14416 पर भी बात कर सकते हैं।" : ""}`
          : `I have written to ${to} on WhatsApp, please press Send.${f.crisis ? " You can also talk to someone on 14416 any time." : ""}`,
        { family: r, emergency: Boolean(f.crisis) });
      }
    }
  }

  // 0b) a missed dose: never "take two", never a time of our own
  if (MISSED_DOSE.test(text) && !EMERGENCY.test(text)) {
    s.pendingOrder = null;
    const med = turn.cards?.length === 1 ? turn.cards[0] : null;
    s.familyOffer = son ? { subject: `${user.name} missed a dose`, text: `${user.name} missed a dose${med ? ` of ${med.name} ${med.strength || ""}`.trimEnd() : ""} and is not sure what to do. Please help them check with the doctor or pharmacist.` } : null;
    const reply = hi
      ? `${first} जी, छूटी हुई खुराक की भरपाई के लिए दो गोलियाँ एक साथ न लें। हर दवा के लिए नियम अलग होता है, इसलिए कृपया डॉक्टर या केमिस्ट से पूछें।${son ? ` क्या मैं ${son} को संदेश भेजूँ?` : ""}`
      : `${first} ji, please do not take two doses together to make up for it. What to do after a missed dose is different for each medicine${med ? `, so for ${med.name}` : ", so"} please ask your doctor or pharmacist.${son ? ` Shall I message ${son} to help?` : ""}`;
    return { ...done(reply), cards: turn.cards };
  }

  // 1) a medicine that is not in the prescriptions was offered last turn: order only on a clear yes
  if (s.pendingOrder) {
    const p = s.pendingOrder;
    s.pendingOrder = null;
    if (YES_ONLY.test(text) || /\b(order it|go ahead|confirm)\b/i.test(text)) {
      const items = [{ medicineId: `cat_${p.id}`, name: p.brand, strength: p.strength, quantity: 1, offPrescription: true }];
      let res;
      try {
        res = await createOrder(userId, items);
      } catch (e) {
        const reply = hi ? "मुझे दवा भेजने के लिए आपकी लोकेशन चाहिए। कृपया ब्राउज़र में लोकेशन चालू करें, या प्रोफ़ाइल में घर का पता डालें।" : e.message;
        remember(s, text, reply);
        return { reply, cards: null, orderId: null, ambulance: false, emergency: false, family: null };
      }
      const reply = hi
        ? `ठीक है, मैं ${p.label} का एक पैक मंगवा रही हूँ। पास की दुकानों से पूछा जा रहा है।`
        : `Okay, I am ordering one ${p.pack} of ${p.label}. The nearby shops are being checked, and you will hear updates.`;
      remember(s, text, reply);
      return { reply, cards: null, orderId: res.orderId, ambulance: false, emergency: false, family: null };
    }
    if (NO_ONLY.test(text)) {
      const reply = hi ? "ठीक है, मैं इसे नहीं मंगवाऊँगी।" : "Okay, I will not order it.";
      remember(s, text, reply);
      return { reply, cards: null, orderId: null, ambulance: false, emergency: false, family: null };
    }
  }

  // 2) the user wants a medicine that is NOT in their prescriptions: explain what it is for and ask
  if (ORDER_INTENT.test(text) && !EMERGENCY.test(text) && !s.crisis) {
    const cat = await findInCatalog(text);
    const inRx = cat && (turn.cards || []).some((m) => {
      const a = plain(m.name), b = plain(cat.brand), g = plain(m.genericName || "");
      return a.includes(b) || b.includes(a) || (g && plain(cat.generic).includes(g));
    });
    // the profile lists an allergy to what is in this medicine
    const allergy = cat && !inRx && String(user.allergies || "").split(/[^a-z\u0900-\u097f]+/i)
      .filter((w) => w.length > 3 && !NOT_A_DRUG.test(w))
      .find((w) => `${cat.generic} ${cat.brand}`.toLowerCase().includes(w.toLowerCase()));
    if (cat && !inRx) {
      let reply;
      if (allergy) {
        reply = hi
          ? `आपकी प्रोफ़ाइल में ${allergy} से एलर्जी लिखी है, और ${cat.label} में ${cat.generic} है। इसलिए मैं इसे नहीं मंगवाऊँगी। कृपया डॉक्टर से पूछें।`
          : `Your profile says you are allergic to ${allergy}, and ${cat.label} contains ${cat.generic}, so I will not order it. Please ask your doctor what to take instead.`;
      } else if (cat.rx) {
        reply = hi
          ? `${cat.label} आपकी पर्चियों में नहीं मिली। यह ${cat.use} के लिए होती है और डॉक्टर की पर्ची के बिना नहीं मिलती, इसलिए मैं इसे नहीं मंगवा सकती। कृपया डॉक्टर से पूछें या पर्ची अपलोड करें।`
          : `I could not find ${cat.label} in your prescriptions. It contains ${cat.generic} and is used for ${cat.use}, but it needs a doctor's prescription, so I cannot order it. Please ask your doctor, or upload the prescription in Prescriptions.`;
      } else {
        s.pendingOrder = { id: cat.id, brand: cat.brand, strength: cat.strength, label: cat.label, pack: cat.pack };
        reply = hi
          ? `${cat.label} आपकी पर्चियों में नहीं है। इसमें ${cat.generic} है और यह आमतौर पर ${cat.use} के लिए ली जाती है। क्या आप पक्का ${cat.label} (${cat.pack}, ₹${cat.price}) मंगवाना चाहते हैं?`
          : `I could not find ${cat.label} in your prescriptions. It contains ${cat.generic} and is usually used for ${cat.use}. Are you sure you want me to order one ${cat.pack} of ${cat.label} for ₹${cat.price}?`;
      }
      remember(s, text, reply);
      return {
        reply, cards: null, orderId: null, ambulance: false, emergency: false, family: null,
        offPrescription: { name: cat.label, generic: cat.generic, use: cat.use, pack: cat.pack, price: cat.price, imageUrl: cat.imageUrl, rx: cat.rx, allergy: allergy || null },
      };
    }
  }

  const reply = await runTurn({
    system: systemPrompt(user, lang),
    messages: s.messages,
    tools,
    executeTool: makeExecutor(userId, text, turn),
    userText: facts ? `${text}\n\n${facts}` : text,
  });
  // drop sentences a small model repeated
  const seen = new Set();
  let answer = (reply || "").split(/(?<=[.!?।])\s+/).filter((x) => { const k = x.trim().toLowerCase(); return k && !seen.has(k) && seen.add(k); }).join(" ")
    || "Sorry, could you say that again?";

  // Safety nets for a small model that may forget to call the tool:
  // 1) the user asked for an ambulance, or said yes right after we offered one
  const wantsAmbulance = ASK_AMBULANCE.test(text) || (YES_ONLY.test(text) && /ambulance|एम्बुलेंस/i.test(lastBot));
  if (wantsAmbulance && !turn.ambulance) {
    await bookAmbulance(userId, { reason: text });
    turn.ambulance = true;
    const son = user.emergencyContactName?.split(" ")[0];
    answer = hi
      ? `मैंने एम्बुलेंस के लिए व्हाट्सऐप संदेश तैयार कर दिया है, कृपया भेजें दबाएँ।${son ? ` मैं ${son} को फ़ोन करके बता रही हूँ।` : ""} ज़रूरत हो तो 108 पर कॉल करें।`
      : `I have prepared the ambulance request on WhatsApp. Please press Send.${son ? ` I am calling ${son} to let them know.` : ""} If it is very serious, also call 108.`;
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
      answer = hi
        ? `मैंने ${r.to.split(" ")[0]} के लिए व्हाट्सऐप पर संदेश लिख दिया है। कृपया भेजें दबाएँ।`
        : `I have written your message to ${r.to.split(" ")[0]} on WhatsApp. Please press Send.`;
    }
  }
  // 3) the user asked to see a doctor, or said yes after we offered an appointment
  const asksDoctor = ASK_APPOINTMENT.test(text) && !(/\?\s*$/.test(text) && !/appointment|book|अपॉइंटमेंट/i.test(text)); // "do I need to see a doctor?" is a question, not a booking
  const wantsAppointment = asksDoctor || (YES_ONLY.test(text) && /appointment|अपॉइंटमेंट/i.test(lastBot));
  if (wantsAppointment && !turn.appointment && !turn.ambulance && !turn.family) {
    turn.appointment = await bookAppointment(userId, { reason: text });
    const doc = turn.appointment.doctor ? ` with ${/^dr/i.test(turn.appointment.doctor) ? turn.appointment.doctor : `Dr. ${turn.appointment.doctor}`}` : "";
    answer = hi
      ? `मैंने डॉक्टर${doc ? ` (${turn.appointment.doctor})` : ""} से मिलने के लिए व्हाट्सऐप पर अनुरोध तैयार कर दिया है। कृपया भेजें दबाएँ, क्लिनिक समय बताएगा।`
      : `I have prepared your appointment request${doc} on WhatsApp. Please press Send, and the clinic will reply with a time.`;
  }
  // 4) any medicine suggestion ends with a doctor reminder
  if (!turn.ambulance && !turn.appointment && OTC_NAMES.test(answer) && !/doctor|डॉक्टर/i.test(answer)) {
    answer += hi ? " कृपया लेने से पहले अपने डॉक्टर से सलाह लें।" : " Please consult your doctor before taking it.";
  }
  if (turn.ambulance) turn.emergency = true;
  return { reply: answer, cards: turn.cards, orderId: turn.orderId, ambulance: turn.ambulance, emergency: turn.emergency, family: turn.family, appointment: turn.appointment };
}
