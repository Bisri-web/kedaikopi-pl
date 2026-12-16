# SRS: Lini Produk Operasional Kedai Kopi KedaiKopi

16 Desember 2026 · Kelompok 5 — Mohammad Bisri Musthafa (10223048), Riyad Muhammad Robani (10223120), Leni Nurul Istiqomah (10223038), Nur Faizah (10223016) · Dosen: Mohammad Rijal, S.Kom., M.Sc.

## 1. Pendahuluan

KedaiKopi adalah lini produk perangkat lunak (software product line, SPL) untuk operasional kedai kopi di Indonesia. Satu basis kode menghasilkan tiga produk, yaitu KopiLite, KopiPro, dan KopiMax, dengan menyalakan atau mematikan fitur melalui satu berkas konfigurasi produk. SRS ini menjadi acuan analisis domain, pemodelan variabilitas, kebutuhan, desain, implementasi, dan pengujian lini produk.

### 1.1 Tujuan

Dokumen ini menetapkan apa yang harus dilakukan produk-produk KedaiKopi, bagian mana yang sama di semua produk, dan bagian mana yang bervariasi. Pembacanya adalah tim pengembang Kelompok 5, dosen sebagai product owner, dan penguji yang akan memverifikasi setiap konfigurasi produk.

### 1.2 Ruang lingkup

Termasuk:

- Pengelolaan menu Makanan dan Minuman beserta kategori, harga, dan ketersediaan.
- Pemesanan makan di tempat dan bawa pulang, manajemen meja, penyiapan pesanan oleh barista dan staf dapur, serta pembayaran tunai dengan struk digital.
- Laporan penjualan harian ringkas pada produk dasar dan laporan analitik dengan ekspor CSV pada produk lanjutan.
- Fitur opsional: pembayaran nontunai, promosi diskon persentase atau nominal, pelanggan terdaftar, loyalitas pelanggan, pelacakan stok bahan baku, resep dan pemakaian bahan, pembelian bahan dari pemasok, serta shift kerja.
- Pemilihan fitur melalui konfigurasi produk yang divalidasi terhadap model variabilitas (bagian 4) dan diberlakukan pada API serta antarmuka (bagian 5.15).

Tidak termasuk:

- Integrasi payment gateway, mesin EDC, atau verifikasi otomatis pembayaran nontunai. Kasir mencatat pembayaran setelah memastikan dana diterima.
- Pemasaran digital, pengiriman daring, perpajakan, akuntansi lengkap, penggajian, dan perizinan usaha.
- Multi-outlet dalam satu instalasi, sinkronisasi luring (offline), dan aplikasi seluler khusus.
- Login pelanggan. Pelanggan hanya dikenali dari data pelanggan terdaftar yang dicatat staf.

### 1.3 Definisi

| Istilah | Arti |
| --- | --- |
| SPL | Software product line: keluarga produk yang dibangun dari aset inti bersama dan variasi yang dikelola. |
| Fitur | Karakteristik yang terlihat oleh pengguna dan dapat dimasukkan atau tidak ke dalam sebuah produk. |
| Model fitur | Pohon fitur dengan relasi wajib, opsional, OR, dan XOR (alternatif), ditambah batasan lintas-pohon. |
| Konfigurasi produk | Pilihan fitur yang valid dan mendefinisikan satu produk, disimpan sebagai berkas JSON di `config/products/`. |
| Kedai | Satu usaha kedai kopi yang menjalankan salah satu produk KedaiKopi. |
| FR | Functional requirement, kebutuhan fungsional dengan ID `FR-<area>-<nomor>`. |
| NFR | Non-functional requirement, kebutuhan non-fungsional dengan ID `NFR-<nomor>`. |
| RBAC | Role-based access control: otorisasi berdasarkan peran staf, diperiksa di server. |
| SPA | Single-page application: antarmuka satu halaman dengan perutean hash di sisi peramban. |
| WIB | Waktu Indonesia Barat (UTC+7), zona waktu acuan nomor pesanan, nomor struk, laporan, dan shift. |
| QRIS | Quick Response Code Indonesian Standard, contoh penyedia pembayaran nontunai. |
| JsonStore | Penyimpanan data berbasis satu berkas JSON per produk dengan penulisan atomik. |

### 1.4 Konvensi

- ID kebutuhan fungsional berformat `FR-<AREA>-<NN>` dan kebutuhan non-fungsional berformat `NFR-<NN>`. ID yang sama dipakai di kode, nama uji otomatis, pesan commit, dan dokumen ini.
- Setiap kebutuhan fungsional menyebut fitur pemiliknya. Istilah Inti berarti kebutuhan selalu aktif di semua produk; Wajib berarti fitur selalu dipilih; Opsional berarti fitur boleh dipilih atau tidak.
- Prioritas memakai MoSCoW: Must (wajib), Should (sebaiknya ada), Could (boleh ada). Seluruh kebutuhan fungsional yang tercantum di bagian 5 berprioritas Must kecuali dinyatakan lain.
- Nama peran ditulis dengan huruf kapital: PEMILIK, KASIR, PRAMUSAJI, BARISTA, STAF_DAPUR. Nama kelas domain mengikuti Tugas 1 (bahasa Indonesia, PascalCase); nama koleksi penyimpanan dan rute memakai bahasa Inggris.
- Uang ditulis sebagai bilangan bulat rupiah (IDR) tanpa desimal. Tanggal berformat `YYYY-MM-DD` dan waktu disimpan dalam ISO 8601 UTC lalu ditampilkan dalam WIB.
- Semua respons galat API memakai bentuk `{ "error": "KODE", "message": "Pesan" }` dengan status HTTP 400, 401, 403, 404, 409, atau 413, serta 405 untuk metode tidak didukung dan 500 untuk galat internal server.

## 2. Deskripsi umum

Setiap produk KedaiKopi adalah aplikasi web yang dijalankan satu kedai melalui peramban laptop, tablet, atau ponsel. Server Node.js berjalan di cloud atau di komputer lokal, dan satu instalasi melayani satu kedai. Fitur yang aktif ditentukan oleh berkas konfigurasi produk yang dibaca saat aplikasi dinyalakan.

### 2.1 Perspektif produk

KedaiKopi menggantikan pencatatan pesanan kertas dan buku kas kedai kopi. Sistem ini baru, berdiri sendiri, dan tidak wajib terhubung ke sistem luar. Backend menyediakan REST API berformat JSON, dan frontend berupa SPA tanpa tahap build yang disajikan langsung oleh server yang sama. Ketiga produk menggunakan kode, basis data, dan antarmuka yang sama; perbedaannya hanya konfigurasi fitur dan tema warna.

### 2.2 Kelompok pengguna

| Pengguna | Peran di KedaiKopi | Ada di |
| --- | --- | --- |
| Pemilik | Mengelola menu, kategori, akun staf, meja, promo, bahan baku, pemasok, pembelian, shift; membaca laporan; dapat memproses dan menyelesaikan pesanan. | Semua produk |
| Kasir | Mencatat pesanan, menandai ketersediaan menu, memproses item, menyajikan dan menyelesaikan pesanan, mencatat pembayaran tunai atau nontunai, mengelola pelanggan terdaftar. | Semua produk |
| Pramusaji | Mencatat pesanan, menautkan pelanggan terdaftar, melihat meja dan daftar pesanan, menyajikan pesanan berstatus SIAP, membatalkan pesanan berstatus DITERIMA atau DISIAPKAN. | Semua produk |
| Barista | Melihat papan penyiapan dan memproses item berjenis MINUMAN (MENUNGGU ke DISIAPKAN ke SIAP); melihat shift kerja. | Semua produk; papan penyiapan selalu Inti, shift pada produk dengan Shift Kerja |
| Staf Dapur | Melihat papan penyiapan dan memproses item berjenis MAKANAN (MENUNGGU ke DISIAPKAN ke SIAP); melihat shift kerja. | Semua produk; papan penyiapan selalu Inti, shift pada produk dengan Shift Kerja |
| Pelanggan | Tidak memiliki akun dan tidak pernah login. Datanya dicatat staf sebagai pelanggan terdaftar; keanggotaan hanya memengaruhi promo dan poin loyalitas. | Produk dengan Pelanggan Terdaftar atau Loyalitas Pelanggan |

Pada kedai kecil, pemilik dapat merangkap kasir atau barista karena satu akun hanya memegang satu peran, tetapi pemilik berwenang atas semua tindakan operasional yang membutuhkan peran kasir, pramusaji, barista, atau staf dapur kecuali ditentukan lain (misalnya kasir tidak dapat mengelola akun staf).

### 2.3 Lingkungan operasi

- Klien: versi terbaru Chrome, Edge, Firefox, atau Safari pada layar selebar 360 px sampai 1280 px. Antarmuka memakai Bahasa Indonesia.
- Server: Node.js 20 atau lebih baru (diuji pada Node.js 24) tanpa dependensi npm. Berjalan sebagai proses biasa atau container Docker `node:22-alpine`; masing-masing produk memperoleh alamat HTTPS sendiri di cloud.
- Penyimpanan: satu berkas JSON per produk (`data/db-<produk>.json`) yang dapat diganti lewat variabel lingkungan `DATA_FILE`.
- Jaringan: klien terhubung ke server melalui HTTP di lokal atau HTTPS di cloud. Sesi memakai cookie `sid` dengan atribut HttpOnly, SameSite=Lax, dan Secure saat permintaan HTTPS.

### 2.4 Batasan

- Antarmuka hanya berbahasa Indonesia. Tidak ada fitur lokalisasi bahasa.
- Harga, subtotal, diskon, pembayaran, dan poin memakai bilangan bulat rupiah; tidak ada desimal.
- Konfigurasi produk wajib memenuhi model fitur dan batasan lintas-pohon (bagian 4.2). Aplikasi menolak berjalan jika konfigurasi tidak valid.
- Satu pesanan paling banyak memiliki satu pembayaran dan paling banyak memakai satu kode promo. Pelanggan terdaftar bersifat opsional.
- Satu pesanan dicatat oleh tepat satu staf (pramusaji, kasir, atau pemilik), dan satu item pesanan disiapkan oleh paling banyak satu barista atau satu staf dapur.
- Arsitektur sengaja monolit modular sederhana tanpa dependensi runtime agar mudah dijalankan, diaudit, dan dinilai.

### 2.5 Asumsi dan ketergantungan

- Staf memeriksa dana masuk pada aplikasi penyedia layanan (QRIS, kartu, dompet digital) sebelum mencatat pembayaran nontunai.
- Satu kedai memiliki paling banyak 50 item menu, 30 meja, 100 bahan baku, dan sekitar 300 pesanan per hari.
- Setiap staf memiliki akun login sendiri; satu akun memegang tepat satu peran.
- Waktu server dianggap sinkron dengan waktu WIB untuk penomoran harian dan laporan; data demo serta nomor pesanan memakai tanggal WIB.
- Berkas data disimpan di disk lokal server. Pada paket gratis layanan cloud, disk bersifat sementara sehingga data demo dapat kembali ke kondisi awal saat layanan dimulai ulang.

### 2.6 Data demo bawaan

Saat berkas data belum ada (atau `RESET_DB=1`), server mengisi data demo yang sama untuk ketiga produk, dengan koleksi tertentu hanya diisi bila fiturnya aktif.

| Akun demo | Kata sandi | Peran | Nama |
| --- | --- | --- | --- |
| `pemilik` | `pemilik123` | PEMILIK | Budi Santoso |
| `kasir` | `kasir123` | KASIR | Siti Rahma |
| `pramusaji` | `pramusaji123` | PRAMUSAJI | Andi Pratama |
| `barista` | `barista123` | BARISTA | Dewi Lestari |
| `dapur` | `dapur123` | STAF_DAPUR | Rudi Hartono |
| `barista2` | `barista123` | BARISTA | Eko Saputra |

