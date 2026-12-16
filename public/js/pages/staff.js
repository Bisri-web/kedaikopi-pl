import { api } from '../api.js';
import { esc, fmtRp, fmtDateKey, roleLabel, todayKey, openModal, toast, showFormError, emptyState } from '../ui.js';

const PERAN = ['PEMILIK', 'KASIR', 'PRAMUSAJI', 'BARISTA', 'STAF_DAPUR'];

const ROLE_FIELD = {
  KASIR: { id: 'uf-target', key: 'targetPenjualanHarian', label: 'Target penjualan harian (Rp)', type: 'number', fallback: 0, hint: 'Bilangan bulat ≥ 0.' },
  PRAMUSAJI: { id: 'uf-area', key: 'areaLayanan', label: 'Area layanan', type: 'text', fallback: '', hint: 'contoh: Area Indoor, Teras.' },
  BARISTA: { id: 'uf-spes', key: 'spesialisasi', label: 'Spesialisasi', type: 'text', fallback: '', hint: 'contoh: Espresso & Manual Brew.' },
  STAF_DAPUR: { id: 'uf-keahlian', key: 'keahlianMasak', label: 'Keahlian masak', type: 'text', fallback: '', hint: 'contoh: Pastry & Makanan Ringan.' }
};

export async function render(container, ctx) {
  const { user: me } = ctx;
  let users = [];

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Pengguna & Peran</h1>
        <p>Kelola akun staf kedai: tambah akun, ubah data, atur ulang kata sandi, dan nonaktifkan akun. Peran menentukan hak akses di seluruh aplikasi.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" data-action="add">＋ Tambah Staf</button>
      </div>
    </div>
    <div class="card">
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>#</th><th>Nama</th><th>Nama pengguna</th><th>Peran</th><th>Kontak</th><th>Tanggal masuk</th><th>Status</th><th class="right">Aksi</th></tr></thead>
          <tbody id="staff-body"></tbody>
        </table>
      </div>
    </div>`;

  const tbody = container.querySelector('#staff-body');

  function roleInfo(u) {
    if (u.peran === 'KASIR') return `Target harian: ${fmtRp(u.targetPenjualanHarian || 0)}`;
    if (u.peran === 'PRAMUSAJI') return `Area: ${u.areaLayanan || '-'}`;
    if (u.peran === 'BARISTA') return `Spesialisasi: ${u.spesialisasi || '-'}`;
    if (u.peran === 'STAF_DAPUR') return `Keahlian: ${u.keahlianMasak || '-'}`;
    return 'Pemilik usaha';
  }

  function paint() {
    if (users.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8">${emptyState('👤', 'Belum ada akun staf.')}</td></tr>`;
      return;
    }
    tbody.innerHTML = users.map((u, i) => `
      <tr>
        <td class="muted">${i + 1}</td>
        <td><strong>${esc(u.nama)}</strong>${u.id === me.id ? ' <span class="badge badge-accent">Anda</span>' : ''}</td>
        <td class="mono">${esc(u.username)}</td>
        <td><span class="badge ${u.peran === 'PEMILIK' ? 'badge-accent' : 'badge-blue'}">${esc(roleLabel(u.peran))}</span><div class="small muted">${esc(roleInfo(u))}</div></td>
        <td class="nowrap">${esc(u.noTelepon || '-')}</td>
        <td class="nowrap small">${u.tanggalMasuk ? fmtDateKey(u.tanggalMasuk) : '-'}</td>
        <td>${u.aktif === false ? '<span class="badge badge-red">Nonaktif</span>' : '<span class="badge badge-green">Aktif</span>'}</td>
        <td class="right nowrap">
          <button type="button" class="btn btn-sm" data-action="edit" data-id="${u.id}">Edit</button>
          <button type="button" class="btn btn-sm ${u.aktif === false ? 'btn-ok' : 'btn-danger'}" data-action="toggle" data-id="${u.id}" ${u.id === me.id ? 'disabled title="Tidak dapat menonaktifkan akun sendiri"' : ''}>${u.aktif === false ? 'Aktifkan' : 'Nonaktifkan'}</button>
        </td>
      </tr>`).join('');
  }

  async function load() {
    try {
      users = await api('/users');
      paint();
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="8"><div class="alert alert-danger">Gagal memuat pengguna: ${esc(err.message)}</div></td></tr>`;
    }
  }

  function openForm(existing) {
    const u = existing || { nama: '', username: '', peran: 'KASIR', noTelepon: '', tanggalMasuk: todayKey(), aktif: true };
    openModal({
      title: existing ? `Edit Staf: ${u.nama}` : 'Tambah Staf',
      wide: true,
      body: `
        <form id="staff-form" novalidate>
          <div class="form-error" role="alert"></div>
          <div class="field-row">
            <div class="field">
              <label for="uf-nama">Nama lengkap</label>
              <input id="uf-nama" type="text" maxlength="80" value="${esc(u.nama)}" required>
            </div>
            <div class="field">
              <label for="uf-peran">Peran</label>
              <select id="uf-peran">
                ${PERAN.map((p) => `<option value="${p}" ${p === u.peran ? 'selected' : ''}>${roleLabel(p)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="uf-username">Nama pengguna</label>
              <input id="uf-username" type="text" maxlength="30" value="${esc(u.username)}" placeholder="contoh: barista3" autocomplete="off" required>
              <span class="hint">3-30 karakter: huruf kecil, angka, titik, garis bawah, strip.</span>
            </div>
            <div class="field">
              <label for="uf-pass">Kata sandi ${existing ? '<span class="muted" style="font-weight:400">(kosongkan jika tidak diubah)</span>' : ''}</label>
              <input id="uf-pass" type="password" minlength="6" autocomplete="new-password" placeholder="Minimal 6 karakter" ${existing ? '' : 'required'}>
            </div>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="uf-telp">Nomor telepon <span class="muted" style="font-weight:400">(opsional)</span></label>
              <input id="uf-telp" type="text" maxlength="20" value="${esc(u.noTelepon || '')}" placeholder="contoh: 081200000007">
            </div>
            <div class="field">
              <label for="uf-masuk">Tanggal masuk</label>
              <input id="uf-masuk" type="date" value="${esc(u.tanggalMasuk || todayKey())}" required>
            </div>
          </div>
          <div class="field-row">
            <div class="field" id="uf-role-field">
              <label for="uf-role-value" id="uf-role-label"></label>
              <input id="uf-role-value" type="text">
              <span class="hint" id="uf-role-hint"></span>
            </div>
            ${existing ? `<div class="field"><label>Status akun</label><label class="check-line" style="height:38px"><input id="uf-aktif" type="checkbox" ${u.aktif !== false ? 'checked' : ''} ${existing.id === me.id ? 'disabled' : ''}> Aktif (dapat login)</label></div>` : ''}
          </div>
          <div class="modal-actions">
            <button type="button" class="btn" data-cancel>Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </form>`,
      onMount(body, close) {
        const form = body.querySelector('#staff-form');
        const peranSel = form.querySelector('#uf-peran');
        const roleField = form.querySelector('#uf-role-field');
        const roleLabelEl = form.querySelector('#uf-role-label');
        const roleInput = form.querySelector('#uf-role-value');
        const roleHint = form.querySelector('#uf-role-hint');
        const passInput = form.querySelector('#uf-pass');

        function syncRole() {
          const def = ROLE_FIELD[peranSel.value];
          if (!def) { roleField.classList.add('hidden'); return; }
          roleField.classList.remove('hidden');
          roleLabelEl.textContent = def.label;
          roleHint.textContent = def.hint;
          roleInput.type = def.type;
          if (def.type === 'number') { roleInput.min = '0'; roleInput.step = '1'; } else { roleInput.removeAttribute('min'); roleInput.removeAttribute('step'); }
          roleInput.value = existing ? (existing[def.key] ?? def.fallback) : def.fallback;
        }
        syncRole();
        peranSel.addEventListener('change', syncRole);
        form.querySelector('[data-cancel]').addEventListener('click', close);

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const peran = peranSel.value;
          const payload = {
            nama: form.querySelector('#uf-nama').value.trim(),
            peran,
            username: form.querySelector('#uf-username').value.trim().toLowerCase(),
            noTelepon: form.querySelector('#uf-telp').value.trim(),
            tanggalMasuk: form.querySelector('#uf-masuk').value
          };
          const password = passInput.value;
          if (password) payload.password = password;
          const def = ROLE_FIELD[peran];
          if (def) payload[def.key] = def.type === 'number' ? Number(roleInput.value) : roleInput.value.trim();
          if (existing) {
            const aktifBox = form.querySelector('#uf-aktif');
            if (aktifBox && !aktifBox.disabled) payload.aktif = aktifBox.checked;
          } else if (!password) {
            showFormError(form, { message: 'Kata sandi wajib diisi untuk akun baru.' });
            return;
          }
          const btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            if (existing) await api(`/users/${existing.id}`, { method: 'PATCH', body: payload });
            else await api('/users', { method: 'POST', body: payload });
            close();
            toast(existing ? 'Akun staf diperbarui.' : 'Akun staf ditambahkan.', 'ok');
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
    const target = users.find((u) => u.id === Number(id));
    if (action === 'add') openForm(null);
    else if (action === 'edit' && target) openForm(target);
    else if (action === 'toggle' && target) {
      const next = target.aktif === false;
      if (!next && !window.confirm(`Nonaktifkan akun "${target.nama}" (${target.username})? Akun tidak dapat login dan sesi aktifnya dihapus.`)) return;
      btn.disabled = true;
      try {
        await api(`/users/${target.id}`, { method: 'PATCH', body: { aktif: next } });
        toast(`Akun ${target.nama} ${next ? 'diaktifkan' : 'dinonaktifkan'}.`, 'ok');
        await load();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    }
  });

  await load();
}
