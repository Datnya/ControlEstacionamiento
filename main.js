/**
 * ParkControl — Gestión de Estacionamiento
 * Main Application Logic
 */

import * as XLSX from 'xlsx';

// =============================================
//  LICENSE SYSTEM
// =============================================
const LICENSE_KEY = 'parkcontrol_license';
const LICENSE_CHECK_KEY = 'parkcontrol_license_last_check';
const GRACE_PERIOD_DAYS = 7;
// IMPORTANT: Change this URL to match your GitHub username and repo
const LICENSE_URL = 'https://raw.githubusercontent.com/Datnya/ControlEstacionamiento/main/licenses.json';

function getLicenseData() {
  const raw = localStorage.getItem(LICENSE_KEY);
  return raw ? JSON.parse(raw) : null;
}

function saveLicenseData(data) {
  localStorage.setItem(LICENSE_KEY, JSON.stringify(data));
}

function saveLastCheck() {
  localStorage.setItem(LICENSE_CHECK_KEY, new Date().toISOString());
}

function getLastCheck() {
  return localStorage.getItem(LICENSE_CHECK_KEY);
}

function daysSinceLastCheck() {
  const last = getLastCheck();
  if (!last) return 999;
  const diff = Date.now() - new Date(last).getTime();
  return diff / (1000 * 60 * 60 * 24);
}

async function verifyLicenseRemote(key) {
  try {
    const cacheBuster = `?t=${Date.now()}`;
    const resp = await fetch(LICENSE_URL + cacheBuster, { cache: 'no-store' });
    if (!resp.ok) return { online: false };
    const data = await resp.json();
    const normalizedKey = key.trim().toUpperCase();
    const licenses = {};
    for (const [k, v] of Object.entries(data.licenses || {})) {
      licenses[k.trim().toUpperCase()] = v;
    }
    if (!(normalizedKey in licenses)) {
      return { online: true, valid: false, reason: 'not_found' };
    }
    const status = licenses[normalizedKey];
    if (status === 'active') {
      return { online: true, valid: true };
    } else {
      return { online: true, valid: false, reason: 'suspended' };
    }
  } catch (e) {
    return { online: false };
  }
}

function showScreen(id) {
  document.getElementById('license-screen').style.display = 'none';
  document.getElementById('license-blocked').style.display = 'none';
  document.getElementById('app').style.display = 'none';
  const el = document.getElementById(id);
  if (el) {
    el.style.display = id === 'app' ? 'flex' : 'flex';
  }
}

async function checkLicenseOnStartup() {
  const licenseData = getLicenseData();

  // No license stored → show activation screen
  if (!licenseData || !licenseData.key) {
    showScreen('license-screen');
    setupActivationForm();
    return;
  }

  // License exists → verify remotely
  const result = await verifyLicenseRemote(licenseData.key);

  if (result.online) {
    if (result.valid) {
      // License is valid online
      saveLastCheck();
      showScreen('app');
      bootApp();
    } else {
      // License was revoked/suspended
      showScreen('license-blocked');
    }
  } else {
    // Offline — check grace period
    const days = daysSinceLastCheck();
    if (days <= GRACE_PERIOD_DAYS) {
      // Within grace period, allow access
      showScreen('app');
      bootApp();
    } else {
      // Grace period expired
      showScreen('license-blocked');
    }
  }
}

function setupActivationForm() {
  const btn = document.getElementById('license-activate-btn');
  const input = document.getElementById('license-key-input');
  const errorEl = document.getElementById('license-error');

  btn.addEventListener('click', async () => {
    const key = input.value.trim().toUpperCase();
    if (!key) {
      errorEl.textContent = 'Por favor ingrese un código de licencia.';
      errorEl.style.display = 'block';
      return;
    }

    btn.disabled = true;
    btn.innerHTML = '<svg style="width:18px;height:18px;animation:spin 1s linear infinite;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v4m0 12v4m-7.07-15.07l2.83 2.83m8.48 8.48l2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48l2.83-2.83"/></svg> Verificando...';
    errorEl.style.display = 'none';

    const result = await verifyLicenseRemote(key);

    if (!result.online) {
      errorEl.textContent = 'No se pudo conectar al servidor. Verifique su conexión a internet e intente de nuevo.';
      errorEl.style.display = 'block';
      btn.disabled = false;
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:18px;height:18px;"><path d="M12 15V3m0 12l-4-4m4 4l4-4M2 17l.621 2.485A2 2 0 004.561 21h14.878a2 2 0 001.94-1.515L22 17"/></svg> Activar Licencia';
      return;
    }

    if (result.valid) {
      saveLicenseData({ key, activatedAt: new Date().toISOString() });
      saveLastCheck();
      showScreen('app');
      bootApp();
    } else {
      if (result.reason === 'not_found') {
        errorEl.textContent = 'El código de licencia ingresado no es válido. Verifique el código e intente de nuevo.';
      } else {
        errorEl.textContent = 'Esta licencia ha sido suspendida. Comuníquese con su proveedor.';
      }
      errorEl.style.display = 'block';
      btn.disabled = false;
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:18px;height:18px;"><path d="M12 15V3m0 12l-4-4m4 4l4-4M2 17l.621 2.485A2 2 0 004.561 21h14.878a2 2 0 001.94-1.515L22 17"/></svg> Activar Licencia';
    }
  });

  // Allow Enter key to activate
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') btn.click();
  });
}

// Add spinner animation
const styleEl = document.createElement('style');
styleEl.textContent = '@keyframes spin { to { transform: rotate(360deg); } }';
document.head.appendChild(styleEl);

// Boot the actual app (called only after license is verified)
function bootApp() {
  // App code will run below
  appMain();
}

// Wrap the entire app in a function so it only runs after license check
function appMain() {
// No authentication needed for local desktop app

// =============================================
//  DATA LAYER — localStorage persistence
// =============================================
const DB_KEY = 'parkcontrol_records';
const CONFIG_KEY = 'parkcontrol_config';

const NIGHT_SHIFT_RATES = {
  auto: 5.00,
  camioneta: 7.00,
  furgoneta: 15.00,
  furgon_chico: 10.00,
  furgon_grande: 20.00,
  volquete: 35.00,
  excavadora: 35.00
};

function calculateNights(entryIso, exitIso) {
  const entry = new Date(entryIso);
  const exit = new Date(exitIso);
  const entryDateOnly = new Date(entry.getFullYear(), entry.getMonth(), entry.getDate());
  const exitDateOnly = new Date(exit.getFullYear(), exit.getMonth(), exit.getDate());
  const diffMs = exitDateOnly - entryDateOnly;
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays);
}

function getConfig() {
  const raw = localStorage.getItem(CONFIG_KEY);
  if (raw) return JSON.parse(raw);
  const defaults = { pricePerHour: 5.00, fractionMode: 'decimal' };
  localStorage.setItem(CONFIG_KEY, JSON.stringify(defaults));
  return defaults;
}

function saveConfig(cfg) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
}

function getRecords() {
  const raw = localStorage.getItem(DB_KEY);
  return raw ? JSON.parse(raw) : [];
}

function saveRecords(records) {
  localStorage.setItem(DB_KEY, JSON.stringify(records));
}

function addRecord(record) {
  const records = getRecords();
  record.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  record.entryTime = new Date().toISOString();
  record.exitTime = null;
  record.totalHours = null;
  record.amount = null;
  record.status = 'active';
  records.unshift(record);
  saveRecords(records);
  return record;
}

function markExit(recordId, discount = 0) {
  const records = getRecords();
  const config = getConfig();
  const record = records.find(r => r.id === recordId);
  if (!record) return null;

  const exitTime = new Date();
  record.exitTime = exitTime.toISOString();

  let grossAmount;
  if (record.nightShift) {
    const nights = calculateNights(record.entryTime, record.exitTime);
    record.totalHours = nights;
    const rate = NIGHT_SHIFT_RATES[record.vehicleType] || 5.00;
    grossAmount = nights * rate;
  } else {
    const entryDate = new Date(record.entryTime);
    const diffMs = exitTime - entryDate;
    const diffHours = diffMs / (1000 * 60 * 60);

    let totalHours;
    if (config.fractionMode === 'rounded') {
      const fullHours = Math.floor(diffHours);
      const minutes = (diffHours - fullHours) * 60;
      totalHours = minutes > 30 ? fullHours + 1 : (minutes > 0 ? Math.max(fullHours, 1) : fullHours);
      if (totalHours === 0) totalHours = 1;
    } else {
      totalHours = Math.round(diffHours * 100) / 100;
      if (totalHours < 0.01) totalHours = 0.01;
    }

    record.totalHours = totalHours;
    grossAmount = Math.round(totalHours * config.pricePerHour * 100) / 100;
  }

  record.discount = Math.min(discount, grossAmount);
  record.amount = Math.round((grossAmount - record.discount) * 100) / 100;
  record.status = 'completed';

  saveRecords(records);
  return record;
}

