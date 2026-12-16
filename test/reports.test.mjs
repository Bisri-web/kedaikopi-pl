import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, loggedIn, domainHelpers, client } from './helpers.mjs';
import { todayKey, shiftDateKey } from '../src/lib/util.mjs';

describe('Laporan penjualan ringkas (FR-REP-01)', () => {
  let srv;
  let pemilik;
  let kasir;
  let pramusaji;

  before(async () => {
    srv = await startServer({ product: 'kopilite' });
    pemilik = await loggedIn(srv.base, 'pemilik');
    kasir = await loggedIn(srv.base, 'kasir');
    pramusaji = await loggedIn(srv.base, 'pramusaji');
  });
  after(async () => { await srv.close(); });

  it('FR-REP-01: ringkasan harian default hari ini memuat metrik utama dan daftar pesanan', async () => {
    const r = await pemilik.get('/api/reports/sales');
    assert.equal(r.status, 200);
    const rep = r.data;
    const today = todayKey();
    assert.equal(rep.mode, 'ringkas');
    assert.equal(rep.tanggal, today);
    assert.equal(rep.from, today);
    assert.equal(rep.to, today);
    assert.equal(rep.byPaymentMethod, undefined);
    assert.equal(rep.topMenus, undefined);

    // Data demo KopiLite hari ini: 1 pesanan DISAJIKAN lunas TUNAI (60.000) + 1 DITERIMA belum bayar (78.000).
    const k = rep.ringkasan;
    assert.equal(k.jumlahPesanan, 2);
    assert.equal(k.jumlahPesananBatal, 0);
    assert.equal(k.jumlahPesananSelesai, 0);
    assert.equal(k.jumlahPesananLunas, 1);
    assert.equal(k.totalSubtotal, 60000 + 78000);
    assert.equal(k.totalDiskon, 0);
    assert.equal(k.totalPotonganPoin, 0);
    assert.equal(k.pendapatan, 60000);
    assert.equal(rep.rincianTunai, 60000);
    assert.equal(rep.rincianNontunai, 0);
    assert.equal(rep.daftarPesanan.length, 2);

    const paid = rep.daftarPesanan.find((o) => o.status === 'DISAJIKAN');
    assert.ok(paid);
    assert.equal(paid.metode, 'TUNAI');
    assert.equal(paid.totalBayar, 60000);
    assert.equal(paid.totalHarga, 60000);
    assert.equal(paid.mejaNo, '03');
    const unpaid = rep.daftarPesanan.find((o) => o.status === 'DITERIMA');
    assert.ok(unpaid);
    assert.equal(unpaid.metode, null);
    assert.equal(unpaid.totalBayar, 0);
    assert.equal(unpaid.totalHarga, 78000);
    for (const o of rep.daftarPesanan) {
      assert.ok(o.noPesanan && o.waktuPesan && o.tipeLayanan && o.subtotal >= 0);
    }
  });

  it('FR-REP-01: laporan tanggal kemarin menghitung pesanan SELESAI dan mengabaikan pesanan hari lain', async () => {
    const kemarin = shiftDateKey(-1);
    const rep = (await pemilik.get(`/api/reports/sales?tanggal=${kemarin}`)).data;
    assert.equal(rep.tanggal, kemarin);
    assert.equal(rep.from, kemarin);
    assert.equal(rep.to, kemarin);
    const k = rep.ringkasan;
    // Data demo kemarin (KopiLite tanpa promo): 2 pesanan SELESAI lunas TUNAI (72.000 + 37.000).
    assert.equal(k.jumlahPesanan, 2);
    assert.equal(k.jumlahPesananSelesai, 2);
    assert.equal(k.jumlahPesananLunas, 2);
    assert.equal(k.jumlahPesananBatal, 0);
    assert.equal(k.totalSubtotal, 109000);
    assert.equal(k.totalDiskon, 0);
    assert.equal(k.pendapatan, 109000);
    assert.equal(rep.rincianTunai, 109000);
    assert.equal(rep.rincianNontunai, 0);
    assert.equal(rep.daftarPesanan.length, 2);
    assert.ok(rep.daftarPesanan.every((o) => o.status === 'SELESAI' && o.metode === 'TUNAI'));

    const kosong = (await pemilik.get('/api/reports/sales?tanggal=2020-01-01')).data;
    assert.equal(kosong.ringkasan.jumlahPesanan, 0);
    assert.equal(kosong.ringkasan.pendapatan, 0);
    assert.equal(kosong.rincianTunai, 0);
    assert.equal(kosong.rincianNontunai, 0);
    assert.deepEqual(kosong.daftarPesanan, []);
  });

  it('FR-REP-01: pesanan batal tetap terdaftar tetapi tidak dihitung pendapatan; pembayaran baru menambah pendapatan', async () => {
    const h = domainHelpers(pramusaji);
    const oBatal = (await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', items: [{ menuId: (await h.menuByKode('KP-04')).id, jumlah: 1 }]
    })).data;
    assert.equal((await pramusaji.post(`/api/orders/${oBatal.id}/status`, { status: 'DIBATALKAN', alasan: 'Salah input' })).status, 200);

    const oBayar = await h.createTakeawayOrder('KP-01', 2); // 36.000
    const pay = await kasir.post(`/api/orders/${oBayar.id}/payments`, { jenis: 'TUNAI', uangDiterima: 40000 });
    assert.equal(pay.status, 201);

    const today = todayKey();
    const rep = (await pemilik.get(`/api/reports/sales?tanggal=${today}`)).data;
    const k = rep.ringkasan;
    assert.equal(k.jumlahPesanan, 4);
    assert.equal(k.jumlahPesananBatal, 1);
    assert.equal(k.jumlahPesananLunas, 2);
    assert.equal(k.jumlahPesananSelesai, 0);
    assert.equal(k.pendapatan, 60000 + 36000);
    assert.equal(rep.rincianTunai, 96000);
    // Diskon & subtotal non-batal tidak memuat pesanan batal.
    assert.equal(k.totalSubtotal, 60000 + 78000 + 36000);
    assert.equal(k.totalDiskon, 0);
    assert.equal(k.totalPotonganPoin, 0);
    const rowBatal = rep.daftarPesanan.find((o) => o.noPesanan === oBatal.noPesanan);
    assert.equal(rowBatal.status, 'DIBATALKAN');
    assert.equal(rowBatal.totalBayar, 0);
    assert.equal(rowBatal.subtotal, 28000);
    const rowBayar = rep.daftarPesanan.find((o) => o.noPesanan === oBayar.noPesanan);
    assert.equal(rowBayar.metode, 'TUNAI');
    assert.equal(rowBayar.totalBayar, 36000);
  });

  it('FR-REP-01: validasi parameter tanggal dan otorisasi Pemilik', async () => {
    for (const q of ['tanggal=16-12-2026', 'tanggal=2026-13-40', 'tanggal=abc']) {
      const r = await pemilik.get(`/api/reports/sales?${q}`);
      assert.equal(r.status, 400, q);
      assert.equal(r.data.error, 'INVALID_DATE');
    }
    for (const c of [kasir, pramusaji, await loggedIn(srv.base, 'barista'), await loggedIn(srv.base, 'dapur')]) {
      assert.equal((await c.get('/api/reports/sales')).status, 403);
      assert.equal((await c.get('/api/reports/sales.csv')).status, 403);
    }
    // KopiLite hanya memiliki Laporan Ringkas: CSV (fitur Laporan Analitik) tidak aktif.
    const csv = await pemilik.get('/api/reports/sales.csv');
    assert.equal(csv.status, 404);
    assert.equal(csv.data.error, 'FEATURE_NOT_ACTIVE');
    // Parameter from/to diabaikan pada mode ringkas (tetap memakai tanggal).
    const rep = await pemilik.get(`/api/reports/sales?from=2020-01-01&to=2020-01-02&tanggal=${todayKey()}`);
    assert.equal(rep.data.tanggal, todayKey());
    assert.equal(rep.data.mode, 'ringkas');
  });
});

