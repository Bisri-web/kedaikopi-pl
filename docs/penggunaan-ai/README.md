# Penggunaan AI dalam Pengerjaan Tugas 1 dan Tugas 2

Dokumen ini menjelaskan bagaimana Kelompok 5 memakai AI pada Tugas 1 (Domain Modeling dengan Bantuan AI) dan Tugas 2 (Pengembangan Software), mulai dari model dan harness, teks prompt utama, catatan bagian yang dihasilkan AI dan status verifikasinya, hingga refleksi kelompok.

## 1. Ringkasan model dan harness

| Aspek | Tugas 1 (Domain Modeling) | Tugas 2 (Pengembangan Software) |
| --- | --- | --- |
| Model | Claude Sonnet 5.5 (Anthropic) untuk riset sumber, deskripsi domain, daftar entitas, dan laporan; DeepSeek (versi/mode persis tidak tercatat pada laporan Tugas 1) untuk kode PlantUML dan Graphviz DOT | DeepSeek V4.1 Flash 1214 Free (provider OpenCode, model ID `deepseek-v4.1-flash-free`) |
| Harness / tools | Chat interface Claude di `claude.ai` dengan berkas soal PDF dilampirkan; fitur pencarian web dan pembaca halaman web Claude; sandbox eksekusi kode Claude berisi Python 3, Graphviz 2.43.0, ReportLab 4.4.10, dan pypdf; chat interface DeepSeek web/aplikasi; perender PlantUML | OpenCode, AI coding agent berbasis terminal/IDE, dijalankan di Windows (PowerShell) dengan Node.js v24.18.1 dan Git. Tool yang dipakai agent: `shell` (menjalankan perintah, server, uji, Chrome/Edge headless), `read`, `write`, `edit`, dan Code Mode `execute` (skrip orkestrasi tool). Verifikasi PDF memakai Chrome headless `--print-to-pdf` dan skrip Python `pypdf`/decoder teks di luar repositori. |
| Keluaran utama | Laporan Tugas 1: domain Operasional Kedai Kopi, studi kasus Coffee Luck, 3 referensi ilmiah, 24 kelas dalam 4 kelompok, 6 enumerasi, diagram kelas UML | Repositori `kedaikopi-pl`: SRS Markdown + PDF, model fitur dan 3 konfigurasi produk, backend Node.js tanpa dependensi, SPA 14 layar, 88 uji otomatis, Dockerfile/Render Blueprint, dokumentasi arsitektur, planning, API, deployment, README |

Catatan transparansi untuk Tugas 1: laporan Tugas 1 hanya mencatat nama model DeepSeek tanpa nomor versi. Karena versi persisnya tidak terdokumentasi saat pengerjaan Tugas 1, dokumen ini tidak mengarang nomor versi; yang dicatat adalah model dan antarmuka yang tertulis di laporan tersebut. Model dan versi untuk Tugas 2 tercatat lengkap dari sesi OpenCode yang dipakai.

## 2. Prompt utama

### 2.1 Tugas 1 (disalin dari laporan Tugas 1)

**Prompt 1 — deskripsi domain dan sumber ilmiah:**

```text
Buatkan Domain tentang operasional kedai kopi (coffee shop).
a. Jelaskan domain sebagai bagian dunia nyata yang dimodelkan adalah orang, benda, dan kejadian di kedai (pelanggan, barista, menu, pesanan, pembayaran, bahan baku), bukan sistem perangkat lunak.
b. Gunakan studi kasus nyata sertakan artikel ilmiah tentang struktur organisasi dan alur kerja kedai kopi. Rangkum: - struktur organisasi: pemilik, pramusaji, kasir, barista, staf dapur sesuaikan dengan peran yang benar-benar ada di sumber”
```

**Prompt 2 — daftar entitas:**

