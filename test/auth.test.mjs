import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, loggedIn, domainHelpers } from './helpers.mjs';

describe('Autentikasi & sesi (FR-USR-01)', () => {
  let srv;
  before(async () => { srv = await startServer({ product: 'kopipro' }); });
  after(async () => { await srv.close(); });

  it('FR-USR-01: login berhasil mengembalikan user tanpa hash, cookie HttpOnly SameSite=Lax, dan sesi 12 jam', async () => {
    const c = client(srv.base);
    const r = await c.login('kasir', 'kasir123');
    assert.equal(r.status, 200);
    assert.equal(r.data.user.username, 'kasir');
    assert.equal(r.data.user.peran, 'KASIR');
    assert.equal(r.data.user.nama, 'Siti Rahma');
    assert.equal(r.data.user.hash, undefined);
    assert.equal(r.data.user.salt, undefined);
    const sc = r.headers.get('set-cookie');
    assert.match(sc, /^sid=[a-f0-9]{64};/);
    assert.match(sc, /HttpOnly/);
    assert.match(sc, /SameSite=Lax/);
    assert.match(sc, /Path=\//);
    assert.match(sc, /Max-Age=43200/);

    const db = srv.app.ctx.store.data;
    const session = db.sessions.find((s) => `sid=${s.token}` === c.cookie);
    assert.ok(session);
    assert.equal(session.expiresAt - Date.parse(session.createdAt), 12 * 60 * 60 * 1000);

    const me = await c.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.data.user.username, 'kasir');
    assert.equal(me.data.user.hash, undefined);
  });

  it('FR-USR-01: kata sandi disimpan sebagai hash scrypt bergaram, bukan teks biasa', () => {
    const db = srv.app.ctx.store.data;
    const user = db.users.find((u) => u.username === 'pemilik');
    assert.ok(user.salt && user.salt.length >= 32);
    assert.ok(user.hash && user.hash.length === 128);
    assert.ok(!JSON.stringify(db.users).includes('pemilik123'));
    assert.ok(!JSON.stringify(db.users).includes('kasir123'));
  });

  it('FR-USR-01: kredensial salah, kosong, atau pengguna tidak dikenal ditolak', async () => {
    const c = client(srv.base);
    assert.equal((await c.post('/api/auth/login', { username: 'kasir', password: 'salah' })).status, 401);
    assert.equal((await c.post('/api/auth/login', { username: 'tidakada', password: 'kasir123' })).status, 401);
    const empty = await c.post('/api/auth/login', { username: '', password: '' });
    assert.equal(empty.status, 400);
    assert.equal(empty.data.error, 'INVALID_CREDENTIALS_INPUT');
    assert.equal(c.cookie, '');
  });

  it('FR-USR-01: tanpa sesi, endpoint terproteksi mengembalikan 401', async () => {
    const c = client(srv.base);
    for (const url of ['/api/auth/me', '/api/orders', '/api/menu-items', '/api/tables', '/api/users', '/api/reports/sales']) {
      const r = await c.get(url);
      assert.equal(r.status, 401, `${url} harus 401`);
      assert.equal(r.data.error, 'UNAUTHORIZED');
    }
    const bogus = client(srv.base);
    bogus.cookie = 'sid=tokenpalsu';
    assert.equal((await bogus.get('/api/auth/me')).status, 401);
  });

  it('FR-USR-01: logout menghapus sesi sehingga token lama tidak berlaku lagi', async () => {
    const c = client(srv.base);
    await c.login('pramusaji', 'pramusaji123');
    const oldCookie = c.cookie;
    const out = await c.post('/api/auth/logout');
    assert.equal(out.status, 200);
    assert.match(out.headers.get('set-cookie'), /sid=;/);
    assert.match(out.headers.get('set-cookie'), /Max-Age=0/);
    assert.equal((await c.get('/api/auth/me')).status, 401);

    const replay = client(srv.base);
    replay.cookie = oldCookie;
    assert.equal((await replay.get('/api/auth/me')).status, 401);
    assert.ok(!srv.app.ctx.store.data.sessions.some((s) => `sid=${s.token}` === oldCookie));
  });

  it('FR-USR-01: sesi kedaluwarsa setelah 12 jam tidak lagi diterima', async () => {
    const c = client(srv.base);
    await c.login('barista', 'barista123');
    const db = srv.app.ctx.store.data;
    const session = db.sessions.find((s) => `sid=${s.token}` === c.cookie);
    session.expiresAt = Date.now() - 1000;
    const r = await c.get('/api/auth/me');
    assert.equal(r.status, 401);
  });
});

