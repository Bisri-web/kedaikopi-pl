# Dokumentasi API KedaiKopi PL

Dokumen ini menjelaskan kontrak REST API dan antarmuka layanan internal (`ctx.services`) KedaiKopi. Semua endpoint dilayani oleh server yang sama dengan antarmuka SPA dan berformat JSON.

- **Base URL lokal**: `http://localhost:3000`
- **Base URL cloud**: alamat layanan Render masing-masing produk (lihat README)
- **Format data**: JSON UTF-8; uang berupa bilangan bulat rupiah (IDR) tanpa desimal
- **Autentikasi**: cookie sesi `sid` (HttpOnly, SameSite=Lax, Secure saat HTTPS) yang didapat dari `POST /api/auth/login`
- **Sumber implementasi**: `src/core/*.routes.mjs`, `src/modules/*.mjs`, `src/app.mjs`

## 1. Aturan umum

### 1.1 Fitur aktif dan galat 404 `FEATURE_NOT_ACTIVE`

Setiap produk hanya melayani fitur yang dipilih pada konfigurasinya (`config/products/<produk>.json`). Endpoint milik fitur yang tidak aktif tetap terdaftar, tetapi selalu menjawab:

```json
HTTP/1.1 404 Not Found
{ "error": "FEATURE_NOT_ACTIVE", "message": "Fitur \"Shift Kerja\" tidak aktif pada produk KopiPro" }
```

Endpoint publik tanpa login: `GET /healthz`, `GET /api/config`, `POST /api/auth/login`. Semua endpoint lain memerlukan sesi staf yang valid.

### 1.2 Bentuk galat

Semua galat memakai bentuk yang sama:

```json
{ "error": "KODE_GALAT", "message": "Pesan berbahasa Indonesia" }
```

`details` dapat muncul pada kesalahan validasi tertentu. Kode status yang dipakai:

| Status | Arti umum |
| --- | --- |
| 400 | Masukan tidak valid (kode galat spesifik disebutkan) |
| 401 | `UNAUTHORIZED`: belum login, sesi kedaluwarsa, atau kredensial salah |
| 403 | `FORBIDDEN`: peran tidak berwenang untuk tindakan tersebut |
| 404 | Data tidak ditemukan atau fitur tidak aktif (`FEATURE_NOT_ACTIVE`) |
| 405 | `METHOD_NOT_ALLOWED`: metode tidak didukung untuk path tersebut |
| 409 | Konflik keadaan data (mis. meja terisi, pesanan sudah dibayar) |
| 413 | `BODY_TOO_LARGE`: body melebihi 1 MB |
| 500 | `INTERNAL_ERROR`: galat tak terduga di server |

Galat umum lain: `NOT_FOUND` (endpoint tidak dikenal), `INVALID_JSON`, `INVALID_BODY`.

### 1.3 Peran

`PEMILIK`, `KASIR`, `PRAMUSAJI`, `BARISTA`, `STAF_DAPUR`. Peran diperiksa di server; kolom "Peran" pada tabel di bawah adalah peran yang diizinkan. Singkatan "Semua staf" berarti semua peran yang login.

## 2. Konfigurasi dan kesehatan

### `GET /healthz` — publik

```json
{
  "status": "ok",
  "product": "kopipro",
  "name": "KopiPro",
  "jumlahFiturAktif": 15
}
```

### `GET /api/config` — publik (FR-CFG-03)

Mengembalikan identitas produk, tema, fitur aktif, dan katalog seluruh fitur non-akar.

```json
{
  "product": "kopipro",
  "name": "KopiPro",
  "tagline": "Operasional lengkap untuk kedai kopi berkembang",
  "description": "KopiPro ditujukan untuk kedai kopi menengah. ...",
  "theme": { "accent": "#2F6F4E", "accentDark": "#1F4D36", "accentSoft": "#E3F1E9" },
  "features": [
    "manajemenMenu", "penggunaPeran", "pemesanan", "penyiapanPesanan",
    "pembayaranTunai", "manajemenMeja", "laporanAnalitik", "pembayaranNontunai",
    "promosiDiskon", "diskonPersentase", "pelangganTerdaftar", "loyalitasPelanggan",
    "pelacakanStok", "resepPemakaianBahan", "pembelianBahan"
  ],
  "featureCatalog": [
    {
      "key": "manajemenMenu",
      "name": "Manajemen Menu",
      "description": "Pengelolaan item menu (Makanan/Minuman), kategori menu, harga, dan ketersediaan.",
      "group": "mandatory",
      "parent": null,
      "requirements": ["FR-MENU-01", "FR-MENU-02", "FR-MENU-03"],
      "enabled": true
    }
  ]
}
```

`featureCatalog` memuat 18 fitur non-akar model; `parent` bernilai `null` untuk anak langsung akar. `group` bernilai `mandatory`, `optional`, `xor`, atau `or`.

## 3. Autentikasi dan pengguna

### `POST /api/auth/login` — publik (FR-USR-01)

Body: `{ "username": "kasir", "password": "kasir123" }`.

Respons `200` dengan header `Set-Cookie: sid=<token>; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200` (+ `Secure` pada HTTPS):

```json
{
  "user": {
    "id": 2, "peran": "KASIR", "nama": "Siti Rahma", "noTelepon": "081200000002",
    "tanggalMasuk": "2026-12-01", "username": "kasir", "aktif": true,
    "targetPenjualanHarian": 2500000
  }
}
```

Galat: `400 INVALID_CREDENTIALS_INPUT` (username/password kosong), `401 UNAUTHORIZED` (kredensial salah atau akun nonaktif). Sesi berlaku 12 jam.

