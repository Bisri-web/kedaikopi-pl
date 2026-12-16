import { api } from '../api.js';
import { esc, fmtRp, fmtNum, roleLabel, statusBadge, layananShort, timeAgo, todayKey, emptyState, toastError } from '../ui.js';

const ACTIVE = ['DITERIMA', 'DISIAPKAN', 'SIAP', 'DISAJIKAN'];

export async function render(container, ctx) {
  const { config, user } = ctx;
  const has = (f) => config.features.includes(f);
  const role = user.peran;
  const dateKeyOf = (iso) => new Date(Date.parse(iso) + 7 * 3600 * 1000).toISOString().slice(0, 10);
  const today = todayKey();

  container.innerHTML = `<div class="boot">Memuat dasbor…</div>`;
  try {
    const requests = [api('/orders'), api('/tables')];
    const wantLowStock = has('pelacakanStok') && role === 'PEMILIK';
    const wantReport = role === 'PEMILIK';
    const tasks = [
      api('/orders'),
      api('/tables'),
      wantLowStock ? api('/ingredients') : Promise.resolve([]),
      wantReport
        ? api(has('laporanAnalitik') ? `/reports/sales?from=${today}&to=${today}` : `/reports/sales?tanggal=${today}`)
        : Promise.resolve(null)
    ];
    void requests;
    const [orders, tables, ingredients, report] = await Promise.all(tasks);

    const activeOrders = orders.filter((o) => ACTIVE.includes(o.status)).sort((a, b) => a.waktuPesan.localeCompare(b.waktuPesan));
    const todayOrders = orders.filter((o) => dateKeyOf(o.waktuPesan) === today);
    const occupied = tables.filter((t) => t.status === 'TERISI').length;
    const lowStock = ingredients.filter((i) => i.menipis);

    const actions = [];
    if (has('pemesanan') && ['PRAMUSAJI', 'KASIR', 'PEMILIK'].includes(role)) actions.push(['#/order-new', '＋ Pesan Baru', 'btn-primary']);
    if (has('penyiapanPesanan')) actions.push(['#/prep', '🍳 Papan Penyiapan', '']);
    if (has('pemesanan') && ['PRAMUSAJI', 'KASIR', 'PEMILIK'].includes(role)) actions.push(['#/orders', '🧾 Daftar Pesanan', '']);
    if (role === 'PEMILIK') actions.push(['#/reports', '📊 Laporan', '']);

    const stats = [];
    stats.push({ label: 'Pesanan aktif', value: fmtNum(activeOrders.length), sub: 'Belum selesai / dibatalkan', ico: '🧾' });
    stats.push({ label: 'Meja terisi', value: `${occupied}/${tables.length}`, sub: 'Status meja saat ini', ico: '🪑' });
    stats.push({ label: 'Pesanan hari ini', value: fmtNum(todayOrders.length), sub: 'Termasuk yang dibatalkan', ico: '📅' });
    if (report && report.ringkasan) {
      stats.push({ label: 'Pendapatan hari ini', value: fmtRp(report.ringkasan.pendapatan), sub: 'Pesanan lunas hari ini', ico: '💰' });
    } else if (has('pelacakanStok')) {
      stats.push({ label: 'Bahan menipis', value: fmtNum(lowStock.length), sub: 'Stok ≤ stok minimum', ico: '📦' });
    }

    container.innerHTML = `
      <div class="stack">
        <div class="page-head">
          <div>
            <h1>Halo, ${esc(user.nama)} 👋</h1>
            <p>Anda masuk sebagai <strong>${esc(roleLabel(role))}</strong> di <strong>${esc(config.name)}</strong>. ${esc(config.tagline)}.</p>
          </div>
          <div class="page-actions">
            ${actions.map(([href, label, cls]) => `<a class="btn ${cls}" href="${href}">${label}</a>`).join('')}
          </div>
        </div>

        ${lowStock.length > 0 ? `<div class="alert alert-warn">⚠️ <div><strong>Peringatan stok menipis:</strong> ${lowStock.map((i) => `${esc(i.namaBahan)} (${fmtNum(i.stok)} ${esc(i.satuan)}, min ${fmtNum(i.stokMinimum)})`).join(', ')}. Segera lakukan pembelian bahan.</div></div>` : ''}

        <div class="grid grid-4">
          ${stats.map((s) => `
            <div class="card stat">
              <span class="stat-ico">${s.ico}</span>
              <span class="stat-label">${esc(s.label)}</span>
              <span class="stat-value">${esc(s.value)}</span>
              <span class="stat-sub">${esc(s.sub)}</span>
            </div>`).join('')}
        </div>

        <div class="grid grid-2">
          <div class="card">
            <div class="card-head">
              <h2>Pesanan aktif</h2>
              <span class="badge badge-amber">${activeOrders.length} pesanan</span>
            </div>
            <div class="card-body">
              ${activeOrders.length === 0
                ? emptyState('☕', 'Belum ada pesanan aktif saat ini.')
                : `<div class="order-list">
                    ${activeOrders.slice(0, 6).map((o) => {
                      const items = o.items.map((it) => `${it.jumlah}× ${esc(it.namaMenu)}`).join(', ');
                      return `
                        <div class="card card-pad" style="box-shadow:none">
                          <div class="row" style="gap:.4rem">
                            <strong class="mono">${esc(o.noPesanan)}</strong>
                            ${statusBadge(o.status)}
                            <span class="spacer"></span>
                            <span class="muted small">${esc(timeAgo(o.waktuPesan))}</span>
                          </div>
                          <div class="small muted" style="margin-top:.25rem">
                            ${esc(layananShort(o.tipeLayanan))}${o.meja ? ` • Meja ${esc(o.meja.noMeja)}` : ''}${o.pelanggan ? ` • ${esc(o.pelanggan.nama)}` : ''}
                          </div>
                          <div class="small" style="margin-top:.25rem">${esc(items)}</div>
                        </div>`;
                    }).join('')}
                    ${activeOrders.length > 6 ? `<div class="small muted center">dan ${activeOrders.length - 6} pesanan aktif lainnya</div>` : ''}
                  </div>`}
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <h2>Produk yang sedang berjalan</h2>
              <span class="badge badge-accent">${esc(config.name)}</span>
            </div>
            <div class="card-body">
              <p class="small muted" style="margin-top:0">${esc(config.description)}</p>
              <div class="row" style="gap:.35rem">
                ${config.featureCatalog.filter((f) => f.enabled).map((f) => `<span class="badge badge-green" title="${esc(f.description)}">✓ ${esc(f.name)}</span>`).join('')}
              </div>
              ${has('pelacakanStok') ? `
                <div style="margin-top:1rem">
                  <h3 style="font-size:.9rem;margin-bottom:.4rem">Stok bahan baku</h3>
                  <div class="table-wrap">
                    <table class="table">
                      <thead><tr><th>Bahan</th><th class="right">Stok</th><th class="right">Min.</th><th>Status</th></tr></thead>
                      <tbody>
                        ${ingredients.slice(0, 6).map((i) => `<tr>
                          <td>${esc(i.namaBahan)}</td>
                          <td class="right">${fmtNum(i.stok)} ${esc(i.satuan)}</td>
                          <td class="right">${fmtNum(i.stokMinimum)}</td>
                          <td>${i.menipis ? '<span class="badge badge-red">Menipis</span>' : '<span class="badge badge-green">Aman</span>'}</td>
                        </tr>`).join('')}
                      </tbody>
                    </table>
                  </div>
                </div>` : ''}
            </div>
          </div>
        </div>
      </div>`;
  } catch (err) {
    toastError(err);
    container.innerHTML = `<div class="alert alert-danger">Gagal memuat dasbor: ${esc(err.message)}</div>`;
  }
}
