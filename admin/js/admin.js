/*
 * Mas0n1x Portfolio
 * Copyright (c) 2024-2026 DEV Mas0n1x.
 * Alle Rechte vorbehalten.
 */
// ==================== STATE ====================
let isAuthenticated = false;

// ==================== DOM ELEMENTS ====================
const loginScreen = document.getElementById('login-screen');
const adminDashboard = document.getElementById('admin-dashboard');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const logoutBtn = document.getElementById('logout-btn');
const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const modalClose = document.getElementById('modal-close');
const toastContainer = document.getElementById('toast-container');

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

  if (response.status === 401) {
    isAuthenticated = false;
    showLogin();
    throw new Error('Unauthorized');
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'An error occurred');
  }

  return data;
}

// ==================== AUTH ====================
async function checkAuth() {
  try {
    const data = await api('/auth/check');
    isAuthenticated = data.authenticated;
    if (isAuthenticated) {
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
  adminDashboard.classList.add('hidden');
}

function showDashboard() {
  loginScreen.classList.add('hidden');
  adminDashboard.classList.remove('hidden');
  loadDashboard();
  loadGithubProjects();
  loadServices();
  loadRequests();
  loadMaintenanceStatus();
}

let loginPending2fa = false;
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.textContent = '';

  // Schritt 2: 2FA-Code prüfen (direkter fetch, damit api()-401-Handling den Screen nicht resettet)
  if (loginPending2fa) {
    const code = document.getElementById('login-2fa-code').value;
    try {
      const r = await fetch('/api/login/2fa', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
      if (!r.ok) throw new Error('bad');
      const res2 = await r.json().catch(() => ({}));
      isAuthenticated = true; loginPending2fa = false;
      showDashboard();
      if (res2 && res2.mustChangePassword) {
        showToast('Sicherheit: Bitte ändere das Standard-Passwort "admin" umgehend in den Einstellungen!', 'warning');
      } else {
        showToast('Erfolgreich angemeldet!', 'success');
      }
    } catch (err) { loginError.textContent = 'Code ungültig!'; }
    return;
  }

  // Schritt 1: Passwort
  const password = document.getElementById('password').value;
  try {
    const res = await api('/login', { method: 'POST', body: { password } });
    if (res && res.twofa) {
      loginPending2fa = true;
      document.getElementById('login-pw-group').style.display = 'none';
      document.getElementById('login-2fa-group').style.display = 'block';
      document.getElementById('login-btn-text').textContent = 'Bestätigen';
      document.getElementById('login-2fa-code').focus();
      return;
    }
    isAuthenticated = true;
    showDashboard();
    if (res && res.mustChangePassword) {
      showToast('Sicherheit: Bitte ändere das Standard-Passwort "admin" umgehend in den Einstellungen!', 'warning');
    } else {
      showToast('Erfolgreich angemeldet!', 'success');
    }
  } catch (e) {
    loginError.textContent = 'Falsches Passwort!';
  }
});

logoutBtn.addEventListener('click', async () => {
  await api('/logout', { method: 'POST' });
  isAuthenticated = false;
  showLogin();
  showToast('Abgemeldet', 'success');
});

// ==================== NAVIGATION ====================
document.querySelectorAll('.nav-item[data-section]').forEach(item => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    const section = item.dataset.section;

    // Update active nav
    document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
    item.classList.add('active');

    // Show section
    document.querySelectorAll('.content-section').forEach(sec => sec.classList.remove('active'));
    document.getElementById(`section-${section}`).classList.add('active');

    // Load section-specific data
    if (section === 'analytics') {
      loadAnalytics();
    } else if (section === 'appointments') {
      loadAdminAppointments();
    } else if (section === 'projects') {
      loadGithubProjects();
    }
  });
});

// ==================== MODAL ====================
function openModal(title, content) {
  modalTitle.textContent = title;
  modalBody.innerHTML = content;
  modal.classList.add('active');
}

function closeModal() {
  modal.classList.remove('active');
  modalBody.innerHTML = '';
}

modalClose.addEventListener('click', closeModal);
modal.addEventListener('click', (e) => {
  if (e.target === modal) closeModal();
});

// ==================== TOAST ====================
function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <svg class="ic"><use href="#fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'exclamation-triangle'}"></use></svg>
    <span>${escapeHtml(message)}</span>
  `;
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'slideIn 0.3s ease reverse';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ==================== PROJECTS ====================
async function loadProjects() {
  const container = document.getElementById('projects-list');

  try {
    const projects = await api('/projects');

    if (projects.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <svg class="ic"><use href="#fa-folder-open"></use></svg>
          <h3>Keine Projekte vorhanden</h3>
          <p>Füge dein erstes Projekt hinzu oder importiere bestehende Daten.</p>
          <button onclick="openProjectModal()" class="btn-primary">
            <svg class="ic"><use href="#fa-plus"></use></svg> Erstes Projekt hinzufügen
          </button>
        </div>
      `;
      return;
    }

    container.innerHTML = projects.map(project => `
      <div class="item-card" draggable="true" data-id="${project.id}">
        <span class="drag-handle" title="Zum Sortieren ziehen"><svg class="ic"><use href="#fa-grip-vertical"></use></svg></span>
        <div class="item-card-image">
          ${project.logo
            ? `<img src="${project.logo}" alt="${project.title}" onerror="this.outerHTML='<div class=\\'placeholder\\'><svg class=\\'ic\\'><use href=\\'#fa-image\\'></use></svg></div>'">`
            : (project.images && project.images.length > 0
              ? `<img src="${project.images[0].path}" alt="${project.title}" onerror="this.outerHTML='<div class=\\'placeholder\\'><svg class=\\'ic\\'><use href=\\'#fa-image\\'></use></svg></div>'">`
              : (project.image
                ? `<img src="${project.image}" alt="${project.title}" onerror="this.outerHTML='<div class=\\'placeholder\\'><svg class=\\'ic\\'><use href=\\'#fa-image\\'></use></svg></div>'">`
                : `<div class="placeholder"><svg class="ic"><use href="#fa-image"></use></svg></div>`
              ))
          }
          ${project.images && project.images.length > 1
            ? `<span class="image-count-badge"><svg class="ic"><use href="#fa-images"></use></svg> ${project.images.length}</span>`
            : ''
          }
          <span class="status-badge status-${project.status || 'completed'}">${getStatusLabel(project.status)}</span>
        </div>
        <div class="item-card-content">
          <h3>${escapeHtml(project.title)}</h3>
          <p>${escapeHtml(project.description || '')}</p>
          <div class="item-card-tags">
            ${(project.tags || []).map(tag => `<span class="tag">${escapeHtml(tag)}</span>`).join('')}
          </div>
          ${project.progress !== undefined && project.progress !== null ? `
          <div class="project-progress-bar">
            <div class="project-progress-fill" style="width: ${project.progress}%"></div>
          </div>
          <div class="project-progress-text">
            <span>Fortschritt</span>
            <span>${project.progress}%</span>
          </div>
          ` : ''}
          <div class="item-card-actions">
            <button class="btn-icon" onclick="openProjectModal(${project.id})" title="Bearbeiten">
              <svg class="ic"><use href="#fa-edit"></use></svg>
            </button>
            <button class="btn-icon danger" onclick="deleteProject(${project.id})" title="Löschen">
              <svg class="ic"><use href="#fa-trash"></use></svg>
            </button>
          </div>
        </div>
      </div>
    `).join('');
    enableDragSort('projects-list', '/projects/reorder');
  } catch (e) {
    container.innerHTML = `<p class="error-message">Fehler beim Laden der Projekte</p>`;
  }
}

// Generische Drag-&-Drop-Sortierung; speichert die neue Reihenfolge ans Backend
function enableDragSort(containerId, endpoint) {
  const container = document.getElementById(containerId);
  if (!container) return;
  let dragEl = null;
  container.querySelectorAll('[draggable="true"]').forEach(card => {
    card.addEventListener('dragstart', (e) => {
      dragEl = card;
      setTimeout(() => card.classList.add('dragging'), 0);
      e.dataTransfer.effectAllowed = 'move';
    });
    card.addEventListener('dragend', async () => {
      card.classList.remove('dragging');
      const order = [...container.querySelectorAll('[draggable="true"]')].map(c => c.dataset.id);
      dragEl = null;
      try {
        await api(endpoint, { method: 'PUT', body: { order } });
        showToast('Reihenfolge gespeichert', 'success');
      } catch (err) {
        showToast('Fehler beim Speichern der Reihenfolge', 'error');
      }
    });
    card.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (!dragEl || dragEl === card) return;
      const rect = card.getBoundingClientRect();
      const after = (e.clientY - rect.top) / rect.height > 0.5;
      if (after) card.after(dragEl);
      else card.before(dragEl);
    });
  });
}

// Datei-Drop-Upload: Dateien in die Wrapper-Zone ziehen -> werden dem File-Input zugewiesen
function enableDropUpload(wrapper, input) {
  if (!wrapper || !input) return;
  ['dragenter', 'dragover'].forEach(ev => wrapper.addEventListener(ev, (e) => {
    e.preventDefault(); e.stopPropagation();
    wrapper.classList.add('drag-active');
  }));
  ['dragleave', 'dragend'].forEach(ev => wrapper.addEventListener(ev, (e) => {
    e.preventDefault(); e.stopPropagation();
    if (ev === 'dragleave' && wrapper.contains(e.relatedTarget)) return;
    wrapper.classList.remove('drag-active');
  }));
  wrapper.addEventListener('drop', (e) => {
    e.preventDefault(); e.stopPropagation();
    wrapper.classList.remove('drag-active');
    const dropped = [...(e.dataTransfer?.files || [])].filter(f => f.type.startsWith('image/'));
    if (dropped.length === 0) return;
    const dt = new DataTransfer();
    if (input.multiple) [...input.files].forEach(f => dt.items.add(f));
    dropped.forEach(f => { if (!input.multiple && dt.items.length) dt.items.clear(); dt.items.add(f); });
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
  });
}

async function openProjectModal(id = null) {
  let project = { title: '', description: '', tags: [], images: [], logo: null, link: '', status: 'completed', sort_order: 0, progress: 0 };

  if (id) {
    project = await api(`/projects/${id}`);
  }

  const tagsString = Array.isArray(project.tags) ? project.tags.join(', ') : '';
  const existingImages = project.images || [];

  const statusOptions = [
    { value: 'in_progress', label: 'In Arbeit' },
    { value: 'completed', label: 'Abgeschlossen' },
    { value: 'paused', label: 'Pausiert' },
    { value: 'planned', label: 'Geplant' }
  ];

  openModal(id ? 'Projekt bearbeiten' : 'Neues Projekt', `
    <form id="project-form" enctype="multipart/form-data">
      <div class="form-group">
        <label for="project-title">Titel *</label>
        <input type="text" id="project-title" value="${escapeHtml(project.title)}" required>
      </div>
      <div class="form-group">
        <label for="project-description">Beschreibung</label>
        <textarea id="project-description">${escapeHtml(project.description || '')}</textarea>
      </div>
      <div class="form-group">
        <label for="project-status">Status</label>
        <select id="project-status">
          ${statusOptions.map(opt => `
            <option value="${opt.value}" ${(project.status || 'completed') === opt.value ? 'selected' : ''}>
              ${opt.label}
            </option>
          `).join('')}
        </select>
      </div>
      <div class="form-group">
        <label for="project-tags">Tags (kommagetrennt)</label>
        <input type="text" id="project-tags" value="${escapeHtml(tagsString)}" placeholder="z.B. JavaScript, React, Node.js">
      </div>
      <div class="form-group">
        <label for="project-link">Link (optional)</label>
        <input type="url" id="project-link" value="${escapeHtml(project.link || '')}" placeholder="https://...">
      </div>
      <div class="form-group">
        <label for="project-order">Sortierung</label>
        <input type="number" id="project-order" value="${project.sort_order || 0}" min="0">
      </div>
      <div class="form-group">
        <label for="project-progress">Fortschritt: <span id="progress-display">${project.progress || 0}%</span></label>
        <input type="range" id="project-progress" value="${project.progress || 0}" min="0" max="100" step="5" class="progress-slider">
        <div class="progress-labels">
          <span>0%</span>
          <span>25%</span>
          <span>50%</span>
          <span>75%</span>
          <span>100%</span>
        </div>
      </div>
      <div class="form-group">
        <label>Logo (optional)</label>
        <div class="file-input-wrapper">
          <input type="file" id="project-logo" accept=".jpg,.jpeg,.png,.gif,.webp,.svg">
          <div class="file-input-label">
            <svg class="ic"><use href="#fa-shield-alt"></use></svg>
            <span>Logo ausw\u00e4hlen</span>
          </div>
        </div>
        <div class="logo-preview-small" id="logo-preview" ${!project.logo ? 'style="display:none"' : ''}>
          ${project.logo ? `
            <img src="${project.logo}" alt="Logo Preview" style="width:80px;height:80px;object-fit:contain;" onerror="this.style.display='none'">
            <button type="button" class="remove-image" data-remove-logo="true">
              <svg class="ic"><use href="#fa-times"></use></svg>
            </button>
          ` : ''}
        </div>
      </div>
      <div class="form-group">
        <label>Bilder (Screenshots)</label>
        <div class="file-input-wrapper">
          <input type="file" id="project-images" accept=".jpg,.jpeg,.png,.gif,.webp" multiple>
          <div class="file-input-label">
            <svg class="ic"><use href="#fa-cloud-upload-alt"></use></svg>
            <span>Bilder ausw\u00e4hlen (mehrere m\u00f6glich)</span>
          </div>
        </div>
        <div class="images-preview-grid" id="images-preview">
          ${existingImages.map((img, i) => `
            <div class="image-preview-item" data-path="${img.path}" draggable="true">
              <img src="${img.path}" alt="Bild ${i + 1}" style="width:120px;height:90px;max-width:120px;max-height:90px;object-fit:cover;" onerror="this.style.opacity='0.3'">
              <button type="button" class="remove-image" data-remove-path="${img.path}">
                <svg class="ic"><use href="#fa-times"></use></svg>
              </button>
              <div class="drag-handle"><svg class="ic"><use href="#fa-grip-vertical"></use></svg></div>
            </div>
          `).join('')}
        </div>
      </div>
      <button type="submit" class="btn-primary">
        <svg class="ic"><use href="#fa-save"></use></svg> ${id ? 'Speichern' : 'Erstellen'}
      </button>
    </form>
  `);

  // Progress slider
  const progressSlider = document.getElementById('project-progress');
  const progressDisplay = document.getElementById('progress-display');
  progressSlider.addEventListener('input', (e) => {
    progressDisplay.textContent = e.target.value + '%';
  });

  // Track removals
  let imagesToRemove = [];
  let removeLogo = false;

  // Multi-image preview
  const imagesInput = document.getElementById('project-images');
  const imagesPreview = document.getElementById('images-preview');

  imagesInput.addEventListener('change', (e) => {
    const files = Array.from(e.target.files);
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const div = document.createElement('div');
        div.className = 'image-preview-item new-image';
        div.innerHTML = `
          <img src="${ev.target.result}" alt="Preview">
          <button type="button" class="remove-image" data-new="true">
            <svg class="ic"><use href="#fa-times"></use></svg>
          </button>
          <div class="drag-handle"><svg class="ic"><use href="#fa-grip-vertical"></use></svg></div>
        `;
        div.querySelector('.remove-image').addEventListener('click', () => div.remove());
        imagesPreview.appendChild(div);
      };
      reader.readAsDataURL(file);
    });
  });

  // Logo preview
  const logoInput = document.getElementById('project-logo');
  const logoPreview = document.getElementById('logo-preview');

  logoInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        logoPreview.innerHTML = `
          <img src="${ev.target.result}" alt="Logo Preview" style="width:80px;height:80px;object-fit:contain;">
          <button type="button" class="remove-image" data-remove-logo="true">
            <svg class="ic"><use href="#fa-times"></use></svg>
          </button>
        `;
        logoPreview.style.display = 'block';
        logoPreview.querySelector('.remove-image').addEventListener('click', () => {
          removeLogo = true;
          logoPreview.style.display = 'none';
          logoPreview.innerHTML = '';
          logoInput.value = '';
        });
        removeLogo = false;
      };
      reader.readAsDataURL(file);
    }
  });

  // Drag-&-Drop-Upload aktivieren (Dateien direkt in die Zone ziehen)
  enableDropUpload(imagesInput.closest('.file-input-wrapper'), imagesInput);
  enableDropUpload(logoInput.closest('.file-input-wrapper'), logoInput);

  // Existing image/logo remove buttons
  imagesPreview.addEventListener('click', (e) => {
    const btn = e.target.closest('.remove-image');
    if (!btn) return;
    const item = btn.closest('.image-preview-item');
    if (item && item.dataset.path) {
      imagesToRemove.push(item.dataset.path);
    }
    if (item) item.remove();
  });

  const existingLogoRemoveBtn = logoPreview.querySelector('[data-remove-logo]');
  if (existingLogoRemoveBtn) {
    existingLogoRemoveBtn.addEventListener('click', () => {
      removeLogo = true;
      logoPreview.style.display = 'none';
      logoPreview.innerHTML = '';
    });
  }

  // Drag and drop reordering
  let draggedItem = null;
  imagesPreview.addEventListener('dragstart', (e) => {
    draggedItem = e.target.closest('.image-preview-item');
    if (draggedItem) {
      draggedItem.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    }
  });
  imagesPreview.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (!draggedItem) return;
    const items = [...imagesPreview.querySelectorAll('.image-preview-item:not(.dragging)')];
    const next = items.find(item => {
      const rect = item.getBoundingClientRect();
      return e.clientX < rect.left + rect.width / 2;
    });
    if (next) {
      imagesPreview.insertBefore(draggedItem, next);
    } else {
      imagesPreview.appendChild(draggedItem);
    }
  });
  imagesPreview.addEventListener('dragend', () => {
    if (draggedItem) draggedItem.classList.remove('dragging');
    draggedItem = null;
  });

  // Form submit
  document.getElementById('project-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const formData = new FormData();
    formData.append('title', document.getElementById('project-title').value);
    formData.append('description', document.getElementById('project-description').value);
    formData.append('status', document.getElementById('project-status').value);
    formData.append('tags', document.getElementById('project-tags').value);
    formData.append('link', document.getElementById('project-link').value);
    formData.append('sort_order', document.getElementById('project-order').value);
    formData.append('progress', document.getElementById('project-progress').value);

    // Append multiple image files
    const imageFiles = document.getElementById('project-images').files;
    for (let i = 0; i < imageFiles.length; i++) {
      formData.append('images', imageFiles[i]);
    }

    // Append logo file
    const logoFile = document.getElementById('project-logo').files[0];
    if (logoFile) {
      formData.append('logo', logoFile);
    }

    // Send removal lists
    if (imagesToRemove.length > 0) {
      formData.append('remove_images', JSON.stringify(imagesToRemove));
    }
    if (removeLogo) {
      formData.append('remove_logo', 'true');
    }

    // Send image order (existing image paths in current order)
    const orderedPaths = Array.from(
      imagesPreview.querySelectorAll('.image-preview-item[data-path]')
    ).map(el => el.dataset.path);
    if (orderedPaths.length > 0) {
      formData.append('image_order', JSON.stringify(orderedPaths));
    }

    try {
      if (id) {
        await api(`/projects/${id}`, { method: 'PUT', body: formData });
        showToast('Projekt aktualisiert!', 'success');
      } else {
        await api('/projects', { method: 'POST', body: formData });
        showToast('Projekt erstellt!', 'success');
      }
      closeModal();
      loadProjects();
    } catch (e) {
      showToast(e.message, 'error');
    }
  });
}

