# Panduan Deployment KedaiKopi PL

Panduan ini menjelaskan cara mempublikasikan repositori ke GitHub dan men-deploy dua produk (KopiLite dan KopiPro) dari satu basis kode ke Render, lalu memperbarui URL live di README dan bagian About GitHub. Semua langkah dijalankan oleh anggota kelompok memakai akun GitHub dan Render sendiri.

> **Status saat ini:** repositori belum di-push ke GitHub dan belum di-deploy. URL `https://kedaikopi-lite.onrender.com` dan `https://kedaikopi-pro.onrender.com` di README adalah **contoh yang wajib diganti** dengan URL hasil deploy kelompok. Render menambahkan akhiran acak bila nama layanan sudah dipakai akun lain (misalnya `https://kedaikopi-lite-a1b2.onrender.com`), jadi selalu salin URL dari dashboard Render.

## 1. Prasyarat

- Akun GitHub (repositori akan dibuat publik atau dosen diundang sebagai kolaborator).
- Akun Render (<https://render.com>) yang terhubung ke GitHub.
- Git dan Node.js 20 atau lebih baru di komputer lokal (opsional Docker Desktop untuk uji container).
- Akses ke repositori lokal `kedaikopi-pl` pada branch `main`.

## 2. Pemeriksaan lokal sebelum push

Jalankan dari akar repositori:

```bash
npm run check:config     # ketiga konfigurasi harus valid
npm test                 # 88 uji harus lulus
git status               # pastikan tidak ada berkas data/rahasia yang ikut
```

Opsional, bangun ulang SRS PDF (memerlukan Chrome atau Edge):

```bash
npm run pdf
```

`.gitignore` sudah mengabaikan `data/`, `node_modules/`, `.env`, `coverage/`, `tmp/`, `docs/SRS.html`, dan berkas log. Berkas `docs/SRS.pdf` **tidak** diabaikan dan harus ikut ter-commit.

## 3. Membuat repositori GitHub dan mendorong kode

1. Di GitHub, buat repositori baru kosong bernama `kedaikopi-pl` (tanpa README, tanpa `.gitignore`, tanpa lisensi) dan atur visibilitas **Public** (atau undang dosen sebagai collaborator bila privat).
2. Di komputer lokal, atur identitas git dan remote (ganti URL dengan URL repositori Anda):

```bash
git config user.name "Nama Anda"
git config user.email "email-github-anda@users.noreply.github.com"
git remote add origin https://github.com/<akun>/kedaikopi-pl.git
git push -u origin main
```

Jika remote sudah pernah ditambahkan, gunakan `git remote set-url origin <url>`.

3. Buka repositori di GitHub dan pastikan berkas berikut tampil di halaman utama: `README.md`, `docs/SRS.pdf`, `docs/SRS.md`, `docs/arsitektur/`, `docs/planning/`, `docs/api/`, `docs/penggunaan-ai/`, `docs/deployment.md`, `config/`, `src/`, `public/`, `test/`, `Dockerfile`, `render.yaml`.

## 4. Deploy ke Render dengan Blueprint (`render.yaml`)

Berkas `render.yaml` di akar repositori mendefinisikan dua Web Service Docker dari repositori yang sama:

| Layanan | Nama di Render | `PRODUCT_CONFIG` | Produk | Tema |
| --- | --- | --- | --- | --- |
| 1 | `kedaikopi-lite` | `config/products/kopilite.json` | KopiLite (7 fitur) | Cokelat |
| 2 | `kedaikopi-pro` | `config/products/kopipro.json` | KopiPro (15 fitur) | Hijau |

Langkah:

1. Masuk ke <https://dashboard.render.com> → **New** → **Blueprint**.
2. Pilih repositori GitHub `kedaikopi-pl`. Render membaca `render.yaml` dan menampilkan dua layanan.
3. Isi nama blueprint bila diminta, lalu klik **Apply** / **Deploy Blueprint**.
4. Tunggu hingga kedua layanan berstatus **Live** (biasanya beberapa menit karena image `node:22-alpine` diunduh dan aplikasi tidak menjalankan `npm install`).
5. Salin URL publik masing-masing layanan dari dashboard, misalnya:
   - `https://kedaikopi-lite.onrender.com`
   - `https://kedaikopi-pro.onrender.com`
   - atau URL dengan akhiran acak bila nama sudah dipakai.
6. Verifikasi:

```bash
curl https://<url-lite>/healthz
curl https://<url-lite>/api/config
curl https://<url-pro>/healthz
curl https://<url-pro>/api/config
```

`/healthz` harus mengembalikan `{"status":"ok","product":"kopilite",...}` untuk layanan Lite dan `"product":"kopipro"` untuk layanan Pro. `GET /api/config` harus menampilkan daftar fitur yang berbeda (7 berbanding 15) dan tema warna yang berbeda.

### 4.1 Isi layanan yang dibuat Render

- **Runtime**: Docker, `Dockerfile` di akar repositori, konteks build `.`.
- **Health check path**: `/healthz`.
- **Env vars**: `PRODUCT_CONFIG` dan `NODE_ENV=production`. `PORT` diisi otomatis oleh Render dan dibaca `src/server.mjs`.
- **Auto deploy**: aktif; setiap push ke branch `main` memicu build dan deploy ulang.
- **HTTPS**: disediakan otomatis oleh Render. Aplikasi mendeteksi `x-forwarded-proto: https` dan menambahkan atribut `Secure` pada cookie sesi.

## 5. Alternatif: membuat layanan secara manual

Bila Blueprint tidak dipakai:

1. Dashboard Render → **New** → **Web Service** → hubungkan repositori `kedaikopi-pl`.
2. Isi:
   - **Name**: `kedaikopi-lite` (layanan pertama)
   - **Runtime/Language**: Docker
   - **Region**: Singapore (atau terdekat)
   - **Branch**: `main`
   - **Instance Type**: Free
   - **Health Check Path**: `/healthz`
3. Tambahkan environment variable `PRODUCT_CONFIG=config/products/kopilite.json` dan `NODE_ENV=production`.
4. Klik **Create Web Service** dan tunggu hingga Live.
5. Ulangi untuk layanan kedua dengan nama `kedaikopi-pro` dan `PRODUCT_CONFIG=config/products/kopipro.json`.

Platform lain yang mendukung Docker dapat memakai `Dockerfile` yang sama; platform berbasis buildpack Node dapat memakai `Procfile` (`web: node src/server.mjs`) dengan env `PRODUCT=kopipro` atau `PRODUCT_CONFIG=...`.

## 6. Menambahkan produk ketiga (KopiMax) — opsional

KopiPro sudah memenuhi syarat minimal dua produk live. Bila ingin menampilkan KopiMax (17 fitur, tema ungu) juga:

- **Lewat Blueprint**: tambahkan blok berikut di bagian bawah `services:` pada `render.yaml`, commit, dan push; Render Blueprint akan membuat layanan baru.

```yaml
  - type: web
    name: kedaikopi-max
    runtime: docker
    plan: free
    region: singapore
    dockerfilePath: ./Dockerfile
    dockerContext: .
    healthCheckPath: /healthz
    autoDeploy: true
    envVars:
      - key: PRODUCT_CONFIG
        value: config/products/kopimax.json
      - key: NODE_ENV
        value: production
```

- **Atau manual**: buat Web Service Docker baru bernama `kedaikopi-max` dengan `PRODUCT_CONFIG=config/products/kopimax.json`.

Catatan paket gratis Render: jumlah layanan gratis dan jam instance bulanan terbatas; periksa kuota akun Anda sebelum menambah layanan ketiga.

## 7. Memperbarui URL live di README dan About GitHub

Setelah kedua layanan Live, lakukan penggantian berikut:

1. **`README.md`** — pada bagian "URL Produk Live (Deployment)", ganti tabel contoh dengan URL asli hasil deploy. Hapus kalimat penanda "URL contoh" setelah semua URL diisi.
2. **About GitHub** — di halaman repositori klik ikon gerigi **About**:
   - **Description**: tulis nama produk, deskripsi singkat, nama konfigurasi, dan URL semua produk live, misalnya:

     ```text
     KedaiKopi PL — lini produk operasional kedai kopi (Kelompok 5, RPL Spesifik Domain). Satu basis kode, tiga konfigurasi: KopiLite (https://<url-lite>), KopiPro (https://<url-pro>), KopiMax belum di-deploy. Akun demo & dokumentasi ada di README.
     ```

   - **Website**: isi salah satu URL live (misalnya URL KopiPro).
   - Centang **Use your GitHub Pages website** tidak diperlukan. Simpan.
3. Periksa ulang dengan pencarian `onrender.com` di repositori; pastikan URL contoh yang tersisa hanyalah catatan historis di dokumen ini atau sudah diganti.
4. Perbarui `docs/planning/README.md` (status deployment, WBS-13 sampai WBS-16, dan tanggal) serta `docs/arsitektur/README.md` bila URL asli ingin dicantumkan.
5. Commit dan push perubahan tersebut.

## 8. Verifikasi setelah deploy

Lakukan pada kedua URL live:

| Pemeriksaan | KopiLite | KopiPro |
| --- | --- | --- |
| `GET /healthz` → `status: ok`, `product` benar | Ya | Ya |
| `GET /api/config` → `features` 7 berbanding 15 dan tema cokelat/hijau | Ya | Ya |
| Login semua akun demo (pemilik, kasir, pramusaji, barista, dapur, barista2) | Ya | Ya |
| Menu, meja, pesan baru, papan penyiapan (perbarui otomatis ≤ 3 detik), pembayaran tunai, struk | Ya | Ya |
| Laporan: mode `ringkas` (pilih tanggal) berbanding `analitik` (rentang, menu terlaris, tren harian) | Ringkas | Analitik |
| `GET /api/reports/sales.csv` | 404 `FEATURE_NOT_ACTIVE` | 200 CSV terunduh |
| Pembayaran `NONTUNAI` | 404 `FEATURE_NOT_ACTIVE` | Berhasil dengan penyedia & referensi |
| Menu Pelanggan, Promosi, Persediaan, Pembelian & Pemasok | Tidak tampil; endpoint 404 `FEATURE_NOT_ACTIVE` | Tampil dan berfungsi |
| Menu Shift Kerja | Tidak tampil; endpoint 404 | Tidak tampil; endpoint 404 |
| Uji cepat: buat pesanan → siapkan item → sajikan → bayar → selesaikan | Ya | Ya |

Uji juga tampilan pada lebar 360 px (ponsel) dan 1280 px (laptop), serta catat bila layanan perlu bangun dari tidur (cold start) saat pertama diakses.

## 9. Catatan operasional Render paket gratis

- **Tidur saat tidak aktif**: Web Service gratis dihentikan sementara setelah periode tidak ada permintaan dan bangun kembali saat diakses; permintaan pertama dapat terasa lambat. Ukuran aplikasi kecil sehingga proses bangun relatif cepat. Akses URL secara berkala menjelang penilaian.
- **Disk sementara**: berkas `data/db-<produk>.json` berada di sistem berkas container dan **hilang saat layanan di-restart, di-redeploy, atau bangun dari tidur**. Setelah itu server mengisi ulang data demo secara otomatis, sehingga akun demo dan data awal selalu tersedia. Perubahan data yang dibuat penilai tidak dijamin bertahan.
- **Reset manual**: setel env `RESET_DB=1` lalu restart layanan untuk mengisi ulang data demo pada start berikutnya; hapus env tersebut setelahnya bila tidak diinginkan.
- **Log**: buka layanan di dashboard Render → **Logs** untuk melihat baris startup (`[KopiPro] berjalan ...`, jumlah fitur aktif, modul yang dimuat, lokasi berkas data) atau pesan `[KONFIGURASI TIDAK VALID]`.

## 10. Uji container secara lokal (opsional)

```bash
docker build -t kedaikopi-pro:local .
docker run --rm -p 3001:3000 -e PRODUCT_CONFIG=config/products/kopipro.json kedaikopi-pro:local
# buka http://localhost:3001
```

Untuk KopiLite ganti `PRODUCT_CONFIG` menjadi `config/products/kopilite.json` dan petakan port lain (misalnya `-p 3002:3000`). Tanpa Docker, jalankan langsung:

```bash
npm run start:kopilite   # http://localhost:3000
npm run start:kopipro    # jalankan di terminal terpisah; port sama, jadi hentikan dulu yang lain atau setel PORT
npm run start:kopimax
```

## 11. Pemecahan masalah

| Gejala | Penyebab umum | Tindakan |
| --- | --- | --- |
| Deploy gagal / layanan berhenti saat start, log memuat `[KONFIGURASI TIDAK VALID]` | Env `PRODUCT_CONFIG` salah path atau konfigurasi melanggar model | Periksa nilai env (`config/products/kopipro.json`) dan log kode pelanggaran; uji lokal dengan `PRODUCT_CONFIG=... npm test` atau `npm run check:config` |
| `GET /api/config` menampilkan produk yang salah | Env `PRODUCT_CONFIG`/`PRODUCT` tidak terbaca atau tertimpa | Periksa env di dashboard Render; `PRODUCT_CONFIG` memiliki prioritas di atas `PRODUCT` |
| Halaman tampil tetapi login tidak bertahan | Cookie `Secure` tidak terkirim atau domain berbeda | Akses lewat URL HTTPS Render, jangan IP; pastikan tidak memblokir cookie di peramban |
| Endpoint tertentu 404 `FEATURE_NOT_ACTIVE` | Fitur tidak dipilih pada produk tersebut | Perilaku yang diharapkan; gunakan produk yang mengaktifkan fitur (mis. KopiPro untuk pelanggan/promosi/stok/laporan analitik) |
| Health check gagal | Port tidak sesuai atau `/healthz` tidak merespons | Aplikasi membaca `PORT` dari env; pastikan health check path `/healthz` dan container berjalan sebagai pengguna yang dapat menulis `/app/data` |
| Data kembali ke awal setelah beberapa saat | Paket gratis Render memakai disk sementara dan layanan tidur | Diharapkan; data demo selalu diisi ulang |
| Nama layanan di URL berbeda dari contoh | Nama `kedaikopi-lite`/`kedaikopi-pro` sudah dipakai akun lain | Salin URL asli dari dashboard Render dan pakai di README serta About |

## 12. Daftar periksa sebelum pengumpulan (8 Januari 2027, 23.59 WIB)

- [ ] Repositori GitHub publik (atau dosen sudah diundang) dan berisi seluruh kode, tes, serta `docs/`.
- [ ] `docs/SRS.pdf` dapat dibuka dan memuat nama serta NIM semua anggota.
- [ ] Dua layanan Render (KopiLite dan KopiPro) berstatus Live dan dapat diakses tanpa login GitHub.
- [ ] URL live kedua produk tercantum di README beserta nama konfigurasi dan di About GitHub (Website + Description).
- [ ] Tidak ada lagi URL contoh di README; seluruh URL mengarah ke layanan yang benar-benar aktif.
- [ ] Akun demo setiap peran tercantum di README dan dapat login di kedua produk live.
- [ ] Perbedaan fitur KopiLite dan KopiPro terlihat jelas di antarmuka dan API.
- [ ] Setiap anggota sudah memverifikasi area tugasnya dan memiliki kontribusi commit atas namanya.
- [ ] `npm test` dan `npm run check:config` lulus pada versi terakhir `main`.
- [ ] Tautan repositori dikumpulkan perwakilan kelompok di Google Classroom sebelum tenggat.
