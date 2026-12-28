import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(__dirname, '..', 'src');

function readSrc(relPath) {
  return fs.readFileSync(path.join(SRC, relPath), 'utf8');
}

test('Main Page Appearance admin settings still drive the home page', () => {
  const adminSrc = readSrc('pages/AdminDashboard.tsx');
  const appearanceSrc = readSrc('components/AdminAppearanceSection.tsx');
  const heroSrc = readSrc('site/Hero.tsx');

  // Admin Appearance section integrated into existing authenticated dashboard
  assert.match(adminSrc, /id: 'appearance', label: 'Main Page Appearance'/);
  assert.match(adminSrc, /<AdminAppearanceSection /);
  assert.match(appearanceSrc, /type="color"/);
  assert.match(appearanceSrc, /emitDataRefresh\(\)/);
  assert.match(appearanceSrc, /Remove & Restore Default/);

  // Both admin settings still reach the public home page
  assert.match(heroSrc, /appearance\.portfolioHeadingColor/);
  assert.match(heroSrc, /appearance\.background\?\.url/);


});

test('Official client display names, canonical slugs, and Container 07 contact email are standardized portfolio-wide', () => {
  const fallbackSrc = readSrc('lib/fallbackData.ts');
  const connectConfigSrc = readSrc('containers/connect/connectConfig.ts');

  // All 10 official client names & canonical slugs match Neon seed
  assert.match(fallbackSrc, /name:\s*'Kalyan Medicare',\s*slug:\s*'kalyan-medicare'/);
  assert.match(fallbackSrc, /name:\s*'Gupta Industries',\s*slug:\s*'gupta-industries'/);
  assert.match(fallbackSrc, /name:\s*'Diya Enterprises',\s*slug:\s*'diya-enterprises'/);
  assert.match(fallbackSrc, /name:\s*'Argha Designers',\s*slug:\s*'argha-designers'/);
  assert.match(fallbackSrc, /name:\s*'Shree Duggar',\s*slug:\s*'shree-duggar'/);
  assert.match(fallbackSrc, /name:\s*"Osiya by Bafna's",\s*slug:\s*'osiya-by-bafnas'/);
  assert.match(fallbackSrc, /name:\s*'Rajgharana',\s*slug:\s*'rajgharana'/);
  assert.match(fallbackSrc, /name:\s*'Salasar Wedding Decor',\s*slug:\s*'salasar-wedding-decor'/);
  assert.match(fallbackSrc, /name:\s*'Nakhrali Restaurant',\s*slug:\s*'nakhrali-restaurant'/);
  assert.match(fallbackSrc, /name:\s*'15 AD',\s*slug:\s*'15-ad'/);


  // Zero outdated display names in fallbackData
  for (const src of [fallbackSrc]) {
    assert.doesNotMatch(src, /'Gupta Industry'/);
    assert.doesNotMatch(src, /'Argha Designer'/);
    assert.doesNotMatch(src, /"Oriya & by Bafna's"/);
    assert.doesNotMatch(src, /'Raj Gharna'/);
    assert.doesNotMatch(src, /'Rajgarana'/);
    assert.doesNotMatch(src, /'Nakhrali Restaurent'/);
  }

  // Container 07 email standardized to salasar.studioo@gmail.com everywhere (no conflicting salasarstudioo@gmail.com)
  for (const src of [fallbackSrc, connectConfigSrc]) {
    assert.match(src, /salasar\.studioo@gmail\.com/);
    assert.doesNotMatch(src, /salasarstudioo@gmail\.com/);
  }
});

