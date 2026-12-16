# KedaiKopi PL

**Lini produk perangkat lunak (software product line) untuk operasional kedai kopi.** Satu basis kode Node.js tanpa dependensi menghasilkan tiga produk — **KopiLite**, **KopiPro**, dan **KopiMax** — yang dibedakan hanya oleh satu berkas konfigurasi produk berisi daftar fitur dan tema warna.

Aplikasi web ini mencakup manajemen menu, meja, pemesanan, papan penyiapan pesanan, pembayaran tunai/nontunai, struk digital, laporan penjualan, promosi, pelanggan dan poin loyalitas, persediaan bahan baku dan resep, pembelian dari pemasok, serta shift kerja. Setiap fitur dapat dinyalakan atau dimatikan per produk; fitur yang tidak dipilih hilang dari antarmuka dan endpoint-nya menjawab `404 FEATURE_NOT_ACTIVE`.

![Model fitur KedaiKopi](docs/gambar/model-fitur.svg)

## Tim Pengembang — Kelompok 5

Mata kuliah **RPL Spesifik Domain** · Dosen: **Mohammad Rijal, S.Kom., M.Sc.** · Program Studi Informatika, Sekolah Tinggi Teknologi Cipasung · 2026

| Nama | NIM |
| --- | --- |
| Mohammad Bisri Musthafa | 10223048 |
| Riyad Muhammad Robani | 10223120 |
| Leni Nurul Istiqomah | 10223038 |
| Nur Faizah | 10223016 |

Domain yang dimodelkan (Tugas 1) adalah **Operasional Kedai Kopi** dengan studi kasus Coffee Luck; model domain 24 kelas beserta diagramnya ada di SRS bagian 3.

## URL Produk Live (Deployment)

> **PENTING — URL di bawah masih berupa contoh dan belum live.** Tim belum menjalankan deploy ke Render. Setelah men-deploy dua layanan melalui `render.yaml` sesuai [`docs/deployment.md`](docs/deployment.md), **wajib ganti** URL contoh di tabel ini dan di bagian About GitHub dengan URL asli dari dashboard Render. Hapus blok peringatan ini setelah selesai.

| Produk | Nama Konfigurasi | Berkas Konfigurasi | Fitur Aktif | URL Live (GANTI setelah deploy) | Tema |
| --- | --- | --- | --- | --- | --- |
| **KopiLite** | `kopilite` | `config/products/kopilite.json` | 7 | `https://kedaikopi-lite.onrender.com` *(contoh — belum live)* | Cokelat `#8B5E3C` |
| **KopiPro** | `kopipro` | `config/products/kopipro.json` | 15 | `https://kedaikopi-pro.onrender.com` *(contoh — belum live)* | Hijau `#2F6F4E` |
| **KopiMax** (opsional) | `kopimax` | `config/products/kopimax.json` | 17 | belum di-deploy | Ungu `#7A3E9D` |

Kedua layanan memakai satu repositori dan satu `Dockerfile` yang sama; perbedaannya hanya nilai `PRODUCT_CONFIG`:

- `kedaikopi-lite` → `PRODUCT_CONFIG=config/products/kopilite.json`
- `kedaikopi-pro` → `PRODUCT_CONFIG=config/products/kopipro.json`

Deskripsi singkat yang disarankan untuk kolom **About → Description** di GitHub (isi URL asli setelah deploy):

```text
KedaiKopi PL — lini produk operasional kedai kopi dari satu basis kode (Kelompok 5, RPL Spesifik Domain). Produk live: KopiLite (konfigurasi kopilite) https://<url-lite> · KopiPro (konfigurasi kopipro) https://<url-pro>. Demo, akun, dan dokumentasi lengkap ada di README.
```

Letakkan salah satu URL live di kolom **About → Website**.

## Perbedaan Produk

