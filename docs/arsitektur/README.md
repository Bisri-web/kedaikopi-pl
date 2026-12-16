# Arsitektur KedaiKopi PL

Dokumen ini menjelaskan arsitektur perangkat lunak lini produk (software product line) KedaiKopi: satu basis kode Node.js tanpa dependensi yang menghasilkan tiga produk (KopiLite, KopiPro, KopiMax) hanya dengan mengganti berkas konfigurasi produk.

![Diagram arsitektur KedaiKopi PL](../gambar/arsitektur.svg)

Gambar arsitektur tersedia di [`docs/gambar/arsitektur.svg`](../gambar/arsitektur.svg) (vektor) dan [`docs/gambar/model-fitur.svg`](../gambar/model-fitur.svg) (model fitur).

## 1. Prinsip arsitektur

1. **Satu basis kode, banyak produk.** Tidak ada salinan proyek per produk. Perbedaan produk hanya ada pada berkas JSON di `config/products/` (daftar fitur, nama, tagline, tema warna) dan dibaca saat proses server dimulai.
2. **Nol dependensi runtime.** Aplikasi hanya memakai modul bawaan Node.js (`node:http`, `node:crypto`, `node:fs`, `node:path`, `node:url`) dan JavaScript standar di peramban. Tidak ada tahap `npm install` atau build, sehingga deployment cepat dan mudah diaudit.
3. **Variabilitas bertingkat.** Fitur inti selalu ada di `src/core/`; setiap kelompok fitur opsional adalah modul terpisah di `src/modules/` yang hanya di-import jika minimal satu fiturnya aktif. Frontend membaca `GET /api/config` dan hanya menampilkan layar untuk fitur yang aktif serta peran yang berwenang.
4. **Validasi konfigurasi sebagai gerbang.** Sebelum server mendengarkan port, konfigurasi produk divalidasi terhadap `config/feature-model.json` (fitur wajib, grup XOR/OR, ketergantungan induk, empat batasan lintas-pohon). Konfigurasi tidak valid menghentikan proses dengan kode keluar 1.
5. **Konsistensi kontrak API.** Endpoint milik modul yang tidak dimuat tetap terdaftar sebagai stub yang menjawab HTTP 404 `FEATURE_NOT_ACTIVE`, sehingga perilaku endpoint tidak bergantung pada cara fitur dimatikan.

## 2. Lapisan dan komponen

```text
┌─────────────────────────────────────────────────────────────────────┐
│ Klien (public/)                                                     │
│  index.html · css/style.css · js/api.js · js/ui.js · js/app.js      │
│  js/pages/*.js (14 layar)                                            │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ HTTP/JSON (cookie sesi `sid`)
┌───────────────────────────────▼─────────────────────────────────────┐
│ Server Node.js (src/)                                               │
│  server.mjs      entry point, PORT/HOST, shutdown                   │
│  app.mjs         createApp: router, static, security header, /healthz│
│  core/           rute inti + konfigurasi + seed + guard + views     │
│  modules/*.mjs   modul fitur opsional, di-import dinamis            │
│  lib/            http, auth, store, errors, util                    │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ JsonStore (tulis atomik)
┌───────────────────────────────▼─────────────────────────────────────┐
│ data/db-<product>.json (atau DATA_FILE)                             │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.1 Klien (`public/`)

- **Tanpa framework dan tanpa build.** Berkas statis disajikan oleh server yang sama melalui `serveStatic` di `src/lib/http.mjs` dengan proteksi path traversal.
- **`public/js/app.js`** — saat boot memanggil `GET /api/config` dan `GET /api/auth/me`, menerapkan tema produk (`theme.accent`, `accentDark`, `accentSoft` ke variabel CSS), lalu merender navigasi dan rute hash (`#/dashboard`, `#/menu`, ...). Setiap rute mendeklarasikan `features` dan `roles`; rute yang fiturnya tidak aktif atau perannya tidak cocok tidak ditampilkan dan dialihkan ke rute pertama yang diizinkan.
- **`public/js/pages/*.js`** — 14 layar: `login`, `dashboard`, `menu`, `tables`, `order-new`, `prep`, `orders`, `customers`, `promotions`, `inventory`, `purchases`, `shifts`, `staff`, `reports`. Halaman penyiapan (`prep.js`) memakai polling `POLL_MS = 3000` agar papan diperbarui paling lambat setiap 3 detik.
- **`public/js/api.js`** — pembungkus `fetch` berformat JSON dengan `credentials: 'same-origin'` dan penanganan galat seragam.
- **`public/js/ui.js`** — format rupiah/tanggal Indonesia, badge status, modal, toast, dan komponen tampilan lain.

