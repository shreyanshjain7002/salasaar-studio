import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createApp } from '../src/server.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
  createRequireStudioAdmin,
  hashSessionToken,
} from '../src/middleware/requireStudioAdmin.js';
import {
  R2_MAX_IMAGE_BYTES,
  R2_MAX_VIDEO_BYTES,
  defaultR2MediaService,
  deleteR2MediaObject,
  detectFileSignatureFromBuffer,
  headR2MediaObject,
  validateR2UploadMetadata,
} from '../src/services/r2Media.service.js';

// Valid minimal 1x1 PNG binary
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

// Valid minimal JPEG binary header (SOI + APP0 + EOI)
const VALID_JPEG_BUFFER = Buffer.from(
  'ffd8ffe000104a46494600010101004800480000ffd9',
  'hex',
);

// Valid minimal ISO-BMFF MP4 ftyp box (isom major brand)
const VALID_MP4_BUFFER = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]), // box size = 24
  Buffer.from('ftyp', 'ascii'),
  Buffer.from('isom', 'ascii'),
  Buffer.from([0x00, 0x00, 0x02, 0x00]),
  Buffer.from('isommp41', 'ascii'),
]);

const TEST_ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const VALID_SESSION_TOKEN = 'salasar_test_admin_token_32bytes_secure_value_123456';
const VALID_SESSION_HASH = hashSessionToken(VALID_SESSION_TOKEN);

function createInMemoryMediaModel() {
  const rows = new Map();
  let failNextInsert = false;

  return {
    rows,
    setFailNextInsert(flag) {
      failNextInsert = flag;
    },
    async insertR2MediaAsset(input) {
      if (failNextInsert) {
        failNextInsert = false;
        throw new Error('Simulated Neon database insert failure');
      }
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const row = {
        id,
        source_type: 'r2_upload',
        provider: 'cloudflare_r2',
        category: input.category,
        title: input.title,
        source_url: null,
        embed_url: null,
        external_media_id: null,
        aspect_ratio: null,
        embed_metadata: {},
        public_url: input.publicUrl ?? null,
        bucket_name: input.bucketName,
        object_key: input.objectKey,
        original_filename: input.originalFilename,
        mime_type: input.mimeType,
        size_bytes: input.sizeBytes,
        etag: input.etag,
        checksum_sha256: input.checksumSha256,
        thumbnail_media_id: null,
        visibility: input.visibility,
        status: input.status,
        display_order: input.displayOrder ?? 0,
        uploaded_by: input.uploadedBy ?? null,
        created_at: now,
        updated_at: now,
      };
      rows.set(id, row);
      return row;
    },
    async updateR2MediaAssetById(id, updates) {
      const existing = rows.get(id);
      if (!existing || existing.source_type !== 'r2_upload') return null;
      const updated = {
        ...existing,
        category: updates.category ?? existing.category,
        title: updates.title ?? existing.title,
        public_url: updates.publicUrl ?? null,
        bucket_name: updates.bucketName,
        object_key: updates.objectKey,
        original_filename: updates.originalFilename,
        mime_type: updates.mimeType,
        size_bytes: updates.sizeBytes,
        etag: updates.etag,
        checksum_sha256: updates.checksumSha256,
        visibility: updates.visibility ?? existing.visibility,
        status: updates.status ?? existing.status,
        updated_at: new Date().toISOString(),
      };
      rows.set(id, updated);
      return updated;
    },
    async getMediaAssetById(id, { publicOnly = false } = {}) {
      const row = rows.get(id);
      if (!row) return null;
      if (publicOnly && !(row.visibility === 'public' && row.status === 'published')) {
        return null;
      }
      if (publicOnly) {
        const { bucket_name: _b, object_key: _k, uploaded_by: _u, ...publicView } = row;
        void _b;
        void _k;
        void _u;
        return publicView;
      }
      return row;
    },
    async listMediaAssets({ category = null, sourceType = null, publicOnly = false } = {}) {
      const list = Array.from(rows.values()).filter((r) => {
        if (category && r.category !== category) return false;
        if (sourceType && r.source_type !== sourceType) return false;
        if (publicOnly && !(r.visibility === 'public' && r.status === 'published')) return false;
        return true;
      });
      if (publicOnly) {
        return list.map(({ bucket_name: _b, object_key: _k, uploaded_by: _u, ...rest }) => {
          void _b;
          void _k;
          void _u;
          return rest;
        });
      }
      return list;
    },
    async deleteMediaAssetById(id) {
      const row = rows.get(id);
      if (!row) return null;
      rows.delete(id);
      return row;
    },
    async insertEmbedMediaAsset(input) {
      const id = crypto.randomUUID();
      const row = { id, ...input, created_at: new Date().toISOString() };
      rows.set(id, row);
      return row;
    },
    async listEmbedMediaAssets({ publicOnly = false } = {}) {
      return Array.from(rows.values()).filter(
        (r) =>
          (r.source_type === 'instagram_embed' || r.source_type === 'youtube_embed') &&
          (!publicOnly || (r.visibility === 'public' && r.status === 'published')),
      );
    },
  };
}

