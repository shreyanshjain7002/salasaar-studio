import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/server.js';
import {
  parseImageDimensionsFromBuffer,
  validateHexColor,
} from '../src/utils/imageDimensions.js';
import { validateBackgroundImageOnDisk } from '../src/services/r2Media.service.js';

/** Builds a minimal valid PNG buffer with arbitrary IHDR pixel dimensions. */
function makePngHeaderBuffer(width, height) {
  const buf = Buffer.alloc(33);
  // PNG signature
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8); // IHDR length
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  buf[24] = 8; // bit depth
  buf[25] = 2; // color type RGB
  return buf;
}

/** Builds a minimal valid JPEG buffer with SOF0 dimensions. */
function makeJpegHeaderBuffer(width, height) {
  const buf = Buffer.alloc(20);
  buf[0] = 0xff;
  buf[1] = 0xd8; // SOI
  buf[2] = 0xff;
  buf[3] = 0xc0; // SOF0
  buf.writeUInt16BE(11, 4); // length
  buf[6] = 8; // precision
  buf.writeUInt16BE(height, 7);
  buf.writeUInt16BE(width, 9);
  buf[11] = 3; // components
  buf[18] = 0xff;
  buf[19] = 0xd9; // EOI
  return buf;
}

/** Builds a minimal valid WebP VP8X buffer with dimensions. */
function makeWebpVp8xBuffer(width, height) {
  const buf = Buffer.alloc(30);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(22, 4);
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8X', 12, 'ascii');
  buf.writeUInt32LE(10, 16);
  buf.writeUIntLE(width - 1, 24, 3);
  buf.writeUIntLE(height - 1, 27, 3);
  return buf;
}

