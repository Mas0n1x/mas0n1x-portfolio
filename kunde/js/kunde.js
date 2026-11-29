/*
 * Mas0n1x Portfolio
 * Copyright (c) 2024-2026 DEV Mas0n1x.
 * Alle Rechte vorbehalten.
 */
const $ = (sel, root = document) => root.querySelector(sel);
const view = $('#view');

let customer = null;
let viaMagic = false;
let chatTimer = null;
let renderRun = 0; // verwirft Antworten, wenn inzwischen die Seite gewechselt wurde

// ==================== HELFER ====================
async function api(endpoint, options = {}) {
  const isForm = options.body instanceof FormData;
  const response = await fetch(`/api${endpoint}`, {
    ...options,
    credentials: 'include',
    headers: options.body && !isForm ? { 'Content-Type': 'application/json' } : {},
    body: options.body && !isForm ? JSON.stringify(options.body) : options.body,
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && customer) { showLogin(); }
  if (!response.ok) throw new Error(data.error || 'Ein Fehler ist aufgetreten');
  return data;
}

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = name => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;
// Bezahllinks nur als http(s) verlinken
const safeUrl = url => /^https?:\/\//i.test(url || '') ? url : '';

function toast(message, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  $('.toasts').appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

// SQLite liefert UTC ohne Zeitzone; reine Datumsangaben bleiben lokal
function toDate(value) {
  if (!value) return null;
  const s = String(value);
  const d = new Date(s.length === 10 ? `${s}T00:00:00` : s.includes('T') ? s : `${s.replace(' ', 'T')}Z`);
  return isNaN(d) ? null : d;
}
const fmtDate = v => toDate(v)?.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) || '–';
const fmtDateTime = v => toDate(v)?.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) || '';
const fmtMoney = n => (Number(n) || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const PROJECT_TYPES = { 'webdesign': 'Webdesign', 'custom-app': 'Custom-Anwendung', 'discord-bot': 'Discord-Bot', 'linux-setup': 'Linux-Setup' };
const BUDGETS = { 'unter-500': 'Unter 500 €', '500-1000': '500 – 1.000 €', '1000-2500': '1.000 – 2.500 €', 'ueber-2500': 'Über 2.500 €' };
const TIMELINES = { 'asap': 'So schnell wie möglich', '1-2-wochen': '1–2 Wochen', '1-monat': '1 Monat', 'flexibel': 'Flexibel' };
const REQUEST_STATUS = { new: ['Eingegangen', 'info'], in_progress: ['In Bearbeitung', 'info'], waiting: ['Antwort nötig', 'warn'], completed: ['Abgeschlossen', 'ok'], cancelled: ['Abgebrochen', ''] };
const INVOICE_STATUS = { 'offen': ['Offen', 'warn'], 'bezahlt': ['Bezahlt', 'ok'], 'überfällig': ['Überfällig', 'bad'], 'storniert': ['Storniert', ''] };
const APPOINTMENT_STATUS = { pending: ['Angefragt', 'warn'], confirmed: ['Bestätigt', 'ok'], cancelled: ['Abgesagt', ''], completed: ['Erledigt', ''] };
const APPOINTMENT_TYPES = { 'consultation': 'Beratungsgespräch', 'project-discussion': 'Projektbesprechung', 'support': 'Support', 'other': 'Sonstiges' };

const badge = (map, key) => {
  const [label, cls] = map[key] || [key || '–', ''];
  return `<span class="badge ${cls}">${esc(label)}</span>`;
};
const typeName = r => PROJECT_TYPES[r.project_type] || r.project_type;
const QUOTE_STATUS = { gesendet: ['Wartet auf dich', 'warn'], angenommen: ['Angenommen', 'ok'], abgelehnt: ['Abgelehnt', ''] };
const isOpenQuote = q => q.status === 'gesendet' && (!q.valid_until || q.valid_until >= localDay());
const isOpenInvoice = i => i.status !== 'bezahlt' && i.status !== 'storniert';
const isUpcoming = a => (a.status === 'pending' || a.status === 'confirmed') && a.date >= localDay();
const byDateAsc = (a, b) => `${a.date} ${a.time_slot}`.localeCompare(`${b.date} ${b.time_slot}`);
const empty = (ic, text, extra = '') => `<div class="empty">${icon(ic)}<p>${text}</p>${extra}</div>`;
const newProjectButton = `<a href="/projekt-starten.html" class="btn btn-p">${icon('plus')} Neues Projekt</a>`;
const head = (title, sub = '', action = '') => `<div class="page-head"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${action}</div>`;

// ==================== NAVIGATION ====================
const NAV = [
  { key: '', label: 'Übersicht', icon: 'home' },
  { key: 'projekte', label: 'Projekte', icon: 'folder' },
  { key: 'termine', label: 'Termine', icon: 'calendar' },
  { key: 'rechnungen', label: 'Rechnungen', icon: 'receipt' },
  { key: 'konto', label: 'Konto', icon: 'user' },
];
const counts = {};

function renderNav() {
  const current = location.hash.replace(/^#\/?/, '').split('/')[0];
  const link = (item, cls) => `<a class="${cls}" href="#/${item.key}" ${item.key === current ? 'aria-current="page"' : ''}>
    ${icon(item.icon)}<span>${item.label}</span>${counts[item.key] ? `<span class="nav-count">${counts[item.key]}</span>` : ''}</a>`;
  $('#side-nav').innerHTML = NAV.map(i => link(i, 'nav-link')).join('');
  $('#tab-nav').innerHTML = NAV.map(i => link(i, '')).join('');
}

async function loadAll() {
  const [requests, invoices, appointments, quotes] = await Promise.all([
    api('/requests'), api('/customer/invoices'), api('/customer/appointments'), api('/customer/quotes'),
  ]);
  counts.projekte = requests.reduce((n, r) => n + (r.unread || 0), 0);
  counts.rechnungen = invoices.filter(isOpenInvoice).length + quotes.filter(isOpenQuote).length;
  renderNav();
  return { requests, invoices, appointments, quotes };
}

async function route() {
  if (!customer) return;
  clearInterval(chatTimer);
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  const run = ++renderRun;
  const [page, id] = location.hash.replace(/^#\/?/, '').split('/');
  renderNav();
  try {
    const data = await loadAll();
    if (run !== renderRun) return;
    if (page === 'projekte' && id) await showProject(Number(id), run);
    else if (page === 'projekte') showProjects(data);
    else if (page === 'termine') showAppointments(data);
    else if (page === 'rechnungen') { showInvoices(data); if (id) openInvoice(Number(id)); }
    else if (page === 'angebote') { showInvoices(data); if (id) openQuote(Number(id)); }
    else if (page === 'konto') showAccount();
    else showOverview(data);
    window.scrollTo(0, 0);
  } catch (e) {
    if (run === renderRun) view.innerHTML = `<div class="card">${empty('alert', esc(e.message))}</div>`;
  }
}

// ==================== ÜBERSICHT ====================
function showOverview({ requests, invoices, appointments, quotes }) {
  const open = invoices.filter(isOpenInvoice);
  const upcoming = appointments.filter(isUpcoming).sort(byDateAsc);
  const active = requests.filter(r => r.status !== 'completed' && r.status !== 'cancelled');
  const todo = (href, ic, tone, title, sub) => `<a class="row" href="${href}">
    <span class="row-icon ${tone}">${icon(ic)}</span>
    <span class="row-main"><span class="row-title">${title}</span><div class="row-sub">${sub}</div></span></a>`;

  const todos = [
    ...quotes.filter(isOpenQuote).map(q => todo(`#/angebote/${q.id}`, 'file', 'warn',
      `Angebot ${esc(q.quote_number)} wartet auf deine Antwort`,
      `${fmtMoney(q.total)}${q.valid_until ? ` · gültig bis ${fmtDate(q.valid_until)}` : ''}`)),
    ...open.map(i => todo(`#/rechnungen/${i.id}`, 'receipt', i.status === 'überfällig' ? 'bad' : 'warn',
      `Rechnung ${esc(i.invoice_number)} ${i.status === 'überfällig' ? 'ist überfällig' : 'ist offen'}`,
      `${fmtMoney(i.total)}${i.due_date ? ` · fällig am ${fmtDate(i.due_date)}` : ''}`)),
    ...requests.filter(r => r.unread).map(r => todo(`#/projekte/${r.id}`, 'msg', '',
      r.unread === 1 ? 'Neue Nachricht' : `${r.unread} neue Nachrichten`, esc(typeName(r)))),
    ...requests.filter(r => r.status === 'waiting' && !r.unread).map(r => todo(`#/projekte/${r.id}`, 'alert', 'warn',
      'Deine Antwort wird gebraucht', esc(typeName(r)))),
  ];

  const next = upcoming[0];
  const name = (customer.name || '').trim().split(/\s+/)[0];
  view.innerHTML = `
    ${head(name ? `Hallo ${esc(name)}` : 'Hallo', 'Das ist der Stand deiner Projekte.', newProjectButton)}
    <div class="grid-3">
      <a class="card stat" href="#/projekte"><span class="label">${icon('folder')} Laufende Projekte</span><span class="value">${active.length}</span><span class="small muted">${requests.length} insgesamt</span></a>
      <a class="card stat" href="#/rechnungen"><span class="label">${icon('receipt')} Offener Betrag</span><span class="value">${fmtMoney(open.reduce((s, i) => s + (Number(i.total) || 0), 0))}</span><span class="small muted">${open.length === 1 ? '1 Rechnung' : `${open.length} Rechnungen`}</span></a>
      <a class="card stat" href="#/termine"><span class="label">${icon('calendar')} Nächster Termin</span><span class="value">${next ? fmtDate(next.date).slice(0, 6) : '–'}</span><span class="small muted">${next ? `${esc(next.time_slot)} Uhr · ${APPOINTMENT_STATUS[next.status][0]}` : 'Nichts geplant'}</span></a>
    </div>
    <section class="card todo">
      <div class="card-head"><h2>Für dich zu tun</h2></div>
      ${todos.length ? `<div class="rows">${todos.join('')}</div>` : empty('check', 'Alles erledigt. Gerade wartet nichts auf dich.')}
    </section>
    ${active.length ? `<div class="grid-2">${active.map(projectCard).join('')}</div>`
      : requests.length ? '' : `<section class="card">${empty('folder', 'Du hast noch kein Projekt angelegt.', newProjectButton)}</section>`}`;
}

// ==================== PROJEKTE ====================
function progressBar(r) {
  if (!(r.progress > 0 || r.status === 'in_progress')) return '';
  const p = Math.min(100, Math.max(0, Number(r.progress) || 0));
  return `<div><div class="small muted" style="display:flex;justify-content:space-between;margin-bottom:6px"><span>Fortschritt</span><span>${p} %</span></div><div class="progress"><i style="width:${p}%"></i></div></div>`;
}

function deadlineText(deadline) {
  const days = Math.round((toDate(String(deadline).slice(0, 10)) - toDate(localDay())) / 86400000);
  if (days < 0) return `${fmtDate(deadline)} · überschritten`;
  if (days === 0) return `${fmtDate(deadline)} · heute`;
  return `${fmtDate(deadline)} · noch ${days} ${days === 1 ? 'Tag' : 'Tage'}`;
}

function projectCard(r) {
  return `<a class="card project" href="#/projekte/${r.id}">
    <div class="project-top"><h2>${esc(typeName(r))}</h2>${r.unread ? `<span class="badge info">${r.unread} neu</span>` : badge(REQUEST_STATUS, r.status)}</div>
    <p>${esc(r.description) || 'Keine Beschreibung'}</p>
    ${progressBar(r)}
    <div class="meta"><span>Eingereicht am ${fmtDate(r.created_at)}</span>${r.deadline ? `<span>Deadline ${fmtDate(r.deadline)}</span>` : ''}</div>
  </a>`;
}

function showProjects({ requests }) {
  view.innerHTML = `
    ${head('Projekte', 'Alle Anfragen und laufenden Arbeiten.', newProjectButton)}
    ${requests.length ? `<div class="grid-2">${requests.map(projectCard).join('')}</div>`
      : `<div class="card">${empty('folder', 'Du hast noch kein Projekt angelegt.')}</div>`}`;
}

function steps(status) {
  if (status === 'cancelled') return '';
  const list = ['Eingegangen', 'In Bearbeitung', 'Abgeschlossen'];
  const current = { new: 0, in_progress: 1, waiting: 1, completed: 2 }[status] ?? 0;
  return `<div class="steps">${list.map((l, i) => `<div class="step ${i < current ? 'done' : i === current ? 'now' : ''}">${l}</div>`).join('')}</div>`;
}

async function showProject(id, run) {
  const r = await api(`/requests/${id}`);
  const documents = await api(`/customer/documents/${id}`).catch(() => []);
  if (run !== renderRun) return;

  view.innerHTML = `
    <a href="#/projekte" class="link" style="display:inline-flex;gap:6px;align-items:center">${icon('back')} Alle Projekte</a>
    ${head(esc(typeName(r)), `Eingereicht am ${fmtDate(r.created_at)}`, badge(REQUEST_STATUS, r.status))}
    ${steps(r.status)}
    <div class="detail">
      <div class="stack">
        <section class="card stack">
          ${progressBar(r)}
          <dl class="facts-list">
            <dt>Budget</dt><dd>${esc(BUDGETS[r.budget] || r.budget)}</dd>
            <dt>Zeitrahmen</dt><dd>${esc(TIMELINES[r.timeline] || r.timeline)}</dd>
            ${r.deadline ? `<dt>Deadline</dt><dd>${deadlineText(r.deadline)}</dd>` : ''}
          </dl>
          ${r.description ? `<div class="desc" style="margin-top:0">${esc(r.description)}</div>` : ''}
        </section>
        <section class="card">
          <div class="card-head"><h2>Dokumente</h2></div>
          ${documents.length ? `<div class="rows">${documents.map(d => `
            <${d.file_path ? `a href="${esc(d.file_path)}" target="_blank" rel="noopener"` : 'div'} class="row">
              <span class="row-icon">${icon('file')}</span>
              <span class="row-main"><span class="row-title">${esc(d.title)}</span><div class="row-sub">${fmtDate(d.created_at)}</div></span>
            </${d.file_path ? 'a' : 'div'}>`).join('')}</div>` : '<p class="muted small">Noch keine Dokumente.</p>'}
        </section>
      </div>
      <section class="card chat">
        <div class="card-head"><h2>Nachrichten</h2></div>
        <div id="chat-log" class="chat-log"></div>
        <form id="composer" class="composer">
          <div class="composer-row">
            <label class="btn btn-g btn-icon" title="Datei anhängen">${icon('clip')}<input type="file" name="file" hidden></label>
            <textarea name="content" rows="1" placeholder="Nachricht schreiben …" aria-label="Nachricht"></textarea>
            <button class="btn btn-p btn-icon" title="Senden (Strg + Enter)">${icon('send')}</button>
          </div>
          <div class="file-name"></div>
        </form>
      </section>
    </div>`;

  const form = $('#composer');
  form.file.addEventListener('change', () => { $('.file-name', form).textContent = form.file.files[0]?.name || ''; });
  form.content.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit(); });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const text = form.content.value.trim();
    const file = form.file.files[0];
    if (!text && !file) return toast('Bitte Nachricht eingeben oder Datei auswählen', 'error');
    const data = new FormData();
    data.append('content', text);
    if (file) data.append('file', file);
    const button = $('button', form);
    button.disabled = true;
    try {
      await api(`/requests/${id}/messages`, { method: 'POST', body: data });
      form.reset();
      $('.file-name', form).textContent = '';
      await loadMessages(id);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      button.disabled = false;
    }
  });

  await loadMessages(id);
  // Öffnen markiert als gelesen, deshalb Zähler nachziehen
  if (counts.projekte) loadAll().catch(() => {});
  chatTimer = setInterval(() => {
    if (document.visibilityState === 'visible') loadMessages(id, true).catch(() => {});
  }, 6000);
}

