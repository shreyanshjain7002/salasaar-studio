import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_PASSWORD_LENGTH,
  assertNoCliPasswordArgs,
  changeAdminPassword,
  validatePasswordChangeInput,
} from '../../scripts/change-admin-password.js';
import { verifyPasswordArgon2id } from '../src/utils/password.js';

function createMockPgClient({
  activeRole = 'neondb_owner',
  adminRow = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'admin@salasar.studio',
    full_name: 'Studio Owner',
    role: 'super_admin',
    is_active: true,
  },
  revokedSessions = [{ id: 'sess-1' }, { id: 'sess-2' }],
  failOnSessionRevoke = false,
} = {}) {
  const queries = [];
  const client = {
    queries,
    async query(sql, params = []) {
      const normalizedSql = String(sql).trim();
      queries.push({ sql: normalizedSql, params });

      if (/^SELECT current_user/i.test(normalizedSql)) {
        return { rows: [{ active_role: activeRole }] };
      }
      if (/^(BEGIN|COMMIT|ROLLBACK)$/i.test(normalizedSql)) {
        return { rows: [] };
      }
      if (/FROM public\.admin_users/i.test(normalizedSql) && /^SELECT/i.test(normalizedSql)) {
        assert.doesNotMatch(
          normalizedSql,
          /password_hash/i,
          'Lookup query must never retrieve existing password_hash',
        );
        return { rows: adminRow ? [adminRow] : [] };
      }
      if (/^UPDATE public\.admin_users/i.test(normalizedSql)) {
        return {
          rows: adminRow && adminRow.is_active
            ? [
                {
                  id: adminRow.id,
                  email: adminRow.email,
                  full_name: adminRow.full_name,
                  role: adminRow.role,
                  updated_at: '2026-12-25T13:30:00.000Z',
                },
              ]
            : [],
        };
      }
      if (/^UPDATE public\.admin_sessions/i.test(normalizedSql)) {
        if (failOnSessionRevoke) {
          throw new Error('Simulated session revocation error');
        }
        return { rows: revokedSessions };
      }
      throw new Error(`Unexpected SQL in mock client: ${normalizedSql}`);
    },
  };
  return client;
}

test('rejects CLI password arguments and validates email, 14-char minimum length, and confirmation', () => {
  assert.doesNotThrow(() => assertNoCliPasswordArgs([]));
  assert.throws(() => assertNoCliPasswordArgs(['--password=secret']), /CLI arguments is forbidden/i);
  assert.throws(() => assertNoCliPasswordArgs(['-p', 'secret']), /CLI arguments is forbidden/i);
  assert.throws(() => assertNoCliPasswordArgs(['--new-password=secret']), /CLI arguments is forbidden/i);

  assert.throws(
    () =>
      validatePasswordChangeInput({
        email: 'not-an-email',
        password: 'ValidLongPassword!2026',
        confirmPassword: 'ValidLongPassword!2026',
      }),
    /valid administrator email/i,
  );

  assert.throws(
    () =>
      validatePasswordChangeInput({
        email: 'admin@salasar.studio',
        password: 'short',
        confirmPassword: 'short',
      }),
    new RegExp(`at least ${MIN_PASSWORD_LENGTH} characters`, 'i'),
  );

  assert.throws(
    () =>
      validatePasswordChangeInput({
        email: 'admin@salasar.studio',
        password: 'ValidLongPassword!2026',
        confirmPassword: 'DifferentPassword!2026',
      }),
    /confirmation does not match/i,
  );

  assert.deepEqual(
    validatePasswordChangeInput({
      email: '  ADMIN@Salasar.Studio ',
      password: 'ValidLongPassword!2026',
      confirmPassword: 'ValidLongPassword!2026',
    }),
    { normalizedEmail: 'admin@salasar.studio' },
  );
});

test('refuses execution when connected as least-privilege runtime role salasar_app', async () => {
  const client = createMockPgClient({ activeRole: 'salasar_app' });
  await assert.rejects(
    () =>
      changeAdminPassword({
        client,
        email: 'admin@salasar.studio',
        password: 'ValidLongPassword!2026',
        confirmPassword: 'ValidLongPassword!2026',
      }),
    /never salasar_app/i,
  );
  assert.equal(client.queries.length, 1);
});

