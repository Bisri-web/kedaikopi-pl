import { badRequest, conflict, notFound } from '../lib/errors.mjs';
import { sendJson } from '../lib/http.mjs';
import { isValidPhone } from '../lib/util.mjs';
import { currentUser, only, requireFeature } from '../core/guards.mjs';

const FEATURE = 'pelangganTerdaftar';

export function register(router, ctx) {
  const { store } = ctx;
  const db = () => store.data;

  function validateCustomer(body, existing = null) {
    const src = existing ? { ...existing, ...body } : { ...body };
    const nama = String(src.nama ?? '').trim();
    if (!nama || nama.length > 80) throw badRequest('INVALID_CUSTOMER_NAME', 'Nama pelanggan wajib diisi (maksimal 80 karakter)');
    const noTelepon = String(src.noTelepon ?? '').trim();
    if (!isValidPhone(noTelepon)) throw badRequest('INVALID_PHONE', 'Nomor telepon pelanggan tidak valid (8-20 digit)');
    if (db().customers.some((c) => c.noTelepon === noTelepon && (!existing || c.id !== existing.id))) {
      throw conflict('PHONE_TAKEN', `Nomor telepon ${noTelepon} sudah terdaftar`);
    }
    return { nama, noTelepon };
  }

  router.get('/api/customers', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK', 'KASIR', 'PRAMUSAJI');
    requireFeature(ctx, FEATURE);
    const q = String(req.query.q || '').trim().toLowerCase();
    let customers = db().customers.slice();
    if (q) customers = customers.filter((c) => c.nama.toLowerCase().includes(q) || c.noTelepon.includes(q));
    customers.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    sendJson(res, 200, customers);
  });

  router.get('/api/customers/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK', 'KASIR', 'PRAMUSAJI');
    requireFeature(ctx, FEATURE);
    const customer = db().customers.find((c) => c.id === Number(req.params.id));
    if (!customer) throw notFound('CUSTOMER_NOT_FOUND', 'Pelanggan tidak ditemukan');
    const riwayatPoin = db().mutations
      .filter((m) => m.pelangganId === customer.id)
      .sort((a, b) => (a.waktu < b.waktu ? 1 : -1))
      .map((m) => ({ ...m }));
    sendJson(res, 200, { ...customer, riwayatPoin });
  });

  router.post('/api/customers', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK', 'KASIR', 'PRAMUSAJI');
    requireFeature(ctx, FEATURE);
    const data = validateCustomer(req.body || {});
    const customer = { id: store.nextId('customers'), ...data, poinLoyalitas: 0 };
    db().customers.push(customer);
    store.save();
    sendJson(res, 201, customer);
  });

  router.patch('/api/customers/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK', 'KASIR', 'PRAMUSAJI');
    requireFeature(ctx, FEATURE);
    const customer = db().customers.find((c) => c.id === Number(req.params.id));
    if (!customer) throw notFound('CUSTOMER_NOT_FOUND', 'Pelanggan tidak ditemukan');
    Object.assign(customer, validateCustomer(req.body || {}, customer));
    store.save();
    sendJson(res, 200, customer);
  });
}
