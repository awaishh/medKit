import { config, table } from "../config.js";
import { getItem, queryByUser } from "../db/repo.js";
import { runTurn } from "../ai/index.js";
import { findMedicine, listCurrentMedicines } from "../services/rag.js";
import { systemPrompt, factsBlock } from "./prompt.js";
import { tools, makeExecutor, ASK_APPOINTMENT } from "./tools.js";
import { notifyFamily } from "../services/family.js";
import { latestOrder, createOrder, resolveItems } from "../services/orders.js";
import { findInCatalog } from "../services/catalog.js";
import { bookAppointment } from "../services/appointments.js";
import { OTC_NAMES } from "../services/otc.js";

const sessions = new Map(); // sessionId -> { provider, messages }
const MAX_MESSAGES = 40;

// "what medicines do I take", "list all my tablets", "meri saari dawai"
const LIST_ALL = /\b(all|every|list)\b.*\b(medicines?|tablets?|pills?|dawai|dawa|goli)\b|\b(which|what)\b.*\b(medicines?|tablets?|pills?|dawai|dawa|goli)\b(?!.*\b(for|ke liye|ki|ka)\b)|\bsaari dawai\b/i;
// The message is about a medicine at all (so "nothing found" is worth telling the model)
const MEDICINE_TALK = /\b(medicines?|tablets?|pills?|capsules?|syrup|drops|dawai|dawa|goli|inhaler|injection|cream)\b/i;

