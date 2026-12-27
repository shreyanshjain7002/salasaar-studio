import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { buildSafeR2ObjectKey, normalizeR2CategoryAndFolder } from '../src/services/r2Media.service.js';

async function withServer(run) {
  const server = createApp({
    requireStudioAdmin: (_req, _res, next) => next(Object.assign(new Error('no'), { status: 401 })),
  }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    await run(server.address().port);
  } finally {
    server.close();
  }
}

const login = (port, headers) =>
  fetch(`http://127.0.0.1:${port}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: '{}',
  });

test('the deployed site can sign in on its own domain even when FRONTEND_URL points elsewhere', async () => {
  await withServer(async (port) => {
    const proxied = { 'x-forwarded-host': 'studio.example', 'x-forwarded-proto': 'https' };

    const same = await login(port, { ...proxied, Origin: 'https://studio.example' });
    assert.equal(same.status, 400, 'reaches the credentials check');
    assert.equal((await same.json()).error.code, 'MISSING_CREDENTIALS');

    const cross = await login(port, { ...proxied, Origin: 'https://evil.example' });
    assert.equal(cross.status, 403);

    const crossReferer = await login(port, { ...proxied, Referer: 'https://evil.example/page' });
    assert.equal(crossReferer.status, 403);
  });
});

test('detailed health diagnostics need an admin session', async () => {
  await withServer(async (port) => {
    for (const path of ['database', 'r2']) {
      const res = await fetch(`http://127.0.0.1:${port}/api/health/${path}`);
      assert.equal(res.status, 401, path);
    }
  });
});

test('MP4 uploads get a valid storage key in every category', () => {
  for (const category of ['images', 'studio', 'growth-reels', 'process-stages', 'services']) {
    const target = normalizeR2CategoryAndFolder(category, 'video');
    if (!target) continue;
    assert.match(
      buildSafeR2ObjectKey({ folder: target.folder, originalFilename: 'a.mp4', mimeType: 'video/mp4' }),
      /\.mp4$/,
    );
  }
});
