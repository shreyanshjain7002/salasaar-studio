import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createApp } from '../src/server.js';
import { createRequireStudioAdmin } from '../src/middleware/requireStudioAdmin.js';

const MP4_BYTES = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from('ftypisom', 'ascii'),
  Buffer.from([0x00, 0x00, 0x02, 0x00]),
  Buffer.from('isommp41', 'ascii'),
  Buffer.from('SALASAR_NATIVE_REEL_RANGE_STREAM_VERIFICATION_PAYLOAD_0123456789', 'ascii'),
]).subarray(0, 64);

const PUBLIC_VIDEO_ID = '11111111-1111-4111-8111-111111111111';
const DRAFT_VIDEO_ID = '22222222-2222-4222-8222-222222222222';

function createRangeAwareMockR2Service(receivedRanges) {
  return {
    async getR2MediaObject(_objectKey, { range = null } = {}) {
      receivedRanges.push(range);
      if (range) {
        const m = /^bytes=(\d+)-(\d+)$/.exec(range);
        assert.ok(m, `Expected normalized byte range, got ${range}`);
        const start = Number.parseInt(m[1], 10);
        const end = Number.parseInt(m[2], 10);
        const slice = MP4_BYTES.subarray(start, end + 1);
        return {
          ContentType: 'video/mp4',
          ContentLength: slice.length,
          ContentRange: `bytes ${start}-${end}/${MP4_BYTES.length}`,
          ETag: '"mock-mp4-etag"',
          Body: Readable.from([slice]),
        };
      }
      return {
        ContentType: 'video/mp4',
        ContentLength: MP4_BYTES.length,
        ETag: '"mock-mp4-etag"',
        Body: Readable.from([MP4_BYTES]),
      };
    },
  };
}

function createMockMediaModel() {
  const publicRecord = {
    id: PUBLIC_VIDEO_ID,
    source_type: 'r2_upload',
    object_key: 'achievements/sample-reel.mp4',
    mime_type: 'video/mp4',
    size_bytes: MP4_BYTES.length,
    etag: '"mock-mp4-etag"',
    visibility: 'public',
    status: 'published',
  };
  const draftRecord = {
    id: DRAFT_VIDEO_ID,
    source_type: 'r2_upload',
    object_key: 'achievements/draft-reel.mp4',
    mime_type: 'video/mp4',
    size_bytes: MP4_BYTES.length,
    etag: '"mock-draft-etag"',
    visibility: 'private',
    status: 'draft',
  };

  return {
    async getPublicR2ObjectForDelivery(id) {
      return id === PUBLIC_VIDEO_ID ? publicRecord : null;
    },
    async getMediaAssetById(id, { publicOnly = false } = {}) {
      if (id === PUBLIC_VIDEO_ID) return publicRecord;
      if (id === DRAFT_VIDEO_ID && !publicOnly) return draftRecord;
      return null;
    },
  };
}

test('R2 video delivery streams HTTP Range 206 slices for seeking, enforces MIME/416, and keeps admin routes protected', async () => {
  const receivedRanges = [];
  const requireStudioAdmin = createRequireStudioAdmin({
    async lookupSession(tokenHash) {
      if (tokenHash) {
        return {
          id: 'admin-1',
          email: 'admin@salasar.test',
          fullName: 'Studio Admin',
          role: 'super_admin',
          sessionId: 'sess-1',
          expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        };
      }
      return null;
    },
  });

  const app = createApp({
    mediaModel: createMockMediaModel(),
    r2Service: createRangeAwareMockR2Service(receivedRanges),
    requireStudioAdmin,
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Public full MP4 delivery -> 200 OK with Accept-Ranges & video/mp4
    const fullRes = await fetch(`${baseUrl}/api/media/${PUBLIC_VIDEO_ID}/content`);
    assert.equal(fullRes.status, 200);
    assert.equal(fullRes.headers.get('content-type'), 'video/mp4');
    assert.equal(fullRes.headers.get('accept-ranges'), 'bytes');
    assert.equal(fullRes.headers.get('content-length'), String(MP4_BYTES.length));
    const fullBuf = Buffer.from(await fullRes.arrayBuffer());
    assert.deepEqual(fullBuf, MP4_BYTES);

    // 2. Public HTTP Range initial metadata chunk (0-15) -> 206 Partial Content
    const range1Res = await fetch(`${baseUrl}/api/media/${PUBLIC_VIDEO_ID}/content`, {
      headers: { Range: 'bytes=0-15' },
    });
    assert.equal(range1Res.status, 206);
    assert.equal(range1Res.headers.get('content-type'), 'video/mp4');
    assert.equal(range1Res.headers.get('accept-ranges'), 'bytes');
    assert.equal(range1Res.headers.get('content-range'), `bytes 0-15/${MP4_BYTES.length}`);
    assert.equal(range1Res.headers.get('content-length'), '16');
    const slice1 = Buffer.from(await range1Res.arrayBuffer());
    assert.deepEqual(slice1, MP4_BYTES.subarray(0, 16));

    // 3. Public HTTP Range seek to middle (16-31) -> 206 Partial Content
    const range2Res = await fetch(`${baseUrl}/api/media/${PUBLIC_VIDEO_ID}/content`, {
      headers: { Range: 'bytes=16-31' },
    });
    assert.equal(range2Res.status, 206);
    assert.equal(range2Res.headers.get('content-range'), `bytes 16-31/${MP4_BYTES.length}`);
    const slice2 = Buffer.from(await range2Res.arrayBuffer());
    assert.deepEqual(slice2, MP4_BYTES.subarray(16, 32));
    assert.ok(receivedRanges.includes('bytes=0-15'));
    assert.ok(receivedRanges.includes('bytes=16-31'));

    // 4. Out-of-bounds Range -> 416 Range Not Satisfiable
    const badRangeRes = await fetch(`${baseUrl}/api/media/${PUBLIC_VIDEO_ID}/content`, {
      headers: { Range: 'bytes=999-1200' },
    });
    assert.equal(badRangeRes.status, 416);
    assert.equal(badRangeRes.headers.get('content-range'), `bytes */${MP4_BYTES.length}`);

    // 5. Private/draft MP4 must NOT be served via public endpoint -> 404
    const draftPublicRes = await fetch(`${baseUrl}/api/media/${DRAFT_VIDEO_ID}/content`);
    assert.equal(draftPublicRes.status, 404);

    // 6. Admin endpoint remains auth-protected without session cookie -> 401
    const unauthAdminRes = await fetch(`${baseUrl}/api/media/admin/${DRAFT_VIDEO_ID}/content`);
    assert.equal(unauthAdminRes.status, 401);

    // 7. Authenticated admin preview supports HTTP Range 206 seeking for draft MP4
    const authAdminRangeRes = await fetch(`${baseUrl}/api/media/admin/${DRAFT_VIDEO_ID}/content`, {
      headers: {
        Cookie: 'salasar_admin_session=valid-test-session-token-123456',
        Range: 'bytes=0-15',
      },
    });
    assert.equal(authAdminRangeRes.status, 206);
    assert.equal(authAdminRangeRes.headers.get('content-type'), 'video/mp4');
    assert.equal(authAdminRangeRes.headers.get('accept-ranges'), 'bytes');
    assert.equal(authAdminRangeRes.headers.get('content-range'), `bytes 0-15/${MP4_BYTES.length}`);
    assert.deepEqual(Buffer.from(await authAdminRangeRes.arrayBuffer()), MP4_BYTES.subarray(0, 16));
  } finally {
    await new Promise((r) => server.close(r));
  }
});
