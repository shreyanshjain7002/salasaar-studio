import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { createApp } from '../src/server.js';
import { getPublicPortfolioSnapshot } from '../src/models/portfolio.model.js';
import { closeDatabasePool } from '../src/config/database.js';
import { getR2MediaObject } from '../src/services/r2Media.service.js';

function startTestServer(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

test('GET /api/media/:id/content supports HTTP 200 full delivery, HTTP 206 Range streaming, 416 invalid range, and keeps admin routes 401-protected', async () => {
  const pubVideoId = crypto.randomUUID();
  const privateMediaId = crypto.randomUUID();
  const payload = Buffer.from('0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ');

  const records = new Map([
    [
      pubVideoId,
      {
        id: pubVideoId,
        source_type: 'r2_upload',
        bucket_name: 'salasar-studio-assets',
        object_key: 'achievements/sample.mp4',
        mime_type: 'video/mp4',
        size_bytes: payload.length,
        etag: '"test-etag-mp4"',
        visibility: 'public',
        status: 'published',
      },
    ],
    [
      privateMediaId,
      {
        id: privateMediaId,
        source_type: 'r2_upload',
        bucket_name: 'salasar-studio-assets',
        object_key: 'achievements/private.mp4',
        mime_type: 'video/mp4',
        size_bytes: payload.length,
        etag: '"priv-etag"',
        visibility: 'private',
        status: 'draft',
      },
    ],
  ]);

  const mediaModel = {
    async getPublicR2ObjectForDelivery(id) {
      const rec = records.get(id);
      if (!rec || rec.visibility !== 'public' || rec.status !== 'published') return null;
      return rec;
    },
    async getMediaAssetById(id, { publicOnly = false } = {}) {
      const rec = records.get(id);
      if (!rec) return null;
      if (publicOnly && (rec.visibility !== 'public' || rec.status !== 'published')) return null;
      return rec;
    },
  };

  const r2Service = {
    async getR2MediaObject(_objectKey, { range } = {}) {
      if (range) {
        const m = /^bytes=(\d+)-(\d+)$/.exec(range);
        const start = Number(m[1]);
        const end = Number(m[2]);
        const slice = payload.subarray(start, end + 1);
        return {
          ContentType: 'video/mp4',
          ContentLength: slice.length,
          ContentRange: `bytes ${start}-${end}/${payload.length}`,
          ETag: '"test-etag-mp4"',
          Body: Readable.from([slice]),
        };
      }
      return {
        ContentType: 'video/mp4',
        ContentLength: payload.length,
        ETag: '"test-etag-mp4"',
        Body: Readable.from([payload]),
      };
    },
  };

  const app = createApp({ mediaModel, r2Service });
  const { server, baseUrl } = await startTestServer(app);

  try {
    // 1. Full 200 delivery advertises Accept-Ranges
    const fullRes = await fetch(`${baseUrl}/api/media/${pubVideoId}/content`);
    assert.equal(fullRes.status, 200);
    assert.equal(fullRes.headers.get('accept-ranges'), 'bytes');
    assert.equal(fullRes.headers.get('content-type'), 'video/mp4');
    assert.equal(Buffer.from(await fullRes.arrayBuffer()).toString(), payload.toString());

    // 2. Partial byte Range request returns 206 Partial Content with exact slice & Content-Range
    const rangeRes = await fetch(`${baseUrl}/api/media/${pubVideoId}/content`, {
      headers: { Range: 'bytes=10-19' },
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers.get('accept-ranges'), 'bytes');
    assert.equal(rangeRes.headers.get('content-range'), `bytes 10-19/${payload.length}`);
    assert.equal(rangeRes.headers.get('content-length'), '10');
    assert.equal(Buffer.from(await rangeRes.arrayBuffer()).toString(), payload.subarray(10, 20).toString());

    // 3. Out-of-bounds range returns 416
    const badRangeRes = await fetch(`${baseUrl}/api/media/${pubVideoId}/content`, {
      headers: { Range: 'bytes=9999-10000' },
    });
    assert.equal(badRangeRes.status, 416);

    // 4. Private/draft asset is strictly blocked (404) on public delivery route
    const privRes = await fetch(`${baseUrl}/api/media/${privateMediaId}/content`);
    assert.equal(privRes.status, 404);

    // 5. Admin-only media route remains 401-protected without admin session
    const adminUnauthRes = await fetch(`${baseUrl}/api/media/admin/${pubVideoId}/content`);
    assert.equal(adminUnauthRes.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('POST /api/media/embeds reuses existing embed record instead of inserting duplicates on repeated saves', async () => {
  const embeds = [];
  let insertCalls = 0;

  const mediaModel = {
    async findExistingEmbedMediaAsset({ sourceType, category, externalMediaId }) {
      return (
        embeds.find(
          (e) =>
            e.source_type === sourceType &&
            e.category === category &&
            e.external_media_id === externalMediaId,
        ) ?? null
      );
    },
    async insertEmbedMediaAsset(input) {
      insertCalls += 1;
      const row = {
        id: crypto.randomUUID(),
        source_type: input.sourceType,
        provider: input.provider,
        category: input.category,
        title: input.title,
        source_url: input.sourceUrl,
        embed_url: input.embedUrl,
        external_media_id: input.externalMediaId,
        aspect_ratio: input.aspectRatio,
        embed_metadata: input.embedMetadata,
        visibility: input.visibility,
        status: input.status,
      };
      embeds.push(row);
      return row;
    },
    async updateMediaAssetById(id, updates) {
      const idx = embeds.findIndex((e) => e.id === id);
      if (idx < 0) return null;
      embeds[idx] = {
        ...embeds[idx],
        title: updates.title ?? embeds[idx].title,
        visibility: updates.visibility ?? embeds[idx].visibility,
        status: updates.status ?? embeds[idx].status,
      };
      return embeds[idx];
    },
  };

  const allowAdmin = (req, _res, next) => {
    req.admin = { id: 'admin-test-id', email: 'admin@example.com', role: 'super_admin' };
    next();
  };

  const app = createApp({ mediaModel, requireStudioAdmin: allowAdmin });
  const { server, baseUrl } = await startTestServer(app);

  try {
    const body = JSON.stringify({
      url: 'https://www.instagram.com/reel/DbqHubrtLRx/',
      category: 'achievements',
      title: 'payment recieved , reel uploaded',
      visibility: 'public',
      status: 'published',
    });

    const firstRes = await fetch(`${baseUrl}/api/media/embeds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body,
    });
    assert.equal(firstRes.status, 201);
    const firstJson = await firstRes.json();
    assert.equal(firstJson.success, true);
    assert.equal(firstJson.meta?.reusedExisting, false);

    // Repeat save of the exact same Instagram Reel URL must reuse existing ID without inserting
    const secondRes = await fetch(`${baseUrl}/api/media/embeds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body,
    });
    assert.equal(secondRes.status, 201);
    const secondJson = await secondRes.json();
    assert.equal(secondJson.success, true);
    assert.equal(secondJson.meta?.reusedExisting, true);
    assert.equal(secondJson.data.id, firstJson.data.id);
    assert.equal(insertCalls, 1);
    assert.equal(embeds.length, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Live Neon & R2 verification: public snapshot returns is_published=true for existing achievement and R2 Range GET works', async () => {
  try {
    const snapshot = await getPublicPortfolioSnapshot();
    const target = snapshot.achievements.find(
      (a) => a.id === 'be32514c-c053-478e-a91e-7de42ae1d5a5',
    );
    assert.ok(target, 'Existing published achievement must be present in public snapshot');
    assert.equal(target.is_published, true, 'is_published must be explicitly returned as true');
    assert.equal(target.title, 'payment recieved , reel uploaded');
    assert.equal(Number(target.total_views), 4000);
    assert.equal(target.platform, 'Instagram');
    assert.equal(target.video_url, 'https://www.instagram.com/reel/DbqHubrtLRx/');
    assert.equal(target.thumbnail_media_id, '52451bc4-f884-4f98-a31f-122fe184820e');
    assert.equal(target.thumbnail_url, '/api/media/52451bc4-f884-4f98-a31f-122fe184820e/content');
    assert.equal(
      snapshot.achievements.every((a) => a.is_published === true),
      true,
      'Public snapshot must never expose unpublished achievements',
    );

    // Verify existing R2 thumbnail supports Range GET cleanly
    const r2Part = await getR2MediaObject(
      'images/thumbnails/ac6d90f9-583b-4ffc-9fb4-984bc06fc6e8-b90098f6-c52f-4e2c-bc11-498a09132067.png',
      { range: 'bytes=0-15' },
    );
    assert.equal(r2Part.ContentLength, 16);
    assert.match(String(r2Part.ContentRange || ''), /^bytes 0-15\/2262749$/);
    if (r2Part.Body && typeof r2Part.Body.destroy === 'function') {
      r2Part.Body.destroy();
    }
  } finally {
    await closeDatabasePool();
  }
});
