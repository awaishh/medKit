import { io } from "socket.io-client";

// The API runs on port 4002 of the same machine that served this page (works from a phone on the same Wi-Fi too).
export const API =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== "undefined" ? `${window.location.protocol}//${window.location.hostname}:4002` : "http://localhost:4002");

const KEY = "medbook_token";
export const getToken = () => (typeof window === "undefined" ? "" : localStorage.getItem(KEY) || "");
export const setToken = (t) => localStorage.setItem(KEY, t);
export const clearToken = () => localStorage.removeItem(KEY);

export async function api(path, opts = {}) {
  const token = getToken();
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
    throw new Error("Cannot reach the medBook server (port 4002). Is it running?");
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
/** Live updates for the logged-in rider only: the server checks the session before joining. */
export function getSocket() {
  if (!socket) {
    socket = io(API, { transports: ["websocket", "polling"] });
    socket.on("connect", () => socket.emit("join", { token: getToken() }));
  }
  return socket;
}
export const rejoin = () => socket?.connected && socket.emit("join", { token: getToken() });
