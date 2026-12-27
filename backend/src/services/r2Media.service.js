import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { getR2BucketName, getR2Client } from '../config/cloudflare.js';
import { env } from '../config/env.js';
import { readImageDimensionsFromFile } from '../utils/imageDimensions.js';

/**
 * Direct Cloudflare R2 Upload & Validation Service (`salasar-studio-assets`).
 *
 * Strictly separated from social-media embeds (`instagram_embed`, `youtube_embed`):
 * - Enforces 10 MB limit for regular direct image uploads (JPEG, PNG, WebP, GIF).
 * - Enforces 25 MB limit for high-resolution main-page background uploads (JPEG, PNG, WebP, 1280x720..8192x8192).
 * - Enforces 100 MB limit for direct MP4 video uploads.
 * - Inspects actual file content signatures (magic bytes) rather than trusting client MIME types.
 * - Never applied to Instagram or YouTube URLs, and never downloads external social videos into R2.
 */

export const R2_MAX_IMAGE_BYTES = env.r2.maxImageBytes; // Default 10 MB (configurable via R2_MAX_IMAGE_MB)
export const R2_MAX_BACKGROUND_IMAGE_BYTES = env.r2.maxBackgroundImageBytes; // Default 25 MB (configurable via R2_MAX_BACKGROUND_MB)
export const R2_MAX_VIDEO_BYTES = env.r2.maxVideoBytes; // Default 100 MB (configurable via R2_MAX_VIDEO_MB)

export const BACKGROUND_MIN_WIDTH = 1280;
export const BACKGROUND_MIN_HEIGHT = 720;
export const BACKGROUND_MAX_WIDTH = 8192;
export const BACKGROUND_MAX_HEIGHT = 8192;

export const R2_ALLOWED_CATEGORIES = new Set([
  'images',
  'studio',
  'founder',
  'client-logos',
  'client-projects',
  'growth-reels',
  'achievements',
  'thumbnails',
  'milestone-media',
  'process-stages',
  'public-highlights',
  'main-background',
]);

export const R2_ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const R2_ALLOWED_BACKGROUND_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const R2_ALLOWED_VIDEO_MIMES = new Set(['video/mp4']);

const ALLOWED_EXTENSIONS_BY_MIME = new Map([
  ['image/jpeg', new Set(['.jpg', '.jpeg'])],
  ['image/png', new Set(['.png'])],
  ['image/webp', new Set(['.webp'])],
  ['image/gif', new Set(['.gif'])],
  ['video/mp4', new Set(['.mp4'])],
]);

const CANONICAL_EXT_BY_MIME = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
  ['video/mp4', '.mp4'],
]);

const VALID_MP4_BRANDS = new Set([
  'isom',
  'iso2',
  'iso3',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'avc1',
  'M4V ',
  'M4A ',
  'MSNV',
  'dash',
  'f4v ',
  'mp71',
]);

const MANAGED_R2_PREFIXES = [
  'images/',
  'backgrounds/',
  'growth-reels/',
  'client-projects/',
  'achievements/',
  'milestone-media/',
  'process-stages/',
  'public-highlights/',
  'system-tests/',
];

/**
 * Maps API/UI category names to Neon `media_assets.category` allowlist values
 * and clean logical Cloudflare R2 folder prefixes.
 */
export function normalizeR2CategoryAndFolder(rawCategory, mediaKind) {
  const clean = typeof rawCategory === 'string' ? rawCategory.trim().toLowerCase() : '';
  if (!R2_ALLOWED_CATEGORIES.has(clean)) {
    return null;
  }

  if (clean === 'main-background') {
    return { dbCategory: 'main-background', folder: 'backgrounds' };
  }

  // `images` alias maps cleanly into existing Neon category 'studio' while storing under `images/`
  const dbCategory = clean === 'images' ? 'studio' : clean;

  if (
    clean === 'growth-reels' ||
    clean === 'client-projects' ||
    clean === 'achievements' ||
    clean === 'milestone-media' ||
    clean === 'public-highlights'
  ) {
    return { dbCategory, folder: clean };
  }

  if (mediaKind === 'image') {
    const sub = clean === 'images' ? '' : `/${clean}`;
    return { dbCategory, folder: `images${sub}` };
  }

  return { dbCategory, folder: clean };
}

