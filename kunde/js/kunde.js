/*
 * Mas0n1x Portfolio
 * Copyright (c) 2024-2026 DEV Mas0n1x.
 * Alle Rechte vorbehalten.
 */
// ==================== STATE ====================
let customer = null;
let currentRequestId = null;
let currentView = 'requests';

// ==================== DOM ELEMENTS ====================
const loginScreen = document.getElementById('login-screen');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const logoutBtn = document.getElementById('logout-btn');
const userEmail = document.getElementById('user-email');
const requestsView = document.getElementById('requests-view');
const detailView = document.getElementById('request-detail-view');

// ==================== API HELPER ====================
async function api(endpoint, options = {}) {
  const response = await fetch(`/api${endpoint}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(!options.body || options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
    body: options.body instanceof FormData ? options.body : (options.body ? JSON.stringify(options.body) : undefined),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Ein Fehler ist aufgetreten');
  }

  return data;
}

// ==================== TOASTS ====================
(function injectToastStyles() {
  const css = `
    #toast-wrap{position:fixed;top:20px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:10px;max-width:340px}
    .toast{padding:14px 16px;border-radius:12px;background:#1a1a1a;border:1px solid rgba(255,255,255,.1);color:#fff;font-size:.9rem;box-shadow:0 8px 24px rgba(0,0,0,.4);animation:toastIn .25s ease;display:flex;gap:10px;align-items:flex-start}
    .toast.success{border-left:3px solid var(--accent)}.toast.error{border-left:3px solid #ff5b5b}.toast.info{border-left:3px solid #4aa3ff}
    @keyframes toastIn{from{opacity:0;transform:translateX(20px)}to{opacity:1;transform:none}}
    .status-timeline{display:flex;align-items:center;gap:6px;margin:0 0 18px;padding:16px;border-radius:14px;background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.06)}
    .status-timeline.cancelled{color:#ff5b5b;font-weight:600;justify-content:center;gap:8px}
    .st-step{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:84px}
    .st-dot{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:.8rem;font-weight:700;background:#222;color:#888;border:2px solid #333}
    .st-step.active .st-dot{background:var(--accent);color:var(--accent-ink);border-color:var(--accent);box-shadow:0 0 0 4px rgba(var(--acc-rgb),.15)}
    .st-step.done .st-dot{background:rgba(var(--acc-rgb),.2);color:var(--accent);border-color:var(--accent)}
    .st-label{font-size:.78rem;color:#999;text-align:center}
    .st-step.active .st-label,.st-step.done .st-label{color:#fff}
    .st-line{flex:1;height:2px;background:#333;min-width:20px}
    .st-line.done{background:var(--accent)}
    .st-note{display:flex;align-items:center;gap:8px;margin:-8px 0 18px;padding:10px 14px;border-radius:10px;background:rgba(255,180,0,.08);border:1px solid rgba(255,180,0,.25);color:#ffb400;font-size:.85rem}`;
  const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
})();
function showToast(message, type = 'info', timeout = 3500) {
  let wrap = document.getElementById('toast-wrap');
  if (!wrap) { wrap = document.createElement('div'); wrap.id = 'toast-wrap'; document.body.appendChild(wrap); }
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = message;
  wrap.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(20px)'; t.style.transition = 'all .25s'; setTimeout(() => t.remove(), 250); }, timeout);
}

// Chat-Auto-Refresh (Near-Realtime): lädt offene Konversationen periodisch nach.
let chatRefreshTimer = null;
function startChatRefresh(requestId) {
  stopChatRefresh();
  chatRefreshTimer = setInterval(() => {
    if (document.visibilityState === 'visible' && currentRequestId === requestId) {
      loadMessages(requestId, true);
    }
  }, 6000);
}
function stopChatRefresh() {
  if (chatRefreshTimer) { clearInterval(chatRefreshTimer); chatRefreshTimer = null; }
}

// ==================== AUTH ====================
async function checkAuth() {
  // Hinweis nach Magic-Link-Weiterleitung
  const mp = new URLSearchParams(location.search).get('magic');
  if (mp === 'invalid') showToast('Dieser Zugangslink ist ungültig oder abgelaufen. Bitte logge dich ein oder fordere einen neuen an.', 'error', 6000);
  else if (mp === 'error') showToast('Anmeldung über den Link fehlgeschlagen. Bitte erneut versuchen.', 'error', 6000);
  if (mp) history.replaceState(null, '', location.pathname);

  try {
    const data = await api('/customer/check');
    if (data.authenticated) {
      customer = data.customer;
      showDashboard();
    } else {
      showLogin();
    }
  } catch (e) {
    showLogin();
  }
}

function showLogin() {
  loginScreen.classList.remove('hidden');
  dashboard.classList.add('hidden');
}

function showDashboard() {
  loginScreen.classList.add('hidden');
  dashboard.classList.remove('hidden');
  userEmail.textContent = customer?.email || '';
  loadRequests();
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.textContent = '';

  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;

  try {
    const data = await api('/customer/login', {
      method: 'POST',
      body: { email, password },
    });
    customer = { id: data.customerId, email };
    showDashboard();
  } catch (e) {
    loginError.textContent = e.message;
  }
});

logoutBtn.addEventListener('click', async () => {
  await api('/customer/logout', { method: 'POST' });
  customer = null;
  showLogin();
});

// ==================== REQUESTS ====================
async function loadRequests() {
  const container = document.getElementById('requests-list');

  try {
    const requests = await api('/requests');

    if (requests.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <svg class="ic"><use href="#fa-folder-open"></use></svg>
          <h3>Keine Anfragen vorhanden</h3>
          <p>Starte dein erstes Projekt!</p>
          <a href="/projekt-starten.html" class="btn-primary">
            <svg class="ic"><use href="#fa-plus"></use></svg> Projekt starten
          </a>
        </div>
      `;
      return;
    }

    container.innerHTML = requests.map(req => `
      <div class="request-card" onclick="openRequest(${req.id})">
        <div class="request-icon">
          ${getProjectTypeIcon(req.project_type)}
        </div>
        <div class="request-content">
          <h3>${getProjectTypeLabel(req.project_type)}</h3>
          <p>${escapeHtml(req.description) || 'Keine Beschreibung'}</p>
          <div class="request-meta">
            <span><svg class="ic"><use href="#fa-euro-sign"></use></svg> ${getBudgetLabel(req.budget)}</span>
            <span><svg class="ic"><use href="#fa-calendar"></use></svg> ${formatDate(req.created_at)}</span>
          </div>
          ${req.deadline ? `
            <div class="deadline-info ${isDeadlineSoon(req.deadline) ? 'urgent' : ''}">
              <svg class="ic"><use href="#fa-calendar-alt"></use></svg>
              <span>Deadline: ${formatDate(req.deadline)}</span>
              ${getDaysRemaining(req.deadline)}
            </div>
          ` : ''}
          ${req.progress > 0 || req.status === 'in_progress' ? `
            <div class="progress-section">
              <div class="progress-header">
                <span><svg class="ic"><use href="#fa-tasks"></use></svg> Fortschritt</span>
                <span class="progress-percent">${req.progress || 0}%</span>
              </div>
              <div class="progress-bar-track">
                <div class="progress-bar-fill" style="width: ${req.progress || 0}%"></div>
              </div>
            </div>
          ` : ''}
        </div>
        <span class="request-status ${req.status}">${getStatusLabel(req.status)}</span>
      </div>
    `).join('');
  } catch (e) {
    container.innerHTML = `<p style="color: var(--danger); text-align: center;">${e.message}</p>`;
  }
}

async function openRequest(id) {
  currentRequestId = id;

  try {
    const request = await api(`/requests/${id}`);

    // Show detail view
    requestsView.classList.add('hidden');
    detailView.classList.remove('hidden');

    // Fill info
    document.getElementById('request-info').innerHTML = `
      ${renderStatusTimeline(request.status)}
      ${(request.progress > 0 || request.status === 'in_progress') ? `
        <div class="progress-card">
          <div class="progress-card-header">
            <span class="progress-card-title">
              <svg class="ic"><use href="#fa-chart-line"></use></svg>
              Projektfortschritt
            </span>
            <span class="progress-card-value">${request.progress || 0}%</span>
          </div>
          <div class="progress-card-bar">
            <div class="progress-card-fill" style="width: ${request.progress || 0}%"></div>
          </div>
          <div class="progress-card-milestones">
            <span class="${(request.progress || 0) >= 0 ? 'active' : ''}">Start</span>
            <span class="${(request.progress || 0) >= 25 ? 'active' : ''}">25%</span>
            <span class="${(request.progress || 0) >= 50 ? 'active' : ''}">50%</span>
            <span class="${(request.progress || 0) >= 75 ? 'active' : ''}">75%</span>
            <span class="${(request.progress || 0) >= 100 ? 'active' : ''}">Fertig</span>
          </div>
        </div>
      ` : ''}
      ${request.deadline ? `
        <div class="deadline-card ${isDeadlineSoon(request.deadline) ? 'urgent' : ''}">
          <div class="deadline-card-icon">
            <svg class="ic"><use href="#fa-calendar-alt"></use></svg>
          </div>
          <div class="deadline-card-content">
            <span class="deadline-card-label">Deadline</span>
            <span class="deadline-card-date">${formatDate(request.deadline)}</span>
            <span class="deadline-card-remaining">${getDaysRemainingText(request.deadline)}</span>
          </div>
        </div>
      ` : ''}
      <div class="info-item">
        <div class="info-label">Projektart</div>
        <div class="info-value">${getProjectTypeIcon(request.project_type)} ${getProjectTypeLabel(request.project_type)}</div>
      </div>
      <div class="info-item">
        <div class="info-label">Status</div>
        <div class="info-value">
          <span class="request-status ${request.status}" style="display: inline-block;">${getStatusLabel(request.status)}</span>
        </div>
      </div>
      <div class="info-item">
        <div class="info-label">Budget</div>
        <div class="info-value">${getBudgetLabel(request.budget)}</div>
      </div>
      <div class="info-item">
        <div class="info-label">Zeitrahmen</div>
        <div class="info-value">${getTimelineLabel(request.timeline)}</div>
      </div>
      <div class="info-item">
        <div class="info-label">Eingereicht am</div>
        <div class="info-value">${formatDateTime(request.created_at)}</div>
      </div>
      <div class="info-item">
        <div class="info-label">Beschreibung</div>
        <div class="info-value description">${escapeHtml(request.description) || 'Keine Beschreibung'}</div>
      </div>
    `;

    lastMessageCount = -1;
    loadMessages(id);
    loadDocuments(id);
    startChatRefresh(id);
  } catch (e) {
    showToast(e.message, 'error');
  }
}

let lastMessageCount = -1;
async function loadMessages(requestId, silent = false) {
  const container = document.getElementById('chat-messages');

  try {
    const messages = await api(`/requests/${requestId}/messages`);

    // Beim Auto-Refresh nichts neu rendern, wenn sich nichts geändert hat (kein Flackern).
    if (silent && messages.length === lastMessageCount) return;
    lastMessageCount = messages.length;

    if (messages.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; color: var(--text-muted); padding: 40px;">
          <svg class="ic" style="font-size: 2.5rem; margin-bottom: 12px; display: block;"><use href="#fa-comments"></use></svg>
          Noch keine Nachrichten.<br>Schreib uns!
        </div>
      `;
      return;
    }

    container.innerHTML = messages.map(msg => `
      <div class="chat-message ${msg.sender_type}">
        <div>${escapeHtml(msg.content)}</div>
        ${msg.file_path ? renderFileAttachment(msg.file_path, msg.original_name) : ''}
        <div class="chat-message-time">${formatDateTime(msg.created_at)}</div>
      </div>
    `).join('');

    // Add click handlers for image preview
    container.querySelectorAll('.file-preview-image').forEach(img => {
      img.addEventListener('click', () => openImageModal(img.src, img.alt));
    });

    container.scrollTop = container.scrollHeight;
  } catch (e) {
    container.innerHTML = `<p style="color: var(--danger);">${e.message}</p>`;
  }
}

// Back button
document.getElementById('back-btn').addEventListener('click', () => {
  detailView.classList.add('hidden');
  requestsView.classList.remove('hidden');
  currentRequestId = null;
  stopChatRefresh();
  loadRequests();
});

// Send message
document.getElementById('send-btn').addEventListener('click', async () => {
  if (!currentRequestId) return;

  const input = document.getElementById('message-input');
  const fileInput = document.getElementById('file-input');
  const content = input.value.trim();
  const file = fileInput.files[0];

  if (!content && !file) {
    showToast('Bitte Nachricht eingeben oder Datei auswählen', 'error');
    return;
  }

  const formData = new FormData();
  formData.append('content', content);
  if (file) {
    formData.append('file', file);
  }

  try {
    await api(`/requests/${currentRequestId}/messages`, {
      method: 'POST',
      body: formData
    });

    input.value = '';
    fileInput.value = '';
    document.getElementById('file-name').textContent = '';
    lastMessageCount = -1;
    loadMessages(currentRequestId);
  } catch (e) {
    showToast(e.message, 'error');
  }
});

// File selection display
document.getElementById('file-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  document.getElementById('file-name').textContent = file ? `Ausgewählt: ${file.name}` : '';
});

// ==================== FILE PREVIEW ====================
function getFileType(filename) {
  const ext = filename.split('.').pop().toLowerCase();
  const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'];
  const pdfExts = ['pdf'];
  const videoExts = ['mp4', 'webm', 'ogg', 'mov'];
  const audioExts = ['mp3', 'wav', 'ogg', 'flac'];
  const codeExts = ['js', 'ts', 'html', 'css', 'json', 'py', 'java', 'cpp', 'c', 'php'];
  const docExts = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt'];

  if (imageExts.includes(ext)) return 'image';
  if (pdfExts.includes(ext)) return 'pdf';
  if (videoExts.includes(ext)) return 'video';
  if (audioExts.includes(ext)) return 'audio';
  if (codeExts.includes(ext)) return 'code';
  if (docExts.includes(ext)) return 'document';
  return 'file';
}

function getFileIcon(type) {
  const icons = {
    'image': 'fa-image',
    'pdf': 'fa-file-pdf',
    'video': 'fa-video',
    'audio': 'fa-music',
    'code': 'fa-code',
    'document': 'fa-file-word',
    'file': 'fa-file'
  };
  return icons[type] || 'fa-file';
}

function renderFileAttachment(filePath, originalName) {
  const fileType = getFileType(originalName);
  const fileIcon = getFileIcon(fileType);

  if (fileType === 'image') {
    return `
      <div class="file-attachment image-attachment">
        <img src="${filePath}" alt="${escapeHtml(originalName)}" class="file-preview-image" loading="lazy">
        <a href="${filePath}" target="_blank" class="file-download-link">
          <svg class="ic"><use href="#fa-download"></use></svg> ${escapeHtml(originalName)}
        </a>
      </div>
    `;
  }

  if (fileType === 'pdf') {
    return `
      <div class="file-attachment pdf-attachment">
        <div class="pdf-preview">
          <svg class="ic"><use href="#fa-file-pdf"></use></svg>
          <span>PDF Dokument</span>
        </div>
        <div class="file-attachment-info">
          <a href="${filePath}" target="_blank" class="file-view-link">
            <svg class="ic"><use href="#fa-external-link-alt"></use></svg> Öffnen
          </a>
          <a href="${filePath}" download class="file-download-link">
            <svg class="ic"><use href="#fa-download"></use></svg> ${escapeHtml(originalName)}
          </a>
        </div>
      </div>
    `;
  }

  if (fileType === 'video') {
    return `
      <div class="file-attachment video-attachment">
        <video controls preload="metadata">
          <source src="${filePath}" type="video/mp4">
          Ihr Browser unterstützt kein Video.
        </video>
        <a href="${filePath}" download class="file-download-link">
          <svg class="ic"><use href="#fa-download"></use></svg> ${escapeHtml(originalName)}
        </a>
      </div>
    `;
  }

  if (fileType === 'audio') {
    return `
      <div class="file-attachment audio-attachment">
        <audio controls preload="metadata">
          <source src="${filePath}">
          Ihr Browser unterstützt kein Audio.
        </audio>
        <a href="${filePath}" download class="file-download-link">
          <svg class="ic"><use href="#fa-download"></use></svg> ${escapeHtml(originalName)}
        </a>
      </div>
    `;
  }

  // Default file attachment
  return `
    <a href="${filePath}" target="_blank" class="chat-message-file">
      ${iconSvg(fileIcon)}
      <span>${escapeHtml(originalName)}</span>
      <svg class="ic"><use href="#fa-download"></use></svg>
    </a>
  `;
}

function openImageModal(src, alt) {
  const modal = document.createElement('div');
  modal.className = 'image-modal';
  modal.innerHTML = `
    <div class="image-modal-backdrop"></div>
    <div class="image-modal-content">
      <button class="image-modal-close"><svg class="ic"><use href="#fa-times"></use></svg></button>
      <img src="${src}" alt="${escapeHtml(alt)}">
      <div class="image-modal-caption">${escapeHtml(alt)}</div>
    </div>
  `;

  document.body.appendChild(modal);
  document.body.style.overflow = 'hidden';

  // Close handlers
  modal.querySelector('.image-modal-backdrop').addEventListener('click', () => closeImageModal(modal));
  modal.querySelector('.image-modal-close').addEventListener('click', () => closeImageModal(modal));
  document.addEventListener('keydown', function escHandler(e) {
    if (e.key === 'Escape') {
      closeImageModal(modal);
      document.removeEventListener('keydown', escHandler);
    }
  });

  // Animate in
  requestAnimationFrame(() => modal.classList.add('active'));
}

function closeImageModal(modal) {
  modal.classList.remove('active');
  setTimeout(() => {
    modal.remove();
    document.body.style.overflow = '';
  }, 300);
}

// ==================== HELPER FUNCTIONS ====================
function getProjectTypeIcon(type) {
  const icons = {
    'webdesign': '💻',
    'custom-app': '🛠️',
    'discord-bot': '🤖',
    'linux-setup': '🐧'
  };
  return icons[type] || '📁';
}

function getProjectTypeLabel(type) {
  const labels = {
    'webdesign': 'Webdesign',
    'custom-app': 'Custom Anwendung',
    'discord-bot': 'Discord Bot',
    'linux-setup': 'Linux-Setup'
  };
  return labels[type] || escapeHtml(type);
}

function getBudgetLabel(budget) {
  const labels = {
    'unter-500': 'Unter 500€',
    '500-1000': '500€ - 1.000€',
    '1000-2500': '1.000€ - 2.500€',
    'ueber-2500': 'Über 2.500€'
  };
  return labels[budget] || escapeHtml(budget);
}

function getTimelineLabel(timeline) {
  const labels = {
    'asap': 'So schnell wie möglich',
    '1-2-wochen': '1-2 Wochen',
    '1-monat': '1 Monat',
    'flexibel': 'Flexibel'
  };
  return labels[timeline] || escapeHtml(timeline);
}

function getStatusLabel(status) {
  const labels = {
    'new': 'Neu',
    'in_progress': 'In Bearbeitung',
    'waiting': 'Antwort erforderlich',
    'completed': 'Abgeschlossen',
    'cancelled': 'Abgebrochen'
  };
  return labels[status] || escapeHtml(status);
}

// Status-Timeline (Meilensteine) für die Detailansicht.
function renderStatusTimeline(status) {
  if (status === 'cancelled') {
    return `<div class="status-timeline cancelled"><svg class="ic"><use href="#fa-times"></use></svg> Anfrage abgebrochen</div>`;
  }
  const steps = [
    { key: 'new', label: 'Eingegangen' },
    { key: 'in_progress', label: 'In Bearbeitung' },
    { key: 'completed', label: 'Abgeschlossen' }
  ];
  const norm = status === 'waiting' ? 'in_progress' : status;
  let curIdx = steps.findIndex(s => s.key === norm);
  if (curIdx < 0) curIdx = 0;
  return `<div class="status-timeline">
    ${steps.map((s, i) => `
      <div class="st-step ${i < curIdx ? 'done' : i === curIdx ? 'active' : ''}">
        <div class="st-dot">${i < curIdx ? '✓' : i + 1}</div>
        <div class="st-label">${s.label}</div>
      </div>
      ${i < steps.length - 1 ? `<div class="st-line ${i < curIdx ? 'done' : ''}"></div>` : ''}
    `).join('')}
  </div>${status === 'waiting' ? `<div class="st-note"><svg class="ic"><use href="#fa-exclamation-circle"></use></svg> Es wird eine Antwort von dir benötigt.</div>` : ''}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleDateString('de-DE');
}

function formatDateTime(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('de-DE');
}

function escapeHtml(text) {
  if (!text) return '';
  // Auch Anführungszeichen ersetzen: die Ausgabe landet ebenso in Attributen.
  return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function isDeadlineSoon(deadline) {
  if (!deadline) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const deadlineDate = new Date(deadline);
  const diffTime = deadlineDate - today;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays <= 7 && diffDays >= 0;
}

function getDaysRemaining(deadline) {
  if (!deadline) return '';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const deadlineDate = new Date(deadline);
  const diffTime = deadlineDate - today;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return `<span class="days-remaining overdue">${Math.abs(diffDays)} Tage überfällig</span>`;
  } else if (diffDays === 0) {
    return `<span class="days-remaining today">Heute fällig!</span>`;
  } else if (diffDays === 1) {
    return `<span class="days-remaining soon">Morgen fällig</span>`;
  } else if (diffDays <= 7) {
    return `<span class="days-remaining soon">${diffDays} Tage verbleibend</span>`;
  } else {
    return `<span class="days-remaining">${diffDays} Tage verbleibend</span>`;
  }
}

function getDaysRemainingText(deadline) {
  if (!deadline) return '';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const deadlineDate = new Date(deadline);
  const diffTime = deadlineDate - today;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return `${Math.abs(diffDays)} Tage überfällig`;
  } else if (diffDays === 0) {
    return 'Heute fällig!';
  } else if (diffDays === 1) {
    return 'Morgen fällig';
  } else {
    return `${diffDays} Tage verbleibend`;
  }
}

// ==================== DOCUMENTS ====================
async function loadDocuments(requestId) {
  const container = document.getElementById('documents-list');

  try {
    const documents = await api(`/customer/documents/${requestId}`);

    if (documents.length === 0) {
      container.innerHTML = `
        <div class="documents-empty">
          <svg class="ic"><use href="#fa-file-alt"></use></svg>
          <p>Keine Dokumente vorhanden</p>
        </div>
      `;
      return;
    }

    container.innerHTML = documents.map(doc => {
      const iconClass = getDocumentIconClass(doc.type);
      return `
        <a href="${doc.file_path || '#'}" class="document-item" target="_blank" ${!doc.file_path ? 'onclick="return false;"' : ''}>
          <div class="document-icon ${doc.type}">
            ${iconSvg(iconClass)}
          </div>
          <div class="document-info">
            <div class="document-title">${escapeHtml(doc.title)}</div>
            <div class="document-meta">${formatDate(doc.created_at)}</div>
          </div>
          ${doc.file_path ? '<svg class="ic"><use href="#fa-download"></use></svg>' : ''}
        </a>
      `;
    }).join('');
  } catch (e) {
    container.innerHTML = `
      <div class="documents-empty">
        <svg class="ic"><use href="#fa-file-alt"></use></svg>
        <p>Keine Dokumente vorhanden</p>
      </div>
    `;
  }
}

function getDocumentIconClass(type) {
  const icons = {
    'invoice': 'fa-file-invoice-dollar',
    'contract': 'fa-file-contract',
    'quote': 'fa-file-invoice'
  };
  return icons[type] || 'fa-file-alt';
}

// ==================== PORTAL NAVIGATION ====================
function initPortalNavigation() {
  document.querySelectorAll('.portal-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const view = tab.dataset.view;
      switchView(view);
    });
  });
}

async function loadInvoices() {
  const el = document.getElementById('invoices-list');
  if (!el) return;
  el.innerHTML = '<div class="empty-state"><svg class="ic spin"><use href="#fa-spinner"></use></svg></div>';
  try {
    const rows = await api('/customer/invoices');
    if (!rows.length) { el.innerHTML = '<div class="empty-state"><svg class="ic"><use href="#fa-file-invoice"></use></svg><h3>Keine Rechnungen</h3><p>Hier erscheinen deine Rechnungen, sobald welche erstellt wurden.</p></div>'; return; }
    const SL = { 'bezahlt': 'Bezahlt', 'offen': 'Offen', 'überfällig': 'Überfällig' };
    const SC = { 'bezahlt': 'paid', 'offen': 'open', 'überfällig': 'overdue' };
    el.innerHTML = rows.map(inv => `<div class="inv-item" onclick="openInvoice(${inv.id})">
      <div class="inv-main">
        <div class="inv-num">${escapeHtml(inv.invoice_number)}</div>
        <div class="inv-meta">${inv.due_date ? 'Fällig: ' + escapeHtml(inv.due_date) : ''}${inv.paid_date ? ' · Bezahlt: ' + escapeHtml(inv.paid_date) : ''}</div>
      </div>
      <div class="inv-right">
        <div class="inv-total">${(inv.total || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })} €</div>
        <span class="inv-status ${SC[inv.status] || 'open'}">${SL[inv.status] || escapeHtml(inv.status || '')}</span>
        ${inv.payment_link && inv.status !== 'bezahlt' ? `<a class="inv-pay" href="${escapeHtml(inv.payment_link)}" target="_blank" rel="noopener" onclick="event.stopPropagation()"><svg class="ic"><use href="#fa-credit-card"></use></svg> Bezahlen</a>` : ''}
      </div>
    </div>`).join('');
  } catch (e) { el.innerHTML = '<div class="empty-state">Rechnungen nicht abrufbar.</div>'; }
}

async function openInvoice(id) {
  try {
    const inv = await api('/customer/invoices/' + id);
    const b = inv.business || {};
    const SL = { 'bezahlt': 'Bezahlt', 'offen': 'Offen', 'überfällig': 'Überfällig' };
    const items = inv.items || [];
    const fmt = n => (Number(n) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 });
    const qOf = it => it.quantity || it.qty || 1;
    const pOf = it => it.price || it.amount || it.unit_price || 0;
    const rows = items.length
      ? items.map(it => `<tr><td>${escapeHtml(it.description || it.name || it.title || 'Position')}</td><td class="r">${qOf(it)}</td><td class="r">${fmt(pOf(it))} €</td><td class="r">${fmt(qOf(it) * pOf(it))} €</td></tr>`).join('')
      : `<tr><td>Leistung</td><td class="r">1</td><td class="r">${fmt(inv.amount)} €</td><td class="r">${fmt(inv.amount)} €</td></tr>`;
    document.getElementById('invoice-body').innerHTML = `
      <div class="iv-doc">
        <div class="iv-head">
          <div class="iv-from"><strong>${escapeHtml(b.name || 'Mas0n1x')}</strong><br>${escapeHtml(b.street || '')}<br>${escapeHtml(b.zip || '')} ${escapeHtml(b.city || '')}<br>${escapeHtml(b.email || '')}</div>
          <div class="iv-title"><h2>Rechnung</h2><div>${escapeHtml(inv.invoice_number || '')}</div></div>
        </div>
        <div class="iv-meta"><div><b>Datum:</b> ${escapeHtml((inv.created_at || '').split(' ')[0])}</div>${inv.due_date ? `<div><b>Fällig:</b> ${escapeHtml(inv.due_date)}</div>` : ''}<div><b>Status:</b> ${SL[inv.status] || escapeHtml(inv.status || '')}</div></div>
        <table class="iv-table"><thead><tr><th>Beschreibung</th><th class="r">Menge</th><th class="r">Einzel</th><th class="r">Gesamt</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="iv-sum"><div><span>Netto</span><span>${fmt(inv.amount)} €</span></div><div><span>MwSt.</span><span>${fmt(inv.tax)} €</span></div><div class="iv-total"><span>Gesamt</span><span>${fmt(inv.total)} €</span></div></div>
        ${b.iban ? `<div class="iv-bank"><b>Zahlbar an:</b> ${escapeHtml(b.bank || '')} · IBAN ${escapeHtml(b.iban)}${b.bic ? ' · BIC ' + escapeHtml(b.bic) : ''}</div>` : ''}
        ${b.vatid ? `<div class="iv-vat">USt-IdNr.: ${escapeHtml(b.vatid)}</div>` : ''}
      </div>`;
    const pay = document.getElementById('invoice-pay');
    if (inv.payment_link && inv.status !== 'bezahlt') { pay.href = inv.payment_link; pay.style.display = 'inline-flex'; } else { pay.style.display = 'none'; }
    document.getElementById('invoice-modal').classList.add('active');
    document.body.style.overflow = 'hidden';
  } catch (e) { console.error('Rechnung laden:', e); }
}
function closeInvoice() { document.getElementById('invoice-modal').classList.remove('active'); document.body.style.overflow = ''; }
function printInvoice() { window.print(); }

function switchView(view) {
  currentView = view;

  // Update tabs
  document.querySelectorAll('.portal-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.view === view);
  });

  // Update views
  document.querySelectorAll('.portal-view').forEach(v => {
    v.classList.add('hidden');
  });

  const targetView = document.getElementById(`${view}-view`);
  if (targetView) {
    targetView.classList.remove('hidden');
  }

  // Load content for the view
  if (view === 'requests') {
    loadRequests();
  } else if (view === 'appointments') {
    loadMyAppointments();
    initAppointmentDatePicker();
  } else if (view === 'invoices') {
    loadInvoices();
  } else if (view === 'faq') {
    loadFAQs();
  }
}

// ==================== FAQ (statisch) ====================
const KUNDE_FAQS = [
  { question: 'Wie sehe ich den Stand meines Projekts?', answer: 'Unter „Meine Anfragen" siehst du zu jeder Anfrage den aktuellen Status sowie Nachrichten und Zwischenstände von mir.' },
  { question: 'Wie kann ich dir Dateien schicken?', answer: 'Öffne eine Anfrage und hänge in den Nachrichten direkt Dateien an — ich bekomme sie sofort.' },
  { question: 'Wie buche ich einen Termin?', answer: 'Im Tab „Termine" wählst du Datum und Uhrzeit für ein Gespräch. Ich bestätige den Termin zeitnah.' },
  { question: 'Wo finde ich meine Rechnungen?', answer: 'Im Tab „Rechnungen" siehst du alle Rechnungen, kannst sie als PDF drucken und — falls ein Bezahllink hinterlegt ist — direkt bezahlen.' },
  { question: 'Wie erreiche ich dich am schnellsten?', answer: 'Am besten direkt in der jeweiligen Anfrage per Nachricht — oder per E-Mail an support@mas0n1x.online.' }
];
function loadFAQs() {
  const container = document.getElementById('faq-list');
  if (!container) return;
  container.innerHTML = KUNDE_FAQS.map((faq, index) => `
    <div class="faq-item" data-faq-id="${index}">
      <div class="faq-question" onclick="toggleFAQ(${index})">
        <span>${escapeHtml(faq.question)}</span>
        <svg class="ic"><use href="#fa-chevron-down"></use></svg>
      </div>
      <div class="faq-answer">
        <p>${escapeHtml(faq.answer)}</p>
      </div>
    </div>
  `).join('');
}

function toggleFAQ(index) {
  const items = document.querySelectorAll('.faq-item');
  const item = items[index];
  if (!item) return;

  const isOpen = item.classList.contains('open');

  // Close all
  items.forEach(i => i.classList.remove('open'));

  // Toggle current
  if (!isOpen) {
    item.classList.add('open');
  }
}

// ==================== APPOINTMENTS ====================
async function loadMyAppointments() {
  const container = document.getElementById('my-appointments-list');
  if (!container) return;

  container.innerHTML = `
    <div style="text-align: center; padding: 20px;">
      <svg class="ic spin" style="color: var(--primary);"><use href="#fa-spinner"></use></svg>
    </div>
  `;

  try {
    const appointments = await api('/customer/appointments');

    if (appointments.length === 0) {
      container.innerHTML = `
        <div class="appointments-empty">
          <svg class="ic"><use href="#fa-calendar-times"></use></svg>
          <p>Keine Termine geplant</p>
        </div>
      `;
      return;
    }

    container.innerHTML = appointments.map(apt => `
      <div class="appointment-card ${apt.status}">
        <div class="appointment-date">
          <svg class="ic"><use href="#fa-calendar"></use></svg>
          <span>${formatDate(apt.date)}</span>
        </div>
        <div class="appointment-time">
          <svg class="ic"><use href="#fa-clock"></use></svg>
          <span>${escapeHtml(apt.time_slot)}</span>
        </div>
        <div class="appointment-type">
          <svg class="ic"><use href="#fa-tag"></use></svg>
          <span>${getAppointmentTypeLabel(apt.type)}</span>
        </div>
        <div class="appointment-status ${apt.status}">
          ${getAppointmentStatusLabel(apt.status)}
        </div>
        ${apt.notes ? `<div class="appointment-notes"><svg class="ic"><use href="#fa-sticky-note"></use></svg> ${escapeHtml(apt.notes)}</div>` : ''}
      </div>
    `).join('');
  } catch (e) {
    container.innerHTML = `
      <div class="appointments-empty">
        <svg class="ic"><use href="#fa-exclamation-triangle"></use></svg>
        <p>Fehler beim Laden der Termine</p>
      </div>
    `;
  }
}

function initAppointmentDatePicker() {
  const dateInput = document.getElementById('appointment-date');
  if (!dateInput) return;

  // Set min date to tomorrow
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  dateInput.min = tomorrow.toISOString().split('T')[0];

  // Set max date to 3 months from now
  const maxDate = new Date();
  maxDate.setMonth(maxDate.getMonth() + 3);
  dateInput.max = maxDate.toISOString().split('T')[0];

  dateInput.addEventListener('change', loadAvailableSlots);
}

async function loadAvailableSlots() {
  const dateInput = document.getElementById('appointment-date');
  const slotsContainer = document.getElementById('time-slots');

  if (!dateInput || !slotsContainer) return;

  const selectedDate = dateInput.value;
  if (!selectedDate) {
    slotsContainer.innerHTML = '';
    return;
  }

  slotsContainer.innerHTML = `
    <div style="text-align: center; padding: 10px;">
      <svg class="ic spin"><use href="#fa-spinner"></use></svg> Lade verfügbare Zeiten...
    </div>
  `;

  try {
    const slots = await api(`/customer/appointments/slots?date=${selectedDate}`);

    if (slots.length === 0) {
      slotsContainer.innerHTML = `
        <div class="no-slots">Keine Termine verfügbar an diesem Tag</div>
      `;
      return;
    }

    slotsContainer.innerHTML = slots.map(slot => `
      <button type="button" class="time-slot ${slot.available ? '' : 'unavailable'}"
              data-slot="${slot.time}"
              ${slot.available ? '' : 'disabled'}
              onclick="selectTimeSlot(this)">
        ${slot.time}
      </button>
    `).join('');
  } catch (e) {
    slotsContainer.innerHTML = `
      <div class="no-slots">Fehler beim Laden der Zeiten</div>
    `;
  }
}

function selectTimeSlot(button) {
  document.querySelectorAll('.time-slot').forEach(s => s.classList.remove('selected'));
  button.classList.add('selected');

  // Enable the book button
  const bookBtn = document.getElementById('book-appointment-btn');
  if (bookBtn) {
    bookBtn.disabled = false;
  }
}

async function bookAppointment() {
  const dateInput = document.getElementById('appointment-date');
  const typeSelect = document.getElementById('appointment-type');
  const notesInput = document.getElementById('appointment-notes');
  const selectedSlot = document.querySelector('.time-slot.selected');

  if (!dateInput?.value) {
    showToast('Bitte wähle ein Datum', 'error');
    return;
  }

  if (!selectedSlot) {
    showToast('Bitte wähle eine Uhrzeit', 'error');
    return;
  }

  const bookBtn = document.getElementById('book-appointment-btn');
  bookBtn.disabled = true;
  bookBtn.innerHTML = '<svg class="ic spin"><use href="#fa-spinner"></use></svg> Buche...';

  try {
    await api('/appointments', {
      method: 'POST',
      body: {
        date: dateInput.value,
        time_slot: selectedSlot.dataset.slot,
        type: typeSelect?.value || 'consultation',
        notes: notesInput?.value || ''
      }
    });

    // Reset form
    dateInput.value = '';
    if (notesInput) notesInput.value = '';
    document.getElementById('time-slots').innerHTML = '';

    // Show success and reload
    showToast('Termin erfolgreich gebucht!', 'success');
    loadMyAppointments();
  } catch (e) {
    showToast(e.message, 'error');
  } finally {
    bookBtn.disabled = false;
    bookBtn.innerHTML = '<svg class="ic"><use href="#fa-calendar-check"></use></svg> Termin buchen';
  }
}

function getAppointmentTypeLabel(type) {
  const labels = {
    'consultation': 'Beratungsgespräch',
    'project-discussion': 'Projektbesprechung',
    'support': 'Support',
    'other': 'Sonstiges'
  };
  return labels[type] || escapeHtml(type);
}

function getAppointmentStatusLabel(status) {
  const labels = {
    'pending': '<svg class="ic"><use href="#fa-clock"></use></svg> Ausstehend',
    'confirmed': '<svg class="ic"><use href="#fa-check"></use></svg> Bestätigt',
    'cancelled': '<svg class="ic"><use href="#fa-times"></use></svg> Abgesagt',
    'completed': '<svg class="ic"><use href="#fa-check-double"></use></svg> Abgeschlossen'
  };
  return labels[status] || escapeHtml(status);
}

// ==================== INIT ====================
checkAuth();
initPortalNavigation();

// SVG-Icon aus (evtl. gespeicherter Font-Awesome-)Klasse rendern – nutzt das lokale Sprite.
function iconSvg(faClass, style) {
  const m = String(faClass || '').match(/fa-[a-z0-9-]+/);
  const id = m ? m[0] : 'fa-circle';
  return `<svg class="ic"${style ? ` style="${style}"` : ''}><use href="#${id}"></use></svg>`;
}
