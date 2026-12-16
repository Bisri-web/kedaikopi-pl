import { api } from '../api.js';
import { esc, roleLabel } from '../ui.js';

const DEMO_ACCOUNTS = [
  { peran: 'PEMILIK', username: 'pemilik', password: 'pemilik123' },
  { peran: 'KASIR', username: 'kasir', password: 'kasir123' },
  { peran: 'PRAMUSAJI', username: 'pramusaji', password: 'pramusaji123' },
  { peran: 'BARISTA', username: 'barista', password: 'barista123' },
  { peran: 'STAF_DAPUR', username: 'dapur', password: 'dapur123' }
];

export async function render(container, ctx) {
  const { config } = ctx;
  const aktif = config.featureCatalog.filter((f) => f.enabled);
  container.innerHTML = `
    <div class="login-wrap">
      <div class="login-card">
        <section class="login-hero">
          <span class="logo" aria-hidden="true">☕</span>
          <div>
            <h1>${esc(config.name)}</h1>
            <div class="tagline">${esc(config.tagline)}</div>
          </div>
          <p>${esc(config.description)}</p>
          <div class="hero-badges">
            <span>Produk: ${esc(config.name)}</span>
            <span>${aktif.length} fitur aktif</span>
            ${aktif.slice(0, 6).map((f) => `<span>${esc(f.name)}</span>`).join('')}
            ${aktif.length > 6 ? `<span>+${aktif.length - 6} lainnya</span>` : ''}
          </div>
        </section>
        <form class="login-form" id="login-form" novalidate>
          <div>
            <h2>Masuk ke aplikasi</h2>
            <div class="muted small">Gunakan akun staf kedai untuk melanjutkan.</div>
          </div>
          <div class="form-error" role="alert"></div>
          <div class="field">
            <label for="login-username">Nama pengguna</label>
            <input id="login-username" name="username" type="text" autocomplete="username" placeholder="contoh: pemilik" required autofocus>
          </div>
          <div class="field">
            <label for="login-password">Kata sandi</label>
            <input id="login-password" name="password" type="password" autocomplete="current-password" placeholder="Kata sandi" required>
          </div>
          <button type="submit" class="btn btn-primary btn-block" id="login-submit">Masuk</button>
          <div class="demo-accounts">
            <div class="demo-title">Akun demo per peran (klik untuk mengisi otomatis):</div>
            <div class="demo-grid">
              ${DEMO_ACCOUNTS.map((a) => `<button type="button" class="demo-btn" data-u="${a.username}" data-p="${a.password}">${esc(roleLabel(a.peran))} · ${a.username}</button>`).join('')}
            </div>
          </div>
        </form>
      </div>
    </div>`;

  const form = container.querySelector('#login-form');
  const errorBox = form.querySelector('.form-error');
  const submit = form.querySelector('#login-submit');

  form.querySelectorAll('.demo-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      form.querySelector('#login-username').value = btn.dataset.u;
      form.querySelector('#login-password').value = btn.dataset.p;
      errorBox.textContent = '';
      submit.focus();
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.textContent = '';
    const username = form.querySelector('#login-username').value.trim();
    const password = form.querySelector('#login-password').value;
    if (!username || !password) {
      errorBox.textContent = 'Nama pengguna dan kata sandi wajib diisi.';
      return;
    }
    submit.disabled = true;
    submit.textContent = 'Memeriksa…';
    try {
      const data = await api('/auth/login', { method: 'POST', body: { username, password } });
      ctx.onLogin(data.user);
    } catch (err) {
      errorBox.textContent = err.message;
      submit.disabled = false;
      submit.textContent = 'Masuk';
    }
  });
}