Data operasional awal: 4 kategori (Espresso Based, Manual Brew, Non-Kopi, Makanan Ringan); 12 menu `KP-01` sampai `KP-12` (9 minuman, 3 makanan); 6 meja `01` sampai `06`; 3 pelanggan (Rina Wijaya, Doni Kurniawan, Sari Melati) bila Pelanggan Terdaftar aktif; 2 promo `HEMAT10` (persentase 10%) dan `POTONGAN5K` (nominal Rp5.000) bila Promosi Diskon dan jenis diskonnya aktif; 9 bahan baku `BB-01` sampai `BB-09` dengan `BB-08` Teh Hijau berstatus menipis (stok 90, minimum 100), resep 12 menu, 2 pemasok, dan 1 pembelian kemarin bila fitur persediaan aktif; 3 shift kerja bila Shift Kerja aktif. Terdapat empat pesanan demo: dua pesanan kemarin berstatus SELESAI dan lunas TUNAI, satu pesanan hari ini berstatus DISAJIKAN dan lunas (NONTUNAI QRIS bila fitur aktif, selain itu TUNAI) pada Meja 03, serta satu pesanan hari ini berstatus DITERIMA bawa pulang yang belum dibayar.

## 3. Model domain

Domain Operasional Kedai Kopi dimodelkan pada Tugas 1 dengan 24 kelas dalam empat kelompok: Pelaku, Menu dan Resep, Transaksi Penjualan, serta Pasokan dan Penjadwalan. Pesanan menjadi pusat domain: terdiri atas item pesanan, dapat menempati meja, memakai promosi, dilunasi lewat pembayaran, dan itemnya disiapkan dari bahan baku sesuai resep.

![Model domain KedaiKopi](gambar/model-domain.png)

Gambar 1. Model domain Operasional Kedai Kopi (Tugas 1) · 24 kelas, 6 enumerasi

Kelas teknis seperti Controller, Repository, DTO, dan Service sengaja tidak dimodelkan. Nama kelas dan atribut pada diagram mengikuti istilah domain berbahasa Indonesia; implementasi memetakannya ke koleksi JSON dan modul kode seperti dijelaskan pada bagian 3.4.

**Perubahan dari Tugas 1.** Struktur konseptual model domain (24 kelas, relasi, dan 6 enumerasi) dipertahankan tanpa perubahan. Pada tahap pengembangan ditambahkan penyempurnaan berikut untuk mendukung kebutuhan Tugas 2: (a) enumerasi implementasi `StatusItem` (`MENUNGGU`, `DISIAPKAN`, `SIAP`) untuk melacak status penyiapan setiap `ItemPesanan` (FR-PRP-01); (b) enumerasi `JenisPembayaran` (`TUNAI`, `NONTUNAI`) untuk membedakan pembayaran (FR-PAY-02, FR-PAY-03); (c) atribut implementasi pada `ItemPesanan` yaitu `stafId`, `stokDipotong`, `mulaiDisiapkanPada`, dan `siapPada` untuk mencatat petugas penyiapan dan memastikan pemakaian bahan hanya dipotong sekali (FR-RCP-02); (d) atribut implementasi pada `Pesanan` yaitu `promosiId`, `kodePromo`, `riwayat` status, dan `alasanPembatalan` untuk mendukung promosi, keterlacakan status, dan pembatalan (FR-ORD-04, FR-PRO-02); (e) atribut implementasi pada kelas pelaku yaitu `username`, `salt`, `hash`, dan `aktif` untuk autentikasi staf (FR-USR-01), serta `poinLoyalitas` pada `Pelanggan` untuk loyalitas (FR-LOY-01, FR-LOY-02). Semua kelas tetap dipetakan ke koleksi JSON dan modul kode seperti pada tabel 3.4.

### 3.1 Kelas

| Kelas | Fitur | Deskripsi |
| --- | --- | --- |
| Pemilik | Pengguna & Peran (Inti) | Pemegang otoritas tertinggi kedai; mengelola menu, staf, meja, promo, persediaan, pembelian, shift, dan melihat laporan. |
| Karyawan (abstrak) | Pengguna & Peran (Inti) | Konsep umum semua orang yang bekerja di kedai: `idKaryawan`, `nama`, `noTelepon`, `tanggalMasuk`. |
| Kasir | Pengguna & Peran (Inti) | Memproses pembayaran dan menyelesaikan pesanan; memiliki `targetPenjualanHarian`. |
| Pramusaji | Pengguna & Peran (Inti) | Mencatat pesanan, menyajikan pesanan, dan membatalkan pesanan; memiliki `areaLayanan`. |
| Barista | Pengguna & Peran (Inti) | Menyiapkan item minuman; memiliki `spesialisasi`. |
| StafDapur | Pengguna & Peran (Inti) | Menyiapkan item makanan; memiliki `keahlianMasak`. |
| Pelanggan | Pelanggan Terdaftar | Pelanggan tetap dengan `nama`, `noTelepon` unik, dan `poinLoyalitas`. |
| Pemasok | Pembelian Bahan | Pihak yang memasok bahan baku; memiliki `namaPemasok` dan `noTelepon`. |
| ItemMenu (abstrak) | Manajemen Menu (Inti) | Produk yang dijual: `kodeMenu`, `namaMenu`, `deskripsi`, `harga`, `tersedia`, dan referensi kategori. |
| Minuman | Manajemen Menu (Inti) | Item menu berjenis MINUMAN dengan `ukuran` dan `suhuSaji`. |
| Makanan | Manajemen Menu (Inti) | Item menu berjenis MAKANAN dengan `porsi` dan `alergen`. |
| KategoriMenu | Manajemen Menu (Inti) | Pengelompokan menu dengan `namaKategori` dan `deskripsi`. |
| BahanBaku | Pelacakan Stok | Bahan baku dengan `kodeBahan`, `namaBahan`, `satuan`, `stok`, dan `stokMinimum`. |
| KomposisiResep | Resep & Pemakaian Bahan | Takaran pemakaian satu bahan baku untuk satu item menu (`takaran`). |
| Pesanan | Pemesanan (Inti) | Transaksi utama: `noPesanan`, `waktuPesan`, `tipeLayanan`, `status`, `catatan`, `subtotal`, `diskon`, `totalHarga`. |
| ItemPesanan | Pemesanan (Inti) | Baris pesanan: menu, `jumlah`, `hargaSatuan`, `catatanKhusus`, `subtotal`, dan status penyiapan item. |
| Meja | Manajemen Meja (Inti) | Tempat duduk makan di tempat: `noMeja`, `kapasitas`, `status` KOSONG atau TERISI. |
| Promosi | Promosi Diskon | Potongan harga berperiode: `kodePromo`, `namaPromo`, `jenisDiskon`, `nilaiDiskon`, `tanggalMulai`, `tanggalAkhir`, `aktif`. |
| Pembayaran (abstrak) | Pembayaran Tunai (Inti) | Bukti pelunasan dengan `noStruk`, `waktuBayar`, dan `totalBayar`; menjadi dasar laporan penjualan. |
| PembayaranTunai | Pembayaran Tunai (Inti) | Pembayaran dengan `uangDiterima` dan `kembalian`. |
| PembayaranNontunai | Pembayaran Nontunai | Pembayaran dengan `penyediaLayanan` dan `noReferensi`. |
| PembelianBahan | Pembelian Bahan | Pengadaan bahan dari pemasok: `noPembelian`, `tanggalBeli`, `totalBiaya`, dan rincian item pembelian. |
| ItemPembelian | Pembelian Bahan | Rincian bahan, `jumlah`, `hargaBeli`, dan `subtotal` dalam satu pembelian. |
| ShiftKerja | Shift Kerja | Penugasan karyawan pada `namaShift`, `tanggal`, `jamMulai`, dan `jamSelesai`. |

### 3.2 Enumerasi

| Enumerasi | Nilai | Keterangan |
| --- | --- | --- |
| TipeLayanan | MAKAN_DI_TEMPAT, BAWA_PULANG | Jenis layanan setiap pesanan; makan di tempat wajib memilih meja. |
| StatusPesanan | DITERIMA, DISIAPKAN, SIAP, DISAJIKAN, SELESAI, DIBATALKAN | Alur status pesanan; DIBATALKAN dapat dicapai dari DITERIMA atau DISIAPKAN. |
| StatusMeja | KOSONG, TERISI | Mengikuti ada atau tidaknya pesanan makan di tempat aktif pada meja tersebut. |
| JenisDiskon | PERSENTASE, NOMINAL | Jenis nilai promosi; masing-masing hanya boleh dipakai bila fitur jenis diskonnya aktif. |
| Ukuran | KECIL, SEDANG, BESAR | Ukuran penyajian untuk Minuman. |
| SuhuSaji | PANAS, DINGIN | Suhu penyajian untuk Minuman. |
| StatusItem | MENUNGGU, DISIAPKAN, SIAP | Status penyiapan setiap ItemPesanan (enumerasi implementasi). |
| JenisPembayaran | TUNAI, NONTUNAI | Jenis pembayaran; NONTUNAI hanya bila fitur Pembayaran Nontunai aktif. |

### 3.3 Aturan bisnis

1. `ItemPesanan.hargaSatuan` menyalin harga menu saat pesanan dibuat sehingga perubahan harga berikutnya tidak mengubah pesanan lama. Subtotal item adalah `hargaSatuan × jumlah`, dan subtotal pesanan adalah jumlah subtotal semua item.
2. Total harga pesanan adalah `subtotal − diskon`, tidak pernah negatif. Diskon persentase dihitung `floor(subtotal × nilaiDiskon / 100)`; diskon nominal dihitung `min(nilaiDiskon, subtotal)`. Hanya satu kode promo yang boleh diterapkan pada satu pesanan.
3. Promosi hanya dapat dipakai untuk pelanggan terdaftar, harus berstatus aktif, dan tanggal pesanan harus berada dalam periode `tanggalMulai` sampai `tanggalAkhir` (inklusif).
4. Satu pesanan paling banyak memiliki satu pembayaran dan hanya pesanan yang tidak dibatalkan yang dapat dibayar. Total bayar adalah `totalHarga − potonganPoin`. Untuk pembayaran TUNAI, `uangDiterima` wajib bilangan bulat tidak negatif dan paling sedikit sebesar total bayar; kembalian adalah `uangDiterima − totalBayar`. Untuk pembayaran NONTUNAI, `penyediaLayanan` (2–50 karakter) dan `noReferensi` (2–64 karakter) wajib diisi.
5. Nomor pesanan berformat `PSN-YYYYMMDD-NNN` dan nomor struk berformat `STR-YYYYMMDD-NNN`, dengan `YYYYMMDD` adalah tanggal WIB dan `NNN` adalah nomor urut harian mulai dari 001 yang tidak pernah dipakai ulang. Nomor pembelian berformat `PB-YYYYMMDD-NNN` dengan aturan yang sama.
6. Status pesanan awal adalah DITERIMA. Saat item pertama mulai disiapkan, pesanan otomatis berubah menjadi DISIAPKAN; saat semua item berstatus SIAP, pesanan otomatis berubah menjadi SIAP. Pesanan SIAP dapat ditandai DISAJIKAN oleh pramusaji, kasir, atau pemilik.
7. Pesanan hanya dapat ditandai SELESAI oleh kasir atau pemilik, setelah berstatus DISAJIKAN dan memiliki pembayaran. Jika belum ada pembayaran, sistem menolak dengan `ORDER_NOT_PAID`.
8. Pesanan dapat dibatalkan hanya saat berstatus DITERIMA atau DISIAPKAN dengan alasan wajib (maksimal 200 karakter). Pembatalan mengosongkan meja bila tidak ada pesanan aktif lain, dan pesanan DIBATALKAN dikecualikan dari perhitungan pendapatan, diskon, dan menu terlaris pada laporan.
9. Meja berstatus TERISI selama memiliki pesanan makan di tempat berstatus DITERIMA, DISIAPKAN, SIAP, atau DISAJIKAN, dan kembali KOSONG bila tidak ada lagi. Pesanan baru makan di tempat wajib memilih meja berstatus KOSONG.
10. Item hanya dapat dikerjakan oleh peran yang sesuai jenisnya: BARISTA hanya untuk MINUMAN, STAF_DAPUR hanya untuk MAKANAN; KASIR dan PEMILIK dapat memproses keduanya; PRAMUSAJI tidak dapat memproses item. Transisi item hanya MENUNGGU ke DISIAPKAN lalu SIAP.
11. Pemakaian bahan terjadi satu kali saat item pertama kali berpindah dari MENUNGGU ke DISIAPKAN, sebesar `takaran × jumlah` untuk setiap bahan pada resep menu tersebut. Jika stok salah satu bahan tidak mencukupi, seluruh permintaan ditolak (`INSUFFICIENT_STOCK`) tanpa mengubah stok maupun status item. Menu tanpa resep tidak mengurangi stok.
12. Stok bahan baku bertambah melalui pembelian dan koreksi pemilik, serta berkurang melalui pemakaian resep. Bahan berstatus menipis jika `stok ≤ stokMinimum`. Stok tidak pernah boleh negatif.
13. Pelanggan terdaftar memperoleh poin `floor(totalBayar / 10.000)` setelah pembayaran berhasil. Penukaran poin memberi potongan Rp100 per poin, maksimal 50% dari total harga pesanan (`floor(totalHarga × 0,5 / 100)` poin) dan tidak melebihi saldo poin pelanggan. Poin yang diperoleh dihitung dari total bayar setelah potongan poin.
14. Laporan menghitung pesanan berdasarkan `waktuPesan` (tanggal WIB). Pendapatan adalah jumlah `totalBayar` pesanan tidak dibatalkan yang sudah dibayar. Pesanan batal tetap tercantum di daftar pesanan laporan dengan total bayar nol, tetapi tidak dihitung dalam pendapatan, total diskon, rincian metode, rincian tipe layanan, menu terlaris, maupun tren harian.
15. Konfigurasi produk diperiksa terhadap model fitur saat server dinyalakan. Jika tidak valid, server berhenti dengan kode keluar 1 dan menyebutkan kode pelanggaran. Fitur yang tidak dipilih tidak memiliki layar dan endpoint-nya menjawab HTTP 404 `FEATURE_NOT_ACTIVE`.

