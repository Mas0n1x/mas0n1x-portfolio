/*
 * Copyright (c) 2024-2026 DEV Mas0n1x. Alle Rechte vorbehalten.
 *
 * Projekt-Auswahl fuer die Startseite aus scripts/seed-projects.json in die
 * Tabelle `github_projects` schreiben. Bilder liegen in scripts/seed-assets/.
 *
 * Standardmaessig werden NUR noch nicht gepflegte Repos befuellt: was im Admin
 * bearbeitet wurde, bleibt unangetastet. Der Lauf ist beliebig wiederholbar.
 *
 * NUTZUNG (Backend muss gestoppt sein — der laufende Prozess haelt die DB
 * im Speicher und wuerde die Datei ueberschreiben):
 *
 *   docker compose stop backend
 *   docker compose run --rm backend node scripts/seed-portfolio-projects.js --sync
 *   docker compose start backend
 *
 *   --sync    vorher alle Repos frisch von GitHub holen (braucht GITHUB_TOKEN)
 *   --force   auch bereits gepflegte Eintraege mit der JSON-Datei ueberschreiben
 */
const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB = path.join(__dirname, '..', 'data', 'portfolio.db');
const ASSETS = path.join(__dirname, 'seed-assets');
const UPLOADS = path.join(__dirname, '..', 'uploads');
const CURATION = require('./seed-projects.json');

const IMG = (names) => JSON.stringify(names.map((n, i) => ({ path: `/uploads/${n}`, order: i })));

async function main() {
  const doSync = process.argv.includes('--sync');
  const force = process.argv.includes('--force');
  const SQL = await initSqlJs();
  const db = new SQL.Database(fs.readFileSync(DB));
  const get = (sql, p = []) => { const s = db.prepare(sql); s.bind(p); const r = s.step() ? s.getAsObject() : null; s.free(); return r; };

  // Spalten anlegen, falls das Skript vor dem ersten Start des neuen Backends laeuft
  for (const col of ['group_name', 'group_desc']) {
    try { db.run(`ALTER TABLE github_projects ADD COLUMN ${col} TEXT`); } catch (e) { /* vorhanden */ }
  }

  if (doSync) {
    const token = process.env.GITHUB_TOKEN;
    if (!token) throw new Error('--sync gesetzt, aber GITHUB_TOKEN fehlt');
    const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'portfolio-seed', 'X-GitHub-Api-Version': '2022-11-28' };
    let repos = [];
    for (let page = 1; page <= 5; page++) {
      const r = await fetch(`https://api.github.com/user/repos?per_page=100&page=${page}&affiliation=owner,organization_member&sort=pushed`, { headers });
      if (!r.ok) throw new Error('GitHub API ' + r.status);
      const d = await r.json(); repos = repos.concat(d);
      if (d.length < 100) break;
    }
    for (const repo of repos) {
      const vals = [repo.full_name, repo.name, repo.owner ? repo.owner.login : '', repo.description || '', repo.language || '', repo.html_url, JSON.stringify(repo.topics || []), repo.stargazers_count || 0, repo.private ? 1 : 0, repo.pushed_at || '', repo.homepage || ''];
      const ex = get('SELECT repo_id FROM github_projects WHERE repo_id = ?', [repo.id]);
      if (ex) db.run('UPDATE github_projects SET full_name=?,name=?,owner=?,gh_description=?,gh_language=?,gh_url=?,gh_topics=?,gh_stars=?,gh_private=?,gh_pushed_at=?,gh_homepage=? WHERE repo_id=?', [...vals, repo.id]);
      else db.run('INSERT INTO github_projects (repo_id,full_name,name,owner,gh_description,gh_language,gh_url,gh_topics,gh_stars,gh_private,gh_pushed_at,gh_homepage) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [repo.id, ...vals]);
    }
    console.log('sync: upserted', repos.length, 'repos');
  }

  if (!fs.existsSync(UPLOADS)) fs.mkdirSync(UPLOADS, { recursive: true });
  let added = 0, kept = 0; const missing = [];
  for (const [order, c] of CURATION.entries()) {
    const row = get('SELECT * FROM github_projects WHERE lower(full_name) = lower(?)', [c.fn]);
    if (!row) { missing.push(c.fn); continue; }
    if (row.custom_title && !force) {
      // Gepflegter Eintrag: Inhalte bleiben, nur eine fehlende Gruppen-Zuordnung wird ergaenzt
      db.run('UPDATE github_projects SET group_name = COALESCE(group_name, ?), group_desc = COALESCE(group_desc, ?) WHERE repo_id = ?',
        [c.group || null, c.groupDesc || null, row.repo_id]);
      kept++; continue;
    }
    for (const img of c.images) {
      const src = path.join(ASSETS, img);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(UPLOADS, img));
      else console.warn('  Bild fehlt:', img);
    }
    db.run(
      'UPDATE github_projects SET selected=1, custom_title=?, custom_desc=?, detail_desc=?, custom_tags=?, custom_link=?, images=?, status=?, sort_order=?, group_name=?, group_desc=? WHERE repo_id=?',
      [c.title, c.desc, c.detail, JSON.stringify(c.tags), c.link || '', IMG(c.images), c.status, order, c.group || null, c.groupDesc || null, row.repo_id]
    );
    added++;
  }
  // Wurde neu befuellt, einmal die Reihenfolge aller Eintraege angleichen
  if (added) {
    CURATION.forEach((c, order) => db.run('UPDATE github_projects SET sort_order = ? WHERE lower(full_name) = lower(?)', [order, c.fn]));
  }
  console.log('befuellt:', added, '| unveraendert:', kept, '| fehlende Repos:', missing.join(', ') || '-');
  if (missing.length && !doSync) console.log('  Tipp: mit --sync erneut ausfuehren, um die Repos zu holen.');

  fs.writeFileSync(`${DB}.tmp`, Buffer.from(db.export()));
  fs.renameSync(`${DB}.tmp`, DB); // nie eine halb geschriebene DB hinterlassen
  console.log('DB geschrieben:', DB);
}
main().catch(e => { console.error(e); process.exit(1); });