### 2.2 Server inti (`src/core/`)

| Berkas | Tanggung jawab | Kebutuhan |
| --- | --- | --- |
| `config.mjs` | Memuat model fitur, resolusi path konfigurasi (`PRODUCT_CONFIG` → `PRODUCT` → `kopilite`), validasi fitur/grup/batasan, objek runtime `config.isEnabled()` dan `config.publicInfo()` | FR-CFG-01, FR-CFG-03 |
| `guards.mjs` | `currentUser`, `only(user, ...roles)`, `requireFeature(ctx, key)` untuk 404 `FEATURE_NOT_ACTIVE` | FR-CFG-02, FR-USR-03 |
| `auth.routes.mjs` | `GET /api/config`, login/logout/me, CRUD akun staf | FR-CFG-03, FR-USR-01, FR-USR-02 |
| `menu.routes.mjs` | Kategori menu dan item menu (Makanan/Minuman) | FR-MENU-01..03 |
| `tables.routes.mjs` | Meja dan sinkronisasi status `KOSONG`/`TERISI` (`syncTableStatus`, `ACTIVE_ORDER_STATUSES`) | FR-TBL-01, FR-TBL-02, FR-ORD-03 |
| `orders.routes.mjs` | Pesanan, item, transisi item dan pesanan, pembatalan | FR-ORD-01..05, FR-PRP-01..05 |
| `payments.routes.mjs` | Pembayaran TUNAI/NONTUNAI, struk, integrasi layanan loyalitas | FR-PAY-01..03, FR-LOY-01, FR-LOY-02 |
| `reports.routes.mjs` | Laporan ringkas (harian) atau analitik (rentang) menurut fitur laporan yang aktif, ekspor CSV | FR-REP-01..03 |
| `views.mjs` | `enrichOrder` (meja, pelanggan, promosi, pramusaji, pembayaran) dan `buildStruk` | FR-ORD-05, FR-PAY-02 |
| `seed.mjs` | Data demo yang sama untuk ketiga produk; koleksi opsional hanya diisi bila fiturnya aktif | — |

### 2.3 Modul fitur opsional (`src/modules/`)

Modul dimuat oleh `createApp` di `src/app.mjs` berdasarkan tabel `OPTIONAL_MODULES`. Modul hanya di-import dan didaftarkan bila minimal satu fiturnya aktif; jika tidak aktif, rute modul didaftarkan sebagai stub `requireFeature` sehingga menjawab 404 `FEATURE_NOT_ACTIVE`.

| Modul | Fitur pemicu | Rute | Layanan ke `ctx.services` |
| --- | --- | --- | --- |
| `promotions.mjs` | `promosiDiskon` | `/api/promotions` (GET, POST, PATCH, DELETE) | `promotions.applyPromo()` (dipakai rute pesanan) |
| `customers.mjs` | `pelangganTerdaftar` | `/api/customers` (GET, POST, GET `/:id`, PATCH `/:id`) | — |
| `loyalty.mjs` | `loyalitasPelanggan` | tidak ada rute sendiri | `loyalty.poinUntuk`, `loyalty.quote`, `loyalty.commit` (dipakai rute pembayaran) |
| `inventory.mjs` | `pelacakanStok` atau `resepPemakaianBahan` | `/api/ingredients` (GET, POST, PATCH, DELETE), `/api/menu-items/:id/recipe` (GET, PUT) | `inventory.consumeForItem()` (hanya bila kedua fitur aktif) |
| `purchases.mjs` | `pembelianBahan` | `/api/suppliers` (GET, POST, PATCH, DELETE), `/api/purchases` (GET, POST) | — |
| `shifts.mjs` | `shiftKerja` | `/api/shifts` (GET, POST, PATCH, DELETE) | — |

