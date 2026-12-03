export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

const ALLOWED_CONTENT_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "application/zip",
  "text/plain",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

const ALLOWED_AVATAR_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

export function isAllowedContentType(value: string): boolean {
  return ALLOWED_CONTENT_TYPES.has(value);
}

const ROOM_FILE_CATEGORIES = new Set(["SCHEDULE", "REFERENCE", "OTHER"]);

/** Room document purpose bucket; defaults to OTHER when omitted. */
export function parseRoomFileCategory(
  value: unknown,
): "SCHEDULE" | "REFERENCE" | "OTHER" {
  if (typeof value !== "string") return "OTHER";
  const normalized = value.trim().toUpperCase();
  if (ROOM_FILE_CATEGORIES.has(normalized)) {
    return normalized as "SCHEDULE" | "REFERENCE" | "OTHER";
  }
  return "OTHER";
}

export function isAllowedAvatarContentType(value: string): boolean {
  return ALLOWED_AVATAR_CONTENT_TYPES.has(value);
}

export function parseSizeBytes(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  if (value < 1 || value > MAX_UPLOAD_BYTES) return null;
  return value;
}

export function parseAvatarSizeBytes(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  if (value < 1 || value > MAX_AVATAR_BYTES) return null;
  return value;
}

/** Basename only; strip path and unsafe characters. */
export function sanitizeOriginalName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const base = value.replace(/\\/g, "/").split("/").pop()?.trim() ?? "";
  if (!base) return null;
  const cleaned = base.replace(/[^\w.\- ()[\]]+/g, "_").slice(0, 180);
  if (!cleaned || cleaned === "." || cleaned === "..") return null;
  return cleaned;
}

export function roomFileKey(params: {
  workspaceId: string;
  eventId: string;
  roomId: string;
  fileId: string;
  originalName: string;
}): string {
  return `workspaces/${params.workspaceId}/events/${params.eventId}/rooms/${params.roomId}/${params.fileId}/${params.originalName}`;
}

export function avatarKey(params: {
  userId: string;
  fileId: string;
  originalName: string;
}): string {
  return `avatars/${params.userId}/${params.fileId}/${params.originalName}`;
}

/** True when key is a profile avatar owned by this user. */
export function isOwnedAvatarKey(userId: string, key: string): boolean {
  return key.startsWith(`avatars/${userId}/`) && !key.includes("..");
}
