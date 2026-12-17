// Deletes all medKit data of one user: prescriptions (+ S3 files), medicines, symptoms, orders, logins, profile.
// Usage: node scripts/delete-user-data.js <userId>
import { ListObjectsV2Command, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { s3 } from "../src/aws/clients.js";
import { queryByUser, scanAll, deleteItem, getItem } from "../src/db/repo.js";
import { config, table } from "../src/config.js";

const userId = process.argv[2];
if (!userId) {
  console.log("Usage: node scripts/delete-user-data.js <userId>");
  process.exit(1);
}

const listed = await s3.send(new ListObjectsV2Command({ Bucket: config.bucket, Prefix: `users/${userId}/` }));
for (const o of listed.Contents || []) await s3.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: o.Key }));
for (const rx of await queryByUser(table("prescriptions"), userId)) await deleteItem(table("prescriptions"), { userId, rxId: rx.rxId });
for (const m of await queryByUser(table("medicines"), userId)) await deleteItem(table("medicines"), { userId, medicineId: m.medicineId });
for (const s of await queryByUser(table("symptoms"), userId)) await deleteItem(table("symptoms"), { userId, symptomId: s.symptomId });
for (const o of (await scanAll(table("orders"))).filter((x) => x.userId === userId)) await deleteItem(table("orders"), { orderId: o.orderId });
const user = await getItem(table("users"), { userId });
if (user) {
  if (user.phone) await deleteItem(table("logins"), { loginKey: `phone:${user.phone}` });
  if (user.shareId) await deleteItem(table("logins"), { loginKey: `share:${user.shareId}` });
  await deleteItem(table("users"), { userId });
}
console.log(`🧹 deleted data of ${userId} (${(listed.Contents || []).length} S3 files)`);
