# Perencanaan Proyek KedaiKopi PL

Dokumen ini memuat rencana iterasi, pembagian tugas anggota, progres yang telah dicapai, risiko, rencana pengujian, dan rencana deployment lini produk KedaiKopi. Tanggal acuan: 16 Desember 2026; tenggat pengumpulan: 8 Januari 2027 pukul 23.59 WIB.

## 1. Ringkasan status

| Area | Status 16 Desember 2026 | Keterangan |
| --- | --- | --- |
| Model fitur dan konfigurasi produk | Selesai | 18 fitur non-akar, 1 grup XOR, 1 grup OR, 4 batasan; KopiLite (7), KopiPro (15), KopiMax (17) validasi lulus |
| Implementasi backend dan antarmuka | Selesai di lingkungan lokal | Seluruh 40 FR terimplementasi; 88 uji otomatis lulus |
| Dokumentasi | Selesai di repositori | SRS (Markdown + PDF), arsitektur, planning, API, penggunaan AI, panduan deployment, README |
| Deployment cloud publik | **Belum dilakukan** | Berkas Docker, Render Blueprint, dan panduan siap; eksekusi memakai akun Render/GitHub kelompok |
| Verifikasi tim | **Belum dilakukan** | Setiap anggota perlu meninjau bagian yang ditugaskan dan mencatat revisi/commit atas namanya sendiri |
| Pengisian URL live di README dan About GitHub | **Belum dilakukan** | README memuat URL contoh yang ditandai jelas; wajib diganti setelah deploy |

Semua kebutuhan fungsional pada SRS bagian 5 sudah diimplementasikan dan diuji otomatis; tidak ada FR yang ditandai belum dikerjakan.

## 2. Rencana iterasi dan progres

Pengembangan direncanakan dalam delapan iterasi tematik. Seluruh iterasi kode 1–7 diselesaikan pada 16 Desember 2026 melalui sesi pemrograman bersama AI agent, lalu dikelompokkan menjadi commit terpisah per area agar keterlacakan FR terjaga. Iterasi 8 berlanjut sampai tenggat.

| Iterasi | Sasaran | Kebutuhan | Status | Bukti commit |
| --- | --- | --- | --- | --- |
| 1. Fondasi | Struktur repositori, pustaka inti (`http`, `auth`, `store`, `errors`, `util`), model fitur, validator konfigurasi, data seed | FR-CFG-01, FR-CFG-03 | Selesai | `778637f` |
| 2. Menu, meja, dan pengguna | Login/logout, sesi, RBAC, manajemen akun, kategori, menu, meja, status meja | FR-USR-01..03, FR-CFG-02, FR-MENU-01..03, FR-TBL-01..02 | Selesai | `40850ec`, `db6bff9` |
| 3. Pemesanan dan penyiapan | Pesanan, nomor harian, meja, pembatalan, filter, alur status item/pesanan, papan penyiapan | FR-ORD-01..05, FR-PRP-01..05 | Selesai | `db0c620` |
| 4. Pembayaran tunai dan laporan ringkas | Pembayaran, kembalian, nomor struk, struk digital, laporan harian, seed lengkap | FR-PAY-01, FR-PAY-02, FR-REP-01 | Selesai | `739243b`, `44a2033` |
| 5. Fitur opsional pelanggan dan promo | Promosi persentase/nominal, pelanggan terdaftar, loyalitas poin, pembayaran nontunai, laporan analitik dan CSV | FR-PAY-03, FR-PRO-01..02, FR-CUS-01..02, FR-LOY-01..02, FR-REP-02..03 | Selesai | `739243b`, `44a2033`, `d552384` |
| 6. Persediaan dan operasional | Bahan baku, resep dan pemakaian bahan, pemasok dan pembelian, shift kerja | FR-INV-01..02, FR-RCP-01..02, FR-PUR-01..02, FR-SHF-01 | Selesai | `d552384` |
| 7. Perakitan, antarmuka, pengujian, deployment | `createApp` dan modul dinamis, SPA 14 layar, 88 uji otomatis, Docker dan Render Blueprint | FR-CFG-02, NFR-02, NFR-05, NFR-06, NFR-07, NFR-10 | Selesai di lokal | `42befe0`, `4562293`, `d68c32e`, `9c7f006` |
| 8. Dokumentasi, deploy, dan verifikasi | SRS PDF, dokumen arsitektur/planning/API/AI, perbaikan hasil tinjauan tim, deploy dua produk ke Render, pengisian URL live, uji penerimaan di URL publik | Semua NFR, khususnya NFR-07, NFR-09 | **Berjalan** | Commit dokumentasi dan seterusnya |