function markExitPending(recordId, discount = 0) {
  const records = getRecords();
  const config = getConfig();
  const record = records.find(r => r.id === recordId);
  if (!record) return null;

  const exitTime = new Date();
  record.exitTime = exitTime.toISOString();

  let grossAmount;
  if (record.nightShift) {
    const nights = calculateNights(record.entryTime, record.exitTime);
    record.totalHours = nights;
    const rate = NIGHT_SHIFT_RATES[record.vehicleType] || 5.00;
    grossAmount = nights * rate;
  } else {
    const entryDate = new Date(record.entryTime);
    const diffMs = exitTime - entryDate;
    const diffHours = diffMs / (1000 * 60 * 60);

    let totalHours;
    if (config.fractionMode === 'rounded') {
      const fullHours = Math.floor(diffHours);
      const minutes = (diffHours - fullHours) * 60;
      totalHours = minutes > 30 ? fullHours + 1 : (minutes > 0 ? Math.max(fullHours, 1) : fullHours);
      if (totalHours === 0) totalHours = 1;
    } else {
      totalHours = Math.round(diffHours * 100) / 100;
      if (totalHours < 0.01) totalHours = 0.01;
    }

    record.totalHours = totalHours;
    grossAmount = Math.round(totalHours * config.pricePerHour * 100) / 100;
  }

  record.discount = Math.min(discount, grossAmount);
  record.amount = Math.round((grossAmount - record.discount) * 100) / 100;
  record.status = 'pending_payment';

  saveRecords(records);
  return record;
}

function markPendingAsPaid(recordId) {
  const records = getRecords();
  const record = records.find(r => r.id === recordId);
  if (!record || record.status !== 'pending_payment') return null;
  record.status = 'completed';
  saveRecords(records);
  return record;
}

function clearAllRecords() {
  const records = getRecords();
  const retained = records.filter(r => r.status === 'active' || r.status === 'pending_payment');
  saveRecords(retained);
}

// =============================================
//  UTILITIES
// =============================================
function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  return d.toLocaleDateString('es-PE', {
    day: '2-digit', month: '2-digit', year: 'numeric'
  }) + '  ' + d.toLocaleTimeString('es-PE', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  });
}

function formatTime(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  return d.toLocaleTimeString('es-PE', {
    hour: '2-digit', minute: '2-digit', hour12: true
  });
}