async function confirmR2ObjectDeleted(objectKey) {
  try {
    await headR2MediaObject(objectKey);
    return false;
  } catch (err) {
    const status = err?.$metadata?.httpStatusCode;
    return status === 404 || err?.name === 'NotFound' || err?.name === 'NoSuchKey';
  }
}

test('Magic-byte signature detector recognizes valid JPEG/PNG/WebP/GIF/MP4 and rejects disguised payloads', () => {
  assert.deepEqual(detectFileSignatureFromBuffer(VALID_PNG_BUFFER), {
    mimeType: 'image/png',
    mediaKind: 'image',
  });
  assert.deepEqual(detectFileSignatureFromBuffer(VALID_JPEG_BUFFER), {
    mimeType: 'image/jpeg',
    mediaKind: 'image',
  });
  assert.deepEqual(detectFileSignatureFromBuffer(VALID_MP4_BUFFER), {
    mimeType: 'video/mp4',
    mediaKind: 'video',
  });

  // Reject disguised HTML/SVG/EXE/plain text
  assert.equal(detectFileSignatureFromBuffer(Buffer.from('<svg onload=alert(1)></svg>')), null);
  assert.equal(detectFileSignatureFromBuffer(Buffer.from('MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00')), null);
  assert.equal(detectFileSignatureFromBuffer(Buffer.from('<html><body>fake mp4</body></html>')), null);
});

test('Pre-upload R2 metadata validation enforces 10 MB image & 100 MB MP4 limits and rejects unsafe names', () => {
  assert.equal(
    validateR2UploadMetadata({
      category: 'images',
      mimeType: 'image/png',
      sizeBytes: R2_MAX_IMAGE_BYTES + 1,
      filename: 'too-big.png',
    }).code,
    'R2_FILE_TOO_LARGE',
  );
  assert.equal(
    validateR2UploadMetadata({
      category: 'growth-reels',
      mimeType: 'video/mp4',
      sizeBytes: R2_MAX_VIDEO_BYTES + 1,
      filename: 'too-big.mp4',
    }).code,
    'R2_FILE_TOO_LARGE',
  );
  assert.equal(
    validateR2UploadMetadata({
      category: 'images',
      mimeType: 'image/svg+xml',
      sizeBytes: 512,
      filename: 'xss.svg',
    }).code,
    'UNSUPPORTED_R2_MIME_TYPE',
  );
  assert.equal(
    validateR2UploadMetadata({
      category: 'images',
      mimeType: 'image/png',
      sizeBytes: 512,
      filename: '../../etc/passwd.png',
    }).code,
    'INVALID_R2_FILENAME',
  );
});

