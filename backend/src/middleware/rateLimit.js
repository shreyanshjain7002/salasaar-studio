import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Sliding-window in-memory brute-force rate limiter for POST /api/auth/login.
 * Tracks attempts per client IP so credential stuffing is throttled before Argon2id verification.
 */
export function createLoginRateLimiter({
  maxAttempts = env.auth.loginRateLimitMax,
  windowMs = env.auth.loginRateLimitWindowMs,
} = {}) {
  const buckets = new Map();

  return function loginRateLimiter(req, res, next) {
    const now = Date.now();
    const ip =
      req.ip ||
      req.socket?.remoteAddress ||
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : 'unknown');

    const cutoff = now - windowMs;
    const prev = buckets.get(ip) || [];
    const recent = prev.filter((ts) => ts > cutoff);

    if (recent.length >= maxAttempts) {
      const oldestInWindow = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldestInWindow + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return next(
        new ApiError(
          429,
          'Too many login attempts. Please wait before trying again.',
          'TOO_MANY_LOGIN_ATTEMPTS',
          { retryAfterSeconds: retryAfterSec },
        ),
      );
    }

    recent.push(now);
    buckets.set(ip, recent);

    // Opportunistic cleanup to prevent unbounded map growth
    if (buckets.size > 2000) {
      for (const [key, timestamps] of buckets.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          buckets.delete(key);
        }
      }
    }

    return next();
  };
}
