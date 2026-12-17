// Creates medBook's DynamoDB tables and seeds delivery riders.
import { CreateTableCommand, waitUntilTableExists } from "@aws-sdk/client-dynamodb";
import { ddbRaw, put, T } from "./db.js";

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
  { riderId: "rider_1", name: "Ravi Kumar", vehicle: "🛵 Scooter DL-3S-1234", phone: "+91-98000-00001", status: "FREE" },
  { riderId: "rider_2", name: "Sunita Yadav", vehicle: "🛵 Scooter DL-8C-5678", phone: "+91-98000-00002", status: "FREE" },
];
for (const r of riders) {
  await put(T.riders, r);
  console.log("✅ rider", r.name);
}
