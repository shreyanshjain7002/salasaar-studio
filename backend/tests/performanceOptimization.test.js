import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import zlib from 'node:zlib';
import { createApp } from '../src/server.js';
import {
  getCachedPublicPortfolio,
  invalidatePublicPortfolioCache,
  setCachedPublicPortfolio,
} from '../src/utils/responseCache.js';

function startTestServer(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        port: addr.port,
      });
    });
  });
}

function rawHttpGet({ port, path, headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path, method: 'GET', headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks),
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

test('responseCache stores pre-compressed gzip payload, generates weak ETag, and clears on invalidate', () => {
  invalidatePublicPortfolioCache();
  assert.equal(getCachedPublicPortfolio(), null);

  const sample = { clients: Array.from({ length: 20 }, (_, i) => ({ id: i, name: `Client ${i}` })) };
  const entry = setCachedPublicPortfolio(sample, 10_000);
  assert.match(entry.etag, /^W\/"[0-9a-f]{16}"$/);
  assert.ok(entry.gzipBuffer.length < entry.jsonBuffer.length);
  assert.deepEqual(JSON.parse(zlib.gunzipSync(entry.gzipBuffer).toString('utf8')), {
    success: true,
    data: sample,
  });
  assert.equal(getCachedPublicPortfolio()?.etag, entry.etag);

  invalidatePublicPortfolioCache();
  assert.equal(getCachedPublicPortfolio(), null);
});

test('gzipResponseCompression compresses JSON responses >= 1 KB when Accept-Encoding: gzip is sent', async () => {
  const bigClients = Array.from({ length: 40 }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    name: `SALASAR Client Showcase Item ${i}`,
    slug: `client-${i}`,
  }));

  const portfolioModel = {
    async getPublicPortfolioSnapshot() {
      return {
        studioProfile: null,
        contactDetails: null,
        siteSettings: [],
        serviceCategories: [],
        services: [],
        processStages: [],
        clients: bigClients,
        clientProjects: [],
        publicHighlights: [],
        reels: [],
        metrics: [],
        achievements: [],
        socialLinks: [],
        mediaAssets: [],
        mainPageAppearance: null,
      };
    },
  };

  const app = createApp({ portfolioModel });
  const { server, port } = await startTestServer(app);

  try {
    const gzipRes = await rawHttpGet({
      port,
      path: '/api/portfolio/public',
      headers: { 'Accept-Encoding': 'gzip' },
    });
    assert.equal(gzipRes.status, 200);
    assert.equal(gzipRes.headers['content-encoding'], 'gzip');
    const decoded = JSON.parse(zlib.gunzipSync(gzipRes.body).toString('utf8'));
    assert.equal(decoded.success, true);
    assert.equal(decoded.data.clients.length, 40);

    const plainRes = await rawHttpGet({
      port,
      path: '/api/portfolio/public',
      headers: { 'Accept-Encoding': 'identity' },
    });
    assert.equal(plainRes.status, 200);
    assert.equal(plainRes.headers['content-encoding'], undefined);
    assert.ok(gzipRes.body.length < plainRes.body.length);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