function formatDate(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  return d.toLocaleDateString('es-PE', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
}

function getElapsedTime(entryIso) {
  const entry = new Date(entryIso);
  const now = new Date();
  const diffMs = now - entry;
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function isToday(isoStr) {
  const d = new Date(isoStr);
  const now = new Date();
  return d.toDateString() === now.toDateString();
}

function isThisWeek(isoStr) {
  const d = new Date(isoStr);
  const now = new Date();
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - now.getDay());
  startOfWeek.setHours(0, 0, 0, 0);
  return d >= startOfWeek;
}

function isThisMonth(isoStr) {
  const d = new Date(isoStr);
  const now = new Date();
  return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const iconSvg = type === 'success'
    ? '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 6L9 17l-5-5"/></svg>'
    : '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/></svg>';

  toast.innerHTML = `${iconSvg}<span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('exiting');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// =============================================
//  NAVIGATION
// =============================================
const navItems = document.querySelectorAll('.nav-item');
const sections = document.querySelectorAll('.section');

function navigateTo(sectionId) {
  const mainContent = document.querySelector('.main-content');
  if (mainContent) mainContent.scrollTop = 0;
  else window.scrollTo(0, 0);
  navItems.forEach(n => n.classList.remove('active'));
  sections.forEach(s => s.classList.remove('active'));

  const targetNav = document.querySelector(`[data-section="${sectionId}"]`);
  const targetSection = document.getElementById(`section-${sectionId}`);

  if (targetNav) targetNav.classList.add('active');
  if (targetSection) targetSection.classList.add('active');

  // Refresh section data
  if (sectionId === 'dashboard') renderDashboard();
  if (sectionId === 'history') renderHistory();
  if (sectionId === 'settings') loadSettings();
  if (sectionId === 'register') loadRegisterDefaults();
  if (sectionId === 'revenue') renderRevenue();

  // Close mobile sidebar if open
  closeMobileMenu();
}

const mobileMenuToggle = document.getElementById('mobile-menu-toggle');
const sidebar = document.getElementById('sidebar');
const sidebarOverlay = document.getElementById('sidebar-overlay');

function closeMobileMenu() {
  sidebar.classList.remove('open');
  sidebarOverlay.classList.remove('active');
}

if (mobileMenuToggle) {
  mobileMenuToggle.addEventListener('click', () => {
    sidebar.classList.add('open');
    sidebarOverlay.classList.add('active');
  });
}

if (sidebarOverlay) {
  sidebarOverlay.addEventListener('click', closeMobileMenu);
}

navItems.forEach(item => {
  item.addEventListener('click', () => {
    navigateTo(item.dataset.section);
  });
});

// Quick register button
document.getElementById('btn-quick-register').addEventListener('click', () => {
  navigateTo('register');
});

// Ctrl+K search shortcut
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault();
    navigateTo('dashboard');
    setTimeout(() => document.getElementById('search-input').focus(), 100);
  }
});

// =============================================
//  DASHBOARD
// =============================================
let elapsedTimers = [];

function renderDashboard() {
  const records = getRecords();
  const config = getConfig();
  const activeRecords = records.filter(r => r.status === 'active');
  const todayExits = records.filter(r => (r.status === 'completed' || r.status === 'pending_payment') && r.exitTime && isToday(r.exitTime));
  const todayRevenue = records.filter(r => r.status === 'completed' && r.exitTime && isToday(r.exitTime)).reduce((sum, r) => sum + (r.amount || 0), 0);

  // Stats
  document.getElementById('stat-vehicles-active').textContent = activeRecords.length;
  document.getElementById('stat-today-exits').textContent = todayExits.length;
  document.getElementById('stat-today-revenue').textContent = `S/ ${todayRevenue.toFixed(2)}`;
  document.getElementById('stat-price-hour').textContent = `S/ ${config.pricePerHour.toFixed(2)}`;

  // Sidebar stats
  document.getElementById('stat-active-count').textContent = activeRecords.length;
  document.getElementById('stat-today-count').textContent = todayExits.length;

  // Active count badge
  document.getElementById('active-count-badge').textContent = activeRecords.length;

  renderActiveVehicles(activeRecords);
}

function renderActiveVehicles(activeRecords) {
  const grid = document.getElementById('vehicles-grid');
  // Clear previous timers
  elapsedTimers.forEach(t => clearInterval(t));
  elapsedTimers = [];

  // Get search query
  const query = document.getElementById('search-input').value.toLowerCase().trim();

  let filtered = activeRecords;
  if (query) {
    filtered = activeRecords.filter(r =>
      r.plate.toLowerCase().includes(query) ||
      r.fullName.toLowerCase().includes(query) ||
      r.dni.toLowerCase().includes(query)
    );
  }

  if (filtered.length === 0) {
    const emptyTitle = query ? 'Sin resultados' : 'Sin vehículos activos';
    const emptyText = query ? `No se encontraron coincidencias para "${query}"` : 'Registra un nuevo vehículo para comenzar';
    grid.innerHTML = `
      <div class="empty-state">
        <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
          <rect x="2" y="6" width="20" height="12" rx="2"/>
          <circle cx="7" cy="18" r="2"/>
          <circle cx="17" cy="18" r="2"/>
          <path d="M5 6l2-3h10l2 3"/>
        </svg>
        <p class="empty-title">${emptyTitle}</p>
        <p class="empty-text">${emptyText}</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map(r => {
    let statusHTML = '';
    let detailsHTML = '';
    
    if (r.nightShift) {
      const vNames = { auto: 'Auto', camioneta: 'Camioneta', furgoneta: 'Furgoneta', furgon_chico: 'Furgón Chico', furgon_grande: 'Furgón Grande', volquete: 'Volquete', excavadora: 'Máquina Excavadora' };
      const vName = vNames[r.vehicleType] || 'Auto';
      const rate = NIGHT_SHIFT_RATES[r.vehicleType] || 5.00;
      const days = calculateNights(r.entryTime, new Date().toISOString());
      
      statusHTML = `
        <span class="vehicle-status badge-night">
          <span class="vehicle-status-dot dot-night"></span>
          TURNO NOCTURNO
        </span>`;
        
      detailsHTML = `
        <div class="vehicle-info-row">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          <span class="vehicle-info-label">Tipo</span>
          <span class="vehicle-info-value">${vName} (S/ ${rate.toFixed(2)})</span>
        </div>`;
    } else {
      statusHTML = `
        <span class="vehicle-status">
          <span class="vehicle-status-dot"></span>
          Activo
        </span>`;
    }

    return `
    <div class="vehicle-card" data-id="${r.id}">
      <div class="vehicle-card-header">
        <span class="vehicle-plate">${escapeHtml(r.plate)}</span>
        ${statusHTML}
      </div>
      <div class="vehicle-info">
        <div class="vehicle-info-row">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
            <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
          <span class="vehicle-info-value">${escapeHtml(r.fullName)}</span>
        </div>
        <div class="vehicle-info-row">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
            <rect x="3" y="4" width="18" height="16" rx="2"/>
            <path d="M7 8h4M7 12h10"/>
          </svg>
          <span class="vehicle-info-label">DNI</span>
          <span class="vehicle-info-value">${escapeHtml(r.dni)}</span>
        </div>
        <div class="vehicle-info-row">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
            <rect x="5" y="2" width="14" height="20" rx="3"/>
            <path d="M12 18h.01"/>
          </svg>
          <span class="vehicle-info-label">Cel.</span>
          <span class="vehicle-info-value">${escapeHtml(r.phone)}</span>
        </div>
        ${detailsHTML}
      </div>
      <div class="vehicle-time">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>
        </svg>
        <div class="vehicle-time-info">
          <span class="vehicle-time-label">Ingreso</span>
          <span class="vehicle-time-value">${formatDate(r.entryTime)} · ${formatTime(r.entryTime)}</span>
        </div>
        ${r.nightShift 
          ? `<span class="vehicle-elapsed" style="color:#eab308; font-weight:bold;">${calculateNights(r.entryTime, new Date().toISOString())} Noche(s)</span>` 
          : `<span class="vehicle-elapsed" data-entry="${r.entryTime}">${getElapsedTime(r.entryTime)}</span>`
        }
      </div>
      <div class="vehicle-card-actions">
        <button class="btn-exit" data-exit-id="${r.id}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>
          </svg>
          Marcar Salida
        </button>
      </div>
    </div>
  `}).join('');

  // Set up elapsed time updaters
  grid.querySelectorAll('.vehicle-elapsed').forEach(el => {
    const entry = el.dataset.entry;
    const timer = setInterval(() => {
      el.textContent = getElapsedTime(entry);
    }, 30000); // update every 30 seconds
    elapsedTimers.push(timer);
  });

  // Exit button handlers
  grid.querySelectorAll('[data-exit-id]').forEach(btn => {
    btn.addEventListener('click', () => openExitModal(btn.dataset.exitId));
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// Search
const searchInput = document.getElementById('search-input');
searchInput.addEventListener('input', () => {
  const records = getRecords();
  const activeRecords = records.filter(r => r.status === 'active');
  renderActiveVehicles(activeRecords);
});

// =============================================
//  REGISTER
// =============================================
const registerForm = document.getElementById('register-form');
const FREQUENT_KEY = 'parkcontrol_frequent_clients';

function getFrequentClients() {
  const raw = localStorage.getItem(FREQUENT_KEY);
  return raw ? JSON.parse(raw) : [];
}

function saveFrequentClients(clients) {
  localStorage.setItem(FREQUENT_KEY, JSON.stringify(clients));
}

function loadRegisterDefaults() {
  const config = getConfig();
  document.getElementById('current-price-display').textContent = `S/ ${config.pricePerHour.toFixed(2)}`;
  renderFrequentClients();
}

function renderFrequentClients() {
  const clients = getFrequentClients();
  const list = document.getElementById('frequent-clients-list');
  const emptyState = document.getElementById('empty-frequent');
  const badge = document.getElementById('frequent-count-badge');

  badge.textContent = clients.length;

  if (clients.length === 0) {
    list.innerHTML = '';
    list.appendChild(emptyState);
    emptyState.style.display = '';
    return;
  }

  // Hide empty state
  list.innerHTML = clients.map(c => {
    const initials = (c.fullName || 'NN').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
    return `
    <div class="frequent-client-card" data-frequent-id="${c.id}">
      <div class="frequent-client-avatar">${initials}</div>
      <div class="frequent-client-info">
        <div class="frequent-client-name">${escapeHtml(c.fullName)}</div>
        <div class="frequent-client-plate">${escapeHtml(c.plate)}</div>
        <div class="frequent-client-phone">${escapeHtml(c.phone)}</div>
      </div>
      <button class="btn-delete-frequent" data-delete-frequent="${c.id}" title="Eliminar cliente frecuente">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px">
          <path d="M18 6L6 18M6 6l12 12"/>
        </svg>
      </button>
    </div>
  `}).join('');

  // Click on card = auto-fill form
  list.querySelectorAll('.frequent-client-card').forEach(card => {
    card.addEventListener('click', (e) => {
      // Don't auto-fill if clicking delete button
      if (e.target.closest('.btn-delete-frequent')) return;
      const client = clients.find(c => c.id === card.dataset.frequentId);
      if (client) {
        document.getElementById('input-placa').value = client.plate;
        document.getElementById('input-nombre').value = client.fullName;
        document.getElementById('input-dni').value = client.dni || '';
        document.getElementById('input-celular').value = client.phone;
        showToast(`Datos de ${client.fullName} cargados`);
      }
    });
  });

  // Delete buttons
  list.querySelectorAll('[data-delete-frequent]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.deleteFrequent;
      const updated = getFrequentClients().filter(c => c.id !== id);
      saveFrequentClients(updated);
      showToast('Cliente frecuente eliminado');
      renderFrequentClients();
    });
  });
}

// Save as frequent client
document.getElementById('btn-save-frequent').addEventListener('click', () => {
  const plate = document.getElementById('input-placa').value.trim().toUpperCase();
  const fullName = document.getElementById('input-nombre').value.trim();
  const dni = document.getElementById('input-dni').value.trim();
  const phone = document.getElementById('input-celular').value.trim();

  if (!plate) {
    showToast('Llena al menos la placa para guardar como frecuente', 'error');
    return;
  }

  const clients = getFrequentClients();
  const exists = clients.find(c => c.plate === plate);
  if (exists) {
    // Update existing
    exists.fullName = fullName || exists.fullName;
    exists.dni = dni || exists.dni;
    exists.phone = phone || exists.phone;
    saveFrequentClients(clients);
    showToast(`Cliente frecuente ${plate} actualizado`);
  } else {
    clients.unshift({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      plate,
      fullName: fullName || 'Sin nombre',
      dni: dni || '—',
      phone
    });
    saveFrequentClients(clients);
    showToast(`★ ${fullName || plate} guardado como cliente frecuente`);
  }

  renderFrequentClients();
});

registerForm.addEventListener('submit', (e) => {
  e.preventDefault();

  const plate = document.getElementById('input-placa').value.trim().toUpperCase();
  const fullName = document.getElementById('input-nombre').value.trim() || 'Sin nombre';
  const dni = document.getElementById('input-dni').value.trim() || '—';
  const phone = document.getElementById('input-celular').value.trim();
  const nightShift = document.getElementById('input-night-shift').checked;
  const vehicleType = nightShift ? document.getElementById('input-vehicle-type').value : null;

  if (!plate) {
    showToast('Por favor completa el campo obligatorio (Placa)', 'error');
    return;
  }

  const records = getRecords();
  const duplicateActive = records.find(r => r.status === 'active' && r.plate === plate);
  if (duplicateActive) {
    showToast(`El vehículo ${plate} ya se encuentra activo en el estacionamiento`, 'error');
    return;
  }

  const record = addRecord({ plate, fullName, dni, phone, nightShift, vehicleType });
  registerForm.reset();
  document.getElementById('night-shift-status').textContent = 'Desactivado';
  document.getElementById('vehicle-type-group').style.display = 'none';
  showToast(`Vehículo ${record.plate} registrado exitosamente`);
  setTimeout(() => navigateTo('dashboard'), 500);
});

document.getElementById('btn-clear-form').addEventListener('click', () => {
  registerForm.reset();
  document.getElementById('night-shift-status').textContent = 'Desactivado';
  document.getElementById('vehicle-type-group').style.display = 'none';
});

// =============================================
//  EXIT MODAL
// =============================================
let pendingExitId = null;
let lastCompletedRecord = null;

function openExitModal(recordId) {
  pendingExitId = recordId;
  const records = getRecords();
  const record = records.find(r => r.id === recordId);
  if (!record) return;

  const config = getConfig();
  const now = new Date();
  
  let estimatedHours;
  let estimatedAmount;
  let durationLabel;
  let durationValue;
  let rateLabel;
  let rateValue;

  if (record.nightShift) {
    const nights = calculateNights(record.entryTime, now.toISOString());
    estimatedHours = nights; // to keep consistent variable name if needed
    const rate = NIGHT_SHIFT_RATES[record.vehicleType] || 5.00;
    estimatedAmount = nights * rate;

    durationLabel = 'Noches Totales';
    durationValue = `${nights} noche${nights !== 1 ? 's' : ''}`;
    rateLabel = 'Precio por Noche';
    
    const vNames = {
      auto: 'Auto',
      camioneta: 'Camioneta',
      furgoneta: 'Furgoneta',
      furgon_chico: 'Furgón Chico',
      furgon_grande: 'Furgón Grande',
      volquete: 'Volquete',
      excavadora: 'Máquina Excavadora'
    };
    const vName = vNames[record.vehicleType] || record.vehicleType || 'Auto';
    rateValue = `S/ ${rate.toFixed(2)} (${vName})`;
  } else {
    const entry = new Date(record.entryTime);
    const diffMs = now - entry;
    const diffHours = diffMs / (1000 * 60 * 60);

    if (config.fractionMode === 'rounded') {
      const fullHours = Math.floor(diffHours);
      const minutes = (diffHours - fullHours) * 60;
      estimatedHours = minutes > 30 ? fullHours + 1 : Math.max(fullHours, 1);
      if (estimatedHours === 0) estimatedHours = 1;
    } else {
      estimatedHours = Math.round(diffHours * 100) / 100;
      if (estimatedHours < 0.01) estimatedHours = 0.01;
    }

    estimatedAmount = Math.round(estimatedHours * config.pricePerHour * 100) / 100;

    durationLabel = 'Horas Totales';
    durationValue = `${estimatedHours.toFixed(2)} hrs`;
    rateLabel = 'Precio por Hora';
    rateValue = `S/ ${config.pricePerHour.toFixed(2)}`;
  }

  const body = document.getElementById('modal-exit-body');
  body.innerHTML = `
    <div class="modal-detail">
      <span class="modal-detail-label">Placa</span>
      <span class="modal-detail-value">${escapeHtml(record.plate)}</span>
    </div>
    <div class="modal-detail">
      <span class="modal-detail-label">Cliente</span>
      <span class="modal-detail-value">${escapeHtml(record.fullName)}</span>
    </div>
    <div class="modal-detail">
      <span class="modal-detail-label">Hora de Ingreso</span>
      <span class="modal-detail-value">${formatDateTime(record.entryTime)}</span>
    </div>
    <div class="modal-detail">
      <span class="modal-detail-label">Hora de Salida</span>
      <span class="modal-detail-value">${formatDateTime(now.toISOString())}</span>
    </div>
    <div class="modal-detail">
      <span class="modal-detail-label">${durationLabel}</span>
      <span class="modal-detail-value">${durationValue}</span>
    </div>
    <div class="modal-detail">
      <span class="modal-detail-label">${rateLabel}</span>
      <span class="modal-detail-value">${rateValue}</span>
    </div>
    <div class="modal-detail">
      <span class="modal-detail-label">Subtotal</span>
      <span class="modal-detail-value">S/ ${estimatedAmount.toFixed(2)}</span>
    </div>
    <div class="modal-discount">
      <label class="modal-discount-label">Descuento (S/)</label>
      <div class="modal-discount-input-wrap">
        <span class="modal-discount-prefix">S/</span>
        <input type="number" class="modal-discount-input" id="modal-discount-input" value="0" min="0" max="${estimatedAmount}" step="0.50" />
      </div>
    </div>
    <div class="modal-total">
      <span class="modal-total-label">Total a Cobrar</span>
      <span class="modal-total-value" id="modal-total-display">S/ ${estimatedAmount.toFixed(2)}</span>
    </div>
  `;

  // Discount input live update
  const discountInput = document.getElementById('modal-discount-input');
  discountInput.addEventListener('input', () => {
    let disc = parseFloat(discountInput.value) || 0;
    if (disc < 0) disc = 0;
    if (disc > estimatedAmount) disc = estimatedAmount;
    const finalAmount = Math.round((estimatedAmount - disc) * 100) / 100;
    document.getElementById('modal-total-display').textContent = `S/ ${finalAmount.toFixed(2)}`;
  });

  document.getElementById('modal-receipt-trigger').style.display = 'none';
  document.getElementById('modal-exit-confirm').style.display = '';
  document.getElementById('modal-exit-cancel').style.display = '';
  document.getElementById('modal-exit-pending').style.display = '';
  document.getElementById('modal-exit').style.display = 'flex';
}

document.getElementById('modal-exit-confirm').addEventListener('click', () => {
  if (!pendingExitId) return;
  const discountInput = document.getElementById('modal-discount-input');
  const discount = discountInput ? (parseFloat(discountInput.value) || 0) : 0;
  const record = markExit(pendingExitId, discount);

  if (record) {
    lastCompletedRecord = record;
    const discountText = record.discount > 0 ? ` (Desc: S/ ${record.discount.toFixed(2)})` : '';
    showToast(`Salida registrada — ${record.plate}: S/ ${record.amount.toFixed(2)}${discountText}`);
    renderDashboard();
    document.getElementById('modal-exit-confirm').style.display = 'none';
    document.getElementById('modal-exit-cancel').style.display = 'none';
    document.getElementById('modal-exit-pending').style.display = 'none';
    document.getElementById('modal-receipt-trigger').style.display = 'block';
  }
  pendingExitId = null;
});

document.getElementById('modal-exit-pending').addEventListener('click', () => {
  if (!pendingExitId) return;
  const discountInput = document.getElementById('modal-discount-input');
  const discount = discountInput ? (parseFloat(discountInput.value) || 0) : 0;
  const record = markExitPending(pendingExitId, discount);
  if (record) {
    showToast(`Salida sin pago registrada — ${record.plate}: S/ ${record.amount.toFixed(2)} pendiente`, 'error');
    renderDashboard();
    // Navegar a la página de ingresos para ver el saldo acumulado
    setTimeout(() => navigateTo('revenue'), 300);
  }
  document.getElementById('modal-exit').style.display = 'none';
  pendingExitId = null;
});

document.getElementById('modal-exit-cancel').addEventListener('click', () => {
  document.getElementById('modal-exit').style.display = 'none';
  pendingExitId = null;
});

document.getElementById('modal-exit-close').addEventListener('click', () => {
  document.getElementById('modal-exit').style.display = 'none';
  pendingExitId = null;
});

// Close modal on overlay click
document.getElementById('modal-exit').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) {
    document.getElementById('modal-exit').style.display = 'none';
    pendingExitId = null;
  }
});