function attachment(m) {
  if (!m.file_path) return '';
  const url = esc(m.file_path);
  const name = esc(m.original_name);
  const ext = String(m.original_name || '').split('.').pop().toLowerCase();
  const link = `<a class="att" href="${url}" target="_blank" rel="noopener">${icon('file')} ${name}</a>`;
  if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) return `<img src="${url}" alt="${name}" data-zoom loading="lazy">${link}`;
  if (['mp4', 'webm', 'mov'].includes(ext)) return `<video src="${url}" controls preload="metadata"></video>${link}`;
  if (['mp3', 'wav', 'ogg', 'flac'].includes(ext)) return `<audio src="${url}" controls preload="metadata"></audio>${link}`;
  return link;
}

let shownMessages = '';
async function loadMessages(id, silent = false) {
  const messages = await api(`/requests/${id}/messages`);
  const log = $('#chat-log');
  if (!log) return;
  const signature = `${id}:${messages.length}`;
  if (silent && signature === shownMessages) return;
  shownMessages = signature;
  log.innerHTML = messages.length
    ? messages.map(m => `<div class="msg ${m.sender_type === 'customer' ? 'customer' : ''}">${esc(m.content)}${attachment(m)}<time>${fmtDateTime(m.created_at)}</time></div>`).join('')
    : empty('msg', 'Noch keine Nachrichten. Schreib mir, wenn du Fragen hast.');
  log.scrollTop = log.scrollHeight;
}

