import { badRequest, notFound } from '../lib/errors.mjs';
import { sendJson } from '../lib/http.mjs';
import { dateKeyOf, isValidDateKey, shiftDateKey, todayKey } from '../lib/util.mjs';
import { currentUser, only, requireFeature } from './guards.mjs';

function eachDate(from, to) {
  const out = [];
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  for (let t = start.getTime(); t <= end.getTime(); t += 86400000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

function parseRange(ctx, query, { singleDate = false } = {}) {
  if (singleDate) {
    const tanggal = query.tanggal || todayKey();
    if (!isValidDateKey(tanggal)) throw badRequest('INVALID_DATE', 'Parameter tanggal harus berformat YYYY-MM-DD');
    return { from: tanggal, to: tanggal };
  }
  const to = query.to || todayKey();
  const from = query.from || shiftDateKey(-6);
  if (!isValidDateKey(from) || !isValidDateKey(to)) {
    throw badRequest('INVALID_DATE', 'Parameter from dan to harus berformat YYYY-MM-DD');
  }
  if (from > to) throw badRequest('INVALID_RANGE', 'Tanggal awal tidak boleh setelah tanggal akhir');
  if (eachDate(from, to).length > 366) throw badRequest('RANGE_TOO_LONG', 'Rentang laporan maksimal 366 hari');
  return { from, to };
}

function csvCell(value) {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function registerReportRoutes(router, ctx) {
  const { config } = ctx;
  const db = () => ctx.store.data;

  function buildReport(from, to, { analytic }) {
    const dbData = db();
    const orders = dbData.orders
      .filter((o) => {
        const d = dateKeyOf(o.waktuPesan);
        return d >= from && d <= to;
      })
      .slice()
      .sort((a, b) => a.id - b.id);
    const paymentOf = (order) => dbData.payments.find((p) => p.pesananId === order.id) || null;
    const paidNonCancelled = orders.filter((o) => o.status !== 'DIBATALKAN' && paymentOf(o));
    const tableOf = (order) => (order.mejaId ? dbData.tables.find((t) => t.id === order.mejaId) : null);
    const customerOf = (order) => (order.pelangganId ? dbData.customers.find((c) => c.id === order.pelangganId) : null);
    const promoOf = (order) => (order.promosiId ? dbData.promotions.find((p) => p.id === order.promosiId) : null);

    const summary = {
      jumlahPesanan: orders.length,
      jumlahPesananBatal: orders.filter((o) => o.status === 'DIBATALKAN').length,
      jumlahPesananSelesai: orders.filter((o) => o.status === 'SELESAI').length,
      jumlahPesananLunas: paidNonCancelled.length,
      totalSubtotal: orders.filter((o) => o.status !== 'DIBATALKAN').reduce((s, o) => s + o.subtotal, 0),
      totalDiskon: orders.filter((o) => o.status !== 'DIBATALKAN').reduce((s, o) => s + o.diskon, 0),
      totalPotonganPoin: paidNonCancelled.reduce((s, o) => s + (paymentOf(o).potonganPoin || 0), 0),
      pendapatan: paidNonCancelled.reduce((s, o) => s + paymentOf(o).totalBayar, 0)
    };

    const daftarPesanan = orders.map((o) => {
      const p = paymentOf(o);
      const meja = tableOf(o);
      const pel = customerOf(o);
      const promo = promoOf(o);
      return {
        id: o.id,
        noPesanan: o.noPesanan,
        waktuPesan: o.waktuPesan,
        tipeLayanan: o.tipeLayanan,
        status: o.status,
        pelangganNama: pel ? pel.nama : null,
        mejaNo: meja ? meja.noMeja : null,
        subtotal: o.subtotal,
        diskon: o.diskon,
        totalHarga: o.totalHarga,
        kodePromo: o.kodePromo || (promo ? promo.kodePromo : null),
        metode: p ? p.jenis : null,
        totalBayar: p ? p.totalBayar : 0
      };
    });

    if (!analytic) {
      return {
        mode: 'ringkas',
        from,
        to,
        tanggal: from,
        ringkasan: summary,
        rincianTunai: paidNonCancelled.filter((o) => paymentOf(o).jenis === 'TUNAI').reduce((s, o) => s + paymentOf(o).totalBayar, 0),
        rincianNontunai: paidNonCancelled.filter((o) => paymentOf(o).jenis === 'NONTUNAI').reduce((s, o) => s + paymentOf(o).totalBayar, 0),
        daftarPesanan
      };
    }

    const metodeAgg = { TUNAI: { metode: 'TUNAI', jumlahTransaksi: 0, total: 0 }, NONTUNAI: { metode: 'NONTUNAI', jumlahTransaksi: 0, total: 0 } };
    const layananAgg = {
      MAKAN_DI_TEMPAT: { tipeLayanan: 'MAKAN_DI_TEMPAT', jumlahPesanan: 0, pendapatan: 0 },
      BAWA_PULANG: { tipeLayanan: 'BAWA_PULANG', jumlahPesanan: 0, pendapatan: 0 }
    };
    const menuAgg = new Map();
    const dailyAgg = new Map(eachDate(from, to).map((d) => [d, { tanggal: d, jumlahPesanan: 0, pendapatan: 0 }]));

    for (const o of orders) {
      const p = paymentOf(o);
      const paid = o.status !== 'DIBATALKAN' && p;
      const d = dateKeyOf(o.waktuPesan);
      if (dailyAgg.has(d)) {
        dailyAgg.get(d).jumlahPesanan += 1;
        if (paid) dailyAgg.get(d).pendapatan += p.totalBayar;
      }
      if (o.status === 'DIBATALKAN') continue;
      const l = layananAgg[o.tipeLayanan];
      if (l) {
        l.jumlahPesanan += 1;
        if (paid) l.pendapatan += p.totalBayar;
      }
      if (paid) {
        const m = metodeAgg[p.jenis];
        if (m) {
          m.jumlahTransaksi += 1;
          m.total += p.totalBayar;
        }
      }
      for (const it of o.items) {
        const cur = menuAgg.get(it.namaMenu) || { namaMenu: it.namaMenu, jenis: it.jenis, jumlahTerjual: 0, pendapatan: 0 };
        cur.jumlahTerjual += it.jumlah;
        cur.pendapatan += it.subtotal;
        menuAgg.set(it.namaMenu, cur);
      }
    }

    const topMenus = [...menuAgg.values()]
      .sort((a, b) => b.jumlahTerjual - a.jumlahTerjual || b.pendapatan - a.pendapatan)
      .slice(0, 5);

    return {
      mode: 'analitik',
      from,
      to,
      ringkasan: summary,
      byPaymentMethod: Object.values(metodeAgg),
      byServiceType: Object.values(layananAgg),
      topMenus,
      daily: [...dailyAgg.values()],
      daftarPesanan
    };
  }

  // FR-REP-01 (laporan ringkas) / FR-REP-02 (laporan analitik)
  router.get('/api/reports/sales', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const analytic = config.isEnabled('laporanAnalitik');
    if (!analytic) requireFeature(ctx, 'laporanRingkas');
    const { from, to } = parseRange(ctx, req.query, { singleDate: !analytic });
    sendJson(res, 200, buildReport(from, to, { analytic }));
  });

  // FR-REP-03: ekspor CSV (hanya pada konfigurasi dengan Laporan Analitik)
  router.get('/api/reports/sales.csv', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    requireFeature(ctx, 'laporanAnalitik');
    const { from, to } = parseRange(ctx, req.query, { singleDate: false });
    const report = buildReport(from, to, { analytic: true });
    const dbData = db();
    const header = ['no_pesanan', 'waktu_pesan', 'tipe_layanan', 'status', 'pelanggan', 'meja', 'subtotal', 'diskon', 'total_harga', 'kode_promo', 'metode_bayar', 'total_bayar'];
    const lines = [header.join(',')];
    for (const o of report.daftarPesanan) {
      const payment = dbData.payments.find((p) => p.pesananId === o.id);
      lines.push([
        o.noPesanan,
        o.waktuPesan,
        o.tipeLayanan,
        o.status,
        o.pelangganNama || '',
        o.mejaNo || '',
        o.subtotal,
        o.diskon,
        o.totalHarga,
        o.kodePromo || '',
        payment ? payment.jenis : '',
        payment ? payment.totalBayar : 0
      ].map(csvCell).join(','));
    }
    const csv = lines.join('\r\n') + '\r\n';
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="laporan-penjualan-${from}-${to}.csv"`,
      'Content-Length': Buffer.byteLength(csv),
      'Cache-Control': 'no-store'
    });
    res.end(csv);
  });
}
