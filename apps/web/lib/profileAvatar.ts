import {
  requestAvatarUpload,
  type RequestAvatarUploadResponse,
} from "@av/store/src/auth/auth.api";

const OUTPUT_SIZE = 512;
const JPEG_QUALITY = 0.85;
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export type PreparedAvatar = {
  blob: Blob;
  contentType: string;
  originalName: string;
  previewUrl: string;
};

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that image."));
    };
    img.src = url;
  });
}

/**
 * Center-crop to a square and resize for upload (matches mobile avatar size).
 */
export async function prepareProfileAvatar(file: File): Promise<PreparedAvatar> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file (JPEG, PNG, or WebP).");
  }

  const img = await loadImage(file);
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  if (side < 1) throw new Error("Could not read photo dimensions.");

  const originX = Math.floor((img.naturalWidth - side) / 2);
  const originY = Math.floor((img.naturalHeight - side) / 2);

  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process photo.");

  ctx.drawImage(
    img,
    originX,
    originY,
    side,
    side,
    0,
    0,
    OUTPUT_SIZE,
    OUTPUT_SIZE,
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (next) => {
        if (next) resolve(next);
        else reject(new Error("Could not encode photo."));
      },
      "image/jpeg",
      JPEG_QUALITY,
    );
  });

  if (blob.size < 1) throw new Error("Selected photo is empty.");
  if (blob.size > MAX_AVATAR_BYTES) {
    throw new Error("Photo is too large after processing. Try another image.");
  }

  return {
    blob,
    contentType: "image/jpeg",
    originalName: "avatar.jpg",
    previewUrl: URL.createObjectURL(blob),
  };
}

export type UploadedAvatar = {
  key: string;
  contentType: string;
};

/** Presign + S3 PUT. Call `completeAvatarUploadThunk` afterward. */
export async function uploadProfileAvatarBytes(
  token: string,
  prepared: PreparedAvatar,
): Promise<UploadedAvatar> {
  const { key, uploadUrl, headers }: RequestAvatarUploadResponse =
    await requestAvatarUpload(token, {
      contentType: prepared.contentType,
      sizeBytes: prepared.blob.size,
      originalName: prepared.originalName,
    });

  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": headers["Content-Type"] },
    body: prepared.blob,
  });
  if (!putRes.ok) {
    throw new Error(`Failed to upload photo (${putRes.status})`);
  }

  return { key, contentType: prepared.contentType };
}