// ==================== TERMINE ====================
function appointmentRow(a) {
  const d = toDate(a.date);
  return `<div class="row row-wrap">
    <span class="date-tile"><b>${d.getDate()}</b><span>${d.toLocaleDateString('de-DE', { month: 'short' })}</span></span>
    <span class="row-main">
      <span class="row-title">${esc(APPOINTMENT_TYPES[a.type] || a.type)}</span>
      <div class="row-sub">${d.toLocaleDateString('de-DE', { weekday: 'long' })}, ${esc(a.time_slot)} Uhr${a.notes ? ` · ${esc(a.notes)}` : ''}</div>
    </span>
    <span class="row-end">${badge(APPOINTMENT_STATUS, a.status)}${isUpcoming(a) ? `<button class="link small" data-action="cancel-appointment" data-id="${a.id}">Absagen</button>` : ''}</span>
  </div>`;
}

function showAppointments({ appointments }) {
  const upcoming = appointments.filter(isUpcoming).sort(byDateAsc);
  const past = appointments.filter(a => !isUpcoming(a));
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const max = new Date(); max.setDate(max.getDate() + 90);

  view.innerHTML = `
    ${head('Termine', 'Buche ein Gespräch. Ich bestätige den Termin.')}
    <div class="grid-2">
      <form id="booking" class="card">
        <div class="card-head"><h2>Neuer Termin</h2></div>
        <div class="field"><label for="b-date">Datum</label><input type="date" id="b-date" name="date" min="${localDay(tomorrow)}" max="${localDay(max)}" required></div>
        <div class="field"><span class="label">Uhrzeit</span><div class="slots"><p class="muted small">Wähle zuerst ein Datum.</p></div></div>
        <div class="field"><label for="b-type">Art</label><select id="b-type" name="type">${Object.entries(APPOINTMENT_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
        <div class="field"><label for="b-notes">Anmerkung (optional)</label><textarea id="b-notes" name="notes" rows="3" placeholder="Worum geht es?"></textarea></div>
        <button class="btn btn-p btn-block" disabled>Termin anfragen</button>
      </form>
      <div class="stack">
        <section class="card">
          <div class="card-head"><h2>Anstehend</h2></div>
          ${upcoming.length ? `<div class="rows">${upcoming.map(appointmentRow).join('')}</div>` : empty('calendar', 'Kein Termin geplant.')}
        </section>
        ${past.length ? `<section class="card"><div class="card-head"><h2>Frühere</h2></div><div class="rows">${past.slice(0, 8).map(appointmentRow).join('')}</div></section>` : ''}
      </div>
    </div>`;

  const form = $('#booking');
  const slots = $('.slots', form);
  const submit = $('button.btn', form);
  let slot = '';
  form.date.addEventListener('change', async () => {
    slot = ''; submit.disabled = true;
    const date = form.date.value;
    if (!date) return;
    try {
      const list = await api(`/customer/appointments/slots?date=${encodeURIComponent(date)}`);
      if (date !== form.date.value) return;
      slots.innerHTML = list.length
        ? list.map(s => `<button type="button" class="slot" aria-pressed="false" data-slot="${esc(s.time)}" ${s.available ? '' : 'disabled'}>${esc(s.time)}</button>`).join('')
        : '<p class="muted small">An diesem Tag ist nichts frei.</p>';
    } catch (e) {
      slots.innerHTML = `<p class="muted small">${esc(e.message)}</p>`;
    }
  });
  slots.addEventListener('click', e => {
    const button = e.target.closest('.slot');
    if (!button) return;
    slots.querySelectorAll('.slot').forEach(s => s.setAttribute('aria-pressed', String(s === button)));
    slot = button.dataset.slot;
    submit.disabled = false;
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!slot) return;
    submit.disabled = true;
    try {
      await api('/appointments', { method: 'POST', body: { date: form.date.value, time_slot: slot, type: form.type.value, notes: form.notes.value } });
      toast('Terminwunsch gesendet');
      route();
    } catch (err) {
      toast(err.message, 'error');
      submit.disabled = false;
    }
  });
}