### `POST /api/auth/logout` — Semua staf (FR-USR-01)

Menghapus sesi aktif dan mengirim cookie kosong. Respons: `{ "ok": true }`.

### `GET /api/auth/me` — Semua staf (FR-USR-01)

Respons: `{ "user": { ... } }` tanpa field `salt`/`hash`.

### `GET /api/users` — PEMILIK (FR-USR-02)

Daftar akun staf terurut `id` menaik; setiap item berisi field publik pengguna ditambah `namaPeran`.

### `POST /api/users` — PEMILIK (FR-USR-02)

Field body:

| Field | Wajib | Aturan |
| --- | --- | --- |
| `nama` | Ya | Teks tidak kosong |
| `peran` | Ya | `PEMILIK`, `KASIR`, `PRAMUSAJI`, `BARISTA`, `STAF_DAPUR` |
| `username` | Ya | 3–30 karakter, huruf kecil/angka/titik/garis bawah/strip; unik |
| `password` | Ya | Minimal 6 karakter |
| `noTelepon` | Tidak | Valid bila diisi (8–20 digit, spasi, `-`, `+`) |
| `tanggalMasuk` | Tidak | `YYYY-MM-DD`; default tanggal hari ini (UTC) |
| `targetPenjualanHarian` | Khusus KASIR | Bilangan bulat ≥ 0 |
| `areaLayanan` | Khusus PRAMUSAJI | Teks maksimal 60 karakter |
| `spesialisasi` | Khusus BARISTA | Teks maksimal 80 karakter |
| `keahlianMasak` | Khusus STAF_DAPUR | Teks maksimal 80 karakter |

Respons `201` berisi data publik pengguna. Galat: `INVALID_NAME`, `INVALID_ROLE`, `INVALID_USERNAME`, `409 USERNAME_TAKEN`, `WEAK_PASSWORD`, `INVALID_PHONE`, `INVALID_DATE`, `INVALID_TARGET`, `INVALID_AREA`, `INVALID_SPECIALIZATION`, `INVALID_SKILL`.

### `PATCH /api/users/:id` — PEMILIK (FR-USR-02)

Mengubah sebagian field: `nama`, `noTelepon`, `username`, `peran`, `password`, `aktif` (boolean), `tanggalMasuk`, dan field khusus peran. Menonaktifkan akun (`aktif: false`) menghapus semua sesi pengguna tersebut. Galat tambahan: `404 USER_NOT_FOUND`, `400 CANNOT_DEMOTE_SELF`, `400 CANNOT_DEACTIVATE_SELF`, `400 INVALID_ACTIVE`, `409 USERNAME_TAKEN`.

## 4. Kategori menu, menu, dan meja

### Kategori menu (FR-MENU-03)

| Metode | Path | Peran | Keterangan |
| --- | --- | --- | --- |
| GET | `/api/categories` | Semua staf | Daftar kategori terurut `id` dengan `jumlahMenu` |
| POST | `/api/categories` | PEMILIK | Body `{ "namaKategori": "...", "deskripsi": "..." }` → `201` |
| PATCH | `/api/categories/:id` | PEMILIK | Ubah nama/deskripsi |
| DELETE | `/api/categories/:id` | PEMILIK | `{ "ok": true }`; ditolak `409 CATEGORY_IN_USE` bila masih dipakai menu |

Aturan: `namaKategori` wajib, maksimal 60 karakter, unik tanpa membedakan huruf besar-kecil; `deskripsi` maksimal 200 karakter. Galat: `INVALID_CATEGORY_NAME`, `CATEGORY_NAME_TAKEN`, `INVALID_DESCRIPTION`, `CATEGORY_NOT_FOUND`.

### Item menu (FR-MENU-01, FR-MENU-02)

| Metode | Path | Peran | Keterangan |
| --- | --- | --- | --- |
| GET | `/api/menu-items` | Semua staf | Filter `?jenis=MAKANAN\|MINUMAN`, `?kategoriId=`, `?tersedia=1\|0\|true\|false` |
| POST | `/api/menu-items` | PEMILIK | Membuat item menu → `201` |
| PATCH | `/api/menu-items/:id` | PEMILIK; KASIR hanya `tersedia` | Mengubah item menu |
| DELETE | `/api/menu-items/:id` | PEMILIK | Menghapus item beserta resepnya (`{ "ok": true }`) |

Field item menu: `kodeMenu` (2–12 karakter `A-Z`, `0-9`, `-`; disimpan huruf besar; unik), `namaMenu` (wajib, maks. 80), `jenis` (`MAKANAN`/`MINUMAN`), `kategoriId` (harus ada), `harga` (bilangan bulat > 0, maks. 100.000.000), `deskripsi` (maks. 300), `tersedia` (boolean, default `true`). Untuk `MAKANAN`: `porsi` (default `"1 porsi"`, maks. 50) dan `alergen` (default `"-"`, maks. 100). Untuk `MINUMAN`: `ukuran` (`KECIL`/`SEDANG`/`BESAR`, default `SEDANG`) dan `suhuSaji` (`PANAS`/`DINGIN`, default `DINGIN`). Respons menyertakan `kategoriNama`.

Jika KASIR memanggil `PATCH`, body wajib hanya berisi kunci `tersedia` bertipe boolean; selain itu `403 FORBIDDEN`.

Galat: `INVALID_MENU_CODE`, `409 MENU_CODE_TAKEN`, `INVALID_MENU_NAME`, `INVALID_MENU_TYPE`, `INVALID_CATEGORY`, `INVALID_PRICE`, `INVALID_DESCRIPTION`, `INVALID_AVAILABILITY`, `INVALID_PORTION`, `INVALID_ALLERGEN`, `INVALID_SIZE`, `INVALID_TEMPERATURE`, `404 MENU_NOT_FOUND`.

