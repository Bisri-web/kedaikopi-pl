import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, loggedIn, domainHelpers } from './helpers.mjs';
import { todayKey, shiftDateKey } from '../src/lib/util.mjs';

describe('Promosi diskon (FR-PRO-01, FR-PRO-02)', () => {
  let srv;
  let pemilik;
  let kasir;
  let pramusaji;
  let rina;

  before(async () => {
    srv = await startServer({ product: 'kopimax' });
    pemilik = await loggedIn(srv.base, 'pemilik');
    kasir = await loggedIn(srv.base, 'kasir');
    pramusaji = await loggedIn(srv.base, 'pramusaji');
    rina = (await kasir.get('/api/customers')).data.find((c) => c.nama === 'Rina Wijaya');
  });
  after(async () => { await srv.close(); });

  it('FR-PRO-01: daftar promosi demo memuat HEMAT10 (persentase) dan POTONGAN5K (nominal) dengan status berlaku', async () => {
    const list = (await kasir.get('/api/promotions')).data;
    assert.equal(list.length, 2);
    for (const p of list) {
      assert.equal(p.aktif, true);
      assert.equal(p.sedangBerlaku, true);
      assert.equal(p.jenisTersedia, true);
    }
    const hemat = list.find((p) => p.kodePromo === 'HEMAT10');
    assert.equal(hemat.jenisDiskon, 'PERSENTASE');
    assert.equal(hemat.nilaiDiskon, 10);
    const nominal = list.find((p) => p.kodePromo === 'POTONGAN5K');
    assert.equal(nominal.jenisDiskon, 'NOMINAL');
    assert.equal(nominal.nilaiDiskon, 5000);
  });

  it('FR-PRO-01: Pemilik dapat CRUD promosi dengan validasi kode, jenis, nilai, dan periode', async () => {
    const valid = {
      kodePromo: 'akhir-tahun', namaPromo: 'Promo Akhir Tahun', jenisDiskon: 'PERSENTASE', nilaiDiskon: 15,
      tanggalMulai: shiftDateKey(-1), tanggalAkhir: shiftDateKey(10), aktif: true
    };
    const created = await pemilik.post('/api/promotions', valid);
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.kodePromo, 'AKHIR-TAHUN');
    assert.equal(created.data.nilaiDiskon, 15);

    const dup = await pemilik.post('/api/promotions', { ...valid, namaPromo: 'Lain' });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error, 'PROMO_CODE_TAKEN');

    const invalidCases = [
      [{ ...valid, kodePromo: 'AB' }, 400, 'INVALID_PROMO_CODE'],
      [{ ...valid, kodePromo: 'kode promo!' }, 400, 'INVALID_PROMO_CODE'],
      [{ ...valid, namaPromo: '  ' }, 400, 'INVALID_PROMO_NAME'],
      [{ ...valid, jenisDiskon: 'CASHBACK' }, 400, 'INVALID_DISCOUNT_TYPE'],
      [{ ...valid, nilaiDiskon: 0 }, 400, 'INVALID_DISCOUNT_VALUE'],
      [{ ...valid, nilaiDiskon: -5 }, 400, 'INVALID_DISCOUNT_VALUE'],
      [{ ...valid, nilaiDiskon: 12.5 }, 400, 'INVALID_DISCOUNT_VALUE'],
      [{ ...valid, nilaiDiskon: 101 }, 400, 'INVALID_DISCOUNT_VALUE'],
      [{ ...valid, jenisDiskon: 'NOMINAL', nilaiDiskon: 0 }, 400, 'INVALID_DISCOUNT_VALUE'],
      [{ ...valid, tanggalMulai: '2026-13-01' }, 400, 'INVALID_DATE'],
      [{ ...valid, tanggalAkhir: shiftDateKey(-2) }, 400, 'INVALID_DATE_RANGE'],
      [{ ...valid, aktif: 'ya' }, 400, 'INVALID_ACTIVE']
    ];
    for (const [body, status, code] of invalidCases) {
      const r = await pemilik.post('/api/promotions', { ...body, kodePromo: body.kodePromo === 'AB' || body.kodePromo === 'kode promo!' ? body.kodePromo : 'PROMO-UJI' });
      assert.equal(r.status, status, `${JSON.stringify(body)} → ${r.status} ${JSON.stringify(r.data)}`);
      assert.equal(r.data.error, code);
    }

    // Ubah nama & nilai.
    const updated = await pemilik.patch(`/api/promotions/${created.data.id}`, { namaPromo: 'Promo Akhir Tahun Updated', nilaiDiskon: 20, aktif: false });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.namaPromo, 'Promo Akhir Tahun Updated');
    assert.equal(updated.data.nilaiDiskon, 20);
    assert.equal(updated.data.aktif, false);
    assert.equal(updated.data.kodePromo, 'AKHIR-TAHUN');
    assert.equal((await pemilik.patch('/api/promotions/99999', { namaPromo: 'X' })).status, 404);

    // Selain Pemilik tidak dapat mengubah/menghapus.
    assert.equal((await kasir.post('/api/promotions', { ...valid, kodePromo: 'KASIR1' })).status, 403);
    assert.equal((await kasir.patch(`/api/promotions/${created.data.id}`, { namaPromo: 'X' })).status, 403);
    assert.equal((await kasir.del(`/api/promotions/${created.data.id}`)).status, 403);
    assert.equal((await pramusaji.get('/api/promotions')).status, 200);

    const removed = await pemilik.del(`/api/promotions/${created.data.id}`);
    assert.equal(removed.status, 200);
    assert.equal((await pemilik.del(`/api/promotions/${created.data.id}`)).status, 404);
  });

  it('FR-PRO-02: promo diterapkan saat membuat pesanan pelanggan terdaftar (persentase & nominal, maksimal satu promo)', async () => {
    const h = domainHelpers(pramusaji);
    const susu = await h.menuByKode('KP-03'); // 25.000
    const croissant = await h.menuByKode('KP-10'); // 22.000

    // HEMAT10 (persentase 10%) untuk pelanggan terdaftar → 72.000 - 7.200 = 64.800.
    const r1 = await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', pelangganId: rina.id, kodePromo: 'hemat10',
      items: [{ menuId: susu.id, jumlah: 2 }, { menuId: croissant.id, jumlah: 1 }]
    });
    assert.equal(r1.status, 201, JSON.stringify(r1.data));
    assert.equal(r1.data.subtotal, 72000);
    assert.equal(r1.data.diskon, 7200);
    assert.equal(r1.data.totalHarga, 64800);
    assert.equal(r1.data.kodePromo, 'HEMAT10');
    assert.equal(r1.data.promosi.kodePromo, 'HEMAT10');
    assert.ok(r1.data.promosiId);

    // POTONGAN5K (nominal Rp5.000) → 50.000 - 5.000 = 45.000.
    const r2 = await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', pelangganId: rina.id, kodePromo: 'POTONGAN5K',
      items: [{ menuId: susu.id, jumlah: 2 }]
    });
    assert.equal(r2.status, 201);
    assert.equal(r2.data.diskon, 5000);
    assert.equal(r2.data.totalHarga, 45000);

    // Nominal melebihi subtotal dibatasi sebesar subtotal → total 0.
    const besar = (await pemilik.post('/api/promotions', {
      kodePromo: 'GRATIS', namaPromo: 'Potongan Besar', jenisDiskon: 'NOMINAL', nilaiDiskon: 50000,
      tanggalMulai: todayKey(), tanggalAkhir: todayKey(), aktif: true
    })).data;
    const kue = await h.menuByKode('KP-11'); // 15.000
    const r3 = await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', pelangganId: rina.id, kodePromo: 'GRATIS',
      items: [{ menuId: kue.id, jumlah: 1 }]
    });
    assert.equal(r3.status, 201, JSON.stringify(r3.data));
    assert.equal(r3.data.diskon, 15000);
    assert.equal(r3.data.totalHarga, 0);
    // Pembayaran pesanan berdiskon penuh: total bayar 0, uang diterima 0 tetap sah.
    const pay0 = await kasir.post(`/api/orders/${r3.data.id}/payments`, { jenis: 'TUNAI', uangDiterima: 0 });
    assert.equal(pay0.status, 201, JSON.stringify(pay0.data));
    assert.equal(pay0.data.payment.totalBayar, 0);
    await pemilik.del(`/api/promotions/${besar.id}`);

    // Struk & detail pesanan memuat kode promo dan diskon.
    const pay = await kasir.post(`/api/orders/${r1.data.id}/payments`, { jenis: 'TUNAI', uangDiterima: 70000 });
    assert.equal(pay.status, 201);
    assert.equal(pay.data.struk.diskon, 7200);
    assert.equal(pay.data.struk.kodePromo, 'HEMAT10');
    assert.equal(pay.data.struk.totalBayar, 64800);
    assert.equal(pay.data.payment.kembalian, 5200);
  });

  it('FR-PRO-02: diskon persentase dibulatkan ke bawah dan validasi error promo', async () => {
    const h = domainHelpers(pramusaji);
    // Menu dengan harga ganjil 18.333 → 10% = 1.833,3 → floor 1.833.
    const kategori = (await pemilik.get('/api/categories')).data[0];
    const ganjil = (await pemilik.post('/api/menu-items', {
      kodeMenu: 'KP-77', namaMenu: 'Kopi Uji Ganjil', jenis: 'MINUMAN', kategoriId: kategori.id, harga: 18333
    })).data;
    const r = await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', pelangganId: rina.id, kodePromo: 'HEMAT10',
      items: [{ menuId: ganjil.id, jumlah: 1 }]
    });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.equal(r.data.subtotal, 18333);
    assert.equal(r.data.diskon, 1833);
    assert.equal(r.data.totalHarga, 16500);

    const menu = await h.menuByKode('KP-01');
    const tryPromo = (kodePromo, pelangganId = rina.id) => pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', pelangganId, kodePromo, items: [{ menuId: menu.id, jumlah: 1 }]
    });
    const noCustomer = await tryPromo('HEMAT10', null);
    assert.equal(noCustomer.status, 400);
    assert.equal(noCustomer.data.error, 'PROMO_REQUIRES_CUSTOMER');
    const notFound = await tryPromo('TIDAKADA');
    assert.equal(notFound.status, 400);
    assert.equal(notFound.data.error, 'PROMO_NOT_FOUND');

    // Promo nonaktif.
    await pemilik.post('/api/promotions', {
      kodePromo: 'NONAKTIF', namaPromo: 'Nonaktif', jenisDiskon: 'PERSENTASE', nilaiDiskon: 5,
      tanggalMulai: shiftDateKey(-5), tanggalAkhir: shiftDateKey(5), aktif: false
    });
    assert.equal((await tryPromo('NONAKTIF')).data.error, 'PROMO_INACTIVE');
    // Belum mulai.
    await pemilik.post('/api/promotions', {
      kodePromo: 'NANTI', namaPromo: 'Belum Mulai', jenisDiskon: 'PERSENTASE', nilaiDiskon: 5,
      tanggalMulai: shiftDateKey(2), tanggalAkhir: shiftDateKey(10), aktif: true
    });
    assert.equal((await tryPromo('NANTI')).data.error, 'PROMO_NOT_STARTED');
    // Kedaluwarsa.
    await pemilik.post('/api/promotions', {
      kodePromo: 'LEWAT', namaPromo: 'Kedaluwarsa', jenisDiskon: 'PERSENTASE', nilaiDiskon: 5,
      tanggalMulai: shiftDateKey(-10), tanggalAkhir: shiftDateKey(-2), aktif: true
    });
    const expired = await tryPromo('LEWAT');
    assert.equal(expired.status, 400);
    assert.equal(expired.data.error, 'PROMO_EXPIRED');
    // Tidak ada pesanan yang tercipta dari percobaan gagal.
    const countBefore = (await pramusaji.get('/api/orders')).data.length;
    assert.equal((await tryPromo('LEWAT')).status, 400);
    assert.equal((await pramusaji.get('/api/orders')).data.length, countBefore);
  });
});

