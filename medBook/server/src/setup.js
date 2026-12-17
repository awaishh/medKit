// Creates medBook's DynamoDB tables and seeds delivery captains (riders).
// Demo login: captain@gmail.com / 123456.
import crypto from "crypto";
import { CreateTableCommand, waitUntilTableExists } from "@aws-sdk/client-dynamodb";
import { ddbRaw, put, T } from "./db.js";

// idle spots, same as BASES in index.js
const BASES = { rider_1: { lat: 28.5803, lng: 77.2262 }, rider_2: { lat: 28.5598, lng: 77.2297 }, rider_3: { lat: 28.5716, lng: 77.2512 } };

const tables = [
  { TableName: T.riders, key: "riderId" },
  { TableName: T.jobs, key: "jobId" },
];
for (const { TableName, key } of tables) {
  try {
    await ddbRaw.send(new CreateTableCommand({
      TableName,
      KeySchema: [{ AttributeName: key, KeyType: "HASH" }],
      AttributeDefinitions: [{ AttributeName: key, AttributeType: "S" }],
      BillingMode: "PAY_PER_REQUEST",
    }));
    await waitUntilTableExists({ client: ddbRaw, maxWaitTime: 90 }, { TableName });
    console.log("✅ created", TableName);
  } catch (e) {
    if (e.name === "ResourceInUseException") console.log("✔ exists ", TableName);
    else throw e;
  }
}

const riders = [
  { riderId: "rider_1", name: "Arjun Mehta", email: "captain@gmail.com", vehicle: "Scooter · DL-3S-1234", phone: "+91-98000-00001", status: "FREE", online: false },
  { riderId: "rider_2", name: "Ravi Kumar", email: "ravi@gmail.com", vehicle: "Scooter · DL-8C-5678", phone: "+91-98000-00002", status: "FREE", online: false },
  { riderId: "rider_3", name: "Sunita Yadav", email: "sunita@gmail.com", vehicle: "Scooter · DL-5S-9012", phone: "+91-98000-00003", status: "FREE", online: false },
];
for (const r of riders) {
  const salt = crypto.randomBytes(16).toString("hex");
  const passwordHash = `${salt}:${crypto.scryptSync("123456", salt, 64).toString("hex")}`;
  await put(T.riders, { ...r, ...BASES[r.riderId], passwordHash });
  console.log("✅ rider", r.name, `<${r.email}>`);
}