Contoh `POST /api/menu-items`:

```json
{
  "kodeMenu": "KP-13",
  "namaMenu": "Affogato",
  "jenis": "MINUMAN",
  "kategoriId": 1,
  "harga": 30000,
  "deskripsi": "Espresso dengan es krim vanila",
  "ukuran": "SEDANG",
  "suhuSaji": "DINGIN",
  "tersedia": true
}
```

### Meja (FR-TBL-01, FR-TBL-02)

| Metode | Path | Peran | Keterangan |
| --- | --- | --- | --- |
| GET | `/api/tables` | Semua staf | Daftar meja terurut nomor alami; menyertakan `pesananAktif` (`{id,noPesanan,status}`) atau `null` |
| POST | `/api/tables` | PEMILIK | Body `{ "noMeja": "07", "kapasitas": 4 }` → `201`, status `KOSONG` |
| PATCH | `/api/tables/:id` | PEMILIK | Ubah nomor/kapasitas |
| DELETE | `/api/tables/:id` | PEMILIK | Ditolak `409 TABLE_IN_USE` bila ada pesanan aktif |

Aturan: `noMeja` 1–10 karakter huruf/angka/strip, unik tanpa membedakan huruf besar-kecil; `kapasitas` bilangan bulat 1–50. Galat: `INVALID_TABLE_NUMBER`, `409 TABLE_NUMBER_TAKEN`, `INVALID_CAPACITY`, `404 TABLE_NOT_FOUND`, `TABLE_IN_USE`. Status meja disinkronkan otomatis oleh `syncTableStatus` saat pesanan dibuat, dibatalkan, atau diselesaikan.

## 5. Pesanan dan penyiapan

### Bentuk pesanan (respons `enrichOrder`)

Selain field tersimpan pesanan, respons memuat data turunan berikut:

```json
{
  "id": 4,
  "noPesanan": "PSN-20261216-002",
  "waktuPesan": "2026-12-16T03:15:00.000Z",
  "tipeLayanan": "BAWA_PULANG",
  "status": "DITERIMA",
  "catatan": "",
  "pelangganId": 3,
  "mejaId": null,
  "promosiId": null,
  "kodePromo": null,
  "pramusajiId": 3,
  "items": [
    {
      "id": 7, "menuId": 7, "namaMenu": "Matcha Latte", "jenis": "MINUMAN", "jumlah": 2,
      "hargaSatuan": 28000, "catatanKhusus": "", "subtotal": 56000,
      "statusItem": "MENUNGGU", "stafId": null, "stokDipotong": false,
      "mulaiDisiapkanPada": null, "siapPada": null
    }
  ],
  "subtotal": 78000,
  "diskon": 0,
  "totalHarga": 78000,
  "riwayat": [{ "waktu": "2026-12-16T03:15:00.000Z", "status": "DITERIMA", "olehUserId": 3 }],
  "meja": null,
  "pelanggan": { "id": 3, "nama": "Sari Melati", "noTelepon": "081255556666", "poinLoyalitas": 0 },
  "promosi": null,
  "pramusajiNama": "Andi Pratama",
  "payment": null,
  "lunas": false
}
```

### `GET /api/orders` — Semua staf (FR-ORD-05)

Filter query: `status` (`DITERIMA`, `DISIAPKAN`, `SIAP`, `DISAJIKAN`, `SELESAI`, `DIBATALKAN`), `tanggal` (`YYYY-MM-DD` berdasarkan `waktuPesan` WIB; format salah → `400 INVALID_DATE`), `tipeLayanan` (`MAKAN_DI_TEMPAT`/`BAWA_PULANG`). Urutan: `id` menurun (terbaru lebih dulu). Respons berupa array pesanan yang sudah diperkaya.

### `GET /api/orders/:id` — Semua staf (FR-ORD-05)

Respons satu pesanan; `404 ORDER_NOT_FOUND` bila tidak ada.

### `POST /api/orders` — PRAMUSAJI, KASIR, PEMILIK (FR-ORD-01..04, FR-CUS-02, FR-PRO-02)

Body:

| Field | Wajib | Aturan |
| --- | --- | --- |
| `tipeLayanan` | Ya | `MAKAN_DI_TEMPAT` atau `BAWA_PULANG` (`INVALID_SERVICE_TYPE`) |
| `items` | Ya | Array minimal satu: `{ menuId, jumlah, catatanKhusus? }` |
| `items[].jumlah` | Ya | Bilangan bulat 1–999 (`INVALID_QUANTITY`) |
| `items[].catatanKhusus` | Tidak | Maksimal 200 karakter (`INVALID_NOTE`) |
| `catatan` | Tidak | Maksimal 300 karakter (`INVALID_NOTE`) |
| `mejaId` | Wajib untuk `MAKAN_DI_TEMPAT` | Meja valid dan berstatus `KOSONG`; bila terisi `409 TABLE_OCCUPIED`; tidak valid `400 TABLE_REQUIRED` |
| `pelangganId` | Tidak | ID pelanggan terdaftar; fitur `pelangganTerdaftar` aktif (`FEATURE_NOT_ACTIVE` bila tidak); tidak ada → `400 CUSTOMER_NOT_FOUND` |
| `kodePromo` | Tidak | Fitur promosi aktif (`400 PROMO_NOT_AVAILABLE` bila tidak); wajib ada pelanggan (`400 PROMO_REQUIRES_CUSTOMER`) |

