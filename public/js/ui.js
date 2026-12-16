/** Utilitas UI bersama: format, toast, modal, badge, dan struk digital. */

export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const rpFormatter = new Intl.NumberFormat('id-ID');
export function fmtRp(n) {
  return `Rp${rpFormatter.format(Math.round(Number(n) || 0))}`;
}
export function fmtNum(n) {
  return rpFormatter.format(Number(n) || 0);
}

export function todayKey(date = new Date()) {
  return new Date(date.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}
export function addDaysKey(key, days) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const dateFmt = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
const timeSecFmt = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit' });

export function fmtDateKey(key) {
  if (!key) return '-';
  return dateFmt.format(new Date(`${key}T00:00:00+07:00`));
}
export function fmtDateTime(iso) {
  if (!iso) return '-';
  return `${dateTimeFmt.format(new Date(iso))} WIB`;
}
export function fmtTime(iso) {
  if (!iso) return '-';
  return `${timeFmt.format(new Date(iso))} WIB`;
}
export function fmtClock(date = new Date()) {
  return timeSecFmt.format(date);
}
export function timeAgo(iso) {
  if (!iso) return '';
  const mins = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 1) return 'baru saja';
  if (mins < 60) return `${mins} menit lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return fmtDateTime(iso);
}

export const ROLE_LABEL = {
  PEMILIK: 'Pemilik',
  KASIR: 'Kasir',
  PRAMUSAJI: 'Pramusaji',
  BARISTA: 'Barista',
  STAF_DAPUR: 'Staf Dapur'
};
export function roleLabel(peran) {
  return ROLE_LABEL[peran] || peran;
}

const STATUS_META = {
  DITERIMA: ['Diterima', 'badge-gray'],
  DISIAPKAN: ['Disiapkan', 'badge-amber'],
  SIAP: ['Siap', 'badge-blue'],
  DISAJIKAN: ['Disajikan', 'badge-accent'],
  SELESAI: ['Selesai', 'badge-green'],
  DIBATALKAN: ['Dibatalkan', 'badge-red'],
  MENUNGGU: ['Menunggu', 'badge-gray']
};
export function statusLabel(status) {
  return STATUS_META[status] ? STATUS_META[status][0] : status;
}
export function statusBadge(status) {
  const meta = STATUS_META[status] || [status, 'badge-gray'];
  return `<span class="badge ${meta[1]}">${esc(meta[0])}</span>`;
}

export function layananLabel(tipe) {
  return tipe === 'MAKAN_DI_TEMPAT' ? 'Makan di Tempat' : 'Bawa Pulang';
}
export function layananShort(tipe) {
  return tipe === 'MAKAN_DI_TEMPAT' ? 'Dine-in' : 'Take away';
}

/* ---------- Toast ---------- */
export function toast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}
export function toastError(err) {
  toast(err && err.message ? err.message : String(err), 'error');
}

/* ---------- Modal ---------- */
export function openModal({ title, body, wide = false, onMount }) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-head">
          <h2>${esc(title)}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Tutup">✕</button>
        </div>
        <div class="modal-body">${body}</div>
      </div>
    </div>`;
  const backdrop = root.firstElementChild;
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  function close() {
    document.removeEventListener('keydown', onKey);
    if (root.firstElementChild === backdrop) root.innerHTML = '';
  }
  document.addEventListener('keydown', onKey);
  backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(); });
  backdrop.querySelector('[data-close]').addEventListener('click', close);
  if (onMount) onMount(backdrop.querySelector('.modal-body'), close);
  return close;
}

export function showFormError(container, err) {
  const box = container.querySelector('.form-error');
  if (box) box.textContent = err && err.message ? err.message : String(err || '');
}

/** Menjalankan aksi tombol dengan state sibuk agar tidak terjadi klik ganda. */
export async function withBusy(button, fn) {
  if (!button || button.disabled) return;
  const original = button.innerHTML;
  button.disabled = true;
  try {
    await fn();
  } finally {
    if (button.isConnected) {
      button.disabled = false;
      button.innerHTML = original;
    }
  }
}

