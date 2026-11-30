import type { ChatMessage } from "@av/store";

export function mergeMessagesById(
  existing: ChatMessage[],
  incoming: ChatMessage[],
  mode: "prepend" | "append" | "replace",
): ChatMessage[] {
  if (mode === "replace") return incoming;
  const map = new Map<string, ChatMessage>();
  const ordered =
    mode === "prepend" ? [...incoming, ...existing] : [...existing, ...incoming];
  // Later entries win so edit/delete payloads overwrite the prior body.
  for (const msg of ordered) {
    map.set(msg.id, msg);
  }
  return Array.from(map.values())
    .filter((msg) => !msg.deletedAt)
    .sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
}
