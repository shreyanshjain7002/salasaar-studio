import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

// Load backend/.env reliably regardless of current working directory
const envFilePath = fileURLToPath(new URL('../../.env', import.meta.url));
dotenv.config({ path: envFilePath });

const parsePositiveInt = (rawValue, fallback, min = 1, max = Number.MAX_SAFE_INTEGER) => {
  const parsed = Number.parseInt(String(rawValue ?? ''), 10);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
};

const isNonEmpty = (val) => typeof val === 'string' && val.trim().length > 0;
const nodeEnv = process.env.NODE_ENV?.trim() || 'development';
const rawSameSite = (process.env.COOKIE_SAME_SITE?.trim() || 'lax').toLowerCase();

export const env = Object.freeze({
  nodeEnv,
  port: parsePositiveInt(process.env.PORT, 5000, 1, 65535),
  frontendUrl: process.env.FRONTEND_URL?.trim() || 'http://localhost:5173',
  auth: Object.freeze({
    sessionTtlHours: parsePositiveInt(process.env.ADMIN_SESSION_TTL_HOURS, 12, 1, 168),
    cookieSecure:
      process.env.COOKIE_SECURE !== undefined
        ? process.env.COOKIE_SECURE.trim().toLowerCase() === 'true'
        : nodeEnv === 'production',
    cookieSameSite: rawSameSite === 'strict' ? 'strict' : 'lax',
    lockoutThreshold: parsePositiveInt(process.env.ACCOUNT_LOCKOUT_THRESHOLD, 5, 3, 20),
    lockoutMinutes: parsePositiveInt(process.env.ACCOUNT_LOCKOUT_MINUTES, 15, 1, 1440),
    loginRateLimitMax: parsePositiveInt(process.env.LOGIN_RATE_LIMIT_MAX, 10, 3, 200),
    loginRateLimitWindowMs:
      parsePositiveInt(process.env.LOGIN_RATE_LIMIT_WINDOW_MINUTES, 15, 1, 120) * 60 * 1000,
  }),
  database: Object.freeze({
    // Runtime Express pool connection string (MUST use least-privilege `salasar_app` role)
    url: process.env.DATABASE_URL?.trim() || '',
    // Separate Neon owner/migration connection string — NEVER used by runtime Express pool
    migrationUrlConfigured: isNonEmpty(process.env.DATABASE_MIGRATION_URL),
    expectedRuntimeRole: process.env.DATABASE_RUNTIME_ROLE?.trim() || 'salasar_app',
    get isConfigured() {
      return isNonEmpty(process.env.DATABASE_URL);
    },
  }),
  r2: Object.freeze({
    accountId: process.env.R2_ACCOUNT_ID?.trim() || '',
    accessKeyId: process.env.R2_ACCESS_KEY_ID?.trim() || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY?.trim() || '',
    bucketName: process.env.R2_BUCKET_NAME?.trim() || '',
    endpoint: process.env.R2_ENDPOINT?.trim() || '',
    region: process.env.R2_REGION?.trim() || 'auto',
    publicBaseUrl: process.env.R2_PUBLIC_BASE_URL?.trim() || '',
    maxImageBytes: parsePositiveInt(process.env.R2_MAX_IMAGE_MB, 10, 1, 50) * 1024 * 1024,
    maxBackgroundImageBytes:
      parsePositiveInt(process.env.R2_MAX_BACKGROUND_MB, 25, 1, 50) * 1024 * 1024,
    maxVideoBytes: parsePositiveInt(process.env.R2_MAX_VIDEO_MB, 100, 1, 500) * 1024 * 1024,
    get isConfigured() {
      return (
        isNonEmpty(process.env.R2_ACCOUNT_ID) &&
        isNonEmpty(process.env.R2_ACCESS_KEY_ID) &&
        isNonEmpty(process.env.R2_SECRET_ACCESS_KEY) &&
        isNonEmpty(process.env.R2_BUCKET_NAME) &&
        isNonEmpty(process.env.R2_ENDPOINT)
      );
    },
  }),
});

/**
 * Extracts strictly non-sensitive metadata from a PostgreSQL connection URL.
 * Never returns passwords, full connection strings, or query secrets.
 */
