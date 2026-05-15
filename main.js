/**
 * ParkControl — Gestión de Estacionamiento
 * Main Application Logic
 */

import * as XLSX from 'xlsx';

// =============================================
//  DATA LAYER — localStorage persistence
// =============================================
const DB_KEY = 'parkcontrol_records';
const CONFIG_KEY = 'parkcontrol_config';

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

function markExit(recordId) {
  const records = getRecords();
  const config = getConfig();
  const record = records.find(r => r.id === recordId);
  if (!record) return null;

  const exitTime = new Date();
  record.exitTime = exitTime.toISOString();

  const entryDate = new Date(record.entryTime);
  const diffMs = exitTime - entryDate;
  const diffHours = diffMs / (1000 * 60 * 60);

  let totalHours;
  if (config.fractionMode === 'rounded') {
    const fullHours = Math.floor(diffHours);
    const minutes = (diffHours - fullHours) * 60;
    totalHours = minutes > 30 ? fullHours + 1 : (minutes > 0 ? Math.max(fullHours, 1) : fullHours);
    if (totalHours === 0) totalHours = 1; // minimum 1 hour
  } else {
    totalHours = Math.round(diffHours * 100) / 100;
    if (totalHours < 0.01) totalHours = 0.01; // minimum fraction
  }

  record.totalHours = totalHours;
  record.amount = Math.round(totalHours * config.pricePerHour * 100) / 100;
  record.status = 'completed';

  saveRecords(records);
  return record;
}