```text
Buat bagian Daftar Entitas/Konsep dan Alasan Pemilihan untuk domain Operasional Kedai Kopi. Ketentuan:
a. Hasilkan sekitar 22–26 kelas, dikelompokkan menjadi 4 bagian: 1. Pelaku, 2. Menu dan Resep, 3. Transaksi Penjualan, 4. Pasokan dan Penjadwalan.
b. Gunakan tabel dengan kolom: No, Entitas/Konsep, Alasan dimasukkan ke domain model.
```

**Prompt 3 — kode PlantUML:**

```text
Buatkan kode lengkap untuk membuat notasi UML Class Diagram di plantUML. Setiap kelas harus memuat atribut, dan setiap relasi harus mencantumkan jenis relasi (asosiasi, agregasi, komposisi, generalisasi, atau dependensi) serta kardinalitas nya.
```

**Prompt 4 — kode Graphviz DOT:**

```text
Berdasarkan definisi kelas, atribut, dan relasi pada jawaban sebelumnya, hasilkan kode Graphviz (DOT) untuk UML Class Diagram domain Operasional Kedai Kopi. Ketentuan:
a. Gunakan node berbentuk record/HTML-label untuk menampilkan nama kelas + atribut (dan «abstract» untuk kelas abstrak).
b. Generalisasi memakai panah segitiga kosong (arrowhead=onormal / empty).
c. Komposisi memakai diamond terisi (arrowhead=diamond, arrowtail=diamond)
```

### 2.2 Tugas 2

**Prompt utama (verbatim, dikirim ke OpenCode dengan model DeepSeek V4.1 Flash 1214 Free):**

```text
Bantu saya melanjutkan ke Tugas 2 - Pengembangan Software lanjutan dari file tugas 1
```

**Arahan dan keputusan lanjutan dari tim (bukan kutipan verbatim, diringkas dari percakapan):**

- Domain dilanjutkan dari Tugas 1 (Operasional Kedai Kopi) tanpa mengganti domain; sumber Tugas 1 dan berkas soal Tugas 2 (`Tugas 2 - Pengembangan Software.pdf`) dilampirkan/direferensikan ke agent.
- Teknologi dipilih: Node.js dengan JavaScript standar tanpa dependensi pihak ketiga untuk backend dan frontend (vanilla JS SPA), tanpa tahap build.
- Konfigurasi produk ditetapkan: **KopiLite**, **KopiPro**, dan **KopiMax**, seluruhnya dari satu basis kode.
- Untuk deployment, tim meminta agent **menyiapkan kode, konfigurasi, dan panduan langkah demi langkah**; eksekusi deploy ke cloud dan pembuatan repositori GitHub dilakukan sendiri oleh tim memakai akun masing-masing. Karena itu URL live di README dan dokumen berstatus contoh sampai tim melakukan deploy.
- Struktur SRS mengikuti template SRS dosen (repositori referensi `warungku-b`) tetapi seluruh isi, fitur, dan domain ditulis untuk KedaiKopi; tidak ada konten domain lain yang disalin.
- Kelompok meminta dokumentasi penggunaan AI memuat teks prompt, catatan bagian yang dihasilkan AI, status verifikasi tim, dan refleksi secara jujur.

Selama sesi Tugas 2, agent bekerja iteratif: membaca ulang berkas Tugas 1 dan template SRS, menulis kode per area dalam commit terpisah dengan ID FR/NFR, menjalankan `npm test` dan `npm run check:config` setiap kali selesai satu area, memperbaiki kegagalan, menguji antarmuka lewat Chrome DevTools Protocol, membuat diagram SVG, lalu menyusun dokumen dan PDF.

## 3. Bagian yang dihasilkan AI dan status verifikasi

Semua berkas kode, konfigurasi, diagram, dan dokumen pada repositori ini ditulis oleh AI agent dalam sesi Tugas 2 berdasarkan prompt dan keputusan tim. Verifikasi yang tercantum di kolom "Verifikasi" adalah verifikasi otomatis yang dijalankan di sesi tersebut; **verifikasi manusia oleh anggota kelompok selain operator sesi belum dilakukan** dan wajib diselesaikan sebelum tenggat (lihat `docs/planning/README.md` bagian 3 dan 7).

