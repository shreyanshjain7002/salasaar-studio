import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createApp } from '../src/server.js';
import { ApiError } from '../src/utils/ApiError.js';
import { getPublicDashboardAnalytics, getPublicPortfolioSnapshot } from '../src/models/portfolio.model.js';
import { closeDatabasePool, getDatabasePool } from '../src/config/database.js';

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

function createIsolatedAnalyticsModel() {
  const metrics = new Map();
  const metricHistory = new Map();
  const platformMetrics = new Map();

  return {
    async getPublicPortfolioSnapshot() {
      return {
        contactDetails: null,
        siteSettings: [],
        clients: [],
        clientProjects: [],
        publicHighlights: [],
        reels: [],
        metrics: [...metrics.values()]
          .filter((m) => m.is_public)
          .sort((a, b) => a.display_order - b.display_order),
        metricHistory: [...metricHistory.values()]
          .filter((h) => h.is_public)
          .map(({ verification_notes: _v, ...pub }) => pub)
          .sort((a, b) => a.period_start.localeCompare(b.period_start)),
        platformMetrics: [...platformMetrics.values()]
          .filter((p) => p.is_public)
          .map(({ verification_notes: _v, ...pub }) => pub)
          .sort((a, b) => a.display_order - b.display_order),
        achievements: [],
        socialLinks: [],
        mediaAssets: [],
        mainPageAppearance: null,
      };
    },
    async getPublicDashboardAnalytics() {
      const snap = await this.getPublicPortfolioSnapshot();
      return {
        metrics: snap.metrics,
        metricHistory: snap.metricHistory,
        platformMetrics: snap.platformMetrics,
      };
    },
    async getAdminDashboardSnapshot() {
      return {
        contactDetails: null,
        siteSettings: [],
        clients: [],
        clientProfiles: [],
        clientProjects: [],
        projectTimelines: [],
        clientPublicHighlights: [],
        reels: [],
        metrics: [...metrics.values()],
        metricHistory: [...metricHistory.values()],
        platformMetrics: [...platformMetrics.values()],
        achievements: [],
        socialLinks: [],
        mediaAssets: [],
      };
    },
    async createStudioMetric(input) {
      if (input.metricKey) {
        for (const existing of metrics.values()) {
          if (existing.metric_key === input.metricKey) {
            throw new ApiError(409, 'Duplicate metric_key', 'DUPLICATE_RECORD');
          }
        }
      }
      const row = {
        id: crypto.randomUUID(),
        metric_key: input.metricKey ?? null,
        label: input.label,
        value: input.value,
        unit: input.unit ?? null,
        period: input.period ?? null,
        description: input.description ?? null,
        display_order: input.displayOrder ?? 0,
        is_public: input.isPublic ?? false,
        updated_at: new Date().toISOString(),
      };
      metrics.set(row.id, row);
      return row;
    },
    async updateStudioMetric(id, payload) {
      const row = metrics.get(id);
      if (!row) return null;
      if (payload.metricKey !== undefined) row.metric_key = payload.metricKey;
      if (payload.label !== undefined) row.label = payload.label;
      if (payload.value !== undefined) row.value = payload.value;
      if (payload.unit !== undefined) row.unit = payload.unit;
      if (payload.period !== undefined) row.period = payload.period;
      if (payload.description !== undefined) row.description = payload.description;
      if (payload.displayOrder !== undefined) row.display_order = payload.displayOrder;
      if (payload.isPublic !== undefined) row.is_public = payload.isPublic;
      return row;
    },
    async deleteStudioMetric(id) {
      const row = metrics.get(id);
      if (!row) return null;
      metrics.delete(id);
      return { id };
    },
    async createMetricHistory(input) {
      for (const h of metricHistory.values()) {
        if (
          h.metric_type === input.metricType &&
          h.period_start === input.periodStart &&
          h.period_end === input.periodEnd
        ) {
          throw new ApiError(409, 'Duplicate history period', 'DUPLICATE_RECORD');
        }
      }
      const row = {
        id: crypto.randomUUID(),
        metric_type: input.metricType,
        period_start: input.periodStart,
        period_end: input.periodEnd,
        value: input.value,
        unit: input.unit ?? null,
        source: input.source ?? null,
        verification_notes: input.verificationNotes ?? null,
        is_public: input.isPublic ?? false,
        updated_at: new Date().toISOString(),
      };
      metricHistory.set(row.id, row);
      return row;
    },
    async updateMetricHistory(id, payload) {
      const row = metricHistory.get(id);
      if (!row) return null;
      if (payload.value !== undefined) row.value = payload.value;
      if (payload.isPublic !== undefined) row.is_public = payload.isPublic;
      if (payload.verificationNotes !== undefined) row.verification_notes = payload.verificationNotes;
      return row;
    },
    async deleteMetricHistory(id) {
      const row = metricHistory.get(id);
      if (!row) return null;
      metricHistory.delete(id);
      return { id };
    },
    async createPlatformMetric(input) {
      const key = `${input.platform.trim().toLowerCase()}|${input.metricType}|${input.periodStart ?? 'NULL'}|${input.periodEnd ?? 'NULL'}`;
      for (const p of platformMetrics.values()) {
        const pKey = `${p.platform.trim().toLowerCase()}|${p.metric_type}|${p.period_start ?? 'NULL'}|${p.period_end ?? 'NULL'}`;
        if (pKey === key) {
          throw new ApiError(409, 'Duplicate platform metric', 'DUPLICATE_RECORD');
        }
      }
      const row = {
        id: crypto.randomUUID(),
        platform: input.platform,
        metric_type: input.metricType,
        value: input.value,
        unit: input.unit ?? null,
        period_start: input.periodStart ?? null,
        period_end: input.periodEnd ?? null,
        source: input.source ?? null,
        verification_notes: input.verificationNotes ?? null,
        display_order: input.displayOrder ?? 0,
        is_public: input.isPublic ?? false,
        updated_at: new Date().toISOString(),
      };
      platformMetrics.set(row.id, row);
      return row;
    },
    async updatePlatformMetric(id, payload) {
      const row = platformMetrics.get(id);
      if (!row) return null;
      if (payload.value !== undefined) row.value = payload.value;
      if (payload.isPublic !== undefined) row.is_public = payload.isPublic;
      if (payload.displayOrder !== undefined) row.display_order = payload.displayOrder;
      return row;
    },
    async deletePlatformMetric(id) {
      const row = platformMetrics.get(id);
      if (!row) return null;
      platformMetrics.delete(id);
      return { id };
    },
  };
}

