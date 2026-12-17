import http from "http";
import { config } from "./config.js";
import { createApp } from "./app.js";
import { initSocket } from "./realtime/socket.js";

const server = http.createServer(createApp());
initSocket(server);

server.listen(config.port, () => {
  console.log(`🩺 medKit server on http://localhost:${config.port}`);
  console.log(`   AWS ${config.region} | LLM ${config.llmProvider} | OCR ${config.ocrProvider} | embeddings ${config.embedProvider}`);
  console.log(`   partners: medShop ${config.medshopUrl} | medBook ${config.medbookUrl}`);
});
