import { badRequest, notFound } from '../lib/errors.mjs';
import { sendJson } from '../lib/http.mjs';
import { isValidDateKey, toInt } from '../lib/util.mjs';
import { currentUser, only, requireFeature } from '../core/guards.mjs';

const FEATURE = 'shiftKerja';
const JAM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function register(router, ctx) {
  const { store } = ctx;
  const db = () => store.data;

  function validateShift(body, existing = null) {
    requireFeature(ctx, FEATURE);
    const src = existing ? { ...existing, ...body } : { ...body };
    const namaShift = String(src.namaShift ?? '').trim();
    if (!namaShift || namaShift.length > 50) throw badRequest('INVALID_SHIFT_NAME', 'Nama shift wajib diisi (maksimal 50 karakter)');
    if (!isValidDateKey(src.tanggal)) throw badRequest('INVALID_DATE', 'Tanggal shift harus berformat YYYY-MM-DD');
    if (!JAM_RE.test(String(src.jamMulai ?? '')) || !JAM_RE.test(String(src.jamSelesai ?? ''))) {
      throw badRequest('INVALID_TIME', 'Jam mulai dan jam selesai harus berformat HH:MM');
    }
    if (src.jamMulai >= src.jamSelesai) throw badRequest('INVALID_TIME_RANGE', 'Jam selesai harus setelah jam mulai');
    const rawIds = src.karyawanIds === undefined ? [] : src.karyawanIds;
    if (!Array.isArray(rawIds)) throw badRequest('INVALID_EMPLOYEES', 'karyawanIds harus berupa array');
    const karyawanIds = [];
    for (const raw of rawIds) {
      const id = toInt(raw);
      const target = db().users.find((u) => u.id === id && u.aktif !== false);
      if (!Number.isInteger(id) || !target) throw badRequest('EMPLOYEE_NOT_FOUND', 'Karyawan yang dipilih tidak ditemukan atau tidak aktif');
      if (!karyawanIds.includes(id)) karyawanIds.push(id);
    }
    if (karyawanIds.length === 0) {
      throw badRequest('INVALID_EMPLOYEES', 'Shift harus memiliki minimal satu karyawan aktif');
    }
    return { namaShift, tanggal: src.tanggal, jamMulai: src.jamMulai, jamSelesai: src.jamSelesai, karyawanIds };
  }

  function present(shift) {
    const karyawan = shift.karyawanIds.map((id) => {
      const u = db().users.find((x) => x.id === id);
      return u ? { id: u.id, nama: u.nama, peran: u.peran } : { id, nama: '(terhapus)', peran: '' };
    });
    return { ...shift, karyawan };
  }

  router.get('/api/shifts', (req, res) => {
    currentUser(req);
    requireFeature(ctx, FEATURE);
    let shifts = db().shifts.slice();
    if (req.query.tanggal) {
      if (!isValidDateKey(req.query.tanggal)) throw badRequest('INVALID_DATE', 'Parameter tanggal harus berformat YYYY-MM-DD');
      shifts = shifts.filter((s) => s.tanggal === req.query.tanggal);
    }
    shifts.sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.jamMulai.localeCompare(b.jamMulai) || a.id - b.id);
    sendJson(res, 200, shifts.map(present));
  });

  router.post('/api/shifts', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const data = validateShift(req.body || {});
    const shift = { id: store.nextId('shifts'), ...data };
    db().shifts.push(shift);
    store.save();
    sendJson(res, 201, present(shift));
  });

  router.patch('/api/shifts/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const shift = db().shifts.find((s) => s.id === Number(req.params.id));
    if (!shift) throw notFound('SHIFT_NOT_FOUND', 'Shift kerja tidak ditemukan');
    Object.assign(shift, validateShift(req.body || {}, shift));
    store.save();
    sendJson(res, 200, present(shift));
  });

  router.delete('/api/shifts/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    requireFeature(ctx, FEATURE);
    const idx = db().shifts.findIndex((s) => s.id === Number(req.params.id));
    if (idx === -1) throw notFound('SHIFT_NOT_FOUND', 'Shift kerja tidak ditemukan');
    db().shifts.splice(idx, 1);
    store.save();
    sendJson(res, 200, { ok: true });
  });
}