// ==================== RECHNUNGEN ====================
function quoteList(quotes) {
  if (!quotes.length) return '';
  return `<section class="card"><div class="card-head"><h2>Angebote</h2></div><div class="rows">${quotes.map(q => `
    <button class="row" style="background:none;border-left:0;border-right:0;border-bottom:0;cursor:pointer" data-action="quote" data-id="${q.id}">
      <span class="row-icon">${icon('file')}</span>
      <span class="row-main"><span class="row-title">${esc(q.title || q.quote_number)}</span><div class="row-sub">${esc(q.quote_number)}${q.valid_until ? ` · gültig bis ${fmtDate(q.valid_until)}` : ''}</div></span>
      <span class="row-end"><span class="amount">${fmtMoney(q.total)}</span>${q.status === 'gesendet' && !isOpenQuote(q) ? '<span class="badge">Abgelaufen</span>' : badge(QUOTE_STATUS, q.status)}</span>
    </button>`).join('')}</div></section>`;
}

function showInvoices({ invoices, quotes }) {
  view.innerHTML = `
    ${head('Rechnungen', 'Angebote beantworten, Rechnungen sichern und bezahlen.')}
    ${quoteList(quotes)}
    <section class="card">
      ${invoices.length ? `<div class="rows">${invoices.map(i => `
        <div class="row row-wrap">
          <span class="row-icon">${icon('receipt')}</span>
          <button class="row-main link" style="text-align:left;color:inherit" data-action="invoice" data-id="${i.id}">
            <span class="row-title">${esc(i.invoice_number)}</span>
            <div class="row-sub">${i.paid_date ? `Bezahlt am ${fmtDate(i.paid_date)}` : i.due_date && isOpenInvoice(i) ? `Fällig am ${fmtDate(i.due_date)}` : `Vom ${fmtDate(i.created_at)}`}</div>
          </button>
          <span class="row-end"><span class="amount">${fmtMoney(i.total)}</span>${badge(INVOICE_STATUS, i.status)}
          ${isOpenInvoice(i) && safeUrl(i.payment_link) ? `<a class="btn btn-p btn-sm" href="${esc(i.payment_link)}" target="_blank" rel="noopener">Bezahlen</a>` : ''}</span>
        </div>`).join('')}</div>` : empty('receipt', 'Hier erscheinen deine Rechnungen, sobald welche erstellt wurden.')}
    </section>`;
}

