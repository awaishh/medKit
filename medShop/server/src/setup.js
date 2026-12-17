// Creates medShop's DynamoDB tables and seeds 3 pharmacies.
import { CreateTableCommand, waitUntilTableExists } from "@aws-sdk/client-dynamodb";
import { ddbRaw, put, T } from "./db.js";

const tables = [
  { TableName: T.shops, key: "shopId" },
  { TableName: T.requests, key: "requestId" },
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

const shops = [
  { shopId: "shop_1", name: "City Care Pharmacy", priority: 1, etaMins: 30, autoMode: false, address: "Lajpat Nagar Market, New Delhi",
    inventory: { "thyronorm 50 mcg": 10, "metformin 500 mg": 50 } },
  { shopId: "shop_2", name: "Winter Well Chemist", priority: 2, etaMins: 35, autoMode: false, address: "Defence Colony, New Delhi",
    inventory: { "metformin 500 mg": 20 } },
  { shopId: "shop_3", name: "Apollo Medicos", priority: 3, etaMins: 40, autoMode: false, address: "South Extension, New Delhi",
    inventory: { "thyronorm 50 mcg": 40, "thyronorm 25 mcg": 10, "amlodipine 5 mg": 30, "metformin 500 mg": 30, "shelcal 500 mg": 15 } },
];
for (const s of shops) {
  await put(T.shops, s);
  console.log("✅ shop", s.priority, s.name);
}
