import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)), quiet: true });

export const config = {
  region: process.env.AWS_REGION || "ap-southeast-2",
  port: Number(process.env.PORT || 4002),
  webOrigin: process.env.WEB_ORIGIN || "http://localhost:3002",
  // shared secret for server-to-server calls (same PARTNER_KEY in medKit, medShop and medBook .env)
  partnerKey: process.env.PARTNER_KEY || "dev-partner-key",
};

// TABLE_PREFIX lets the online site use its own tables (e.g. "prod_" -> prod_medbook_riders); empty locally
const P = process.env.TABLE_PREFIX || "";
export const T = { riders: `${P}medbook_riders`, jobs: `${P}medbook_jobs` };

export const ddbRaw = new DynamoDBClient({ region: config.region });
export const ddb = DynamoDBDocumentClient.from(ddbRaw, { marshallOptions: { removeUndefinedValues: true } });

export const put = (TableName, Item) => ddb.send(new PutCommand({ TableName, Item }));
/** Change only some fields of an item (so concurrent writers don't overwrite each other).
 *  set: {field: value}; remove: [field]; onlyIf: {field: value} condition (returns false if it didn't match). */
export async function setFields(TableName, Key, set = {}, remove = [], onlyIf = null) {
  const names = {}, values = {};
  const sets = Object.entries(set).filter(([, v]) => v !== undefined).map(([k, v], i) => { names[`#s${i}`] = k; values[`:s${i}`] = v; return `#s${i} = :s${i}`; });
  const rems = remove.map((k, i) => { names[`#r${i}`] = k; return `#r${i}`; });
  let cond;
  if (onlyIf) cond = Object.entries(onlyIf).map(([k, v], i) => { names[`#c${i}`] = k; values[`:c${i}`] = v; return `#c${i} = :c${i}`; }).join(" AND ");
  const expr = [sets.length ? `SET ${sets.join(", ")}` : "", rems.length ? `REMOVE ${rems.join(", ")}` : ""].filter(Boolean).join(" ");
  try {
    await ddb.send(new UpdateCommand({ TableName, Key, UpdateExpression: expr, ExpressionAttributeNames: names, ...(Object.keys(values).length ? { ExpressionAttributeValues: values } : {}), ...(cond ? { ConditionExpression: cond } : {}) }));
    return true;
  } catch (e) {
    if (e.name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}
export const get = async (TableName, Key) => (await ddb.send(new GetCommand({ TableName, Key }))).Item;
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
