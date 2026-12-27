import dns from 'node:dns/promises';
import pg from 'pg';
import { env, parseDatabaseUrlMetadata } from './env.js';

const { Pool } = pg;

const DNS_ERROR_CODES = new Set([
  'ENOTFOUND',
  'EAI_AGAIN',
  'EAI_FAIL',
  'EREFUSED',
  'ESERVFAIL',
  'EBADNAME',
  'ETIMEOUT',
]);

const PG_AUTH_ERROR_CODES = new Set(['28P01', '28000', '28001']);
const NETWORK_ERROR_CODES = new Set(['ECONNREFUSED', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'ECONNRESET']);

/**
 * Classifies a database connectivity error without ever exposing credentials or full URLs,
 * distinguishing DNS resolution failures from PostgreSQL authentication, TLS, or network failures.
 */
export function classifyDatabaseError(err, rawUrl = env.database.url) {
  const dbMeta = parseDatabaseUrlMetadata(rawUrl);
  const code = err?.code || null;
  const rawMessage = String(err?.message || '');

  if (!dbMeta.configured || !dbMeta.valid) {
    return {
      category: 'DATABASE_CONFIG_ERROR',
      code: code || 'DATABASE_CONFIG_ERROR',
      hostname: dbMeta.hostname,
      isPooler: dbMeta.isPooler,
      message: dbMeta.error || 'DATABASE_URL is not properly configured.',
    };
  }

  if (DNS_ERROR_CODES.has(code) || /getaddrinfo|RCODE_REFUSED|DNS operation refused/i.test(rawMessage)) {
    return {
      category: 'DNS_RESOLUTION_FAILED',
      code: code || 'ENOTFOUND',
      hostname: dbMeta.hostname,
      isPooler: dbMeta.isPooler,
      message: `DNS resolution failed for Neon hostname "${dbMeta.hostname}" (${code || 'DNS_ERROR'}). Verify the active system DNS resolver is not refusing queries for *.aws.neon.tech.`,
    };
  }

  if (PG_AUTH_ERROR_CODES.has(code) || /password authentication failed|role .* does not exist/i.test(rawMessage)) {
    return {
      category: 'POSTGRES_AUTH_FAILED',
      code: code || '28P01',
      hostname: dbMeta.hostname,
      isPooler: dbMeta.isPooler,
      message: `PostgreSQL authentication failed on "${dbMeta.hostname}" for role "${dbMeta.username || 'unknown'}".`,
    };
  }

  if (/SSL|TLS|certificate|self[- ]signed|DEPTH_ZERO_SELF_SIGNED_CERT/i.test(rawMessage) || String(code || '').includes('CERT')) {
    return {
      category: 'POSTGRES_TLS_FAILED',
      code: code || 'TLS_ERROR',
      hostname: dbMeta.hostname,
      isPooler: dbMeta.isPooler,
      message: `TLS/SSL verification failed while connecting to "${dbMeta.hostname}".`,
    };
  }

  if (NETWORK_ERROR_CODES.has(code) || /timeout|timed out/i.test(rawMessage)) {
    const resolvedCode = code || (/timeout|timed out/i.test(rawMessage) ? 'ETIMEDOUT' : 'NETWORK_ERROR');
    return {
      category: 'POSTGRES_CONNECTION_FAILED',
      code: resolvedCode,
      hostname: dbMeta.hostname,
      isPooler: dbMeta.isPooler,
      message: `Network connection to Neon PostgreSQL host "${dbMeta.hostname}" failed (${resolvedCode}).`,
    };
  }

  return {
    category: 'POSTGRES_CONNECTION_FAILED',
    code: code || 'DATABASE_CONNECTION_FAILED',
    hostname: dbMeta.hostname,
    isPooler: dbMeta.isPooler,
    message: 'Failed to connect to Neon PostgreSQL database.',
  };
}

/**
 * Checks OS DNS resolution for the configured Neon hostname without using hardcoded IPs
 * or exposing credentials.
 */