// =============================================
//  EDIT MODAL
// =============================================
let pendingEditId = null;

function padTo2Digits(num) {
  return num.toString().padStart(2, '0');
}

function toLocalDatetimeString(isoStr) {
  if (!isoStr) return '';
  const date = new Date(isoStr);
  return (
    date.getFullYear() + '-' +
    padTo2Digits(date.getMonth() + 1) + '-' +
    padTo2Digits(date.getDate()) + 'T' +
    padTo2Digits(date.getHours()) + ':' +
    padTo2Digits(date.getMinutes()) + ':' +
    padTo2Digits(date.getSeconds())
  );
}

function fromLocalDatetimeString(localStr) {
  if (!localStr) return null;
  return new Date(localStr).toISOString();
}

function openEditModal(recordId) {
  pendingEditId = recordId;
  const records = getRecords();
  const record = records.find(r => r.id === recordId);
  if (!record) return;

  document.getElementById('edit-placa').value = record.plate;
  document.getElementById('edit-nombre').value = record.fullName;
  document.getElementById('edit-dni').value = record.dni;
  document.getElementById('edit-celular').value = record.phone;
  document.getElementById('edit-ingreso').value = toLocalDatetimeString(record.entryTime);
  document.getElementById('edit-salida').value = record.exitTime ? toLocalDatetimeString(record.exitTime) : '';

  const isNightShift = !!record.nightShift;
  document.getElementById('edit-night-shift').checked = isNightShift;
  document.getElementById('edit-night-shift-status').textContent = isNightShift ? 'Activado' : 'Desactivado';
  document.getElementById('edit-vehicle-type-group').style.display = isNightShift ? 'block' : 'none';
  if (record.vehicleType) {
    document.getElementById('edit-vehicle-type').value = record.vehicleType;
  }

  document.getElementById('edit-monto').value = record.amount !== null ? record.amount : '';
  document.getElementById('edit-detalles').value = record.details || '';

  document.getElementById('modal-edit').style.display = 'flex';
}

document.getElementById('modal-edit-confirm').addEventListener('click', () => {
  if (!pendingEditId) return;
  const records = getRecords();
  const record = records.find(r => r.id === pendingEditId);
  if (!record) return;

  // Validate form
  const form = document.getElementById('edit-form');
  if (!form.reportValidity()) return;

  record.plate = document.getElementById('edit-placa').value.trim().toUpperCase();
  record.fullName = document.getElementById('edit-nombre').value.trim();
  record.dni = document.getElementById('edit-dni').value.trim();
  record.phone = document.getElementById('edit-celular').value.trim();
  record.nightShift = document.getElementById('edit-night-shift').checked;
  record.vehicleType = record.nightShift ? document.getElementById('edit-vehicle-type').value : null;
  record.details = document.getElementById('edit-detalles').value.trim();

  try {
    record.entryTime = fromLocalDatetimeString(document.getElementById('edit-ingreso').value);
    
    const exitVal = document.getElementById('edit-salida').value;
    if (exitVal) {
      record.exitTime = fromLocalDatetimeString(exitVal);
      // Keep existing status if it was pending_payment or completed, else set to completed
      if (record.status !== 'pending_payment' && record.status !== 'completed') {
        record.status = 'completed';
      }
    } else {
      record.exitTime = null;
      record.status = 'active';
      record.totalHours = null;
      record.amount = null;
    }

    if (record.exitTime) {
      const customMonto = document.getElementById('edit-monto').value;
      if (customMonto !== '') {
        record.amount = Math.round(parseFloat(customMonto) * 100) / 100;
        if (record.totalHours === null) {
          const entryDate = new Date(record.entryTime);
          const exitDate = new Date(record.exitTime);
          const diffMs = exitDate - entryDate;
          record.totalHours = Math.round((diffMs / (1000 * 60 * 60)) * 100) / 100;
        }
      } else {
        let grossAmount;
        if (record.nightShift) {
          const nights = calculateNights(record.entryTime, record.exitTime);
          record.totalHours = nights;
          const rate = NIGHT_SHIFT_RATES[record.vehicleType] || 5.00;
          grossAmount = nights * rate;
        } else {
          const config = getConfig();
          const entryDate = new Date(record.entryTime);
          const exitDate = new Date(record.exitTime);
          const diffMs = exitDate - entryDate;
          const diffHours = diffMs / (1000 * 60 * 60);

          let totalHours;
          if (config.fractionMode === 'rounded') {
            const fullHours = Math.floor(diffHours);
            const minutes = (diffHours - fullHours) * 60;
            totalHours = minutes > 30 ? fullHours + 1 : (minutes > 0 ? Math.max(fullHours, 1) : fullHours);
            if (totalHours === 0) totalHours = 1; 
          } else {
            totalHours = Math.round(diffHours * 100) / 100;
            if (totalHours < 0.01) totalHours = 0.01; 
          }

          record.totalHours = totalHours;
          grossAmount = Math.round(totalHours * config.pricePerHour * 100) / 100;
        }
        record.amount = Math.round((grossAmount - (record.discount || 0)) * 100) / 100;
      }
    }
  } catch (e) {
    showToast('Error en formato de fechas', 'error');
    return;
  }

  saveRecords(records);
  document.getElementById('modal-edit').style.display = 'none';
  pendingEditId = null;

  showToast('Registro modificado con éxito');
  renderHistory();
  renderDashboard();
});