### 3.4 Pemetaan domain ke implementasi

| Kelas domain | Koleksi JsonStore | Modul kode utama |
| --- | --- | --- |
| Pemilik, Karyawan, Kasir, Pramusaji, Barista, StafDapur | `users`, `sessions` | `src/core/auth.routes.mjs`, `src/lib/auth.mjs`, `src/core/guards.mjs` |
| ItemMenu, Minuman, Makanan, KategoriMenu | `menuItems`, `categories` | `src/core/menu.routes.mjs` |
| Pesanan, ItemPesanan | `orders` (item tertanam di dalam pesanan) | `src/core/orders.routes.mjs`, `src/core/views.mjs` |
| Meja | `tables` | `src/core/tables.routes.mjs` |
| Pembayaran, PembayaranTunai, PembayaranNontunai | `payments` | `src/core/payments.routes.mjs`, `src/core/views.mjs` |
| Promosi | `promotions` | `src/modules/promotions.mjs` |
| Pelanggan | `customers`, `mutations` | `src/modules/customers.mjs`, `src/modules/loyalty.mjs` |
| BahanBaku, KomposisiResep | `ingredients`, `recipes` | `src/modules/inventory.mjs` |
| Pemasok, PembelianBahan, ItemPembelian | `suppliers`, `purchases` | `src/modules/purchases.mjs` |
| ShiftKerja | `shifts` | `src/modules/shifts.mjs` |

## 4. Model variabilitas

Model fitur KedaiKopi memiliki 18 fitur di bawah akar `kedaikopi` (berkas `config/feature-model.json`): enam fitur wajib, satu grup XOR berisi dua fitur laporan, dan sepuluh fitur opsional. Dua fitur opsional (Diskon Persentase dan Diskon Nominal) membentuk grup OR di bawah Promosi Diskon, sedangkan dua fitur opsional lain (Resep & Pemakaian Bahan dan Pembelian Bahan) merupakan anak opsional dari Pelacakan Stok. Empat batasan lintas-pohon menolak kombinasi yang tidak masuk akal.

![Model fitur KedaiKopi](gambar/model-fitur.svg)

Gambar 2. Model fitur KedaiKopi (notasi FODA) · 18 fitur, 1 grup XOR, 1 grup OR, 4 batasan lintas-pohon

### 4.1 Cara membaca model

- Fitur wajib (lingkaran penuh) selalu ada di setiap produk: Manajemen Menu, Pengguna & Peran, Pemesanan, Penyiapan Pesanan, Pembayaran Tunai, dan Manajemen Meja.
- Fitur opsional (lingkaran kosong) boleh dipilih atau tidak. Promosi Diskon, Pelanggan Terdaftar, Loyalitas Pelanggan, Pelacakan Stok, Pembayaran Nontunai, dan Shift Kerja berada langsung di bawah akar.
- Grup XOR Laporan tepat memilih satu anak: Laporan Ringkas atau Laporan Analitik. Produk tanpa fitur laporan tidak valid.
- Promosi Diskon memiliki grup OR berisi Diskon Persentase dan Diskon Nominal: jika Promosi Diskon dipilih, minimal satu jenis diskon harus dipilih dan boleh keduanya.
- Resep & Pemakaian Bahan dan Pembelian Bahan adalah anak opsional dari Pelacakan Stok: keduanya boleh dipilih bersama Pelacakan Stok atau tidak sama sekali, tetapi tidak dapat dipilih tanpa Pelacakan Stok (batasan C3 dan C4).
- Kode `FR-...` di bawah nama fitur pada diagram menunjukkan kebutuhan fungsional yang diwujudkan fitur tersebut (bagian 5).

### 4.2 Batasan lintas-pohon

Validator konfigurasi (`FR-CFG-01`, `src/core/config.mjs`) memeriksa keempat aturan berikut sebagai formula logika sebelum server berjalan.

| ID | Aturan | Formula | Alasan |
| --- | --- | --- | --- |
| C1 | Promosi Diskon membutuhkan Pelanggan Terdaftar | `promosiDiskon → pelangganTerdaftar` | Kode promo hanya berlaku untuk pesanan pelanggan terdaftar (`FR-PRO-02`). |
| C2 | Loyalitas Pelanggan membutuhkan Pelanggan Terdaftar | `loyalitasPelanggan → pelangganTerdaftar` | Saldo dan mutasi poin disimpan pada data pelanggan (`FR-LOY-01`, `FR-LOY-02`). |
| C3 | Resep & Pemakaian Bahan membutuhkan Pelacakan Stok | `resepPemakaianBahan → pelacakanStok` | Pemakaian resep mengurangi stok bahan baku (`FR-RCP-02`). |
| C4 | Pembelian Bahan membutuhkan Pelacakan Stok | `pembelianBahan → pelacakanStok` | Pembelian menambah stok bahan baku (`FR-PUR-02`). |

Kode pelanggaran yang dapat dilaporkan validator: `UNKNOWN_FEATURE`, `ROOT_NOT_SELECTABLE`, `DUPLICATE_FEATURE`, `PARENT_MISSING`, `MANDATORY_MISSING`, `XOR_GROUP_EMPTY`, `XOR_GROUP_MULTIPLE`, `OR_GROUP_EMPTY`, `CONSTRAINT_VIOLATION`, `INVALID_CONFIG`, `FILE_NOT_FOUND`, dan `INVALID_JSON`. Sebagai contoh, memilih `loyalitasPelanggan` tanpa `pelangganTerdaftar` menghasilkan `CONSTRAINT_VIOLATION` dengan pesan "Batasan C2 dilanggar: Loyalitas Pelanggan membutuhkan Pelanggan Terdaftar".

### 4.3 Contoh konfigurasi produk

Tiga produk diturunkan dari lini ini. Ketiganya memenuhi seluruh aturan model fitur dan batasan C1 sampai C4.

| Fitur | Jenis di model | P1 KopiLite | P2 KopiPro | P3 KopiMax |
| --- | --- | --- | --- | --- |
| Manajemen Menu | Wajib | Ya | Ya | Ya |
| Pengguna & Peran | Wajib | Ya | Ya | Ya |
| Pemesanan | Wajib | Ya | Ya | Ya |
| Penyiapan Pesanan | Wajib | Ya | Ya | Ya |
| Pembayaran Tunai | Wajib | Ya | Ya | Ya |
| Manajemen Meja | Wajib | Ya | Ya | Ya |
| Laporan Ringkas | XOR | Ya | Tidak | Tidak |
| Laporan Analitik | XOR | Tidak | Ya | Ya |
| Pembayaran Nontunai | Opsional | Tidak | Ya | Ya |
| Promosi Diskon | Opsional | Tidak | Ya | Ya |
| Diskon Persentase | OR (anak Promosi Diskon) | Tidak | Ya | Ya |
| Diskon Nominal | OR (anak Promosi Diskon) | Tidak | Tidak | Ya |
| Pelanggan Terdaftar | Opsional | Tidak | Ya | Ya |
| Loyalitas Pelanggan | Opsional | Tidak | Ya | Ya |
| Pelacakan Stok | Opsional | Tidak | Ya | Ya |
| Resep & Pemakaian Bahan | Opsional (anak Pelacakan Stok) | Tidak | Ya | Ya |
| Pembelian Bahan | Opsional (anak Pelacakan Stok) | Tidak | Ya | Ya |
| Shift Kerja | Opsional | Tidak | Tidak | Ya |
| Jumlah fitur aktif | — | 7 | 15 | 17 |

Berkas konfigurasi dan contoh pengguna:

- **KopiLite** (`config/products/kopilite.json`, tema cokelat `#8B5E3C`): produk valid terkecil untuk kedai kopi kecil yang dikelola pemilik dibantu kasir dan barista. Fokus pada menu, pesanan, penyiapan, pembayaran tunai, meja, dan laporan harian ringkas tanpa promo, poin, persediaan, atau shift.
- **KopiPro** (`config/products/kopipro.json`, tema hijau `#2F6F4E`): untuk kedai kopi berkembang. Menambahkan laporan analitik dan CSV, pembayaran nontunai, promo persentase (`HEMAT10`) tanpa diskon nominal, pelanggan terdaftar, loyalitas poin, pelacakan stok, resep dan pemakaian bahan, serta pembelian bahan. Shift kerja dan diskon nominal tidak dipilih.
- **KopiMax** (`config/products/kopimax.json`, tema ungu `#7A3E9D`): konfigurasi terluas untuk kedai besar atau jaringan kedai. Mengaktifkan seluruh fitur variabel, termasuk diskon nominal (`POTONGAN5K`), shift kerja, dan laporan analitik.

Contoh konfigurasi lain yang valid: menyalin `kopipro.json` lalu menambahkan `shiftKerja` (16 fitur) atau menyalin `kopimax.json` lalu menghapus `shiftKerja` (16 fitur). Contoh konfigurasi tidak valid: memilih `promosiDiskon` dan `diskonPersentase` tanpa `pelangganTerdaftar` (melanggar C1), memilih `resepPemakaianBahan` tanpa `pelacakanStok` (melanggar C3), atau memilih kedua fitur laporan sekaligus (melanggar grup XOR). Konfigurasi divalidasi dengan `npm run check:config` atau langsung saat `node src/server.mjs` dijalankan.

## 5. Kebutuhan fungsional

Ada 40 kebutuhan fungsional dalam 15 area. Dua puluh tiga di antaranya Inti dan selalu ada di semua produk (termasuk tiga kebutuhan konfigurasi); tiga kebutuhan laporan selalu aktif dalam salah satu dari dua fitur laporan; empat belas sisanya hanya aktif jika fitur opsionalnya dipilih. Kolom Fitur menghubungkan setiap kebutuhan ke model variabilitas di bagian 4.

### 5.1 Menu

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-MENU-01 | Pemilik dapat membuat, mengubah, menampilkan, dan menghapus item menu Makanan atau Minuman. Setiap item memiliki kode menu unik 2–12 karakter (huruf, angka, tanda hubung), nama (maksimal 80 karakter), kategori yang valid, harga bilangan bulat rupiah lebih dari 0, deskripsi opsional (maksimal 300 karakter), dan ketersediaan. Makanan memiliki porsi (maksimal 50 karakter) dan alergen (maksimal 100 karakter); Minuman memiliki ukuran KECIL/SEDANG/BESAR dan suhu saji PANAS/DINGIN. Kode menu yang sudah dipakai ditolak dengan `MENU_CODE_TAKEN`. Menghapus menu juga menghapus komposisi resepnya. | Manajemen Menu (Inti) | Must |
| FR-MENU-02 | Pemilik atau kasir dapat mengubah ketersediaan item menu. Kasir hanya boleh mengirim `PATCH` berisi `tersedia` (boolean); upaya mengubah field lain ditolak 403. Item menu yang tidak tersedia tidak dapat ditambahkan ke pesanan baru (`MENU_UNAVAILABLE`), tetapi tetap tampil di daftar menu dan pesanan lama. | Manajemen Menu (Inti) | Must |
| FR-MENU-03 | Pemilik dapat membuat, mengubah, melihat, dan menghapus kategori menu. Nama kategori unik tanpa membedakan huruf besar-kecil (`CATEGORY_NAME_TAKEN`) dan maksimal 60 karakter. Kategori yang masih dipakai item menu tidak dapat dihapus (`CATEGORY_IN_USE`, HTTP 409). Daftar kategori menyertakan jumlah menu per kategori. | Manajemen Menu (Inti) | Must |