Catatan: `diskonPersentase` dan `diskonNominal` adalah anak grup OR dari `promosiDiskon`; keduanya tidak punya modul sendiri, melainkan diperiksa di dalam `promotions.mjs` (`typeFeature(jenis)` dan `requireFeature`). `resepPemakaianBahan` dan `pembelianBahan` adalah anak opsional dari `pelacakanStok` (batas C3 dan C4) dan berbagi modul `inventory.mjs` dengan `pelacakanStok`.

Pola ketergantungan inti → modul selalu satu arah melalui layanan di `ctx.services`: rute inti tidak pernah meng-import modul opsional secara langsung, melainkan memeriksa keberadaan layanan (`ctx.services.promotions`, `ctx.services.loyalty`, `ctx.services.inventory`). Ini memenuhi NFR-05 dan membuat perilaku produk tanpa fitur tetap benar.

### 2.4 Pustaka (`src/lib/`)

| Berkas | Isi |
| --- | --- |
| `http.mjs` | Router sederhana dengan parameter `:id`, parsing cookie, pembacaan body JSON dengan batas ukuran, `sendJson`, `sendError`, `serveStatic` |
| `auth.mjs` | Hash kata sandi `crypto.scryptSync` dengan salt unik, verifikasi, sesi token acak 32 byte (256-bit), masa berlaku 12 jam, cookie `sid` `HttpOnly; SameSite=Lax; Path=/` (+ `Secure` pada HTTPS) |
| `store.mjs` | `JsonStore`: memuat berkas JSON, membuat data seed bila belum ada, penomoran ID (`nextId`), simpan atomik (tulis berkas sementara lalu rename), reset data |
| `errors.mjs` | `HttpError` dan pembantu `badRequest` (400), `unauthorized` (401), `forbidden` (403), `notFound` (404), `conflict` (409) |
| `util.mjs` | Tanggal WIB (`todayKey`, `dateKeyOf`, `compactDate`, `shiftDateKey`), validasi `YYYY-MM-DD`, validasi telepon, `toInt`, `isoNow`, `isNonEmptyString` |

## 3. Alur utama

### 3.1 Startup dan resolusi konfigurasi

```text
node src/server.mjs
  └─ createApp({ rootDir, env })
       ├─ loadRuntimeConfig()
       │    ├─ loadFeatureModel(config/feature-model.json)
       │    ├─ resolveConfigPath():
       │    │    1) argumen configPath / env.PRODUCT_CONFIG (path relatif terhadap root repo)
       │    │    2) env.PRODUCT (nama produk, mis. "kopipro", atau path berakhiran .json)
       │    │    3) default "kopilite" → config/products/kopilite.json
       │    ├─ baca JSON konfigurasi produk
       │    └─ validateProductConfig(): UNKNOWN_FEATURE, ROOT_NOT_SELECTABLE,
       │       DUPLICATE_FEATURE, PARENT_MISSING, MANDATORY_MISSING, XOR_GROUP_EMPTY,
       │       XOR_GROUP_MULTIPLE, OR_GROUP_EMPTY, CONSTRAINT_VIOLATION, INVALID_CONFIG
       ├─ resolveDataFile(): env.DATA_FILE atau data/db-<product>.json
       ├─ new JsonStore(file, () => buildSeed(config)); normalizeDb(); resetDb bila RESET_DB=1
       ├─ daftarkan rute inti
       ├─ untuk setiap modul opsional: import + register bila aktif, selain itu stub 404
       ├─ daftarkan GET /healthz
       └─ server.listen(PORT || 3000, HOST || 0.0.0.0)
```

Jika `loadRuntimeConfig` melempar `ConfigError`, `server.mjs` mencetak setiap pelanggaran (kode, pesan, ID batasan) lalu memanggil `process.exit(1)`. Skrip `scripts/check-config.mjs` (`npm run check:config`) memvalidasi ketiga berkas produk tanpa menjalankan server; `scripts/start-product.mjs` menjalankan server dengan `PRODUCT=<nama>`.

### 3.2 Siklus permintaan HTTP