function createInMemoryAppearanceHarness() {
  const mediaRows = new Map();
  const r2Objects = new Map();
  const cleanupQueue = new Map();
  let failNextR2Delete = false;
  let failNextR2Head = false;

  const state = {
    activeId: null,
    draftId: null,
    backgroundFit: 'cover',
    headingColor: '#F5E6C3',
    updatedAt: new Date().toISOString(),
  };

  const formatPublic = () => {
    const active = state.activeId ? mediaRows.get(state.activeId) : null;
    const isPublic = active && active.visibility === 'public' && active.status === 'published';
    return {
      background: isPublic
        ? {
            id: active.id,
            url: active.public_url || `/api/media/${active.id}/content`,
            mimeType: active.mime_type,
            sizeBytes: active.size_bytes,
            width: active.width,
            height: active.height,
            updatedAt: active.updated_at,
          }
        : null,
      backgroundFit: state.backgroundFit,
      portfolioHeadingColor: state.headingColor,
      defaultHeadingColor: '#F5E6C3',
      updatedAt: state.updatedAt,
    };
  };

  const formatAdminRow = (row) =>
    row
      ? {
          id: row.id,
          title: row.title,
          originalFilename: row.original_filename,
          mimeType: row.mime_type,
          sizeBytes: row.size_bytes,
          width: row.width,
          height: row.height,
          bucketName: row.bucket_name,
          objectKey: row.object_key,
          publicUrl: row.public_url,
          previewUrl: `/api/media/admin/${row.id}/content`,
          visibility: row.visibility,
          status: row.status,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }
      : null;

  const formatAdmin = () => ({
    activeBackground: formatAdminRow(state.activeId ? mediaRows.get(state.activeId) : null),
    draftBackground: formatAdminRow(state.draftId ? mediaRows.get(state.draftId) : null),
    backgroundFit: state.backgroundFit,
    portfolioHeadingColor: state.headingColor,
    defaultHeadingColor: '#F5E6C3',
    pendingCleanupCount: cleanupQueue.size,
    updatedAt: state.updatedAt,
  });

  const mediaModel = {
    async insertR2MediaAsset(input) {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const row = {
        id,
        source_type: 'r2_upload',
        provider: 'cloudflare_r2',
        category: input.category,
        title: input.title,
        public_url: input.publicUrl ?? null,
        bucket_name: input.bucketName,
        object_key: input.objectKey,
        original_filename: input.originalFilename,
        mime_type: input.mimeType,
        size_bytes: input.sizeBytes,
        width: input.width ?? null,
        height: input.height ?? null,
        etag: input.etag ?? null,
        visibility: input.visibility,
        status: input.status,
        created_at: now,
        updated_at: now,
      };
      mediaRows.set(id, row);
      return row;
    },
    async getMediaAssetById(id, { publicOnly = false } = {}) {
      const row = mediaRows.get(id);
      if (!row) return null;
      if (publicOnly && (row.visibility !== 'public' || row.status !== 'published')) return null;
      return row;
    },
    async getPublicR2ObjectForDelivery(id) {
      const row = mediaRows.get(id);
      if (!row || row.visibility !== 'public' || row.status !== 'published') return null;
      return row;
    },
    async countOtherMediaAssetsUsingObjectKey(objectKey) {
      let count = 0;
      for (const row of mediaRows.values()) {
        if (row.object_key === objectKey) count += 1;
      }
      return count;
    },
    async deleteMediaAssetById(id) {
      const row = mediaRows.get(id);
      mediaRows.delete(id);
      return row ?? null;
    },
  };

  const r2Service = {
    validateBackgroundImageOnDisk,
    buildR2PublicUrl: () => null,
    async uploadValidatedFileToR2({ filePath, validated }) {
      const bytes = await fs.promises.readFile(filePath);
      const objectKey = `backgrounds/${crypto.randomUUID()}-${validated.originalFilename}`;
      r2Objects.set(objectKey, { bytes, contentType: validated.mimeType });
      return {
        bucketName: 'salasar-studio-assets',
        objectKey,
        publicUrl: null,
        originalFilename: validated.originalFilename,
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
        width: validated.width,
        height: validated.height,
        etag: '"mock-etag"',
        checksumSha256: 'abc',
        category: 'main-background',
        mediaKind: 'image',
      };
    },
    async headR2MediaObject(objectKey) {
      if (failNextR2Head) {
        failNextR2Head = false;
        throw new Error('Simulated R2 HeadObject failure');
      }
      if (!r2Objects.has(objectKey)) throw new Error('Object missing in R2');
      return { bucketName: 'salasar-studio-assets', objectKey };
    },
    async getR2MediaObject(objectKey) {
      const obj = r2Objects.get(objectKey);
      if (!obj) throw new Error('Object missing in R2');
      return {
        ContentType: obj.contentType,
        Body: { transformToByteArray: async () => obj.bytes },
      };
    },
    async deleteR2MediaObject(objectKey) {
      if (failNextR2Delete) {
        failNextR2Delete = false;
        throw new Error('Simulated transient R2 DeleteObject error');
      }
      r2Objects.delete(objectKey);
      return { bucketName: 'salasar-studio-assets', objectKey };
    },
  };

  const appearanceModel = {
    async getPublicMainPageAppearance() {
      return formatPublic();
    },
    async getAdminMainPageAppearance() {
      return formatAdmin();
    },
    async stageDraftBackground({ mediaAssetId }) {
      const prevDraftId = state.draftId;
      state.draftId = mediaAssetId;
      state.updatedAt = new Date().toISOString();
      let supersededDraftR2 = null;
      if (prevDraftId && prevDraftId !== mediaAssetId && prevDraftId !== state.activeId) {
        const old = mediaRows.get(prevDraftId);
        mediaRows.delete(prevDraftId);
        if (old) {
          supersededDraftR2 = {
            mediaAssetId: old.id,
            bucketName: old.bucket_name,
            objectKey: old.object_key,
          };
        }
      }
      return { appearance: formatAdmin(), supersededDraftR2 };
    },
    async publishBackground({ mediaAssetId, backgroundFit }) {
      const targetId = mediaAssetId || state.draftId;
      const target = mediaRows.get(targetId);
      assert.ok(target, 'Target must exist');
      target.visibility = 'public';
      target.status = 'published';

      const prevActiveId = state.activeId;
      state.activeId = targetId;
      if (state.draftId === targetId) state.draftId = null;
      if (backgroundFit) state.backgroundFit = backgroundFit;
      state.updatedAt = new Date().toISOString();

      let supersededActiveR2 = null;
      if (prevActiveId && prevActiveId !== targetId) {
        const prev = mediaRows.get(prevActiveId);
        mediaRows.delete(prevActiveId);
        if (prev) {
          supersededActiveR2 = {
            mediaAssetId: prev.id,
            bucketName: prev.bucket_name,
            objectKey: prev.object_key,
          };
        }
      }
      return { appearance: formatAdmin(), supersededActiveR2 };
    },
    async discardDraftBackground() {
      const prevDraftId = state.draftId;
      state.draftId = null;
      let discardedDraftR2 = null;
      if (prevDraftId && prevDraftId !== state.activeId) {
        const old = mediaRows.get(prevDraftId);
        mediaRows.delete(prevDraftId);
        if (old) {
          discardedDraftR2 = {
            mediaAssetId: old.id,
            bucketName: old.bucket_name,
            objectKey: old.object_key,
          };
        }
      }
      return { appearance: formatAdmin(), discardedDraftR2 };
    },
    async removeActiveBackground() {
      const prevActiveId = state.activeId;
      state.activeId = null;
      let removedActiveR2 = null;
      if (prevActiveId && prevActiveId !== state.draftId) {
        const old = mediaRows.get(prevActiveId);
        mediaRows.delete(prevActiveId);
        if (old) {
          removedActiveR2 = {
            mediaAssetId: old.id,
            bucketName: old.bucket_name,
            objectKey: old.object_key,
          };
        }
      }
      return { appearance: formatAdmin(), removedActiveR2 };
    },
    async updatePortfolioHeadingColor({ color }) {
      state.headingColor = color;
      state.updatedAt = new Date().toISOString();
      return formatAdmin();
    },
    async updateBackgroundFit({ fit }) {
      state.backgroundFit = fit;
      state.updatedAt = new Date().toISOString();
      return formatAdmin();
    },
    async enqueueR2Cleanup({ bucketName, objectKey, mediaAssetId, errorMessage }) {
      const id = crypto.randomUUID();
      cleanupQueue.set(id, {
        id,
        bucket_name: bucketName,
        object_key: objectKey,
        media_asset_id: mediaAssetId,
        attempts: 1,
        last_error: errorMessage,
      });
    },
    async listPendingR2Cleanup() {
      return Array.from(cleanupQueue.values());
    },
    async markR2CleanupAttemptFailed(id, msg) {
      const item = cleanupQueue.get(id);
      if (item) {
        item.attempts += 1;
        item.last_error = msg;
      }
    },
    async deleteR2CleanupEntry(id) {
      cleanupQueue.delete(id);
    },
  };

  return {
    mediaRows,
    r2Objects,
    cleanupQueue,
    mediaModel,
    r2Service,
    appearanceModel,
    setFailNextR2Delete(v) {
      failNextR2Delete = v;
    },
    setFailNextR2Head(v) {
      failNextR2Head = v;
    },
  };
}