test('Dashboard Analytics CRUD across all 3 tables, validation, duplicate rejection, and public/private isolation', async () => {
  const portfolioModel = createIsolatedAnalyticsModel();
  let authed = false;
  const requireStudioAdmin = (req, res, next) => {
    if (!authed) return res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    req.admin = { id: crypto.randomUUID(), role: 'super_admin' };
    return next();
  };

  const app = createApp({ portfolioModel, requireStudioAdmin });
  const { server, baseUrl } = await startTestServer(app);

  try {
    // 1. Unauthenticated writes are blocked with 401
    assert.equal((await fetch(`${baseUrl}/api/admin/metric-history`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/admin/platform-metrics`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401);

    authed = true;

    // 2. All 6 canonical KPI keys work, duplicate key rejected with 409, negative/invalid rejected with 400
    const allSixKeys = [
      'total_projects_completed',
      'total_clients',
      'content_pieces_produced',
      'combined_social_media_reach',
      'total_views_generated',
      'social_media_platforms_covered',
    ];
    for (let i = 0; i < allSixKeys.length; i += 1) {
      const res = await fetch(`${baseUrl}/api/admin/metrics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metricKey: allSixKeys[i],
          label: `KPI ${i + 1}`,
          value: `${(i + 1) * 10}+`,
          displayOrder: i + 1,
          isPublic: i < 5, // keep 6th private to verify public filtering
        }),
      });
      assert.equal(res.status, 201);
    }

    assert.equal(
      (await fetch(`${baseUrl}/api/admin/metrics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metricKey: 'total_clients', label: 'Dup', value: '99' }),
      })).status,
      409,
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/metrics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metricKey: 'invalid_key', label: 'Bad', value: '10' }),
      })).status,
      400,
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/metrics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: 'Neg', value: '-100' }),
      })).status,
      400,
    );

    // 3. Monthly Reach & Views History CRUD + duplicate period & negative rejection
    const hReach = await fetch(`${baseUrl}/api/admin/metric-history`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        metricType: 'reach',
        periodStart: '2026-07-01',
        periodEnd: '2026-07-31',
        value: 42000,
        source: 'Meta Insights',
        verificationNotes: 'SECRET_AUDIT_NOTE_REACH',
        isPublic: true,
      }),
    });
    assert.equal(hReach.status, 201);
    const hReachId = (await hReach.json()).data.id;

    const hViews = await fetch(`${baseUrl}/api/admin/metric-history`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        metricType: 'views',
        periodStart: '2026-07-01',
        periodEnd: '2026-07-31',
        value: 98000,
        verificationNotes: 'SECRET_AUDIT_NOTE_VIEWS',
        isPublic: true,
      }),
    });
    assert.equal(hViews.status, 201);

    // Private unpublished history record
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/metric-history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metricType: 'reach',
          periodStart: '2026-08-01',
          periodEnd: '2026-08-31',
          value: 55000,
          isPublic: false,
        }),
      })).status,
      201,
    );

    // Duplicate (metric_type, period_start, period_end) -> 409
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/metric-history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metricType: 'reach',
          periodStart: '2026-07-01',
          periodEnd: '2026-07-31',
          value: 999,
        }),
      })).status,
      409,
    );

    // Negative value & inverted date range -> 400
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/metric-history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metricType: 'views',
          periodStart: '2026-09-01',
          periodEnd: '2026-09-30',
          value: -5,
        }),
      })).status,
      400,
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/metric-history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metricType: 'views',
          periodStart: '2026-09-30',
          periodEnd: '2026-09-01',
          value: 100,
        }),
      })).status,
      400,
    );

    // Edit & delete history
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/metric-history/${hReachId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: 45000 }),
      })).status,
      200,
    );

    // 4. Platform Performance CRUD + duplicate & unpaired date rejection
    const pIg = await fetch(`${baseUrl}/api/admin/platform-metrics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform: 'Instagram',
        metricType: 'views',
        value: 120000,
        periodStart: '2026-07-01',
        periodEnd: '2026-12-31',
        source: 'Instagram Insights',
        verificationNotes: 'SECRET_PLATFORM_NOTE',
        displayOrder: 1,
        isPublic: true,
      }),
    });
    assert.equal(pIg.status, 201);
    const pIgId = (await pIg.json()).data.id;

    // Private platform metric
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/platform-metrics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: 'YouTube',
          metricType: 'reach',
          value: 60000,
          isPublic: false,
        }),
      })).status,
      201,
    );

    // Case-insensitive duplicate rejected -> 409
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/platform-metrics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: 'instagram',
          metricType: 'views',
          value: 120000,
          periodStart: '2026-07-01',
          periodEnd: '2026-12-31',
        }),
      })).status,
      409,
    );

    // Unpaired date rejected -> 400
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/platform-metrics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: 'Facebook',
          metricType: 'views',
          value: 5000,
          periodStart: '2026-07-01',
        }),
      })).status,
      400,
    );

    // 5. Public endpoints return ONLY is_public = true records & ZERO verification_notes
    const pubDashRes = await fetch(`${baseUrl}/api/portfolio/dashboard`);
    assert.equal(pubDashRes.status, 200);
    const pubDash = (await pubDashRes.json()).data;
    assert.equal(pubDash.metrics.length, 5);
    assert.equal(pubDash.metricHistory.length, 2);
    assert.equal(pubDash.platformMetrics.length, 1);
    const pubText = JSON.stringify(pubDash);
    assert.doesNotMatch(pubText, /SECRET_AUDIT_NOTE|SECRET_PLATFORM_NOTE|verification_notes/);

    // Delete platform & history cleanly
    assert.equal((await fetch(`${baseUrl}/api/admin/platform-metrics/${pIgId}`, { method: 'DELETE' })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/admin/metric-history/${hReachId}`, { method: 'DELETE' })).status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Live Neon salasar_app verification: 3-table dashboard queries succeed and ambiguous legacy metric stays unpublished', async () => {
  try {
    const pubSnap = await getPublicPortfolioSnapshot();
    const pubDash = await getPublicDashboardAnalytics();
    assert.ok(Array.isArray(pubSnap.metrics));
    assert.ok(Array.isArray(pubSnap.metricHistory));
    assert.ok(Array.isArray(pubSnap.platformMetrics));
    assert.equal(pubDash.metrics.length, 0, 'Unmapped ambiguous legacy metric must remain unpublished');
    assert.equal(pubDash.metricHistory.length, 0);
    assert.equal(pubDash.platformMetrics.length, 0);

    // Confirm legacy row is still preserved in Neon (not deleted)
    const pool = getDatabasePool();
    const preserved = await pool.query(
      `SELECT id, metric_key, label, value, is_public FROM public.studio_metrics WHERE id = 'a84c81f4-aec3-47df-9a61-e4793fd6b2e6'`,
    );
    assert.equal(preserved.rows.length, 1);
    assert.equal(preserved.rows[0].is_public, false);
    assert.equal(preserved.rows[0].metric_key, null);
  } finally {
    await closeDatabasePool();
  }
});
