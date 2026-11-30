import type { Prisma, UserProfile } from "@prisma/client";

import { prisma } from "./prisma";
import {
  parseDisplayName,
  senderLabelFromEmail,
  shortSenderLabel,
} from "./displayName";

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

/** Resolve the short label stamped onto new chat messages. */
export async function resolveSenderDisplayName(
  db: DbClient,
  params: { userId: string; email?: string | null },
): Promise<string> {
  const profile = await getUserProfile(db, params.userId);
  if (profile?.displayName) return shortSenderLabel(profile.displayName);
  return senderLabelFromEmail(params.email);
}