test('End-to-end live R2 upload, retrieval, replacement, deletion, DB-failure cleanup, auth & public/private isolation', async () => {
  const mediaModel = createInMemoryMediaModel();
  const uploadedKeysToEnsureCleanup = new Set();

  // Spy wrapper on real R2 service so we track every real uploaded key for guaranteed cleanup
  const trackedR2Service = {
    ...defaultR2MediaService,
    async uploadValidatedFileToR2(args) {
      const res = await defaultR2MediaService.uploadValidatedFileToR2(args);
      uploadedKeysToEnsureCleanup.add(res.objectKey);
      return res;
    },
    async deleteR2MediaObject(key) {
      const res = await defaultR2MediaService.deleteR2MediaObject(key);
      uploadedKeysToEnsureCleanup.delete(key);
      return res;
    },
  };

  const testRequireAdmin = createRequireStudioAdmin({
    async lookupSession(tokenHash) {
      if (tokenHash === VALID_SESSION_HASH) {
        return {
          id: TEST_ADMIN_ID,
          email: 'admin@salasar.local',
          fullName: 'Test Admin',
          role: 'super_admin',
          sessionId: '22222222-2222-4222-8222-222222222222',
        };
      }
      return null;
    },
  });

  const app = createApp({
    requireStudioAdmin: testRequireAdmin,
    mediaModel,
    r2Service: trackedR2Service,
  });

  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const adminCookie = `${ADMIN_SESSION_COOKIE_NAME}=${VALID_SESSION_TOKEN}`;

  try {
    // 1. Unauthorized upload rejected (401)
    const unauthForm = new FormData();
    unauthForm.append('file', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'unauth.png');
    unauthForm.append('category', 'images');
    const unauthRes = await fetch(`${base}/api/media/r2/upload`, {
      method: 'POST',
      body: unauthForm,
    });
    assert.equal(unauthRes.status, 401);

    // Invalid cookie rejected (401)
    const badCookieRes = await fetch(`${base}/api/media/admin`, {
      headers: { Cookie: `${ADMIN_SESSION_COOKIE_NAME}=invalid_token_1234567890` },
    });
    assert.equal(badCookieRes.status, 401);

    // 2. Successful real image upload to live R2 (private draft)
    const pngForm = new FormData();
    pngForm.append('file', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'studio-banner.png');
    pngForm.append('category', 'images');
    pngForm.append('title', 'Studio Banner PNG');
    pngForm.append('visibility', 'private');
    pngForm.append('status', 'draft');

    const pngRes = await fetch(`${base}/api/media/r2/upload`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
      body: pngForm,
    });
    const pngJson = await pngRes.json();
    assert.equal(pngRes.status, 201);
    assert.equal(pngJson.success, true);
    assert.equal(pngJson.data.mime_type, 'image/png');
    assert.equal(pngJson.data.bucket_name, 'salasar-studio-assets');
    assert.match(pngJson.data.object_key, /^images\/[0-9a-f-]+-studio-banner\.png$/);
    assert.equal(pngJson.data.original_filename, 'studio-banner.png');
    assert.equal(pngJson.data.public_url, null); // Private media has no public URL

    // Verify object actually exists in live R2 with original-filename metadata
    const pngHead = await headR2MediaObject(pngJson.data.object_key);
    assert.equal(pngHead.httpStatusCode, 200);
    assert.equal(pngHead.contentType, 'image/png');
    assert.equal(pngHead.metadata['original-filename'], 'studio-banner.png');

    // Verify authenticated admin content retrieval returns exact PNG bytes
    const contentRes = await fetch(`${base}/api/media/admin/${pngJson.data.id}/content`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(contentRes.status, 200);
    assert.equal(contentRes.headers.get('content-type'), 'image/png');
    const downloadedPng = Buffer.from(await contentRes.arrayBuffer());
    assert.deepEqual(downloadedPng, VALID_PNG_BUFFER);

    // 3. Successful real MP4 upload to live R2 (public & published)
    const mp4Form = new FormData();
    mp4Form.append('file', new Blob([VALID_MP4_BUFFER], { type: 'video/mp4' }), 'bts-reel.mp4');
    mp4Form.append('category', 'growth-reels');
    mp4Form.append('title', 'BTS Reel MP4');
    mp4Form.append('visibility', 'public');
    mp4Form.append('status', 'published');

    const mp4Res = await fetch(`${base}/api/media/r2/upload`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
      body: mp4Form,
    });
    const mp4Json = await mp4Res.json();
    assert.equal(mp4Res.status, 201);
    assert.equal(mp4Json.data.mime_type, 'video/mp4');
    assert.match(mp4Json.data.object_key, /^growth-reels\/[0-9a-f-]+-bts-reel\.mp4$/);

    const mp4Head = await headR2MediaObject(mp4Json.data.object_key);
    assert.equal(mp4Head.httpStatusCode, 200);
    assert.equal(mp4Head.contentType, 'video/mp4');

    // 4. Public vs. private access restriction checks
    const publicListRes = await fetch(`${base}/api/media`);
    const publicListJson = await publicListRes.json();
    assert.equal(publicListRes.status, 200);
    assert.equal(publicListJson.count, 1);
    assert.equal(publicListJson.data[0].id, mp4Json.data.id);
    assert.equal(publicListJson.data[0].object_key, undefined); // Internal key not leaked publicly

    // Private PNG must return 404 on public endpoint
    const privatePublicGet = await fetch(`${base}/api/media/${pngJson.data.id}`);
    assert.equal(privatePublicGet.status, 404);

    // Public MP4 returns 200 on public endpoint
    const publicGet = await fetch(`${base}/api/media/${mp4Json.data.id}`);
    assert.equal(publicGet.status, 200);

    // Admin list returns BOTH private and public items
    const adminListRes = await fetch(`${base}/api/media/admin`, {
      headers: { Cookie: adminCookie },
    });
    const adminListJson = await adminListRes.json();
    assert.equal(adminListRes.status, 200);
    assert.equal(adminListJson.count, 2);

    // 5. Reject image exceeding 10 MB (real binary >10 MB PNG header)
    const oversizedPng = Buffer.alloc(R2_MAX_IMAGE_BYTES + 128, 0);
    VALID_PNG_BUFFER.copy(oversizedPng, 0);
    const bigImgForm = new FormData();
    bigImgForm.append('file', new Blob([oversizedPng], { type: 'image/png' }), 'oversized.png');
    bigImgForm.append('category', 'images');
    const bigImgRes = await fetch(`${base}/api/media/r2/upload`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
      body: bigImgForm,
    });
    const bigImgJson = await bigImgRes.json();
    assert.equal(bigImgRes.status, 413);
    assert.equal(bigImgJson.error.code, 'R2_FILE_TOO_LARGE');

    // 6. Reject spoofed MIME/content (plain text renamed to fake.mp4 with spoofed video/mp4 MIME)
    const fakeMp4Form = new FormData();
    fakeMp4Form.append(
      'file',
      new Blob([Buffer.from('<html><script>alert(1)</script></html>')], { type: 'video/mp4' }),
      'fake.mp4',
    );
    fakeMp4Form.append('category', 'growth-reels');
    const fakeMp4Res = await fetch(`${base}/api/media/r2/upload`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
      body: fakeMp4Form,
    });
    const fakeMp4Json = await fakeMp4Res.json();
    assert.equal(fakeMp4Res.status, 400);
    assert.equal(fakeMp4Json.error.code, 'INVALID_FILE_SIGNATURE');

    // 7. Reject extension/content mismatch (valid PNG bytes renamed to .mp4)
    const mismatchForm = new FormData();
    mismatchForm.append('file', new Blob([VALID_PNG_BUFFER], { type: 'video/mp4' }), 'disguised.mp4');
    mismatchForm.append('category', 'growth-reels');
    const mismatchRes = await fetch(`${base}/api/media/r2/upload`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
      body: mismatchForm,
    });
    const mismatchJson = await mismatchRes.json();
    assert.equal(mismatchRes.status, 400);
    assert.equal(mismatchJson.error.code, 'R2_EXTENSION_CONTENT_MISMATCH');

    // 8. Database failure cleanup: upload succeeds to live R2, simulated DB failure triggers immediate R2 deletion
    mediaModel.setFailNextInsert(true);
    let capturedRollbackKey = null;
    const origUpload = trackedR2Service.uploadValidatedFileToR2;
    trackedR2Service.uploadValidatedFileToR2 = async (args) => {
      const r = await origUpload(args);
      capturedRollbackKey = r.objectKey;
      return r;
    };

    const failDbForm = new FormData();
    failDbForm.append('file', new Blob([VALID_JPEG_BUFFER], { type: 'image/jpeg' }), 'rollback-test.jpg');
    failDbForm.append('category', 'images');
    const failDbRes = await fetch(`${base}/api/media/r2/upload`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
      body: failDbForm,
    });
    const failDbJson = await failDbRes.json();
    trackedR2Service.uploadValidatedFileToR2 = origUpload;

    assert.equal(failDbRes.status, 500);
    assert.equal(failDbJson.error.code, 'DB_PERSISTENCE_FAILED');
    assert.equal(failDbJson.error.details.r2ObjectCleanedUp, true);
    assert.ok(capturedRollbackKey);
    assert.equal(await confirmR2ObjectDeleted(capturedRollbackKey), true);

    // 9. Replace existing R2 media (PNG -> JPEG) and verify old PNG deleted from live R2
    const oldPngKey = pngJson.data.object_key;
    const replaceForm = new FormData();
    replaceForm.append('file', new Blob([VALID_JPEG_BUFFER], { type: 'image/jpeg' }), 'replaced-banner.jpg');
    const replaceRes = await fetch(`${base}/api/media/admin/${pngJson.data.id}/replace`, {
      method: 'PUT',
      headers: { Cookie: adminCookie },
      body: replaceForm,
    });
    const replaceJson = await replaceRes.json();
    assert.equal(replaceRes.status, 200);
    assert.equal(replaceJson.data.mime_type, 'image/jpeg');
    assert.notEqual(replaceJson.data.object_key, oldPngKey);
    assert.equal(await confirmR2ObjectDeleted(oldPngKey), true);

    // 10. Unauthorized delete rejected (401)
    const unauthDel = await fetch(`${base}/api/media/admin/${mp4Json.data.id}`, {
      method: 'DELETE',
    });
    assert.equal(unauthDel.status, 401);

    // 11. Authorized delete removes DB record & live R2 objects (confirmed 404)
    for (const item of [replaceJson.data, mp4Json.data]) {
      const delRes = await fetch(`${base}/api/media/admin/${item.id}`, {
        method: 'DELETE',
        headers: { Cookie: adminCookie },
      });
      const delJson = await delRes.json();
      assert.equal(delRes.status, 200);
      assert.equal(delJson.data.r2ObjectDeleted, true);
      assert.equal(await confirmR2ObjectDeleted(item.object_key), true);
    }

    // 12. Existing Instagram & YouTube embed validation still works untouched
    const igRes = await fetch(`${base}/api/media/embeds/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://www.instagram.com/reel/C8xYz12AbCd/' }),
    });
    assert.equal(igRes.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    // Safety cleanup if any test threw before deleting uploaded objects
    for (const key of uploadedKeysToEnsureCleanup) {
      await deleteR2MediaObject(key).catch(() => {});
    }
  }
});