document.getElementById('modal-edit-cancel').addEventListener('click', () => {
  document.getElementById('modal-edit').style.display = 'none';
  pendingEditId = null;
});

document.getElementById('modal-edit-close').addEventListener('click', () => {
  document.getElementById('modal-edit').style.display = 'none';
  pendingEditId = null;
});

document.getElementById('modal-edit').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) {
    document.getElementById('modal-edit').style.display = 'none';
    pendingEditId = null;
  }
});

// =============================================
//  HISTORY
// =============================================
let currentFilter = 'all';

function renderHistory() {
  const records = getRecords();
  const searchQuery = document.getElementById('history-search-input').value.toLowerCase().trim();

  // Apply time filter
  let filtered = records;
  if (currentFilter === 'day') {
    filtered = records.filter(r => isToday(r.entryTime));
  } else if (currentFilter === 'week') {
    filtered = records.filter(r => isThisWeek(r.entryTime));
  } else if (currentFilter === 'month') {
    filtered = records.filter(r => isThisMonth(r.entryTime));
  }

  // Apply search filter
  if (searchQuery) {
    filtered = filtered.filter(r =>
      r.plate.toLowerCase().includes(searchQuery) ||
      r.fullName.toLowerCase().includes(searchQuery) ||
      r.dni.toLowerCase().includes(searchQuery)
    );
  }

  // Update count
  document.getElementById('filter-result-count').textContent = `${filtered.length} registro${filtered.length !== 1 ? 's' : ''}`;

  const tbody = document.getElementById('table-body');
  const emptyHistory = document.getElementById('empty-history');
  const table = document.getElementById('data-table');

  if (filtered.length === 0) {
    table.style.display = 'none';
    emptyHistory.style.display = '';
    return;
  }

  table.style.display = '';
  emptyHistory.style.display = 'none';

  tbody.innerHTML = filtered.map(r => `
    <tr>
      <td>
        <span class="status-badge ${r.status === 'active' ? 'active' : r.status === 'pending_payment' ? 'pending' : 'completed'}">
          <span class="status-dot-sm"></span>
          ${r.status === 'active' ? 'Activo' : r.status === 'pending_payment' ? 'Pendiente' : 'Finalizado'}
        </span>
      </td>
      <td><span class="cell-plate">${escapeHtml(r.plate)}</span></td>
      <td><span class="cell-name">${escapeHtml(r.fullName)}</span></td>
      <td>${escapeHtml(r.dni)}</td>
      <td>${escapeHtml(r.phone)}</td>
      <td>${formatDateTime(r.entryTime)}</td>
      <td>${r.exitTime ? formatDateTime(r.exitTime) : '<span class="cell-muted">En espera</span>'}</td>
      <td>${r.totalHours !== null ? (r.nightShift ? `${r.totalHours} noche${r.totalHours !== 1 ? 's' : ''}` : r.totalHours.toFixed(2) + ' hrs') : '<span class="cell-muted">—</span>'}</td>
      <td><span class="cell-amount">${r.amount !== null ? 'S/ ' + ((r.amount || 0) + (r.discount || 0)).toFixed(2) : '<span class="cell-muted">—</span>'}</span></td>
      <td>${r.discount ? '<span class="cell-pending">S/ ' + r.discount.toFixed(2) + '</span>' : '<span class="cell-muted">—</span>'}</td>
      <td><span class="cell-amount">${r.amount !== null ? 'S/ ' + r.amount.toFixed(2) : '<span class="cell-muted">—</span>'}</span></td>
      <td style="display:flex; gap:6px; align-items:center;">
        ${r.status === 'active'
    ? `<button class="btn btn-sm btn-primary" data-exit-hist="${r.id}" title="Marcar Salida">
              <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px">
                <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>
              </svg>
            </button>`
    : ''}
        ${r.status === 'pending_payment'
    ? `<button class="btn btn-sm btn-success" data-pay-hist="${r.id}" title="Monto Cancelado">
              <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px">
                <path d="M20 6L9 17l-5-5"/>
              </svg>
            </button>`
    : ''}
        ${r.status === 'completed'
    ? `<button class="btn btn-sm btn-secondary" data-view-hist-ticket="${r.id}" title="Ver Comprobante">
          <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/></svg>
       </button>`
    : ''}
        <button class="btn btn-sm btn-secondary" data-edit-hist="${r.id}" title="Editar Registro">
           <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px">
             <path d="M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/>
           </svg>
        </button>
        <button class="btn-delete-single" data-delete-id="${r.id}" title="Eliminar Registro">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px">
             <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
           </svg>
        </button>
      </td>
    </tr>
  `).join('');

  // Exit buttons in history
  tbody.querySelectorAll('[data-exit-hist]').forEach(btn => {
    btn.addEventListener('click', () => openExitModal(btn.dataset.exitHist));
  });

  // Pay buttons in history
  tbody.querySelectorAll('[data-pay-hist]').forEach(btn => {
    btn.addEventListener('click', () => {
      const record = markPendingAsPaid(btn.dataset.payHist);
      if (record) {
        showToast(`Pago confirmado — ${record.plate}: S/ ${record.amount.toFixed(2)}`);
        renderHistory();
        renderDashboard();
        lastCompletedRecord = record;
        openReceiptModal(record);
      }
    });
  });

  // Edit buttons in history
  tbody.querySelectorAll('[data-edit-hist]').forEach(btn => {
    btn.addEventListener('click', () => openEditModal(btn.dataset.editHist));
  });

  // Delete buttons in history
  tbody.querySelectorAll('[data-delete-id]').forEach(btn => {
    btn.addEventListener('click', () => openDeleteSingleModal(btn.dataset.deleteId));
  });

  // Ticket buttons in history
  tbody.querySelectorAll('[data-view-hist-ticket]').forEach(btn => {
    btn.addEventListener('click', () => {
      const record = filtered.find(r => r.id === btn.dataset.viewHistTicket);
      if (record) {
        lastCompletedRecord = record;
        openReceiptModal(record);
      }
    });
  });
}

// Filter buttons
document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderHistory();
  });
});

// History search
document.getElementById('history-search-input').addEventListener('input', () => {
  renderHistory();
});

// Clear history (Vaciar Registros)
document.getElementById('btn-clear-history').addEventListener('click', () => {
  const records = getRecords();
  if (records.length === 0) {
    showToast('No hay registros para vaciar', 'error');
    return;
  }
  document.getElementById('modal-clear').style.display = 'flex';
});

document.getElementById('modal-clear-confirm').addEventListener('click', () => {
  clearAllRecords();
  document.getElementById('modal-clear').style.display = 'none';
  showToast('Todos los registros han sido vaciados');
  renderHistory();
  renderDashboard();
});

document.getElementById('modal-clear-cancel').addEventListener('click', () => {
  document.getElementById('modal-clear').style.display = 'none';
});

document.getElementById('modal-clear-close').addEventListener('click', () => {
  document.getElementById('modal-clear').style.display = 'none';
});

document.getElementById('modal-clear').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) {
    document.getElementById('modal-clear').style.display = 'none';
  }
});

