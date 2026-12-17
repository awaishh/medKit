import { io } from "socket.io-client";

export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4002";

export async function api(path, opts = {}) {
  let r;
  try {
    r = await fetch(API + path, {
      ...opts,
      headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    });
  } catch {
    throw new Error("Cannot reach the medBook server (port 4002). Is it running?");
  }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error || `Request failed (${r.status})`);
  return data;
}

let socket;
export function getSocket() {
  if (!socket) socket = io(API, { transports: ["websocket", "polling"] });
  return socket;
}