Server menyalin `hargaSatuan` dari menu, menghitung `subtotal`, `diskon`, dan `totalHarga`. Nomor pesanan `PSN-YYYYMMDD-NNN` dibuat berurutan per tanggal WIB, status awal `DITERIMA`. Menu tidak ditemukan `400 MENU_NOT_FOUND`; menu tidak tersedia `400 MENU_UNAVAILABLE`.

Galat promo: `PROMO_NOT_FOUND`, `PROMO_INACTIVE`, `PROMO_NOT_STARTED`, `PROMO_EXPIRED`, `PROMO_TYPE_NOT_ACTIVE` (semua 400). Respons `201` berisi pesanan diperkaya.

### `POST /api/orders/:id/items/:itemId/status` — BARISTA, STAF_DAPUR, KASIR, PEMILIK (FR-PRP-01, FR-PRP-03, FR-RCP-02)

Body: `{ "status": "DISIAPKAN" }` atau `{ "status": "SIAP" }`.

- `DISIAPKAN` hanya dari `MENUNGGU`; `SIAP` hanya dari `DISIAPKAN` (selain itu `409 INVALID_ITEM_TRANSITION`).
- BARISTA hanya item `MINUMAN`, STAF_DAPUR hanya item `MAKANAN`; pelanggaran → `403 FORBIDDEN`. KASIR/PEMILIK bebas; PRAMUSAJI tidak diizinkan (403).
- Saat item pertama mulai disiapkan, status pesanan `DITERIMA` → `DISIAPKAN`. Saat semua item `SIAP`, status pesanan → `SIAP` (FR-PRP-03).
- Bila layanan pemakaian resep aktif dan item belum `stokDipotong`, stok bahan dikurangi `takaran × jumlah`; stok kurang → `409 INSUFFICIENT_STOCK`, tidak ada perubahan stok/status.

Galat lain: `404 ORDER_NOT_FOUND`, `409 ORDER_CLOSED` (pesanan sudah `SELESAI`/`DIBATALKAN`), `404 ORDER_ITEM_NOT_FOUND`, `400 INVALID_ITEM_STATUS`, `404 FEATURE_NOT_ACTIVE` (resep tidak aktif → layanan tidak tersedia; tidak memengaruhi transisi).

### `POST /api/orders/:id/status` — PRAMUSAJI, KASIR, PEMILIK (FR-PRP-04, FR-PRP-05, FR-ORD-04)

Body: `{ "status": "DISAJIKAN" }`, `{ "status": "SELESAI" }`, atau `{ "status": "DIBATALKAN", "alasan": "..." }`.

| Tujuan | Syarat | Galat |
| --- | --- | --- |
| `DISAJIKAN` | Status pesanan `SIAP` | `409 INVALID_TRANSITION` |
| `SELESAI` | Hanya KASIR/PEMILIK (peran lain `403 FORBIDDEN`); status `DISAJIKAN`; sudah ada pembayaran; meja disinkronkan | `409 INVALID_TRANSITION`, `409 ORDER_NOT_PAID` |
| `DIBATALKAN` | Status `DITERIMA` atau `DISIAPKAN`; `alasan` wajib maks. 200 karakter; meja disinkronkan | `400 CANCEL_REASON_REQUIRED`, `400 INVALID_REASON`, `409 INVALID_TRANSITION` |

Tujuan lain → `400 INVALID_TARGET_STATUS`; pesanan tidak ada → `404 ORDER_NOT_FOUND`. Respons `200` berisi pesanan diperkaya.

## 6. Pembayaran, struk, dan loyalitas

### `POST /api/orders/:id/payments` — KASIR, PEMILIK (FR-PAY-01..03, FR-LOY-01, FR-LOY-02)

Field body:

| Field | Wajib | Aturan |
| --- | --- | --- |
| `jenis` | Ya | `TUNAI` atau `NONTUNAI` (`400 INVALID_PAYMENT_TYPE`) |
| `uangDiterima` | Untuk `TUNAI` | Bilangan bulat ≥ 0 (`INVALID_CASH`) dan ≥ total bayar (`400 INSUFFICIENT_CASH`) |
| `penyediaLayanan` | Untuk `NONTUNAI` | 2–50 karakter (`INVALID_PROVIDER`) |
| `noReferensi` | Untuk `NONTUNAI` | 2–64 karakter (`INVALID_REFERENCE`) |
| `poinDipakai` | Tidak | Bilangan bulat ≥ 0 (`INVALID_POINTS`); hanya untuk pesanan pelanggan terdaftar pada produk dengan Loyalitas Pelanggan |

Aturan utama:

- `NONTUNAI` membutuhkan fitur `pembayaranNontunai`; bila tidak aktif → `404 FEATURE_NOT_ACTIVE`.
- Satu pesanan hanya satu pembayaran: pesanan batal → `409 ORDER_CANCELLED`; sudah dibayar → `409 ORDER_ALREADY_PAID`. Pesanan tidak ada → `404 ORDER_NOT_FOUND`.
- Pembayaran boleh dicatat sebelum pesanan selesai.
- Loyalitas: `poinDipakai > 0` tanpa layanan loyalitas atau tanpa pelanggan terdaftar → `400 LOYALTY_NOT_APPLICABLE`; melebihi saldo → `400 INSUFFICIENT_POINTS`; melebihi `floor(totalHarga × 0,5 / 100)` → `400 POINTS_EXCEED_LIMIT` (pesan menyebut batas poin). `potonganPoin = poinDipakai × 100`; `totalBayar = totalHarga − potonganPoin`; `poinDiperoleh = floor(totalBayar / 10.000)` bila layanan loyalitas dan pelanggan ada.
- Nomor struk `STR-YYYYMMDD-NNN` berurutan per tanggal WIB.

