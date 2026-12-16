import { badRequest } from '../lib/errors.mjs';

const FEATURE = 'loyalitasPelanggan';

export const POIN_RUPIAH = 100;       // 1 poin = Rp100
export const MAKS_PERSEN_TUKAR = 0.5; // maksimal 50% dari total harga
export const RUPIAH_PER_POIN_GAIN = 10000; // 1 poin per Rp10.000 total bayar

/**
 * Modul loyalitas tidak memiliki endpoint sendiri; ia mendaftarkan service
 * yang dipakai modul pembayaran (FR-LOY-01, FR-LOY-02).
 */
export function register(router, ctx) {
  const { store, config } = ctx;
  if (!config.isEnabled(FEATURE)) return;
  const db = () => store.data;

  ctx.services.loyalty = {
    poinUntuk(totalBayar) {
      return Math.floor(totalBayar / RUPIAH_PER_POIN_GAIN);
    },
    quote({ pelanggan, totalHarga, poinDipakai }) {
      if (!pelanggan) throw badRequest('LOYALTY_NOT_APPLICABLE', 'Pesanan tidak terhubung ke pelanggan terdaftar');
      if (poinDipakai > pelanggan.poinLoyalitas) {
        throw badRequest('INSUFFICIENT_POINTS', `Poin pelanggan tidak mencukupi (tersedia ${pelanggan.poinLoyalitas} poin)`);
      }
      const maksPoin = Math.floor((totalHarga * MAKS_PERSEN_TUKAR) / POIN_RUPIAH);
      if (poinDipakai > maksPoin) {
        throw badRequest('POINTS_EXCEED_LIMIT', `Penukaran poin maksimal 50% dari total harga pesanan (maksimal ${maksPoin} poin)`);
      }
      return { poinDipakai, potonganPoin: poinDipakai * POIN_RUPIAH };
    },
    commit({ pelangganId, pesananId, noPesanan, poinDipakai, poinDiperoleh, waktu }) {
      const customer = db().customers.find((c) => c.id === pelangganId);
      if (!customer) return;
      if (poinDipakai > 0) {
        customer.poinLoyalitas -= poinDipakai;
        db().mutations.push({
          id: store.nextId('mutations'),
          pelangganId,
          pesananId,
          perubahan: -poinDipakai,
          keterangan: `Penukaran poin untuk pesanan ${noPesanan}`,
          waktu
        });
      }
      if (poinDiperoleh > 0) {
        customer.poinLoyalitas += poinDiperoleh;
        db().mutations.push({
          id: store.nextId('mutations'),
          pelangganId,
          pesananId,
          perubahan: poinDiperoleh,
          keterangan: `Poin dari pesanan ${noPesanan}`,
          waktu
        });
      }
    }
  };
}