describe('Laporan penjualan analitik (FR-REP-02)', () => {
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

  it('FR-REP-02: laporan rentang default 7 hari memuat ringkasan, rincian metode bayar, tipe layanan, menu terlaris, dan tren harian', async () => {
    const today = todayKey();
    const weekAgo = shiftDateKey(-6);
    const r = await pemilik.get('/api/reports/sales');
    assert.equal(r.status, 200);
    const rep = r.data;
    assert.equal(rep.mode, 'analitik');
    assert.equal(rep.from, weekAgo);
    assert.equal(rep.to, today);
    assert.equal(rep.rincianTunai, undefined);

    // Data demo KopiPro: kemarin 2 pesanan SELESAI TUNAI (64.800 + 37.000), hari ini 1 DISAJIKAN NONTUNAI (60.000) + 1 DITERIMA belum bayar (78.000).
    const k = rep.ringkasan;
    assert.equal(rep.daftarPesanan.length, 4);
    assert.equal(k.jumlahPesanan, 4);
    assert.equal(k.jumlahPesananBatal, 0);
    assert.equal(k.jumlahPesananSelesai, 2);
    assert.equal(k.jumlahPesananLunas, 3);
    assert.equal(k.totalSubtotal, 72000 + 37000 + 60000 + 78000);
    assert.equal(k.totalDiskon, 7200, 'diskon HEMAT10 pada pesanan demo kemarin');
    assert.equal(k.totalPotonganPoin, 0);
    assert.equal(k.pendapatan, 64800 + 37000 + 60000);
    assert.equal(rep.daftarPesanan.find((o) => o.diskon > 0).kodePromo, 'HEMAT10');

    // Rincian metode pembayaran.
    const tunai = rep.byPaymentMethod.find((m) => m.metode === 'TUNAI');
    const nontunai = rep.byPaymentMethod.find((m) => m.metode === 'NONTUNAI');
    assert.deepEqual(tunai, { metode: 'TUNAI', jumlahTransaksi: 2, total: 101800 });
    assert.deepEqual(nontunai, { metode: 'NONTUNAI', jumlahTransaksi: 1, total: 60000 });

    // Rincian tipe layanan (non-batal).
    const dineIn = rep.byServiceType.find((x) => x.tipeLayanan === 'MAKAN_DI_TEMPAT');
    const takeaway = rep.byServiceType.find((x) => x.tipeLayanan === 'BAWA_PULANG');
    assert.deepEqual(dineIn, { tipeLayanan: 'MAKAN_DI_TEMPAT', jumlahPesanan: 2, pendapatan: 64800 + 60000 });
    assert.deepEqual(takeaway, { tipeLayanan: 'BAWA_PULANG', jumlahPesanan: 2, pendapatan: 37000 });

    // Menu terlaris (maksimal 5, urut jumlah terjual lalu pendapatan).
    assert.equal(rep.topMenus.length, 5);
    assert.equal(rep.topMenus[0].namaMenu, 'Matcha Latte');
    assert.equal(rep.topMenus[0].jumlahTerjual, 2);
    assert.equal(rep.topMenus[0].pendapatan, 56000);
    assert.equal(rep.topMenus[1].namaMenu, 'Kopi Susu Gula Aren');
    assert.equal(rep.topMenus[1].jumlahTerjual, 2);
    assert.equal(rep.topMenus[1].pendapatan, 50000);
    for (let i = 1; i < rep.topMenus.length; i += 1) {
      const prev = rep.topMenus[i - 1];
      const cur = rep.topMenus[i];
      assert.ok(prev.jumlahTerjual > cur.jumlahTerjual || (prev.jumlahTerjual === cur.jumlahTerjual && prev.pendapatan >= cur.pendapatan));
    }
    for (const m of rep.topMenus) assert.ok(['MAKANAN', 'MINUMAN'].includes(m.jenis));

    // Tren harian: satu entri per tanggal dalam rentang, urut menaik.
    assert.equal(rep.daily.length, 7);
    assert.equal(rep.daily[0].tanggal, weekAgo);
    assert.equal(rep.daily[6].tanggal, today);
    assert.deepEqual(rep.daily.map((d) => d.tanggal), [...rep.daily.map((d) => d.tanggal)].sort());
    assert.deepEqual(rep.daily[6], { tanggal: today, jumlahPesanan: 2, pendapatan: 60000 });
    assert.deepEqual(rep.daily[5], { tanggal: shiftDateKey(-1), jumlahPesanan: 2, pendapatan: 101800 });
    for (const d of rep.daily.slice(0, 5)) assert.deepEqual(d, { tanggal: d.tanggal, jumlahPesanan: 0, pendapatan: 0 });
    assert.equal(rep.daily.reduce((s, d) => s + d.pendapatan, 0), k.pendapatan);
    assert.equal(rep.daily.reduce((s, d) => s + d.jumlahPesanan, 0), k.jumlahPesanan);
  });

  it('FR-REP-02: filter rentang from/to, validasi parameter, dan pengaruh pesanan batal', async () => {
    const kemarin = shiftDateKey(-1);
    const r = await pemilik.get(`/api/reports/sales?from=${kemarin}&to=${kemarin}`);
    assert.equal(r.status, 200);
    const rep = r.data;
    assert.equal(rep.from, kemarin);
    assert.equal(rep.to, kemarin);
    assert.equal(rep.daily.length, 1);
    assert.deepEqual(rep.daily[0], { tanggal: kemarin, jumlahPesanan: 2, pendapatan: 101800 });
    assert.equal(rep.ringkasan.pendapatan, 101800);
    assert.equal(rep.ringkasan.totalDiskon, 7200);
    const nontunai = rep.byPaymentMethod.find((m) => m.metode === 'NONTUNAI');
    assert.deepEqual(nontunai, { metode: 'NONTUNAI', jumlahTransaksi: 0, total: 0 });
    assert.equal(rep.byServiceType.find((x) => x.tipeLayanan === 'BAWA_PULANG').pendapatan, 37000);

    const errors = [
      ['from=2026-12-10&to=2026-12-01', 'INVALID_RANGE'],
      ['from=10-12-2026&to=2026-12-16', 'INVALID_DATE'],
      ['from=2026-12-01&to=2027-12-31', 'RANGE_TOO_LONG'],
      ['from=2024-01-01&to=2025-12-31', 'RANGE_TOO_LONG']
    ];
    for (const [q, code] of errors) {
      const res = await pemilik.get(`/api/reports/sales?${q}`);
      assert.equal(res.status, 400, q);
      assert.equal(res.data.error, code);
    }
    // Rentang tepat 366 hari masih diizinkan.
    const ok366 = await pemilik.get('/api/reports/sales?from=2026-01-01&to=2027-01-01');
    assert.equal(ok366.status, 200);
    assert.equal(ok366.data.daily.length, 366);
    // Rentang 367 hari ditolak.
    assert.equal((await pemilik.get('/api/reports/sales?from=2026-01-01&to=2027-01-02')).data.error, 'RANGE_TOO_LONG');

    // Pesanan batal tidak masuk ringkasan pendapatan, rincian metode/layanan, maupun menu terlaris.
    const h = domainHelpers(pramusaji);
    const coldBrew = await h.menuByKode('KP-05');
    const oBatal = (await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', items: [{ menuId: coldBrew.id, jumlah: 10 }]
    })).data;
    assert.equal((await pramusaji.post(`/api/orders/${oBatal.id}/status`, { status: 'DIBATALKAN', alasan: 'Uji laporan' })).status, 200);

    const today = todayKey();
    const after = (await pemilik.get(`/api/reports/sales?from=${today}&to=${today}`)).data;
    assert.equal(after.ringkasan.jumlahPesanan, 3);
    assert.equal(after.ringkasan.jumlahPesananBatal, 1);
    assert.equal(after.ringkasan.jumlahPesananLunas, 1);
    assert.equal(after.ringkasan.pendapatan, 60000);
    assert.equal(after.ringkasan.totalSubtotal, 60000 + 78000);
    assert.ok(!after.topMenus.some((m) => m.namaMenu === 'Cold Brew'), 'menu dari pesanan batal tidak masuk topMenus');
    assert.deepEqual(after.daily[0], { tanggal: today, jumlahPesanan: 3, pendapatan: 60000 });
    assert.equal(after.daftarPesanan.length, 3);
    assert.ok(after.daftarPesanan.some((o) => o.status === 'DIBATALKAN' && o.totalBayar === 0));

    // Kasir/pramusaji tetap tidak dapat mengakses laporan analitik.
    assert.equal((await kasir.get(`/api/reports/sales?from=${today}&to=${today}`)).status, 403);
  });
});

