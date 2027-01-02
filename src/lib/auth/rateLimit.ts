import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

let redis: Redis | null = null;
let hasLoggedUpstashWarning = false;
export const STAT_MAX_REQUESTS = 120;
export const STAT_WINDOW_MS = 60 * 60 * 1000;
export const API_MAX_REQUESTS = 60;
export const API_WINDOW_MS = 60 * 60 * 1000;
export const GLOBAL_LOGIN_MAX_FAILURES = 5;
export const GLOBAL_LOGIN_LOCKOUT_MS = 60 * 60 * 1000;
const GLOBAL_LOGIN_LOCK_KEY = "rl:{login:global}:lock";
const GLOBAL_LOGIN_FAILURES_KEY = "rl:{login:global}:failures";
const GLOBAL_LOCKOUT_SCRIPT = `#!lua flags=allow-key-locking
local lockTtl = redis.call('PTTL', KEYS[1])
if lockTtl > 0 then
  return {1, lockTtl}
end
local failures = redis.call('INCR', KEYS[2])
if failures == 1 or redis.call('PTTL', KEYS[2]) < 0 then
  redis.call('PEXPIRE', KEYS[2], ARGV[2])
end
if failures >= tonumber(ARGV[1]) then
  redis.call('SET', KEYS[1], '1', 'PX', ARGV[2])
  redis.call('DEL', KEYS[2])
  return {1, tonumber(ARGV[2])}
end
return {0, 0}
`;
const MAX_MEM_CACHE_SIZE = 1_000;
const UPSTASH_PLACEHOLDERS = [
  "your-database.upstash.io",
  "your-upstash-token",
  "your-redis",
  "your-token",
];
type LimiterAlgorithm = ConstructorParameters<typeof Ratelimit>[0]["limiter"];
function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token || !URL.canParse(url)) return null;
  if (
    UPSTASH_PLACEHOLDERS.some(
      (placeholder) => url.includes(placeholder) || token.includes(placeholder),
    )
  )
    return null;
  return { url, token };
}
function getRedis(): Redis | null {
  const config = getUpstashConfig();
  if (!config) {
    if (!hasLoggedUpstashWarning) {
      console.warn(
        "[RateLimit] Upstash Redis credentials not configured. Falling back to in-memory rate limiting. Note: global login lockout requires persistent Redis in multi-instance serverless deployments.",
      );
      hasLoggedUpstashWarning = true;
    }
    return null;
  }
  if (!redis) redis = new Redis(config);
  return redis;
}
function retryAfterFromReset(resetMs: number, nowMs = Date.now()): number {
  return Math.max(0, Math.ceil((resetMs - nowMs) / 1000));
}
function createLazyLimiter(
  prefix: string,
  createAlgorithm: () => LimiterAlgorithm,
): (r: Redis) => Ratelimit {
  let instance: Ratelimit | null = null;
  const ephemeralCache = new Map<string, number>();
  return (r: Redis) => {
    if (!instance) {
      instance = new Ratelimit({
        redis: r,
        limiter: createAlgorithm(),
        prefix,
        ephemeralCache,
      });
    }
    return instance;
  };
}
function pruneExpiredMapEntries<T extends { resetAt: number }>(
  map: Map<string, T>,
  now: number,
): void {
  for (const [key, entry] of map.entries()) {
    if (now > entry.resetAt) {
      map.delete(key);
    }
  }
  if (map.size > MAX_MEM_CACHE_SIZE) {
    const sortedEntries = Array.from(map.entries())
      .sort((a, b) => a[1].resetAt - b[1].resetAt)
      .slice(0, Math.floor(MAX_MEM_CACHE_SIZE / 2));
    for (const [key] of sortedEntries) {
      map.delete(key);
    }
  }
}
export interface ApiRateLimitResult {
  limited: boolean;
  limit: number;
  remaining: number;
  reset: number;
  retryAfterSeconds: number;
}
function createSlidingLimiter(config: {
  prefix: string;
  maxRequests: number;
  windowMs: number;
  windowLabel: "1 h";
}) {
  const getLimiter = createLazyLimiter(config.prefix, () =>
    Ratelimit.slidingWindow(config.maxRequests, config.windowLabel),
  );
  const memStore = new Map<string, { count: number; resetAt: number }>();
  async function consume(key: string): Promise<ApiRateLimitResult> {
    const r = getRedis();
    if (r) {
      try {
        const { success, limit, remaining, reset } =
          await getLimiter(r).limit(key);
        return {
          limited: !success,
          limit,
          remaining,
          reset,
          retryAfterSeconds: success ? 0 : retryAfterFromReset(reset),
        };
      } catch (err) {
        console.warn("[RateLimit] Upstash limit() error, using fallback:", err);
      }
    }
    const now = Date.now();
    const entry = memStore.get(key);
    if (!entry || now > entry.resetAt) {
      pruneExpiredMapEntries(memStore, now);
      const reset = now + config.windowMs;
      memStore.set(key, { count: 1, resetAt: reset });
      return {
        limited: false,
        limit: config.maxRequests,
        remaining: config.maxRequests - 1,
        reset,
        retryAfterSeconds: 0,
      };
    }
    if (entry.count >= config.maxRequests) {
      return {
        limited: true,
        limit: config.maxRequests,
        remaining: 0,
        reset: entry.resetAt,
        retryAfterSeconds: retryAfterFromReset(entry.resetAt, now),
      };
    }
    entry.count += 1;
    return {
      limited: false,
      limit: config.maxRequests,
      remaining: Math.max(0, config.maxRequests - entry.count),
      reset: entry.resetAt,
      retryAfterSeconds: 0,
    };
  }
  return { consume, memStore };
}
type GlobalLoginState =
  | { status: "idle" }
  | { status: "counting"; failures: number; resetAt: number }
  | { status: "locked"; lockedUntil: number };
