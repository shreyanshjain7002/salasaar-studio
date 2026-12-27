import argon2 from 'argon2';

/**
 * Argon2id-only password hashing and verification utility.
 * Neither bcrypt nor bcryptjs is permitted in SALASAR Studio.
 */
export const ARGON2ID_OPTIONS = Object.freeze({
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 1,
});

// Pre-computed dummy Argon2id hash generated lazily to equalize timing when email does not exist
let dummyHashPromise = null;

function getDummyHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = argon2.hash('salasar-timing-equalizer-never-matches', ARGON2ID_OPTIONS);
  }
  return dummyHashPromise;
}

export async function hashPasswordArgon2id(plainPassword) {
  if (typeof plainPassword !== 'string' || plainPassword.length < 12) {
    throw new Error('Password must be a string of at least 12 characters.');
  }
  return argon2.hash(plainPassword, ARGON2ID_OPTIONS);
}

export async function verifyPasswordArgon2id(storedHash, plainPassword) {
  if (typeof plainPassword !== 'string' || !plainPassword) {
    return false;
  }
  if (typeof storedHash !== 'string' || !storedHash.startsWith('$argon2id$')) {
    // Perform dummy verification to mitigate timing side-channels before failing closed
    const dummy = await getDummyHash();
    await argon2.verify(dummy, plainPassword).catch(() => false);
    return false;
  }

  try {
    return await argon2.verify(storedHash, plainPassword);
  } catch {
    return false;
  }
}

export async function runDummyPasswordCheck(plainPassword) {
  const dummy = await getDummyHash();
  await argon2.verify(dummy, typeof plainPassword === 'string' ? plainPassword : '').catch(() => {});
}
