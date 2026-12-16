import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, loggedIn, domainHelpers } from './helpers.mjs';

describe('Manajemen Menu & Kategori (FR-MENU-01, FR-MENU-02, FR-MENU-03)', () => {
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

  it('FR-MENU-01: Pemilik dapat menambah item menu Makanan (porsi, alergen) dan Minuman (ukuran, suhu saji)', async () => {
    const cats = (await pemilik.get('/api/categories')).data;
    const kategoriMakanan = cats.find((c) => c.namaKategori === 'Makanan Ringan');
    const kategoriMinuman = cats.find((c) => c.namaKategori === 'Non-Kopi');

    const makanan = await pemilik.post('/api/menu-items', {
      kodeMenu: 'kp-13', namaMenu: 'Banana Cake', jenis: 'MAKANAN', kategoriId: kategoriMakanan.id,
      harga: 26000, deskripsi: 'Bolu pisang lembut.', porsi: '1 potong', alergen: 'Gluten, Telur', tersedia: true
    });
    assert.equal(makanan.status, 201, JSON.stringify(makanan.data));
    assert.equal(makanan.data.kodeMenu, 'KP-13');
    assert.equal(makanan.data.jenis, 'MAKANAN');
    assert.equal(makanan.data.porsi, '1 potong');
    assert.equal(makanan.data.alergen, 'Gluten, Telur');
    assert.equal(makanan.data.kategoriNama, 'Makanan Ringan');
    assert.equal(makanan.data.ukuran, undefined);
    assert.equal(makanan.data.tersedia, true);

    const minuman = await pemilik.post('/api/menu-items', {
      kodeMenu: 'KP-14', namaMenu: 'Kopi Kelapa', jenis: 'MINUMAN', kategoriId: kategoriMinuman.id,
      harga: 30000, ukuran: 'BESAR', suhuSaji: 'DINGIN'
    });
    assert.equal(minuman.status, 201, JSON.stringify(minuman.data));
    assert.equal(minuman.data.ukuran, 'BESAR');
    assert.equal(minuman.data.suhuSaji, 'DINGIN');
    assert.equal(minuman.data.porsi, undefined);

    // Filter daftar menu.
    const minumanSaja = (await pemilik.get('/api/menu-items?jenis=MINUMAN')).data;
    assert.ok(minumanSaja.length >= 10);
    assert.ok(minumanSaja.every((m) => m.jenis === 'MINUMAN'));
    const byKategori = (await pemilik.get(`/api/menu-items?kategoriId=${kategoriMakanan.id}`)).data;
    assert.ok(byKategori.every((m) => m.kategoriId === kategoriMakanan.id));
  });

  it('FR-MENU-01: validasi item menu (harga bulat > 0, jenis, kategori, kode unik, nama wajib)', async () => {
    const valid = { kodeMenu: 'KP-90', namaMenu: 'Menu Uji', jenis: 'MINUMAN', kategoriId: 1, harga: 15000 };
    const cases = [
      [{ ...valid, harga: 0 }, 400, 'INVALID_PRICE'],
      [{ ...valid, harga: -5000 }, 400, 'INVALID_PRICE'],
      [{ ...valid, harga: 1500.5 }, 400, 'INVALID_PRICE'],
      [{ ...valid, harga: 'lima belas ribu' }, 400, 'INVALID_PRICE'],
      [{ ...valid, jenis: 'LAINNYA' }, 400, 'INVALID_MENU_TYPE'],
      [{ ...valid, kategoriId: 9999 }, 400, 'INVALID_CATEGORY'],
      [{ ...valid, namaMenu: '   ' }, 400, 'INVALID_MENU_NAME'],
      [{ ...valid, kodeMenu: 'x' }, 400, 'INVALID_MENU_CODE'],
      [{ ...valid, ukuran: 'JUMBO' }, 400, 'INVALID_SIZE'],
      [{ ...valid, suhuSaji: 'HANGAT' }, 400, 'INVALID_TEMPERATURE']
    ];
    for (const [body, status, code] of cases) {
      const r = await pemilik.post('/api/menu-items', body);
      assert.equal(r.status, status, `${JSON.stringify(body)} → ${r.status} ${JSON.stringify(r.data)}`);
      assert.equal(r.data.error, code);
    }
    const created = await pemilik.post('/api/menu-items', valid);
    assert.equal(created.status, 201);
    const dup = await pemilik.post('/api/menu-items', { ...valid, kodeMenu: 'kp-90' });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error, 'MENU_CODE_TAKEN');
  });

  it('FR-MENU-01: Pemilik dapat mengubah item menu termasuk mengganti jenisnya', async () => {
    const created = (await pemilik.post('/api/menu-items', {
      kodeMenu: 'KP-91', namaMenu: 'Minuman Uji', jenis: 'MINUMAN', kategoriId: 1, harga: 12000, ukuran: 'KECIL', suhuSaji: 'PANAS'
    })).data;
    const patched = await pemilik.patch(`/api/menu-items/${created.id}`, {
      namaMenu: 'Makanan Uji', jenis: 'MAKANAN', harga: 17000, porsi: '2 potong', alergen: 'Kacang'
    });
    assert.equal(patched.status, 200, JSON.stringify(patched.data));
    assert.equal(patched.data.namaMenu, 'Makanan Uji');
    assert.equal(patched.data.jenis, 'MAKANAN');
    assert.equal(patched.data.harga, 17000);
    assert.equal(patched.data.porsi, '2 potong');
    assert.equal(patched.data.alergen, 'Kacang');
    assert.equal(patched.data.ukuran, undefined);
    assert.equal(patched.data.suhuSaji, undefined);
    assert.equal((await pemilik.patch(`/api/menu-items/${created.id}`, { harga: 0 })).status, 400);
    assert.equal((await pemilik.patch('/api/menu-items/99999', { namaMenu: 'X' })).status, 404);
  });

  it('FR-MENU-01: hanya Pemilik yang dapat menghapus item menu; resep menu ikut terhapus', async () => {
    const h = domainHelpers(pemilik);
    const target = await h.menuByKode('KP-09');
    const recipeBefore = await pemilik.get(`/api/menu-items/${target.id}/recipe`);
    assert.ok(recipeBefore.data.items.length > 0);
    assert.equal((await kasir.del(`/api/menu-items/${target.id}`)).status, 403);
    assert.equal((await pemilik.del(`/api/menu-items/${target.id}`)).status, 200);
    const after = await pemilik.get('/api/menu-items');
    assert.ok(!after.data.some((m) => m.id === target.id));
    assert.equal((await pemilik.get(`/api/menu-items/${target.id}/recipe`)).status, 404);
    assert.equal((await pemilik.del(`/api/menu-items/${target.id}`)).status, 404);
  });

  it('FR-MENU-02: Pemilik dan Kasir dapat mengubah ketersediaan; menu tidak tersedia tidak dapat dipesan', async () => {
    const h = domainHelpers(kasir);
    const menu = await h.menuByKode('KP-08');
    const off = await kasir.patch(`/api/menu-items/${menu.id}`, { tersedia: false });
    assert.equal(off.status, 200);
    assert.equal(off.data.tersedia, false);

    const reject = await pramusaji.post('/api/orders', { tipeLayanan: 'BAWA_PULANG', items: [{ menuId: menu.id, jumlah: 1 }] });
    assert.equal(reject.status, 400);
    assert.equal(reject.data.error, 'MENU_UNAVAILABLE');
    assert.match(reject.data.message, /Cokelat Panas/);

    // Filter tersedia=1 tidak memuat menu habis.
    const tersedia = (await pramusaji.get('/api/menu-items?tersedia=1')).data;
    assert.ok(!tersedia.some((m) => m.id === menu.id));

    const on = await pemilik.patch(`/api/menu-items/${menu.id}`, { tersedia: true });
    assert.equal(on.status, 200);
    assert.equal(on.data.tersedia, true);
    const okOrder = await pramusaji.post('/api/orders', { tipeLayanan: 'BAWA_PULANG', items: [{ menuId: menu.id, jumlah: 1 }] });
    assert.equal(okOrder.status, 201);
    assert.equal((await kasir.patch(`/api/menu-items/${menu.id}`, { tersedia: 'ya' })).status, 400);
  });

  it('FR-MENU-03: Pemilik dapat CRUD kategori; kategori yang masih dipakai tidak dapat dihapus', async () => {
    const created = await pemilik.post('/api/categories', { namaKategori: 'Signature', deskripsi: 'Menu andalan kedai.' });
    assert.equal(created.status, 201);
    const id = created.data.id;
    const dup = await pemilik.post('/api/categories', { namaKategori: 'signature' });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error, 'CATEGORY_NAME_TAKEN');
    assert.equal((await pemilik.post('/api/categories', { namaKategori: '' })).status, 400);

    const renamed = await pemilik.patch(`/api/categories/${id}`, { namaKategori: 'Signature Kedai', deskripsi: 'Diperbarui' });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.data.namaKategori, 'Signature Kedai');

    const inUse = (await pemilik.get('/api/categories')).data.find((c) => c.namaKategori === 'Espresso Based');
    const delUsed = await pemilik.del(`/api/categories/${inUse.id}`);
    assert.equal(delUsed.status, 409);
    assert.equal(delUsed.data.error, 'CATEGORY_IN_USE');

    assert.equal((await kasir.del(`/api/categories/${id}`)).status, 403);
    assert.equal((await pemilik.del(`/api/categories/${id}`)).status, 200);
    assert.equal((await pemilik.del(`/api/categories/${id}`)).status, 404);
    assert.ok(!(await pemilik.get('/api/categories')).data.some((c) => c.id === id));
  });
});