### Riwayat commit kode (dari terlama ke terbaru)

| Commit | Pesan |
| --- | --- |
| `778637f` | chore: inisialisasi proyek, pustaka inti, dan model fitur (FR-CFG-01, FR-CFG-03) |
| `40850ec` | feat(auth): login staf, manajemen akun, dan RBAC (FR-USR-01, FR-USR-02, FR-USR-03, FR-CFG-02) |
| `db6bff9` | feat(menu,meja): manajemen menu, kategori, dan status meja (FR-MENU-01, FR-MENU-02, FR-MENU-03, FR-TBL-01, FR-TBL-02) |
| `db0c620` | feat(pesanan): pemesanan, penyiapan, dan alur status (FR-ORD-01..05, FR-PRP-01..05) |
| `739243b` | feat(pembayaran): pembayaran tunai, kembalian, dan struk digital (FR-PAY-01, FR-PAY-02) |
| `44a2033` | feat(laporan): laporan ringkas, analitik, ekspor CSV, dan data demo (FR-REP-01, FR-REP-02, FR-REP-03) |
| `d552384` | feat(modul): modul fitur opsional promosi, pelanggan, loyalitas, stok, resep, pembelian, shift (FR-PRO-01..02, FR-CUS-01..02, FR-LOY-01..02, FR-INV-01..02, FR-RCP-01..02, FR-PUR-01..02, FR-SHF-01) |
| `42befe0` | feat(app): perakitan aplikasi, pemuatan modul dinamis, dan server HTTP (FR-CFG-02, NFR-07) |
| `4562293` | feat(ui): antarmuka SPA Bahasa Indonesia dengan navigasi berbasis fitur (FR-CFG-02, NFR-02) |
| `d68c32e` | test: pengujian otomatis seluruh kebutuhan fungsional (NFR-06) |
| `9c7f006` | build: Dockerfile, Render Blueprint dua produk, dan Procfile (NFR-07) |

Commit dokumentasi dan perbaikan setelah tinjauan tim dicatat di riwayat git setelah tabel ini (gunakan `git log --oneline`). Pesan commit selalu memuat ID FR/NFR terkait agar keterlacakan (NFR-09) dapat diperiksa.

## 3. Pembagian tugas anggota

### 3.1 Status kontribusi saat ini (jujur)

Seluruh commit kode yang tercantum di atas dibuat pada 16 Desember 2026 dari satu lingkungan kerja dengan identitas git `Bisri-web` (Mohammad Bisri Musthafa) dibantu AI agent. Anggota lain **belum** memiliki commit atas nama masing-masing pada riwayat saat ini. Karena ketentuan Tugas 2 meminta riwayat commit yang menunjukkan kontribusi setiap anggota, langkah wajib berikutnya adalah:

1. Setiap anggota melakukan pemeriksaan terhadap area yang ditugaskan pada tabel 3.2 di lingkungannya sendiri (menjalankan aplikasi dan `npm test`).
2. Temuan, perbaikan, tambahan uji, perbaikan teks SRS/dokumentasi, atau catatan verifikasi di-commit dengan akun GitHub masing-masing dan pesan yang menyebut ID FR/NFR.
3. Bila anggota menemukan cacat, perbaikan dilakukan bersama lalu diuji ulang; hasilnya dicatat di bagian 7.