test('Client Project form keeps Client (Neon records) and Platform (Instagram, YouTube, etc.) strictly separate with all 8 fields', () => {
  const adminSrc = readSrc('pages/AdminDashboard.tsx');

  // Supported platforms dropdown retains Instagram, YouTube, and other supported platforms
  assert.match(adminSrc, /const SUPPORTED_PROJECT_PLATFORMS = \[/);
  assert.match(adminSrc, /'Instagram'/);
  assert.match(adminSrc, /'YouTube'/);
  assert.match(adminSrc, /function getPlatformSelectOptions\(/);

  // Client dropdown is dynamically populated from active Neon clients (by UUID c.id), never platform values
  assert.match(adminSrc, /aria-label="Client"[\s\S]*?activeClients\.map\(\(c\) => \(/);
  assert.match(adminSrc, /aria-label="Platform"[\s\S]*?getPlatformSelectOptions\(newProject\.platform\)/);

  // All 8 separated fields exist in the Client Project form
  assert.match(adminSrc, /label="Project Name"/);
  assert.match(adminSrc, /label="Published Date"/);
  assert.match(adminSrc, /label="Description"/);
  assert.match(adminSrc, /label="Project Video \(Platform URL or Cloudflare R2 upload\)"/);
  assert.match(adminSrc, /label="Project Thumbnail \(Image URL or Cloudflare R2 upload\)"/);
  assert.match(adminSrc, /aria-label="Publication Status"/);
});

test('Container 06 Achievements & Dashboard resolve public R2 media, enforce is_published, and prevent duplicate embeds', () => {
  const achSrc = readSrc('site/MostWatched.tsx');
  const dashSrc = readSrc('site/Hub.tsx');
  const dataSrc = readSrc('lib/data.ts');
  const embedSrc = readSrc('utils/mediaEmbed.ts');
  const adminSrc = readSrc('pages/AdminDashboard.tsx');
  const backendPortfolioModel = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'backend', 'src', 'models', 'portfolio.model.js'),
    'utf8',
  );

  // Backend public query includes is_published on achievement_videos
  assert.match(
    backendPortfolioModel,
    /SELECT[\s\S]*?is_published[\s\S]*?FROM public\.achievement_videos[\s\S]*?WHERE is_published = true/,
  );

  // Frontend public R2 delivery falls back to /api/media/:id/content and blocks /api/media/admin/
  assert.match(dataSrc, /\/api\/media\/\$\{encodeURIComponent\(asset\.id\)\}\/content/);
  assert.match(dataSrc, /\\\/api\\\/media\\\/admin\\\//);
  assert.match(dataSrc, /is_published: a\.is_published === true/);

  // Direct video classifier accepts public /api/media/:id/content
  assert.match(embedSrc, /\\\/api\\\/media\\\/\(\?:admin\\\/\)\?\[\^\/\]\+\\\/content/);

  // AdminDashboard stores portable public path for published R2 uploads and deduplicates embeds
  assert.match(adminSrc, /getPublicMediaContentPath\(res\.data\.id\)/);
  assert.match(adminSrc, /existingMatch/);

  // AchievementsSection filters published records, ranks top-3 descending, and removes stale public/media/achievements copy
  assert.match(achSrc, /\.filter\(\(a\) => a\.is_published === true\)/);
  assert.match(achSrc, /\.slice\(0, 3\)/);
  assert.doesNotMatch(achSrc, /public\/media\/achievements/);

  // DashboardSection connects to all three Neon analytics sources (studio_metrics, studio_metric_history, studio_platform_metrics)
  assert.match(dashSrc, /useStudioMetrics\(\)/);
  assert.match(dashSrc, /useStudioMetricHistory\(\)/);
  assert.match(dashSrc, /useStudioPlatformMetrics\(\)/);
  // Visitors never see database or admin wording
  assert.doesNotMatch(dashSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), /Neon|Studio Admin|Live DB/);
});

test('Application performance optimizations preserve lazy embeds, upload cancellation, single-query Neon snapshots, and gzip caching', () => {
  const adminSrc = readSrc('pages/AdminDashboard.tsx');
  const mediaApiSrc = readSrc('services/mediaApi.ts');
  const adminApiSrc = readSrc('services/adminApi.ts');
  const viteConfigSrc = fs.readFileSync(
    path.resolve(__dirname, '..', 'vite.config.ts'),
    'utf8',
  );
  const portfolioModelSrc = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'backend', 'src', 'models', 'portfolio.model.js'),
    'utf8',
  );
  const serverSrc = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'backend', 'src', 'server.js'),
    'utf8',
  );

  // AdminDashboard: lazy AdminAppearanceSection, memoized sub-editors, on-demand embed preview (never auto-mounts iframes), pagination & upload cancel
  assert.match(adminSrc, /const AdminAppearanceSection = lazy\(/);
  assert.match(adminSrc, /showEmbedPreview && \(/);
  assert.match(adminSrc, /Preview Embed/);
  assert.match(adminSrc, /handleCancelUpload/);
  assert.match(adminSrc, /const UploadField = memo\(/);
  assert.match(adminSrc, /const MediaAssetRow = memo\(/);
  assert.match(adminSrc, /ListPaginationBar/);
  assert.match(adminSrc, /if \(options\.notifyPublic\)/);

  // mediaApi: validation cache, in-flight deduplication, AbortSignal upload cancellation
  assert.match(mediaApiSrc, /embedValidationCache/);
  assert.match(mediaApiSrc, /embedValidationInFlight/);
  assert.match(mediaApiSrc, /xhr\.abort\(\)/);

  // adminApi: AbortController timeouts & fetchAdminDashboard deduplication
  assert.match(adminApiSrc, /DEFAULT_REQUEST_TIMEOUT_MS/);
  assert.match(adminApiSrc, /inFlightDashboardRequest/);

  // Vite config no longer excludes lucide-react from pre-bundling
  assert.doesNotMatch(viteConfigSrc, /exclude:\s*\['lucide-react'\]/);

  // Backend: consolidated single-query Neon snapshots & gzip response compression + temp cleanup
  assert.match(portfolioModelSrc, /PUBLIC_PORTFOLIO_SNAPSHOT_SQL/);
  assert.match(portfolioModelSrc, /ADMIN_DASHBOARD_SNAPSHOT_SQL/);
  assert.match(serverSrc, /gzipResponseCompression\(\)/);
  assert.match(serverSrc, /cleanupAbandonedTempUploads\(\)/);
});

test('Containers 01, 02, and 04 are completely static and decoupled from Neon, backend APIs, and Admin editing', () => {
  const staticFrontendFiles = ['site/Studio.tsx', 'site/Services.tsx', 'site/Process.tsx'];

  for (const rel of staticFrontendFiles) {
    const src = readSrc(rel);
    assert.doesNotMatch(
      src,
      /from '@\/lib\/data'|from '@\/services\/adminApi'|useStudioProfile|useServices|useServiceCategories|useProcessStages/,
      `${rel} must remain 100% static with zero Neon/API data dependencies`,
    );
  }

  // Exact 24 static services across 5 categories preserved
  const staticServicesSrc = readSrc('containers/services/staticServices.ts');
  const serviceMatches = staticServicesSrc.match(/\bid:\s*'srv-\d+'/g) ?? [];
  const categoryMatches = staticServicesSrc.match(/\bid:\s*'cat-\d+'/g) ?? [];
  assert.equal(categoryMatches.length, 5, 'Container 02 must define all 5 finalized service categories statically');
  assert.equal(serviceMatches.length, 24, 'Container 02 must define all 24 finalized services statically');

  // AdminDashboard and backend no longer manage static containers (studio_profile, services, service_categories, process_stages)
  const adminSrc = readSrc('pages/AdminDashboard.tsx');
  assert.doesNotMatch(adminSrc, /ServiceEditor|ProcessStageEditor|saveStudioProfileApi|createServiceApi|createProcessStageApi/);

  const backendPortfolioModel = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'backend', 'src', 'models', 'portfolio.model.js'),
    'utf8',
  );
  const backendAdminRoutes = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'backend', 'src', 'routes', 'admin.routes.js'),
    'utf8',
  );
  for (const dropped of ['studio_profile', 'service_categories', 'services', 'process_stages']) {
    assert.doesNotMatch(
      backendPortfolioModel,
      new RegExp(`public\\.${dropped}\\b`),
      `portfolio.model.js must not query dropped static table ${dropped}`,
    );
  }
  assert.doesNotMatch(backendAdminRoutes, /\/studio-profile|\/service-categories|\/services|\/process-stages/);
});