```text
request → handler di app.mjs
  ├─ header keamanan: X-Content-Type-Options, X-Frame-Options, Referrer-Policy
  ├─ jalur non-/api dan bukan /healthz → berkas statis SPA (fallback 404 teks)
  ├─ parse query, params, cookie → req.sessionToken → req.user (dari sesi valid)
  ├─ router.match(method, pathname) → 404 NOT_FOUND atau 405 METHOD_NOT_ALLOWED
  ├─ body JSON untuk metode non-GET/HEAD (batas ukuran; 400 INVALID_JSON/INVALID_BODY/BODY_TOO_LARGE)
  ├─ handler memanggil currentUser(), only(...roles), requireFeature(ctx, key)
  ├─ validasi masukan → HttpError(4xx, KODE, pesan)
  ├─ mutasi data → store.save()
  └─ respons JSON (sendJson, Cache-Control: no-store) atau CSV (reports)
```

Penanganan galat terpusat: `HttpError` dikirim sebagai `{ "error": "KODE", "message": "Pesan", "details"?: ... }`; galat tak terduga dicatat ke konsol dan dijawab 500 `INTERNAL_ERROR`.

### 3.3 Alur status pesanan

```text
DITERIMA ──(item pertama mulai disiapkan)──▶ DISIAPKAN ──(semua item SIAP)──▶ SIAP
    │                                              │                              │
    │                                              │                    (pramusaji/kasir/pemilik)
    └──────────── DIBATALKAN ◀─────────────────────┘                              ▼
             (alasan wajib; meja disinkronkan)                              DISAJIKAN
                                                                                  │
                                                       (kasir/pemilik; wajib sudah lunas)
                                                                                  ▼
                                                                              SELESAI
```

Item pesanan bergerak `MENUNGGU → DISIAPKAN → SIAP`. Pada transisi pertama item ke `DISIAPKAN` (bila modul `inventory` memuat layanan `consumeForItem`), stok bahan pada resep menu dikurangi sebesar `takaran × jumlah` dan item ditandai `stokDipotong: true`; jika stok kurang, seluruh permintaan ditolak 409 `INSUFFICIENT_STOCK` sebelum status item diubah. Pembayaran dapat dicatat kapan saja selama pesanan belum dibatalkan dan belum dibayar; penyelesaian pesanan tetap mensyaratkan status `DISIAPKAN` sudah melewati `DISAJIKAN` dan keberadaan pembayaran.

### 3.4 Penyimpanan data

Satu berkas JSON per produk (`data/db-<product>.json`) berisi koleksi berikut:

| Koleksi | Isi | Fitur terkait |
| --- | --- | --- |
| `meta`, `counters` | Metadata produk dan penghitung ID | Platform |
| `users`, `sessions` | Akun staf (hash scrypt + salt) dan sesi aktif | Pengguna & Peran |
| `categories`, `menuItems` | Kategori dan item menu (atribut khusus Makanan/Minuman) | Manajemen Menu |
| `tables` | Meja dan status | Manajemen Meja |
| `orders` | Pesanan dengan item tertanam, riwayat status, `promosiId`, `mejaId`, `pelangganId` | Pemesanan, Penyiapan |
| `payments` | Pembayaran (satu per pesanan) dengan nomor struk dan rincian | Pembayaran Tunai/Nontunai, Loyalitas |
| `customers`, `mutations` | Pelanggan terdaftar dan mutasi poin | Pelanggan Terdaftar, Loyalitas |
| `promotions` | Promosi dan jenis diskonnya | Promosi Diskon |
| `ingredients`, `recipes` | Bahan baku dan komposisi resep per menu | Pelacakan Stok, Resep |
| `suppliers`, `purchases` | Pemasok dan pembelian bahan | Pembelian Bahan |
| `shifts` | Shift kerja dan daftar ID karyawan | Shift Kerja |

`normalizeDb` memastikan semua koleksi ada ketika berkas data dibuat oleh produk lain. Penulisan dilakukan dengan berkas sementara di direktori yang sama lalu `rename`, sehingga berkas tidak pernah tertinggal setengah tertulis. Data demo di-seed saat berkas belum ada (atau `RESET_DB=1`); pada layanan cloud paket gratis disk bersifat sementara sehingga restart/redeploy dapat mengembalikan data demo.

## 4. Keamanan

