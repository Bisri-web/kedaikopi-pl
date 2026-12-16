import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, loggedIn, domainHelpers } from './helpers.mjs';

describe('Pembayaran tunai & struk digital (FR-PAY-01, FR-PAY-02)', () => {
  let srv;
  let kasir;
  let pramusaji;
  let pemilik;

  before(async () => {
    srv = await startServer({ product: 'kopimax' });
    kasir = await loggedIn(srv.base, 'kasir');
    pramusaji = await loggedIn(srv.base, 'pramusaji');
    pemilik = await loggedIn(srv.base, 'pemilik');
  });
  after(async () => { await srv.close(); });

  it('FR-PAY-01: satu pesanan hanya dapat dibayar sekali dan struk mendapat nomor STR-YYYYMMDD-NNN berurutan', async () => {
    const h = domainHelpers(pramusaji);
    const o1 = await h.createTakeawayOrder('KP-01', 1); // 18.000
    const o2 = await h.createTakeawayOrder('KP-02', 1); // 22.000
    const before = (await kasir.get('/api/orders')).data.find((o) => o.status === 'SELESAI' && o.payment);
    assert.match(before.payment.noStruk, /^STR-\d{8}-\d{3}$/);

    const p1 = await kasir.post(`/api/orders/${o1.id}/payments`, { jenis: 'TUNAI', uangDiterima: 20000 });
    assert.equal(p1.status, 201, JSON.stringify(p1.data));
    assert.match(p1.data.payment.noStruk, /^STR-\d{8}-\d{3}$/);
    assert.equal(p1.data.payment.pesananId, o1.id);
    assert.equal(p1.data.payment.jenis, 'TUNAI');
    assert.equal(p1.data.payment.totalHarga, 18000);
    assert.equal(p1.data.payment.totalBayar, 18000);
    assert.equal(p1.data.payment.uangDiterima, 20000);
    assert.equal(p1.data.payment.kembalian, 2000);
    assert.equal(p1.data.payment.potonganPoin, 0);
    assert.equal(p1.data.order.lunas, true);
    assert.equal(p1.data.order.payment.noStruk, p1.data.payment.noStruk);

    const p2 = await pemilik.post(`/api/orders/${o2.id}/payments`, { jenis: 'TUNAI', uangDiterima: 22000 });
    assert.equal(p2.status, 201);
    assert.equal(p2.data.payment.kembalian, 0);
    const seq1 = Number(p1.data.payment.noStruk.slice(-3));
    const seq2 = Number(p2.data.payment.noStruk.slice(-3));
    assert.equal(p1.data.payment.noStruk.slice(0, 12), p2.data.payment.noStruk.slice(0, 12));
    assert.equal(seq2, seq1 + 1);

    // Pembayaran kedua untuk pesanan yang sama ditolak.
    const again = await kasir.post(`/api/orders/${o1.id}/payments`, { jenis: 'TUNAI', uangDiterima: 50000 });
    assert.equal(again.status, 409);
    assert.equal(again.data.error, 'ORDER_ALREADY_PAID');

    // Jenis pembayaran tidak dikenal.
    const o3 = await h.createTakeawayOrder('KP-01', 1);
    const badType = await kasir.post(`/api/orders/${o3.id}/payments`, { jenis: 'KRIPTO', uangDiterima: 50000 });
    assert.equal(badType.status, 400);
    assert.equal(badType.data.error, 'INVALID_PAYMENT_TYPE');
    assert.equal((await kasir.post(`/api/orders/99999/payments`, { jenis: 'TUNAI', uangDiterima: 50000 })).status, 404);

    // Pesanan yang sedang berjalan (belum selesai) tetap dapat dibayar lebih dulu.
    const o4 = await h.createTakeawayOrder('KP-01', 1);
    const early = await kasir.post(`/api/orders/${o4.id}/payments`, { jenis: 'TUNAI', uangDiterima: 18000 });
    assert.equal(early.status, 201);
    assert.equal((await kasir.get(`/api/orders/${o4.id}`)).data.lunas, true);
  });

  it('FR-PAY-02: pembayaran tunai memvalidasi uang diterima ≥ total bayar dan menghitung kembalian', async () => {
    const h = domainHelpers(pramusaji);
    const order = await h.createTakeawayOrder('KP-03', 2); // 50.000
    const short = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI', uangDiterima: 49999 });
    assert.equal(short.status, 400);
    assert.equal(short.data.error, 'INSUFFICIENT_CASH');
    assert.match(short.data.message, /50\.000/);
    const negative = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI', uangDiterima: -1000 });
    assert.equal(negative.status, 400);
    assert.equal(negative.data.error, 'INVALID_CASH');
    const decimal = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI', uangDiterima: 50000.5 });
    assert.equal(decimal.status, 400);
    assert.equal(decimal.data.error, 'INVALID_CASH');
    const missing = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI' });
    assert.equal(missing.status, 400);
    assert.equal(missing.data.error, 'INVALID_CASH');
    // Belum ada pembayaran tersimpan setelah semua percobaan gagal.
    assert.equal((await kasir.get(`/api/orders/${order.id}/payments`)).status, 404);

    const ok = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI', uangDiterima: 100000 });
    assert.equal(ok.status, 201);
    assert.equal(ok.data.payment.kembalian, 50000);

    // Struk digital untuk pembayaran tunai.
    const struk = await pramusaji.get(`/api/orders/${order.id}/struk`);
    assert.equal(struk.status, 200);
    const s = struk.data;
    assert.equal(s.noStruk, ok.data.payment.noStruk);
    assert.equal(s.noPesanan, order.noPesanan);
    assert.equal(s.noStruk, ok.data.struk.noStruk);
    assert.equal(s.produk, 'KopiMax');
    assert.equal(s.kedai, 'KedaiKopi');
    assert.equal(s.kasirNama, 'Siti Rahma');
    assert.equal(s.tipeLayanan, 'BAWA_PULANG');
    assert.equal(s.jenis, 'TUNAI');
    assert.equal(s.totalHarga, 50000);
    assert.equal(s.totalBayar, 50000);
    assert.equal(s.uangDiterima, 100000);
    assert.equal(s.kembalian, 50000);
    assert.equal(s.penyediaLayanan, null);
    assert.equal(s.items.length, 1);
    assert.equal(s.items[0].namaMenu, 'Kopi Susu Gula Aren');
    assert.equal(s.items[0].jumlah, 2);
    assert.equal(s.items[0].hargaSatuan, 25000);
    assert.equal(s.items[0].subtotal, 50000);
    assert.ok(s.waktuBayar);
    const payRes = await pramusaji.get(`/api/orders/${order.id}/payments`);
    assert.equal(payRes.status, 200);
    assert.equal(payRes.data.payment.noStruk, s.noStruk);
    assert.equal(payRes.data.struk.noStruk, s.noStruk);

    // Pesanan tanpa pembayaran → 404 PAYMENT_NOT_FOUND.
    const unpaid = await h.createTakeawayOrder('KP-01', 1);
    const noStruk = await pramusaji.get(`/api/orders/${unpaid.id}/struk`);
    assert.equal(noStruk.status, 404);
    assert.equal(noStruk.data.error, 'PAYMENT_NOT_FOUND');
    assert.equal((await pramusaji.get(`/api/orders/${unpaid.id}/payments`)).data.error, 'PAYMENT_NOT_FOUND');
    assert.equal((await pramusaji.get('/api/orders/99999/struk')).status, 404);
  });
});

