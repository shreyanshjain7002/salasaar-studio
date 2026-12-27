import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/server.js';
import { createRequireStudioAdmin } from '../src/middleware/requireStudioAdmin.js';

const TEST_ADMIN = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'admin@salasarstudio.com',
  fullName: 'SALASAR Admin',
  role: 'super_admin',
};

const VALID_SESSION_COOKIE = 'salasar_admin_session=1234567890abcdef1234567890abcdef';

function startTestServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`,
      });
    });
  });
}

test('Direct Cloudflare R2 presign + complete + Vercel 302 redirect delivery works end-to-end', async () => {
  const insertedRecords = [];
  const deletedKeys = [];
  const adminMediaId = '22222222-2222-4222-8222-222222222222';

  const requireStudioAdmin = createRequireStudioAdmin({
    lookupSession: async () => TEST_ADMIN,
  });

  const mockR2Service = {
    validateR2UploadMetadata: () => ({ valid: true, data: {} }),
    createR2PresignedUpload: async ({ category, filename, mimeType, sizeBytes }) => ({
      valid: true,
      data: {
        uploadUrl: 'https://r2-presigned.example.com/achievements/test-reel.mp4?X-Amz-Signature=ok',
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        expiresInSeconds: 600,
        bucketName: 'salasar-studio-assets',
        objectKey: 'achievements/11111111-test-reel.mp4',
        category,
        folder: 'achievements',
        filename,
        mimeType,
        mediaKind: 'video',
        maxBytes: 100 * 1024 * 1024,
        sizeBytes,
      },
    }),
    verifyDirectR2UploadedObject: async ({ objectKey, originalFilename, category }) => ({
      valid: true,
      data: {
        bucketName: 'salasar-studio-assets',
        objectKey,
        publicUrl: null,
        originalFilename,
        mimeType: 'video/mp4',
        sizeBytes: 12_500_000,
        width: null,
        height: null,
        etag: '"etag-mp4-123"',
        checksumSha256: null,
        category,
        mediaKind: 'video',
      },
    }),
    createR2PresignedGetUrl: async (objectKey) =>
      `https://r2-signed-get.example.com/${objectKey}?X-Amz-Signature=getok`,
    deleteR2MediaObject: async (key) => {
      deletedKeys.push(key);
    },
  };

  const mockMediaModel = {
    insertR2MediaAsset: async (payload) => {
      const record = {
        id: adminMediaId,
        source_type: 'r2_upload',
        provider: 'cloudflare_r2',
        category: payload.category,
        title: payload.title,
        public_url: payload.publicUrl,
        bucket_name: payload.bucketName,
        object_key: payload.objectKey,
        original_filename: payload.originalFilename,
        mime_type: payload.mimeType,
        size_bytes: payload.sizeBytes,
        etag: payload.etag,
        visibility: payload.visibility,
        status: payload.status,
      };
      insertedRecords.push(record);
      return record;
    },
    getPublicR2ObjectForDelivery: async (id) =>
      insertedRecords.find((r) => r.id === id && r.visibility === 'public' && r.status === 'published') ||
      null,
    getMediaAssetById: async (id) => insertedRecords.find((r) => r.id === id) || null,
  };

  const prevDirect = process.env.R2_DIRECT_DELIVERY;
  process.env.R2_DIRECT_DELIVERY = 'true';

  const app = createApp({
    requireStudioAdmin,
    mediaModel: mockMediaModel,
    r2Service: mockR2Service,
  });
  const { server, baseUrl } = await startTestServer(app);

  try {
    // 1. Unauthenticated presign is rejected (401)
    const unauthRes = await fetch(`${baseUrl}/api/media/r2/presign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'achievements',
        filename: 'viral.mp4',
        mimeType: 'video/mp4',
        sizeBytes: 12_500_000,
      }),
    });
    assert.equal(unauthRes.status, 401);

    // 2. Authenticated presign returns short-lived Cloudflare R2 PUT URL
    const presignRes = await fetch(`${baseUrl}/api/media/r2/presign`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: VALID_SESSION_COOKIE,
      },
      body: JSON.stringify({
        category: 'achievements',
        filename: 'viral.mp4',
        mimeType: 'video/mp4',
        sizeBytes: 12_500_000,
      }),
    });
    assert.equal(presignRes.status, 200);
    const presignJson = await presignRes.json();
    assert.equal(presignJson.success, true);
    assert.equal(presignJson.data.objectKey, 'achievements/11111111-test-reel.mp4');
    assert.match(presignJson.data.uploadUrl, /^https:\/\/r2-presigned\.example\.com\//);

    // 3. Complete endpoint verifies object in R2 and stores Neon metadata
    const completeRes = await fetch(`${baseUrl}/api/media/r2/complete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: VALID_SESSION_COOKIE,
      },
      body: JSON.stringify({
        objectKey: presignJson.data.objectKey,
        originalFilename: 'viral.mp4',
        category: 'achievements',
        title: 'Viral Reel',
        visibility: 'public',
        status: 'published',
      }),
    });
    assert.equal(completeRes.status, 201);
    const completeJson = await completeRes.json();
    assert.equal(completeJson.data.id, adminMediaId);
    assert.equal(completeJson.data.size_bytes, 12_500_000);

    // 4. Public content endpoint redirects (302) directly to Cloudflare R2 signed GET URL
    const publicDeliveryRes = await fetch(`${baseUrl}/api/media/${adminMediaId}/content`, {
      redirect: 'manual',
    });
    assert.equal(publicDeliveryRes.status, 302);
    assert.equal(
      publicDeliveryRes.headers.get('location'),
      'https://r2-signed-get.example.com/achievements/11111111-test-reel.mp4?X-Amz-Signature=getok',
    );
    assert.equal(deletedKeys.length, 0);
  } finally {
    if (prevDirect === undefined) {
      delete process.env.R2_DIRECT_DELIVERY;
    } else {
      process.env.R2_DIRECT_DELIVERY = prevDirect;
    }
    await new Promise((resolve) => server.close(resolve));
  }
});