export function parseDatabaseUrlMetadata(rawUrl) {
  if (!isNonEmpty(rawUrl)) {
    return {
      configured: false,
      valid: false,
      error: 'DATABASE_URL is missing or empty.',
      hostname: null,
      isPooler: false,
      username: null,
      database: null,
      sslMode: null,
    };
  }

  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
      return {
        configured: true,
        valid: false,
        error: `Unsupported database URL protocol "${parsed.protocol}". Expected postgresql:// or postgres://.`,
        hostname: null,
        isPooler: false,
        username: null,
        database: null,
        sslMode: null,
      };
    }

    const hostname = parsed.hostname || null;
    if (!hostname) {
      return {
        configured: true,
        valid: false,
        error: 'DATABASE_URL is missing a hostname.',
        hostname: null,
        isPooler: false,
        username: null,
        database: null,
        sslMode: null,
      };
    }

    return {
      configured: true,
      valid: true,
      error: null,
      hostname,
      isPooler: hostname.includes('-pooler.'),
      username: parsed.username || null,
      database: parsed.pathname.replace(/^\/+/, '') || null,
      sslMode: parsed.searchParams.get('sslmode') || null,
    };
  } catch {
    return {
      configured: true,
      valid: false,
      error: 'DATABASE_URL is not a valid PostgreSQL connection URL.',
      hostname: null,
      isPooler: false,
      username: null,
      database: null,
      sslMode: null,
    };
  }
}

/**
 * Validates required runtime environment variables at startup without ever
 * printing or returning secret values (passwords, access keys, or full URLs).
 */
export function validateStartupEnv(targetEnv = env) {
  const errors = [];
  const warnings = [];

  const dbMeta = parseDatabaseUrlMetadata(targetEnv?.database?.url);
  if (!dbMeta.configured) {
    errors.push('DATABASE_URL is required in backend/.env for runtime PostgreSQL connectivity.');
  } else if (!dbMeta.valid) {
    errors.push(dbMeta.error);
  } else {
    const expectedRole = targetEnv?.database?.expectedRuntimeRole || 'salasar_app';
    if (dbMeta.username && dbMeta.username !== expectedRole) {
      warnings.push(
        `DATABASE_URL username is "${dbMeta.username}" instead of expected least-privilege runtime role "${expectedRole}".`,
      );
    }
    if (dbMeta.hostname.endsWith('.neon.tech') && !dbMeta.isPooler) {
      warnings.push(
        `DATABASE_URL hostname "${dbMeta.hostname}" is not a Neon pooled (-pooler) endpoint.`,
      );
    }
    if (dbMeta.sslMode === 'disable') {
      errors.push('DATABASE_URL must not set sslmode=disable for Neon PostgreSQL.');
    } else if (dbMeta.sslMode && dbMeta.sslMode !== 'verify-full') {
      warnings.push(
        `DATABASE_URL uses sslmode=${dbMeta.sslMode}; sslmode=verify-full is recommended for Neon PostgreSQL.`,
      );
    }
  }

  const missingR2Vars = [];
  if (!isNonEmpty(targetEnv?.r2?.accountId)) missingR2Vars.push('R2_ACCOUNT_ID');
  if (!isNonEmpty(targetEnv?.r2?.accessKeyId)) missingR2Vars.push('R2_ACCESS_KEY_ID');
  if (!isNonEmpty(targetEnv?.r2?.secretAccessKey)) missingR2Vars.push('R2_SECRET_ACCESS_KEY');
  if (!isNonEmpty(targetEnv?.r2?.bucketName)) missingR2Vars.push('R2_BUCKET_NAME');
  if (!isNonEmpty(targetEnv?.r2?.endpoint)) missingR2Vars.push('R2_ENDPOINT');

  if (missingR2Vars.length > 0) {
    warnings.push(`Cloudflare R2 is missing variable(s): ${missingR2Vars.join(', ')}.`);
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors),
    warnings: Object.freeze(warnings),
    summary: Object.freeze({
      nodeEnv: targetEnv?.nodeEnv || 'development',
      port: targetEnv?.port ?? 5000,
      database: Object.freeze({
        configured: dbMeta.configured,
        valid: dbMeta.valid,
        hostname: dbMeta.hostname,
        isPooler: dbMeta.isPooler,
        username: dbMeta.username,
        database: dbMeta.database,
        sslMode: dbMeta.sslMode,
        migrationUrlConfigured: Boolean(targetEnv?.database?.migrationUrlConfigured),
      }),
      r2: Object.freeze({
        configured: missingR2Vars.length === 0,
        bucketName: targetEnv?.r2?.bucketName || null,
        missingVars: Object.freeze(missingR2Vars),
      }),
    }),
  });
}
