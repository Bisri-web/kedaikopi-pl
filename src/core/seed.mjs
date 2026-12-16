import { hashPassword } from '../lib/auth.mjs';
import { compactDate, dateKeyOf, shiftDateKey, todayKey } from '../lib/util.mjs';

/**
 * Membangun data demo awal untuk basis data JSON.
 * Data fitur opsional hanya diisi jika fitur tersebut aktif pada konfigurasi produk.
 */
export function buildSeed(runtime) {
  const has = (key) => runtime.isEnabled(key);
  const now = new Date();
  const today = todayKey(now);
  const yesterday = shiftDateKey(-1, now);
  const tomorrow = shiftDateKey(1, now);
  const iso = (ms) => new Date(ms).toISOString();
  const ts = (dateKey, time) => new Date(`${dateKey}T${time}+07:00`).toISOString();

  const counters = {};
  const nextId = (collection) => {
    counters[collection] = (counters[collection] || 0) + 1;
    return counters[collection];
  };
  const fmtNo = (prefix, dateKey, seq) => `${prefix}-${compactDate(dateKey)}-${String(seq).padStart(3, '0')}`;

  // ---------- Pengguna ----------
  const userDefs = [
    { peran: 'PEMILIK', nama: 'Budi Santoso', noTelepon: '081200000001', tanggalMasuk: '2023-02-01', username: 'pemilik', password: 'pemilik123' },
    { peran: 'KASIR', nama: 'Siti Rahma', noTelepon: '081200000002', tanggalMasuk: '2023-06-12', username: 'kasir', password: 'kasir123', targetPenjualanHarian: 2500000 },
    { peran: 'PRAMUSAJI', nama: 'Andi Pratama', noTelepon: '081200000003', tanggalMasuk: '2024-01-08', username: 'pramusaji', password: 'pramusaji123', areaLayanan: 'Area Indoor' },
    { peran: 'BARISTA', nama: 'Dewi Lestari', noTelepon: '081200000004', tanggalMasuk: '2024-03-04', username: 'barista', password: 'barista123', spesialisasi: 'Espresso & Manual Brew' },
    { peran: 'STAF_DAPUR', nama: 'Rudi Hartono', noTelepon: '081200000005', tanggalMasuk: '2024-05-20', username: 'dapur', password: 'dapur123', keahlianMasak: 'Pastry & Makanan Ringan' },
    { peran: 'BARISTA', nama: 'Eko Saputra', noTelepon: '081200000006', tanggalMasuk: '2025-01-15', username: 'barista2', password: 'barista123', spesialisasi: 'Cold Brew & Latte Art' }
  ];
  const users = userDefs.map((u) => {
    const { password, ...rest } = u;
    const { salt, hash } = hashPassword(password);
    return { id: nextId('users'), ...rest, salt, hash, aktif: true };
  });
  const userId = (username) => users.find((u) => u.username === username).id;

  // ---------- Kategori & Menu ----------
  const categoryDefs = [
    { namaKategori: 'Espresso Based', deskripsi: 'Minuman berbahan dasar espresso.' },
    { namaKategori: 'Manual Brew', deskripsi: 'Kopi seduh manual dengan biji pilihan.' },
    { namaKategori: 'Non-Kopi', deskripsi: 'Minuman tanpa kopi untuk semua kalangan.' },
    { namaKategori: 'Makanan Ringan', deskripsi: 'Pastry dan camilan pendamping kopi.' }
  ];
  const categories = categoryDefs.map((c) => ({ id: nextId('categories'), ...c }));
  const catId = (name) => categories.find((c) => c.namaKategori === name).id;

  const menuDefs = [
    { kodeMenu: 'KP-01', namaMenu: 'Espresso', jenis: 'MINUMAN', kategoriId: catId('Espresso Based'), harga: 18000, deskripsi: 'Satu shot espresso pekat.', tersedia: true, ukuran: 'KECIL', suhuSaji: 'PANAS' },
    { kodeMenu: 'KP-02', namaMenu: 'Americano', jenis: 'MINUMAN', kategoriId: catId('Espresso Based'), harga: 22000, deskripsi: 'Espresso dengan air panas.', tersedia: true, ukuran: 'SEDANG', suhuSaji: 'PANAS' },
    { kodeMenu: 'KP-03', namaMenu: 'Kopi Susu Gula Aren', jenis: 'MINUMAN', kategoriId: catId('Espresso Based'), harga: 25000, deskripsi: 'Espresso, susu segar, dan gula aren cair.', tersedia: true, ukuran: 'SEDANG', suhuSaji: 'DINGIN' },
    { kodeMenu: 'KP-04', namaMenu: 'Cappuccino', jenis: 'MINUMAN', kategoriId: catId('Espresso Based'), harga: 28000, deskripsi: 'Espresso dengan susu berbusa lembut.', tersedia: true, ukuran: 'SEDANG', suhuSaji: 'PANAS' },
    { kodeMenu: 'KP-05', namaMenu: 'Cold Brew', jenis: 'MINUMAN', kategoriId: catId('Manual Brew'), harga: 30000, deskripsi: 'Kopi seduh dingin selama 12 jam.', tersedia: true, ukuran: 'BESAR', suhuSaji: 'DINGIN' },
    { kodeMenu: 'KP-06', namaMenu: 'V60 Pour Over', jenis: 'MINUMAN', kategoriId: catId('Manual Brew'), harga: 32000, deskripsi: 'Kopi filter seduh manual dengan V60.', tersedia: true, ukuran: 'SEDANG', suhuSaji: 'PANAS' },
    { kodeMenu: 'KP-07', namaMenu: 'Matcha Latte', jenis: 'MINUMAN', kategoriId: catId('Non-Kopi'), harga: 28000, deskripsi: 'Bubuk matcha dengan susu segar.', tersedia: true, ukuran: 'SEDANG', suhuSaji: 'DINGIN' },
    { kodeMenu: 'KP-08', namaMenu: 'Cokelat Panas', jenis: 'MINUMAN', kategoriId: catId('Non-Kopi'), harga: 25000, deskripsi: 'Cokelat bubuk pekat dengan susu hangat.', tersedia: true, ukuran: 'SEDANG', suhuSaji: 'PANAS' },
    { kodeMenu: 'KP-09', namaMenu: 'Teh Lemon', jenis: 'MINUMAN', kategoriId: catId('Non-Kopi'), harga: 18000, deskripsi: 'Teh hijau dingin dengan perasan lemon.', tersedia: true, ukuran: 'BESAR', suhuSaji: 'DINGIN' },
    { kodeMenu: 'KP-10', namaMenu: 'Croissant Butter', jenis: 'MAKANAN', kategoriId: catId('Makanan Ringan'), harga: 22000, deskripsi: 'Croissant mentega renyah.', tersedia: true, porsi: '1 potong', alergen: 'Gluten, Susu' },
    { kodeMenu: 'KP-11', namaMenu: 'Roti Bakar Cokelat', jenis: 'MAKANAN', kategoriId: catId('Makanan Ringan'), harga: 15000, deskripsi: 'Roti bakar isi cokelat dan mentega.', tersedia: true, porsi: '1 porsi', alergen: 'Gluten, Susu, Kacang' },
    { kodeMenu: 'KP-12', namaMenu: 'Cheesecake Slice', jenis: 'MAKANAN', kategoriId: catId('Makanan Ringan'), harga: 32000, deskripsi: 'Cheesecake lembut dengan saus stroberi.', tersedia: true, porsi: '1 potong', alergen: 'Gluten, Susu, Telur' }
  ];
  const menuItems = menuDefs.map((m) => ({ id: nextId('menuItems'), ...m }));
  const menu = (kode) => menuItems.find((m) => m.kodeMenu === kode);

  // ---------- Meja ----------
  const tableDefs = [
    { noMeja: '01', kapasitas: 2 },
    { noMeja: '02', kapasitas: 2 },
    { noMeja: '03', kapasitas: 4 },
    { noMeja: '04', kapasitas: 4 },
    { noMeja: '05', kapasitas: 6 },
    { noMeja: '06', kapasitas: 4 }
  ];
  const tables = tableDefs.map((t) => ({ id: nextId('tables'), ...t, status: 'KOSONG' }));

  const db = {
    meta: { product: runtime.product, name: runtime.name, seededAt: now.toISOString(), seedVersion: 1 },
    users,
    sessions: [],
    categories,
    menuItems,
    tables,
    customers: [],
    mutations: [],
    promotions: [],
    ingredients: [],
    recipes: [],
    suppliers: [],
    purchases: [],
    shifts: [],
    orders: [],
    payments: [],
    counters
  };

  // ---------- Pelanggan & loyalitas ----------
  let customers = [];
  const addMutation = (pelangganId, perubahan, keterangan, waktu, pesananId = null) => {
    const mut = { id: nextId('mutations'), pelangganId, pesananId, perubahan, keterangan, waktu };
    db.mutations.push(mut);
    const c = customers.find((x) => x.id === pelangganId);
    if (c) c.poinLoyalitas += perubahan;
    return mut;
  };

  if (has('pelangganTerdaftar')) {
    customers = [
      { id: nextId('customers'), nama: 'Rina Wijaya', noTelepon: '081211112222', poinLoyalitas: 0 },
      { id: nextId('customers'), nama: 'Doni Kurniawan', noTelepon: '081233334444', poinLoyalitas: 0 },
      { id: nextId('customers'), nama: 'Sari Melati', noTelepon: '081255556666', poinLoyalitas: 0 }
    ];
    db.customers = customers;
    if (has('loyalitasPelanggan')) {
      const t0 = ts(shiftDateKey(-14, now), '10:00:00');
      addMutation(customers[0].id, 15, 'Saldo awal demo', t0);
      addMutation(customers[1].id, 4, 'Saldo awal demo', t0);
    }
  }

  // ---------- Promosi ----------
  if (has('promosiDiskon')) {
    if (has('diskonPersentase')) {
      db.promotions.push({
        id: nextId('promotions'),
        kodePromo: 'HEMAT10',
        namaPromo: 'Diskon 10% Semua Menu',
        jenisDiskon: 'PERSENTASE',
        nilaiDiskon: 10,
        tanggalMulai: shiftDateKey(-30, now),
        tanggalAkhir: shiftDateKey(30, now),
        aktif: true
      });
    }
    if (has('diskonNominal')) {
      db.promotions.push({
        id: nextId('promotions'),
        kodePromo: 'POTONGAN5K',
        namaPromo: 'Potongan Langsung Rp5.000',
        jenisDiskon: 'NOMINAL',
        nilaiDiskon: 5000,
        tanggalMulai: shiftDateKey(-30, now),
        tanggalAkhir: shiftDateKey(30, now),
        aktif: true
      });
    }
  }
  const promoHemat = db.promotions.find((p) => p.kodePromo === 'HEMAT10');

  // ---------- Bahan baku, resep, pemasok, pembelian, shift ----------
  let ingredients = [];
  if (has('pelacakanStok')) {
    const ingDefs = [
      { kodeBahan: 'BB-01', namaBahan: 'Biji Kopi Arabika', satuan: 'gram', stok: 2500, stokMinimum: 500 },
      { kodeBahan: 'BB-02', namaBahan: 'Susu Segar', satuan: 'ml', stok: 8000, stokMinimum: 1500 },
      { kodeBahan: 'BB-03', namaBahan: 'Gula Aren Cair', satuan: 'ml', stok: 1800, stokMinimum: 400 },
      { kodeBahan: 'BB-04', namaBahan: 'Bubuk Matcha', satuan: 'gram', stok: 350, stokMinimum: 150 },
      { kodeBahan: 'BB-05', namaBahan: 'Cokelat Bubuk', satuan: 'gram', stok: 900, stokMinimum: 200 },
      { kodeBahan: 'BB-06', namaBahan: 'Tepung Terigu', satuan: 'gram', stok: 4000, stokMinimum: 1000 },
      { kodeBahan: 'BB-07', namaBahan: 'Butter', satuan: 'gram', stok: 900, stokMinimum: 300 },
      { kodeBahan: 'BB-08', namaBahan: 'Teh Hijau', satuan: 'gram', stok: 90, stokMinimum: 100 },
      { kodeBahan: 'BB-09', namaBahan: 'Cream Cheese', satuan: 'gram', stok: 700, stokMinimum: 200 }
    ];
    ingredients = ingDefs.map((i) => ({ id: nextId('ingredients'), ...i }));
    db.ingredients = ingredients;
  }
  const ing = (kode) => ingredients.find((i) => i.kodeBahan === kode);

  if (has('resepPemakaianBahan')) {
    const recipeDefs = {
      'KP-01': [['BB-01', 18]],
      'KP-02': [['BB-01', 18]],
      'KP-03': [['BB-01', 18], ['BB-02', 150], ['BB-03', 25]],
      'KP-04': [['BB-01', 18], ['BB-02', 180]],
      'KP-05': [['BB-01', 30]],
      'KP-06': [['BB-01', 20]],
      'KP-07': [['BB-04', 8], ['BB-02', 180]],
      'KP-08': [['BB-05', 25], ['BB-02', 200]],
      'KP-09': [['BB-08', 5]],
      'KP-10': [['BB-06', 60], ['BB-07', 30]],
      'KP-11': [['BB-06', 80], ['BB-07', 15], ['BB-05', 20]],
      'KP-12': [['BB-09', 60], ['BB-06', 30], ['BB-07', 20], ['BB-02', 50]]
    };
    for (const [kodeMenu, rows] of Object.entries(recipeDefs)) {
      const m = menu(kodeMenu);
      for (const [kodeBahan, takaran] of rows) {
        db.recipes.push({ id: nextId('recipes'), menuId: m.id, bahanId: ing(kodeBahan).id, takaran });
      }
    }
  }

  if (has('pembelianBahan')) {
    db.suppliers.push(
      { id: nextId('suppliers'), namaPemasok: 'CV Kopi Nusantara', noTelepon: '081300001111' },
      { id: nextId('suppliers'), namaPemasok: 'Toko Bahan Kue Makmur', noTelepon: '081300002222' }
    );
    const beliDate = yesterday;
    const bahan = ing('BB-01');
    db.purchases.push({
      id: nextId('purchases'),
      noPembelian: fmtNo('PB', beliDate, 1),
      pemasokId: db.suppliers[0].id,
      tanggalBeli: beliDate,
      totalBiaya: 1000 * 180,
      items: [{ bahanId: bahan.id, namaBahan: bahan.namaBahan, satuan: bahan.satuan, jumlah: 1000, hargaBeli: 180, subtotal: 180000 }],
      olehUserId: userId('pemilik'),
      dibuatPada: ts(beliDate, '08:00:00')
    });
  }

  if (has('shiftKerja')) {
    db.shifts.push(
      { id: nextId('shifts'), namaShift: 'Shift Pagi', tanggal: today, jamMulai: '08:00', jamSelesai: '14:00', karyawanIds: [userId('kasir'), userId('barista')] },
      { id: nextId('shifts'), namaShift: 'Shift Siang', tanggal: today, jamMulai: '14:00', jamSelesai: '20:00', karyawanIds: [userId('pramusaji'), userId('dapur')] },
      { id: nextId('shifts'), namaShift: 'Shift Pagi', tanggal: tomorrow, jamMulai: '08:00', jamSelesai: '14:00', karyawanIds: [userId('kasir'), userId('barista2')] }
    );
  }

  // ---------- Pesanan & pembayaran demo ----------
  const orderCounterByDate = {};
  const receiptCounterByDate = {};
  const nextOrderNo = (dateKey) => {
    orderCounterByDate[dateKey] = (orderCounterByDate[dateKey] || 0) + 1;
    return fmtNo('PSN', dateKey, orderCounterByDate[dateKey]);
  };
  const nextReceiptNo = (dateKey) => {
    receiptCounterByDate[dateKey] = (receiptCounterByDate[dateKey] || 0) + 1;
    return fmtNo('STR', dateKey, receiptCounterByDate[dateKey]);
  };

  function createSeedOrder({ waktuPesan, tipeLayanan, mejaId = null, pelangganId = null, promosiId = null, status, itemsSpec, catatan = '', riwayat = [] }) {
    const dateKey = dateKeyOf(waktuPesan);
    const items = itemsSpec.map((spec) => {
      const m = menu(spec.kode);
      return {
        id: nextId('orderItems'),
        menuId: m.id,
        namaMenu: m.namaMenu,
        jenis: m.jenis,
        jumlah: spec.jumlah,
        hargaSatuan: m.harga,
        catatanKhusus: spec.catatanKhusus || '',
        subtotal: m.harga * spec.jumlah,
        statusItem: spec.statusItem || 'MENUNGGU',
        stafId: spec.stafId || null,
        stokDipotong: false,
        mulaiDisiapkanPada: spec.mulaiDisiapkanPada || null,
        siapPada: spec.siapPada || null
      };
    });
    const subtotal = items.reduce((sum, it) => sum + it.subtotal, 0);
    let diskon = 0;
    const promo = promosiId ? db.promotions.find((p) => p.id === promosiId) : null;
    if (promo) {
      diskon = promo.jenisDiskon === 'PERSENTASE'
        ? Math.floor((subtotal * promo.nilaiDiskon) / 100)
        : Math.min(promo.nilaiDiskon, subtotal);
    }
    const order = {
      id: nextId('orders'),
      noPesanan: nextOrderNo(dateKey),
      waktuPesan,
      tipeLayanan,
      status,
      catatan,
      pelangganId,
      mejaId,
      promosiId: promo ? promo.id : null,
      pramusajiId: userId('pramusaji'),
      items,
      subtotal,
      diskon,
      totalHarga: subtotal - diskon,
      riwayat
    };
    db.orders.push(order);
    return order;
  }

  function createSeedPayment(order, { waktuBayar, jenis, uangDiterima = null, penyediaLayanan = null, noReferensi = null }) {
    const dateKey = dateKeyOf(waktuBayar);
    const totalBayar = order.totalHarga;
    let poinDiperoleh = 0;
    const pelanggan = order.pelangganId ? customers.find((c) => c.id === order.pelangganId) : null;
    if (pelanggan && has('loyalitasPelanggan')) {
      poinDiperoleh = Math.floor(totalBayar / 10000);
    }
    const payment = {
      id: nextId('payments'),
      pesananId: order.id,
      noStruk: nextReceiptNo(dateKey),
      waktuBayar,
      jenis,
      totalHarga: order.totalHarga,
      potonganPoin: 0,
      totalBayar,
      poinDipakai: 0,
      poinDiperoleh,
      uangDiterima: jenis === 'TUNAI' ? uangDiterima : null,
      kembalian: jenis === 'TUNAI' ? uangDiterima - totalBayar : null,
      penyediaLayanan: jenis === 'NONTUNAI' ? penyediaLayanan : null,
      noReferensi: jenis === 'NONTUNAI' ? noReferensi : null,
      kasirId: userId('kasir')
    };
    db.payments.push(payment);
    if (pelanggan && poinDiperoleh > 0) {
      addMutation(pelanggan.id, poinDiperoleh, `Poin dari pesanan ${order.noPesanan}`, waktuBayar, order.id);
    }
    return payment;
  }

  const kemarinPagi = ts(yesterday, '09:30:00');
  const kemarinSiang = ts(yesterday, '11:15:00');

  const order1 = createSeedOrder({
    waktuPesan: kemarinPagi,
    tipeLayanan: 'MAKAN_DI_TEMPAT',
    mejaId: tables[0].id,
    pelangganId: customers[0]?.id ?? null,
    promosiId: promoHemat ? promoHemat.id : null,
    status: 'SELESAI',
    itemsSpec: [
      { kode: 'KP-03', jumlah: 2, statusItem: 'SIAP', stafId: userId('barista'), catatanKhusus: 'Gula dikurangi' },
      { kode: 'KP-10', jumlah: 1, statusItem: 'SIAP', stafId: userId('dapur') }
    ],
    riwayat: [
      { waktu: kemarinPagi, status: 'DITERIMA', olehUserId: userId('pramusaji') },
      { waktu: ts(yesterday, '09:35:00'), status: 'DISIAPKAN', olehUserId: userId('barista') },
      { waktu: ts(yesterday, '09:42:00'), status: 'SIAP', olehUserId: userId('barista') },
      { waktu: ts(yesterday, '09:46:00'), status: 'DISAJIKAN', olehUserId: userId('pramusaji') },
      { waktu: ts(yesterday, '10:05:00'), status: 'SELESAI', olehUserId: userId('kasir') }
    ]
  });
  const tunai1 = Math.ceil((order1.totalHarga + 1) / 10000) * 10000;
  createSeedPayment(order1, { waktuBayar: ts(yesterday, '10:00:00'), jenis: 'TUNAI', uangDiterima: tunai1 });

  const order2 = createSeedOrder({
    waktuPesan: kemarinSiang,
    tipeLayanan: 'BAWA_PULANG',
    pelangganId: customers[1]?.id ?? null,
    status: 'SELESAI',
    itemsSpec: [
      { kode: 'KP-02', jumlah: 1, statusItem: 'SIAP', stafId: userId('barista') },
      { kode: 'KP-11', jumlah: 1, statusItem: 'SIAP', stafId: userId('dapur') }
    ],
    riwayat: [
      { waktu: kemarinSiang, status: 'DITERIMA', olehUserId: userId('pramusaji') },
      { waktu: ts(yesterday, '11:20:00'), status: 'DISIAPKAN', olehUserId: userId('barista') },
      { waktu: ts(yesterday, '11:28:00'), status: 'SIAP', olehUserId: userId('dapur') },
      { waktu: ts(yesterday, '11:32:00'), status: 'DISAJIKAN', olehUserId: userId('pramusaji') },
      { waktu: ts(yesterday, '11:35:00'), status: 'SELESAI', olehUserId: userId('kasir') }
    ]
  });
  createSeedPayment(order2, { waktuBayar: ts(yesterday, '11:34:00'), jenis: 'TUNAI', uangDiterima: 50000 });

  const hariIniPagi = iso(now.getTime() - 95 * 60000);
  const order3 = createSeedOrder({
    waktuPesan: hariIniPagi,
    tipeLayanan: 'MAKAN_DI_TEMPAT',
    mejaId: tables[2].id,
    pelangganId: null,
    status: 'DISAJIKAN',
    itemsSpec: [
      { kode: 'KP-04', jumlah: 1, statusItem: 'SIAP', stafId: userId('barista') },
      { kode: 'KP-12', jumlah: 1, statusItem: 'SIAP', stafId: userId('dapur') }
    ],
    riwayat: [
      { waktu: hariIniPagi, status: 'DITERIMA', olehUserId: userId('pramusaji') },
      { waktu: iso(now.getTime() - 90 * 60000), status: 'DISIAPKAN', olehUserId: userId('barista') },
      { waktu: iso(now.getTime() - 82 * 60000), status: 'SIAP', olehUserId: userId('barista') },
      { waktu: iso(now.getTime() - 80 * 60000), status: 'DISAJIKAN', olehUserId: userId('pramusaji') }
    ]
  });
  if (has('pembayaranNontunai')) {
    createSeedPayment(order3, { waktuBayar: iso(now.getTime() - 70 * 60000), jenis: 'NONTUNAI', penyediaLayanan: 'QRIS', noReferensi: 'QRIS-REF-000123' });
  } else {
    createSeedPayment(order3, { waktuBayar: iso(now.getTime() - 70 * 60000), jenis: 'TUNAI', uangDiterima: 100000 });
  }
  tables[2].status = 'TERISI';

  createSeedOrder({
    waktuPesan: iso(now.getTime() - 8 * 60000),
    tipeLayanan: 'BAWA_PULANG',
    pelangganId: customers[2]?.id ?? null,
    status: 'DITERIMA',
    itemsSpec: [
      { kode: 'KP-07', jumlah: 2 },
      { kode: 'KP-10', jumlah: 1 }
    ],
    riwayat: [{ waktu: iso(now.getTime() - 8 * 60000), status: 'DITERIMA', olehUserId: userId('pramusaji') }]
  });

  return db;
}