| Fitur | Jenis | KopiLite (7) | KopiPro (15) | KopiMax (17) |
| --- | --- | :---: | :---: | :---: |
| Manajemen Menu | Wajib | ✅ | ✅ | ✅ |
| Pengguna & Peran | Wajib | ✅ | ✅ | ✅ |
| Pemesanan | Wajib | ✅ | ✅ | ✅ |
| Penyiapan Pesanan | Wajib | ✅ | ✅ | ✅ |
| Pembayaran Tunai | Wajib | ✅ | ✅ | ✅ |
| Manajemen Meja | Wajib | ✅ | ✅ | ✅ |
| Laporan Ringkas | XOR | ✅ | — | — |
| Laporan Analitik + ekspor CSV | XOR | — | ✅ | ✅ |
| Pembayaran Nontunai | Opsional | — | ✅ | ✅ |
| Promosi Diskon | Opsional | — | ✅ | ✅ |
| Diskon Persentase | OR (anak Promosi Diskon) | — | ✅ | ✅ |
| Diskon Nominal | OR (anak Promosi Diskon) | — | — | ✅ |
| Pelanggan Terdaftar | Opsional | — | ✅ | ✅ |
| Loyalitas Pelanggan | Opsional | — | ✅ | ✅ |
| Pelacakan Stok | Opsional | — | ✅ | ✅ |
| Resep & Pemakaian Bahan | Opsional (anak Pelacakan Stok) | — | ✅ | ✅ |
| Pembelian Bahan | Opsional (anak Pelacakan Stok) | — | ✅ | ✅ |
| Shift Kerja | Opsional | — | — | ✅ |

**Batasan lintas-pohon yang divalidasi saat server start:** C1 Promosi Diskon → Pelanggan Terdaftar; C2 Loyalitas Pelanggan → Pelanggan Terdaftar; C3 Resep & Pemakaian Bahan → Pelacakan Stok; C4 Pembelian Bahan → Pelacakan Stok. Produk tanpa Laporan Ringkas maupun Laporan Analitik, atau yang memilih keduanya, ditolak karena grup XOR.

Kebutuhan fungsional yang **belum dikerjakan: tidak ada**. Seluruh 40 kebutuhan fungsional pada SRS (23 inti/platform, 3 laporan, 14 opsional) terimplementasi dan memiliki uji otomatis atau verifikasi deployment.

## Akun Demo

Data demo yang sama di-seed otomatis untuk ketiga produk saat berkas data belum ada (atau `RESET_DB=1`). Semua akun berikut tersedia di setiap produk, tetapi menu dan tindakan yang tampil mengikuti fitur dan peran.

| Peran | Nama Pengguna | Kata Sandi | Nama Lengkap | Catatan peran |
| --- | --- | --- | --- | --- |
| PEMILIK | `pemilik` | `pemilik123` | Budi Santoso | Akses penuh: menu, meja, pengguna, promo, persediaan, pembelian, shift, laporan, serta tindakan operasional |
| KASIR | `kasir` | `kasir123` | Siti Rahma | Pesanan, ketersediaan menu, penyiapan, menyajikan/menyelesaikan, pembayaran, pelanggan; target penjualan harian Rp2.500.000 |
| PRAMUSAJI | `pramusaji` | `pramusaji123` | Andi Pratama | Pesan baru, meja, daftar pesanan, pelanggan, menyajikan pesanan, membatalkan pesanan; area Indoor |
| BARISTA | `barista` | `barista123` | Dewi Lestari | Papan penyiapan item MINUMAN; melihat shift kerja (bila aktif) |
| STAF_DAPUR | `dapur` | `dapur123` | Rudi Hartono | Papan penyiapan item MAKANAN; melihat shift kerja (bila aktif) |
| BARISTA | `barista2` | `barista123` | Eko Saputra | Akun barista kedua untuk contoh penugasan shift |

Contoh data awal: 4 kategori, 12 menu (`KP-01`–`KP-12`), 6 meja (Meja 03 terisi), 4 pesanan demo (2 kemarin selesai tunai, 1 hari ini disajikan, 1 hari ini belum dibayar), 3 pelanggan dengan poin (bila Pelanggan Terdaftar aktif), 2 promo (`HEMAT10` dan `POTONGAN5K`, bila jenis diskonnya aktif), 9 bahan baku dengan `BB-08` Teh Hijau berstatus menipis, resep 12 menu, 2 pemasok dengan 1 pembelian kemarin, dan 3 shift kerja (pada KopiMax).

