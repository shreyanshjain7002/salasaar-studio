import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function notFoundHandler(req, _res, next) {
  next(
    new ApiError(
      404,
      `Route not found: ${req.method} ${req.originalUrl}`,
      'ROUTE_NOT_FOUND',
    ),
  );
}

export function errorHandler(err, _req, res, _next) {
  // Handle malformed JSON payloads from express.json()
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
      },
    });
  }

  const statusCode =
    Number.isInteger(err?.statusCode) && err.statusCode >= 400 && err.statusCode < 600
      ? err.statusCode
      : 500;

  const code = err?.code || (statusCode === 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR');
  const message =
    statusCode === 500 && env.nodeEnv === 'production'
      ? 'An unexpected internal server error occurred.'
      : err?.message || 'Unexpected server error.';

  if (statusCode >= 500) {
    console.error('[SALASAR Backend Error]', err);
  }

  const payload = {
    success: false,
    error: {
      code,
      message,
      ...(err?.details ? { details: err.details } : {}),
      ...(env.nodeEnv !== 'production' && err?.stack ? { stack: err.stack } : {}),
    },
  };

  return res.status(statusCode).json(payload);
}
