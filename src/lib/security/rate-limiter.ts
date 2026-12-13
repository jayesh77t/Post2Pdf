import type { Request } from 'express';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAt: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private lastPruneAt = Date.now();

  constructor(windowMs: number, maxRequests: number) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
  }

  check(key: string, nowMs: number = Date.now()): RateLimitResult {
    this.pruneIfNeeded(nowMs);

    const windowStart = nowMs - this.windowMs;
    const existing = this.buckets.get(key) ?? { timestamps: [] };
    const active = existing.timestamps.filter((ts) => ts > windowStart);

    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? nowMs;
      const resetAt = oldest + this.windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - nowMs) / 1000));
      this.buckets.set(key, { timestamps: active });
      return {
        allowed: false,
        remaining: 0,
        limit: this.maxRequests,
        resetAt,
        retryAfterSeconds,
      };
    }

    active.push(nowMs);
    this.buckets.set(key, { timestamps: active });
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      limit: this.maxRequests,
      resetAt: nowMs + this.windowMs,
      retryAfterSeconds: 0,
    };
  }

  reset(): void {
    this.buckets.clear();
  }

  private pruneIfNeeded(nowMs: number): void {
    if (nowMs - this.lastPruneAt < this.windowMs) return;
    this.lastPruneAt = nowMs;
    const cutoff = nowMs - this.windowMs;
    for (const [key, entry] of this.buckets.entries()) {
      const valid = entry.timestamps.filter((ts) => ts > cutoff);
      if (valid.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, { timestamps: valid });
      }
    }
  }
}

export class ConcurrencyLimiter {
  private activeCount = 0;
  private readonly maxConcurrent: number;

  constructor(maxConcurrent: number) {
    this.maxConcurrent = maxConcurrent;
  }

  tryAcquire(): boolean {
    if (this.activeCount >= this.maxConcurrent) {
      return false;
    }
    this.activeCount += 1;
    return true;
  }

  release(): void {
    this.activeCount = Math.max(0, this.activeCount - 1);
  }

  getActiveCount(): number {
    return this.activeCount;
  }
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    const firstHop = forwarded.split(',')[0]?.trim();
    if (firstHop) return firstHop;
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}
