import { badRequest, conflict, forbidden, notFound } from '../lib/errors.mjs';
import { sendJson } from '../lib/http.mjs';
import { compactDate, dateKeyOf, isoNow, isValidDateKey, todayKey, toInt } from '../lib/util.mjs';
import { currentUser, only, requireFeature } from './guards.mjs';
import { enrichOrder } from './views.mjs';
import { syncTableStatus } from './tables.routes.mjs';

export const TIPE_LAYANAN = ['MAKAN_DI_TEMPAT', 'BAWA_PULANG'];
export const STATUS_PESANAN = ['DITERIMA', 'DISIAPKAN', 'SIAP', 'DISAJIKAN', 'SELESAI', 'DIBATALKAN'];
export const STATUS_ITEM = ['MENUNGGU', 'DISIAPKAN', 'SIAP'];

function nextOrderNumber(db, dateKey) {
  let seq = 1;
  let candidate;
  do {
    candidate = `PSN-${compactDate(dateKey)}-${String(seq).padStart(3, '0')}`;
    seq += 1;
  } while (db.orders.some((o) => o.noPesanan === candidate));
  return candidate;
}

export function registerOrderRoutes(router, ctx) {
  const { store, config } = ctx;
  const db = () => store.data;

  function getOrder(id) {
    const order = db().orders.find((o) => o.id === Number(id));
    if (!order) throw notFound('ORDER_NOT_FOUND', 'Pesanan tidak ditemukan');
    return order;
  }

  // FR-ORD-05: daftar pesanan dengan filter status & tanggal.
  router.get('/api/orders', (req, res) => {
    currentUser(req);
    let orders = db().orders.slice();
    const { status, tanggal, tipeLayanan } = req.query;
    if (status) orders = orders.filter((o) => o.status === status);
    if (tipeLayanan) orders = orders.filter((o) => o.tipeLayanan === tipeLayanan);
    if (tanggal) {
      if (!isValidDateKey(tanggal)) throw badRequest('INVALID_DATE', 'Parameter tanggal harus berformat YYYY-MM-DD');
      orders = orders.filter((o) => dateKeyOf(o.waktuPesan) === tanggal);
    }
    orders.sort((a, b) => b.id - a.id);
    sendJson(res, 200, orders.map((o) => enrichOrder(ctx, o)));
  });

  router.get('/api/orders/:id', (req, res) => {
    currentUser(req);
    sendJson(res, 200, enrichOrder(ctx, getOrder(req.params.id)));
  });

  // FR-ORD-01..04: membuat pesanan baru.
  router.post('/api/orders', (req, res) => {
    const user = currentUser(req);
    only(user, 'PRAMUSAJI', 'KASIR', 'PEMILIK');
    const b = req.body || {};

    if (!TIPE_LAYANAN.includes(b.tipeLayanan)) {
      throw badRequest('INVALID_SERVICE_TYPE', 'Tipe layanan harus MAKAN_DI_TEMPAT atau BAWA_PULANG');
    }
    if (!Array.isArray(b.items) || b.items.length === 0) {
      throw badRequest('EMPTY_ORDER', 'Pesanan harus berisi minimal satu item');
    }

    const catatan = String(b.catatan ?? '').trim();
    if (catatan.length > 300) throw badRequest('INVALID_NOTE', 'Catatan pesanan maksimal 300 karakter');

    const items = b.items.map((raw, idx) => {
      const menuId = toInt(raw?.menuId);
      const menu = db().menuItems.find((m) => m.id === menuId);
      if (!menu) throw badRequest('MENU_NOT_FOUND', `Item menu pada baris ke-${idx + 1} tidak ditemukan`);
      const jumlah = toInt(raw?.jumlah);
      if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 999) {
        throw badRequest('INVALID_QUANTITY', `Jumlah untuk "${menu.namaMenu}" harus bilangan bulat 1-999`);
      }
      if (!menu.tersedia) throw badRequest('MENU_UNAVAILABLE', `Menu "${menu.namaMenu}" sedang tidak tersedia`);
      const catatanKhusus = String(raw?.catatanKhusus ?? '').trim();
      if (catatanKhusus.length > 200) throw badRequest('INVALID_NOTE', 'Catatan khusus maksimal 200 karakter');
      return {
        menuId: menu.id,
        namaMenu: menu.namaMenu,
        jenis: menu.jenis,
        jumlah,
        hargaSatuan: menu.harga,
        catatanKhusus,
        subtotal: menu.harga * jumlah
      };
    });

    // Meja (FR-ORD-03)
    let mejaId = null;
    if (b.tipeLayanan === 'MAKAN_DI_TEMPAT') {
      mejaId = toInt(b.mejaId);
      const meja = db().tables.find((t) => t.id === mejaId);
      if (!Number.isInteger(mejaId) || !meja) throw badRequest('TABLE_REQUIRED', 'Pesanan makan di tempat wajib memilih meja yang valid');
      if (meja.status !== 'KOSONG') throw conflict('TABLE_OCCUPIED', `Meja ${meja.noMeja} sedang terisi`);
    }

    // Pelanggan (FR-CUS-02 / FR-ORD-01)
    let pelangganId = null;
    if (b.pelangganId !== undefined && b.pelangganId !== null && b.pelangganId !== '') {
      requireFeature(ctx, 'pelangganTerdaftar');
      pelangganId = toInt(b.pelangganId);
      const pelanggan = db().customers.find((c) => c.id === pelangganId);
      if (!Number.isInteger(pelangganId) || !pelanggan) throw badRequest('CUSTOMER_NOT_FOUND', 'Pelanggan terdaftar tidak ditemukan');
    }

    const subtotal = items.reduce((sum, it) => sum + it.subtotal, 0);

    // Promosi (FR-PRO-02)
    let promosi = null;
    let diskon = 0;
    const kodePromoInput = typeof b.kodePromo === 'string' ? b.kodePromo.trim() : '';
    if (kodePromoInput) {
      if (!ctx.services.promotions) {
        throw badRequest('PROMO_NOT_AVAILABLE', 'Fitur promosi tidak aktif pada produk ini');
      }
      if (!pelangganId) throw badRequest('PROMO_REQUIRES_CUSTOMER', 'Promo hanya dapat digunakan untuk pelanggan terdaftar');
      const result = ctx.services.promotions.applyPromo({ kodePromo: kodePromoInput, subtotal });
      promosi = result.promo;
      diskon = result.diskon;
    }

    const totalHarga = Math.max(0, subtotal - diskon);
    const waktuPesan = isoNow();
    const order = {
      id: store.nextId('orders'),
      noPesanan: nextOrderNumber(db(), dateKeyOf(waktuPesan)),
      waktuPesan,
      tipeLayanan: b.tipeLayanan,
      status: 'DITERIMA',
      catatan,
      pelangganId,
      mejaId,
      promosiId: promosi ? promosi.id : null,
      kodePromo: promosi ? promosi.kodePromo : null,
      pramusajiId: user.id,
      items: items.map((it) => ({
        id: store.nextId('orderItems'),
        ...it,
        statusItem: 'MENUNGGU',
        stafId: null,
        stokDipotong: false,
        mulaiDisiapkanPada: null,
        siapPada: null
      })),
      subtotal,
      diskon,
      totalHarga,
      riwayat: [{ waktu: waktuPesan, status: 'DITERIMA', olehUserId: user.id }]
    };

    db().orders.push(order);
    if (mejaId) {
      const meja = db().tables.find((t) => t.id === mejaId);
      meja.status = 'TERISI';
    }
    store.save();
    sendJson(res, 201, enrichOrder(ctx, order));
  });

  // FR-PRP-01, FR-PRP-03, FR-RCP-02: memproses status item pesanan.
  router.post('/api/orders/:id/items/:itemId/status', (req, res) => {
    const user = currentUser(req);
    only(user, 'BARISTA', 'STAF_DAPUR', 'KASIR', 'PEMILIK');
    const order = getOrder(req.params.id);
    if (['SELESAI', 'DIBATALKAN'].includes(order.status)) {
      throw conflict('ORDER_CLOSED', `Pesanan berstatus ${order.status} tidak dapat diubah`);
    }
    const item = order.items.find((it) => it.id === Number(req.params.itemId));
    if (!item) throw notFound('ORDER_ITEM_NOT_FOUND', 'Item pesanan tidak ditemukan');
    if (user.peran === 'BARISTA' && item.jenis !== 'MINUMAN') {
      throw forbidden('Barista hanya dapat memproses item minuman');
    }
    if (user.peran === 'STAF_DAPUR' && item.jenis !== 'MAKANAN') {
      throw forbidden('Staf dapur hanya dapat memproses item makanan');
    }
    const target = req.body?.status;
    const now = isoNow();

    if (target === 'DISIAPKAN') {
      if (item.statusItem !== 'MENUNGGU') {
        throw conflict('INVALID_ITEM_TRANSITION', `Item "${item.namaMenu}" berstatus ${item.statusItem} tidak dapat mulai disiapkan`);
      }
      if (ctx.services.inventory && !item.stokDipotong) {
        ctx.services.inventory.consumeForItem({ order, item, waktu: now });
      }
      item.statusItem = 'DISIAPKAN';
      item.stafId = user.id;
      item.mulaiDisiapkanPada = now;
      if (order.status === 'DITERIMA') {
        order.status = 'DISIAPKAN';
        order.riwayat.push({ waktu: now, status: 'DISIAPKAN', olehUserId: user.id });
      }
    } else if (target === 'SIAP') {
      if (item.statusItem !== 'DISIAPKAN') {
        throw conflict('INVALID_ITEM_TRANSITION', `Item "${item.namaMenu}" harus berstatus DISIAPKAN sebelum ditandai SIAP`);
      }
      item.statusItem = 'SIAP';
      item.stafId = user.id;
      item.siapPada = now;
      if (order.items.every((it) => it.statusItem === 'SIAP') && ['DITERIMA', 'DISIAPKAN'].includes(order.status)) {
        order.status = 'SIAP';
        order.riwayat.push({ waktu: now, status: 'SIAP', olehUserId: user.id });
      }
    } else {
      throw badRequest('INVALID_ITEM_STATUS', 'Status item harus DISIAPKAN atau SIAP');
    }
    store.save();
    sendJson(res, 200, enrichOrder(ctx, order));
  });

  // FR-PRP-04, FR-PRP-05, FR-ORD-04: transisi status pesanan.
  router.post('/api/orders/:id/status', (req, res) => {
    const user = currentUser(req);
    only(user, 'PRAMUSAJI', 'KASIR', 'PEMILIK');
    const order = getOrder(req.params.id);
    const target = req.body?.status;
    const now = isoNow();

    if (target === 'DISAJIKAN') {
      if (order.status !== 'SIAP') {
        throw conflict('INVALID_TRANSITION', `Pesanan berstatus ${order.status} belum dapat disajikan`);
      }
      order.status = 'DISAJIKAN';
      order.riwayat.push({ waktu: now, status: 'DISAJIKAN', olehUserId: user.id });
    } else if (target === 'SELESAI') {
      // FR-PRP-05: hanya Kasir dan Pemilik yang dapat menyelesaikan pesanan.
      only(user, 'KASIR', 'PEMILIK');
      if (order.status !== 'DISAJIKAN') {
        throw conflict('INVALID_TRANSITION', `Pesanan berstatus ${order.status} belum dapat diselesaikan`);
      }
      const payment = db().payments.find((p) => p.pesananId === order.id);
      if (!payment) throw conflict('ORDER_NOT_PAID', 'Pesanan belum dibayar');
      order.status = 'SELESAI';
      order.riwayat.push({ waktu: now, status: 'SELESAI', olehUserId: user.id });
      syncTableStatus(db(), order.mejaId);
    } else if (target === 'DIBATALKAN') {
      if (!['DITERIMA', 'DISIAPKAN'].includes(order.status)) {
        throw conflict('INVALID_TRANSITION', `Pesanan berstatus ${order.status} tidak dapat dibatalkan`);
      }
      const alasan = String(req.body?.alasan ?? '').trim();
      if (!alasan) throw badRequest('CANCEL_REASON_REQUIRED', 'Alasan pembatalan wajib diisi');
      if (alasan.length > 200) throw badRequest('INVALID_REASON', 'Alasan pembatalan maksimal 200 karakter');
      order.status = 'DIBATALKAN';
      order.alasanPembatalan = alasan;
      order.riwayat.push({ waktu: now, status: 'DIBATALKAN', olehUserId: user.id, keterangan: alasan });
      syncTableStatus(db(), order.mejaId);
    } else {
      throw badRequest('INVALID_TARGET_STATUS', 'Status tujuan harus DISAJIKAN, SELESAI, atau DIBATALKAN');
    }
    store.save();
    sendJson(res, 200, enrichOrder(ctx, order));
  });
}
