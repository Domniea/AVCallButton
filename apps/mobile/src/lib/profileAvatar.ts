import * as FileSystem from "expo-file-system/legacy";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

import { requestAvatarUpload } from "@av/store/src/auth/auth.api";

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
};

function mimeFromUri(uri: string, reported?: string | null): string {
  const trimmed = reported?.trim();
  if (trimmed && trimmed !== "application/octet-stream") return trimmed;
  const ext = uri.split(".").pop()?.toLowerCase()?.split("?")[0] ?? "";
  return EXT_TO_MIME[ext] ?? "image/jpeg";
}

function originalNameFromUri(uri: string, contentType: string): string {
  const base = uri.split("/").pop()?.split("?")[0] ?? "";
  if (base && /\.\w+$/.test(base)) return base.slice(0, 120);
  if (contentType.includes("png")) return "avatar.png";
  if (contentType.includes("webp")) return "avatar.webp";
  return "avatar.jpg";
}

async function resolveSizeBytes(uri: string): Promise<number> {
  const info = await FileSystem.getInfoAsync(uri);
  if (info.exists && typeof info.size === "number" && info.size > 0) {
    return info.size;
  }
  throw new Error("Could not read photo size");
}

export type PickedAvatar = {
  uri: string;
  contentType: string;
};

/** Full library image before the circular crop UI. */
export type AvatarCropSource = {
  uri: string;
  width: number;
  height: number;
  contentType: string;
};

export type UploadedAvatar = {
  key: string;
  contentType: string;
};

/** Open the photo library (no system square editor). */
export async function pickProfileAvatarSource(): Promise<AvatarCropSource | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error(
      "Photo library permission is required to add a profile photo.",
    );
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: false,
    quality: 1,
  });

  if (result.canceled || !result.assets[0]?.uri) return null;
  const asset = result.assets[0];
  const width = asset.width || 0;
  const height = asset.height || 0;
  if (width < 1 || height < 1) {
    throw new Error("Could not read photo dimensions.");
  }

  return {
    uri: asset.uri,
    width,
    height,
    contentType: mimeFromUri(asset.uri, asset.mimeType),
  };
}

/** Crop the circle’s bounding square and resize for upload. */
export async function cropAvatarRegion(
  source: AvatarCropSource,
  region: {
    originX: number;
    originY: number;
    size: number;
    outputSize: number;
  },
): Promise<PickedAvatar> {
  const size = Math.max(1, Math.floor(region.size));
  const originX = Math.max(
    0,
    Math.min(Math.floor(region.originX), source.width - size),
  );
  const originY = Math.max(
    0,
    Math.min(Math.floor(region.originY), source.height - size),
  );

  const result = await manipulateAsync(
    source.uri,
    [
      {
        crop: {
          originX,
          originY,
          width: size,
          height: size,
        },
      },
      {
        resize: {
          width: region.outputSize,
          height: region.outputSize,
        },
      },
    ],
    {
      compress: 0.85,
      format: SaveFormat.JPEG,
    },
  );

  return {
    uri: result.uri,
    contentType: "image/jpeg",
  };
}

/**
 * Presign + S3 PUT. Call `completeAvatarUploadThunk` afterward to attach
 * the key to the user profile and refresh Redux.
 */
export async function uploadProfileAvatarBytes(
  token: string,
  picked: PickedAvatar,
): Promise<UploadedAvatar> {
  const sizeBytes = await resolveSizeBytes(picked.uri);
  const originalName = originalNameFromUri(picked.uri, picked.contentType);

  const { key, uploadUrl, headers } = await requestAvatarUpload(token, {
    contentType: picked.contentType,
    sizeBytes,
    originalName,
  });

  const uploaded = await FileSystem.uploadAsync(uploadUrl, picked.uri, {
    httpMethod: "PUT",
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers: { "Content-Type": headers["Content-Type"] },
  });
  if (uploaded.status < 200 || uploaded.status >= 300) {
    throw new Error(`Failed to upload photo (${uploaded.status})`);
  }

  return { key, contentType: picked.contentType };
}
