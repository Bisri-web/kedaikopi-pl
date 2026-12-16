import { api } from '../api.js';
import { esc, fmtRp, openModal, toast, showFormError, emptyState } from '../ui.js';

const UKURAN_LABEL = { KECIL: 'Kecil', SEDANG: 'Sedang', BESAR: 'Besar' };
const SUHU_LABEL = { PANAS: 'Panas', DINGIN: 'Dingin' };

export async function render(container, ctx) {
  const { user } = ctx;
  const isPemilik = user.peran === 'PEMILIK';
  const canToggle = isPemilik || user.peran === 'KASIR';
  let items = [];
  let categories = [];
  const filter = { jenis: '', kategoriId: '', q: '' };

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Manajemen Menu</h1>
        <p>Kelola kategori, item menu Makanan/Minuman, harga, dan ketersediaan.</p>
      </div>
      <div class="page-actions">
        ${isPemilik ? '<button class="btn" data-action="categories">🗂 Kelola Kategori</button><button class="btn btn-primary" data-action="add">＋ Tambah Menu</button>' : ''}
      </div>
    </div>
    <div class="card card-pad" style="margin-bottom:1rem">
      <div class="row">
        <div class="tabs" style="margin-bottom:0" id="menu-tabs">
          <button class="tab active" data-jenis="">Semua</button>
          <button class="tab" data-jenis="MINUMAN">Minuman</button>
          <button class="tab" data-jenis="MAKANAN">Makanan</button>
        </div>
        <span class="spacer"></span>
        <select id="menu-cat" style="max-width:220px" aria-label="Filter kategori"><option value="">Semua kategori</option></select>
        <input id="menu-search" type="search" placeholder="Cari nama / kode menu…" style="max-width:240px" aria-label="Cari menu">
      </div>
    </div>
    <div id="menu-list"></div>`;

  const listEl = container.querySelector('#menu-list');
  const catSelect = container.querySelector('#menu-cat');
  const searchInput = container.querySelector('#menu-search');

  function presentItems() {
    const q = filter.q.trim().toLowerCase();
    return items.filter((m) => {
      if (filter.jenis && m.jenis !== filter.jenis) return false;
      if (filter.kategoriId && m.kategoriId !== Number(filter.kategoriId)) return false;
      if (q && !`${m.namaMenu} ${m.kodeMenu}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function paint() {
    const shown = presentItems();
    if (shown.length === 0) {
      listEl.innerHTML = `<div class="card">${emptyState('🍽', 'Tidak ada item menu yang sesuai filter.')}</div>`;
      return;
    }
    const grouped = new Map();
    for (const m of shown) {
      if (!grouped.has(m.kategoriId)) grouped.set(m.kategoriId, []);
      grouped.get(m.kategoriId).push(m);
    }
    const orderedCats = categories.filter((c) => grouped.has(c.id));
    listEl.innerHTML = orderedCats.map((c) => `
      <section style="margin-bottom:1.25rem">
        <div class="row" style="margin-bottom:.55rem">
          <h2>${esc(c.namaKategori)}</h2>
          <span class="badge">${grouped.get(c.id).length} menu</span>
          ${c.deskripsi ? `<span class="muted small">${esc(c.deskripsi)}</span>` : ''}
        </div>
        <div class="grid grid-auto">
          ${grouped.get(c.id).map((m) => {
            const meta = m.jenis === 'MAKANAN'
              ? `Porsi: ${esc(m.porsi)} • Alergen: ${esc(m.alergen)}`
              : `Ukuran: ${esc(UKURAN_LABEL[m.ukuran] || m.ukuran)} • Suhu: ${esc(SUHU_LABEL[m.suhuSaji] || m.suhuSaji)}`;
            return `
              <article class="card card-pad" style="display:flex;flex-direction:column;gap:.35rem">
                <div class="row" style="gap:.4rem;align-items:flex-start">
                  <strong style="flex:1">${esc(m.namaMenu)}</strong>
                  <span class="badge ${m.tersedia ? 'badge-green' : 'badge-red'}">${m.tersedia ? 'Tersedia' : 'Habis'}</span>
                </div>
                <div class="small muted mono">${esc(m.kodeMenu)} • ${m.jenis === 'MAKANAN' ? 'Makanan' : 'Minuman'}</div>
                <div class="small muted">${meta}</div>
                ${m.deskripsi ? `<div class="small">${esc(m.deskripsi)}</div>` : ''}
                <div style="font-weight:700;color:var(--accent-dark);margin-top:.15rem">${fmtRp(m.harga)}</div>
                <div class="row" style="gap:.35rem;margin-top:.35rem">
                  ${canToggle ? `<button class="btn btn-sm ${m.tersedia ? '' : 'btn-ok'}" data-action="toggle" data-id="${m.id}">${m.tersedia ? 'Tandai Habis' : 'Tandai Tersedia'}</button>` : ''}
                  ${isPemilik ? `<button class="btn btn-sm" data-action="edit" data-id="${m.id}">Edit</button><button class="btn btn-sm btn-danger" data-action="delete" data-id="${m.id}">Hapus</button>` : ''}
                </div>
              </article>`;
          }).join('')}
        </div>
      </section>`).join('');
  }

  function paintCategoryOptions() {
    const current = catSelect.value;
    catSelect.innerHTML = `<option value="">Semua kategori</option>${categories.map((c) => `<option value="${c.id}">${esc(c.namaKategori)}</option>`).join('')}`;
    catSelect.value = categories.some((c) => String(c.id) === current) ? current : '';
  }

  async function load() {
    const [m, c] = await Promise.all([api('/menu-items'), api('/categories')]);
    items = m;
    categories = c;
    paintCategoryOptions();
    paint();
  }

  function openMenuForm(existing) {
    const m = existing || {
      kodeMenu: '', namaMenu: '', jenis: 'MINUMAN', kategoriId: categories[0]?.id || '', harga: '',
      deskripsi: '', tersedia: true, ukuran: 'SEDANG', suhuSaji: 'DINGIN', porsi: '1 porsi', alergen: '-'
    };
    openModal({
      title: existing ? `Edit Menu: ${m.namaMenu}` : 'Tambah Item Menu',
      body: `
        <form id="menu-form" novalidate>
          <div class="form-error" role="alert"></div>
          <div class="field-row">
            <div class="field">
              <label for="mf-kode">Kode menu</label>
              <input id="mf-kode" type="text" value="${esc(m.kodeMenu)}" placeholder="contoh: KP-13" maxlength="12" required>
              <span class="hint">2-12 karakter: huruf, angka, tanda hubung.</span>
            </div>
            <div class="field">
              <label for="mf-jenis">Jenis</label>
              <select id="mf-jenis">
                <option value="MINUMAN" ${m.jenis === 'MINUMAN' ? 'selected' : ''}>Minuman</option>
                <option value="MAKANAN" ${m.jenis === 'MAKANAN' ? 'selected' : ''}>Makanan</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label for="mf-nama">Nama menu</label>
            <input id="mf-nama" type="text" value="${esc(m.namaMenu)}" maxlength="80" required>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="mf-kategori">Kategori</label>
              <select id="mf-kategori">
                ${categories.map((c) => `<option value="${c.id}" ${c.id === Number(m.kategoriId) ? 'selected' : ''}>${esc(c.namaKategori)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="mf-harga">Harga (Rp)</label>
              <input id="mf-harga" type="number" min="1" step="1" value="${esc(m.harga)}" required>
              <span class="hint">Bilangan bulat rupiah, tanpa titik.</span>
            </div>
          </div>
          <div id="mf-makanan" class="field-row">
            <div class="field">
              <label for="mf-porsi">Porsi</label>
              <input id="mf-porsi" type="text" value="${esc(m.porsi || '1 porsi')}" maxlength="50">
            </div>
            <div class="field">
              <label for="mf-alergen">Alergen</label>
              <input id="mf-alergen" type="text" value="${esc(m.alergen || '-')}" maxlength="100" placeholder="contoh: Gluten, Susu">
            </div>
          </div>
          <div id="mf-minuman" class="field-row">
            <div class="field">
              <label for="mf-ukuran">Ukuran</label>
              <select id="mf-ukuran">
                ${Object.entries(UKURAN_LABEL).map(([k, v]) => `<option value="${k}" ${m.ukuran === k ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="mf-suhu">Suhu saji</label>
              <select id="mf-suhu">
                ${Object.entries(SUHU_LABEL).map(([k, v]) => `<option value="${k}" ${m.suhuSaji === k ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="field">
            <label for="mf-deskripsi">Deskripsi</label>
            <textarea id="mf-deskripsi" maxlength="300" placeholder="Deskripsi singkat menu">${esc(m.deskripsi)}</textarea>
          </div>
          <label class="check-line"><input id="mf-tersedia" type="checkbox" ${m.tersedia ? 'checked' : ''}> Tersedia untuk dipesan</label>
          <div class="modal-actions">
            <button type="button" class="btn" data-cancel>Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </form>`,
      onMount(body, close) {
        const form = body.querySelector('#menu-form');
        const jenisSel = form.querySelector('#mf-jenis');
        const syncJenis = () => {
          form.querySelector('#mf-makanan').classList.toggle('hidden', jenisSel.value !== 'MAKANAN');
          form.querySelector('#mf-minuman').classList.toggle('hidden', jenisSel.value !== 'MINUMAN');
        };
        syncJenis();
        jenisSel.addEventListener('change', syncJenis);
        form.querySelector('[data-cancel]').addEventListener('click', close);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const jenis = jenisSel.value;
          const payload = {
            kodeMenu: form.querySelector('#mf-kode').value.trim().toUpperCase(),
            namaMenu: form.querySelector('#mf-nama').value.trim(),
            jenis,
            kategoriId: Number(form.querySelector('#mf-kategori').value),
            harga: Number(form.querySelector('#mf-harga').value),
            deskripsi: form.querySelector('#mf-deskripsi').value.trim(),
            tersedia: form.querySelector('#mf-tersedia').checked
          };
          if (jenis === 'MAKANAN') {
            payload.porsi = form.querySelector('#mf-porsi').value.trim();
            payload.alergen = form.querySelector('#mf-alergen').value.trim();
          } else {
            payload.ukuran = form.querySelector('#mf-ukuran').value;
            payload.suhuSaji = form.querySelector('#mf-suhu').value;
          }
          const btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            if (existing) await api(`/menu-items/${existing.id}`, { method: 'PATCH', body: payload });
            else await api('/menu-items', { method: 'POST', body: payload });
            close();
            toast(existing ? 'Item menu diperbarui.' : 'Item menu ditambahkan.', 'ok');
            await load();
          } catch (err) {
            showFormError(form, err);
            btn.disabled = false;
          }
        });
      }
    });
  }

  function openCategoryManager() {
    openModal({
      title: 'Kelola Kategori Menu',
      wide: true,
      body: `
        <div id="cat-list" class="stack" style="gap:.5rem"></div>
        <hr style="border:none;border-top:1px dashed var(--line);margin:1rem 0">
        <form id="cat-add" novalidate>
          <div class="form-error" role="alert"></div>
          <div class="field-row">
            <div class="field"><label for="ca-nama">Nama kategori baru</label><input id="ca-nama" type="text" maxlength="60" placeholder="contoh: Signature" required></div>
            <div class="field"><label for="ca-desc">Deskripsi</label><input id="ca-desc" type="text" maxlength="200" placeholder="Opsional"></div>
          </div>
          <div class="modal-actions" style="margin-top:.2rem">
            <button type="button" class="btn" data-closemodal>Tutup</button>
            <button type="submit" class="btn btn-primary">＋ Tambah Kategori</button>
          </div>
        </form>`,
      onMount(body, close) {
        const list = body.querySelector('#cat-list');
        const addForm = body.querySelector('#cat-add');
        let editingId = null;
        body.querySelector('[data-closemodal]').addEventListener('click', close);

        async function refresh() {
          categories = await api('/categories');
          paintCategoryOptions();
          paintList();
          await load();
        }
        function paintList() {
          list.innerHTML = categories.map((c) => {
            if (editingId === c.id) {
              return `
                <form class="row" data-edit-form="${c.id}" style="gap:.4rem;align-items:center">
                  <input type="text" name="nama" value="${esc(c.namaKategori)}" maxlength="60" style="flex:1 1 180px" required aria-label="Nama kategori">
                  <input type="text" name="desc" value="${esc(c.deskripsi)}" maxlength="200" style="flex:1 1 200px" placeholder="Deskripsi" aria-label="Deskripsi kategori">
                  <button type="submit" class="btn btn-sm btn-primary">Simpan</button>
                  <button type="button" class="btn btn-sm" data-cancel-edit>Batal</button>
                </form>`;
            }
            return `
              <div class="row" style="gap:.4rem;border:1px solid var(--line);border-radius:9px;padding:.5rem .65rem">
                <div style="flex:1 1 200px">
                  <strong>${esc(c.namaKategori)}</strong> <span class="badge">${c.jumlahMenu} menu</span>
                  <div class="small muted">${esc(c.deskripsi || 'Tanpa deskripsi')}</div>
                </div>
                <button type="button" class="btn btn-sm" data-edit="${c.id}">Edit</button>
                <button type="button" class="btn btn-sm btn-danger" data-del="${c.id}" ${c.jumlahMenu > 0 ? 'title="Kategori dengan menu tidak dapat dihapus"' : ''}>Hapus</button>
              </div>`;
          }).join('') || '<div class="muted small">Belum ada kategori.</div>';
        }

        list.addEventListener('click', async (e) => {
          const editBtn = e.target.closest('[data-edit]');
          const delBtn = e.target.closest('[data-del]');
          const cancelBtn = e.target.closest('[data-cancel-edit]');
          if (editBtn) { editingId = Number(editBtn.dataset.edit); paintList(); }
          if (cancelBtn) { editingId = null; paintList(); }
          if (delBtn) {
            if (!window.confirm('Hapus kategori ini? Kategori yang masih dipakai menu tidak dapat dihapus.')) return;
            try {
              await api(`/categories/${delBtn.dataset.del}`, { method: 'DELETE' });
              toast('Kategori dihapus.', 'ok');
              await refresh();
            } catch (err) { toast(err.message, 'error'); }
          }
        });
        list.addEventListener('submit', async (e) => {
          const form = e.target.closest('[data-edit-form]');
          if (!form) return;
          e.preventDefault();
          try {
            await api(`/categories/${form.dataset.editForm}`, {
              method: 'PATCH',
              body: { namaKategori: form.querySelector('[name="nama"]').value.trim(), deskripsi: form.querySelector('[name="desc"]').value.trim() }
            });
            editingId = null;
            toast('Kategori diperbarui.', 'ok');
            await refresh();
          } catch (err) { toast(err.message, 'error'); }
        });
        addForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await api('/categories', {
              method: 'POST',
              body: { namaKategori: addForm.querySelector('#ca-nama').value.trim(), deskripsi: addForm.querySelector('#ca-desc').value.trim() }
            });
            addForm.reset();
            showFormError(addForm, '');
            toast('Kategori ditambahkan.', 'ok');
            await refresh();
          } catch (err) { showFormError(addForm, err); }
        });
        paintList();
      }
    });
  }

  container.addEventListener('click', async (e) => {
    const tab = e.target.closest('#menu-tabs .tab');
    if (tab) {
      container.querySelectorAll('#menu-tabs .tab').forEach((t) => t.classList.toggle('active', t === tab));
      filter.jenis = tab.dataset.jenis;
      paint();
      return;
    }
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'add') openMenuForm(null);
    else if (action === 'categories') openCategoryManager();
    else if (action === 'edit') openMenuForm(items.find((m) => m.id === Number(btn.dataset.id)));
    else if (action === 'toggle') {
      const item = items.find((m) => m.id === Number(btn.dataset.id));
      if (!item) return;
      btn.disabled = true;
      try {
        await api(`/menu-items/${item.id}`, { method: 'PATCH', body: { tersedia: !item.tersedia } });
        toast(`"${item.namaMenu}" ditandai ${!item.tersedia ? 'tersedia' : 'habis'}.`, 'ok');
        await load();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    } else if (action === 'delete') {
      const item = items.find((m) => m.id === Number(btn.dataset.id));
      if (!item) return;
      if (!window.confirm(`Hapus menu "${item.namaMenu}" (${item.kodeMenu})?`)) return;
      try {
        await api(`/menu-items/${item.id}`, { method: 'DELETE' });
        toast('Item menu dihapus.', 'ok');
        await load();
      } catch (err) { toast(err.message, 'error'); }
    }
  });

  catSelect.addEventListener('change', () => { filter.kategoriId = catSelect.value; paint(); });
  searchInput.addEventListener('input', () => { filter.q = searchInput.value; paint(); });

  try {
    await load();
  } catch (err) {
    listEl.innerHTML = `<div class="alert alert-danger">Gagal memuat menu: ${esc(err.message)}</div>`;
  }
}
