import type { Message, Realtime } from "ably";

/**
 * Ably v2 `subscribe()` returns a Promise — must be awaited/caught or RN
 * reports an uncaught rejection (often as "undefined is not a function").
 */
export async function subscribeAblyChannel(
  client: Realtime,
  channelName: string,
  eventName: string | readonly string[],
  onMessage: (message: Message) => void,
): Promise<void> {
  const channel = client.channels.get(channelName);
  const events = typeof eventName === "string" ? [eventName] : [...eventName];
  await Promise.all(
    events.map((name) => channel.subscribe(name, onMessage)),
  );
}