// =============================================
//  EXPORT TO EXCEL
// =============================================
document.getElementById('btn-export-excel').addEventListener('click', () => {
  const records = getRecords();
  const searchQuery = document.getElementById('history-search-input').value.toLowerCase().trim();

  // Apply same filters as current view
  let filtered = records;
  if (currentFilter === 'day') {
    filtered = records.filter(r => isToday(r.entryTime));
  } else if (currentFilter === 'week') {
    filtered = records.filter(r => isThisWeek(r.entryTime));
  } else if (currentFilter === 'month') {
    filtered = records.filter(r => isThisMonth(r.entryTime));
  }

  if (searchQuery) {
    filtered = filtered.filter(r =>
      r.plate.toLowerCase().includes(searchQuery) ||
      r.fullName.toLowerCase().includes(searchQuery) ||
      r.dni.toLowerCase().includes(searchQuery)
    );
  }

  if (filtered.length === 0) {
    showToast('No hay registros para exportar', 'error');
    return;
  }

  // Build data for Excel
  const data = filtered.map(r => ({
    'Estado': r.status === 'active' ? 'Activo' : 'Finalizado',
    'Placa': r.plate,
    'Nombre del Cliente': r.fullName,
    'DNI': r.dni,
    'Celular': r.phone,
    'Hora de Ingreso': r.entryTime ? new Date(r.entryTime).toLocaleString('es-PE') : '',
    'Hora de Salida': r.exitTime ? new Date(r.exitTime).toLocaleString('es-PE') : '',
    'Horas Totales': r.totalHours !== null ? r.totalHours : '',
    'Descuento (S/)': r.discount || 0,
    'Monto (S/)': r.amount !== null ? r.amount : ''
  }));

  const ws = XLSX.utils.json_to_sheet(data);

  // Set column widths
  ws['!cols'] = [
    { wch: 12 }, { wch: 12 }, { wch: 28 }, { wch: 12 },
    { wch: 14 }, { wch: 22 }, { wch: 22 }, { wch: 14 }, { wch: 14 }
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Registros');

  const filterLabel = currentFilter === 'day' ? '_hoy' : currentFilter === 'week' ? '_semana' : currentFilter === 'month' ? '_mes' : '';
  const fileName = `ParkControl_Registros${filterLabel}_${new Date().toISOString().slice(0, 10)}.xlsx`;

  XLSX.writeFile(wb, fileName);
  showToast(`Archivo exportado: ${fileName}`);
});

// =============================================
//  SETTINGS
// =============================================
function loadSettings() {
  const config = getConfig();
  document.getElementById('input-price').value = config.pricePerHour.toFixed(2);

  // Set radio
  const radios = document.querySelectorAll('input[name="fraction"]');
  radios.forEach(r => {
    r.checked = r.value === config.fractionMode;
  });

  // Apply scale
  applyAccessibilityScale(config.scale || 1.0);
}

document.getElementById('btn-save-price').addEventListener('click', () => {
  const val = parseFloat(document.getElementById('input-price').value);
  if (isNaN(val) || val <= 0) {
    showToast('Ingresa un precio válido mayor a 0', 'error');
    return;
  }
  const config = getConfig();
  config.pricePerHour = Math.round(val * 100) / 100;
  saveConfig(config);
  showToast(`Precio actualizado a S/ ${config.pricePerHour.toFixed(2)} por hora`);
  renderDashboard();
});

document.getElementById('btn-save-fraction').addEventListener('click', () => {
  const selected = document.querySelector('input[name="fraction"]:checked');
  if (!selected) return;
  const config = getConfig();
  config.fractionMode = selected.value;
  saveConfig(config);
  showToast('Configuración de cálculo guardada');
});

// Clear all data
document.getElementById('btn-clear-data').addEventListener('click', () => {
  if (confirm('¿Estás seguro de que deseas eliminar TODOS los registros del Historial? Esta acción no se puede deshacer. (No afectará vehículos activos ni pagos pendientes)')) {
    if (confirm('Confirma nuevamente: se eliminarán los datos del historial de forma permanente.')) {
      clearAllRecords();
      showToast('Todos los registros han sido eliminados');
      renderDashboard();
    }
  }
});

// =============================================
//  DELETE SINGLE RECORD
// =============================================
let pendingDeleteId = null;

function openDeleteSingleModal(recordId) {
  pendingDeleteId = recordId;
  const records = getRecords();
  const record = records.find(r => r.id === recordId);
  if (!record) return;

  document.getElementById('delete-single-info').innerHTML = `
    Se eliminará el registro de <strong>${escapeHtml(record.fullName)}</strong> 
    (Placa: <strong>${escapeHtml(record.plate)}</strong>) de forma permanente.
  `;

  document.getElementById('modal-delete-single').style.display = 'flex';
}

document.getElementById('modal-delete-single-confirm').addEventListener('click', () => {
  if (!pendingDeleteId) return;
  const records = getRecords();
  const idx = records.findIndex(r => r.id === pendingDeleteId);
  if (idx !== -1) {
    const removed = records.splice(idx, 1)[0];
    saveRecords(records);
    showToast(`Registro de ${removed.plate} eliminado`);
  }
  document.getElementById('modal-delete-single').style.display = 'none';
  pendingDeleteId = null;
  renderHistory();
  renderDashboard();
});

document.getElementById('modal-delete-single-cancel').addEventListener('click', () => {
  document.getElementById('modal-delete-single').style.display = 'none';
  pendingDeleteId = null;
});

document.getElementById('modal-delete-single-close').addEventListener('click', () => {
  document.getElementById('modal-delete-single').style.display = 'none';
  pendingDeleteId = null;
});

document.getElementById('modal-delete-single').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) {
    document.getElementById('modal-delete-single').style.display = 'none';
    pendingDeleteId = null;
  }
});

// =============================================
//  REVENUE SECTION
// =============================================
let currentRevenueFilter = 'day';

function renderRevenue() {
  const records = getRecords();
  const completedRecords = records.filter(r => r.status === 'completed' && r.exitTime && r.amount !== null);

  let filtered;
  let periodLabel;
  if (currentRevenueFilter === 'day') {
    filtered = completedRecords.filter(r => isToday(r.exitTime));
    periodLabel = 'Ingresos del Día';
  } else if (currentRevenueFilter === 'week') {
    filtered = completedRecords.filter(r => isThisWeek(r.exitTime));
    periodLabel = 'Ingresos de la Semana';
  } else {
    filtered = completedRecords.filter(r => isThisMonth(r.exitTime));
    periodLabel = 'Ingresos del Mes';
  }

  const totalAmount = filtered.reduce((sum, r) => sum + (r.amount || 0), 0);
  const totalOperations = filtered.length;
  const avgAmount = totalOperations > 0 ? totalAmount / totalOperations : 0;
  const avgHours = totalOperations > 0 ? filtered.reduce((sum, r) => sum + (r.totalHours || 0), 0) / totalOperations : 0;

  // Update summary
  document.getElementById('revenue-period-label').textContent = periodLabel;
  document.getElementById('revenue-total-amount').textContent = `S/ ${totalAmount.toFixed(2)}`;
  document.getElementById('revenue-total-operations').textContent = totalOperations;
  document.getElementById('revenue-avg-amount').textContent = `S/ ${avgAmount.toFixed(2)}`;
  document.getElementById('revenue-avg-hours').textContent = `${avgHours.toFixed(2)} hrs`;

  // Render transactions table
  const tbody = document.getElementById('revenue-table-body');
  const table = document.getElementById('revenue-table');
  const emptyRevenue = document.getElementById('empty-revenue');

  if (filtered.length === 0) {
    table.style.display = 'none';
    emptyRevenue.style.display = '';
  } else {
    table.style.display = '';
    emptyRevenue.style.display = 'none';

    tbody.innerHTML = filtered.map(r => {
      const grossAmount = (r.amount || 0) + (r.discount || 0);
      return `
      <tr>
        <td><span class="cell-plate">${escapeHtml(r.plate)}</span></td>
        <td><span class="cell-name">${escapeHtml(r.fullName)}</span></td>
        <td>${formatDateTime(r.entryTime)}</td>
        <td>${formatDateTime(r.exitTime)}</td>
        <td>${r.totalHours !== null ? (r.nightShift ? `${r.totalHours} noche${r.totalHours !== 1 ? 's' : ''}` : r.totalHours.toFixed(2) + ' hrs') : '—'}</td>
        <td><span class="cell-amount">S/ ${grossAmount.toFixed(2)}</span></td>
        <td>${r.discount ? '<span class="cell-pending">S/ ' + r.discount.toFixed(2) + '</span>' : '<span class="cell-muted">—</span>'}</td>
        <td><span class="cell-amount">S/ ${r.amount.toFixed(2)}</span></td>
        <td>
          <button class="btn-view-ticket" data-view-ticket="${r.id}" title="Ver Comprobante">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/></svg>
            Ver Ticket
          </button>
        </td>
      </tr>
    `}).join('');

    // Bind ticket view buttons
    tbody.querySelectorAll('[data-view-ticket]').forEach(btn => {
      btn.addEventListener('click', () => {
        const record = filtered.find(r => r.id === btn.dataset.viewTicket);
        if (record) {
          lastCompletedRecord = record;
          openReceiptModal(record);
        }
      });
    });
  }

  // Render pending payments
  renderPendingPayments();
}