async function deleteProject(id) {
  if (!confirm('Möchtest du dieses Projekt wirklich löschen?')) return;

  try {
    await api(`/projects/${id}`, { method: 'DELETE' });
    showToast('Projekt gelöscht!', 'success');
    loadProjects();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

// ==================== GITHUB PROJECTS ====================
let GH_REPOS = [];
let GH_DIRTY_IMAGES = null;
function escAttr(s){ return String(s||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;'); }

document.getElementById('add-project-btn').addEventListener('click', () => loadGithubProjects(true));
['gh-search','gh-only-selected'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', renderGhRepos);
  if (el && el.type === 'checkbox') el.addEventListener('change', renderGhRepos);
});

async function loadGithubProjects(showSync) {
  const list = document.getElementById('gh-list');
  if (!list) return;
  list.innerHTML = '<div class="empty-state" style="grid-column:1/-1"><svg class="ic spin"><use href="#fa-spinner"></use></svg><p>Lade GitHub-Repos …</p></div>';
  try {
    const data = await api('/admin/github/repos');
    GH_REPOS = data.repos || [];
    renderGhRepos();
    if (showSync) showToast(`${GH_REPOS.length} Repos synchronisiert`, 'success');
  } catch (e) {
    const tokenIssue = /token/i.test(e.message || '');
    const hint = tokenIssue
      ? 'GITHUB_TOKEN fehlt in der .env des Backends. Lege einen Personal Access Token an (Scope: repo + read:org) und trage GITHUB_TOKEN=… in /srv/mas0n1x-portfolio/.env ein, dann Backend neu starten.'
      : ('GitHub nicht erreichbar: ' + (e.message || 'Fehler'));
    list.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><svg class="ic"><use href="#fa-github"></use></svg><h3>Keine Repos geladen</h3><p style="max-width:520px;margin:8px auto 0">${escapeHtml(hint)}</p></div>`;
  }
}

function ghRepo(id){ return GH_REPOS.find(r => r.repo_id === id); }

function ghFiltered() {
  const q = (document.getElementById('gh-search')?.value || '').toLowerCase();
  const onlySel = document.getElementById('gh-only-selected')?.checked;
  return GH_REPOS.filter(r => {
    if (onlySel && !r.selected) return false;
    if (!q) return true;
    return (r.name + ' ' + (r.gh_description||'') + ' ' + (r.gh_language||'')).toLowerCase().includes(q);
  });
}

function renderGhRepos() {
  const list = document.getElementById('gh-list');
  if (!list) return;
  const repos = ghFiltered().slice().sort((a,b) =>
    (b.selected - a.selected) || (a.sort_order - b.sort_order) || (new Date(b.gh_pushed_at) - new Date(a.gh_pushed_at)));
  const selCount = GH_REPOS.filter(r => r.selected).length;
  const countEl = document.getElementById('gh-count');
  if (countEl) countEl.textContent = `${selCount} aktiv · ${GH_REPOS.length} gesamt`;
  if (!repos.length) { list.innerHTML = '<div class="empty-state" style="grid-column:1/-1"><p>Keine Repos gefunden.</p></div>'; return; }
  const activeIds = GH_REPOS.filter(r=>r.selected).slice().sort((a,b)=>a.sort_order-b.sort_order).map(r=>r.repo_id);
  list.innerHTML = repos.map(r => {
    const isActive = r.selected;
    const idx = activeIds.indexOf(r.repo_id);
    const desc = escapeHtml(r.custom_desc || r.gh_description || 'Keine Beschreibung.');
    return `<div class="gh-card ${isActive?'active':''}" data-id="${r.repo_id}">
      <div class="gh-card-top">
        <div class="gh-name">${escapeHtml(r.custom_title || r.name)}
          <span class="gh-badge ${r.gh_private?'priv':'pub'}">${r.gh_private?'privat':'public'}</span>
          ${r.gh_language?`<span class="gh-badge lang">${escapeHtml(r.gh_language)}</span>`:''}
        </div>
        ${isActive?`<div class="gh-ord"><button onclick="ghMove(${r.repo_id},-1)" title="Hoch">↑</button><button onclick="ghMove(${r.repo_id},1)" title="Runter">↓</button></div>`:''}
      </div>
      <div class="gh-desc">${desc}</div>
      <div class="gh-meta"><span>★ ${r.gh_stars}</span><span>${(r.images||[]).length} Bild(er)</span>${r.group_name?`<span>Teil von ${escapeHtml(r.group_name)}</span>`:''}<span>${escapeHtml(r.owner||'')}</span></div>
      <div class="gh-card-actions">
        <label class="gh-toggle"><input type="checkbox" ${isActive?'checked':''} onchange="ghToggle(${r.repo_id},this.checked)"><span class="gh-switch"></span>${isActive?(idx>=0?`Aktiv #${idx+1}`:'Aktiv'):'Anzeigen'}</label>
        <button class="gh-edit" onclick="openGhModal(${r.repo_id})"><svg class="ic"><use href="#fa-pen"></use></svg> Bearbeiten</button>
      </div>
    </div>`;
  }).join('');
}

async function ghToggle(id, on) {
  const r = ghRepo(id); if (!r) return;
  r.selected = on;
  if (on && !r.sort_order) r.sort_order = GH_REPOS.filter(x=>x.selected).length;
  try { await saveGhRepo(r, null); renderGhRepos(); }
  catch(e){ r.selected = !on; showToast(e.message,'error'); renderGhRepos(); }
}

async function ghMove(id, dir) {
  const active = GH_REPOS.filter(r=>r.selected).slice().sort((a,b)=>a.sort_order-b.sort_order);
  const i = active.findIndex(r=>r.repo_id===id), j = i + dir;
  if (i<0 || j<0 || j>=active.length) return;
  [active[i], active[j]] = [active[j], active[i]];
  active.forEach((r,k)=>r.sort_order=k);
  try { await api('/admin/github/reorder', { method:'PUT', body:{ order: active.map(r=>r.repo_id) } }); renderGhRepos(); }
  catch(e){ showToast(e.message,'error'); }
}

async function saveGhRepo(r, newFiles) {
  const fd = new FormData();
  fd.append('selected', r.selected ? '1' : '0');
  fd.append('custom_title', r.custom_title || '');
  fd.append('custom_desc', r.custom_desc || '');
  fd.append('detail_desc', r.detail_desc || '');
  fd.append('custom_tags', (r.custom_tags||[]).join(', '));
  fd.append('custom_link', r.custom_link || '');
  fd.append('group_name', r.group_name || '');
  fd.append('group_desc', r.group_desc || '');
  fd.append('status', r.status || 'completed');
  fd.append('sort_order', r.sort_order || 0);
  fd.append('existing_images', JSON.stringify(r.images || []));
  if (newFiles) for (const f of newFiles) fd.append('images', f);
  const res = await api(`/admin/github/projects/${r.repo_id}`, { method:'PUT', body: fd });
  r.images = res.images || r.images;
  return res;
}

function openGhModal(id) {
  const r = ghRepo(id); if (!r) return;
  GH_DIRTY_IMAGES = (r.images||[]).slice();
  const newFiles = [];
  const content = `
    <div class="gh-form">
      <label>Titel <span class="hint">(überschreibt Repo-Name)</span>
        <input type="text" id="ghf-title" value="${escAttr(r.custom_title||'')}" placeholder="${escAttr(r.name)}">
      </label>
      <label>Kurzbeschreibung <span class="hint">(auf der Karte)</span>
        <input type="text" id="ghf-desc" value="${escAttr(r.custom_desc||'')}" placeholder="${escAttr(r.gh_description||'')}">
      </label>
      <label>Ausführliche Beschreibung <span class="hint">(erscheint beim Klick im Detail)</span>
        <textarea id="ghf-detail" placeholder="Was ist das Projekt? Welches Problem löst es? Was steckt technisch dahinter?">${escapeHtml(r.detail_desc||'')}</textarea>
      </label>
      <label>Tags <span class="hint">(Komma-getrennt, leer = Sprache + GitHub-Topics)</span>
        <input type="text" id="ghf-tags" value="${escAttr((r.custom_tags||[]).join(', '))}" placeholder="${escAttr(r.gh_language||'')}">
      </label>
      <label>Link <span class="hint">(überschreibt GitHub-URL)</span>
        <input type="text" id="ghf-link" value="${escAttr(r.custom_link||'')}" placeholder="${escAttr(r.gh_homepage||r.gh_url)}">
      </label>
      <label>Teil von <span class="hint">(erscheint als Modul innerhalb dieses Projekts statt einzeln)</span>
        <select id="ghf-group">
          <option value="">– eigenständig –</option>
          ${[...new Set(GH_REPOS.filter(x=>x.selected && !x.group_name && x.repo_id!==r.repo_id).map(x=>x.custom_title||x.name).concat(r.group_name?[r.group_name]:[]))].map(t=>`<option value="${escAttr(t)}" ${r.group_name===t?'selected':''}>${escapeHtml(t)}</option>`).join('')}
        </select>
      </label>
      <label>Ökosystem-Beschreibung <span class="hint">(nur für Hauptprojekte mit Modulen, ersetzt dort die Kurzbeschreibung)</span>
        <textarea id="ghf-groupdesc">${escapeHtml(r.group_desc||'')}</textarea>
      </label>
      <label>Status
        <select id="ghf-status">
          ${['completed','in_progress','planned'].map(s=>`<option value="${s}" ${(r.status||'completed')===s?'selected':''}>${({completed:'Aktiv',in_progress:'In Arbeit',planned:'Geplant'})[s]}</option>`).join('')}
        </select>
      </label>
      <label>Bilder <span class="hint">(mehrere möglich, erstes ist das Titelbild)</span>
        <div class="gh-imgs" id="ghf-imgs"></div>
        <div class="gh-drop" id="ghf-drop"><svg class="ic"><use href="#fa-cloud-upload-alt"></use></svg> Bilder hierher ziehen oder klicken</div>
        <input type="file" id="ghf-file" accept="image/*" multiple style="display:none">
      </label>
      <div class="gh-form-actions">
        <button class="btn-secondary" onclick="closeModal()">Abbrechen</button>
        <button class="btn-primary" id="ghf-save"><svg class="ic"><use href="#fa-check"></use></svg> Speichern &amp; anzeigen</button>
      </div>
    </div>`;
  openModal(`Projekt: ${r.name}`, content);
  function renderImgs() {
    const c = document.getElementById('ghf-imgs');
    c.innerHTML = GH_DIRTY_IMAGES.map((im,i)=>`<div class="gh-thumb"><img src="${im.path}"><button onclick="ghDelImg(${i})">✕</button></div>`).join('')
      + newFiles.map((f,i)=>`<div class="gh-thumb"><img src="${URL.createObjectURL(f)}"><button onclick="ghDelNew(${i})">✕</button></div>`).join('');
  }
  window.ghDelImg = (i)=>{ GH_DIRTY_IMAGES.splice(i,1); renderImgs(); };
  window.ghDelNew = (i)=>{ newFiles.splice(i,1); renderImgs(); };
  renderImgs();
  const fileInput = document.getElementById('ghf-file');
  const drop = document.getElementById('ghf-drop');
  drop.onclick = ()=>fileInput.click();
  fileInput.onchange = ()=>{ [...fileInput.files].forEach(f=>newFiles.push(f)); renderImgs(); fileInput.value=''; };
  drop.ondragover = e=>{ e.preventDefault(); drop.style.borderColor='var(--accent)'; };
  drop.ondragleave = ()=>{ drop.style.borderColor=''; };
  drop.ondrop = e=>{ e.preventDefault(); drop.style.borderColor=''; [...e.dataTransfer.files].filter(f=>f.type.startsWith('image/')).forEach(f=>newFiles.push(f)); renderImgs(); };
  document.getElementById('ghf-save').onclick = async ()=>{
    r.custom_title = document.getElementById('ghf-title').value.trim();
    r.custom_desc = document.getElementById('ghf-desc').value.trim();
    r.detail_desc = document.getElementById('ghf-detail').value;
    r.custom_tags = document.getElementById('ghf-tags').value.split(',').map(t=>t.trim()).filter(Boolean);
    r.custom_link = document.getElementById('ghf-link').value.trim();
    r.status = document.getElementById('ghf-status').value;
    r.group_name = document.getElementById('ghf-group').value;
    r.group_desc = document.getElementById('ghf-groupdesc').value.trim();
    r.images = GH_DIRTY_IMAGES.slice();
    r.selected = true;
    if (!r.sort_order) r.sort_order = GH_REPOS.filter(x=>x.selected).length;
    try { await saveGhRepo(r, newFiles); showToast('Projekt gespeichert', 'success'); closeModal(); loadGithubProjects(); }
    catch(e){ showToast(e.message,'error'); }
  };
}

// ==================== SERVICES ====================
async function loadServices() {
  const container = document.getElementById('services-list');

  try {
    const services = await api('/services');

    if (services.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <svg class="ic"><use href="#fa-cogs"></use></svg>
          <h3>Keine Services vorhanden</h3>
          <p>Füge deinen ersten Service hinzu oder importiere bestehende Daten.</p>
          <button onclick="openServiceModal()" class="btn-primary">
            <svg class="ic"><use href="#fa-plus"></use></svg> Ersten Service hinzufügen
          </button>
        </div>
      `;
      return;
    }

    container.innerHTML = services.map(service => `
      <div class="service-card" draggable="true" data-id="${service.id}">
        <span class="drag-handle" title="Zum Sortieren ziehen"><svg class="ic"><use href="#fa-grip-vertical"></use></svg></span>
        <div class="service-card-icon">
          ${iconSvg(service.icon)}
        </div>
        <h3>${escapeHtml(service.title)}</h3>
        <p>${escapeHtml(service.description || '')}</p>
        <div class="service-card-actions">
          <button class="btn-icon" onclick="openServiceModal(${service.id})" title="Bearbeiten">
            <svg class="ic"><use href="#fa-edit"></use></svg>
          </button>
          <button class="btn-icon danger" onclick="deleteService(${service.id})" title="Löschen">
            <svg class="ic"><use href="#fa-trash"></use></svg>
          </button>
        </div>
      </div>
    `).join('');
    enableDragSort('services-list', '/services/reorder');
  } catch (e) {
    container.innerHTML = `<p class="error-message">Fehler beim Laden der Services</p>`;
  }
}

async function openServiceModal(id = null) {
  let service = { icon: 'fas fa-code', title: '', description: '', sort_order: 0 };

  if (id) {
    const services = await api('/services');
    service = services.find(s => s.id === id) || service;
  }

  const iconOptions = [
    { value: 'fas fa-code', label: 'Code' },
    { value: 'fas fa-laptop-code', label: 'Laptop Code' },
    { value: 'fas fa-mobile-alt', label: 'Mobile' },
    { value: 'fas fa-server', label: 'Server' },
    { value: 'fas fa-database', label: 'Database' },
    { value: 'fas fa-cloud', label: 'Cloud' },
    { value: 'fas fa-robot', label: 'Robot/Bot' },
    { value: 'fas fa-paint-brush', label: 'Design' },
    { value: 'fas fa-cogs', label: 'Settings' },
    { value: 'fas fa-shield-alt', label: 'Security' },
    { value: 'fas fa-chart-line', label: 'Analytics' },
    { value: 'fas fa-globe', label: 'Web' },
  ];

  openModal(id ? 'Service bearbeiten' : 'Neuer Service', `
    <form id="service-form">
      <div class="form-group">
        <label for="service-icon">Icon</label>
        <select id="service-icon">
          ${iconOptions.map(opt => `
            <option value="${opt.value}" ${service.icon === opt.value ? 'selected' : ''}>
              ${opt.label}
            </option>
          `).join('')}
        </select>
      </div>
      <div class="form-group">
        <label for="service-title">Titel *</label>
        <input type="text" id="service-title" value="${escapeHtml(service.title)}" required>
      </div>
      <div class="form-group">
        <label for="service-description">Beschreibung</label>
        <textarea id="service-description">${escapeHtml(service.description || '')}</textarea>
      </div>
      <div class="form-group">
        <label for="service-order">Sortierung</label>
        <input type="number" id="service-order" value="${service.sort_order || 0}" min="0">
      </div>
      <button type="submit" class="btn-primary">
        <svg class="ic"><use href="#fa-save"></use></svg> ${id ? 'Speichern' : 'Erstellen'}
      </button>
    </form>
  `);

  document.getElementById('service-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const data = {
      icon: document.getElementById('service-icon').value,
      title: document.getElementById('service-title').value,
      description: document.getElementById('service-description').value,
      sort_order: parseInt(document.getElementById('service-order').value) || 0,
    };

    try {
      if (id) {
        await api(`/services/${id}`, { method: 'PUT', body: data });
        showToast('Service aktualisiert!', 'success');
      } else {
        await api('/services', { method: 'POST', body: data });
        showToast('Service erstellt!', 'success');
      }
      closeModal();
      loadServices();
    } catch (e) {
      showToast(e.message, 'error');
    }
  });
}

