/*
 * Mas0n1x Portfolio
 * Copyright (c) 2024-2026 DEV Mas0n1x.
 * Alle Rechte vorbehalten.
 */

// Schlanker Outbound-Helfer zur zentralen Bot-Zentrale (Homelab-Dashboard).
// Ersetzt den früher in-process laufenden Discord-Bot: statt selbst Nachrichten
// zu senden, meldet das Portfolio nur noch Ereignisse an die Bot-Zentrale, die
// den eigentlichen Versand übernimmt. Fire-and-forget: wirft nie, blockiert nie.

let _warned = false;

/**
 * Meldet ein Ereignis an die Bot-Zentrale. Fehlt die Konfiguration
 * (BOT_HUB_URL / BOT_HUB_TOKEN), passiert still nichts.
 * @param {object} event - z.B. { type: 'request', request, customer } oder { type: 'alert', title, description }
 */
function notifyBotHub(event) {
  const url = process.env.BOT_HUB_URL;
  const token = process.env.BOT_HUB_TOKEN;
  if (!url || !token) {
    if (!_warned) {
      console.warn('[botHub] BOT_HUB_URL/BOT_HUB_TOKEN nicht gesetzt — Bot-Benachrichtigungen deaktiviert.');
      _warned = true;
    }
    return;
  }

  try {
    fetch(`${url}/api/bots/portfolio/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(10000)
    }).catch((e) => {
      console.error('[botHub] Zustellung fehlgeschlagen:', e.message);
    });
  } catch (e) {
    // Absolute Absicherung — darf den Aufrufer niemals stören.
    console.error('[botHub] Unerwarteter Fehler:', e.message);
  }
}

/**
 * Echte Statusprüfung für den Admin: erreicht das Portfolio die Bot-Zentrale,
 * gilt der Schlüssel und ist der Bot mit Discord verbunden? Postet nichts.
 * @returns {Promise<{ok: boolean, status: string, detail?: string}>}
 */
async function checkBotHub() {
  const url = process.env.BOT_HUB_URL;
  const token = process.env.BOT_HUB_TOKEN;
  const bad = (status, detail) => ({ ok: false, status, detail });
  if (!url || !token) return bad('Nicht konfiguriert', 'BOT_HUB_URL oder BOT_HUB_TOKEN fehlt');

  try {
    const r = await fetch(`${url}/api/bots/portfolio/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ type: 'ping' }),
      signal: AbortSignal.timeout(6000)
    });
    if (r.status === 401) return bad('Schlüssel abgelehnt', 'BOT_HUB_TOKEN passt nicht zur Bot-Zentrale');
    if (!r.ok) return bad(`Bot-Zentrale meldet Fehler (HTTP ${r.status})`);
    const d = await r.json();
    if (!d.connected) return bad('Bot nicht mit Discord verbunden', 'Bot-Zentrale ist erreichbar');
    if (!d.channel) return bad('Kein Anfragen-Kanal eingestellt', 'Im Dashboard unter Bots festlegen');
    return { ok: true, status: 'Verbunden', detail: 'Bot ist online, Anfragen-Kanal eingestellt' };
  } catch (e) {
    return bad('Bot-Zentrale nicht erreichbar', e.cause?.code || e.message);
  }
}

module.exports = { notifyBotHub, checkBotHub };
