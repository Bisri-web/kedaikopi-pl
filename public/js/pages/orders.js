import { api } from '../api.js';
import {
  esc, fmtRp, fmtNum, fmtDateTime, fmtTime, statusBadge, layananLabel, openModal, openStruk,
  toast, showFormError, emptyState, todayKey
} from '../ui.js';

const STATUSES = ['DITERIMA', 'DISIAPKAN', 'SIAP', 'DISAJIKAN', 'SELESAI', 'DIBATALKAN'];
const PENYEDIA = ['QRIS', 'Kartu Debit', 'Kartu Kredit', 'GoPay', 'OVO', 'DANA', 'ShopeePay', 'Transfer Bank'];

export async function render(container, ctx) {
  const { config, user } = ctx;
  const has = (f) => config.features.includes(f);
  const role = user.peran;
  const canPay = ['KASIR', 'PEMILIK'].includes(role);
  const canServe = ['PRAMUSAJI', 'KASIR', 'PEMILIK'].includes(role);
  const canComplete = ['KASIR', 'PEMILIK'].includes(role);
  const canCancel = ['PRAMUSAJI', 'KASIR', 'PEMILIK'].includes(role);
  const canCreate = ['PRAMUSAJI', 'KASIR', 'PEMILIK'].includes(role);
  const hasNontunai = has('pembayaranNontunai');
  const hasLoyalty = has('loyalitasPelanggan');
  let orders = [];
  const filter = { status: ctx.query.status || '', tanggal: ctx.query.tanggal || '' };

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Daftar Pesanan</h1>
        <p>Pantau status pesanan, sajikan, selesaikan, batalkan, dan catat pembayaran beserta struk digitalnya.</p>
      </div>
      <div class="page-actions">
        ${canCreate && has('pemesanan') ? '<a class="btn btn-primary" href="#/order-new">＋ Pesan Baru</a>' : ''}
      </div>
    </div>
    <div class="card card-pad" style="margin-bottom:1rem">
      <div class="row">
        <div class="tabs" id="ord-tabs" style="margin-bottom:0">
          <button class="tab ${filter.status === '' ? 'active' : ''}" data-status="">Semua</button>
          ${STATUSES.map((s) => `<button class="tab ${filter.status === s ? 'active' : ''}" data-status="${s}">${statusBadge(s)}</button>`).join('')}
        </div>
        <span class="spacer"></span>
        <input type="date" id="ord-date" value="${esc(filter.tanggal)}" style="max-width:170px" aria-label="Filter tanggal pesanan">
        <button type="button" class="btn btn-sm" id="ord-reset">Reset</button>
        <button type="button" class="btn btn-sm" id="ord-refresh">⟳ Muat ulang</button>
      </div>
    </div>
    <div id="ord-summary" class="small muted" style="margin-bottom:.6rem"></div>
    <div id="ord-list" class="order-list"></div>`;

  const listEl = container.querySelector('#ord-list');
  const summaryEl = container.querySelector('#ord-summary');
  const dateInput = container.querySelector('#ord-date');

  function paint() {
    if (orders.length === 0) {
      summaryEl.textContent = '';
      listEl.innerHTML = `<div class="card">${emptyState('🧾', 'Tidak ada pesanan yang sesuai filter.')}</div>`;
      return;
    }
    const totalNilai = orders.filter((o) => o.status !== 'DIBATALKAN').reduce((s, o) => s + o.totalHarga, 0);
    summaryEl.textContent = `Menampilkan ${orders.length} pesanan${filter.status ? ` berstatus ${filter.status}` : ''}${filter.tanggal ? ` pada ${filter.tanggal}` : ''} • Total nilai pesanan (non-batal): ${fmtRp(totalNilai)}`;
    listEl.innerHTML = orders.map((o) => {
      const p = o.payment;
      const lokasi = o.tipeLayanan === 'MAKAN_DI_TEMPAT'
        ? `Meja ${o.meja ? esc(o.meja.noMeja) : '-'}`
        : 'Bawa pulang';
      const actions = [];
      if (p) actions.push(`<button type="button" class="btn btn-sm" data-action="struk" data-id="${o.id}">🧾 Lihat Struk</button>`);
      if (o.status === 'SIAP' && canServe) actions.push(`<button type="button" class="btn btn-sm btn-soft" data-action="serve" data-id="${o.id}">🍽 Sajikan</button>`);
      if (o.status === 'DISAJIKAN' && canComplete) {
        actions.push(p
          ? `<button type="button" class="btn btn-sm btn-ok" data-action="complete" data-id="${o.id}">✓ Selesaikan</button>`
          : '<button type="button" class="btn btn-sm" disabled title="Pesanan harus dibayar terlebih dahulu">✓ Selesaikan</button>');
      }
      if (canPay && !p && !['DIBATALKAN', 'SELESAI'].includes(o.status)) {
        actions.push(`<button type="button" class="btn btn-sm btn-primary" data-action="pay" data-id="${o.id}">💳 Bayar</button>`);
      }
      if (canCancel && ['DITERIMA', 'DISIAPKAN'].includes(o.status)) {
        actions.push(`<button type="button" class="btn btn-sm btn-danger" data-action="cancel" data-id="${o.id}">Batalkan</button>`);
      }
      return `
        <article class="order-card">
          <div class="order-card-head">
            <span class="order-no mono">${esc(o.noPesanan)}</span>
            ${statusBadge(o.status)}
            <span class="badge badge-accent">${esc(layananLabel(o.tipeLayanan))}</span>
            <span class="small muted">${esc(lokasi)}${o.pelanggan ? ` • ${esc(o.pelanggan.nama)}` : ''}</span>
            <span class="spacer"></span>
            <span class="small muted">${esc(fmtDateTime(o.waktuPesan))}</span>
            <strong>${fmtRp(o.totalHarga)}</strong>
          </div>
          <div class="order-card-body">
            <ul class="order-items">
              ${o.items.map((it) => `
                <li>
                  <span>
                    <strong>${it.jumlah}× ${esc(it.namaMenu)}</strong>
                    ${it.catatanKhusus ? `<span class="oi-note"> — ${esc(it.catatanKhusus)}</span>` : ''}
                    <span class="muted small"> (${fmtRp(it.hargaSatuan)})</span>
                    ${o.status === 'DIBATALKAN' ? '' : ` ${statusBadge(it.statusItem)}`}
                  </span>
                  <span class="nowrap">${fmtRp(it.subtotal)}</span>
                </li>`).join('')}
            </ul>
            ${o.catatan ? `<div class="small muted" style="margin-top:.4rem">Catatan: ${esc(o.catatan)}</div>` : ''}
            <div class="small muted" style="margin-top:.4rem">
              Subtotal ${fmtRp(o.subtotal)}${o.diskon > 0 ? ` • Diskon${o.kodePromo ? ` (${esc(o.kodePromo)})` : ''} -${fmtRp(o.diskon)}` : ''} • Oleh ${esc(o.pramusajiNama || '-')}
            </div>
            ${o.status === 'DIBATALKAN' ? `<div class="small" style="color:var(--danger);margin-top:.3rem">Alasan pembatalan: ${esc(o.alasanPembatalan || '-')}</div>` : ''}
          </div>
          <div class="order-card-foot">
            ${p
              ? `<span class="badge badge-green">Lunas • ${p.jenis === 'TUNAI' ? 'Tunai' : 'Nontunai'} • ${esc(p.noStruk)}</span>
                 ${p.poinDiperoleh > 0 ? `<span class="badge badge-accent">+${p.poinDiperoleh} poin</span>` : ''}
                 ${p.poinDipakai > 0 ? `<span class="badge badge-accent">-${p.poinDipakai} poin</span>` : ''}`
              : o.status === 'DIBATALKAN'
                ? '<span class="badge badge-red">Dibatalkan</span>'
                : '<span class="badge badge-amber">Belum dibayar</span>'}
            <span class="spacer"></span>
            <div class="row" style="gap:.4rem">${actions.join('')}</div>
          </div>
        </article>`;
    }).join('');
  }

  async function load() {
    const params = new URLSearchParams();
    if (filter.status) params.set('status', filter.status);
    if (filter.tanggal) params.set('tanggal', filter.tanggal);
    const qs = params.toString();
    try {
      orders = await api(`/orders${qs ? `?${qs}` : ''}`);
      paint();
    } catch (err) {
      listEl.innerHTML = `<div class="alert alert-danger">Gagal memuat pesanan: ${esc(err.message)}</div>`;
    }
  }

  // ---------- Modal pembayaran (FR-PAY-01..03, FR-LOY-01..02) ----------
  function openPaymentModal(order) {
    const pelanggan = order.pelanggan;
    const loyaltyActive = hasLoyalty && Boolean(pelanggan);
    const saldo = pelanggan ? pelanggan.poinLoyalitas : 0;
    const maxPoin = loyaltyActive ? Math.min(saldo, Math.floor((order.totalHarga * 0.5) / 100)) : 0;

    openModal({
      title: `Pembayaran ${order.noPesanan}`,
      wide: true,
      body: `
        <form id="pay-form" novalidate>
          <div class="form-error" role="alert"></div>
          <div class="card card-pad" style="background:var(--bg);box-shadow:none;margin-bottom:.9rem">
            <div class="row" style="gap:.4rem">
              <span class="badge badge-accent">${esc(layananLabel(order.tipeLayanan))}</span>
              ${order.meja ? `<span class="badge">Meja ${esc(order.meja.noMeja)}</span>` : ''}
              ${pelanggan ? `<span class="badge">${esc(pelanggan.nama)}</span>` : ''}
            </div>
            <div class="small muted" style="margin-top:.4rem">${order.items.map((it) => `${it.jumlah}× ${esc(it.namaMenu)} (${fmtRp(it.subtotal)})`).join(' • ')}</div>
            <div class="totals" style="margin-top:.5rem">
              <div class="t-row"><span>Subtotal</span><span>${fmtRp(order.subtotal)}</span></div>
              ${order.diskon > 0 ? `<div class="t-row" style="color:var(--ok)"><span>Diskon promo${order.kodePromo ? ` (${esc(order.kodePromo)})` : ''}</span><span>-${fmtRp(order.diskon)}</span></div>` : ''}
              <div class="t-row"><span>Total Harga</span><span><strong>${fmtRp(order.totalHarga)}</strong></span></div>
            </div>
          </div>

          ${loyaltyActive ? `
            <div class="card card-pad" style="box-shadow:none;margin-bottom:.9rem;border-style:dashed">
              <div class="row" style="margin-bottom:.4rem">
                <strong>⭐ Poin Loyalitas</strong>
                <span class="spacer"></span>
                <span class="small">Saldo: <strong>${fmtNum(saldo)} poin</strong> (1 poin = Rp100)</span>
              </div>
              <div class="row" style="align-items:flex-end">
                <div class="field" style="margin-bottom:0;flex:1 1 160px">
                  <label for="pm-poin">Tukar poin (maks. ${fmtNum(maxPoin)} poin / 50% total harga)</label>
                  <input id="pm-poin" type="number" min="0" max="${maxPoin}" step="1" value="0">
                </div>
                <button type="button" class="btn btn-sm" id="pm-max-poin" ${maxPoin === 0 ? 'disabled' : ''}>Pakai maksimal</button>
              </div>
              <div class="hint" style="margin-top:.35rem">Poin yang diperoleh dihitung dari total bayar setelah potongan: <strong id="pm-earn">0</strong> poin.</div>
            </div>` : ''}

          <div class="field">
            <label for="pm-jenis">Metode pembayaran</label>
            <select id="pm-jenis">
              <option value="TUNAI">Tunai</option>
              ${hasNontunai ? '<option value="NONTUNAI">Nontunai (QRIS / kartu / dompet digital)</option>' : ''}
            </select>
          </div>

          <div id="pm-tunai">
            <div class="field-row">
              <div class="field">
                <label for="pm-uang">Uang diterima (Rp)</label>
                <input id="pm-uang" type="number" min="0" step="1000" placeholder="contoh: 50000" inputmode="numeric">
              </div>
              <div class="field">
                <label>Kembalian</label>
                <div class="card card-pad" style="box-shadow:none;background:var(--bg);font-weight:700;font-size:1.05rem" id="pm-kembalian">—</div>
              </div>
            </div>
            <div class="row" id="pm-quick" style="gap:.35rem;margin-bottom:.7rem"></div>
          </div>

          <div id="pm-nontunai" class="hidden">
            <div class="field-row">
              <div class="field">
                <label for="pm-penyedia">Penyedia layanan</label>
                <select id="pm-penyedia">${PENYEDIA.map((x) => `<option value="${x}">${x}</option>`).join('')}</select>
              </div>
              <div class="field">
                <label for="pm-ref">Nomor referensi</label>
                <input id="pm-ref" type="text" maxlength="64" placeholder="contoh: QRIS-REF-000123">
              </div>
            </div>
          </div>

          <div class="totals" style="border-top:1px solid var(--line);margin-top:.4rem">
            <div class="t-row" id="pm-potongan-row" ${loyaltyActive ? '' : 'style="display:none"'}><span>Potongan poin</span><span id="pm-potongan">-Rp0</span></div>
            <div class="t-row t-grand"><span>Total Bayar</span><span id="pm-total">${fmtRp(order.totalHarga)}</span></div>
          </div>

          <div class="modal-actions">
            <button type="button" class="btn" data-cancel>Batal</button>
            <button type="submit" class="btn btn-primary" id="pm-submit">Konfirmasi Pembayaran</button>
          </div>
        </form>`,
      onMount(body, close) {
        const form = body.querySelector('#pay-form');
        const jenisSel = form.querySelector('#pm-jenis');
        const uangInput = form.querySelector('#pm-uang');
        const poinInput = form.querySelector('#pm-poin');
        const tunaiBox = form.querySelector('#pm-tunai');
        const nontunaiBox = form.querySelector('#pm-nontunai');

        const poinDipakai = () => {
          if (!poinInput) return 0;
          const v = Math.floor(Number(poinInput.value) || 0);
          return Math.max(0, Math.min(v, maxPoin));
        };
        const recalc = () => {
          const poin = poinDipakai();
          const potongan = poin * 100;
          const totalBayar = Math.max(0, order.totalHarga - potongan);
          form.querySelector('#pm-total').textContent = fmtRp(totalBayar);
          form.querySelector('#pm-potongan').textContent = `-${fmtRp(potongan)} (${fmtNum(poin)} poin)`;
          if (loyaltyActive) form.querySelector('#pm-earn').textContent = fmtNum(Math.floor(totalBayar / 10000));
          if (jenisSel.value === 'TUNAI') {
            const uang = Math.floor(Number(uangInput.value) || 0);
            const k = form.querySelector('#pm-kembalian');
            k.textContent = uangInput.value === '' ? '—' : (uang >= totalBayar ? fmtRp(uang - totalBayar) : 'Uang belum cukup');
            k.style.color = uangInput.value !== '' && uang < totalBayar ? 'var(--danger)' : '';
          }
          // Tombol nominal cepat.
          const quick = form.querySelector('#pm-quick');
          const nominal = [...new Set([totalBayar, 20000, 50000, 100000].filter((n) => n > 0))].filter((n) => n >= totalBayar).sort((a, b) => a - b).slice(0, 4);
          if (nominal.length === 0 || nominal[0] > totalBayar) nominal.unshift(totalBayar);
          quick.innerHTML = nominal.map((n) => `<button type="button" class="btn btn-sm" data-nominal="${n}">${n === totalBayar ? `Uang pas (${fmtRp(n)})` : fmtRp(n)}</button>`).join('');
        };

        jenisSel.addEventListener('change', () => {
          const tunai = jenisSel.value === 'TUNAI';
          tunaiBox.classList.toggle('hidden', !tunai);
          nontunaiBox.classList.toggle('hidden', tunai);
          recalc();
        });
        uangInput.addEventListener('input', recalc);
        if (poinInput) poinInput.addEventListener('input', recalc);
        const maxBtn = form.querySelector('#pm-max-poin');
        if (maxBtn) {
          maxBtn.addEventListener('click', () => { poinInput.value = String(maxPoin); recalc(); });
        }
        form.querySelector('#pm-quick').addEventListener('click', (e) => {
          const b = e.target.closest('[data-nominal]');
          if (!b) return;
          uangInput.value = b.dataset.nominal;
          recalc();
        });
        form.querySelector('[data-cancel]').addEventListener('click', close);

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const jenis = jenisSel.value;
          const payload = { jenis };
          if (jenis === 'TUNAI') payload.uangDiterima = Number(uangInput.value);
          else {
            payload.penyediaLayanan = form.querySelector('#pm-penyedia').value;
            payload.noReferensi = form.querySelector('#pm-ref').value.trim();
          }
          if (loyaltyActive) payload.poinDipakai = poinDipakai();
          if (jenis === 'TUNAI' && uangInput.value === '') {
            showFormError(form, { message: 'Uang diterima wajib diisi.' });
            return;
          }
          const btn = form.querySelector('#pm-submit');
          btn.disabled = true;
          btn.textContent = 'Memproses…';
          try {
            const data = await api(`/orders/${order.id}/payments`, { method: 'POST', body: payload });
            close();
            toast(`Pembayaran berhasil • Struk ${data.payment.noStruk}`, 'ok');
            await load();
            openStruk(data.struk);
          } catch (err) {
            showFormError(form, err);
            btn.disabled = false;
            btn.textContent = 'Konfirmasi Pembayaran';
          }
        });

        recalc();
        if (jenisSel.value === 'TUNAI') uangInput.focus();
      }
    });
  }

  function openCancelModal(order) {
    openModal({
      title: `Batalkan Pesanan ${order.noPesanan}`,
      body: `
        <form id="cancel-form" novalidate>
          <div class="form-error" role="alert"></div>
          <p class="small" style="margin-top:0">Pesanan berstatus <strong>${esc(order.status)}</strong> akan dibatalkan, meja (jika ada) dikosongkan, dan pesanan tidak dihitung dalam laporan pendapatan.</p>
          <div class="field">
            <label for="cf-alasan">Alasan pembatalan</label>
            <textarea id="cf-alasan" maxlength="200" placeholder="contoh: pelanggan membatalkan pesanan" required></textarea>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn" data-cancel>Tembali</button>
            <button type="submit" class="btn btn-danger">Batalkan Pesanan</button>
          </div>
        </form>`,
      onMount(body, close) {
        const form = body.querySelector('#cancel-form');
        form.querySelector('[data-cancel]').addEventListener('click', close);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            await api(`/orders/${order.id}/status`, { method: 'POST', body: { status: 'DIBATALKAN', alasan: form.querySelector('#cf-alasan').value.trim() } });
            close();
            toast(`Pesanan ${order.noPesanan} dibatalkan.`, 'ok');
            await load();
          } catch (err) {
            showFormError(form, err);
            btn.disabled = false;
          }
        });
      }
    });
  }

  // ---------- Aksi pada daftar ----------
  listEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const order = orders.find((o) => o.id === Number(btn.dataset.id));
    if (!order) return;
    const action = btn.dataset.action;
    if (action === 'pay') { openPaymentModal(order); return; }
    if (action === 'cancel') { openCancelModal(order); return; }
    if (action === 'struk') {
      try { openStruk(await api(`/orders/${order.id}/struk`)); } catch (err) { toast(err.message, 'error'); }
      return;
    }
    if (action === 'serve' || action === 'complete') {
      btn.disabled = true;
      try {
        await api(`/orders/${order.id}/status`, { method: 'POST', body: { status: action === 'serve' ? 'DISAJIKAN' : 'SELESAI' } });
        toast(action === 'serve' ? `Pesanan ${order.noPesanan} disajikan.` : `Pesanan ${order.noPesanan} selesai.`, 'ok');
      } catch (err) {
        toast(err.message, 'error');
      }
      await load();
    }
  });

  container.querySelector('#ord-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab) return;
    container.querySelectorAll('#ord-tabs .tab').forEach((t) => t.classList.toggle('active', t === tab));
    filter.status = tab.dataset.status;
    load();
  });
  dateInput.addEventListener('change', () => { filter.tanggal = dateInput.value; load(); });
  container.querySelector('#ord-reset').addEventListener('click', () => {
    filter.status = '';
    filter.tanggal = '';
    dateInput.value = '';
    container.querySelectorAll('#ord-tabs .tab').forEach((t) => t.classList.toggle('active', t.dataset.status === ''));
    load();
  });
  container.querySelector('#ord-refresh').addEventListener('click', load);

  void fmtTime;
  void todayKey;
  await load();
}
