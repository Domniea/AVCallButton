import os from "node:os";
import type { Api, Bucket } from "sst/constructs";
import { PRISMA_FUNCTION_DEFAULTS } from "./prismaLambda";

export const COGNITO_REGION = "us-east-1";
export const COGNITO_USER_POOL_ID = "us-east-1_9uafTDTow";
export const COGNITO_CLIENT_ID = "48h1itjn5g18fjbsap0cnqrr08";
export const APP_URL = "https://av-call-button-web.vercel.app";

const PROD_WEB_ORIGINS = [APP_URL];
const LOCAL_WEB_ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000"];

/** Browser origins allowed to call the API / upload buckets. */
export function webCorsOrigins(stage: string): string[] {
  if (stage === "prod") return [...PROD_WEB_ORIGINS];

  const origins = new Set([...LOCAL_WEB_ORIGINS, ...PROD_WEB_ORIGINS]);
  // Phone / LAN browsing uses the machine IP, e.g. http://192.168.x.x:3000.
  if (stage === "local") {
    for (const addrs of Object.values(os.networkInterfaces())) {
      for (const addr of addrs ?? []) {
        const family = addr.family;
        const isIpv4 = family === "IPv4" || family === 4;
        if (isIpv4 && !addr.internal) {
          origins.add(`http://${addr.address}:3000`);
        }
      }
    }
  }
  return [...origins];
}

export function apiCors(stage: string) {
  return {
    allowHeaders: ["Authorization", "Content-Type"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"] as (
      | "GET"
      | "POST"
      | "PUT"
      | "DELETE"
      | "PATCH"
      | "OPTIONS"
    )[],
    allowOrigins: webCorsOrigins(stage),
  };
}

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
