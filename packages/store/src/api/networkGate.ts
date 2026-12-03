/**
 * Soft circuit-breaker for offline / flaky networks.
 * When open, callers should skip background polls instead of spamming Axios.
 */

function isNetworkLikeError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const e = err as { response?: unknown; code?: string; message?: string };
  if (e.response) return false;
  if (e.code === "ERR_NETWORK" || e.code === "ECONNABORTED") return true;
  if (e.code === "ERR_NETWORK_GATE") return true;
  const msg = (e.message ?? "").toLowerCase();
  return (
    msg.includes("network error") ||
    msg.includes("offline") ||
    msg.includes("failed to fetch")
  );
}

let openUntil = 0;
let consecutiveFailures = 0;

/** True while we should avoid kicking off new background HTTP. */
export function isNetworkGateOpen(): boolean {
  return Date.now() < openUntil;
}

export function reportNetworkSuccess(): void {
  consecutiveFailures = 0;
  openUntil = 0;
}

export function reportNetworkFailure(err: unknown): void {
  if (!isNetworkLikeError(err)) return;
  consecutiveFailures += 1;
  const backoffMs = Math.min(
    60_000,
    2_000 * 2 ** Math.min(consecutiveFailures - 1, 5),
  );
  openUntil = Math.max(openUntil, Date.now() + backoffMs);
}

export function isNetworkLikeRequestError(err: unknown): boolean {
  return isNetworkLikeError(err);
}