### 3.2 Rencana pembagian tugas dan verifikasi

| Anggota | NIM | Peran utama | Area verifikasi (kode & dokumen) | Luaran yang diharapkan |
| --- | --- | --- | --- | --- |
| Mohammad Bisri Musthafa | 10223048 | Ketua, arsitek/backend | Model fitur & validator (`config/`, `src/core/config.mjs`), perakitan modul (`src/app.mjs`), deployment (`Dockerfile`, `render.yaml`), dokumen arsitektur | Repositori GitHub, dua layanan Render aktif, URL live di README dan About, commit perbaikan bila ada |
| Riyad Muhammad Robani | 10223120 | Backend transaksi & laporan | Rute pesanan, penyiapan, pembayaran, laporan (`orders/payments/reports.routes.mjs`, `views.mjs`), uji `orders/payments/reports` | Verifikasi alur pesanan→bayar→selesai dan laporan di KopiLite/KopiPro; minimal satu commit verifikasi/perbaikan/uji tambahan |
| Leni Nurul Istiqomah | 10223038 | Frontend & pengalaman pengguna | SPA (`public/`), 14 layar, gating fitur/peran, responsif 360–1280 px, teks Bahasa Indonesia | Verifikasi tampilan ketiga produk di peramban; perbaikan UI/teks bila perlu; minimal satu commit |
| Nur Faizah | 10223016 | Kualitas & fitur opsional | Modul `src/modules/*.mjs`, uji `features.test.mjs`, data demo (`seed.mjs`), skenario Gherkin SRS, verifikasi dokumen | Verifikasi fitur opsional (promo, poin, stok, resep, pembelian, shift) dan laporan analitik/CSV; minimal satu commit |

Pembagian ini adalah rencana kerja; status pelaksanaan tiap anggota dicatat pada bagian 7 setelah verifikasi dilakukan. Perwakilan kelompok (ketua) mengumpulkan tautan repositori di Google Classroom sebelum tenggat.

## 4. Work breakdown structure dan backlog

| ID | Item pekerjaan | Kebutuhan | Pemilik rencana | Status |
| --- | --- | --- | --- | --- |
| WBS-01 | Analisis domain Tugas 1 dan pemodelan fitur FODA | Model fitur, FR-CFG-01 | Bisri | Selesai |
| WBS-02 | Tiga konfigurasi produk dan validasi | FR-CFG-01, FR-CFG-03 | Bisri | Selesai |
| WBS-03 | Autentikasi, sesi, RBAC, akun staf | FR-USR-01..03 | Bisri | Selesai |
| WBS-04 | Menu, kategori, meja | FR-MENU-01..03, FR-TBL-01..02 | Riyad | Selesai |
| WBS-05 | Pesanan dan penyiapan | FR-ORD-01..05, FR-PRP-01..05 | Riyad | Selesai |
| WBS-06 | Pembayaran tunai, struk, loyalitas | FR-PAY-01..02, FR-LOY-01..02 | Riyad | Selesai |
| WBS-07 | Laporan ringkas, analitik, CSV | FR-REP-01..03 | Riyad | Selesai |
| WBS-08 | Promosi, pelanggan, pembayaran nontunai | FR-PRO-01..02, FR-CUS-01..02, FR-PAY-03 | Faizah | Selesai |
| WBS-09 | Persediaan, resep, pembelian, shift | FR-INV-01..02, FR-RCP-01..02, FR-PUR-01..02, FR-SHF-01 | Faizah | Selesai |
| WBS-10 | Antarmuka SPA dan tema produk | FR-CFG-02, NFR-02, NFR-10 | Leni | Selesai |
| WBS-11 | Uji otomatis 88 kasus | NFR-06, FR semua | Faizah, Riyad | Selesai |
| WBS-12 | Dokumen SRS PDF + Markdown, arsitektur, planning, API, penggunaan AI, deployment, README | NFR-09 | Semua | Selesai (16 Des 2026) |
| WBS-13 | Verifikasi tim per area | Semua | Semua | **Belum** |
| WBS-14 | Push ke GitHub publik dan deploy dua produk ke Render | NFR-07 | Bisri | **Belum** |
| WBS-15 | Perbarui URL live di README, About GitHub, dan dokumen | NFR-07 | Bisri | **Belum** |
| WBS-16 | Uji asap pada URL publik dan pengumpulan tautan | NFR-07 | Semua | **Belum** |