Respons `201`:

```json
{
  "payment": {
    "id": 3, "pesananId": 5, "noStruk": "STR-20261216-001",
    "waktuBayar": "2026-12-16T04:00:00.000Z", "jenis": "TUNAI",
    "totalHarga": 64800, "potonganPoin": 0, "totalBayar": 64800,
    "poinDipakai": 0, "poinDiperoleh": 6,
    "uangDiterima": 70000, "kembalian": 5200,
    "penyediaLayanan": null, "noReferensi": null, "kasirId": 2
  },
  "struk": { "produk": "KopiPro", "kedai": "KedaiKopi", "noStruk": "STR-20261216-001", "...": "..." },
  "order": { "id": 5, "noPesanan": "PSN-20261216-003", "lunas": true, "...": "..." }
}
```

Untuk `NONTUNAI`, `uangDiterima` dan `kembalian` bernilai `null`, sedangkan `penyediaLayanan` dan `noReferensi` terisi.

### `GET /api/orders/:id/payments` dan `GET /api/orders/:id/struk` — Semua staf (FR-PAY-02)

- `/payments` → `{ "payment": {...}, "struk": {...} }`.
- `/struk` → objek struk saja dengan bentuk berikut: `produk`, `kedai`, `noStruk`, `noPesanan`, `waktuBayar`, `waktuPesan`, `kasirNama`, `tipeLayanan`, `mejaNo`, `pelangganNama`, `items[]` (`namaMenu`, `jenis`, `jumlah`, `hargaSatuan`, `subtotal`, `catatanKhusus`), `subtotal`, `diskon`, `kodePromo`, `potonganPoin`, `poinDipakai`, `poinDiperoleh`, `totalHarga`, `totalBayar`, `jenis`, `uangDiterima`, `kembalian`, `penyediaLayanan`, `noReferensi`.
- Sebelum ada pembayaran → `404 PAYMENT_NOT_FOUND`; pesanan tidak ada → `404 ORDER_NOT_FOUND`.

## 7. Laporan penjualan

Semua endpoint laporan hanya untuk peran `PEMILIK`.

### `GET /api/reports/sales` (FR-REP-01 dan FR-REP-02)

Mode ditentukan oleh fitur laporan yang aktif pada konfigurasi produk:

- Jika `laporanAnalitik` aktif → mode **analitik** (rentang tanggal).
- Jika tidak (berarti `laporanRingkas` aktif karena grup XOR) → mode **ringkas** (satu hari).

**Mode ringkas** (`?tanggal=YYYY-MM-DD`, default hari ini WIB; format salah → `400 INVALID_DATE`; parameter `from`/`to` diabaikan):

```json
{
  "mode": "ringkas",
  "from": "2026-12-16",
  "to": "2026-12-16",
  "tanggal": "2026-12-16",
  "ringkasan": {
    "jumlahPesanan": 2,
    "jumlahPesananBatal": 0,
    "jumlahPesananSelesai": 0,
    "jumlahPesananLunas": 1,
    "totalSubtotal": 138000,
    "totalDiskon": 0,
    "totalPotonganPoin": 0,
    "pendapatan": 60000
  },
  "rincianTunai": 0,
  "rincianNontunai": 60000,
  "daftarPesanan": [
    {
      "id": 3, "noPesanan": "PSN-20261216-001", "waktuPesan": "2026-12-16T02:10:00.000Z",
      "tipeLayanan": "MAKAN_DI_TEMPAT", "status": "DISAJIKAN",
      "pelangganNama": null, "mejaNo": "03", "subtotal": 60000, "diskon": 0,
      "totalHarga": 60000, "kodePromo": null, "metode": "NONTUNAI", "totalBayar": 60000
    }
  ]
}
```

**Mode analitik** (`?from=YYYY-MM-DD&to=YYYY-MM-DD`; default 7 hari terakhir sampai hari ini; `INVALID_DATE`, `400 INVALID_RANGE` bila `from > to`, `400 RANGE_TOO_LONG` bila lebih dari 366 hari):

```json
{
  "mode": "analitik",
  "from": "2026-12-10",
  "to": "2026-12-16",
  "ringkasan": {
    "jumlahPesanan": 4, "jumlahPesananBatal": 0, "jumlahPesananSelesai": 2,
    "jumlahPesananLunas": 3, "totalSubtotal": 283800, "totalDiskon": 7200,
    "totalPotonganPoin": 0, "pendapatan": 161800
  },
  "byPaymentMethod": [
    { "metode": "TUNAI", "jumlahTransaksi": 2, "total": 101800 },
    { "metode": "NONTUNAI", "jumlahTransaksi": 1, "total": 60000 }
  ],
  "byServiceType": [
    { "tipeLayanan": "MAKAN_DI_TEMPAT", "jumlahPesanan": 2, "pendapatan": 124800 },
    { "tipeLayanan": "BAWA_PULANG", "jumlahPesanan": 2, "pendapatan": 37000 }
  ],
  "topMenus": [
    { "namaMenu": "Kopi Susu Gula Aren", "jenis": "MINUMAN", "jumlahTerjual": 2, "pendapatan": 50000 }
  ],
  "daily": [
    { "tanggal": "2026-12-10", "jumlahPesanan": 0, "pendapatan": 0 },
    { "tanggal": "2026-12-15", "jumlahPesanan": 2, "pendapatan": 101800 }
  ],
  "daftarPesanan": []
}
```