let memGlobalLoginState: GlobalLoginState = { status: "idle" };
const statLimiter = createSlidingLimiter({
  prefix: "rl:stat",
  maxRequests: STAT_MAX_REQUESTS,
  windowMs: STAT_WINDOW_MS,
  windowLabel: "1 h",
});
const apiLimiter = createSlidingLimiter({
  prefix: "rl:api",
  maxRequests: API_MAX_REQUESTS,
  windowMs: API_WINDOW_MS,
  windowLabel: "1 h",
});
export async function checkRateLimit(
  key: string,
): Promise<{ limited: boolean; retryAfterSeconds: number }> {
  const { limited, retryAfterSeconds } = await statLimiter.consume(key);
  return { limited, retryAfterSeconds };
}
export async function checkApiRateLimit(
  ip: string,
): Promise<ApiRateLimitResult> {
  return apiLimiter.consume(`api:random:${ip}`);
}
export function clearApiRateLimitForTest(ip?: string): void {
  if (ip) apiLimiter.memStore.delete(`api:random:${ip}`);
  else apiLimiter.memStore.clear();
}
export function formatLockoutMessage(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  if (minutes >= 60) {
    const hours = Math.ceil(minutes / 60);
    return `Too many attempts. Try again in ${hours} hour${hours === 1 ? "" : "s"}.`;
  }
  return `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
export function clearGlobalLoginLockoutForTest(): void {
  memGlobalLoginState = { status: "idle" };
}
export async function getGlobalLoginLockout(): Promise<number> {
  const r = getRedis();
  if (r) {
    try {
      const ttlMs = await r.pttl(GLOBAL_LOGIN_LOCK_KEY);
      return ttlMs > 0 ? Math.ceil(ttlMs / 1000) : 0;
    } catch (err) {
      console.warn("[RateLimit] Upstash pttl() error, using fallback:", err);
    }
  }
  const now = Date.now();
  if (memGlobalLoginState.status === "locked") {
    if (now < memGlobalLoginState.lockedUntil)
      return retryAfterFromReset(memGlobalLoginState.lockedUntil, now);
    memGlobalLoginState = { status: "idle" };
  }
  return 0;
}
export async function recordGlobalLoginFailure(): Promise<{
  lockedOut: boolean;
  retryAfterSeconds: number;
}> {
  const r = getRedis();
  if (r) {
    try {
      const [lockedFlag, ttlMs] = await r.eval<number[], [number, number]>(
        GLOBAL_LOCKOUT_SCRIPT,
        [GLOBAL_LOGIN_LOCK_KEY, GLOBAL_LOGIN_FAILURES_KEY],
        [GLOBAL_LOGIN_MAX_FAILURES, GLOBAL_LOGIN_LOCKOUT_MS],
      );
      const lockedOut = Number(lockedFlag) === 1;
      const ms = Number(ttlMs);
      return {
        lockedOut,
        retryAfterSeconds: lockedOut && ms > 0 ? Math.ceil(ms / 1000) : 0,
      };
    } catch (err) {
      console.warn("[RateLimit] Upstash eval() error, using fallback:", err);
    }
  }
  const now = Date.now();
  if (memGlobalLoginState.status === "locked") {
    if (now < memGlobalLoginState.lockedUntil) {
      return {
        lockedOut: true,
        retryAfterSeconds: retryAfterFromReset(
          memGlobalLoginState.lockedUntil,
          now,
        ),
      };
    }
    memGlobalLoginState = { status: "idle" };
  }
  const failures =
    memGlobalLoginState.status === "counting" &&
    now < memGlobalLoginState.resetAt
      ? memGlobalLoginState.failures + 1
      : 1;
  if (failures >= GLOBAL_LOGIN_MAX_FAILURES) {
    memGlobalLoginState = {
      status: "locked",
      lockedUntil: now + GLOBAL_LOGIN_LOCKOUT_MS,
    };
    return {
      lockedOut: true,
      retryAfterSeconds: Math.ceil(GLOBAL_LOGIN_LOCKOUT_MS / 1000),
    };
  }
  memGlobalLoginState = {
    status: "counting",
    failures,
    resetAt:
      memGlobalLoginState.status === "counting" &&
      now < memGlobalLoginState.resetAt
        ? memGlobalLoginState.resetAt
        : now + GLOBAL_LOGIN_LOCKOUT_MS,
  };
  return { lockedOut: false, retryAfterSeconds: 0 };
}
export async function clearGlobalLoginFailures(): Promise<void> {
  const r = getRedis();
  if (r) {
    try {
      await r.del(GLOBAL_LOGIN_FAILURES_KEY);
    } catch (err) {
      console.warn("[RateLimit] Upstash del() error, using fallback:", err);
    }
  }
  if (
    memGlobalLoginState.status === "counting" ||
    (memGlobalLoginState.status === "locked" &&
      Date.now() >= memGlobalLoginState.lockedUntil)
  ) {
    memGlobalLoginState = { status: "idle" };
  }
}
