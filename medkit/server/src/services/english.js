// Addresses always in English letters. OpenStreetMap often has only the Hindi name of a road
// ("चेशायर होम रोड"), so we convert: first the AI with the usual English spelling ("Cheshire Home Road"),
// and if the AI is not available, a word list plus a letter-by-letter conversion.
import { completeJSON } from "../ai/index.js";

const NON_LATIN = /[^\u0000-\u024f]/;
export const needsEnglish = (text) => NON_LATIN.test(String(text || ""));

// Common address words, Hindi script -> English
const WORDS = {
  "रोड": "Road", "होम": "Home", "मार्ग": "Marg", "चौक": "Chowk", "नगर": "Nagar", "कॉलोनी": "Colony", "कालोनी": "Colony",
  "स्ट्रीट": "Street", "लेन": "Lane", "गली": "Gali", "सड़क": "Sadak", "पथ": "Path", "बाज़ार": "Bazaar", "बाजार": "Bazaar",
  "अस्पताल": "Hospital", "हॉस्पिटल": "Hospital", "स्कूल": "School", "कॉलेज": "College", "चर्च": "Church", "मंदिर": "Mandir",
  "मस्जिद": "Masjid", "पार्क": "Park", "एवेन्यू": "Avenue", "ब्लॉक": "Block", "सेक्टर": "Sector", "फेज": "Phase", "फेज़": "Phase",
  "हाउस": "House", "टावर": "Tower", "अपार्टमेंट": "Apartment", "सोसाइटी": "Society", "कॉम्प्लेक्स": "Complex", "मेन": "Main",
  "न्यू": "New", "ओल्ड": "Old", "स्टेशन": "Station", "बस": "Bus", "स्टैंड": "Stand", "रेलवे": "Railway", "पुल": "Bridge",
  "चौराहा": "Chauraha", "मोड़": "More", "टोली": "Toli", "पुर": "Pur", "गंज": "Ganj", "बाग": "Bagh", "विहार": "Vihar",
  "उत्तर": "North", "दक्षिण": "South", "पूर्व": "East", "पश्चिम": "West", "चेशायर": "Cheshire", "सर्कुलर": "Circular",
};

// letter-by-letter Devanagari -> Latin (simple, readable; the inherent "a" is dropped at the end of a word)
const V = { "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ऋ": "ri", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o" };
const M = { "ा": "a", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ं": "n", "ँ": "n", "ः": "h" };
const C = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n", "ट": "t", "ठ": "th",
  "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n", "प": "p", "फ": "ph", "ब": "b", "भ": "bh",
  "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh", "ष": "sh", "स": "s", "ह": "h", "क़": "q", "ख़": "kh", "ग़": "g",
  "ज़": "z", "ड़": "r", "ढ़": "rh", "फ़": "f",
};
function transliterate(word) {
  if (WORDS[word]) return WORDS[word];
  let out = "";
  const ch = [...word.normalize("NFC")];
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i];
    if (V[c]) out += V[c];
    else if (C[c]) {
      const next = ch[i + 1];
      if (next === "्") { out += C[c]; i++; }
      else if (M[next] && !"ंँः".includes(next)) { out += C[c] + M[next]; i++; }
      else out += C[c] + (i === ch.length - 1 || "ंँः".includes(next) ? "" : "a");
    } else if (M[c]) out += M[c];
    else if (c !== "्") out += c;
  }
  return out ? out[0].toUpperCase() + out.slice(1) : word;
}
export const transliterateText = (text) =>
  String(text).split(/(\s+|,)/).map((w) => (needsEnglish(w) ? transliterate(w) : w)).join("");

const cache = new Map();

/** The address in English letters (unchanged if it already is). */
export async function englishAddress(text) {
  if (!needsEnglish(text)) return text;
  if (cache.has(text)) return cache.get(text);
  let out = "";
  try {
    const r = await Promise.race([
      completeJSON(
        `Write this Indian street address in English letters. Use the usual English spelling of English words written in Hindi script (for example "रोड" is "Road", "होम" is "Home", "चेशायर" is "Cheshire"), keep place names as they are pronounced, and keep the commas. Address: ${text}\nReturn JSON: {"english": "..."}`,
        { type: "object", properties: { english: { type: "string" } }, required: ["english"] },
      ),
      new Promise((_, no) => setTimeout(() => no(new Error("slow")), 20000)),
    ]);
    out = String(r?.english || "").trim();
  } catch {}
  // only trust a plain English answer of a sensible length
  if (!out || needsEnglish(out) || out.length > text.length * 3) out = transliterateText(text);
  cache.set(text, out);
  return out;
}
