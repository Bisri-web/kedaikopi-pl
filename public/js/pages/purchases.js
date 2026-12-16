import { api } from '../api.js';
import { esc, fmtRp, fmtNum, fmtDateKey, todayKey, openModal, toast, showFormError, emptyState } from '../ui.js';

export async function render(container, ctx) {
  const { user } = ctx;
  const isPemilik = user.peran === 'PEMILIK';
  let tab = 'pembelian';
  let purchases = [];
  let suppliers = [];
  let ingredients = [];

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Pembelian Bahan & Pemasok</h1>
        <p>Catat pembelian bahan baku dari pemasok. Setiap pembelian otomatis menambah stok bahan dan mendapat nomor <span class="mono">PB-YYYYMMDD-NNN</span>.</p>
      </div>
      <div class="page-actions" id="pur-actions"></div>
    </div>
    <div class="tabs" id="pur-tabs" style="margin-bottom:1rem">
      <button type="button" class="tab active" data-tab="pembelian">🧾 Pembelian Bahan</button>
      <button type="button" class="tab" data-tab="pemasok">🚚 Pemasok</button>
    </div>
    <div id="pur-content"></div>`;

  const content = container.querySelector('#pur-content');
  const actionsEl = container.querySelector('#pur-actions');

  function paintActions() {
    if (!isPemilik) { actionsEl.innerHTML = ''; return; }
    actionsEl.innerHTML = tab === 'pembelian'
      ? '<button type="button" class="btn btn-primary" data-action="add-purchase">＋ Tambah Pembelian</button>'
      : '<button type="button" class="btn btn-primary" data-action="add-supplier">＋ Tambah Pemasok</button>';
  }

  function paint() {
    paintActions();
    if (tab === 'pembelian') {
      content.innerHTML = `
        <div class="card">
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>No. Pembelian</th><th>Tanggal</th><th>Pemasok</th><th>Rincian bahan</th><th class="right">Total biaya</th><th>Dicatat oleh</th></tr></thead>
              <tbody>
                ${purchases.length === 0 ? `<tr><td colspan="6">${emptyState('🧾', 'Belum ada transaksi pembelian.')}</td></tr>` : purchases.map((p) => `
                  <tr>
                    <td class="mono nowrap"><strong>${esc(p.noPembelian)}</strong></td>
                    <td class="nowrap">${fmtDateKey(p.tanggalBeli)}</td>
                    <td>${esc(p.namaPemasok)}</td>
                    <td class="small">${p.items.map((it) => `${fmtNum(it.jumlah)} ${esc(it.satuan)} ${esc(it.namaBahan)} @ ${fmtRp(it.hargaBeli)} = ${fmtRp(it.subtotal)}`).join('<br>')}</td>
                    <td class="right nowrap"><strong>${fmtRp(p.totalBiaya)}</strong></td>
                    <td>${esc(p.olehNama)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    } else {
      content.innerHTML = `
        <div class="card">
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>#</th><th>Nama pemasok</th><th>Nomor telepon</th>${isPemilik ? '<th class="right">Aksi</th>' : ''}</tr></thead>
              <tbody>
                ${suppliers.length === 0 ? `<tr><td colspan="${isPemilik ? 4 : 3}">${emptyState('🚚', 'Belum ada pemasok.')}</td></tr>` : suppliers.map((s, i) => `
                  <tr>
                    <td class="muted">${i + 1}</td>
                    <td><strong>${esc(s.namaPemasok)}</strong></td>
                    <td class="mono">${esc(s.noTelepon || '-')}</td>
                    ${isPemilik ? `<td class="right nowrap">
                      <button type="button" class="btn btn-sm" data-action="edit-supplier" data-id="${s.id}">Edit</button>
                      <button type="button" class="btn btn-sm btn-danger" data-action="delete-supplier" data-id="${s.id}">Hapus</button>
                    </td>` : ''}
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    }
  }

  async function load() {
    try {
      const [p, s, i] = await Promise.all([api('/purchases'), api('/suppliers'), api('/ingredients')]);
      purchases = p;
      suppliers = s;
      ingredients = i;
      paint();
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">Gagal memuat data pembelian: ${esc(err.message)}</div>`;
    }
  }

  function openPurchaseForm() {
    if (suppliers.length === 0) { toast('Tambahkan pemasok terlebih dahulu sebelum mencatat pembelian.', 'error'); return; }
    if (ingredients.length === 0) { toast('Belum ada bahan baku yang dapat dibeli.', 'error'); return; }

    const rowHtml = () => `
      <div class="row pur-row" style="gap:.4rem;align-items:flex-end;margin-bottom:.5rem;flex-wrap:nowrap">
        <div class="field" style="margin-bottom:0;flex:1 1 200px">
          <label>Bahan</label>
          <select data-f="bahanId">${ingredients.map((i) => `<option value="${i.id}">${esc(i.namaBahan)} (${esc(i.satuan)}) • stok ${fmtNum(i.stok)}</option>`).join('')}</select>
        </div>
        <div class="field" style="margin-bottom:0;flex:0 1 90px"><label>Jumlah</label><input data-f="jumlah" type="number" min="1" step="1" value="1"></div>
        <div class="field" style="margin-bottom:0;flex:0 1 120px"><label>Harga beli / satuan (Rp)</label><input data-f="hargaBeli" type="number" min="0" step="1" value="0"></div>
        <button type="button" class="icon-btn" data-remove-row title="Hapus baris" aria-label="Hapus baris">✕</button>
      </div>`;

    openModal({
      title: 'Tambah Pembelian Bahan',
      wide: true,
      body: `
        <form id="pur-form" novalidate>
          <div class="form-error" role="alert"></div>
          <div class="field-row">
            <div class="field">
              <label for="pf-pemasok">Pemasok</label>
              <select id="pf-pemasok">${suppliers.map((s) => `<option value="${s.id}">${esc(s.namaPemasok)}</option>`).join('')}</select>
            </div>
            <div class="field">
              <label for="pf-tanggal">Tanggal beli</label>
              <input id="pf-tanggal" type="date" value="${todayKey()}" required>
            </div>
          </div>
          <div style="margin-top:.3rem">
            <div class="row" style="justify-content:space-between;margin-bottom:.35rem">
              <strong style="font-size:.9rem">Item bahan yang dibeli</strong>
              <button type="button" class="btn btn-sm" id="pf-add-row">＋ Tambah Baris</button>
            </div>
            <div id="pf-rows">${rowHtml()}</div>
          </div>
          <div class="totals" style="border-top:1px solid var(--line);margin-top:.4rem">
            <div class="t-row t-grand"><span>Total Biaya</span><span id="pf-total">${fmtRp(0)}</span></div>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn" data-cancel>Batal</button>
            <button type="submit" class="btn btn-primary">Simpan Pembelian</button>
          </div>
        </form>`,
      onMount(body, close) {
        const form = body.querySelector('#pur-form');
        const rowsEl = form.querySelector('#pf-rows');
        const totalEl = form.querySelector('#pf-total');

        function recalc() {
          let total = 0;
          rowsEl.querySelectorAll('.pur-row').forEach((row) => {
            const qty = Math.max(0, Math.floor(Number(row.querySelector('[data-f="jumlah"]').value) || 0));
            const price = Math.max(0, Math.floor(Number(row.querySelector('[data-f="hargaBeli"]').value) || 0));
            total += qty * price;
          });
          totalEl.textContent = fmtRp(total);
        }
        rowsEl.addEventListener('input', recalc);
        rowsEl.addEventListener('click', (e) => {
          const rm = e.target.closest('[data-remove-row]');
          if (!rm) return;
          if (rowsEl.querySelectorAll('.pur-row').length <= 1) { toast('Pembelian harus berisi minimal satu item bahan.', 'error'); return; }
          rm.closest('.pur-row').remove();
          recalc();
        });
        form.querySelector('#pf-add-row').addEventListener('click', () => {
          rowsEl.insertAdjacentHTML('beforeend', rowHtml());
          recalc();
        });
        form.querySelector('[data-cancel]').addEventListener('click', close);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const items = [...rowsEl.querySelectorAll('.pur-row')].map((row) => ({
            bahanId: Number(row.querySelector('[data-f="bahanId"]').value),
            jumlah: Number(row.querySelector('[data-f="jumlah"]').value),
            hargaBeli: Number(row.querySelector('[data-f="hargaBeli"]').value)
          }));
          const payload = {
            pemasokId: Number(form.querySelector('#pf-pemasok').value),
            tanggalBeli: form.querySelector('#pf-tanggal').value,
            items
          };
          const btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            const created = await api('/purchases', { method: 'POST', body: payload });
            close();
            toast(`Pembelian ${created.noPembelian} disimpan • Stok bahan bertambah.`, 'ok');
            await load();
          } catch (err) {
            showFormError(form, err);
            btn.disabled = false;
          }
        });
        recalc();
      }
    });
  }

  function openSupplierForm(existing) {
    const s = existing || { namaPemasok: '', noTelepon: '' };
    openModal({
      title: existing ? `Edit Pemasok: ${s.namaPemasok}` : 'Tambah Pemasok',
      body: `
        <form id="sup-form" novalidate>
          <div class="form-error" role="alert"></div>
          <div class="field"><label for="sf-nama">Nama pemasok</label><input id="sf-nama" type="text" maxlength="80" value="${esc(s.namaPemasok)}" required></div>
          <div class="field"><label for="sf-telp">Nomor telepon <span class="muted" style="font-weight:400">(opsional)</span></label><input id="sf-telp" type="text" maxlength="20" value="${esc(s.noTelepon)}" placeholder="contoh: 081300001111"></div>
          <div class="modal-actions">
            <button type="button" class="btn" data-cancel>Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </form>`,
      onMount(body, close) {
        const form = body.querySelector('#sup-form');
        form.querySelector('[data-cancel]').addEventListener('click', close);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const payload = { namaPemasok: form.querySelector('#sf-nama').value.trim(), noTelepon: form.querySelector('#sf-telp').value.trim() };
          const btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            if (existing) await api(`/suppliers/${existing.id}`, { method: 'PATCH', body: payload });
            else await api('/suppliers', { method: 'POST', body: payload });
            close();
            toast(existing ? 'Pemasok diperbarui.' : 'Pemasok ditambahkan.', 'ok');
            await load();
          } catch (err) {
            showFormError(form, err);
            btn.disabled = false;
          }
        });
      }
    });
  }

  container.querySelector('#pur-tabs').addEventListener('click', (e) => {
    const t = e.target.closest('.tab');
    if (!t) return;
    tab = t.dataset.tab;
    container.querySelectorAll('#pur-tabs .tab').forEach((x) => x.classList.toggle('active', x === t));
    paint();
  });

  container.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (action === 'add-purchase') openPurchaseForm();
    else if (action === 'add-supplier') openSupplierForm(null);
    else if (action === 'edit-supplier') openSupplierForm(suppliers.find((s) => s.id === Number(id)));
    else if (action === 'delete-supplier') {
      const sup = suppliers.find((s) => s.id === Number(id));
      if (!sup) return;
      if (!window.confirm(`Hapus pemasok "${sup.namaPemasok}"?`)) return;
      try {
        await api(`/suppliers/${sup.id}`, { method: 'DELETE' });
        toast('Pemasok dihapus.', 'ok');
        await load();
      } catch (err) { toast(err.message, 'error'); }
    }
  });

  await load();
}
