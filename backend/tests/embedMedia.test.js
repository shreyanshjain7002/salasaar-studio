import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { parseAndValidateEmbedUrl } from '../src/utils/embedParser.js';
import {
  R2_MAX_IMAGE_BYTES,
  R2_MAX_VIDEO_BYTES,
  validateR2UploadMetadata,
} from '../src/services/r2Media.service.js';

test('Instagram Reel & Post URL validation generates official embed metadata', () => {
  const reel = parseAndValidateEmbedUrl(
    'https://www.instagram.com/reel/C8xYz12AbCd/?igsh=abc123',
  );
  assert.equal(reel.valid, true);
  assert.equal(reel.data.sourceType, 'instagram_embed');
  assert.equal(reel.data.provider, 'instagram');
  assert.equal(reel.data.externalMediaId, 'C8xYz12AbCd');
  assert.equal(reel.data.sourceUrl, 'https://www.instagram.com/reel/C8xYz12AbCd/');
  assert.equal(reel.data.embedUrl, 'https://www.instagram.com/reel/C8xYz12AbCd/embed/');
  assert.equal(reel.data.aspectRatio, '9:16');

  const profilePrefixedReel = parseAndValidateEmbedUrl(
    'https://www.instagram.com/salasar.studio/reels/D9aBc34EfGh/',
  );
  assert.equal(profilePrefixedReel.valid, true);
  assert.equal(profilePrefixedReel.data.externalMediaId, 'D9aBc34EfGh');
  assert.equal(
    profilePrefixedReel.data.embedUrl,
    'https://www.instagram.com/reel/D9aBc34EfGh/embed/',
  );

  const post = parseAndValidateEmbedUrl('https://instagram.com/p/XyZ1234567/');
  assert.equal(post.valid, true);
  assert.equal(post.data.aspectRatio, '4:5');
  assert.equal(post.data.embedUrl, 'https://www.instagram.com/p/XyZ1234567/embed/');
});

test('YouTube watch, youtu.be, Shorts, and embed URL validation generates official embed metadata', () => {
  const watch = parseAndValidateEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s');
  assert.equal(watch.valid, true);
  assert.equal(watch.data.sourceType, 'youtube_embed');
  assert.equal(watch.data.provider, 'youtube');
  assert.equal(watch.data.externalMediaId, 'dQw4w9WgXcQ');
  assert.equal(watch.data.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(watch.data.aspectRatio, '16:9');
  assert.equal(
    watch.data.embedMetadata.thumbnailUrl,
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
  );

  const shortUrl = parseAndValidateEmbedUrl('https://youtu.be/dQw4w9WgXcQ?si=sharetoken');
  assert.equal(shortUrl.valid, true);
  assert.equal(shortUrl.data.externalMediaId, 'dQw4w9WgXcQ');
  assert.equal(shortUrl.data.aspectRatio, '16:9');

  const shorts = parseAndValidateEmbedUrl('https://youtube.com/shorts/aB12cD34eF5');
  assert.equal(shorts.valid, true);
  assert.equal(shorts.data.aspectRatio, '9:16');
  assert.equal(shorts.data.embedUrl, 'https://www.youtube-nocookie.com/embed/aB12cD34eF5');
});

test('Rejects unsafe iframe HTML, javascript URIs, HTTP links, and unsupported domains', () => {
  const badInputs = [
    '<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>',
    'javascript:alert(1)',
    'http://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://vimeo.com/123456789',
    'https://evil.example.com/reel/C8xYz12AbCd/',
    'https://www.youtube.com/watch?v=shortid',
    'https://www.instagram.com/salasar.studio/',
    '',
  ];

  for (const input of badInputs) {
    const res = parseAndValidateEmbedUrl(input);
    assert.equal(res.valid, false, `Expected invalid for input: ${input}`);
  }
});

test('Direct R2 upload validation preserves 10 MB image and 100 MB video caps separately from embeds', () => {
  assert.equal(
    validateR2UploadMetadata({
      category: 'studio',
      mimeType: 'image/jpeg',
      sizeBytes: R2_MAX_IMAGE_BYTES,
      filename: 'logo.jpg',
    }).valid,
    true,
  );

  const oversizedImage = validateR2UploadMetadata({
    category: 'studio',
    mimeType: 'image/jpeg',
    sizeBytes: R2_MAX_IMAGE_BYTES + 1,
    filename: 'huge.jpg',
  });
  assert.equal(oversizedImage.valid, false);
  assert.equal(oversizedImage.code, 'R2_FILE_TOO_LARGE');

  assert.equal(
    validateR2UploadMetadata({
      category: 'growth-reels',
      mimeType: 'video/mp4',
      sizeBytes: R2_MAX_VIDEO_BYTES,
      filename: 'reel.mp4',
    }).valid,
    true,
  );

  const oversizedVideo = validateR2UploadMetadata({
    category: 'growth-reels',
    mimeType: 'video/mp4',
    sizeBytes: R2_MAX_VIDEO_BYTES + 1,
    filename: 'huge.mp4',
  });
  assert.equal(oversizedVideo.valid, false);
  assert.equal(oversizedVideo.code, 'R2_FILE_TOO_LARGE');
});

test('Express /api/media endpoints validate embeds, reject invalid inputs, and separate R2 checks', async () => {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    // 1. Valid Instagram Reel
    const igRes = await fetch(`${base}/api/media/embeds/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://www.instagram.com/reel/C8xYz12AbCd/' }),
    });
    const igJson = await igRes.json();
    assert.equal(igRes.status, 200);
    assert.equal(igJson.success, true);
    assert.equal(igJson.data.embedUrl, 'https://www.instagram.com/reel/C8xYz12AbCd/embed/');

    // 2. Valid YouTube URL
    const ytRes = await fetch(`${base}/api/media/embeds/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://youtu.be/dQw4w9WgXcQ' }),
    });
    const ytJson = await ytRes.json();
    assert.equal(ytRes.status, 200);
    assert.equal(ytJson.success, true);
    assert.equal(ytJson.data.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');

    // 3. Reject arbitrary iframe HTML
    const badRes = await fetch(`${base}/api/media/embeds/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: '<iframe src="https://evil.example/embed"></iframe>',
      }),
    });
    const badJson = await badRes.json();
    assert.equal(badRes.status, 400);
    assert.equal(badJson.success, false);
    assert.equal(badJson.error.code, 'UNSAFE_EMBED_INPUT');

    // 4. Separate R2 validation endpoint enforces 10 MB image cap
    const r2Res = await fetch(`${base}/api/media/r2/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'studio',
        mimeType: 'image/png',
        sizeBytes: R2_MAX_IMAGE_BYTES + 100,
        filename: 'oversized.png',
      }),
    });
    const r2Json = await r2Res.json();
    assert.equal(r2Res.status, 400);
    assert.equal(r2Json.error.code, 'R2_FILE_TOO_LARGE');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