## Menjalankan Secara Lokal

Prasyarat: **Node.js 20 atau lebih baru** (diuji pada Node.js 24). Tidak ada dependensi npm sehingga tidak perlu `npm install`.

```bash
# Produk default (KopiLite) di http://localhost:3000
npm start

# Atau pilih produk secara eksplisit
npm run start:kopilite
npm run start:kopipro
npm run start:kopimax
```

Di Windows PowerShell, `npm run start:kopipro` bekerja sama baiknya dengan terminal lain (skrip `scripts/start-product.mjs` menyetel `PRODUCT` otomatis).

Buka `http://localhost:3000`, login dengan akun demo (mis. `pemilik` / `pemilik123`), lalu jelajahi menu sesuai fitur produk. Data tersimpan di `data/db-<product>.json` dan dibuat otomatis saat pertama kali dijalankan.

### Variabel lingkungan

| Variabel | Default | Fungsi |
| --- | --- | --- |
| `PRODUCT` | `kopilite` | Nama produk (`kopilite`, `kopipro`, `kopimax`) atau path berkas `.json`. Diabaikan bila `PRODUCT_CONFIG` diisi. |
| `PRODUCT_CONFIG` | — | Path berkas konfigurasi produk (relatif terhadap akar repo atau absolut); prioritas tertinggi. |
| `PORT` | `3000` | Port HTTP server. |
| `HOST` | `0.0.0.0` | Alamat bind server. |
| `DATA_FILE` | `data/db-<product>.json` | Lokasi berkas data JSON. |
| `RESET_DB` | — | Isi `1` untuk mengosongkan dan mengisi ulang data demo saat start. |
| `NODE_ENV` | `development` | `production` dipakai pada deployment. |

Contoh: `cp .env.example .env` (berkas `.env` tidak dibaca otomatis; ekspor variabel di shell Anda) atau langsung:

```bash
PRODUCT=kopipro npm start                      # bash/Linux/macOS
$env:PRODUCT="kopipro"; npm start              # Windows PowerShell
set PRODUCT=kopipro && npm start               # Windows cmd
```

## Mengganti Konfigurasi Produk

Produk dipilih **tanpa mengubah atau menyalin kode**, cukup melalui berkas konfigurasi:

1. Lihat berkas di `config/products/` (`kopilite.json`, `kopipro.json`, `kopimax.json`). Setiap berkas berisi `product`, `name`, `tagline`, `description`, `theme` (`accent`, `accentDark`, `accentSoft`), dan array `features`.
2. Untuk menjalankan produk lain: `npm run start:kopipro`, atau setel `PRODUCT=kopipro`, atau `PRODUCT_CONFIG=config/products/kopimax.json`.
3. Untuk membuat konfigurasi baru: salin salah satu berkas (mis. `config/products/kopipro.json` menjadi `config/products/kopipro-plus.json`), ubah `product`, `name`, `theme`, dan daftar `features` dengan tetap mematuhi model fitur di `config/feature-model.json`, lalu jalankan dengan `PRODUCT_CONFIG=config/products/kopipro-plus.json npm start` atau `PRODUCT=kopipro-plus npm start`.
4. Validasi semua konfigurasi sebelum menjalankan:

```bash
npm run check:config
```

Validator memeriksa fitur tidak dikenal, fitur wajib, grup XOR/OR, induk yang hilang, duplikat, dan batasan C1–C4. Konfigurasi tidak valid membuat server berhenti dengan kode keluar 1 dan menyebutkan kode pelanggaran (mis. `CONSTRAINT_VIOLATION`). SKEMA fitur lengkap dengan deskripsi dan ID kebutuhan ada di `config/feature-model.json` dan SRS bagian 4.

## Menjalankan Pengujian

```bash
npm test            # 88 uji, 21 suite (node:test), ± 9 detik
npm run check:config
npm run test:coverage   # opsional, memakai --experimental-test-coverage
```

Uji memakai server HTTP nyata dengan berkas data sementara dan mencakup seluruh kebutuhan fungsional; nama setiap uji memuat ID FR (mis. `FR-ORD-03`, `FR-PAY-02`, `FR-CFG-01`). Uji juga memverifikasi matriks RBAC, perilaku fitur nonaktif (404 `FEATURE_NOT_ACTIVE`), validasi konfigurasi, laporan ringkas/analitik/CSV, serta perhitungan uang dan poin.