describe('Manajemen Meja & status otomatis (FR-TBL-01, FR-TBL-02)', () => {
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

  it('FR-TBL-01: Pemilik dapat menambah, mengubah, dan menghapus meja dengan validasi', async () => {
    const created = await pemilik.post('/api/tables', { noMeja: '07', kapasitas: 8 });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.noMeja, '07');
    assert.equal(created.data.kapasitas, 8);
    assert.equal(created.data.status, 'KOSONG');

    const dup = await pemilik.post('/api/tables', { noMeja: '07', kapasitas: 2 });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error, 'TABLE_NUMBER_TAKEN');
    assert.equal((await pemilik.post('/api/tables', { noMeja: '08', kapasitas: 0 })).status, 400);
    assert.equal((await pemilik.post('/api/tables', { noMeja: '08', kapasitas: 51 })).status, 400);
    assert.equal((await pemilik.post('/api/tables', { noMeja: '', kapasitas: 2 })).status, 400);
    assert.equal((await kasir.post('/api/tables', { noMeja: '08', kapasitas: 2 })).status, 403);

    const edited = await pemilik.patch(`/api/tables/${created.data.id}`, { noMeja: '07A', kapasitas: 10 });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.noMeja, '07A');
    assert.equal(edited.data.kapasitas, 10);

    const deleted = await pemilik.del(`/api/tables/${created.data.id}`);
    assert.equal(deleted.status, 200);
    assert.ok(!(await pemilik.get('/api/tables')).data.some((t) => t.id === created.data.id));
    assert.equal((await pemilik.del(`/api/tables/${created.data.id}`)).status, 404);
    assert.equal((await pemilik.patch('/api/tables/9999', { kapasitas: 2 })).status, 404);
  });

  it('FR-TBL-02: meja menjadi TERISI saat ada pesanan makan di tempat aktif dan KOSONG lagi setelah selesai/dibatalkan', async () => {
    const h = domainHelpers(pramusaji);
    const table = await h.freeTable();
    const menu = await h.menuByKode('KP-03');

    const order = (await pramusaji.post('/api/orders', {
      tipeLayanan: 'MAKAN_DI_TEMPAT', mejaId: table.id, items: [{ menuId: menu.id, jumlah: 1 }]
    })).data;
    let tables = (await pramusaji.get('/api/tables')).data;
    let t = tables.find((x) => x.id === table.id);
    assert.equal(t.status, 'TERISI');
    assert.equal(t.pesananAktif.noPesanan, order.noPesanan);
    assert.equal(t.pesananAktif.status, 'DITERIMA');

    // Meja terisi tidak dapat dihapus atau dipakai pesanan baru.
    assert.equal((await pemilik.del(`/api/tables/${table.id}`)).status, 409);
    const occupied = await pramusaji.post('/api/orders', {
      tipeLayanan: 'MAKAN_DI_TEMPAT', mejaId: table.id, items: [{ menuId: menu.id, jumlah: 1 }]
    });
    assert.equal(occupied.status, 409);
    assert.equal(occupied.data.error, 'TABLE_OCCUPIED');

    // Batalkan pesanan → meja kembali KOSONG.
    const cancel = await pramusaji.post(`/api/orders/${order.id}/status`, { status: 'DIBATALKAN', alasan: 'Salah meja' });
    assert.equal(cancel.status, 200);
    tables = (await pramusaji.get('/api/tables')).data;
    t = tables.find((x) => x.id === table.id);
    assert.equal(t.status, 'KOSONG');
    assert.equal(t.pesananAktif, null);

    // Pesanan kedua di meja yang sama → selesaikan penuh → meja KOSONG.
    const order2 = (await pramusaji.post('/api/orders', {
      tipeLayanan: 'MAKAN_DI_TEMPAT', mejaId: table.id, items: [{ menuId: menu.id, jumlah: 1 }]
    })).data;
    const item = order2.items[0];
    assert.equal((await kasir.post(`/api/orders/${order2.id}/items/${item.id}/status`, { status: 'DISIAPKAN' })).status, 200);
    assert.equal((await kasir.post(`/api/orders/${order2.id}/items/${item.id}/status`, { status: 'SIAP' })).status, 200);
    assert.equal((await pramusaji.post(`/api/orders/${order2.id}/status`, { status: 'DISAJIKAN' })).status, 200);
    await kasir.post(`/api/orders/${order2.id}/payments`, { jenis: 'TUNAI', uangDiterima: 30000 });
    // Setelah pembayaran namun belum selesai, meja masih TERISI.
    t = (await pramusaji.get('/api/tables')).data.find((x) => x.id === table.id);
    assert.equal(t.status, 'TERISI');
    const done = await kasir.post(`/api/orders/${order2.id}/status`, { status: 'SELESAI' });
    assert.equal(done.status, 200);
    t = (await pemilik.get('/api/tables')).data.find((x) => x.id === table.id);
    assert.equal(t.status, 'KOSONG');
  });
});
