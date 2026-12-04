interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface ServerCacheStore {
  entries: Map<string, CacheEntry<unknown>>;
  inFlight: Map<string, Promise<unknown>>;
}

const MAX_CACHE_ENTRIES = 500;

declare global {
  var __marklabServerCache: ServerCacheStore | undefined;
}

function getStore(): ServerCacheStore {
  if (!globalThis.__marklabServerCache) {
    globalThis.__marklabServerCache = {
      entries: new Map(),
      inFlight: new Map(),
    };
  }
  return globalThis.__marklabServerCache;
}

function evictExpiredIfNeeded(store: ServerCacheStore) {
  if (store.entries.size < MAX_CACHE_ENTRIES) {
    return;
  }
  const now = Date.now();
  for (const [key, entry] of store.entries.entries()) {
    if (entry.expiresAt <= now) {
      store.entries.delete(key);
    }
  }
  // If still above cap, drop oldest inserted entries
  while (store.entries.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = store.entries.keys().next().value;
    if (oldestKey === undefined) break;
    store.entries.delete(oldestKey);
  }
}

/**
 * Caches an async loader in server memory for `ttlMs` milliseconds and
 * deduplicates concurrent in-flight requests for the same key.
 * Bypassed automatically during Vitest (`NODE_ENV === "test"`).
 */
export async function cachedAsync<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  if (process.env.NODE_ENV === "test" || ttlMs <= 0) {
    return loader();
  }

  const store = getStore();
  const now = Date.now();
  const cached = store.entries.get(key) as CacheEntry<T> | undefined;
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const pending = store.inFlight.get(key) as Promise<T> | undefined;
  if (pending) {
    return pending;
  }

  const promise = loader()
    .then((value) => {
      evictExpiredIfNeeded(store);
      store.entries.set(key, {
        value,
        expiresAt: Date.now() + ttlMs,
      });
      return value;
    })
    .finally(() => {
      store.inFlight.delete(key);
    });

  store.inFlight.set(key, promise);
  return promise;
}

export function invalidateCacheKey(key: string): void {
  const store = getStore();
  store.entries.delete(key);
}

export function invalidateCachePrefix(prefix: string): void {
  const store = getStore();
  for (const key of store.entries.keys()) {
    if (key.startsWith(prefix)) {
      store.entries.delete(key);
    }
  }
}

/**
 * Invalidates all domain/data caches after a write mutation so subsequent
 * reads and `router.refresh()` immediately reflect the latest state.
 */
export function invalidateDataCaches(): void {
  const prefixes = [
    "academic-snapshot",
    "admin-overview",
    "cert-workspace",
    "teacher-offerings:",
    "teacher-publishing:",
    "teacher-tracker:",
    "teacher-evaluations:",
    "student-enrollments:",
    "student-workspace:",
    "onboarding-requests",
    "onboarding-catalog",
    "roster-entries",
  ];
  for (const prefix of prefixes) {
    invalidateCachePrefix(prefix);
  }
}

export function invalidateAuthSessionCache(uid?: string): void {
  if (uid) {
    invalidateCacheKey(`auth-session:${uid}`);
  } else {
    invalidateCachePrefix("auth-session:");
  }
}

export function clearServerCache(): void {
  const store = getStore();
  store.entries.clear();
  store.inFlight.clear();
}