Semantik perhitungan:

- Pesanan dikelompokkan menurut tanggal WIB dari `waktuPesan`.
- `pendapatan` = jumlah `totalBayar` pesanan tidak dibatalkan yang sudah memiliki pembayaran; `totalPotonganPoin` dari pembayaran tersebut.
- `totalSubtotal` dan `totalDiskon` menjumlahkan pesanan tidak dibatalkan (lunas maupun belum lunas).
- `topMenus` maksimal 5, diurutkan berdasarkan `jumlahTerjual` lalu `pendapatan`; `byPaymentMethod` selalu memuat `TUNAI` dan `NONTUNAI`; `byServiceType` selalu memuat kedua tipe layanan; `daily` memuat satu entri untuk setiap tanggal dalam rentang urut menaik.
- Pesanan `DIBATALKAN` tetap muncul di `daftarPesanan` dengan `totalBayar: 0` dan tidak dihitung dalam agregat (kecuali `jumlahPesanan`, `jumlahPesananBatal`, dan `daily.jumlahPesanan`).

### `GET /api/reports/sales.csv` — PEMILIK (FR-REP-03, hanya bila `laporanAnalitik` aktif)

Parameter dan validasi sama dengan mode analitik (`from`, `to`, default 7 hari terakhir). Pada produk tanpa `laporanAnalitik` (KopiLite) → `404 FEATURE_NOT_ACTIVE`.

Respons `200` dengan header `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="laporan-penjualan-<from>-<to>.csv"`, `Cache-Control: no-store`. Baris dipisah CRLF, sel yang memuat koma/kutip/baris baru dikutip ganda. Header:

```text
no_pesanan,waktu_pesan,tipe_layanan,status,pelanggan,meja,subtotal,diskon,total_harga,kode_promo,metode_bayar,total_bayar
```

`pelanggan` dan `meja` kosong bila tidak ada; `metode_bayar` kosong dan `total_bayar` 0 untuk pesanan belum dibayar atau batal.

## 8. Pelanggan terdaftar

Fitur `pelangganTerdaftar`; peran `PEMILIK`, `KASIR`, `PRAMUSAJI`. Modul `src/modules/customers.mjs`.

| Metode | Path | Keterangan |
| --- | --- | --- |
| GET | `/api/customers?q=` | Daftar terurut nama; `q` mencocokkan nama atau nomor telepon (tanpa membedakan huruf) |
| GET | `/api/customers/:id` | Detail pelanggan + `riwayatPoin` (mutasi terbaru lebih dulu, berisi `id`, `pelangganId`, `pesananId`, `perubahan`, `keterangan`, `waktu`) |
| POST | `/api/customers` | Body `{ "nama": "...", "noTelepon": "..." }` → `201`, `poinLoyalitas: 0` |
| PATCH | `/api/customers/:id` | Ubah nama/telepon |

Aturan: `nama` wajib maks. 80 karakter (`INVALID_CUSTOMER_NAME`); `noTelepon` 8–20 karakter angka/spasi/`-`/`+` (`INVALID_PHONE`) dan unik (`409 PHONE_TAKEN`). Galat lain: `404 CUSTOMER_NOT_FOUND`.

## 9. Promosi diskon

Fitur `promosiDiskon` dengan anak OR `diskonPersentase` / `diskonNominal`. Modul `src/modules/promotions.mjs`.

| Metode | Path | Peran | Keterangan |
| --- | --- | --- | --- |
| GET | `/api/promotions` | Semua staf | Daftar promosi terbaru lebih dulu, tiap item memuat `sedangBerlaku` dan `jenisTersedia` |
| POST | `/api/promotions` | PEMILIK | Membuat promosi → `201` |
| PATCH | `/api/promotions/:id` | PEMILIK | Mengubah promosi |
| DELETE | `/api/promotions/:id` | PEMILIK | Menghapus promosi (`{ "ok": true }`) |

Field: `kodePromo` (3–20 karakter `A-Z`, `0-9`, `-`; dinormalisasi huruf besar; unik), `namaPromo` (maks. 80), `jenisDiskon` (`PERSENTASE`/`NOMINAL`), `nilaiDiskon` (bilangan bulat > 0; persentase ≤ 100; nominal ≤ 100.000.000), `tanggalMulai`, `tanggalAkhir` (`YYYY-MM-DD`, mulai ≤ akhir), `aktif` (boolean, default `true`).

Jenis diskon yang dipilih harus aktif pada produk: `PERSENTASE` membutuhkan `diskonPersentase`, `NOMINAL` membutuhkan `diskonNominal`; jika tidak → `404 FEATURE_NOT_ACTIVE`.

Galat: `INVALID_PROMO_CODE`, `409 PROMO_CODE_TAKEN`, `INVALID_PROMO_NAME`, `INVALID_DISCOUNT_TYPE`, `INVALID_DISCOUNT_VALUE`, `INVALID_DATE`, `INVALID_DATE_RANGE`, `INVALID_ACTIVE`, `404 PROMO_NOT_FOUND`, `FEATURE_NOT_ACTIVE`.

Contoh `POST /api/promotions`:

```json
{
  "kodePromo": "HEMAT10",
  "namaPromo": "Hemat 10%",
  "jenisDiskon": "PERSENTASE",
  "nilaiDiskon": 10,
  "tanggalMulai": "2026-12-01",
  "tanggalAkhir": "2027-01-31",
  "aktif": true
}
```

