import type { Request } from "express";

type Bucket = {
  count: number;
  resetAt: number;
};

export type LimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
};

const MAX_TRACKED_KEYS = 5_000;

/**
 * Simple bounded in-memory sliding-window rate limiter.
 * Suitable for a single Render free web service instance (resets on restart/sleep).
 */
export class FixedWindowLimiter {
  private readonly buckets = new Map<string, Bucket>();

  private prune(now: number) {
    if (this.buckets.size < MAX_TRACKED_KEYS) return;
    for (const [key, bucket] of this.buckets.entries()) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
    // If still full under an attack flood, drop the oldest entries.
    if (this.buckets.size >= MAX_TRACKED_KEYS) {
      let toDrop = Math.floor(MAX_TRACKED_KEYS / 4);
      for (const key of this.buckets.keys()) {
        this.buckets.delete(key);
        toDrop -= 1;
        if (toDrop <= 0) break;
      }
    }
  }

  check(key: string, limit: number, windowMs: number): LimitResult {
    const now = Date.now();
    this.prune(now);

    const safeLimit = Math.max(1, limit);
    const current = this.buckets.get(key);
    if (!current || current.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, retryAfterSeconds: 0 };
    }

    if (current.count >= safeLimit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
      };
    }

    current.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

function readPositiveInt(envName: string, fallback: number): number {
  const raw = process.env[envName]?.trim();
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Reads the proxy-verified client IP (`trust proxy` must be set to `1` on Express
 * so Render's single proxy hop is trusted without allowing client X-Forwarded-For spoofing).
 */
export function getClientIp(req: Request): string {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

export function getRateLimits() {
  return {
    analyzeAnonPerMin: readPositiveInt("ANALYZE_ANON_PER_MIN", 6),
    analyzeAnonPerDay: readPositiveInt("ANALYZE_ANON_PER_DAY", 25),
    analyzeAuthPerMin: readPositiveInt("ANALYZE_AUTH_PER_MIN", 15),
    analyzeAuthPerDay: readPositiveInt("ANALYZE_AUTH_PER_DAY", 80),
    aiDailyCap: readPositiveInt("AI_DAILY_CAP", 300),
    uploadAnonPerMin: readPositiveInt("UPLOAD_ANON_PER_MIN", 10),
    uploadAuthPerMin: readPositiveInt("UPLOAD_AUTH_PER_MIN", 20),
    formSubmitPerMin: readPositiveInt("FORM_SUBMIT_PER_MIN", 10),
  };
}

export function secondsUntilNextUtcDay(): number {
  const now = new Date();
  const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1, Math.ceil((nextMidnight - now.getTime()) / 1000));
}

export function utcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}
