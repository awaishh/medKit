// Clears all order requests (keeps shops). Run before a demo: npm run reset
import { scan, del, T } from "./db.js";

const reqs = await scan(T.requests);
for (const r of reqs) await del(T.requests, { requestId: r.requestId });
console.log(`🧹 medShop: cleared ${reqs.length} order requests`);
