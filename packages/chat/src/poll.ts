/**
 * Safety-net HTTP interval for chat inbox / unread badge.
 * Ably `chat.message.created` is the primary refresh path.
 */
export const CHAT_INBOX_BACKUP_POLL_MS = 90_000;
