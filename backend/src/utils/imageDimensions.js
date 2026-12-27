import fs from 'node:fs';

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

/**
 * Strictly validates and normalizes a 6-digit hex colour string (`#RRGGBB`).
 */
export function validateHexColor(raw) {
  if (typeof raw !== 'string') {
    return { valid: false, message: 'Heading colour must be a #RRGGBB hex string.' };
  }
  const trimmed = raw.trim();
  if (!HEX_COLOR_RE.test(trimmed)) {
    return {
      valid: false,
      message: 'Invalid hex colour. Provide a strict 6-digit hex value such as #F5E6C3.',
    };
  }
  return { valid: true, color: trimmed.toUpperCase() };
}

/**
 * Parses PNG pixel dimensions from the mandatory IHDR chunk at bytes 16..23.
 */
function parsePngDimensions(buf) {
  if (buf.length < 24) return null;
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

/**
 * Parses WebP pixel dimensions from VP8 (lossy), VP8L (lossless), or VP8X (extended) chunks.
 */
function parseWebpDimensions(buf) {
  if (buf.length < 30) return null;
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF') return null;
  if (buf.subarray(8, 12).toString('ascii') !== 'WEBP') return null;

  const chunkType = buf.subarray(12, 16).toString('ascii');

  if (chunkType === 'VP8X' && buf.length >= 30) {
    const width = 1 + buf.readUIntLE(24, 3);
    const height = 1 + buf.readUIntLE(27, 3);
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (chunkType === 'VP8 ' && buf.length >= 30) {
    // Keyframe start code 9D 01 2A at bytes 23..25
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) return null;
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (chunkType === 'VP8L' && buf.length >= 25) {
    if (buf[20] !== 0x2f) return null;
    const bits = buf.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return width > 0 && height > 0 ? { width, height } : null;
  }

  return null;
}

/**
 * Walks JPEG segments sequentially to find the Start-Of-Frame (SOF) marker containing width/height.
 */
function parseJpegDimensions(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;

  let offset = 2;
  while (offset + 4 <= buf.length) {
    // Skip padding 0xFF bytes
    while (offset < buf.length && buf[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= buf.length) break;

    const marker = buf[offset];
    offset += 1;

    // Standalone markers with no length field (TEM, RST0..RST7, SOI, EOI)
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      if (marker === 0xd9) break; // EOI
      continue;
    }

    if (offset + 2 > buf.length) break;
    const segmentLength = buf.readUInt16BE(offset);
    if (segmentLength < 2) return null;

    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15 (exclude DHT=0xC4, JPG=0xC8, DAC=0xCC)
    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;

    if (isSof) {
      if (offset + 7 > buf.length) return null;
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      return width > 0 && height > 0 ? { width, height } : null;
    }

    // SOS (Start of Scan) precedes compressed image data; SOF always appears before SOS
    if (marker === 0xda) break;

    offset += segmentLength;
  }

  return null;
}

/**
 * Parses pixel dimensions from an in-memory image buffer for PNG, JPEG, or WebP.
 */
export function parseImageDimensionsFromBuffer(buf, mimeType) {
  if (!Buffer.isBuffer(buf) || buf.length < 16) return null;
  if (mimeType === 'image/png') return parsePngDimensions(buf);
  if (mimeType === 'image/webp') return parseWebpDimensions(buf);
  if (mimeType === 'image/jpeg') return parseJpegDimensions(buf);
  return null;
}

/**
 * Reads pixel dimensions from a validated raster image on disk (PNG, JPEG, WebP)
 * without buffering an entire multi-megabyte file unless EXIF/ICC headers push JPEG SOF further in.
 */
export async function readImageDimensionsFromFile(filePath, mimeType) {
  const stat = await fs.promises.stat(filePath);
  const handle = await fs.promises.open(filePath, 'r');
  try {
    // First attempt: fast 64 KB header window (covers 99%+ of PNG, WebP, and JPEG files)
    const firstBytes = Math.min(stat.size, 65536);
    const headerBuf = Buffer.alloc(firstBytes);
    await handle.read(headerBuf, 0, firstBytes, 0);

    const fastResult = parseImageDimensionsFromBuffer(headerBuf, mimeType);
    if (fastResult) return fastResult;

    // Fallback for JPEGs with large EXIF/XMP/ICC metadata blocks before SOF (up to 1 MB)
    if (mimeType === 'image/jpeg' && stat.size > firstBytes) {
      const extendedBytes = Math.min(stat.size, 1024 * 1024);
      const extendedBuf = Buffer.alloc(extendedBytes);
      await handle.read(extendedBuf, 0, extendedBytes, 0);
      return parseJpegDimensions(extendedBuf);
    }

    return null;
  } finally {
    await handle.close();
  }
}
