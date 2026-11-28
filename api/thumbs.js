/*
 * Mas0n1x Portfolio
 * Copyright (c) 2024-2026 DEV Mas0n1x.
 * Alle Rechte vorbehalten.
 */
// Vorschaubilder für die Projektkarten: uploads/<datei> → uploads/thumbs/<datei>.webp
const fs = require('fs');
const path = require('path');

const UPLOADS = path.join(__dirname, '..', 'uploads');
const THUMBS = path.join(UPLOADS, 'thumbs');
const WIDTH = 960; // reicht für die größte Karte auf hochauflösenden Displays

let sharp = null;
try {
  sharp = require('sharp');
  sharp.concurrency(1); // der Server soll nebenbei weiter antworten
} catch (e) {
  console.warn('Vorschaubilder aus, sharp nicht verfügbar:', e.message);
}

// Nur Rasterbilder direkt in uploads/ (keine Kunden-Anhänge, GIFs bleiben animiert)
function fileName(imagePath) {
  const match = /^\/uploads\/([^/\\]+\.(jpe?g|png|webp))$/i.exec(String(imagePath || ''));
  return match ? match[1] : null;
}

// Ergänzt "thumb", sobald die Datei existiert – sonst nutzt die Seite das Original.
function withThumb(image) {
  const name = fileName(image && image.path);
  if (!name || !fs.existsSync(path.join(THUMBS, `${name}.webp`))) return image;
  return { ...image, thumb: `/uploads/thumbs/${name}.webp` };
}

async function makeThumb(name) {
  const source = path.join(UPLOADS, name);
  const target = path.join(THUMBS, `${name}.webp`);
  if (!fs.existsSync(source)) return false;
  if (fs.existsSync(target) && fs.statSync(target).mtimeMs >= fs.statSync(source).mtimeMs) return false;
  await sharp(source).rotate().resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 80 }).toFile(`${target}.tmp`);
  fs.renameSync(`${target}.tmp`, target);
  return true;
}

// Fehlende Vorschaubilder nacheinander erzeugen; Aufrufe reihen sich ein.
let queue = Promise.resolve();
function ensureThumbs(imagePaths) {
  if (!sharp) return queue;
  queue = queue.then(async () => {
    fs.mkdirSync(THUMBS, { recursive: true });
    let made = 0;
    for (const name of imagePaths.map(fileName).filter(Boolean)) {
      try { if (await makeThumb(name)) made++; } catch (e) { console.error(`Vorschaubild ${name}:`, e.message); }
    }
    if (made) console.log(`${made} Vorschaubild(er) erzeugt`);
  }).catch(e => console.error('Vorschaubilder:', e.message));
  return queue;
}

module.exports = { ensureThumbs, withThumb };