async function deleteService(id) {
  if (!confirm('Möchtest du diesen Service wirklich löschen?')) return;

  try {
    await api(`/services/${id}`, { method: 'DELETE' });
    showToast('Service gelöscht!', 'success');
    loadServices();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

document.getElementById('add-service-btn').addEventListener('click', () => openServiceModal());

// ==================== MAINTENANCE MODE ====================
const maintenanceToggle = document.getElementById('maintenance-mode');
const maintenanceMessageContainer = document.getElementById('maintenance-message-container');
const maintenanceMessage = document.getElementById('maintenance-message');
const saveMaintenanceBtn = document.getElementById('save-maintenance-btn');

async function loadMaintenanceStatus() {
  try {
    const data = await api('/maintenance');
    maintenanceToggle.checked = data.enabled;
    maintenanceMessage.value = data.message || '';
    maintenanceMessageContainer.style.display = data.enabled ? 'block' : 'none';
    setMaintenanceBadge(data.enabled);
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    setVal('maintenance-from', data.from);
    setVal('maintenance-until', data.until);
    setVal('maintenance-whitelist', data.whitelist);
    const ipEl = document.getElementById('maintenance-your-ip');
    if (ipEl) ipEl.textContent = data.your_ip || 'unbekannt';
  } catch (e) {
    console.error('Failed to load maintenance status:', e);
  }
}

function setMaintenanceBadge(on){
  const b = document.getElementById('maintenance-badge');
  if (!b) return;
  b.textContent = on ? 'An' : 'Aus';
  b.className = 'set-badge ' + (on ? 'on' : 'off');
}

maintenanceToggle.addEventListener('change', async () => {
  maintenanceMessageContainer.style.display = maintenanceToggle.checked ? 'block' : 'none';
  setMaintenanceBadge(maintenanceToggle.checked);

  try {
    await api('/maintenance', {
      method: 'POST',
      body: {
        enabled: maintenanceToggle.checked,
        message: maintenanceMessage.value
      }
    });
    showToast(maintenanceToggle.checked ? 'Wartungsmodus aktiviert!' : 'Wartungsmodus deaktiviert!', 'success');
  } catch (e) {
    showToast('Fehler beim Speichern', 'error');
    maintenanceToggle.checked = !maintenanceToggle.checked;
  }
});

saveMaintenanceBtn.addEventListener('click', async () => {
  const gv = id => document.getElementById(id)?.value || '';
  try {
    await api('/maintenance', {
      method: 'POST',
      body: {
        enabled: maintenanceToggle.checked,
        message: maintenanceMessage.value,
        from: gv('maintenance-from'),
        until: gv('maintenance-until'),
        whitelist: gv('maintenance-whitelist')
      }
    });
    showToast('Wartungseinstellungen gespeichert!', 'success');
  } catch (e) {
    showToast('Fehler beim Speichern', 'error');
  }
});

document.getElementById('maintenance-add-ip')?.addEventListener('click', () => {
  const ip = document.getElementById('maintenance-your-ip')?.textContent?.trim();
  const wl = document.getElementById('maintenance-whitelist');
  if (!ip || !wl || ip === 'unbekannt' || ip === '…') return;
  const cur = wl.value.split(',').map(s => s.trim()).filter(Boolean);
  if (!cur.includes(ip)) { cur.push(ip); wl.value = cur.join(', '); }
});

// ==================== SETTINGS ====================
document.getElementById('change-password-form').addEventListener('submit', async (e) => {
  e.preventDefault();

  const currentPassword = document.getElementById('current-password').value;
  const newPassword = document.getElementById('new-password').value;
  const confirmPassword = document.getElementById('confirm-password').value;

  if (newPassword !== confirmPassword) {
    showToast('Passwörter stimmen nicht überein!', 'error');
    return;
  }

  if (newPassword.length < 12) {
    showToast('Passwort muss mindestens 12 Zeichen lang sein!', 'error');
    return;
  }

  try {
    await api('/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    });
    showToast('Passwort erfolgreich geändert!', 'success');
    e.target.reset();
  } catch (e) {
    showToast(e.message, 'error');
  }
});

// ==================== IMPORT DATA ====================
document.getElementById('import-data-btn').addEventListener('click', async () => {
  if (!confirm('Möchtest du die bestehenden Projekte und Services aus der index.html importieren?')) return;

  // Hardcoded data from the existing portfolio
  const existingProjects = [
    {
      title: 'FiveM Generatoren',
      description: 'Verschiedene Generatoren für FiveM Server, darunter Fahrzeug-Spawner, Item-Generatoren und mehr.',
      image: '/generatoren.png',
      tags: ['FiveM', 'JavaScript', 'HTML/CSS']
    },
    {
      title: 'Straftatenrechner',
      description: 'Ein umfangreicher Straftatenrechner für Roleplay-Server mit automatischer Berechnung von Strafen.',
      image: '/Straftatenrechner.png',
      tags: ['FiveM', 'JavaScript']
    },
    {
      title: 'LSPD Personalsystem',
      description: 'Komplettes Personalmanagementsystem für Roleplay-Fraktionen mit Discord-Integration.',
      image: '/personalsystem.png',
      tags: ['Node.js', 'Discord.js', 'SQLite']
    },
    {
      title: 'Custom Websites',
      description: 'Individuelle Webseiten für verschiedene Kunden mit modernem Design und responsivem Layout.',
      image: '/custom website.png',
      tags: ['HTML/CSS', 'JavaScript', 'Responsive']
    },
    {
      title: 'Dashboards',
      description: 'Interaktive Dashboards mit Echtzeit-Daten, Statistiken und benutzerfreundlicher Oberfläche.',
      image: '/dashboard.png',
      tags: ['Express.js', 'REST API', 'Charts']
    },
    {
      title: 'Custom Anwendungen',
      description: 'Maßgeschneiderte Desktop-Anwendungen für spezifische Anforderungen und Workflows.',
      image: '/custom anwendungen.png',
      tags: ['Node.js', 'JavaScript', 'Desktop']
    }
  ];

  const existingServices = [
    {
      icon: 'fas fa-code',
      title: 'Web Development',
      description: 'Moderne und responsive Webseiten mit den neuesten Technologien.'
    },
    {
      icon: 'fas fa-mobile-alt',
      title: 'App Development',
      description: 'Native und Cross-Platform Apps für iOS und Android.'
    },
    {
      icon: 'fas fa-robot',
      title: 'Discord Bots',
      description: 'Individuelle Discord Bots mit erweiterten Funktionen.'
    },
    {
      icon: 'fas fa-server',
      title: 'Backend Development',
      description: 'Skalierbare Backend-Lösungen mit Node.js und Datenbanken.'
    },
    {
      icon: 'fas fa-paint-brush',
      title: 'Frontend Design',
      description: 'Modernes UI/UX Design mit Fokus auf Benutzerfreundlichkeit.'
    }
  ];

  try {
    const result = await api('/import-existing', {
      method: 'POST',
      body: { projects: existingProjects, services: existingServices },
    });

    const imported = result.imported || {};
    const skipped = result.skipped || {};

    if (imported.projects === 0 && imported.services === 0) {
      showToast('Alle Daten bereits vorhanden - nichts importiert.', 'info');
    } else {
      let message = 'Import abgeschlossen: ';
      if (imported.projects > 0) message += `${imported.projects} Projekte`;
      if (imported.services > 0) message += `${imported.projects > 0 ? ', ' : ''}${imported.services} Services`;
      if (skipped.projects > 0 || skipped.services > 0) {
        message += ` (${skipped.projects + skipped.services} Duplikate übersprungen)`;
      }
      showToast(message, 'success');
    }

    loadProjects();
    loadServices();
  } catch (e) {
    showToast(e.message, 'error');
  }
});

// ==================== PROJECT REQUESTS ====================
let currentRequestId = null;
let currentRequestData = null;

async function loadRequests() {
  const container = document.getElementById('requests-list');
  const badge = document.getElementById('request-badge');

  try {
    const requests = await api('/admin/requests');

    // Update badge
    const newCount = requests.filter(r => r.status === 'new' || r.unread).length;
    if (newCount > 0) {
      badge.textContent = newCount;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }

    renderRequestsBoard(requests);

    if (requests.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <svg class="ic"><use href="#fa-inbox"></use></svg>
          <h3>Keine Anfragen vorhanden</h3>
          <p>Sobald Kunden Projekte anfragen, erscheinen sie hier.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = requests.map(request => `
      <div class="request-card ${request.status === 'new' ? 'new' : ''}" onclick="openRequestDetail(${request.id})">
        <div class="request-type-icon">
          ${getProjectTypeIcon(request.project_type)}
        </div>
        <div class="request-info">
          <h3>${getProjectTypeLabel(request.project_type)}</h3>
          <p>${escapeHtml(request.customer_name || request.email)}${request.unread ? ` <span class="unread-pill">${request.unread} neu</span>` : ''}</p>
          <div class="request-meta">
            <span><svg class="ic"><use href="#fa-euro-sign"></use></svg> ${getBudgetLabel(request.budget)}</span>
            <span><svg class="ic"><use href="#fa-clock"></use></svg> ${getTimelineLabel(request.timeline)}</span>
            <span><svg class="ic"><use href="#fa-calendar"></use></svg> ${formatDate(request.created_at)}</span>
          </div>
        </div>
        <span class="request-status ${request.status}">${getRequestStatusLabel(request.status)}</span>
      </div>
    `).join('');
  } catch (e) {
    container.innerHTML = `<p class="error-message">Fehler beim Laden der Anfragen</p>`;
  }
}

async function openRequestDetail(id) {
  currentRequestId = id;

  try {
    const request = await api(`/admin/requests/${id}`);
    currentRequestData = request; // Store for quick replies

    // Show detail section
    document.querySelectorAll('.content-section').forEach(sec => sec.classList.remove('active'));
    document.getElementById('section-request-detail').classList.add('active');
    document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));

    // Fill info panel
    document.getElementById('request-info').innerHTML = `
      <div class="info-item">
        <div class="info-label">Projektart</div>
        <div class="info-value">${getProjectTypeIcon(request.project_type)} ${getProjectTypeLabel(request.project_type)}</div>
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
        <div class="info-label">E-Mail</div>
        <div class="info-value"><a href="mailto:${escapeHtml(request.email)}" style="color: var(--accent)">${escapeHtml(request.email)}</a></div>
      </div>
      ${request.phone ? `
        <div class="info-item">
          <div class="info-label">Telefon</div>
          <div class="info-value"><a href="tel:${escapeHtml(request.phone)}" style="color: var(--accent-secondary)">${escapeHtml(request.phone)}</a></div>
        </div>
      ` : ''}
      <div class="info-item">
        <div class="info-label">Eingereicht am</div>
        <div class="info-value">${formatDateTime(request.created_at)}</div>
      </div>
      <div class="info-item">
        <div class="info-label">Beschreibung</div>
        <div class="info-value description">${escapeHtml(request.description) || 'Keine Beschreibung'}</div>
      </div>
    `;

    // Set status, deadline and progress
    document.getElementById('request-status').value = request.status;
    document.getElementById('request-deadline').value = request.deadline || '';

    // Set progress
    const progressSlider = document.getElementById('request-progress');
    const progressValue = document.getElementById('request-progress-value');
    if (progressSlider && progressValue) {
      const progress = request.progress || 0;
      progressSlider.value = progress;
      progressValue.textContent = progress;
      updateMilestoneHighlights(progress);
    }

    // Set admin notes
    const notesField = document.getElementById('request-admin-notes');
    if (notesField) {
      notesField.value = request.admin_notes || '';
    }

    // Load messages and quick replies
    loadMessages(id);
    loadQuickReplies();
  } catch (e) {
    showToast('Fehler beim Laden der Anfrage', 'error');
  }
}

async function loadMessages(requestId) {
  const container = document.getElementById('chat-messages');

  try {
    const messages = await api(`/requests/${requestId}/messages`);

    if (messages.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; color: var(--text-muted); padding: 40px;">
          <svg class="ic" style="font-size: 2rem; margin-bottom: 10px; display: block;"><use href="#fa-comments"></use></svg>
          Noch keine Nachrichten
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
    container.innerHTML = `<p class="error-message">Fehler beim Laden der Nachrichten</p>`;
  }
}

// Load Quick Replies for request detail
async function loadQuickReplies() {
  const container = document.getElementById('quick-replies-list');
  if (!container) return;

  try {
    const templates = await api('/admin/templates');

    if (templates.length === 0) {
      container.innerHTML = `
        <div class="quick-replies-empty">
          <svg class="ic"><use href="#fa-bolt"></use></svg>
          <p>Keine Vorlagen vorhanden</p>
          <small>Erstelle Vorlagen im Bereich "Vorlagen"</small>
        </div>
      `;
      return;
    }

    container.innerHTML = templates.map(t => `
      <div class="quick-reply-item" onclick="insertQuickReply(${t.id})" data-content="${escapeHtml(t.content).replace(/"/g, '&quot;')}">
        <div class="quick-reply-name">
          <svg class="ic"><use href="#fa-file-alt"></use></svg>
          ${escapeHtml(t.name)}
          <span class="quick-reply-category">${getCategoryLabel(t.category)}</span>
        </div>
        <div class="quick-reply-preview">${escapeHtml(t.content).substring(0, 60)}${t.content.length > 60 ? '...' : ''}</div>
      </div>
    `).join('');
  } catch (e) {
    container.innerHTML = `<p class="error-message">Fehler beim Laden</p>`;
  }
}

function getCategoryLabel(category) {
  const labels = {
    'general': 'Allgemein',
    'greeting': 'Begrüßung',
    'anfrage': 'Anfrage',
    'angebot': 'Angebot',
    'projekt': 'Projekt',
    'status': 'Status',
    'followup': 'Nachfassen',
    'abschluss': 'Abschluss',
    'closing': 'Abschluss',
    'support': 'Support',
    'payment': 'Zahlung',
    'wartung': 'Wartung'
  };
  return labels[category] || category;
}

function insertQuickReply(templateId) {
  const container = document.getElementById('quick-replies-list');
  const item = container.querySelector(`[onclick="insertQuickReply(${templateId})"]`);
  if (!item) return;

  let content = item.dataset.content
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

  // Replace placeholders with actual data from current request
  if (currentRequestData) {
    // Extract name from email if no customer_name is set
    const customerName = currentRequestData.customer_name ||
                         currentRequestData.name ||
                         (currentRequestData.email ? currentRequestData.email.split('@')[0] : 'Kunde');

    const now = new Date();
    const replacements = {
      '{{KUNDE_NAME}}': customerName,
      '{{KUNDE_EMAIL}}': currentRequestData.email || '',
      '{{KUNDE_TELEFON}}': currentRequestData.phone || '',
      '{{KUNDE_FIRMA}}': currentRequestData.company || '',
      '{{PROJEKT_TYP}}': getProjectTypeLabel(currentRequestData.project_type) || '',
      '{{PROJEKT_BUDGET}}': getBudgetLabel(currentRequestData.budget) || '',
      '{{PROJEKT_ZEITRAHMEN}}': getTimelineLabel(currentRequestData.timeline) || '',
      '{{PROJEKT_BESCHREIBUNG}}': currentRequestData.description || '',
      '{{PROJEKT_STATUS}}': getStatusLabel(currentRequestData.status) || '',
      '{{PROJEKT_FORTSCHRITT}}': (currentRequestData.progress || 0) + '%',
      '{{DEADLINE}}': currentRequestData.deadline ? formatDate(currentRequestData.deadline) : 'Nicht festgelegt',
      '{{DATUM}}': now.toLocaleDateString('de-DE'),
      '{{DATUM_LANG}}': now.toLocaleDateString('de-DE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
      '{{UHRZEIT}}': now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
      '{{DATUM_ZEIT}}': now.toLocaleString('de-DE'),
      '{{ANFRAGE_ID}}': currentRequestData.id || '',
      '{{ERSTELLT_AM}}': currentRequestData.created_at ? formatDate(currentRequestData.created_at) : '',
      '{{ADMIN_NOTIZEN}}': currentRequestData.admin_notes || ''
    };

    for (const [placeholder, value] of Object.entries(replacements)) {
      content = content.replace(new RegExp(placeholder.replace(/[{}]/g, '\\$&'), 'g'), value);
    }
  }

  const chatInput = document.getElementById('chat-input');
  if (chatInput) {
    chatInput.value = content;
    chatInput.focus();
    showToast('Vorlage eingefügt', 'success');
  }
}

function getStatusLabel(status) {
  const labels = {
    'new': 'Neu',
    'in_progress': 'In Bearbeitung',
    'waiting': 'Warte auf Kunde',
    'completed': 'Abgeschlossen',
    'cancelled': 'Abgebrochen'
  };
  return labels[status] || escapeHtml(status);
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('de-DE');
}

// Back button
document.getElementById('back-to-requests').addEventListener('click', () => {
  document.querySelectorAll('.content-section').forEach(sec => sec.classList.remove('active'));
  document.getElementById('section-requests').classList.add('active');
  document.querySelector('[data-section="requests"]').classList.add('active');
  loadRequests();
});

// Save request changes
document.getElementById('save-request-btn').addEventListener('click', async () => {
  if (!currentRequestId) return;

  const status = document.getElementById('request-status').value;
  const deadline = document.getElementById('request-deadline').value;
  const progress = document.getElementById('request-progress').value;
  const admin_notes = document.getElementById('request-admin-notes')?.value || '';

  try {
    await api(`/admin/requests/${currentRequestId}`, {
      method: 'PUT',
      body: { status, deadline: deadline || null, progress: parseInt(progress), admin_notes }
    });
    showToast('Änderungen gespeichert!', 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
});

// Progress slider event listener
document.getElementById('request-progress')?.addEventListener('input', (e) => {
  const value = e.target.value;
  document.getElementById('request-progress-value').textContent = value;
  updateMilestoneHighlights(parseInt(value));
});

// Update milestone highlights based on progress
function updateMilestoneHighlights(progress) {
  document.querySelectorAll('.progress-milestones span').forEach(span => {
    const value = parseInt(span.dataset.value);
    if (progress >= value) {
      span.classList.add('reached');
    } else {
      span.classList.remove('reached');
    }
  });
}

// Send message
document.getElementById('send-message-btn').addEventListener('click', async () => {
  if (!currentRequestId) return;

  const input = document.getElementById('chat-input');
  const fileInput = document.getElementById('chat-file');
  const content = input.value.trim();
  const file = fileInput.files[0];

  if (!content && !file) {
    showToast('Bitte Nachricht eingeben oder Datei auswählen', 'warning');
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
    document.getElementById('selected-file').textContent = '';
    loadMessages(currentRequestId);
    showToast('Nachricht gesendet!', 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
});

// File selection display
document.getElementById('chat-file').addEventListener('change', (e) => {
  const file = e.target.files[0];
  const display = document.getElementById('selected-file');
  display.textContent = file ? `Ausgewählt: ${file.name}` : '';
});

// Helper functions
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

function getRequestStatusLabel(status) {
  const labels = {
    'new': 'Neu',
    'in_progress': 'In Bearbeitung',
    'waiting': 'Warte auf Kunde',
    'completed': 'Abgeschlossen',
    'cancelled': 'Abgebrochen'
  };
  return labels[status] || escapeHtml(status);
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleDateString('de-DE');
}

function formatDateTime(dateStr) {
  if (!dateStr) return '-';
  // SQLite liefert UTC ohne Zeitzone
  const s = String(dateStr);
  return new Date(/^\d{4}-\d\d-\d\d \d\d:\d\d/.test(s) ? `${s.replace(' ', 'T')}Z` : s).toLocaleString('de-DE');
}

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

  modal.querySelector('.image-modal-backdrop').addEventListener('click', () => closeImageModal(modal));
  modal.querySelector('.image-modal-close').addEventListener('click', () => closeImageModal(modal));
  document.addEventListener('keydown', function escHandler(e) {
    if (e.key === 'Escape') {
      closeImageModal(modal);
      document.removeEventListener('keydown', escHandler);
    }
  });

  requestAnimationFrame(() => modal.classList.add('active'));
}

function closeImageModal(modal) {
  modal.classList.remove('active');
  setTimeout(() => {
    modal.remove();
    document.body.style.overflow = '';
  }, 300);
}

// ==================== UTILS ====================
function escapeHtml(text) {
  if (!text) return '';
  // Auch Anführungszeichen ersetzen: die Ausgabe landet ebenso in Attributen.
  return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getStatusLabel(status) {
  const labels = {
    'in_progress': 'In Arbeit',
    'completed': 'Abgeschlossen',
    'paused': 'Pausiert',
    'planned': 'Geplant'
  };
  return labels[status] || 'Abgeschlossen';
}

// ==================== INVOICE GENERATOR ====================
let invoiceInitialized = false;

function initInvoice() {
  const dateInput = document.getElementById('invoice-date');
  const numberInput = document.getElementById('invoice-number');
  const addItemBtn = document.getElementById('add-invoice-item');
  const downloadBtn = document.getElementById('download-invoice-btn');
  const itemsContainer = document.getElementById('invoice-items');

  // Check if elements exist
  if (!dateInput || !numberInput) return;

  // Set default date
  if (!dateInput.value) {
    dateInput.value = new Date().toISOString().split('T')[0];
  }

  // Generate invoice number
  if (!numberInput.value) fillNumber('invoice-number', '/invoices/next-number');

  // Load saved sender data from localStorage
  const savedSender = localStorage.getItem('invoiceSender');
  if (savedSender) {
    try {
      const sender = JSON.parse(savedSender);
      const fromName = document.getElementById('invoice-from-name');
      const fromAddress = document.getElementById('invoice-from-address');
      const fromEmail = document.getElementById('invoice-from-email');
      const fromPhone = document.getElementById('invoice-from-phone');
      const bank = document.getElementById('invoice-bank');

      if (fromName && !fromName.value) fromName.value = sender.name || '';
      if (fromAddress && !fromAddress.value) fromAddress.value = sender.address || '';
      if (fromEmail && !fromEmail.value) fromEmail.value = sender.email || '';
      if (fromPhone && !fromPhone.value) fromPhone.value = sender.phone || '';
      if (bank && !bank.value) bank.value = sender.bank || '';
    } catch (e) {
      console.error('Error loading sender data:', e);
    }
  }

  // Event listeners (only add once)
  if (!invoiceInitialized) {
    if (addItemBtn) {
      addItemBtn.addEventListener('click', addInvoiceItem);
    }
    if (downloadBtn) {
      downloadBtn.addEventListener('click', downloadInvoice);
    }

    // Remove item handler
    if (itemsContainer) {
      itemsContainer.addEventListener('click', (e) => {
        if (e.target.closest('.remove-item')) {
          const items = document.querySelectorAll('#invoice-items .invoice-item');
          if (items.length > 1) {
            e.target.closest('.invoice-item').remove();
            updateInvoicePreview();
          }
        }
      });
    }

    // Update preview on input change
    const formPanel = document.querySelector('#invoice-generator-tab .invoice-form-panel');
    if (formPanel) {
      formPanel.addEventListener('input', updateInvoicePreview);
    }

    invoiceInitialized = true;
  }

  loadInvoiceCustomers();
  updateInvoicePreview();
}

function addInvoiceItem() {
  const container = document.getElementById('invoice-items');
  const newItem = document.createElement('div');
  newItem.className = 'invoice-item';
  newItem.innerHTML = `
    <div class="form-row">
      <div class="form-group" style="flex: 3;">
        <label>Beschreibung</label>
        <input type="text" class="item-desc" placeholder="z.B. Webentwicklung">
      </div>
      <div class="form-group" style="flex: 1;">
        <label>Menge</label>
        <input type="number" class="item-qty" value="1" min="1">
      </div>
      <div class="form-group" style="flex: 1;">
        <label>Preis (€)</label>
        <input type="number" class="item-price" value="0" step="0.01" min="0">
      </div>
      <button type="button" class="btn-icon danger remove-item" style="align-self: flex-end; margin-bottom: 16px;">
        <svg class="ic"><use href="#fa-trash"></use></svg>
      </button>
    </div>
  `;
  container.appendChild(newItem);
  updateInvoicePreview();
}

function getInvoiceData() {
  const items = [];
  const invoiceItemsContainer = document.getElementById('invoice-items');
  if (invoiceItemsContainer) {
    invoiceItemsContainer.querySelectorAll('.invoice-item').forEach(item => {
      const descEl = item.querySelector('.item-desc');
      const qtyEl = item.querySelector('.item-qty');
      const priceEl = item.querySelector('.item-price');
      if (descEl && qtyEl && priceEl) {
        const desc = descEl.value;
        const qty = parseFloat(qtyEl.value) || 0;
        const price = parseFloat(priceEl.value) || 0;
        if (desc || price > 0) {
          items.push({ desc, qty, price, total: qty * price });
        }
      }
    });
  }

  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const isKleinunternehmer = document.getElementById('invoice-kleinunternehmer').checked;
  const taxRate = isKleinunternehmer ? 0 : 0.19;
  const tax = subtotal * taxRate;
  const total = subtotal + tax;

  const paymentDays = parseInt(document.getElementById('invoice-payment-days').value) || 14;
  const invoiceDate = new Date(document.getElementById('invoice-date').value);
  const dueDate = new Date(invoiceDate);
  dueDate.setDate(dueDate.getDate() + paymentDays);

  return {
    number: document.getElementById('invoice-number').value || '-',
    serviceDate: document.getElementById('invoice-service-date').value.trim() || (document.getElementById('invoice-date').value ? new Date(`${document.getElementById('invoice-date').value}T00:00:00`).toLocaleDateString('de-DE') : ''),
    date: document.getElementById('invoice-date').value,
    dueDate: dueDate.toISOString().split('T')[0],
    from: {
      name: document.getElementById('invoice-from-name').value,
      address: document.getElementById('invoice-from-address').value,
      email: document.getElementById('invoice-from-email').value,
      phone: document.getElementById('invoice-from-phone').value
    },
    to: {
      name: document.getElementById('invoice-to-name').value,
      email: document.getElementById('invoice-to-email')?.value || '',
      address: document.getElementById('invoice-to-address').value,
      customerId: document.getElementById('invoice-to-customer')?.value || ''
    },
    items,
    subtotal,
    taxRate,
    tax,
    total,
    isKleinunternehmer,
    bank: document.getElementById('invoice-bank').value,
    notes: document.getElementById('invoice-notes').value,
    paymentLink: document.getElementById('invoice-payment-link')?.value || ''
  };
}

function updateInvoicePreview() {
  const data = getInvoiceData();
  const preview = document.getElementById('invoice-preview');

  // Save sender data
  localStorage.setItem('invoiceSender', JSON.stringify({
    name: data.from.name,
    address: data.from.address,
    email: data.from.email,
    phone: data.from.phone,
    bank: data.bank
  }));

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('de-DE');
  };

  const formatCurrency = (amount) => {
    return amount.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  };

  preview.innerHTML = `
    <div class="invoice-document">
      <div class="invoice-header">
        <div>
          <div class="invoice-title">RECHNUNG</div>
          <div class="invoice-meta">
            <div><strong>Rechnungsnr.:</strong> ${escapeHtml(data.number)}</div>
            <div><strong>Datum:</strong> ${formatDate(data.date)}</div>
            <div><strong>Leistungsdatum:</strong> ${escapeHtml(data.serviceDate)}</div>
            <div><strong>Fällig bis:</strong> ${formatDate(data.dueDate)}</div>
          </div>
        </div>
        <div style="text-align: right;">
          <img src="/logo.png" alt="Mas0n1x" class="invoice-logo">
          ${data.from.name ? `<div class="party-name">${escapeHtml(data.from.name)}</div>` : ''}
          ${data.from.address ? `<div class="party-address">${escapeHtml(data.from.address)}</div>` : ''}
          ${data.from.email ? `<div>${escapeHtml(data.from.email)}</div>` : ''}
          ${data.from.phone ? `<div>${escapeHtml(data.from.phone)}</div>` : ''}
        </div>
      </div>

      <div class="invoice-parties">
        <div>
          <div class="party-label">Rechnungsempfänger</div>
          ${data.to.name ? `<div class="party-name">${escapeHtml(data.to.name)}</div>` : '<div class="party-name" style="color: #ccc;">Kunde</div>'}
          ${data.to.address ? `<div class="party-address">${escapeHtml(data.to.address)}</div>` : ''}
        </div>
      </div>

      <table class="invoice-table">
        <thead>
          <tr>
            <th>Pos.</th>
            <th>Beschreibung</th>
            <th class="text-right">Menge</th>
            <th class="text-right">Einzelpreis</th>
            <th class="text-right">Gesamt</th>
          </tr>
        </thead>
        <tbody>
          ${data.items.length > 0 ? data.items.map((item, i) => `
            <tr>
              <td>${i + 1}</td>
              <td>${escapeHtml(item.desc) || '-'}</td>
              <td class="text-right">${item.qty}</td>
              <td class="text-right">${formatCurrency(item.price)}</td>
              <td class="text-right">${formatCurrency(item.total)}</td>
            </tr>
          `).join('') : '<tr><td colspan="5" style="text-align: center; color: #999;">Keine Positionen</td></tr>'}
        </tbody>
      </table>

      <div class="invoice-total">
        <div class="total-box">
          <div class="total-row">
            <span>Zwischensumme</span>
            <span>${formatCurrency(data.subtotal)}</span>
          </div>
          ${!data.isKleinunternehmer ? `
            <div class="total-row">
              <span>MwSt. (19%)</span>
              <span>${formatCurrency(data.tax)}</span>
            </div>
          ` : ''}
          <div class="total-row grand-total">
            <span>Gesamtbetrag</span>
            <span>${formatCurrency(data.total)}</span>
          </div>
        </div>
      </div>

      <div class="invoice-footer">
        <div class="payment-info">
          <div>
            <h4>Zahlungsinformationen</h4>
            <p>${escapeHtml(data.bank) || 'Keine Bankdaten angegeben'}</p>
          </div>
          <div>
            <h4>Zahlungsziel</h4>
            <p>Bitte überweisen Sie den Betrag bis zum ${formatDate(data.dueDate)}.</p>
          </div>
        </div>
        ${data.notes ? `<div class="invoice-notes">${escapeHtml(data.notes)}</div>` : ''}
        ${data.isKleinunternehmer ? `
          <div class="kleinunternehmer-notice">
            Gemäß § 19 UStG wird keine Umsatzsteuer berechnet (Kleinunternehmerregelung).
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

function downloadInvoice() {
  const data = getInvoiceData();
  const preview = document.getElementById('invoice-preview');

  // Use html2canvas and jsPDF for PDF generation
  // For now, we'll create a print-friendly window
  const printWindow = window.open('', '_blank');
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Rechnung ${escapeHtml(data.number)}</title>
      <link href="/fonts/fonts.css" rel="stylesheet">
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Inter', sans-serif; font-size: 12px; line-height: 1.5; color: #000; padding: 40px; }
        .invoice-header { display: flex; justify-content: space-between; margin-bottom: 40px; padding-bottom: 20px; border-bottom: 2px solid #2133ff; }
        .invoice-logo { width: 80px; height: 80px; object-fit: contain; margin-bottom: 12px; border-radius: 12px; }
        .invoice-title { font-size: 28px; font-weight: 700; margin-bottom: 8px; }
        .invoice-meta { color: #666; font-size: 11px; }
        .invoice-meta div { margin-bottom: 4px; }
        .invoice-parties { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-bottom: 40px; }
        .party-label { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #999; margin-bottom: 8px; }
        .party-name { font-weight: 600; font-size: 14px; margin-bottom: 4px; }
        .party-address { white-space: pre-line; color: #444; }
        .invoice-table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
        .invoice-table th { background: #f5f5f5; padding: 12px; text-align: left; font-weight: 600; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #ddd; }
        .invoice-table td { padding: 12px; border-bottom: 1px solid #eee; }
        .text-right { text-align: right; }
        .invoice-total { display: flex; justify-content: flex-end; margin-bottom: 40px; }
        .total-box { width: 250px; }
        .total-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #eee; }
        .grand-total { font-weight: 700; font-size: 16px; border-bottom: 2px solid #2133ff; padding: 12px 0; margin-top: 8px; }
        .invoice-footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd; }
        .payment-info { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-bottom: 20px; }
        .payment-info h4 { font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; color: #999; margin-bottom: 8px; }
        .payment-info p { color: #444; white-space: pre-line; }
        .invoice-notes { font-size: 11px; color: #666; font-style: italic; margin-top: 20px; padding-top: 20px; border-top: 1px solid #eee; }
        .kleinunternehmer-notice { font-size: 10px; color: #888; margin-top: 10px; }
        @media print { body { padding: 0; } }
      </style>
    </head>
    <body>
      ${preview.innerHTML}
      <script>window.onload = function() { window.print(); }</script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

// ==================== LEGAL (Impressum, Datenschutz, AGB, Widerruf) ====================
async function loadLegalSettings() {
  try {
    const settings = await api('/settings');

    // Impressum
    document.getElementById('imp-name').value = settings.impressum_name || '';
    document.getElementById('imp-street').value = settings.impressum_street || '';
    document.getElementById('imp-zip').value = settings.impressum_zip || '';
    document.getElementById('imp-city').value = settings.impressum_city || '';
    document.getElementById('imp-country').value = settings.impressum_country || '';
    document.getElementById('imp-email').value = settings.impressum_email || '';
    document.getElementById('imp-phone').value = settings.impressum_phone || '';
    document.getElementById('imp-ustid').value = settings.impressum_ustid || '';
    document.getElementById('imp-job').value = settings.impressum_job || '';
    document.getElementById('imp-disclaimer').value = settings.impressum_disclaimer || '';

    // Datenschutz
    if (settings.datenschutz_custom) {
      document.getElementById('datenschutz-custom-toggle').checked = true;
      document.getElementById('datenschutz-custom-container').classList.remove('hidden');
      document.getElementById('datenschutz-custom').value = settings.datenschutz_custom;
    }

    // AGB
    if (settings.agb_custom) {
      document.getElementById('agb-custom-toggle').checked = true;
      document.getElementById('agb-custom-container').classList.remove('hidden');
      document.getElementById('agb-custom').value = settings.agb_custom;
    }

    // Widerruf
    if (settings.widerruf_custom) {
      document.getElementById('widerruf-custom-toggle').checked = true;
      document.getElementById('widerruf-custom-container').classList.remove('hidden');
      document.getElementById('widerruf-custom').value = settings.widerruf_custom;
    }
  } catch (e) {
    // Settings not found, leave empty
  }
}

// Legal tabs
document.querySelectorAll('.legal-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.legal-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.legal-tab-content').forEach(c => c.classList.remove('active'));

    tab.classList.add('active');
    const tabId = `legal-${tab.dataset.legalTab}-tab`;
    document.getElementById(tabId)?.classList.add('active');
  });
});

// Toggle custom text containers
document.getElementById('datenschutz-custom-toggle')?.addEventListener('change', (e) => {
  const container = document.getElementById('datenschutz-custom-container');
  if (e.target.checked) {
    container.classList.remove('hidden');
  } else {
    container.classList.add('hidden');
  }
});

document.getElementById('agb-custom-toggle')?.addEventListener('change', (e) => {
  const container = document.getElementById('agb-custom-container');
  if (e.target.checked) {
    container.classList.remove('hidden');
  } else {
    container.classList.add('hidden');
  }
});

document.getElementById('widerruf-custom-toggle')?.addEventListener('change', (e) => {
  const container = document.getElementById('widerruf-custom-container');
  if (e.target.checked) {
    container.classList.remove('hidden');
  } else {
    container.classList.add('hidden');
  }
});

// Save Impressum
document.getElementById('save-impressum-btn').addEventListener('click', async () => {
  const impressumData = {
    impressum_name: document.getElementById('imp-name').value,
    impressum_street: document.getElementById('imp-street').value,
    impressum_zip: document.getElementById('imp-zip').value,
    impressum_city: document.getElementById('imp-city').value,
    impressum_country: document.getElementById('imp-country').value,
    impressum_email: document.getElementById('imp-email').value,
    impressum_phone: document.getElementById('imp-phone').value,
    impressum_ustid: document.getElementById('imp-ustid').value,
    impressum_job: document.getElementById('imp-job').value,
    impressum_disclaimer: document.getElementById('imp-disclaimer').value
  };

  try {
    await api('/settings', {
      method: 'POST',
      body: impressumData
    });
    showToast('Impressum gespeichert!', 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
});

// Save Datenschutz
document.getElementById('save-datenschutz-btn')?.addEventListener('click', async () => {
  const useCustom = document.getElementById('datenschutz-custom-toggle').checked;
  const customText = document.getElementById('datenschutz-custom').value;

  try {
    await api('/settings', {
      method: 'POST',
      body: {
        datenschutz_custom: useCustom ? customText : ''
      }
    });
    showToast('Datenschutzerklärung gespeichert!', 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
});

// Save AGB
document.getElementById('save-agb-btn')?.addEventListener('click', async () => {
  const useCustom = document.getElementById('agb-custom-toggle').checked;
  const customText = document.getElementById('agb-custom').value;

  try {
    await api('/settings', {
      method: 'POST',
      body: {
        agb_custom: useCustom ? customText : ''
      }
    });
    showToast('AGB gespeichert!', 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
});

// Save Widerruf
document.getElementById('save-widerruf-btn')?.addEventListener('click', async () => {
  const useCustom = document.getElementById('widerruf-custom-toggle').checked;
  const customText = document.getElementById('widerruf-custom').value;

  try {
    await api('/settings', {
      method: 'POST',
      body: {
        widerruf_custom: useCustom ? customText : ''
      }
    });
    showToast('Widerrufsbelehrung gespeichert!', 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
});

// ==================== CUSTOMERS ====================
let allCustomers = [];

async function loadCustomers() {
  try {
    const customers = await api('/customers');
    allCustomers = customers;
    renderCustomers(customers);
    updateCustomerStats(customers);
  } catch (e) {
    console.error('Error loading customers:', e);
    document.getElementById('customers-list').innerHTML = `
      <div class="empty-customers">
        <svg class="ic"><use href="#fa-users"></use></svg>
        <h3>Keine Kunden gefunden</h3>
        <p>Es sind noch keine Kunden registriert.</p>
      </div>
    `;
  }
}

function updateCustomerStats(customers) {
  document.getElementById('total-customers').textContent = customers.length;

  let totalRequests = 0;
  let activeRequests = 0;

  customers.forEach(c => {
    totalRequests += c.request_count || 0;
    activeRequests += c.active_requests || 0;
  });

  document.getElementById('total-customer-requests').textContent = totalRequests;
  document.getElementById('active-requests').textContent = activeRequests;
}

function renderCustomers(customers) {
  const container = document.getElementById('customers-list');

  if (customers.length === 0) {
    container.innerHTML = `
      <div class="empty-customers">
        <svg class="ic"><use href="#fa-users"></use></svg>
        <h3>Keine Kunden gefunden</h3>
        <p>Es sind noch keine Kunden registriert.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = customers.map(customer => {
    const initials = getInitials(customer.name);
    const createdDate = new Date(customer.created_at).toLocaleDateString('de-DE');

    return `
      <div class="customer-card" data-customer-id="${customer.id}">
        <div class="customer-avatar">${initials}</div>
        <div class="customer-info">
          <h3>${escapeHtml(customer.name || customer.email)}</h3>
          <p>${escapeHtml(customer.email)}</p>
          ${customer.company ? `<p class="company">${escapeHtml(customer.company)}</p>` : ''}
        </div>
        <div class="customer-meta">
          <span class="request-count">
            <svg class="ic"><use href="#fa-folder"></use></svg>
            ${customer.request_count || 0} Anfragen
          </span>
          <span class="date">Seit ${createdDate}</span>
        </div>
        <button class="customer-actions-btn" onclick="event.stopPropagation(); openCustomerDetail(${customer.id})">
          <svg class="ic"><use href="#fa-eye"></use></svg>
        </button>
      </div>
    `;
  }).join('');

  // Add click handlers
  document.querySelectorAll('.customer-card').forEach(card => {
    card.addEventListener('click', () => {
      const customerId = card.dataset.customerId;
      openCustomerDetail(customerId);
    });
  });
}

function getInitials(name) {
  if (!name) return '?';
  const parts = name.split(' ');
  if (parts.length >= 2) {
    return parts[0][0] + parts[parts.length - 1][0];
  }
  return name.substring(0, 2);
}

async function openCustomerDetail(customerId) {
  try {
    const customer = await api(`/customers/${customerId}`);

    document.getElementById('customer-modal-title').textContent = customer.name || customer.email;

    const createdDate = new Date(customer.created_at).toLocaleDateString('de-DE');

    document.getElementById('customer-contact-info').innerHTML = `
      <div class="info-row">
        <span class="label">Name</span>
        <span class="value">${escapeHtml(customer.name || '–')}</span>
      </div>
      <div class="info-row">
        <span class="label">E-Mail</span>
        <span class="value"><a href="mailto:${escapeHtml(customer.email)}">${escapeHtml(customer.email)}</a></span>
      </div>
      ${customer.company ? `
        <div class="info-row">
          <span class="label">Firma</span>
          <span class="value">${escapeHtml(customer.company)}</span>
        </div>
      ` : ''}
      ${customer.phone ? `
        <div class="info-row">
          <span class="label">Telefon</span>
          <span class="value"><a href="tel:${escapeHtml(customer.phone)}">${escapeHtml(customer.phone)}</a></span>
        </div>
      ` : ''}
      <div class="info-row">
        <span class="label">Registriert</span>
        <span class="value">${createdDate}</span>
      </div>
    `;

    // Load customer requests
    const requests = customer.requests || [];
    document.getElementById('customer-request-count').textContent = requests.length;

    if (requests.length > 0) {
      document.getElementById('customer-requests-list').innerHTML = requests.map(req => {
        const reqDate = new Date(req.created_at).toLocaleDateString('de-DE');
        return `
          <div class="customer-request-item" onclick="viewRequestFromCustomer(${req.id})">
            <div class="request-title">${escapeHtml(req.project_type || 'Projektanfrage')}</div>
            <div class="request-meta">
              <span>${getStatusLabel(req.status)}</span>
              <span>${reqDate}</span>
            </div>
          </div>
        `;
      }).join('');
    } else {
      document.getElementById('customer-requests-list').innerHTML = `
        <p style="color: var(--text-muted); text-align: center; padding: 20px;">
          Keine Anfragen vorhanden
        </p>
      `;
    }

    document.getElementById('edit-customer-btn').onclick = () => {
      document.getElementById('customer-detail-modal').classList.remove('active');
      openCustomerForm(customer);
    };
    document.getElementById('access-customer-btn').onclick = async () => {
      if (!confirm(`Zugangslink an ${customer.email} senden?`)) return;
      try {
        await api(`/customers/${customer.id}/access`, { method: 'POST' });
        showToast('Zugangslink gesendet', 'success');
      } catch (e) { showToast(e.message, 'error'); }
    };

    // Setup delete button
    document.getElementById('delete-customer-btn').onclick = () => deleteCustomer(customerId);

    // Show modal
    document.getElementById('customer-detail-modal').classList.add('active');
  } catch (e) {
    showToast('Fehler beim Laden der Kundendaten', 'error');
  }
}

function viewRequestFromCustomer(requestId) {
  document.getElementById('customer-detail-modal').classList.remove('active');
  document.querySelector('.nav-item[data-section="requests"]').click();
  openRequestDetail(requestId);
}

async function deleteCustomer(customerId) {
  if (!confirm('Kunde wirklich löschen? Anfragen, Nachrichten und Termine werden mit gelöscht, Rechnungen bleiben erhalten.')) {
    return;
  }

  try {
    await api(`/customers/${customerId}`, { method: 'DELETE' });
    showToast('Kunde wurde gelöscht', 'success');
    document.getElementById('customer-detail-modal').classList.remove('active');
    loadCustomers();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

// Customer search
document.getElementById('customer-search')?.addEventListener('input', (e) => {
  const query = e.target.value.toLowerCase().trim();

  if (!query) {
    renderCustomers(allCustomers);
    return;
  }

  const filtered = allCustomers.filter(c =>
    (c.name || '').toLowerCase().includes(query) ||
    c.email.toLowerCase().includes(query) ||
    (c.company && c.company.toLowerCase().includes(query))
  );

  renderCustomers(filtered);
});

// Close customer modal
document.querySelector('#customer-detail-modal .modal-close')?.addEventListener('click', () => {
  document.getElementById('customer-detail-modal').classList.remove('active');
});

document.getElementById('customer-detail-modal')?.addEventListener('click', (e) => {
  if (e.target.id === 'customer-detail-modal') {
    document.getElementById('customer-detail-modal').classList.remove('active');
  }
});

// ==================== DASHBOARD ====================

// Count-up-Animation fuer Kennzahlen
function animateCount(el, target, opts = {}) {
  if (!el) return;
  target = target || 0;
  const duration = 750;
  const start = performance.now();
  function tick(now) {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    const val = target * eased;
    el.textContent = opts.currency ? formatCurrency(val) : Math.round(val).toLocaleString('de-DE');
    if (p < 1) requestAnimationFrame(tick);
    else el.textContent = opts.currency ? formatCurrency(target) : Math.round(target).toLocaleString('de-DE');
  }
  requestAnimationFrame(tick);
}

function todoRow(icon, tone, title, sub, section, id) {
  return `<button class="todo-row" data-go="${section}"${id ? ` data-open="${id}"` : ''}>
    <span class="todo-icon ${tone}">${iconSvg(icon)}</span>
    <span class="todo-text"><b>${escapeHtml(title)}</b><span>${escapeHtml(sub)}</span></span>
  </button>`;
}

const day = d => d ? new Date(`${String(d).slice(0, 10)}T00:00:00`).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }) : '–';

function renderToday(todo) {
  const rows = [
    ...todo.invoices.map(i => todoRow('fa-euro-sign', 'bad', `Rechnung ${i.invoice_number} ist überfällig`, `${i.customer_name} · ${formatCurrency(i.total)}`, 'invoices', 'archive')),
    ...todo.messages.map(m => todoRow('fa-comments', '', m.count === 1 ? 'Neue Nachricht' : `${m.count} neue Nachrichten`, m.customer, 'requests', m.id)),
    ...todo.requests.map(r => todoRow('fa-inbox', 'warn', 'Neue Anfrage', `${r.customer} · ${getProjectTypeLabel(r.project_type)}`, 'requests', r.id)),
    ...todo.appointments.filter(a => a.status === 'pending').map(a => todoRow('fa-calendar-check', 'warn', 'Terminwunsch bestätigen', `${a.customer} · ${day(a.date)}, ${a.time_slot}`, 'bookings')),
    ...todo.bookings.map(b => todoRow('fa-calendar-check', 'warn', 'Neue Buchung', `${b.name} · ${day(b.date)}, ${b.time_slot}`, 'bookings')),
    ...todo.quotes.map(q => todoRow('fa-file-alt', '', `Angebot ${q.quote_number} ohne Antwort`, `${q.customer_name} · ${formatCurrency(q.total)}`, 'invoices', 'archive')),
  ];
  document.getElementById('dash-todo').innerHTML = rows.join('') || '<p class="empty-text">Alles erledigt.</p>';
  document.getElementById('todo-count').textContent = rows.length || '';

  const next = todo.appointments.filter(a => a.status === 'confirmed').slice(0, 5);
  document.getElementById('dash-upcoming').innerHTML = next.map(a => todoRow('fa-clock', '', `${day(a.date)}, ${a.time_slot}`, a.customer, 'bookings')).join('')
    || '<p class="empty-text">Keine bestätigten Termine.</p>';

  const unread = todo.messages.length + todo.requests.filter(r => !todo.messages.some(m => m.id === r.id)).length;
  const badge = document.getElementById('request-badge');
  badge.textContent = unread;
  badge.classList.toggle('hidden', !unread);
}

async function loadDashboard() {
  try {
    const data = await api('/dashboard');
    document.getElementById('today-date').textContent = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
    animateCount(document.getElementById('dash-requests'), data.stats.openRequests);
    animateCount(document.getElementById('dash-revenue-paid'), data.revenue.paid, { currency: true });
    animateCount(document.getElementById('dash-revenue-open'), data.revenue.open, { currency: true });
    animateCount(document.getElementById('dash-revenue-overdue'), data.revenue.overdue, { currency: true });
    renderToday(data.todo);

    const activities = document.getElementById('dash-activities');
    activities.innerHTML = data.activities?.length ? data.activities.slice(0, 6).map(activity => `
      <div class="activity-item">
        <div class="activity-icon">${iconSvg(getActivityIcon(activity.type))}</div>
        <div class="activity-content">
          <div class="activity-text">${escapeHtml(activity.description)}</div>
          <div class="activity-time">${formatDateTime(activity.created_at)}</div>
        </div>
      </div>`).join('') : '<p class="empty-text">Keine Aktivitäten vorhanden</p>';
  } catch (e) {
    console.error('Error loading dashboard:', e);
  }
}

function formatCurrency(amount) {
  return (amount || 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
}

function getActivityIcon(type) {
  const icons = {
    'invoice_created': 'fa-file-invoice',
    'project_created': 'fa-folder-plus',
    'customer_registered': 'fa-user-plus',
    'request_received': 'fa-inbox',
    'status_changed': 'fa-sync-alt'
  };
  return icons[type] || 'fa-circle';
}

// ==================== GLOBALE SUCHE (Cmd/Ctrl+K) ====================
const CMD = { open: false, index: 0, results: [], cache: { projects: null, customers: null } };

function getNavCommands() {
  return [...document.querySelectorAll('.sidebar-nav .nav-item[data-section]')].map(el => ({
    type: 'Navigation',
    icon: el.querySelector('use')?.getAttribute('href')?.slice(1) || 'fa-arrow-right',
    label: el.textContent.trim(),
    action: () => el.click(),
  }));
}

async function cmdLoadData() {
  if (CMD.cache.projects === null) { try { CMD.cache.projects = await api('/projects'); } catch { CMD.cache.projects = []; } }
  if (CMD.cache.customers === null) { try { CMD.cache.customers = await api('/customers'); } catch { CMD.cache.customers = []; } }
}

function buildCommands() {
  const cmds = getNavCommands();
  (CMD.cache.projects || []).forEach(p => cmds.push({
    type: 'Projekt', icon: 'fas fa-folder',
    label: p.title,
    action: () => { document.querySelector('[data-section=projects]')?.click(); setTimeout(() => openProjectModal(p.id), 150); },
  }));
  (CMD.cache.customers || []).forEach(c => cmds.push({
    type: 'Kunde', icon: 'fas fa-user',
    label: c.name || c.email || ('Kunde #' + c.id),
    action: () => { document.querySelector('[data-section=customers]')?.click(); },
  }));
  return cmds;
}

function renderCmdResults(query) {
  const container = document.getElementById('cmd-results');
  if (!container) return;
  const all = buildCommands();
  const q = (query || '').trim().toLowerCase();
  CMD.results = q ? all.filter(c => c.label.toLowerCase().includes(q) || c.type.toLowerCase().includes(q)) : all;
  CMD.index = 0;
  if (CMD.results.length === 0) { container.innerHTML = '<div class="cmd-empty">Nichts gefunden</div>'; return; }
  container.innerHTML = CMD.results.map((c, i) => `
    <div class="cmd-item ${i === 0 ? 'active' : ''}" data-i="${i}">
      ${iconSvg(c.icon)}
      <span class="cmd-label">${escapeHtml(c.label)}</span>
      <span class="cmd-type">${c.type}</span>
    </div>`).join('');
  container.querySelectorAll('.cmd-item').forEach(el => {
    el.addEventListener('click', () => runCmd(parseInt(el.dataset.i)));
    el.addEventListener('mouseenter', () => setCmdIndex(parseInt(el.dataset.i)));
  });
}

function setCmdIndex(i) {
  CMD.index = i;
  document.querySelectorAll('.cmd-item').forEach((el, idx) => el.classList.toggle('active', idx === i));
}

function runCmd(i) {
  const cmd = CMD.results[i];
  closeCmd();
  if (cmd) cmd.action();
}

async function openCmd() {
  CMD.open = true;
  const palette = document.getElementById('command-palette');
  const input = document.getElementById('cmd-input');
  if (!palette || !input) return;
  palette.classList.remove('hidden');
  input.value = '';
  input.focus();
  renderCmdResults('');
  await cmdLoadData();
  renderCmdResults(input.value);
}

function closeCmd() {
  CMD.open = false;
  document.getElementById('command-palette')?.classList.add('hidden');
}

document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (CMD.open) closeCmd(); else openCmd();
    return;
  }
  if (!CMD.open) return;
  if (e.key === 'Escape') closeCmd();
  else if (e.key === 'ArrowDown') { e.preventDefault(); setCmdIndex(Math.min(CMD.index + 1, CMD.results.length - 1)); document.querySelector('.cmd-item.active')?.scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); setCmdIndex(Math.max(CMD.index - 1, 0)); document.querySelector('.cmd-item.active')?.scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') { e.preventDefault(); runCmd(CMD.index); }
});

document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('cmd-input');
  if (input) input.addEventListener('input', () => renderCmdResults(input.value));
  const palette = document.getElementById('command-palette');
  if (palette) palette.addEventListener('click', (e) => { if (e.target === palette) closeCmd(); });
});

// Backup download
document.getElementById('backup-db-btn')?.addEventListener('click', async () => {
  try {
    const response = await fetch('/api/backup', { credentials: 'include' });
    if (response.ok) {
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `portfolio-backup-${new Date().toISOString().split('T')[0]}.db`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
      showToast('Backup erfolgreich erstellt!', 'success');
    } else {
      showToast('Fehler beim Erstellen des Backups', 'error');
    }
  } catch (e) {
    showToast('Fehler beim Erstellen des Backups', 'error');
  }
});

// ==================== INVOICE ARCHIVE ====================
let allInvoices = [];

async function loadInvoiceArchive() {
  try {
    allInvoices = await api('/invoices');
    renderInvoiceArchive(allInvoices);
    updateArchiveStats();
    loadQuoteArchive();
  } catch (e) {
    console.error('Error loading invoices:', e);
  }
}

function renderInvoiceArchive(invoices) {
  const container = document.getElementById('invoice-archive-list');
  if (!container) return;

  if (invoices.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg class="ic"><use href="#fa-file-invoice"></use></svg>
        <h3>Keine Rechnungen vorhanden</h3>
        <p>Erstelle deine erste Rechnung im Rechnungsgenerator.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = invoices.map(inv => `
    <div class="invoice-archive-item ${inv.status}">
      <div class="invoice-info">
        <h4>${escapeHtml(inv.invoice_number)}</h4>
        <p>${escapeHtml(inv.customer_name)}</p>
        <span class="invoice-date">${formatDate(inv.created_at)}</span>
      </div>
      <div class="invoice-amount">
        <span class="amount">${formatCurrency(inv.total)}</span>
        <span class="status-badge ${inv.status}">${getInvoiceStatusLabel(inv.status)}</span>
      </div>
      <div class="invoice-actions">
        ${inv.status === 'storniert' ? '' : `
        <select onchange="updateInvoiceStatus(${inv.id}, this.value)" class="status-select">
          <option value="offen" ${inv.status === 'offen' ? 'selected' : ''}>Offen</option>
          <option value="bezahlt" ${inv.status === 'bezahlt' ? 'selected' : ''}>Bezahlt</option>
          <option value="überfällig" ${inv.status === 'überfällig' ? 'selected' : ''}>Überfällig</option>
        </select>
        <button class="btn-icon danger" onclick="cancelInvoice(${inv.id})" title="Stornieren">
          <svg class="ic"><use href="#fa-ban"></use></svg>
        </button>`}
      </div>
    </div>
  `).join('');
}

async function updateInvoiceStatus(id, status) {
  try {
    const paidDate = status === 'bezahlt' ? new Date().toISOString() : null;
    await api(`/invoices/${id}`, {
      method: 'PUT',
      body: { status, paid_date: paidDate }
    });
    showToast('Status aktualisiert!', 'success');
    loadInvoiceArchive();
    loadDashboard();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function cancelInvoice(id) {
  if (!confirm('Rechnung stornieren? Das lässt sich nicht rückgängig machen.')) return;
  try {
    await api(`/invoices/${id}`, { method: 'PUT', body: { status: 'storniert' } });
    showToast('Rechnung storniert', 'success');
    loadInvoiceArchive();
    loadDashboard();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

function getInvoiceStatusLabel(status) {
  const labels = {
    'offen': 'Offen',
    'bezahlt': 'Bezahlt',
    'überfällig': 'Überfällig',
    'storniert': 'Storniert'
  };
  return labels[status] || escapeHtml(status);
}

// Save invoice to archive
// Lädt registrierte Portal-Kunden ins Verknüpfungs-Dropdown des Rechnungs-Generators.
async function loadInvoiceCustomers() {
  const sel = document.getElementById('invoice-to-customer');
  if (!sel) return;
  try {
    const customers = await api('/customers');
    const current = sel.value;
    sel.innerHTML = '<option value="">— Kein Portal-Zugang —</option>' +
      customers.map(c => `<option value="${c.id}">${escapeHtml(c.email)}${c.phone ? ' · ' + escapeHtml(c.phone) : ''}</option>`).join('');
    if (current) sel.value = current;
  } catch (e) {
    console.error('Kundenliste konnte nicht geladen werden:', e);
  }
}

async function saveInvoiceToArchive() {
  const data = getInvoiceData();

  if (!data.to.name) {
    showToast('Bitte Kundenname eingeben', 'error');
    return;
  }

  try {
    await api('/invoices', {
      method: 'POST',
      body: {
        invoice_number: data.number,
        customer_id: data.to.customerId || null,
        customer_email: data.to.email || null,
        customer_name: data.to.name,
        customer_address: data.to.address,
        amount: data.subtotal,
        tax: data.tax,
        total: data.total,
        due_date: data.dueDate,
        notes: data.notes,
        items: data.items,
        payment_link: data.paymentLink,
        service_date: data.serviceDate
      }
    });
    showToast('Rechnung gespeichert!', 'success');
    fillNumber('invoice-number', '/invoices/next-number');
    loadDashboard();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

// ==================== INVOICE TABS ====================
let invoiceTabsInitialized = false;

function initInvoiceTabs() {
  if (invoiceTabsInitialized) return;

  // Only select invoice tabs within the invoices section, not contract tabs
  const invoiceSection = document.getElementById('section-invoices');
  if (!invoiceSection) return;

  const tabs = invoiceSection.querySelectorAll('.invoice-tab[data-tab]');
  const tabContents = invoiceSection.querySelectorAll('.invoice-tab-content');

  if (tabs.length === 0) return;

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetTab = tab.dataset.tab;
      if (!targetTab) return;

      // Update active tab button (only within invoice section)
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      // Show target tab content
      tabContents.forEach(content => content.classList.remove('active'));
      const targetContent = document.getElementById(`invoice-${targetTab}-tab`);
      if (targetContent) {
        targetContent.classList.add('active');
      }

      // Load archive data when switching to archive tab
      if (targetTab === 'archive') {
        loadInvoiceArchive();
        updateArchiveStats();
      }

      // Initialize quote when switching to quote tab
      if (targetTab === 'quote') {
        initQuote();
      }
    });
  });

  // Save invoice button
  document.getElementById('save-invoice-btn')?.addEventListener('click', saveInvoiceToArchive);

  // Invoice search
  document.getElementById('invoice-search')?.addEventListener('input', filterInvoices);

  // Invoice status filter
  document.getElementById('invoice-status-filter')?.addEventListener('change', filterInvoices);

  invoiceTabsInitialized = true;
}

// ==================== QUOTE GENERATOR ====================
function initQuote() {
  // Set default date
  const dateInput = document.getElementById('quote-date');
  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().split('T')[0];
  }

  // Generate quote number
  const numberInput = document.getElementById('quote-number');
  if (numberInput && !numberInput.value) fillNumber('quote-number', '/admin/quotes/next-number');
  loadQuoteCustomers();

  // Load saved sender data from localStorage
  const savedSender = localStorage.getItem('invoiceSender');
  if (savedSender) {
    const sender = JSON.parse(savedSender);
    const fromName = document.getElementById('quote-from-name');
    const fromAddress = document.getElementById('quote-from-address');
    const fromEmail = document.getElementById('quote-from-email');
    const fromPhone = document.getElementById('quote-from-phone');

    if (fromName && !fromName.value) fromName.value = sender.name || '';
    if (fromAddress && !fromAddress.value) fromAddress.value = sender.address || '';
    if (fromEmail && !fromEmail.value) fromEmail.value = sender.email || '';
    if (fromPhone && !fromPhone.value) fromPhone.value = sender.phone || '';
  }

  // Event listeners (only add once)
  if (!document.getElementById('add-quote-item')?.dataset.initialized) {
    document.getElementById('add-quote-item')?.addEventListener('click', addQuoteItem);
    document.getElementById('download-quote-btn')?.addEventListener('click', downloadQuote);

    // Remove item handler
    document.getElementById('quote-items')?.addEventListener('click', (e) => {
      if (e.target.closest('.remove-quote-item')) {
        const items = document.querySelectorAll('#quote-items .invoice-item');
        if (items.length > 1) {
          e.target.closest('.invoice-item').remove();
          updateQuotePreview();
        }
      }
    });

    // Update preview on input change
    const formPanel = document.querySelector('#invoice-quote-tab .invoice-form-panel');
    if (formPanel) {
      formPanel.addEventListener('input', updateQuotePreview);
    }

    document.getElementById('add-quote-item').dataset.initialized = 'true';
  }

  updateQuotePreview();
}

function addQuoteItem() {
  const container = document.getElementById('quote-items');
  const newItem = document.createElement('div');
  newItem.className = 'invoice-item';
  newItem.innerHTML = `
    <div class="form-row">
      <div class="form-group" style="flex: 3;">
        <label>Leistung</label>
        <input type="text" class="quote-item-desc" placeholder="z.B. Entwicklung">
      </div>
      <div class="form-group" style="flex: 1;">
        <label>Stunden</label>
        <input type="number" class="quote-item-hours" value="0" min="0">
      </div>
      <div class="form-group" style="flex: 1;">
        <label>Stundensatz</label>
        <input type="number" class="quote-item-rate" value="75" step="0.01" min="0">
      </div>
      <button type="button" class="btn-icon danger remove-quote-item" style="align-self: flex-end; margin-bottom: 16px;">
        <svg class="ic"><use href="#fa-trash"></use></svg>
      </button>
    </div>
  `;
  container.appendChild(newItem);
  updateQuotePreview();
}

function getQuoteData() {
  const items = [];
  document.querySelectorAll('#quote-items .invoice-item').forEach(item => {
    const desc = item.querySelector('.quote-item-desc')?.value || '';
    const hours = parseFloat(item.querySelector('.quote-item-hours')?.value) || 0;
    const rate = parseFloat(item.querySelector('.quote-item-rate')?.value) || 0;
    if (desc || hours > 0) {
      items.push({ desc, hours, rate, total: hours * rate });
    }
  });

  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const isKleinunternehmer = document.getElementById('quote-kleinunternehmer')?.checked ?? true;
  const taxRate = isKleinunternehmer ? 0 : 0.19;
  const tax = subtotal * taxRate;
  const total = subtotal + tax;

  const validityDays = parseInt(document.getElementById('quote-validity')?.value) || 30;
  const quoteDate = new Date(document.getElementById('quote-date')?.value || new Date());
  const validUntil = new Date(quoteDate);
  validUntil.setDate(validUntil.getDate() + validityDays);

  return {
    number: document.getElementById('quote-number')?.value || '-',
    date: document.getElementById('quote-date')?.value,
    validUntil: validUntil.toISOString().split('T')[0],
    from: {
      name: document.getElementById('quote-from-name')?.value || '',
      address: document.getElementById('quote-from-address')?.value || '',
      email: document.getElementById('quote-from-email')?.value || '',
      phone: document.getElementById('quote-from-phone')?.value || ''
    },
    to: {
      name: document.getElementById('quote-to-name')?.value || '',
      address: document.getElementById('quote-to-address')?.value || ''
    },
    project: {
      title: document.getElementById('quote-project-title')?.value || '',
      description: document.getElementById('quote-project-description')?.value || ''
    },
    duration: document.getElementById('quote-duration')?.value || '',
    startDate: document.getElementById('quote-start-date')?.value || '',
    items,
    subtotal,
    taxRate,
    tax,
    total,
    isKleinunternehmer,
    notes: document.getElementById('quote-notes')?.value || ''
  };
}

function updateQuotePreview() {
  const data = getQuoteData();
  const preview = document.getElementById('quote-preview');
  if (!preview) return;

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('de-DE');
  };

  const formatCurrencyLocal = (amount) => {
    return amount.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  };

  const totalHours = data.items.reduce((sum, item) => sum + item.hours, 0);

  preview.innerHTML = `
    <div class="invoice-document quote-document">
      <div class="invoice-header">
        <div>
          <div class="invoice-title" style="color: var(--accent-secondary);">ANGEBOT</div>
          <div class="invoice-meta">
            <div><strong>Angebotsnr.:</strong> ${escapeHtml(data.number)}</div>
            <div><strong>Datum:</strong> ${formatDate(data.date)}</div>
            <div><strong>Gültig bis:</strong> ${formatDate(data.validUntil)}</div>
          </div>
        </div>
        <div style="text-align: right;">
          <img src="/logo.png" alt="Mas0n1x" class="invoice-logo">
          ${data.from.name ? `<div class="party-name">${escapeHtml(data.from.name)}</div>` : ''}
          ${data.from.address ? `<div class="party-address">${escapeHtml(data.from.address)}</div>` : ''}
          ${data.from.email ? `<div>${escapeHtml(data.from.email)}</div>` : ''}
          ${data.from.phone ? `<div>${escapeHtml(data.from.phone)}</div>` : ''}
        </div>
      </div>

      <div class="invoice-parties">
        <div>
          <div class="party-label">Angebot für</div>
          ${data.to.name ? `<div class="party-name">${escapeHtml(data.to.name)}</div>` : '<div class="party-name" style="color: #ccc;">Kunde</div>'}
          ${data.to.address ? `<div class="party-address">${escapeHtml(data.to.address)}</div>` : ''}
        </div>
      </div>

      ${data.project.title ? `
        <div class="quote-project-section">
          <h3 style="margin-bottom: 10px; color: var(--accent-secondary);">Projekt: ${escapeHtml(data.project.title)}</h3>
          ${data.project.description ? `<p style="color: #666; white-space: pre-line;">${escapeHtml(data.project.description)}</p>` : ''}
        </div>
      ` : ''}

      <table class="invoice-table">
        <thead>
          <tr>
            <th>Pos.</th>
            <th>Leistung</th>
            <th class="text-right">Stunden</th>
            <th class="text-right">Stundensatz</th>
            <th class="text-right">Gesamt</th>
          </tr>
        </thead>
        <tbody>
          ${data.items.length > 0 ? data.items.map((item, i) => `
            <tr>
              <td>${i + 1}</td>
              <td>${escapeHtml(item.desc) || '-'}</td>
              <td class="text-right">${item.hours}h</td>
              <td class="text-right">${formatCurrencyLocal(item.rate)}</td>
              <td class="text-right">${formatCurrencyLocal(item.total)}</td>
            </tr>
          `).join('') : '<tr><td colspan="5" style="text-align: center; color: #999;">Keine Positionen</td></tr>'}
        </tbody>
      </table>

      <div class="invoice-total">
        <div class="total-box">
          <div class="total-row">
            <span>Geschätzte Stunden gesamt</span>
            <span>${totalHours}h</span>
          </div>
          <div class="total-row">
            <span>Zwischensumme</span>
            <span>${formatCurrencyLocal(data.subtotal)}</span>
          </div>
          ${!data.isKleinunternehmer ? `
            <div class="total-row">
              <span>MwSt. (19%)</span>
              <span>${formatCurrencyLocal(data.tax)}</span>
            </div>
          ` : ''}
          <div class="total-row grand-total" style="border-color: var(--accent-secondary);">
            <span>Geschätzter Gesamtpreis</span>
            <span>${formatCurrencyLocal(data.total)}</span>
          </div>
        </div>
      </div>

      <div class="invoice-footer">
        ${(data.duration || data.startDate) ? `
          <div class="quote-timeline" style="margin-bottom: 20px; padding: 15px; background: #f8f9fa; border-radius: 8px;">
            <h4 style="margin-bottom: 10px;"><svg class="ic"><use href="#fa-calendar"></use></svg> Zeitrahmen</h4>
            ${data.duration ? `<p><strong>Geschätzte Dauer:</strong> ${escapeHtml(data.duration)}</p>` : ''}
            ${data.startDate ? `<p><strong>Frühester Starttermin:</strong> ${formatDate(data.startDate)}</p>` : ''}
          </div>
        ` : ''}

        ${data.notes ? `<div class="invoice-notes" style="margin-bottom: 20px;">${escapeHtml(data.notes)}</div>` : ''}

        ${data.isKleinunternehmer ? `
          <div class="kleinunternehmer-notice">
            Gemäß § 19 UStG wird keine Umsatzsteuer berechnet (Kleinunternehmerregelung).
          </div>
        ` : ''}

        <div class="quote-disclaimer" style="margin-top: 20px; padding-top: 15px; border-top: 1px solid #eee; font-size: 11px; color: #888;">
          <p>Dieses Angebot ist freibleibend und unverbindlich. Der tatsächliche Aufwand kann je nach Projektanforderungen abweichen. Dieses Angebot ist gültig bis zum ${formatDate(data.validUntil)}.</p>
        </div>
      </div>
    </div>
  `;
}

function downloadQuote() {
  const data = getQuoteData();
  const preview = document.getElementById('quote-preview');

  const printWindow = window.open('', '_blank');
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Angebot ${escapeHtml(data.number)}</title>
      <link href="/fonts/fonts.css" rel="stylesheet">
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Inter', sans-serif; font-size: 12px; line-height: 1.5; color: #000; padding: 40px; }
        .invoice-header { display: flex; justify-content: space-between; margin-bottom: 40px; padding-bottom: 20px; border-bottom: 2px solid #2133ff; }
        .invoice-logo { width: 80px; height: 80px; object-fit: contain; margin-bottom: 12px; border-radius: 12px; }
        .invoice-title { font-size: 28px; font-weight: 700; margin-bottom: 8px; color: #2133ff; }
        .invoice-meta { color: #666; font-size: 11px; }
        .invoice-meta div { margin-bottom: 4px; }
        .invoice-parties { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-bottom: 40px; }
        .party-label { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #999; margin-bottom: 8px; }
        .party-name { font-weight: 600; font-size: 14px; margin-bottom: 4px; }
        .party-address { white-space: pre-line; color: #444; }
        .quote-project-section { margin-bottom: 30px; padding: 20px; background: #f8f9fa; border-radius: 8px; }
        .invoice-table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
        .invoice-table th { background: #f5f5f5; padding: 12px; text-align: left; font-weight: 600; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #ddd; }
        .invoice-table td { padding: 12px; border-bottom: 1px solid #eee; }
        .text-right { text-align: right; }
        .invoice-total { display: flex; justify-content: flex-end; margin-bottom: 40px; }
        .total-box { width: 280px; }
        .total-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #eee; }
        .grand-total { font-weight: 700; font-size: 16px; border-bottom: 2px solid #2133ff; padding: 12px 0; margin-top: 8px; }
        .invoice-footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd; }
        .quote-timeline { margin-bottom: 20px; padding: 15px; background: #f8f9fa; border-radius: 8px; }
        .invoice-notes { font-size: 11px; color: #666; font-style: italic; margin-top: 20px; padding-top: 20px; border-top: 1px solid #eee; white-space: pre-line; }
        .kleinunternehmer-notice { font-size: 10px; color: #888; margin-top: 10px; }
        .quote-disclaimer { margin-top: 20px; padding-top: 15px; border-top: 1px solid #eee; font-size: 11px; color: #888; }
        @media print { body { padding: 0; } }
      </style>
    </head>
    <body>
      ${preview.innerHTML}
      <script>window.onload = function() { window.print(); }</script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

function filterInvoices() {
  const searchTerm = document.getElementById('invoice-search')?.value.toLowerCase() || '';
  const statusFilter = document.getElementById('invoice-status-filter')?.value || '';

  let filtered = allInvoices;

  if (searchTerm) {
    filtered = filtered.filter(inv =>
      inv.invoice_number.toLowerCase().includes(searchTerm) ||
      inv.customer_name.toLowerCase().includes(searchTerm) ||
      inv.total.toString().includes(searchTerm)
    );
  }

  if (statusFilter) {
    filtered = filtered.filter(inv => inv.status === statusFilter);
  }

  renderInvoiceArchive(filtered);
}

function updateArchiveStats() {
  const totalCount = allInvoices.filter(i => i.status !== 'storniert').length;
  const paidAmount = allInvoices.filter(i => i.status === 'bezahlt').reduce((sum, i) => sum + (i.total || 0), 0);
  const openAmount = allInvoices.filter(i => i.status === 'offen').reduce((sum, i) => sum + (i.total || 0), 0);
  const overdueAmount = allInvoices.filter(i => i.status === 'überfällig').reduce((sum, i) => sum + (i.total || 0), 0);

  const el = (id) => document.getElementById(id);
  if (el('archive-total-count')) el('archive-total-count').textContent = totalCount;
  if (el('archive-paid-amount')) el('archive-paid-amount').textContent = formatCurrency(paidAmount);
  if (el('archive-open-amount')) el('archive-open-amount').textContent = formatCurrency(openAmount);
  if (el('archive-overdue-amount')) el('archive-overdue-amount').textContent = formatCurrency(overdueAmount);
}

// ==================== INIT ====================
checkAuth();

// Initialize sections when shown
document.querySelectorAll('.nav-item[data-section]').forEach(item => {
  item.addEventListener('click', () => {
    if (item.dataset.section === 'dashboard') {
      loadDashboard();
    }
    if (item.dataset.section === 'analytics') {
      setTimeout(loadAnalytics, 60);
    }
    if (item.dataset.section === 'bookings') {
      loadBookings();
      loadAdminAppointments();
    }
    if (item.dataset.section === 'invoices') {
      setTimeout(() => {
        initInvoice();
        initInvoiceTabs();
      }, 100);
    }
    if (item.dataset.section === 'customers') {
      loadCustomers();
    }
    if (item.dataset.section === 'calendar') {
      initCalendar();
    }
    if (item.dataset.section === 'settings') {
      loadEmailSettings();
      loadBusinessData();
      loadIntegrations();
      loadNotifyRouting();
      load2faStatus();
      loadLoginHistory();
      loadBackupAuto();
      loadBackups();
      loadBackupSettings();
      loadEmailLogs();
      loadLegalSettings();
      initSettingsGroups();
    }
  });
});

// ==================== GESCHÄFTSDATEN ====================
// Mappt die Formularfelder auf die settings-Keys — nutzt die vorhandenen impressum_*-Keys,
// damit die Daten direkt ins Impressum (index.html) fliessen; Bank/USt-ID sind neu.
const BIZ_MAP = {
  biz_company: 'impressum_name', biz_street: 'impressum_street', biz_zip: 'impressum_zip',
  biz_city: 'impressum_city', biz_email: 'impressum_email', biz_vatid: 'impressum_vatid',
  biz_bank: 'bank_name', biz_iban: 'bank_iban', biz_bic: 'bank_bic'
};
async function loadBusinessData() {
  try {
    const s = await api('/settings');
    Object.entries(BIZ_MAP).forEach(([id, key]) => { const el = document.getElementById(id); if (el) el.value = s[key] || ''; });
  } catch (e) { console.error('Geschäftsdaten laden fehlgeschlagen:', e); }
}
document.getElementById('business-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {};
  Object.entries(BIZ_MAP).forEach(([id, key]) => { const el = document.getElementById(id); if (el) body[key] = el.value.trim(); });
  try { await api('/settings', { method: 'POST', body }); showToast('Geschäftsdaten gespeichert', 'success'); }
  catch (err) { showToast(err.message || 'Speichern fehlgeschlagen', 'error'); }
});

// ==================== INTEGRATIONEN-HEALTH-CHECK ====================
async function loadIntegrations() {
  const list = document.getElementById('integrations-list');
  const btn = document.getElementById('integrations-refresh');
  if (!list) return;
  btn?.classList.add('spin');
  const NAMES = { github: 'GitHub', email: 'E-Mail / SMTP', discord: 'Discord-Bot' };
  try {
    const d = await api('/admin/integrations');
    list.innerHTML = Object.keys(NAMES).map(key => {
      const it = d[key] || { ok: false, status: 'Unbekannt' };
      const cls = it.ok ? 'ok' : 'bad';
      return `<div class="intg-item">
        <span class="intg-dot ${cls}"></span>
        <div class="intg-body">
          <div class="intg-name">${NAMES[key]}</div>
          <div class="intg-status ${cls}">${escapeHtml(it.status || '')}</div>
          ${it.detail ? `<div class="intg-detail">${escapeHtml(it.detail)}</div>` : ''}
          ${it.meta ? `<div class="intg-detail">${escapeHtml(it.meta)}</div>` : ''}
        </div>
      </div>`;
    }).join('');
  } catch (e) {
    list.innerHTML = `<div class="intg-loading">Status nicht abrufbar: ${escapeHtml(e.message || 'Fehler')}</div>`;
  } finally { btn?.classList.remove('spin'); }
}
document.getElementById('integrations-refresh')?.addEventListener('click', loadIntegrations);

// ==================== BENACHRICHTIGUNGS-ROUTING ====================
const NOTIFY_KEYS = { notify_request_email: false, notify_request_discord: true, notify_review_email: false, notify_review_discord: false, notify_message_email: false, notify_message_discord: false };
async function loadNotifyRouting() {
  try {
    const s = await api('/settings');
    Object.entries(NOTIFY_KEYS).forEach(([k, def]) => {
      const el = document.getElementById(k); if (!el) return;
      const v = s[k];
      el.checked = (v === undefined || v === null || v === '') ? def : v === 'true';
    });
  } catch (e) { console.error('Routing laden fehlgeschlagen:', e); }
}
document.getElementById('save-notify-btn')?.addEventListener('click', async () => {
  const body = {};
  Object.keys(NOTIFY_KEYS).forEach(k => { const el = document.getElementById(k); if (el) body[k] = el.checked ? 'true' : 'false'; });
  try { await api('/settings', { method: 'POST', body }); showToast('Benachrichtigungs-Routing gespeichert', 'success'); }
  catch (e) { showToast(e.message || 'Speichern fehlgeschlagen', 'error'); }
});

// ==================== ZWEI-FAKTOR (2FA) ====================
async function load2faStatus() {
  try {
    const d = await api('/2fa/status');
    const on = !!d.enabled;
    const badge = document.getElementById('twofa-badge');
    if (badge) { badge.textContent = on ? 'An' : 'Aus'; badge.className = 'set-badge ' + (on ? 'on' : 'off'); }
    const show = (id, v) => { const el = document.getElementById(id); if (el) el.style.display = v ? 'block' : 'none'; };
    show('twofa-off', !on); show('twofa-on', on); show('twofa-setup', false); show('twofa-backup', false);
  } catch (e) { console.error('2FA-Status:', e); }
}
document.getElementById('twofa-setup-btn')?.addEventListener('click', async () => {
  try {
    const d = await api('/2fa/setup', { method: 'POST' });
    document.getElementById('twofa-qr-img').src = d.qr;
    document.getElementById('twofa-secret').textContent = d.secret;
    document.getElementById('twofa-off').style.display = 'none';
    document.getElementById('twofa-setup').style.display = 'block';
  } catch (e) { showToast('Setup fehlgeschlagen', 'error'); }
});
document.getElementById('twofa-cancel-btn')?.addEventListener('click', load2faStatus);
document.getElementById('twofa-enable-btn')?.addEventListener('click', async () => {
  const code = document.getElementById('twofa-code').value;
  try {
    const d = await api('/2fa/enable', { method: 'POST', body: { code } });
    document.getElementById('twofa-setup').style.display = 'none';
    document.getElementById('twofa-codes').innerHTML = (d.backupCodes || []).map(c => `<code>${escapeHtml(c)}</code>`).join('');
    document.getElementById('twofa-backup').style.display = 'block';
    const badge = document.getElementById('twofa-badge');
    badge.textContent = 'An'; badge.className = 'set-badge on';
    document.getElementById('twofa-on').style.display = 'block';
    showToast('2FA aktiviert', 'success');
  } catch (e) { showToast(e.message || 'Code ungültig', 'error'); }
});
document.getElementById('twofa-disable-btn')?.addEventListener('click', async () => {
  const password = prompt('Zur Bestätigung dein Admin-Passwort eingeben:');
  if (!password) return;
  try { await api('/2fa/disable', { method: 'POST', body: { password } }); showToast('2FA deaktiviert', 'success'); load2faStatus(); }
  catch (e) { showToast(e.message || 'Passwort falsch', 'error'); }
});

// ==================== BACKUP-AUTOMATIK ====================
async function loadBackupAuto() {
  try {
    const s = await api('/settings');
    const on = s.backup_auto_enabled === 'true';
    const en = document.getElementById('backup-auto-enabled'); if (en) en.checked = on;
    const iv = document.getElementById('backup-interval'); if (iv) iv.value = s.backup_interval || 'daily';
    const kp = document.getElementById('backup-keep'); if (kp) kp.value = s.backup_keep || '7';
    const last = document.getElementById('backup-last'); if (last) last.textContent = s.backup_last ? new Date(s.backup_last).toLocaleString('de-DE') : '—';
    const badge = document.getElementById('backup-auto-badge');
    if (badge) { badge.textContent = on ? 'An' : 'Aus'; badge.className = 'set-badge ' + (on ? 'on' : 'off'); }
  } catch (e) { console.error('Backup-Automatik laden:', e); }
}
document.getElementById('save-backup-auto-btn')?.addEventListener('click', async () => {
  const body = {
    backup_auto_enabled: document.getElementById('backup-auto-enabled').checked ? 'true' : 'false',
    backup_interval: document.getElementById('backup-interval').value,
    backup_keep: String(parseInt(document.getElementById('backup-keep').value, 10) || 7)
  };
  try { await api('/settings', { method: 'POST', body }); showToast('Backup-Automatik gespeichert', 'success'); loadBackupAuto(); }
  catch (e) { showToast(e.message || 'Speichern fehlgeschlagen', 'error'); }
});

// ==================== SETTINGS-GRUPPEN (Sub-Navigation) ====================
const SET_GROUP = { 'System': 'allgemein', 'Stammdaten': 'stammdaten', 'Sicherheit': 'sicherheit', 'Benachrichtigungen': 'benachrichtigungen', 'Kommunikation': 'benachrichtigungen', 'Integrationen': 'integrationen', 'Daten': 'daten' };
let settingsGroupsInit = false;
function initSettingsGroups() {
  document.querySelectorAll('#section-settings .set-card').forEach(card => {
    const eb = card.querySelector('.set-eyebrow');
    const g = eb ? SET_GROUP[eb.textContent.trim()] : null;
    if (g) card.setAttribute('data-group', g);
  });
  if (!settingsGroupsInit) {
    document.querySelectorAll('#section-settings .set-nav-btn').forEach(b => b.addEventListener('click', () => showSettingsGroup(b.dataset.group)));
    settingsGroupsInit = true;
  }
  const active = document.querySelector('#section-settings .set-nav-btn.active');
  showSettingsGroup(active ? active.dataset.group : 'allgemein');
}
function showSettingsGroup(group) {
  document.querySelectorAll('#section-settings .set-nav-btn').forEach(b => b.classList.toggle('active', b.dataset.group === group));
  document.querySelectorAll('#section-settings .set-card[data-group], #section-settings .set-pane[data-group]').forEach(c => c.classList.toggle('show', c.dataset.group === group));
}

// ==================== ANALYTICS ====================
let anCharts = {};
async function loadAnalytics() {
  if (typeof Chart === 'undefined') return;
  try {
    const d = await api('/admin/analytics');
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('an-conversion', (d.conversion?.rate || 0) + '%');
    set('an-conversion-sub', `${d.conversion?.completed || 0} von ${d.conversion?.total || 0} abgeschlossen`);
    set('an-total', d.conversion?.total || 0);
    set('an-response', (d.avgResponseTimeHours || 0) + ' Std');
    const totalRev = (d.revenuePerMonth || []).reduce((s, m) => s + (m.revenue || 0), 0);
    set('an-revenue', totalRev.toLocaleString('de-DE') + ' €');

    const css = getComputedStyle(document.documentElement);
    const grid = css.getPropertyValue('--line').trim();
    const label = css.getPropertyValue('--muted').trim();
    const axis = { ticks: { color: label, font: { size: 10 } }, grid: { color: grid } };
    const barOpts = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ...axis, grid: { display: false } }, y: { ...axis, beginAtZero: true } } };
    const mkBar = (id, labels, data, color) => {
      const c = document.getElementById(id); if (!c) return;
      if (anCharts[id]) anCharts[id].destroy();
      anCharts[id] = new Chart(c, { type: 'bar', data: { labels, datasets: [{ data, backgroundColor: color, borderRadius: 6, maxBarThickness: 40 }] }, options: barOpts });
    };
    const mkDonut = (id, labels, data) => {
      const c = document.getElementById(id); if (!c) return;
      if (anCharts[id]) anCharts[id].destroy();
      const empty = data.reduce((a, b) => a + b, 0) === 0;
      anCharts[id] = new Chart(c, { type: 'doughnut', data: { labels, datasets: [{ data: empty ? [1] : data, backgroundColor: empty ? [grid] : [css.getPropertyValue('--accent').trim(), '#12a574', '#e09a2b', '#9b72e0', '#e0606b', '#2bb3a3'], borderWidth: 0, hoverOffset: 6 }] }, options: { responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom', labels: { color: label, font: { size: 11 }, padding: 12, boxWidth: 12 } }, tooltip: { enabled: !empty } } } });
    };
    const mo = a => (a || []).map(m => m.month);
    mkBar('an-requests-chart', mo(d.requestsPerMonth), (d.requestsPerMonth || []).map(m => m.count), '#8b99ff');
    mkBar('an-revenue-chart', mo(d.revenuePerMonth), (d.revenuePerMonth || []).map(m => m.revenue || 0), '#46d3a2');
    mkDonut('an-types-chart', (d.projectTypes || []).map(t => t.project_type || '–'), (d.projectTypes || []).map(t => t.count));
    mkDonut('an-status-chart', (d.statusDistribution || []).map(s => s.status || '–'), (d.statusDistribution || []).map(s => s.count));

    const cust = document.getElementById('an-customers');
    if (cust) {
      cust.innerHTML = (d.topCustomers || []).filter(c => c.email).map(c =>
        `<div class="an-cust-row"><div class="an-cust-name">${escapeHtml(c.name || c.email)}${c.company ? ` <small>${escapeHtml(c.company)}</small>` : ''}</div><div class="an-cust-stat"><b>${c.request_count}</b> Anfragen · ${c.completed_count} fertig</div></div>`
      ).join('') || '<div class="intg-loading">Noch keine Kunden.</div>';
    }
  } catch (e) { console.error('Analytics laden:', e); }
}

// ==================== TERMINBUCHUNGEN ====================
async function loadBookings() {
  const el = document.getElementById('bookings-list');
  if (!el) return;
  try {
    const rows = await api('/admin/bookings');
    const badge = document.getElementById('booking-badge');
    const neu = rows.filter(b => b.status === 'neu').length;
    if (badge) { if (neu > 0) { badge.textContent = neu; badge.classList.remove('hidden'); } else badge.classList.add('hidden'); }
    if (!rows.length) { el.innerHTML = '<div class="empty-state"><svg class="ic"><use href="#fa-calendar"></use></svg><h3>Keine Buchungen</h3><p>Erstgespräch-Buchungen von der Website erscheinen hier.</p></div>'; return; }
    const STAT = ['neu', 'bestätigt', 'erledigt', 'abgelehnt'];
    el.innerHTML = rows.map(b => `<div class="bk-item">
      <div class="bk-item-main">
        <div class="bk-item-when"><b>${escapeHtml(b.date)}</b> · ${escapeHtml(b.time_slot)} Uhr</div>
        <div class="bk-item-who">${escapeHtml(b.name)} · <a href="mailto:${escapeHtml(b.email)}">${escapeHtml(b.email)}</a></div>
        ${b.message ? `<div class="bk-item-msg">${escapeHtml(b.message)}</div>` : ''}
      </div>
      <div class="bk-item-actions">
        <select class="bk-item-status" onchange="updateBooking(${b.id}, this.value)">${STAT.map(s => `<option value="${s}"${b.status === s ? ' selected' : ''}>${s}</option>`).join('')}</select>
        <button class="btn-icon danger" onclick="deleteBooking(${b.id})" title="Löschen"><svg class="ic"><use href="#fa-trash"></use></svg></button>
      </div>
    </div>`).join('');
  } catch (e) { el.innerHTML = '<div class="empty-state">Buchungen nicht abrufbar.</div>'; }
}
async function updateBooking(id, status) { try { await api('/admin/bookings/' + id, { method: 'PUT', body: { status } }); showToast('Status aktualisiert', 'success'); loadBookings(); } catch (e) { showToast('Fehler', 'error'); } }
async function deleteBooking(id) { if (!confirm('Diese Buchung löschen?')) return; try { await api('/admin/bookings/' + id, { method: 'DELETE' }); showToast('Gelöscht', 'success'); loadBookings(); } catch (e) { showToast('Fehler', 'error'); } }

// ==================== SALES-KANBAN ====================
const KB_COLS = [
  { status: 'new', label: 'Neu' },
  { status: 'in_progress', label: 'In Bearbeitung' },
  { status: 'waiting', label: 'Warte auf Kunde' },
  { status: 'completed', label: 'Abgeschlossen' }
];
const KB_TYPE = { 'webdesign': 'Webdesign', 'custom-app': 'Custom App', 'discord-bot': 'Discord-Bot', 'linux-setup': 'Linux-Setup' };
let _kbRequests = [];
function renderRequestsBoard(requests) {
  _kbRequests = requests || [];
  const board = document.getElementById('requests-board');
  if (!board) return;
  board.innerHTML = KB_COLS.map(col => {
    const items = _kbRequests.filter(r => (r.status || 'new') === col.status);
    return `<div class="kb-col" data-status="${col.status}">
      <div class="kb-col-head"><span>${col.label}</span><span class="kb-count">${items.length}</span></div>
      ${items.length ? items.map(r => `<div class="kb-card" draggable="true" data-id="${r.id}" onclick="openRequestDetail(${r.id})">
        <div class="kb-card-type">${escapeHtml(KB_TYPE[r.project_type] || r.project_type || 'Projekt')}</div>
        <div class="kb-card-name">${escapeHtml(r.customer_name || r.email || ('Anfrage #' + r.id))}${r.unread ? ` <span class="unread-pill">${r.unread} neu</span>` : ''}</div>
        <div class="kb-card-meta">${escapeHtml(r.budget || '')}${r.created_at ? ' · ' + new Date(r.created_at).toLocaleDateString('de-DE') : ''}</div>
      </div>`).join('') : '<div class="kb-empty">–</div>'}
    </div>`;
  }).join('');
  bindKanbanDnD();
}
let _kbDragId = null;
function bindKanbanDnD() {
  document.querySelectorAll('.kb-card').forEach(card => {
    card.addEventListener('dragstart', e => { _kbDragId = card.dataset.id; card.classList.add('dragging'); });
    card.addEventListener('dragend', () => card.classList.remove('dragging'));
  });
  document.querySelectorAll('.kb-col').forEach(col => {
    col.addEventListener('dragover', e => { e.preventDefault(); col.classList.add('drag-over'); });
    col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
    col.addEventListener('drop', async e => {
      e.preventDefault(); col.classList.remove('drag-over');
      const newStatus = col.dataset.status;
      const id = _kbDragId; _kbDragId = null;
      const req = _kbRequests.find(r => String(r.id) === String(id));
      if (!req || req.status === newStatus) return;
      const old = req.status; req.status = newStatus;
      renderRequestsBoard(_kbRequests);
      try { await api('/admin/requests/' + id, { method: 'PUT', body: { status: newStatus } }); showToast('Status aktualisiert', 'success'); }
      catch (err) { req.status = old; renderRequestsBoard(_kbRequests); showToast('Update fehlgeschlagen', 'error'); }
    });
  });
}
document.querySelectorAll('#section-requests .vt-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#section-requests .vt-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const board = document.getElementById('requests-board');
    const list = document.getElementById('requests-list');
    const isBoard = btn.dataset.view === 'board';
    if (board) board.style.display = isBoard ? 'grid' : 'none';
    if (list) list.style.display = isBoard ? 'none' : 'flex';
  });
});

// ==================== LOGIN-HISTORIE ====================
async function loadLoginHistory() {
  const el = document.getElementById('login-history');
  if (!el) return;
  try {
    const rows = await api('/admin/login-history');
    if (!rows.length) { el.innerHTML = '<div class="intg-loading">Noch keine Anmeldungen.</div>'; return; }
    el.innerHTML = rows.map(r => {
      const cls = r.success ? 'ok' : 'bad';
      const ua = (r.user_agent || '').slice(0, 60);
      return `<div class="lhist-row"><span class="lhist-dot ${cls}"></span><span class="lhist-ts">${escapeHtml(r.ts || '')}</span><span class="lhist-note">${escapeHtml(r.note || '')} · <span style="color:var(--text-muted)">${escapeHtml(ua)}</span></span><span class="lhist-ip">${escapeHtml(r.ip || '')}</span></div>`;
    }).join('');
  } catch (e) { el.innerHTML = '<div class="intg-loading">Historie nicht abrufbar.</div>'; }
}

// ==================== EMAIL SETTINGS ====================
async function loadEmailSettings() {
  try {
    const settings = await api('/settings');

    document.getElementById('email-enabled').checked = settings.email_enabled === 'true';
    document.getElementById('smtp-host').value = settings.smtp_host || '';
    document.getElementById('smtp-port').value = settings.smtp_port || '587';
    document.getElementById('smtp-user').value = settings.smtp_user || '';
    document.getElementById('smtp-pass').value = settings.smtp_pass || '';
    document.getElementById('smtp-from-name').value = settings.smtp_from_name || '';
    document.getElementById('smtp-from').value = settings.smtp_from || '';

    document.getElementById('notify-new-message').checked = settings.notify_new_message !== 'false';
    document.getElementById('notify-new-request').checked = settings.notify_new_request !== 'false';
    document.getElementById('notify-status-change').checked = settings.notify_status_change !== 'false';
    document.getElementById('notify-deadline-reminder').checked = settings.notify_deadline_reminder === 'true';

    toggleEmailSettings();
  } catch (e) {
    // Settings not found, use defaults
    toggleEmailSettings();
  }
}

function toggleEmailSettings() {
  const enabled = document.getElementById('email-enabled')?.checked;
  const container = document.getElementById('email-settings-container');
  if (container) {
    container.style.opacity = enabled ? '1' : '0.5';
    container.style.pointerEvents = enabled ? 'auto' : 'none';
  }
}

document.getElementById('email-enabled')?.addEventListener('change', toggleEmailSettings);

document.getElementById('save-email-settings-btn')?.addEventListener('click', async () => {
  const emailSettings = {
    email_enabled: document.getElementById('email-enabled').checked.toString(),
    smtp_host: document.getElementById('smtp-host').value,
    smtp_port: document.getElementById('smtp-port').value,
    smtp_user: document.getElementById('smtp-user').value,
    smtp_pass: document.getElementById('smtp-pass').value,
    smtp_from_name: document.getElementById('smtp-from-name').value,
    smtp_from: document.getElementById('smtp-from').value,
    notify_new_message: document.getElementById('notify-new-message').checked.toString(),
    notify_new_request: document.getElementById('notify-new-request').checked.toString(),
    notify_status_change: document.getElementById('notify-status-change').checked.toString(),
    notify_deadline_reminder: document.getElementById('notify-deadline-reminder').checked.toString()
  };

  try {
    await api('/settings', {
      method: 'POST',
      body: emailSettings
    });
    showToast('E-Mail-Einstellungen gespeichert!', 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
});

document.getElementById('test-email-btn')?.addEventListener('click', async () => {
  const smtpUser = document.getElementById('smtp-user').value;
  if (!smtpUser) {
    showToast('Bitte zuerst E-Mail-Adresse eingeben', 'warning');
    return;
  }

  try {
    await api('/email/test', {
      method: 'POST',
      body: { to: smtpUser }
    });
    showToast('Test-E-Mail wurde gesendet!', 'success');
  } catch (e) {
    showToast(e.message || 'Fehler beim Senden der Test-E-Mail', 'error');
  }
});

// ==================== CALENDAR ====================
let calendarDate = new Date();
let calendarDeadlines = [];

async function initCalendar() {
  await loadCalendarDeadlines();
  renderCalendar();
  renderUpcomingDeadlines();

  // Event listeners
  document.getElementById('calendar-prev')?.addEventListener('click', () => {
    calendarDate.setMonth(calendarDate.getMonth() - 1);
    renderCalendar();
  });

  document.getElementById('calendar-next')?.addEventListener('click', () => {
    calendarDate.setMonth(calendarDate.getMonth() + 1);
    renderCalendar();
  });

  document.getElementById('calendar-today-btn')?.addEventListener('click', () => {
    calendarDate = new Date();
    renderCalendar();
  });
}

async function loadCalendarDeadlines() {
  try {
    const requests = await api('/admin/requests');
    calendarDeadlines = requests
      .filter(r => r.deadline && r.status !== 'completed' && r.status !== 'cancelled')
      .map(r => ({
        id: r.id,
        date: r.deadline,
        title: getProjectTypeLabel(r.project_type),
        email: r.email,
        status: r.status,
        progress: r.progress || 0
      }));
  } catch (e) {
    console.error('Error loading deadlines:', e);
    calendarDeadlines = [];
  }
}

function renderCalendar() {
  const grid = document.getElementById('calendar-grid');
  if (!grid) return;

  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();

  // Update header
  const monthNames = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
                      'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  document.getElementById('calendar-month-year').textContent = `${monthNames[month]} ${year}`;

  // Calculate calendar days
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDate = new Date(firstDay);

  // Adjust to start from Monday (0 = Monday, 6 = Sunday)
  const dayOfWeek = firstDay.getDay();
  const daysToSubtract = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  startDate.setDate(startDate.getDate() - daysToSubtract);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let html = '';
  const currentDate = new Date(startDate);

  // Generate 6 weeks of days
  for (let week = 0; week < 6; week++) {
    for (let day = 0; day < 7; day++) {
      const dateStr = currentDate.toISOString().split('T')[0];
      const isToday = currentDate.getTime() === today.getTime();
      const isOtherMonth = currentDate.getMonth() !== month;
      const isWeekend = day >= 5;

      // Find events for this day
      const dayEvents = calendarDeadlines.filter(d => d.date === dateStr);

      let classes = ['calendar-day'];
      if (isToday) classes.push('today');
      if (isOtherMonth) classes.push('other-month');
      if (isWeekend) classes.push('weekend');

      html += `
        <div class="${classes.join(' ')}" data-date="${dateStr}">
          <div class="day-number">${currentDate.getDate()}</div>
          <div class="day-events">
            ${dayEvents.slice(0, 2).map(event => {
              const eventDate = new Date(event.date);
              let eventClass = '';
              const daysUntil = Math.ceil((eventDate - today) / (1000 * 60 * 60 * 24));
              if (daysUntil < 0) eventClass = 'danger';
              else if (daysUntil <= 3) eventClass = 'warning';
              return `<div class="day-event ${eventClass}" title="${escapeHtml(event.title)}">${escapeHtml(event.title)}</div>`;
            }).join('')}
            ${dayEvents.length > 2 ? `<div class="day-more">+${dayEvents.length - 2} mehr</div>` : ''}
          </div>
        </div>
      `;

      currentDate.setDate(currentDate.getDate() + 1);
    }
  }

  grid.innerHTML = html;

  // Add click handlers to days
  grid.querySelectorAll('.calendar-day').forEach(dayEl => {
    dayEl.addEventListener('click', () => {
      const date = dayEl.dataset.date;
      const events = calendarDeadlines.filter(d => d.date === date);
      if (events.length > 0) {
        // Navigate to first event's request
        openRequestDetail(events[0].id);
      }
    });
  });
}

function renderUpcomingDeadlines() {
  const container = document.getElementById('upcoming-deadlines-list');
  if (!container) return;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Sort by date and filter future/recent deadlines
  const upcoming = [...calendarDeadlines]
    .map(d => {
      const deadlineDate = new Date(d.date);
      const daysUntil = Math.ceil((deadlineDate - today) / (1000 * 60 * 60 * 24));
      return { ...d, daysUntil, deadlineDate };
    })
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .slice(0, 10);

  if (upcoming.length === 0) {
    container.innerHTML = `
      <div class="empty-deadlines">
        <svg class="ic"><use href="#fa-calendar-check"></use></svg>
        <p>Keine anstehenden Deadlines</p>
      </div>
    `;
    return;
  }

  const monthNames = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun',
                      'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

  container.innerHTML = upcoming.map(deadline => {
    let itemClass = '';
    let statusClass = '';
    let statusText = '';

    if (deadline.daysUntil < 0) {
      itemClass = 'overdue';
      statusClass = 'overdue';
      statusText = `${Math.abs(deadline.daysUntil)} Tage überfällig`;
    } else if (deadline.daysUntil === 0) {
      itemClass = 'soon';
      statusClass = 'soon';
      statusText = 'Heute fällig';
    } else if (deadline.daysUntil <= 3) {
      itemClass = 'soon';
      statusClass = 'soon';
      statusText = `In ${deadline.daysUntil} Tag${deadline.daysUntil > 1 ? 'en' : ''}`;
    } else {
      statusClass = 'upcoming';
      statusText = `In ${deadline.daysUntil} Tagen`;
    }

    return `
      <div class="deadline-item ${itemClass}" onclick="openRequestDetail(${deadline.id})">
        <div class="deadline-date">
          <span class="day">${deadline.deadlineDate.getDate()}</span>
          <span class="month">${monthNames[deadline.deadlineDate.getMonth()]}</span>
        </div>
        <div class="deadline-info">
          <h4>${escapeHtml(deadline.title)}</h4>
          <p>${escapeHtml(deadline.email)}</p>
        </div>
        <span class="deadline-status ${statusClass}">${statusText}</span>
      </div>
    `;
  }).join('');
}

// ==================== MESSAGE TEMPLATES ====================
let allTemplates = [];

async function loadTemplates() {
  try {
    allTemplates = await api('/admin/templates');
    renderTemplates(allTemplates);
    updateTemplateStats(allTemplates);
  } catch (e) {
    console.error('Error loading templates:', e);
    const container = document.getElementById('templates-list');
    if (container) {
      container.innerHTML = `
        <div class="empty-state">
          <svg class="ic"><use href="#fa-file-alt"></use></svg>
          <h3>Keine Vorlagen vorhanden</h3>
          <p>Erstelle Vorlagen für häufige Nachrichtenantworten.</p>
        </div>
      `;
    }
  }
}

function updateTemplateStats(templates) {
  const totalEl = document.getElementById('total-templates');
  if (totalEl) totalEl.textContent = templates.length;

  const categories = [...new Set(templates.map(t => t.category))];
  const catEl = document.getElementById('template-categories');
  if (catEl) catEl.textContent = categories.length;
}

// Platzhalter in Vorlagen lesbar als Pills darstellen (statt {{KUNDE_NAME}})
const TPL_VARS = { KUNDE_NAME:'Kundenname', ANFRAGE_ID:'Anfrage-ID', PROJEKT_TYP:'Projekttyp', PROJEKT_BUDGET:'Budget', PROJEKT_ZEITRAHMEN:'Zeitrahmen', PROJEKT_BESCHREIBUNG:'Beschreibung', DEADLINE:'Deadline', PROJEKT_STATUS:'Status', PROJEKT_FORTSCHRITT:'Fortschritt', DATUM:'Datum' };
function tplLabel(n){ return TPL_VARS[n] || n.toLowerCase().replace(/_/g,' ').replace(/\b\w/g, c => c.toUpperCase()); }
function formatTemplateText(text){
  const s = escapeHtml((text || '').replace(/\s+/g, ' ').trim());
  return s.replace(/\{\{\{?([A-Z_]+)\}?\}\}/g, (m, n) => `<span class="tpl-var">${tplLabel(n)}</span>`);
}

function renderTemplates(templates) {
  const container = document.getElementById('templates-list');
  if (!container) return;

  if (templates.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg class="ic"><use href="#fa-file-alt"></use></svg>
        <h3>Keine Vorlagen vorhanden</h3>
        <p>Erstelle Vorlagen für häufige Nachrichtenantworten.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = templates.map(template => `
    <div class="template-card" data-template-id="${template.id}">
      <div class="template-header">
        <h4>${escapeHtml(template.name)}</h4>
        <span class="template-category">${escapeHtml(template.category || 'Allgemein')}</span>
      </div>
      ${template.subject ? `<div class="template-subject"><strong>Betreff:</strong> ${formatTemplateText(template.subject)}</div>` : ''}
      <div class="template-preview">${formatTemplateText(template.content)}</div>
      <div class="template-actions">
        <button class="btn btn-small btn-primary" onclick="copyTemplate(${template.id})">
          <svg class="ic"><use href="#fa-copy"></use></svg> Kopieren
        </button>
        <button class="btn btn-small btn-secondary" onclick="editTemplate(${template.id})">
          <svg class="ic"><use href="#fa-edit"></use></svg> Bearbeiten
        </button>
        <button class="btn btn-small btn-danger" onclick="deleteTemplate(${template.id})">
          <svg class="ic"><use href="#fa-trash"></use></svg>
        </button>
      </div>
    </div>
  `).join('');
}

function copyTemplate(id) {
  const template = allTemplates.find(t => t.id === id);
  if (template) {
    navigator.clipboard.writeText(template.content);
    showToast('Vorlage in Zwischenablage kopiert!', 'success');
  }
}

function openNewTemplateModal() {
  document.getElementById('template-modal-title').textContent = 'Neue Vorlage';
  document.getElementById('template-id').value = '';
  document.getElementById('template-name').value = '';
  document.getElementById('template-subject').value = '';
  document.getElementById('template-category').value = 'general';
  document.getElementById('template-content').value = '';
  document.getElementById('template-modal').classList.add('active');
}

async function editTemplate(id) {
  const template = allTemplates.find(t => t.id === id);
  if (!template) return;

  document.getElementById('template-modal-title').textContent = 'Vorlage bearbeiten';
  document.getElementById('template-id').value = template.id;
  document.getElementById('template-name').value = template.name;
  document.getElementById('template-subject').value = template.subject || '';
  document.getElementById('template-category').value = template.category || 'general';
  document.getElementById('template-content').value = template.content;
  document.getElementById('template-modal').classList.add('active');
}

async function saveTemplate() {
  const id = document.getElementById('template-id').value;
  const name = document.getElementById('template-name').value.trim();
  const subject = document.getElementById('template-subject').value.trim();
  const category = document.getElementById('template-category').value;
  const content = document.getElementById('template-content').value.trim();

  if (!name || !content) {
    showToast('Bitte Name und Inhalt eingeben', 'warning');
    return;
  }

  try {
    if (id) {
      await api(`/admin/templates/${id}`, {
        method: 'PUT',
        body: { name, subject, category, content }
      });
      showToast('Vorlage aktualisiert!', 'success');
    } else {
      await api('/admin/templates', {
        method: 'POST',
        body: { name, subject, category, content }
      });
      showToast('Vorlage erstellt!', 'success');
    }

    document.getElementById('template-modal').classList.remove('active');
    loadTemplates();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function deleteTemplate(id) {
  if (!confirm('Möchtest du diese Vorlage wirklich löschen?')) return;

  try {
    await api(`/admin/templates/${id}`, { method: 'DELETE' });
    showToast('Vorlage gelöscht!', 'success');
    loadTemplates();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

// Template modal event listeners
document.getElementById('add-template-btn')?.addEventListener('click', openNewTemplateModal);
document.getElementById('save-template-btn')?.addEventListener('click', saveTemplate);
document.querySelector('#template-modal .modal-close')?.addEventListener('click', () => {
  document.getElementById('template-modal').classList.remove('active');
});
document.getElementById('template-modal')?.addEventListener('click', (e) => {
  if (e.target.id === 'template-modal') {
    document.getElementById('template-modal').classList.remove('active');
  }
});

// Initialize Reviews/Templates/FAQ sections when navigation clicked
document.querySelectorAll('.nav-item[data-section]').forEach(item => {
  const existingHandler = item._sectionHandler;
  item.addEventListener('click', () => {
    if (item.dataset.section === 'templates') {
      loadTemplates();
    }
    if (item.dataset.section === 'contracts') {
      loadContractTemplates();
      loadContracts();
    }
    if (item.dataset.section === 'skills') {
      loadSkills();
    }
  });
});

// ==================== CONTRACT TEMPLATES ====================
let allContractTemplates = [];
let allContracts = [];

async function loadContractTemplates() {
  try {
    allContractTemplates = await api('/admin/contract-templates');
    renderContractTemplates(allContractTemplates);
    document.getElementById('total-contract-templates').textContent = allContractTemplates.length;
  } catch (e) {
    console.error('Error loading contract templates:', e);
  }
}

function renderContractTemplates(templates) {
  const container = document.getElementById('contract-templates-list');
  if (!container) return;

  if (templates.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg class="ic"><use href="#fa-file-alt"></use></svg>
        <h3>Keine Vertragsvorlagen vorhanden</h3>
        <p>Erstelle eine Vorlage um Verträge zu generieren.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = templates.map(template => `
    <div class="template-card" data-template-id="${template.id}">
      <div class="template-header">
        <h4>${escapeHtml(template.name)}</h4>
        <span class="template-category">${escapeHtml(template.type || 'Standard')}</span>
      </div>
      <p class="template-preview">${escapeHtml(template.content.substring(0, 200))}${template.content.length > 200 ? '...' : ''}</p>
      <div class="template-actions">
        <button class="btn btn-small btn-primary" onclick="openGenerateContractModal(${template.id})">
          <svg class="ic"><use href="#fa-file-signature"></use></svg> Generieren
        </button>
        <button class="btn btn-small btn-secondary" onclick="editContractTemplate(${template.id})">
          <svg class="ic"><use href="#fa-edit"></use></svg> Bearbeiten
        </button>
        <button class="btn btn-small btn-danger" onclick="deleteContractTemplate(${template.id})">
          <svg class="ic"><use href="#fa-trash"></use></svg>
        </button>
      </div>
    </div>
  `).join('');
}

async function loadContracts() {
  try {
    allContracts = await api('/admin/contracts');
    renderContracts(allContracts);
    updateContractStats(allContracts);
  } catch (e) {
    console.error('Error loading contracts:', e);
  }
}

function updateContractStats(contracts) {
  document.getElementById('total-contracts').textContent = contracts.length;
  document.getElementById('draft-contracts').textContent = contracts.filter(c => c.status === 'draft').length;
  document.getElementById('signed-contracts').textContent = contracts.filter(c => c.status === 'signed').length;
}

function renderContracts(contracts) {
  const container = document.getElementById('contracts-list');
  if (!container) return;

  if (contracts.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg class="ic"><use href="#fa-file-signature"></use></svg>
        <h3>Keine Verträge vorhanden</h3>
        <p>Generiere einen Vertrag aus einer Vorlage.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = contracts.map(contract => {
    const statusLabels = {
      'draft': 'Entwurf',
      'sent': 'Gesendet',
      'signed': 'Unterschrieben',
      'cancelled': 'Storniert'
    };

    return `
      <div class="contract-card">
        <div class="contract-header">
          <h4>${escapeHtml(contract.contract_number)}</h4>
          <span class="badge ${contract.status}">${statusLabels[contract.status] || contract.status}</span>
        </div>
        <div class="contract-info">
          <p><svg class="ic"><use href="#fa-user"></use></svg> ${escapeHtml(contract.customer_name || 'Unbekannt')}</p>
          <p><svg class="ic"><use href="#fa-calendar"></use></svg> ${formatDate(contract.created_at)}</p>
        </div>
        <div class="contract-actions">
          <select onchange="updateContractStatus(${contract.id}, this.value)" class="status-select">
            <option value="draft" ${contract.status === 'draft' ? 'selected' : ''}>Entwurf</option>
            <option value="sent" ${contract.status === 'sent' ? 'selected' : ''}>Gesendet</option>
            <option value="signed" ${contract.status === 'signed' ? 'selected' : ''}>Unterschrieben</option>
            <option value="cancelled" ${contract.status === 'cancelled' ? 'selected' : ''}>Storniert</option>
          </select>
          <button class="btn btn-small btn-secondary" onclick="viewContract(${contract.id})">
            <svg class="ic"><use href="#fa-eye"></use></svg>
          </button>
          <button class="btn btn-small btn-danger" onclick="deleteContract(${contract.id})">
            <svg class="ic"><use href="#fa-trash"></use></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function openNewContractTemplateModal() {
  document.getElementById('contract-template-modal-title').textContent = 'Neue Vertragsvorlage';
  document.getElementById('contract-template-id').value = '';
  document.getElementById('contract-template-name').value = '';
  document.getElementById('contract-template-type').value = 'standard';
  document.getElementById('contract-template-content').value = getDefaultContractTemplate();
  document.getElementById('contract-template-modal').classList.add('active');
}

function getDefaultContractTemplate() {
  return `DIENSTLEISTUNGSVERTRAG
Vertragsnummer: {{VERTRAGSNUMMER}}
Datum: {{DATUM}}

ZWISCHEN

{{ANBIETER_NAME}}
(nachfolgend "Auftragnehmer")

UND

{{KUNDE_NAME}}
{{KUNDE_FIRMA}}
E-Mail: {{KUNDE_EMAIL}}
(nachfolgend "Auftraggeber")

§1 VERTRAGSGEGENSTAND
Der Auftragnehmer erbringt folgende Leistungen:
Projektart: {{PROJEKT_TYP}}
Beschreibung: {{PROJEKT_BESCHREIBUNG}}

§2 VERGÜTUNG
Budget: {{PROJEKT_BUDGET}}
Die Zahlung erfolgt nach Vereinbarung.

§3 ZEITRAHMEN
Geplanter Zeitrahmen: {{PROJEKT_ZEITRAHMEN}}

§4 GEHEIMHALTUNG
Beide Parteien verpflichten sich zur Vertraulichkeit bezüglich aller im Rahmen dieses Vertrags erlangten Informationen.

§5 SCHLUSSBESTIMMUNGEN
Änderungen dieses Vertrages bedürfen der Schriftform.

_______________________          _______________________
Auftragnehmer                    Auftraggeber
{{ANBIETER_NAME}}                {{KUNDE_NAME}}`;
}

async function editContractTemplate(id) {
  const template = allContractTemplates.find(t => t.id === id);
  if (!template) return;

  document.getElementById('contract-template-modal-title').textContent = 'Vorlage bearbeiten';
  document.getElementById('contract-template-id').value = template.id;
  document.getElementById('contract-template-name').value = template.name;
  document.getElementById('contract-template-type').value = template.type || 'standard';
  document.getElementById('contract-template-content').value = template.content;
  document.getElementById('contract-template-modal').classList.add('active');
}

async function saveContractTemplate() {
  const id = document.getElementById('contract-template-id').value;
  const name = document.getElementById('contract-template-name').value.trim();
  const type = document.getElementById('contract-template-type').value;
  const content = document.getElementById('contract-template-content').value.trim();

  if (!name || !content) {
    showToast('Bitte Name und Inhalt eingeben', 'warning');
    return;
  }

  try {
    if (id) {
      await api(`/admin/contract-templates/${id}`, {
        method: 'PUT',
        body: { name, type, content }
      });
      showToast('Vorlage aktualisiert!', 'success');
    } else {
      await api('/admin/contract-templates', {
        method: 'POST',
        body: { name, type, content }
      });
      showToast('Vorlage erstellt!', 'success');
    }

    document.getElementById('contract-template-modal').classList.remove('active');
    loadContractTemplates();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function deleteContractTemplate(id) {
  if (!confirm('Möchtest du diese Vorlage wirklich löschen?')) return;

  try {
    await api(`/admin/contract-templates/${id}`, { method: 'DELETE' });
    showToast('Vorlage gelöscht!', 'success');
    loadContractTemplates();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

function insertPlaceholder(placeholder) {
  const textarea = document.getElementById('contract-template-content');
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const text = textarea.value;
  textarea.value = text.substring(0, start) + placeholder + text.substring(end);
  textarea.selectionStart = textarea.selectionEnd = start + placeholder.length;
  textarea.focus();
}

async function openGenerateContractModal(templateId) {
  // Load customers
  const customers = await api('/customers');
  const customerSelect = document.getElementById('generate-customer-select');
  customerSelect.innerHTML = customers.map(c =>
    `<option value="${c.id}">${escapeHtml(c.name || c.email)}</option>`
  ).join('');

  // Load requests
  const requests = await api('/admin/requests');
  const requestSelect = document.getElementById('generate-request-select');
  requestSelect.innerHTML = '<option value="">-- Keine Anfrage --</option>' +
    requests.map(r =>
      `<option value="${r.id}">${escapeHtml(r.project_type)} - ${escapeHtml(r.email)}</option>`
    ).join('');

  // Set template
  const templateSelect = document.getElementById('generate-template-select');
  templateSelect.innerHTML = allContractTemplates.map(t =>
    `<option value="${t.id}" ${t.id === templateId ? 'selected' : ''}>${escapeHtml(t.name)}</option>`
  ).join('');

  document.getElementById('generate-contract-modal').classList.add('active');
}

async function generateContract() {
  const template_id = parseInt(document.getElementById('generate-template-select').value);
  const customer_id = parseInt(document.getElementById('generate-customer-select').value);
  const request_id = document.getElementById('generate-request-select').value;

  if (!template_id || !customer_id) {
    showToast('Bitte Vorlage und Kunde auswählen', 'warning');
    return;
  }

  try {
    const result = await api('/admin/contracts/generate', {
      method: 'POST',
      body: {
        template_id,
        customer_id,
        request_id: request_id ? parseInt(request_id) : null
      }
    });

    showToast(`Vertrag ${result.contract_number} erstellt!`, 'success');
    document.getElementById('generate-contract-modal').classList.remove('active');
    loadContracts();

    // Switch to contracts tab
    document.querySelector('[data-contract-tab="generated"]').click();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function updateContractStatus(id, status) {
  try {
    await api(`/admin/contracts/${id}`, {
      method: 'PUT',
      body: { status }
    });
    showToast('Status aktualisiert!', 'success');
    loadContracts();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

function viewContract(id) {
  const contract = allContracts.find(c => c.id === id);
  if (!contract) return;

  // Open print window with contract content
  const printWindow = window.open('', '_blank');
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Vertrag ${escapeHtml(contract.contract_number)}</title>
      <style>
        body { font-family: 'Courier New', monospace; padding: 40px; white-space: pre-wrap; line-height: 1.6; }
      </style>
    </head>
    <body>${escapeHtml(contract.content)}</body>
    </html>
  `);
  printWindow.document.close();
}

async function deleteContract(id) {
  if (!confirm('Möchtest du diesen Vertrag wirklich löschen?')) return;

  try {
    await api(`/admin/contracts/${id}`, { method: 'DELETE' });
    showToast('Vertrag gelöscht!', 'success');
    loadContracts();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

// Contract tabs
document.querySelectorAll('.contract-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.contract-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.contract-tab-content').forEach(c => c.classList.remove('active'));
    tab.classList.add('active');
    const tabId = `contract-${tab.dataset.contractTab}-tab`;
    document.getElementById(tabId)?.classList.add('active');
  });
});

// Contract modal event listeners
document.getElementById('add-contract-template-btn')?.addEventListener('click', openNewContractTemplateModal);
document.getElementById('save-contract-template-btn')?.addEventListener('click', saveContractTemplate);
document.getElementById('generate-contract-btn')?.addEventListener('click', generateContract);

document.querySelector('#contract-template-modal .modal-close')?.addEventListener('click', () => {
  document.getElementById('contract-template-modal').classList.remove('active');
});
document.getElementById('contract-template-modal')?.addEventListener('click', (e) => {
  if (e.target.id === 'contract-template-modal') {
    document.getElementById('contract-template-modal').classList.remove('active');
  }
});
document.querySelector('#generate-contract-modal .modal-close')?.addEventListener('click', () => {
  document.getElementById('generate-contract-modal').classList.remove('active');
});
document.getElementById('generate-contract-modal')?.addEventListener('click', (e) => {
  if (e.target.id === 'generate-contract-modal') {
    document.getElementById('generate-contract-modal').classList.remove('active');
  }
});

// ==================== SKILLS MANAGEMENT ====================
let allSkills = [];

async function loadSkills() {
  try {
    allSkills = await api('/admin/skills');
    renderSkills(allSkills);
    updateSkillStats(allSkills);
  } catch (e) {
    console.error('Error loading skills:', e);
  }
}

function updateSkillStats(skills) {
  document.getElementById('total-skills').textContent = skills.length;
  const categories = [...new Set(skills.map(s => s.category))];
  document.getElementById('skill-categories-count').textContent = categories.length;
}

function renderSkills(skills) {
  const container = document.getElementById('skills-list');
  if (!container) return;

  if (skills.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg class="ic"><use href="#fa-code"></use></svg>
        <h3>Keine Skills vorhanden</h3>
        <p>Füge deine Technologien und Skills hinzu.</p>
      </div>
    `;
    return;
  }

  // Group by category
  const grouped = {};
  skills.forEach(skill => {
    const cat = skill.category || 'other';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(skill);
  });

  const categoryLabels = {
    'frontend': 'Frontend',
    'backend': 'Backend',
    'database': 'Datenbank',
    'tools': 'Tools',
    'other': 'Sonstiges'
  };

  container.innerHTML = Object.entries(grouped).map(([category, categorySkills]) => `
    <div class="skill-category-section">
      <h3 class="skill-category-title">${categoryLabels[category] || category}</h3>
      <div class="skills-grid">
        ${categorySkills.sort((a, b) => a.sort_order - b.sort_order).map(skill => `
          <div class="skill-admin-card ${skill.is_active ? '' : 'inactive'}" style="--skill-color: ${skill.color}">
            <div class="skill-icon">${iconSvg(skill.icon)}</div>
            <div class="skill-info">
              <h4>${escapeHtml(skill.name)}</h4>
              <div class="skill-level-bar">
                <div class="skill-level-fill" style="width: ${skill.level}%; background: ${skill.color}"></div>
              </div>
              <span class="skill-level-text">${skill.level}%</span>
            </div>
            <div class="skill-actions">
              <button class="btn-icon" onclick="editSkill(${skill.id})" title="Bearbeiten">
                <svg class="ic"><use href="#fa-edit"></use></svg>
              </button>
              <button class="btn-icon danger" onclick="deleteSkill(${skill.id})" title="Löschen">
                <svg class="ic"><use href="#fa-trash"></use></svg>
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');
}

function openNewSkillModal() {
  document.getElementById('skill-modal-title').textContent = 'Neuer Skill';
  document.getElementById('skill-id').value = '';
  document.getElementById('skill-name').value = '';
  document.getElementById('skill-icon').value = 'fab fa-js';
  document.getElementById('skill-category').value = 'frontend';
  document.getElementById('skill-level').value = '80';
  document.getElementById('skill-color').value = '#2133ff';
  document.getElementById('skill-sort-order').value = '0';
  document.getElementById('skill-active').checked = true;
  updateSkillPreview();
  document.getElementById('skill-modal').classList.add('active');
}

async function editSkill(id) {
  const skill = allSkills.find(s => s.id === id);
  if (!skill) return;

  document.getElementById('skill-modal-title').textContent = 'Skill bearbeiten';
  document.getElementById('skill-id').value = skill.id;
  document.getElementById('skill-name').value = skill.name;
  document.getElementById('skill-icon').value = skill.icon;
  document.getElementById('skill-category').value = skill.category || 'frontend';
  document.getElementById('skill-level').value = skill.level;
  document.getElementById('skill-color').value = skill.color || '#2133ff';
  document.getElementById('skill-sort-order').value = skill.sort_order || 0;
  document.getElementById('skill-active').checked = skill.is_active;
  updateSkillPreview();
  document.getElementById('skill-modal').classList.add('active');
}

async function saveSkill() {
  const id = document.getElementById('skill-id').value;
  const name = document.getElementById('skill-name').value.trim();
  const icon = document.getElementById('skill-icon').value.trim();
  const category = document.getElementById('skill-category').value;
  const level = parseInt(document.getElementById('skill-level').value) || 80;
  const color = document.getElementById('skill-color').value;
  const sort_order = parseInt(document.getElementById('skill-sort-order').value) || 0;
  const is_active = document.getElementById('skill-active').checked ? 1 : 0;

  if (!name || !icon) {
    showToast('Bitte Name und Icon eingeben', 'warning');
    return;
  }

  try {
    if (id) {
      await api(`/admin/skills/${id}`, {
        method: 'PUT',
        body: { name, icon, category, level, color, sort_order, is_active }
      });
      showToast('Skill aktualisiert!', 'success');
    } else {
      await api('/admin/skills', {
        method: 'POST',
        body: { name, icon, category, level, color, sort_order }
      });
      showToast('Skill erstellt!', 'success');
    }

    document.getElementById('skill-modal').classList.remove('active');
    loadSkills();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function deleteSkill(id) {
  if (!confirm('Möchtest du diesen Skill wirklich löschen?')) return;

  try {
    await api(`/admin/skills/${id}`, { method: 'DELETE' });
    showToast('Skill gelöscht!', 'success');
    loadSkills();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

function updateSkillPreview() {
  const name = document.getElementById('skill-name')?.value || 'JavaScript';
  const icon = document.getElementById('skill-icon')?.value || 'fab fa-js';
  const level = document.getElementById('skill-level')?.value || 80;
  const color = document.getElementById('skill-color')?.value || '#2133ff';

  const preview = document.getElementById('skill-preview-badge');
  if (preview) {
    preview.innerHTML = `
      ${iconSvg(icon, `color: ${color}`)}
      <span>${escapeHtml(name)}</span>
      <div class="skill-level-bar"><div class="skill-level-fill" style="width: ${level}%; background: ${color}"></div></div>
    `;
  }
}

// Skill modal event listeners
document.getElementById('add-skill-btn')?.addEventListener('click', openNewSkillModal);
document.getElementById('save-skill-btn')?.addEventListener('click', saveSkill);
document.getElementById('skill-name')?.addEventListener('input', updateSkillPreview);
document.getElementById('skill-icon')?.addEventListener('input', updateSkillPreview);
document.getElementById('skill-level')?.addEventListener('input', updateSkillPreview);
document.getElementById('skill-color')?.addEventListener('input', updateSkillPreview);

document.querySelector('#skill-modal .modal-close')?.addEventListener('click', () => {
  document.getElementById('skill-modal').classList.remove('active');
});
document.getElementById('skill-modal')?.addEventListener('click', (e) => {
  if (e.target.id === 'skill-modal') {
    document.getElementById('skill-modal').classList.remove('active');
  }
});

// ==================== BACKUP MANAGEMENT ====================
let allBackups = [];

async function loadBackups() {
  try {
    allBackups = await api('/admin/backups');
    renderBackups(allBackups);
    updateBackupStats(allBackups);
  } catch (e) {
    console.error('Error loading backups:', e);
  }
}

function updateBackupStats(backups) {
  document.getElementById('total-backups').textContent = backups.length;
  if (backups.length > 0) {
    const lastBackup = new Date(backups[0].created);
    document.getElementById('last-backup').textContent = lastBackup.toLocaleDateString('de-DE');
  }
}

function renderBackups(backups) {
  const container = document.getElementById('backups-list');
  if (!container) return;

  if (backups.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg class="ic"><use href="#fa-database"></use></svg>
        <h3>Keine Backups vorhanden</h3>
        <p>Erstelle ein manuelles Backup oder aktiviere automatische Backups.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = backups.map(backup => {
    const date = new Date(backup.created);
    const sizeKB = (backup.size / 1024).toFixed(1);
    const isAuto = backup.filename.includes('auto');

    return `
      <div class="backup-item">
        <div class="backup-icon">
          <svg class="ic"><use href="#fa-${isAuto ? 'clock' : 'hand-pointer'}"></use></svg>
        </div>
        <div class="backup-info">
          <h4>${escapeHtml(backup.filename)}</h4>
          <p>${date.toLocaleString('de-DE')} - ${sizeKB} KB</p>
        </div>
        <div class="backup-actions">
          <a href="/api/admin/backups/${encodeURIComponent(backup.filename)}" class="btn btn-small btn-secondary" download>
            <svg class="ic"><use href="#fa-download"></use></svg>
          </a>
          <button class="btn btn-small btn-secondary" title="Wiederherstellen" onclick="restoreBackup('${escapeHtml(backup.filename)}')">
            <svg class="ic"><use href="#fa-clock-rotate-left"></use></svg>
          </button>
          <button class="btn btn-small btn-danger" title="Löschen" onclick="deleteBackup('${escapeHtml(backup.filename)}')">
            <svg class="ic"><use href="#fa-trash"></use></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

async function createBackup() {
  try {
    const result = await api('/admin/backup', { method: 'POST' });
    showToast(`Backup erstellt: ${result.filename}`, 'success');
    loadBackups();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function restoreBackup(filename) {
  if (!confirm(`„${filename}“ wiederherstellen?\n\nAlle Änderungen seit diesem Stand gehen verloren, auch Einstellungen und Passwort. Der aktuelle Stand wird vorher gesichert.`)) return;

  try {
    await api(`/admin/restore/${encodeURIComponent(filename)}`, { method: 'POST' });
    showToast('Backup wiederhergestellt. Seite lädt neu …', 'success');
    setTimeout(() => location.reload(), 1500);
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function deleteBackup(filename) {
  if (!confirm('Möchtest du dieses Backup wirklich löschen?')) return;

  try {
    await api(`/admin/backups/${encodeURIComponent(filename)}`, { method: 'DELETE' });
    showToast('Backup gelöscht!', 'success');
    loadBackups();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function loadBackupSettings() {
  try {
    const settings = await api('/settings');
    const el = document.getElementById('auto-payment-reminders');
    if (el) el.checked = settings.auto_payment_reminders === 'true';
  } catch (e) {
    // Settings not found
  }
}

async function saveBackupSettings() {
  const auto_payment_reminders = document.getElementById('auto-payment-reminders').checked.toString();
  try {
    await api('/settings', {
      method: 'POST',
      body: { auto_payment_reminders }
    });
    showToast('Einstellungen gespeichert!', 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function loadEmailLogs() {
  try {
    const logs = await api('/admin/email-logs');
    renderEmailLogs(logs);
  } catch (e) {
    console.error('Error loading email logs:', e);
  }
}

function renderEmailLogs(logs) {
  const container = document.getElementById('email-logs-list');
  if (!container) return;

  if (logs.length === 0) {
    container.innerHTML = '<p class="empty-text">Keine E-Mails gesendet</p>';
    return;
  }

  const typeLabels = {
    'welcome': 'Willkommen',
    'payment_reminder': 'Zahlungserinnerung',
    'status_update': 'Status-Update',
    'new_message': 'Neue Nachricht'
  };

  container.innerHTML = logs.slice(0, 20).map(log => `
    <div class="email-log-item">
      <span class="email-log-type">${typeLabels[log.type] || log.type}</span>
      <span class="email-log-recipient">${escapeHtml(log.recipient)}</span>
      <span class="email-log-date">${formatDate(log.created_at)}</span>
    </div>
  `).join('');
}

// Backup event listeners
document.getElementById('create-backup-btn')?.addEventListener('click', createBackup);
document.getElementById('save-backup-settings-btn')?.addEventListener('click', saveBackupSettings);

// ==================== APPOINTMENTS ADMIN ====================
let allAppointments = [];
let appointmentFilter = 'pending';

async function loadAdminAppointments() {
  try {
    allAppointments = await api('/admin/appointments');
    updateAppointmentStats();
    renderAdminAppointments();
  } catch (e) {
    console.error('Error loading appointments:', e);
  }
}

function updateAppointmentStats() {
  const pending = allAppointments.filter(a => a.status === 'pending').length;
  const confirmed = allAppointments.filter(a => a.status === 'confirmed').length;

  // Calculate upcoming this week
  const today = new Date();
  const weekEnd = new Date();
  weekEnd.setDate(today.getDate() + 7);

  const upcoming = allAppointments.filter(a => {
    const aptDate = new Date(a.date);
    return aptDate >= today && aptDate <= weekEnd && a.status !== 'cancelled';
  }).length;

  document.getElementById('pending-appointments').textContent = pending;
  document.getElementById('confirmed-appointments').textContent = confirmed;
  document.getElementById('upcoming-appointments').textContent = upcoming;
}

function renderAdminAppointments() {
  const container = document.getElementById('appointments-admin-list');
  if (!container) return;

  let filtered = allAppointments;
  if (appointmentFilter !== 'all') {
    filtered = allAppointments.filter(a => a.status === appointmentFilter);
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="appointments-empty-state">
        <svg class="ic"><use href="#fa-calendar-times"></use></svg>
        <p>Keine Termine gefunden</p>
      </div>
    `;
    return;
  }

  const typeLabels = {
    'consultation': 'Beratung',
    'project-discussion': 'Projektbesprechung',
    'support': 'Support',
    'other': 'Sonstiges'
  };

  const statusLabels = {
    'pending': '<svg class="ic"><use href="#fa-clock"></use></svg> Ausstehend',
    'confirmed': '<svg class="ic"><use href="#fa-check"></use></svg> Bestätigt',
    'cancelled': '<svg class="ic"><use href="#fa-times"></use></svg> Abgesagt',
    'completed': '<svg class="ic"><use href="#fa-check-double"></use></svg> Abgeschlossen'
  };

  container.innerHTML = filtered.map(apt => {
    const date = new Date(apt.date);
    const day = date.getDate();
    const month = date.toLocaleString('de-DE', { month: 'short' });

    return `
      <div class="appointment-admin-card" data-id="${apt.id}">
        <div class="appointment-datetime">
          <div class="appointment-day">${day}</div>
          <div class="appointment-month">${month}</div>
          <div class="appointment-time-slot">${escapeHtml(apt.time_slot)}</div>
        </div>
        <div class="appointment-details">
          <div class="appointment-customer">${escapeHtml(apt.customer_name || apt.email || 'Unbekannt')}</div>
          <div class="appointment-type-label">${typeLabels[apt.type] || escapeHtml(apt.type)}</div>
          ${apt.notes ? `<div class="appointment-notes-text">"${escapeHtml(apt.notes)}"</div>` : ''}
        </div>
        <div class="appointment-status-badge ${apt.status}">
          ${statusLabels[apt.status] || apt.status}
        </div>
        <div class="appointment-actions">
          ${apt.status === 'pending' ? `
            <button class="btn-icon confirm" onclick="confirmAppointment(${apt.id})" title="Bestätigen">
              <svg class="ic"><use href="#fa-check"></use></svg>
            </button>
            <button class="btn-icon cancel" onclick="cancelAppointment(${apt.id})" title="Absagen">
              <svg class="ic"><use href="#fa-times"></use></svg>
            </button>
          ` : ''}
          ${apt.status === 'confirmed' ? `
            <button class="btn-icon" onclick="completeAppointment(${apt.id})" title="Als erledigt markieren">
              <svg class="ic"><use href="#fa-check-double"></use></svg>
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
}

async function confirmAppointment(id) {
  try {
    await api(`/admin/appointments/${id}`, {
      method: 'PUT',
      body: { status: 'confirmed' }
    });
    showToast('Termin bestätigt!', 'success');
    loadAdminAppointments();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function cancelAppointment(id) {
  if (!confirm('Möchtest du diesen Termin wirklich absagen?')) return;

  try {
    await api(`/admin/appointments/${id}`, {
      method: 'PUT',
      body: { status: 'cancelled' }
    });
    showToast('Termin abgesagt', 'success');
    loadAdminAppointments();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function completeAppointment(id) {
  try {
    await api(`/admin/appointments/${id}`, {
      method: 'PUT',
      body: { status: 'completed' }
    });
    showToast('Termin als erledigt markiert', 'success');
    loadAdminAppointments();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

// Appointment filter buttons
document.querySelectorAll('.appointment-filters .filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.appointment-filters .filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    appointmentFilter = btn.dataset.filter;
    renderAdminAppointments();
  });
});

function parseJSON(str, fallback) {
  if (!str) return fallback;
  try { return JSON.parse(str); } catch (e) { return fallback; }
}

// SVG-Icon aus (evtl. gespeicherter Font-Awesome-)Klasse rendern – nutzt das lokale Sprite.
function iconSvg(faClass, style) {
  const m = String(faClass || '').match(/fa-[a-z0-9-]+/);
  const id = m ? m[0] : 'fa-circle';
  return `<svg class="ic"${style ? ` style="${style}"` : ''}><use href="#${id}"></use></svg>`;
}

// ==================== NAVIGATION: SPRÜNGE, MOBIL ====================
function setDrawer(open) {
  document.querySelector('.sidebar').classList.toggle('open', open);
  document.getElementById('side-backdrop').classList.toggle('open', open);
}

document.addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go) {
    const section = go.dataset.go;
    if (section === 'more') return setDrawer(true);
    document.querySelector(`.nav-item[data-section="${section}"]`)?.click();
    const open = go.dataset.open;
    if (open === 'archive') setTimeout(() => document.querySelector('.invoice-tab[data-tab="archive"]').click(), 150);
    else if (open) openRequestDetail(Number(open));
    return;
  }
  const nav = e.target.closest('.nav-item[data-section]');
  if (e.target.id === 'side-backdrop' || nav) setDrawer(false);
  if (nav) {
    const section = nav.dataset.section;
    const tabs = [...document.querySelectorAll('.mobile-tabs button')];
    const known = tabs.some(t => t.dataset.go === section);
    tabs.forEach(t => t.classList.toggle('active', t.dataset.go === (known ? section : 'more')));
    window.scrollTo(0, 0);
  }
});

function toggleAdminTheme() {
  window.toggleTheme();
  if (document.getElementById('section-analytics').classList.contains('active')) loadAnalytics();
}

// ==================== KUNDEN ANLEGEN UND BEARBEITEN ====================
function openCustomerForm(customer) {
  const value = key => escAttr(customer?.[key] || '');
  openModal(customer ? 'Kunde bearbeiten' : 'Kunde anlegen', `
    <form id="customer-form">
      <div class="form-group"><label>E-Mail</label><input type="email" name="email" required value="${value('email')}"></div>
      <div class="form-group"><label>Name</label><input name="fullname" maxlength="80" value="${value('name')}"></div>
      <div class="form-group"><label>Firma</label><input name="company" maxlength="120" value="${value('company')}"></div>
      <div class="form-group"><label>Telefon</label><input name="phone" maxlength="40" value="${value('phone')}"></div>
      ${customer ? '' : '<div class="form-group"><label><input type="checkbox" name="access" checked> Zugangslink fürs Kundenportal per E-Mail senden</label></div>'}
      <button type="submit" class="btn-primary">Speichern</button>
    </form>`);
  document.getElementById('customer-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target.elements;
    const body = { email: f.email.value, name: f.fullname.value, company: f.company.value, phone: f.phone.value, sendAccess: f.access?.checked };
    try {
      await api(customer ? `/customers/${customer.id}` : '/customers', { method: customer ? 'PUT' : 'POST', body });
      closeModal();
      showToast('Kunde gespeichert', 'success');
      loadCustomers();
    } catch (err) { showToast(err.message, 'error'); }
  });
}

// ==================== ANGEBOTE ====================
async function fillNumber(inputId, endpoint) {
  try {
    const { number } = await api(endpoint);
    document.getElementById(inputId).value = number;
    if (inputId === 'invoice-number') updateInvoicePreview();
    else updateQuotePreview();
  } catch (e) { console.error(e); }
}

let quoteCustomers = [];
async function loadQuoteCustomers() {
  const select = document.getElementById('quote-to-customer');
  try {
    quoteCustomers = await api('/customers');
    const current = select.value;
    select.innerHTML = '<option value="">— Kein Portal-Zugang —</option>' +
      quoteCustomers.map(c => `<option value="${c.id}">${escapeHtml(c.name ? `${c.name} · ${c.email}` : c.email)}</option>`).join('');
    select.value = current;
    select.onchange = () => {
      const c = quoteCustomers.find(x => String(x.id) === select.value);
      const name = document.getElementById('quote-to-name');
      if (c) name.value = c.company || c.name || c.email;
      updateQuotePreview();
    };
  } catch (e) { console.error(e); }
}

async function saveQuote(send) {
  const data = getQuoteData();
  if (!data.to.name || !data.items.length) return showToast('Bitte Empfänger und mindestens eine Position angeben', 'error');
  const customerId = document.getElementById('quote-to-customer').value;
  if (send && !customerId) return showToast('Zum Senden bitte einen Portal-Kunden auswählen', 'error');
  if (send && !confirm('Angebot jetzt an den Kunden senden?')) return;
  try {
    await api('/admin/quotes', {
      method: 'POST',
      body: {
        quote_number: data.number, customer_id: customerId, customer_name: data.to.name, customer_address: data.to.address,
        title: data.project.title, description: data.project.description, amount: data.subtotal, tax: data.tax, total: data.total,
        items: data.items, notes: data.notes, valid_until: data.validUntil, send,
      },
    });
    showToast(send ? 'Angebot gesendet' : 'Entwurf gespeichert', 'success');
    fillNumber('quote-number', '/admin/quotes/next-number');
    loadDashboard();
  } catch (e) { showToast(e.message, 'error'); }
}

const QUOTE_LABELS = { entwurf: 'Entwurf', gesendet: 'Gesendet', angenommen: 'Angenommen', abgelehnt: 'Abgelehnt' };
async function loadQuoteArchive() {
  const list = document.getElementById('quote-archive-list');
  try {
    const quotes = await api('/admin/quotes');
    list.innerHTML = quotes.map(q => `
      <div class="invoice-archive-item ${q.status}">
        <div class="invoice-info">
          <h4>${escapeHtml(q.quote_number)}</h4>
          <p>${escapeHtml(q.customer_name)}${q.title ? ` · ${escapeHtml(q.title)}` : ''}</p>
          <span class="invoice-date">${q.response_note ? escapeHtml(q.response_note) : `Gültig bis ${day(q.valid_until)}`}</span>
        </div>
        <div class="invoice-amount">
          <span class="amount">${formatCurrency(q.total)}</span>
          <span class="status-badge ${q.status}">${QUOTE_LABELS[q.status] || escapeHtml(q.status)}</span>
        </div>
        <div class="invoice-actions">
          ${q.status === 'entwurf' && q.customer_id ? `<button class="btn-icon" onclick="quoteAction(${q.id}, 'send')" title="Senden">${iconSvg('fa-paper-plane')}</button>` : ''}
          ${q.status === 'angenommen' ? `<button class="btn-secondary" onclick="quoteToInvoice(${q.id})">Rechnung erstellen</button>`
            : `<button class="btn-icon danger" onclick="quoteAction(${q.id}, 'delete')" title="Löschen">${iconSvg('fa-trash')}</button>`}
        </div>
      </div>`).join('') || '<p class="empty-text">Noch keine Angebote gespeichert.</p>';
  } catch (e) { list.innerHTML = '<p class="empty-text">Angebote nicht abrufbar.</p>'; }
}

async function quoteAction(id, action) {
  if (!confirm(action === 'send' ? 'Angebot an den Kunden senden?' : 'Angebot löschen?')) return;
  try {
    await api(`/admin/quotes/${id}${action === 'send' ? '/send' : ''}`, { method: action === 'send' ? 'POST' : 'DELETE' });
    loadQuoteArchive();
    loadDashboard();
  } catch (e) { showToast(e.message, 'error'); }
}

// Angenommenes Angebot in den Rechnungsgenerator übernehmen
async function quoteToInvoice(id) {
  const q = (await api('/admin/quotes')).find(x => x.id === id);
  if (!q) return;
  document.querySelector('.invoice-tab[data-tab="generator"]').click();
  const set = (field, value) => { document.getElementById(field).value = value || ''; };
  set('invoice-to-name', q.customer_name);
  set('invoice-to-address', q.customer_address);
  set('invoice-to-customer', q.customer_id);
  document.getElementById('invoice-kleinunternehmer').checked = !q.tax;
  const container = document.getElementById('invoice-items');
  while (container.querySelectorAll('.invoice-item').length < q.items.length) addInvoiceItem();
  container.querySelectorAll('.invoice-item').forEach((row, i) => {
    const item = q.items[i];
    if (!item) return row.remove();
    row.querySelector('.item-desc').value = item.desc || '';
    row.querySelector('.item-qty').value = item.hours ?? 1;
    row.querySelector('.item-price').value = item.rate ?? 0;
  });
  updateInvoicePreview();
}