describe('Pelanggan terdaftar (FR-CUS-01, FR-CUS-02)', () => {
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

  it('FR-CUS-01: daftar, pencarian, detail, tambah, dan ubah pelanggan dengan nomor telepon unik', async () => {
    const list = (await kasir.get('/api/customers')).data;
    assert.equal(list.length, 3);
    const names = list.map((c) => c.nama);
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'id')));

    const searchNama = (await pramusaji.get('/api/customers?q=rina')).data;
    assert.equal(searchNama.length, 1);
    assert.equal(searchNama[0].nama, 'Rina Wijaya');
    const searchTelp = (await pramusaji.get('/api/customers?q=08123333')).data;
    assert.deepEqual(searchTelp.map((c) => c.nama), ['Doni Kurniawan']);
    assert.equal((await pramusaji.get('/api/customers?q=tidakada')).data.length, 0);

    // Pramusaji boleh menambah pelanggan.
    const created = await pramusaji.post('/api/customers', { nama: 'Budi Baru', noTelepon: '0812-7777-8888' });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.nama, 'Budi Baru');
    assert.equal(created.data.poinLoyalitas, 0);

    const dup = await kasir.post('/api/customers', { nama: 'Budi Lain', noTelepon: '0812-7777-8888' });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error, 'PHONE_TAKEN');

    const invalid = [
      [{ nama: '', noTelepon: '081277778888' }, 'INVALID_CUSTOMER_NAME'],
      [{ nama: 'x'.repeat(81), noTelepon: '081277778888' }, 'INVALID_CUSTOMER_NAME'],
      [{ nama: 'Telepon Pendek', noTelepon: '12345' }, 'INVALID_PHONE'],
      [{ nama: 'Telepon Huruf', noTelepon: 'abcdefghij' }, 'INVALID_PHONE']
    ];
    for (const [body, code] of invalid) {
      const r = await kasir.post('/api/customers', body);
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.equal(r.data.error, code);
    }

    const updated = await kasir.patch(`/api/customers/${created.data.id}`, { nama: 'Budi Diperbarui', noTelepon: '081277779999' });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.nama, 'Budi Diperbarui');
    assert.equal(updated.data.noTelepon, '081277779999');
    assert.equal((await kasir.patch(`/api/customers/${created.data.id}`, { noTelepon: '081211112222' })).status, 409);
    assert.equal((await kasir.patch(`/api/customers/${created.data.id}`, { nama: '' })).status, 400);
    assert.equal((await kasir.patch('/api/customers/99999', { nama: 'X' })).status, 404);
    assert.equal((await kasir.get('/api/customers/99999')).status, 404);

    const detail = await kasir.get(`/api/customers/${created.data.id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.nama, 'Budi Diperbarui');
    assert.ok(Array.isArray(detail.data.riwayatPoin));
    assert.equal(detail.data.riwayatPoin.length, 0);
    const rina = list.find((c) => c.nama === 'Rina Wijaya');
    const rinaDetail = (await kasir.get(`/api/customers/${rina.id}`)).data;
    assert.ok(rinaDetail.riwayatPoin.length >= 2);
    assert.equal(rinaDetail.riwayatPoin.reduce((s, m) => s + m.perubahan, 0), rinaDetail.poinLoyalitas);
    void pemilik;
  });

  it('FR-CUS-02: pesanan dapat ditautkan ke pelanggan terdaftar atau tanpa pelanggan', async () => {
    const rina = (await kasir.get('/api/customers')).data.find((c) => c.nama === 'Rina Wijaya');
    const h = domainHelpers(pramusaji);
    const menu = await h.menuByKode('KP-01');
    const linked = await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', pelangganId: rina.id, items: [{ menuId: menu.id, jumlah: 1 }]
    });
    assert.equal(linked.status, 201, JSON.stringify(linked.data));
    assert.equal(linked.data.pelanggan.id, rina.id);
    assert.equal(linked.data.pelanggan.nama, 'Rina Wijaya');
    assert.equal(linked.data.pelanggan.poinLoyalitas, rina.poinLoyalitas);

    const guest = await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', pelangganId: null, items: [{ menuId: menu.id, jumlah: 1 }]
    });
    assert.equal(guest.status, 201);
    assert.equal(guest.data.pelanggan, null);

    const fromList = (await kasir.get('/api/orders')).data.find((o) => o.id === linked.data.id);
    assert.equal(fromList.pelanggan.nama, 'Rina Wijaya');
    const guestFromList = (await kasir.get('/api/orders')).data.find((o) => o.id === guest.data.id);
    assert.equal(guestFromList.pelanggan, null);

    const bad = await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', pelangganId: 12345, items: [{ menuId: menu.id, jumlah: 1 }]
    });
    assert.equal(bad.status, 400);
    assert.equal(bad.data.error, 'CUSTOMER_NOT_FOUND');
  });
});

describe('Persediaan bahan baku, resep, dan pemakaian bahan (FR-INV-01, FR-INV-02, FR-RCP-01, FR-RCP-02)', () => {
  let srv;
  let pemilik;
  let kasir;
  let pramusaji;
  let barista;
  let dapur;

  before(async () => {
    srv = await startServer({ product: 'kopimax' });
    pemilik = await loggedIn(srv.base, 'pemilik');
    kasir = await loggedIn(srv.base, 'kasir');
    pramusaji = await loggedIn(srv.base, 'pramusaji');
    barista = await loggedIn(srv.base, 'barista');
    dapur = await loggedIn(srv.base, 'dapur');
  });
  after(async () => { await srv.close(); });

  async function ingredients() {
    return (await pemilik.get('/api/ingredients')).data;
  }
  async function ingByKode(kode) {
    return (await ingredients()).find((i) => i.kodeBahan === kode);
  }
  async function menuByKode(kode) {
    return domainHelpers(pemilik).menuByKode(kode);
  }

  it('FR-INV-01: daftar bahan menandai stok menipis (stok ≤ stok minimum) dan mendukung CRUD dengan validasi', async () => {
    const list = await ingredients();
    assert.equal(list.length, 9);
    const teh = list.find((i) => i.kodeBahan === 'BB-08');
    assert.equal(teh.stok, 90);
    assert.equal(teh.stokMinimum, 100);
    assert.equal(teh.menipis, true);
    for (const i of list.filter((x) => x.kodeBahan !== 'BB-08')) assert.equal(i.menipis, false, `${i.kodeBahan} tidak menipis`);

    const created = await pemilik.post('/api/ingredients', { kodeBahan: 'bb-10', namaBahan: 'Sirup Vanila', satuan: 'ml', stok: 500, stokMinimum: 100 });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.kodeBahan, 'BB-10');
    assert.equal(created.data.menipis, false);

    const dup = await pemilik.post('/api/ingredients', { kodeBahan: 'BB-10', namaBahan: 'Dup', satuan: 'ml', stok: 1, stokMinimum: 0 });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error, 'INGREDIENT_CODE_TAKEN');
    const invalid = [
      [{ kodeBahan: 'X', namaBahan: 'A', satuan: 'ml', stok: 1, stokMinimum: 0 }, 'INVALID_INGREDIENT_CODE'],
      [{ kodeBahan: 'BB-11', namaBahan: '', satuan: 'ml', stok: 1, stokMinimum: 0 }, 'INVALID_INGREDIENT_NAME'],
      [{ kodeBahan: 'BB-11', namaBahan: 'A', satuan: '', stok: 1, stokMinimum: 0 }, 'INVALID_UNIT'],
      [{ kodeBahan: 'BB-11', namaBahan: 'A', satuan: 'ml', stok: -1, stokMinimum: 0 }, 'INVALID_STOCK'],
      [{ kodeBahan: 'BB-11', namaBahan: 'A', satuan: 'ml', stok: 1.5, stokMinimum: 0 }, 'INVALID_STOCK'],
      [{ kodeBahan: 'BB-11', namaBahan: 'A', satuan: 'ml', stok: 1, stokMinimum: -2 }, 'INVALID_MIN_STOCK']
    ];
    for (const [body, code] of invalid) {
      const r = await pemilik.post('/api/ingredients', body);
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.equal(r.data.error, code);
    }

    // Koreksi stok oleh Pemilik (FR-INV-02) dan perubahan flag menipis.
    const corrected = await pemilik.patch(`/api/ingredients/${created.data.id}`, { stok: 80 });
    assert.equal(corrected.status, 200);
    assert.equal(corrected.data.stok, 80);
    assert.equal(corrected.data.menipis, true);
    assert.equal((await pemilik.patch(`/api/ingredients/${created.data.id}`, { stok: -5 })).status, 400);
    assert.equal((await pemilik.patch('/api/ingredients/9999', { stok: 5 })).status, 404);

    // Selain Pemilik tidak dapat mengubah bahan baku.
    assert.equal((await kasir.patch(`/api/ingredients/${created.data.id}`, { stok: 999 })).status, 403);
    assert.equal((await kasir.del(`/api/ingredients/${created.data.id}`)).status, 403);
    assert.equal((await kasir.get('/api/ingredients')).status, 200);

    // Bahan yang belum dipakai dapat dihapus.
    assert.equal((await pemilik.del(`/api/ingredients/${created.data.id}`)).status, 200);
    assert.equal((await pemilik.del(`/api/ingredients/${created.data.id}`)).status, 404);

    // Bahan yang dipakai resep atau memiliki riwayat pembelian tidak dapat dihapus.
    const dipakaiResep = await ingByKode('BB-01');
    const delResep = await pemilik.del(`/api/ingredients/${dipakaiResep.id}`);
    assert.equal(delResep.status, 409);
    assert.equal(delResep.data.error, 'INGREDIENT_IN_USE');
    // Bahan dengan riwayat pembelian tetapi tidak dipakai resep: buat bahan baru + pembelian.
    const bahanBeli = (await pemilik.post('/api/ingredients', { kodeBahan: 'BB-12', namaBahan: 'Sedotan Kertas', satuan: 'pcs', stok: 10, stokMinimum: 2 })).data;
    const supplier = (await pemilik.get('/api/suppliers')).data[0];
    assert.equal((await pemilik.post('/api/purchases', { pemasokId: supplier.id, items: [{ bahanId: bahanBeli.id, jumlah: 5, hargaBeli: 500 }] })).status, 201);
    const delBeli = await pemilik.del(`/api/ingredients/${bahanBeli.id}`);
    assert.equal(delBeli.status, 409);
    assert.equal(delBeli.data.error, 'INGREDIENT_IN_USE');
  });

  it('FR-RCP-01: resep per menu dapat dilihat dan diganti seluruhnya oleh Pemilik dengan validasi', async () => {
    const susu = await menuByKode('KP-03');
    const resep = (await kasir.get(`/api/menu-items/${susu.id}/recipe`)).data;
    assert.equal(resep.menuId, susu.id);
    assert.equal(resep.items.length, 3);
    const names = resep.items.map((r) => r.kodeBahan).sort();
    assert.deepEqual(names, ['BB-01', 'BB-02', 'BB-03']);
    for (const r of resep.items) {
      assert.ok(r.namaBahan && r.satuan && r.takaran > 0 && typeof r.stok === 'number');
    }

    const list = await ingredients();
    const b1 = list.find((i) => i.kodeBahan === 'BB-01');
    const b2 = list.find((i) => i.kodeBahan === 'BB-02');
    const b3 = list.find((i) => i.kodeBahan === 'BB-03');

    // Ganti seluruh resep: hanya 2 bahan dengan takaran desimal.
    const put = await pemilik.put(`/api/menu-items/${susu.id}/recipe`, { items: [{ bahanId: b1.id, takaran: 18 }, { bahanId: b2.id, takaran: 0.5 }] });
    assert.equal(put.status, 200, JSON.stringify(put.data));
    assert.equal(put.data.items.length, 2);
    assert.equal(put.data.items.find((r) => r.bahanId === b2.id).takaran, 0.5);
    assert.ok(!put.data.items.some((r) => r.bahanId === b3.id));

    // Validasi.
    const cases = [
      [{ items: 'bukan-array' }, 400, 'INVALID_RECIPE'],
      [{ items: [{ bahanId: 99999, takaran: 5 }] }, 400, 'INGREDIENT_NOT_FOUND'],
      [{ items: [{ bahanId: b1.id, takaran: 5 }, { bahanId: b1.id, takaran: 10 }] }, 400, 'DUPLICATE_INGREDIENT'],
      [{ items: [{ bahanId: b1.id, takaran: 0 }] }, 400, 'INVALID_QUANTITY'],
      [{ items: [{ bahanId: b1.id, takaran: -3 }] }, 400, 'INVALID_QUANTITY'],
      [{ items: [{ bahanId: b1.id, takaran: 'banyak' }] }, 400, 'INVALID_QUANTITY']
    ];
    for (const [body, status, code] of cases) {
      const r = await pemilik.put(`/api/menu-items/${susu.id}/recipe`, body);
      assert.equal(r.status, status, JSON.stringify(body));
      assert.equal(r.data.error, code);
    }
    // Resep lama tetap utuh setelah percobaan gagal.
    assert.equal((await pemilik.get(`/api/menu-items/${susu.id}/recipe`)).data.items.length, 2);

    assert.equal((await kasir.put(`/api/menu-items/${susu.id}/recipe`, { items: [] })).status, 403);
    assert.equal((await pemilik.put('/api/menu-items/99999/recipe', { items: [] })).status, 404);
    assert.equal((await pemilik.get('/api/menu-items/99999/recipe')).status, 404);

    // Array kosong menghapus seluruh resep.
    const cleared = await pemilik.put(`/api/menu-items/${susu.id}/recipe`, { items: [] });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.data.items.length, 0);
    void pramusaji;
  });

  it('FR-RCP-02: item mulai disiapkan memotong stok sesuai takaran × jumlah; tanpa resep tidak memotong stok', async () => {
    const h = domainHelpers(pramusaji);
    const kopi = await menuByKode('KP-01'); // resep: BB-01 18 gram
    const susu = await menuByKode('KP-03'); // resep sudah dikosongkan pada tes sebelumnya
    const beforeKopi = (await ingByKode('BB-01')).stok;
    const beforeSusu2 = (await ingByKode('BB-02')).stok;

    const order = (await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG',
      items: [{ menuId: kopi.id, jumlah: 3 }, { menuId: susu.id, jumlah: 1 }]
    })).data;
    const itemKopi = order.items.find((it) => it.menuId === kopi.id);
    const itemSusu = order.items.find((it) => it.menuId === susu.id);
    // Sebelum mulai disiapkan, stok belum berubah.
    assert.equal((await ingByKode('BB-01')).stok, beforeKopi);

    // Item tanpa resep → stok tidak berubah.
    assert.equal((await barista.post(`/api/orders/${order.id}/items/${itemSusu.id}/status`, { status: 'DISIAPKAN' })).status, 200);
    assert.equal((await ingByKode('BB-02')).stok, beforeSusu2);

    // Item dengan resep → BB-01 berkurang 18 × 3 = 54.
    const started = await barista.post(`/api/orders/${order.id}/items/${itemKopi.id}/status`, { status: 'DISIAPKAN' });
    assert.equal(started.status, 200, JSON.stringify(started.data));
    const itemAfter = started.data.items.find((it) => it.id === itemKopi.id);
    assert.equal(itemAfter.stokDipotong, true);
    assert.equal((await ingByKode('BB-01')).stok, beforeKopi - 54);

    // Transisi SIAP tidak memotong stok lagi.
    await barista.post(`/api/orders/${order.id}/items/${itemKopi.id}/status`, { status: 'SIAP' });
    assert.equal((await ingByKode('BB-01')).stok, beforeKopi - 54);
    void dapur;
  });

  it('FR-RCP-02: stok tidak mencukupi → 409 INSUFFICIENT_STOCK tanpa mengubah stok maupun status item', async () => {
    const h = domainHelpers(pramusaji);
    const minuman = await menuByKode('KP-04'); // Cappuccino
    const list = await ingredients();
    const susu = list.find((i) => i.kodeBahan === 'BB-02');
    const teh = list.find((i) => i.kodeBahan === 'BB-08'); // stok 90, menipis
    // Resep uji: Susu 100 ml + Teh Hijau 50 gram per porsi. Pesan 2 porsi → teh butuh 100 > 90.
    const saved = await pemilik.put(`/api/menu-items/${minuman.id}/recipe`, {
      items: [{ bahanId: susu.id, takaran: 100 }, { bahanId: teh.id, takaran: 50 }]
    });
    assert.equal(saved.status, 200);
    const susuBefore = (await ingByKode('BB-02')).stok;
    const tehBefore = (await ingByKode('BB-08')).stok;

    const order = (await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', items: [{ menuId: minuman.id, jumlah: 2 }]
    })).data;
    const item = order.items[0];
    const fail = await barista.post(`/api/orders/${order.id}/items/${item.id}/status`, { status: 'DISIAPKAN' });
    assert.equal(fail.status, 409);
    assert.equal(fail.data.error, 'INSUFFICIENT_STOCK');
    assert.match(fail.data.message, /Teh Hijau/);
    // Tidak ada perubahan stok (termasuk bahan yang sebenarnya cukup) dan status tetap.
    assert.equal((await ingByKode('BB-02')).stok, susuBefore);
    assert.equal((await ingByKode('BB-08')).stok, tehBefore);
    const detail = (await pramusaji.get(`/api/orders/${order.id}`)).data;
    assert.equal(detail.status, 'DITERIMA');
    const detailItem = detail.items.find((it) => it.id === item.id);
    assert.equal(detailItem.statusItem, 'MENUNGGU');
    assert.equal(detailItem.stokDipotong, false);

    // Setelah stok teh ditambah lewat pembelian, penyiapan berhasil dan memotong kedua bahan.
    const supplier = (await pemilik.get('/api/suppliers')).data[0];
    const beli = await pemilik.post('/api/purchases', {
      pemasokId: supplier.id, items: [{ bahanId: teh.id, jumlah: 60, hargaBeli: 400 }]
    });
    assert.equal(beli.status, 201);
    assert.equal((await ingByKode('BB-08')).stok, tehBefore + 60);
    assert.equal((await ingByKode('BB-08')).menipis, false);

    const ok = await barista.post(`/api/orders/${order.id}/items/${item.id}/status`, { status: 'DISIAPKAN' });
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
    assert.equal((await ingByKode('BB-08')).stok, tehBefore + 60 - 100);
    assert.equal((await ingByKode('BB-02')).stok, susuBefore - 200);
    // Stok tidak pernah negatif.
    assert.ok((await ingredients()).every((i) => i.stok >= 0));
  });
});

describe('Pembelian bahan & pemasok (FR-PUR-01, FR-PUR-02)', () => {
  let srv;
  let pemilik;
  let kasir;

  before(async () => {
    srv = await startServer({ product: 'kopimax' });
    pemilik = await loggedIn(srv.base, 'pemilik');
    kasir = await loggedIn(srv.base, 'kasir');
  });
  after(async () => { await srv.close(); });

  async function suppliers() {
    return (await pemilik.get('/api/suppliers')).data;
  }
  async function ingByKode(kode) {
    return (await pemilik.get('/api/ingredients')).data.find((i) => i.kodeBahan === kode);
  }

  it('FR-PUR-01: daftar & CRUD pemasok; pemasok dengan riwayat pembelian tidak dapat dihapus', async () => {
    const list = await suppliers();
    assert.equal(list.length, 2);
    assert.deepEqual(list.map((s) => s.namaPemasok), ['CV Kopi Nusantara', 'Toko Bahan Kue Makmur']);
    assert.equal((await kasir.get('/api/suppliers')).status, 200);

    const created = await pemilik.post('/api/suppliers', { namaPemasok: 'PT Susu Segar', noTelepon: '081355556666' });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.namaPemasok, 'PT Susu Segar');
    assert.equal(created.data.noTelepon, '081355556666');

    const dup = await pemilik.post('/api/suppliers', { namaPemasok: 'pt susu segar' });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error, 'SUPPLIER_NAME_TAKEN');
    const noName = await pemilik.post('/api/suppliers', { namaPemasok: '  ' });
    assert.equal(noName.status, 400);
    assert.equal(noName.data.error, 'INVALID_SUPPLIER_NAME');
    const badPhone = await pemilik.post('/api/suppliers', { namaPemasok: 'Pemasok Baru', noTelepon: 'abc' });
    assert.equal(badPhone.status, 400);
    assert.equal(badPhone.data.error, 'INVALID_PHONE');

    const patched = await pemilik.patch(`/api/suppliers/${created.data.id}`, { namaPemasok: 'PT Susu Segar Abadi', noTelepon: '' });
    assert.equal(patched.status, 200);
    assert.equal(patched.data.namaPemasok, 'PT Susu Segar Abadi');
    assert.equal(patched.data.noTelepon, '');
    assert.equal((await pemilik.patch('/api/suppliers/99999', { namaPemasok: 'X' })).status, 404);

    // Selain Pemilik tidak dapat mengubah pemasok.
    assert.equal((await kasir.post('/api/suppliers', { namaPemasok: 'Kasir Corp' })).status, 403);
    assert.equal((await kasir.patch(`/api/suppliers/${created.data.id}`, { namaPemasok: 'Dibajak' })).status, 403);
    assert.equal((await kasir.del(`/api/suppliers/${created.data.id}`)).status, 403);

    // Pemasok tanpa pembelian dapat dihapus; pemasok dengan pembelian ditolak.
    assert.equal((await pemilik.del(`/api/suppliers/${created.data.id}`)).status, 200);
    const used = list.find((s) => s.namaPemasok === 'CV Kopi Nusantara');
    const delUsed = await pemilik.del(`/api/suppliers/${used.id}`);
    assert.equal(delUsed.status, 409);
    assert.equal(delUsed.data.error, 'SUPPLIER_IN_USE');
    assert.equal((await pemilik.del('/api/suppliers/99999')).status, 404);
  });

  it('FR-PUR-02: pembelian menambah stok, menghitung totalBiaya, dan memberi nomor PB-YYYYMMDD-NNN berurutan', async () => {
    const list = await suppliers();
    const supplier = list.find((s) => s.namaPemasok === 'CV Kopi Nusantara');
    const kopi = await ingByKode('BB-01');
    const susu = await ingByKode('BB-02');

    const before = (await pemilik.get('/api/purchases')).data;
    assert.ok(before.length >= 1);
    assert.match(before[0].noPembelian, /^PB-\d{8}-\d{3}$/);
    assert.ok(before[0].namaPemasok && before[0].olehNama);
    assert.equal(before[0].noPembelian.slice(3, 11), shiftDateKey(-1).replaceAll('-', ''));

    const tanggal = todayKey();
    const created = await pemilik.post('/api/purchases', {
      pemasokId: supplier.id, tanggalBeli: tanggal,
      items: [
        { bahanId: kopi.id, jumlah: 500, hargaBeli: 200 },
        { bahanId: susu.id, jumlah: 1000, hargaBeli: 25 }
      ]
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    const p = created.data;
    assert.match(p.noPembelian, /^PB-\d{8}-\d{3}$/);
    assert.equal(p.noPembelian.slice(3, 11), tanggal.replaceAll('-', ''));
    assert.equal(p.noPembelian.slice(-3), '001');
    assert.equal(p.totalBiaya, 500 * 200 + 1000 * 25);
    assert.equal(p.items.length, 2);
    assert.equal(p.items[0].subtotal, 100000);
    assert.equal(p.items[0].namaBahan, 'Biji Kopi Arabika');
    assert.equal(p.items[0].satuan, 'gram');
    assert.equal(p.namaPemasok, 'CV Kopi Nusantara');
    assert.equal(p.olehNama, 'Budi Santoso');
    assert.ok(p.dibuatPada);

    // Stok bertambah sesuai jumlah pembelian.
    assert.equal((await ingByKode('BB-01')).stok, kopi.stok + 500);
    assert.equal((await ingByKode('BB-02')).stok, susu.stok + 1000);

    const second = await pemilik.post('/api/purchases', {
      pemasokId: supplier.id, tanggalBeli: tanggal, items: [{ bahanId: kopi.id, jumlah: 100, hargaBeli: 190 }]
    });
    assert.equal(second.status, 201);
    assert.equal(second.data.noPembelian.slice(0, 12), p.noPembelian.slice(0, 12));
    assert.equal(Number(second.data.noPembelian.slice(-3)), Number(p.noPembelian.slice(-3)) + 1);
    assert.equal((await ingByKode('BB-01')).stok, kopi.stok + 600);

    const after = (await pemilik.get('/api/purchases')).data;
    assert.equal(after[0].noPembelian, second.data.noPembelian, 'daftar pembelian terbaru lebih dulu');
    assert.equal((await kasir.get('/api/purchases')).status, 200);
  });

  it('FR-PUR-02: validasi pembelian (pemasok, item, jumlah, harga, tanggal) dan hanya Pemilik yang dapat mencatat', async () => {
    const supplier = (await suppliers())[0];
    const bahan = await ingByKode('BB-05');
    const base = { pemasokId: supplier.id, tanggalBeli: todayKey(), items: [{ bahanId: bahan.id, jumlah: 10, hargaBeli: 1000 }] };
    const cases = [
      [{ ...base, pemasokId: 99999 }, 400, 'SUPPLIER_REQUIRED'],
      [{ ...base, pemasokId: undefined }, 400, 'SUPPLIER_REQUIRED'],
      [{ ...base, items: [] }, 400, 'EMPTY_PURCHASE'],
      [{ ...base, items: undefined }, 400, 'EMPTY_PURCHASE'],
      [{ ...base, items: [{ bahanId: 99999, jumlah: 1, hargaBeli: 100 }] }, 400, 'INGREDIENT_NOT_FOUND'],
      [{ ...base, items: [{ bahanId: bahan.id, jumlah: 0, hargaBeli: 100 }] }, 400, 'INVALID_QUANTITY'],
      [{ ...base, items: [{ bahanId: bahan.id, jumlah: 1.5, hargaBeli: 100 }] }, 400, 'INVALID_QUANTITY'],
      [{ ...base, items: [{ bahanId: bahan.id, jumlah: 1, hargaBeli: -1 }] }, 400, 'INVALID_PRICE'],
      [{ ...base, items: [{ bahanId: bahan.id, jumlah: 1, hargaBeli: 10.5 }] }, 400, 'INVALID_PRICE'],
      [{ ...base, tanggalBeli: '16-12-2026' }, 400, 'INVALID_DATE']
    ];
    for (const [body, status, code] of cases) {
      const r = await pemilik.post('/api/purchases', body);
      assert.equal(r.status, status, `${code}: ${r.status} ${JSON.stringify(r.data)}`);
      assert.equal(r.data.error, code);
    }
    // Stok tidak berubah setelah percobaan gagal.
    assert.equal((await ingByKode('BB-05')).stok, bahan.stok);
    assert.equal((await kasir.post('/api/purchases', base)).status, 403);
    const baristaClient = await loggedIn(srv.base, 'barista');
    const byBarista = await baristaClient.post('/api/purchases', base);
    assert.equal(byBarista.status, 403);
  });
});

describe('Shift kerja (FR-SHF-01)', () => {
  let srv;
  let pemilik;
  let kasir;
  let pramusaji;
  let barista;
  let staff;

  before(async () => {
    srv = await startServer({ product: 'kopimax' });
    pemilik = await loggedIn(srv.base, 'pemilik');
    kasir = await loggedIn(srv.base, 'kasir');
    pramusaji = await loggedIn(srv.base, 'pramusaji');
    barista = await loggedIn(srv.base, 'barista');
    staff = (await pemilik.get('/api/users')).data;
  });
  after(async () => { await srv.close(); });

  it('FR-SHF-01: semua staf dapat melihat jadwal shift dan memfilter berdasarkan tanggal', async () => {
    const list = (await barista.get('/api/shifts')).data;
    assert.equal(list.length, 3);
    const today = todayKey();
    const besok = shiftDateKey(1);
    assert.deepEqual([...new Set(list.map((s) => s.tanggal))], [today, besok]);
    for (const s of list) {
      assert.ok(s.namaShift && /^\d{2}:\d{2}$/.test(s.jamMulai) && /^\d{2}:\d{2}$/.test(s.jamSelesai));
      assert.ok(Array.isArray(s.karyawan) && s.karyawan.length >= 1);
      for (const k of s.karyawan) assert.ok(k.id && k.nama && k.peran);
    }
    const hariIni = (await kasir.get(`/api/shifts?tanggal=${today}`)).data;
    assert.equal(hariIni.length, 2);
    assert.ok(hariIni.every((s) => s.tanggal === today));
    assert.deepEqual(hariIni.map((s) => s.jamMulai), ['08:00', '14:00']);
    assert.equal((await pramusaji.get(`/api/shifts?tanggal=${besok}`)).data.length, 1);
    assert.equal((await pramusaji.get('/api/shifts?tanggal=2020-01-01')).data.length, 0);
    assert.equal((await barista.get('/api/shifts?tanggal=16-12-2026')).status, 400);
  });

  it('FR-SHF-01: Pemilik dapat menambah, mengubah, dan menghapus shift dengan validasi lengkap', async () => {
    const kasirUser = staff.find((u) => u.username === 'kasir');
    const baristaUser = staff.find((u) => u.username === 'barista');
    const dapurUser = staff.find((u) => u.username === 'dapur');
    const tomorrow = shiftDateKey(2);
    const created = await pemilik.post('/api/shifts', {
      namaShift: 'Shift Malam', tanggal: tomorrow, jamMulai: '18:00', jamSelesai: '23:00',
      karyawanIds: [kasirUser.id, baristaUser.id, kasirUser.id]
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.namaShift, 'Shift Malam');
    assert.equal(created.data.tanggal, tomorrow);
    assert.deepEqual(created.data.karyawanIds, [kasirUser.id, baristaUser.id], 'karyawan ganda diabaikan');
    assert.equal(created.data.karyawan.length, 2);

    const base = { namaShift: 'Shift Uji', tanggal: tomorrow, jamMulai: '08:00', jamSelesai: '12:00', karyawanIds: [kasirUser.id] };
    const cases = [
      [{ ...base, namaShift: '' }, 400, 'INVALID_SHIFT_NAME'],
      [{ ...base, tanggal: 'besok' }, 400, 'INVALID_DATE'],
      [{ ...base, jamMulai: '8:00' }, 400, 'INVALID_TIME'],
      [{ ...base, jamSelesai: '25:00' }, 400, 'INVALID_TIME'],
      [{ ...base, jamMulai: '12:00', jamSelesai: '12:00' }, 400, 'INVALID_TIME_RANGE'],
      [{ ...base, jamMulai: '14:00', jamSelesai: '08:00' }, 400, 'INVALID_TIME_RANGE'],
      [{ ...base, karyawanIds: 'kasir' }, 400, 'INVALID_EMPLOYEES'],
      [{ ...base, karyawanIds: [] }, 400, 'INVALID_EMPLOYEES'],
      [{ ...base, karyawanIds: [99999] }, 400, 'EMPLOYEE_NOT_FOUND']
    ];
    for (const [body, status, code] of cases) {
      const r = await pemilik.post('/api/shifts', body);
      assert.equal(r.status, status, `${code}: ${r.status} ${JSON.stringify(r.data)}`);
      assert.equal(r.data.error, code);
    }

    // Karyawan nonaktif tidak dapat ditugaskan.
    const nonaktif = (await pemilik.post('/api/users', {
      nama: 'Staf Nonaktif', peran: 'KASIR', username: 'nonaktif.shift', password: 'rahasia123'
    })).data;
    assert.equal((await pemilik.patch(`/api/users/${nonaktif.id}`, { aktif: false })).status, 200);
    const inactiveShift = await pemilik.post('/api/shifts', { ...base, karyawanIds: [nonaktif.id] });
    assert.equal(inactiveShift.status, 400);
    assert.equal(inactiveShift.data.error, 'EMPLOYEE_NOT_FOUND');

    // Ubah shift: ganti jam dan karyawan.
    const patched = await pemilik.patch(`/api/shifts/${created.data.id}`, {
      jamMulai: '17:00', jamSelesai: '22:00', karyawanIds: [baristaUser.id, dapurUser.id]
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.data.jamMulai, '17:00');
    assert.equal(patched.data.jamSelesai, '22:00');
    assert.deepEqual(patched.data.karyawanIds, [baristaUser.id, dapurUser.id]);
    assert.equal((await pemilik.patch(`/api/shifts/${created.data.id}`, { jamSelesai: '16:00' })).status, 400);
    assert.equal((await pemilik.patch('/api/shifts/99999', { namaShift: 'X' })).status, 404);

    // Selain Pemilik tidak dapat mengubah shift.
    for (const c of [kasir, pramusaji, barista]) {
      assert.equal((await c.post('/api/shifts', base)).status, 403);
      assert.equal((await c.patch(`/api/shifts/${created.data.id}`, { namaShift: 'Diretas' })).status, 403);
      assert.equal((await c.del(`/api/shifts/${created.data.id}`)).status, 403);
    }

    assert.equal((await pemilik.del(`/api/shifts/${created.data.id}`)).status, 200);
    assert.equal((await pemilik.del(`/api/shifts/${created.data.id}`)).status, 404);
    assert.equal((await pemilik.get(`/api/shifts?tanggal=${tomorrow}`)).data.length, 0);
  });
});