describe('Manajemen pengguna & peran (FR-USR-02)', () => {
  let srv;
  let pemilik;
  before(async () => {
    srv = await startServer({ product: 'kopipro' });
    pemilik = await loggedIn(srv.base, 'pemilik');
  });
  after(async () => { await srv.close(); });

  it('FR-USR-02: Pemilik dapat melihat daftar akun staf tanpa data sensitif', async () => {
    const r = await pemilik.get('/api/users');
    assert.equal(r.status, 200);
    assert.ok(r.data.length >= 6);
    for (const u of r.data) {
      assert.equal(u.hash, undefined);
      assert.equal(u.salt, undefined);
      assert.ok(['PEMILIK', 'KASIR', 'PRAMUSAJI', 'BARISTA', 'STAF_DAPUR'].includes(u.peran));
    }
    const usernames = r.data.map((u) => u.username);
    for (const uname of ['pemilik', 'kasir', 'pramusaji', 'barista', 'dapur']) assert.ok(usernames.includes(uname));
  });

  it('FR-USR-02: Pemilik dapat membuat akun staf baru dan akun tersebut dapat login', async () => {
    const r = await pemilik.post('/api/users', {
      nama: 'Maya Putri', peran: 'BARISTA', username: 'maya.barista', password: 'rahasia123',
      noTelepon: '081299990000', tanggalMasuk: '2026-12-01', spesialisasi: 'Latte Art'
    });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.equal(r.data.username, 'maya.barista');
    assert.equal(r.data.peran, 'BARISTA');
    assert.equal(r.data.spesialisasi, 'Latte Art');
    assert.equal(r.data.aktif, true);
    assert.equal(r.data.hash, undefined);

    const maya = client(srv.base);
    const login = await maya.login('maya.barista', 'rahasia123');
    assert.equal(login.data.user.peran, 'BARISTA');
    assert.equal((await maya.get('/api/auth/me')).status, 200);
  });

  it('FR-USR-02: validasi input akun staf (username ganda, sandi lemah, peran/telepon tidak valid)', async () => {
    const base = { nama: 'Staf Uji', peran: 'KASIR', username: 'kasir', password: 'rahasia123' };
    const dup = await pemilik.post('/api/users', base);
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error, 'USERNAME_TAKEN');
    assert.equal((await pemilik.post('/api/users', { ...base, username: 'staf.baru', password: '123' })).status, 400);
    assert.equal((await pemilik.post('/api/users', { ...base, username: 'staf.baru', peran: 'MANAJER' })).status, 400);
    assert.equal((await pemilik.post('/api/users', { ...base, username: 'staf.baru', noTelepon: 'abc' })).status, 400);
    assert.equal((await pemilik.post('/api/users', { ...base, username: 'ab' })).status, 400);
    assert.equal((await pemilik.post('/api/users', { ...base, username: 'staf.baru', password: '' })).status, 400);
  });

  it('FR-USR-02: Pemilik dapat mengubah data staf, mengganti kata sandi, dan menonaktifkan akun', async () => {
    const created = await pemilik.post('/api/users', {
      nama: 'Rian Kasir', peran: 'KASIR', username: 'rian', password: 'password1', targetPenjualanHarian: 1000000
    });
    assert.equal(created.status, 201);
    const id = created.data.id;
    const rian = client(srv.base);
    await rian.login('rian', 'password1');

    const upd = await pemilik.patch(`/api/users/${id}`, { nama: 'Rian Pratama', targetPenjualanHarian: 1750000, password: 'password2' });
    assert.equal(upd.status, 200);
    assert.equal(upd.data.nama, 'Rian Pratama');
    assert.equal(upd.data.targetPenjualanHarian, 1750000);

    const oldPass = client(srv.base);
    assert.equal((await oldPass.post('/api/auth/login', { username: 'rian', password: 'password1' })).status, 401);
    const newPass = client(srv.base);
    assert.equal((await newPass.post('/api/auth/login', { username: 'rian', password: 'password2' })).status, 200);
    assert.equal((await rian.get('/api/auth/me')).status, 200);

    // Nonaktifkan: sesi yang sedang berjalan langsung tidak berlaku dan login ditolak.
    const off = await pemilik.patch(`/api/users/${id}`, { aktif: false });
    assert.equal(off.status, 200);
    assert.equal(off.data.aktif, false);
    assert.equal((await rian.get('/api/auth/me')).status, 401);
    const rejected = await client(srv.base).post('/api/auth/login', { username: 'rian', password: 'password2' });
    assert.equal(rejected.status, 401);

    // Aktifkan kembali.
    assert.equal((await pemilik.patch(`/api/users/${id}`, { aktif: true })).status, 200);
    const active = client(srv.base);
    assert.equal((await active.login('rian', 'password2')).status, 200);

    // Peran diubah menjadi PRAMUSAJI dengan area layanan.
    const changed = await pemilik.patch(`/api/users/${id}`, { peran: 'PRAMUSAJI', areaLayanan: 'Teras' });
    assert.equal(changed.status, 200);
    assert.equal(changed.data.peran, 'PRAMUSAJI');
    assert.equal(changed.data.areaLayanan, 'Teras');
    assert.equal((await active.get('/api/auth/me')).data.user.peran, 'PRAMUSAJI');
  });

  it('FR-USR-02: Pemilik tidak dapat menonaktifkan atau menurunkan perannya sendiri', async () => {
    const me = (await pemilik.get('/api/auth/me')).data.user;
    const deactivate = await pemilik.patch(`/api/users/${me.id}`, { aktif: false });
    assert.equal(deactivate.status, 400);
    assert.equal(deactivate.data.error, 'CANNOT_DEACTIVATE_SELF');
    const demote = await pemilik.patch(`/api/users/${me.id}`, { peran: 'KASIR' });
    assert.equal(demote.status, 400);
    assert.equal(demote.data.error, 'CANNOT_DEMOTE_SELF');
    assert.equal((await pemilik.patch('/api/users/9999', { nama: 'X' })).status, 404);
  });

  it('FR-USR-02: selain Pemilik tidak dapat mengelola akun staf', async () => {
    for (const uname of ['kasir', 'pramusaji', 'barista', 'dapur']) {
      const c = await loggedIn(srv.base, uname);
      assert.equal((await c.get('/api/users')).status, 403, `${uname} GET /api/users`);
      assert.equal((await c.post('/api/users', { nama: 'X', peran: 'KASIR', username: 'xx' + uname, password: 'rahasia123' })).status, 403);
      assert.equal((await c.patch('/api/users/2', { nama: 'Diretas' })).status, 403);
    }
  });
});

