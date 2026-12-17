import { CreateTableCommand, waitUntilTableExists } from "@aws-sdk/client-dynamodb";
import { ddbRaw } from "../src/aws/clients.js";
import { table } from "../src/config.js";

const defs = [
  { name: "users", pk: "userId" },
  { name: "prescriptions", pk: "userId", sk: "rxId" },
  { name: "medicines", pk: "userId", sk: "medicineId" },
  { name: "orders", pk: "orderId" },
  { name: "logins", pk: "loginKey" },              // "phone:<10 digits>" and "share:<id>" -> userId
  { name: "symptoms", pk: "userId", sk: "symptomId" },
];

for (const d of defs) {
  const TableName = table(d.name);
  const KeySchema = [{ AttributeName: d.pk, KeyType: "HASH" }];
  const AttributeDefinitions = [{ AttributeName: d.pk, AttributeType: "S" }];
  if (d.sk) {
    KeySchema.push({ AttributeName: d.sk, KeyType: "RANGE" });
    AttributeDefinitions.push({ AttributeName: d.sk, AttributeType: "S" });
  }
  try {
    await ddbRaw.send(new CreateTableCommand({ TableName, KeySchema, AttributeDefinitions, BillingMode: "PAY_PER_REQUEST" }));
    await waitUntilTableExists({ client: ddbRaw, maxWaitTime: 90 }, { TableName });
    console.log("âœ… created", TableName);
  } catch (e) {
    if (e.name === "ResourceInUseException") console.log("âœ” exists ", TableName);
    else throw e;
  }
}