/**
 * Inspects actual file header bytes (magic-byte signatures) without trusting client headers.
 */
export function detectFileSignatureFromBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mimeType: 'image/png', mediaKind: 'image' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: 'image/jpeg', mediaKind: 'image' };
  }

  // GIF: GIF87a or GIF89a
  const ascii6 = buf.subarray(0, 6).toString('ascii');
  if (ascii6 === 'GIF87a' || ascii6 === 'GIF89a') {
    return { mimeType: 'image/gif', mediaKind: 'image' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', mediaKind: 'image' };
  }

  // MP4 (ISO Base Media File Format): bytes 4..7 === 'ftyp' and valid MP4 major brand at 8..11
  const boxSize = buf.readUInt32BE(0);
  const boxType = buf.subarray(4, 8).toString('ascii');
  const majorBrand = buf.subarray(8, 12).toString('ascii');
  if (boxType === 'ftyp' && boxSize >= 16 && VALID_MP4_BRANDS.has(majorBrand)) {
    return { mimeType: 'video/mp4', mediaKind: 'video' };
  }

  return null;
}

export function sanitizeOriginalFilename(rawName) {
  if (typeof rawName !== 'string') return '';
  const base = path.basename(rawName.trim());
  // Reject control chars or traversal patterns
  if (!base || base.includes('..') || /[\x00-\x1f\x7f/\\]/.test(rawName)) {
    return '';
  }
  return base.slice(0, 180);
}

export function buildSafeR2ObjectKey({ folder, originalFilename, mimeType }) {
  const canonicalExt = CANONICAL_EXT_BY_MIME.get(mimeType) || '';
  const rawBase = path.basename(originalFilename, path.extname(originalFilename));
  const slug = rawBase
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'asset';

  const objectKey = `${folder}/${crypto.randomUUID()}-${slug}${canonicalExt}`;
  if (!isSafeManagedObjectKey(objectKey)) {
    throw new Error('Generated R2 object key failed safety validation.');
  }
  return objectKey;
}

export function isSafeManagedObjectKey(objectKey) {
  if (typeof objectKey !== 'string' || !objectKey.trim()) return false;
  if (objectKey.startsWith('/') || objectKey.includes('..') || objectKey.includes('\\')) {
    return false;
  }
  return MANAGED_R2_PREFIXES.some((prefix) => objectKey.startsWith(prefix));
}

export function buildR2PublicUrl(objectKey, visibility) {
  if (visibility !== 'public') return null;
  const base = env.r2.publicBaseUrl?.trim().replace(/\/+$/, '');
  if (!base) return null;
  return `${base}/${objectKey}`;
}

/**
 * Pre-upload metadata validation (used by POST /api/media/r2/validate before sending binary bytes).
 */
