import type { NextFunction, Request, Response } from 'express';

/**
 * Simple in-memory sliding-window rate limiter.
 * Stores request timestamps per key and drops entries older than `windowMs`.
 */
export class SlidingWindowLimiter {
  private buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(key: string, now = Date.now()): { allowed: boolean; retryAfterMs: number } {
    const cutoff = now - this.windowMs;
    const prev = this.buckets.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      this.buckets.set(key, active);
      const retryAfterMs = Math.max(0, active[0] + this.windowMs - now);
      return { allowed: false, retryAfterMs };
    }

    active.push(now);
    this.buckets.set(key, active);
    return { allowed: true, retryAfterMs: 0 };
  }

  reset(key?: string): void {
    if (key) {
      this.buckets.delete(key);
    } else {
      this.buckets.clear();
    }
  }
}

export function createRateLimitMiddleware(options: {
  maxRequests: number;
  windowMs: number;
  keyFn: (req: Request) => string;
  message: string;
}) {
  const limiter = new SlidingWindowLimiter(options.maxRequests, options.windowMs);

  const middleware = (req: Request, res: Response, next: NextFunction): void => {
    const key = options.keyFn(req);
    const result = limiter.check(key);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(Math.ceil(result.retryAfterMs / 1000)));
      res.status(429).json({ error: options.message });
      return;
    }
    next();
  };

  return { middleware, limiter };
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

// Login limiter: 10 attempts per minute per IP
export const loginRateLimit = createRateLimitMiddleware({
  maxRequests: 10,
  windowMs: 60_000,
  keyFn: (req) => `login:${getClientIp(req)}`,
  message: 'Too many login attempts. Please wait a minute and try again.'
});