| Bagian | Dihasilkan AI | Isi | Verifikasi yang sudah dijalankan | Verifikasi tim |
| --- | --- | --- | --- | --- |
| Analisis domain dan model fitur | Ya | `config/feature-model.json` (18 fitur, XOR, OR, C1–C4), diagram `docs/gambar/model-fitur.svg` | `node scripts/check-config.mjs`, `test/config.test.mjs`; pengecekan visual SVG | Belum |
| Konfigurasi produk | Ya | `config/products/kopilite.json`, `kopipro.json`, `kopimax.json` | Validator menolak konfigurasi tidak valid; uji 7/15/17 fitur | Belum |
| Backend inti | Ya | `src/core/*.mjs`, `src/lib/*.mjs`, `src/app.mjs`, `src/server.mjs` | 88 uji otomatis (HTTP terhadap server nyata), uji asap UI | Belum |
| Modul fitur opsional | Ya | `src/modules/*.mjs` | Uji `features.test.mjs`, `payments.test.mjs` pada KopiPro dan KopiMax, stub 404 pada KopiLite | Belum |
| Frontend SPA | Ya | `public/` (14 layar, tema, gating fitur dan peran) | Uji asap Chrome DevTools Protocol untuk 5 peran di KopiMax; `node --check` seluruh berkas | Belum; tinjauan tampilan lintas peramban direncanakan |
| Uji otomatis | Ya | `test/*.test.mjs` | 88 lulus, 0 gagal (21 suite, ± 9 detik) | Belum ditinjau anggota |
| Deployment | Ya | `Dockerfile`, `.dockerignore`, `render.yaml`, `Procfile`, `.env.example`, `docs/deployment.md` | Konfigurasi diperiksa manual; build image dan deploy belum dijalankan | Belum; build/deploy oleh tim |
| Diagram arsitektur | Ya | `docs/gambar/arsitektur.svg` | Pengecekan visual hasil render Chrome | Belum |
| SRS | Ya | `docs/SRS.md`, `docs/SRS.pdf`, `scripts/build-srs-pdf.mjs` | Validasi tidak ada placeholder `[kurung siku]`/baris petunjuk; ekstraksi teks PDF untuk memeriksa kelengkapan bagian dan gambar | Belum |
| Dokumentasi lain | Ya | `docs/arsitektur`, `docs/planning`, `docs/api`, `docs/penggunaan-ai`, `docs/deployment.md`, `README.md` | Pemeriksaan konsistensi terhadap kode dan keluaran uji | Belum |
| Laporan Tugas 1 | Ya (dengan prompt tim) | Domain, 24 kelas, diagram, laporan PDF | Tidak diverifikasi ulang pada sesi Tugas 2 selain pembacaan untuk kelanjutan domain | Sudah dikumpulkan pada Tugas 1 |

### 3.1 Perbaikan yang muncul saat verifikasi otomatis

Beberapa cacat ditemukan dan diperbaiki selama sesi, menunjukkan uji otomatis berfungsi sebagai pengaman:

- **FR-PRP-05**: implementasi awal mengizinkan PRAMUSAJI menandai pesanan `SELESAI`. Uji peran pada `test/orders.test.mjs` gagal; penjagaan diubah menjadi `only(user, 'KASIR', 'PEMILIK')` pada cabang `SELESAI` di `src/core/orders.routes.mjs`.
- **Kode promo pada laporan**: laporan semula tidak menampilkan `kodePromo` karena pesanan menyimpan `promosiId`; `src/core/reports.routes.mjs` diperbaiki untuk menurunkan kode promo dari relasi promosi.
- **Uji yang saling memengaruhi**: beberapa uji perlu memulihkan keadaan (misalnya mengembalikan ketersediaan menu setelah uji `PATCH` terlarang) agar suite berikutnya tetap valid.
- **FR-SHF-01**: saat menulis dokumentasi API, ditemukan validator shift masih menerima `karyawanIds` kosong padahal SRS mensyaratkan minimal satu karyawan. Validasi `INVALID_EMPLOYEES` ditambahkan di `src/modules/shifts.mjs` dan kasus uji baru ditambahkan pada `test/features.test.mjs`.
- **Teks antarmuka**: karakter emoji yang tidak didukung pada salah satu label laporan diganti agar konsisten tampil.