export async function diagnoseDatabaseHostDns(rawUrl = env.database.url) {
  const dbMeta = parseDatabaseUrlMetadata(rawUrl);
  if (!dbMeta.valid || !dbMeta.hostname) {
    return {
      resolved: false,
      hostname: dbMeta.hostname,
      isPooler: dbMeta.isPooler,
      addressCount: 0,
      errorCode: 'INVALID_DATABASE_URL',
      message: dbMeta.error || 'DATABASE_URL is missing or invalid.',
    };
  }

  try {
    const records = await dns.lookup(dbMeta.hostname, { all: true });
    return {
      resolved: Array.isArray(records) && records.length > 0,
      hostname: dbMeta.hostname,
      isPooler: dbMeta.isPooler,
      addressCount: Array.isArray(records) ? records.length : 0,
      errorCode: null,
      message: null,
    };
  } catch (err) {
    return {
      resolved: false,
      hostname: dbMeta.hostname,
      isPooler: dbMeta.isPooler,
      addressCount: 0,
      errorCode: err?.code || 'ENOTFOUND',
      message: `System DNS failed to resolve "${dbMeta.hostname}" (${err?.code || 'DNS_ERROR'}).`,
    };
  }
}

let pool = null;

export const EXPECTED_NEON_TABLES = Object.freeze([
  'admin_users',
  'admin_sessions',
  'media_assets',
  'main_page_appearance',
  'r2_cleanup_queue',
  'contact_details',
  'site_settings',
  'clients',
  'client_profiles',
  'client_projects',
  'project_timelines',
  'client_public_highlights',
  'studio_reels',
  'studio_metrics',
  'studio_metric_history',
  'studio_platform_metrics',
  'achievement_videos',
  'social_links',
]);

export const NEON_MINIMAL_PING_QUERY = 'SELECT 1 AS ok;';

export const NEON_HEALTH_QUERY = `
  SELECT
    1 AS ok,
    NOW() AS database_time,
    current_database() AS database_name,
    current_user AS database_role,
    version() AS postgres_version;
`;

/**
 * Lazily creates the runtime PostgreSQL connection pool (Neon) strictly from `DATABASE_URL`.
 * NEVER falls back to `DATABASE_MIGRATION_URL`. Does NOT initiate any external connection on import.
 */
export function getDatabasePool() {
  if (!env.database.url) {
    throw new Error(
      'DATABASE_URL is not configured. Add the Neon runtime PostgreSQL connection string in backend/.env before querying the database.',
    );
  }

  if (!pool) {
    pool = new Pool({
      connectionString: env.database.url,
      ssl: {
        rejectUnauthorized: true,
      },
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      statement_timeout: 15_000,
      allowExitOnIdle: true,
    });

    pool.on('error', (err) => {
      console.error('[SALASAR Database Pool Error]', err?.message || 'Unexpected idle client error');
    });
  }

  return pool;
}

/**
 * Acquires a client from the runtime PostgreSQL pool, executes read-only `SELECT 1` +
 * database/role/version verification, and releases the client cleanly back to the pool.
 * Never exposes credentials or DATABASE_URL.
 */
export async function testDatabaseConnection() {
  const dbPool = getDatabasePool();
  const startedAt = Date.now();

  // Check OS DNS resolution first so DNS refusals are never masked by pg connectionTimeoutMillis
  const dnsCheck = await diagnoseDatabaseHostDns();
  if (!dnsCheck.resolved) {
    const dnsError = new Error(dnsCheck.message || `getaddrinfo ${dnsCheck.errorCode || 'ENOTFOUND'} ${dnsCheck.hostname}`);
    dnsError.code = dnsCheck.errorCode || 'ENOTFOUND';
    throw dnsError;
  }

  let client = null;
  let clientAcquired = false;
  let clientReleased = false;
  let pingOk = false;
  let row = {};
  let latencyMs = 0;

  try {
    client = await dbPool.connect();
    clientAcquired = true;

    const pingResult = await client.query(NEON_MINIMAL_PING_QUERY);
    pingOk = pingResult.rows?.[0]?.ok === 1;

    const result = await client.query(NEON_HEALTH_QUERY);
    row = result.rows?.[0] || {};
    latencyMs = Date.now() - startedAt;
  } finally {
    if (client) {
      client.release();
      clientReleased = true;
    }
  }

  const databaseRole = row.database_role ?? null;
  const expectedRuntimeRole = env.database.expectedRuntimeRole;

  return {
    passed: pingOk,
    pingOk,
    latencyMs,
    databaseTime:
      row.database_time instanceof Date
        ? row.database_time.toISOString()
        : row.database_time ?? null,
    databaseName: row.database_name ?? null,
    databaseRole,
    expectedRuntimeRole,
    usingExpectedRuntimeRole: databaseRole === expectedRuntimeRole,
    postgresVersion: row.postgres_version ?? null,
    sslEnforced: true,
    pool: {
      clientAcquired,
      clientReleased,
      max: dbPool.options?.max ?? 10,
      totalCount: dbPool.totalCount,
      idleCount: dbPool.idleCount,
      waitingCount: dbPool.waitingCount,
    },
  };
}