/* ---------- Struk digital (FR-PAY-02) ---------- */
export function strukHtml(struk) {
  const rows = struk.items.map((it) => `
    <div>${esc(it.namaMenu)}${it.catatanKhusus ? ` <span style="opacity:.75">(${esc(it.catatanKhusus)})</span>` : ''}</div>
    <div class="s-row"><span>&nbsp;&nbsp;${it.jumlah} x ${fmtRp(it.hargaSatuan)}</span><span>${fmtRp(it.subtotal)}</span></div>`).join('');
  return `
  <div class="struk struk-print">
    <div class="s-center s-title">${esc(struk.kedai)} — ${esc(struk.produk)}</div>
    <div class="s-center">Struk Pembayaran</div>
    <div class="s-sep"></div>
    <div class="s-row"><span>No. Struk</span><span>${esc(struk.noStruk)}</span></div>
    <div class="s-row"><span>No. Pesanan</span><span>${esc(struk.noPesanan)}</span></div>
    <div class="s-row"><span>Waktu Bayar</span><span>${esc(fmtDateTime(struk.waktuBayar))}</span></div>
    <div class="s-row"><span>Kasir</span><span>${esc(struk.kasirNama)}</span></div>
    <div class="s-row"><span>Layanan</span><span>${esc(layananLabel(struk.tipeLayanan))}${struk.mejaNo ? ` • Meja ${esc(struk.mejaNo)}` : ''}</span></div>
    ${struk.pelangganNama ? `<div class="s-row"><span>Pelanggan</span><span>${esc(struk.pelangganNama)}</span></div>` : ''}
    <div class="s-sep"></div>
    ${rows}
    <div class="s-sep"></div>
    <div class="s-row"><span>Subtotal</span><span>${fmtRp(struk.subtotal)}</span></div>
    ${struk.diskon > 0 ? `<div class="s-row"><span>Diskon${struk.kodePromo ? ` (${esc(struk.kodePromo)})` : ''}</span><span>-${fmtRp(struk.diskon)}</span></div>` : ''}
    ${struk.potonganPoin > 0 ? `<div class="s-row"><span>Potongan Poin (${struk.poinDipakai} poin)</span><span>-${fmtRp(struk.potonganPoin)}</span></div>` : ''}
    <div class="s-row"><span>Total Harga</span><span>${fmtRp(struk.totalHarga)}</span></div>
    <div class="s-sep"></div>
    <div class="s-row s-total"><span>TOTAL BAYAR</span><span>${fmtRp(struk.totalBayar)}</span></div>
    <div class="s-row"><span>Metode</span><span>${struk.jenis === 'TUNAI' ? 'Tunai' : 'Nontunai'}</span></div>
    ${struk.jenis === 'TUNAI'
      ? `<div class="s-row"><span>Uang Diterima</span><span>${fmtRp(struk.uangDiterima)}</span></div>
         <div class="s-row"><span>Kembalian</span><span>${fmtRp(struk.kembalian)}</span></div>`
      : `<div class="s-row"><span>Penyedia</span><span>${esc(struk.penyediaLayanan)}</span></div>
         <div class="s-row"><span>No. Referensi</span><span>${esc(struk.noReferensi)}</span></div>`}
    ${struk.poinDiperoleh > 0 ? `<div class="s-sep"></div><div class="s-row"><span>Poin Diperoleh</span><span>+${struk.poinDiperoleh} poin</span></div>` : ''}
    <div class="s-sep"></div>
    <div class="s-center">Terima kasih atas kunjungan Anda!</div>
  </div>`;
}

export function openStruk(struk) {
  openModal({
    title: `Struk ${struk.noStruk}`,
    body: `
      ${strukHtml(struk)}
      <div class="modal-actions no-print">
        <button type="button" class="btn" data-print>🖨 Cetak</button>
        <button type="button" class="btn btn-primary" data-close-struk>Tutup</button>
      </div>`,
    onMount(body, close) {
      body.querySelector('[data-print]').addEventListener('click', () => window.print());
      body.querySelector('[data-close-struk]').addEventListener('click', close);
    }
  });
}

export function emptyState(icon, text) {
  return `<div class="empty"><span class="empty-ico">${icon}</span>${esc(text)}</div>`;
}
