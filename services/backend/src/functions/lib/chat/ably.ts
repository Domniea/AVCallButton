import { Rest, type capabilityOp } from "ably";

import { MembershipStatus } from "../prismaClient";
import { prisma } from "../prisma";

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

export function chatThreadChannelName(threadId: string): string {
  return `thread:${threadId}`;
}

function getAblyRest(): Rest {
  const key = process.env.ABLY_API_KEY?.trim();
  if (!key) {
    throw new Error("ABLY_NOT_CONFIGURED");
  }
  return new Rest({ key });
}

/**
 * Channels the client may subscribe to.
 * - Open thread: that thread only
 * - Inbox (no threadId): every ACTIVE thread on the event
 */
export async function resolveAblySubscribeChannels(params: {
  userId: string;
  eventId: string;
  threadId?: string;
}): Promise<string[]> {
  if (params.threadId) {
    const member = await prisma.chatThreadMember.findUnique({
      where: {
        threadId_userId: {
          threadId: params.threadId,
          userId: params.userId,
        },
      },
      include: { thread: { select: { eventId: true } } },
    });
    if (
      !member ||
      member.status !== MembershipStatus.ACTIVE ||
      member.thread.eventId !== params.eventId
    ) {
      throw new Error("NOT_THREAD_MEMBER");
    }
    return [chatThreadChannelName(params.threadId)];
  }

  const memberships = await prisma.chatThreadMember.findMany({
    where: {
      userId: params.userId,
      status: MembershipStatus.ACTIVE,
      thread: { eventId: params.eventId },
    },
    select: { threadId: true },
  });
  if (memberships.length === 0) {
    throw new Error("NO_CHAT_CHANNELS");
  }

  return memberships.map((m) => chatThreadChannelName(m.threadId));
}

/** Signed Ably TokenRequest for client Realtime auth (subscribe-only). */
export async function createChatAblyTokenRequest(params: {
  userId: string;
  channelNames: string[];
  /** Disambiguate concurrent inbox vs thread connections. */
  clientIdSuffix?: string;
}) {
  if (params.channelNames.length === 0) {
    throw new Error("NO_CHAT_CHANNELS");
  }

  const capability: { [key: string]: capabilityOp[] } = {};
  for (const name of params.channelNames) {
    capability[name] = ["subscribe"];
  }

  const rest = getAblyRest();
  const clientId = params.clientIdSuffix
    ? `${params.userId}:${params.clientIdSuffix}`
    : params.userId;

  return rest.auth.createTokenRequest({
    clientId,
    capability,
    ttl: TOKEN_TTL_MS,
  });
}

export type ChatMessageAblyPayload = {
  id: string;
  threadId: string;
  senderId: string;
  senderDisplayName: string | null;
  senderAvatarUrl?: string | null;
  body: string;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
};

/** Event names clients subscribe to on `thread:{id}` channels. */
export const CHAT_MESSAGE_CREATED_EVENT = "message.created";
export const CHAT_MESSAGE_UPDATED_EVENT = "message.updated";
export const CHAT_MESSAGE_DELETED_EVENT = "message.deleted";

async function publishChatMessageEvent(params: {
  threadId: string;
  eventName: string;
  message: ChatMessageAblyPayload;
}): Promise<void> {
  try {
    const rest = getAblyRest();
    await rest.channels
      .get(chatThreadChannelName(params.threadId))
      .publish(params.eventName, params.message);
  } catch (error) {
    console.error(`Failed to publish ${params.eventName} to Ably:`, error);
  }
}

/** Publish a new message on `thread:{id}`. Never throws — Postgres is truth. */
export async function publishChatMessageCreated(params: {
  threadId: string;
  message: ChatMessageAblyPayload;
}): Promise<void> {
  await publishChatMessageEvent({
    threadId: params.threadId,
    eventName: CHAT_MESSAGE_CREATED_EVENT,
    message: params.message,
  });
}

export async function publishChatMessageUpdated(params: {
  threadId: string;
  message: ChatMessageAblyPayload;
}): Promise<void> {
  await publishChatMessageEvent({
    threadId: params.threadId,
    eventName: CHAT_MESSAGE_UPDATED_EVENT,
    message: params.message,
  });
}

export async function publishChatMessageDeleted(params: {
  threadId: string;
  message: ChatMessageAblyPayload;
}): Promise<void> {
  await publishChatMessageEvent({
    threadId: params.threadId,
    eventName: CHAT_MESSAGE_DELETED_EVENT,
    message: params.message,
  });
}
