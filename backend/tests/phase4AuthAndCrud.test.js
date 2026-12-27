import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/server.js';
import { createRequireStudioAdmin, hashSessionToken } from '../src/middleware/requireStudioAdmin.js';
import { createLoginRateLimiter } from '../src/middleware/rateLimit.js';
import { hashPasswordArgon2id, verifyPasswordArgon2id } from '../src/utils/password.js';
import { parseAndValidateEmbedUrl } from '../src/utils/embedParser.js';
import { ApiError } from '../src/utils/ApiError.js';
import {
  assertNoCliPasswordArgs,
  bootstrapInitialSuperAdmin,
} from '../../scripts/bootstrap-admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

/**
 * Isolated in-memory test database emulating Neon `admin_users`, `admin_sessions`,
 * `media_assets`, and all 12 portfolio/admin domain collections.
 * Zero live Neon tables are created or mutated by this test suite.
 */
function createIsolatedTestDatabase() {
  const adminUsers = new Map();
  const adminSessions = new Map(); // keyed by token_hash
  const mediaAssets = new Map();

  const state = {
    studioProfile: null,
    contactDetails: null,
    siteSettings: [],
    serviceCategories: [],
    services: [],
    processStages: [],
    clients: [],
    clientProfiles: [],
    clientProjects: [],
    projectTimelines: [],
    clientPublicHighlights: [],
    reels: [],
    metrics: [],
    achievements: [],
    socialLinks: [],
  };

  const authModel = {
    async findAdminByEmail(email) {
      for (const u of adminUsers.values()) {
        if (u.email === email) return { ...u };
      }
      return null;
    },
    async recordFailedLoginAttempt(adminId, { failedAttempts, lockedUntil }) {
      const user = adminUsers.get(adminId);
      if (user) {
        user.failed_login_attempts = failedAttempts;
        user.locked_until = lockedUntil ? lockedUntil.toISOString() : null;
      }
    },
    async completeLoginAndCreateSession({ adminId, tokenHash, ipAddress, userAgent, expiresAt }) {
      const user = adminUsers.get(adminId);
      if (!user) throw new Error('Admin user not found');
      user.failed_login_attempts = 0;
      user.locked_until = null;
      user.last_login_at = new Date().toISOString();

      const session = {
        id: crypto.randomUUID(),
        admin_user_id: adminId,
        token_hash: tokenHash,
        ip_address: ipAddress,
        user_agent: userAgent,
        expires_at: expiresAt.toISOString(),
        revoked_at: null,
        created_at: new Date().toISOString(),
      };
      adminSessions.set(tokenHash, session);
      return { id: session.id, expires_at: session.expires_at, created_at: session.created_at };
    },
    async lookupActiveAdminSession(tokenHash) {
      const session = adminSessions.get(tokenHash);
      if (!session || session.revoked_at) return null;
      if (new Date(session.expires_at).getTime() <= Date.now()) return null;
      const user = adminUsers.get(session.admin_user_id);
      if (!user || !user.is_active) return null;
      return {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        lastLoginAt: user.last_login_at,
        sessionId: session.id,
        expiresAt: session.expires_at,
      };
    },
    async revokeSessionByTokenHash(tokenHash) {
      const session = adminSessions.get(tokenHash);
      if (!session || session.revoked_at) return false;
      session.revoked_at = new Date().toISOString();
      return true;
    },
  };

  const mediaModel = {
    async insertEmbedMediaAsset(payload) {
      const id = crypto.randomUUID();
      const row = {
        id,
        source_type: payload.sourceType,
        provider: payload.provider,
        category: payload.category,
        title: payload.title,
        source_url: payload.sourceUrl,
        embed_url: payload.embedUrl,
        external_media_id: payload.externalMediaId,
        aspect_ratio: payload.aspectRatio,
        embed_metadata: payload.embedMetadata,
        public_url: null,
        bucket_name: null,
        object_key: null,
        original_filename: null,
        mime_type: null,
        size_bytes: null,
        etag: null,
        visibility: payload.visibility,
        status: payload.status,
        display_order: payload.displayOrder ?? 0,
        uploaded_by: payload.uploadedBy,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      mediaAssets.set(id, row);
      return row;
    },
    async getMediaAssetById(id, { publicOnly = false } = {}) {
      const row = mediaAssets.get(id);
      if (!row) return null;
      if (publicOnly && (row.visibility !== 'public' || row.status !== 'published')) return null;
      return row;
    },
    async listMediaAssets({ publicOnly = false } = {}) {
      return [...mediaAssets.values()].filter(
        (r) => !publicOnly || (r.visibility === 'public' && r.status === 'published'),
      );
    },
    async listEmbedMediaAssets({ publicOnly = false } = {}) {
      return [...mediaAssets.values()].filter(
        (r) =>
          (r.source_type === 'instagram_embed' || r.source_type === 'youtube_embed') &&
          (!publicOnly || (r.visibility === 'public' && r.status === 'published')),
      );
    },
    async updateMediaAssetById(id, updates) {
      const row = mediaAssets.get(id);
      if (!row) return null;
      if (updates.title !== undefined) row.title = updates.title;
      if (updates.category !== undefined) row.category = updates.category;
      if (updates.visibility !== undefined) row.visibility = updates.visibility;
      if (updates.status !== undefined) row.status = updates.status;
      if (updates.displayOrder !== undefined) row.display_order = updates.displayOrder;
      if (updates.thumbnailMediaId !== undefined) row.thumbnail_media_id = updates.thumbnailMediaId;
      if (updates.sourceType !== undefined) row.source_type = updates.sourceType;
      if (updates.provider !== undefined) row.provider = updates.provider;
      if (updates.sourceUrl !== undefined) row.source_url = updates.sourceUrl;
      if (updates.embedUrl !== undefined) row.embed_url = updates.embedUrl;
      if (updates.externalMediaId !== undefined) row.external_media_id = updates.externalMediaId;
      if (updates.aspectRatio !== undefined) row.aspect_ratio = updates.aspectRatio;
      if (updates.embedMetadata !== undefined) row.embed_metadata = updates.embedMetadata;
      row.updated_at = new Date().toISOString();
      return row;
    },
    async deleteMediaAssetById(id) {
      const row = mediaAssets.get(id);
      if (!row) return null;
      mediaAssets.delete(id);
      return { id: row.id, source_type: row.source_type, object_key: row.object_key };
    },
  };

  const portfolioModel = {
    async listPublicClientHighlights({ clientId = null } = {}) {
      return state.clientPublicHighlights.filter((h) => {
        if (!h.is_public || !h.is_published) return false;
        if (clientId && h.client_id !== clientId) return false;
        const client = state.clients.find((c) => c.id === h.client_id && c.is_active);
        if (!client) return false;
        if (h.client_project_id) {
          const proj = state.clientProjects.find(
            (p) => p.id === h.client_project_id && p.client_id === h.client_id && p.is_published,
          );
          if (!proj) return false;
        }
        return true;
      });
    },
    async getPublicPortfolioSnapshot() {
      const activeClientIds = new Set(state.clients.filter((c) => c.is_active).map((c) => c.id));
      return {
        studioProfile: state.studioProfile,
        contactDetails: state.contactDetails,
        siteSettings: state.siteSettings.filter((s) => s.is_public),
        serviceCategories: state.serviceCategories,
        services: state.services.filter((s) => s.is_active),
        processStages: state.processStages.filter((s) => s.is_active),
        clients: state.clients.filter((c) => c.is_active),
        clientProjects: state.clientProjects.filter(
          (p) => p.is_published && activeClientIds.has(p.client_id),
        ),
        publicHighlights: await portfolioModel.listPublicClientHighlights(),
        reels: state.reels.filter((r) => r.is_active),
        metrics: state.metrics.filter((m) => m.is_public),
        achievements: state.achievements.filter((a) => a.is_published),
        socialLinks: state.socialLinks.filter((s) => s.is_active),
        mediaAssets: await mediaModel.listMediaAssets({ publicOnly: true }),
      };
    },
    async getAdminDashboardSnapshot() {
      return {
        ...state,
        mediaAssets: await mediaModel.listMediaAssets({ publicOnly: false }),
      };
    },
    async upsertStudioProfile(p) {
      state.studioProfile = {
        id: 1,
        studio_name: p.studioName,
        founder_name: p.founderName,
        tagline: p.tagline,
        intro: p.intro,
        philosophy: p.philosophy,
        experience: p.experience,
        established: p.established,
        reach: p.reach,
      };
      return state.studioProfile;
    },
    async upsertContactDetails(p) {
      state.contactDetails = {
        id: 1,
        contact_name: p.contactName,
        phone: p.phone,
        email: p.email,
        whatsapp_url: p.whatsappUrl,
      };
      state.siteSettings = [
        { key: 'contact_name', value: p.contactName, is_public: true },
        { key: 'contact_email', value: p.email, is_public: true },
      ];
      return state.contactDetails;
    },
    async createServiceCategory(p) {
      const row = { id: crypto.randomUUID(), name: p.name, display_order: p.displayOrder };
      state.serviceCategories.push(row);
      return row;
    },
    async updateServiceCategory(id, p) {
      const row = state.serviceCategories.find((x) => x.id === id);
      if (!row) return null;
      if (p.name !== undefined) row.name = p.name;
      return row;
    },
    async deleteServiceCategory(id) {
      const idx = state.serviceCategories.findIndex((x) => x.id === id);
      if (idx === -1) return null;
      const [removed] = state.serviceCategories.splice(idx, 1);
      return { id: removed.id };
    },
    async createService(p) {
      const row = {
        id: crypto.randomUUID(),
        category_id: p.categoryId,
        name: p.name,
        description: p.description,
        icon: p.icon,
        display_order: p.displayOrder,
        is_active: p.isActive,
      };
      state.services.push(row);
      return row;
    },
    async updateService(id, p) {
      const row = state.services.find((x) => x.id === id);
      if (!row) return null;
      if (p.name !== undefined) row.name = p.name;
      if (p.isActive !== undefined) row.is_active = p.isActive;
      return row;
    },
    async deleteService(id) {
      const idx = state.services.findIndex((x) => x.id === id);
      if (idx === -1) return null;
      const [removed] = state.services.splice(idx, 1);
      return { id: removed.id };
    },
    async createProcessStage(p) {
      const row = {
        id: crypto.randomUUID(),
        stage_number: p.stageNumber,
        title: p.title,
        description: p.description,
        display_order: p.displayOrder,
        is_active: p.isActive,
      };
      state.processStages.push(row);
      return row;
    },
    async updateProcessStage(id, p) {
      const row = state.processStages.find((x) => x.id === id);
      if (!row) return null;
      if (p.title !== undefined) row.title = p.title;
      return row;
    },
    async deleteProcessStage(id) {
      const idx = state.processStages.findIndex((x) => x.id === id);
      if (idx === -1) return null;
      const [removed] = state.processStages.splice(idx, 1);
      return { id: removed.id };
    },
    async createClientWithProfile(p) {
      const client = {
        id: crypto.randomUUID(),
        name: p.name,
        slug: p.slug,
        industry: p.industry,
        is_active: p.isActive,
        display_order: p.displayOrder,
      };
      const profile = {
        id: crypto.randomUUID(),
        client_id: client.id,
        onboarding_date: p.onboardingDate,
        social_stats: p.socialStats,
      };
      state.clients.push(client);
      state.clientProfiles.push(profile);
      return { client, profile };
    },
    async updateClient(id, p) {
      const row = state.clients.find((x) => x.id === id);
      if (!row) return null;
      if (p.name !== undefined) row.name = p.name;
      if (p.isActive !== undefined) row.is_active = p.isActive;
      return row;
    },
    async deleteClient(id) {
      const idx = state.clients.findIndex((x) => x.id === id);
      if (idx === -1) return null;
      const [removed] = state.clients.splice(idx, 1);
      return { id: removed.id };
    },
    async getClientPrivateData(clientId) {
      return {
        profile: state.clientProfiles.find((p) => p.client_id === clientId) ?? null,
        timelines: state.projectTimelines.filter((t) => t.client_id === clientId),
      };
    },
    async saveClientPrivateProfileAndTimelines(clientId, { profile, timelines }) {
      let savedProfile = null;
      if (profile) {
        const idx = state.clientProfiles.findIndex((p) => p.client_id === clientId);
        savedProfile = {
          id: idx >= 0 ? state.clientProfiles[idx].id : crypto.randomUUID(),
          client_id: clientId,
          onboarding_date: profile.onboardingDate,
          social_stats: profile.socialStats,
        };
        if (idx >= 0) state.clientProfiles[idx] = savedProfile;
        else state.clientProfiles.push(savedProfile);
      }
      let savedTimelines = null;
      if (Array.isArray(timelines)) {
        state.projectTimelines = state.projectTimelines.filter((t) => t.client_id !== clientId);
        savedTimelines = timelines.map((t, i) => ({
          id: crypto.randomUUID(),
          client_id: clientId,
          title: t.title,
          milestone_date: t.milestoneDate,
          description: t.description,
          display_order: i,
        }));
        state.projectTimelines.push(...savedTimelines);
      }
      return { profile: savedProfile, timelines: savedTimelines };
    },
    async createClientProject(p) {
      const row = {
        id: crypto.randomUUID(),
        client_id: p.clientId,
        project_name: p.projectName,
        platform: p.platform,
        is_published: p.isPublished,
      };
      state.clientProjects.push(row);
      return row;
    },
    async updateClientProject(id, p) {
      const row = state.clientProjects.find((x) => x.id === id);
      if (!row) return null;
      if (p.isPublished !== undefined) row.is_published = p.isPublished;
      if (p.projectName !== undefined) row.project_name = p.projectName;
      return row;
    },
    async deleteClientProject(id) {
      const idx = state.clientProjects.findIndex((x) => x.id === id);
      if (idx === -1) return null;
      const [removed] = state.clientProjects.splice(idx, 1);
      return { id: removed.id };
    },
    async createClientPublicHighlight(p, adminId) {
      const row = {
        id: crypto.randomUUID(),
        client_id: p.clientId,
        client_project_id: p.clientProjectId,
        title: p.title,
        description: p.description,
        highlight_type: p.highlightType,
        is_public: p.isPublic,
        is_published: p.isPublished,
        created_by: adminId,
      };
      state.clientPublicHighlights.push(row);
      return row;
    },
    async updateClientPublicHighlight(id, p) {
      const row = state.clientPublicHighlights.find((x) => x.id === id);
      if (!row) return null;
      if (p.isPublic !== undefined) row.is_public = p.isPublic;
      if (p.isPublished !== undefined) row.is_published = p.isPublished;
      return row;
    },
    async deleteClientPublicHighlight(id) {
      const idx = state.clientPublicHighlights.findIndex((x) => x.id === id);
      if (idx === -1) return null;
      const [removed] = state.clientPublicHighlights.splice(idx, 1);
      return { id: removed.id };
    },
    async createStudioReel(p) {
      const row = {
        id: crypto.randomUUID(),
        title: p.title,
        video_url: p.videoUrl,
        is_active: p.isActive,
      };
      state.reels.push(row);
      return row;
    },
    async updateStudioReel(id, p) {
      const row = state.reels.find((x) => x.id === id);
      if (!row) return null;
      if (p.title !== undefined) row.title = p.title;
      return row;
    },
    async deleteStudioReel(id) {
      const idx = state.reels.findIndex((x) => x.id === id);
      if (idx === -1) return null;
      const [removed] = state.reels.splice(idx, 1);
      return { id: removed.id };
    },
    async createStudioMetric(p) {
      const row = {
        id: crypto.randomUUID(),
        label: p.label,
        value: p.value,
        is_public: p.isPublic,
      };
      state.metrics.push(row);
      return row;
    },
    async updateStudioMetric(id, p) {
      const row = state.metrics.find((x) => x.id === id);
      if (!row) return null;
      if (p.value !== undefined) row.value = p.value;
      return row;
    },
    async deleteStudioMetric(id) {
      const idx = state.metrics.findIndex((x) => x.id === id);
      if (idx === -1) return null;
      const [removed] = state.metrics.splice(idx, 1);
      return { id: removed.id };
    },
    async createAchievementVideo(p) {
      const row = {
        id: crypto.randomUUID(),
        client_id: p.clientId,
        title: p.title,
        total_views: p.totalViews,
        is_published: p.isPublished,
      };
      state.achievements.push(row);
      return row;
    },
    async updateAchievementVideo(id, p) {
      const row = state.achievements.find((x) => x.id === id);
      if (!row) return null;
      if (p.isPublished !== undefined) row.is_published = p.isPublished;
      return row;
    },
    async deleteAchievementVideo(id) {
      const idx = state.achievements.findIndex((x) => x.id === id);
      if (idx === -1) return null;
      const [removed] = state.achievements.splice(idx, 1);
      return { id: removed.id };
    },
    async createSocialLink(p) {
      const row = {
        id: crypto.randomUUID(),
        platform: p.platform,
        label: p.label,
        url: p.url,
        is_active: p.isActive,
      };
      state.socialLinks.push(row);
      return row;
    },
    async updateSocialLink(id, p) {
      const row = state.socialLinks.find((x) => x.id === id);
      if (!row) return null;
      if (p.url !== undefined) row.url = p.url;
      return row;
    },
    async deleteSocialLink(id) {
      const idx = state.socialLinks.findIndex((x) => x.id === id);
      if (idx === -1) return null;
      const [removed] = state.socialLinks.splice(idx, 1);
      return { id: removed.id };
    },
  };

  return {
    adminUsers,
    adminSessions,
    mediaAssets,
    state,
    authModel,
    mediaModel,
    portfolioModel,
  };
}

async function startServer(options) {
  const app = createApp(options);
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

function extractCookiePair(setCookieHeader) {
  if (!setCookieHeader) return null;
  const first = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  return first.split(';')[0];
}

// ============================================================================
// TEST 1: Argon2id Password Hashing & Verification Only
// ============================================================================
test('Argon2id password utility hashes and verifies exclusively with $argon2id$', async () => {
  const secret = 'Salasar!StrongTestPass2026';
  const hash = await hashPasswordArgon2id(secret);

  assert.ok(hash.startsWith('$argon2id$'), 'Hash must use Argon2id PHC encoding');
  assert.equal(await verifyPasswordArgon2id(hash, secret), true);
  assert.equal(await verifyPasswordArgon2id(hash, 'WrongPass123'), false);
  // Reject non-Argon2id hashes (e.g. bcrypt)
  assert.equal(
    await verifyPasswordArgon2id('$2b$10$abcdefghijklmnopqrstuv123456789012345678901234567890', secret),
    false,
  );
});

// ============================================================================
// TEST 2: Full Admin Auth Lifecycle, Lockout, Rate Limit & Session Expiration
// ============================================================================
test('Admin auth: login, cookie security, session restore, expiration, logout, lockout & rate limiting', async () => {
  const db = createIsolatedTestDatabase();
  const adminId = crypto.randomUUID();
  const password = 'StudioAdmin!Verified2026';
  const passwordHash = await hashPasswordArgon2id(password);

  db.adminUsers.set(adminId, {
    id: adminId,
    email: 'director@salasarstudio.test',
    full_name: 'Studio Director',
    password_hash: passwordHash,
    role: 'super_admin',
    is_active: true,
    failed_login_attempts: 0,
    locked_until: null,
    last_login_at: null,
  });

  const requireStudioAdmin = createRequireStudioAdmin({
    lookupSession: db.authModel.lookupActiveAdminSession,
  });

  const { baseUrl, close } = await startServer({
    requireStudioAdmin,
    authModel: db.authModel,
    mediaModel: db.mediaModel,
    portfolioModel: db.portfolioModel,
    loginRateLimiter: createLoginRateLimiter({ maxAttempts: 20, windowMs: 60_000 }),
    authOptions: { lockoutThreshold: 3, lockoutMinutes: 15, sessionTtlHours: 12 },
  });

  try {
    // 1. Unauthenticated access to /api/auth/me and /api/admin/dashboard is rejected (401)
    const unauthMe = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(unauthMe.status, 401);

    const unauthDash = await fetch(`${baseUrl}/api/admin/dashboard`);
    assert.equal(unauthDash.status, 401);

    // 2. Invalid password returns generic 401 & increments failed_login_attempts
    const badLogin1 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'director@salasarstudio.test', password: 'wrong-password-1' }),
    });
    assert.equal(badLogin1.status, 401);
    const badJson1 = await badLogin1.json();
    assert.equal(badJson1.error.code, 'INVALID_CREDENTIALS');
    assert.equal(db.adminUsers.get(adminId).failed_login_attempts, 1);

    // 3. Repeated failures hit lockout threshold -> 423 ACCOUNT_LOCKED
    await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'director@salasarstudio.test', password: 'wrong-password-2' }),
    });
    const lockoutRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'director@salasarstudio.test', password: 'wrong-password-3' }),
    });
    assert.equal(lockoutRes.status, 423);
    assert.ok(db.adminUsers.get(adminId).locked_until !== null);

    // Even valid password is blocked while locked
    const blockedValid = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'director@salasarstudio.test', password }),
    });
    assert.equal(blockedValid.status, 423);

    // Once the lockout expires, one more wrong password starts a fresh count instead of re-locking
    db.adminUsers.get(adminId).locked_until = new Date(Date.now() - 1000).toISOString();
    const afterExpiry = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'director@salasarstudio.test', password: 'wrong-password-4' }),
    });
    assert.equal(afterExpiry.status, 401);
    assert.equal(db.adminUsers.get(adminId).failed_login_attempts, 1);

    const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'Director@SalasarStudio.Test', password }),
    });
    assert.equal(goodLogin.status, 200);

    const setCookie = goodLogin.headers.get('set-cookie');
    assert.ok(setCookie, 'Must set HttpOnly session cookie');
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);

    const goodBody = await goodLogin.json();
    assert.equal(goodBody.success, true);
    assert.equal(goodBody.data.admin.email, 'director@salasarstudio.test');
    assert.equal(goodBody.data.admin.password_hash, undefined, 'Must never expose password_hash');
    assert.equal(goodBody.data.session.token, undefined, 'Must never expose raw session token');

    // Verify stored session holds ONLY SHA-256 hash of cookie value
    const cookiePair = extractCookiePair(setCookie);
    const rawToken = decodeURIComponent(cookiePair.split('=')[1]);
    const expectedHash = hashSessionToken(rawToken);
    assert.ok(db.adminSessions.has(expectedHash), 'Session must be indexed by SHA-256 token hash');
    assert.equal(db.adminUsers.get(adminId).failed_login_attempts, 0);

    // 4. Session restoration after page refresh (GET /api/auth/me)
    const meRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookiePair } });
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.equal(meJson.data.admin.id, adminId);

    // 5. Simulate expired session -> 401 INVALID_ADMIN_SESSION
    db.adminSessions.get(expectedHash).expires_at = new Date(Date.now() - 10_000).toISOString();
    const expiredMe = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookiePair } });
    assert.equal(expiredMe.status, 401);

    // Restore future expiry, then test explicit logout invalidation
    db.adminSessions.get(expectedHash).expires_at = new Date(Date.now() + 3600_000).toISOString();
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookiePair },
    });
    assert.equal(logoutRes.status, 200);
    assert.ok(db.adminSessions.get(expectedHash).revoked_at !== null);

    // Reusing revoked cookie fails closed (401)
    const postLogoutMe = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookiePair } });
    assert.equal(postLogoutMe.status, 401);
  } finally {
    await close();
  }
});

