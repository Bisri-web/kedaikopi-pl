import {
  clearSessionCookie,
  createSession,
  destroySession,
  hashPassword,
  publicUser,
  sessionCookie,
  verifyPassword
} from '../lib/auth.mjs';
import { badRequest, conflict, forbidden, notFound, unauthorized } from '../lib/errors.mjs';
import { sendJson } from '../lib/http.mjs';
import { isNonEmptyString, isValidDateKey, isValidPhone, toInt } from '../lib/util.mjs';
import { PERAN, currentUser, only } from './guards.mjs';

const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;

function findUser(db, id) {
  return db.users.find((u) => u.id === Number(id));
}

function cleanRoleFields(body, peran, existing = {}) {
  const out = {};
  if (peran === 'KASIR') {
    const v = body.targetPenjualanHarian === undefined ? existing.targetPenjualanHarian ?? 0 : toInt(body.targetPenjualanHarian);
    if (!Number.isInteger(v) || v < 0) throw badRequest('INVALID_TARGET', 'Target penjualan harian harus berupa bilangan bulat >= 0');
    out.targetPenjualanHarian = v;
  }
  if (peran === 'PRAMUSAJI') {
    const v = body.areaLayanan === undefined ? existing.areaLayanan || '' : body.areaLayanan;
    if (typeof v !== 'string' || v.length > 60) throw badRequest('INVALID_AREA', 'Area layanan tidak valid');
    out.areaLayanan = v.trim();
  }
  if (peran === 'BARISTA') {
    const v = body.spesialisasi === undefined ? existing.spesialisasi || '' : body.spesialisasi;
    if (typeof v !== 'string' || v.length > 80) throw badRequest('INVALID_SPECIALIZATION', 'Spesialisasi tidak valid');
    out.spesialisasi = v.trim();
  }
  if (peran === 'STAF_DAPUR') {
    const v = body.keahlianMasak === undefined ? existing.keahlianMasak || '' : body.keahlianMasak;
    if (typeof v !== 'string' || v.length > 80) throw badRequest('INVALID_SKILL', 'Keahlian masak tidak valid');
    out.keahlianMasak = v.trim();
  }
  return out;
}

