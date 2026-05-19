import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://ovflbrrnqgmooutlukyf.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im92ZmxicnJucWdtb291dGx1a3lmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjgxMzk1NzUsImV4cCI6MjA4MzcxNTU3NX0.8Rd22mCnCigBpFCaKZmj2F2q2bwHdM9nutb1hUMqUKM';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const AUTH_KEY = 'parkadmin_auth';

let users = [];
let editingUserId = null;

// ==========================================
// UTILS
// ==========================================
function getAuth() {
  const raw = localStorage.getItem(AUTH_KEY);
  return raw ? JSON.parse(raw) : null;
}
function saveAuth(s) { localStorage.setItem(AUTH_KEY, JSON.stringify(s)); }
function clearAuth() { localStorage.removeItem(AUTH_KEY); }

function showToast(msg, type = 'success') {
  const container = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.innerHTML = `<span>${msg}</span>`;
  container.appendChild(t);
  setTimeout(() => {
    t.classList.add('exiting');
    setTimeout(() => t.remove(), 300);
  }, 3000);
}

function showLogin() {
  document.getElementById('login-page').style.display = 'flex';
  document.getElementById('app').style.display = 'none';
}
function showApp() {
  document.getElementById('login-page').style.display = 'none';
  document.getElementById('app').style.display = 'flex';
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ==========================================
// INIT
// ==========================================
(function init() {
  if (getAuth()) {
    showApp();
    loadUsers();
  } else {
    showLogin();
  }
})();

// ==========================================
// AUTHENTICATION
// ==========================================
document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const u = document.getElementById('login-username').value.trim();
  const p = document.getElementById('login-password').value;
  const err = document.getElementById('login-error');
  const btn = document.getElementById('btn-login-submit');

  err.style.display = 'none';
  btn.disabled = true;
  btn.textContent = 'Ingresando...';

  try {
    const { data, error } = await supabase.rpc('verify_super_admin', { p_username: u, p_password: p });
    if (error) throw error;
    if (data && data.success) {
      saveAuth({ u, p, username: data.username });
      showApp();
      loadUsers();
    } else {
      err.textContent = 'Credenciales inválidas';
      err.style.display = 'block';
    }
  } catch (error) {
    err.textContent = 'Error de conexión';
    err.style.display = 'block';
  }
  btn.disabled = false;
  btn.textContent = 'Ingresar al Panel';
});

document.getElementById('btn-logout').addEventListener('click', () => {
  clearAuth();
  showLogin();
  document.getElementById('login-form').reset();
});

document.getElementById('btn-toggle-login-pwd').addEventListener('click', () => {
  const pwd = document.getElementById('login-password');
  const icon = document.getElementById('icon-login-eye');
  if (pwd.type === 'password') {
    pwd.type = 'text';
    icon.innerHTML = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>';
  } else {
    pwd.type = 'password';
    icon.innerHTML = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>';
  }
});

// ==========================================
// DATA LOADING
// ==========================================
async function loadUsers() {
  const auth = getAuth();
  if (!auth) return;
  
  try {
    const { data, error } = await supabase.rpc('admin_get_users', { 
      p_admin_username: auth.u, 
      p_admin_password: auth.p 
    });
    
    if (error) throw error;
    if (data && data.error) {
      clearAuth();
      showLogin();
      return;
    }
    
    users = data || [];
    renderDashboard();
  } catch (err) {
    showToast('Error cargando usuarios', 'error');
  }
}

document.getElementById('btn-refresh').addEventListener('click', loadUsers);
document.getElementById('search-input').addEventListener('input', renderDashboard);

