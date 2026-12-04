import { NextResponse } from "next/server";

export type RateLimitTier = "auth" | "read" | "write" | "upload" | "public";

interface RateLimitPolicy {
  limit: number;
  windowMs: number;
}

export const RATE_LIMIT_POLICIES: Record<RateLimitTier, RateLimitPolicy> = {
  auth: { limit: 20, windowMs: 60_000 },
  read: { limit: 120, windowMs: 60_000 },
  write: { limit: 45, windowMs: 60_000 },
  upload: { limit: 15, windowMs: 60_000 },
  public: { limit: 30, windowMs: 60_000 },
};

interface BucketState {
  timestamps: number[];
}

interface RateLimiterStore {
  buckets: Map<string, BucketState>;
  lastPrunedAt: number;
}

declare global {
  var __marklabRateLimiter: RateLimiterStore | undefined;
}

function getLimiterStore(): RateLimiterStore {
  if (!globalThis.__marklabRateLimiter) {
    globalThis.__marklabRateLimiter = {
      buckets: new Map(),
      lastPrunedAt: Date.now(),
    };
  }
  return globalThis.__marklabRateLimiter;
}

function pruneExpiredBuckets(store: RateLimiterStore, now: number) {
  if (now - store.lastPrunedAt < 60_000 && store.buckets.size < 2000) {
    return;
  }
  store.lastPrunedAt = now;
  const maxWindowMs = 60_000;
  for (const [key, state] of store.buckets.entries()) {
    const active = state.timestamps.filter((ts) => now - ts < maxWindowMs);
    if (active.length === 0) {
      store.buckets.delete(key);
    } else {
      state.timestamps = active;
    }
  }
}

export interface RateLimitCheckResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  bucketKey: string,
  tier: RateLimitTier,
  now = Date.now(),
): RateLimitCheckResult {
  const policy = RATE_LIMIT_POLICIES[tier];
  const store = getLimiterStore();
  pruneExpiredBuckets(store, now);

  const fullKey = `${tier}:${bucketKey}`;
  const state = store.buckets.get(fullKey) ?? { timestamps: [] };
  const windowStart = now - policy.windowMs;
  const activeTimestamps = state.timestamps.filter((ts) => ts > windowStart);

  if (activeTimestamps.length >= policy.limit) {
    const oldest = activeTimestamps[0] ?? now;
    const resetAt = oldest + policy.windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
    state.timestamps = activeTimestamps;
    store.buckets.set(fullKey, state);
    return {
      allowed: false,
      limit: policy.limit,
      remaining: 0,
      resetAt,
      retryAfterSeconds,
    };
  }

  activeTimestamps.push(now);
  state.timestamps = activeTimestamps;
  store.buckets.set(fullKey, state);

  const oldest = activeTimestamps[0] ?? now;
  const resetAt = oldest + policy.windowMs;

  return {
    allowed: true,
    limit: policy.limit,
    remaining: Math.max(0, policy.limit - activeTimestamps.length),
    resetAt,
    retryAfterSeconds: 0,
  };
}

export function extractClientIp(request?: Request | null): string {
  if (!request) return "local";
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

export function rateLimitExceededResponse(
  result: RateLimitCheckResult,
): NextResponse {
  return NextResponse.json(
    {
      error: `Too many requests. Please wait ${result.retryAfterSeconds}s and try again.`,
      retryAfterSeconds: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSeconds),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": String(result.remaining),
        "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
      },
    },
  );
}

/**
 * Enforces sliding-window rate limiting for an API route.
 * Returns `null` when allowed, or a 429 `NextResponse` when exceeded.
 */
export function enforceRateLimit(options: {
  request?: Request | null;
  tier: RateLimitTier;
  identifier?: string;
}): NextResponse | null {
  if (process.env.NODE_ENV === "test") {
    return null;
  }
  const key = options.identifier?.trim() || extractClientIp(options.request);
  const result = checkRateLimit(key, options.tier);
  if (!result.allowed) {
    return rateLimitExceededResponse(result);
  }
  return null;
}

export function clearRateLimiter(): void {
  const store = getLimiterStore();
  store.buckets.clear();
}