export function registerAuthRoutes(router, ctx) {
  const { store } = ctx;
  const db = () => store.data;

  router.get('/api/config', (req, res) => {
    sendJson(res, 200, ctx.config.publicInfo());
  });

  router.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    if (!isNonEmptyString(username) || typeof password !== 'string' || password.length === 0) {
      throw badRequest('INVALID_CREDENTIALS_INPUT', 'Nama pengguna dan kata sandi wajib diisi');
    }
    const user = db().users.find((u) => u.username.toLowerCase() === username.trim().toLowerCase());
    if (!user || user.aktif === false || !verifyPassword(password, user.salt, user.hash)) {
      throw unauthorized('Nama pengguna atau kata sandi salah');
    }
    const token = createSession(store, user.id);
    const cookie = sessionCookie(token, { secure: req.isHttps === true });
    sendJson(res, 200, { user: publicUser(user) }, { 'Set-Cookie': cookie });
  });

  router.post('/api/auth/logout', (req, res) => {
    destroySession(store, req.sessionToken);
    sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie({ secure: req.isHttps === true }) });
  });

  router.get('/api/auth/me', (req, res) => {
    const user = currentUser(req);
    sendJson(res, 200, { user: publicUser(user) });
  });

  router.get('/api/users', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const users = db().users
      .slice()
      .sort((a, b) => a.id - b.id)
      .map((u) => ({ ...publicUser(u), namaPeran: u.peran }));
    sendJson(res, 200, users);
  });

  router.post('/api/users', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const b = req.body || {};
    if (!isNonEmptyString(b.nama)) throw badRequest('INVALID_NAME', 'Nama karyawan wajib diisi');
    if (!PERAN.includes(b.peran)) throw badRequest('INVALID_ROLE', `Peran harus salah satu dari: ${PERAN.join(', ')}`);
    const username = String(b.username || '').trim().toLowerCase();
    if (!USERNAME_RE.test(username)) throw badRequest('INVALID_USERNAME', 'Nama pengguna 3-30 karakter, hanya huruf kecil, angka, titik, garis bawah, atau strip');
    if (db().users.some((u) => u.username.toLowerCase() === username)) throw conflict('USERNAME_TAKEN', 'Nama pengguna sudah digunakan');
    if (typeof b.password !== 'string' || b.password.length < 6) throw badRequest('WEAK_PASSWORD', 'Kata sandi minimal 6 karakter');
    const noTelepon = b.noTelepon === undefined ? '' : String(b.noTelepon).trim();
    if (noTelepon && !isValidPhone(noTelepon)) throw badRequest('INVALID_PHONE', 'Nomor telepon tidak valid');
    let tanggalMasuk = b.tanggalMasuk;
    if (tanggalMasuk === undefined || tanggalMasuk === '') tanggalMasuk = new Date().toISOString().slice(0, 10);
    if (!isValidDateKey(tanggalMasuk)) throw badRequest('INVALID_DATE', 'Tanggal masuk harus berformat YYYY-MM-DD');
    const roleFields = cleanRoleFields(b, b.peran);
    const { salt, hash } = hashPassword(b.password);
    const newUser = {
      id: store.nextId('users'),
      peran: b.peran,
      nama: b.nama.trim(),
      noTelepon,
      tanggalMasuk,
      username,
      salt,
      hash,
      aktif: true,
      ...roleFields
    };
    db().users.push(newUser);
    store.save();
    sendJson(res, 201, publicUser(newUser));
  });

  router.patch('/api/users/:id', (req, res) => {
    const actor = currentUser(req);
    only(actor, 'PEMILIK');
    const target = findUser(db(), req.params.id);
    if (!target) throw notFound('USER_NOT_FOUND', 'Akun staf tidak ditemukan');
    const b = req.body || {};
    if (b.nama !== undefined) {
      if (!isNonEmptyString(b.nama)) throw badRequest('INVALID_NAME', 'Nama karyawan wajib diisi');
      target.nama = b.nama.trim();
    }
    if (b.noTelepon !== undefined) {
      const noTelepon = String(b.noTelepon).trim();
      if (noTelepon && !isValidPhone(noTelepon)) throw badRequest('INVALID_PHONE', 'Nomor telepon tidak valid');
      target.noTelepon = noTelepon;
    }
    if (b.username !== undefined) {
      const username = String(b.username).trim().toLowerCase();
      if (!USERNAME_RE.test(username)) throw badRequest('INVALID_USERNAME', 'Nama pengguna tidak valid');
      if (db().users.some((u) => u.id !== target.id && u.username.toLowerCase() === username)) throw conflict('USERNAME_TAKEN', 'Nama pengguna sudah digunakan');
      target.username = username;
    }
    if (b.peran !== undefined) {
      if (!PERAN.includes(b.peran)) throw badRequest('INVALID_ROLE', 'Peran tidak valid');
      if (target.id === actor.id && b.peran !== 'PEMILIK') throw badRequest('CANNOT_DEMOTE_SELF', 'Pemilik tidak dapat menurunkan perannya sendiri');
      target.peran = b.peran;
    }
    if (b.password !== undefined) {
      if (typeof b.password !== 'string' || b.password.length < 6) throw badRequest('WEAK_PASSWORD', 'Kata sandi minimal 6 karakter');
      const { salt, hash } = hashPassword(b.password);
      target.salt = salt;
      target.hash = hash;
    }
    if (b.aktif !== undefined) {
      if (typeof b.aktif !== 'boolean') throw badRequest('INVALID_ACTIVE', 'Nilai aktif harus boolean');
      if (target.id === actor.id && b.aktif === false) throw badRequest('CANNOT_DEACTIVATE_SELF', 'Pemilik tidak dapat menonaktifkan akunnya sendiri');
      target.aktif = b.aktif;
      if (b.aktif === false) db().sessions = db().sessions.filter((s) => s.userId !== target.id);
    }
    if (b.tanggalMasuk !== undefined) {
      if (!isValidDateKey(b.tanggalMasuk)) throw badRequest('INVALID_DATE', 'Tanggal masuk harus berformat YYYY-MM-DD');
      target.tanggalMasuk = b.tanggalMasuk;
    }
    Object.assign(target, cleanRoleFields(b, target.peran, target));
    store.save();
    sendJson(res, 200, publicUser(target));
  });
}