Membangun ulang SRS PDF dari Markdown (memerlukan Chrome atau Edge terpasang):

```bash
npm run pdf         # docs/SRS.md + docs/gambar/* -> docs/SRS.html -> docs/SRS.pdf
```

## Struktur Repositori

```text
kedaikopi-pl/
├── README.md
├── Dockerfile · .dockerignore · render.yaml · Procfile · .env.example
├── package.json                 # tanpa dependencies; skrip start/test/check:config/pdf
├── config/
│   ├── feature-model.json       # model fitur FODA (18 fitur, XOR, OR, C1–C4)
│   └── products/                # kopilite.json, kopipro.json, kopimax.json
├── src/
│   ├── server.mjs · app.mjs     # entry point & perakitan aplikasi
│   ├── core/                    # rute inti, config, guards, seed, views
│   ├── modules/                 # modul opsional: promotions, customers, loyalty, inventory, purchases, shifts
│   └── lib/                     # http, auth, store, errors, util
├── public/                      # SPA tanpa build: index.html, css, js/app.js, js/api.js, js/ui.js, js/pages/*.js
├── scripts/                     # check-config.mjs, start-product.mjs, build-srs-pdf.mjs
├── test/                        # 7 berkas uji + helpers (node:test)
└── docs/
    ├── SRS.pdf · SRS.md         # SRS lengkap (PDF + sumber Markdown)
    ├── deployment.md            # panduan push GitHub, deploy Render, ganti URL
    ├── arsitektur/README.md     # arsitektur & teknologi
    ├── planning/README.md       # iterasi, pembagian tugas, progres, risiko
    ├── api/README.md            # dokumentasi REST API & layanan internal
    ├── penggunaan-ai/README.md  # model, harness, prompt, verifikasi, refleksi
    └── gambar/                  # model-domain.png, model-fitur.svg, arsitektur.svg
```

## Daftar Isi Dokumentasi (`docs/`)

| Dokumen | Isi |
| --- | --- |
| [`docs/SRS.pdf`](docs/SRS.pdf) · [`docs/SRS.md`](docs/SRS.md) | Software Requirements Specification: pendahuluan, deskripsi umum, model domain (24 kelas + diagram), model variabilitas (18 fitur, XOR, OR, 4 batasan, 3 konfigurasi produk), 40 kebutuhan fungsional, 10 kebutuhan non-fungsional, antarmuka eksternal (14 layar + REST API), matriks keterlacakan, lampiran teknologi dan rencana pengembangan |
| [`docs/arsitektur/README.md`](docs/arsitektur/README.md) | Diagram komponen/arsitektur (`docs/gambar/arsitektur.svg`), lapisan klien–server–penyimpanan, pemuatan modul dinamis, alur permintaan, keamanan, deployment, trade-off |
| [`docs/planning/README.md`](docs/planning/README.md) | Rencana 8 iterasi beserta commit, WBS/backlog, pembagian tugas per anggota, Definition of Done, rencana pengujian, risiko, jadwal menuju tenggat, status progres yang jujur |
| [`docs/api/README.md`](docs/api/README.md) | Kontrak seluruh endpoint REST (peran, fitur, body, respons, kode galat), semantik laporan & CSV, contoh curl, antarmuka layanan internal `ctx.services`, galat konfigurasi |
| [`docs/penggunaan-ai/README.md`](docs/penggunaan-ai/README.md) | Model dan versi, harness (OpenCode, chat Claude, sandbox), teks prompt utama Tugas 1 dan Tugas 2, catatan bagian yang dihasilkan AI dan yang belum/telah diverifikasi, refleksi |
| [`docs/deployment.md`](docs/deployment.md) | Langkah push ke GitHub, deploy Render Blueprint untuk dua produk, opsi KopiMax, penggantian URL di README dan About, verifikasi pasca-deploy, catatan paket gratis, pemecahan masalah, daftar periksa pengumpulan |
| [`docs/gambar/`](docs/gambar) | `model-domain.png` (diagram kelas Tugas 1), `model-fitur.svg` (pohon fitur FODA), `arsitektur.svg` (arsitektur & deployment) |