function renderPendingPayments() {
  const records = getRecords();
  const pending = records.filter(r => r.status === 'pending_payment');
  const totalPending = pending.reduce((sum, r) => sum + (r.amount || 0), 0);

  document.getElementById('pending-count-badge').textContent = pending.length;
  document.getElementById('pending-total-amount').textContent = `S/ ${totalPending.toFixed(2)}`;

  const tbody = document.getElementById('pending-table-body');
  const table = document.getElementById('pending-table');
  const emptyPending = document.getElementById('empty-pending');

  if (pending.length === 0) {
    table.style.display = 'none';
    emptyPending.style.display = '';
    return;
  }

  table.style.display = '';
  emptyPending.style.display = 'none';

  tbody.innerHTML = pending.map(r => {
    const grossAmount = (r.amount || 0) + (r.discount || 0);
    return `
    <tr>
      <td><span class="cell-plate">${escapeHtml(r.plate)}</span></td>
      <td><span class="cell-name">${escapeHtml(r.fullName)}</span></td>
      <td>${formatDateTime(r.entryTime)}</td>
      <td>${formatDateTime(r.exitTime)}</td>
      <td>${r.totalHours !== null ? (r.nightShift ? `${r.totalHours} noche${r.totalHours !== 1 ? 's' : ''}` : r.totalHours.toFixed(2) + ' hrs') : '<span class="cell-muted">—</span>'}</td>
      <td><span class="cell-amount">S/ ${grossAmount.toFixed(2)}</span></td>
      <td>${r.discount ? '<span class="cell-pending">S/ ' + r.discount.toFixed(2) + '</span>' : '<span class="cell-muted">—</span>'}</td>
      <td><span class="cell-amount cell-pending">S/ ${r.amount.toFixed(2)}</span></td>
      <td style="display:flex; gap:6px; align-items:center;">
        <button class="btn btn-sm btn-success" data-pay-pending="${r.id}" title="Monto Cancelado">
          <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px"><path d="M20 6L9 17l-5-5"/></svg>
          Monto Cancelado
        </button>
        <button class="btn btn-sm btn-secondary" data-edit-pending="${r.id}" title="Editar Registro">
           <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px">
             <path d="M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/>
           </svg>
        </button>
      </td>
    </tr>
  `}).join('');

  tbody.querySelectorAll('[data-pay-pending]').forEach(btn => {
    btn.addEventListener('click', () => {
      const record = markPendingAsPaid(btn.dataset.payPending);
      if (record) {
        showToast(`Pago confirmado — ${record.plate}: S/ ${record.amount.toFixed(2)}`);
        renderRevenue();
        renderDashboard();
        lastCompletedRecord = record;
        openReceiptModal(record);
      }
    });
  });

  tbody.querySelectorAll('[data-edit-pending]').forEach(btn => {
    btn.addEventListener('click', () => openEditModal(btn.dataset.editPending));
  });
}

// Revenue filter buttons
document.querySelectorAll('.revenue-filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.revenue-filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentRevenueFilter = btn.dataset.revenueFilter;
    renderRevenue();
  });
});

// =============================================
//  DIGITAL RECEIPT (Ticket Style)
// =============================================
let receiptCanvas = null;

function generateReceiptCanvas(record) {
  const config = getConfig();
  const canvas = document.createElement('canvas');
  const dpr = 2; // High resolution
  const w = 400;
  const hasDiscount = record.discount && record.discount > 0;
  const isNight = !!record.nightShift;
  const h = (hasDiscount ? 660 : 580) + (isNight ? 30 : 0);
  
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  // Top decorative bar
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#111827');
  grad.addColorStop(1, '#374151');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, 72);

  // Logo area
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.letterSpacing = '2px';
  ctx.fillText('COMPROBANTE DE', w / 2, 32);
  ctx.font = 'bold 18px Inter, sans-serif';
  ctx.fillText('ESTACIONAMIENTO', w / 2, 56);

  // Zigzag separator (ticket tear effect)
  ctx.fillStyle = '#ffffff';
  const zigY = 72;
  ctx.beginPath();
  ctx.moveTo(0, zigY);
  for (let x = 0; x < w; x += 12) {
    ctx.lineTo(x + 6, zigY + 8);
    ctx.lineTo(x + 12, zigY);
  }
  ctx.lineTo(w, zigY + 20);
  ctx.lineTo(0, zigY + 20);
  ctx.closePath();
  ctx.fill();

  let y = 110;

  // Ticket number & date
  ctx.font = '600 11px Inter, sans-serif';
  ctx.fillStyle = '#9ca3af';
  ctx.textAlign = 'center';
  const ticketNo = record.id.toUpperCase().slice(0, 10);
  const dateStr = new Date().toLocaleDateString('es-PE', {
    day: '2-digit', month: 'long', year: 'numeric'
  });
  ctx.fillText(`TICKET #${ticketNo}  •  ${dateStr}`, w / 2, y);

  y += 30;

  // Divider line
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(30, y);
  ctx.lineTo(w - 30, y);
  ctx.stroke();
  ctx.setLineDash([]);

  y += 28;

  // Helper function for detail rows
  function drawRow(label, value, yPos) {
    ctx.font = '500 12px Inter, sans-serif';
    ctx.fillStyle = '#6b7280';
    ctx.textAlign = 'left';
    ctx.fillText(label, 40, yPos);
    ctx.font = 'bold 13px Inter, sans-serif';
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'right';
    ctx.fillText(value, w - 40, yPos);
  }

  drawRow('Placa', record.plate, y);
  y += 30;
  drawRow('Cliente', record.fullName.length > 24 ? record.fullName.slice(0, 22) + '...' : record.fullName, y);
  y += 30;
  drawRow('DNI', record.dni, y);
  y += 30;
  drawRow('Celular', record.phone, y);
  y += 30;

  if (isNight) {
    const vNames = {
      auto: 'Auto',
      camioneta: 'Camioneta',
      furgoneta: 'Furgoneta',
      furgon_chico: 'Furgón Chico',
      furgon_grande: 'Furgón Grande',
      volquete: 'Volquete',
      excavadora: 'Máquina Excavadora'
    };
    const vName = vNames[record.vehicleType] || record.vehicleType || 'Auto';
    drawRow('Tipo Vehículo', vName, y);
    y += 30;
  }

  // Divider
  ctx.strokeStyle = '#e5e7eb';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(30, y);
  ctx.lineTo(w - 30, y);
  ctx.stroke();
  ctx.setLineDash([]);
  y += 28;

  drawRow('Hora de Ingreso', formatDateTime(record.entryTime), y);
  y += 30;
  drawRow('Hora de Salida', formatDateTime(record.exitTime), y);
  y += 30;

  if (isNight) {
    const nights = record.totalHours;
    drawRow('Noches Totales', `${nights} noche${nights !== 1 ? 's' : ''}`, y);
    y += 30;
    const rate = NIGHT_SHIFT_RATES[record.vehicleType] || 5.00;
    drawRow('Precio por Noche', `S/ ${rate.toFixed(2)}`, y);
  } else {
    drawRow('Horas Totales', `${record.totalHours.toFixed(2)} hrs`, y);
    y += 30;
    drawRow('Precio por Hora', `S/ ${config.pricePerHour.toFixed(2)}`, y);
  }

  y += 30;

  // If there is a discount, show subtotal, discount, then total
  if (hasDiscount) {
    const grossAmount = record.amount + record.discount;
    drawRow('Subtotal', `S/ ${grossAmount.toFixed(2)}`, y);
    y += 30;

    // Draw discount in a highlighted color
    ctx.font = '500 12px Inter, sans-serif';
    ctx.fillStyle = '#6b7280';
    ctx.textAlign = 'left';
    ctx.fillText('Descuento', 40, y);
    ctx.font = 'bold 13px Inter, sans-serif';
    ctx.fillStyle = '#dc2626';
    ctx.textAlign = 'right';
    ctx.fillText(`- S/ ${record.discount.toFixed(2)}`, w - 40, y);

    y += 30;
  }

  // Divider before total
  ctx.strokeStyle = '#e5e7eb';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(30, y);
  ctx.lineTo(w - 30, y);
  ctx.stroke();
  ctx.setLineDash([]);

  y += 16;

  // Total box
  const totalBoxH = 56;
  const roundedR = 10;
  const bx = 30, bw = w - 60;
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(bx + roundedR, y);
  ctx.lineTo(bx + bw - roundedR, y);
  ctx.quadraticCurveTo(bx + bw, y, bx + bw, y + roundedR);
  ctx.lineTo(bx + bw, y + totalBoxH - roundedR);
  ctx.quadraticCurveTo(bx + bw, y + totalBoxH, bx + bw - roundedR, y + totalBoxH);
  ctx.lineTo(bx + roundedR, y + totalBoxH);
  ctx.quadraticCurveTo(bx, y + totalBoxH, bx, y + totalBoxH - roundedR);
  ctx.lineTo(bx, y + roundedR);
  ctx.quadraticCurveTo(bx, y, bx + roundedR, y);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '600 13px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TOTAL PAGADO', bx + 18, y + totalBoxH / 2 + 5);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`S/ ${record.amount.toFixed(2)}`, bx + bw - 18, y + totalBoxH / 2 + 7);

  y += totalBoxH + 24;

  // Footer
  ctx.font = '500 10px Inter, sans-serif';
  ctx.fillStyle = '#9ca3af';
  ctx.textAlign = 'center';
  ctx.fillText('¡Gracias por su preferencia!', w / 2, y);

  // Bottom zigzag decoration
  const bottomY = h - 20;
  ctx.fillStyle = '#f3f4f6';
  ctx.beginPath();
  ctx.moveTo(0, bottomY);
  for (let x = 0; x < w; x += 12) {
    ctx.lineTo(x + 6, bottomY - 8);
    ctx.lineTo(x + 12, bottomY);
  }
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  return canvas;
}

