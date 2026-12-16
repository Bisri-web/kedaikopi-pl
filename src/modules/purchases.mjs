import { badRequest, conflict, notFound } from '../lib/errors.mjs';
import { sendJson } from '../lib/http.mjs';
import { compactDate, isValidDateKey, isoNow, isValidPhone, toInt, todayKey } from '../lib/util.mjs';
import { currentUser, only, requireFeature } from '../core/guards.mjs';

const FEATURE = 'pembelianBahan';

export function register(router, ctx) {
  const { store } = ctx;
  const db = () => store.data;

  function validateSupplier(body, existing = null) {
    const src = existing ? { ...existing, ...body } : { ...body };
    const namaPemasok = String(src.namaPemasok ?? '').trim();
    if (!namaPemasok || namaPemasok.length > 80) throw badRequest('INVALID_SUPPLIER_NAME', 'Nama pemasok wajib diisi (maksimal 80 karakter)');
    if (db().suppliers.some((s) => s.namaPemasok.toLowerCase() === namaPemasok.toLowerCase() && (!existing || s.id !== existing.id))) {
      throw conflict('SUPPLIER_NAME_TAKEN', `Pemasok "${namaPemasok}" sudah ada`);
    }
    const noTelepon = String(src.noTelepon ?? '').trim();
    if (noTelepon && !isValidPhone(noTelepon)) throw badRequest('INVALID_PHONE', 'Nomor telepon pemasok tidak valid');
    return { namaPemasok, noTelepon };
  }

  // ---------- Pemasok (FR-PUR-01) ----------
  router.get('/api/suppliers', (req, res) => {
    currentUser(req);
    requireFeature(ctx, FEATURE);
    sendJson(res, 200, db().suppliers.slice().sort((a, b) => a.namaPemasok.localeCompare(b.namaPemasok, 'id')));
  });

  router.post('/api/suppliers', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    requireFeature(ctx, FEATURE);
    const supplier = { id: store.nextId('suppliers'), ...validateSupplier(req.body || {}) };
    db().suppliers.push(supplier);
    store.save();
    sendJson(res, 201, supplier);
  });

  router.patch('/api/suppliers/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    requireFeature(ctx, FEATURE);
    const supplier = db().suppliers.find((s) => s.id === Number(req.params.id));
    if (!supplier) throw notFound('SUPPLIER_NOT_FOUND', 'Pemasok tidak ditemukan');
    Object.assign(supplier, validateSupplier(req.body || {}, supplier));
    store.save();
    sendJson(res, 200, supplier);
  });

  router.delete('/api/suppliers/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    requireFeature(ctx, FEATURE);
    const id = Number(req.params.id);
    const idx = db().suppliers.findIndex((s) => s.id === id);
    if (idx === -1) throw notFound('SUPPLIER_NOT_FOUND', 'Pemasok tidak ditemukan');
    if (db().purchases.some((p) => p.pemasokId === id)) {
      throw conflict('SUPPLIER_IN_USE', 'Pemasok memiliki riwayat pembelian dan tidak dapat dihapus');
    }
    db().suppliers.splice(idx, 1);
    store.save();
    sendJson(res, 200, { ok: true });
  });

  // ---------- Pembelian bahan (FR-PUR-02) ----------
  function nextPurchaseNumber(tanggalBeli) {
    let seq = 1;
    let candidate;
    do {
      candidate = `PB-${compactDate(tanggalBeli)}-${String(seq).padStart(3, '0')}`;
      seq += 1;
    } while (db().purchases.some((p) => p.noPembelian === candidate));
    return candidate;
  }

  function presentPurchase(p) {
    const supplier = db().suppliers.find((s) => s.id === p.pemasokId);
    const user = db().users.find((u) => u.id === p.olehUserId);
    return { ...p, namaPemasok: supplier ? supplier.namaPemasok : '(terhapus)', olehNama: user ? user.nama : '-' };
  }

  router.get('/api/purchases', (req, res) => {
    currentUser(req);
    requireFeature(ctx, FEATURE);
    const purchases = db().purchases.slice().sort((a, b) => b.id - a.id).map(presentPurchase);
    sendJson(res, 200, purchases);
  });

  router.post('/api/purchases', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    requireFeature(ctx, FEATURE);
    const b = req.body || {};
    const pemasokId = toInt(b.pemasokId);
    const supplier = db().suppliers.find((s) => s.id === pemasokId);
    if (!Number.isInteger(pemasokId) || !supplier) throw badRequest('SUPPLIER_REQUIRED', 'Pemasok wajib dipilih dan valid');
    const tanggalBeli = b.tanggalBeli || todayKey();
    if (!isValidDateKey(tanggalBeli)) throw badRequest('INVALID_DATE', 'Tanggal beli harus berformat YYYY-MM-DD');
    if (!Array.isArray(b.items) || b.items.length === 0) {
      throw badRequest('EMPTY_PURCHASE', 'Pembelian harus berisi minimal satu item bahan');
    }
    const items = b.items.map((raw, idx) => {
      const bahanId = toInt(raw?.bahanId);
      const bahan = db().ingredients.find((i) => i.id === bahanId);
      if (!Number.isInteger(bahanId) || !bahan) throw badRequest('INGREDIENT_NOT_FOUND', `Bahan pada baris ke-${idx + 1} tidak ditemukan`);
      const jumlah = toInt(raw?.jumlah);
      if (!Number.isInteger(jumlah) || jumlah <= 0) throw badRequest('INVALID_QUANTITY', `Jumlah bahan "${bahan.namaBahan}" harus bilangan bulat > 0`);
      const hargaBeli = toInt(raw?.hargaBeli);
      if (!Number.isInteger(hargaBeli) || hargaBeli < 0) throw badRequest('INVALID_PRICE', `Harga beli bahan "${bahan.namaBahan}" harus bilangan bulat >= 0`);
      return { bahanId, namaBahan: bahan.namaBahan, satuan: bahan.satuan, jumlah, hargaBeli, subtotal: jumlah * hargaBeli };
    });
    const totalBiaya = items.reduce((sum, it) => sum + it.subtotal, 0);
    const purchase = {
      id: store.nextId('purchases'),
      noPembelian: nextPurchaseNumber(tanggalBeli),
      pemasokId,
      tanggalBeli,
      totalBiaya,
      items,
      olehUserId: user.id,
      dibuatPada: isoNow()
    };
    db().purchases.push(purchase);
    // Pembelian menambah stok bahan baku sesuai jumlah yang dibeli.
    for (const it of items) {
      const bahan = db().ingredients.find((i) => i.id === it.bahanId);
      bahan.stok += it.jumlah;
    }
    store.save();
    sendJson(res, 201, presentPurchase(purchase));
  });
}
