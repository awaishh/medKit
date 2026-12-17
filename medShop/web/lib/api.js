import { io } from "socket.io-client";

export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001";

export async function api(path, opts = {}) {
  let r;
  try {
    r = await fetch(API + path, {
      ...opts,
      headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    });
  } catch {
    throw new Error("Cannot reach the medShop server (port 4001). Is it running?");
  }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error || `Request failed (${r.status})`);
  return data;
}

let socket;
const rooms = new Set();
export function getSocket() {
  if (!socket) {
    socket = io(API, { transports: ["websocket", "polling"] });
    socket.on("connect", () => rooms.forEach((room) => socket.emit("join", { room })));
  }
  return socket;
}
export function joinRoom(room) {
  rooms.add(room);
  const s = getSocket();
  if (s.connected) s.emit("join", { room });
}
