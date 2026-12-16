import { api } from '../api.js';
import {
  esc, fmtRp, fmtNum, fmtDateKey, fmtDateTime, statusBadge, layananLabel, todayKey, addDaysKey, toast, emptyState
} from '../ui.js';

export async function render(container, ctx) {
  const { config } = ctx;
  const analytic = config.features.includes('laporanAnalitik');
  const today = todayKey();
  let from = addDaysKey(today, -6);
  let to = today;
  let tanggal = today;
  let report = null;

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>${analytic ? 'Laporan Penjualan Analitik' : 'Laporan Penjualan Ringkas'}</h1>
        <p>${analytic
          ? 'Laporan rentang tanggal dengan rincian metode bayar, tipe layanan, menu terlaris, tren harian, dan ekspor CSV.'
          : 'Ringkasan penjualan harian: jumlah pesanan, pesanan batal, pendapatan, total diskon, dan daftar pesanan.'}</p>
      </div>
    </div>
    <div class="card card-pad" style="margin-bottom:1rem">
      <div class="row" id="rep-filter">
        ${analytic ? `
          <div class="field" style="margin-bottom:0"><label for="rep-from">Dari tanggal</label><input id="rep-from" type="date" value="${from}"></div>
          <div class="field" style="margin-bottom:0"><label for="rep-to">Sampai tanggal</label><input id="rep-to" type="date" value="${to}"></div>
          <button type="button" class="btn btn-primary" id="rep-show" style="align-self:flex-end">Tampilkan</button>
          <a class="btn" id="rep-csv" href="#" download style="align-self:flex-end">⬇ Unduh CSV</a>
        ` : `
          <div class="field" style="margin-bottom:0"><label for="rep-tanggal">Tanggal laporan</label><input id="rep-tanggal" type="date" value="${tanggal}"></div>
          <button type="button" class="btn btn-primary" id="rep-show" style="align-self:flex-end">Tampilkan</button>
        `}
      </div>
    </div>
    <div id="rep-content"><div class="boot">Memuat laporan…</div></div>`;

  const content = container.querySelector('#rep-content');

  function statCard(label, value, sub, ico) {
    return `<div class="card stat"><span class="stat-ico">${ico}</span><span class="stat-label">${esc(label)}</span><span class="stat-value">${esc(value)}</span><span class="stat-sub">${esc(sub)}</span></div>`;
  }

  function barRow(label, value, max, valueText, alt = false) {
    const pct = max > 0 ? Math.max(1, Math.round((value / max) * 100)) : 0;
    return `
      <div class="bar-row">
        <span>${esc(label)}</span>
        <div class="bar-track"><div class="bar-fill ${alt ? 'alt' : ''}" style="width:${pct}%"></div></div>
        <span class="right"><strong>${esc(valueText)}</strong></span>
      </div>`;
  }

  function orderTable(rows) {
    if (rows.length === 0) return `<div class="card">${emptyState('📄', 'Tidak ada pesanan pada periode ini.')}</div>`;
    return `
      <div class="card">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>No. Pesanan</th><th>Waktu</th><th>Tipe</th><th>Status</th><th>Pelanggan / Meja</th><th class="right">Subtotal</th><th class="right">Diskon</th><th class="right">Total Harga</th><th>Metode</th><th class="right">Total Bayar</th></tr></thead>
            <tbody>
              ${rows.map((o) => `
                <tr>
                  <td class="mono nowrap">${esc(o.noPesanan)}</td>
                  <td class="nowrap small">${esc(fmtDateTime(o.waktuPesan))}</td>
                  <td class="nowrap">${esc(layananLabel(o.tipeLayanan))}</td>
                  <td>${statusBadge(o.status)}</td>
                  <td>${esc(o.pelangganNama || '-')}${o.mejaNo ? ` • Meja ${esc(o.mejaNo)}` : ''}</td>
                  <td class="right nowrap">${fmtRp(o.subtotal)}</td>
                  <td class="right nowrap">${o.diskon > 0 ? `-${fmtRp(o.diskon)}` : '-'}</td>
                  <td class="right nowrap">${fmtRp(o.totalHarga)}</td>
                  <td class="nowrap">${o.metode ? (o.metode === 'TUNAI' ? 'Tunai' : 'Nontunai') : '-'}</td>
                  <td class="right nowrap"><strong>${fmtRp(o.totalBayar)}</strong></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function paint() {
    if (!report) { content.innerHTML = `<div class="card">${emptyState('📊', 'Belum ada data laporan.')}</div>`; return; }
    const r = report.ringkasan;
    const csvLink = container.querySelector('#rep-csv');
    if (csvLink) csvLink.href = `/api/reports/sales.csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;

    const periodLabel = analytic ? `${fmtDateKey(from)} – ${fmtDateKey(to)}` : fmtDateKey(tanggal);
    const summaryCards = [
      statCard('Pendapatan', fmtRp(r.pendapatan), 'Pesanan lunas non-batal', '💰'),
      statCard('Jumlah Pesanan', fmtNum(r.jumlahPesanan), `${fmtNum(r.jumlahPesananLunas)} lunas • ${fmtNum(r.jumlahPesananSelesai)} selesai • ${fmtNum(r.jumlahPesananBatal)} batal`, '🧾'),
      statCard('Total Diskon', fmtRp(r.totalDiskon), 'Diskon promo pada pesanan non-batal', '💸'),
      statCard('Potongan Poin', fmtRp(r.totalPotonganPoin), 'Nilai poin loyalitas yang ditukar', '⭐')
    ].join('');

    let body = `
      <div class="small muted" style="margin-bottom:.5rem">Periode laporan: <strong>${esc(periodLabel)}</strong> • Pendapatan dihitung dari total bayar pesanan non-batal yang telah dibayar dan dikelompokkan berdasarkan tanggal pesanan dibuat.</div>
      <div class="grid grid-4" style="margin-bottom:1rem">${summaryCards}</div>`;

    if (analytic) {
      const maxMetode = Math.max(1, ...report.byPaymentMethod.map((m) => m.total));
      const maxLayanan = Math.max(1, ...report.byServiceType.map((l) => l.pendapatan));
      const maxDaily = Math.max(1, ...report.daily.map((d) => d.pendapatan));
      const maxMenu = Math.max(1, ...report.topMenus.map((m) => m.jumlahTerjual));

      body += `
        <div class="grid grid-2" style="margin-bottom:1rem">
          <div class="card">
            <div class="card-head"><h2>Pendapatan per Metode Pembayaran</h2></div>
            <div class="card-body">
              ${report.byPaymentMethod.map((m, i) => `
                <div style="margin-bottom:.5rem">
                  ${barRow(m.metode === 'TUNAI' ? 'Tunai' : 'Nontunai', m.total, maxMetode, fmtRp(m.total), i > 0)}
                  <div class="small muted" style="margin-top:-.3rem">${fmtNum(m.jumlahTransaksi)} transaksi</div>
                </div>`).join('')}
            </div>
          </div>
          <div class="card">
            <div class="card-head"><h2>Pendapatan per Tipe Layanan</h2></div>
            <div class="card-body">
              ${report.byServiceType.map((l, i) => `
                <div style="margin-bottom:.5rem">
                  ${barRow(layananLabel(l.tipeLayanan), l.pendapatan, maxLayanan, fmtRp(l.pendapatan), i > 0)}
                  <div class="small muted" style="margin-top:-.3rem">${fmtNum(l.jumlahPesanan)} pesanan non-batal</div>
                </div>`).join('')}
            </div>
          </div>
        </div>

        <div class="card" style="margin-bottom:1rem">
          <div class="card-head"><h2>Tren Penjualan Harian</h2><span class="badge">${report.daily.length} hari</span></div>
          <div class="card-body">
            <div class="trend">
              ${report.daily.map((d) => {
                const h = Math.round((d.pendapatan / maxDaily) * 100);
                return `<div class="trend-col" title="${esc(fmtDateKey(d.tanggal))}: ${fmtRp(d.pendapatan)} dari ${d.jumlahPesanan} pesanan">
                  <span>${d.pendapatan > 0 ? esc(fmtRp(d.pendapatan).replace('Rp', '')) : ''}</span>
                  <div class="trend-bar" style="height:${Math.max(2, h)}%"></div>
                  <span>${esc(d.tanggal.slice(8, 10))}/${esc(d.tanggal.slice(5, 7))}</span>
                </div>`;
              }).join('')}
            </div>
          </div>
        </div>

        <div class="grid grid-2" style="margin-bottom:1rem;align-items:start">
          <div class="card">
            <div class="card-head"><h2>5 Menu Terlaris</h2><span class="badge">Berdasarkan jumlah terjual</span></div>
            <div class="card-body">
              ${report.topMenus.length === 0 ? emptyState('🍽', 'Belum ada penjualan menu.') : report.topMenus.map((m, i) => `
                <div style="margin-bottom:.55rem">
                  ${barRow(`${i + 1}. ${m.namaMenu}`, m.jumlahTerjual, maxMenu, `${fmtNum(m.jumlahTerjual)} terjual`, i % 2 === 1)}
                  <div class="small muted" style="margin-top:-.3rem">${m.jenis === 'MINUMAN' ? 'Minuman' : 'Makanan'} • pendapatan ${fmtRp(m.pendapatan)}</div>
                </div>`).join('')}
            </div>
          </div>
          <div class="card">
            <div class="card-head"><h2>Ringkasan Tambahan</h2></div>
            <div class="card-body">
              <div class="totals">
                <div class="t-row"><span>Total subtotal (non-batal)</span><span>${fmtRp(r.totalSubtotal)}</span></div>
                <div class="t-row"><span>Total diskon promo</span><span>-${fmtRp(r.totalDiskon)}</span></div>
                <div class="t-row"><span>Total potongan poin</span><span>-${fmtRp(r.totalPotonganPoin)}</span></div>
                <div class="t-row t-grand"><span>Pendapatan diterima</span><span>${fmtRp(r.pendapatan)}</span></div>
              </div>
              <p class="small muted" style="margin-bottom:0">Ekspor CSV berisi satu baris per pesanan pada periode ini, siap diolah di spreadsheet.</p>
            </div>
          </div>
        </div>`;
    } else {
      body += `
        <div class="grid grid-2" style="margin-bottom:1rem">
          <div class="card">
            <div class="card-head"><h2>Rincian Metode Pembayaran</h2></div>
            <div class="card-body">
              <div class="totals">
                <div class="t-row"><span>💵 Tunai</span><span><strong>${fmtRp(report.rincianTunai)}</strong></span></div>
                <div class="t-row"><span>💳 Nontunai</span><span><strong>${fmtRp(report.rincianNontunai)}</strong></span></div>
                <div class="t-row"><span>Total subtotal (non-batal)</span><span>${fmtRp(r.totalSubtotal)}</span></div>
                <div class="t-row t-grand"><span>Pendapatan</span><span>${fmtRp(r.pendapatan)}</span></div>
              </div>
            </div>
          </div>
          <div class="card">
            <div class="card-head"><h2>Cakupan Laporan</h2></div>
            <div class="card-body small muted">
              <p style="margin-top:0">Laporan Ringkas menampilkan data satu hari berdasarkan tanggal pesanan dibuat. Pesanan berstatus <strong>DIBATALKAN</strong> tidak dihitung dalam pendapatan, diskon, maupun rincian metode pembayaran, tetapi tetap terlihat pada daftar pesanan.</p>
              <p style="margin-bottom:0">Untuk laporan rentang tanggal, menu terlaris, tren harian, dan ekspor CSV, gunakan produk dengan fitur <strong>Laporan Analitik</strong>.</p>
            </div>
          </div>
        </div>`;
    }

    body += `<h2 style="font-size:1.05rem;margin:1.1rem 0 .55rem">Daftar Pesanan (${report.daftarPesanan.length})</h2>${orderTable(report.daftarPesanan)}`;
    content.innerHTML = body;
  }

  async function load() {
    try {
      if (analytic) report = await api(`/reports/sales?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
      else report = await api(`/reports/sales?tanggal=${encodeURIComponent(tanggal)}`);
      paint();
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">Gagal memuat laporan: ${esc(err.message)}</div>`;
      toast(err.message, 'error');
    }
  }

  container.querySelector('#rep-show').addEventListener('click', () => {
    if (analytic) {
      const f = container.querySelector('#rep-from').value;
      const t = container.querySelector('#rep-to').value;
      if (!f || !t) { toast('Isi tanggal awal dan akhir laporan.', 'error'); return; }
      if (f > t) { toast('Tanggal awal tidak boleh setelah tanggal akhir.', 'error'); return; }
      from = f;
      to = t;
    } else {
      const t = container.querySelector('#rep-tanggal').value;
      if (!t) { toast('Isi tanggal laporan.', 'error'); return; }
      tanggal = t;
    }
    load();
  });

  await load();
}
