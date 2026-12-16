import { badRequest, conflict, notFound } from '../lib/errors.mjs';
import { sendJson } from '../lib/http.mjs';
import { toInt } from '../lib/util.mjs';
import { currentUser, only } from './guards.mjs';

export const ACTIVE_ORDER_STATUSES = ['DITERIMA', 'DISIAPKAN', 'SIAP', 'DISAJIKAN'];

/** Menyelaraskan status meja: TERISI bila ada pesanan makan di tempat yang belum selesai/batal. */
export function syncTableStatus(db, mejaId) {
  if (!mejaId) return;
  const table = db.tables.find((t) => t.id === mejaId);
  if (!table) return;
  const hasActive = db.orders.some(
    (o) => o.mejaId === mejaId && o.tipeLayanan === 'MAKAN_DI_TEMPAT' && ACTIVE_ORDER_STATUSES.includes(o.status)
  );
  table.status = hasActive ? 'TERISI' : 'KOSONG';
}

function validateTable(db, body, existing = null) {
  const noMeja = String(body.noMeja ?? existing?.noMeja ?? '').trim();
  if (!/^[A-Za-z0-9-]{1,10}$/.test(noMeja)) throw badRequest('INVALID_TABLE_NUMBER', 'Nomor meja 1-10 karakter berupa huruf atau angka');
  if (db.tables.some((t) => t.noMeja.toLowerCase() === noMeja.toLowerCase() && (!existing || t.id !== existing.id))) {
    throw conflict('TABLE_NUMBER_TAKEN', `Nomor meja ${noMeja} sudah ada`);
  }
  const kapasitas = toInt(body.kapasitas ?? existing?.kapasitas);
  if (!Number.isInteger(kapasitas) || kapasitas < 1 || kapasitas > 50) {
    throw badRequest('INVALID_CAPACITY', 'Kapasitas meja harus bilangan bulat 1-50');
  }
  return { noMeja, kapasitas };
}

export function registerTableRoutes(router, ctx) {
  const { store } = ctx;
  const db = () => store.data;

  router.get('/api/tables', (req, res) => {
    currentUser(req);
    const tables = db().tables
      .slice()
      .sort((a, b) => a.noMeja.localeCompare(b.noMeja, 'id', { numeric: true }))
      .map((t) => {
        const active = db().orders.find(
          (o) => o.mejaId === t.id && o.tipeLayanan === 'MAKAN_DI_TEMPAT' && ACTIVE_ORDER_STATUSES.includes(o.status)
        );
        return { ...t, pesananAktif: active ? { id: active.id, noPesanan: active.noPesanan, status: active.status } : null };
      });
    sendJson(res, 200, tables);
  });

  router.post('/api/tables', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const data = validateTable(db(), req.body || {});
    const table = { id: store.nextId('tables'), ...data, status: 'KOSONG' };
    db().tables.push(table);
    store.save();
    sendJson(res, 201, table);
  });

  router.patch('/api/tables/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const table = db().tables.find((t) => t.id === Number(req.params.id));
    if (!table) throw notFound('TABLE_NOT_FOUND', 'Meja tidak ditemukan');
    Object.assign(table, validateTable(db(), req.body || {}, table));
    store.save();
    sendJson(res, 200, table);
  });

  router.delete('/api/tables/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const id = Number(req.params.id);
    const idx = db().tables.findIndex((t) => t.id === id);
    if (idx === -1) throw notFound('TABLE_NOT_FOUND', 'Meja tidak ditemukan');
    const active = db().orders.some(
      (o) => o.mejaId === id && o.tipeLayanan === 'MAKAN_DI_TEMPAT' && ACTIVE_ORDER_STATUSES.includes(o.status)
    );
    if (active) throw conflict('TABLE_IN_USE', 'Meja masih memiliki pesanan aktif dan tidak dapat dihapus');
    db().tables.splice(idx, 1);
    store.save();
    sendJson(res, 200, { ok: true });
  });
}
