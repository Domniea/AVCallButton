import { getApiClient } from "./client";

export type ChatThreadType = "EVENT_GROUP" | "ZONE" | "DM";

export type ChatMessage = {
  id: string;
  threadId: string;
  senderId: string;
  /** Short label stamped at send — e.g. "Sevro B." */
  senderDisplayName: string | null;
  /** Fresh presigned URL when the sender has a profile photo. */
  senderAvatarUrl?: string | null;
  body: string;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
};

export type ChatThread = {
  id: string;
  type: ChatThreadType;
  workspaceId: string;
  eventId: string | null;
  zoneId: string | null;
  dmKey: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ChatInboxItem = {
  id: string;
  type: ChatThreadType;
  workspaceId: string;
  eventId: string | null;
  eventName: string | null;
  zoneId: string | null;
  zoneName: string | null;
  otherUserId: string | null;
  lastMessage: ChatMessage | null;
  lastReadMessageId: string | null;
  unreadCount: number;
  updatedAt: string;
};

export type ChatInboxResponse = {
  threads: ChatInboxItem[];
};

export type ListThreadMessagesParams = {
  limit?: number;
  /** Paginate older messages (exclusive cursor = message id). */
  before?: string;
  /** Poll newer messages (exclusive cursor = message id). */
  after?: string;
};

export type ListThreadMessagesResponse = {
  messages: ChatMessage[];
  hasMore: boolean;
};

export type MarkThreadReadResponse = {
  threadId: string;
  lastReadMessageId: string | null;
};

export type OpenDmInput = {
  workspaceId: string;
  eventId: string;
  otherUserId: string;
};

export async function fetchChatInbox(
  token: string,
  workspaceId: string,
  eventId: string,
): Promise<ChatInboxResponse> {
  const api = getApiClient();
  const res = await api.get<ChatInboxResponse>("/chat/inbox", {
    params: { workspaceId, eventId },
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.data;
}

export async function listThreadMessages(
  token: string,
  threadId: string,
  params: ListThreadMessagesParams = {},
): Promise<ListThreadMessagesResponse> {
  const api = getApiClient();
  const query: Record<string, string | number> = {};
  if (params.limit != null) query.limit = params.limit;
  if (params.before) query.before = params.before;
  if (params.after) query.after = params.after;

  const res = await api.get<ListThreadMessagesResponse>(
    `/chat/threads/${threadId}/messages`,
    {
      params: query,
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  return res.data;
}

export async function createThreadMessage(
  token: string,
  threadId: string,
  body: string,
): Promise<{ message: ChatMessage }> {
  const api = getApiClient();
  const res = await api.post<{ message: ChatMessage }>(
    `/chat/threads/${threadId}/messages`,
    { body },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export async function updateThreadMessage(
  token: string,
  threadId: string,
  messageId: string,
  body: string,
): Promise<{ message: ChatMessage }> {
  const api = getApiClient();
  const res = await api.patch<{ message: ChatMessage }>(
    `/chat/threads/${threadId}/messages/${messageId}`,
    { body },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export async function deleteThreadMessage(
  token: string,
  threadId: string,
  messageId: string,
): Promise<{ message: ChatMessage }> {
  const api = getApiClient();
  const res = await api.delete<{ message: ChatMessage }>(
    `/chat/threads/${threadId}/messages/${messageId}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export async function markThreadRead(
  token: string,
  threadId: string,
  messageId: string,
): Promise<MarkThreadReadResponse> {
  const api = getApiClient();
  const res = await api.post<MarkThreadReadResponse>(
    `/chat/threads/${threadId}/read`,
    { messageId },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export type HideDmThreadResponse = {
  threadId: string;
  hidden: boolean;
};

/** Hide a DM from the caller's inbox (history kept; resurfaces on new message). */
export async function hideDmThread(
  token: string,
  threadId: string,
): Promise<HideDmThreadResponse> {
  const api = getApiClient();
  const res = await api.post<HideDmThreadResponse>(
    `/chat/threads/${threadId}/hide`,
    {},
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export async function openDmThread(
  token: string,
  data: OpenDmInput,
): Promise<{ thread: ChatThread }> {
  const api = getApiClient();
  const res = await api.post<{ thread: ChatThread }>("/chat/dms", data, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.data;
}

export type AblyTokenRequest = {
  keyName: string;
  ttl?: number;
  capability: string;
  clientId?: string;
  timestamp: number;
  nonce: string;
  mac: string;
};

export type FetchAblyTokenInput = {
  eventId: string;
  /** If set, token is limited to this thread (must be an ACTIVE member). */
  threadId?: string;
  /** Roster-scoped `event:{eventId}` channel for alert-board invalidation. */
  purpose?: "chat" | "alert-board";
};

export type FetchAblyTokenResponse = {
  tokenRequest: AblyTokenRequest;
  channels: string[];
};

export async function fetchAblyToken(
  token: string,
  data: FetchAblyTokenInput,
): Promise<FetchAblyTokenResponse> {
  const api = getApiClient();
  const res = await api.post<FetchAblyTokenResponse>(
    "/chat/ably-token",
    data,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}
