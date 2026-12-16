import crypto from 'node:crypto';

export const SESSION_DURATION_MS = 12 * 60 * 60 * 1000;

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password, salt, expectedHash) {
  try {
    const actual = crypto.scryptSync(String(password), salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function createSession(store, userId) {
  const db = store.data;
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  // Bersihkan sesi kedaluwarsa.
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
  db.sessions.push({ token, userId, createdAt: new Date(now).toISOString(), expiresAt: now + SESSION_DURATION_MS });
  store.save();
  return token;
}

export function destroySession(store, token) {
  if (!token) return;
  const db = store.data;
  const before = db.sessions.length;
  db.sessions = db.sessions.filter((s) => s.token !== token);
  if (db.sessions.length !== before) store.save();
}

export function getUserFromToken(store, token) {
  if (!token) return null;
  const db = store.data;
  const session = db.sessions.find((s) => s.token === token);
  if (!session || session.expiresAt <= Date.now()) return null;
  const user = db.users.find((u) => u.id === session.userId && u.aktif !== false);
  return user || null;
}

export function sessionCookie(token, { secure = false, maxAge = SESSION_DURATION_MS / 1000 } = {}) {
  const parts = [`sid=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie({ secure = false } = {}) {
  const parts = ['sid=', 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function publicUser(user) {
  if (!user) return null;
  const { salt, hash, ...rest } = user;
  return rest;
}