test('The public site ships no live 3D, and every film still the player asks for exists', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8'));
  for (const dep of ['three', '@react-three/fiber', '@react-three/drei']) {
    assert.equal(pkg.dependencies[dep], undefined, `${dep} would bring live 3D back`);
  }
  const film = path.resolve(__dirname, '..', 'public', 'film');
  const sources = [...readSrc('site/film.ts').matchAll(/dir: '\/film\/([\w-]+)', count: (\d+)/g)];
  assert.equal(sources.length, 10);
  for (const [, dir, count] of sources) {
    let total = 0;
    for (let i = 0; i < Number(count); i += 1) {
      const file = path.join(film, dir, `${String(i).padStart(3, '0')}.webp`);
      assert.ok(fs.existsSync(file), `missing ${file}`);
      total += fs.statSync(file).size;
    }
    assert.ok(total < 8_000_000, `${dir} film is ${total} bytes; keep it under 8 MB`);
  }
  const doors = ['02', '03', '04', '05', '06', '07'].map((n) => `doors-${n}`);
  const boxes = [0, 1, 2, 3, 4, 5].map((n) => `box-${n}`);
  const posters = ['service-1', 'service-2', 'service-3', 'service-4', 'service-5', 'crane', 'closing-wide', 'closing-tall', 'ship-wide-poster', 'ship-tall-poster', 'gallery-arch', 'gallery-wall', 'gallery-floor', 'land-wide', 'land-tall'];
  for (const clip of ['land-wide.mp4', 'land-tall.mp4']) {
    assert.ok(fs.statSync(path.join(film, clip)).size < 2_500_000, `${clip} plays on arrival; keep it light`);
  }
  for (const name of [...posters, ...doors, ...boxes]) {
    assert.ok(fs.existsSync(path.join(film, `${name}.webp`)), `missing ${name}.webp`);
  }
});

