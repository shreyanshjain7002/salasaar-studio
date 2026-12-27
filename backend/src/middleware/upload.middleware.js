import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';
import { R2_MAX_VIDEO_BYTES } from '../services/r2Media.service.js';

const TEMP_UPLOAD_DIR = path.join(os.tmpdir(), 'salasar-r2-uploads');

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    fs.mkdir(TEMP_UPLOAD_DIR, { recursive: true }, (err) => {
      cb(err, TEMP_UPLOAD_DIR);
    });
  },
  filename(_req, _file, cb) {
    // Never use client-provided filename on disk to prevent path traversal or collisions
    cb(null, `${crypto.randomUUID()}.upload`);
  },
});

const rawUpload = multer({
  storage,
  limits: {
    fileSize: R2_MAX_VIDEO_BYTES, // 100 MB hard ceiling; 10 MB image cap enforced after magic-byte check
    files: 1,
    fields: 20,
    fieldSize: 64 * 1024,
  },
}).single('file');

/**
 * Wraps multer multipart parsing and converts MulterError into structured ApiError responses.
 */
export function uploadSingleMediaFile(req, res, next) {
  rawUpload(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new ApiError(
            413,
            'Uploaded file exceeds the maximum 100 MB video upload limit.',
            'R2_FILE_TOO_LARGE',
          ),
        );
      }
      return next(
        new ApiError(400, `Upload rejected: ${err.message}`, 'INVALID_MULTIPART_UPLOAD'),
      );
    }

    return next(err);
  });
}

export async function cleanupTempUploadFile(file) {
  if (file?.path) {
    await fs.promises.unlink(file.path).catch(() => {});
  }
}

/**
 * Removes abandoned temporary multipart files older than `maxAgeMs` (default 1 hour).
 */
export async function cleanupAbandonedTempUploads(maxAgeMs = 60 * 60 * 1000) {
  try {
    const entries = await fs.promises.readdir(TEMP_UPLOAD_DIR);
    const cutoff = Date.now() - maxAgeMs;
    let removed = 0;
    for (const name of entries) {
      if (!name.endsWith('.upload')) continue;
      const fullPath = path.join(TEMP_UPLOAD_DIR, name);
      const stat = await fs.promises.stat(fullPath).catch(() => null);
      if (stat && stat.mtimeMs < cutoff) {
        await fs.promises.unlink(fullPath).catch(() => {});
        removed += 1;
      }
    }
    return removed;
  } catch {
    return 0;
  }
}
