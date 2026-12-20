import { API, getToken } from "./api";

// ---------- Speech to text (browser, Chrome / Edge) ----------
export const speechSupported = () =>
  typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

export function listenOnce(lang = "en-IN") {
  return new Promise((resolve, reject) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return reject(new Error("Voice input needs Chrome or Edge. You can type instead."));
    const rec = new SR();
    let done = false;
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => { done = true; resolve(e.results[0][0].transcript); };
    rec.onerror = (e) => {
      done = true;
      const msg = { "no-speech": "I didn't hear anything. Please tap and speak again.", "not-allowed": "Microphone permission is blocked. Allow it in the browser address bar." }[e.error];
      reject(new Error(msg || `Voice error: ${e.error}`));
    };
    rec.onend = () => { if (!done) reject(new Error("I didn't hear anything. Please tap and speak again.")); };
    rec.start();
  });
}

// ---------- Text to speech (Amazon Polly via our server, browser voice as backup) ----------
let chain = Promise.resolve();
let current = null;
let generation = 0;

// one voice on/off setting for the whole app (chat, body check, order updates), kept in the browser
const VOICE_KEY = "medkit_voice";
export const voiceEnabled = () => typeof window === "undefined" || localStorage.getItem(VOICE_KEY) !== "off";
export function setVoiceEnabled(on) {
  localStorage.setItem(VOICE_KEY, on ? "on" : "off");
  if (!on) stopSpeaking();
}

export function speak(text, lang = "en-IN") {
  if (!voiceEnabled()) return Promise.resolve();
  const gen = generation;
  const job = chain.then(() => (gen === generation ? play(text, lang) : null));
  chain = job.catch(() => {});
  return chain;
}

export function stopSpeaking() {
  generation++;
  if (current) current.pause();
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}

async function play(text, lang) {
  try {
    const r = await fetch(`${API}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ text, lang }),
    });
    if (!r.ok) throw new Error("polly failed");
    const url = URL.createObjectURL(await r.blob());
    await new Promise((resolve, reject) => {
      const a = new Audio(url);
      current = a;
      a.onended = resolve;
      a.onpause = resolve;
      a.onerror = reject;
      a.play().catch(reject);
    });
    URL.revokeObjectURL(url);
  } catch {
    await browserSpeak(text, lang);
  } finally {
    current = null;
  }
}

function browserSpeak(text, lang) {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.95;
    u.onend = resolve;
    u.onerror = resolve;
    window.speechSynthesis.speak(u);
  });
}
