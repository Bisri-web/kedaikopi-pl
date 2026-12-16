import { badRequest, conflict, notFound } from '../lib/errors.mjs';
import { sendJson } from '../lib/http.mjs';
import { isValidDateKey, toInt, todayKey } from '../lib/util.mjs';
import { currentUser, only, requireFeature } from '../core/guards.mjs';

const FEATURE = 'promosiDiskon';
const JENIS_DISKON = ['PERSENTASE', 'NOMINAL'];

function typeFeature(jenis) {
  return jenis === 'PERSENTASE' ? 'diskonPersentase' : 'diskonNominal';
}

export function register(router, ctx) {
  const { store, config } = ctx;
  const db = () => store.data;

  function validatePromo(body, existing = null) {
    requireFeature(ctx, FEATURE);
    const src = existing ? { ...existing, ...body } : { ...body };
    const kodePromo = String(src.kodePromo ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{3,20}$/.test(kodePromo)) {
      throw badRequest('INVALID_PROMO_CODE', 'Kode promo 3-20 karakter berupa huruf, angka, atau tanda hubung');
    }
    if (db().promotions.some((p) => p.kodePromo === kodePromo && (!existing || p.id !== existing.id))) {
      throw conflict('PROMO_CODE_TAKEN', `Kode promo ${kodePromo} sudah digunakan`);
    }
    const namaPromo = String(src.namaPromo ?? '').trim();
    if (!namaPromo || namaPromo.length > 80) throw badRequest('INVALID_PROMO_NAME', 'Nama promo wajib diisi (maksimal 80 karakter)');
    if (!JENIS_DISKON.includes(src.jenisDiskon)) {
      throw badRequest('INVALID_DISCOUNT_TYPE', 'Jenis diskon harus PERSENTASE atau NOMINAL');
    }
    requireFeature(ctx, typeFeature(src.jenisDiskon));
    const nilaiDiskon = toInt(src.nilaiDiskon);
    if (!Number.isInteger(nilaiDiskon) || nilaiDiskon <= 0) {
      throw badRequest('INVALID_DISCOUNT_VALUE', 'Nilai diskon harus bilangan bulat lebih dari 0');
    }
    if (src.jenisDiskon === 'PERSENTASE' && nilaiDiskon > 100) {
      throw badRequest('INVALID_DISCOUNT_VALUE', 'Diskon persentase maksimal 100');
    }
    if (src.jenisDiskon === 'NOMINAL' && nilaiDiskon > 100000000) {
      throw badRequest('INVALID_DISCOUNT_VALUE', 'Diskon nominal terlalu besar');
    }
    if (!isValidDateKey(src.tanggalMulai) || !isValidDateKey(src.tanggalAkhir)) {
      throw badRequest('INVALID_DATE', 'Tanggal mulai dan akhir harus berformat YYYY-MM-DD');
    }
    if (src.tanggalAkhir < src.tanggalMulai) {
      throw badRequest('INVALID_DATE_RANGE', 'Tanggal akhir tidak boleh sebelum tanggal mulai');
    }
    if (src.aktif !== undefined && typeof src.aktif !== 'boolean') {
      throw badRequest('INVALID_ACTIVE', 'Nilai aktif harus boolean');
    }
    return {
      kodePromo,
      namaPromo,
      jenisDiskon: src.jenisDiskon,
      nilaiDiskon,
      tanggalMulai: src.tanggalMulai,
      tanggalAkhir: src.tanggalAkhir,
      aktif: src.aktif === undefined ? (existing ? existing.aktif : true) : src.aktif
    };
  }

  router.get('/api/promotions', (req, res) => {
    currentUser(req);
    requireFeature(ctx, FEATURE);
    const today = todayKey();
    const promos = db().promotions
      .slice()
      .sort((a, b) => b.id - a.id)
      .map((p) => ({
        ...p,
        sedangBerlaku: p.aktif && today >= p.tanggalMulai && today <= p.tanggalAkhir,
        jenisTersedia: config.isEnabled(typeFeature(p.jenisDiskon))
      }));
    sendJson(res, 200, promos);
  });

  router.post('/api/promotions', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const data = validatePromo(req.body || {});
    const promo = { id: store.nextId('promotions'), ...data };
    db().promotions.push(promo);
    store.save();
    sendJson(res, 201, promo);
  });

  router.patch('/api/promotions/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    const promo = db().promotions.find((p) => p.id === Number(req.params.id));
    if (!promo) throw notFound('PROMO_NOT_FOUND', 'Promosi tidak ditemukan');
    Object.assign(promo, validatePromo(req.body || {}, promo));
    store.save();
    sendJson(res, 200, promo);
  });

  router.delete('/api/promotions/:id', (req, res) => {
    const user = currentUser(req);
    only(user, 'PEMILIK');
    requireFeature(ctx, FEATURE);
    const idx = db().promotions.findIndex((p) => p.id === Number(req.params.id));
    if (idx === -1) throw notFound('PROMO_NOT_FOUND', 'Promosi tidak ditemukan');
    db().promotions.splice(idx, 1);
    store.save();
    sendJson(res, 200, { ok: true });
  });

  // Service untuk modul pemesanan (hanya terdaftar bila fitur aktif).
  if (config.isEnabled(FEATURE)) {
    ctx.services.promotions = {
      applyPromo({ kodePromo, subtotal }) {
        const code = String(kodePromo).trim().toUpperCase();
        const promo = db().promotions.find((p) => p.kodePromo === code);
        if (!promo) throw badRequest('PROMO_NOT_FOUND', `Kode promo "${code}" tidak ditemukan`);
        if (!promo.aktif) throw badRequest('PROMO_INACTIVE', `Kode promo "${code}" sedang tidak aktif`);
        const today = todayKey();
        if (today < promo.tanggalMulai) throw badRequest('PROMO_NOT_STARTED', `Kode promo "${code}" baru berlaku mulai ${promo.tanggalMulai}`);
        if (today > promo.tanggalAkhir) throw badRequest('PROMO_EXPIRED', `Kode promo "${code}" sudah kedaluwarsa`);
        if (!config.isEnabled(typeFeature(promo.jenisDiskon))) {
          throw badRequest('PROMO_TYPE_NOT_ACTIVE', `Jenis diskon ${promo.jenisDiskon} tidak aktif pada produk ini`);
        }
        const diskon = promo.jenisDiskon === 'PERSENTASE'
          ? Math.floor((subtotal * promo.nilaiDiskon) / 100)
          : Math.min(promo.nilaiDiskon, subtotal);
        return { promo, diskon };
      }
    };
  }
}
