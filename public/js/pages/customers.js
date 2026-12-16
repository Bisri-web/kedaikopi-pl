import { api } from '../api.js';
import { esc, fmtNum, fmtDateTime, openModal, toast, showFormError, emptyState } from '../ui.js';

export async function render(container, ctx) {
  const { config } = ctx;
  const hasLoyalty = config.features.includes('loyalitasPelanggan');
  let customers = [];
  let keyword = '';

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Pelanggan Terdaftar</h1>
        <p>Cari, tambahkan, dan perbarui data pelanggan tetap. Nomor telepon harus unik.</p>
      </div>
      <div class="page-actions">
        <input type="search" id="cust-search" placeholder="Cari nama / nomor telepon…" style="max-width:240px" aria-label="Cari pelanggan">
        <button type="button" class="btn btn-primary" data-action="add">＋ Tambah Pelanggan</button>
      </div>
    </div>
    <div class="card">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr><th>#</th><th>Nama pelanggan</th><th>Nomor telepon</th>${hasLoyalty ? '<th class="right">Poin loyalitas</th>' : ''}<th class="right">Aksi</th></tr>
          </thead>
          <tbody id="cust-body"></tbody>
        </table>
      </div>
    </div>`;

  const tbody = container.querySelector('#cust-body');
  const searchInput = container.querySelector('#cust-search');

  function paint() {
    const q = keyword.trim().toLowerCase();
    const shown = customers.filter((c) => !q || c.nama.toLowerCase().includes(q) || c.noTelepon.includes(q));
    if (shown.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${hasLoyalty ? 5 : 4}">${emptyState('👥', customers.length === 0 ? 'Belum ada pelanggan terdaftar.' : 'Pelanggan tidak ditemukan.')}</td></tr>`;
      return;
    }
    tbody.innerHTML = shown.map((c, i) => `
      <tr>
        <td class="muted">${i + 1}</td>
        <td><strong>${esc(c.nama)}</strong></td>
        <td class="mono">${esc(c.noTelepon)}</td>
        ${hasLoyalty ? `<td class="right"><span class="badge badge-accent">${fmtNum(c.poinLoyalitas)} poin</span></td>` : ''}
        <td class="right nowrap">
          ${hasLoyalty ? `<button type="button" class="btn btn-sm" data-action="history" data-id="${c.id}">Riwayat Poin</button>` : ''}
          <button type="button" class="btn btn-sm" data-action="edit" data-id="${c.id}">Edit</button>
        </td>
      </tr>`).join('');
  }

  async function load() {
    try {
      customers = await api('/customers');
      paint();
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="5"><div class="alert alert-danger">Gagal memuat pelanggan: ${esc(err.message)}</div></td></tr>`;
    }
  }

  function openForm(existing) {
    const c = existing || { nama: '', noTelepon: '' };
    openModal({
      title: existing ? `Edit Pelanggan: ${c.nama}` : 'Tambah Pelanggan',
      body: `
        <form id="cust-form" novalidate>
          <div class="form-error" role="alert"></div>
          <div class="field"><label for="cf-nama">Nama pelanggan</label><input id="cf-nama" type="text" maxlength="80" value="${esc(c.nama)}" required></div>
          <div class="field"><label for="cf-telp">Nomor telepon</label><input id="cf-telp" type="text" maxlength="20" value="${esc(c.noTelepon)}" placeholder="contoh: 081234567890" required><span class="hint">8-20 karakter angka, boleh diawali + atau tanda hubung.</span></div>
          <div class="modal-actions">
            <button type="button" class="btn" data-cancel>Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </form>`,
      onMount(body, close) {
        const form = body.querySelector('#cust-form');
        form.querySelector('[data-cancel]').addEventListener('click', close);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const payload = { nama: form.querySelector('#cf-nama').value.trim(), noTelepon: form.querySelector('#cf-telp').value.trim() };
          const btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            if (existing) await api(`/customers/${existing.id}`, { method: 'PATCH', body: payload });
            else await api('/customers', { method: 'POST', body: payload });
            close();
            toast(existing ? 'Data pelanggan diperbarui.' : 'Pelanggan ditambahkan.', 'ok');
            await load();
          } catch (err) {
            showFormError(form, err);
            btn.disabled = false;
          }
        });
        form.querySelector('#cf-nama').focus();
      }
    });
  }

  async function openHistory(id) {
    try {
      const c = await api(`/customers/${id}`);
      openModal({
        title: `Riwayat Poin: ${c.nama}`,
        wide: true,
        body: `
          <div class="row" style="margin-bottom:.8rem">
            <span class="badge badge-accent">Saldo ${fmtNum(c.poinLoyalitas)} poin</span>
            <span class="muted small">${esc(c.noTelepon)} • 1 poin = Rp100 • 1 poin per Rp10.000 total bayar</span>
          </div>
          ${c.riwayatPoin.length === 0
            ? emptyState('⭐', 'Belum ada mutasi poin untuk pelanggan ini.')
            : `<div class="table-wrap"><table class="table">
                <thead><tr><th>Waktu</th><th>Keterangan</th><th class="right">Perubahan</th></tr></thead>
                <tbody>
                  ${c.riwayatPoin.map((m) => `<tr>
                    <td class="small nowrap">${esc(fmtDateTime(m.waktu))}</td>
                    <td>${esc(m.keterangan)}</td>
                    <td class="right"><span class="badge ${m.perubahan >= 0 ? 'badge-green' : 'badge-red'}">${m.perubahan >= 0 ? '+' : ''}${fmtNum(m.perubahan)} poin</span></td>
                  </tr>`).join('')}
                </tbody>
              </table></div>`}
          <div class="modal-actions"><button type="button" class="btn btn-primary" data-closemodal>Tutup</button></div>`,
        onMount(body, close) {
          body.querySelector('[data-closemodal]').addEventListener('click', close);
        }
      });
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  container.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (action === 'add') openForm(null);
    else if (action === 'edit') openForm(customers.find((c) => c.id === Number(id)));
    else if (action === 'history') openHistory(Number(id));
  });
  searchInput.addEventListener('input', () => { keyword = searchInput.value; paint(); });

  await load();
}