## 5. Definition of Done

Sebuah butir backlog dianggap selesai bila:

- Kode terimplementasi dan memakai ID kebutuhan pada komentar/nama uji/pesan commit.
- Minimal satu uji otomatis lulus untuk setiap FR (kecuali kebutuhan platform yang diverifikasi lewat uji konfigurasi/deployment).
- `npm test` lulus tanpa kegagalan dan tanpa dependensi eksternal.
- `npm run check:config` melaporkan ketiga konfigurasi valid.
- Perilaku pada produk yang tidak memiliki fitur terkait tetap benar (404 `FEATURE_NOT_ACTIVE`, UI tersembunyi).
- Dokumentasi terkait diperbarui dan tidak memuat placeholder `[kurung siku]` atau baris petunjuk.
- Untuk item deployment: URL publik dapat dibuka, `GET /healthz` menjawab `ok`, dan produk menampilkan perbedaan fitur yang jelas.

## 6. Rencana pengujian

### 6.1 Sudah dijalankan (16 Desember 2026)

| Jenis | Cakupan | Hasil |
| --- | --- | --- |
| Uji otomatis `npm test` | 7 berkas uji, 21 suite, 88 kasus: konfigurasi, autentikasi/RBAC, menu/meja, pesanan/penyiapan, pembayaran/loyalitas, fitur opsional, laporan/CSV | 88 lulus, 0 gagal (± 9 detik) |
| Validasi konfigurasi `npm run check:config` | `kopilite.json`, `kopipro.json`, `kopimax.json` | Ketiganya valid (7, 15, 17 fitur) |
| Uji asap antarmuka | Login dan navigasi lima peran pada KopiMax; gating fitur/peran; tidak ada galat JavaScript di konsol | Lulus |
| Pemeriksaan sintaks | `node --check` seluruh berkas JavaScript frontend | Lulus |

Uji otomatis memakai server nyata (`createApp`) dengan berkas data sementara di direktori temp, sehingga setiap suite tidak saling memengaruhi atau mengotori `data/`.

### 6.2 Belum dijalankan

- Uji asap pada URL publik setelah deploy (login tiap peran, satu siklus pesanan→penyiapan→pembayaran→laporan di KopiLite dan KopiPro, verifikasi endpoint nonaktif menjawab 404 `FEATURE_NOT_ACTIVE`).
- Uji lintas peramban (Chrome, Edge, Firefox, Safari) dan pengukuran responsif 360/768/1280 px oleh anggota yang ditugaskan.
- Pengukuran waktu respons NFR-01 pada data demo di lingkungan cloud (paket gratis dapat memiliki cold start; catat kondisi pengukuran).
- Uji penerimaan manual skenario Gherkin SRS bagian 5.16 pada dua produk live.

## 7. Catatan verifikasi tim

Bagian ini diisi setelah setiap anggota menyelesaikan verifikasi area pada tabel 3.2. Format pencatatan: tanggal, nama, area, temuan, tindakan, dan hash commit.

| Tanggal | Anggota | Area | Temuan / catatan | Tindakan | Commit |
| --- | --- | --- | --- | --- | --- |
| — | — | — | Belum ada verifikasi anggota yang tercatat pada saat dokumen ini disusun | — | — |

## 8. Risiko dan mitigasi

