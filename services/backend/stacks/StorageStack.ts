import { Duration, RemovalPolicy } from "aws-cdk-lib";
import { Bucket, StackContext } from "sst/constructs";
import { webCorsOrigins } from "./apiShared";

function uploadCors(stage: string) {
  return [
    {
      allowedHeaders: ["*"],
      allowedMethods: ["GET", "PUT", "HEAD"] as ("GET" | "PUT" | "HEAD")[],
      allowedOrigins: webCorsOrigins(stage),
      exposedHeaders: ["ETag"],
    },
  ];
}

/**
 * S3 buckets for private storage.
 *
 * - Uploads: user files (room documents by category, avatars)
 * - Generated: app-created files (QR packs, device configs, exports)
 */
export function StorageStack({ stack, app }: StackContext) {
  const isProd = app.stage === "prod";
  const cdkBucket = {
    autoDeleteObjects: !isProd,
    removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    lifecycleRules: [
      { abortIncompleteMultipartUploadAfter: Duration.days(7) },
    ],
  };

  const cors = uploadCors(app.stage);

  const uploads = new Bucket(stack, "Uploads", {
    cors,
    cdk: { bucket: cdkBucket },
  });

  const generated = new Bucket(stack, "Generated", {
    cors,
    cdk: { bucket: cdkBucket },
  });

  stack.addOutputs({
    UploadsBucketName: uploads.bucketName,
    GeneratedBucketName: generated.bucketName,
  });

  return { uploads, generated };
}
