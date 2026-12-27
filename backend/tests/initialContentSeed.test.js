import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  APPROVED_SOCIAL_LINKS,
  CONTAINER_07_CONTACT,
  OFFICIAL_CLIENTS,
  seedInitialContent,
} from '../../scripts/seed-initial-content.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_SQL_PATH = path.resolve(
  __dirname,
  '..',
  '..',
  'database',
  'seeds',
  '001_initial_content_seed.sql',
);

function createMockSeedClient({ activeRole = 'neondb_owner', failOnSql = null } = {}) {
  const state = {
    clientsBySlug: new Map(),
    stagesByNumber: new Map(),
    socialsByPlatform: new Map(),
    contactById: new Map(),
  };
  let txSnapshot = null;
  const txEvents = [];

  return {
    state,
    txEvents,
    async query(sql, params = []) {
      const normalized = sql.trim();

      if (failOnSql && normalized.includes(failOnSql)) {
        throw new Error(`Simulated DB failure on ${failOnSql}`);
      }

      if (normalized.startsWith('SELECT current_user')) {
        return { rows: [{ active_role: activeRole, database_name: 'neondb' }] };
      }
      if (normalized === 'BEGIN') {
        txEvents.push('BEGIN');
        txSnapshot = {
          clientsBySlug: new Map(state.clientsBySlug),
          stagesByNumber: new Map(state.stagesByNumber),
          socialsByPlatform: new Map(state.socialsByPlatform),
          contactById: new Map(state.contactById),
        };
        return { rows: [] };
      }
      if (normalized === 'COMMIT') {
        txEvents.push('COMMIT');
        txSnapshot = null;
        return { rows: [] };
      }
      if (normalized === 'ROLLBACK') {
        txEvents.push('ROLLBACK');
        if (txSnapshot) {
          state.clientsBySlug = txSnapshot.clientsBySlug;
          state.stagesByNumber = txSnapshot.stagesByNumber;
          state.socialsByPlatform = txSnapshot.socialsByPlatform;
          state.contactById = txSnapshot.contactById;
          txSnapshot = null;
        }
        return { rows: [] };
      }
      if (normalized.startsWith('SELECT lower(btrim(name))')) {
        return {
          rows: Array.from(state.clientsBySlug.values()).map((c) => ({
            norm_name: c.name.trim().toLowerCase(),
            slug: c.slug,
          })),
        };
      }
      if (normalized.startsWith('INSERT INTO public.clients')) {
        const [name, slug, displayOrder] = params;
        if (state.clientsBySlug.has(slug)) return { rowCount: 0, rows: [] };
        const row = { id: `uuid-${displayOrder}`, name, slug, display_order: displayOrder };
        state.clientsBySlug.set(slug, row);
        return { rowCount: 1, rows: [row] };
      }
      if (normalized.startsWith('INSERT INTO public.process_stages')) {
        const [stageNumber, title, description, displayOrder] = params;
        if (state.stagesByNumber.has(stageNumber)) return { rowCount: 0, rows: [] };
        const row = { id: `stage-${stageNumber}`, stage_number: stageNumber, title, description, display_order: displayOrder };
        state.stagesByNumber.set(stageNumber, row);
        return { rowCount: 1, rows: [row] };
      }
      if (normalized.startsWith('INSERT INTO public.social_links')) {
        const [platform, label, url, icon, displayOrder] = params;
        if (state.socialsByPlatform.has(platform)) return { rowCount: 0, rows: [] };
        const row = { id: `soc-${platform}`, platform, label, url, icon, display_order: displayOrder };
        state.socialsByPlatform.set(platform, row);
        return { rowCount: 1, rows: [row] };
      }
      if (normalized.startsWith('INSERT INTO public.contact_details')) {
        const [id, contactName, phone, email, whatsappUrl] = params;
        if (state.contactById.has(id)) return { rowCount: 0, rows: [] };
        const row = { id, contact_name: contactName, phone, email, whatsapp_url: whatsappUrl };
        state.contactById.set(id, row);
        return { rowCount: 1, rows: [row] };
      }
      throw new Error(`Unexpected SQL in mock: ${normalized}`);
    },
  };
}

test('seedInitialContent refuses to run as salasar_app runtime role', async () => {
  const mock = createMockSeedClient({ activeRole: 'salasar_app' });
  await assert.rejects(
    () => seedInitialContent({ client: mock }),
    /DATABASE_MIGRATION_URL.*never salasar_app/i,
  );
  assert.deepEqual(mock.txEvents, []);
});