- **Kata sandi**: `crypto.scryptSync(password, salt, 64)` dengan salt acak 16 byte per pengguna; kata sandi asli tidak pernah disimpan atau dikembalikan API (`publicUser` hanya memuat field publik).
- **Sesi**: token acak 32 byte (base64url) disimpan di koleksi `sessions` dengan `expiresAt` 12 jam; cookie `sid` `HttpOnly`, `SameSite=Lax`, `Path=/`, dan `Secure` bila koneksi HTTPS atau header `x-forwarded-proto: https`. Logout dan penonaktifan akun menghapus sesi terkait.
- **Otorisasi**: seluruh pemeriksaan peran dilakukan di server melalui `currentUser`, `only`, dan pembatasan jenis item untuk BARISTA/STAF_DAPUR. Frontend hanya menyembunyikan UI; API tetap menolak permintaan langsung dengan 401/403.
- **Validasi masukan**: tipe dan rentang divalidasi di setiap rute; total uang, diskon, poin, dan kembalian selalu dihitung server dari data tersimpan, bukan dari klien.
- **Header**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, `Cache-Control: no-store` pada respons API dan CSV, `Content-Security-Policy` tidak disetel karena aplikasi memakai gaya inline untuk tema dari konfigurasi.
- **Penyajian statis**: path dinormalisasi dan dibatasi di dalam `public/`.

## 5. Deployment

- **`Dockerfile`**: `node:22-alpine`, menyalin `package.json`, `src/`, `config/`, `public/`, `scripts/`, membuat `/app/data` milik pengguna non-root `node`, `EXPOSE 3000`, `HEALTHCHECK` memanggil `/healthz`, dan `CMD ["node", "src/server.mjs"]`. Tidak ada `npm install` karena tidak ada dependensi.
- **`render.yaml`**: Render Blueprint yang mendefinisikan dua Web Service Docker dari repositori yang sama: `kedaikopi-lite` (`PRODUCT_CONFIG=config/products/kopilite.json`) dan `kedaikopi-pro` (`PRODUCT_CONFIG=config/products/kopipro.json`), keduanya dengan `healthCheckPath: /healthz` dan `NODE_ENV=production`. KopiMax dapat ditambahkan dengan menyalin blok layanan dan mengganti `name` serta `PRODUCT_CONFIG`.
- **`Procfile`**: `web: node src/server.mjs` sebagai alternatif untuk platform berbasis buildpack Node.
- **Variabel lingkungan**: `PRODUCT`, `PRODUCT_CONFIG`, `PORT`, `HOST`, `DATA_FILE`, `RESET_DB`, `NODE_ENV` (lihat `.env.example`). Langkah operasional lengkap ada di [`docs/deployment.md`](../deployment.md).

## 6. Keputusan desain dan trade-off

| Keputusan | Alasan | Konsekuensi / trade-off |
| --- | --- | --- |
| Node.js `http` tanpa framework | Nol dependensi, mudah diaudit, tidak ada celah rantai pasok npm | Router, parser body, dan static file ditulis sendiri (± ratusan baris) |
| Berkas JSON per produk dengan tulis atomik | Cukup untuk satu kedai, transparan, tidak perlu layanan basis data | Tidak cocok untuk banyak instance penulis bersamaan; paket gratis Render memakai disk sementara |
| SPA tanpa build | Satu bahasa (JavaScript) di server dan klien, deploy cepat | Tanpa modul ECMAScript import di peramban; halaman adalah modul objek yang didaftarkan di `app.js` |
| FODA + validator kustom sebagai sumber kebenaran | Konfigurasi dieksekusi, bukan sekadar dokumen; diagram dan validator memakai data yang sama | Perubahan model harus disertai perubahan `config/feature-model.json` dan diagram |
| Stub 404 untuk modul nonaktif | Kontrak API konsisten untuk semua produk | Daftar rute stub harus diselaraskan dengan modul di `OPTIONAL_MODULES` bila menambah fitur |
| Polling 3 detik untuk papan penyiapan | Lebih sederhana daripada WebSocket/SSE dan memenuhi NFR-10 | Ada lalu lintas permintaan periodik; beban wajar untuk satu kedai |
| Pembayaran dicatat manual oleh kasir | Tidak bergantung payment gateway; cocok untuk demo akademik | Tidak ada verifikasi otomatis dana masuk |
| Satu proses, satu berkas data | Sederhana untuk deployment gratis | Skalabilitas horizontal terbatas; data perlu diganti ke basis data bila kebutuhan tumbuh |
