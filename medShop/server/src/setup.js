// Creates medShop's DynamoDB tables and seeds 3 pharmacies at fixed locations (South Delhi).
import { CreateTableCommand, waitUntilTableExists } from "@aws-sdk/client-dynamodb";
import { ddbRaw, put, T } from "./db.js";
import { CATALOG } from "./catalog.js";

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

// Stock: every catalogue item, with a few gaps so the cascade has something to skip.
const stock = (missing = [], low = []) =>
  Object.fromEntries(CATALOG.map((c) => [c.id, missing.includes(c.id) ? 0 : low.includes(c.id) ? 2 : 10 + ((c.price * 7) % 31)]));

const shops = [
  {
    shopId: "shop_1", name: "City Care Pharmacy", priority: 1, prepMins: 10, autoMode: false,
    address: "Central Market, Lajpat Nagar II, New Delhi", lat: 28.5672, lng: 77.2390,
    inventory: stock(["amlodipine-5", "asthalin-inhaler"], ["thyronorm-50"]),
  },
  {
    shopId: "shop_2", name: "Winter Well Chemist", priority: 2, prepMins: 12, autoMode: false,
    address: "Defence Colony Market, New Delhi", lat: 28.5745, lng: 77.2318,
    inventory: stock(["thyronorm-50", "thyronorm-25", "refresh-tears"]),
  },
  {
    shopId: "shop_3", name: "Apollo Medicos", priority: 3, prepMins: 8, autoMode: false,
    address: "South Extension Part I, New Delhi", lat: 28.5703, lng: 77.2211,
    inventory: stock([]),
  },
];
for (const s of shops) {
  await put(T.shops, s);
  console.log("✅ shop", s.priority, s.name, `(${Object.keys(s.inventory).length} medicines)`);
}
