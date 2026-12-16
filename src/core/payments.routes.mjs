import { badRequest, conflict, notFound } from '../lib/errors.mjs';
import { sendJson } from '../lib/http.mjs';
import { compactDate, dateKeyOf, isoNow, toInt } from '../lib/util.mjs';
import { currentUser, only, requireFeature } from './guards.mjs';
import { buildStruk, enrichOrder } from './views.mjs';

function nextReceiptNumber(db, dateKey) {
  let seq = 1;
  let candidate;
  do {
    candidate = `STR-${compactDate(dateKey)}-${String(seq).padStart(3, '0')}`;
    seq += 1;
  } while (db.payments.some((p) => p.noStruk === candidate));
  return candidate;
}

export function registerPaymentRoutes(router, ctx) {
  const { store } = ctx;
  const db = () => store.data;

  // FR-PAY-01, FR-PAY-02, FR-PAY-03, FR-LOY-01, FR-LOY-02
  router.post('/api/orders/:id/payments', (req, res) => {
    const user = currentUser(req);
    only(user, 'KASIR', 'PEMILIK');
    const order = db().orders.find((o) => o.id === Number(req.params.id));
    if (!order) throw notFound('ORDER_NOT_FOUND', 'Pesanan tidak ditemukan');
    if (order.status === 'DIBATALKAN') throw conflict('ORDER_CANCELLED', 'Pesanan yang dibatalkan tidak dapat dibayar');
    if (db().payments.some((p) => p.pesananId === order.id)) {
      throw conflict('ORDER_ALREADY_PAID', 'Pesanan sudah memiliki pembayaran');
    }

    const b = req.body || {};
    const jenis = b.jenis;
    if (!['TUNAI', 'NONTUNAI'].includes(jenis)) {
      throw badRequest('INVALID_PAYMENT_TYPE', 'Jenis pembayaran harus TUNAI atau NONTUNAI');
    }
    if (jenis === 'NONTUNAI') requireFeature(ctx, 'pembayaranNontunai');

    // Loyalty (opsional)
    let poinDipakai = 0;
    let potonganPoin = 0;
    const pelanggan = order.pelangganId ? db().customers.find((c) => c.id === order.pelangganId) : null;
    if (b.poinDipakai !== undefined && b.poinDipakai !== null && b.poinDipakai !== '') {
      const val = toInt(b.poinDipakai);
      if (!Number.isInteger(val) || val < 0) throw badRequest('INVALID_POINTS', 'Jumlah poin yang ditukarkan harus bilangan bulat >= 0');
      if (val > 0) {
        if (!ctx.services.loyalty || !pelanggan) {
          throw badRequest('LOYALTY_NOT_APPLICABLE', 'Poin loyalitas tidak dapat ditukarkan untuk pesanan ini');
        }
        const quote = ctx.services.loyalty.quote({ pelanggan, totalHarga: order.totalHarga, poinDipakai: val });
        poinDipakai = quote.poinDipakai;
        potonganPoin = quote.potonganPoin;
      }
    }
    const totalBayar = order.totalHarga - potonganPoin;

    let uangDiterima = null;
    let kembalian = null;
    let penyediaLayanan = null;
    let noReferensi = null;

    if (jenis === 'TUNAI') {
      uangDiterima = toInt(b.uangDiterima);
      if (!Number.isInteger(uangDiterima) || uangDiterima < 0) {
        throw badRequest('INVALID_CASH', 'Uang diterima harus berupa bilangan bulat rupiah');
      }
      if (uangDiterima < totalBayar) {
        throw badRequest('INSUFFICIENT_CASH', `Uang diterima kurang dari total bayar (Rp${totalBayar.toLocaleString('id-ID')})`);
      }
      kembalian = uangDiterima - totalBayar;
    } else {
      penyediaLayanan = String(b.penyediaLayanan ?? '').trim();
      noReferensi = String(b.noReferensi ?? '').trim();
      if (penyediaLayanan.length < 2 || penyediaLayanan.length > 50) {
        throw badRequest('INVALID_PROVIDER', 'Penyedia layanan wajib diisi (2-50 karakter)');
      }
      if (noReferensi.length < 2 || noReferensi.length > 64) {
        throw badRequest('INVALID_REFERENCE', 'Nomor referensi wajib diisi (2-64 karakter)');
      }
    }

    const waktuBayar = isoNow();
    const poinDiperoleh = (ctx.services.loyalty && pelanggan) ? ctx.services.loyalty.poinUntuk(totalBayar) : 0;
    const payment = {
      id: store.nextId('payments'),
      pesananId: order.id,
      noStruk: nextReceiptNumber(db(), dateKeyOf(waktuBayar)),
      waktuBayar,
      jenis,
      totalHarga: order.totalHarga,
      potonganPoin,
      totalBayar,
      poinDipakai,
      poinDiperoleh,
      uangDiterima,
      kembalian,
      penyediaLayanan,
      noReferensi,
      kasirId: user.id
    };
    db().payments.push(payment);
    if (ctx.services.loyalty && pelanggan && (poinDipakai > 0 || poinDiperoleh > 0)) {
      ctx.services.loyalty.commit({
        pelangganId: pelanggan.id,
        pesananId: order.id,
        noPesanan: order.noPesanan,
        poinDipakai,
        poinDiperoleh,
        waktu: waktuBayar
      });
    }
    store.save();
    sendJson(res, 201, { payment, struk: buildStruk(ctx, order, payment), order: enrichOrder(ctx, order) });
  });

  router.get('/api/orders/:id/payments', (req, res) => {
    currentUser(req);
    const order = db().orders.find((o) => o.id === Number(req.params.id));
    if (!order) throw notFound('ORDER_NOT_FOUND', 'Pesanan tidak ditemukan');
    const payment = db().payments.find((p) => p.pesananId === order.id);
    if (!payment) throw notFound('PAYMENT_NOT_FOUND', 'Pesanan belum memiliki pembayaran');
    sendJson(res, 200, { payment, struk: buildStruk(ctx, order, payment) });
  });

  // FR-PAY-02: struk digital
  router.get('/api/orders/:id/struk', (req, res) => {
    currentUser(req);
    const order = db().orders.find((o) => o.id === Number(req.params.id));
    if (!order) throw notFound('ORDER_NOT_FOUND', 'Pesanan tidak ditemukan');
    const payment = db().payments.find((p) => p.pesananId === order.id);
    if (!payment) throw notFound('PAYMENT_NOT_FOUND', 'Pesanan belum memiliki pembayaran');
    sendJson(res, 200, buildStruk(ctx, order, payment));
  });
}