| Risiko | Dampak | Kemungkinan | Mitigasi |
| --- | --- | --- | --- |
| Layanan Render paket gratis tertidur setelah tidak diakses | Penilai merasakan muat awal lambat | Tinggi | Dokumentasikan di README; ukuran aplikasi kecil tanpa dependensi sehingga bangun ulang cepat; akses berkala sebelum penilaian |
| Disk Render paket gratis bersifat sementara | Data demo kembali ke kondisi awal setelah restart/redeploy | Tinggi | Data demo selalu tersedia dan deterministik; README menjelaskan perilaku ini; `RESET_DB=1` untuk reset manual |
| Repositori belum di-push atau masih privat | Tugas tidak dapat dinilai | Sedang | Push segera setelah dokumentasi selesai; jadikan publik atau undang dosen; verifikasi di jendela penyamaran |
| URL live belum diisi di README dan About | Kehilangan nilai deployment | Sedang | Daftar periksa di `docs/deployment.md`; tandai jelas sebagai hal wajib sebelum pengumpulan |
| Belum ada commit atas nama anggota selain ketua | Nilai kontribusi dan keterlacakan berkurang | Tinggi | Setiap anggota wajib memverifikasi area dan membuat minimal satu commit bermakna sebelum tenggat (bagian 3) |
| Perubahan kode setelah deploy tidak diuji ulang | Regresi pada produk live | Rendah | Jalankan `npm test` dan `npm run check:config` sebelum setiap push; Render auto-deploy dari `main` |
| Perbedaan persepsi istilah domain antara SRS dan kode | Kebingungan penilai | Rendah | Tabel pemetaan domain ke implementasi (SRS bagian 3.4), penamaan kelas domain dipertahankan |
| Ketergantungan pada satu peramban saat uji UI | Cacat tampilan di peramban lain | Rendah | Uji lintas peramban dijadwalkan pada iterasi 8 |

## 9. Rencana deployment dan jadwal menuju tenggat

| Tanggal | Kegiatan | Penanggung jawab | Keluaran |
| --- | --- | --- | --- |
| 16 Des 2026 | Kode, uji, dokumentasi selesai di lokal | Tim + AI | Repositori lokal bersih, `npm test` lulus |
| 17–18 Des 2026 | Buat repositori GitHub publik, push `main`, isi About dengan deskripsi dan URL | Bisri | Repositori publik |
| 18–19 Des 2026 | Deploy Blueprint Render (`kedaikopi-lite`, `kedaikopi-pro`), verifikasi `/healthz` | Bisri | Dua URL publik |
| 19–20 Des 2026 | Ganti URL contoh di README, About GitHub (Website + Description), dan SRS/dokumen bila diperlukan | Bisri | URL live tercantum |
| 20–23 Des 2026 | Verifikasi anggota sesuai area, catat di bagian 7, commit atas nama masing-masing | Riyad, Leni, Faizah, Bisri | Commit verifikasi tim |
| 24 Des 2026–3 Jan 2027 | Perbaikan temuan, uji asap di URL publik, uji lintas peramban | Tim | Temuan selesai |
| 4–6 Jan 2027 | Pembekuan fitur; cek akhir SRS.pdf, README, dokumen, tautan live | Tim | Kandidat final |
| 7 Jan 2027 | Penyangga perbaikan darurat | Tim | — |
| 8 Jan 2027 (sebelum 23.59 WIB) | Ketua mengumpulkan tautan repositori di Google Classroom | Bisri | Tugas terkirim |

## 10. Progres yang dicapai (ringkas)

- 40 kebutuhan fungsional (23 inti, 3 laporan, 14 opsional) terimplementasi dan tertelusur ke kode dan uji.
- 10 kebutuhan non-fungsional dirumuskan dengan cara verifikasi yang jelas.
- 3 konfigurasi produk valid dari satu basis kode; 2 di antaranya siap di-deploy sebagai layanan terpisah melalui `render.yaml`.
- 88 uji otomatis lulus; tidak ada dependensi npm runtime maupun pengembangan.
- Diagram model domain, model fitur (SVG), dan arsitektur (SVG) tersedia di `docs/gambar/`.
- Sisa pekerjaan kritis: push ke GitHub, deploy dua produk, penggantian URL live, verifikasi dan commit tiap anggota.