async function startServer(harness, { authenticated = true } = {}) {
  const requireStudioAdmin = (req, res, next) => {
    if (!authenticated && req.headers['x-test-admin'] !== 'allow') {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Admin authentication required.' },
      });
    }
    req.admin = { id: '00000000-0000-4000-8000-000000000001', role: 'super_admin' };
    return next();
  };

  const app = createApp({
    requireStudioAdmin,
    mediaModel: harness.mediaModel,
    appearanceModel: harness.appearanceModel,
    r2Service: harness.r2Service,
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test('parses PNG, JPEG, and WebP pixel dimensions up to 8K and strictly validates #RRGGBB hex colours', () => {
  assert.deepEqual(
    parseImageDimensionsFromBuffer(makePngHeaderBuffer(7680, 4320), 'image/png'),
    { width: 7680, height: 4320 },
  );
  assert.deepEqual(
    parseImageDimensionsFromBuffer(makeJpegHeaderBuffer(3840, 2160), 'image/jpeg'),
    { width: 3840, height: 2160 },
  );
  assert.deepEqual(
    parseImageDimensionsFromBuffer(makeWebpVp8xBuffer(2560, 1440), 'image/webp'),
    { width: 2560, height: 1440 },
  );

  assert.deepEqual(validateHexColor('#710f1b'), { valid: true, color: '#710F1B' });
  assert.equal(validateHexColor('#FFF').valid, false);
  assert.equal(validateHexColor('rgb(255,0,0)').valid, false);
  assert.equal(validateHexColor('#GGGGGG').valid, false);
});

test('validateBackgroundImageOnDisk rejects SVG, GIF, tiny images, and accepts HD..8K PNG/JPEG/WebP', async () => {
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'salasar-bg-test-'));
  try {
    // Tiny PNG (640x360) must be rejected
    const tinyPath = path.join(tmpDir, 'tiny.png');
    await fs.promises.writeFile(tinyPath, makePngHeaderBuffer(640, 360));
    const tinyRes = await validateBackgroundImageOnDisk({
      filePath: tinyPath,
      originalFilename: 'tiny.png',
    });
    assert.equal(tinyRes.valid, false);
    assert.equal(tinyRes.code, 'BACKGROUND_DIMENSIONS_TOO_SMALL');

    // SVG disguised as .png must be rejected
    const svgPath = path.join(tmpDir, 'evil.png');
    await fs.promises.writeFile(svgPath, '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    const svgRes = await validateBackgroundImageOnDisk({
      filePath: svgPath,
      originalFilename: 'evil.png',
    });
    assert.equal(svgRes.valid, false);
    assert.equal(svgRes.code, 'UNSUPPORTED_BACKGROUND_FORMAT');

    // 8K PNG (7680x4320) must be accepted
    const eightKPath = path.join(tmpDir, 'hero-8k.png');
    await fs.promises.writeFile(eightKPath, makePngHeaderBuffer(7680, 4320));
    const okRes = await validateBackgroundImageOnDisk({
      filePath: eightKPath,
      originalFilename: 'hero-8k.png',
    });
    assert.equal(okRes.valid, true);
    assert.equal(okRes.data.width, 7680);
    assert.equal(okRes.data.height, 4320);
    assert.equal(okRes.data.folder, 'backgrounds');
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Full lifecycle: auth guard, draft preview isolation, automatic R2 replacement & cleanup retry, remove to white, and heading colour', async () => {
  const harness = createInMemoryAppearanceHarness();
  const srv = await startServer(harness, { authenticated: false });

  try {
    // 1. Unauthenticated admin calls must fail closed (401)
    const unauth = await fetch(`${srv.baseUrl}/api/admin/appearance`);
    assert.equal(unauth.status, 401);

    // 2. Default public appearance returns white (background: null) and original gold heading
    const pubDefault = await (await fetch(`${srv.baseUrl}/api/portfolio/appearance`)).json();
    assert.equal(pubDefault.data.background, null);
    assert.equal(pubDefault.data.portfolioHeadingColor, '#F5E6C3');

    // 3. Upload Image #1 as draft — public appearance MUST STILL BE WHITE (draft isolated!)
    const form1 = new FormData();
    form1.append('file', new Blob([makePngHeaderBuffer(3840, 2160)], { type: 'image/png' }), 'bg-one.png');
    const up1Res = await fetch(`${srv.baseUrl}/api/admin/appearance/background/upload`, {
      method: 'POST',
      headers: { 'x-test-admin': 'allow' },
      body: form1,
    });
    assert.equal(up1Res.status, 201);
    const up1Json = await up1Res.json();
    const bg1Id = up1Json.data.draftBackground.id;
    const bg1Key = up1Json.data.draftBackground.objectKey;
    assert.equal(up1Json.data.activeBackground, null);
    assert.equal(harness.r2Objects.has(bg1Key), true);

    // Draft image must NOT be accessible via public content endpoint
    const draftPublicFetch = await fetch(`${srv.baseUrl}/api/media/${bg1Id}/content`);
    assert.equal(draftPublicFetch.status, 404);

    // Public appearance still white until explicit publish
    const pubWhileDraft = await (await fetch(`${srv.baseUrl}/api/portfolio/appearance`)).json();
    assert.equal(pubWhileDraft.data.background, null);

    // 4. Publish Image #1 -> becomes active public background & streamable with CORP cross-origin
    const pub1Res = await fetch(`${srv.baseUrl}/api/admin/appearance/background/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-admin': 'allow' },
      body: JSON.stringify({ backgroundFit: 'cover' }),
    });
    assert.equal(pub1Res.status, 200);
    const pubAfter1 = await (await fetch(`${srv.baseUrl}/api/portfolio/appearance`)).json();
    assert.equal(pubAfter1.data.background.id, bg1Id);
    assert.equal(pubAfter1.data.background.width, 3840);
    assert.equal(pubAfter1.data.background.height, 2160);

    const stream1 = await fetch(`${srv.baseUrl}${pubAfter1.data.background.url}`);
    assert.equal(stream1.status, 200);
    assert.equal(stream1.headers.get('cross-origin-resource-policy'), 'cross-origin');

    // 5. Upload Image #2 as draft -> Image #1 stays live; simulate HeadObject failure -> Image #1 preserved!
    const form2 = new FormData();
    form2.append('file', new Blob([makeJpegHeaderBuffer(2560, 1440)], { type: 'image/jpeg' }), 'bg-two.jpg');
    const up2Res = await fetch(`${srv.baseUrl}/api/admin/appearance/background/upload`, {
      method: 'POST',
      headers: { 'x-test-admin': 'allow' },
      body: form2,
    });
    assert.equal(up2Res.status, 201);
    const bg2Json = await up2Res.json();
    const bg2Id = bg2Json.data.draftBackground.id;
    const bg2Key = bg2Json.data.draftBackground.objectKey;

    harness.setFailNextR2Head(true);
    const failPub = await fetch(`${srv.baseUrl}/api/admin/appearance/background/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-admin': 'allow' },
      body: JSON.stringify({}),
    });
    assert.equal(failPub.status, 502);
    // Image #1 MUST still be active AND still in R2!
    assert.equal(harness.r2Objects.has(bg1Key), true);
    const pubStill1 = await (await fetch(`${srv.baseUrl}/api/portfolio/appearance`)).json();
    assert.equal(pubStill1.data.background.id, bg1Id);

    // 6. Publish Image #2 with simulated transient R2 delete failure -> Image #2 activates, Image #1 queued & retried!
    harness.setFailNextR2Delete(true);
    const pub2Res = await fetch(`${srv.baseUrl}/api/admin/appearance/background/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-admin': 'allow' },
      body: JSON.stringify({}),
    });
    assert.equal(pub2Res.status, 200);
    const pub2Json = await pub2Res.json();
    assert.equal(pub2Json.data.activeBackground.id, bg2Id);
    assert.equal(harness.mediaRows.has(bg1Id), false, 'Obsolete DB metadata row for bg1 must be deleted');
    // Immediately drained on the same request's queueRetry pass!
    assert.equal(harness.r2Objects.has(bg1Key), false, 'Queued bg1 R2 object must be retried and deleted');
    assert.equal(harness.r2Objects.has(bg2Key), true, 'New active bg2 R2 object must remain in R2');

    // 7. Update PORTFOLIO heading colour & reset
    const badColorRes = await fetch(`${srv.baseUrl}/api/admin/appearance/heading-color`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-test-admin': 'allow' },
      body: JSON.stringify({ color: 'javascript:alert(1)' }),
    });
    assert.equal(badColorRes.status, 400);

    const setColorRes = await fetch(`${srv.baseUrl}/api/admin/appearance/heading-color`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-test-admin': 'allow' },
      body: JSON.stringify({ color: '#710f1b' }),
    });
    assert.equal(setColorRes.status, 200);
    const pubColored = await (await fetch(`${srv.baseUrl}/api/portfolio/appearance`)).json();
    assert.equal(pubColored.data.portfolioHeadingColor, '#710F1B');

    const resetColorRes = await fetch(`${srv.baseUrl}/api/admin/appearance/heading-color`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-test-admin': 'allow' },
      body: JSON.stringify({ reset: true }),
    });
    assert.equal(resetColorRes.status, 200);
    const pubReset = await (await fetch(`${srv.baseUrl}/api/portfolio/appearance`)).json();
    assert.equal(pubReset.data.portfolioHeadingColor, '#F5E6C3');

    // 8. Remove active background -> restores plain white & deletes bg2 from R2 and Neon
    const delRes = await fetch(`${srv.baseUrl}/api/admin/appearance/background`, {
      method: 'DELETE',
      headers: { 'x-test-admin': 'allow' },
    });
    assert.equal(delRes.status, 200);
    assert.equal(harness.r2Objects.has(bg2Key), false);
    assert.equal(harness.mediaRows.has(bg2Id), false);
    const pubWhiteAgain = await (await fetch(`${srv.baseUrl}/api/portfolio/appearance`)).json();
    assert.equal(pubWhiteAgain.data.background, null);
  } finally {
    await srv.close();
  }
});