Penerapan promo terjadi di `POST /api/orders` melalui layanan internal `ctx.services.promotions.applyPromo({ kodePromo, subtotal })` yang mengembalikan `{ promo, diskon }`; diskon persentase `floor(subtotal × nilaiDiskon / 100)`, nominal `min(nilaiDiskon, subtotal)`. Galat penerapan: `PROMO_NOT_FOUND`, `PROMO_INACTIVE`, `PROMO_NOT_STARTED`, `PROMO_EXPIRED`, `PROMO_TYPE_NOT_ACTIVE`, `PROMO_REQUIRES_CUSTOMER`, `PROMO_NOT_AVAILABLE`.

## 10. Persediaan dan resep

### Bahan baku — fitur `pelacakanStok` (FR-INV-01, FR-INV-02)

Modul `src/modules/inventory.mjs`.

| Metode | Path | Peran | Keterangan |
| --- | --- | --- | --- |
| GET | `/api/ingredients` | Semua staf | Daftar bahan urut `kodeBahan`, tiap item memuat `menipis` (`stok ≤ stokMinimum`) |
| POST | `/api/ingredients` | PEMILIK | Membuat bahan → `201` |
| PATCH | `/api/ingredients/:id` | PEMILIK | Mengubah master bahan termasuk koreksi `stok` |
| DELETE | `/api/ingredients/:id` | PEMILIK | Ditolak `409 INGREDIENT_IN_USE` bila dipakai resep atau punya riwayat pembelian |

Field: `kodeBahan` (2–12 karakter `A-Z`, `0-9`, `-`, huruf besar, unik), `namaBahan` (wajib, maks. 80), `satuan` (wajib, maks. 15), `stok` (bilangan bulat ≥ 0), `stokMinimum` (bilangan bulat ≥ 0). Galat: `INVALID_INGREDIENT_CODE`, `409 INGREDIENT_CODE_TAKEN`, `INVALID_INGREDIENT_NAME`, `INVALID_UNIT`, `INVALID_STOCK`, `INVALID_MIN_STOCK`, `404 INGREDIENT_NOT_FOUND`, `INGREDIENT_IN_USE`.

### Resep — fitur `resepPemakaianBahan` (FR-RCP-01, FR-RCP-02)

| Metode | Path | Peran | Keterangan |
| --- | --- | --- | --- |
| GET | `/api/menu-items/:id/recipe` | Semua staf | `{ menuId, items: [{ id, bahanId, kodeBahan, namaBahan, satuan, takaran, stok }] }` |
| PUT | `/api/menu-items/:id/recipe` | PEMILIK | Mengganti seluruh resep; array kosong menghapus resep |

Body `PUT`: `{ "items": [{ "bahanId": 2, "takaran": 150 }, { "bahanId": 1, "takaran": 18 }] }`. `takaran` angka > 0 (maks. 1.000.000), boleh desimal; bahan tidak boleh duplikat. Galat: `404 MENU_NOT_FOUND`, `400 INVALID_RECIPE`, `400 INGREDIENT_NOT_FOUND`, `400 DUPLICATE_INGREDIENT`, `400 INVALID_QUANTITY`. Validasi dijalankan sebelum resep lama diganti, sehingga kegagalan tidak mengubah data.

Pemakaian bahan: layanan `ctx.services.inventory.consumeForItem({ order, item })` (hanya terdaftar bila `pelacakanStok` dan `resepPemakaianBahan` sama-sama aktif) dipanggil saat item berpindah `MENUNGGU → DISIAPKAN`:

```json
{ "consumed": true, "orderId": 5 }
```

Bila stok salah satu bahan kurang → `409 INSUFFICIENT_STOCK` dengan pesan menyebut nama bahan, satuan, stok tersedia, dan kebutuhan; stok serta status item tidak berubah.

## 11. Pemasok dan pembelian bahan

Fitur `pembelianBahan` (anak opsional `pelacakanStok`). Modul `src/modules/purchases.mjs`.

### Pemasok (FR-PUR-01)

| Metode | Path | Peran | Keterangan |
| --- | --- | --- | --- |
| GET | `/api/suppliers` | Semua staf | Daftar pemasok urut nama |
| POST | `/api/suppliers` | PEMILIK | Body `{ "namaPemasok": "...", "noTelepon": "..." }` → `201` |
| PATCH | `/api/suppliers/:id` | PEMILIK | Ubah pemasok (`noTelepon` boleh string kosong) |
| DELETE | `/api/suppliers/:id` | PEMILIK | Ditolak `409 SUPPLIER_IN_USE` bila punya riwayat pembelian |

Aturan: `namaPemasok` wajib maks. 80 karakter, unik tanpa membedakan huruf besar-kecil (`409 SUPPLIER_NAME_TAKEN`); `noTelepon` opsional, valid bila diisi. Galat: `INVALID_SUPPLIER_NAME`, `INVALID_PHONE`, `404 SUPPLIER_NOT_FOUND`, `SUPPLIER_IN_USE`.

### Pembelian (FR-PUR-02)

| Metode | Path | Peran | Keterangan |
| --- | --- | --- | --- |
| GET | `/api/purchases` | Semua staf | Daftar pembelian terbaru lebih dulu; tiap item memuat `namaPemasok` dan `olehNama` |
| POST | `/api/purchases` | PEMILIK | Mencatat pembelian dan menambah stok → `201` |

Body `POST`:

```json
{
  "pemasokId": 1,
  "tanggalBeli": "2026-12-16",
  "items": [
    { "bahanId": 1, "jumlah": 1000, "hargaBeli": 180 },
    { "bahanId": 2, "jumlah": 5000, "hargaBeli": 16000 }
  ]
}
```

