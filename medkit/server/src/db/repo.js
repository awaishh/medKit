import { PutCommand, GetCommand, QueryCommand, ScanCommand, DeleteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "../aws/clients.js";

export const putItem = (TableName, Item) => ddb.send(new PutCommand({ TableName, Item }));

export const getItem = async (TableName, Key) => (await ddb.send(new GetCommand({ TableName, Key }))).Item;

export const deleteItem = (TableName, Key) => ddb.send(new DeleteCommand({ TableName, Key }));

export async function queryByUser(TableName, userId) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const r = await ddb.send(new QueryCommand({
      TableName,
      KeyConditionExpression: "userId = :u",
      ExpressionAttributeValues: { ":u": userId },
      ExclusiveStartKey,
    }));
    items.push(...(r.Items || []));
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

export async function scanAll(TableName) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const r = await ddb.send(new ScanCommand({ TableName, ExclusiveStartKey }));
    items.push(...(r.Items || []));
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

export const setAttr = (TableName, Key, name, value) =>
  ddb.send(new UpdateCommand({
    TableName,
    Key,
    UpdateExpression: "SET #n = :v",
    ExpressionAttributeNames: { "#n": name },
    ExpressionAttributeValues: { ":v": value },
  }));