describe('Pembayaran nontunai (FR-PAY-03)', () => {
  let srv;
  let kasir;
  let pramusaji;

  before(async () => {
    srv = await startServer({ product: 'kopimax' });
    kasir = await loggedIn(srv.base, 'kasir');
    pramusaji = await loggedIn(srv.base, 'pramusaji');
  });
  after(async () => { await srv.close(); });

  it('FR-PAY-03: pembayaran nontunai wajib penyedia layanan dan nomor referensi yang valid', async () => {
    const h = domainHelpers(pramusaji);
    const order = await h.createTakeawayOrder('KP-05', 1); // 30.000
    const cases = [
      [{ jenis: 'NONTUNAI', penyediaLayanan: '', noReferensi: 'REF-001' }, 'INVALID_PROVIDER'],
      [{ jenis: 'NONTUNAI', penyediaLayanan: 'Q', noReferensi: 'REF-001' }, 'INVALID_PROVIDER'],
      [{ jenis: 'NONTUNAI', penyediaLayanan: 'x'.repeat(51), noReferensi: 'REF-001' }, 'INVALID_PROVIDER'],
      [{ jenis: 'NONTUNAI', penyediaLayanan: 'QRIS' }, 'INVALID_REFERENCE'],
      [{ jenis: 'NONTUNAI', penyediaLayanan: 'QRIS', noReferensi: 'A' }, 'INVALID_REFERENCE'],
      [{ jenis: 'NONTUNAI', penyediaLayanan: 'QRIS', noReferensi: 'x'.repeat(65) }, 'INVALID_REFERENCE']
    ];
    for (const [body, code] of cases) {
      const r = await kasir.post(`/api/orders/${order.id}/payments`, body);
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.equal(r.data.error, code);
    }
    const ok = await kasir.post(`/api/orders/${order.id}/payments`, {
      jenis: 'NONTUNAI', penyediaLayanan: 'QRIS', noReferensi: 'QRIS-REF-998877', uangDiterima: 1
    });
    assert.equal(ok.status, 201, JSON.stringify(ok.data));
    const p = ok.data.payment;
    assert.equal(p.jenis, 'NONTUNAI');
    assert.equal(p.penyediaLayanan, 'QRIS');
    assert.equal(p.noReferensi, 'QRIS-REF-998877');
    assert.equal(p.uangDiterima, null);
    assert.equal(p.kembalian, null);
    assert.equal(p.totalBayar, 30000);
    const struk = await pramusaji.get(`/api/orders/${order.id}/struk`);
    assert.equal(struk.data.jenis, 'NONTUNAI');
    assert.equal(struk.data.penyediaLayanan, 'QRIS');
    assert.equal(struk.data.noReferensi, 'QRIS-REF-998877');
    // Transaksi seed hari ini juga nontunai.
    const todayPaid = (await kasir.get('/api/orders')).data.find((o) => o.status === 'DISAJIKAN' && o.payment);
    assert.equal(todayPaid.payment.jenis, 'NONTUNAI');
    assert.equal(todayPaid.payment.penyediaLayanan, 'QRIS');
  });
});