// Gemeinsames Dokument für Rechnung und Angebot
function renderDocument(doc, { title, number, partyLabel, meta, notes }) {
  const b = doc.business || {};
  const lines = values => values.filter(Boolean).map(esc).join('\n');
  const quantity = it => Number(it.qty ?? it.quantity ?? it.hours ?? 1);
  const price = it => Number(it.price ?? it.rate ?? it.unit_price ?? it.amount ?? 0);
  const items = doc.items?.length ? doc.items : [{ desc: 'Leistung', qty: 1, price: doc.amount }];

  $('#invoice-body').innerHTML = `
    <div class="invoice-head">
      <div><h2>${title}</h2><div>${esc(number)}</div></div>
      <div style="text-align:right;white-space:pre-line">${lines([b.name || 'Mas0n1x', b.street, [b.zip, b.city].filter(Boolean).join(' '), b.email])}</div>
    </div>
    <div class="invoice-parties">
      <div class="to"><small>${partyLabel}</small>${lines([doc.customer_name, doc.customer_address])}</div>
      <div>${meta.filter(Boolean).join('\n')}</div>
    </div>
    ${doc.title ? `<p style="margin-bottom:14px;white-space:pre-line"><b>${esc(doc.title)}</b>\n${esc(doc.description)}</p>` : ''}
    <table>
      <thead><tr><th>Beschreibung</th><th class="r">Menge</th><th class="r">Einzel</th><th class="r">Gesamt</th></tr></thead>
      <tbody>${items.map(it => `<tr><td>${esc(it.desc || it.description || it.name || 'Position')}</td><td class="r">${quantity(it)}</td><td class="r">${fmtMoney(price(it))}</td><td class="r">${fmtMoney(quantity(it) * price(it))}</td></tr>`).join('')}</tbody>
    </table>
    <div class="invoice-sum">
      <div><span>Netto</span><span>${fmtMoney(doc.amount)}</span></div>
      <div><span>MwSt.</span><span>${fmtMoney(doc.tax)}</span></div>
      <div class="total"><span>Gesamt</span><span>${fmtMoney(doc.total)}</span></div>
    </div>
    <div class="invoice-note">${[
      doc.notes ? esc(doc.notes) : '',
      Number(doc.tax) ? '' : 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.',
      ...notes,
      b.vatid ? `USt-IdNr.: ${esc(b.vatid)}` : '',
    ].filter(Boolean).join('\n\n')}</div>`;
}

