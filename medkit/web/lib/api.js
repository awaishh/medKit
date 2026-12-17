// The API runs on port 4000 of the same machine that served this page
// (so a phone on the same Wi-Fi that scans the QR code reaches it too).
export const API =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== "undefined" ? `${window.location.protocol}//${window.location.hostname}:4000` : "http://localhost:4000");

const TOKEN_KEY = "medkit_token";
export const getToken = () => (typeof window === "undefined" ? "" : localStorage.getItem(TOKEN_KEY) || "");
export const setToken = (t) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export async function api(path, opts = {}) {
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
  const token = getToken();
  const headers = {
    ...(opts.body && !isForm ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...opts.headers,
  };
  let r;
  try {
    r = await fetch(API + path, { ...opts, headers });
  } catch {
    throw new Error("Cannot reach the medKit server (port 4000). Is it running?");
  }
  const data = await r.json().catch(() => null);
  if (r.status === 401 && token && typeof window !== "undefined") {
    clearToken();
    window.location.href = "/login";
  }
  if (!r.ok) throw new Error(data?.error || `Request failed (${r.status})`);
  return data;
}

/** Prescription images are loaded by <img>, which can't send headers, so the token goes in the URL. */
export const fileUrl = (key) => `${API}/api/file?key=${encodeURIComponent(key)}&token=${encodeURIComponent(getToken())}`;

export function longDate(d) {
  if (!d) return "";
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
