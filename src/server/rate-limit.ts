import "server-only";

// In-memory token bucket (SECURITY.md S12). Enough for the single-process local MVP; a shared
// store (e.g. Redis) is needed once there is more than one server process.

type Bucket = { tokens: number; updatedAt: number };
const buckets = new Map<string, Bucket>();
const MAX_KEYS = 10_000;

export type RateLimitOptions = { capacity: number; refillPerMinute: number };

/** Takes one token for `key`; false when the bucket is empty. */
export function takeToken(
  key: string,
  { capacity, refillPerMinute }: RateLimitOptions,
  now = Date.now(),
): boolean {
  const b = buckets.get(key) ?? { tokens: capacity, updatedAt: now };
  const refilled = Math.min(capacity, b.tokens + ((now - b.updatedAt) / 60_000) * refillPerMinute);
  const allowed = refilled >= 1;
  buckets.set(key, { tokens: allowed ? refilled - 1 : refilled, updatedAt: now });
  if (buckets.size > MAX_KEYS) {
    // Drop the oldest entries; Map keeps insertion order.
    for (const k of [...buckets.keys()].slice(0, buckets.size - MAX_KEYS)) buckets.delete(k);
  }
  return allowed;
}

export function resetRateLimits(): void {
  buckets.clear();
}

export const ASSISTANT_RATE_LIMIT: RateLimitOptions = { capacity: 10, refillPerMinute: 10 };