export function validateR2UploadMetadata({ category, mimeType, sizeBytes, filename }) {
  const cleanCategory = typeof category === 'string' ? category.trim().toLowerCase() : '';
  const cleanMime = typeof mimeType === 'string' ? mimeType.trim().toLowerCase() : '';
  const cleanFilename = sanitizeOriginalFilename(filename);
  const numericSize = Number(sizeBytes);

  if (!R2_ALLOWED_CATEGORIES.has(cleanCategory)) {
    return {
      valid: false,
      code: 'INVALID_R2_CATEGORY',
      message: 'Unsupported R2 storage category.',
    };
  }

  if (!cleanFilename) {
    return {
      valid: false,
      code: 'INVALID_R2_FILENAME',
      message: 'A safe filename without path traversal or separators is required.',
    };
  }

  const isImage = R2_ALLOWED_IMAGE_MIMES.has(cleanMime);
  const isVideo = R2_ALLOWED_VIDEO_MIMES.has(cleanMime);

  if (!isImage && !isVideo) {
    return {
      valid: false,
      code: 'UNSUPPORTED_R2_MIME_TYPE',
      message: 'Only JPEG, PNG, WebP, GIF images and MP4 videos are permitted for Cloudflare R2 uploads.',
    };
  }

  const ext = path.extname(cleanFilename).toLowerCase();
  const allowedExts = ALLOWED_EXTENSIONS_BY_MIME.get(cleanMime);
  if (!allowedExts || !allowedExts.has(ext)) {
    return {
      valid: false,
      code: 'R2_EXTENSION_MISMATCH',
      message: `File extension "${ext || '(none)'}" does not match declared MIME type "${cleanMime}".`,
    };
  }

  if (!Number.isFinite(numericSize) || numericSize <= 0) {
    return {
      valid: false,
      code: 'INVALID_R2_FILE_SIZE',
      message: 'File size must be greater than 0 bytes.',
    };
  }

  const maxBytes = isImage ? R2_MAX_IMAGE_BYTES : R2_MAX_VIDEO_BYTES;
  if (numericSize > maxBytes) {
    const limitMb = isImage ? 10 : 100;
    return {
      valid: false,
      code: 'R2_FILE_TOO_LARGE',
      message: `${isImage ? 'Image' : 'Video'} exceeds the ${limitMb} MB Cloudflare R2 upload limit.`,
    };
  }

  const mediaKind = isImage ? 'image' : 'video';
  const mapped = normalizeR2CategoryAndFolder(cleanCategory, mediaKind);

  return {
    valid: true,
    data: {
      category: mapped.dbCategory,
      folder: mapped.folder,
      mimeType: cleanMime,
      sizeBytes: numericSize,
      filename: cleanFilename,
      mediaKind,
      maxBytes,
    },
  };
}

/**
 * Validates actual file bytes on disk (magic-byte signature, extension match, actual byte size).
 * Never trusts client-provided MIME type headers.
 */
export async function validateUploadedFileOnDisk({
  filePath,
  originalFilename,
  category,
}) {
  const safeFilename = sanitizeOriginalFilename(originalFilename);
  if (!safeFilename) {
    return {
      valid: false,
      code: 'INVALID_R2_FILENAME',
      message: 'Rejected unsafe or path-traversal filename.',
    };
  }

  const stat = await fs.promises.stat(filePath);
  const actualSize = stat.size;
  if (!Number.isFinite(actualSize) || actualSize <= 0) {
    return {
      valid: false,
      code: 'EMPTY_FILE',
      message: 'Uploaded file is empty.',
    };
  }

  // Read first 64 bytes for binary magic-byte inspection
  const handle = await fs.promises.open(filePath, 'r');
  const headerBuf = Buffer.alloc(Math.min(64, actualSize));
  try {
    await handle.read(headerBuf, 0, headerBuf.length, 0);
  } finally {
    await handle.close();
  }

  const signature = detectFileSignatureFromBuffer(headerBuf);
  if (!signature) {
    return {
      valid: false,
      code: 'INVALID_FILE_SIGNATURE',
      message:
        'Unsupported or suspicious file content. Only verified JPEG, PNG, WebP, GIF images and MP4 videos are accepted.',
    };
  }

  const ext = path.extname(safeFilename).toLowerCase();
  const allowedExts = ALLOWED_EXTENSIONS_BY_MIME.get(signature.mimeType);
  if (!allowedExts || !allowedExts.has(ext)) {
    return {
      valid: false,
      code: 'R2_EXTENSION_CONTENT_MISMATCH',
      message: `File extension "${ext || '(none)'}" does not match actual file content (${signature.mimeType}).`,
    };
  }

  const maxBytes = signature.mediaKind === 'image' ? R2_MAX_IMAGE_BYTES : R2_MAX_VIDEO_BYTES;
  if (actualSize > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    return {
      valid: false,
      code: 'R2_FILE_TOO_LARGE',
      message: `${signature.mediaKind === 'image' ? 'Image' : 'Video'} exceeds the ${limitMb} MB Cloudflare R2 upload limit.`,
    };
  }

  const mapped = normalizeR2CategoryAndFolder(category, signature.mediaKind);
  if (!mapped) {
    return {
      valid: false,
      code: 'INVALID_R2_CATEGORY',
      message: 'Unsupported R2 storage category.',
    };
  }

  let width = null;
  let height = null;
  if (signature.mediaKind === 'image' && R2_ALLOWED_BACKGROUND_MIMES.has(signature.mimeType)) {
    const dims = await readImageDimensionsFromFile(filePath, signature.mimeType).catch(() => null);
    if (dims) {
      width = dims.width;
      height = dims.height;
    }
  }

  return {
    valid: true,
    data: {
      dbCategory: mapped.dbCategory,
      folder: mapped.folder,
      originalFilename: safeFilename,
      mimeType: signature.mimeType,
      mediaKind: signature.mediaKind,
      sizeBytes: actualSize,
      width,
      height,
      maxBytes,
    },
  };
}