`tanggalBeli` opsional, default hari ini WIB, format `YYYY-MM-DD`. Setiap item wajib `bahanId` valid, `jumlah` bilangan bulat > 0, `hargaBeli` bilangan bulat ≥ 0; server menghitung `subtotal` per item dan `totalBiaya`, memberi nomor `PB-YYYYMMDD-NNN` berurutan per tanggal beli, lalu menambah `stok` bahan sesuai `jumlah`. Respons memuat `items[].namaBahan` dan `satuan`.

Galat: `400 SUPPLIER_REQUIRED`, `400 INVALID_DATE`, `400 EMPTY_PURCHASE`, `400 INGREDIENT_NOT_FOUND`, `400 INVALID_QUANTITY`, `400 INVALID_PRICE`.

## 12. Shift kerja

Fitur `shiftKerja`. Modul `src/modules/shifts.mjs`.

| Metode | Path | Peran | Keterangan |
| --- | --- | --- | --- |
| GET | `/api/shifts?tanggal=YYYY-MM-DD` | Semua staf | Daftar shift urut tanggal, jam mulai, id; filter tanggal opsional (format salah → `400 INVALID_DATE`) |
| POST | `/api/shifts` | PEMILIK | Membuat shift → `201` |
| PATCH | `/api/shifts/:id` | PEMILIK | Mengubah shift |
| DELETE | `/api/shifts/:id` | PEMILIK | Menghapus shift (`{ "ok": true }`) |

Field: `namaShift` (wajib, maks. 50 karakter), `tanggal` (`YYYY-MM-DD`), `jamMulai` dan `jamSelesai` (`HH:MM`, mulai < selesai), `karyawanIds` (array minimal satu ID pengguna aktif; duplikat diabaikan). Respons menyertakan `karyawan: [{ id, nama, peran }]`.

Galat: `INVALID_SHIFT_NAME`, `INVALID_DATE`, `INVALID_TIME`, `INVALID_TIME_RANGE`, `INVALID_EMPLOYEES` (bukan array atau kosong), `EMPLOYEE_NOT_FOUND`, `404 SHIFT_NOT_FOUND`.

## 13. Antarmuka layanan internal (`ctx.services`)

Modul opsional mendaftarkan layanan ke `ctx.services` agar rute inti tidak meng-import modul secara langsung (NFR-05). Bila fitur tidak aktif, properti layanan tidak ada (`undefined`).

| Layanan | Terdaftar bila | Metode | Pemakai |
| --- | --- | --- | --- |
| `ctx.services.promotions` | `promosiDiskon` aktif | `applyPromo({ kodePromo, subtotal }) → { promo, diskon }` | `POST /api/orders` |
| `ctx.services.loyalty` | `loyalitasPelanggan` aktif | `poinUntuk(totalBayar) → integer`; `quote({ pelanggan, totalHarga, poinDipakai }) → { poinDipakai, potonganPoin }`; `commit({ pelangganId, pesananId, noPesanan, poinDipakai, poinDiperoleh, waktu })` | `POST /api/orders/:id/payments` |
| `ctx.services.inventory` | `pelacakanStok` dan `resepPemakaianBahan` aktif | `consumeForItem({ order, item }) → { consumed, orderId? }` | `POST /api/orders/:id/items/:itemId/status` |

Kontrak `config` runtime (`ctx.config`): `product`, `name`, `tagline`, `description`, `theme`, `features` (Set), `featureList` (array), `featureCatalog`, `isEnabled(key)`, `publicInfo()`, `configPath`, `model`.

## 14. Galat konfigurasi saat startup (FR-CFG-01)

Konfigurasi tidak valid tidak menghasilkan respons HTTP, melainkan menghentikan proses dengan kode keluar 1 dan mencetak setiap kode pelanggaran:

`INVALID_CONFIG`, `INVALID_MODEL`, `FILE_NOT_FOUND`, `INVALID_JSON`, `UNKNOWN_FEATURE`, `ROOT_NOT_SELECTABLE`, `DUPLICATE_FEATURE`, `PARENT_MISSING`, `MANDATORY_MISSING`, `XOR_GROUP_EMPTY`, `XOR_GROUP_MULTIPLE`, `OR_GROUP_EMPTY`, `CONSTRAINT_VIOLATION` (menyertakan ID batasan `C1`–`C4`).

## 15. Contoh cepat dengan curl

```bash
# 1) Login dan simpan cookie sesi
curl -i -c cookies.txt -H "Content-Type: application/json" \
  -d '{"username":"kasir","password":"kasir123"}' \
  http://localhost:3000/api/auth/login

# 2) Lihat konfigurasi produk yang sedang berjalan
curl http://localhost:3000/api/config

# 3) Buat pesanan bawa pulang
curl -b cookies.txt -H "Content-Type: application/json" \
  -d '{"tipeLayanan":"BAWA_PULANG","items":[{"menuId":2,"jumlah":1},{"menuId":11,"jumlah":1}]}' \
  http://localhost:3000/api/orders

# 4) Catat pembayaran tunai untuk pesanan id 5
curl -b cookies.txt -H "Content-Type: application/json" \
  -d '{"jenis":"TUNAI","uangDiterima":50000}' \
  http://localhost:3000/api/orders/5/payments

# 5) Unduh laporan CSV (hanya produk dengan Laporan Analitik)
curl -b cookies.txt -o laporan.csv \
  "http://localhost:3000/api/reports/sales.csv?from=2026-12-01&to=2026-12-16"
```

Pengujian kontrak API yang dapat dieksekusi ada di `test/*.test.mjs` (`npm test`); setiap nama uji memuat ID kebutuhan fungsional yang diverifikasinya.
