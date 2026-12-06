import type { Prisma, UserProfile } from "@prisma/client";

import { prisma } from "./prisma";
import {
  parseDisplayName,
  senderLabelFromEmail,
  shortSenderLabel,
} from "./displayName";
import {
  AVATAR_URL_EXPIRES_IN_SECONDS,
  presignGetObject,
  uploadsBucketName,
} from "./s3";

type DbClient = Prisma.TransactionClient | typeof prisma;

export async function getUserProfile(
  db: DbClient,
  userId: string,
): Promise<UserProfile | null> {
  return db.userProfile.findUnique({ where: { userId } });
}

export async function upsertUserDisplayName(
  db: DbClient,
  userId: string,
  displayName: string,
): Promise<UserProfile> {
  const parsed = parseDisplayName(displayName);
  if (!parsed) throw new Error("INVALID_DISPLAY_NAME");

  return db.userProfile.upsert({
    where: { userId },
    create: { userId, displayName: parsed },
    update: { displayName: parsed },
  });
}

export async function setUserAvatar(
  db: DbClient,
  params: { userId: string; avatarKey: string; avatarContentType: string },
): Promise<{ profile: UserProfile; previousAvatarKey: string | null }> {
  const existing = await getUserProfile(db, params.userId);
  if (!existing) throw new Error("PROFILE_REQUIRED");

  const previousAvatarKey =
    existing.avatarKey && existing.avatarKey !== params.avatarKey
      ? existing.avatarKey
      : null;

  const profile = await db.userProfile.update({
    where: { userId: params.userId },
    data: {
      avatarKey: params.avatarKey,
      avatarContentType: params.avatarContentType,
    },
  });

  return { profile, previousAvatarKey };
}

export async function clearUserAvatar(
  db: DbClient,
  userId: string,
): Promise<{ profile: UserProfile; previousAvatarKey: string | null }> {
  const existing = await getUserProfile(db, userId);
  if (!existing) throw new Error("PROFILE_REQUIRED");

  const previousAvatarKey = existing.avatarKey;
  const profile = await db.userProfile.update({
    where: { userId },
    data: {
      avatarKey: null,
      avatarContentType: null,
    },
  });

  return { profile, previousAvatarKey };
}

export async function presignAvatarUrl(
  profile: Pick<UserProfile, "avatarKey" | "avatarContentType"> | null,
): Promise<string | null> {
  if (!profile?.avatarKey || !profile.avatarContentType) return null;
  return presignGetObject({
    bucket: uploadsBucketName(),
    key: profile.avatarKey,
    contentType: profile.avatarContentType,
    filename: "avatar",
    expiresIn: AVATAR_URL_EXPIRES_IN_SECONDS,
  });
}

/** Batch-resolve avatar URLs for chat senders. */
export async function avatarUrlsForUserIds(
  db: DbClient,
  userIds: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(userIds.filter(Boolean))];
  const out = new Map<string, string>();
  if (unique.length === 0) return out;

  const profiles = await db.userProfile.findMany({
    where: { userId: { in: unique } },
    select: { userId: true, avatarKey: true, avatarContentType: true },
  });

  await Promise.all(
    profiles.map(async (profile) => {
      const url = await presignAvatarUrl(profile);
      if (url) out.set(profile.userId, url);
    }),
  );
  return out;
}

/** Resolve the short label stamped onto new chat messages. */
export async function resolveSenderDisplayName(
  db: DbClient,
  params: { userId: string; email?: string | null },
): Promise<string> {
  const profile = await getUserProfile(db, params.userId);
  if (profile?.displayName) return shortSenderLabel(profile.displayName);
  return senderLabelFromEmail(params.email);
}

export type UserPushPrefs = {
  alertPushEnabled: boolean;
  chatPushEnabled: boolean;
};

export function pushPrefsFromProfile(
  profile: Pick<UserProfile, "alertPushEnabled" | "chatPushEnabled"> | null,
): UserPushPrefs {
  return {
    alertPushEnabled: profile?.alertPushEnabled ?? true,
    chatPushEnabled: profile?.chatPushEnabled ?? true,
  };
}

export async function upsertUserPushPrefs(
  db: DbClient,
  params: {
    userId: string;
    email?: string | null;
    alertPushEnabled?: boolean;
    chatPushEnabled?: boolean;
  },
): Promise<UserProfile> {
  const existing = await getUserProfile(db, params.userId);
  const alertPushEnabled =
    params.alertPushEnabled ?? existing?.alertPushEnabled ?? true;
  const chatPushEnabled =
    params.chatPushEnabled ?? existing?.chatPushEnabled ?? true;

  if (existing) {
    return db.userProfile.update({
      where: { userId: params.userId },
      data: { alertPushEnabled, chatPushEnabled },
    });
  }

  const displayName =
    parseDisplayName(senderLabelFromEmail(params.email)) ??
    parseDisplayName("Crew") ??
    "Crew";

  return db.userProfile.create({
    data: {
      userId: params.userId,
      displayName,
      alertPushEnabled,
      chatPushEnabled,
    },
  });
}

/** Drop users who disabled this push channel. Missing profile = allow. */
export async function filterUserIdsForPushType(
  db: DbClient,
  userIds: string[],
  type: "alert" | "chat",
): Promise<string[]> {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return [];

  const profiles = await db.userProfile.findMany({
    where: { userId: { in: unique } },
    select: {
      userId: true,
      alertPushEnabled: true,
      chatPushEnabled: true,
    },
  });
  const byId = new Map(profiles.map((p) => [p.userId, p]));

  return unique.filter((userId) => {
    const profile = byId.get(userId);
    if (!profile) return true;
    return type === "alert"
      ? profile.alertPushEnabled
      : profile.chatPushEnabled;
  });
}
