import { S3Client } from "@aws-sdk/client-s3";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { PollyClient } from "@aws-sdk/client-polly";
import { config } from "../config.js";

// Credentials come from AWS_PROFILE=medkit (~/.aws/credentials) automatically.
const region = config.region;

export const s3 = new S3Client({ region });
export const ddbRaw = new DynamoDBClient({ region });
export const ddb = DynamoDBDocumentClient.from(ddbRaw, {
  marshallOptions: { removeUndefinedValues: true, convertEmptyValues: false },
});
export const polly = new PollyClient({ region });
