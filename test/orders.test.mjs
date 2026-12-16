import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startServer, loggedIn, domainHelpers } from './helpers.mjs';

describe('Pemesanan (FR-ORD-01..FR-ORD-05)', () => {
  let srv;
  let pemilik;
  let kasir;
  let pramusaji;

  before(async () => {
    srv = await startServer({ product: 'kopipro' });
    pemilik = await loggedIn(srv.base, 'pemilik');
    kasir = await loggedIn(srv.base, 'kasir');
    pramusaji = await loggedIn(srv.base, 'pramusaji');
  });
  after(async () => { await srv.close(); });

  it('FR-ORD-01: server menghitung subtotal, diskon, dan totalHarga dari harga menu (mengabaikan harga dari klien)', async () => {
    const h = domainHelpers(pramusaji);
    const susu = await h.menuByKode('KP-03'); // 25.000
    const croissant = await h.menuByKode('KP-10'); // 22.000 (MAKANAN)
    const r = await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG',
      catatan: 'Ambil jam 10',
      items: [
        { menuId: susu.id, jumlah: 2, catatanKhusus: 'Gula dikurangi', hargaSatuan: 1, subtotal: 1 },
        { menuId: croissant.id, jumlah: 1, hargaSatuan: 0 }
      ]
    });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    const o = r.data;
    assert.equal(o.subtotal, 2 * 25000 + 22000);
    assert.equal(o.diskon, 0);
    assert.equal(o.totalHarga, 72000);
    assert.equal(o.status, 'DITERIMA');
    assert.equal(o.tipeLayanan, 'BAWA_PULANG');
    assert.equal(o.catatan, 'Ambil jam 10');
    assert.equal(o.pramusajiNama, 'Andi Pratama');
    assert.equal(o.pelanggan, null);
    assert.equal(o.meja, null);
    assert.equal(o.lunas, false);
    assert.equal(o.items.length, 2);
    const itemSusu = o.items.find((it) => it.menuId === susu.id);
    assert.equal(itemSusu.jumlah, 2);
    assert.equal(itemSusu.hargaSatuan, 25000);
    assert.equal(itemSusu.subtotal, 50000);
    assert.equal(itemSusu.catatanKhusus, 'Gula dikurangi');
    assert.equal(itemSusu.statusItem, 'MENUNGGU');
    assert.equal(itemSusu.jenis, 'MINUMAN');
    assert.equal(itemSusu.stafId, null);
    const itemMakan = o.items.find((it) => it.menuId === croissant.id);
    assert.equal(itemMakan.jenis, 'MAKANAN');
    assert.equal(itemMakan.subtotal, 22000);
  });

  it('FR-ORD-01: validasi payload pesanan (item kosong, menu tidak ada, jumlah tidak valid, catatan terlalu panjang)', async () => {
    const h = domainHelpers(pramusaji);
    const menu = await h.menuByKode('KP-01');
    const cases = [
      [{ tipeLayanan: 'BAWA_PULANG', items: [] }, 'EMPTY_ORDER'],
      [{ tipeLayanan: 'ANTAR', items: [{ menuId: menu.id, jumlah: 1 }] }, 'INVALID_SERVICE_TYPE'],
      [{ tipeLayanan: 'BAWA_PULANG', items: [{ menuId: 99999, jumlah: 1 }] }, 'MENU_NOT_FOUND'],
      [{ tipeLayanan: 'BAWA_PULANG', items: [{ menuId: menu.id, jumlah: 0 }] }, 'INVALID_QUANTITY'],
      [{ tipeLayanan: 'BAWA_PULANG', items: [{ menuId: menu.id, jumlah: 1.5 }] }, 'INVALID_QUANTITY'],
      [{ tipeLayanan: 'BAWA_PULANG', items: [{ menuId: menu.id, jumlah: 1000 }] }, 'INVALID_QUANTITY'],
      [{ tipeLayanan: 'BAWA_PULANG', catatan: 'x'.repeat(301), items: [{ menuId: menu.id, jumlah: 1 }] }, 'INVALID_NOTE'],
      [{ tipeLayanan: 'BAWA_PULANG', items: [{ menuId: menu.id, jumlah: 1, catatanKhusus: 'x'.repeat(201) }] }, 'INVALID_NOTE'],
      [{ tipeLayanan: 'BAWA_PULANG', pelangganId: 9999, items: [{ menuId: menu.id, jumlah: 1 }] }, 'CUSTOMER_NOT_FOUND']
    ];
    for (const [body, code] of cases) {
      const r = await pramusaji.post('/api/orders', body);
      assert.equal(r.status, 400, `${code}: ${r.status} ${JSON.stringify(r.data)}`);
      assert.equal(r.data.error, code);
    }
    // Jumlah item yang sama pada dua baris tetap diperbolehkan dan dijumlahkan pada subtotal.
    const dup = await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', items: [{ menuId: menu.id, jumlah: 1 }, { menuId: menu.id, jumlah: 2 }]
    });
    assert.equal(dup.status, 201);
    assert.equal(dup.data.subtotal, 3 * 18000);
  });

  it('FR-ORD-02: nomor pesanan berurutan per hari dengan format PSN-YYYYMMDD-NNN dan status awal DITERIMA', async () => {
    const h = domainHelpers(kasir);
    const first = await h.createTakeawayOrder('KP-01', 1);
    const second = await h.createTakeawayOrder('KP-01', 1);
    assert.match(first.noPesanan, /^PSN-\d{8}-\d{3}$/);
    assert.match(second.noPesanan, /^PSN-\d{8}-\d{3}$/);
    assert.equal(first.noPesanan.slice(0, 12), second.noPesanan.slice(0, 12));
    const seq1 = Number(first.noPesanan.slice(-3));
    const seq2 = Number(second.noPesanan.slice(-3));
    assert.equal(seq2, seq1 + 1);
    assert.equal(first.status, 'DITERIMA');
    assert.equal(first.riwayat.length, 1);
    assert.equal(first.riwayat[0].status, 'DITERIMA');
    assert.ok(first.waktuPesan);
    // Hari ini sudah ada 1 pesanan demo (DITERIMA) → nomor baru melanjutkan urutan.
    const today = first.noPesanan.slice(4, 12);
    const all = (await kasir.get('/api/orders')).data;
    const todayOrders = all.filter((o) => o.noPesanan.includes(`-${today}-`));
    const numbers = todayOrders.map((o) => o.noPesanan).sort();
    assert.equal(new Set(numbers).size, numbers.length, 'nomor pesanan harian harus unik');
    assert.ok(numbers.includes(first.noPesanan) && numbers.includes(second.noPesanan));
  });

  it('FR-ORD-03: pesanan makan di tempat wajib memilih meja KOSONG dan mengubah meja menjadi TERISI', async () => {
    const h = domainHelpers(pramusaji);
    const table = await h.freeTable();
    const menu = await h.menuByKode('KP-03');
    const missing = await pramusaji.post('/api/orders', { tipeLayanan: 'MAKAN_DI_TEMPAT', items: [{ menuId: menu.id, jumlah: 1 }] });
    assert.equal(missing.status, 400);
    assert.equal(missing.data.error, 'TABLE_REQUIRED');
    const bad = await pramusaji.post('/api/orders', { tipeLayanan: 'MAKAN_DI_TEMPAT', mejaId: 9999, items: [{ menuId: menu.id, jumlah: 1 }] });
    assert.equal(bad.status, 400);
    assert.equal(bad.data.error, 'TABLE_REQUIRED');

    const created = await pramusaji.post('/api/orders', {
      tipeLayanan: 'MAKAN_DI_TEMPAT', mejaId: table.id, items: [{ menuId: menu.id, jumlah: 1 }]
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.meja.id, table.id);
    assert.equal(created.data.meja.noMeja, table.noMeja);
    let t = (await pramusaji.get('/api/tables')).data.find((x) => x.id === table.id);
    assert.equal(t.status, 'TERISI');
    assert.equal(t.pesananAktif.id, created.data.id);

    const again = await pramusaji.post('/api/orders', {
      tipeLayanan: 'MAKAN_DI_TEMPAT', mejaId: table.id, items: [{ menuId: menu.id, jumlah: 1 }]
    });
    assert.equal(again.status, 409);
    assert.equal(again.data.error, 'TABLE_OCCUPIED');

    // Meja seed 03 berstatus TERISI juga ditolak.
    const tables = (await pramusaji.get('/api/tables')).data;
    const meja03 = tables.find((x) => x.noMeja === '03');
    assert.equal(meja03.status, 'TERISI');
    const occupiedSeed = await pramusaji.post('/api/orders', {
      tipeLayanan: 'MAKAN_DI_TEMPAT', mejaId: meja03.id, items: [{ menuId: menu.id, jumlah: 1 }]
    });
    assert.equal(occupiedSeed.status, 409);
    assert.equal(occupiedSeed.data.error, 'TABLE_OCCUPIED');
    void pemilik;
  });

  it('FR-ORD-04: pembatalan hanya untuk status DITERIMA/DISIAPKAN, wajib alasan, mengosongkan meja, dan dikecualikan dari laporan', async () => {
    const h = domainHelpers(pramusaji);
    const table = await h.freeTable();
    const menuMin = await h.menuByKode('KP-01');
    const menuMak = await h.menuByKode('KP-10');
    const order = (await pramusaji.post('/api/orders', {
      tipeLayanan: 'MAKAN_DI_TEMPAT', mejaId: table.id, items: [{ menuId: menuMin.id, jumlah: 1 }, { menuId: menuMak.id, jumlah: 1 }]
    })).data;

    const noReason = await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'DIBATALKAN', alasan: '   ' });
    assert.equal(noReason.status, 400);
    assert.equal(noReason.data.error, 'CANCEL_REASON_REQUIRED');
    const tooLong = await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'DIBATALKAN', alasan: 'x'.repeat(201) });
    assert.equal(tooLong.status, 400);
    assert.equal(tooLong.data.error, 'INVALID_REASON');

    // Mulai satu item → pesanan DISIAPKAN, pembatalan masih diizinkan.
    const itemMin = order.items.find((it) => it.jenis === 'MINUMAN');
    assert.equal((await kasir.post(`/api/orders/${order.id}/items/${itemMin.id}/status`, { status: 'DISIAPKAN' })).status, 200);
    const cancelled = await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'DIBATALKAN', alasan: 'Pelanggan meninggalkan meja' });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.data.status, 'DIBATALKAN');
    assert.equal(cancelled.data.alasanPembatalan, 'Pelanggan meninggalkan meja');
    assert.equal((await pramusaji.get('/api/tables')).data.find((x) => x.id === table.id).status, 'KOSONG');
    // Pembayaran untuk pesanan batal ditolak.
    const pay = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI', uangDiterima: 100000 });
    assert.equal(pay.status, 409);
    assert.equal(pay.data.error, 'ORDER_CANCELLED');
    // Pembatalan kedua kalinya ditolak.
    const twice = await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'DIBATALKAN', alasan: 'Lagi' });
    assert.equal(twice.status, 409);
    assert.equal(twice.data.error, 'INVALID_TRANSITION');

    // Pesanan yang sudah SIAP tidak dapat dibatalkan.
    const order2 = (await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', items: [{ menuId: menuMin.id, jumlah: 1 }]
    })).data;
    const only = order2.items[0];
    await kasir.post(`/api/orders/${order2.id}/items/${only.id}/status`, { status: 'DISIAPKAN' });
    await kasir.post(`/api/orders/${order2.id}/items/${only.id}/status`, { status: 'SIAP' });
    const late = await pramusaji.post(`/api/orders/${order2.id}/status`, { status: 'DIBATALKAN', alasan: 'Terlambat' });
    assert.equal(late.status, 409);
    assert.equal(late.data.error, 'INVALID_TRANSITION');
    const badTarget = await pramusaji.post(`/api/orders/${order2.id}/status`, { status: 'DITERIMA' });
    assert.equal(badTarget.status, 400);
    assert.equal(badTarget.data.error, 'INVALID_TARGET_STATUS');

    // Laporan: pesanan batal tetap terdaftar, tetapi tidak dihitung pendapatan/diskon.
    const today = order.noPesanan.slice(4, 12);
    const tanggal = `${today.slice(0, 4)}-${today.slice(4, 6)}-${today.slice(6, 8)}`;
    const report = (await pemilik.get(`/api/reports/sales?from=${tanggal}&to=${tanggal}`)).data;
    const row = report.daftarPesanan.find((o) => o.noPesanan === order.noPesanan);
    assert.ok(row);
    assert.equal(row.status, 'DIBATALKAN');
    assert.equal(row.totalBayar, 0);
    assert.ok(report.ringkasan.jumlahPesananBatal >= 1);
    const totalDibatalkan = report.daftarPesanan.filter((o) => o.status === 'DIBATALKAN').reduce((s, o) => s + o.totalHarga, 0);
    assert.equal(report.ringkasan.pendapatan, report.daftarPesanan.filter((o) => o.status !== 'DIBATALKAN').reduce((s, o) => s + o.totalBayar, 0));
    assert.ok(totalDibatalkan > 0);
  });

  it('FR-ORD-05: daftar pesanan mendukung filter status, tanggal, tipe layanan, dan detail memuat info pembayaran', async () => {
    const all = (await pramusaji.get('/api/orders')).data;
    assert.ok(all.length >= 4);
    assert.ok(all.every((o) => Array.isArray(o.items) && o.status && o.noPesanan));
    // Urut terbaru lebih dulu.
    for (let i = 1; i < all.length; i += 1) assert.ok(all[i - 1].id > all[i].id);

    const selesai = (await pramusaji.get('/api/orders?status=SELESAI')).data;
    assert.ok(selesai.length >= 2);
    assert.ok(selesai.every((o) => o.status === 'SELESAI' && o.lunas && o.payment));
    const dineIn = (await pramusaji.get('/api/orders?tipeLayanan=MAKAN_DI_TEMPAT')).data;
    assert.ok(dineIn.every((o) => o.tipeLayanan === 'MAKAN_DI_TEMPAT' && o.meja));
    const takeaway = (await pramusaji.get('/api/orders?tipeLayanan=BAWA_PULANG')).data;
    assert.ok(takeaway.length >= 1 && takeaway.every((o) => o.tipeLayanan === 'BAWA_PULANG' && o.meja === null));

    const today = all[0].noPesanan.slice(4, 12);
    const tanggal = `${today.slice(0, 4)}-${today.slice(4, 6)}-${today.slice(6, 8)}`;
    const hariIni = (await pramusaji.get(`/api/orders?tanggal=${tanggal}`)).data;
    assert.ok(hariIni.length >= 2);
    assert.ok((await pramusaji.get('/api/orders?tanggal=2020-01-01')).data.length === 0);
    assert.equal((await pramusaji.get('/api/orders?tanggal=16-12-2026')).status, 400);

    const paidOrder = selesai[0];
    const detail = await pramusaji.get(`/api/orders/${paidOrder.id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.id, paidOrder.id);
    assert.equal(detail.data.payment.noStruk, paidOrder.payment.noStruk);
    assert.equal(detail.data.payment.jenis, 'TUNAI');
    assert.equal(detail.data.payment.kembalian, detail.data.payment.uangDiterima - detail.data.payment.totalBayar);
    assert.ok(detail.data.pelanggan || detail.data.pelanggan === null);
    assert.equal((await pramusaji.get('/api/orders/99999')).status, 404);
    assert.equal((await pramusaji.get('/api/orders/99999')).data.error, 'ORDER_NOT_FOUND');
    void kasir;
  });
});

describe('Penyiapan pesanan (FR-PRP-01..FR-PRP-05)', () => {
  let srv;
  let pemilik;
  let kasir;
  let pramusaji;
  let barista;
  let dapur;

  before(async () => {
    srv = await startServer({ product: 'kopipro' });
    pemilik = await loggedIn(srv.base, 'pemilik');
    kasir = await loggedIn(srv.base, 'kasir');
    pramusaji = await loggedIn(srv.base, 'pramusaji');
    barista = await loggedIn(srv.base, 'barista');
    dapur = await loggedIn(srv.base, 'dapur');
  });
  after(async () => { await srv.close(); });

  async function createMixedOrder() {
    const h = domainHelpers(pramusaji);
    const min = await h.menuByKode('KP-03');
    const mak = await h.menuByKode('KP-10');
    const r = await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG',
      items: [{ menuId: min.id, jumlah: 1, catatanKhusus: 'Less ice' }, { menuId: mak.id, jumlah: 2 }]
    });
    assert.equal(r.status, 201);
    return r.data;
  }
  const itemOf = (order, jenis) => order.items.find((it) => it.jenis === jenis);

  it('FR-PRP-01: item berpindah MENUNGGU → DISIAPKAN → SIAP; Barista hanya minuman, Staf Dapur hanya makanan', async () => {
    const baristaId = (await barista.get('/api/auth/me')).data.user.id;
    const dapurId = (await dapur.get('/api/auth/me')).data.user.id;
    const order = await createMixedOrder();
    const min = itemOf(order, 'MINUMAN');
    const mak = itemOf(order, 'MAKANAN');

    // Salah jenis → 403.
    const salah1 = await barista.post(`/api/orders/${order.id}/items/${mak.id}/status`, { status: 'DISIAPKAN' });
    assert.equal(salah1.status, 403);
    assert.equal((await dapur.post(`/api/orders/${order.id}/items/${min.id}/status`, { status: 'DISIAPKAN' })).status, 403);

    // Transisi tidak sah: langsung SIAP dari MENUNGGU.
    const skip = await barista.post(`/api/orders/${order.id}/items/${min.id}/status`, { status: 'SIAP' });
    assert.equal(skip.status, 409);
    assert.equal(skip.data.error, 'INVALID_ITEM_TRANSITION');
    const badStatus = await barista.post(`/api/orders/${order.id}/items/${min.id}/status`, { status: 'MATANG' });
    assert.equal(badStatus.status, 400);
    assert.equal(badStatus.data.error, 'INVALID_ITEM_STATUS');

    const started = await barista.post(`/api/orders/${order.id}/items/${min.id}/status`, { status: 'DISIAPKAN' });
    assert.equal(started.status, 200);
    const minStarted = started.data.items.find((it) => it.id === min.id);
    assert.equal(minStarted.statusItem, 'DISIAPKAN');
    assert.equal(minStarted.stafId, baristaId);
    assert.ok(minStarted.mulaiDisiapkanPada);
    // Mengulang DISIAPKAN pada item yang sama → 409.
    assert.equal((await barista.post(`/api/orders/${order.id}/items/${min.id}/status`, { status: 'DISIAPKAN' })).status, 409);

    const ready = await barista.post(`/api/orders/${order.id}/items/${min.id}/status`, { status: 'SIAP' });
    assert.equal(ready.status, 200);
    assert.equal(ready.data.items.find((it) => it.id === min.id).statusItem, 'SIAP');
    assert.ok(ready.data.items.find((it) => it.id === min.id).siapPada);
    // SIAP tidak dapat diubah lagi.
    assert.equal((await barista.post(`/api/orders/${order.id}/items/${min.id}/status`, { status: 'DISIAPKAN' })).status, 409);
    // Item makanan masih MENUNGGU, diproses Staf Dapur.
    const makStarted = await dapur.post(`/api/orders/${order.id}/items/${mak.id}/status`, { status: 'DISIAPKAN' });
    assert.equal(makStarted.status, 200);
    const makStartedItem = makStarted.data.items.find((it) => it.id === mak.id);
    assert.equal(makStartedItem.statusItem, 'DISIAPKAN');
    assert.equal(makStartedItem.stafId, dapurId);
    // Kasir & Pemilik boleh memproses jenis apa pun.
    assert.equal((await kasir.post(`/api/orders/${order.id}/items/${mak.id}/status`, { status: 'SIAP' })).status, 200);
    // Item tidak ditemukan.
    assert.equal((await barista.post(`/api/orders/${order.id}/items/99999/status`, { status: 'DISIAPKAN' })).status, 404);
    void pemilik;
  });

  it('FR-PRP-03: pesanan otomatis DITERIMA → DISIAPKAN saat item pertama dimulai dan → SIAP saat semua item SIAP', async () => {
    const order = await createMixedOrder();
    assert.equal(order.status, 'DITERIMA');
    const min = itemOf(order, 'MINUMAN');
    const mak = itemOf(order, 'MAKANAN');

    const r1 = await barista.post(`/api/orders/${order.id}/items/${min.id}/status`, { status: 'DISIAPKAN' });
    assert.equal(r1.data.status, 'DISIAPKAN');
    assert.deepEqual(r1.data.riwayat.map((x) => x.status), ['DITERIMA', 'DISIAPKAN']);

    const r2 = await barista.post(`/api/orders/${order.id}/items/${min.id}/status`, { status: 'SIAP' });
    assert.equal(r2.data.status, 'DISIAPKAN', 'masih ada item lain yang belum siap');

    const r3 = await dapur.post(`/api/orders/${order.id}/items/${mak.id}/status`, { status: 'DISIAPKAN' });
    assert.equal(r3.data.status, 'DISIAPKAN');
    const r4 = await dapur.post(`/api/orders/${order.id}/items/${mak.id}/status`, { status: 'SIAP' });
    assert.equal(r4.data.status, 'SIAP');
    assert.deepEqual(r4.data.riwayat.map((x) => x.status), ['DITERIMA', 'DISIAPKAN', 'SIAP']);

    // Pesanan SIAP tidak dapat diproses itemnya lagi.
    const closed = await barista.post(`/api/orders/${order.id}/items/${min.id}/status`, { status: 'SIAP' });
    assert.equal(closed.status, 409);

    // Pesanan satu item: mulai → DISIAPKAN, siap → SIAP.
    const single = await domainHelpers(pramusaji).createTakeawayOrder('KP-01', 1);
    const it = single.items[0];
    const s1 = await barista.post(`/api/orders/${single.id}/items/${it.id}/status`, { status: 'DISIAPKAN' });
    assert.equal(s1.data.status, 'DISIAPKAN');
    const s2 = await barista.post(`/api/orders/${single.id}/items/${it.id}/status`, { status: 'SIAP' });
    assert.equal(s2.data.status, 'SIAP');
  });

  it('FR-PRP-02: papan penyiapan memuat pesanan DITERIMA/DISIAPKAN/SIAP dan UI memperbarui otomatis ≤ 3 detik dengan urutan terlama dulu', async () => {
    // Data API yang dikonsumsi papan penyiapan.
    const all = (await barista.get('/api/orders')).data;
    const board = all.filter((o) => ['DITERIMA', 'DISIAPKAN', 'SIAP'].includes(o.status));
    assert.ok(board.length >= 2);
    for (const o of board) assert.ok(Array.isArray(o.items) && o.items.every((it) => ['MENUNGGU', 'DISIAPKAN', 'SIAP'].includes(it.statusItem)));
    // Item demo yang belum diproses tersedia di papan.
    const incoming = board.find((o) => o.status === 'DITERIMA');
    assert.ok(incoming, 'harus ada pesanan DITERIMA pada data demo');
    assert.ok(incoming.items.some((it) => it.statusItem === 'MENUNGGU'));

    const src = fs.readFileSync(path.join(process.cwd(), 'public', 'js', 'pages', 'prep.js'), 'utf8');
    assert.match(src, /const POLL_MS = 3000;/);
    assert.match(src, /setInterval\(/);
    assert.match(src, /clearInterval\(timer\)/);
    assert.match(src, /document\.hidden/);
    assert.match(src, /\['DITERIMA', 'DISIAPKAN', 'SIAP'\]/);
    assert.match(src, /sort\(\(a, b\) => a\.waktuPesan\.localeCompare\(b\.waktuPesan\)/);
    assert.match(src, /ctx\.onCleanup/);
  });

  it('FR-PRP-04: hanya Pramusaji/Kasir/Pemilik yang dapat menyajikan pesanan berstatus SIAP', async () => {
    const order = await domainHelpers(pramusaji).createTakeawayOrder('KP-01', 1);
    const it = order.items[0];
    // Belum SIAP → 409.
    const tooEarly = await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'DISAJIKAN' });
    assert.equal(tooEarly.status, 409);
    assert.equal(tooEarly.data.error, 'INVALID_TRANSITION');
    await barista.post(`/api/orders/${order.id}/items/${it.id}/status`, { status: 'DISIAPKAN' });
    await barista.post(`/api/orders/${order.id}/items/${it.id}/status`, { status: 'SIAP' });
    assert.equal((await barista.post(`/api/orders/${order.id}/status`, { status: 'DISAJIKAN' })).status, 403);
    assert.equal((await dapur.post(`/api/orders/${order.id}/status`, { status: 'DISAJIKAN' })).status, 403);
    const served = await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'DISAJIKAN' });
    assert.equal(served.status, 200);
    assert.equal(served.data.status, 'DISAJIKAN');
    assert.equal((await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'DISAJIKAN' })).status, 409);

    // Kasir dan Pemilik juga dapat menyajikan.
    for (const c of [kasir, pemilik]) {
      const o = await domainHelpers(pramusaji).createTakeawayOrder('KP-01', 1);
      const i = o.items[0];
      await barista.post(`/api/orders/${o.id}/items/${i.id}/status`, { status: 'DISIAPKAN' });
      await barista.post(`/api/orders/${o.id}/items/${i.id}/status`, { status: 'SIAP' });
      assert.equal((await c.post(`/api/orders/${o.id}/status`, { status: 'DISAJIKAN' })).status, 200);
    }
  });

  it('FR-PRP-05: pesanan DISAJIKAN hanya dapat diselesaikan Kasir/Pemilik setelah dibayar', async () => {
    const order = await domainHelpers(pramusaji).createTakeawayOrder('KP-01', 1);
    const it = order.items[0];
    // Status belum DISAJIKAN → 409.
    const notServed = await kasir.post(`/api/orders/${order.id}/status`, { status: 'SELESAI' });
    assert.equal(notServed.status, 409);
    assert.equal(notServed.data.error, 'INVALID_TRANSITION');
    await barista.post(`/api/orders/${order.id}/items/${it.id}/status`, { status: 'DISIAPKAN' });
    await barista.post(`/api/orders/${order.id}/items/${it.id}/status`, { status: 'SIAP' });
    await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'DISAJIKAN' });

    // Belum lunas → 409 ORDER_NOT_PAID.
    const unpaid = await kasir.post(`/api/orders/${order.id}/status`, { status: 'SELESAI' });
    assert.equal(unpaid.status, 409);
    assert.equal(unpaid.data.error, 'ORDER_NOT_PAID');
    // Pramusaji tidak berwenang menyelesaikan.
    assert.equal((await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'SELESAI' })).status, 403);
    // Bayar lalu selesaikan.
    const pay = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI', uangDiterima: 20000 });
    assert.equal(pay.status, 201);
    assert.equal((await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'SELESAI' })).status, 403);
    const done = await pemilik.post(`/api/orders/${order.id}/status`, { status: 'SELESAI' });
    assert.equal(done.status, 200);
    assert.equal(done.data.status, 'SELESAI');
    assert.equal(done.data.lunas, true);
    assert.equal((await kasir.post(`/api/orders/${order.id}/status`, { status: 'SELESAI' })).status, 409);
  });
});
