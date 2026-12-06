import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is not set`);
  }
  return value;
}

/** User-uploaded files (room docs, avatars). */
export function uploadsBucketName(): string {
  return requireEnv("UPLOADS_BUCKET_NAME");
}

/** App-generated files (QR packs, device configs, exports). */
export function generatedBucketName(): string {
  return requireEnv("GENERATED_BUCKET_NAME");
}

const s3 = new S3Client({});

export const UPLOAD_URL_EXPIRES_IN_SECONDS = 5 * 60;
export const DOWNLOAD_URL_EXPIRES_IN_SECONDS = 5 * 60;
/** Avatars shown in chat/settings — longer so list screens stay valid. */
export const AVATAR_URL_EXPIRES_IN_SECONDS = 60 * 60;

export function bucketNameForEnum(bucket: "UPLOADS" | "GENERATED"): string {
  return bucket === "UPLOADS" ? uploadsBucketName() : generatedBucketName();
}

export async function presignPutObject(params: {
  bucket: string;
  key: string;
  contentType: string;
}): Promise<string> {
  return getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: params.bucket,
      Key: params.key,
      ContentType: params.contentType,
    }),
    { expiresIn: UPLOAD_URL_EXPIRES_IN_SECONDS },
  );
}

export async function presignGetObject(params: {
  bucket: string;
  key: string;
  contentType: string;
  filename: string;
  expiresIn?: number;
}): Promise<string> {
  const safeName = params.filename.replace(/[^\w.\- ()[\]]+/g, "_").slice(0, 180);
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: params.bucket,
      Key: params.key,
      ResponseContentType: params.contentType,
      ResponseContentDisposition: `inline; filename="${safeName}"`,
    }),
    {
      expiresIn: params.expiresIn ?? DOWNLOAD_URL_EXPIRES_IN_SECONDS,
    },
  );
}

export async function objectExists(params: {
  bucket: string;
  key: string;
}): Promise<boolean> {
  try {
    await s3.send(
      new HeadObjectCommand({ Bucket: params.bucket, Key: params.key }),
    );
    return true;
  } catch {
    return false;
  }
}

/** HEAD an object; returns null when missing. */
export async function headObject(params: {
  bucket: string;
  key: string;
}): Promise<{ contentLength: number; contentType: string | undefined } | null> {
  try {
    const res = await s3.send(
      new HeadObjectCommand({ Bucket: params.bucket, Key: params.key }),
    );
    return {
      contentLength: res.ContentLength ?? 0,
      contentType: res.ContentType,
    };
  } catch {
    return null;
  }
}

/** Best-effort delete; missing keys are fine. */
export async function deleteObject(params: {
  bucket: string;
  key: string;
}): Promise<void> {
  try {
    await s3.send(
      new DeleteObjectCommand({
        Bucket: params.bucket,
        Key: params.key,
      }),
    );
  } catch (err) {
    console.warn("S3 delete failed (continuing):", err);
  }
}