/**
 * Strictly read-only Neon schema, role, and runtime privilege inspection.
 * Executes ONLY SELECT queries; never creates, alters, or deletes roles, tables, or rows.
 */
export async function inspectNeonRuntimeReadiness() {
  const dbPool = getDatabasePool();
  const expectedRole = env.database.expectedRuntimeRole;
  let client = null;

  try {
    client = await dbPool.connect();

    const pingRes = await client.query(NEON_MINIMAL_PING_QUERY);
    const metaRes = await client.query(NEON_HEALTH_QUERY);
    const meta = metaRes.rows?.[0] || {};

    const roleRes = await client.query(
      `SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolinherit, rolbypassrls
       FROM pg_roles
       WHERE rolname = $1`,
      [expectedRole],
    );
    const runtimeRoleRow = roleRes.rows?.[0] ?? null;

    const tablesRes = await client.query(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       ORDER BY table_name ASC`,
    );
    const existingTables = tablesRes.rows.map((r) => r.table_name);
    const existingSet = new Set(existingTables);
    const missingTables = EXPECTED_NEON_TABLES.filter((t) => !existingSet.has(t));

    let runtimePrivileges = null;
    if (runtimeRoleRow) {
      const dbPrivRes = await client.query(
        `SELECT
           has_database_privilege($1, current_database(), 'CONNECT') AS can_connect,
           has_database_privilege($1, current_database(), 'CREATE')  AS can_create_db,
           has_schema_privilege($1, 'public', 'USAGE')               AS can_use_public,
           has_schema_privilege($1, 'public', 'CREATE')              AS can_create_public`,
        [expectedRole],
      );

      const adminColPrivRes = await client.query(
        `SELECT column_name, privilege_type
         FROM information_schema.column_privileges
         WHERE grantee = $1
           AND table_schema = 'public'
           AND table_name = 'admin_users'
         ORDER BY privilege_type, column_name`,
        [expectedRole],
      );

      const tablePrivRes = await client.query(
        `SELECT table_name, array_agg(privilege_type ORDER BY privilege_type) AS privileges
         FROM information_schema.table_privileges
         WHERE grantee = $1
           AND table_schema = 'public'
         GROUP BY table_name
         ORDER BY table_name`,
        [expectedRole],
      );

      runtimePrivileges = {
        databaseAndSchema: dbPrivRes.rows?.[0] ?? null,
        adminUsersColumnPrivileges: adminColPrivRes.rows,
        tablePrivileges: tablePrivRes.rows,
      };
    }

    return {
      pingOk: pingRes.rows?.[0]?.ok === 1,
      databaseName: meta.database_name ?? null,
      connectedRole: meta.database_role ?? null,
      expectedRuntimeRole: expectedRole,
      usingExpectedRuntimeRole: meta.database_role === expectedRole,
      postgresVersion: meta.postgres_version ?? null,
      runtimeRoleExists: Boolean(runtimeRoleRow),
      runtimeRoleFlags: runtimeRoleRow,
      existingTableCount: existingTables.length,
      existingTables,
      expectedTableCount: EXPECTED_NEON_TABLES.length,
      missingTables,
      runtimePrivileges,
    };
  } finally {
    if (client) client.release();
  }
}

export async function closeDatabasePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
