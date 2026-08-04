/**
 * In-memory sliding-window rate limiter.
 *
 * No external dependencies required. Works for single-process deployments
 * (Next.js dev server, single Bun instance). For multi-instance deployments
 * replace `store` with a Redis-backed implementation.
 */

interface RateLimitEntry {
  timestamps: number[];
}

const store = new Map<string, RateLimitEntry>();

// Prune expired entries every 5 minutes to prevent memory leaks.
const PRUNE_INTERVAL_MS = 5 * 60 * 1000;
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store.entries()) {
    if (entry.timestamps.length === 0) {
      store.delete(key);
    } else if (now - entry.timestamps[entry.timestamps.length - 1] > PRUNE_INTERVAL_MS) {
      store.delete(key);
    }
  }
}, PRUNE_INTERVAL_MS).unref?.();

export interface RateLimitOptions {
  /** Sliding window duration in milliseconds. */
  windowMs: number;
  /** Maximum number of requests allowed within the window. */
  max: number;
}

export interface RateLimitResult {
  /** Whether the request is allowed. */
  allowed: boolean;
  /** Remaining requests in the current window. */
  remaining: number;
  /** Epoch ms when the window resets (oldest timestamp + windowMs). */
  resetAt: number;
}

/**
 * Check whether `key` is within the rate limit.
 * Call this at the start of a route handler and return 429 if `allowed` is false.
 *
 * @example
 * const ip = req.headers.get('x-forwarded-for') ?? 'unknown';
 * const { allowed } = checkRateLimit(`login:${ip}`, { windowMs: 15 * 60_000, max: 5 });
 * if (!allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
 */
export function checkRateLimit(key: string, options: RateLimitOptions): RateLimitResult {
  const { windowMs, max } = options;
  const now = Date.now();
  const windowStart = now - windowMs;

  let entry = store.get(key);
  if (!entry) {
    entry = { timestamps: [] };
    store.set(key, entry);
  }

  // Slide the window: drop timestamps older than windowStart.
  entry.timestamps = entry.timestamps.filter((t) => t > windowStart);

  const count = entry.timestamps.length;
  const allowed = count < max;

  if (allowed) {
    entry.timestamps.push(now);
  }

  const resetAt =
    entry.timestamps.length > 0
      ? entry.timestamps[0] + windowMs
      : now + windowMs;

  return {
    allowed,
    remaining: Math.max(0, max - entry.timestamps.length),
    resetAt,
  };
}

/** Convenience: get client IP from a Next.js Request. */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return "unknown";
}
