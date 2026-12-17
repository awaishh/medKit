import { io } from "socket.io-client";

export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

// one owner session per pharmacy, so two shops can be open in two tabs
const key = (shopId) => `medshop_owner_${shopId}`;
export const getToken = (shopId) => (typeof window === "undefined" || !shopId ? "" : localStorage.getItem(key(shopId)) || "");
export const setToken = (shopId, t) => localStorage.setItem(key(shopId), t);
export const clearToken = (shopId) => localStorage.removeItem(key(shopId));

export async function api(path, opts = {}) {
  const { token, ...rest } = opts;
  let r;
  try {
    r = await fetch(API + path, {
      ...rest,
      headers: {
        ...(rest.body ? { "Content-Type": "application/json" } : {}),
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
const rooms = new Map(); // room -> token
export function getSocket() {
  if (!socket) {
    socket = io(API, { transports: ["websocket", "polling"] });
    socket.on("connect", () => rooms.forEach((token, room) => socket.emit("join", { room, token })));
  }
  return socket;
}
export function joinRoom(room, token) {
  rooms.set(room, token);
  const s = getSocket();
  if (s.connected) s.emit("join", { room, token });
}
