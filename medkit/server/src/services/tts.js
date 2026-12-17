import { SynthesizeSpeechCommand } from "@aws-sdk/client-polly";
import { polly } from "../aws/clients.js";
import { config } from "../config.js";

/** Amazon Polly text-to-speech -> MP3 buffer. */
export async function speak(text, lang = config.pollyLang) {
  const clean = String(text || "")
    .replace(/[*_#`>]/g, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .slice(0, 2900);
  const r = await polly.send(new SynthesizeSpeechCommand({
    Text: clean || "Okay.",
    VoiceId: config.pollyVoice,
    Engine: config.pollyEngine,
    OutputFormat: "mp3",
    LanguageCode: lang === "hi-IN" ? "hi-IN" : "en-IN",
  }));
  return Buffer.from(await r.AudioStream.transformToByteArray());
}
