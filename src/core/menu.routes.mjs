import { badRequest, conflict, forbidden, notFound } from '../lib/errors.mjs';
import { sendJson } from '../lib/http.mjs';
import { isNonEmptyString, toInt } from '../lib/util.mjs';
import { currentUser, only } from './guards.mjs';

export const JENIS_MENU = ['MAKANAN', 'MINUMAN'];
export const UKURAN = ['KECIL', 'SEDANG', 'BESAR'];
export const SUHU_SAJI = ['PANAS', 'DINGIN'];

function buildMenu(db, body, existing = null) {
  const src = existing ? { ...existing, ...body } : { ...body };

  const kodeMenu = String(src.kodeMenu ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{2,12}$/.test(kodeMenu)) {
    throw badRequest('INVALID_MENU_CODE', 'Kode menu 2-12 karakter berupa huruf, angka, atau tanda hubung');
  }
  if (db.menuItems.some((m) => m.kodeMenu === kodeMenu && (!existing || m.id !== existing.id))) {
    throw conflict('MENU_CODE_TAKEN', `Kode menu ${kodeMenu} sudah digunakan`);
  }
  if (!isNonEmptyString(src.namaMenu) || src.namaMenu.trim().length > 80) {
    throw badRequest('INVALID_MENU_NAME', 'Nama menu wajib diisi (maksimal 80 karakter)');
  }
  if (!JENIS_MENU.includes(src.jenis)) {
    throw badRequest('INVALID_MENU_TYPE', 'Jenis menu harus MAKANAN atau MINUMAN');
  }
  const kategoriId = toInt(src.kategoriId);
  if (!Number.isInteger(kategoriId) || !db.categories.some((c) => c.id === kategoriId)) {
    throw badRequest('INVALID_CATEGORY', 'Kategori menu tidak ditemukan');
  }
  const harga = toInt(src.harga);
  if (!Number.isInteger(harga) || harga <= 0 || harga > 100000000) {
    throw badRequest('INVALID_PRICE', 'Harga harus berupa bilangan bulat rupiah lebih dari 0');
  }
  if (src.deskripsi !== undefined && typeof src.deskripsi !== 'string') {
    throw badRequest('INVALID_DESCRIPTION', 'Deskripsi harus berupa teks');
  }
  const deskripsi = String(src.deskripsi ?? '').trim();
  if (deskripsi.length > 300) throw badRequest('INVALID_DESCRIPTION', 'Deskripsi maksimal 300 karakter');

  const item = {
    id: existing ? existing.id : null,
    kodeMenu,
    namaMenu: src.namaMenu.trim(),
    jenis: src.jenis,
    kategoriId,
    harga,
    deskripsi,
    tersedia: src.tersedia === undefined ? (existing ? existing.tersedia : true) : src.tersedia === true
  };
  if (typeof src.tersedia !== 'undefined' && typeof src.tersedia !== 'boolean') {
    throw badRequest('INVALID_AVAILABILITY', 'Nilai tersedia harus boolean');
  }

  if (src.jenis === 'MAKANAN') {
    const porsi = String(src.porsi ?? '1 porsi').trim();
    const alergen = String(src.alergen ?? '-').trim();
    if (!porsi || porsi.length > 50) throw badRequest('INVALID_PORTION', 'Porsi wajib diisi (maksimal 50 karakter)');
    if (alergen.length > 100) throw badRequest('INVALID_ALLERGEN', 'Alergen maksimal 100 karakter');
    item.porsi = porsi;
    item.alergen = alergen || '-';
  } else {
    if (!UKURAN.includes(src.ukuran ?? 'SEDANG')) {
      throw badRequest('INVALID_SIZE', `Ukuran harus salah satu dari: ${UKURAN.join(', ')}`);
    }
    if (!SUHU_SAJI.includes(src.suhuSaji ?? 'DINGIN')) {
      throw badRequest('INVALID_TEMPERATURE', `Suhu saji harus salah satu dari: ${SUHU_SAJI.join(', ')}`);
    }
    item.ukuran = src.ukuran ?? 'SEDANG';
    item.suhuSaji = src.suhuSaji ?? 'DINGIN';
  }
  return item;
}

