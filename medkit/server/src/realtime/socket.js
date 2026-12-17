import { Server } from "socket.io";
import { config } from "../config.js";

let io;

/** Socket.io is only used to push live order updates to the patient's screen. */
export function initSocket(server) {
  io = new Server(server, { cors: { origin: config.webOrigin } });
  io.on("connection", (socket) => {
    socket.on("join", ({ room } = {}) => room && socket.join(room));
  });
  return io;
}

export function getIO() {
  if (!io) throw new Error("Socket.io not initialised");
  return io;
}
