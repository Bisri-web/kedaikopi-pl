import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.mjs';

export const PASSWORDS = {
  pemilik: 'pemilik123',
  kasir: 'kasir123',
  pramusaji: 'pramusaji123',
  barista: 'barista123',
  dapur: 'dapur123',
  barista2: 'barista123'
};

/** Menjalankan aplikasi pada port acak dengan file data sementara. */
export async function startServer({ product = 'kopilite', configPath, dataFile } = {}) {
  const owned = !dataFile;
  const dir = owned ? fs.mkdtempSync(path.join(os.tmpdir(), 'kedaikopi-test-')) : null;
  const file = dataFile || path.join(dir, `${product}.json`);
  const app = await createApp({ productName: product, configPath, dataFile: file });
  const server = http.createServer(app.handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    app,
    server,
    base,
    dataFile: file,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      if (owned) fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

/** Klien HTTP sederhana dengan penyimpanan cookie sesi. */
export function client(base) {
  let cookie = '';
  async function request(method, url, body, { raw = false } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(base + url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      redirect: 'manual'
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const pair = setCookie.split(';')[0];
      cookie = pair.endsWith('=') ? '' : pair;
    }
    const type = res.headers.get('content-type') || '';
    const data = raw ? await res.text() : (type.includes('application/json') ? await res.json() : await res.text());
    return { status: res.status, data, headers: res.headers };
  }
  return {
    request,
    get: (u, o) => request('GET', u, undefined, o),
    post: (u, b, o) => request('POST', u, b ?? {}, o),
    patch: (u, b, o) => request('PATCH', u, b ?? {}, o),
    put: (u, b, o) => request('PUT', u, b ?? {}, o),
    del: (u, o) => request('DELETE', u, undefined, o),
    async login(username, password = PASSWORDS[username]) {
      const r = await request('POST', '/api/auth/login', { username, password });
      if (r.status !== 200) throw new Error(`Login gagal untuk ${username}: ${r.status} ${JSON.stringify(r.data)}`);
      return r;
    },
    get cookie() { return cookie; },
    set cookie(v) { cookie = v; }
  };
}

export async function loggedIn(base, username) {
  const c = client(base);
  await c.login(username, PASSWORDS[username]);
  return c;
}

/** Helper domain yang sering dipakai tes. */
export function domainHelpers(c) {
  async function menuByKode(kode) {
    const r = await c.get('/api/menu-items');
    const item = r.data.find((m) => m.kodeMenu === kode);
    if (!item) throw new Error(`Menu ${kode} tidak ditemukan`);
    return item;
  }
  async function freeTable() {
    const r = await c.get('/api/tables');
    return r.data.find((t) => t.status === 'KOSONG');
  }
  async function createTakeawayOrder(kode = 'KP-01', jumlah = 1) {
    const menu = await menuByKode(kode);
    const r = await c.post('/api/orders', {
      tipeLayanan: 'BAWA_PULANG',
      items: [{ menuId: menu.id, jumlah }]
    });
    if (r.status !== 201) throw new Error(`Gagal membuat pesanan: ${r.status} ${JSON.stringify(r.data)}`);
    return r.data;
  }
  return { menuByKode, freeTable, createTakeawayOrder };
}
