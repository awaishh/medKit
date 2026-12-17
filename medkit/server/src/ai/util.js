export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Retry on rate limits / temporary server errors (Gemini 429, 500, 503). */
export async function withRetry(fn, tries = 4) {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const code = e.status ?? e.code;
      if (i >= tries - 1 || ![429, 500, 503].includes(code)) throw e;
      await sleep(2000 * 2 ** i);
    }
  }
}

/** Pull the first {...} JSON object out of a model reply. */
export function parseJson(text = "") {
  const cleaned = stripThinking(text).replace(/```json|```/g, "");
  const s = cleaned.indexOf("{");
  const e = cleaned.lastIndexOf("}");
  if (s === -1 || e === -1) throw new Error("Model did not return JSON");
  return JSON.parse(cleaned.slice(s, e + 1));
}

/** Remove <think>...</think> blocks that reasoning models sometimes emit. */
export const stripThinking = (t = "") =>
  t.replace(/<think(ing)?>[\s\S]*?<\/think(ing)?>/g, "").trim();