describe('Loyalitas pelanggan (FR-LOY-01, FR-LOY-02)', () => {
  let srv;
  let kasir;
  let pramusaji;
  let customers;

  const customerById = (id) => customers.find((c) => c.id === id);

  before(async () => {
    srv = await startServer({ product: 'kopimax' });
    kasir = await loggedIn(srv.base, 'kasir');
    pramusaji = await loggedIn(srv.base, 'pramusaji');
    customers = (await kasir.get('/api/customers')).data;
  });
  after(async () => { await srv.close(); });

  async function createOrderFor(customerId, items) {
    const h = domainHelpers(pramusaji);
    const mapped = [];
    for (const [kode, jumlah] of items) {
      const m = await h.menuByKode(kode);
      mapped.push({ menuId: m.id, jumlah });
    }
    const r = await pramusaji.post('/api/orders', { tipeLayanan: 'BAWA_PULANG', pelangganId: customerId, items: mapped });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    return r.data;
  }

  it('Data demo pelanggan & poin awal konsisten (saldo awal + poin pesanan demo)', () => {
    const rina = customers.find((c) => c.nama === 'Rina Wijaya');
    const doni = customers.find((c) => c.nama === 'Doni Kurniawan');
    const sari = customers.find((c) => c.nama === 'Sari Melati');
    assert.ok(rina && doni && sari);
    // Rina: saldo awal 15 + poin pesanan demo kemarin (total bayar 64.800 → 6 poin).
    assert.equal(rina.poinLoyalitas, 21);
    // Doni: saldo awal 4 + poin pesanan demo kemarin (37.000 → 3 poin).
    assert.equal(doni.poinLoyalitas, 7);
    assert.equal(sari.poinLoyalitas, 0);
  });

  it('FR-LOY-01: pembayaran pesanan pelanggan terdaftar mendapat floor(totalBayar / 10.000) poin dan tercatat pada mutasi', async () => {
    const rina = customers.find((c) => c.nama === 'Rina Wijaya');
    const before = rina.poinLoyalitas;
    const order = await createOrderFor(rina.id, [['KP-03', 2]]); // 50.000
    const pay = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI', uangDiterima: 50000 });
    assert.equal(pay.status, 201, JSON.stringify(pay.data));
    assert.equal(pay.data.payment.totalBayar, 50000);
    assert.equal(pay.data.payment.poinDiperoleh, 5);
    assert.equal(pay.data.payment.poinDipakai, 0);
    assert.equal(pay.data.order.pelanggan.poinLoyalitas, before + 5);
    assert.equal(pay.data.struk.poinDiperoleh, 5);

    const detail = (await kasir.get(`/api/customers/${rina.id}`)).data;
    assert.equal(detail.poinLoyalitas, before + 5);
    const mut = detail.riwayatPoin.find((m) => m.pesananId === order.id);
    assert.ok(mut);
    assert.equal(mut.perubahan, 5);
    assert.match(mut.keterangan, new RegExp(order.noPesanan));

    // Pembulatan ke bawah: total bayar 25.000 → 2 poin; 19.999 → 1 poin.
    const sari = customers.find((c) => c.nama === 'Sari Melati');
    const o2 = await createOrderFor(sari.id, [['KP-03', 1]]); // 25.000
    const p2 = await kasir.post(`/api/orders/${o2.id}/payments`, { jenis: 'TUNAI', uangDiterima: 25000 });
    assert.equal(p2.data.payment.poinDiperoleh, 2);
    assert.equal(p2.data.order.pelanggan.poinLoyalitas, 2);

    // Pesanan tanpa pelanggan terdaftar tidak mendapat poin.
    const o3 = await domainHelpers(pramusaji).createTakeawayOrder('KP-03', 1);
    const p3 = await kasir.post(`/api/orders/${o3.id}/payments`, { jenis: 'TUNAI', uangDiterima: 25000 });
    assert.equal(p3.data.payment.poinDiperoleh, 0);
    assert.equal(p3.data.order.pelanggan, null);
    customers = (await kasir.get('/api/customers')).data;
  });

  it('FR-LOY-02: penukaran poin memberi potongan Rp100/poin, dibatasi 50% total harga dan saldo pelanggan', async () => {
    const rina = customers.find((c) => c.nama === 'Rina Wijaya');
    const saldoAwal = rina.poinLoyalitas; // 26
    assert.ok(saldoAwal >= 10);
    const order = await createOrderFor(rina.id, [['KP-03', 2], ['KP-10', 1]]); // 72.000
    assert.equal(order.totalHarga, 72000);

    // Tukar 10 poin → potongan Rp1.000 → total bayar 71.000 → dapat 7 poin.
    const pay = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI', uangDiterima: 71000, poinDipakai: 10 });
    assert.equal(pay.status, 201, JSON.stringify(pay.data));
    const p = pay.data.payment;
    assert.equal(p.poinDipakai, 10);
    assert.equal(p.potonganPoin, 1000);
    assert.equal(p.totalHarga, 72000);
    assert.equal(p.totalBayar, 71000);
    assert.equal(p.uangDiterima, 71000);
    assert.equal(p.kembalian, 0);
    assert.equal(p.poinDiperoleh, 7, 'poin diperoleh dihitung dari total bayar setelah potongan poin');
    assert.equal(potongan(pay.data.struk), 1000);
    assert.equal(pay.data.struk.poinDipakai, 10);
    assert.equal(pay.data.struk.poinDiperoleh, 7);
    assert.equal(pay.data.order.pelanggan.poinLoyalitas, saldoAwal - 10 + 7);

    const detail = (await kasir.get(`/api/customers/${rina.id}`)).data;
    assert.equal(detail.poinLoyalitas, saldoAwal - 10 + 7);
    const muts = detail.riwayatPoin.filter((m) => m.pesananId === order.id);
    assert.deepEqual(muts.map((m) => m.perubahan).sort((a, b) => a - b), [-10, 7]);
    assert.ok(muts.some((m) => m.perubahan === -10 && /Penukaran poin/.test(m.keterangan)));
    assert.ok(muts.some((m) => m.perubahan === 7 && /Poin dari pesanan/.test(m.keterangan)));
    customers = (await kasir.get('/api/customers')).data;
  });

  it('FR-LOY-02: validasi penukaran poin (saldo kurang, melebihi 50%, tanpa pelanggan, nilai tidak valid)', async () => {
    const sari = customers.find((c) => c.nama === 'Sari Melati'); // saldo 2
    const order = await createOrderFor(sari.id, [['KP-04', 1]]); // 28.000
    const over = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI', uangDiterima: 50000, poinDipakai: 3 });
    assert.equal(over.status, 400);
    assert.equal(over.data.error, 'INSUFFICIENT_POINTS');
    const neg = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI', uangDiterima: 50000, poinDipakai: -1 });
    assert.equal(neg.status, 400);
    assert.equal(neg.data.error, 'INVALID_POINTS');
    // Belum ada pembayaran yang tersimpan.
    assert.equal((await kasir.get(`/api/orders/${order.id}/payments`)).status, 404);

    // Tukar 2 poin (saldo pas) → potongan 200 → total bayar 27.800 → dapat 2 poin.
    const pas = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI', uangDiterima: 27800, poinDipakai: 2 });
    assert.equal(pas.status, 201, JSON.stringify(pas.data));
    assert.equal(pas.data.payment.potonganPoin, 200);
    assert.equal(pas.data.payment.totalBayar, 27800);
    assert.equal(pas.data.payment.poinDiperoleh, 2);
    assert.equal(pas.data.order.pelanggan.poinLoyalitas, 2);

    // Tanpa pelanggan terdaftar → LOYALTY_NOT_APPLICABLE.
    const tanpaPelanggan = await domainHelpers(pramusaji).createTakeawayOrder('KP-01', 1);
    const notApplicable = await kasir.post(`/api/orders/${tanpaPelanggan.id}/payments`, { jenis: 'TUNAI', uangDiterima: 18000, poinDipakai: 1 });
    assert.equal(notApplicable.status, 400);
    assert.equal(notApplicable.data.error, 'LOYALTY_NOT_APPLICABLE');

    // Batas 50%: kumpulkan poin besar lalu tukar melebihi batas pada pesanan kecil.
    const rina = customers.find((c) => c.nama === 'Rina Wijaya');
    const besar = await createOrderFor(rina.id, [['KP-12', 63]]); // 2.016.000 → 201 poin
    const bayarBesar = await kasir.post(`/api/orders/${besar.id}/payments`, { jenis: 'TUNAI', uangDiterima: 2016000 });
    assert.equal(bayarBesar.status, 201);
    assert.equal(bayarBesar.data.payment.poinDiperoleh, 201);
    const saldo = bayarBesar.data.order.pelanggan.poinLoyalitas;
    assert.ok(saldo >= 91);
    const kecil = await createOrderFor(rina.id, [['KP-01', 1]]); // 18.000 → maks 90 poin (50% = 9.000)
    const limit = await kasir.post(`/api/orders/${kecil.id}/payments`, { jenis: 'TUNAI', uangDiterima: 20000, poinDipakai: 91 });
    assert.equal(limit.status, 400);
    assert.equal(limit.data.error, 'POINTS_EXCEED_LIMIT');
    assert.match(limit.data.message, /90 poin/);
    // Tepat 50% diizinkan: 90 poin = Rp9.000 → total bayar 9.000 → dapat 0 poin (9.000 / 10.000).
    const pasLimit = await kasir.post(`/api/orders/${kecil.id}/payments`, { jenis: 'TUNAI', uangDiterima: 9000, poinDipakai: 90 });
    assert.equal(pasLimit.status, 201, JSON.stringify(pasLimit.data));
    assert.equal(pasLimit.data.payment.potonganPoin, 9000);
    assert.equal(pasLimit.data.payment.totalBayar, 9000);
    assert.equal(pasLimit.data.payment.poinDiperoleh, 0);
    assert.equal(pasLimit.data.order.pelanggan.poinLoyalitas, saldo - 90);
  });
});

function potongan(struk) {
  return struk.potonganPoin;
}