// ============================================================================
// TEST 3: Brute-Force Login Rate Limiting (429 + Retry-After)
// ============================================================================
test('Brute-force protection rejects excessive login attempts with 429 and Retry-After', async () => {
  const db = createIsolatedTestDatabase();
  const { baseUrl, close } = await startServer({
    authModel: db.authModel,
    loginRateLimiter: createLoginRateLimiter({ maxAttempts: 2, windowMs: 60_000 }),
  });

  try {
    for (let i = 0; i < 2; i += 1) {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@salasarstudio.test', password: 'guess' }),
      });
      assert.equal(res.status, 401);
    }

    const throttled = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@salasarstudio.test', password: 'guess' }),
    });
    assert.equal(throttled.status, 429);
    assert.ok(Number(throttled.headers.get('retry-after')) >= 1);
  } finally {
    await close();
  }
});

// ============================================================================
// TEST 4: All 12 Domain CRUD Operations, Public/Private Isolation & Embed Management
// ============================================================================
test('Isolated CRUD across all 12 domain areas + strict public/private API isolation + embed update/delete', async () => {
  const db = createIsolatedTestDatabase();
  const adminId = crypto.randomUUID();
  const password = 'CrudAdmin!Verified2026';
  db.adminUsers.set(adminId, {
    id: adminId,
    email: 'ops@salasarstudio.test',
    full_name: 'Ops Admin',
    password_hash: await hashPasswordArgon2id(password),
    role: 'studio_admin',
    is_active: true,
    failed_login_attempts: 0,
    locked_until: null,
    last_login_at: null,
  });

  const requireStudioAdmin = createRequireStudioAdmin({
    lookupSession: db.authModel.lookupActiveAdminSession,
  });

  const { baseUrl, close } = await startServer({
    requireStudioAdmin,
    authModel: db.authModel,
    mediaModel: db.mediaModel,
    portfolioModel: db.portfolioModel,
  });

  try {
    // Sign in to obtain valid admin cookie
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ops@salasarstudio.test', password }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = extractCookiePair(loginRes.headers.get('set-cookie'));
    const authHeaders = { 'Content-Type': 'application/json', Cookie: cookie };

    // 1. Static-container admin endpoints must return 404 (Containers 01, 02, 04 are static frontend)
    for (const [method, endpoint] of [
      ['PUT', '/api/admin/studio-profile'],
      ['POST', '/api/admin/service-categories'],
      ['POST', '/api/admin/services'],
      ['POST', '/api/admin/process-stages'],
    ]) {
      const staticRes = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      assert.equal(staticRes.status, 404, `Static endpoint ${method} ${endpoint} must be removed`);
    }

    // 2. Contact details (Container 07)
    const contactRes = await fetch(`${baseUrl}/api/admin/contact-details`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        contactName: 'Hardik Sharda',
        phone: '+91-90000-00000',
        email: 'studio@salasarstudio.test',
        whatsappUrl: 'https://wa.me/919000000000',
      }),
    });
    assert.equal(contactRes.status, 200);

    // 3. Client + Private Client Profile & Private Timeline (Container 03)
    const clientRes = await fetch(`${baseUrl}/api/admin/clients`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'Acme Couture',
        industry: 'Fashion',
        onboardingDate: '2026-01-10',
        socialStats: { internal_revenue_target: 'CONFIDENTIAL_100K' },
      }),
    });
    assert.equal(clientRes.status, 201);
    const clientId = (await clientRes.json()).data.client.id;

    const privSaveRes = await fetch(`${baseUrl}/api/admin/clients/${clientId}/private`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        profile: {
          onboardingDate: '2026-01-10',
          socialStats: { internal_retainer: 'PRIVATE_ONLY' },
        },
        timelines: [{ title: 'SECRET INTERNAL CONTRACT MILESTONE', milestoneDate: '2026-02-01' }],
      }),
    });
    assert.equal(privSaveRes.status, 200);

    // 5. Client Projects (1 published, 1 draft)
    const pubProjRes = await fetch(`${baseUrl}/api/admin/client-projects`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ clientId, projectName: 'Public Campaign', isPublished: true }),
    });
    assert.equal(pubProjRes.status, 201);
    const pubProjId = (await pubProjRes.json()).data.id;

    const draftProjRes = await fetch(`${baseUrl}/api/admin/client-projects`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ clientId, projectName: 'Secret Draft Campaign', isPublished: false }),
    });
    assert.equal(draftProjRes.status, 201);

    // 6. Client Public Highlights (1 public+published, 1 private draft)
    const pubHlRes = await fetch(`${baseUrl}/api/admin/client-highlights`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        clientId,
        clientProjectId: pubProjId,
        title: 'Launch Milestone Showcase',
        highlightType: 'launch',
        isPublic: true,
        isPublished: true,
      }),
    });
    assert.equal(pubHlRes.status, 201);

    const draftHlRes = await fetch(`${baseUrl}/api/admin/client-highlights`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        clientId,
        title: 'Unapproved Private Highlight',
        isPublic: false,
        isPublished: false,
      }),
    });
    assert.equal(draftHlRes.status, 201);

    // 7. Growth Reel, Studio Metric (public + private), Achievement Video (published + draft), Social Link
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/reels`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ title: 'Studio BTS Reel', isActive: true }),
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/metrics`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ label: 'Projects Delivered', value: '42+', isPublic: true }),
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/metrics`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ label: 'Internal Margin', value: 'PRIVATE', isPublic: false }),
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/achievements`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ title: '1M Views Reel', totalViews: 1000000, isPublished: true }),
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/achievements`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ title: 'Draft Achievement', totalViews: 500, isPublished: false }),
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/social-links`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            platform: 'instagram',
            label: 'Instagram',
            url: 'https://www.instagram.com/salasarstudio/',
            isActive: true,
          }),
        })
      ).status,
      201,
    );

    // 8. Instagram & YouTube Embed Create -> Update -> Publish -> Public Check -> Delete
    const embedCreate = await fetch(`${baseUrl}/api/media/embeds`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        url: 'https://www.instagram.com/reel/CxYz123AbCd/',
        category: 'growth-reels',
        title: 'Draft Reel Embed',
        visibility: 'private',
        status: 'draft',
      }),
    });
    assert.equal(embedCreate.status, 201);
    const embedId = (await embedCreate.json()).data.id;

    // Draft embed must NOT appear in public embeds
    const publicEmbedsBefore = await (await fetch(`${baseUrl}/api/media/embeds`)).json();
    assert.equal(publicEmbedsBefore.count, 0);

    // Reject unsafe iframe HTML on PATCH
    const badEmbedPatch = await fetch(`${baseUrl}/api/media/admin/${embedId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ url: '<iframe src="https://evil.example"></iframe>' }),
    });
    assert.equal(badEmbedPatch.status, 400);

    // Update to YouTube URL and publish publicly
    const goodEmbedPatch = await fetch(`${baseUrl}/api/media/admin/${embedId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        url: 'https://youtu.be/dQw4w9WgXcQ',
        visibility: 'public',
        status: 'published',
      }),
    });
    assert.equal(goodEmbedPatch.status, 200);
    const patchedEmbed = (await goodEmbedPatch.json()).data;
    assert.equal(patchedEmbed.source_type, 'youtube_embed');
    assert.equal(patchedEmbed.embed_url, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');

    // Public embeds now includes the published YouTube embed
    const publicEmbedsAfter = await (await fetch(`${baseUrl}/api/media/embeds`)).json();
    assert.equal(publicEmbedsAfter.count, 1);

    // 9. STRICT PUBLIC vs. PRIVATE ISOLATION CHECK
    const publicPortfolioRes = await fetch(`${baseUrl}/api/portfolio/public`);
    assert.equal(publicPortfolioRes.status, 200);
    const publicJson = await publicPortfolioRes.json();
    const publicText = JSON.stringify(publicJson);

    assert.equal(publicJson.data.clientProfiles, undefined, 'Must never expose client_profiles');
    assert.equal(publicJson.data.projectTimelines, undefined, 'Must never expose project_timelines');
    assert.ok(!publicText.includes('PRIVATE_ONLY'), 'Must never leak private social stats');
    assert.ok(!publicText.includes('SECRET INTERNAL CONTRACT MILESTONE'), 'Must never leak timelines');
    assert.ok(!publicText.includes('Secret Draft Campaign'), 'Must never leak unpublished projects');
    assert.ok(!publicText.includes('Unapproved Private Highlight'), 'Must never leak private highlights');
    assert.ok(!publicText.includes('Internal Margin'), 'Must never leak private metrics');
    assert.ok(!publicText.includes('Draft Achievement'), 'Must never leak unpublished achievements');

    assert.equal(publicJson.data.clientProjects.length, 1);
    assert.equal(publicJson.data.publicHighlights.length, 1);
    assert.equal(publicJson.data.publicHighlights[0].title, 'Launch Milestone Showcase');
    assert.equal(publicJson.data.metrics.length, 1);
    assert.equal(publicJson.data.achievements.length, 1);

    // Admin dashboard sees private records when authenticated
    const adminDashRes = await fetch(`${baseUrl}/api/admin/dashboard`, { headers: { Cookie: cookie } });
    assert.equal(adminDashRes.status, 200);
    const adminDash = (await adminDashRes.json()).data;
    assert.equal(adminDash.clientProfiles.length, 1);
    assert.equal(adminDash.projectTimelines.length, 1);
    assert.equal(adminDash.clientProjects.length, 2);
    assert.equal(adminDash.clientPublicHighlights.length, 2);

    // Delete embed record
    const delEmbedRes = await fetch(`${baseUrl}/api/media/admin/${embedId}`, {
      method: 'DELETE',
      headers: { Cookie: cookie },
    });
    assert.equal(delEmbedRes.status, 200);
  } finally {
    await close();
  }
});