function openReceiptModal(record) {
  const preview = document.getElementById('receipt-preview');
  preview.innerHTML = '';
  receiptCanvas = generateReceiptCanvas(record);
  preview.appendChild(receiptCanvas);

  // Always show all buttons (Copy, Download, Share)
  const btnCopy = document.getElementById('btn-receipt-copy');
  const btnDownload = document.getElementById('btn-receipt-download');
  const btnShare = document.getElementById('btn-receipt-share');

  btnCopy.style.display = '';
  btnDownload.style.display = '';
  btnShare.style.display = navigator.share ? '' : 'none';

  document.getElementById('modal-receipt').style.display = 'flex';
}

// Emit receipt button (in exit modal)
document.getElementById('btn-emit-receipt').addEventListener('click', () => {
  if (!lastCompletedRecord) return;
  document.getElementById('modal-exit').style.display = 'none';
  openReceiptModal(lastCompletedRecord);
});

// Copy receipt image to clipboard
document.getElementById('btn-receipt-copy').addEventListener('click', async () => {
  if (!receiptCanvas) return;
  try {
    const blob = await new Promise(resolve => receiptCanvas.toBlob(resolve, 'image/png'));
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': blob })
    ]);
    showToast('Imagen copiada al portapapeles');
  } catch (e) {
    showToast('No se pudo copiar la imagen', 'error');
  }
});

// Download receipt as JPG
document.getElementById('btn-receipt-download').addEventListener('click', () => {
  if (!receiptCanvas) return;
  const link = document.createElement('a');
  link.download = `comprobante_parkcontrol_${Date.now()}.jpg`;
  link.href = receiptCanvas.toDataURL('image/jpeg', 0.95);
  link.click();
  showToast('Comprobante descargado');
});

// Share via WhatsApp / Web Share API
document.getElementById('btn-receipt-share').addEventListener('click', async () => {
  if (!receiptCanvas) return;
  try {
    const blob = await new Promise(resolve => receiptCanvas.toBlob(resolve, 'image/png'));
    const file = new File([blob], 'comprobante_parkcontrol.png', { type: 'image/png' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: 'Comprobante de Estacionamiento',
        text: 'Comprobante digital de ParkControl',
        files: [file]
      });
    } else {
      // Fallback: open WhatsApp web with text
      const record = lastCompletedRecord;
      if (record) {
        let detailsText = '';
        if (record.nightShift) {
          const vNames = {
            auto: 'Auto',
            camioneta: 'Camioneta',
            furgoneta: 'Furgoneta',
            furgon_chico: 'Furgón Chico',
            furgon_grande: 'Furgón Grande',
            volquete: 'Volquete',
            excavadora: 'Máquina Excavadora'
          };
          const vName = vNames[record.vehicleType] || record.vehicleType || 'Auto';
          detailsText = `🚐 Tipo Vehículo: ${vName}\n⏱ Noches: ${record.totalHours}`;
        } else {
          detailsText = `⏱ Horas: ${record.totalHours.toFixed(2)}`;
        }
        const text = encodeURIComponent(`🅿️ *Comprobante de Estacionamiento*\n\n🚗 Placa: ${record.plate}\n👤 Cliente: ${record.fullName}\n🕐 Ingreso: ${formatDateTime(record.entryTime)}\n🕐 Salida: ${formatDateTime(record.exitTime)}\n${detailsText}\n💰 *Total: S/ ${record.amount.toFixed(2)}*\n\n_Generado por ParkControl_`);
        window.open(`https://wa.me/?text=${text}`, '_blank');
      }
    }
  } catch (e) {
    if (e.name !== 'AbortError') {
      showToast('No se pudo compartir', 'error');
    }
  }
});

// Close receipt modal
document.getElementById('modal-receipt-close').addEventListener('click', () => {
  document.getElementById('modal-receipt').style.display = 'none';
});

document.getElementById('modal-receipt').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) {
    document.getElementById('modal-receipt').style.display = 'none';
  }
});

// =============================================
//  ACCESSIBILITY & TURN NOCHE TOGGLE & MANUAL PENDING
// =============================================
function applyAccessibilityScale(scale) {
  const parsedScale = parseFloat(scale) || 1.0;
  const baseSize = 15;
  document.documentElement.style.fontSize = `${baseSize * parsedScale}px`;

  // Update active class on scale buttons
  document.querySelectorAll('.scale-btn').forEach(btn => {
    const btnScale = parseFloat(btn.dataset.scale) || 1.0;
    if (Math.abs(btnScale - parsedScale) < 0.05) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });
}

// Scale buttons click handler
document.querySelectorAll('.scale-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const scale = parseFloat(btn.dataset.scale) || 1.0;
    const config = getConfig();
    config.scale = scale;
    saveConfig(config);
    applyAccessibilityScale(scale);
    showToast(`Tamaño de pantalla ajustado a: ${btn.querySelector('.scale-btn-label').textContent}`);
  });
});

// Night shift toggle changes
const inputNightShift = document.getElementById('input-night-shift');
if (inputNightShift) {
  inputNightShift.addEventListener('change', () => {
    const isChecked = inputNightShift.checked;
    document.getElementById('night-shift-status').textContent = isChecked ? 'Activado' : 'Desactivado';
    document.getElementById('vehicle-type-group').style.display = isChecked ? 'flex' : 'none';
  });
}

const editNightShift = document.getElementById('edit-night-shift');
if (editNightShift) {
  editNightShift.addEventListener('change', () => {
    const isChecked = editNightShift.checked;
    document.getElementById('edit-night-shift-status').textContent = isChecked ? 'Activado' : 'Desactivado';
    document.getElementById('edit-vehicle-type-group').style.display = isChecked ? 'flex' : 'none';
  });
}

// Manual pending payment event handlers
const btnAddPending = document.getElementById('btn-add-pending');
const modalAddPending = document.getElementById('modal-add-pending');

if (btnAddPending && modalAddPending) {
  btnAddPending.addEventListener('click', () => {
    const nowIso = new Date().toISOString();
    document.getElementById('pending-ingreso').value = toLocalDatetimeString(nowIso);
    document.getElementById('pending-salida').value = toLocalDatetimeString(nowIso);
    modalAddPending.style.display = 'flex';
  });

  const closeModal = () => {
    modalAddPending.style.display = 'none';
    document.getElementById('add-pending-form').reset();
  };

  document.getElementById('modal-add-pending-close').addEventListener('click', closeModal);
  document.getElementById('modal-add-pending-cancel').addEventListener('click', closeModal);
  
  modalAddPending.addEventListener('click', (e) => {
    if (e.target === modalAddPending) {
      closeModal();
    }
  });

  document.getElementById('modal-add-pending-confirm').addEventListener('click', () => {
    const form = document.getElementById('add-pending-form');
    if (!form.reportValidity()) return;

    const plate = document.getElementById('pending-placa').value.trim().toUpperCase();
    const fullName = document.getElementById('pending-nombre').value.trim() || 'Sin nombre';
    const amount = parseFloat(document.getElementById('pending-monto').value) || 0;
    const entryTime = fromLocalDatetimeString(document.getElementById('pending-ingreso').value);
    const exitTime = fromLocalDatetimeString(document.getElementById('pending-salida').value);
    const vehicleType = document.getElementById('pending-vehicle-type').value;

    const diffMs = new Date(exitTime) - new Date(entryTime);
    const totalHours = Math.round((diffMs / (1000 * 60 * 60)) * 100) / 100;

    const newRecord = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      plate,
      fullName,
      dni: '—',
      phone: '',
      entryTime,
      exitTime,
      totalHours: totalHours >= 0 ? totalHours : 0,
      amount: Math.round(amount * 100) / 100,
      discount: 0,
      status: 'pending_payment',
      details: '',
      nightShift: true,
      vehicleType
    };

    const records = getRecords();
    records.unshift(newRecord);
    saveRecords(records);

    closeModal();
    showToast(`Pago pendiente de ${newRecord.plate} añadido manualmente`);
    
    // Refresh views
    renderRevenue();
    renderDashboard();
  });
}

// =============================================
//  INITIALIZATION
// =============================================
function init() {
  renderDashboard();
  loadSettings();
  loadRegisterDefaults();

  // Update elapsed times every 30 seconds
  setInterval(() => {
    document.querySelectorAll('.vehicle-elapsed').forEach(el => {
      el.textContent = getElapsedTime(el.dataset.entry);
    });
  }, 30000);
}

init();

} // END of appMain()

// =============================================
//  START: License check on page load
// =============================================
checkLicenseOnStartup();