### 5.2 Pengguna dan akses

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-USR-01 | Staf dapat login dengan nama pengguna dan kata sandi melalui `POST /api/auth/login`, melihat identitas sesi aktif (`GET /api/auth/me`), dan logout (`POST /api/auth/logout`). Kata sandi disimpan sebagai hash scrypt dengan salt unik; sesi memakai token acak 256-bit dalam cookie HttpOnly SameSite=Lax selama 12 jam. Akun nonaktif dan kredensial salah ditolak 401. | Pengguna & Peran (Inti) | Must |
| FR-USR-02 | Pemilik dapat melihat, membuat, mengubah, dan menonaktifkan akun staf dengan peran PEMILIK, KASIR, PRAMUSAJI, BARISTA, atau STAF_DAPUR. Username unik; field khusus peran (target penjualan harian, area layanan, spesialisasi, keahlian masak) disimpan sesuai peran. Pemilik tidak dapat menonaktifkan atau menurunkan perannya sendiri. | Pengguna & Peran (Inti) | Must |
| FR-USR-03 | Setiap endpoint dan tindakan memeriksa sesi dan peran di server. Permintaan tanpa sesi yang valid dijawab 401 `UNAUTHORIZED`; peran yang tidak berwenang dijawab 403 `FORBIDDEN`. Matriks peran per endpoint tercantum pada bagian 7.2. | Pengguna & Peran (Inti) | Must |

### 5.3 Pemesanan

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-ORD-01 | Pramusaji, kasir, atau pemilik dapat membuat pesanan dengan tipe layanan MAKAN_DI_TEMPAT atau BAWA_PULANG, minimal satu item menu beserta jumlah 1–999 dan catatan khusus opsional (maksimal 200 karakter), catatan pesanan opsional (maksimal 300 karakter), pelanggan terdaftar opsional bila fiturnya aktif, dan kode promo opsional bila fiturnya aktif. Server menghitung subtotal, diskon, dan total harga; harga satuan disalin dari menu saat itu. Menu yang tidak tersedia, tidak ditemukan, atau jumlah tidak valid ditolak 400. | Pemesanan (Inti) | Must |
| FR-ORD-02 | Setiap pesanan baru mendapat nomor `PSN-YYYYMMDD-NNN` berdasarkan tanggal WIB saat pesanan dibuat. Nomor urut mulai dari 001 setiap hari dan tidak pernah dipakai ulang meskipun pesanan dibatalkan. Status awal pesanan adalah DITERIMA dan tercatat di riwayat status. | Pemesanan (Inti) | Must |
| FR-ORD-03 | Pesanan MAKAN_DI_TEMPAT wajib memilih meja yang valid (`TABLE_REQUIRED`). Meja harus berstatus KOSONG; jika TERISI, permintaan ditolak HTTP 409 `TABLE_OCCUPIED`. Setelah pesanan dibuat, meja berubah menjadi TERISI. Pesanan BAWA_PULANG tidak memakai meja. | Pemesanan (Inti) | Must |
| FR-ORD-04 | Pramusaji, kasir, atau pemilik dapat membatalkan pesanan berstatus DITERIMA atau DISIAPKAN dengan alasan wajib (maksimal 200 karakter; `CANCEL_REASON_REQUIRED` bila kosong). Pesanan berstatus lain ditolak 409. Pembatalan mengosongkan meja bila tidak ada lagi pesanan makan di tempat aktif lain dan tercatat di riwayat. Pesanan DIBATALKAN tidak dihitung dalam laporan pendapatan. | Pemesanan (Inti) | Must |
| FR-ORD-05 | Semua staf yang login dapat melihat daftar pesanan terbaru lebih dulu dengan filter status, tanggal (`YYYY-MM-DD`), dan tipe layanan, serta detail satu pesanan. Daftar dan detail memuat nama pelanggan, nomor meja, nama pramusaji, rincian item, status penyiapan item, riwayat status, dan informasi pembayaran (nomor struk, metode, total bayar) bila sudah ada. | Pemesanan (Inti) | Must |

### 5.4 Meja

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-TBL-01 | Pemilik dapat membuat, mengubah, melihat, dan menghapus meja dengan nomor meja unik dan kapasitas kursi bilangan bulat positif. Meja yang masih memiliki pesanan aktif tidak dapat dihapus (`TABLE_IN_USE`, HTTP 409). | Manajemen Meja (Inti) | Must |
| FR-TBL-02 | Semua staf yang login dapat melihat daftar meja beserta statusnya. Meja berstatus TERISI selama memiliki pesanan makan di tempat berstatus DITERIMA, DISIAPKAN, SIAP, atau DISAJIKAN, dan otomatis menjadi KOSONG setelah pesanan selesai atau dibatalkan dan tidak ada pesanan aktif lain di meja itu. | Manajemen Meja (Inti) | Must |

### 5.5 Penyiapan pesanan

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-PRP-01 | Barista, staf dapur, kasir, atau pemilik dapat memproses item pesanan dengan transisi MENUNGGU ke DISIAPKAN lalu DISIAPKAN ke SIAP. Barista hanya boleh memproses item berjenis MINUMAN dan staf dapur hanya MAKANAN (selain itu 403); kasir dan pemilik dapat memproses keduanya; pramusaji tidak dapat memproses item (403). Transisi yang melompati tahap ditolak 409 `INVALID_ITEM_TRANSITION`. | Penyiapan Pesanan (Inti) | Must |
| FR-PRP-02 | Papan penyiapan menampilkan pesanan aktif berstatus DITERIMA, DISIAPKAN, dan SIAP dengan urutan pesanan terlama lebih dulu, lengkap dengan nomor pesanan, tipe layanan, meja atau pelanggan, catatan, dan item beserta statusnya. Halaman memperbarui data secara otomatis paling lambat setiap 3 detik tanpa memuat ulang halaman. | Penyiapan Pesanan (Inti) | Must |
| FR-PRP-03 | Status pesanan mengikuti status item secara otomatis: pesanan DITERIMA berubah menjadi DISIAPKAN saat item pertama mulai disiapkan, dan pesanan berubah menjadi SIAP saat semua item berstatus SIAP. Setiap perubahan status tercatat di riwayat pesanan. | Penyiapan Pesanan (Inti) | Must |
| FR-PRP-04 | Pramusaji, kasir, atau pemilik dapat menandai pesanan berstatus SIAP menjadi DISAJIKAN. Pesanan berstatus lain ditolak 409 `INVALID_TRANSITION`. | Penyiapan Pesanan (Inti) | Must |
| FR-PRP-05 | Hanya kasir atau pemilik yang dapat menandai pesanan berstatus DISAJIKAN menjadi SELESAI. Pramusaji atau barista ditolak 403. Penyelesaian mensyaratkan pesanan sudah memiliki pembayaran; jika belum, ditolak 409 `ORDER_NOT_PAID`. Meja terkait disinkronkan kembali ke KOSONG bila tidak ada pesanan aktif lain. | Penyiapan Pesanan (Inti) | Must |

### 5.6 Pembayaran tunai dan struk

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-PAY-01 | Kasir atau pemilik dapat mencatat satu pembayaran untuk pesanan yang belum dibatalkan dan belum memiliki pembayaran. Jenis pembayaran harus TUNAI atau NONTUNAI (`INVALID_PAYMENT_TYPE`). Pembayaran kedua ditolak 409 `ORDER_ALREADY_PAID`; pesanan batal ditolak 409 `ORDER_CANCELLED`. Setiap pembayaran mendapat nomor struk `STR-YYYYMMDD-NNN` berurutan per hari WIB. Pembayaran dapat dicatat sebelum pesanan selesai, tetapi pesanan tetap hanya dapat diselesaikan setelah DISAJIKAN dan lunas. | Pembayaran Tunai (Inti) | Must |
| FR-PAY-02 | Pembayaran TUNAI mewajibkan `uangDiterima` berupa bilangan bulat rupiah tidak negatif (`INVALID_CASH`) dan paling sedikit sebesar total bayar (`INSUFFICIENT_CASH` dengan nominal total). Kembalian dihitung `uangDiterima − totalBayar`. Sistem menyediakan struk digital melalui `POST /api/orders/:id/payments` (respons 201 berisi `payment`, `struk`, dan `order`), `GET /api/orders/:id/struk`, dan `GET /api/orders/:id/payments`; sebelum ada pembayaran, endpoint struk menjawab 404 `PAYMENT_NOT_FOUND`. Struk memuat nama kedai, produk, nomor struk dan pesanan, waktu, nama kasir, tipe layanan, meja atau pelanggan, daftar item, subtotal, diskon, kode promo, potongan poin, total harga, total bayar, jenis pembayaran, uang diterima, kembalian atau penyedia dan nomor referensi, serta poin diperoleh. | Pembayaran Tunai (Inti) | Must |

### 5.7 Pembayaran nontunai

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-PAY-03 | Jika fitur Pembayaran Nontunai aktif, kasir atau pemilik dapat mencatat pembayaran berjenis NONTUNAI dengan `penyediaLayanan` wajib 2–50 karakter (`INVALID_PROVIDER`) dan `noReferensi` wajib 2–64 karakter (`INVALID_REFERENCE`). Uang diterima dan kembalian tidak dipakai (bernilai null). Pada produk tanpa fitur ini, pembayaran NONTUNAI ditolak 404 `FEATURE_NOT_ACTIVE`. | Pembayaran Nontunai | Must |

### 5.8 Promosi diskon

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-PRO-01 | Pemilik dapat membuat, mengubah, melihat, dan menghapus promosi dengan kode promo unik 3–20 karakter huruf besar/angka/tanda hubung (disimpan dalam huruf besar; duplikat ditolak 409 `PROMO_CODE_TAKEN`), nama promo, jenis diskon PERSENTASE atau NOMINAL, nilai diskon bilangan bulat lebih dari 0 (persentase maksimal 100), periode `tanggalMulai` sampai `tanggalAkhir` dengan awal tidak setelah akhir, dan status aktif. Jenis diskon hanya boleh dibuat atau diubah bila fitur jenisnya aktif (`diskonPersentase` atau `diskonNominal`); jika tidak, ditolak 404 `FEATURE_NOT_ACTIVE`. Daftar promosi memuat penanda `sedangBerlaku` dan `jenisTersedia`. Semua staf dapat melihat daftar; hanya pemilik yang menulis. | Promosi Diskon | Must |
| FR-PRO-02 | Pramusaji, kasir, atau pemilik dapat menerapkan paling banyak satu `kodePromo` saat membuat pesanan. Promo hanya untuk pesanan pelanggan terdaftar (`PROMO_REQUIRES_CUSTOMER`), harus ada (`PROMO_NOT_FOUND`), aktif (`PROMO_INACTIVE`), sudah mulai (`PROMO_NOT_STARTED`), belum kedaluwarsa (`PROMO_EXPIRED`), dan jenisnya aktif (`PROMO_TYPE_NOT_ACTIVE`). Diskon PERSENTASE dihitung `floor(subtotal × nilaiDiskon / 100)`; diskon NOMINAL dihitung `min(nilaiDiskon, subtotal)`. Pada produk tanpa fitur promosi, kode promo yang dikirim ditolak 400 `PROMO_NOT_AVAILABLE`. Diskon dan kode promo tersimpan pada pesanan dan tampil di struk. | Promosi Diskon; Diskon Persentase (OR); Diskon Nominal (OR) | Must |

