import { api } from '../api.js';
import { esc, fmtRp, toast, toastError, openModal, showFormError, emptyState, todayKey } from '../ui.js';

export async function render(container, ctx) {
  const { config, query } = ctx;
  const has = (f) => config.features.includes(f);
  const hasCustomers = has('pelangganTerdaftar');
  const hasPromo = has('promosiDiskon');
  const hasPct = has('diskonPersentase');
  const hasNom = has('diskonNominal');

  let menuItems = [];
  let categories = [];
  let tables = [];
  let customers = [];
  let promotions = [];
  const filter = { jenis: '', kategoriId: '', q: '' };
  const cart = [];

  container.innerHTML = `<div class="boot">Memuat kasir pemesanan…</div>`;

  try {
    const [m, c, t, cust, promo] = await Promise.all([
      api('/menu-items'),
      api('/categories'),
      api('/tables'),
      hasCustomers ? api('/customers') : Promise.resolve([]),
      hasPromo ? api('/promotions') : Promise.resolve([])
    ]);
    menuItems = m;
    categories = c;
    tables = t;
    customers = cust;
    promotions = promo;
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">Gagal memuat data pemesanan: ${esc(err.message)}</div>`;
    return;
  }

  const usablePromos = promotions.filter((p) => p.aktif && p.sedangBerlaku && ((p.jenisDiskon === 'PERSENTASE' && hasPct) || (p.jenisDiskon === 'NOMINAL' && hasNom)));

  container.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Pesan Baru</h1>
        <p>Pilih menu, atur jumlah dan catatan khusus, lalu buat pesanan. Subtotal, diskon, dan total dihitung di server.</p>
      </div>
    </div>
    <div class="pos-layout">
      <div class="card">
        <div class="card-head">
          <div class="tabs" style="margin-bottom:0" id="pos-tabs">
            <button class="tab active" data-jenis="">Semua</button>
            <button class="tab" data-jenis="MINUMAN">Minuman</button>
            <button class="tab" data-jenis="MAKANAN">Makanan</button>
          </div>
          <div class="row" style="gap:.4rem;flex-wrap:nowrap">
            <select id="pos-cat" style="max-width:170px" aria-label="Filter kategori">
              <option value="">Semua kategori</option>
              ${categories.map((c) => `<option value="${c.id}">${esc(c.namaKategori)}</option>`).join('')}
            </select>
            <input id="pos-search" type="search" placeholder="Cari menu…" style="max-width:170px" aria-label="Cari menu">
          </div>
        </div>
        <div class="card-body">
          <div id="pos-menu" class="pos-menu-grid"></div>
        </div>
      </div>

      <div class="card" style="position:sticky;top:70px">
        <div class="card-head">
          <h2>🧺 Keranjang Pesanan</h2>
          <button type="button" class="btn btn-sm" id="cart-clear">Kosongkan</button>
        </div>
        <div class="card-body">
          <div id="cart-lines"></div>
          <div class="form-error" id="order-error" role="alert" style="margin-top:.6rem"></div>
          <div class="field" style="margin-top:.7rem">
            <label for="ord-tipe">Tipe layanan</label>
            <select id="ord-tipe">
              <option value="MAKAN_DI_TEMPAT">Makan di Tempat</option>
              <option value="BAWA_PULANG">Bawa Pulang</option>
            </select>
          </div>
          <div class="field" id="ord-meja-field">
            <label for="ord-meja">Meja (hanya meja kosong)</label>
            <select id="ord-meja">
              ${tables.filter((t) => t.status === 'KOSONG').map((t) => `<option value="${t.id}">Meja ${esc(t.noMeja)} • kapasitas ${t.kapasitas}</option>`).join('') || '<option value="">(Tidak ada meja kosong)</option>'}
            </select>
          </div>
          ${hasCustomers ? `
            <div class="field">
              <label for="ord-pelanggan">Pelanggan terdaftar <span class="muted" style="font-weight:400">(opsional)</span></label>
              <div class="row" style="gap:.4rem;flex-wrap:nowrap">
                <select id="ord-pelanggan">
                  <option value="">Tanpa pelanggan (umum)</option>
                  ${customers.map((c) => `<option value="${c.id}">${esc(c.nama)} • ${esc(c.noTelepon)}${has('loyalitasPelanggan') ? ` • ${c.poinLoyalitas} poin` : ''}</option>`).join('')}
                </select>
                <button type="button" class="btn btn-sm" id="ord-add-customer" title="Tambah pelanggan baru">＋ Baru</button>
              </div>
            </div>` : ''}
          ${hasPromo ? `
            <div class="field">
              <label for="ord-promo">Kode promo <span class="muted" style="font-weight:400">(opsional, wajib pelanggan terdaftar)</span></label>
              <input id="ord-promo" type="text" list="promo-list" placeholder="contoh: HEMAT10" autocomplete="off" style="text-transform:uppercase">
              <datalist id="promo-list">
                ${usablePromos.map((p) => `<option value="${esc(p.kodePromo)}">${esc(p.namaPromo)} — ${p.jenisDiskon === 'PERSENTASE' ? `${p.nilaiDiskon}%` : fmtRp(p.nilaiDiskon)}</option>`).join('')}
              </datalist>
              <span class="hint" id="promo-hint">${usablePromos.length ? `Promo berlaku: ${usablePromos.map((p) => `${esc(p.kodePromo)} (${p.jenisDiskon === 'PERSENTASE' ? `${p.nilaiDiskon}%` : fmtRp(p.nilaiDiskon)})`).join(', ')}` : 'Belum ada promo yang berlaku.'}</span>
            </div>` : ''}
          <div class="field">
            <label for="ord-catatan">Catatan pesanan <span class="muted" style="font-weight:400">(opsional)</span></label>
            <input id="ord-catatan" type="text" maxlength="300" placeholder="contoh: dibungkus terpisah">
          </div>
          <div id="cart-totals" class="totals"></div>
          <button type="button" class="btn btn-primary btn-block" id="btn-submit-order" style="margin-top:.8rem">Buat Pesanan</button>
        </div>
      </div>
    </div>`;

  const menuEl = container.querySelector('#pos-menu');
  const linesEl = container.querySelector('#cart-lines');
  const totalsEl = container.querySelector('#cart-totals');
  const tipeSel = container.querySelector('#ord-tipe');
  const mejaField = container.querySelector('#ord-meja-field');
  const mejaSel = container.querySelector('#ord-meja');
  const pelangganSel = container.querySelector('#ord-pelanggan');
  const promoSel = container.querySelector('#ord-promo');
  const catatanInput = container.querySelector('#ord-catatan');
  const errorBox = container.querySelector('#order-error');

  if (query.meja) {
    const wanted = tables.find((t) => String(t.id) === String(query.meja) && t.status === 'KOSONG');
    if (wanted && mejaSel) mejaSel.value = String(wanted.id);
  }
  if (query.pelanggan && pelangganSel && customers.some((c) => String(c.id) === String(query.pelanggan))) {
    pelangganSel.value = String(query.pelanggan);
  }

  function paintMenu() {
    const q = filter.q.trim().toLowerCase();
    const shown = menuItems.filter((m) => {
      if (filter.jenis && m.jenis !== filter.jenis) return false;
      if (filter.kategoriId && m.kategoriId !== Number(filter.kategoriId)) return false;
      if (q && !`${m.namaMenu} ${m.kodeMenu}`.toLowerCase().includes(q)) return false;
      return true;
    });
    if (shown.length === 0) {
      menuEl.innerHTML = `<div style="grid-column:1/-1">${emptyState('🔎', 'Menu tidak ditemukan.')}</div>`;
      return;
    }
    menuEl.innerHTML = shown.map((m) => `
      <button type="button" class="menu-tile" data-menu="${m.id}" ${m.tersedia ? '' : 'disabled title="Menu sedang tidak tersedia"'}>
        <span class="mt-name">${esc(m.namaMenu)}</span>
        <span class="mt-meta">${esc(m.kategoriNama)} • ${m.jenis === 'MAKANAN' ? `Makanan • ${esc(m.porsi)}` : `Minuman • ${esc(m.ukuran || '')} ${esc(m.suhuSaji || '')}`.replace('  ', ' ')}</span>
        ${m.tersedia ? '' : '<span class="badge badge-red" style="align-self:flex-start">Habis</span>'}
        <span class="mt-price">${fmtRp(m.harga)}</span>
      </button>`).join('');
  }

  function subtotal() {
    return cart.reduce((s, c) => s + c.harga * c.jumlah, 0);
  }

  function previewDiscount(sub) {
    if (!hasPromo) return { diskon: 0, error: '' };
    const code = promoSel.value.trim().toUpperCase();
    if (!code) return { diskon: 0, error: '' };
    const p = promotions.find((x) => x.kodePromo === code);
    if (!p) return { diskon: 0, error: `Kode promo "${code}" tidak ditemukan.` };
    if (!p.aktif || !p.sedangBerlaku) return { diskon: 0, error: `Kode promo "${code}" sedang tidak berlaku.` };
    if (hasCustomers && (!pelangganSel || !pelangganSel.value)) return { diskon: 0, error: 'Promo hanya dapat digunakan untuk pelanggan terdaftar.' };
    const diskon = p.jenisDiskon === 'PERSENTASE'
      ? Math.floor((sub * p.nilaiDiskon) / 100)
      : Math.min(p.nilaiDiskon, sub);
    return { diskon, error: '', promo: p };
  }

  function paintTotals() {
    const sub = subtotal();
    const { diskon, error } = previewDiscount(sub);
    const total = Math.max(0, sub - diskon);
    const hint = container.querySelector('#promo-hint');
    if (hint && promoSel) {
      const base = usablePromos.length
        ? `Promo berlaku: ${usablePromos.map((p) => `${esc(p.kodePromo)} (${p.jenisDiskon === 'PERSENTASE' ? `${p.nilaiDiskon}%` : fmtRp(p.nilaiDiskon)})`).join(', ')}`
        : 'Belum ada promo yang berlaku.';
      hint.innerHTML = error ? `<span style="color:var(--danger)">${esc(error)}</span>` : base;
    }
    totalsEl.innerHTML = `
      <div class="t-row"><span>Subtotal (${cart.reduce((s, c) => s + c.jumlah, 0)} item)</span><span>${fmtRp(sub)}</span></div>
      ${diskon > 0 ? `<div class="t-row" style="color:var(--ok)"><span>Diskon promo</span><span>-${fmtRp(diskon)}</span></div>` : ''}
      <div class="t-row t-grand"><span>Total Harga</span><span>${fmtRp(total)}</span></div>`;
  }

  function paintCart() {
    if (cart.length === 0) {
      linesEl.innerHTML = `<div class="empty" style="padding:1.2rem .5rem"><span class="empty-ico">☕</span>Keranjang masih kosong.<br>Klik menu di sebelah kiri untuk menambahkan.</div>`;
    } else {
      linesEl.innerHTML = cart.map((c) => `
        <div class="cart-line">
          <div>
            <div class="cl-name">${esc(c.namaMenu)}</div>
            <div class="cl-sub">${fmtRp(c.harga)} × ${c.jumlah} = <strong>${fmtRp(c.harga * c.jumlah)}</strong></div>
          </div>
          <div class="row" style="gap:.25rem;flex-wrap:nowrap">
            <div class="qty-ctrl">
              <button type="button" data-cart="dec" data-id="${c.menuId}" aria-label="Kurangi jumlah">−</button>
              <span>${c.jumlah}</span>
              <button type="button" data-cart="inc" data-id="${c.menuId}" aria-label="Tambah jumlah">＋</button>
            </div>
            <button type="button" class="icon-btn" data-cart="remove" data-id="${c.menuId}" aria-label="Hapus dari keranjang" title="Hapus">✕</button>
          </div>
          <input type="text" data-note-for="${c.menuId}" value="${esc(c.catatanKhusus)}" maxlength="200" placeholder="Catatan khusus item (opsional)" style="grid-column:1/-1;padding:.3rem .5rem;font-size:.82rem" aria-label="Catatan khusus ${esc(c.namaMenu)}">
        </div>`).join('');
    }
    paintTotals();
  }

  function addToCart(menuId) {
    const m = menuItems.find((x) => x.id === menuId);
    if (!m || !m.tersedia) return;
    const line = cart.find((c) => c.menuId === menuId);
    if (line) line.jumlah += 1;
    else cart.push({ menuId: m.id, namaMenu: m.namaMenu, harga: m.harga, jenis: m.jenis, jumlah: 1, catatanKhusus: '' });
    errorBox.textContent = '';
    paintCart();
  }

  // ---------- Event: pilih menu ----------
  menuEl.addEventListener('click', (e) => {
    const tile = e.target.closest('[data-menu]');
    if (tile) addToCart(Number(tile.dataset.menu));
  });

  // ---------- Event: filter menu ----------
  container.querySelector('#pos-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab) return;
    container.querySelectorAll('#pos-tabs .tab').forEach((t) => t.classList.toggle('active', t === tab));
    filter.jenis = tab.dataset.jenis;
    paintMenu();
  });
  container.querySelector('#pos-cat').addEventListener('change', (e) => { filter.kategoriId = e.target.value; paintMenu(); });
  container.querySelector('#pos-search').addEventListener('input', (e) => { filter.q = e.target.value; paintMenu(); });

  // ---------- Event: keranjang ----------
  linesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cart]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const idx = cart.findIndex((c) => c.menuId === id);
    if (idx === -1) return;
    const action = btn.dataset.cart;
    if (action === 'inc') cart[idx].jumlah = Math.min(999, cart[idx].jumlah + 1);
    else if (action === 'dec') {
      cart[idx].jumlah -= 1;
      if (cart[idx].jumlah <= 0) cart.splice(idx, 1);
    } else if (action === 'remove') cart.splice(idx, 1);
    paintCart();
  });
  linesEl.addEventListener('input', (e) => {
    const note = e.target.closest('[data-note-for]');
    if (!note) return;
    const line = cart.find((c) => c.menuId === Number(note.dataset.noteFor));
    if (line) line.catatanKhusus = note.value;
  });

  container.querySelector('#cart-clear').addEventListener('click', () => {
    if (cart.length === 0) return;
    cart.length = 0;
    paintCart();
  });

  function syncLayanan() {
    mejaField.classList.toggle('hidden', tipeSel.value !== 'MAKAN_DI_TEMPAT');
    paintTotals();
  }
  tipeSel.addEventListener('change', syncLayanan);
  if (pelangganSel) pelangganSel.addEventListener('change', paintTotals);
  if (promoSel) promoSel.addEventListener('input', paintTotals);

  // ---------- Pelanggan baru cepat (FR-CUS-01) ----------
  const addCustomerBtn = container.querySelector('#ord-add-customer');
  if (addCustomerBtn) {
    addCustomerBtn.addEventListener('click', () => {
      openModal({
        title: 'Tambah Pelanggan Baru',
        body: `
          <form id="quick-customer-form" novalidate>
            <div class="form-error" role="alert"></div>
            <div class="field"><label for="qc-nama">Nama pelanggan</label><input id="qc-nama" type="text" maxlength="80" required></div>
            <div class="field"><label for="qc-telp">Nomor telepon</label><input id="qc-telp" type="text" maxlength="20" placeholder="contoh: 081234567890" required></div>
            <div class="modal-actions">
              <button type="button" class="btn" data-cancel>Batal</button>
              <button type="submit" class="btn btn-primary">Simpan</button>
            </div>
          </form>`,
        onMount(body, close) {
          const form = body.querySelector('#quick-customer-form');
          form.querySelector('[data-cancel]').addEventListener('click', close);
          form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = form.querySelector('button[type="submit"]');
            btn.disabled = true;
            try {
              const created = await api('/customers', {
                method: 'POST',
                body: { nama: form.querySelector('#qc-nama').value.trim(), noTelepon: form.querySelector('#qc-telp').value.trim() }
              });
              customers.push(created);
              customers.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
              pelangganSel.innerHTML = `<option value="">Tanpa pelanggan (umum)</option>${customers.map((c) => `<option value="${c.id}">${esc(c.nama)} • ${esc(c.noTelepon)}${has('loyalitasPelanggan') ? ` • ${c.poinLoyalitas} poin` : ''}</option>`).join('')}`;
              pelangganSel.value = String(created.id);
              close();
              toast(`Pelanggan ${created.nama} ditambahkan.`, 'ok');
              paintTotals();
            } catch (err) {
              showFormError(form, err);
              btn.disabled = false;
            }
          });
        }
      });
    });
  }

  // ---------- Buat pesanan (FR-ORD-01..03) ----------
  container.querySelector('#btn-submit-order').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    errorBox.textContent = '';
    if (cart.length === 0) {
      errorBox.textContent = 'Keranjang masih kosong. Tambahkan minimal satu item menu.';
      return;
    }
    const tipeLayanan = tipeSel.value;
    const payload = {
      tipeLayanan,
      catatan: catatanInput.value.trim(),
      items: cart.map((c) => ({ menuId: c.menuId, jumlah: c.jumlah, catatanKhusus: c.catatanKhusus.trim() }))
    };
    if (tipeLayanan === 'MAKAN_DI_TEMPAT') {
      if (!mejaSel.value) {
        errorBox.textContent = 'Tidak ada meja kosong yang dapat dipilih untuk pesanan makan di tempat.';
        return;
      }
      payload.mejaId = Number(mejaSel.value);
    }
    if (pelangganSel && pelangganSel.value) payload.pelangganId = Number(pelangganSel.value);
    if (promoSel && promoSel.value.trim()) payload.kodePromo = promoSel.value.trim().toUpperCase();

    btn.disabled = true;
    btn.textContent = 'Menyimpan pesanan…';
    try {
      const order = await api('/orders', { method: 'POST', body: payload });
      toast(`Pesanan ${order.noPesanan} dibuat • Total ${fmtRp(order.totalHarga)}`, 'ok');
      ctx.navigate('#/orders');
    } catch (err) {
      errorBox.textContent = err.message;
      btn.disabled = false;
      btn.textContent = 'Buat Pesanan';
    }
  });

  paintMenu();
  paintCart();
  syncLayanan();
  void todayKey;
  void toastError;
}
