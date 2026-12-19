import { createHash, timingSafeEqual } from "node:crypto";

interface RateEntry {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateEntry>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  backend: "upstash" | "memory";
}

/**
 * Extracts a hashed client IP key for IP-based rate limiting without storing raw IPs.
 */
export function getClientIpKey(headers: Headers): string {
  const raw =
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip")?.trim() ||
    "unknown";
  return createHash("sha256").update(raw).digest("hex").slice(0, 16);
}

/**
 * Synchronous in-memory sliding-window rate limiter (fallback & unit-test helper).
 */
export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const existing = rateBuckets.get(params.key);

  if (!existing || now >= existing.resetAt) {
    rateBuckets.set(params.key, {
      count: 1,
      resetAt: now + params.windowMs,
    });
    return {
      allowed: true,
      remaining: Math.max(0, params.limit - 1),
      retryAfterSec: 0,
    };
  }

  if (existing.count >= params.limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, params.limit - existing.count),
    retryAfterSec: 0,
  };
}

/**
 * Distributed Upstash Redis REST rate limiter for multi-instance serverless safety.
 * Fails safely to the in-memory limiter if Upstash env vars are unset or unreachable.
 */
export async function checkDistributedRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<RateLimitResult> {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, "");
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (restUrl && restToken) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    try {
      const redisKey = `tf:rl:${params.key}`;
      const res = await fetch(`${restUrl}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${restToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", redisKey],
          ["PEXPIRE", redisKey, params.windowMs, "NX"],
          ["PTTL", redisKey],
        ]),
        signal: controller.signal,
      });

      if (res.ok) {
        const data = (await res.json()) as { result?: number }[];
        const count = Number(data?.[0]?.result ?? 1);
        const pttl = Number(data?.[2]?.result ?? params.windowMs);
        const allowed = count <= params.limit;
        return {
          allowed,
          remaining: Math.max(0, params.limit - count),
          retryAfterSec: allowed
            ? 0
            : Math.max(1, Math.ceil((pttl > 0 ? pttl : params.windowMs) / 1000)),
          backend: "upstash",
        };
      }
    } catch {
      // Fail safely to local memory limiter if Redis is temporarily unavailable
    } finally {
      clearTimeout(timer);
    }
  }

  const local = checkRateLimit(params);
  return { ...local, backend: "memory" };
}

/**
 * Rejects open redirects, javascript:/data: schemes, protocol-relative URLs, and control chars.
 */
export function sanitizeInternalPath(
  raw: unknown,
  fallback = "/dashboard"
): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed.slice(0, 300);
}

/**
 * Constant-time secret string comparison to prevent timing side-channel attacks.
 */
export function safeSecretCompare(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function sanitizeTextInput(
  raw: unknown,
  maxLength: number
): string | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
  return cleaned.slice(0, maxLength);
}
