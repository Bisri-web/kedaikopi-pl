import { api } from '../api.js';
import { esc, openModal, toast, showFormError, emptyState, statusBadge, fmtNum } from '../ui.js';

export async function render(container, ctx) {
  const { user, config } = ctx;
  const isPemilik = user.peran === 'PEMILIK';
  const canOrder = config.features.includes('pemesanan') && ['PRAMUSAJI', 'KASIR', 'PEMILIK'].includes(user.peran);
  let tables = [];

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Manajemen Meja</h1>
        <p>Status meja berubah otomatis: <strong>TERISI</strong> saat ada pesanan makan di tempat yang aktif, dan <strong>KOSONG</strong> setelah pesanan selesai atau dibatalkan.</p>
      </div>
      <div class="page-actions">
        ${isPemilik ? '<button class="btn btn-primary" data-action="add">＋ Tambah Meja</button>' : ''}
      </div>
    </div>
    <div id="table-grid" class="table-grid"></div>`;

  const grid = container.querySelector('#table-grid');

  function paint() {
    if (tables.length === 0) {
      grid.innerHTML = `<div class="card" style="grid-column:1/-1">${emptyState('🪑', 'Belum ada meja.')}</div>`;
      return;
    }
    grid.innerHTML = tables.map((t) => `
      <div class="table-card ${t.status === 'TERISI' ? 'busy' : ''}">
        <div class="row">
          <span class="tc-no">Meja ${esc(t.noMeja)}</span>
          <span class="spacer"></span>
          <span class="badge ${t.status === 'TERISI' ? 'badge-red' : 'badge-green'}">${t.status === 'TERISI' ? 'Terisi' : 'Kosong'}</span>
        </div>
        <div class="small muted">Kapasitas ${fmtNum(t.kapasitas)} orang</div>
        ${t.pesananAktif
          ? `<div class="small">Pesanan aktif: <strong class="mono">${esc(t.pesananAktif.noPesanan)}</strong> ${statusBadge(t.pesananAktif.status)}</div>`
          : '<div class="small muted">Tidak ada pesanan aktif.</div>'}
        <div class="tc-actions">
          ${canOrder && t.status === 'KOSONG' ? `<a class="btn btn-sm btn-soft" href="#/order-new?meja=${t.id}">Pesan di meja ini</a>` : ''}
          ${isPemilik ? `<button class="btn btn-sm" data-action="edit" data-id="${t.id}">Edit</button>
            <button class="btn btn-sm btn-danger" data-action="delete" data-id="${t.id}" ${t.status === 'TERISI' ? 'disabled title="Meja terisi tidak dapat dihapus"' : ''}>Hapus</button>` : ''}
        </div>
      </div>`).join('');
  }

  async function load() {
    tables = await api('/tables');
    paint();
  }

  function openForm(existing) {
    const t = existing || { noMeja: '', kapasitas: 2 };
    openModal({
      title: existing ? `Edit Meja ${t.noMeja}` : 'Tambah Meja',
      body: `
        <form id="table-form" novalidate>
          <div class="form-error" role="alert"></div>
          <div class="field-row">
            <div class="field">
              <label for="tf-no">Nomor meja</label>
              <input id="tf-no" type="text" value="${esc(t.noMeja)}" maxlength="10" placeholder="contoh: 07" required>
            </div>
            <div class="field">
              <label for="tf-kap">Kapasitas (orang)</label>
              <input id="tf-kap" type="number" min="1" max="50" step="1" value="${esc(t.kapasitas)}" required>
            </div>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn" data-cancel>Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </form>`,
      onMount(body, close) {
        const form = body.querySelector('#table-form');
        form.querySelector('[data-cancel]').addEventListener('click', close);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const payload = { noMeja: form.querySelector('#tf-no').value.trim(), kapasitas: Number(form.querySelector('#tf-kap').value) };
          const btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            if (existing) await api(`/tables/${existing.id}`, { method: 'PATCH', body: payload });
            else await api('/tables', { method: 'POST', body: payload });
            close();
            toast(existing ? 'Meja diperbarui.' : 'Meja ditambahkan.', 'ok');
            await load();
          } catch (err) {
            showFormError(form, err);
            btn.disabled = false;
          }
        });
      }
    });
  }

  container.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (action === 'add') openForm(null);
    else if (action === 'edit') openForm(tables.find((t) => t.id === Number(id)));
    else if (action === 'delete') {
      const t = tables.find((x) => x.id === Number(id));
      if (!t) return;
      if (!window.confirm(`Hapus Meja ${t.noMeja}?`)) return;
      try {
        await api(`/tables/${t.id}`, { method: 'DELETE' });
        toast('Meja dihapus.', 'ok');
        await load();
      } catch (err) { toast(err.message, 'error'); }
    }
  });

  try {
    await load();
  } catch (err) {
    grid.innerHTML = `<div class="alert alert-danger">Gagal memuat meja: ${esc(err.message)}</div>`;
  }
}
