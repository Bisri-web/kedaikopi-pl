import { api } from '../api.js';
import { esc, statusBadge, layananShort, timeAgo, fmtClock, toast, emptyState } from '../ui.js';

const POLL_MS = 3000;

export async function render(container, ctx) {
  const { user } = ctx;
  const role = user.peran;
  let orders = [];
  let loading = false;
  let busy = false;
  let lastError = '';

  const canHandle = (item) => {
    if (role === 'KASIR' || role === 'PEMILIK') return true;
    if (role === 'BARISTA') return item.jenis === 'MINUMAN';
    if (role === 'STAF_DAPUR') return item.jenis === 'MAKANAN';
    return false;
  };
  const canServe = ['PRAMUSAJI', 'KASIR', 'PEMILIK'].includes(role);

  const hint = role === 'BARISTA'
    ? 'Anda dapat memproses item <strong>Minuman</strong> (Mulai → Siap).'
    : role === 'STAF_DAPUR'
      ? 'Anda dapat memproses item <strong>Makanan</strong> (Mulai → Siap).'
      : role === 'PRAMUSAJI'
        ? 'Anda dapat menekan <strong>Sajikan</strong> pada pesanan yang sudah siap.'
        : 'Sebagai Kasir/Pemilik Anda dapat memproses semua item dan menyajikan pesanan.';

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Papan Penyiapan Pesanan</h1>
        <p>${hint} Pesanan diurutkan dari yang paling lama menunggu.</p>
      </div>
      <div class="page-actions">
        <span class="auto-refresh"><span class="dot-live"></span> Diperbarui otomatis tiap 3 detik • <span id="prep-updated">memuat…</span></span>
        <button type="button" class="btn btn-sm" id="prep-refresh">⟳ Muat ulang</button>
      </div>
    </div>
    <div id="prep-error"></div>
    <div id="prep-board" class="board"></div>`;

  const boardEl = container.querySelector('#prep-board');
  const updatedEl = container.querySelector('#prep-updated');
  const errorEl = container.querySelector('#prep-error');

  function itemActions(order, item) {
    if (!canHandle(item)) return '';
    if (item.statusItem === 'MENUNGGU') {
      return `<button type="button" class="btn btn-sm btn-primary" data-action="start-item" data-order="${order.id}" data-item="${item.id}">▶ Mulai</button>`;
    }
    if (item.statusItem === 'DISIAPKAN') {
      return `<button type="button" class="btn btn-sm btn-ok" data-action="ready-item" data-order="${order.id}" data-item="${item.id}">✓ Siap</button>`;
    }
    return '';
  }

  function prepItemHtml(order, item) {
    const btn = itemActions(order, item);
    return `
      <div class="prep-item">
        <div class="pi-main">
          <div class="pi-name">${item.jumlah}× ${esc(item.namaMenu)} <span class="badge">${item.jenis === 'MINUMAN' ? 'Minuman' : 'Makanan'}</span></div>
          ${item.catatanKhusus ? `<div class="pi-note">📝 ${esc(item.catatanKhusus)}</div>` : ''}
          <div class="pi-meta">${statusBadge(item.statusItem)}${item.mulaiDisiapkanPada ? ` • mulai ${esc(timeAgo(item.mulaiDisiapkanPada))}` : ''}</div>
        </div>
        <div>${btn || (item.statusItem === 'SIAP' ? '<span class="badge badge-green">Siap</span>' : '')}</div>
      </div>`;
  }

  function orderCard(order, col) {
    const lokasi = order.meja ? `Meja ${esc(order.meja.noMeja)}` : 'Bawa pulang';
    const pelanggan = order.pelanggan ? ` • ${esc(order.pelanggan.nama)}` : '';
    const itemsHtml = col === 'SIAP'
      ? `<div class="small" style="margin-top:.4rem">${order.items.map((it) => `${it.jumlah}× ${esc(it.namaMenu)}`).join(', ')}</div>
         ${order.catatan ? `<div class="small muted">Catatan: ${esc(order.catatan)}</div>` : ''}
         <div class="row" style="margin-top:.55rem">
           ${canServe ? `<button type="button" class="btn btn-sm btn-primary" data-action="serve" data-order="${order.id}">🍽 Sajikan</button>` : '<span class="small muted">Menunggu pramusaji menyajikan…</span>'}
           ${order.lunas ? '<span class="badge badge-green">Sudah dibayar</span>' : '<span class="badge badge-amber">Belum dibayar</span>'}
         </div>`
      : order.items.map((it) => prepItemHtml(order, it)).join('');
    return `
      <article class="prep-card">
        <div class="pc-head">
          <strong class="mono">${esc(order.noPesanan)}</strong>
          <span class="pc-meta">⏱ ${esc(timeAgo(order.waktuPesan))}</span>
        </div>
        <div class="pc-meta">${esc(layananShort(order.tipeLayanan))} • ${lokasi}${pelanggan}</div>
        ${order.catatan && col !== 'SIAP' ? `<div class="small" style="color:var(--warn);margin-top:.2rem">Catatan: ${esc(order.catatan)}</div>` : ''}
        ${itemsHtml}
      </article>`;
  }

  function paint() {
    const cols = [
      { key: 'DITERIMA', title: 'Pesanan Masuk', icon: '📥' },
      { key: 'DISIAPKAN', title: 'Sedang Disiapkan', icon: '👨‍🍳' },
      { key: 'SIAP', title: 'Siap Disajikan', icon: '🔔' }
    ];
    boardEl.innerHTML = cols.map((col) => {
      const list = orders.filter((o) => o.status === col.key);
      return `
        <section class="board-col" data-col="${col.key}">
          <div class="board-col-head"><span>${col.icon} ${col.title}</span><span class="count">${list.length}</span></div>
          ${list.length === 0 ? '<div class="empty small" style="padding:1rem .5rem">Tidak ada pesanan</div>' : list.map((o) => orderCard(o, col.key)).join('')}
        </section>`;
    }).join('');
  }

  async function load(showToast = false) {
    if (loading || busy) return;
    loading = true;
    try {
      const all = await api('/orders');
      orders = all
        .filter((o) => ['DITERIMA', 'DISIAPKAN', 'SIAP'].includes(o.status))
        .sort((a, b) => a.waktuPesan.localeCompare(b.waktuPesan) || a.id - b.id);
      lastError = '';
      errorEl.innerHTML = '';
      updatedEl.textContent = `terakhir ${fmtClock(new Date())} WIB`;
      paint();
      if (showToast) toast('Papan penyiapan diperbarui.', 'ok');
    } catch (err) {
      lastError = err.message;
      errorEl.innerHTML = `<div class="alert alert-danger" style="margin-bottom:.75rem">Gagal memperbarui papan: ${esc(err.message)}</div>`;
      if (!orders.length) boardEl.innerHTML = emptyState('⚠️', 'Data papan belum dapat dimuat.');
    } finally {
      loading = false;
    }
  }

  boardEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const { action, order: orderId, item: itemId } = btn.dataset;
    busy = true;
    btn.disabled = true;
    try {
      if (action === 'start-item') {
        await api(`/orders/${orderId}/items/${itemId}/status`, { method: 'POST', body: { status: 'DISIAPKAN' } });
        toast('Item mulai disiapkan.', 'ok');
      } else if (action === 'ready-item') {
        await api(`/orders/${orderId}/items/${itemId}/status`, { method: 'POST', body: { status: 'SIAP' } });
        toast('Item ditandai siap.', 'ok');
      } else if (action === 'serve') {
        await api(`/orders/${orderId}/status`, { method: 'POST', body: { status: 'DISAJIKAN' } });
        toast('Pesanan disajikan.', 'ok');
      }
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      busy = false;
      await load();
    }
  });

  container.querySelector('#prep-refresh').addEventListener('click', () => load(true));

  const timer = setInterval(() => { if (!document.hidden) load(); }, POLL_MS);
  ctx.onCleanup(() => clearInterval(timer));
  void lastError;

  await load();
}