// Signs of an emergency: the reply always tells the patient to call 108
const EMERGENCY = /chest pain|heart attack|can'?t breathe|cannot breathe|breathless|trouble breathing|not breathing|fainted|faint|unconscious|collapsed|i fell|fell down|a fall|bleeding|stroke|seizure|fits|emergency(?! contact)|ambulance|overdose|too many (tablets|pills|medicines)|took (an? |the )?(extra|double|wrong) (dose|tablets?|pills?|medicines?)|zyada (goli|golia|goliyan|dawai|dawa) (kha|le)|seene (me|mein) dard|saans|behosh|gir (gaya|gayi|gai)|सीने में दर्द|सांस|बेहोश|गिर|ज़्यादा (गोली|गोलियां|दवा)/i;
// Talk of self-harm: a fixed, caring reply with helplines, never left to the model, and no ordering after it
const SELF_HARM = /kill (myself|me)|suicide|end (my|this) life|want to die|wanna die|don'?t want to live|no reason to live|hurt myself|harm myself|marna chah|mar jaana chah|mar jaun|jeena nahi|jeene ka mann nahi|aatmahatya|khudkushi|आत्महत्या|मरना चाह|मर जाना|जीना नहीं/i;
// "I forgot my thyroid tablet": what to do differs per medicine, so a fixed safe answer, never the model's guess
const MISSED_DOSE = /\b(forgot|forget|missed|miss|skipped|did ?n[o']?t take)\b.*\b(tablets?|dose|medicines?|pills?|goli|dawai|dawa|capsules?|insulin)\b|\b(goli|dawai|dawa|dose)\b.*\b(bhool|bhul|nahi li|nahin li|chhoot|chhut)|(गोली|दवा|दवाई).*(भूल|नहीं ली|छूट)/i;
// "order it", "book that tablet", "haan wahi": the user means the medicine we just suggested
const THAT_ONE = /\b(it|that|this|the (tablet|medicine|one|syrup|gel)|same|wahi|wohi|ye|yeh|vo|woh)\b|वही|यही/i;
// Who "the family" can be: words for relatives, "emergency contact", or the contact's own name
const FAMILY_WORDS = "son|daughter|beta|bete|beti|bahu|pati|patni|family|husband|wife|grandson|granddaughter|emergency contact|contact|caregiver|ghar|gharwalon|parivar|papa|mummy|bhai|behen";
const SEND_WORDS = "tell|message|msg|text|inform|update|whatsapp|send(?: a)?(?: message)?(?: to)?";
const familyTarget = (first) => `(?:${FAMILY_WORDS}${first ? `|${first}` : ""})`;
const familyAsk = (first) => new RegExp(`\\b(?:${SEND_WORDS})\\b.*\\b${familyTarget(first)}\\b|\\b${familyTarget(first)}\\b\\s+ko\\s+(?:bata ?do|batao|bol ?do|message kar ?do|msg kar ?do|khabar kar ?do)`, "i");
/** The words to pass on: "tell my son that I took my medicine" -> "I took my medicine"; "" if none given. */
function familyContent(text, first) {
  const T = familyTarget(first);
  let t = text.trim().replace(YES_ONLY, "").trim();
  t = t.replace(new RegExp(`^(?:please\\s+)?(?:can you\\s+)?(?:${SEND_WORDS})\\s+(?:to\\s+)?(?:my\\s+|the\\s+)?${T}\\b\\s*(?:that|to say|saying|ki|:|,|-)?\\s*`, "i"), "");
  t = t.replace(new RegExp(`^(?:my\\s+|mere\\s+|meri\\s+)?${T}\\s+ko\\s+(?:bata ?do|batao|bol ?do|message kar ?do|msg kar ?do|khabar kar ?do)\\s*(?:ki|that|:)?\\s*`, "i"), "");
  t = t.replace(/^(?:message|msg|text|tell|send|say)\b\s*(?:that|:)?\s*/i, "").replace(/\s+(?:ko\s+)?(?:bata ?do|batao|bol ?do)\s*$/i, "").trim();
  return t.length >= 3 ? t : "";
}
// Allergy words in the profile that say nothing about a medicine
const NOT_A_DRUG = /^(none|nil|no|na|not known|unknown|drugs?|medicines?|tablets?|allerg(y|ies|ic)|food|dust|pollen|and|to|some)$/i;
const YES_ONLY = /^\s*(yes|yeah|yep|yup|ok|okk|okay|sure|please|ha+n*|hn+|hmm+|ji|theek|thik|chalo|bilkul|zaroor|jaroor|kar ?do|kardo|karo|kro|kr ?do|order (it|karo|kro|kar ?do|kr ?do))\b|^\s*(हाँ|हां|जी|ठीक|कर दो|बिल्कुल)/i;
// "order me dolo 650", "paracetamol chahiye", "send crocin"
const ORDER_INTENT = /\b(order|buy|book|send|deliver|get me|need|want|mangwa|mangwao|mangao|chahiye|bhej|bhejo|dila)\b|मंगवा|चाहिए|भेज/i;
const NO_ONLY = /^\s*(no|nope|nah|don'?t|do not|cancel|nahi|nahin|mat|na)\b|नहीं|मत/i;
// "15 tablets" -> "a pack of 15 tablets", "100 ml" -> "a 100 ml bottle", "strip" -> "one strip"
// how to say a pack: "a pack of 15 tablets", "an inhaler with 200 doses", "a 100 ml bottle"
const packOf = (pack = "", form = "") => (/doses/i.test(pack) || form === "inhaler" ? `an inhaler with ${pack}` : /piece/i.test(pack) ? "one" : packWords(pack));
// what the product is, in a sentence: medicines "contain" something, other products (pads, bandages) just "are" something
const aboutProduct = (c) => {
  if (c.form === "pads" || (c.category === "First aid" && !/antiseptic|ointment|iodine/i.test(c.generic))) {
    return `${c.label}: ${c.generic.toLowerCase()}, for ${c.use}`; // "Whisper Ultra XL: sanitary pads, for periods"
  }
  if (c.form === "pen" || c.form === "vial") return `${c.label} is a ${c.generic.toLowerCase()} ${c.form}, used for ${c.use}`;
  const what = c.generic.replace(/\s*(inhaler|nasal drops|eye drops|ointment|skin cream|dusting powder|pain relief gel|syrup|spray)$/i, "");
  return `${c.label} contains ${what} and is usually used for ${c.use}`;
};
const packWords = (pack = "") => (/bottle|tube|strip|box|sachet|\bpen\b|\bvial\b/i.test(pack) ? `a ${pack}` : /^\d/.test(pack) ? (/ml\b/i.test(pack) ? `a ${pack} bottle` : /\bg\b|gm\b/i.test(pack) ? `a ${pack} tube` : `a pack of ${pack}`) : `one ${pack || "pack"}`);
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
  const turn = { cards: null, orderId: null, family: null, appointment: null, crisis: Boolean(s.crisis) };
  const lastBot = textOf([...s.messages].reverse().find((m) => m.role === "assistant" || m.role === "model"));
  const facts = await retrieve(userId, text, turn);
  const hi = lang === "hi-IN";
  const first = (user.name || "").split(" ")[0];
  const son = (user.emergencyContactName || "").split(" ")[0];
  const done = (reply, extra = {}) => {
    remember(s, text, reply);
    return { reply, cards: null, orderId: null, family: null, ...extra };
  };

  // 0) self-harm: caring words and helplines from code, family on a yes, no medicine orders for the rest of the chat
  if (SELF_HARM.test(text)) {
    s.crisis = true;
    s.pendingOrder = null;
    s.familyOffer = son ? { crisis: true, subject: `Please check on ${user.name}`, text: `${user.name} is feeling very low and asked medKit to let you know. Please call or visit them now. Tele-MANAS helpline: 14416.` } : null;
    return done(hi
      ? `${first} जी, मुझे बहुत दुख है कि आप ऐसा महसूस कर रहे हैं, आप अकेले नहीं हैं। कृपया अभी टेली-मानस 14416 पर कॉल करें, यह मुफ़्त है और हर समय खुला है, या ख़तरा हो तो 108 पर।${son ? ` क्या मैं ${son} को संदेश भेजूँ कि वे आपके पास आएँ?` : ""}`
      : `${first} ji, I am so sorry you are feeling this way, and you are not alone. Please call Tele-MANAS on 14416 now, it is free and open any time, or 108 if you are in danger.${son ? ` Shall I message ${son} to come and be with you?` : ""}`);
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
        { family: r });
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

  // family messages: always done here, not left to the AI ("message emergency contact", "tell my son ...",
  // "Amit ko bata do ...", or "yes" after we offered to message them)
  {
    const firstName = son.replace(/[^\p{L}]/gu, "");
    const asked = familyAsk(firstName).test(text);
    const offered = s.awaitFamilyText || /message (?:your |to )?(?:family|son|daughter|contact|emergency contact)|shall i message|let (?:your )?(?:family|son) know/i.test(lastBot);
    if (!s.crisis && (asked || (offered && (YES_ONLY.test(text) || s.awaitFamilyText))) && !NO_ONLY.test(text)) {
      const content = familyContent(text, firstName) || (s.awaitFamilyText && !YES_ONLY.test(text) ? text.trim() : "");
      const to = user.emergencyContactName || user.caregiverName;
      if (!to) { s.awaitFamilyText = false; return done(hi ? "प्रोफ़ाइल में कोई इमरजेंसी कॉन्टैक्ट नहीं है। कृपया प्रोफ़ाइल में जोड़ें।" : "There is no emergency contact in your profile yet. Please add one in Profile, and then I can message them."); }
      if (!content) {
        s.awaitFamilyText = true;
        return done(hi ? `${to.split(" ")[0]} को क्या संदेश भेजूँ?` : `What would you like me to tell ${to.split(" ")[0]}?`);
      }
      s.awaitFamilyText = false;
      const r = await notifyFamily(userId, { kind: "message", force: true, subject: `Message from ${user.name}`, text: `Message from ${user.name} (sent with medKit): ${content.charAt(0).toUpperCase()}${content.slice(1)}` });
      if (r?.to) {
        return { ...done(hi
          ? `मैंने ${r.to.split(" ")[0]} के लिए व्हाट्सऐप पर संदेश लिख दिया है। कृपया भेजें दबाएँ।`
          : `I have written your message to ${r.to.split(" ")[0]} on WhatsApp: "${content}". Please press Send.`), family: r };
      }
      return done(hi ? "अभी संदेश तैयार नहीं हो सका। कृपया प्रोफ़ाइल में इमरजेंसी कॉन्टैक्ट का नंबर देखें।" : "I could not prepare the message. Please check the emergency contact's number in Profile.");
    }
    if (s.awaitFamilyText && NO_ONLY.test(text)) { s.awaitFamilyText = false; return done(hi ? "ठीक है, कोई संदेश नहीं भेजा।" : "Okay, I will not send a message."); }
  }

  // order one pack of a catalogue medicine (asked for by name, or suggested by us) after the user agreed
  const orderPack = async (p) => {
    const items = [{ medicineId: `cat_${p.id}`, name: p.brand, strength: p.strength, quantity: 1, offPrescription: true, rx: !!p.rx }];
    let res;
    try {
      res = await createOrder(userId, items);
    } catch (e) {
      return done(hi ? "मुझे दवा भेजने के लिए आपकी लोकेशन चाहिए। कृपया ब्राउज़र में लोकेशन चालू करें, या प्रोफ़ाइल में घर का पता डालें।" : e.message);
    }
    const reply = hi
      ? `ठीक है, मैं ${p.label} का एक पैक मंगवा रही हूँ। पास की दुकानों से पूछा जा रहा है।${p.rx ? " डिलीवरी पर पर्ची दिखाने के लिए तैयार रखें।" : ""}`
      : `Okay, I am ordering ${packOf(p.pack, p.form)} of ${p.label}. The nearby shops are being checked, and you will hear updates.${p.rx ? " Please keep the doctor's prescription ready to show at delivery." : ""}`;
    return { ...done(reply), orderId: res.orderId };
  };

  // 1) a medicine that is not in the prescriptions was offered last turn: order only on a clear yes
  if (s.pendingOrder) {
    const p = s.pendingOrder;
    s.pendingOrder = null;
    if (YES_ONLY.test(text) || /\b(order it|go ahead|confirm)\b/i.test(text)) return orderPack(p);
    if (NO_ONLY.test(text)) return done(hi ? "ठीक है, मैं इसे नहीं मंगवाऊँगी।" : "Okay, I will not order it.");
  }

  // the profile lists an allergy to what is in this catalogue medicine
  const allergyFor = (cat) => String(user.allergies || "").split(/[^a-z\u0900-\u097f]+/i)
    .filter((w) => w.length > 3 && !NOT_A_DRUG.test(w))
    .find((w) => `${cat.generic} ${cat.brand}`.toLowerCase().includes(w.toLowerCase()));

  // 1b) "yes" to our own "Shall I order one strip of <prescribed medicine>?": order it now
  if (YES_ONLY.test(text) && /shall i order|मंगवा|(?:आर्डर|ऑर्डर|order) कर(?:ूँ|ूं|ें|दूँ|दूं)/i.test(lastBot) && !s.crisis) {
    const said = plain(lastBot);
    const med = (await queryByUser(table("medicines"), userId))
      .sort((a, b) => (b.prescriptionDate || "").localeCompare(a.prescriptionDate || ""))
      .find((m) => m.name && said.includes(plain(m.name)));
    if (med) {
      s.suggested = null;
      try {
        const items = await resolveItems(userId, [{ medicineId: med.medicineId, quantity: 1 }]);
        const res = await createOrder(userId, items);
        const reply = hi
          ? `ठीक है, मैं ${med.name} ${med.strength || ""} की एक स्ट्रिप मंगवा रही हूँ। पास की दुकानों से पूछा जा रहा है।`
          : `Okay, I am ordering ${/insulin/i.test(`${med.name} ${med.genericName || ""}`) ? "one pen" : "one strip"} of ${med.name} ${med.strength || ""}. The nearby shops are being checked, and you will hear updates.`;
        return { ...done(reply.replace(/\s+\./g, ".")), orderId: res.orderId };
      } catch (e) {
        return done(hi ? "मुझे दवा भेजने के लिए आपकी लोकेशन चाहिए। कृपया ब्राउज़र में लोकेशन चालू करें, या प्रोफ़ाइल में घर का पता डालें।" : e.message);
      }
    }
    // the model offered a common medicine from the shop catalogue ("डोलो 650 आर्डर करूँ?"): order that pack
    const offered = !med && (await findInCatalog(lastBot));
    if (offered && !offered.rx && !allergyFor(offered)) {
      s.suggested = null;
      return orderPack(offered);
    }
  }

  // 2) the user wants a medicine that is NOT in their prescriptions: explain what it is for and ask
  const orderAsk = (ORDER_INTENT.test(text) && !ASK_APPOINTMENT.test(text)) || (s.suggested && YES_ONLY.test(text));
  if (orderAsk && !EMERGENCY.test(text) && !s.crisis) {
    // the medicine named in the message, else the one we suggested last ("ok book me the tablet")
    const named = await findInCatalog(text);
    const cat = named || (s.suggested && (THAT_ONE.test(text) || YES_ONLY.test(text)) ? s.suggested : null);
    const agreed = !named && cat && YES_ONLY.test(text) && /shall i order|order it for you|मंगवा/i.test(lastBot);
    s.suggested = null;
    // in this turn's prescription cards, or (same name) anywhere in the user's prescriptions
    const inRx = cat && ((turn.cards || []).some((m) => {
      const a = plain(m.name), b = plain(cat.brand), g = plain(m.genericName || "");
      return a.includes(b) || b.includes(a) || (g && plain(cat.generic).includes(g));
    }) || (await queryByUser(table("medicines"), userId)).some((m) => m.name && plain(m.name) === plain(cat.brand)));
    // the profile lists an allergy to what is in this medicine
    const allergy = cat && !inRx && allergyFor(cat);
    if (cat && !inRx && agreed && !allergy && !cat.rx) return orderPack(cat);
    if (cat && !inRx) {
      let reply;
      if (allergy) {
        reply = hi
          ? `आपकी प्रोफ़ाइल में ${allergy} से एलर्जी लिखी है, और ${cat.label} में ${cat.generic} है। इसलिए मैं इसे नहीं मंगवाऊँगी। कृपया डॉक्टर से पूछें।`
          : `Your profile says you are allergic to ${allergy}, and ${cat.label} contains ${cat.generic}, so I will not order it. Please ask your doctor what to take instead.`;
      } else if (cat.rx) {
        // prescription-only: explain, warn, and order only after a clear yes
        s.pendingOrder = { id: cat.id, brand: cat.brand, strength: cat.strength, label: cat.label, pack: cat.pack, form: cat.form, rx: true };
        reply = hi
          ? `${cat.label} में ${cat.generic} है, यह ${cat.useHi || cat.use} के लिए होती है। यह डॉक्टर की पर्ची वाली दवा है, इसे डॉक्टर के कहने पर ही लें, और दुकान डिलीवरी पर पर्ची देख सकती है। क्या मैं ${cat.label} (${cat.pack}, ₹${cat.price}) मंगवा दूँ?`
          : `${aboutProduct(cat)}. It is a prescription medicine: use it only if your doctor told you to, and the pharmacy may ask to see the prescription at delivery. Shall I order ${packOf(cat.pack, cat.form)} of ${cat.label} for ₹${cat.price}?`;
      } else {
        s.pendingOrder = { id: cat.id, brand: cat.brand, strength: cat.strength, label: cat.label, pack: cat.pack, form: cat.form };
        reply = hi
          ? `${cat.label} में ${cat.generic} है, यह आमतौर पर ${cat.useHi || cat.use} के लिए ली जाती है। क्या मैं ${cat.label} (${cat.pack}, ₹${cat.price}) मंगवा दूँ?`
          : `${aboutProduct(cat)}. Shall I order ${packOf(cat.pack, cat.form)} of ${cat.label} for ₹${cat.price}?`;
      }
      remember(s, text, reply);
      return {
        reply, cards: null, orderId: null, family: null,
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
  answer = answer.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "").replace(/\s{2,}/g, " ").trim(); // no emojis in spoken replies
  answer = answer.replace(/\b(one|a|1) strips? of (insulin\b)/gi, "one pen of $2").replace(/\bstrips? of (insulin\b)/gi, "pens of $1"); // insulin comes in pens
  // the user said yes, the model says the order is on its way, but no order was placed: never claim it
  const CLAIMS_ORDER = /\b(I am ordering|I have ordered|I('ve| have) placed|order (has been|is) placed|shops are being checked|checking (the )?nearby shops)\b|दुकानों (की जाँच|की जांच|से पूछा)|मंगवा (रही|दी|दिया)|(आर्डर|ऑर्डर) (कर दिया|कर रही|हो गया)/i;
  if (YES_ONLY.test(text) && !turn.orderId && !turn.statusChecked && CLAIMS_ORDER.test(answer)) {
    answer = hi
      ? "माफ़ कीजिए, ऑर्डर अभी नहीं हुआ है। कृपया दवा का नाम फिर से बताइए, जैसे \"Dolo 650 मंगवा दो\"।"
      : "Sorry, the order has not been placed yet. Please tell me the medicine name again, for example \"order Dolo 650\".";
  }

  // Safety nets for a small model:
  // 1) anything that sounds like an emergency gets "call 108", even if the model forgot to say it
  if (EMERGENCY.test(text) && !/108/.test(answer)) {
    answer = `${hi ? "कृपया अभी 108 पर कॉल करें।" : "Please call 108 now."} ${answer}`;
  }
  if (EMERGENCY.test(text) && son && !turn.family) {
    // never claim a message was sent: ask, and a "yes" writes it (handled by familyOffer next turn)
    answer = answer.replace(/[^.!?।]*\b(I will|I'll|I am going to|let me)\b[^.!?।]*\b(message|tell|inform|call|contact)\b[^.!?।]*[.!?।]\s*/gi, "").trim();
    answer += hi ? ` क्या मैं ${son} को संदेश भेजूँ?` : ` Shall I message ${son} to let them know?`;
    s.familyOffer = { subject: `${user.name} needs help`, text: `${user.name} said: "${text.slice(0, 160)}". medKit told them to call 108. Please call or go to them now.` };
  }
  // 3) the user asked to see a doctor, or said yes after we offered an appointment
  const asksDoctor = ASK_APPOINTMENT.test(text) && !(/\?\s*$/.test(text) && !/appointment|book|अपॉइंटमेंट/i.test(text)); // "do I need to see a doctor?" is a question, not a booking
  const wantsAppointment = asksDoctor || (YES_ONLY.test(text) && /appointment|अपॉइंटमेंट/i.test(lastBot));
  if (wantsAppointment && !turn.appointment && !turn.family) {
    turn.appointment = await bookAppointment(userId, { reason: text });
    const doc = turn.appointment.doctor ? ` with ${/^dr/i.test(turn.appointment.doctor) ? turn.appointment.doctor : `Dr. ${turn.appointment.doctor}`}` : "";
    answer = hi
      ? `मैंने डॉक्टर${doc ? ` (${turn.appointment.doctor})` : ""} से मिलने के लिए व्हाट्सऐप पर अनुरोध तैयार कर दिया है। कृपया भेजें दबाएँ, क्लिनिक समय बताएगा।`
      : `I have prepared your appointment request${doc} on WhatsApp. Please press Send, and the clinic will reply with a time.`;
  }
  // remember a common medicine we just suggested, so "ok book me the tablet" can order it
  s.suggested = !EMERGENCY.test(text) && OTC_NAMES.test(answer) ? await findInCatalog(answer.match(OTC_NAMES)[0]) : null;
  // 4) any medicine suggestion ends with a doctor reminder
  if (!EMERGENCY.test(text) && !turn.appointment && OTC_NAMES.test(answer) && !/doctor|डॉक्टर/i.test(answer)) {
    answer += hi ? " कृपया लेने से पहले अपने डॉक्टर से सलाह लें।" : " Please consult your doctor before taking it.";
  }
  return { reply: answer, cards: turn.cards, orderId: turn.orderId, family: turn.family, appointment: turn.appointment };
}
