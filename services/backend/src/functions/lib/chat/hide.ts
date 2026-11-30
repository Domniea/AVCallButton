import type { Prisma } from "@prisma/client";

import { ChatThreadType, MembershipStatus } from "../prismaClient";
import { prisma } from "../prisma";

type DbClient = Prisma.TransactionClient | typeof prisma;

/**
 * Hide a DM from the caller's inbox. History stays; reopen / new message clears it.
 */
export async function hideDmThreadForUser(
  db: DbClient,
  params: { threadId: string; userId: string },
) {
  const member = await db.chatThreadMember.findUnique({
    where: {
      threadId_userId: {
        threadId: params.threadId,
        userId: params.userId,
      },
    },
    include: { thread: { select: { type: true } } },
  });

  if (!member || member.status !== MembershipStatus.ACTIVE) {
    throw new Error("NOT_THREAD_MEMBER");
  }
  if (member.thread.type !== ChatThreadType.DM) {
    throw new Error("NOT_DM_THREAD");
  }

  if (member.hiddenAt) return member;

  return db.chatThreadMember.update({
    where: { id: member.id },
    data: { hiddenAt: new Date() },
  });
}

/** Clear per-user hide for one member (e.g. opener of a DM). */
export async function clearThreadHiddenForUser(
  db: DbClient,
  params: { threadId: string; userId: string },
) {
  await db.chatThreadMember.updateMany({
    where: {
      threadId: params.threadId,
      userId: params.userId,
      hiddenAt: { not: null },
    },
    data: { hiddenAt: null },
  });
}

/** Any new message resurfaces the thread for every member who hid it. */
export async function clearThreadHiddenForAllMembers(
  db: DbClient,
  params: { threadId: string },
) {
  await db.chatThreadMember.updateMany({
    where: {
      threadId: params.threadId,
      hiddenAt: { not: null },
    },
    data: { hiddenAt: null },
  });
}