### 5.9 Pelanggan terdaftar dan loyalitas pelanggan

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-CUS-01 | Pemilik, kasir, dan pramusaji dapat melihat daftar pelanggan terurut nama, mencari berdasarkan nama atau nomor telepon (`?q=`), melihat detail pelanggan beserta riwayat mutasi poin, menambah pelanggan, dan mengubah data pelanggan. Nama wajib diisi (maksimal 80 karakter; `INVALID_CUSTOMER_NAME`) dan nomor telepon unik 8–20 karakter angka, spasi, tanda hubung, atau plus (`INVALID_PHONE`; duplikat 409 `PHONE_TAKEN`). Saldo poin pelanggan baru dimulai dari 0. | Pelanggan Terdaftar | Must |
| FR-CUS-02 | Saat membuat pesanan, pramusaji, kasir, atau pemilik dapat menautkan pesanan ke pelanggan terdaftar melalui `pelangganId` atau membiarkannya kosong untuk pelanggan umum. ID pelanggan yang tidak ditemukan ditolak 400 `CUSTOMER_NOT_FOUND`. Mengirim `pelangganId` pada produk tanpa fitur Pelanggan Terdaftar ditolak 404 `FEATURE_NOT_ACTIVE`. Data pelanggan pada pesanan dan struk menampilkan nama dan saldo poin terkini. | Pelanggan Terdaftar | Must |
| FR-LOY-01 | Jika fitur Loyalitas Pelanggan aktif, pembayaran pesanan milik pelanggan terdaftar menambah poin sebesar `floor(totalBayar / 10.000)`. Poin dicatat sebagai mutasi positif pada riwayat poin pelanggan dengan keterangan nomor pesanan. Pesanan tanpa pelanggan terdaftar atau pada produk tanpa fitur loyalitas tidak memperoleh poin. | Loyalitas Pelanggan | Must |
| FR-LOY-02 | Saat mencatat pembayaran berpelanggan terdaftar, kasir atau pemilik dapat menukarkan `poinDipakai` berupa bilangan bulat tidak negatif (`INVALID_POINTS`). Satu poin bernilai potongan Rp100, maksimal 50% dari total harga pesanan (`floor(totalHarga × 0,5 / 100)` poin; pelanggaran ditolak 400 `POINTS_EXCEED_LIMIT` dengan menyebut batas poin) dan tidak melebihi saldo pelanggan (`INSUFFICIENT_POINTS`). Total bayar menjadi `totalHarga − potonganPoin` dan poin yang diperoleh dihitung dari total bayar tersebut. Penukaran tanpa pelanggan terdaftar atau tanpa fitur loyalitas ditolak 400 `LOYALTY_NOT_APPLICABLE`. Mutasi negatif dan positif dicatat terpisah pada riwayat poin. | Loyalitas Pelanggan | Must |

### 5.10 Persediaan bahan baku

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-INV-01 | Pemilik dapat membuat, mengubah, melihat, dan menghapus bahan baku dengan kode bahan unik 2–12 karakter (`INGREDIENT_CODE_TAKEN` untuk duplikat), nama bahan (maksimal 80 karakter), satuan (maksimal 20 karakter), stok bilangan bulat tidak negatif, dan stok minimum bilangan bulat tidak negatif. Setiap bahan menyertakan penanda `menipis` bernilai true bila `stok ≤ stokMinimum`. Bahan yang masih dipakai resep atau memiliki riwayat pembelian tidak dapat dihapus (409 `INGREDIENT_IN_USE`). | Pelacakan Stok | Must |
| FR-INV-02 | Perubahan stok bahan baku hanya terjadi melalui tiga jalur: pembelian menambah stok (FR-PUR-02), pemakaian resep mengurangi stok (FR-RCP-02), dan koreksi stok oleh pemilik melalui `PATCH /api/ingredients/:id` yang bernilai bilangan bulat tidak negatif. Semua staf yang login dapat melihat daftar bahan beserta status menipis; hanya pemilik yang mengubah master bahan. | Pelacakan Stok | Must |

### 5.11 Resep dan pemakaian bahan

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-RCP-01 | Semua staf yang login dapat melihat resep suatu item menu melalui `GET /api/menu-items/:id/recipe`; hanya pemilik yang dapat mengganti seluruh resep melalui `PUT /api/menu-items/:id/recipe` dengan body `{ "items": [{ "bahanId": 1, "takaran": 18 }] }`. Takaran harus bilangan positif; bahan harus ada dan tidak boleh duplikat dalam satu resep. Galat: `INVALID_RECIPE`, `INGREDIENT_NOT_FOUND`, `DUPLICATE_INGREDIENT`, `INVALID_QUANTITY`. Array kosong menghapus seluruh resep. Resep yang gagal divalidasi tidak mengubah resep lama. | Resep & Pemakaian Bahan | Must |
| FR-RCP-02 | Saat item pesanan pertama kali berpindah dari MENUNGGU ke DISIAPKAN, sistem memeriksa kecukupan stok semua bahan pada resep menu tersebut lalu mengurangi stok sebesar `takaran × jumlah` item. Jika salah satu bahan tidak mencukupi, permintaan ditolak 409 `INSUFFICIENT_STOCK` dengan menyebut nama bahan, stok tidak berubah, dan status item tetap MENUNGGU. Pemotongan hanya terjadi sekali per item (ditandai `stokDipotong`); transisi berikutnya tidak mengurangi stok lagi. Menu tanpa resep tidak mengurangi stok. | Resep & Pemakaian Bahan | Must |

### 5.12 Pembelian bahan

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-PUR-01 | Pemilik dapat membuat, mengubah, melihat, dan menghapus pemasok dengan nama unik tanpa membedakan huruf besar-kecil (`SUPPLIER_NAME_TAKEN`) dan nomor telepon opsional yang valid bila diisi (`INVALID_PHONE`). Pemasok yang memiliki riwayat pembelian tidak dapat dihapus (409 `SUPPLIER_IN_USE`). Semua staf yang login dapat melihat daftar pemasok. | Pembelian Bahan | Must |
| FR-PUR-02 | Pemilik dapat mencatat pembelian bahan dengan pemasok yang valid (`SUPPLIER_REQUIRED`), tanggal beli opsional berformat `YYYY-MM-DD` (default hari ini WIB; `INVALID_DATE`), dan minimal satu item berisi bahan, jumlah bilangan bulat lebih dari 0 (`INVALID_QUANTITY`), serta harga beli bilangan bulat tidak negatif (`INVALID_PRICE`). Sistem menghitung subtotal item dan `totalBiaya`, menambah stok bahan sesuai jumlah, serta memberi nomor `PB-YYYYMMDD-NNN` berurutan per tanggal beli. Semua staf dapat melihat daftar pembelian terbaru lebih dulu; hanya pemilik yang mencatat pembelian. | Pembelian Bahan | Must |

### 5.13 Shift kerja

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-SHF-01 | Pemilik dapat membuat, mengubah, melihat, dan menghapus shift kerja dengan nama shift (wajib, maksimal 60 karakter), tanggal `YYYY-MM-DD`, jam mulai dan selesai berformat `HH:MM` dengan jam mulai sebelum jam selesai, serta daftar karyawan aktif (minimal satu). Karyawan ganda diabaikan; karyawan nonaktif atau tidak dikenal ditolak (`EMPLOYEE_NOT_FOUND`). Galat validasi: `INVALID_SHIFT_NAME`, `INVALID_DATE`, `INVALID_TIME`, `INVALID_TIME_RANGE`, `INVALID_EMPLOYEES`. Semua staf dapat melihat jadwal shift dan memfilternya dengan `?tanggal=YYYY-MM-DD`; respons menyertakan data karyawan (id, nama, peran). Hanya pemilik yang menulis. | Shift Kerja | Must |

### 5.14 Pelaporan penjualan

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-REP-01 | Jika Laporan Ringkas aktif, pemilik melihat laporan penjualan satu hari melalui `GET /api/reports/sales?tanggal=YYYY-MM-DD` (default hari ini WIB; format salah ditolak `INVALID_DATE`). Respons bermode `ringkas` dan memuat `ringkasan` (jumlahPesanan, jumlahPesananBatal, jumlahPesananSelesai, jumlahPesananLunas, totalSubtotal, totalDiskon, totalPotonganPoin, pendapatan), `rincianTunai`, `rincianNontunai`, dan `daftarPesanan`. Metrik dihitung menurut `waktuPesan`; pendapatan adalah jumlah total bayar pesanan tidak batal yang sudah dibayar. Hanya pemilik yang dapat mengakses laporan. | Laporan Ringkas (XOR) | Must |
| FR-REP-02 | Jika Laporan Analitik aktif, pemilik melihat laporan rentang tanggal melalui `GET /api/reports/sales?from=YYYY-MM-DD&to=YYYY-MM-DD` (default 7 hari terakhir sampai hari ini; rentang terbalik ditolak `INVALID_RANGE`; lebih dari 366 hari ditolak `RANGE_TOO_LONG`). Respons bermode `analitik` dan memuat `ringkasan`, `byPaymentMethod`, `byServiceType`, `topMenus` (maksimal 5 menu, urut jumlah terjual lalu pendapatan), `daily` (satu entri untuk setiap tanggal dalam rentang, urut menaik), dan `daftarPesanan`. Pesanan batal tidak dihitung dalam agregat. | Laporan Analitik (XOR) | Must |
| FR-REP-03 | Jika Laporan Analitik aktif, pemilik dapat mengunduh `GET /api/reports/sales.csv?from=YYYY-MM-DD&to=YYYY-MM-DD` (parameter dan validasi sama dengan FR-REP-02; default 7 hari terakhir). Respons bertipe `text/csv; charset=utf-8` dengan header `Content-Disposition: attachment; filename="laporan-penjualan-<from>-<to>.csv"`, satu baris judul `no_pesanan,waktu_pesan,tipe_layanan,status,pelanggan,meja,subtotal,diskon,total_harga,kode_promo,metode_bayar,total_bayar`, dan satu baris per pesanan dalam rentang. Sel yang memuat koma, kutip, atau baris baru dikutip sesuai kaidah CSV. Pada produk tanpa Laporan Analitik, endpoint menjawab 404 `FEATURE_NOT_ACTIVE`. | Laporan Analitik (XOR) | Must |

### 5.15 Konfigurasi produk

| ID | Kebutuhan | Fitur | Prioritas |
| --- | --- | --- | --- |
| FR-CFG-01 | Saat server dinyalakan, sistem membaca konfigurasi produk (precedence: `PRODUCT_CONFIG`, lalu `PRODUCT`, lalu default `kopilite`), memvalidasinya terhadap `config/feature-model.json`, dan memeriksa seluruh batasan. Jika tidak valid, server tidak berjalan, mencetak setiap kode pelanggaran beserta pesan batasannya, dan keluar dengan kode 1. Perintah `npm run check:config` memvalidasi semua berkas produk tanpa menjalankan server. | Inti (platform) | Must |
| FR-CFG-02 | Fitur yang tidak dipilih tidak tampil di navigasi dan halaman antarmuka (frontend menyembunyikan rute berdasarkan `GET /api/config`), modul opsionalnya tidak di-import, dan endpoint milik fitur tersebut menjawab HTTP 404 `FEATURE_NOT_ACTIVE`. Upaya memakai field opsional pada endpoint inti (misalnya `pelangganId`, `kodePromo`, atau pembayaran NONTUNAI) juga ditolak 404 atau 400 sesuai kontrak di bagian 5 dan 7.2. | Inti (platform) | Must |
| FR-CFG-03 | `GET /api/config` dapat diakses tanpa login dan mengembalikan identitas produk (`product`, `name`, `tagline`, `description`), tema (`theme`), daftar kunci fitur aktif (`features`), serta katalog seluruh fitur non-akar (`featureCatalog`) berisi kunci, nama, deskripsi, kelompok, status aktif, dan ID kebutuhan. Frontend memakai data ini untuk navigasi, gating rute, dan tema warna. Server juga menyediakan `GET /healthz` untuk pemeriksaan kesehatan deployment. | Inti (platform) | Must |

### 5.16 Kriteria penerimaan untuk kebutuhan utama

Skenario berikut ditulis dengan Gherkin berbahasa Indonesia (`# language: id`) sebagai acuan penerimaan. Implementasi pengujian otomatis memakai `node:test` dan `node:assert` pada berkas `test/*.test.mjs`; nama setiap uji memuat ID kebutuhan fungsional yang diverifikasinya.

```gherkin
# language: id
Fitur: Ketersediaan menu (FR-MENU-02)
  Skenario: Kasir menandai menu habis dan pesanan ditolak
    Dengan menu "KP-01" yang tersedia
    Ketika kasir menandai menu itu tidak tersedia
    Dan pramusaji mencoba memesan menu itu
    Maka sistem menolak dengan pesan menu tidak tersedia
```

```gherkin
# language: id
Fitur: Meja terisi (FR-ORD-03)
  Skenario: Pesanan makan di tempat pada meja yang sudah terisi
    Dengan meja 03 berstatus TERISI
    Ketika pramusaji membuat pesanan makan di tempat untuk meja 03
    Maka sistem menolak dengan kode TABLE_OCCUPIED
```

