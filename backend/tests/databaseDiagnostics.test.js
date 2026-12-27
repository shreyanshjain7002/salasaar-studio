import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDatabaseUrlMetadata, validateStartupEnv } from '../src/config/env.js';
import { classifyDatabaseError } from '../src/config/database.js';

const FAKE_SECRET = 'SuperSecretNeonPass987654321!';
const FAKE_R2_SECRET = 'SuperSecretR2KeyXYZ123456789';

test('parseDatabaseUrlMetadata & validateStartupEnv validate pooled Neon config without leaking secrets', () => {
  const pooledUrl = `postgresql://salasar_app:${FAKE_SECRET}@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=verify-full`;
  const meta = parseDatabaseUrlMetadata(pooledUrl);

  assert.equal(meta.valid, true);
  assert.equal(meta.hostname, 'ep-example-pooler.us-east-2.aws.neon.tech');
  assert.equal(meta.isPooler, true);
  assert.equal(meta.username, 'salasar_app');
  assert.equal(meta.database, 'neondb');
  assert.equal(meta.sslMode, 'verify-full');
  assert.ok(!JSON.stringify(meta).includes(FAKE_SECRET));

  const report = validateStartupEnv({
    nodeEnv: 'production',
    port: 5000,
    database: {
      url: pooledUrl,
      expectedRuntimeRole: 'salasar_app',
      migrationUrlConfigured: true,
    },
    r2: {
      accountId: 'acc123',
      accessKeyId: 'key123',
      secretAccessKey: FAKE_R2_SECRET,
      bucketName: 'salasar-studio-assets',
      endpoint: 'https://acc123.r2.cloudflarestorage.com',
    },
  });

  assert.equal(report.valid, true);
  assert.equal(report.errors.length, 0);
  assert.equal(report.warnings.length, 0);
  const serialized = JSON.stringify(report);
  assert.ok(!serialized.includes(FAKE_SECRET));
  assert.ok(!serialized.includes(FAKE_R2_SECRET));

  // Missing DATABASE_URL fails startup validation cleanly
  const missingReport = validateStartupEnv({
    nodeEnv: 'development',
    port: 5000,
    database: { url: '', expectedRuntimeRole: 'salasar_app', migrationUrlConfigured: false },
    r2: { accountId: '', accessKeyId: '', secretAccessKey: '', bucketName: '', endpoint: '' },
  });
  assert.equal(missingReport.valid, false);
  assert.ok(missingReport.errors.some((e) => e.includes('DATABASE_URL')));
  assert.ok(missingReport.warnings.some((w) => w.includes('R2_ACCOUNT_ID')));

  // Non-pooled Neon host or non-salasar_app role raises explicit warnings
  const ownerDirectReport = validateStartupEnv({
    nodeEnv: 'development',
    port: 5000,
    database: {
      url: `postgresql://neondb_owner:${FAKE_SECRET}@ep-example.us-east-2.aws.neon.tech/neondb?sslmode=require`,
      expectedRuntimeRole: 'salasar_app',
      migrationUrlConfigured: false,
    },
    r2: {
      accountId: 'acc123',
      accessKeyId: 'key123',
      secretAccessKey: FAKE_R2_SECRET,
      bucketName: 'salasar-studio-assets',
      endpoint: 'https://acc123.r2.cloudflarestorage.com',
    },
  });
  assert.equal(ownerDirectReport.valid, true);
  assert.ok(ownerDirectReport.warnings.some((w) => w.includes('salasar_app')));
  assert.ok(ownerDirectReport.warnings.some((w) => w.includes('-pooler')));
  assert.ok(ownerDirectReport.warnings.some((w) => w.includes('sslmode=verify-full')));
  assert.ok(!JSON.stringify(ownerDirectReport).includes(FAKE_SECRET));
});

test('classifyDatabaseError distinguishes DNS failures from PostgreSQL auth, TLS, and network failures', () => {
  const sampleUrl = `postgresql://salasar_app:${FAKE_SECRET}@ep-example-pooler.c-10.us-east-2.aws.neon.tech/neondb?sslmode=verify-full`;

  const dnsErr = Object.assign(new Error('getaddrinfo ENOTFOUND ep-example-pooler.c-10.us-east-2.aws.neon.tech'), {
    code: 'ENOTFOUND',
  });
  const dnsResult = classifyDatabaseError(dnsErr, sampleUrl);
  assert.equal(dnsResult.category, 'DNS_RESOLUTION_FAILED');
  assert.equal(dnsResult.code, 'ENOTFOUND');
  assert.equal(dnsResult.hostname, 'ep-example-pooler.c-10.us-east-2.aws.neon.tech');
  assert.ok(!JSON.stringify(dnsResult).includes(FAKE_SECRET));

  const refusedDnsErr = Object.assign(new Error('queryA EREFUSED ep-example-pooler.c-10.us-east-2.aws.neon.tech'), {
    code: 'EREFUSED',
  });
  assert.equal(classifyDatabaseError(refusedDnsErr, sampleUrl).category, 'DNS_RESOLUTION_FAILED');

  const authErr = Object.assign(new Error('password authentication failed for user "salasar_app"'), {
    code: '28P01',
  });
  const authResult = classifyDatabaseError(authErr, sampleUrl);
  assert.equal(authResult.category, 'POSTGRES_AUTH_FAILED');
  assert.equal(authResult.code, '28P01');
  assert.ok(!JSON.stringify(authResult).includes(FAKE_SECRET));

  const tlsErr = new Error('self signed certificate in certificate chain');
  assert.equal(classifyDatabaseError(tlsErr, sampleUrl).category, 'POSTGRES_TLS_FAILED');

  const timeoutErr = Object.assign(new Error('connect ETIMEDOUT'), { code: 'ETIMEDOUT' });
  assert.equal(classifyDatabaseError(timeoutErr, sampleUrl).category, 'POSTGRES_CONNECTION_FAILED');
});