function clearAllRecords() {
  saveRecords([]);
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
  const todayCompleted = records.filter(r => r.status === 'completed' && r.exitTime && isToday(r.exitTime));
  const todayRevenue = todayCompleted.reduce((sum, r) => sum + (r.amount || 0), 0);

  // Stats
  document.getElementById('stat-vehicles-active').textContent = activeRecords.length;
  document.getElementById('stat-today-exits').textContent = todayCompleted.length;
  document.getElementById('stat-today-revenue').textContent = `S/ ${todayRevenue.toFixed(2)}`;
  document.getElementById('stat-price-hour').textContent = `S/ ${config.pricePerHour.toFixed(2)}`;

  // Sidebar stats
  document.getElementById('stat-active-count').textContent = activeRecords.length;
  document.getElementById('stat-today-count').textContent = todayCompleted.length;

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

  grid.innerHTML = filtered.map(r => `
    <div class="vehicle-card" data-id="${r.id}">
      <div class="vehicle-card-header">
        <span class="vehicle-plate">${escapeHtml(r.plate)}</span>
        <span class="vehicle-status">
          <span class="vehicle-status-dot"></span>
          Activo
        </span>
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
      </div>
      <div class="vehicle-time">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>
        </svg>
        <div class="vehicle-time-info">
          <span class="vehicle-time-label">Ingreso</span>
          <span class="vehicle-time-value">${formatDate(r.entryTime)} · ${formatTime(r.entryTime)}</span>
        </div>
        <span class="vehicle-elapsed" data-entry="${r.entryTime}">${getElapsedTime(r.entryTime)}</span>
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
  `).join('');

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

function loadRegisterDefaults() {
  const config = getConfig();
  document.getElementById('current-price-display').textContent = `S/ ${config.pricePerHour.toFixed(2)}`;
}

registerForm.addEventListener('submit', (e) => {
  e.preventDefault();

  const plate = document.getElementById('input-placa').value.trim().toUpperCase();
  const fullName = document.getElementById('input-nombre').value.trim();
  const dni = document.getElementById('input-dni').value.trim();
  const phone = document.getElementById('input-celular').value.trim();

  if (!plate || !fullName || !dni || !phone) {
    showToast('Por favor completa todos los campos', 'error');
    return;
  }

  // Check for duplicate active plate
  const records = getRecords();
  const duplicateActive = records.find(r => r.status === 'active' && r.plate === plate);
  if (duplicateActive) {
    showToast(`El vehículo ${plate} ya se encuentra activo en el estacionamiento`, 'error');
    return;
  }

  const record = addRecord({ plate, fullName, dni, phone });

  // Clear form
  registerForm.reset();

  showToast(`Vehículo ${record.plate} registrado exitosamente`);

  // Navigate to dashboard
  setTimeout(() => navigateTo('dashboard'), 500);
});

document.getElementById('btn-clear-form').addEventListener('click', () => {
  registerForm.reset();
});

// =============================================
//  EXIT MODAL
// =============================================
let pendingExitId = null;

function openExitModal(recordId) {
  pendingExitId = recordId;
  const records = getRecords();
  const record = records.find(r => r.id === recordId);
  if (!record) return;

  const config = getConfig();
  const now = new Date();
  const entry = new Date(record.entryTime);
  const diffMs = now - entry;
  const diffHours = diffMs / (1000 * 60 * 60);

  let estimatedHours;
  if (config.fractionMode === 'rounded') {
    const fullHours = Math.floor(diffHours);
    const minutes = (diffHours - fullHours) * 60;
    estimatedHours = minutes > 30 ? fullHours + 1 : Math.max(fullHours, 1);
    if (estimatedHours === 0) estimatedHours = 1;
  } else {
    estimatedHours = Math.round(diffHours * 100) / 100;
    if (estimatedHours < 0.01) estimatedHours = 0.01;
  }

  const estimatedAmount = Math.round(estimatedHours * config.pricePerHour * 100) / 100;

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
      <span class="modal-detail-label">Horas Totales</span>
      <span class="modal-detail-value">${estimatedHours.toFixed(2)} hrs</span>
    </div>
    <div class="modal-detail">
      <span class="modal-detail-label">Precio por Hora</span>
      <span class="modal-detail-value">S/ ${config.pricePerHour.toFixed(2)}</span>
    </div>
    <div class="modal-total">
      <span class="modal-total-label">Total a Cobrar</span>
      <span class="modal-total-value">S/ ${estimatedAmount.toFixed(2)}</span>
    </div>
  `;

  document.getElementById('modal-exit').style.display = 'flex';
}

document.getElementById('modal-exit-confirm').addEventListener('click', () => {
  if (!pendingExitId) return;
  const record = markExit(pendingExitId);
  document.getElementById('modal-exit').style.display = 'none';
  pendingExitId = null;

  if (record) {
    showToast(`Salida registrada — ${record.plate}: S/ ${record.amount.toFixed(2)}`);
    renderDashboard();
  }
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

  try {
    record.entryTime = fromLocalDatetimeString(document.getElementById('edit-ingreso').value);
    
    const exitVal = document.getElementById('edit-salida').value;
    if (exitVal) {
      record.exitTime = fromLocalDatetimeString(exitVal);
      record.status = 'completed';
    } else {
      record.exitTime = null;
      record.status = 'active';
      record.totalHours = null;
      record.amount = null;
    }

    if (record.exitTime) {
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
      record.amount = Math.round(totalHours * config.pricePerHour * 100) / 100;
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
        <span class="status-badge ${r.status === 'active' ? 'active' : 'completed'}">
          <span class="status-dot-sm"></span>
          ${r.status === 'active' ? 'Activo' : 'Finalizado'}
        </span>
      </td>
      <td><span class="cell-plate">${escapeHtml(r.plate)}</span></td>
      <td><span class="cell-name">${escapeHtml(r.fullName)}</span></td>
      <td>${escapeHtml(r.dni)}</td>
      <td>${escapeHtml(r.phone)}</td>
      <td>${formatDateTime(r.entryTime)}</td>
      <td>${r.exitTime ? formatDateTime(r.exitTime) : '<span class="cell-muted">En espera</span>'}</td>
      <td>${r.totalHours !== null ? r.totalHours.toFixed(2) + ' hrs' : '<span class="cell-muted">—</span>'}</td>
      <td><span class="cell-amount">${r.amount !== null ? 'S/ ' + r.amount.toFixed(2) : '<span class="cell-muted">—</span>'}</span></td>
      <td style="display:flex; gap:8px;">
        ${r.status === 'active'
    ? `<button class="btn btn-sm btn-primary" data-exit-hist="${r.id}" title="Marcar Salida">
              <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px">
                <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>
              </svg>
            </button>`
    : ''}
        <button class="btn btn-sm btn-secondary" data-edit-hist="${r.id}" title="Editar Registro">
           <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px">
             <path d="M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/>
           </svg>
        </button>
      </td>
    </tr>
  `).join('');

  // Exit buttons in history
  tbody.querySelectorAll('[data-exit-hist]').forEach(btn => {
    btn.addEventListener('click', () => openExitModal(btn.dataset.exitHist));
  });

  // Edit buttons in history
  tbody.querySelectorAll('[data-edit-hist]').forEach(btn => {
    btn.addEventListener('click', () => openEditModal(btn.dataset.editHist));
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
    'Nombre Completo': r.fullName,
    'DNI': r.dni,
    'Celular': r.phone,
    'Hora de Ingreso': r.entryTime ? new Date(r.entryTime).toLocaleString('es-PE') : '',
    'Hora de Salida': r.exitTime ? new Date(r.exitTime).toLocaleString('es-PE') : '',
    'Horas Totales': r.totalHours !== null ? r.totalHours : '',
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
  if (confirm('¿Estás seguro de que deseas eliminar TODOS los registros? Esta acción no se puede deshacer.')) {
    if (confirm('Confirma nuevamente: se eliminarán todos los datos de forma permanente.')) {
      clearAllRecords();
      showToast('Todos los registros han sido eliminados');
      renderDashboard();
    }
  }
});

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