function dialogButtons({ pay = '', quoteId = 0 }) {
  const link = $('#invoice-pay');
  link.hidden = !pay;
  if (pay) link.href = pay;
  for (const button of [$('#quote-accept'), $('#quote-decline')]) {
    button.hidden = !quoteId;
    button.dataset.id = quoteId;
  }
  $('#invoice-dialog').showModal();
}

async function openInvoice(id) {
  try {
    const inv = await api(`/customer/invoices/${id}`);
    const b = inv.business || {};
    renderDocument({ ...inv, title: '' }, {
      title: inv.status === 'storniert' ? 'Rechnung (storniert)' : 'Rechnung',
      number: inv.invoice_number,
      partyLabel: 'Rechnung an',
      meta: [`Datum: ${fmtDate(inv.created_at)}`, inv.service_date ? `Leistungsdatum: ${esc(inv.service_date)}` : '',
        inv.due_date ? `Fällig: ${fmtDate(inv.due_date)}` : '', `Status: ${esc(INVOICE_STATUS[inv.status]?.[0] || inv.status)}`],
      notes: [b.iban ? `Zahlbar an: ${esc(b.bank)} · IBAN ${esc(b.iban)}${b.bic ? ` · BIC ${esc(b.bic)}` : ''}` : ''],
    });
    dialogButtons({ pay: isOpenInvoice(inv) ? safeUrl(inv.payment_link) : '' });
  } catch (e) {
    toast(e.message, 'error');
  }
}

