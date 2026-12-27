import { env } from '../config/env.js';
import { classifyDatabaseError, testDatabaseConnection } from '../config/database.js';
import { testBucketConnectivity } from '../services/r2ConnectionTest.service.js';

/**
 * GET /api/health
 * Safely reports backend, live Neon PostgreSQL, and live Cloudflare R2 health
 * without exposing credentials, connection strings, account IDs, or infrastructure secrets.
 */
export async function getHealth(_req, res) {
  const checks = {
    backend: {
      status: 'ok',
      environment: env.nodeEnv,
      uptimeSeconds: Number(process.uptime().toFixed(3)),
    },
    database: {
      configured: env.database.isConfigured,
      status: 'unconfigured',
    },
    storage: {
      configured: env.r2.isConfigured,
      status: 'unconfigured',
    },
  };

  const [dbOutcome, r2Outcome] = await Promise.allSettled([
    env.database.isConfigured ? testDatabaseConnection() : Promise.resolve(null),
    env.r2.isConfigured ? testBucketConnectivity() : Promise.resolve(null),
  ]);

  if (env.database.isConfigured) {
    if (dbOutcome.status === 'fulfilled' && dbOutcome.value?.passed) {
      checks.database = {
        configured: true,
        status: dbOutcome.value.usingExpectedRuntimeRole ? 'ok' : 'warning',
        latencyMs: dbOutcome.value.latencyMs,
        sslEnforced: dbOutcome.value.sslEnforced,
        usingExpectedRuntimeRole: dbOutcome.value.usingExpectedRuntimeRole,
      };
    } else {
      const classified = classifyDatabaseError(dbOutcome.status === 'rejected' ? dbOutcome.reason : null);
      checks.database = {
        configured: true,
        status: 'error',
        failureCategory: classified.category,
      };
    }
  }

  if (env.r2.isConfigured) {
    if (r2Outcome.status === 'fulfilled' && r2Outcome.value?.passed) {
      checks.storage = {
        configured: true,
        status: 'ok',
        latencyMs: r2Outcome.value.latencyMs,
      };
    } else {
      checks.storage = {
        configured: true,
        status: 'error',
      };
    }
  }

  const allHealthy =
    checks.database.status !== 'error' &&
    checks.storage.status !== 'error' &&
    checks.database.configured &&
    checks.storage.configured;

  return res.status(allHealthy ? 200 : 503).json({
    success: allHealthy,
    status: allHealthy ? 'ok' : 'degraded',
    service: 'salasar-studio-backend',
    timestamp: new Date().toISOString(),
    checks,
    integrations: {
      databaseConfigured: env.database.isConfigured,
      migrationUrlConfigured: env.database.migrationUrlConfigured,
      r2Configured: env.r2.isConfigured,
    },
  });
}

export async function getDatabaseHealth(_req, res) {
  try {
    const dbResult = await testDatabaseConnection();
    const warnings = [];
    if (!dbResult.usingExpectedRuntimeRole) {
      warnings.push(
        `Runtime connection is currently authenticated as "${dbResult.databaseRole}" instead of the least-privilege "${dbResult.expectedRuntimeRole}" role. Provision "${dbResult.expectedRuntimeRole}" via 001_neon_runtime_role_salasar_app.sql and update DATABASE_URL before production runtime use.`,
      );
    }
    return res.status(200).json({
      success: true,
      status: warnings.length === 0 ? 'ok' : 'warning',
      service: 'neon-postgresql',
      timestamp: new Date().toISOString(),
      ...dbResult,
      warnings,
    });
  } catch (err) {
    const classified = classifyDatabaseError(err);
    return res.status(503).json({
      success: false,
      status: 'error',
      service: 'neon-postgresql',
      timestamp: new Date().toISOString(),
      error: {
        code: classified.code || 'DATABASE_HEALTH_CHECK_FAILED',
        category: classified.category,
        hostname: classified.hostname,
        message: classified.message,
      },
    });
  }
}

export async function getR2Health(_req, res) {
  try {
    const r2Result = await testBucketConnectivity();
    return res.status(200).json({
      success: true,
      status: 'ok',
      service: 'cloudflare-r2',
      timestamp: new Date().toISOString(),
      ...r2Result,
    });
  } catch (err) {
    return res.status(503).json({
      success: false,
      status: 'error',
      service: 'cloudflare-r2',
      timestamp: new Date().toISOString(),
      error: {
        code: err?.Code || err?.code || 'R2_HEALTH_CHECK_FAILED',
        message: 'Failed to reach Cloudflare R2 bucket.',
      },
    });
  }
}