/**
 * Strict high-resolution validation for Main Page Background uploads:
 * - Allowed raster formats: JPEG, PNG, WebP only (no GIF, no SVG, no videos).
 * - Size limit: configurable up to 25 MB (default R2_MAX_BACKGROUND_MB=25).
 * - Magic-byte + extension verification (never trusts client MIME).
 * - Dimension validation: 1280x720 minimum (prevents pixelated backgrounds) up to 8192x8192 (8K).
 */
export async function validateBackgroundImageOnDisk({ filePath, originalFilename }) {
  const safeFilename = sanitizeOriginalFilename(originalFilename);
  if (!safeFilename) {
    return {
      valid: false,
      code: 'INVALID_R2_FILENAME',
      message: 'Rejected unsafe or path-traversal filename.',
    };
  }

  const stat = await fs.promises.stat(filePath);
  const actualSize = stat.size;
  if (!Number.isFinite(actualSize) || actualSize <= 0) {
    return {
      valid: false,
      code: 'EMPTY_FILE',
      message: 'Uploaded background image is empty.',
    };
  }

  if (actualSize > R2_MAX_BACKGROUND_IMAGE_BYTES) {
    const limitMb = Math.round(R2_MAX_BACKGROUND_IMAGE_BYTES / (1024 * 1024));
    return {
      valid: false,
      code: 'R2_FILE_TOO_LARGE',
      message: `Background image exceeds the ${limitMb} MB upload limit.`,
    };
  }

  const handle = await fs.promises.open(filePath, 'r');
  const headerBuf = Buffer.alloc(Math.min(64, actualSize));
  try {
    await handle.read(headerBuf, 0, headerBuf.length, 0);
  } finally {
    await handle.close();
  }

  const signature = detectFileSignatureFromBuffer(headerBuf);
  if (!signature || !R2_ALLOWED_BACKGROUND_MIMES.has(signature.mimeType)) {
    return {
      valid: false,
      code: 'UNSUPPORTED_BACKGROUND_FORMAT',
      message:
        'Unsupported background image format. Only high-quality JPEG, PNG, and WebP images are permitted (SVG and GIF are not allowed).',
    };
  }

  const ext = path.extname(safeFilename).toLowerCase();
  const allowedExts = ALLOWED_EXTENSIONS_BY_MIME.get(signature.mimeType);
  if (!allowedExts || !allowedExts.has(ext)) {
    return {
      valid: false,
      code: 'R2_EXTENSION_CONTENT_MISMATCH',
      message: `File extension "${ext || '(none)'}" does not match actual image content (${signature.mimeType}).`,
    };
  }

  const dims = await readImageDimensionsFromFile(filePath, signature.mimeType);
  if (!dims || !dims.width || !dims.height) {
    return {
      valid: false,
      code: 'INVALID_IMAGE_HEADER',
      message: 'Could not read valid pixel dimensions from this image file. Upload a non-corrupted JPEG, PNG, or WebP.',
    };
  }

  if (dims.width < BACKGROUND_MIN_WIDTH || dims.height < BACKGROUND_MIN_HEIGHT) {
    return {
      valid: false,
      code: 'BACKGROUND_DIMENSIONS_TOO_SMALL',
      message: `Image resolution (${dims.width}×${dims.height}) is too small for the main page background. Upload a high-resolution image of at least ${BACKGROUND_MIN_WIDTH}×${BACKGROUND_MIN_HEIGHT} pixels.`,
    };
  }

  if (dims.width > BACKGROUND_MAX_WIDTH || dims.height > BACKGROUND_MAX_HEIGHT) {
    return {
      valid: false,
      code: 'BACKGROUND_DIMENSIONS_TOO_LARGE',
      message: `Image resolution (${dims.width}×${dims.height}) exceeds the maximum supported ${BACKGROUND_MAX_WIDTH}×${BACKGROUND_MAX_HEIGHT} (8K) limit.`,
    };
  }

  return {
    valid: true,
    data: {
      dbCategory: 'main-background',
      folder: 'backgrounds',
      originalFilename: safeFilename,
      mimeType: signature.mimeType,
      mediaKind: 'image',
      sizeBytes: actualSize,
      width: dims.width,
      height: dims.height,
      maxBytes: R2_MAX_BACKGROUND_IMAGE_BYTES,
    },
  };
}

