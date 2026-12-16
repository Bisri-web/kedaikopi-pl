import { api } from './api.js';
import { esc, roleLabel, toast } from './ui.js';
import * as loginPage from './pages/login.js';
import * as dashboardPage from './pages/dashboard.js';
import * as orderNewPage from './pages/order-new.js';
import * as ordersPage from './pages/orders.js';
import * as prepPage from './pages/prep.js';
import * as tablesPage from './pages/tables.js';
import * as menuPage from './pages/menu.js';
import * as customersPage from './pages/customers.js';
import * as promotionsPage from './pages/promotions.js';
import * as inventoryPage from './pages/inventory.js';
import * as purchasesPage from './pages/purchases.js';
import * as reportsPage from './pages/reports.js';
import * as shiftsPage from './pages/shifts.js';
import * as staffPage from './pages/staff.js';

const ROUTES = [
  { name: 'dashboard', label: 'Dasbor', icon: '▦', section: 'Utama', page: dashboardPage, features: null, roles: null },
  { name: 'order-new', label: 'Pesan Baru', icon: '＋', section: 'Operasional', page: orderNewPage, features: ['pemesanan'], roles: ['PRAMUSAJI', 'KASIR', 'PEMILIK'] },
  { name: 'orders', label: 'Daftar Pesanan', icon: '🧾', section: 'Operasional', page: ordersPage, features: ['pemesanan'], roles: ['PRAMUSAJI', 'KASIR', 'PEMILIK'] },
  { name: 'prep', label: 'Papan Penyiapan', icon: '🍳', section: 'Operasional', page: prepPage, features: ['penyiapanPesanan'], roles: null },
  { name: 'tables', label: 'Meja', icon: '🪑', section: 'Operasional', page: tablesPage, features: ['manajemenMeja'], roles: ['PRAMUSAJI', 'KASIR', 'PEMILIK'] },
  { name: 'menu', label: 'Menu', icon: '📖', section: 'Operasional', page: menuPage, features: ['manajemenMenu'], roles: ['KASIR', 'PEMILIK'] },
  { name: 'customers', label: 'Pelanggan', icon: '👥', section: 'Pelanggan & Promo', page: customersPage, features: ['pelangganTerdaftar'], roles: ['PRAMUSAJI', 'KASIR', 'PEMILIK'] },
  { name: 'promotions', label: 'Promosi', icon: '🏷', section: 'Pelanggan & Promo', page: promotionsPage, features: ['promosiDiskon'], roles: ['KASIR', 'PEMILIK'] },
  { name: 'inventory', label: 'Persediaan', icon: '📦', section: 'Persediaan', page: inventoryPage, features: ['pelacakanStok'], roles: ['PEMILIK'] },
  { name: 'purchases', label: 'Pembelian & Pemasok', icon: '🚚', section: 'Persediaan', page: purchasesPage, features: ['pembelianBahan'], roles: ['PEMILIK'] },
  { name: 'reports', label: 'Laporan', icon: '📊', section: 'Manajemen', page: reportsPage, features: ['laporanRingkas', 'laporanAnalitik'], roles: ['PEMILIK'] },
  { name: 'shifts', label: 'Shift Kerja', icon: '🗓', section: 'Manajemen', page: shiftsPage, features: ['shiftKerja'], roles: null },
  { name: 'staff', label: 'Pengguna & Peran', icon: '👤', section: 'Manajemen', page: staffPage, features: ['penggunaPeran'], roles: ['PEMILIK'] }
];

const SECTIONS = ['Utama', 'Operasional', 'Pelanggan & Promo', 'Persediaan', 'Manajemen'];

const state = {
  config: null,
  user: null,
  cleanup: []
};

function applyTheme(theme) {
  const root = document.documentElement;
  if (!theme) return;
  if (theme.accent) root.style.setProperty('--accent', theme.accent);
  if (theme.accentDark) root.style.setProperty('--accent-dark', theme.accentDark);
  if (theme.accentSoft) {
    root.style.setProperty('--accent-soft', theme.accentSoft);
    root.style.setProperty('--bg', theme.accentSoft);
  }
}

function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [pathPart, qs] = raw.split('?');
  return { name: pathPart || 'dashboard', query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

function navigate(hash) {
  if (window.location.hash === hash) renderRoute();
  else window.location.hash = hash;
}

function runCleanup() {
  for (const fn of state.cleanup.splice(0)) {
    try { fn(); } catch { /* diabaikan */ }
  }
  const modalRoot = document.getElementById('modal-root');
  if (modalRoot) modalRoot.innerHTML = '';
}

function isRouteAllowed(route, config, user) {
  if (route.roles && !route.roles.includes(user.peran)) return false;
  if (route.features && !route.features.some((f) => config.features.includes(f))) return false;
  return true;
}

function allowedRoutes() {
  return ROUTES.filter((r) => isRouteAllowed(r, state.config, state.user));
}

function closeSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-overlay')?.classList.remove('show');
}

