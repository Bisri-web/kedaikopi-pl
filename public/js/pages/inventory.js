import { api } from '../api.js';
import { esc, fmtNum, openModal, toast, showFormError, emptyState } from '../ui.js';

export async function render(container, ctx) {
  const { config, user } = ctx;
  const hasRecipe = config.features.includes('resepPemakaianBahan');
  const isPemilik = user.peran === 'PEMILIK';
  let tab = 'bahan';
  let ingredients = [];
  let menuItems = [];
  let selectedMenuId = '';
  let recipe = { menuId: null, items: [] };

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Persediaan Bahan Baku</h1>
        <p>Pantau stok dan stok minimum. Stok berubah karena <strong>pembelian (+)</strong>, <strong>pemakaian resep (−)</strong> saat item mulai disiapkan, atau koreksi pemilik.</p>
      </div>
      <div class="page-actions" id="inv-actions"></div>
    </div>
    <div class="tabs" id="inv-tabs" style="margin-bottom:1rem">
      <button type="button" class="tab active" data-tab="bahan">📦 Bahan Baku</button>
      ${hasRecipe ? '<button type="button" class="tab" data-tab="resep">📋 Resep Menu</button>' : ''}
    </div>
    <div id="inv-content"></div>`;

  const content = container.querySelector('#inv-content');
  const actionsEl = container.querySelector('#inv-actions');

  function paintActions() {
    actionsEl.innerHTML = (tab === 'bahan' && isPemilik)
      ? '<button type="button" class="btn btn-primary" data-action="add-ingredient">＋ Tambah Bahan</button>'
      : '';
  }

  function paintBahan() {
    const low = ingredients.filter((i) => i.menipis);
    content.innerHTML = `
      ${low.length > 0 ? `<div class="alert alert-warn" style="margin-bottom:1rem">⚠️ <div><strong>${low.length} bahan menipis (stok ≤ stok minimum):</strong> ${low.map((i) => `${esc(i.namaBahan)} — sisa ${fmtNum(i.stok)} ${esc(i.satuan)} (min. ${fmtNum(i.stokMinimum)})`).join('; ')}.</div></div>` : ''}
      <div class="card">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Kode</th><th>Nama bahan</th><th class="right">Stok</th><th class="right">Stok minimum</th><th>Status</th>${isPemilik ? '<th class="right">Aksi</th>' : ''}</tr></thead>
            <tbody>
              ${ingredients.length === 0 ? `<tr><td colspan="${isPemilik ? 6 : 5}">${emptyState('📦', 'Belum ada bahan baku.')}</td></tr>` : ingredients.map((i) => `
                <tr>
                  <td class="mono">${esc(i.kodeBahan)}</td>
                  <td><strong>${esc(i.namaBahan)}</strong></td>
                  <td class="right ${i.menipis ? 'nowrap' : ''}" style="${i.menipis ? 'color:var(--danger);font-weight:700' : ''}">${fmtNum(i.stok)} ${esc(i.satuan)}</td>
                  <td class="right">${fmtNum(i.stokMinimum)} ${esc(i.satuan)}</td>
                  <td>${i.menipis ? '<span class="badge badge-red">Menipis</span>' : '<span class="badge badge-green">Aman</span>'}</td>
                  ${isPemilik ? `<td class="right nowrap">
                    <button type="button" class="btn btn-sm" data-action="edit-ingredient" data-id="${i.id}">Edit / Koreksi</button>
                    <button type="button" class="btn btn-sm btn-danger" data-action="delete-ingredient" data-id="${i.id}">Hapus</button>
                  </td>` : ''}
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
      <p class="small muted" style="margin-top:.6rem">💡 Stok hanya dapat dikurangi melalui pemakaian resep saat item mulai disiapkan atau koreksi stok oleh Pemilik; stok tidak pernah boleh negatif.</p>`;
  }

  async function loadRecipe() {
    if (!hasRecipe || !selectedMenuId) { recipe = { menuId: null, items: [] }; return; }
    recipe = await api(`/menu-items/${selectedMenuId}/recipe`);
  }

  function paintResep() {
    if (menuItems.length === 0) {
      content.innerHTML = `<div class="card">${emptyState('📋', 'Belum ada item menu untuk diberi resep.')}</div>`;
      return;
    }
    const usedIds = recipe.items.map((r) => r.bahanId);
    const available = ingredients.filter((i) => !usedIds.includes(i.id));
    content.innerHTML = `
      <div class="card card-pad" style="margin-bottom:1rem">
        <div class="row">
          <label for="rc-menu" style="font-weight:600;font-size:.9rem">Pilih menu:</label>
          <select id="rc-menu" style="max-width:340px">
            <option value="">— Pilih item menu —</option>
            ${menuItems.map((m) => `<option value="${m.id}" ${String(m.id) === String(selectedMenuId) ? 'selected' : ''}>${esc(m.kodeMenu)} • ${esc(m.namaMenu)} (${m.jenis === 'MINUMAN' ? 'Minuman' : 'Makanan'})</option>`).join('')}
          </select>
          <span class="muted small">Resep menentukan bahan yang dipotong otomatis saat item mulai disiapkan (status DISIAPKAN).</span>
        </div>
      </div>
      ${!selectedMenuId
        ? `<div class="card">${emptyState('👆', 'Pilih item menu untuk melihat atau mengubah resepnya.')}</div>`
        : `<div class="card">
            <div class="card-head">
              <h2>Resep: ${esc((menuItems.find((m) => String(m.id) === String(selectedMenuId)) || {}).namaMenu || '')}</h2>
              <span class="badge">${recipe.items.length} bahan</span>
            </div>
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th>Kode</th><th>Bahan baku</th><th class="right">Takaran per porsi</th><th class="right">Stok tersedia</th>${isPemilik ? '<th class="right">Aksi</th>' : ''}</tr></thead>
                <tbody>
                  ${recipe.items.length === 0
                    ? `<tr><td colspan="${isPemilik ? 5 : 4}"><div class="empty" style="padding:1.2rem"><span class="empty-ico">🍃</span>Belum ada bahan pada resep menu ini. Tanpa resep, penyiapan item tidak mengurangi stok.</div></td></tr>`
                    : recipe.items.map((r) => `
                      <tr>
                        <td class="mono">${esc(r.kodeBahan)}</td>
                        <td><strong>${esc(r.namaBahan)}</strong></td>
                        <td class="right">${fmtNum(r.takaran)} ${esc(r.satuan)}</td>
                        <td class="right">${fmtNum(r.stok)} ${esc(r.satuan)}</td>
                        ${isPemilik ? `<td class="right"><button type="button" class="btn btn-sm btn-danger" data-action="remove-recipe-item" data-bahan="${r.bahanId}">Hapus</button></td>` : ''}
                      </tr>`).join('')}
                </tbody>
              </table>
            </div>
            ${isPemilik ? `
              <div class="card-body" style="border-top:1px solid var(--line)">
                <form id="rc-add-form" class="row" style="align-items:flex-end" novalidate>
                  <div class="field" style="margin-bottom:0;flex:1 1 220px">
                    <label for="rc-bahan">Tambah bahan</label>
                    <select id="rc-bahan" ${available.length === 0 ? 'disabled' : ''}>
                      ${available.length === 0 ? '<option value="">Semua bahan sudah ada di resep</option>' : available.map((i) => `<option value="${i.id}">${esc(i.kodeBahan)} • ${esc(i.namaBahan)} (stok ${fmtNum(i.stok)} ${esc(i.satuan)})</option>`).join('')}
                    </select>
                  </div>
                  <div class="field" style="margin-bottom:0;flex:0 1 170px">
                    <label for="rc-takaran">Takaran per porsi</label>
                    <input id="rc-takaran" type="number" min="0.01" step="any" placeholder="contoh: 18" ${available.length === 0 ? 'disabled' : ''}>
                  </div>
                  <button type="submit" class="btn btn-primary" ${available.length === 0 ? 'disabled' : ''}>＋ Tambah ke Resep</button>
                </form>
                <div class="hint" style="margin-top:.4rem">Takaran boleh desimal (mis. 0,5 sendok) dan menggunakan satuan bahan. Menyimpan resep mengganti seluruh komposisi menu ini.</div>
              </div>` : ''}
          </div>`}`;
  }

  async function saveRecipeItems(items) {
    await api(`/menu-items/${selectedMenuId}/recipe`, { method: 'PUT', body: { items } });
    toast('Resep menu disimpan.', 'ok');
    await loadRecipe();
    ingredients = await api('/ingredients');
    paintResep();
  }

  async function load() {
    try {
      ingredients = await api('/ingredients');
      if (hasRecipe) {
        menuItems = await api('/menu-items');
        if (!selectedMenuId && menuItems.length > 0) selectedMenuId = String(menuItems[0].id);
        await loadRecipe();
      }
      paintActions();
      if (tab === 'bahan') paintBahan();
      else paintResep();
    } catch (err) {
      content.innerHTML = `<div class="alert alert-danger">Gagal memuat data persediaan: ${esc(err.message)}</div>`;
    }
  }

  function openIngredientForm(existing) {
    const i = existing || { kodeBahan: '', namaBahan: '', satuan: 'gram', stok: 0, stokMinimum: 0 };
    openModal({
      title: existing ? `Edit Bahan: ${i.namaBahan}` : 'Tambah Bahan Baku',
      body: `
        <form id="ing-form" novalidate>
          <div class="form-error" role="alert"></div>
          <div class="field-row">
            <div class="field">
              <label for="if-kode">Kode bahan</label>
              <input id="if-kode" type="text" maxlength="12" value="${esc(i.kodeBahan)}" placeholder="contoh: BB-10" required>
            </div>
            <div class="field">
              <label for="if-satuan">Satuan</label>
              <input id="if-satuan" type="text" maxlength="15" value="${esc(i.satuan)}" list="satuan-list" required>
              <datalist id="satuan-list"><option value="gram"></option><option value="ml"></option><option value="pcs"></option><option value="lembar"></option><option value="botol"></option></datalist>
            </div>
          </div>
          <div class="field">
            <label for="if-nama">Nama bahan</label>
            <input id="if-nama" type="text" maxlength="80" value="${esc(i.namaBahan)}" required>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="if-stok">Stok saat ini</label>
              <input id="if-stok" type="number" min="0" step="1" value="${esc(i.stok)}" required>
              <span class="hint">${existing ? 'Diisi untuk koreksi stok oleh Pemilik.' : 'Stok awal, bilangan bulat ≥ 0.'}</span>
            </div>
            <div class="field">
              <label for="if-min">Stok minimum</label>
              <input id="if-min" type="number" min="0" step="1" value="${esc(i.stokMinimum)}" required>
              <span class="hint">Peringatan muncul bila stok ≤ nilai ini.</span>
            </div>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn" data-cancel>Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </form>`,
      onMount(body, close) {
        const form = body.querySelector('#ing-form');
        form.querySelector('[data-cancel]').addEventListener('click', close);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const payload = {
            kodeBahan: form.querySelector('#if-kode').value.trim().toUpperCase(),
            namaBahan: form.querySelector('#if-nama').value.trim(),
            satuan: form.querySelector('#if-satuan').value.trim(),
            stok: Number(form.querySelector('#if-stok').value),
            stokMinimum: Number(form.querySelector('#if-min').value)
          };
          const btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            if (existing) await api(`/ingredients/${existing.id}`, { method: 'PATCH', body: payload });
            else await api('/ingredients', { method: 'POST', body: payload });
            close();
            toast(existing ? 'Bahan baku diperbarui.' : 'Bahan baku ditambahkan.', 'ok');
            await load();
          } catch (err) {
            showFormError(form, err);
            btn.disabled = false;
          }
        });
      }
    });
  }

  // ---------- Events ----------
  container.querySelector('#inv-tabs').addEventListener('click', async (e) => {
    const t = e.target.closest('.tab');
    if (!t) return;
    tab = t.dataset.tab;
    container.querySelectorAll('#inv-tabs .tab').forEach((x) => x.classList.toggle('active', x === t));
    paintActions();
    await load();
  });

  container.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const { action, id, bahan } = btn.dataset;
    if (action === 'add-ingredient') openIngredientForm(null);
    else if (action === 'edit-ingredient') openIngredientForm(ingredients.find((i) => i.id === Number(id)));
    else if (action === 'delete-ingredient') {
      const ing = ingredients.find((i) => i.id === Number(id));
      if (!ing) return;
      if (!window.confirm(`Hapus bahan "${ing.namaBahan}" (${ing.kodeBahan})?`)) return;
      try {
        await api(`/ingredients/${ing.id}`, { method: 'DELETE' });
        toast('Bahan baku dihapus.', 'ok');
        await load();
      } catch (err) { toast(err.message, 'error'); }
    } else if (action === 'remove-recipe-item') {
      const remaining = recipe.items.filter((r) => r.bahanId !== Number(bahan)).map((r) => ({ bahanId: r.bahanId, takaran: r.takaran }));
      btn.disabled = true;
      try { await saveRecipeItems(remaining); } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
    }
  });

  content.addEventListener('change', async (e) => {
    if (e.target.id === 'rc-menu') {
      selectedMenuId = e.target.value;
      try {
        await loadRecipe();
        paintResep();
      } catch (err) { toast(err.message, 'error'); }
    }
  });

  content.addEventListener('submit', async (e) => {
    const form = e.target.closest('#rc-add-form');
    if (!form) return;
    e.preventDefault();
    const bahanId = Number(form.querySelector('#rc-bahan').value);
    const takaran = Number(form.querySelector('#rc-takaran').value);
    if (!bahanId) return;
    if (!Number.isFinite(takaran) || takaran <= 0) {
      toast('Takaran harus berupa angka lebih dari 0.', 'error');
      return;
    }
    const items = [...recipe.items.map((r) => ({ bahanId: r.bahanId, takaran: r.takaran })), { bahanId, takaran }];
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await saveRecipeItems(items);
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });

  await load();
}
