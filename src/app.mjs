import path from 'node:path';
import { REPO_ROOT, loadRuntimeConfig } from './core/config.mjs';
import { buildSeed } from './core/seed.mjs';
import { registerAuthRoutes } from './core/auth.routes.mjs';
import { registerMenuRoutes } from './core/menu.routes.mjs';
import { registerTableRoutes } from './core/tables.routes.mjs';
import { registerOrderRoutes } from './core/orders.routes.mjs';
import { registerPaymentRoutes } from './core/payments.routes.mjs';
import { registerReportRoutes } from './core/reports.routes.mjs';
import { requireFeature } from './core/guards.mjs';
import { JsonStore } from './lib/store.mjs';
import { Router, parseCookies, readJsonBody, sendError, sendJson, serveStatic } from './lib/http.mjs';
import { HttpError } from './lib/errors.mjs';
import { getUserFromToken } from './lib/auth.mjs';

/**
 * Daftar modul fitur opsional. Modul hanya di-import dan didaftarkan bila
 * minimal satu fiturnya aktif pada konfigurasi produk (FR-CFG-02). Bila tidak
 * aktif, endpoint modul tetap didaftarkan sebagai stub yang mengembalikan
 * HTTP 404 FEATURE_NOT_ACTIVE agar perilaku API konsisten.
 */
const OPTIONAL_MODULES = [
  {
    name: 'promotions',
    file: './modules/promotions.mjs',
    features: ['promosiDiskon'],
    routes: [
      ['GET', '/api/promotions'],
      ['POST', '/api/promotions'],
      ['PATCH', '/api/promotions/:id'],
      ['DELETE', '/api/promotions/:id']
    ]
  },
  {
    name: 'customers',
    file: './modules/customers.mjs',
    features: ['pelangganTerdaftar'],
    routes: [
      ['GET', '/api/customers'],
      ['POST', '/api/customers'],
      ['GET', '/api/customers/:id'],
      ['PATCH', '/api/customers/:id']
    ]
  },
  {
    name: 'loyalty',
    file: './modules/loyalty.mjs',
    features: ['loyalitasPelanggan'],
    routes: []
  },
  {
    name: 'inventory',
    file: './modules/inventory.mjs',
    features: ['pelacakanStok', 'resepPemakaianBahan'],
    routes: [
      ['GET', '/api/ingredients'],
      ['POST', '/api/ingredients'],
      ['PATCH', '/api/ingredients/:id'],
      ['DELETE', '/api/ingredients/:id'],
      ['GET', '/api/menu-items/:id/recipe'],
      ['PUT', '/api/menu-items/:id/recipe']
    ]
  },
  {
    name: 'purchases',
    file: './modules/purchases.mjs',
    features: ['pembelianBahan'],
    routes: [
      ['GET', '/api/suppliers'],
      ['POST', '/api/suppliers'],
      ['PATCH', '/api/suppliers/:id'],
      ['DELETE', '/api/suppliers/:id'],
      ['GET', '/api/purchases'],
      ['POST', '/api/purchases']
    ]
  },
  {
    name: 'shifts',
    file: './modules/shifts.mjs',
    features: ['shiftKerja'],
    routes: [
      ['GET', '/api/shifts'],
      ['POST', '/api/shifts'],
      ['PATCH', '/api/shifts/:id'],
      ['DELETE', '/api/shifts/:id']
    ]
  }
];

const COLLECTIONS = [
  'users', 'sessions', 'categories', 'menuItems', 'tables', 'customers', 'mutations',
  'promotions', 'ingredients', 'recipes', 'suppliers', 'purchases', 'shifts', 'orders', 'payments'
];

/** Melengkapi koleksi yang belum ada, misalnya ketika file data dibuat produk lain. */
export function normalizeDb(db, runtime) {
  for (const key of COLLECTIONS) {
    if (!Array.isArray(db[key])) db[key] = [];
  }
  if (!db.counters || typeof db.counters !== 'object') db.counters = {};
  if (!db.meta || typeof db.meta !== 'object') db.meta = {};
  db.meta.product = runtime.product;
  db.meta.name = runtime.name;
  return db;
}