// ==========================================
// RENDER DASHBOARD
// ==========================================
function renderDashboard() {
  const query = document.getElementById('search-input').value.toLowerCase();
  
  const filtered = users.filter(u => 
    (u.username && u.username.toLowerCase().includes(query)) || 
    (u.contact_info && u.contact_info.toLowerCase().includes(query))
  );

  filtered.sort((a, b) => {
    const dayA = a.billing_day || 99;
    const dayB = b.billing_day || 99;
    return dayA - dayB;
  });

  let activeCount = 0;
  let inactiveCount = 0;
  const now = new Date();
  now.setHours(0,0,0,0);

  const tbody = document.getElementById('users-table-body');
  
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:30px; color:#6b7280;">No se encontraron clientes.</td></tr>`;
  } else {
    tbody.innerHTML = filtered.map(u => {
      let isExpired = false;
      let dateText = 'Sin límite';
      let daysLeft = null;
      let isWarning = false;
      
      if (u.subscription_end) {
        const subDate = new Date(u.subscription_end);
        subDate.setHours(0,0,0,0);
        isExpired = subDate < now;
        dateText = formatDate(u.subscription_end);
        
        const diffTime = subDate - now;
        daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        if (daysLeft >= 0 && daysLeft <= 3) isWarning = true;
      }
      
      const isActive = u.is_active && !isExpired;
      if (isActive) activeCount++; else inactiveCount++;

      let badgeClass = 'badge active';
      let badgeText = 'Al día';
      if (!u.is_active) {
        badgeClass = 'badge inactive';
        badgeText = 'Pago Pendiente';
      } else if (isExpired) {
        badgeClass = 'badge warning';
        badgeText = 'Vencido';
      }

      return `
        <tr>
          <td><span class="${badgeClass}">${badgeText}</span></td>
          <td>
            <strong>${u.username}</strong>
          </td>
          <td>${u.contact_info || '<span class="text-muted">—</span>'}</td>
          <td>${u.start_date ? formatDate(u.start_date) : '<span class="text-muted">—</span>'}</td>
          <td>${u.billing_day ? `Día ${u.billing_day}` : '<span class="text-muted">—</span>'}</td>
          <td class="td-actions">
            <button class="btn btn-sm btn-icon btn-whatsapp" data-id="${u.id}" data-name="${u.username}" data-phone="${u.contact_info || ''}" data-days="${daysLeft}" title="Enviar Recordatorio por WhatsApp">
              <svg viewBox="0 0 24 24" fill="none" stroke="#25D366" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>
            </button>
            <button class="btn btn-sm btn-icon btn-link" data-id="${u.id}" data-name="${u.username}" title="Generar y Copiar Link de Pago (MercadoPago)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
            </button>
            <button class="btn btn-sm btn-success btn-renew" data-id="${u.id}" data-name="${u.username}" title="Registrar Pago Manual">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </button>
            <button class="btn btn-sm btn-secondary btn-history" data-id="${u.id}" data-name="${u.username}" title="Ver Historial de Pagos">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
            </button>
            <button class="btn btn-sm btn-secondary btn-edit" data-id="${u.id}" title="Editar Cliente">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px"><path d="M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            </button>
            <button class="btn btn-sm btn-danger btn-delete" data-id="${u.id}" title="Eliminar Cliente">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:14px;height:14px"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  document.getElementById('stat-total').textContent = filtered.length;
  document.getElementById('stat-active').textContent = activeCount;
  document.getElementById('stat-inactive').textContent = inactiveCount;

  document.querySelectorAll('.btn-edit').forEach(b => b.addEventListener('click', (e) => openEdit(e.currentTarget.dataset.id)));
  document.querySelectorAll('.btn-delete').forEach(b => b.addEventListener('click', (e) => openDelete(e.currentTarget.dataset.id)));
  document.querySelectorAll('.btn-renew').forEach(b => b.addEventListener('click', (e) => openRenew(e.currentTarget.dataset.id, e.currentTarget.dataset.name)));
  document.querySelectorAll('.btn-history').forEach(b => b.addEventListener('click', (e) => openHistory(e.currentTarget.dataset.id, e.currentTarget.dataset.name)));
  document.querySelectorAll('.btn-link').forEach(b => b.addEventListener('click', (e) => generatePaymentLink(e.currentTarget)));
  document.querySelectorAll('.btn-whatsapp').forEach(b => b.addEventListener('click', (e) => sendWhatsApp(e.currentTarget)));
}

async function sendWhatsApp(btn) {
  const userId = btn.dataset.id;
  const username = btn.dataset.name;
  let phone = btn.dataset.phone;
  const daysLeft = parseInt(btn.dataset.days);
  
  if (!phone || phone.length < 9) {
    showToast('El cliente no tiene un celular válido registrado.', 'error');
    return;
  }
  
  // Format phone (assuming Peru prefix if none provided)
  phone = phone.replace(/\\D/g,'');
  if (phone.length === 9) phone = '51' + phone;

  // Visual feedback
  const originalHtml = btn.innerHTML;
  btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>`;
  btn.disabled = true;

  try {
    const fnRes = await supabase.functions.invoke('create-payment', {
      body: { user_id: userId, username: username }
    });
    
    if (fnRes.data && fnRes.data.init_point) {
      let timeText = 'vence pronto';
      if (daysLeft === 0) timeText = 'vence *HOY*';
      else if (daysLeft > 0) timeText = `vence en *${daysLeft} días*`;
      else if (daysLeft < 0) timeText = `se encuentra *VENCIDA*`;
      const msg = `¡Hola ${username}! \uD83D\uDC4B\n\nTe escribimos de *ParkControl* \uD83D\uDE97. Te recordamos que tu suscripción ${timeText}.\n\nPuedes renovar tu mensualidad de forma segura y automática (Tarjeta o Yape) haciendo clic en el siguiente enlace:\n\uD83D\uDC49 ${fnRes.data.init_point}\n\n¡Gracias por tu preferencia!`;
      
      const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
      window.open(waUrl, '_blank');
      showToast('WhatsApp abierto correctamente');
    } else {
      showToast('Error al generar el link de pago', 'error');
    }
  } catch (error) {
    showToast('Error de conexión con MercadoPago', 'error');
  }

  // Restore button
  btn.innerHTML = originalHtml;
  btn.disabled = false;
}

async function generatePaymentLink(btn) {
  const userId = btn.dataset.id;
  const username = btn.dataset.name;
  
  // Visual feedback
  const originalHtml = btn.innerHTML;
  btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>`;
  btn.disabled = true;

  try {
    const fnRes = await supabase.functions.invoke('create-payment', {
      body: { user_id: userId, username: username }
    });
    
    if (fnRes.data && fnRes.data.init_point) {
      await navigator.clipboard.writeText(fnRes.data.init_point);
      showToast('¡Link de MercadoPago copiado al portapapeles!');
    } else {
      showToast('Error al generar el link de pago', 'error');
    }
  } catch (error) {
    showToast('Error de conexión con MercadoPago', 'error');
  }

  // Restore button
  btn.innerHTML = originalHtml;
  btn.disabled = false;
}

// ==========================================
// MODALS LOGIC
// ==========================================
const modalUser = document.getElementById('modal-user');
const formUser = document.getElementById('form-user');

document.getElementById('btn-new-user').addEventListener('click', () => {
  editingUserId = null;
  formUser.reset();
  document.getElementById('form-start-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('form-billing-day').value = new Date().getDate();
  document.getElementById('modal-user-title').textContent = 'Crear Cliente';
  document.getElementById('edit-only-fields').style.display = 'none';
  document.getElementById('form-pwd-hint').textContent = '(Obligatorio)';
  document.getElementById('form-password').required = true;
  modalUser.style.display = 'flex';
});

function openEdit(id) {
  editingUserId = id;
  const user = users.find(u => u.id === id);
  if(!user) return;

  document.getElementById('modal-user-title').textContent = 'Editar Cliente';
  document.getElementById('form-username').value = user.username;
  document.getElementById('form-password').value = user.password || '';
  document.getElementById('form-password').required = true;
  document.getElementById('form-pwd-hint').textContent = '(Puedes editarla)';
  document.getElementById('form-contact').value = user.contact_info || '';
  
  document.getElementById('form-start-date').value = user.start_date || new Date().toISOString().split('T')[0];
  document.getElementById('form-billing-day').value = user.billing_day || new Date().getDate();
  
  document.getElementById('form-active').checked = user.is_active;

  document.getElementById('edit-only-fields').style.display = 'block';
  modalUser.style.display = 'flex';
}

document.getElementById('modal-user-close').addEventListener('click', () => modalUser.style.display = 'none');
document.getElementById('modal-user-cancel').addEventListener('click', () => modalUser.style.display = 'none');

document.getElementById('btn-toggle-pwd').addEventListener('click', () => {
  const pwd = document.getElementById('form-password');
  const icon = document.getElementById('icon-eye');
  if (pwd.type === 'password') {
    pwd.type = 'text';
    icon.innerHTML = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>';
  } else {
    pwd.type = 'password';
    icon.innerHTML = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>';
  }
});

formUser.addEventListener('submit', async (e) => {
  e.preventDefault();
  const auth = getAuth();
  if(!auth) return;

  const btn = document.getElementById('modal-user-submit');
  btn.disabled = true;
  btn.textContent = 'Guardando...';

  const uname = document.getElementById('form-username').value.trim();
  const pwd = document.getElementById('form-password').value;
  const contact = document.getElementById('form-contact').value.trim();
  const startDate = document.getElementById('form-start-date').value;
  const billingDay = parseInt(document.getElementById('form-billing-day').value, 10);

  try {
    if (editingUserId) {
      const isAct = document.getElementById('form-active').checked;
      const userObj = users.find(u => u.id === editingUserId);
      const sub = userObj ? userObj.subscription_end : null;
      
      const { data, error } = await supabase.rpc('admin_update_user', {
        p_admin_username: auth.u,
        p_admin_password: auth.p,
        p_target_id: editingUserId,
        p_new_username: uname,
        p_new_password: pwd,
        p_contact: contact,
        p_is_active: isAct,
        p_sub_end: sub,
        p_start_date: startDate,
        p_billing_day: billingDay
      });
      if (error) throw error;
      showToast('Cliente actualizado');
    } else {
      const { data, error } = await supabase.rpc('admin_create_user', {
        p_admin_username: auth.u,
        p_admin_password: auth.p,
        p_new_username: uname,
        p_new_password: pwd,
        p_contact: contact,
        p_start_date: startDate,
        p_billing_day: billingDay
      });
      if (error) throw error;
      showToast('Cliente creado con 30 días de suscripción');
    }
    
    modalUser.style.display = 'none';
    loadUsers();
  } catch (err) {
    showToast('Error al guardar', 'error');
  }

  btn.disabled = false;
  btn.textContent = 'Guardar';
});

// DELETE
let deletingId = null;
const modalDel = document.getElementById('modal-delete');
function openDelete(id) {
  deletingId = id;
  modalDel.style.display = 'flex';
}
document.getElementById('modal-delete-cancel').addEventListener('click', () => modalDel.style.display = 'none');
document.getElementById('modal-delete-confirm').addEventListener('click', async () => {
  if(!deletingId) return;
  const auth = getAuth();
  try {
    const { error } = await supabase.rpc('admin_delete_user', {
      p_admin_username: auth.u, p_admin_password: auth.p, p_target_id: deletingId
    });
    if(error) throw error;
    showToast('Cliente eliminado');
    modalDel.style.display = 'none';
    loadUsers();
  } catch(e) {
    showToast('Error eliminando cliente', 'error');
  }
});

// RENEW
let renewingId = null;
const modalRenew = document.getElementById('modal-renew');
function openRenew(id, name) {
  renewingId = id;
  document.getElementById('renew-username-display').textContent = name;
  
  // Calculate new date (+30 days from today, or from current expiration if future)
  const user = users.find(u => u.id === id);
  let baseDate = new Date();
  if (user && user.subscription_end) {
    const currentEnd = new Date(user.subscription_end);
    if (currentEnd > baseDate) {
      baseDate = currentEnd;
    }
  }
  baseDate.setDate(baseDate.getDate() + 30);
  document.getElementById('renew-date-display').textContent = baseDate.toLocaleDateString('es-PE');
  
  modalRenew.style.display = 'flex';
}

document.getElementById('modal-renew-cancel').addEventListener('click', () => modalRenew.style.display = 'none');
document.getElementById('modal-renew-confirm').addEventListener('click', async () => {
  if(!renewingId) return;
  const auth = getAuth();
  const user = users.find(u => u.id === renewingId);
  if(!user) return;

  let baseDate = new Date();
  if (user.subscription_end) {
    const currentEnd = new Date(user.subscription_end);
    if (currentEnd > baseDate) baseDate = currentEnd;
  }
  baseDate.setDate(baseDate.getDate() + 30);
  const newDateStr = baseDate.toISOString().split('T')[0];

  try {
    const { error } = await supabase.rpc('admin_register_payment', {
      p_admin_username: auth.u, p_admin_password: auth.p,
      p_target_id: renewingId,
      p_new_expiration: newDateStr
    });
    if(error) throw error;
    showToast('Pago registrado y suscripción extendida');
    modalRenew.style.display = 'none';
    loadUsers();
  } catch(e) {
    showToast('Error al registrar pago', 'error');
  }
});

// HISTORY & TICKET
const modalHistory = document.getElementById('modal-history');
document.getElementById('modal-history-close').addEventListener('click', () => modalHistory.style.display = 'none');

window.openHistory = async function(id, name) {
  document.getElementById('history-username').textContent = `Historial de: ${name}`;
  const tbody = document.getElementById('history-table-body');
  tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Cargando...</td></tr>';
  modalHistory.style.display = 'flex';
  
  const auth = getAuth();
  if(!auth) return;

  try {
    const { data, error } = await supabase.rpc('admin_get_payments', {
      p_admin_username: auth.u, p_admin_password: auth.p, p_user_id: id
    });
    if(error) throw error;
    
    if(!data || data.length === 0 || data.error) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#6b7280;">No hay pagos registrados.</td></tr>';
      return;
    }
    
    tbody.innerHTML = data.map(p => {
      const pDate = new Date(p.payment_date);
      const dateFmt = pDate.toLocaleDateString('es-PE') + ' ' + pDate.toLocaleTimeString('es-PE', {hour: '2-digit', minute:'2-digit'});
      const newExp = p.new_expiration_date ? formatDate(p.new_expiration_date) : '—';
      return `
        <tr>
          <td>${dateFmt}</td>
          <td>S/ ${p.amount}</td>
          <td>${newExp}</td>
          <td>
            <button class="btn btn-sm btn-primary" onclick="generateTicket('${name}', '${dateFmt}', 'S/ ${p.amount}', '${newExp}')">Descargar</button>
          </td>
        </tr>
      `;
    }).join('');
  } catch(e) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:red;">Error cargando historial</td></tr>';
  }
}

window.generateTicket = function(name, dateStr, amount, expDate) {
  const canvas = document.getElementById('ticket-canvas');
  const ctx = canvas.getContext('2d');
  
  // Draw background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  
  // Draw border
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, canvas.width-10, canvas.height-10);
  
  // Header background
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(10, 10, canvas.width-20, 80);
  
  // Title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RECIBO DE PAGO - PARKCONTROL', canvas.width/2, 60);
  
  // Body text
  ctx.fillStyle = '#111827';
  ctx.textAlign = 'left';
  
  ctx.font = 'bold 20px Inter, sans-serif';
  ctx.fillText('Detalles del Cliente', 40, 140);
  ctx.font = '18px Inter, sans-serif';
  ctx.fillText(`Nombre/Usuario: ${name}`, 40, 175);
  
  ctx.font = 'bold 20px Inter, sans-serif';
  ctx.fillText('Detalles del Pago', 40, 230);
  ctx.font = '18px Inter, sans-serif';
  ctx.fillText(`Fecha y Hora: ${dateStr}`, 40, 265);
  ctx.fillText(`Monto Abonado: ${amount}`, 40, 295);
  
  ctx.fillStyle = '#059669';
  ctx.font = 'bold 20px Inter, sans-serif';
  ctx.fillText(`Próxima Facturación: ${expDate}`, 40, 350);
  
  // Download
  const link = document.createElement('a');
  link.download = `Recibo_${name.replace(/\s+/g, '_')}.jpg`;
  link.href = canvas.toDataURL('image/jpeg', 0.9);
  link.click();
};
