import { io } from "socket.io-client";

export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

// The owner session lives in this browser tab only (sessionStorage): two tabs can be two different
// pharmacies, and closing the tab forgets the session. The server decides which pharmacy it is.
const KEY = "medshop_session";
export function getSession() {
  if (typeof window === "undefined") return null;
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
    return s && s.expiresAt > Date.now() ? s : null;
  } catch {
    return null;
  }
}
export const saveSession = (s) => sessionStorage.setItem(KEY, JSON.stringify(s));
export const clearSession = () => sessionStorage.removeItem(KEY);

export async function api(path, opts = {}) {
  const token = getSession()?.token;
  let r;
  try {
    r = await fetch(API + path, {
      ...opts,
      headers: {
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new Error("Cannot reach the medShop server (port 4001). Is it running?");
  }
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const err = new Error(data?.error || `Request failed (${r.status})`);
    err.status = r.status;
    throw err;
  }
  return data;
}

let socket;
/** Live order updates for the signed-in pharmacy only (the server checks the session). */
export function getSocket() {
  if (!socket) {
    socket = io(API, { transports: ["websocket", "polling"] });
    socket.on("connect", () => socket.emit("join", { token: getSession()?.token }));
  }
  return socket;
}