test('seedInitialContent inserts exactly 15 canonical dynamic records atomically and is idempotent on repeat runs', async () => {
  const mock = createMockSeedClient({ activeRole: 'neondb_owner' });

  // Run 1: empty DB -> 10 + 4 + 1 = 15 rows inserted (Containers 01, 02, 04 are static frontend)
  const first = await seedInitialContent({ client: mock });
  assert.deepEqual(mock.txEvents, ['BEGIN', 'COMMIT']);
  assert.deepEqual(first.clients, { inserted: 10, skipped: 0 });
  assert.deepEqual(first.socialLinks, { inserted: 4, skipped: 0 });
  assert.deepEqual(first.contactDetails, { inserted: 1, skipped: 0 });

  assert.equal(mock.state.clientsBySlug.size, 10);
  assert.equal(mock.state.stagesByNumber.size, 0);
  assert.equal(mock.state.socialsByPlatform.size, 4);
  assert.equal(mock.state.contactById.size, 1);
  assert.equal(mock.state.contactById.get(1).email, 'salasar.studioo@gmail.com');

  // Verify exact 10 canonical client names and slugs
  assert.deepEqual(
    OFFICIAL_CLIENTS.map((c) => [c.displayOrder, c.name, c.slug]),
    [
      [1, 'Kalyan Medicare', 'kalyan-medicare'],
      [2, 'Gupta Industries', 'gupta-industries'],
      [3, 'Diya Enterprises', 'diya-enterprises'],
      [4, 'Argha Designers', 'argha-designers'],
      [5, 'Shree Duggar', 'shree-duggar'],
      [6, "Osiya by Bafna's", 'osiya-by-bafnas'],
      [7, 'Rajgharana', 'rajgharana'],
      [8, 'Salasar Wedding Decor', 'salasar-wedding-decor'],
      [9, 'Nakhrali Restaurant', 'nakhrali-restaurant'],
      [10, '15 AD', '15-ad'],
    ],
  );

  // Run 2: repeat run -> 0 inserted, 15 skipped, zero overwrites
  const second = await seedInitialContent({ client: mock });
  assert.deepEqual(second.clients, { inserted: 0, skipped: 10 });
  assert.deepEqual(second.socialLinks, { inserted: 0, skipped: 4 });
  assert.deepEqual(second.contactDetails, { inserted: 0, skipped: 1 });
});

test('seedInitialContent rolls back entire transaction on mid-seed error', async () => {
  const mock = createMockSeedClient({
    activeRole: 'neondb_owner',
    failOnSql: 'INSERT INTO public.contact_details',
  });

  await assert.rejects(() => seedInitialContent({ client: mock }), /Simulated DB failure/);
  assert.deepEqual(mock.txEvents, ['BEGIN', 'ROLLBACK']);
  assert.equal(mock.state.clientsBySlug.size, 0);
  assert.equal(mock.state.stagesByNumber.size, 0);
  assert.equal(mock.state.socialsByPlatform.size, 0);
  assert.equal(mock.state.contactById.size, 0);
});

test('001_initial_content_seed.sql matches runner constants and leaves all static and untouched tables unseeded', () => {
  const sql = fs.readFileSync(SEED_SQL_PATH, 'utf8');

  assert.match(sql, /^BEGIN;/m);
  assert.match(sql, /^COMMIT;/m);
  assert.match(sql, /ON CONFLICT \(slug\) DO NOTHING/);
  assert.match(sql, /ON CONFLICT \(platform\) DO NOTHING/);
  assert.match(sql, /ON CONFLICT \(id\) DO NOTHING/);

  for (const c of OFFICIAL_CLIENTS) {
    assert.match(sql, new RegExp(`'${c.slug}'`), `Missing client slug ${c.slug} in SQL`);
  }
  for (const l of APPROVED_SOCIAL_LINKS) {
    assert.match(sql, new RegExp(`'${l.platform}'`), `Missing social platform ${l.platform}`);
  }
  assert.match(sql, new RegExp(CONTAINER_07_CONTACT.email.replace('.', '\\.')));

  // Confirm zero INSERT statements targeting any removed static or untouched table
  for (const forbidden of [
    'studio_profile',
    'service_categories',
    'services',
    'process_stages',
    'site_settings',
    'client_profiles',
    'client_projects',
    'client_public_highlights',
    'project_timelines',
    'studio_reels',
    'studio_metrics',
    'achievement_videos',
    'media_assets',
    'r2_cleanup_queue',
    'admin_users',
    'admin_sessions',
    'main_page_appearance',
  ]) {
    assert.doesNotMatch(
      sql,
      new RegExp(`INSERT\\s+INTO\\s+public\\.${forbidden}\\b`, 'i'),
      `Untouched or static table ${forbidden} must not be seeded`,
    );
  }
});