async function openQuote(id) {
  try {
    const q = await api(`/customer/quotes/${id}`);
    renderDocument(q, {
      title: 'Angebot',
      number: q.quote_number,
      partyLabel: 'Angebot für',
      meta: [`Datum: ${fmtDate(q.created_at)}`, q.valid_until ? `Gültig bis: ${fmtDate(q.valid_until)}` : '', `Status: ${esc(QUOTE_STATUS[q.status]?.[0] || q.status)}`],
      notes: [],
    });
    dialogButtons({ quoteId: isOpenQuote(q) ? q.id : 0 });
  } catch (e) {
    toast(e.message, 'error');
  }
}

async function answerQuote(id, accept) {
  if (!confirm(accept ? 'Angebot verbindlich annehmen?' : 'Angebot wirklich ablehnen?')) return;
  try {
    await api(`/customer/quotes/${id}/respond`, { method: 'POST', body: { accept } });
    toast(accept ? 'Angebot angenommen. Ich melde mich.' : 'Angebot abgelehnt');
    $('#invoice-dialog').close();
    route();
  } catch (e) { toast(e.message, 'error'); }
}

// ==================== KONTO ====================
const FAQS = [
  ['Wie sehe ich den Stand meines Projekts?', 'Unter „Projekte“ siehst du zu jeder Anfrage den Status, den Fortschritt und alle Nachrichten.'],
  ['Wie kann ich dir Dateien schicken?', 'Öffne ein Projekt und hänge die Datei an eine Nachricht an.'],
  ['Wie buche ich einen Termin?', 'Unter „Termine“ wählst du Datum und Uhrzeit. Ich bestätige den Termin zeitnah.'],
  ['Wo finde ich meine Rechnungen?', 'Unter „Rechnungen“. Du kannst sie als PDF sichern und, falls ein Bezahllink hinterlegt ist, direkt bezahlen.'],
  ['Wie erreiche ich dich am schnellsten?', 'Per Nachricht im jeweiligen Projekt oder per E-Mail an support@mas0n1x.online.'],
];

function showAccount() {
  view.innerHTML = `
    ${head('Konto', esc(customer.email), '<button class="btn btn-g" data-action="logout">Abmelden</button>')}
    <div class="grid-2">
      <form id="profile" class="card">
        <div class="card-head"><h2>Deine Daten</h2></div>
        <div class="field"><label for="p-name">Name</label><input id="p-name" name="name" maxlength="80" autocomplete="name" value="${esc(customer.name)}"></div>
        <div class="field"><label for="p-company">Firma</label><input id="p-company" name="company" maxlength="120" autocomplete="organization" value="${esc(customer.company)}"></div>
        <div class="field"><label for="p-phone">Telefon</label><input id="p-phone" name="phone" maxlength="40" autocomplete="tel" value="${esc(customer.phone)}"></div>
        <button class="btn btn-p btn-block">Speichern</button>
      </form>
      <form id="secret" class="card">
        <div class="card-head"><h2>Passwort</h2></div>
        ${viaMagic ? '<p class="muted small" style="margin-bottom:16px">Du bist über einen Zugangslink angemeldet und kannst direkt ein neues Passwort festlegen.</p>'
          : '<div class="field"><label for="s-current">Aktuelles Passwort</label><input type="password" id="s-current" name="current" autocomplete="current-password" required></div>'}
        <div class="field"><label for="s-new">Neues Passwort (mindestens 8 Zeichen)</label><input type="password" id="s-new" name="next" minlength="8" autocomplete="new-password" required></div>
        <div class="field"><label for="s-repeat">Wiederholen</label><input type="password" id="s-repeat" name="repeat" minlength="8" autocomplete="new-password" required></div>
        <button class="btn btn-p btn-block">Passwort speichern</button>
      </form>
    </div>
    <section class="card">
      <div class="card-head"><h2>Häufige Fragen</h2></div>
      ${FAQS.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}
    </section>`;

  $('#profile').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    const body = { name: f.elements.name.value.trim(), company: f.company.value.trim(), phone: f.phone.value.trim() };
    try {
      await api('/customer/profile', { method: 'PUT', body });
      Object.assign(customer, body);
      toast('Gespeichert');
    } catch (err) { toast(err.message, 'error'); }
  });
  $('#secret').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    if (f.next.value !== f.repeat.value) return toast('Die Passwörter stimmen nicht überein', 'error');
    try {
      await api('/customer/password', { method: 'POST', body: { password: f.next.value, currentPassword: f.current?.value } });
      viaMagic = false;
      toast('Passwort gespeichert');
      showAccount();
    } catch (err) { toast(err.message, 'error'); }
  });
}

