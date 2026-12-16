import { badRequest, conflict, notFound } from '../lib/errors.mjs';
import { sendJson } from '../lib/http.mjs';
import { toInt } from '../lib/util.mjs';
import { currentUser, only, requireFeature } from '../core/guards.mjs';

const FEATURE_STOK = 'pelacakanStok';
const FEATURE_RESEP = 'resepPemakaianBahan';

export function register(router, ctx) {
  const { store, config } = ctx;
  const db = () => store.data;

  const presentIngredient = (i) => ({ ...i, menipis: i.stok <= i.stokMinimum });

  function validateIngredient(body, existing = null) {
    const src = existing ? { ...existing, ...body } : { ...body };
    const kodeBahan = String(src.kodeBahan ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,12}$/.test(kodeBahan)) {
      throw badRequest('INVALID_INGREDIENT_CODE', 'Kode bahan 2-12 karakter berupa huruf, angka, atau tanda hubung');
    }
    if (db().ingredients.some((i) => i.kodeBahan === kodeBahan && (!existing || i.id !== existing.id))) {
      throw conflict('INGREDIENT_CODE_TAKEN', `Kode bahan ${kodeBahan} sudah digunakan`);
    }
    const namaBahan = String(src.namaBahan ?? '').trim();
    if (!namaBahan || namaBahan.length > 80) throw badRequest('INVALID_INGREDIENT_NAME', 'Nama bahan wajib diisi (maksimal 80 karakter)');
    const satuan = String(src.satuan ?? '').trim();
    if (!satuan || satuan.length > 15) throw badRequest('INVALID_UNIT', 'Satuan wajib diisi (maksimal 15 karakter)');
    const stok = toInt(src.stok);
    if (!Number.isInteger(stok) || stok < 0) throw badRequest('INVALID_STOCK', 'Stok harus bilangan bulat >= 0');
    const stokMinimum = toInt(src.stokMinimum);
    if (!Number.isInteger(stokMinimum) || stokMinimum < 0) throw badRequest('INVALID_MIN_STOCK', 'Stok minimum harus bilangan bulat >= 0');
    return { kodeBahan, namaBahan, satuan, stok, stokMinimum };
  }

  // ---------- Bahan baku (FR-INV-01, FR-INV-02) ----------
  router.get('/api/ingredients', (req, res) => {
    currentUser(req);
    requireFeature(ctx, FEATURE_STOK);
    const items = db().ingredients.slice().sort((a, b) => a.kodeBahan.localeCompare(b.kodeBahan)).map(presentIngredient);
    sendJson(res, 200, items);
  });

  router.post('/api/ingredients', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    requireFeature(ctx, FEATURE_STOK);
    const data = validateIngredient(req.body || {});
    const ingredient = { id: store.nextId('ingredients'), ...data };
    db().ingredients.push(ingredient);
    store.save();
    sendJson(res, 201, presentIngredient(ingredient));
  });

  router.patch('/api/ingredients/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    requireFeature(ctx, FEATURE_STOK);
    const ingredient = db().ingredients.find((i) => i.id === Number(req.params.id));
    if (!ingredient) throw notFound('INGREDIENT_NOT_FOUND', 'Bahan baku tidak ditemukan');
    Object.assign(ingredient, validateIngredient(req.body || {}, ingredient));
    store.save();
    sendJson(res, 200, presentIngredient(ingredient));
  });

  router.delete('/api/ingredients/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    requireFeature(ctx, FEATURE_STOK);
    const id = Number(req.params.id);
    const idx = db().ingredients.findIndex((i) => i.id === id);
    if (idx === -1) throw notFound('INGREDIENT_NOT_FOUND', 'Bahan baku tidak ditemukan');
    if (db().recipes.some((r) => r.bahanId === id)) {
      throw conflict('INGREDIENT_IN_USE', 'Bahan baku masih digunakan pada resep menu');
    }
    if (db().purchases.some((p) => p.items.some((it) => it.bahanId === id))) {
      throw conflict('INGREDIENT_IN_USE', 'Bahan baku memiliki riwayat pembelian dan tidak dapat dihapus');
    }
    db().ingredients.splice(idx, 1);
    store.save();
    sendJson(res, 200, { ok: true });
  });

  // ---------- Resep (FR-RCP-01) ----------
  function presentRecipe(menuId) {
    const rows = db().recipes.filter((r) => r.menuId === menuId);
    const items = rows.map((r) => {
      const bahan = db().ingredients.find((i) => i.id === r.bahanId);
      return {
        id: r.id,
        bahanId: r.bahanId,
        kodeBahan: bahan ? bahan.kodeBahan : '',
        namaBahan: bahan ? bahan.namaBahan : '(terhapus)',
        satuan: bahan ? bahan.satuan : '',
        takaran: r.takaran,
        stok: bahan ? bahan.stok : 0
      };
    });
    return { menuId, items };
  }

  router.get('/api/menu-items/:id/recipe', (req, res) => {
    currentUser(req);
    requireFeature(ctx, FEATURE_RESEP);
    const menuId = Number(req.params.id);
    if (!db().menuItems.some((m) => m.id === menuId)) throw notFound('MENU_NOT_FOUND', 'Item menu tidak ditemukan');
    sendJson(res, 200, presentRecipe(menuId));
  });

  router.put('/api/menu-items/:id/recipe', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    requireFeature(ctx, FEATURE_RESEP);
    const menuId = Number(req.params.id);
    if (!db().menuItems.some((m) => m.id === menuId)) throw notFound('MENU_NOT_FOUND', 'Item menu tidak ditemukan');
    const items = req.body?.items;
    if (!Array.isArray(items)) throw badRequest('INVALID_RECIPE', 'Properti items harus berupa array');
    const seen = new Set();
    const cleaned = items.map((raw, idx) => {
      const bahanId = toInt(raw?.bahanId);
      if (!Number.isInteger(bahanId) || !db().ingredients.some((i) => i.id === bahanId)) {
        throw badRequest('INGREDIENT_NOT_FOUND', `Bahan pada baris ke-${idx + 1} tidak ditemukan`);
      }
      if (seen.has(bahanId)) throw badRequest('DUPLICATE_INGREDIENT', 'Bahan yang sama tidak boleh muncul lebih dari sekali dalam satu resep');
      seen.add(bahanId);
      const takaran = Number(raw?.takaran);
      if (!Number.isFinite(takaran) || takaran <= 0 || takaran > 1000000) {
        throw badRequest('INVALID_QUANTITY', `Takaran pada baris ke-${idx + 1} harus angka lebih dari 0`);
      }
      return { bahanId, takaran };
    });
    db().recipes = db().recipes.filter((r) => r.menuId !== menuId);
    for (const row of cleaned) {
      db().recipes.push({ id: store.nextId('recipes'), menuId, bahanId: row.bahanId, takaran: row.takaran });
    }
    store.save();
    sendJson(res, 200, presentRecipe(menuId));
  });

  // Service pemakaian bahan saat item mulai disiapkan (FR-RCP-02).
  if (config.isEnabled(FEATURE_STOK) && config.isEnabled(FEATURE_RESEP)) {
    ctx.services.inventory = {
      consumeForItem({ order, item }) {
        const rows = db().recipes.filter((r) => r.menuId === item.menuId);
        if (rows.length === 0) return { consumed: false };
        const needs = new Map();
        for (const r of rows) {
          needs.set(r.bahanId, (needs.get(r.bahanId) || 0) + r.takaran * item.jumlah);
        }
        for (const [bahanId, butuh] of needs) {
          const bahan = db().ingredients.find((i) => i.id === bahanId);
          if (!bahan) throw conflict('INSUFFICIENT_STOCK', 'Bahan baku pada resep tidak ditemukan');
          if (bahan.stok < butuh) {
            throw conflict(
              'INSUFFICIENT_STOCK',
              `Stok bahan "${bahan.namaBahan}" tidak mencukupi untuk ${item.namaMenu} (tersedia ${bahan.stok} ${bahan.satuan}, butuh ${butuh} ${bahan.satuan})`
            );
          }
        }
        for (const [bahanId, butuh] of needs) {
          const bahan = db().ingredients.find((i) => i.id === bahanId);
          bahan.stok -= butuh;
        }
        item.stokDipotong = true;
        return { consumed: true, orderId: order.id };
      }
    };
  }
}
