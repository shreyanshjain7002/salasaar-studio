// Re-export canonical Cloudflare R2 configuration from cloudflare.js
export {
  assertR2Configured,
  getR2BucketName,
  getR2Client,
  getR2Metadata,
  default,
} from './cloudflare.js';
