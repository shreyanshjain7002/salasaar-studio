#!/usr/bin/env node
/**
 * SALASAR STUDIO — Owner-Only Idempotent Initial Content Seed Runner
 *
 * Security & Integrity Guarantees:
 *   1. Loads `DATABASE_MIGRATION_URL` securely from `backend/.env` (or process.env).
 *      NEVER uses `DATABASE_URL` and explicitly refuses to run as `salasar_app`.
 *   2. Executes strictly parameterized PostgreSQL queries inside ONE transaction
 *      (`BEGIN ... COMMIT`) with automatic `ROLLBACK` on any error.
 *   3. Idempotent duplicate protection: checks existing records and uses
 *      `ON CONFLICT (...) DO NOTHING` — never overwrites or deletes existing data.
 *   4. Seeds ONLY the 3 approved dynamic target tables (15 records total):
 *        - public.clients         (10 official clients)
 *        - public.social_links    (4 approved social platforms)
 *        - public.contact_details (1 Container 07 singleton contact record)
 *   5. Containers 01 (The Studio), 02 (Work & Services), and 04 (Our Process)
 *      are static frontend content and are NOT stored in Neon.
 *   6. Never logs credentials, connection strings, tokens, or secrets.
 *
 * Usage (ONLY AFTER EXPLICIT APPROVAL):
 *   node scripts/seed-initial-content.js
 */

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, '..', 'backend');
const backendRequire = createRequire(path.join(backendDir, 'package.json'));

export const OFFICIAL_CLIENTS = Object.freeze([
  { name: 'Kalyan Medicare', slug: 'kalyan-medicare', displayOrder: 1 },
  { name: 'Gupta Industries', slug: 'gupta-industries', displayOrder: 2 },
  { name: 'Diya Enterprises', slug: 'diya-enterprises', displayOrder: 3 },
  { name: 'Argha Designers', slug: 'argha-designers', displayOrder: 4 },
  { name: 'Shree Duggar', slug: 'shree-duggar', displayOrder: 5 },
  { name: "Osiya by Bafna's", slug: 'osiya-by-bafnas', displayOrder: 6 },
  { name: 'Rajgharana', slug: 'rajgharana', displayOrder: 7 },
  { name: 'Salasar Wedding Decor', slug: 'salasar-wedding-decor', displayOrder: 8 },
  { name: 'Nakhrali Restaurant', slug: 'nakhrali-restaurant', displayOrder: 9 },
  { name: '15 AD', slug: '15-ad', displayOrder: 10 },
]);

export const APPROVED_SOCIAL_LINKS = Object.freeze([
  {
    platform: 'instagram',
    label: 'Instagram',
    url: 'https://www.instagram.com/salasar.studio?lqvp=ZWl0Y3U2OTBybjJr&utm_source=qr',
    icon: 'instagram',
    displayOrder: 1,
  },
  {
    platform: 'facebook',
    label: 'Facebook',
    url: 'https://www.facebook.com/share/1Ctav3Aenj/',
    icon: 'facebook',
    displayOrder: 2,
  },
  {
    platform: 'youtube',
    label: 'YouTube',
    url: 'https://youtube.com/@salasar.studio?si=_furqwtXGEWlOSlo',
    icon: 'youtube',
    displayOrder: 3,
  },
  {
    platform: 'whatsapp',
    label: 'WhatsApp',
    url: 'https://wa.me/qr/ZU5ATZKH4ZBCA1?s=p',
    icon: 'whatsapp',
    displayOrder: 4,
  },
]);

export const CONTAINER_07_CONTACT = Object.freeze({
  id: 1,
  contactName: 'Hardik Sharda',
  phone: '+91 9636166041',
  email: 'salasar.studioo@gmail.com',
  whatsappUrl: 'https://wa.me/qr/ZU5ATZKH4ZBCA1?s=p',
});

/**
 * Runs the atomic, idempotent initial content seed using an injected `pg` client.
 * Refuses execution under the restricted runtime role `salasar_app`.
 */