export function registerMenuRoutes(router, ctx) {
  const { store } = ctx;
  const db = () => store.data;

  // ---------- Kategori Menu (FR-MENU-03) ----------
  router.get('/api/categories', (req, res) => {
    currentUser(req);
    const categories = db().categories
      .slice()
      .sort((a, b) => a.id - b.id)
      .map((c) => ({ ...c, jumlahMenu: db().menuItems.filter((m) => m.kategoriId === c.id).length }));
    sendJson(res, 200, categories);
  });

  function validateCategory(body, existing = null) {
    const namaKategori = String((body.namaKategori ?? existing?.namaKategori ?? '')).trim();
    if (!namaKategori || namaKategori.length > 60) throw badRequest('INVALID_CATEGORY_NAME', 'Nama kategori wajib diisi (maksimal 60 karakter)');
    if (db().categories.some((c) => c.namaKategori.toLowerCase() === namaKategori.toLowerCase() && (!existing || c.id !== existing.id))) {
      throw conflict('CATEGORY_NAME_TAKEN', 'Nama kategori sudah digunakan');
    }
    const deskripsi = String(body.deskripsi ?? existing?.deskripsi ?? '').trim();
    if (deskripsi.length > 200) throw badRequest('INVALID_DESCRIPTION', 'Deskripsi kategori maksimal 200 karakter');
    return { namaKategori, deskripsi };
  }

  router.post('/api/categories', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const data = validateCategory(req.body || {});
    const category = { id: store.nextId('categories'), ...data };
    db().categories.push(category);
    store.save();
    sendJson(res, 201, category);
  });

  router.patch('/api/categories/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const category = db().categories.find((c) => c.id === Number(req.params.id));
    if (!category) throw notFound('CATEGORY_NOT_FOUND', 'Kategori tidak ditemukan');
    Object.assign(category, validateCategory(req.body || {}, category));
    store.save();
    sendJson(res, 200, category);
  });

  router.delete('/api/categories/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const idx = db().categories.findIndex((c) => c.id === Number(req.params.id));
    if (idx === -1) throw notFound('CATEGORY_NOT_FOUND', 'Kategori tidak ditemukan');
    const category = db().categories[idx];
    if (db().menuItems.some((m) => m.kategoriId === category.id)) {
      throw conflict('CATEGORY_IN_USE', 'Kategori masih digunakan oleh item menu');
    }
    db().categories.splice(idx, 1);
    store.save();
    sendJson(res, 200, { ok: true });
  });

  // ---------- Item Menu (FR-MENU-01, FR-MENU-02) ----------
  function presentMenu(item) {
    const category = db().categories.find((c) => c.id === item.kategoriId);
    return { ...item, kategoriNama: category ? category.namaKategori : '' };
  }

  router.get('/api/menu-items', (req, res) => {
    currentUser(req);
    let items = db().menuItems.slice();
    const { jenis, kategoriId, tersedia } = req.query;
    if (jenis) items = items.filter((m) => m.jenis === jenis);
    if (kategoriId) items = items.filter((m) => m.kategoriId === Number(kategoriId));
    if (tersedia === '1' || tersedia === 'true') items = items.filter((m) => m.tersedia);
    if (tersedia === '0' || tersedia === 'false') items = items.filter((m) => !m.tersedia);
    sendJson(res, 200, items.sort((a, b) => a.kategoriId - b.kategoriId || a.namaMenu.localeCompare(b.namaMenu)).map(presentMenu));
  });

  router.post('/api/menu-items', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const item = buildMenu(db(), req.body || {});
    item.id = store.nextId('menuItems');
    db().menuItems.push(item);
    store.save();
    sendJson(res, 201, presentMenu(item));
  });

  router.patch('/api/menu-items/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK', 'KASIR');
    const item = db().menuItems.find((m) => m.id === Number(req.params.id));
    if (!item) throw notFound('MENU_NOT_FOUND', 'Item menu tidak ditemukan');
    const body = req.body || {};
    if (user.peran === 'KASIR') {
      const keys = Object.keys(body);
      if (keys.length === 0 || keys.some((k) => k !== 'tersedia')) {
        throw forbidden('Kasir hanya dapat mengubah ketersediaan item menu');
      }
      if (typeof body.tersedia !== 'boolean') throw badRequest('INVALID_AVAILABILITY', 'Nilai tersedia harus boolean');
      item.tersedia = body.tersedia;
      store.save();
      sendJson(res, 200, presentMenu(item));
      return;
    }
    const updated = buildMenu(db(), body, item);
    // Bersihkan atribut khusus jenis lama agar tidak tertinggal saat jenis menu diubah.
    delete item.porsi;
    delete item.alergen;
    delete item.ukuran;
    delete item.suhuSaji;
    Object.assign(item, updated);
    store.save();
    sendJson(res, 200, presentMenu(item));
  });

  router.delete('/api/menu-items/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const id = Number(req.params.id);
    const idx = db().menuItems.findIndex((m) => m.id === id);
    if (idx === -1) throw notFound('MENU_NOT_FOUND', 'Item menu tidak ditemukan');
    db().menuItems.splice(idx, 1);
    // Hapus komposisi resep milik menu yang dihapus agar tidak menjadi data yatim.
    db().recipes = db().recipes.filter((r) => r.menuId !== id);
    store.save();
    sendJson(res, 200, { ok: true });
  });
}