test('Scroll animation goes idle once it settles and the process copy is preserved', () => {
  assert.match(readSrc('site/scroll.ts'), /raf = current === goal[\s\S]*\? 0 : requestAnimationFrame\(tick\)/);
  // Time never runs backwards, or easing overshoots below the start of the film
  assert.match(readSrc('site/scroll.ts'), /Math\.max\(1, now - last\)/);
  assert.match(readSrc('site/film.ts'), /bitmap\.close\(\)/);
  const content = readSrc('containers/process/processContent.ts');
  for (const line of ['Every great journey starts with an idea.', 'Planning today. Building tomorrow.', 'Turning imagination into reality.', 'Excellence is in the details.', 'Launching ideas. Creating impact.']) {
    assert.ok(content.includes(line), line);
  }
  assert.match(readSrc('lib/data.ts'), /function getCachedLocalDatabase\(/);
});

test('The page keeps all seven containers in order, and each has a section to land on', () => {
  const ids = [...readSrc('site/sections.ts').matchAll(/id: '(\w+)', number: '(\d+)'/g)];
  assert.deepEqual(ids.map((m) => m[2]), ['01', '02', '03', '04', '05', '06', '07']);
  const site = ['Studio', 'Services', 'Work', 'Process', 'Clients', 'Hub', 'Contact'];
  ids.forEach(([, id], i) => assert.match(readSrc(`site/${site[i]}.tsx`), new RegExp(`id="${id}"`)));
  const order = site.map((name) => readSrc('site/Site.tsx').indexOf(`<${name} `));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.ok(order.every((at) => at > 0));
});

test('Every container in the opening yard has a click outline that follows the camera', () => {
  const src = readSrc('site/hotspots.ts');
  const yards = [...src.matchAll(/spots: (\[[\s\S]*?\n  \]),/g)].map((m) => JSON.parse(m[1].replace(/,(\s*\])/g, '$1')));
  assert.equal(yards.length, 2);
  for (const spots of yards) {
    assert.equal(spots.length, 7);
    for (const frames of spots) {
      assert.equal(frames.length, spots[0].length);
      for (const f of frames) assert.ok(f.length === frames[0].length && (f.length === 8 || f.length === 12));
    }
  }
});

test('The admin area stays private and keeps its client editor', () => {
  const adminSrc = readSrc('pages/AdminDashboard.tsx');
  for (const label of ['Local Client Logo Reference', 'Featured First Published Project Video', 'Manual Verified Social Media Statistics', 'Client Project Timeline']) {
    assert.ok(adminSrc.includes(label), label);
  }
  const appSrc = readSrc('App.tsx');
  assert.match(appSrc, /isAdminEntryLocation/);
  assert.match(appSrc, /isVerifiedAdmin/);
});