// ============================================================================
// TEST 5: Database Failure / Unmigrated Schema Fails Closed (503)
// ============================================================================
test('Database schema unavailability (42P01) fails closed with 503 and grants zero access', async () => {
  const schemaMissingError = new ApiError(
    503,
    'Neon tables not yet migrated.',
    'SCHEMA_NOT_MIGRATED',
  );
  const failingAuthModel = {
    async findAdminByEmail() {
      throw schemaMissingError;
    },
    async lookupActiveAdminSession() {
      throw schemaMissingError;
    },
    async revokeSessionByTokenHash() {
      throw schemaMissingError;
    },
  };

  const requireStudioAdmin = createRequireStudioAdmin({
    lookupSession: failingAuthModel.lookupActiveAdminSession,
  });

  const { baseUrl, close } = await startServer({
    requireStudioAdmin,
    authModel: failingAuthModel,
  });

  try {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@salasarstudio.test', password: 'any-password' }),
    });
    assert.equal(loginRes.status, 503);

    const protectedRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: { Cookie: 'salasar_admin_session=some-long-fake-token-1234567890' },
    });
    assert.equal(protectedRes.status, 503);
  } finally {
    await close();
  }
});

// ============================================================================
// TEST 6: Backend Thumbnail Reference Guard Restricts References to Leaf Thumbnails
// ============================================================================
test('Backend restricts thumbnail_media_id strictly to leaf r2_upload image assets in category "thumbnails"', async () => {
  const db = createIsolatedTestDatabase();
  const adminId = crypto.randomUUID();
  const password = 'ThumbGuard!Verified2026';
  db.adminUsers.set(adminId, {
    id: adminId,
    email: 'thumbs@salasarstudio.test',
    full_name: 'Thumb Admin',
    password_hash: await hashPasswordArgon2id(password),
    role: 'studio_admin',
    is_active: true,
    failed_login_attempts: 0,
    locked_until: null,
    last_login_at: null,
  });

  const validThumbId = crypto.randomUUID();
  const nonThumbCategoryId = crypto.randomUUID();
  const videoThumbId = crypto.randomUUID();
  const chainedThumbId = crypto.randomUUID();
  const embedAssetId = crypto.randomUUID();

  db.mediaAssets.set(validThumbId, {
    id: validThumbId,
    source_type: 'r2_upload',
    provider: 'cloudflare_r2',
    category: 'thumbnails',
    mime_type: 'image/webp',
    thumbnail_media_id: null,
    visibility: 'public',
    status: 'published',
  });
  db.mediaAssets.set(nonThumbCategoryId, {
    id: nonThumbCategoryId,
    source_type: 'r2_upload',
    provider: 'cloudflare_r2',
    category: 'studio',
    mime_type: 'image/png',
    thumbnail_media_id: null,
    visibility: 'public',
    status: 'published',
  });
  db.mediaAssets.set(videoThumbId, {
    id: videoThumbId,
    source_type: 'r2_upload',
    provider: 'cloudflare_r2',
    category: 'thumbnails',
    mime_type: 'video/mp4',
    thumbnail_media_id: null,
    visibility: 'public',
    status: 'published',
  });
  db.mediaAssets.set(chainedThumbId, {
    id: chainedThumbId,
    source_type: 'r2_upload',
    provider: 'cloudflare_r2',
    category: 'thumbnails',
    mime_type: 'image/jpeg',
    thumbnail_media_id: validThumbId,
    visibility: 'public',
    status: 'published',
  });
  db.mediaAssets.set(embedAssetId, {
    id: embedAssetId,
    source_type: 'youtube_embed',
    provider: 'youtube',
    category: 'growth-reels',
    source_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    embed_url: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    external_media_id: 'dQw4w9WgXcQ',
    mime_type: null,
    thumbnail_media_id: null,
    visibility: 'public',
    status: 'published',
  });

  const requireStudioAdmin = createRequireStudioAdmin({
    lookupSession: db.authModel.lookupActiveAdminSession,
  });

  const { baseUrl, close } = await startServer({
    requireStudioAdmin,
    authModel: db.authModel,
    mediaModel: db.mediaModel,
    portfolioModel: db.portfolioModel,
  });

  try {
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'thumbs@salasarstudio.test', password }),
    });
    const cookie = extractCookiePair(loginRes.headers.get('set-cookie'));
    const authHeaders = { 'Content-Type': 'application/json', Cookie: cookie };

    // Valid leaf image thumbnail succeeds on media asset and on reel creation
    const okPatch = await fetch(`${baseUrl}/api/media/admin/${embedAssetId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ thumbnailMediaId: validThumbId }),
    });
    assert.equal(okPatch.status, 200);
    assert.equal((await okPatch.json()).data.thumbnail_media_id, validThumbId);

    const okReel = await fetch(`${baseUrl}/api/admin/reels`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ title: 'Valid Thumb Reel', thumbnailMediaId: validThumbId }),
    });
    assert.equal(okReel.status, 201);

    // Reject non-thumbnail category
    const badCat = await fetch(`${baseUrl}/api/media/admin/${embedAssetId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ thumbnailMediaId: nonThumbCategoryId }),
    });
    assert.equal(badCat.status, 400);
    assert.equal((await badCat.json()).error.code, 'INVALID_THUMBNAIL_CATEGORY');

    // Reject video MIME used as thumbnail
    const badMime = await fetch(`${baseUrl}/api/admin/reels`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ title: 'Bad MIME Reel', thumbnailMediaId: videoThumbId }),
    });
    assert.equal(badMime.status, 400);
    assert.equal((await badMime.json()).error.code, 'INVALID_THUMBNAIL_MIME');

    // Reject social embed used as thumbnail
    const badSource = await fetch(`${baseUrl}/api/admin/reels`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ title: 'Bad Source Reel', thumbnailMediaId: embedAssetId }),
    });
    assert.equal(badSource.status, 400);
    assert.equal((await badSource.json()).error.code, 'INVALID_THUMBNAIL_SOURCE');

    // Reject chained thumbnail (prevents multi-hop cycles even under concurrent writes)
    const badChain = await fetch(`${baseUrl}/api/media/admin/${embedAssetId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ thumbnailMediaId: chainedThumbId }),
    });
    assert.equal(badChain.status, 400);
    assert.equal((await badChain.json()).error.code, 'INVALID_THUMBNAIL_CHAIN');

    // Reject assigning a thumbnail onto a thumbnail-category asset itself
    const thumbOnThumb = await fetch(`${baseUrl}/api/media/admin/${validThumbId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ thumbnailMediaId: validThumbId }),
    });
    assert.equal(thumbOnThumb.status, 400);
    assert.equal((await thumbOnThumb.json()).error.code, 'THUMBNAIL_CANNOT_CHAIN');
  } finally {
    await close();
  }
});

