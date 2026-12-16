export function enrichOrder(ctx, order) {
  const db = ctx.store.data;
  const meja = order.mejaId ? db.tables.find((t) => t.id === order.mejaId) || null : null;
  const pelanggan = order.pelangganId ? db.customers.find((c) => c.id === order.pelangganId) || null : null;
  const promosi = order.promosiId ? db.promotions.find((p) => p.id === order.promosiId) || null : null;
  const pramusaji = db.users.find((u) => u.id === order.pramusajiId) || null;
  const payment = db.payments.find((p) => p.pesananId === order.id) || null;
  return {
    ...order,
    kodePromo: order.kodePromo || (promosi ? promosi.kodePromo : null),
    meja: meja ? { id: meja.id, noMeja: meja.noMeja, kapasitas: meja.kapasitas } : null,
    pelanggan: pelanggan ? { id: pelanggan.id, nama: pelanggan.nama, noTelepon: pelanggan.noTelepon, poinLoyalitas: pelanggan.poinLoyalitas } : null,
    promosi: promosi ? { id: promosi.id, kodePromo: promosi.kodePromo, namaPromo: promosi.namaPromo } : null,
    pramusajiNama: pramusaji ? pramusaji.nama : null,
    payment: payment || null,
    lunas: Boolean(payment)
  };
}

export function buildStruk(ctx, order, payment) {
  const db = ctx.store.data;
  const kasir = db.users.find((u) => u.id === payment.kasirId);
  const meja = order.mejaId ? db.tables.find((t) => t.id === order.mejaId) : null;
  const pelanggan = order.pelangganId ? db.customers.find((c) => c.id === order.pelangganId) : null;
  const promo = order.promosiId ? db.promotions.find((p) => p.id === order.promosiId) : null;
  return {
    produk: ctx.config.name,
    kedai: 'KedaiKopi',
    noStruk: payment.noStruk,
    noPesanan: order.noPesanan,
    waktuBayar: payment.waktuBayar,
    waktuPesan: order.waktuPesan,
    kasirNama: kasir ? kasir.nama : '-',
    tipeLayanan: order.tipeLayanan,
    mejaNo: meja ? meja.noMeja : null,
    pelangganNama: pelanggan ? pelanggan.nama : null,
    items: order.items.map((it) => ({
      namaMenu: it.namaMenu,
      jenis: it.jenis,
      jumlah: it.jumlah,
      hargaSatuan: it.hargaSatuan,
      subtotal: it.subtotal,
      catatanKhusus: it.catatanKhusus
    })),
    subtotal: order.subtotal,
    diskon: order.diskon,
    kodePromo: promo ? promo.kodePromo : (order.kodePromo || null),
    potonganPoin: payment.potonganPoin || 0,
    poinDipakai: payment.poinDipakai || 0,
    poinDiperoleh: payment.poinDiperoleh || 0,
    totalHarga: order.totalHarga,
    totalBayar: payment.totalBayar,
    jenis: payment.jenis,
    uangDiterima: payment.uangDiterima,
    kembalian: payment.kembalian,
    penyediaLayanan: payment.penyediaLayanan,
    noReferensi: payment.noReferensi
  };
}
