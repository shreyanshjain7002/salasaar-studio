import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { defaultAdminAuthModel } from '../models/adminAuth.model.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
  extractSessionCookie,
  hashSessionToken,
} from '../middleware/requireStudioAdmin.js';
import { runDummyPasswordCheck, verifyPasswordArgon2id } from '../utils/password.js';
import { ApiError, asyncHandler } from '../utils/ApiError.js';

function normalizeEmail(raw) {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function normalizeClientIp(req) {
  const raw =
    (typeof req.headers?.['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : null) ||
    req.ip ||
    req.socket?.remoteAddress ||
    null;

  if (!raw) return null;
  // Strip IPv4-mapped IPv6 prefix for clean PostgreSQL inet storage
  const cleaned = raw.startsWith('::ffff:') ? raw.slice(7) : raw;
  return /^[0-9a-fA-F:.]+$/.test(cleaned) ? cleaned : null;
}

function setSessionCookie(res, rawToken, maxAgeMs) {
  res.cookie(ADMIN_SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: env.auth.cookieSecure,
    sameSite: env.auth.cookieSameSite,
    path: '/',
    maxAge: maxAgeMs,
  });
}

function clearSessionCookie(res) {
  res.clearCookie(ADMIN_SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: env.auth.cookieSecure,
    sameSite: env.auth.cookieSameSite,
    path: '/',
  });
}

export function createAuthController({
  authModel = defaultAdminAuthModel,
  sessionTtlHours = env.auth.sessionTtlHours,
  lockoutThreshold = env.auth.lockoutThreshold,
  lockoutMinutes = env.auth.lockoutMinutes,
} = {}) {
  /**
   * POST /api/auth/login
   * Authenticates an administrator using Argon2id, enforces account lockout & brute-force
   * protections, creates a hashed server-side session in Neon, and sets an HttpOnly cookie.
   */
  const login = asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !email.includes('@') || !password) {
      throw new ApiError(400, 'Email and password are required.', 'MISSING_CREDENTIALS');
    }

    const admin = await authModel.findAdminByEmail(email);

    // Fail closed with generic error & timing equalization if account does not exist or is inactive
    if (!admin || !admin.is_active) {
      await runDummyPasswordCheck(password);
      throw new ApiError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    // Enforce temporary account lockout
    if (admin.locked_until && new Date(admin.locked_until).getTime() > Date.now()) {
      throw new ApiError(
        423,
        'This account is temporarily locked due to repeated failed login attempts. Please try again later.',
        'ACCOUNT_LOCKED',
      );
    }

    const passwordValid = await verifyPasswordArgon2id(admin.password_hash, password);
    if (!passwordValid) {
      // An expired lock starts a fresh count; otherwise one wrong password re-locks the account
      const previousAttempts = admin.locked_until ? 0 : Number(admin.failed_login_attempts) || 0;
      const nextAttempts = previousAttempts + 1;
      const lockedUntil =
        nextAttempts >= lockoutThreshold
          ? new Date(Date.now() + lockoutMinutes * 60 * 1000)
          : null;

      await authModel.recordFailedLoginAttempt(admin.id, {
        failedAttempts: nextAttempts,
        lockedUntil,
      });

      if (lockedUntil) {
        throw new ApiError(
          423,
          'Too many failed login attempts. This account has been temporarily locked.',
          'ACCOUNT_LOCKED',
        );
      }

      throw new ApiError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    // Issue cryptographically random opaque session token; store ONLY SHA-256 hash in Neon
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashSessionToken(rawToken);
    const maxAgeMs = sessionTtlHours * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + maxAgeMs);

    const session = await authModel.completeLoginAndCreateSession({
      adminId: admin.id,
      tokenHash,
      ipAddress: normalizeClientIp(req),
      userAgent:
        typeof req.headers?.['user-agent'] === 'string'
          ? req.headers['user-agent'].slice(0, 500)
          : null,
      expiresAt,
    });

    setSessionCookie(res, rawToken, maxAgeMs);

    // Never return password_hash or session token in JSON
    return res.status(200).json({
      success: true,
      data: {
        admin: {
          id: admin.id,
          email: admin.email,
          fullName: admin.full_name,
          role: admin.role,
        },
        session: {
          id: session.id,
          expiresAt: session.expires_at,
        },
      },
    });
  });

  /**
   * GET /api/auth/me (requires requireStudioAdmin)
   * Restores the active authenticated administrator session safely after page refresh.
   */
  const me = (req, res) => {
    return res.status(200).json({
      success: true,
      data: {
        admin: {
          id: req.admin.id,
          email: req.admin.email,
          fullName: req.admin.fullName,
          role: req.admin.role,
          lastLoginAt: req.admin.lastLoginAt ?? null,
        },
        session: {
          id: req.admin.sessionId,
          expiresAt: req.admin.expiresAt ?? null,
        },
      },
    });
  };

  /**
   * POST /api/auth/logout
   * Revokes the current server-side session in Neon and clears the HttpOnly cookie.
   */
  const logout = asyncHandler(async (req, res) => {
    const rawToken = extractSessionCookie(req.headers?.cookie);
    if (rawToken) {
      const tokenHash = hashSessionToken(rawToken);
      await authModel.revokeSessionByTokenHash(tokenHash).catch(() => {});
    }

    clearSessionCookie(res);
    return res.status(200).json({
      success: true,
      message: 'Signed out successfully.',
    });
  });

  return { login, me, logout };
}
