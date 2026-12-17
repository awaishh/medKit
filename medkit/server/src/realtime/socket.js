import { Server } from "socket.io";
import { config } from "../config.js";
import { verifyToken } from "../auth.js";

let io;

/** Socket.io pushes live order updates to the patient's screen. Joining your room needs your login token. */
export function initSocket(server) {
  io = new Server(server, { cors: { origin: (origin, cb) => cb(null, config.isAllowedOrigin(origin)) } });
  io.on("connection", (socket) => {
    socket.on("join", ({ room, token } = {}) => {
      const auth = verifyToken(token);
      if (auth && room === `user:${auth.uid}`) socket.join(room);
    });
  });
  return io;
}

export function getIO() {
  if (!io) throw new Error("Socket.io not initialised");
  return io;
}
