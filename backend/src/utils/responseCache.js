import crypto from 'node:crypto';
import zlib from 'node:zlib';

const DEFAULT_TTL_MS = 15_000;

let publicSnapshotEntry = null;

/**
 * Returns a valid cached public portfolio payload (including pre-computed ETag,
 * raw JSON buffer, and gzip-compressed buffer) or `null` when expired/invalidated.
 */
export function getCachedPublicPortfolio() {
  if (!publicSnapshotEntry) return null;
  if (Date.now() >= publicSnapshotEntry.expiresAt) {
    publicSnapshotEntry = null;
    return null;
  }
  return publicSnapshotEntry;
}

/**
 * Stores the public portfolio response payload in memory for short-TTL reuse.
 */
export function setCachedPublicPortfolio(data, ttlMs = DEFAULT_TTL_MS) {
  const jsonString = JSON.stringify({ success: true, data });
  const jsonBuffer = Buffer.from(jsonString, 'utf8');
  const gzipBuffer = zlib.gzipSync(jsonBuffer, { level: 6 });
  const hash = crypto.createHash('sha1').update(jsonBuffer).digest('hex').slice(0, 16);
  const etag = `W/"${hash}"`;

  publicSnapshotEntry = {
    data,
    jsonBuffer,
    gzipBuffer,
    etag,
    expiresAt: Date.now() + ttlMs,
  };
  return publicSnapshotEntry;
}

/**
 * Immediately clears the public portfolio cache whenever any admin mutation commits.
 */
export function invalidatePublicPortfolioCache() {
  publicSnapshotEntry = null;
}