```gherkin
# language: id
Fitur: Pembatalan pesanan (FR-ORD-04)
  Skenario: Pesanan dibatalkan dan meja kembali kosong
    Dengan pesanan makan di tempat berstatus DITERIMA pada meja 04
    Ketika pramusaji membatalkan pesanan dengan alasan "Pelanggan membatalkan"
    Maka status pesanan menjadi DIBATALKAN
    Dan meja 04 tampil KOSONG
    Dan pesanan itu tidak dihitung pendapatannya pada laporan
```

```gherkin
# language: id
Fitur: Penyelesaian pesanan (FR-PRP-05)
  Skenario: Pesanan belum dibayar tidak dapat diselesaikan
    Dengan pesanan berstatus DISAJIKAN tanpa pembayaran
    Ketika kasir menandai pesanan SELESAI
    Maka sistem menolak dengan kode ORDER_NOT_PAID
  Skenario: Pramusaji tidak dapat menyelesaikan pesanan
    Dengan pesanan berstatus DISAJIKAN yang sudah dibayar
    Ketika pramusaji menandai pesanan SELESAI
    Maka sistem menolak dengan status 403
```

```gherkin
# language: id
Fitur: Kembalian pembayaran tunai (FR-PAY-02)
  Skenario: Pelanggan membayar dengan uang lebih besar
    Dengan pesanan bertotal Rp37.000
    Ketika kasir mencatat pembayaran TUNAI dengan uang diterima Rp50.000
    Maka sistem mencatat kembalian Rp13.000
    Dan struk bernomor STR-YYYYMMDD-NNN dapat diunduh
```

```gherkin
# language: id
Fitur: Pembayaran nontunai (FR-PAY-03)
  Skenario: Nomor referensi nontunai kosong
    Dengan produk KopiPro yang mengaktifkan Pembayaran Nontunai
    Dan pesanan bertotal Rp30.000
    Ketika kasir mencatat pembayaran NONTUNAI dengan penyedia "QRIS" tanpa nomor referensi
    Maka sistem menolak dengan kode INVALID_REFERENCE
```

```gherkin
# language: id
Fitur: Promosi diskon (FR-PRO-02)
  Skenario: Promo diterapkan untuk pelanggan terdaftar
    Dengan produk KopiPro dan pelanggan Rina Wijaya
    Dan pesanan berisi 2 Kopi Susu Gula Aren dan 1 Croissant Butter (subtotal Rp72.000)
    Ketika pramusaji menerapkan kode promo HEMAT10
    Maka diskon pesanan Rp7.200
    Dan total harga pesanan Rp64.800
  Skenario: Promo ditolak tanpa pelanggan terdaftar
    Dengan pesanan tanpa pelanggan terdaftar
    Ketika pramusaji menerapkan kode promo HEMAT10
    Maka sistem menolak dengan kode PROMO_REQUIRES_CUSTOMER
```

```gherkin
# language: id
Fitur: Penukaran poin loyalitas (FR-LOY-02)
  Skenario: Penukaran poin melebihi setengah total harga
    Dengan pelanggan Rina Wijaya bersaldo 30 poin
    Dan pesanan bertotal Rp18.000 (batas 90 poin)
    Ketika kasir mencatat pembayaran dengan poinDipakai 91
    Maka sistem menolak dengan kode POINTS_EXCEED_LIMIT
```

```gherkin
# language: id
Fitur: Pemakaian bahan dari resep (FR-RCP-02)
  Skenario: Stok bahan tidak mencukupi
    Dengan resep Cappuccino membutuhkan 50 gram Teh Hijau per porsi
    Dan stok Teh Hijau 90 gram
    Dan pesanan 2 Cappuccino
    Ketika barista menandai item mulai disiapkan
    Maka sistem menolak dengan kode INSUFFICIENT_STOCK
    Dan stok bahan tidak berubah
    Dan status item tetap MENUNGGU
```

```gherkin
# language: id
Fitur: Validasi konfigurasi produk (FR-CFG-01)
  Skenario: Loyalitas pelanggan tanpa pelanggan terdaftar
    Dengan konfigurasi yang memilih loyalitasPelanggan dan pelacakanStok
    Dan tidak memilih pelangganTerdaftar
    Ketika sistem dinyalakan
    Maka sistem berhenti dengan kode keluar 1
    Dan pesan menyebut "Batasan C2 dilanggar: Loyalitas Pelanggan membutuhkan Pelanggan Terdaftar"
```

```gherkin
# language: id
Fitur: Fitur tidak aktif (FR-CFG-02)
  Skenario: Endpoint shift kerja pada produk KopiPro
    Dengan produk KopiPro yang tidak memilih Shift Kerja
    Ketika staf mengakses GET /api/shifts
    Maka sistem menjawab HTTP 404 dengan kode FEATURE_NOT_ACTIVE
    Dan menu Shift Kerja tidak tampil di antarmuka
```

## 6. Kebutuhan non-fungsional

Kebutuhan non-fungsional berlaku untuk semua produk dalam lini. Setiap kebutuhan memiliki target terukur agar dapat diverifikasi.

| ID | Kategori | Kebutuhan | Cara verifikasi |
| --- | --- | --- | --- |
| NFR-01 | Kinerja | Respons endpoint API di bawah 1 detik pada persentil ke-95 untuk data demo dan beban 300 pesanan per hari di lingkungan lokal. | Uji beban sederhana dengan data contoh dan pengukuran waktu respons. |
| NFR-02 | Kegunaan | Semua layar berfungsi pada lebar 360 px sampai 1280 px tanpa gulir horizontal; teks antarmuka berbahasa Indonesia dan satuan rupiah ditampilkan sebagai `Rp` dengan pemisah ribuan. | Pemeriksaan responsif peramban pada 360 px, 768 px, dan 1280 px; tinjauan teks. |
| NFR-03 | Keamanan | Kata sandi disimpan sebagai hash scrypt dengan salt unik; sesi memakai token acak 256-bit, cookie HttpOnly SameSite=Lax, dan berakhir setelah 12 jam (Secure saat HTTPS). Otorisasi RBAC diperiksa di server; respons API memakai `Cache-Control: no-store` dan header keamanan dasar. | Tinjauan kode `src/lib/auth.mjs`, `src/lib/http.mjs`, `src/core/guards.mjs`; uji API 401/403. |
| NFR-04 | Integritas data | Uang disimpan dan dihitung sebagai bilangan bulat rupiah; total, diskon, poin, dan kembalian selalu dihitung di server dari data tersimpan; stok tidak pernah negatif; permintaan yang gagal tidak mengubah data; penulisan berkas data bersifat atomik. | Uji API untuk perhitungan, validasi, dan kegagalan; tinjauan `src/lib/store.mjs`. |
| NFR-05 | Kemudahan pemeliharaan | Fitur opsional berada di modul tersendiri (`src/modules/*.mjs`) dan hanya di-import serta didaftarkan bila minimal satu fiturnya aktif; kode inti mengakses layanan modul lewat `ctx.services`, bukan `if` fitur yang tersebar di rute inti. | Tinjauan kode `src/app.mjs`, `src/modules/`, `src/core/orders.routes.mjs`, `src/core/payments.routes.mjs`. |
| NFR-06 | Kemudahan pengujian | Setiap kebutuhan fungsional berprioritas Must memiliki minimal satu uji otomatis yang lulus; nama uji memuat ID FR. Seluruh uji dijalankan dengan satu perintah `npm test` tanpa dependensi eksternal. | Jalankan `npm test` (88 uji pada 21 suite) dan periksa laporan. |
| NFR-07 | Deployment | Aplikasi berjalan sebagai container Docker tanpa langkah `npm install`; produk dipilih lewat variabel lingkungan `PRODUCT_CONFIG` atau `PRODUCT`; tersedia `GET /healthz` untuk pemeriksaan kesehatan; dua konfigurasi produk dapat di-deploy dari satu basis kode melalui Render Blueprint. | Uji lokal dengan Node.js dan build container; uji deploy ke Render sesuai `docs/deployment.md`. |
| NFR-08 | Portabilitas | Tidak ada dependensi npm runtime; aplikasi berjalan pada Node.js 20 atau lebih baru di Windows, Linux, dan macOS; antarmuka hanya memakai HTML, CSS, dan JavaScript standar tanpa tahap build. | Jalankan `node src/server.mjs` dan `npm test` di lingkungan target; tinjauan `package.json`. |
| NFR-09 | Keterlacakan | Setiap fitur dan kebutuhan fungsional dapat dilacak ke kelas domain, endpoint, berkas implementasi, uji otomatis, dan pesan commit yang memuat ID FR. | Tinjauan matriks keterlacakan (bagian 8) dan riwayat `git log`. |
| NFR-10 | Pembaruan otomatis | Papan penyiapan pesanan memperbarui data paling lambat 3 detik setelah perubahan tanpa memuat ulang halaman. | Pemeriksaan kode `public/js/pages/prep.js` (`POLL_MS = 3000`) dan uji dua peramban. |

## 7. Antarmuka eksternal

KedaiKopi memiliki 14 layar SPA dan REST API berformat JSON di bawah `/api`. Setiap layar dan endpoint dimiliki sebuah fitur atau kebutuhan platform, sehingga layar dan endpoint fitur yang tidak dipilih hilang dari produk.

### 7.1 Layar

| Layar | Pengguna | Fitur | Isi utama |
| --- | --- | --- | --- |
| Login | Semua staf | Inti (Pengguna & Peran) | Nama pengguna, kata sandi, identitas produk aktif, daftar akun demo, ringkasan fitur aktif. |
| Dasbor | Semua staf | Inti | Ringkasan pesanan aktif, meja terisi atau kosong, peringatan stok menipis (bila aktif), dan ringkasan penjualan hari ini untuk pemilik; menu dan tombol pintas sesuai peran serta fitur. |
| Menu | Pemilik (penuh), Kasir (ketersediaan) | Manajemen Menu | Daftar item per kategori, pencarian dan filter jenis, form tambah/ubah item, tombol ketersediaan, pengelolaan kategori. |
| Meja | Pramusaji, Kasir, Pemilik | Manajemen Meja | Grid meja berwarna sesuai status KOSONG/TERISI beserta kapasitas; tambah, ubah, hapus meja untuk pemilik. |
| Pesan Baru | Pramusaji, Kasir, Pemilik | Pemesanan | Pilihan tipe layanan, meja (makan di tempat), pelanggan terdaftar dan kode promo (bila aktif), grid menu tersedia, keranjang dengan jumlah dan catatan khusus, ringkasan subtotal, diskon, total. |
| Papan Penyiapan | Barista, Staf Dapur, Kasir, Pemilik (Pramusaji dapat menyajikan) | Penyiapan Pesanan | Kartu pesanan aktif dari yang terlama, item dikelompokkan, tombol mulai/siap sesuai izin, tombol sajikan, indikator pembaruan otomatis 3 detik. |
| Daftar Pesanan | Pramusaji, Kasir, Pemilik | Pemesanan | Filter status, tanggal, dan tipe layanan; daftar pesanan; aksi bayar, lihat struk, sajikan, selesaikan, batalkan dengan alasan. |
| Pelanggan | Pramusaji, Kasir, Pemilik | Pelanggan Terdaftar | Pencarian pelanggan, daftar dengan saldo poin, form tambah/ubah, detail riwayat poin. |
| Promosi | Kasir, Pemilik | Promosi Diskon | Daftar promo dengan status berlaku, periode, jenis diskon, nilai; form CRUD untuk pemilik; tombol nonaktifkan. |
| Persediaan | Pemilik | Pelacakan Stok; Resep & Pemakaian Bahan | Daftar bahan dengan penanda menipis, form CRUD bahan dan koreksi stok, editor resep per item menu (bila Resep aktif). |
| Pembelian & Pemasok | Pemilik | Pembelian Bahan | Daftar pembelian terbaru, form pembelian multi-bahan, pengelolaan pemasok. |
| Shift Kerja | Semua staf (lihat), Pemilik (kelola) | Shift Kerja | Jadwal shift per tanggal, daftar karyawan bertugas, form CRUD shift untuk pemilik. |
| Pengguna & Peran | Pemilik | Pengguna & Peran | Daftar akun staf, form tambah/ubah, peran, field khusus peran, tombol aktif/nonaktif. |
| Laporan | Pemilik | Laporan Ringkas atau Laporan Analitik | Pemilih tanggal (ringkas) atau rentang tanggal (analitik), kartu ringkasan, rincian metode bayar, tipe layanan, menu terlaris, tren harian, tombol ekspor CSV (analitik). |

