import { api } from '../api.js';
import { esc, fmtDateKey, todayKey, roleLabel, openModal, toast, showFormError, emptyState } from '../ui.js';

export async function render(container, ctx) {
  const { user } = ctx;
  const isPemilik = user.peran === 'PEMILIK';
  let shifts = [];
  let staff = [];
  let tanggal = '';

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Shift Kerja</h1>
        <p>Jadwal shift kerja karyawan. ${isPemilik ? 'Sebagai Pemilik Anda dapat menambah, mengubah, dan menghapus shift.' : 'Semua staf dapat melihat jadwal shift.'}</p>
      </div>
      <div class="page-actions">
        <input type="date" id="shf-date" style="max-width:170px" aria-label="Filter tanggal shift">
        <button type="button" class="btn btn-sm" id="shf-reset">Semua tanggal</button>
        ${isPemilik ? '<button type="button" class="btn btn-primary" data-action="add">＋ Tambah Shift</button>' : ''}
      </div>
    </div>
    <div id="shf-list" class="grid grid-auto"></div>`;

  const listEl = container.querySelector('#shf-list');
  const dateInput = container.querySelector('#shf-date');

  function paint() {
    if (shifts.length === 0) {
      listEl.innerHTML = `<div class="card" style="grid-column:1/-1">${emptyState('🗓', tanggal ? 'Tidak ada shift pada tanggal tersebut.' : 'Belum ada jadwal shift.')}</div>`;
      return;
    }
    const today = todayKey();
    const grouped = new Map();
    for (const s of shifts) {
      if (!grouped.has(s.tanggal)) grouped.set(s.tanggal, []);
      grouped.get(s.tanggal).push(s);
    }
    listEl.innerHTML = [...grouped.entries()].map(([date, list]) => `
      <div style="grid-column:1/-1;margin-top:.25rem">
        <div class="row" style="gap:.5rem">
          <h2 style="font-size:1rem">${fmtDateKey(date)}</h2>
          ${date === today ? '<span class="badge badge-accent">Hari ini</span>' : ''}
          ${date < today ? '<span class="badge badge-gray">Sudah lewat</span>' : ''}
          ${date > today ? '<span class="badge badge-blue">Akan datang</span>' : ''}
        </div>
      </div>
      ${list.map((s) => `
        <article class="card card-pad" style="display:flex;flex-direction:column;gap:.4rem">
          <div class="row">
            <strong style="flex:1">${esc(s.namaShift)}</strong>
            <span class="badge badge-accent">🕒 ${esc(s.jamMulai)}–${esc(s.jamSelesai)}</span>
          </div>
          <div class="small muted">Karyawan bertugas (${s.karyawan.length}):</div>
          <div class="row" style="gap:.3rem">
            ${s.karyawan.length === 0
              ? '<span class="small muted">Belum ada karyawan ditugaskan.</span>'
              : s.karyawan.map((k) => `<span class="badge" title="${esc(roleLabel(k.peran))}">${esc(k.nama)}${k.peran ? ` • ${esc(roleLabel(k.peran))}` : ''}</span>`).join('')}
          </div>
          ${isPemilik ? `
            <div class="row" style="margin-top:.3rem">
              <button type="button" class="btn btn-sm" data-action="edit" data-id="${s.id}">Edit</button>
              <button type="button" class="btn btn-sm btn-danger" data-action="delete" data-id="${s.id}">Hapus</button>
            </div>` : ''}
        </article>`).join('')}
    `).join('');
  }

  async function load() {
    try {
      const [s, u] = await Promise.all([
        api(`/shifts${tanggal ? `?tanggal=${tanggal}` : ''}`),
        isPemilik ? api('/users') : Promise.resolve([])
      ]);
      shifts = s;
      if (isPemilik) staff = u.filter((x) => x.aktif !== false && x.peran !== 'PEMILIK');
      paint();
    } catch (err) {
      listEl.innerHTML = `<div class="alert alert-danger" style="grid-column:1/-1">Gagal memuat shift: ${esc(err.message)}</div>`;
    }
  }

  function openForm(existing) {
    const s = existing || { namaShift: '', tanggal: todayKey(), jamMulai: '08:00', jamSelesai: '14:00', karyawanIds: [] };
    openModal({
      title: existing ? `Edit Shift: ${s.namaShift}` : 'Tambah Shift Kerja',
      body: `
        <form id="shift-form" novalidate>
          <div class="form-error" role="alert"></div>
          <div class="field">
            <label for="sf-nama">Nama shift</label>
            <input id="sf-nama" type="text" maxlength="50" value="${esc(s.namaShift)}" placeholder="contoh: Shift Pagi" required>
          </div>
          <div class="field-row-3">
            <div class="field"><label for="sf-tanggal">Tanggal</label><input id="sf-tanggal" type="date" value="${esc(s.tanggal)}" required></div>
            <div class="field"><label for="sf-mulai">Jam mulai</label><input id="sf-mulai" type="time" value="${esc(s.jamMulai)}" required></div>
            <div class="field"><label for="sf-selesai">Jam selesai</label><input id="sf-selesai" type="time" value="${esc(s.jamSelesai)}" required></div>
          </div>
          <div class="field">
            <label>Karyawan bertugas</label>
            <div class="grid grid-2" style="gap:.35rem">
              ${staff.length === 0 ? '<span class="small muted">Tidak ada karyawan aktif.</span>' : staff.map((u) => `
                <label class="check-line" style="border:1px solid var(--line);border-radius:8px;padding:.4rem .55rem">
                  <input type="checkbox" value="${u.id}" ${s.karyawanIds.includes(u.id) ? 'checked' : ''}>
                  <span>${esc(u.nama)} <span class="muted small">• ${esc(roleLabel(u.peran))}</span></span>
                </label>`).join('')}
            </div>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn" data-cancel>Batal</button>
            <button type="submit" class="btn btn-primary">Simpan</button>
          </div>
        </form>`,
      onMount(body, close) {
        const form = body.querySelector('#shift-form');
        form.querySelector('[data-cancel]').addEventListener('click', close);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const payload = {
            namaShift: form.querySelector('#sf-nama').value.trim(),
            tanggal: form.querySelector('#sf-tanggal').value,
            jamMulai: form.querySelector('#sf-mulai').value,
            jamSelesai: form.querySelector('#sf-selesai').value,
            karyawanIds: [...form.querySelectorAll('input[type="checkbox"]:checked')].map((c) => Number(c.value))
          };
          const btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            if (existing) await api(`/shifts/${existing.id}`, { method: 'PATCH', body: payload });
            else await api('/shifts', { method: 'POST', body: payload });
            close();
            toast(existing ? 'Shift diperbarui.' : 'Shift ditambahkan.', 'ok');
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
    else if (action === 'edit') {
      const shift = shifts.find((s) => s.id === Number(id));
      if (shift) openForm(shift);
    } else if (action === 'delete') {
      const shift = shifts.find((s) => s.id === Number(id));
      if (!shift) return;
      if (!window.confirm(`Hapus ${shift.namaShift} tanggal ${fmtDateKey(shift.tanggal)}?`)) return;
      try {
        await api(`/shifts/${shift.id}`, { method: 'DELETE' });
        toast('Shift dihapus.', 'ok');
        await load();
      } catch (err) { toast(err.message, 'error'); }
    }
  });
  dateInput.addEventListener('change', () => { tanggal = dateInput.value; load(); });
  container.querySelector('#shf-reset').addEventListener('click', () => { tanggal = ''; dateInput.value = ''; load(); });

  await load();
}
