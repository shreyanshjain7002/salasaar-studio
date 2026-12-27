import crypto from 'node:crypto';
import { lookupActiveAdminSession } from '../models/adminAuth.model.js';
import { ApiError } from '../utils/ApiError.js';

export const ADMIN_SESSION_COOKIE_NAME = 'salasar_admin_session';

/**
 * Parses a named cookie value from the HTTP Cookie header without extra dependencies.
 */
export function extractSessionCookie(cookieHeader, cookieName = ADMIN_SESSION_COOKIE_NAME) {
  if (typeof cookieHeader !== 'string' || !cookieHeader.trim()) {
    return null;
  }

  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === cookieName) {
      const rawVal = part.slice(eqIndex + 1).trim();
      if (!rawVal) return null;
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function hashSessionToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Factory for fail-closed studio administrator authentication & authorization middleware.
 * Uses `lookupActiveAdminSession` by default (only columns granted to `salasar_app`);
 * accepts an optional `lookupSession` override strictly for isolated automated testing.
 */
export function createRequireStudioAdmin({ lookupSession = lookupActiveAdminSession } = {}) {
  return async function requireStudioAdmin(req, _res, next) {
    try {
      const rawToken = extractSessionCookie(req.headers?.cookie);
      if (!rawToken || rawToken.length < 16 || rawToken.length > 256) {
        return next(
          new ApiError(
            401,
            'Administrator authentication is required.',
            'ADMIN_AUTH_REQUIRED',
          ),
        );
      }

      const tokenHash = hashSessionToken(rawToken);
      const admin = await lookupSession(tokenHash);

      if (!admin || !admin.id) {
        return next(
          new ApiError(
            401,
            'Invalid, expired, or revoked administrator session.',
            'INVALID_ADMIN_SESSION',
          ),
        );
      }

      req.admin = admin;
      return next();
    } catch (err) {
      if (err?.code === '42P01') {
        return next(
          new ApiError(
            503,
            'Administrator authentication tables are not yet migrated on Neon. Access denied (fail-closed).',
            'ADMIN_AUTH_UNAVAILABLE',
          ),
        );
      }
      if (err instanceof ApiError) {
        return next(err);
      }
      return next(
        new ApiError(
          503,
          'Unable to verify administrator session. Access denied (fail-closed).',
          'ADMIN_AUTH_VERIFICATION_FAILED',
        ),
      );
    }
  };
}

export const requireStudioAdmin = createRequireStudioAdmin();
export default requireStudioAdmin;