describe('Ekspor CSV laporan penjualan (FR-REP-03)', () => {
  let srv;
  let pemilik;

  before(async () => {
    srv = await startServer({ product: 'kopipro' });
    pemilik = await loggedIn(srv.base, 'pemilik');
  });
  after(async () => { await srv.close(); });

  it('FR-REP-03: unduhan CSV memuat header yang benar dan satu baris per pesanan pada rentang', async () => {
    const today = todayKey();
    const kemarin = shiftDateKey(-1);
    const report = (await pemilik.get(`/api/reports/sales?from=${kemarin}&to=${today}`)).data;
    assert.equal(report.daftarPesanan.length, 4);

    const csv = await pemilik.get(`/api/reports/sales.csv?from=${kemarin}&to=${today}`, { raw: true });
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get('content-type'), /^text\/csv; charset=utf-8/);
    assert.equal(csv.headers.get('content-disposition'), `attachment; filename="laporan-penjualan-${kemarin}-${today}.csv"`);
    assert.match(csv.headers.get('cache-control'), /no-store/);
    const lines = csv.data.trim().split(/\r?\n/);
    assert.equal(lines.length, 1 + report.daftarPesanan.length);
    const header = lines[0].split(',');
    assert.deepEqual(header, ['no_pesanan', 'waktu_pesan', 'tipe_layanan', 'status', 'pelanggan', 'meja', 'subtotal', 'diskon', 'total_harga', 'kode_promo', 'metode_bayar', 'total_bayar']);

    const rows = lines.slice(1).map((line) => Object.fromEntries(line.split(',').map((v, i) => [header[i], v])));
    assert.deepEqual(rows.map((r) => r.no_pesanan), report.daftarPesanan.map((o) => o.noPesanan));
    for (const row of rows) {
      const src = report.daftarPesanan.find((o) => o.noPesanan === row.no_pesanan);
      assert.equal(Number(row.subtotal), src.subtotal);
      assert.equal(Number(row.diskon), src.diskon);
      assert.equal(Number(row.total_harga), src.totalHarga);
      assert.equal(Number(row.total_bayar), src.totalBayar);
      assert.equal(row.tipe_layanan, src.tipeLayanan);
      assert.equal(row.status, src.status);
      assert.equal(row.metode_bayar, src.metode || '');
      assert.equal(row.kode_promo, src.kodePromo || '');
      assert.equal(row.pelanggan, src.pelangganNama || '');
      assert.equal(row.meja, src.mejaNo || '');
    }
    const diskon = rows.find((r) => r.kode_promo === 'HEMAT10');
    assert.ok(diskon);
    assert.equal(diskon.status, 'SELESAI');
    assert.equal(diskon.pelanggan, 'Rina Wijaya');
    assert.equal(diskon.meja, '01');
    assert.equal(Number(diskon.subtotal), 72000);
    assert.equal(Number(diskon.diskon), 7200);
    assert.equal(Number(diskon.total_bayar), 64800);
    const belumBayar = rows.find((r) => r.status === 'DITERIMA');
    assert.equal(belumBayar.metode_bayar, '');
    assert.equal(Number(belumBayar.total_bayar), 0);
    assert.equal((await pemilik.get('/api/reports/sales.csv')).status, 200);
  });

  it('FR-REP-03: parameter CSV divalidasi dan hanya dapat diakses Pemilik', async () => {
    const bad1 = await pemilik.get('/api/reports/sales.csv?from=2026-12-10&to=2026-12-01');
    assert.equal(bad1.status, 400);
    assert.equal(bad1.data.error, 'INVALID_RANGE');
    const bad2 = await pemilik.get('/api/reports/sales.csv?from=2026-01-01&to=2027-01-02');
    assert.equal(bad2.status, 400);
    assert.equal(bad2.data.error, 'RANGE_TOO_LONG');
    const anon = await client(srv.base).get('/api/reports/sales.csv');
    assert.equal(anon.status, 401);
    assert.equal((await client(srv.base).get('/api/reports/sales')).status, 401);
  });
});