## Keterlacakan Kebutuhan

Setiap kebutuhan fungsional memiliki ID (`FR-<AREA>-<NN>`) yang dipakai di SRS, kode, nama uji otomatis, dan pesan commit. Ringkasnya:

- **Inti/platform (23 FR):** `FR-MENU-01..03`, `FR-USR-01..03`, `FR-ORD-01..05`, `FR-PRP-01..05`, `FR-PAY-01..02`, `FR-TBL-01..02`, `FR-CFG-01..03`.
- **Laporan (3 FR, grup XOR):** `FR-REP-01` (Laporan Ringkas), `FR-REP-02` dan `FR-REP-03` (Laporan Analitik + CSV).
- **Fitur opsional (14 FR):** `FR-PAY-03`, `FR-PRO-01..02`, `FR-CUS-01..02`, `FR-LOY-01..02`, `FR-INV-01..02`, `FR-RCP-01..02`, `FR-PUR-01..02`, `FR-SHF-01`.

Matriks lengkap fitur → kebutuhan → kelas domain → endpoint → berkas implementasi → berkas uji ada di SRS bagian 8. Nama uji di `test/*.test.mjs` memuat ID FR; `git log --oneline` menunjukkan pesan commit dengan ID FR/NFR.

## Penggunaan AI dan Status Verifikasi

Lihat [`docs/penggunaan-ai/README.md`](docs/penggunaan-ai/README.md) untuk detail lengkap. Ringkasnya:

- **Tugas 1:** Claude Sonnet 5.5 (chat `claude.ai` dengan pencarian web, pembaca halaman, dan sandbox Python 3/Graphviz/ReportLab/pypdf) untuk domain dan laporan; DeepSeek (versi tidak tercatat) untuk kode PlantUML dan Graphviz.
- **Tugas 2:** model **DeepSeek V4.1 Flash 1214 Free** melalui harness **OpenCode** (Windows/PowerShell, Node.js v24.18.1). Seluruh kode, uji, diagram, dan dokumen dihasilkan AI berdasarkan prompt dan keputusan tim; uji otomatis dan uji asap UI dijalankan dalam sesi tersebut.
- **Verifikasi tim belum dilakukan.** Sebelum tenggat, setiap anggota perlu menjalankan aplikasi dan uji di komputernya, meninjau area yang ditugaskan, serta membuat commit verifikasi/perbaikan atas nama masing-masing. Semua commit kode saat ini memakai identitas git operator sesi (`Bisri-web`).

## Deployment

Ikuti [`docs/deployment.md`](docs/deployment.md). Ringkasnya:

1. Buat repositori GitHub publik `kedaikopi-pl` dan push branch `main`.
2. Render Dashboard → **New → Blueprint** → pilih repositori; `render.yaml` membuat layanan `kedaikopi-lite` dan `kedaikopi-pro` dari satu `Dockerfile` yang sama. Health check: `/healthz`.
3. Salin dua URL live, ganti URL contoh di README dan About GitHub, lalu verifikasi perbedaan fitur kedua produk.
4. (Opsional) Tambahkan layanan `kedaikopi-max` dengan `PRODUCT_CONFIG=config/products/kopimax.json`.

Catatan paket gratis Render: layanan tidur saat tidak diakses (cold start saat dibangunkan) dan disk bersifat sementara sehingga data demo kembali ke kondisi awal setelah restart/redeploy. Data demo selalu tersedia otomatis.

## Status Proyek

- ✅ Model fitur, tiga konfigurasi produk valid, backend, SPA 14 layar, 88 uji otomatis lulus, SRS PDF, dan seluruh dokumentasi selesai di repositori lokal.
- ⏳ Belum: push ke GitHub, deploy dua produk ke Render, penggantian URL live di README/About, verifikasi dan commit masing-masing anggota, serta uji asap pada URL publik.
- 📅 Tenggat pengumpulan tautan repositori: **8 Januari 2027, 23.59 WIB** melalui Google Classroom.
