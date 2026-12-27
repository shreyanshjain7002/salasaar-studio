import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { createApp } from '../src/server.js';
import { closeDatabasePool, inspectNeonRuntimeReadiness } from '../src/config/database.js';
import { headR2MediaObject, deleteR2MediaObject } from '../src/services/r2Media.service.js';
import { bootstrapInitialSuperAdmin } from '../../scripts/bootstrap-admin.js';

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
  0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
  0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

const VALID_MP4_BYTES = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from('ftypisom', 'ascii'),
  Buffer.from([0x00, 0x00, 0x02, 0x00]),
  Buffer.from('isommp41', 'ascii'),
  Buffer.alloc(32, 0),
]);

function extractCookiePair(setCookieHeader) {
  if (!setCookieHeader) return null;
  const first = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  return first.split(';')[0];
}

async function assertR2ObjectMissing(objectKey) {
  let statusCode = null;
  try {
    await headR2MediaObject(objectKey);
    assert.fail(`Expected R2 object "${objectKey}" to be deleted (404), but it still exists.`);
  } catch (err) {
    statusCode = err?.$metadata?.httpStatusCode ?? null;
  }
  assert.equal(statusCode, 404, `Expected 404 for deleted R2 object ${objectKey}`);
}

test('LIVE END-TO-END: Express ↔ Neon (salasar_app) ↔ Cloudflare R2 (salasar-studio-assets) with full cleanup', async () => {
  const migrationUrl = process.env.DATABASE_MIGRATION_URL?.trim();
  assert.ok(migrationUrl, 'DATABASE_MIGRATION_URL must be configured in backend/.env');

  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const ownerClient = new pg.Client({
    connectionString: migrationUrl,
    ssl: { rejectUnauthorized: true },
  });
  await ownerClient.connect();

  const testEmail = '__live_integration_admin@salasarstudio.test';
  const testPassword = 'LiveIntegration!StrongPass2026';
  const createdR2Keys = new Set();
  const cleanupIds = {
    adminId: null,
    clientId: null,
    categoryId: null,
    stageId: null,
    reelId: null,
    metricIds: [],
    achievementIds: [],
    socialId: null,
    mediaIds: [],
  };

  try {
    // 1. Live combined health endpoint (backend + live Neon as salasar_app + live R2)
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'ok');
    assert.equal(healthJson.checks.database.status, 'ok');
    assert.equal(healthJson.checks.database.usingExpectedRuntimeRole, true);
    assert.equal(healthJson.checks.storage.status, 'ok');

    // 2. Live Neon schema & least-privilege runtime role verification
    const readiness = await inspectNeonRuntimeReadiness();
    assert.equal(readiness.pingOk, true);
    assert.equal(readiness.databaseName, 'neondb');
    assert.equal(readiness.connectedRole, 'salasar_app');
    assert.equal(readiness.usingExpectedRuntimeRole, true);
    assert.equal(readiness.existingTableCount, 18);
    assert.equal(readiness.missingTables.length, 0);

    // 3. Provision ephemeral test admin via owner-only bootstrap logic
    const createdAdmin = await bootstrapInitialSuperAdmin({
      client: ownerClient,
      email: testEmail,
      fullName: 'Live Integration Admin',
      password: testPassword,
      confirmPassword: testPassword,
    });
    cleanupIds.adminId = createdAdmin.id;

    // 4. Live Auth against Neon `admin_users` & `admin_sessions` using `salasar_app`
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: 'WrongPassword1234' }),
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });
    assert.equal(goodLogin.status, 200);
    const cookie = extractCookiePair(goodLogin.headers.get('set-cookie'));
    assert.ok(cookie);

    // Session restore via GET /api/auth/me
    const meRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
    assert.equal(meRes.status, 200);
    assert.equal((await meRes.json()).data.admin.email, testEmail);

    // Cross-site CORS (Origin) and CSRF (Referer) rejection checks -> both strictly 403
    const corsBlocked = await fetch(`${baseUrl}/api/admin/metrics`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        Origin: 'https://untrusted-cross-site.example',
      },
      body: JSON.stringify({ label: 'Blocked', value: '0' }),
    });
    assert.equal(corsBlocked.status, 403);
    assert.equal((await corsBlocked.json()).error.code, 'CORS_ORIGIN_DENIED');

    const csrfBlocked = await fetch(`${baseUrl}/api/admin/metrics`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        Referer: 'https://untrusted-cross-site.example/form',
      },
      body: JSON.stringify({ label: 'Blocked', value: '0' }),
    });
    assert.equal(csrfBlocked.status, 403);
    assert.equal((await csrfBlocked.json()).error.code, 'CSRF_ORIGIN_DENIED');

    // Unauthorized request without cookie rejected
    assert.equal((await fetch(`${baseUrl}/api/admin/dashboard`)).status, 401);

    const authHeaders = { 'Content-Type': 'application/json', Cookie: cookie };

    // 5. Real Live Cloudflare R2 Upload (Image + MP4) persisted in Live Neon `public.media_assets`
    const pngForm = new FormData();
    pngForm.append('file', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'live-thumb.png');
    pngForm.append('category', 'thumbnails');
    pngForm.append('title', 'Live Integration Thumbnail');
    pngForm.append('visibility', 'public');
    pngForm.append('status', 'published');

    const pngUploadRes = await fetch(`${baseUrl}/api/media/r2/upload`, {
      method: 'POST',
      headers: { Cookie: cookie },
      body: pngForm,
    });
    assert.equal(pngUploadRes.status, 201);
    const thumbAsset = (await pngUploadRes.json()).data;
    createdR2Keys.add(thumbAsset.object_key);
    cleanupIds.mediaIds.push(thumbAsset.id);

    const headThumb = await headR2MediaObject(thumbAsset.object_key);
    assert.equal(headThumb.httpStatusCode, 200);

    // Real MP4 upload -> retrieve bytes -> replace -> verify old object deleted (404)
    const mp4Form = new FormData();
    mp4Form.append('file', new Blob([VALID_MP4_BYTES], { type: 'video/mp4' }), 'live-reel.mp4');
    mp4Form.append('category', 'growth-reels');
    mp4Form.append('title', 'Live MP4 Reel');
    mp4Form.append('visibility', 'public');
    mp4Form.append('status', 'published');

    const mp4UploadRes = await fetch(`${baseUrl}/api/media/r2/upload`, {
      method: 'POST',
      headers: { Cookie: cookie },
      body: mp4Form,
    });
    assert.equal(mp4UploadRes.status, 201);
    const mp4Asset = (await mp4UploadRes.json()).data;
    const oldMp4Key = mp4Asset.object_key;
    createdR2Keys.add(oldMp4Key);
    cleanupIds.mediaIds.push(mp4Asset.id);

    const contentRes = await fetch(`${baseUrl}/api/media/admin/${mp4Asset.id}/content`, {
      headers: { Cookie: cookie },
    });
    assert.equal(contentRes.status, 200);
    assert.equal(Buffer.from(await contentRes.arrayBuffer()).length, VALID_MP4_BYTES.length);

    // Replace MP4 in R2 + Neon and verify old object removed
    const replaceForm = new FormData();
    replaceForm.append('file', new Blob([VALID_MP4_BYTES], { type: 'video/mp4' }), 'live-reel-v2.mp4');
    const replaceRes = await fetch(`${baseUrl}/api/media/admin/${mp4Asset.id}/replace`, {
      method: 'PUT',
      headers: { Cookie: cookie },
      body: replaceForm,
    });
    assert.equal(replaceRes.status, 200);
    const replacedJson = await replaceRes.json();
    const newMp4Key = replacedJson.data.object_key;
    assert.notEqual(newMp4Key, oldMp4Key);
    createdR2Keys.add(newMp4Key);
    await assertR2ObjectMissing(oldMp4Key);
    createdR2Keys.delete(oldMp4Key);

    // Live YouTube & Instagram embed persistence against real Neon CHECK constraints
    const ytEmbedRes = await fetch(`${baseUrl}/api/media/embeds`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        url: 'https://youtu.be/dQw4w9WgXcQ?si=livecheck',
        category: 'growth-reels',
        title: 'Live YouTube Embed',
        visibility: 'public',
        status: 'published',
      }),
    });
    assert.equal(ytEmbedRes.status, 201);
    const ytEmbed = (await ytEmbedRes.json()).data;
    cleanupIds.mediaIds.push(ytEmbed.id);
    assert.equal(ytEmbed.source_url, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    assert.equal(ytEmbed.embed_url, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');

    // 6. Live Neon CRUD across all 12 domain areas + public/private isolation
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/studio-profile`, {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify({
            studioName: 'SALASAR STUDIO LIVE CHECK',
            founderName: 'Hardik Sharda',
            tagline: 'Verified Live Tagline',
          }),
        })
      ).status,
      200,
    );

    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/contact-details`, {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify({
            contactName: 'Hardik Sharda',
            phone: '+91-90000-00001',
            email: 'live-check@salasarstudio.test',
            whatsappUrl: 'https://wa.me/919000000001',
          }),
        })
      ).status,
      200,
    );

    const catRes = await fetch(`${baseUrl}/api/admin/service-categories`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ name: '__Live Test Category', displayOrder: 1 }),
    });
    assert.equal(catRes.status, 201);
    cleanupIds.categoryId = (await catRes.json()).data.id;

    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/services`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            categoryId: cleanupIds.categoryId,
            name: '__Live Test Service',
            isActive: true,
          }),
        })
      ).status,
      201,
    );

    const stageRes = await fetch(`${baseUrl}/api/admin/process-stages`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ stageNumber: 99, title: '__Live Stage', isActive: true }),
    });
    assert.equal(stageRes.status, 201);
    cleanupIds.stageId = (await stageRes.json()).data.id;

    const clientRes = await fetch(`${baseUrl}/api/admin/clients`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: '__Live Test Client',
        slug: 'live-test-client-ephemeral',
        industry: 'Luxury',
        onboardingDate: '2026-01-01',
        socialStats: { private_fee: 'SECRET_INTERNAL_FEE' },
      }),
    });
    assert.equal(clientRes.status, 201);
    cleanupIds.clientId = (await clientRes.json()).data.client.id;

    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/clients/${cleanupIds.clientId}/private`, {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify({
            profile: {
              onboardingDate: '2026-01-01',
              socialStats: { private_kpi: 'DO_NOT_EXPOSE_PUBLICLY' },
            },
            timelines: [{ title: 'CONFIDENTIAL_TIMELINE_STEP', milestoneDate: '2026-01-15' }],
          }),
        })
      ).status,
      200,
    );

    const pubProjRes = await fetch(`${baseUrl}/api/admin/client-projects`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        clientId: cleanupIds.clientId,
        projectName: '__Live Public Project',
        isPublished: true,
      }),
    });
    assert.equal(pubProjRes.status, 201);
    const pubProjId = (await pubProjRes.json()).data.id;

    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/client-projects`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            clientId: cleanupIds.clientId,
            projectName: '__Live Draft Project',
            isPublished: false,
          }),
        })
      ).status,
      201,
    );

    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/client-highlights`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            clientId: cleanupIds.clientId,
            clientProjectId: pubProjId,
            title: '__Live Public Highlight',
            highlightType: 'launch',
            isPublic: true,
            isPublished: true,
          }),
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/client-highlights`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            clientId: cleanupIds.clientId,
            title: '__Live Private Highlight',
            isPublic: false,
            isPublished: false,
          }),
        })
      ).status,
      201,
    );

    // Create reel linked to uploaded leaf thumbnail -> verifies reference-protected deletion!
    const reelRes = await fetch(`${baseUrl}/api/admin/reels`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: '__Live Growth Reel',
        videoMediaId: mp4Asset.id,
        thumbnailMediaId: thumbAsset.id,
        isActive: true,
      }),
    });
    assert.equal(reelRes.status, 201);
    cleanupIds.reelId = (await reelRes.json()).data.id;

    // Reference-protected media deletion MUST return 409 MEDIA_ASSET_IN_USE
    const blockedDelete = await fetch(`${baseUrl}/api/media/admin/${thumbAsset.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie },
    });
    assert.equal(blockedDelete.status, 409);
    assert.equal((await blockedDelete.json()).error.code, 'MEDIA_ASSET_IN_USE');

    const pubMetric = await (
      await fetch(`${baseUrl}/api/admin/metrics`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ label: '__Live Public Metric', value: '100%', isPublic: true }),
      })
    ).json();
    cleanupIds.metricIds.push(pubMetric.data.id);

    const privMetric = await (
      await fetch(`${baseUrl}/api/admin/metrics`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ label: '__Live Private Metric', value: 'HIDDEN', isPublic: false }),
      })
    ).json();
    cleanupIds.metricIds.push(privMetric.data.id);

    const pubAch = await (
      await fetch(`${baseUrl}/api/admin/achievements`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: '__Live Public Achievement',
          totalViews: 500000,
          isPublished: true,
        }),
      })
    ).json();
    cleanupIds.achievementIds.push(pubAch.data.id);

    const draftAch = await (
      await fetch(`${baseUrl}/api/admin/achievements`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: '__Live Draft Achievement',
          totalViews: 999999,
          isPublished: false,
        }),
      })
    ).json();
    cleanupIds.achievementIds.push(draftAch.data.id);

    const socialRes = await fetch(`${baseUrl}/api/admin/social-links`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        platform: '__live_test_platform',
        label: 'Live Test Social',
        url: 'https://example.com/salasar',
        isActive: true,
      }),
    });
    assert.equal(socialRes.status, 201);
    cleanupIds.socialId = (await socialRes.json()).data.id;

    // 7. Verify Public Portfolio API reflects live Admin updates & strictly hides private/draft records
    const publicRes = await fetch(`${baseUrl}/api/portfolio/public`);
    assert.equal(publicRes.status, 200);
    const publicJson = await publicRes.json();
    const publicBlob = JSON.stringify(publicJson);

    assert.equal(publicJson.data.studioProfile.studio_name, 'SALASAR STUDIO LIVE CHECK');
    assert.equal(publicJson.data.contactDetails.email, 'live-check@salasarstudio.test');
    assert.equal(publicJson.data.clientProjects.length, 1);
    assert.equal(publicJson.data.publicHighlights.length, 1);
    assert.equal(publicJson.data.publicHighlights[0].title, '__Live Public Highlight');
    assert.equal(publicJson.data.reels.length, 1);
    assert.equal(publicJson.data.metrics.length, 1);
    assert.equal(publicJson.data.achievements.length, 1);

    assert.ok(!publicBlob.includes('DO_NOT_EXPOSE_PUBLICLY'));
    assert.ok(!publicBlob.includes('CONFIDENTIAL_TIMELINE_STEP'));
    assert.ok(!publicBlob.includes('__Live Draft Project'));
    assert.ok(!publicBlob.includes('__Live Private Highlight'));
    assert.ok(!publicBlob.includes('__Live Private Metric'));
    assert.ok(!publicBlob.includes('__Live Draft Achievement'));

    // 8. Unlink reel -> delete R2 media assets through API -> verify 404 in R2
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/reels/${cleanupIds.reelId}`, {
          method: 'DELETE',
          headers: { Cookie: cookie },
        })
      ).status,
      200,
    );
    cleanupIds.reelId = null;

    const delThumbRes = await fetch(`${baseUrl}/api/media/admin/${thumbAsset.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie },
    });
    assert.equal(delThumbRes.status, 200);
    assert.equal((await delThumbRes.json()).data.r2ObjectDeleted, true);
    await assertR2ObjectMissing(thumbAsset.object_key);
    createdR2Keys.delete(thumbAsset.object_key);

    const delMp4Res = await fetch(`${baseUrl}/api/media/admin/${mp4Asset.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie },
    });
    assert.equal(delMp4Res.status, 200);
    assert.equal((await delMp4Res.json()).data.r2ObjectDeleted, true);
    await assertR2ObjectMissing(newMp4Key);
    createdR2Keys.delete(newMp4Key);

    assert.equal(
      (
        await fetch(`${baseUrl}/api/media/admin/${ytEmbed.id}`, {
          method: 'DELETE',
          headers: { Cookie: cookie },
        })
      ).status,
      200,
    );

    // 9. Live Logout invalidates session in Neon
    assert.equal(
      (await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: { Cookie: cookie } }))
        .status,
      200,
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } })).status,
      401,
    );
  } finally {
    // Guaranteed cleanup of any remaining ephemeral test objects in R2 and Neon
    for (const key of createdR2Keys) {
      await deleteR2MediaObject(key).catch(() => {});
    }

    await ownerClient
      .query(
        `
        DELETE FROM public.studio_reels WHERE title = '__Live Growth Reel';
        DELETE FROM public.achievement_videos WHERE title IN ('__Live Public Achievement', '__Live Draft Achievement');
        DELETE FROM public.studio_metrics WHERE label IN ('__Live Public Metric', '__Live Private Metric');
        DELETE FROM public.social_links WHERE platform = '__live_test_platform';
        DELETE FROM public.clients WHERE slug = 'live-test-client-ephemeral';
        DELETE FROM public.services WHERE name = '__Live Test Service';
        DELETE FROM public.service_categories WHERE name = '__Live Test Category';
        DELETE FROM public.process_stages WHERE stage_number = 99;
        DELETE FROM public.site_settings WHERE key IN ('contact_name', 'contact_phone', 'contact_email', 'contact_whatsapp_url');
        DELETE FROM public.contact_details WHERE id = 1;
        DELETE FROM public.studio_profile WHERE id = 1;
        DELETE FROM public.media_assets WHERE title IN ('Live Integration Thumbnail', 'Live MP4 Reel', 'Live YouTube Embed');
        DELETE FROM public.admin_users WHERE email = '__live_integration_admin@salasarstudio.test';
        `,
      )
      .catch(() => {});

    await ownerClient.end().catch(() => {});
    await new Promise((r) => server.close(r));
    await closeDatabasePool();
  }
});
