import { S3Client } from '@aws-sdk/client-s3';
import { env } from './env.js';

let r2ClientInstance = null;

function resolveR2Endpoint() {
  if (env.r2.endpoint) {
    return env.r2.endpoint.replace(/\/+$/, '');
  }
  if (env.r2.accountId) {
    return `https://${env.r2.accountId}.r2.cloudflarestorage.com`;
  }
  return '';
}

/**
 * Validates that all required Cloudflare R2 environment variables are present
 * without leaking any credential values in error messages.
 */
export function assertR2Configured() {
  const missing = [];
  if (!env.r2.accountId) missing.push('R2_ACCOUNT_ID');
  if (!env.r2.accessKeyId) missing.push('R2_ACCESS_KEY_ID');
  if (!env.r2.secretAccessKey) missing.push('R2_SECRET_ACCESS_KEY');
  if (!env.r2.bucketName) missing.push('R2_BUCKET_NAME');
  if (!resolveR2Endpoint()) missing.push('R2_ENDPOINT');

  if (missing.length > 0) {
    throw new Error(
      `Cloudflare R2 is not fully configured. Missing backend/.env variable(s): ${missing.join(', ')}`,
    );
  }
}

export function getR2BucketName() {
  assertR2Configured();
  return env.r2.bucketName;
}

/**
 * Returns non-sensitive Cloudflare R2 metadata safe for diagnostics.
 */
export function getR2Metadata() {
  return Object.freeze({
    bucketName: env.r2.bucketName || '',
    region: env.r2.region || 'auto',
    publicBaseUrlConfigured: Boolean(env.r2.publicBaseUrl),
    isConfigured: env.r2.isConfigured,
  });
}

/**
 * Lazily instantiates and returns a singleton S3Client configured for Cloudflare R2.
 * Reads all credentials strictly from backend environment variables.
 */
export function getR2Client() {
  assertR2Configured();

  if (!r2ClientInstance) {
    r2ClientInstance = new S3Client({
      region: env.r2.region || 'auto',
      endpoint: resolveR2Endpoint(),
      // Required by AWS SDK v3.729+ for Cloudflare R2 presigned browser PUT URLs
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      credentials: {
        accessKeyId: env.r2.accessKeyId,
        secretAccessKey: env.r2.secretAccessKey,
      },
    });
  }

  return r2ClientInstance;
}

export default getR2Client;