Navigasi menyembunyikan layar yang fiturnya tidak aktif atau perannya tidak berwenang; membuka hash route terlarang dialihkan ke layar yang diizinkan. Tema warna mengikuti `theme` pada konfigurasi produk (KopiLite cokelat, KopiPro hijau, KopiMax ungu).

### 7.2 REST API

Semua endpoint kecuali `GET /api/config`, `POST /api/auth/login`, dan `GET /healthz` membutuhkan sesi staf yang sudah login (cookie `sid`). Request dan response memakai JSON; uang ditulis sebagai bilangan bulat rupiah. Endpoint milik fitur yang tidak aktif menjawab HTTP 404 dengan kode `FEATURE_NOT_ACTIVE`.

**Autentikasi, konfigurasi, dan pengguna**

| Metode dan path | Kegunaan | Peran | Fitur |
| --- | --- | --- | --- |
| `GET /healthz` | Pemeriksaan kesehatan layanan | Publik | Platform (NFR-07) |
| `GET /api/config` | Identitas produk, tema, fitur aktif, katalog fitur | Publik | Inti (FR-CFG-03) |
| `POST /api/auth/login` | Login dan memulai sesi | Publik | Inti (FR-USR-01) |
| `POST /api/auth/logout` | Mengakhiri sesi | Staf | Inti (FR-USR-01) |
| `GET /api/auth/me` | Data pengguna sesi aktif | Staf | Inti (FR-USR-01) |
| `GET /api/users` | Daftar akun staf | Pemilik | Inti (FR-USR-02) |
| `POST /api/users` | Membuat akun staf | Pemilik | Inti (FR-USR-02) |
| `PATCH /api/users/:id` | Mengubah akun, peran, status aktif | Pemilik | Inti (FR-USR-02) |

**Menu, meja, dan pesanan**

| Metode dan path | Kegunaan | Peran | Fitur |
| --- | --- | --- | --- |
| `GET /api/categories` | Daftar kategori beserta jumlah menu | Semua staf | Inti (FR-MENU-03) |
| `POST /api/categories` | Membuat kategori | Pemilik | Inti (FR-MENU-03) |
| `PATCH /api/categories/:id` | Mengubah kategori | Pemilik | Inti (FR-MENU-03) |
| `DELETE /api/categories/:id` | Menghapus kategori yang tidak dipakai | Pemilik | Inti (FR-MENU-03) |
| `GET /api/menu-items` | Daftar menu dengan filter `jenis`, `kategoriId`, `tersedia` | Semua staf | Inti (FR-MENU-01) |
| `POST /api/menu-items` | Membuat item menu | Pemilik | Inti (FR-MENU-01) |
| `PATCH /api/menu-items/:id` | Mengubah item menu; kasir hanya `tersedia` | Pemilik, Kasir | Inti (FR-MENU-01, FR-MENU-02) |
| `DELETE /api/menu-items/:id` | Menghapus item menu beserta resepnya | Pemilik | Inti (FR-MENU-01) |
| `GET /api/tables` | Daftar meja dan status | Semua staf | Inti (FR-TBL-02) |
| `POST /api/tables` | Menambah meja | Pemilik | Inti (FR-TBL-01) |
| `PATCH /api/tables/:id` | Mengubah meja | Pemilik | Inti (FR-TBL-01) |
| `DELETE /api/tables/:id` | Menghapus meja tanpa pesanan aktif | Pemilik | Inti (FR-TBL-01) |
| `GET /api/orders` | Daftar pesanan; filter `status`, `tanggal`, `tipeLayanan` | Semua staf | Inti (FR-ORD-05) |
| `GET /api/orders/:id` | Detail pesanan termasuk pembayaran | Semua staf | Inti (FR-ORD-05) |
| `POST /api/orders` | Membuat pesanan | Pramusaji, Kasir, Pemilik | Inti (FR-ORD-01..04); Pelanggan Terdaftar, Promosi Diskon bila dipakai |
| `POST /api/orders/:id/items/:itemId/status` | Transisi item `DISIAPKAN` atau `SIAP` | Barista (minuman), Staf Dapur (makanan), Kasir, Pemilik | Inti (FR-PRP-01, FR-PRP-03); Resep & Pemakaian Bahan bila aktif |
| `POST /api/orders/:id/status` | Transisi pesanan `DISAJIKAN`, `SELESAI`, `DIBATALKAN` | Pramusaji, Kasir, Pemilik (`SELESAI` hanya Kasir/Pemilik) | Inti (FR-PRP-04, FR-PRP-05, FR-ORD-04) |
| `POST /api/orders/:id/payments` | Mencatat pembayaran dan mengembalikan struk | Kasir, Pemilik | Inti (FR-PAY-01, FR-PAY-02); Pembayaran Nontunai (FR-PAY-03), Loyalitas Pelanggan (FR-LOY-01, FR-LOY-02) bila aktif |
| `GET /api/orders/:id/payments` | Pembayaran dan struk pesanan | Semua staf | Inti (FR-PAY-02) |
| `GET /api/orders/:id/struk` | Struk digital | Semua staf | Inti (FR-PAY-02) |

**Laporan dan fitur opsional**

| Metode dan path | Kegunaan | Peran | Fitur |
| --- | --- | --- | --- |
| `GET /api/reports/sales` | Laporan harian ringkas (`?tanggal=`) atau laporan analitik rentang (`?from=&to=`) sesuai fitur aktif | Pemilik | Laporan Ringkas (FR-REP-01) atau Laporan Analitik (FR-REP-02) |
| `GET /api/reports/sales.csv` | Ekspor CSV pesanan dalam rentang | Pemilik | Laporan Analitik (FR-REP-03) |
| `GET /api/customers` | Daftar dan pencarian pelanggan (`?q=`) | Pemilik, Kasir, Pramusaji | Pelanggan Terdaftar (FR-CUS-01) |
| `GET /api/customers/:id` | Detail pelanggan dan riwayat poin | Pemilik, Kasir, Pramusaji | Pelanggan Terdaftar (FR-CUS-01) |
| `POST /api/customers` | Menambah pelanggan | Pemilik, Kasir, Pramusaji | Pelanggan Terdaftar (FR-CUS-01) |
| `PATCH /api/customers/:id` | Mengubah pelanggan | Pemilik, Kasir, Pramusaji | Pelanggan Terdaftar (FR-CUS-01) |
| `GET /api/promotions` | Daftar promosi dan status berlaku | Semua staf | Promosi Diskon (FR-PRO-01) |
| `POST /api/promotions` | Membuat promosi | Pemilik | Promosi Diskon (FR-PRO-01); Diskon Persentase atau Diskon Nominal sesuai jenis |
| `PATCH /api/promotions/:id` | Mengubah promosi | Pemilik | Promosi Diskon (FR-PRO-01) |
| `DELETE /api/promotions/:id` | Menghapus promosi | Pemilik | Promosi Diskon (FR-PRO-01) |
| `GET /api/ingredients` | Daftar bahan baku dan penanda menipis | Semua staf | Pelacakan Stok (FR-INV-01) |
| `POST /api/ingredients` | Menambah bahan baku | Pemilik | Pelacakan Stok (FR-INV-01) |
| `PATCH /api/ingredients/:id` | Mengubah bahan atau koreksi stok | Pemilik | Pelacakan Stok (FR-INV-01, FR-INV-02) |
| `DELETE /api/ingredients/:id` | Menghapus bahan yang tidak dipakai | Pemilik | Pelacakan Stok (FR-INV-01) |
| `GET /api/menu-items/:id/recipe` | Resep suatu item menu | Semua staf | Resep & Pemakaian Bahan (FR-RCP-01) |
| `PUT /api/menu-items/:id/recipe` | Mengganti seluruh resep item menu | Pemilik | Resep & Pemakaian Bahan (FR-RCP-01) |
| `GET /api/suppliers` | Daftar pemasok | Semua staf | Pembelian Bahan (FR-PUR-01) |
| `POST /api/suppliers` | Menambah pemasok | Pemilik | Pembelian Bahan (FR-PUR-01) |
| `PATCH /api/suppliers/:id` | Mengubah pemasok | Pemilik | Pembelian Bahan (FR-PUR-01) |
| `DELETE /api/suppliers/:id` | Menghapus pemasok tanpa pembelian | Pemilik | Pembelian Bahan (FR-PUR-01) |
| `GET /api/purchases` | Daftar pembelian terbaru lebih dulu | Semua staf | Pembelian Bahan (FR-PUR-02) |
| `POST /api/purchases` | Mencatat pembelian dan menambah stok | Pemilik | Pembelian Bahan (FR-PUR-02) |
| `GET /api/shifts` | Daftar shift; filter `?tanggal=` | Semua staf | Shift Kerja (FR-SHF-01) |
| `POST /api/shifts` | Membuat shift | Pemilik | Shift Kerja (FR-SHF-01) |
| `PATCH /api/shifts/:id` | Mengubah shift | Pemilik | Shift Kerja (FR-SHF-01) |
| `DELETE /api/shifts/:id` | Menghapus shift | Pemilik | Shift Kerja (FR-SHF-01) |

Contoh: membuat pesanan bawa pulang untuk pelanggan terdaftar dengan promo.

```http
POST /api/orders
Content-Type: application/json
Cookie: sid=<token sesi>

{
  "tipeLayanan": "BAWA_PULANG",
  "pelangganId": 3,
  "kodePromo": "HEMAT10",
  "catatan": "Diambil pukul 10.00",
  "items": [
    { "menuId": 3, "jumlah": 2, "catatanKhusus": "Gula dikurangi" },
    { "menuId": 10, "jumlah": 1 }
  ]
}
```

```json
201 Created
{
  "id": 5,
  "noPesanan": "PSN-20261216-003",
  "tipeLayanan": "BAWA_PULANG",
  "status": "DITERIMA",
  "pelanggan": { "id": 3, "nama": "Rina Wijaya", "poinLoyalitas": 21 },
  "items": [
    { "id": 9, "namaMenu": "Kopi Susu Gula Aren", "jumlah": 2, "hargaSatuan": 25000, "subtotal": 50000, "statusItem": "MENUNGGU" },
    { "id": 10, "namaMenu": "Croissant Butter", "jumlah": 1, "hargaSatuan": 22000, "subtotal": 22000, "statusItem": "MENUNGGU" }
  ],
  "subtotal": 72000,
  "diskon": 7200,
  "totalHarga": 64800,
  "kodePromo": "HEMAT10",
  "lunas": false
}
```

Contoh galat:

```json
409 Conflict
{ "error": "TABLE_OCCUPIED", "message": "Meja 03 sedang terisi" }
```

Kode status dan galat umum: `400` validasi masukan (`INVALID_JSON`, `INVALID_BODY`, `BODY_TOO_LARGE`, serta kode spesifik seperti `INSUFFICIENT_CASH`, `PROMO_REQUIRES_CUSTOMER`), `401 UNAUTHORIZED` (tanpa sesi atau kredensial salah), `403 FORBIDDEN` (peran tidak berwenang), `404` data tidak ditemukan atau `FEATURE_NOT_ACTIVE`, `405 METHOD_NOT_ALLOWED`, `409` konflik keadaan (`TABLE_OCCUPIED`, `ORDER_ALREADY_PAID`, `ORDER_NOT_PAID`, `ORDER_CANCELLED`, `INSUFFICIENT_STOCK`, `CATEGORY_IN_USE`, `TABLE_IN_USE`, `INGREDIENT_IN_USE`, `SUPPLIER_IN_USE`, `PROMO_CODE_TAKEN`, `PHONE_TAKEN`, `MENU_CODE_TAKEN`), dan `500 INTERNAL_ERROR`. Rincian kontrak setiap endpoint, contoh request dan respons, serta daftar lengkap kode galat ada di `docs/api/README.md`.

## 8. Matriks keterlacakan

Setiap fitur di model variabilitas terlacak ke kebutuhan, kelas domain, endpoint API, berkas implementasi, dan uji otomatis. Gunakan tabel ini untuk menentukan lingkup pekerjaan saat fitur ditambahkan atau dihilangkan dari produk, dan untuk memastikan pengujian sebuah konfigurasi mencakup semua kebutuhannya.

