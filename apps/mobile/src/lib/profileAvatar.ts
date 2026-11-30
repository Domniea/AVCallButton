import * as FileSystem from "expo-file-system/legacy";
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

export type UploadedAvatar = {
  key: string;
  contentType: string;
};

/** Open the photo library with a square crop; returns null if canceled. */
export async function pickProfileAvatar(): Promise<PickedAvatar | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error(
      "Photo library permission is required to add a profile photo.",
    );
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.85,
  });

  if (result.canceled || !result.assets[0]?.uri) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    contentType: mimeFromUri(asset.uri, asset.mimeType),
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