export async function seedInitialContent({ client }) {
  // 1. Enforce owner/migration role before beginning transaction
  const roleRes = await client.query(
    'SELECT current_user AS active_role, current_database() AS database_name',
  );
  const activeRole = roleRes.rows?.[0]?.active_role;
  const databaseName = roleRes.rows?.[0]?.database_name;

  if (!activeRole || activeRole === 'salasar_app') {
    throw new Error(
      'Initial content seed must run via DATABASE_MIGRATION_URL (Neon owner/migration role), never salasar_app.',
    );
  }

  const summary = {
    databaseName,
    activeRole,
    clients: { inserted: 0, skipped: 0 },
    socialLinks: { inserted: 0, skipped: 0 },
    contactDetails: { inserted: 0, skipped: 0 },
  };

  await client.query('BEGIN');
  try {
    // Pre-check existing client names/slugs to avoid duplicate records under alternate slugs
    const existingClientsRes = await client.query(
      'SELECT lower(btrim(name)) AS norm_name, slug FROM public.clients',
    );
    const existingNames = new Set((existingClientsRes.rows ?? []).map((r) => r.norm_name));
    const existingSlugs = new Set((existingClientsRes.rows ?? []).map((r) => r.slug));

    // 1. Official 10 Clients
    for (const c of OFFICIAL_CLIENTS) {
      if (existingSlugs.has(c.slug) || existingNames.has(c.name.trim().toLowerCase())) {
        summary.clients.skipped += 1;
        continue;
      }
      const res = await client.query(
        `INSERT INTO public.clients (name, slug, display_order, is_active)
         VALUES ($1, $2, $3, true)
         ON CONFLICT (slug) DO NOTHING
         RETURNING id, name, slug, display_order`,
        [c.name, c.slug, c.displayOrder],
      );
      if ((res.rowCount ?? res.rows?.length ?? 0) > 0) {
        summary.clients.inserted += 1;
        existingSlugs.add(c.slug);
        existingNames.add(c.name.trim().toLowerCase());
      } else {
        summary.clients.skipped += 1;
      }
    }

    // 2. Four Approved Social Links
    for (const link of APPROVED_SOCIAL_LINKS) {
      const res = await client.query(
        `INSERT INTO public.social_links (platform, label, url, icon, display_order, is_active)
         VALUES ($1, $2, $3, $4, $5, true)
         ON CONFLICT (platform) DO NOTHING
         RETURNING id, platform, label`,
        [link.platform, link.label, link.url, link.icon, link.displayOrder],
      );
      if ((res.rowCount ?? res.rows?.length ?? 0) > 0) {
        summary.socialLinks.inserted += 1;
      } else {
        summary.socialLinks.skipped += 1;
      }
    }

    // 4. Container 07 Singleton Contact Details
    const contactRes = await client.query(
      `INSERT INTO public.contact_details (id, contact_name, phone, email, whatsapp_url)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING
       RETURNING id, contact_name`,
      [
        CONTAINER_07_CONTACT.id,
        CONTAINER_07_CONTACT.contactName,
        CONTAINER_07_CONTACT.phone,
        CONTAINER_07_CONTACT.email,
        CONTAINER_07_CONTACT.whatsappUrl,
      ],
    );
    if ((contactRes.rowCount ?? contactRes.rows?.length ?? 0) > 0) {
      summary.contactDetails.inserted += 1;
    } else {
      summary.contactDetails.skipped += 1;
    }

    await client.query('COMMIT');
    return summary;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  }
}

async function runCli() {
  const dotenv = backendRequire('dotenv');
  dotenv.config({ path: path.join(backendDir, '.env'), quiet: true });

  const migrationUrl = process.env.DATABASE_MIGRATION_URL?.trim();
  if (!migrationUrl) {
    throw new Error(
      'DATABASE_MIGRATION_URL is required in backend/.env. Never run seeding with runtime DATABASE_URL.',
    );
  }

  const { Client } = backendRequire('pg');
  const client = new Client({
    connectionString: migrationUrl,
    ssl: { rejectUnauthorized: true },
    statement_timeout: 20000,
  });

  try {
    await client.connect();
    const summary = await seedInitialContent({ client });

    // Read-only post-seed verification counts
    const countsRes = await client.query(`
      SELECT 'clients' AS tbl, COUNT(*)::int AS cnt FROM public.clients
      UNION ALL SELECT 'process_stages', COUNT(*)::int FROM public.process_stages
      UNION ALL SELECT 'social_links', COUNT(*)::int FROM public.social_links
      UNION ALL SELECT 'contact_details', COUNT(*)::int FROM public.contact_details
      UNION ALL SELECT 'studio_profile', COUNT(*)::int FROM public.studio_profile
      UNION ALL SELECT 'service_categories', COUNT(*)::int FROM public.service_categories
      UNION ALL SELECT 'services', COUNT(*)::int FROM public.services
      UNION ALL SELECT 'admin_users', COUNT(*)::int FROM public.admin_users
      UNION ALL SELECT 'admin_sessions', COUNT(*)::int FROM public.admin_sessions
      UNION ALL SELECT 'main_page_appearance', COUNT(*)::int FROM public.main_page_appearance
    `);

    const counts = Object.fromEntries(countsRes.rows.map((r) => [r.tbl, r.cnt]));
    console.log(
      JSON.stringify(
        {
          status: 'SEED_COMPLETE',
          summary,
          verifiedCounts: counts,
        },
        null,
        2,
      ),
    );
  } finally {
    await client.end().catch(() => {});
  }
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile)) {
  runCli().catch((err) => {
    console.error('[SALASAR Initial Content Seed Error]', err?.message || 'Seed failed.');
    process.exit(1);
  });
}
