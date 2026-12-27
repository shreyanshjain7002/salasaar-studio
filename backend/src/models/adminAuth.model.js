import { getDatabasePool } from '../config/database.js';
import { ApiError } from '../utils/ApiError.js';

function mapAuthSchemaError(err) {
  if (err?.code === '42P01') {
    return new ApiError(
      503,
      'Administrator authentication tables (admin_users / admin_sessions) are not yet migrated on Neon. Execute 001_initial_neon_schema.sql after approval.',
      'SCHEMA_NOT_MIGRATED',
    );
  }
  return err;
}

/**
 * Fetches an admin user by normalized lowercase email using ONLY columns granted to `salasar_app`.
 */
export async function findAdminByEmail(email) {
  const pool = getDatabasePool();
  try {
    const result = await pool.query(
      `
      SELECT
        id,
        email,
        full_name,
        password_hash,
        role,
        is_active,
        failed_login_attempts,
        locked_until,
        last_login_at
      FROM public.admin_users
      WHERE email = $1
      LIMIT 1
      `,
      [email],
    );
    return result.rows[0] ?? null;
  } catch (err) {
    throw mapAuthSchemaError(err);
  }
}

/**
 * Updates only the login lockout columns granted to `salasar_app` (`failed_login_attempts`, `locked_until`).
 */
export async function recordFailedLoginAttempt(adminId, { failedAttempts, lockedUntil }) {
  const pool = getDatabasePool();
  try {
    await pool.query(
      `
      UPDATE public.admin_users
      SET
        failed_login_attempts = $2,
        locked_until = $3
      WHERE id = $1
      `,
      [adminId, failedAttempts, lockedUntil],
    );
  } catch (err) {
    throw mapAuthSchemaError(err);
  }
}

/**
 * Transactionally resets lockout counters, stamps `last_login_at`, and inserts a hashed
 * server-side session row into `public.admin_sessions`.
 */
export async function completeLoginAndCreateSession({
  adminId,
  tokenHash,
  ipAddress = null,
  userAgent = null,
  expiresAt,
}) {
  const pool = getDatabasePool();
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');

    await client.query(
      `
      UPDATE public.admin_users
      SET
        failed_login_attempts = 0,
        locked_until = NULL,
        last_login_at = now()
      WHERE id = $1
      `,
      [adminId],
    );

    const sessionRes = await client.query(
      `
      INSERT INTO public.admin_sessions (
        admin_user_id,
        token_hash,
        ip_address,
        user_agent,
        expires_at
      )
      VALUES ($1, $2, $3::inet, $4, $5)
      RETURNING id, expires_at, created_at
      `,
      [adminId, tokenHash, ipAddress, userAgent, expiresAt],
    );

    await client.query('COMMIT');
    return sessionRes.rows[0];
  } catch (err) {
    if (client) {
      await client.query('ROLLBACK').catch(() => {});
    }
    throw mapAuthSchemaError(err);
  } finally {
    if (client) client.release();
  }
}

/**
 * Looks up an active, non-revoked, unexpired session joined to an active admin user.
 * A login lockout does not end existing sessions, so failed guesses by a stranger can't sign
 * the real administrator out.
 * Never returns `password_hash` or `token_hash`.
 */
export async function lookupActiveAdminSession(tokenHash) {
  const pool = getDatabasePool();
  try {
    const result = await pool.query(
      `
      SELECT
        u.id,
        u.email,
        u.full_name,
        u.role,
        u.last_login_at,
        s.id AS session_id,
        s.expires_at
      FROM public.admin_sessions s
      INNER JOIN public.admin_users u ON u.id = s.admin_user_id
      WHERE s.token_hash = $1
        AND s.revoked_at IS NULL
        AND s.expires_at > now()
        AND u.is_active = true
      LIMIT 1
      `,
      [tokenHash],
    );

    const row = result.rows[0];
    if (!row) return null;

    // Best-effort sliding activity timestamp update
    pool
      .query(`UPDATE public.admin_sessions SET last_seen_at = now() WHERE id = $1`, [row.session_id])
      .catch(() => {});

    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      lastLoginAt: row.last_login_at ?? null,
      sessionId: row.session_id,
      expiresAt: row.expires_at,
    };
  } catch (err) {
    throw mapAuthSchemaError(err);
  }
}

export async function revokeSessionByTokenHash(tokenHash) {
  const pool = getDatabasePool();
  try {
    const result = await pool.query(
      `
      UPDATE public.admin_sessions
      SET revoked_at = now()
      WHERE token_hash = $1
        AND revoked_at IS NULL
      RETURNING id
      `,
      [tokenHash],
    );
    return Boolean(result.rows[0]);
  } catch (err) {
    throw mapAuthSchemaError(err);
  }
}

export const defaultAdminAuthModel = Object.freeze({
  findAdminByEmail,
  recordFailedLoginAttempt,
  completeLoginAndCreateSession,
  lookupActiveAdminSession,
  revokeSessionByTokenHash,
});