| Fitur | Jenis | Kebutuhan | Kelas domain | Endpoint utama | Implementasi | Uji otomatis |
| --- | --- | --- | --- | --- | --- | --- |
| Manajemen Menu | Wajib | FR-MENU-01, FR-MENU-02, FR-MENU-03 | ItemMenu, Minuman, Makanan, KategoriMenu | `/api/menu-items`, `/api/categories` | `src/core/menu.routes.mjs` | `test/menu-tables.test.mjs`, `test/auth.test.mjs` |
| Pengguna & Peran | Wajib | FR-USR-01, FR-USR-02, FR-USR-03 | Pemilik, Karyawan, Kasir, Pramusaji, Barista, StafDapur | `/api/auth/*`, `/api/users` | `src/core/auth.routes.mjs`, `src/core/guards.mjs`, `src/lib/auth.mjs` | `test/auth.test.mjs` |
| Pemesanan | Wajib | FR-ORD-01, FR-ORD-02, FR-ORD-03, FR-ORD-04, FR-ORD-05 | Pesanan, ItemPesanan | `/api/orders`, `/api/orders/:id/status` | `src/core/orders.routes.mjs`, `src/core/views.mjs` | `test/orders.test.mjs`, `test/payments.test.mjs` |
| Penyiapan Pesanan | Wajib | FR-PRP-01, FR-PRP-02, FR-PRP-03, FR-PRP-04, FR-PRP-05 | Pesanan, ItemPesanan | `/api/orders/:id/items/:itemId/status`, `/api/orders/:id/status` | `src/core/orders.routes.mjs`, `public/js/pages/prep.js` | `test/orders.test.mjs` |
| Pembayaran Tunai | Wajib | FR-PAY-01, FR-PAY-02 | Pembayaran, PembayaranTunai | `/api/orders/:id/payments`, `/api/orders/:id/struk` | `src/core/payments.routes.mjs`, `src/core/views.mjs` | `test/payments.test.mjs` |
| Manajemen Meja | Wajib | FR-TBL-01, FR-TBL-02 | Meja | `/api/tables` | `src/core/tables.routes.mjs` | `test/menu-tables.test.mjs` |
| Laporan Ringkas | XOR | FR-REP-01 | Pesanan, Pembayaran (dipakai) | `/api/reports/sales?tanggal=` | `src/core/reports.routes.mjs` | `test/reports.test.mjs` |
| Laporan Analitik | XOR | FR-REP-02, FR-REP-03 | Pesanan, ItemPesanan, Pembayaran (dipakai) | `/api/reports/sales?from=&to=`, `/api/reports/sales.csv` | `src/core/reports.routes.mjs` | `test/reports.test.mjs` |
| Pembayaran Nontunai | Opsional | FR-PAY-03 | PembayaranNontunai | `/api/orders/:id/payments` | `src/core/payments.routes.mjs` | `test/payments.test.mjs` |
| Promosi Diskon | Opsional | FR-PRO-01, FR-PRO-02 | Promosi | `/api/promotions`, `/api/orders` | `src/modules/promotions.mjs` | `test/features.test.mjs` |
| Diskon Persentase | OR | FR-PRO-02 | Promosi | `/api/promotions`, `/api/orders` | `src/modules/promotions.mjs` | `test/features.test.mjs` |
| Diskon Nominal | OR | FR-PRO-02 | Promosi | `/api/promotions`, `/api/orders` | `src/modules/promotions.mjs` | `test/features.test.mjs` |
| Pelanggan Terdaftar | Opsional | FR-CUS-01, FR-CUS-02 | Pelanggan | `/api/customers`, `/api/orders` | `src/modules/customers.mjs` | `test/features.test.mjs`, `test/payments.test.mjs` |
| Loyalitas Pelanggan | Opsional | FR-LOY-01, FR-LOY-02 | Pelanggan (mutasi poin) | `/api/orders/:id/payments`, `/api/customers/:id` | `src/modules/loyalty.mjs`, `src/core/payments.routes.mjs` | `test/payments.test.mjs` |
| Pelacakan Stok | Opsional | FR-INV-01, FR-INV-02 | BahanBaku | `/api/ingredients` | `src/modules/inventory.mjs` | `test/features.test.mjs` |
| Resep & Pemakaian Bahan | Opsional | FR-RCP-01, FR-RCP-02 | KomposisiResep, BahanBaku | `/api/menu-items/:id/recipe`, `/api/orders/:id/items/:itemId/status` | `src/modules/inventory.mjs`, `src/core/orders.routes.mjs` | `test/features.test.mjs` |
| Pembelian Bahan | Opsional | FR-PUR-01, FR-PUR-02 | Pemasok, PembelianBahan, ItemPembelian, BahanBaku | `/api/suppliers`, `/api/purchases` | `src/modules/purchases.mjs` | `test/features.test.mjs` |
| Shift Kerja | Opsional | FR-SHF-01 | ShiftKerja | `/api/shifts` | `src/modules/shifts.mjs` | `test/features.test.mjs` |
| Konfigurasi Produk (platform) | Wajib (platform) | FR-CFG-01, FR-CFG-02, FR-CFG-03 | — (lintas fitur) | `/api/config`, `/healthz` | `src/core/config.mjs`, `src/core/guards.mjs`, `src/app.mjs`, `config/feature-model.json`, `config/products/*.json` | `test/config.test.mjs`, `test/auth.test.mjs` |

Pemetaan berkas uji: `test/config.test.mjs` menguji model fitur, validasi ketiga konfigurasi produk, penolakan konfigurasi tidak valid, dan resolusi `PRODUCT`/`PRODUCT_CONFIG`; `test/auth.test.mjs` menguji login, sesi, manajemen pengguna, dan matriks RBAC; `test/menu-tables.test.mjs` menguji menu, kategori, meja, dan status meja; `test/orders.test.mjs` menguji pemesanan dan penyiapan; `test/payments.test.mjs` menguji pembayaran tunai, nontunai, struk, dan loyalitas; `test/features.test.mjs` menguji promosi, pelanggan, persediaan, resep, pembelian, dan shift; `test/reports.test.mjs` menguji laporan ringkas, analitik, dan CSV.

## 9. Lampiran: rekomendasi teknologi dan rencana pengembangan

### 9.1 Teknologi yang dipakai

| Lapisan | Pilihan | Alasan |
| --- | --- | --- |
| Frontend | HTML, CSS, dan JavaScript ES modules tanpa framework dan tanpa tahap build (`public/`) | Satu basis kode, tidak ada dependensi npm, dapat disajikan langsung oleh server; tampilan tetap responsif dan mudah diaudit. |
| Backend | Node.js 20+ dengan modul bawaan `node:http`, `node:crypto`, `node:fs` (`src/`) | Tidak ada dependensi runtime; keamanan kata sandi memakai `crypto.scryptSync` bawaan. |
| Penyimpanan | JsonStore berbasis satu berkas JSON per produk dengan penulisan atomik (`src/lib/store.mjs`) | Cukup untuk skala satu kedai, transparan untuk diperiksa, dan tidak membutuhkan layanan basis data tambahan saat demo. |
| Pembaruan papan penyiapan | Polling 3 detik di peramban (`public/js/pages/prep.js`) | Lebih sederhana daripada WebSocket/SSE dan memenuhi target pembaruan ≤ 3 detik (NFR-10). |
| Pengujian | `node:test` dan `node:assert` (`test/*.test.mjs`) | Bawaan Node.js, tanpa dependensi, mendukung uji HTTP terhadap server nyata dengan berkas data sementara. |
| Hosting | Docker (`node:22-alpine`) di Render melalui `render.yaml`; dua layanan web dari satu repositori | Satu image untuk semua produk; pemilihan produk cukup lewat variabel lingkungan `PRODUCT_CONFIG`. |
| Pemodelan fitur | Berkas `config/feature-model.json`, validator kustom, dan diagram SVG (`docs/gambar/model-fitur.svg`) | Model menjadi sumber kebenaran yang dieksekusi saat startup; diagram dan validator memakai data yang sama. |

### 9.2 Cara variabilitas diwujudkan

- Setiap fitur opsional adalah modul tersendiri di `src/modules/` (`promotions.mjs`, `customers.mjs`, `loyalty.mjs`, `inventory.mjs`, `purchases.mjs`, `shifts.mjs`) yang mendaftarkan rute dan layanan ke `ctx` hanya jika minimal satu fiturnya aktif (NFR-05).
- Satu berkas konfigurasi per produk di `config/products/` memilih daftar kunci fitur. Produk dipilih lewat `PRODUCT_CONFIG` (path berkas, prioritas tertinggi) atau `PRODUCT` (`kopilite`, `kopipro`, `kopimax`), dengan default `kopilite`.
- Saat aplikasi dinyalakan, validator memeriksa keberadaan fitur, fitur wajib, grup XOR/OR, ketergantungan induk, dan keempat batasan lintas-pohon (FR-CFG-01). Jika gagal, server berhenti dengan kode keluar 1 dan mencantumkan kode pelanggaran.
- Rute inti memeriksa kebutuhan fitur lewat `requireFeature(ctx, key)`. Modul yang tidak dimuat tetap memiliki stub rute yang menjawab 404 `FEATURE_NOT_ACTIVE`, sehingga klien tidak perlu menebak perilaku endpoint (FR-CFG-02).
- Frontend membaca `GET /api/config` saat boot, lalu hanya mendaftarkan rute, menu navigasi, dan widget milik fitur aktif; tema warna diambil dari `config.theme` (FR-CFG-03).

Contoh konfigurasi KopiPro (`config/products/kopipro.json`):

```json
{
  "product": "kopipro",
  "name": "KopiPro",
  "tagline": "Operasional lengkap untuk kedai kopi berkembang",
  "theme": { "accent": "#2F6F4E", "accentDark": "#1F4D36", "accentSoft": "#E3F1E9" },
  "features": [
    "manajemenMenu", "penggunaPeran", "pemesanan", "penyiapanPesanan",
    "pembayaranTunai", "manajemenMeja", "laporanAnalitik",
    "pembayaranNontunai", "promosiDiskon", "diskonPersentase",
    "pelangganTerdaftar", "loyalitasPelanggan", "pelacakanStok",
    "resepPemakaianBahan", "pembelianBahan"
  ]
}
```

### 9.3 Rencana pengembangan

Pengembangan direncanakan dalam delapan iterasi dua mingguan, tetapi atas kesepakatan tim seluruh inti dan fitur variabel diselesaikan lebih awal pada 16 Desember 2026 agar tersisa waktu untuk verifikasi tim, deploy, dan pengujian penerimaan sebelum tenggat 8 Januari 2027 pukul 23.59 WIB. Rincian jadwal, status, risiko, dan bukti commit ada di `docs/planning/README.md`.

1. Persiapan dan fondasi: repositori, model fitur, validator konfigurasi, JsonStore, router HTTP, dan kerangka uji (FR-CFG-01, FR-CFG-03).
2. Menu, meja, dan pengguna: autentikasi staf, RBAC, manajemen menu dan kategori, manajemen meja (FR-USR-01..03, FR-MENU-01..03, FR-TBL-01..02).
3. Pemesanan dan penyiapan: pembuatan pesanan, status meja, papan penyiapan, transisi item dan pesanan (FR-ORD-01..05, FR-PRP-01..05).
4. Pembayaran tunai dan laporan ringkas: pembayaran, kembalian, struk digital, laporan harian. Rilis produk P1, KopiLite (FR-PAY-01, FR-PAY-02, FR-REP-01).
5. Pelanggan, loyalitas, dan promosi: pelanggan terdaftar, perolehan dan penukaran poin, promo persentase dan nominal, pembayaran nontunai (FR-CUS-01..02, FR-LOY-01..02, FR-PRO-01..02, FR-PAY-03).
6. Persediaan dan operasional: bahan baku, resep dan pemakaian bahan, pemasok dan pembelian, shift kerja. Rilis produk P2 KopiPro dan P3 KopiMax (FR-INV-01..02, FR-RCP-01..02, FR-PUR-01..02, FR-SHF-01).
7. Laporan analitik dan ekspor CSV: rentang tanggal, rincian metode dan tipe layanan, menu terlaris, tren harian, unduhan CSV (FR-REP-02, FR-REP-03).
8. Pengujian lini produk, deployment, dan dokumentasi: uji otomatis seluruh FR, uji antarmuka, Docker dan Render Blueprint, SRS, dokumentasi arsitektur, perencanaan, API, penggunaan AI, serta verifikasi tim.
