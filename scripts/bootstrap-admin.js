#!/usr/bin/env node
/**
 * SALASAR STUDIO — Secure First-Super-Admin Bootstrap CLI
 *
 * Security invariants:
 *   1. Connects ONLY via `DATABASE_MIGRATION_URL` (Neon owner / migration role).
 *      Refuses to run via `DATABASE_URL` or as the `salasar_app` runtime role.
 *   2. Rejects any password supplied through CLI arguments (prevents shell history
 *      and process-list exposure).
 *   3. Reads password interactively with masked terminal input (zero echo).
 *   4. Hashes password exclusively with Argon2id (`argon2` package).
 *   5. Refuses duplicate initial `super_admin` creation if an active `super_admin`
 *      already exists in `public.admin_users`.
 *   6. Uses strictly parameterized PostgreSQL queries.
 *   7. Never logs, prints, or returns the plaintext password or password hash.
 *
 * Usage (ONLY AFTER 001_initial_neon_schema.sql has been approved & executed):
 *   DATABASE_MIGRATION_URL="postgresql://..." node scripts/bootstrap-admin.js
 */

import readline from 'node:readline';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { hashPasswordArgon2id } from '../backend/src/utils/password.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRequire = createRequire(path.join(__dirname, '..', 'backend', 'package.json'));

const MIN_PASSWORD_LENGTH = 14;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function assertNoCliPasswordArgs(argv = process.argv.slice(2)) {
  for (const arg of argv) {
    if (/^(--password|-p|--pass)(=|$)/i.test(arg)) {
      throw new Error(
        'Passing passwords via CLI arguments is forbidden. Use masked interactive input only.',
      );
    }
  }
}

export function validateBootstrapInput({ email, fullName, password, confirmPassword }) {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const normalizedName = typeof fullName === 'string' ? fullName.trim() : '';

  if (!normalizedEmail || !EMAIL_RE.test(normalizedEmail)) {
    throw new Error('A valid administrator email address is required.');
  }
  if (!normalizedName) {
    throw new Error('Administrator full name is required.');
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    throw new Error('Password confirmation does not match.');
  }

  return { normalizedEmail, normalizedName };
}

/**
 * Core owner-only first-super-admin bootstrap transaction.
 * Accepts an injected `client` for isolated offline testing.
 */
export async function bootstrapInitialSuperAdmin({
  client,
  email,
  fullName,
  password,
  confirmPassword,
  hashFn = hashPasswordArgon2id,
}) {
  const { normalizedEmail, normalizedName } = validateBootstrapInput({
    email,
    fullName,
    password,
    confirmPassword,
  });

  // 1. Refuse execution if connected as the least-privilege runtime role `salasar_app`
  const roleRes = await client.query('SELECT current_user AS active_role');
  const activeRole = roleRes.rows?.[0]?.active_role;
  if (!activeRole || activeRole === 'salasar_app') {
    throw new Error(
      'Bootstrap must run using the Neon owner/migration role (DATABASE_MIGRATION_URL), never salasar_app.',
    );
  }

  // 2. Refuse duplicate initial super_admin creation
  const existingRes = await client.query(
    `SELECT COUNT(*)::int AS active_super_admins
     FROM public.admin_users
     WHERE role = 'super_admin' AND is_active = true`,
  );
  const existingCount = Number(existingRes.rows?.[0]?.active_super_admins ?? 0);
  if (existingCount > 0) {
    throw new Error(
      'An active super_admin already exists in public.admin_users. Duplicate initial bootstrap refused.',
    );
  }

  // 3. Hash password with Argon2id only (never log plaintext password or hash)
  const passwordHash = await hashFn(password);
  if (typeof passwordHash !== 'string' || !passwordHash.startsWith('$argon2id$')) {
    throw new Error('Refusing to store non-Argon2id password hash.');
  }

  // 4. Parameterized INSERT returning only safe non-secret metadata
  const insertRes = await client.query(
    `INSERT INTO public.admin_users (email, full_name, password_hash, role, is_active)
     VALUES ($1, $2, $3, 'super_admin', true)
     RETURNING id, email, full_name, role, is_active, created_at`,
    [normalizedEmail, normalizedName, passwordHash],
  );

  return insertRes.rows[0];
}

function promptLine(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function promptMaskedPassword(question) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error('Interactive TTY is required for masked password input.'));
      return;
    }

    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    let buffer = '';
    const onData = (ch) => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(buffer);
      } else if (ch === '\u0003') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        reject(new Error('Aborted by user.'));
      } else if (ch === '\u007f' || ch === '\b') {
        if (buffer.length > 0) {
          buffer = buffer.slice(0, -1);
          process.stdout.write('\b \b');
        }
      } else {
        buffer += ch;
        process.stdout.write('*');
      }
    };

    stdin.on('data', onData);
  });
}

async function runCli() {
  assertNoCliPasswordArgs(process.argv.slice(2));

  const migrationUrl = process.env.DATABASE_MIGRATION_URL?.trim();
  if (!migrationUrl) {
    throw new Error(
      'DATABASE_MIGRATION_URL is required. Never run admin bootstrap with runtime DATABASE_URL.',
    );
  }

  const email = await promptLine('Initial super_admin email: ');
  const fullName = await promptLine('Initial super_admin full name: ');
  const password = await promptMaskedPassword('Password (min 14 chars, hidden): ');
  const confirmPassword = await promptMaskedPassword('Confirm password (hidden): ');

  const { Client } = backendRequire('pg');
  const client = new Client({
    connectionString: migrationUrl,
    ssl: { rejectUnauthorized: true },
  });

  try {
    await client.connect();
    const created = await bootstrapInitialSuperAdmin({
      client,
      email,
      fullName,
      password,
      confirmPassword,
    });
    console.log('Initial super_admin created successfully:', {
      id: created.id,
      email: created.email,
      fullName: created.full_name,
      role: created.role,
      isActive: created.is_active,
      createdAt: created.created_at,
    });
  } finally {
    await client.end().catch(() => {});
  }
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile)) {
  runCli().catch((err) => {
    console.error('[SALASAR Admin Bootstrap Error]', err?.message || 'Bootstrap failed.');
    process.exit(1);
  });
}
