import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ConfigError, REPO_ROOT, loadFeatureModel, loadRuntimeConfig, validateProductConfig
} from '../src/core/config.mjs';
import { startServer, client, loggedIn } from './helpers.mjs';

const model = loadFeatureModel();
const CORE = ['manajemenMenu', 'penggunaPeran', 'pemesanan', 'penyiapanPesanan', 'pembayaranTunai', 'manajemenMeja'];
const configWith = (features) => ({ product: 'uji', name: 'Uji', features });
const codes = (errors) => errors.map((e) => e.code);
const baseValid = [...CORE, 'laporanRingkas'];

describe('Model fitur & validasi konfigurasi (FR-CFG-01)', () => {
  it('FR-CFG-01: model fitur memiliki 18 fitur, 1 grup XOR, 1 grup OR, dan 4 batasan lintas-pohon', () => {
    const features = [...model.index.values()].filter((n) => !n.isRoot);
    assert.equal(features.length, 18);
    assert.equal(model.groups.filter((g) => g.type === 'xor').length, 1);
    assert.equal(model.groups.filter((g) => g.type === 'or').length, 1);
    const orGroup = model.groups.find((g) => g.type === 'or');
    assert.deepEqual(orGroup.members.sort(), ['diskonNominal', 'diskonPersentase']);
    assert.equal(model.constraints.length, 4);
    assert.deepEqual(model.constraints.map((c) => c.id), ['C1', 'C2', 'C3', 'C4']);
  });

  it('FR-CFG-01: tiga konfigurasi produk valid dengan jumlah fitur 7, 15, dan 17', () => {
    const expected = {
      kopilite: { count: 7, includes: ['laporanRingkas'], excludes: ['laporanAnalitik', 'promosiDiskon', 'shiftKerja'] },
      kopipro: { count: 15, includes: ['laporanAnalitik', 'pembayaranNontunai', 'promosiDiskon', 'diskonPersentase', 'pelangganTerdaftar', 'loyalitasPelanggan', 'pelacakanStok', 'resepPemakaianBahan', 'pembelianBahan'], excludes: ['diskonNominal', 'shiftKerja', 'laporanRingkas'] },
      kopimax: { count: 17, includes: ['laporanAnalitik', 'pembayaranNontunai', 'promosiDiskon', 'diskonPersentase', 'diskonNominal', 'pelangganTerdaftar', 'loyalitasPelanggan', 'pelacakanStok', 'resepPemakaianBahan', 'pembelianBahan', 'shiftKerja'], excludes: ['laporanRingkas'] }
    };
    for (const [product, exp] of Object.entries(expected)) {
      const runtime = loadRuntimeConfig({ rootDir: REPO_ROOT, configPath: path.join(REPO_ROOT, 'config', 'products', `${product}.json`) });
      assert.equal(runtime.product, product);
      assert.equal(runtime.featureList.length, exp.count, `jumlah fitur ${product}`);
      for (const f of exp.includes) assert.equal(runtime.isEnabled(f), true, `${product} harus memuat ${f}`);
      for (const f of exp.excludes) assert.equal(runtime.isEnabled(f), false, `${product} tidak boleh memuat ${f}`);
      for (const f of CORE) assert.equal(runtime.isEnabled(f), true, `${product} wajib memuat fitur inti ${f}`);
    }
  });

  it('FR-CFG-01: konfigurasi valid lolos tanpa pelanggaran', () => {
    assert.deepEqual(validateProductConfig(model, configWith(baseValid)), []);
    const all = [...CORE, 'laporanAnalitik', 'pembayaranNontunai', 'promosiDiskon', 'diskonPersentase', 'diskonNominal', 'pelangganTerdaftar', 'loyalitasPelanggan', 'pelacakanStok', 'resepPemakaianBahan', 'pembelianBahan', 'shiftKerja'];
    assert.deepEqual(validateProductConfig(model, configWith(all)), []);
  });

  it('FR-CFG-01: menolak fitur wajib yang hilang (MANDATORY_MISSING)', () => {
    const errors = validateProductConfig(model, configWith(['manajemenMenu', 'penggunaPeran', 'pemesanan', 'penyiapanPesanan', 'pembayaranTunai', 'laporanRingkas']));
    assert.ok(codes(errors).includes('MANDATORY_MISSING'));
    assert.equal(errors.filter((e) => e.code === 'MANDATORY_MISSING').length, 1);
    assert.match(errors.find((e) => e.code === 'MANDATORY_MISSING').message, /Manajemen Meja/);
  });

  it('FR-CFG-01: grup XOR Laporan Ringkas | Laporan Analitik harus memilih tepat satu', () => {
    const none = validateProductConfig(model, configWith(CORE));
    assert.ok(codes(none).includes('XOR_GROUP_EMPTY'));
    const both = validateProductConfig(model, configWith([...CORE, 'laporanRingkas', 'laporanAnalitik']));
    assert.ok(codes(both).includes('XOR_GROUP_MULTIPLE'));
    const one = validateProductConfig(model, configWith([...CORE, 'laporanAnalitik']));
    assert.deepEqual(one, []);
  });

  it('FR-CFG-01: grup OR Diskon Persentase | Diskon Nominal minimal memilih satu', () => {
    const base = [...CORE, 'laporanRingkas', 'pelangganTerdaftar', 'promosiDiskon'];
    const none = validateProductConfig(model, configWith(base));
    assert.ok(codes(none).includes('OR_GROUP_EMPTY'));
    const pct = validateProductConfig(model, configWith([...base, 'diskonPersentase']));
    assert.deepEqual(pct, []);
    const both = validateProductConfig(model, configWith([...base, 'diskonPersentase', 'diskonNominal']));
    assert.deepEqual(both, []);
  });

  it('FR-CFG-01: batasan lintas-pohon C1 dan C2 (promosi & loyalitas membutuhkan pelanggan terdaftar)', () => {
    const c1 = validateProductConfig(model, configWith([...baseValid, 'promosiDiskon', 'diskonPersentase']));
    assert.ok(c1.some((e) => e.code === 'CONSTRAINT_VIOLATION' && e.constraint === 'C1'));
    const c1ok = validateProductConfig(model, configWith([...baseValid, 'promosiDiskon', 'diskonPersentase', 'pelangganTerdaftar']));
    assert.deepEqual(c1ok, []);

    const c2 = validateProductConfig(model, configWith([...baseValid, 'loyalitasPelanggan']));
    assert.ok(c2.some((e) => e.code === 'CONSTRAINT_VIOLATION' && e.constraint === 'C2'));
    const c2ok = validateProductConfig(model, configWith([...baseValid, 'loyalitasPelanggan', 'pelangganTerdaftar']));
    assert.deepEqual(c2ok, []);
  });

  it('FR-CFG-01: batasan lintas-pohon C3 dan C4 (resep & pembelian membutuhkan pelacakan stok)', () => {
    const c3 = validateProductConfig(model, configWith([...baseValid, 'resepPemakaianBahan']));
    assert.ok(c3.some((e) => e.code === 'CONSTRAINT_VIOLATION' && e.constraint === 'C3'));
    assert.ok(codes(c3).includes('PARENT_MISSING'));
    const c3ok = validateProductConfig(model, configWith([...baseValid, 'resepPemakaianBahan', 'pelacakanStok']));
    assert.deepEqual(c3ok, []);

    const c4 = validateProductConfig(model, configWith([...baseValid, 'pembelianBahan']));
    assert.ok(c4.some((e) => e.code === 'CONSTRAINT_VIOLATION' && e.constraint === 'C4'));
    const c4ok = validateProductConfig(model, configWith([...baseValid, 'pembelianBahan', 'pelacakanStok']));
    assert.deepEqual(c4ok, []);

    // Pelacakan stok tanpa anak opsional tetap valid (anak resep/pembelian opsional).
    assert.deepEqual(validateProductConfig(model, configWith([...baseValid, 'pelacakanStok'])), []);
  });

  it('FR-CFG-01: menolak fitur tidak dikenal, fitur ganda, akar, dan induk yang hilang', () => {
    const unknown = validateProductConfig(model, configWith([...baseValid, 'fiturAjaib']));
    assert.ok(codes(unknown).includes('UNKNOWN_FEATURE'));
    assert.match(unknown[0].message, /fiturAjaib/);

    const dup = validateProductConfig(model, configWith([...baseValid, 'pemesanan']));
    assert.ok(codes(dup).includes('DUPLICATE_FEATURE'));

    const root = validateProductConfig(model, configWith([...baseValid, 'kedaikopi']));
    assert.ok(codes(root).includes('ROOT_NOT_SELECTABLE'));

    const missingParent = validateProductConfig(model, configWith([...baseValid, 'diskonPersentase']));
    assert.ok(codes(missingParent).includes('PARENT_MISSING'));

    const notArray = validateProductConfig(model, { features: 'semua' });
    assert.equal(notArray[0].code, 'INVALID_CONFIG');
  });

  it('FR-CFG-01: file konfigurasi hilang, JSON rusak, atau tidak valid menggagalkan pemuatan dengan ConfigError', () => {
    assert.throws(
      () => loadRuntimeConfig({ rootDir: REPO_ROOT, configPath: path.join(REPO_ROOT, 'config', 'products', 'tidak-ada.json') }),
      (err) => err instanceof ConfigError && err.errors[0].code === 'FILE_NOT_FOUND'
    );
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kedaikopi-config-'));
    try {
      const broken = path.join(dir, 'broken.json');
      fs.writeFileSync(broken, '{ "product": "rusak", "features": [ ', 'utf8');
      assert.throws(
        () => loadRuntimeConfig({ rootDir: REPO_ROOT, configPath: broken }),
        (err) => err instanceof ConfigError && err.errors[0].code === 'INVALID_JSON'
      );
      const invalid = path.join(dir, 'invalid.json');
      fs.writeFileSync(invalid, JSON.stringify({ product: 'rusak', name: 'Rusak', features: [...CORE, 'promosiDiskon', 'diskonPersentase'] }), 'utf8');
      assert.throws(
        () => loadRuntimeConfig({ rootDir: REPO_ROOT, configPath: invalid }),
        (err) => err instanceof ConfigError
          && err.errors.some((e) => e.code === 'XOR_GROUP_EMPTY')
          && err.errors.some((e) => e.code === 'CONSTRAINT_VIOLATION' && e.constraint === 'C1')
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('FR-CFG-01: createApp menolak start bila konfigurasi produk tidak valid', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kedaikopi-badcfg-'));
    const bad = path.join(dir, 'bad.json');
    fs.writeFileSync(bad, JSON.stringify({ product: 'bad', name: 'Bad', features: [...CORE, 'laporanRingkas', 'laporanAnalitik'] }), 'utf8');
    try {
      await assert.rejects(() => startServer({ configPath: bad, dataFile: path.join(dir, 'data.json') }), ConfigError);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('Konfigurasi runtime & pembatasan fitur (FR-CFG-02, FR-CFG-03)', () => {
  let lite;
  before(async () => { lite = await startServer({ product: 'kopilite' }); });
  after(async () => { await lite.close(); });

  it('FR-CFG-03: GET /api/config dapat diakses tanpa login dan mengembalikan produk + katalog fitur', async () => {
    const c = client(lite.base);
    const r = await c.get('/api/config');
    assert.equal(r.status, 200);
    assert.equal(r.data.product, 'kopilite');
    assert.equal(r.data.name, 'KopiLite');
    assert.equal(r.data.features.length, 7);
    assert.ok(r.data.features.includes('laporanRingkas'));
    assert.ok(!r.data.features.includes('promosiDiskon'));
    assert.equal(r.data.featureCatalog.length, 18);
    const promo = r.data.featureCatalog.find((f) => f.key === 'promosiDiskon');
    assert.equal(promo.enabled, false);
    const ringkas = r.data.featureCatalog.find((f) => f.key === 'laporanRingkas');
    assert.equal(ringkas.enabled, true);
    assert.ok(ringkas.requirements.includes('FR-REP-01'));
    assert.ok(r.data.theme.accent);
  });

  it('FR-CFG-02: endpoint fitur opsional yang tidak aktif mengembalikan 404 FEATURE_NOT_ACTIVE', async () => {
    const pemilik = await loggedIn(lite.base, 'pemilik');
    const endpoints = [
      ['GET', '/api/customers'],
      ['GET', '/api/promotions'],
      ['POST', '/api/promotions'],
      ['GET', '/api/ingredients'],
      ['GET', '/api/menu-items/1/recipe'],
      ['GET', '/api/suppliers'],
      ['GET', '/api/purchases'],
      ['GET', '/api/shifts'],
      ['POST', '/api/shifts'],
      ['GET', '/api/reports/sales.csv']
    ];
    for (const [method, url] of endpoints) {
      const r = await pemilik.request(method, url, method === 'POST' ? {} : undefined);
      assert.equal(r.status, 404, `${method} ${url} harus 404`);
      assert.equal(r.data.error, 'FEATURE_NOT_ACTIVE', `${method} ${url} harus FEATURE_NOT_ACTIVE`);
    }
  });

  it('FR-CFG-02: fitur opsional di KopiLite tidak dapat dipakai lewat payload pesanan/pembayaran', async () => {
    const kasir = await loggedIn(lite.base, 'kasir');
    const h = (await import('./helpers.mjs')).domainHelpers(kasir);
    const menu = await h.menuByKode('KP-01');
    const r1 = await kasir.post('/api/orders', { tipeLayanan: 'BAWA_PULANG', kodePromo: 'HEMAT10', items: [{ menuId: menu.id, jumlah: 1 }] });
    assert.equal(r1.status, 400);
    assert.equal(r1.data.error, 'PROMO_NOT_AVAILABLE');
    const order = await h.createTakeawayOrder('KP-01', 1);
    const r2 = await kasir.post(`/api/orders/${order.id}/payments`, { jenis: 'NONTUNAI', penyediaLayanan: 'QRIS', noReferensi: 'REF-1' });
    assert.equal(r2.status, 404);
    assert.equal(r2.data.error, 'FEATURE_NOT_ACTIVE');
  });

  it('FR-CFG-02: endpoint statis, /healthz, dan fallback 404/405 berjalan', async () => {
    const c = client(lite.base);
    const health = await c.get('/healthz');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');
    assert.equal(health.data.product, 'kopilite');
    const home = await c.get('/', { raw: true });
    assert.equal(home.status, 200);
    assert.match(home.data, /KedaiKopi/);
    const js = await c.get('/js/app.js', { raw: true });
    assert.equal(js.status, 200);
    assert.match(js.headers.get('content-type'), /javascript/);
    const missing = await c.get('/api/tidak-ada');
    assert.equal(missing.status, 404);
    assert.equal(missing.data.error, 'NOT_FOUND');
    const method = await c.request('DELETE', '/api/config');
    assert.equal(method.status, 405);
    const traversal = await c.get('/..%2f..%2fpackage.json', { raw: true });
    assert.equal(traversal.status, 404);
  });
});

describe('Pembatasan fitur pada KopiPro dan KopiMax (FR-CFG-02)', () => {
  let pro;
  let max;
  before(async () => {
    pro = await startServer({ product: 'kopipro' });
    max = await startServer({ product: 'kopimax' });
  });
  after(async () => {
    await pro.close();
    await max.close();
  });

  it('FR-CFG-03: /api/config KopiPro memuat 15 fitur, KopiMax 17 fitur', async () => {
    const proCfg = (await client(pro.base).get('/api/config')).data;
    assert.equal(proCfg.product, 'kopipro');
    assert.equal(proCfg.name, 'KopiPro');
    assert.equal(proCfg.features.length, 15);
    assert.ok(proCfg.features.includes('diskonPersentase'));
    assert.ok(!proCfg.features.includes('diskonNominal'));
    assert.ok(!proCfg.features.includes('shiftKerja'));
    assert.ok(!proCfg.features.includes('laporanRingkas'));

    const maxCfg = (await client(max.base).get('/api/config')).data;
    assert.equal(maxCfg.product, 'kopimax');
    assert.equal(maxCfg.features.length, 17);
    assert.ok(maxCfg.features.includes('diskonNominal'));
    assert.ok(maxCfg.features.includes('shiftKerja'));
    assert.ok(maxCfg.features.includes('laporanAnalitik'));
    assert.ok(!maxCfg.features.includes('laporanRingkas'));
  });

  it('FR-CFG-02: Shift Kerja tidak aktif di KopiPro tetapi aktif di KopiMax', async () => {
    const proPemilik = await loggedIn(pro.base, 'pemilik');
    const rPro = await proPemilik.get('/api/shifts');
    assert.equal(rPro.status, 404);
    assert.equal(rPro.data.error, 'FEATURE_NOT_ACTIVE');

    const maxPemilik = await loggedIn(max.base, 'pemilik');
    const rMax = await maxPemilik.get('/api/shifts');
    assert.equal(rMax.status, 200);
    assert.ok(Array.isArray(rMax.data));
    assert.ok(rMax.data.length > 0);
  });

  it('FR-CFG-02: Diskon Nominal tidak aktif di KopiPro tetapi aktif di KopiMax', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const body = {
      kodePromo: 'NOMINAL5K', namaPromo: 'Potongan 5 Ribu', jenisDiskon: 'NOMINAL', nilaiDiskon: 5000,
      tanggalMulai: '2020-01-01', tanggalAkhir: '2099-12-31', aktif: true
    };
    const proPemilik = await loggedIn(pro.base, 'pemilik');
    const rPro = await proPemilik.post('/api/promotions', body);
    assert.equal(rPro.status, 404);
    assert.equal(rPro.data.error, 'FEATURE_NOT_ACTIVE');
    const proPromos = await proPemilik.get('/api/promotions');
    assert.deepEqual(proPromos.data.map((p) => p.kodePromo), ['HEMAT10']);
    assert.equal(proPromos.data[0].jenisDiskon, 'PERSENTASE');

    const maxPemilik = await loggedIn(max.base, 'pemilik');
    const rMax = await maxPemilik.post('/api/promotions', body);
    assert.equal(rMax.status, 201, JSON.stringify(rMax.data));
    assert.equal(rMax.data.jenisDiskon, 'NOMINAL');
    const maxPromos = await maxPemilik.get('/api/promotions');
    assert.deepEqual(maxPromos.data.map((p) => p.kodePromo).sort(), ['HEMAT10', 'NOMINAL5K', 'POTONGAN5K'].sort());
    void today;
  });

  it('FR-REP-03: ekspor CSV tersedia di KopiPro/KopiMax dan menghasilkan baris header + pesanan', async () => {
    for (const srv of [pro, max]) {
      const pemilik = await loggedIn(srv.base, 'pemilik');
      const csv = await pemilik.get('/api/reports/sales.csv', { raw: true });
      assert.equal(csv.status, 200);
      assert.match(csv.headers.get('content-type'), /text\/csv/);
      assert.match(csv.headers.get('content-disposition'), /attachment; filename="laporan-penjualan-/);
      const lines = csv.data.trim().split(/\r?\n/);
      assert.equal(lines[0], 'no_pesanan,waktu_pesan,tipe_layanan,status,pelanggan,meja,subtotal,diskon,total_harga,kode_promo,metode_bayar,total_bayar');
      assert.ok(lines.length >= 4, 'minimal header + 3 pesanan demo');
    }
  });
});
