import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearRateLimiter,
  checkRateLimit,
  RATE_LIMIT_POLICIES,
} from "@/lib/security/rate-limit";
import {
  cachedAsync,
  clearServerCache,
  invalidateCachePrefix,
} from "@/lib/cache/server-cache";

describe("rate-limit", () => {
  afterEach(() => {
    clearRateLimiter();
  });

  it("allows requests within the tier limit and blocks once exceeded", () => {
    const now = 1_700_000_000_000;
    const limit = RATE_LIMIT_POLICIES.upload.limit;

    for (let i = 0; i < limit; i++) {
      const res = checkRateLimit("user-1", "upload", now + i);
      expect(res.allowed).toBe(true);
      expect(res.remaining).toBe(limit - (i + 1));
    }

    const blocked = checkRateLimit("user-1", "upload", now + limit + 1);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    // Different user has independent quota
    const otherUser = checkRateLimit("user-2", "upload", now + limit + 1);
    expect(otherUser.allowed).toBe(true);
  });

  it("resets quota after the sliding window expires", () => {
    const now = 1_700_000_000_000;
    const { limit, windowMs } = RATE_LIMIT_POLICIES.auth;

    for (let i = 0; i < limit; i++) {
      expect(checkRateLimit("10.0.0.1", "auth", now).allowed).toBe(true);
    }
    expect(checkRateLimit("10.0.0.1", "auth", now + 1000).allowed).toBe(false);

    // After windowMs elapses, requests are allowed again
    expect(checkRateLimit("10.0.0.1", "auth", now + windowMs + 1).allowed).toBe(
      true,
    );
  });
});

describe("server-cache", () => {
  afterEach(() => {
    clearServerCache();
    vi.unstubAllEnvs();
  });

  it("caches and deduplicates in-flight calls when not in test bypass", async () => {
    vi.stubEnv("NODE_ENV", "production");
    let calls = 0;
    const loader = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true, calls };
    };

    // Concurrent calls share the same in-flight promise
    const [a, b] = await Promise.all([
      cachedAsync("test:key", 10_000, loader),
      cachedAsync("test:key", 10_000, loader),
    ]);
    expect(calls).toBe(1);
    expect(a).toEqual(b);

    // Subsequent call within TTL hits memory cache
    const c = await cachedAsync("test:key", 10_000, loader);
    expect(calls).toBe(1);
    expect(c.calls).toBe(1);

    // Prefix invalidation clears the cached entry
    invalidateCachePrefix("test:");
    const d = await cachedAsync("test:key", 10_000, loader);
    expect(calls).toBe(2);
    expect(d.calls).toBe(2);
  });
});
