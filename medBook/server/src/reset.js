// Clears all delivery jobs and frees every rider. Run before a demo: npm run reset
import { scan, put, T } from "./db.js";
import { DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "./db.js";

const jobs = await scan(T.jobs);
for (const j of jobs) await ddb.send(new DeleteCommand({ TableName: T.jobs, Key: { jobId: j.jobId } }));
for (const r of await scan(T.riders)) {
  r.status = "FREE";
  delete r.jobId;
  r.online = false;
  await put(T.riders, r);
}
console.log(`🧹 medBook: cleared ${jobs.length} jobs, all riders free`);
