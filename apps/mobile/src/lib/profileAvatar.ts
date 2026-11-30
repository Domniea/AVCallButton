import { File } from "expo-file-system";
import * as FileSystem from "expo-file-system/legacy";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";

import { requestAvatarUpload } from "@av/store/src/auth/auth.api";

/** Cap source size so crop UI + manipulateAsync stay reliable on Android. */
const MAX_CROP_EDGE = 2048;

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

/**
 * Bake EXIF orientation into pixels and return dimensions ImageManipulator
 * will actually use. Android ImagePicker often reports encoded (pre-rotation)
 * width/height that disagree with the bitmap Glide decodes for cropping.
 */
async function normalizeAvatarSource(uri: string): Promise<{
  uri: string;
  width: number;
  height: number;
}> {
  const probe = await manipulateAsync(uri, [], {
    compress: 1,
    format: SaveFormat.JPEG,
  });

  const longest = Math.max(probe.width, probe.height);
  if (longest <= MAX_CROP_EDGE) {
    return {
      uri: probe.uri,
      width: probe.width,
      height: probe.height,
    };
  }

  const scale = MAX_CROP_EDGE / longest;
  const resized = await manipulateAsync(
    probe.uri,
    [
      {
        resize: {
          width: Math.max(1, Math.round(probe.width * scale)),
          height: Math.max(1, Math.round(probe.height * scale)),
        },
      },
    ],
    {
      compress: 1,
      format: SaveFormat.JPEG,
    },
  );

  return {
    uri: resized.uri,
    width: resized.width,
    height: resized.height,
  };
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
  // Android's system photo picker does not need READ_MEDIA_* grants. Requiring
  // them blocks users who deny (or never see) the permission prompt.
  if (Platform.OS === "ios") {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      throw new Error(
        "Photo library permission is required to add a profile photo.",
      );
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: false,
    quality: 1,
    exif: false,
  });

  if (result.canceled || !result.assets[0]?.uri) return null;

  try {
    const normalized = await normalizeAvatarSource(result.assets[0].uri);
    if (normalized.width < 1 || normalized.height < 1) {
      throw new Error("Could not read photo dimensions.");
    }
    return {
      uri: normalized.uri,
      width: normalized.width,
      height: normalized.height,
      contentType: "image/jpeg",
    };
  } catch (err) {
    throw new Error(
      err instanceof Error
        ? err.message
        : "Could not prepare photo for cropping.",
    );
  }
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
  const maxEdge = Math.min(source.width, source.height);
  let size = Math.max(1, Math.round(region.size));
  size = Math.min(size, maxEdge);

  let originX = Math.round(region.originX);
  let originY = Math.round(region.originY);
  originX = Math.max(0, Math.min(originX, source.width - size));
  originY = Math.max(0, Math.min(originY, source.height - size));

  // Android Bitmap.createBitmap throws (often uncaught) if origin+size exceeds
  // the decoded bitmap by even 1px — shrink rather than risk a native crash.
  size = Math.max(
    1,
    Math.min(size, source.width - originX, source.height - originY),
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

  // Read bytes then PUT — `uploadAsync(file://…)` can land empty/tiny objects on device.
  const local = new File(picked.uri);
  if (!local.exists) {
    throw new Error("Selected photo is no longer available");
  }
  const bytes = await local.bytes();
  if (bytes.byteLength < 1) {
    throw new Error("Selected photo is empty");
  }
  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": headers["Content-Type"] },
    body: bytes,
  });
  if (!putRes.ok) {
    throw new Error(`Failed to upload photo (${putRes.status})`);
  }

  return { key, contentType: picked.contentType };
}