### 3.2 Yang masih harus diverifikasi kelompok

- Menjalankan `npm test` dan `npm run check:config` di komputer masing-masing anggota.
- Meninjau kebenaran isi SRS terhadap pemahaman domain tim (terutama aturan bisnis, batasan, dan contoh konfigurasi).
- Menguji setiap layar pada tiga konfigurasi produk di peramban, termasuk lebar 360 px dan 1280 px.
- Membangun image Docker dan menjalankan container sebelum deploy.
- Melakukan deploy ke Render, menguji URL publik, dan mengganti seluruh URL contoh di README dan About GitHub.
- Mencatat hasil tinjauan pada `docs/planning/README.md` bagian 7 dan di-commit dengan akun masing-masing anggota.

## 4. Refleksi kelompok

### 4.1 Kelebihan AI

- **Konsistensi dan kecepatan**: AI mampu menjaga ID kebutuhan yang sama (`FR-ORD-01` dan seterusnya) dari SRS ke nama uji dan pesan commit, serta menghasilkan tiga konfigurasi produk yang konsisten dengan satu model fitur.
- **Verifikasi berulang**: agent menjalankan uji dan validator setelah setiap perubahan, memperbaiki kegagalannya, dan menghasilkan 88 kasus uji yang mencakup kondisi sukses maupun galat.
- **Dokumentasi menyeluruh**: penjelasan arsitektur, kontrak API, dan pemetaan domain ke kode dapat dihasilkan cepat dan dirinci, termasuk kode galat per endpoint.
- **Alat bantu analisis**: diagram SVG dan PDF SRS dapat dibangun dengan skrip tanpa dependensi tambahan, dan struktur template SRS dapat diikuti secara sistematis.

### 4.2 Keterbatasan AI

- **Tidak tahu konteks yang tidak diberikan**: versi DeepSeek pada Tugas 1 tidak dapat dipulihkan; URL live tidak dapat diisi karena AI tidak memiliki akun GitHub/Render kelompok; kontribusi anggota lain tidak dapat diklaim tanpa commit nyata.
- **Cacat logika halus**: pelanggaran otorisasi FR-PRP-05 dan validasi shift kosong lolos dari pembacaan sekilas dan baru tertangkap oleh uji otomatis atau pemeriksaan saat menulis dokumentasi. Ini membuktikan keluaran AI tetap harus diuji dan ditinjau manusia.
- **Kecenderungan overconfidence dan inkonsistensi kecil**: antara SRS, dokumentasi, dan kode bisa berbeda bila tidak diperiksa silang; diperlukan pemeriksaan konsistensi eksplisit.
- **Verifikasi visual terbatas**: uji asap dan tangkapan layar membantu, tetapi penilaian estetika, keterbacaan, dan pengalaman pengguna nyata tetap membutuhkan manusia.
- **Ketergantungan pada operator sesi**: seluruh commit sesi ini memakai satu identitas git, sehingga belum memenuhi semangat riwayat kontribusi tim sampai masing-masing anggota melakukan verifikasi dan commit sendiri.

### 4.3 Pelajaran

- Prompt yang spesifik tentang **batasan** (teknologi tanpa dependensi, tiga nama produk, larangan menyalin konten domain lain, URL harus jujur sebagai contoh) menghasilkan keluaran yang lebih sesuai daripada prompt yang hanya menyebut tujuan umum.
- Meminta AI **menjalankan uji dan memperbaiki kegagalan** jauh lebih andal daripada hanya meminta menulis kode.
- Verifikasi manusia tidak dapat digantikan: tim perlu meninjau domain, aturan bisnis, tampilan, dan hasil deploy, lalu mencatat bukti kontribusinya di repositori.