// ==================== ANMELDUNG ====================
function showLogin() {
  customer = null;
  clearInterval(chatTimer);
  view.innerHTML = '';
  $('#app').hidden = true;
  $('#login').hidden = false;
}

async function checkAuth() {
  const magic = new URLSearchParams(location.search).get('magic');
  if (magic) {
    toast(magic === 'invalid' ? 'Dieser Zugangslink ist ungültig oder abgelaufen. Fordere einen neuen an.' : 'Anmeldung über den Link fehlgeschlagen.', 'error');
    history.replaceState(null, '', location.pathname);
  }
  const data = await api('/customer/check').catch(() => ({}));
  if (!data.authenticated || !data.customer) return showLogin();
  customer = data.customer;
  viaMagic = data.viaMagic;
  $('#login').hidden = true;
  $('#app').hidden = false;
  route();
}

$('#login-password').addEventListener('submit', async e => {
  e.preventDefault();
  const error = $('.form-error', e.target);
  error.textContent = '';
  try {
    await api('/customer/login', { method: 'POST', body: { email: $('#email').value, password: $('#password').value } });
    e.target.reset();
    await checkAuth();
  } catch (err) { error.textContent = err.message; }
});

$('#login-link').addEventListener('submit', async e => {
  e.preventDefault();
  const error = $('.form-error', e.target);
  const button = $('button.btn', e.target);
  error.textContent = '';
  button.disabled = true;
  try {
    await api('/customer/magic-link', { method: 'POST', body: { email: $('#link-email').value } });
    e.target.reset();
    toast('Falls ein Konto zu dieser Adresse existiert, ist der Link unterwegs.');
  } catch (err) {
    error.textContent = err.message;
  } finally {
    button.disabled = false;
  }
});

// ==================== AKTIONEN ====================
const ACTIONS = {
  theme: () => window.toggleTheme(),
  logout: async () => {
    await api('/customer/logout', { method: 'POST' }).catch(() => {});
    history.replaceState(null, '', location.pathname);
    showLogin();
  },
  invoice: el => openInvoice(Number(el.dataset.id)),
  quote: el => openQuote(Number(el.dataset.id)),
  'quote-accept': el => answerQuote(Number(el.dataset.id), true),
  'quote-decline': el => answerQuote(Number(el.dataset.id), false),
  print: () => {
    document.body.classList.add('printing-invoice');
    window.print();
  },
  'close-dialog': el => el.closest('dialog').close(),
  'cancel-appointment': async el => {
    if (!confirm('Termin wirklich absagen?')) return;
    try {
      await api(`/customer/appointments/${el.dataset.id}`, { method: 'DELETE' });
      toast('Termin abgesagt');
      route();
    } catch (e) { toast(e.message, 'error'); }
  },
};

document.addEventListener('click', e => {
  const mode = e.target.closest('[data-login-mode]')?.dataset.loginMode;
  if (mode) {
    $('#login-password').hidden = mode !== 'password';
    $('#login-link').hidden = mode !== 'link';
    return;
  }
  const action = e.target.closest('[data-action]');
  if (action) return ACTIONS[action.dataset.action]?.(action);
  if (e.target.matches('[data-zoom]')) {
    $('#image-full').src = e.target.src;
    $('#image-full').alt = e.target.alt;
    $('#image-dialog').showModal();
  } else if (e.target.closest('#image-dialog') || e.target.matches('dialog')) {
    e.target.closest('dialog').close();
  }
});
window.addEventListener('afterprint', () => document.body.classList.remove('printing-invoice'));
$('#invoice-dialog').addEventListener('close', () => {
  if (/^#\/(rechnungen|angebote)\//.test(location.hash)) history.replaceState(null, '', '#/rechnungen');
});
window.addEventListener('hashchange', route);

checkAuth();
