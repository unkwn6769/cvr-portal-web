import type { Context } from 'hono';
import type { ServerConfig } from './config.js';

interface WindowEntry {
  timestamps: number[];
}

export class SlidingWindowLimiter {
  private readonly buckets = new Map<string, WindowEntry>();
  private lastCleanup = Date.now();

  check(key: string, maxRequests: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    this.maybeCleanup(now, Math.max(windowMs, 15 * 60 * 1000));

    const cutoff = now - windowMs;
    let entry = this.buckets.get(key);
    if (!entry) {
      entry = { timestamps: [] };
      this.buckets.set(key, entry);
    }

    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

    if (entry.timestamps.length >= maxRequests) {
      const oldest = entry.timestamps[0];
      const retryAfterMs = Math.max(1000, oldest + windowMs - now);
      return { allowed: false, retryAfterSec: Math.ceil(retryAfterMs / 1000) };
    }

    entry.timestamps.push(now);
    return { allowed: true, retryAfterSec: 0 };
  }

  private maybeCleanup(now: number, maxAgeMs: number): void {
    if (now - this.lastCleanup < 5 * 60 * 1000) return;
    this.lastCleanup = now;
    const cutoff = now - maxAgeMs;
    for (const [k, v] of this.buckets.entries()) {
      v.timestamps = v.timestamps.filter((t) => t > cutoff);
      if (v.timestamps.length === 0) {
        this.buckets.delete(k);
      }
    }
  }
}

export function getClientIp(c: Context, config: ServerConfig): string {
  if (config.trustProxy) {
    const xff = c.req.header('x-forwarded-for');
    if (xff) {
      const first = xff.split(',')[0]?.trim();
      if (first) return first;
    }
    const realIp = c.req.header('x-real-ip')?.trim();
    if (realIp) return realIp;
  }
  return 'local-client';
}

export const otpRollLimiter = new SlidingWindowLimiter();
export const otpIpLimiter = new SlidingWindowLimiter();
export const otpVerifyLimiter = new SlidingWindowLimiter();
export const proxyIpLimiter = new SlidingWindowLimiter();
