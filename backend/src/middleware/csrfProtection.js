import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function parseOrigin(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    return new URL(rawUrl).origin.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Defense-in-depth CSRF protection for cookie-authenticated Express APIs.
 * Validates Origin (or Referer origin) on all browser state-changing requests against
 * the configured `FRONTEND_URL` allowlist, complementing `HttpOnly` + `SameSite` cookies.
 */
export function createCsrfOriginGuard({ allowedOriginsRaw = env.frontendUrl } = {}) {
  const allowedOrigins = new Set(
    allowedOriginsRaw
      .split(',')
      .map((o) => parseOrigin(o.trim()))
      .filter(Boolean),
  );

  return function csrfOriginGuard(req, _res, next) {
    if (!STATE_CHANGING_METHODS.has(req.method)) {
      return next();
    }

    // Check browser-supplied Origin header first, then Referer header
    const originHeader = req.headers?.origin;
    const refererHeader = req.headers?.referer;
    const candidateOrigin = parseOrigin(originHeader) || parseOrigin(refererHeader);

    // Non-browser / same-host CLI or test calls without Origin/Referer pass through
    // (browsers always attach Origin on cross-site state-changing requests)
    if (!candidateOrigin) {
      return next();
    }

    // Permit same-origin requests targeting the API host directly
    const hostHeader = req.headers?.host;
    const requestOrigin = hostHeader ? `${req.protocol}://${hostHeader}`.toLowerCase() : null;

    if (allowedOrigins.has(candidateOrigin) || (requestOrigin && candidateOrigin === requestOrigin)) {
      return next();
    }

    return next(
      new ApiError(
        403,
        'Cross-site state-changing request rejected by CSRF origin policy.',
        'CSRF_ORIGIN_DENIED',
      ),
    );
  };
}