function buildNav() {
  const navEl = document.getElementById('nav');
  if (!navEl) return;
  const allowed = allowedRoutes();
  navEl.innerHTML = SECTIONS.map((sec) => {
    const items = allowed.filter((r) => r.section === sec);
    if (items.length === 0) return '';
    return `<div class="nav-section">${esc(sec)}</div>` + items.map((r) => `
      <a href="#/${r.name}" data-route="${r.name}">
        <span class="nav-ico" aria-hidden="true">${r.icon}</span><span>${esc(r.label)}</span>
      </a>`).join('');
  }).join('');
}

function showLogin() {
  runCleanup();
  state.user = null;
  const appEl = document.getElementById('app');
  appEl.innerHTML = '';
  document.title = `Masuk — ${state.config.name}`;
  loginPage.render(appEl, {
    config: state.config,
    onLogin: (user) => {
      state.user = user;
      toast(`Selamat datang, ${user.nama}!`, 'ok');
      if (!window.location.hash || window.location.hash === '#/') {
        window.history.replaceState(null, '', '#/dashboard');
      }
      showShell();
    }
  });
}

function showShell() {
  const user = state.user;
  const config = state.config;
  const initials = user.nama.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const appEl = document.getElementById('app');
  appEl.innerHTML = `
    <div class="shell">
      <div class="sidebar-overlay" id="sidebar-overlay"></div>
      <aside class="sidebar" id="sidebar" aria-label="Navigasi utama">
        <div class="brand">
          <div class="brand-logo" aria-hidden="true">☕</div>
          <div>
            <strong>${esc(config.name)}</strong>
            <span class="brand-sub">${esc(config.tagline)}</span>
          </div>
        </div>
        <nav class="nav" id="nav"></nav>
        <div class="sidebar-foot">
          <div class="sf-name">${esc(user.nama)}</div>
          <div class="sf-role">${esc(roleLabel(user.peran))} • ${esc(config.name)}</div>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button type="button" class="menu-toggle" id="menu-toggle" aria-label="Buka navigasi">☰</button>
          <h1 id="page-title">Dasbor</h1>
          <div class="topbar-right">
            <span class="user-chip" title="${esc(user.nama)} — ${esc(roleLabel(user.peran))}">
              <span class="avatar" aria-hidden="true">${esc(initials)}</span>
              <span class="uc-name">${esc(user.nama)} • ${esc(roleLabel(user.peran))}</span>
            </span>
            <button type="button" class="btn btn-sm" id="logout-btn">Keluar</button>
          </div>
        </header>
        <main id="view" class="view"></main>
      </div>
    </div>`;

  buildNav();

  document.getElementById('menu-toggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('sidebar-overlay').classList.toggle('show');
  });
  document.getElementById('sidebar-overlay').addEventListener('click', closeSidebar);
  document.getElementById('nav').addEventListener('click', (e) => {
    if (e.target.closest('a')) closeSidebar();
  });
  document.getElementById('logout-btn').addEventListener('click', async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch { /* sesi mungkin sudah berakhir */ }
    window.history.replaceState(null, '', '#/');
    showLogin();
    toast('Anda telah keluar dari aplikasi.', 'info');
  });

  renderRoute();
}

async function renderRoute() {
  runCleanup();
  if (!state.user) return;
  const { name, query } = parseHash();
  const allowed = allowedRoutes();
  let route = allowed.find((r) => r.name === name);
  if (!route) {
    route = allowed[0];
    window.history.replaceState(null, '', `#/${route.name}`);
  }
  document.title = `${route.label} — ${state.config.name}`;
  const titleEl = document.getElementById('page-title');
  if (titleEl) titleEl.textContent = route.label;
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === route.name));
  const view = document.getElementById('view');
  if (!view) return;
  view.innerHTML = '<div class="boot">Memuat…</div>';
  try {
    await route.page.render(view, {
      config: state.config,
      user: state.user,
      query,
      navigate,
      onCleanup: (fn) => state.cleanup.push(fn)
    });
  } catch (err) {
    console.error(err);
    view.innerHTML = `<div class="alert alert-danger">Terjadi kesalahan saat memuat halaman: ${esc(err.message)}</div>`;
  }
}

async function boot() {
  const appEl = document.getElementById('app');
  try {
    state.config = await api('/config');
  } catch (err) {
    appEl.innerHTML = `<div class="boot"><div class="alert alert-danger" style="max-width:520px;margin:0 auto">Gagal memuat konfigurasi aplikasi: ${esc(err.message)}</div></div>`;
    return;
  }
  applyTheme(state.config.theme);
  try {
    const me = await api('/auth/me');
    state.user = me.user;
    showShell();
  } catch {
    showLogin();
  }
}

window.addEventListener('hashchange', () => {
  if (!state.config) return;
  if (state.user) renderRoute();
  else showLogin();
});

boot();
