import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const outFile = path.resolve('node_modules/.vite/test-embed-bundle.mjs');
const achOutFile = path.resolve('node_modules/.vite/test-achievements-bundle.mjs');
const playbackOutFile = path.resolve('node_modules/.vite/test-achievement-playback.mjs');
let EmbeddedMediaPlayer;
let MediaThumbnailSurface;
let AchievementsSection;
let resolveAchievementPlayback;
let parseSocialEmbedUrl;
let validateDirectUploadFile;

test.before(async () => {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  await build({
    entryPoints: ['src/components/EmbeddedMediaPlayer.tsx'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    outfile: outFile,
    external: ['react', 'react-dom', 'lucide-react'],
    alias: { '@': path.resolve('src') },
  });

  await build({
    entryPoints: ['src/containers/hub/AchievementsSection.tsx'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    outfile: achOutFile,
    external: ['react', 'react-dom', 'lucide-react', 'framer-motion'],
    alias: { '@': path.resolve('src') },
  });

  const utilOutFile = path.resolve('node_modules/.vite/test-embed-util.mjs');
  await build({
    entryPoints: ['src/utils/mediaEmbed.ts'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: utilOutFile,
  });

  await build({
    entryPoints: ['src/utils/achievementPlayback.ts'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: playbackOutFile,
    alias: { '@': path.resolve('src') },
  });

  ({ EmbeddedMediaPlayer, MediaThumbnailSurface } = await import(pathToFileURL(outFile).href));
  ({ AchievementsSection } = await import(pathToFileURL(achOutFile).href));
  ({ resolveAchievementPlayback } = await import(pathToFileURL(playbackOutFile).href));
  ({ parseSocialEmbedUrl, validateDirectUploadFile } = await import(
    pathToFileURL(utilOutFile).href
  ));
});

test.after(() => {
  fs.rmSync(outFile, { force: true });
  fs.rmSync(achOutFile, { force: true });
  fs.rmSync(playbackOutFile, { force: true });
  fs.rmSync(path.resolve('node_modules/.vite/test-embed-util.mjs'), { force: true });
});

test('renders official responsive 9:16 Instagram Reel embed without showing raw URL text', () => {
  const html = renderToStaticMarkup(
    React.createElement(EmbeddedMediaPlayer, {
      url: 'https://www.instagram.com/reel/C8xYz12AbCd/?igsh=test',
      title: 'Studio BTS Reel',
    }),
  );

  assert.match(html, /<iframe[^>]+src="https:\/\/www\.instagram\.com\/reel\/C8xYz12AbCd\/embed\/"/);
  assert.match(html, /aspect-\[9\/16\]/);
  assert.doesNotMatch(html, />https:\/\/www\.instagram\.com\//);
});

test('renders official responsive 16:9 YouTube embed and official YouTube card thumbnail', () => {
  const html = renderToStaticMarkup(
    React.createElement(EmbeddedMediaPlayer, {
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      title: 'Campaign Film',
    }),
  );

  assert.match(
    html,
    /<iframe[^>]+src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?rel=0&amp;modestbranding=1"/,
  );
  assert.match(html, /aspect-video/);

  const thumbHtml = renderToStaticMarkup(
    React.createElement(MediaThumbnailSurface, {
      videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      title: 'Campaign Film',
    }),
  );
  assert.match(thumbHtml, /https:\/\/i\.ytimg\.com\/vi\/dQw4w9WgXcQ\/hqdefault\.jpg/);
});

test('renders YouTube Shorts inside responsive 9:16 vertical container', () => {
  const html = renderToStaticMarkup(
    React.createElement(EmbeddedMediaPlayer, {
      url: 'https://youtube.com/shorts/aB12cD34eF5',
      title: 'Vertical Campaign Short',
    }),
  );

  assert.match(html, /https:\/\/www\.youtube-nocookie\.com\/embed\/aB12cD34eF5/);
  assert.match(html, /aspect-\[9\/16\]/);
});

test('blocks unsafe iframe HTML and invalid links with graceful Video Unavailable fallback', () => {
  const unsafeHtml = renderToStaticMarkup(
    React.createElement(EmbeddedMediaPlayer, {
      url: '<iframe src="https://evil.example/embed"></iframe>',
      title: 'Unsafe Embed',
    }),
  );
  assert.doesNotMatch(unsafeHtml, /<iframe/i);
  assert.match(unsafeHtml, /Video Unavailable/);

  const invalidIgHtml = renderToStaticMarkup(
    React.createElement(EmbeddedMediaPlayer, {
      url: 'https://www.instagram.com/salasar.studio/',
      title: 'Invalid IG Profile',
    }),
  );
  assert.doesNotMatch(invalidIgHtml, /<iframe/i);
  assert.match(invalidIgHtml, /Video Unavailable/);
});

test('preserves native HTML5 <video> for direct local and Cloudflare R2 MP4 uploads (including /api/media/:id/content)', () => {
  const directHtml = renderToStaticMarkup(
    React.createElement(EmbeddedMediaPlayer, {
      url: '/media/growth-reels/reel-01.mp4',
      title: 'Local MP4 Reel',
    }),
  );
  assert.match(directHtml, /<video/);
  assert.match(directHtml, /\/media\/growth-reels\/reel-01\.mp4/);
  assert.doesNotMatch(directHtml, /<iframe/i);

  const publicR2StreamHtml = renderToStaticMarkup(
    React.createElement(EmbeddedMediaPlayer, {
      url: 'http://localhost:5000/api/media/52451bc4-f884-4f98-a31f-122fe184820e/content',
      title: 'Public R2 MP4 Video',
    }),
  );
  assert.match(publicR2StreamHtml, /<video/);
  assert.match(publicR2StreamHtml, /\/api\/media\/52451bc4-f884-4f98-a31f-122fe184820e\/content/);
  assert.doesNotMatch(publicR2StreamHtml, /Video Unavailable/);
});

test('AchievementsSection renders published achievement with public R2 thumbnail, ranks top 3 by views, hides drafts, and shows empty state only when none published', () => {
  const html = renderToStaticMarkup(
    React.createElement(AchievementsSection, {
      achievements: [
        {
          id: 'be32514c-c053-478e-a91e-7de42ae1d5a5',
          client_id: null,
          campaign_name: 'Just a Editors Things',
          title: 'payment recieved , reel uploaded',
          thumbnail_url: 'http://localhost:5000/api/media/52451bc4-f884-4f98-a31f-122fe184820e/content',
          video_url: 'https://www.instagram.com/reel/DbqHubrtLRx/',
          platform: 'Instagram',
          total_views: 4000,
          reach: null,
          is_published: true,
        },
        {
          id: 'draft-video',
          client_id: null,
          campaign_name: null,
          title: 'Hidden Draft Achievement',
          thumbnail_url: null,
          video_url: 'https://www.instagram.com/reel/Draft12345/',
          platform: 'Instagram',
          total_views: 999999,
          reach: null,
          is_published: false,
        },
        {
          id: 'top-1',
          client_id: null,
          campaign_name: null,
          title: 'Top Ranked Campaign',
          thumbnail_url: null,
          video_url: 'https://www.instagram.com/reel/Top111111/',
          platform: 'Instagram',
          total_views: 25000,
          reach: null,
          is_published: true,
        },
      ],
      clients: [],
      loading: false,
      error: null,
      reducedMotion: true,
      onRefresh: () => {},
      onPlayVideo: () => {},
    }),
  );

  assert.match(html, /payment recieved , reel uploaded/);
  assert.match(html, /http:\/\/localhost:5000\/api\/media\/52451bc4-f884-4f98-a31f-122fe184820e\/content/);
  assert.doesNotMatch(html, /Hidden Draft Achievement/);
  assert.doesNotMatch(html, /Top-Three Showcase Ready for Live Data/);
  // Top Ranked Campaign (25,000 views) must appear before payment recieved , reel uploaded (4,000 views)
  assert.ok(html.indexOf('Top Ranked Campaign') < html.indexOf('payment recieved , reel uploaded'));

  const emptyHtml = renderToStaticMarkup(
    React.createElement(AchievementsSection, {
      achievements: [],
      clients: [],
      loading: false,
      error: null,
      reducedMotion: true,
      onRefresh: () => {},
      onPlayVideo: () => {},
    }),
  );
  assert.match(emptyHtml, /Top-Three Client Highlights Coming Soon/);
  assert.doesNotMatch(emptyHtml, /public\/media\/achievements|Studio Admin/);
});

test('keeps 10 MB image and 100 MB video upload size limits strictly on direct file uploads', () => {
  assert.equal(
    validateDirectUploadFile({ name: 'ok.jpg', type: 'image/jpeg', size: 10 * 1024 * 1024 }).valid,
    true,
  );
  assert.equal(
    validateDirectUploadFile({ name: 'big.jpg', type: 'image/jpeg', size: 10 * 1024 * 1024 + 1 })
      .valid,
    false,
  );
  assert.equal(
    validateDirectUploadFile({ name: 'ok.mp4', type: 'video/mp4', size: 100 * 1024 * 1024 }).valid,
    true,
  );
  assert.equal(
    validateDirectUploadFile({ name: 'big.mp4', type: 'video/mp4', size: 100 * 1024 * 1024 + 1 })
      .valid,
    false,
  );
  assert.equal(
    parseSocialEmbedUrl('https://www.instagram.com/reel/C8xYz12AbCd/').valid,
    true,
  );
});

test('AchievementsSection renders SALASAR 9:16 Native Reel Player for R2 MP4 with zero Instagram UI, falls back to Instagram embed, and handles unavailable media', () => {
  // 1. Playback source resolver strictly enforces R2 native -> Instagram fallback -> unavailable (never Instagram in <video>)
  const r2Playback = resolveAchievementPlayback({
    video_media_id: '11111111-1111-4111-8111-111111111111',
    video_source_type: 'r2_upload',
    native_video_url: 'http://localhost:5000/api/media/11111111-1111-4111-8111-111111111111/content',
    video_url: 'https://www.instagram.com/reel/PreservedMeta123/',
    source_video_url: 'https://www.instagram.com/reel/PreservedMeta123/',
    thumbnail_url: 'http://localhost:5000/api/media/52451bc4-f884-4f98-a31f-122fe184820e/content',
  });
  assert.equal(r2Playback.mode, 'native_r2');
  assert.equal(
    r2Playback.src,
    'http://localhost:5000/api/media/11111111-1111-4111-8111-111111111111/content',
  );
  assert.equal(r2Playback.preservedSourceUrl, 'https://www.instagram.com/reel/PreservedMeta123/');

  const igFallbackPlayback = resolveAchievementPlayback({
    video_media_id: null,
    video_source_type: 'instagram_embed',
    native_video_url: null,
    video_url: 'https://www.instagram.com/reel/DbqHubrtLRx/',
    thumbnail_url: null,
  });
  assert.equal(igFallbackPlayback.mode, 'social_embed');
  assert.equal(igFallbackPlayback.provider, 'instagram');

  // Guard: Instagram URL passed erroneously in native_video_url must NEVER be accepted as HTML5 <video>
  const guardedIg = resolveAchievementPlayback({
    video_media_id: null,
    native_video_url: 'https://www.instagram.com/reel/DbqHubrtLRx/',
    video_url: 'https://www.instagram.com/reel/DbqHubrtLRx/',
    thumbnail_url: null,
  });
  assert.equal(guardedIg.mode, 'social_embed');

  // Guard: admin-only media endpoint or empty/invalid URL yields unavailable state
  const adminBlocked = resolveAchievementPlayback({
    video_media_id: null,
    native_video_url: 'http://localhost:5000/api/media/admin/11111111-1111-4111-8111-111111111111/content',
    video_url: 'http://localhost:5000/api/media/admin/11111111-1111-4111-8111-111111111111/content',
    thumbnail_url: null,
  });
  assert.equal(adminBlocked.mode, 'unavailable');

  // 2. Render R2 native achievement in AchievementsSection -> verify 9:16 native <video>, custom controls, and zero Instagram branding/links
  const r2Html = renderToStaticMarkup(
    React.createElement(AchievementsSection, {
      achievements: [
        {
          id: 'r2-ach-1',
          client_id: null,
          campaign_name: 'Luxury Launch',
          title: 'R2 Native Royal Reel',
          thumbnail_url: 'http://localhost:5000/api/media/52451bc4-f884-4f98-a31f-122fe184820e/content',
          video_url: 'http://localhost:5000/api/media/11111111-1111-4111-8111-111111111111/content',
          video_media_id: '11111111-1111-4111-8111-111111111111',
          video_source_type: 'r2_upload',
          native_video_url: 'http://localhost:5000/api/media/11111111-1111-4111-8111-111111111111/content',
          source_video_url: 'https://www.instagram.com/reel/PreservedMeta123/',
          platform: 'Instagram',
          total_views: 85000,
          reach: 120000,
          is_published: true,
        },
      ],
      clients: [],
      loading: false,
      error: null,
      reducedMotion: true,
      onRefresh: () => {},
      onPlayVideo: () => {},
    }),
  );

  assert.match(r2Html, /data-player="salasar-native-reel"/);
  assert.match(r2Html, /<video\b/);
  assert.match(r2Html, /src="http:\/\/localhost:5000\/api\/media\/11111111-1111-4111-8111-111111111111\/content"/);
  assert.match(r2Html, /aspect-\[9\/16\]/);
  assert.match(r2Html, /object-cover/);
  assert.match(r2Html, /preload="metadata"/);
  assert.match(r2Html, /aria-label="Play R2 Native Royal Reel"/);
  assert.match(r2Html, /aria-label="Mute R2 Native Royal Reel"|aria-label="Unmute R2 Native Royal Reel"/);
  assert.match(r2Html, /aria-label="Replay R2 Native Royal Reel"/);
  assert.match(r2Html, /aria-label="Fullscreen R2 Native Royal Reel"/);
  assert.match(r2Html, /aria-label="Seek R2 Native Royal Reel"/);
  // Strict zero Instagram UI / links / iframe on native R2 videos
  assert.doesNotMatch(r2Html, /<iframe/i);
  assert.doesNotMatch(r2Html, /instagram\.com/i);
  assert.doesNotMatch(r2Html, /View Profile|Open on Instagram|Official Instagram/i);

  // 3. Render unavailable achievement -> shows Media Unavailable cleanly without <video> or <iframe>
  const unavailableHtml = renderToStaticMarkup(
    React.createElement(AchievementsSection, {
      achievements: [
        {
          id: 'broken-ach-1',
          client_id: null,
          campaign_name: null,
          title: 'Broken Achievement Media',
          thumbnail_url: null,
          video_url: null,
          video_media_id: null,
          native_video_url: null,
          platform: 'Instagram',
          total_views: 500,
          reach: null,
          is_published: true,
        },
      ],
      clients: [],
      loading: false,
      error: null,
      reducedMotion: true,
      onRefresh: () => {},
      onPlayVideo: () => {},
    }),
  );
  assert.match(unavailableHtml, /Media Unavailable/);
  assert.doesNotMatch(unavailableHtml, /<video\b|<iframe\b/i);
});