async function computeFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

/**
 * Streams a validated file directly to Cloudflare R2 (`salasar-studio-assets`).
 */
export async function uploadValidatedFileToR2({
  filePath,
  validated,
  visibility = 'private',
}) {
  const client = getR2Client();
  const bucketName = getR2BucketName();
  const objectKey = buildSafeR2ObjectKey({
    folder: validated.folder,
    originalFilename: validated.originalFilename,
    mimeType: validated.mimeType,
  });

  const checksumSha256 = await computeFileSha256(filePath);
  const metadataFilename = validated.originalFilename.replace(/[^\x20-\x7e]/g, '_').slice(0, 160);

  const fileStream = fs.createReadStream(filePath);
  const response = await client.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
      Body: fileStream,
      ContentType: validated.mimeType,
      ContentLength: validated.sizeBytes,
      CacheControl: 'public, max-age=31536000, immutable',
      Metadata: {
        'original-filename': metadataFilename,
        'media-category': validated.dbCategory,
        ...(validated.width ? { 'image-width': String(validated.width) } : {}),
        ...(validated.height ? { 'image-height': String(validated.height) } : {}),
      },
    }),
  );

  return {
    bucketName,
    objectKey,
    publicUrl: buildR2PublicUrl(objectKey, visibility),
    originalFilename: validated.originalFilename,
    mimeType: validated.mimeType,
    sizeBytes: validated.sizeBytes,
    width: validated.width ?? null,
    height: validated.height ?? null,
    etag: response.ETag ?? null,
    checksumSha256,
    category: validated.dbCategory,
    mediaKind: validated.mediaKind,
  };
}

export async function headR2MediaObject(objectKey) {
  if (!isSafeManagedObjectKey(objectKey)) {
    throw new Error('Refusing HeadObject on invalid or unmanaged R2 key.');
  }
  const client = getR2Client();
  const bucketName = getR2BucketName();
  const res = await client.send(
    new HeadObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
    }),
  );
  return {
    bucketName,
    objectKey,
    contentLength: res.ContentLength ?? null,
    contentType: res.ContentType ?? null,
    etag: res.ETag ?? null,
    metadata: res.Metadata ?? {},
    httpStatusCode: res.$metadata?.httpStatusCode ?? null,
  };
}

export async function getR2MediaObject(objectKey, { range = null } = {}) {
  if (!isSafeManagedObjectKey(objectKey)) {
    throw new Error('Refusing GetObject on invalid or unmanaged R2 key.');
  }
  const client = getR2Client();
  const bucketName = getR2BucketName();
  const input = {
    Bucket: bucketName,
    Key: objectKey,
  };
  if (typeof range === 'string' && range.trim()) {
    input.Range = range.trim();
  }
  return client.send(new GetObjectCommand(input));
}

export async function deleteR2MediaObject(objectKey) {
  if (!isSafeManagedObjectKey(objectKey)) {
    throw new Error('Refusing DeleteObject on invalid or unmanaged R2 key.');
  }
  const client = getR2Client();
  const bucketName = getR2BucketName();
  const res = await client.send(
    new DeleteObjectCommand({
      Bucket: bucketName,
      Key: objectKey,
    }),
  );
  return {
    bucketName,
    objectKey,
    httpStatusCode: res.$metadata?.httpStatusCode ?? null,
  };
}

export const defaultR2MediaService = Object.freeze({
  validateR2UploadMetadata,
  validateUploadedFileOnDisk,
  validateBackgroundImageOnDisk,
  uploadValidatedFileToR2,
  buildR2PublicUrl,
  headR2MediaObject,
  getR2MediaObject,
  deleteR2MediaObject,
});