export function resolveDataFile({ rootDir, product, dataFile, env = process.env }) {
  const explicit = dataFile || env.DATA_FILE;
  if (explicit) return path.isAbsolute(explicit) ? explicit : path.resolve(rootDir, explicit);
  return path.join(rootDir, 'data', `db-${product}.json`);
}

export async function createApp({
  configPath,
  productName,
  config: providedConfig,
  dataFile,
  rootDir = REPO_ROOT,
  env = process.env,
  modelPath,
  resetDb
} = {}) {
  const config = providedConfig || loadRuntimeConfig({ rootDir, productName, configPath, env, modelPath });
  const dbFile = resolveDataFile({ rootDir, product: config.product, dataFile, env });
  const shouldReset = resetDb === true || env.RESET_DB === '1' || env.RESET_DB === 'true';

  const store = new JsonStore(dbFile, () => buildSeed(config));
  normalizeDb(store.data, config);
  if (shouldReset) store.reset();
  store.save();

  const ctx = {
    config,
    store,
    services: {},
    rootDir,
    publicDir: path.join(rootDir, 'public'),
    dataFile: dbFile,
    loadedModules: []
  };

  const router = new Router();

  // ---------- Rute inti (selalu aktif pada semua produk) ----------
  registerAuthRoutes(router, ctx);   // FR-USR-01..03, FR-CFG-03
  registerMenuRoutes(router, ctx);   // FR-MENU-01..03
  registerTableRoutes(router, ctx);  // FR-TBL-01..02
  registerOrderRoutes(router, ctx);  // FR-ORD-01..05, FR-PRP-01..05
  registerPaymentRoutes(router, ctx); // FR-PAY-01..02, FR-LOY-01..02
  registerReportRoutes(router, ctx); // FR-REP-01..03 (XOR laporanRingkas | laporanAnalitik)

  // ---------- Modul fitur opsional ----------
  for (const mod of OPTIONAL_MODULES) {
    const active = mod.features.some((f) => config.isEnabled(f));
    if (active) {
      const imported = await import(new URL(mod.file, import.meta.url).href);
      imported.register(router, ctx);
      ctx.loadedModules.push(mod.name);
    } else {
      for (const [method, pattern] of mod.routes) {
        router.add(method, pattern, () => {
          requireFeature(ctx, mod.features[0]);
        });
      }
    }
  }

  router.get('/healthz', (req, res) => {
    sendJson(res, 200, {
      status: 'ok',
      product: config.product,
      name: config.name,
      jumlahFiturAktif: config.featureList.length
    });
  });

  async function handler(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    try {
      const url = new URL(req.url, 'http://localhost');
      const pathname = url.pathname;

      if (!pathname.startsWith('/api/') && pathname !== '/healthz') {
        if (serveStatic(req, res, ctx.publicDir, pathname)) return;
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Halaman tidak ditemukan');
        return;
      }

      req.query = Object.fromEntries(url.searchParams.entries());
      req.params = {};
      req.cookies = parseCookies(req.headers.cookie);
      req.sessionToken = req.cookies.sid || null;
      req.isHttps = Boolean(req.socket.encrypted) || req.headers['x-forwarded-proto'] === 'https';
      req.user = getUserFromToken(store, req.sessionToken);

      const matched = router.match(req.method, pathname);
      if (!matched) {
        sendJson(res, 404, { error: 'NOT_FOUND', message: `Endpoint ${req.method} ${pathname} tidak ditemukan` });
        return;
      }
      if (matched.methodNotAllowed) {
        sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: `Metode ${req.method} tidak didukung untuk ${pathname}` });
        return;
      }
      req.params = matched.params;
      if (!['GET', 'HEAD'].includes(req.method)) {
        req.body = await readJsonBody(req);
      } else {
        req.body = {};
      }

      let result;
      for (const fn of matched.handlers) {
        result = await fn(req, res, result);
      }
      if (!res.writableEnded) {
        if (result !== undefined) sendJson(res, 200, result);
        else res.end();
      }
    } catch (err) {
      if (res.writableEnded) {
        console.error('[ERROR]', err);
        res.end();
        return;
      }
      if (!(err instanceof HttpError)) console.error('[ERROR]', err);
      sendError(res, err);
    }
  }

  return { handler, ctx, store, config, router };
}
