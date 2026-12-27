#!/usr/bin/env node
/**
 * SALASAR STUDIO — Secure Administrator Password Change CLI
 *
 * Security invariants:
 *   1. Loads `DATABASE_MIGRATION_URL` securely from `backend/.env` (or process env)
 *      and connects ONLY as the Neon owner / migration role. Refuses to run as
 *      the least-privilege `salasar_app` runtime role.
 *   2. Rejects any password supplied through CLI arguments (prevents shell history
 *      and process-list exposure).
 *   3. Reads the new password and confirmation interactively with masked TTY input.
 *   4. Requires a minimum password length of 14 characters.
 *   5. Hashes passwords exclusively with `hashPasswordArgon2id()` from
 *      `backend/src/utils/password.js` (Argon2id PHC format only).
 *   6. Updates ONLY the specified active administrator inside a single PostgreSQL
 *      transaction: replaces `password_hash`, resets `failed_login_attempts = 0`,
 *      clears `locked_until = NULL`, and revokes all active rows in `admin_sessions`.
 *   7. Never fetches, logs, prints, or returns existing passwords, new plaintext
 *      passwords, password hashes, database credentials, or session tokens.
 *
 * Usage:
 *   node scripts/change-admin-password.js
 */

import readline from 'node:readline';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { hashPasswordArgon2id } from '../backend/src/utils/password.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.join(__dirname, '..', 'backend');
const backendEnvPath = path.join(backendDir, '.env');
const backendRequire = createRequire(path.join(backendDir, 'package.json'));

export const MIN_PASSWORD_LENGTH = 14;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function assertNoCliPasswordArgs(argv = process.argv.slice(2)) {
  for (const arg of argv) {
    if (/^(--password|-p|--pass|--new-password)(=|$)/i.test(arg)) {
      throw new Error(
        'Passing passwords via CLI arguments is forbidden. Use masked interactive input only.',
      );
    }
  }
}

export function validatePasswordChangeInput({ email, password, confirmPassword }) {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (!normalizedEmail || !EMAIL_RE.test(normalizedEmail)) {
    throw new Error('A valid administrator email address is required.');
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`New password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    throw new Error('Password confirmation does not match.');
  }

  return { normalizedEmail };
}

/**
 * Core owner-only transactional administrator password update.
 * Accepts an injected `client` for isolated unit testing.
 */
export async function changeAdminPassword({
  client,
  email,
  password,
  confirmPassword,
  hashFn = hashPasswordArgon2id,
}) {
  const { normalizedEmail } = validatePasswordChangeInput({
    email,
    password,
    confirmPassword,
  });

  // 1. Refuse execution if connected as the least-privilege runtime role `salasar_app`
  const roleRes = await client.query('SELECT current_user AS active_role');
  const activeRole = roleRes.rows?.[0]?.active_role;
  if (!activeRole || activeRole === 'salasar_app') {
    throw new Error(
      'Password update must run using the Neon owner/migration role (DATABASE_MIGRATION_URL), never salasar_app.',
    );
  }

  // 2. Hash new password strictly with Argon2id BEFORE starting the DB transaction
  const newPasswordHash = await hashFn(password);
  if (typeof newPasswordHash !== 'string' || !newPasswordHash.startsWith('$argon2id$')) {
    throw new Error('Refusing to store non-Argon2id password hash.');
  }

  // 3. Single transaction: verify active admin, update password + unlock, revoke all sessions
  await client.query('BEGIN');
  try {
    // Deliberately never selects `password_hash`
    const lookupRes = await client.query(
      `SELECT id, email, full_name, role, is_active
       FROM public.admin_users
       WHERE email = $1
       FOR UPDATE`,
      [normalizedEmail],
    );
    const admin = lookupRes.rows?.[0];

    if (!admin) {
      throw new Error(`No administrator account found for email "${normalizedEmail}".`);
    }
    if (!admin.is_active) {
      throw new Error(
        `Administrator account "${normalizedEmail}" is inactive. Refusing password update.`,
      );
    }

    const updateRes = await client.query(
      `UPDATE public.admin_users
       SET password_hash = $1,
           failed_login_attempts = 0,
           locked_until = NULL
       WHERE id = $2
         AND is_active = true
       RETURNING id, email, full_name, role, updated_at`,
      [newPasswordHash, admin.id],
    );
    const updated = updateRes.rows?.[0];
    if (!updated) {
      throw new Error('Administrator password update did not affect any active account.');
    }

    const revokeRes = await client.query(
      `UPDATE public.admin_sessions
       SET revoked_at = now()
       WHERE admin_user_id = $1
         AND revoked_at IS NULL
       RETURNING id`,
      [admin.id],
    );

    await client.query('COMMIT');

    return {
      id: updated.id,
      email: updated.email,
      fullName: updated.full_name,
      role: updated.role,
      updatedAt: updated.updated_at,
      sessionsRevoked: Array.isArray(revokeRes.rows) ? revokeRes.rows.length : 0,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  }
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

  // Load backend/.env quietly without printing secrets or overriding explicit environment vars
  const dotenv = backendRequire('dotenv');
  dotenv.config({ path: backendEnvPath, quiet: true });

  const migrationUrl = process.env.DATABASE_MIGRATION_URL?.trim();
  if (!migrationUrl) {
    throw new Error(
      'DATABASE_MIGRATION_URL is required in backend/.env or environment. Never use runtime DATABASE_URL.',
    );
  }

  const email = await promptLine('Administrator email: ');
  const password = await promptMaskedPassword(
    `New password (min ${MIN_PASSWORD_LENGTH} chars, hidden): `,
  );
  const confirmPassword = await promptMaskedPassword('Confirm new password (hidden): ');

  const { Client } = backendRequire('pg');
  const client = new Client({
    connectionString: migrationUrl,
    ssl: { rejectUnauthorized: true },
  });

  try {
    await client.connect();
    const result = await changeAdminPassword({
      client,
      email,
      password,
      confirmPassword,
    });
    console.log('Administrator password updated successfully:', {
      id: result.id,
      email: result.email,
      fullName: result.fullName,
      role: result.role,
      updatedAt: result.updatedAt,
      sessionsRevoked: result.sessionsRevoked,
    });
  } finally {
    await client.end().catch(() => {});
  }
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile)) {
  runCli().catch((err) => {
    console.error(
      '[SALASAR Admin Password Change Error]',
      err?.message || 'Password update failed.',
    );
    process.exit(1);
  });
}