// ============================================================================
// TEST 7: Static SQL Validation (Zero Live Neon Connection)
// ============================================================================
test('Static SQL validation: tightened YouTube regex, zero Supabase/seed/passwords, and column-level auth grant parity', () => {
  const schemaSql = fs.readFileSync(
    path.join(repoRoot, 'database', 'migrations', '001_initial_neon_schema.sql'),
    'utf8',
  );
  const roleSql = fs.readFileSync(
    path.join(repoRoot, 'database', 'schema', '001_neon_runtime_role_salasar_app.sql'),
    'utf8',
  );
  const authModelSrc = fs.readFileSync(
    path.join(repoRoot, 'backend', 'src', 'models', 'adminAuth.model.js'),
    'utf8',
  );

  // 1. Strip SQL line comments for structural checks
  const stripComments = (sql) => sql.replace(/--[^\n]*/g, '');
  const schemaCode = stripComments(schemaSql);
  const roleCode = stripComments(roleSql);

  for (const [label, code] of [
    ['001_initial_neon_schema.sql', schemaCode],
    ['001_neon_runtime_role_salasar_app.sql', roleCode],
  ]) {
    assert.doesNotMatch(code, /\bauth\.(users|uid)\b/i, `${label} must have zero Supabase auth refs`);
    assert.doesNotMatch(code, /\bstorage\.(buckets|objects)\b/i, `${label} must have zero Supabase storage refs`);
    assert.doesNotMatch(code, /\bINSERT\s+INTO\b/i, `${label} must contain zero seed INSERT statements`);
    assert.doesNotMatch(code, /\bWITH\s+PASSWORD\b/i, `${label} must never embed role passwords`);
    assert.match(code, /\bBEGIN;/, `${label} must open a transaction`);
    assert.match(code, /\bCOMMIT;/, `${label} must close its transaction`);

    // Balanced parentheses check outside single-quoted string literals
    const withoutStrings = code.replace(/'(?:''|[^'])*'/g, "''");
    let depth = 0;
    for (const ch of withoutStrings) {
      if (ch === '(') depth += 1;
      if (ch === ')') depth -= 1;
      assert.ok(depth >= 0, `${label} has unmatched closing parenthesis`);
    }
    assert.equal(depth, 0, `${label} has unclosed parenthesis`);
  }

  // 2. Verify strict YouTube video ID extraction & exact matching against embedParser.js
  const ytMatch = schemaCode.match(/CONSTRAINT\s+chk_media_assets_youtube_embed\s+CHECK\s*\(([\s\S]*?)\)\s*\);/);
  assert.ok(ytMatch, 'chk_media_assets_youtube_embed constraint must exist');
  const ytBlock = ytMatch[1];

  // Confirm weak position() matching is completely gone
  assert.doesNotMatch(ytBlock, /\bposition\s*\(/i, 'Weak position() matching must not be used');

  const pgPatternToJsRegex = (pgPat) =>
    new RegExp(
      pgPat
        .replace(/''/g, "'")
        .replace(/^\(\?i\)/, '')
        .replace(/\[:space:\]/g, '\\s'),
      'i',
    );

  const sourceExtractors = [
    ...ytBlock.matchAll(/substring\(source_url\s+FROM\s+'((?:''|[^'])*)'\)/g),
  ].map((m) => pgPatternToJsRegex(m[1]));
  assert.equal(sourceExtractors.length, 4, 'Expected 4 strict YouTube source_url ID extractors');

  const embedExtractorMatch = ytBlock.match(/substring\(embed_url\s+FROM\s+'((?:''|[^'])*)'\)/);
  assert.ok(embedExtractorMatch, 'Expected strict YouTube embed_url ID extractor');
  const embedExtractor = pgPatternToJsRegex(embedExtractorMatch[1]);

  const dupVGuardMatch = ytBlock.match(/source_url\s+!~\*\s+'((?:''|[^'])*)'/);
  assert.ok(dupVGuardMatch, 'Expected duplicate v= parameter guard');
  const dupVGuard = pgPatternToJsRegex(dupVGuardMatch[1]);

  const evaluateSqlYouTubeConstraint = (sourceUrl, embedUrl, externalMediaId) => {
    if (dupVGuard.test(sourceUrl)) return false;
    let extractedSourceId = '';
    for (const re of sourceExtractors) {
      const m = sourceUrl.match(re);
      if (m?.[1]) {
        extractedSourceId = m[1];
        break;
      }
    }
    const extractedEmbedId = embedUrl.match(embedExtractor)?.[1] ?? '';
    return extractedSourceId === externalMediaId && extractedEmbedId === externalMediaId;
  };

  // Every YouTube format accepted & canonicalized by embedParser.js must pass strict SQL CHECK
  const validInputs = [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://m.youtube.com/watch?list=PL123&v=dQw4w9WgXcQ&t=30',
    'https://youtu.be/dQw4w9WgXcQ?si=abc',
    'https://www.youtube.com/shorts/abcdefghijk?feature=share',
    'https://www.youtube.com/live/dQw4w9WgXcQ',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
  ];
  for (const rawUrl of validInputs) {
    const parsed = parseAndValidateEmbedUrl(rawUrl);
    assert.equal(parsed.valid, true, `embedParser should accept ${rawUrl}`);
    assert.equal(
      evaluateSqlYouTubeConstraint(rawUrl, parsed.data.embedUrl, parsed.data.externalMediaId),
      true,
      `Strict SQL CHECK must accept raw official URL: ${rawUrl}`,
    );
    assert.equal(
      evaluateSqlYouTubeConstraint(
        parsed.data.sourceUrl,
        parsed.data.embedUrl,
        parsed.data.externalMediaId,
      ),
      true,
      `Strict SQL CHECK must accept canonical URL: ${parsed.data.sourceUrl}`,
    );
  }

  // Arbitrary paths, mismatched IDs, query smuggling & duplicate v= must be REJECTED
  const rejectedCases = [
    ['https://youtube.com/', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/about', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/channel/UC1234567890', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/@salasarstudio', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    // ID smuggled in non-v query parameter while actual v= is different
    ['https://www.youtube.com/watch?v=AAAAAAAAAAA&x=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    // Duplicate v= parameter smuggling
    ['https://www.youtube.com/watch?v=AAAAAAAAAAA&v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    // Mismatched embed_url ID vs source_url ID
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/AAAAAAAAAAA', 'dQw4w9WgXcQ'],
    // Case mismatch in video ID
    ['https://www.youtube.com/watch?v=dqw4w9wgxcq', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    // Markup inside query string
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&x=<script>', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ];
  for (const [src, emb, id] of rejectedCases) {
    assert.equal(
      evaluateSqlYouTubeConstraint(src, emb, id),
      false,
      `Strict SQL CHECK must reject: ${src} / ${emb} / ${id}`,
    );
  }

  // 3. Verify Phase 4 auth queries in adminAuth.model.js only touch granted columns on admin_users
  const grantSelectMatch = roleCode.match(
    /GRANT\s+SELECT\s*\(([\s\S]*?)\)\s*ON\s+public\.admin_users\s+TO\s+salasar_app/i,
  );
  const grantUpdateMatch = roleCode.match(
    /GRANT\s+UPDATE\s*\(([\s\S]*?)\)\s*ON\s+public\.admin_users\s+TO\s+salasar_app/i,
  );
  assert.ok(grantSelectMatch && grantUpdateMatch, 'Column-level grants on admin_users must exist');

  const grantedSelectCols = new Set(
    grantSelectMatch[1].split(',').map((c) => c.trim()).filter(Boolean),
  );
  const grantedUpdateCols = new Set(
    grantUpdateMatch[1].split(',').map((c) => c.trim()).filter(Boolean),
  );

  // Confirm salasar_app has NO INSERT or DELETE on admin_users
  assert.doesNotMatch(
    roleCode,
    /GRANT\s+[^;]*(INSERT|DELETE)[^;]*ON\s+public\.admin_users\s+TO\s+salasar_app/i,
  );

  // Check every column referenced in adminAuth.model.js queries against admin_users
  for (const col of [
    'id',
    'email',
    'full_name',
    'password_hash',
    'role',
    'is_active',
    'failed_login_attempts',
    'locked_until',
    'last_login_at',
  ]) {
    assert.ok(grantedSelectCols.has(col), `SELECT grant missing column ${col}`);
  }
  for (const col of ['failed_login_attempts', 'locked_until', 'last_login_at']) {
    assert.ok(grantedUpdateCols.has(col), `UPDATE grant missing column ${col}`);
  }
  assert.equal(grantedUpdateCols.size, 3, 'UPDATE on admin_users must remain strictly 3 columns');
  assert.doesNotMatch(authModelSrc, /INSERT\s+INTO\s+public\.admin_users/i);
  assert.doesNotMatch(authModelSrc, /DELETE\s+FROM\s+public\.admin_users/i);

  // Extract every column updated in every `UPDATE public.admin_users SET ... WHERE` statement
  const adminUpdates = [...authModelSrc.matchAll(/UPDATE\s+public\.admin_users\s+SET([\s\S]*?)WHERE/gi)];
  assert.ok(adminUpdates.length >= 2, 'Expected at least 2 UPDATE public.admin_users queries');
  for (const [, setClause] of adminUpdates) {
    const assignedCols = [...setClause.matchAll(/\b([a-z_]+)\s*=/gi)].map((m) => m[1]);
    assert.ok(assignedCols.length > 0);
    for (const col of assignedCols) {
      assert.ok(
        grantedUpdateCols.has(col),
        `UPDATE public.admin_users assigns "${col}" which is NOT granted to salasar_app`,
      );
    }
  }
});

// ============================================================================
// TEST 8: First-Super-Admin Bootstrap CLI Offline Security Invariants
// ============================================================================
test('First-super-admin bootstrap CLI enforces owner role, Argon2id, parameterized SQL, no CLI passwords & no duplicates', async () => {
  // 1. Reject CLI password arguments
  assert.throws(() => assertNoCliPasswordArgs(['--password=secret']), /forbidden/i);
  assert.throws(() => assertNoCliPasswordArgs(['-p', 'secret']), /forbidden/i);

  // 2. Refuse execution as `salasar_app` runtime role
  const salasarAppClient = {
    async query(sql) {
      if (sql.includes('current_user')) return { rows: [{ active_role: 'salasar_app' }] };
      throw new Error('Should not execute further queries');
    },
  };
  await assert.rejects(
    () =>
      bootstrapInitialSuperAdmin({
        client: salasarAppClient,
        email: 'founder@salasarstudio.test',
        fullName: 'Founder',
        password: 'VeryStrong!Password2026',
        confirmPassword: 'VeryStrong!Password2026',
      }),
    /never salasar_app/i,
  );

  // 3. Refuse duplicate initial super_admin creation
  const duplicateClient = {
    async query(sql) {
      if (sql.includes('current_user')) return { rows: [{ active_role: 'neondb_owner' }] };
      if (sql.includes('COUNT(*)')) return { rows: [{ active_super_admins: 1 }] };
      throw new Error('Should not insert duplicate super_admin');
    },
  };
  await assert.rejects(
    () =>
      bootstrapInitialSuperAdmin({
        client: duplicateClient,
        email: 'founder@salasarstudio.test',
        fullName: 'Founder',
        password: 'VeryStrong!Password2026',
        confirmPassword: 'VeryStrong!Password2026',
      }),
    /Duplicate initial bootstrap refused/i,
  );

  // 4. Succeeds on owner role with Argon2id hash & parameterized INSERT; never returns password/hash
  let capturedInsert = null;
  const ownerClient = {
    async query(sql, params) {
      if (sql.includes('current_user')) return { rows: [{ active_role: 'neondb_owner' }] };
      if (sql.includes('COUNT(*)')) return { rows: [{ active_super_admins: 0 }] };
      if (sql.includes('INSERT INTO public.admin_users')) {
        capturedInsert = { sql, params };
        return {
          rows: [
            {
              id: crypto.randomUUID(),
              email: params[0],
              full_name: params[1],
              role: 'super_admin',
              is_active: true,
              created_at: new Date().toISOString(),
            },
          ],
        };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };

  const created = await bootstrapInitialSuperAdmin({
    client: ownerClient,
    email: 'Founder@SalasarStudio.Test',
    fullName: 'Hardik Sharda',
    password: 'VeryStrong!Password2026',
    confirmPassword: 'VeryStrong!Password2026',
  });

  assert.ok(capturedInsert, 'Expected parameterized INSERT into public.admin_users');
  assert.match(capturedInsert.sql, /VALUES \(\$1, \$2, \$3, 'super_admin', true\)/);
  assert.equal(capturedInsert.params[0], 'founder@salasarstudio.test');
  assert.equal(capturedInsert.params[1], 'Hardik Sharda');
  assert.ok(capturedInsert.params[2].startsWith('$argon2id$'), 'Must hash with Argon2id');
  assert.equal(created.password_hash, undefined, 'Must never return password_hash');
  assert.equal(created.password, undefined, 'Must never return plaintext password');
});

