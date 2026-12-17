import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand, ScanCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";

dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)), quiet: true });

export const config = {
  region: process.env.AWS_REGION || "ap-southeast-2",
  port: Number(process.env.PORT || 4001),
  webOrigin: process.env.WEB_ORIGIN || "http://localhost:3001",
};

export const T = { shops: "medshop_shops", requests: "medshop_requests" };

export const ddbRaw = new DynamoDBClient({ region: config.region });
export const ddb = DynamoDBDocumentClient.from(ddbRaw, { marshallOptions: { removeUndefinedValues: true } });

export const put = (TableName, Item) => ddb.send(new PutCommand({ TableName, Item }));
export const get = async (TableName, Key) => (await ddb.send(new GetCommand({ TableName, Key }))).Item;
export const del = (TableName, Key) => ddb.send(new DeleteCommand({ TableName, Key }));
export async function scan(TableName) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const r = await ddb.send(new ScanCommand({ TableName, ExclusiveStartKey }));
    items.push(...(r.Items || []));
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}
