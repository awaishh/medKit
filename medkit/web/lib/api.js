export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
export const USER_ID = "user_kamla";

export async function api(path, opts = {}) {
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
  let r;
  try {
    r = await fetch(API + path, {
      ...opts,
      headers: !opts.body || isForm ? opts.headers : { "Content-Type": "application/json", ...opts.headers },
    });
  } catch {
    throw new Error("Cannot reach the medKit server (port 4000). Is it running?");
  }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error || `Request failed (${r.status})`);
  return data;
}

export const fileUrl = (key) => `${API}/api/file?key=${encodeURIComponent(key)}`;

export function longDate(d) {
  if (!d) return "";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