describe('Otorisasi berbasis peran (FR-USR-03)', () => {
  let srv;
  let pemilik;
  let kasir;
  let pramusaji;
  let barista;
  let dapur;
  let orderSiap;
  let orderDiterima;

  before(async () => {
    srv = await startServer({ product: 'kopipro' });
    pemilik = await loggedIn(srv.base, 'pemilik');
    kasir = await loggedIn(srv.base, 'kasir');
    pramusaji = await loggedIn(srv.base, 'pramusaji');
    barista = await loggedIn(srv.base, 'barista');
    dapur = await loggedIn(srv.base, 'dapur');
    // Siapkan satu pesanan yang sudah disajikan + lunas untuk uji transisi.
    const h = domainHelpers(kasir);
    const menuMinuman = await h.menuByKode('KP-01');
    const menuMakanan = await h.menuByKode('KP-10');
    const created = await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG',
      items: [{ menuId: menuMinuman.id, jumlah: 1 }, { menuId: menuMakanan.id, jumlah: 1 }]
    });
    assert.equal(created.status, 201);
    orderDiterima = created.data;
    for (const it of orderDiterima.items) {
      const staf = it.jenis === 'MINUMAN' ? barista : dapur;
      assert.equal((await staf.post(`/api/orders/${orderDiterima.id}/items/${it.id}/status`, { status: 'DISIAPKAN' })).status, 200);
      assert.equal((await staf.post(`/api/orders/${orderDiterima.id}/items/${it.id}/status`, { status: 'SIAP' })).status, 200);
    }
    orderSiap = (await pramusaji.post(`/api/orders/${orderDiterima.id}/status`, { status: 'DISAJIKAN' })).data;
    const pay = await kasir.post(`/api/orders/${orderDiterima.id}/payments`, { jenis: 'TUNAI', uangDiterima: 100000 });
    assert.equal(pay.status, 201);
  });
  after(async () => { await srv.close(); });

  it('FR-USR-03: matriks akses pengelolaan master data sesuai peran (403 untuk yang tidak berwenang)', async () => {
    const menu = (await pemilik.get('/api/menu-items')).data[0];
    const cases = [
      ['KASIR', kasir, 'POST', '/api/menu-items', { kodeMenu: 'X-01', namaMenu: 'X', jenis: 'MINUMAN', kategoriId: 1, harga: 1000 }],
      ['PRAMUSAJI', pramusaji, 'POST', '/api/menu-items', { kodeMenu: 'X-01', namaMenu: 'X', jenis: 'MINUMAN', kategoriId: 1, harga: 1000 }],
      ['BARISTA', barista, 'POST', '/api/menu-items', { kodeMenu: 'X-01', namaMenu: 'X', jenis: 'MINUMAN', kategoriId: 1, harga: 1000 }],
      ['KASIR', kasir, 'POST', '/api/categories', { namaKategori: 'Baru' }],
      ['KASIR', kasir, 'POST', '/api/tables', { noMeja: '99', kapasitas: 2 }],
      ['PRAMUSAJI', pramusaji, 'POST', '/api/tables', { noMeja: '99', kapasitas: 2 }],
      ['KASIR', kasir, 'POST', '/api/promotions', { kodePromo: 'ABC', namaPromo: 'ABC', jenisDiskon: 'PERSENTASE', nilaiDiskon: 5, tanggalMulai: '2020-01-01', tanggalAkhir: '2099-01-01' }],
      ['KASIR', kasir, 'POST', '/api/ingredients', { kodeBahan: 'ZZ-01', namaBahan: 'Z', satuan: 'gram', stok: 1, stokMinimum: 1 }],
      ['KASIR', kasir, 'POST', '/api/suppliers', { namaPemasok: 'Z' }],
      ['KASIR', kasir, 'POST', '/api/purchases', { pemasokId: 1, items: [] }],
      ['PRAMUSAJI', pramusaji, 'POST', '/api/users', { nama: 'X', peran: 'KASIR', username: 'xyz', password: 'rahasia123' }]
    ];
    for (const [label, c, method, url, body] of cases) {
      const r = await c.request(method, url, body);
      assert.equal(r.status, 403, `${label} ${method} ${url} harus 403, dapat ${r.status} ${JSON.stringify(r.data)}`);
      assert.equal(r.data.error, 'FORBIDDEN');
    }
    // Kasir hanya boleh mengubah ketersediaan menu, bukan harga.
    const forbiddenPatch = await kasir.patch(`/api/menu-items/${menu.id}`, { harga: 1 });
    assert.equal(forbiddenPatch.status, 403);
    const allowedPatch = await kasir.patch(`/api/menu-items/${menu.id}`, { tersedia: !menu.tersedia });
    assert.equal(allowedPatch.status, 200);
    assert.equal(allowedPatch.data.tersedia, !menu.tersedia);
    assert.equal((await kasir.patch(`/api/menu-items/${menu.id}`, { tersedia: menu.tersedia, harga: 1 })).status, 403);
    // Pastikan menu kembali tersedia (percobaan patch terlarang tidak boleh mengubah data).
    const restored = await kasir.patch(`/api/menu-items/${menu.id}`, { tersedia: menu.tersedia });
    assert.equal(restored.status, 200);
    assert.equal(restored.data.tersedia, menu.tersedia);
    assert.equal(restored.data.harga, menu.harga);
  });

  it('FR-USR-03: hanya Pramusaji/Kasir/Pemilik yang dapat membuat pesanan', async () => {
    const menu = (await kasir.get('/api/menu-items')).data[0];
    const body = { tipeLayanan: 'BAWA_PULANG', items: [{ menuId: menu.id, jumlah: 1 }] };
    assert.equal((await barista.post('/api/orders', body)).status, 403);
    assert.equal((await dapur.post('/api/orders', body)).status, 403);
    assert.equal((await kasir.post('/api/orders', body)).status, 201);
    assert.equal((await pemilik.post('/api/orders', body)).status, 201);
    assert.equal((await pramusaji.post('/api/orders', body)).status, 201);
  });

  it('FR-USR-03: hanya Barista/Staf Dapur/Kasir/Pemilik yang memproses item, Pramusaji ditolak', async () => {
    const h = domainHelpers(kasir);
    const menuMin = await h.menuByKode('KP-01');
    const menuMak = await h.menuByKode('KP-10');
    const order = (await pramusaji.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG', items: [{ menuId: menuMin.id, jumlah: 1 }, { menuId: menuMak.id, jumlah: 1 }]
    })).data;
    const itemMin = order.items.find((i) => i.jenis === 'MINUMAN');
    const itemMak = order.items.find((i) => i.jenis === 'MAKANAN');
    // Pramusaji tidak dapat memproses item.
    assert.equal((await pramusaji.post(`/api/orders/${order.id}/items/${itemMin.id}/status`, { status: 'DISIAPKAN' })).status, 403);
    // Barista hanya Minuman, Staf Dapur hanya Makanan.
    assert.equal((await barista.post(`/api/orders/${order.id}/items/${itemMak.id}/status`, { status: 'DISIAPKAN' })).status, 403);
    assert.equal((await dapur.post(`/api/orders/${order.id}/items/${itemMin.id}/status`, { status: 'DISIAPKAN' })).status, 403);
    assert.equal((await barista.post(`/api/orders/${order.id}/items/${itemMin.id}/status`, { status: 'DISIAPKAN' })).status, 200);
    assert.equal((await dapur.post(`/api/orders/${order.id}/items/${itemMak.id}/status`, { status: 'DISIAPKAN' })).status, 200);
    // Kasir & Pemilik dapat memproses item apa pun.
    assert.equal((await kasir.post(`/api/orders/${order.id}/items/${itemMin.id}/status`, { status: 'SIAP' })).status, 200);
    assert.equal((await pemilik.post(`/api/orders/${order.id}/items/${itemMak.id}/status`, { status: 'SIAP' })).status, 200);
  });

  it('FR-USR-03: pembayaran hanya oleh Kasir/Pemilik, penyelesaian hanya oleh Kasir/Pemilik, pembatalan oleh Pramusaji/Kasir/Pemilik', async () => {
    const h = domainHelpers(pramusaji);
    const order = await h.createTakeawayOrder('KP-01', 1);
    // Barista, Staf Dapur, Pramusaji tidak dapat membayar.
    for (const c of [barista, dapur, pramusaji]) {
      assert.equal((await c.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI', uangDiterima: 50000 })).status, 403);
    }
    // Barista & Staf Dapur tidak dapat mengubah status pesanan secara langsung.
    assert.equal((await barista.post(`/api/orders/${order.id}/status`, { status: 'DIBATALKAN', alasan: 'x' })).status, 403);
    assert.equal((await dapur.post(`/api/orders/${order.id}/status`, { status: 'DIBATALKAN', alasan: 'x' })).status, 403);
    // Pramusaji tidak dapat membayar/menyelesaikan, tetapi dapat membatalkan pesanan DITERIMA.
    const cancel = await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'DIBATALKAN', alasan: 'Pelanggan berubah pikiran' });
    assert.equal(cancel.status, 200);
    assert.equal(cancel.data.status, 'DIBATALKAN');
    // Pemilik dapat membayar pesanan lain.
    const order2 = await h.createTakeawayOrder('KP-01', 1);
    assert.equal((await pemilik.post(`/api/orders/${order2.id}/payments`, { jenis: 'TUNAI', uangDiterima: 50000 })).status, 201);
  });

  it('FR-USR-03: laporan penjualan hanya untuk Pemilik', async () => {
    for (const c of [kasir, pramusaji, barista, dapur]) {
      assert.equal((await c.get('/api/reports/sales')).status, 403);
      assert.equal((await c.get('/api/reports/sales.csv')).status, 403);
    }
    assert.equal((await pemilik.get('/api/reports/sales')).status, 200);
    assert.equal((await pemilik.get('/api/reports/sales.csv')).status, 200);
  });

  it('FR-PRP-04 & FR-PRP-05: hanya peran berwenang yang dapat menyajikan dan menyelesaikan pesanan', async () => {
    const h = domainHelpers(kasir);
    const order = await h.createTakeawayOrder('KP-01', 1);
    const item = order.items[0];
    await barista.post(`/api/orders/${order.id}/items/${item.id}/status`, { status: 'DISIAPKAN' });
    await barista.post(`/api/orders/${order.id}/items/${item.id}/status`, { status: 'SIAP' });
    // Barista & Staf Dapur tidak dapat menyajikan.
    assert.equal((await barista.post(`/api/orders/${order.id}/status`, { status: 'DISAJIKAN' })).status, 403);
    assert.equal((await dapur.post(`/api/orders/${order.id}/status`, { status: 'DISAJIKAN' })).status, 403);
    assert.equal((await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'DISAJIKAN' })).status, 200);
    // Belum dibayar: Kasir/Pemilik belum dapat menyelesaikan (409).
    const unpaid = await kasir.post(`/api/orders/${order.id}/status`, { status: 'SELESAI' });
    assert.equal(unpaid.status, 409);
    assert.equal(unpaid.data.error, 'ORDER_NOT_PAID');
    // Pramusaji tidak dapat menyelesaikan meskipun sudah dibayar.
    const pay = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'TUNAI', uangDiterima: 50000 });
    assert.equal(pay.status, 201);
    assert.equal((await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'SELESAI' })).status, 403);
    assert.equal((await barista.post(`/api/orders/${order.id}/status`, { status: 'SELESAI' })).status, 403);
    const done = await kasir.post(`/api/orders/${order.id}/status`, { status: 'SELESAI' });
    assert.equal(done.status, 200);
    assert.equal(done.data.status, 'SELESAI');
  });

  it('FR-USR-03: pelanggan hanya dapat diakses Pemilik/Kasir/Pramusaji', async () => {
    assert.equal((await barista.get('/api/customers')).status, 403);
    assert.equal((await dapur.get('/api/customers')).status, 403);
    assert.equal((await barista.post('/api/customers', { nama: 'X', noTelepon: '081234567890' })).status, 403);
    assert.equal((await kasir.get('/api/customers')).status, 200);
    assert.equal((await pramusaji.get('/api/customers')).status, 200);
    assert.equal((await pemilik.get('/api/customers')).status, 200);
    // Shift dapat dilihat semua staf.
    assert.equal((await barista.get('/api/shifts')).status, 404); // KopiPro tidak punya shiftKerja
    void orderSiap;
  });
});
