import { api } from '../api.js';
import { esc, fmtRp, fmtDateKey, todayKey, addDaysKey, openModal, toast, showFormError, emptyState } from '../ui.js';

export async function render(container, ctx) {
  const { config, user } = ctx;
  const has = (f) => config.features.includes(f);
  const isPemilik = user.peran === 'PEMILIK';
  const enabledTypes = [];
  if (has('diskonPersentase')) enabledTypes.push('PERSENTASE');
  if (has('diskonNominal')) enabledTypes.push('NOMINAL');
  let promos = [];

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Promosi Diskon</h1>
        <p>Kelola kode promo berperiode. Promo hanya dapat diterapkan pada pesanan <strong>pelanggan terdaftar</strong> dan maksimal satu promo per pesanan.</p>
      </div>
      <div class="page-actions">
        ${isPemilik ? '<button type="button" class="btn btn-primary" data-action="add">＋ Tambah Promosi</button>' : ''}
      </div>
    </div>
    <div class="alert alert-info" style="margin-bottom:1rem">
      💡 Jenis diskon yang aktif pada produk <strong>${esc(config.name)}</strong>:
      ${enabledTypes.map((t) => `<span class="badge badge-accent">${t === 'PERSENTASE' ? 'Diskon Persentase' : 'Diskon Nominal'}</span>`).join(' ')}
    </div>
    <div class="card">
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Kode</th><th>Nama promo</th><th>Jenis</th><th class="right">Nilai</th><th>Periode</th><th>Status</th>${isPemilik ? '<th class="right">Aksi</th>' : ''}</tr></thead>
          <tbody id="promo-body"></tbody>
        </table>
      </div>
    </div>`;

  const tbody = container.querySelector('#promo-body');

  function statusBadge(p) {
    const today = todayKey();
    if (!p.aktif) return '<span class="badge badge-gray">Nonaktif</span>';
    if (today < p.tanggalMulai) return '<span class="badge badge-blue">Belum mulai</span>';
    if (today > p.tanggalAkhir) return '<span class="badge badge-red">Kedaluwarsa</span>';
    return '<span class="badge badge-green">Berlaku</span>';
  }

  function paint() {
    if (promos.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${isPemilik ? 7 : 6}">${emptyState('🏷', 'Belum ada promosi.')}</td></tr>`;
      return;
    }
    tbody.innerHTML = promos.map((p) => `
      <tr>
        <td><strong class="mono">${esc(p.kodePromo)}</strong></td>
        <td>${esc(p.namaPromo)}</td>
        <td>${p.jenisDiskon === 'PERSENTASE' ? '<span class="badge badge-blue">Persentase</span>' : '<span class="badge badge-accent">Nominal</span>'}</td>
        <td class="right"><strong>${p.jenisDiskon === 'PERSENTASE' ? `${p.nilaiDiskon}%` : fmtRp(p.nilaiDiskon)}</strong></td>
        <td class="small nowrap">${fmtDateKey(p.tanggalMulai)} – ${fmtDateKey(p.tanggalAkhir)}</td>
        <td>${statusBadge(p)}</td>
        ${isPemilik ? `<td class="right nowrap">
          <button type="button" class="btn btn-sm" data-action="toggle" data-id="${p.id}">${p.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
          <button type="button" class="btn btn-sm" data-action="edit" data-id="${p.id}">Edit</button>
          <button type="button" class="btn btn-sm btn-danger" data-action="delete" data-id="${p.id}">Hapus</button>
        </td>` : ''}
      </tr>`).join('');
  }

  async function load() {
    try {
      promos = await api('/promotions');
      paint();
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="7"><div class="alert alert-danger">Gagal memuat promosi: ${esc(err.message)}</div></td></tr>`;
    }
  }

  function openForm(existing) {
    const p = existing || {
      kodePromo: '', namaPromo: '', jenisDiskon: enabledTypes[0], nilaiDiskon: '',
      tanggalMulai: todayKey(), tanggalAkhir: addDaysKey(todayKey(), 30), aktif: true
    };
    const selectedType = enabledTypes.includes(p.jenisDiskon) ? p.jenisDiskon : enabledTypes[0];
    openModal({
      title: existing ? `Edit Promosi: ${p.kodePromo}` : 'Tambah Promosi',
      body: `
        <form id="promo-form" novalidate>
          <div class="form-error" role="alert"></div>
          <div class="field-row">
            <div class="field">
              <label for="pf-kode">Kode promo</label>
              <input id="pf-kode" type="text" maxlength="20" value="${esc(p.kodePromo)}" placeholder="contoh: HEMAT10" style="text-transform:uppercase" required>
              <span class="hint">3-20 karakter: huruf, angka, tanda hubung. Disimpan huruf besar.</span>
            </div>
            <div class="field">
              <label for="pf-jenis">Jenis diskon</label>
              <select id="pf-jenis">
                ${enabledTypes.map((t) => `<option value="${t}" ${t === selectedType ? 'selected' : ''}>${t === 'PERSENTASE' ? 'Persentase (%)' : 'Nominal (Rp)'}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="field">
            <label for="pf-nama">Nama promo</label>
            <input id="pf-nama" type="text" maxlength="80" value="${esc(p.namaPromo)}" required>
          </div>
          <div class="field">
            <label for="pf-nilai" id="pf-nilai-label">Nilai diskon</label>
            <input id="pf-nilai" type="number" min="1" step="1" value="${esc(p.nilaiDiskon)}" required>
            <span class="hint" id="pf-nilai-hint"></span>
          </div>
          <div class="field-row">
            <div class="field"><label for="pf-mulai">Tanggal mulai</label><input id="pf-mulai" type="date" value="${esc(p.tanggalMulai)}" required></div>
            <div class="field"><label for="pf-akhir">Tanggal akhir</label><input id="pf-akhir" type="date" value="${esc(p.tanggalAkhir)}" required></div>
          </div>
          <label class="check-line"><input id="pf-aktif" type="checkbox" ${p.aktif ? 'checked' : ''}> Promosi aktif</label>
          <div class="modal-actions">
            <button type="button" class="btn" data-cancel>Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </form>`,
      onMount(body, close) {
        const form = body.querySelector('#promo-form');
        const jenisSel = form.querySelector('#pf-jenis');
        const syncJenis = () => {
          const pct = jenisSel.value === 'PERSENTASE';
          form.querySelector('#pf-nilai').max = pct ? '100' : '100000000';
          form.querySelector('#pf-nilai-hint').textContent = pct
            ? 'Persentase 1-100 dari subtotal. Diskon = floor(subtotal × persentase / 100).'
            : 'Potongan nominal rupiah, dibatasi maksimal sebesar subtotal.';
        };
        syncJenis();
        jenisSel.addEventListener('change', syncJenis);
        form.querySelector('[data-cancel]').addEventListener('click', close);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const payload = {
            kodePromo: form.querySelector('#pf-kode').value.trim().toUpperCase(),
            namaPromo: form.querySelector('#pf-nama').value.trim(),
            jenisDiskon: jenisSel.value,
            nilaiDiskon: Number(form.querySelector('#pf-nilai').value),
            tanggalMulai: form.querySelector('#pf-mulai').value,
            tanggalAkhir: form.querySelector('#pf-akhir').value,
            aktif: form.querySelector('#pf-aktif').checked
          };
          const btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            if (existing) await api(`/promotions/${existing.id}`, { method: 'PATCH', body: payload });
            else await api('/promotions', { method: 'POST', body: payload });
            close();
            toast(existing ? 'Promosi diperbarui.' : 'Promosi ditambahkan.', 'ok');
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
    const promo = promos.find((p) => p.id === Number(id));
    if (action === 'add') openForm(null);
    else if (action === 'edit' && promo) openForm(promo);
    else if (action === 'toggle' && promo) {
      btn.disabled = true;
      try {
        await api(`/promotions/${promo.id}`, { method: 'PATCH', body: { aktif: !promo.aktif } });
        toast(`Promosi ${promo.kodePromo} ${!promo.aktif ? 'diaktifkan' : 'dinonaktifkan'}.`, 'ok');
        await load();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    } else if (action === 'delete' && promo) {
      if (!window.confirm(`Hapus promosi ${promo.kodePromo}? Pesanan lama yang memakai kode ini tidak berubah.`)) return;
      try {
        await api(`/promotions/${promo.id}`, { method: 'DELETE' });
        toast('Promosi dihapus.', 'ok');
        await load();
      } catch (err) { toast(err.message, 'error'); }
    }
  });

  await load();
}
