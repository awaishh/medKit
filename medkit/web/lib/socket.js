import { io } from "socket.io-client";
import { API, getToken } from "./api";

let socket;
const rooms = new Set();

export function getSocket() {
  if (!socket) {
    socket = io(API, { transports: ["websocket", "polling"] });
    // Re-join rooms after every (re)connect. Joining your own room needs your login token.
    socket.on("connect", () => rooms.forEach((room) => socket.emit("join", { room, token: getToken() })));
  }
  return socket;
}

export function joinRoom(room) {
  rooms.add(room);
  const s = getSocket();
  if (s.connected) s.emit("join", { room, token: getToken() });
}
