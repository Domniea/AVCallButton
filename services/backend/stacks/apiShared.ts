import type { Api, Bucket } from "sst/constructs";
import { PRISMA_FUNCTION_DEFAULTS } from "./prismaLambda";

export const COGNITO_REGION = "us-east-1";
export const COGNITO_USER_POOL_ID = "us-east-1_9uafTDTow";
export const COGNITO_CLIENT_ID = "48h1itjn5g18fjbsap0cnqrr08";
export const APP_URL = "https://av-call-button-web.vercel.app";

export const API_CORS = {
  allowHeaders: ["Authorization", "Content-Type"],
  allowMethods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"] as (
    | "GET"
    | "POST"
    | "PUT"
    | "DELETE"
    | "PATCH"
    | "OPTIONS"
  )[],
  allowOrigins: [
    "http://localhost:3000",
    "https://av-call-button-web.vercel.app",
  ],
};

export function apiFunctionDefaults(buckets: {
  uploads: Bucket;
  generated: Bucket;
}) {
  return {
    environment: {
      COGNITO_REGION,
      COGNITO_USER_POOL_ID,
      COGNITO_CLIENT_ID,
      DATABASE_URL: process.env.DATABASE_URL!,
      VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY ?? "",
      VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY ?? "",
      VAPID_SUBJECT: process.env.VAPID_SUBJECT ?? "mailto:domniea@gmail.com",
      ABLY_API_KEY: process.env.ABLY_API_KEY ?? "",
      SES_FROM_EMAIL: "domniea@gmail.com",
      APP_URL,
      UPLOADS_BUCKET_NAME: buckets.uploads.bucketName,
      GENERATED_BUCKET_NAME: buckets.generated.bucketName,
    },
    ...PRISMA_FUNCTION_DEFAULTS,
  };
}

/** IAM for route Lambdas that need SES / Cognito admin / S3 buckets. */
export function attachApiRoutePermissions(
  api: Api,
  buckets: { uploads: Bucket; generated: Bucket },
) {
  api.attachPermissions([
    "ses:SendEmail",
    "ses:SendRawEmail",
    "cognito-idp:AdminDeleteUser",
    "cognito-idp:AdminGetUser",
    buckets.uploads,
    buckets.generated,
  ]);
}