test('refuses missing or inactive administrator accounts and rolls back cleanly', async () => {
  const missingClient = createMockPgClient({ adminRow: null });
  await assert.rejects(
    () =>
      changeAdminPassword({
        client: missingClient,
        email: 'nobody@salasar.studio',
        password: 'ValidLongPassword!2026',
        confirmPassword: 'ValidLongPassword!2026',
        hashFn: async () => '$argon2id$v=19$m=65536,t=3,p=1$mock$hash',
      }),
    /No administrator account found/i,
  );
  assert.ok(missingClient.queries.some((q) => q.sql === 'ROLLBACK'));

  const inactiveClient = createMockPgClient({
    adminRow: {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'disabled@salasar.studio',
      full_name: 'Disabled Admin',
      role: 'admin',
      is_active: false,
    },
  });
  await assert.rejects(
    () =>
      changeAdminPassword({
        client: inactiveClient,
        email: 'disabled@salasar.studio',
        password: 'ValidLongPassword!2026',
        confirmPassword: 'ValidLongPassword!2026',
        hashFn: async () => '$argon2id$v=19$m=65536,t=3,p=1$mock$hash',
      }),
    /inactive/i,
  );
  assert.ok(inactiveClient.queries.some((q) => q.sql === 'ROLLBACK'));
});

test('hashes with real Argon2id, updates password + clears lockout + revokes sessions in one transaction, and never exposes hashes', async () => {
  const client = createMockPgClient();
  const newPlain = 'RoyalSalasar!2026#Secure';

  const result = await changeAdminPassword({
    client,
    email: '  ADMIN@Salasar.Studio ',
    password: newPlain,
    confirmPassword: newPlain,
  });

  // Verify transaction boundaries and query sequence
  const sqlList = client.queries.map((q) => q.sql);
  assert.equal(sqlList[1], 'BEGIN');
  assert.equal(sqlList[sqlList.length - 1], 'COMMIT');

  // Verify UPDATE admin_users stores a valid Argon2id hash matching newPlain & clears lockout
  const updateAdminQ = client.queries.find((q) => /^UPDATE public\.admin_users/i.test(q.sql));
  assert.ok(updateAdminQ);
  assert.match(updateAdminQ.sql, /failed_login_attempts\s*=\s*0/i);
  assert.match(updateAdminQ.sql, /locked_until\s*=\s*NULL/i);
  const storedHash = updateAdminQ.params[0];
  assert.ok(storedHash.startsWith('$argon2id$'));
  assert.equal(await verifyPasswordArgon2id(storedHash, newPlain), true);

  // Verify all sessions for that admin are revoked
  const revokeQ = client.queries.find((q) => /^UPDATE public\.admin_sessions/i.test(q.sql));
  assert.ok(revokeQ);
  assert.match(revokeQ.sql, /SET revoked_at = now\(\)/i);
  assert.equal(revokeQ.params[0], '11111111-1111-4111-8111-111111111111');

  // Verify returned metadata never exposes password or password_hash
  assert.deepEqual(result, {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'admin@salasar.studio',
    fullName: 'Studio Owner',
    role: 'super_admin',
    updatedAt: '2026-12-25T13:30:00.000Z',
    sessionsRevoked: 2,
  });
  assert.equal('password' in result, false);
  assert.equal('password_hash' in result, false);
  assert.equal('passwordHash' in result, false);
});

test('rolls back entire transaction if session revocation fails', async () => {
  const client = createMockPgClient({ failOnSessionRevoke: true });
  await assert.rejects(
    () =>
      changeAdminPassword({
        client,
        email: 'admin@salasar.studio',
        password: 'ValidLongPassword!2026',
        confirmPassword: 'ValidLongPassword!2026',
        hashFn: async () => '$argon2id$v=19$m=65536,t=3,p=1$mock$hash',
      }),
    /Simulated session revocation error/,
  );
  assert.ok(client.queries.some((q) => q.sql === 'ROLLBACK'));
  assert.ok(!client.queries.some((q) => q.sql === 'COMMIT'));
});
