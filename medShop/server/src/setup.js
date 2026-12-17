// Creates medShop's DynamoDB tables and seeds 3 pharmacies at fixed locations (South Delhi).
import crypto from "crypto";
import { CreateTableCommand, waitUntilTableExists } from "@aws-sdk/client-dynamodb";
import { ddbRaw, put, scan, del, T } from "./db.js";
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

// Two partner pharmacies (one browser window each in the demo).
// The nearest one (shop_1) is out of Thyronorm 50, so the order naturally moves to shop_2.
const shops = [
  {
    shopId: "shop_1", name: "City Care Pharmacy", priority: 1, prepMins: 10, autoMode: false,
    address: "Central Market, Lajpat Nagar II, New Delhi", lat: 28.5672, lng: 77.2390,
    inventory: stock(["thyronorm-50", "amlodipine-5", "asthalin-inhaler"]),
  },
  {
    shopId: "shop_2", name: "Apollo Medicos", priority: 2, prepMins: 8, autoMode: false,
    address: "Defence Colony Market, New Delhi", lat: 28.5745, lng: 77.2318,
    inventory: stock(["refresh-tears"]),
  },
];
// owner logins (no sign-up: accounts are made here). Password for both: 123456
const OWNERS = { shop_1: "citycare@gmail.com", shop_2: "apollo@gmail.com" };
const hashPassword = (pw) => { const salt = crypto.randomBytes(16).toString("hex"); return `${salt}:${crypto.scryptSync(pw, salt, 64).toString("hex")}`; };
for (const s of shops) {
  s.ownerEmail = OWNERS[s.shopId];
  s.passwordHash = hashPassword("123456");
  await put(T.shops, s);
  console.log("✅ shop", s.priority, s.name, `(${Object.keys(s.inventory).length} medicines)`);
}
// remove shops from older setups (e.g. a third shop)
for (const old of await scan(T.shops)) {
  if (!shops.some((s) => s.shopId === old.shopId)) {
    await del(T.shops, { shopId: old.shopId });
    console.log("🗑️  removed old shop", old.name);
  }
}
