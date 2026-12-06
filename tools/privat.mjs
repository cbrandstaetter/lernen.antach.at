// Kennwortgeschützter Bereich: Inhalte aus privat/ verschlüsseln bzw. wiederherstellen.
//
//   node tools/privat.mjs verschluesseln   privat/  ->  data/privat.enc
//   node tools/privat.mjs entschluesseln   data/privat.enc  ->  privat/  (z. B. auf einem neuen Rechner)
//
// privat/ ist in .gitignore und wird nie committet; die verschlüsselte Datei data/privat.enc schon.
// privat/katalog.json enthält den Katalog-Teil des Bereichs ({ "klassen": [ … ] }), alle anderen
// *.json-Dateien darunter sind Quiz- oder Lernkarten-Dateien. Ihr Pfad (z. B. "privat/itil/grundbegriffe.json")
// wird im Katalog als "datei" bzw. in "pool" angegeben.
//
// Kennwort: wird verdeckt abgefragt (oder aus der Umgebungsvariable LERNEN_PASSWORT gelesen).
// Verfahren: PBKDF2-SHA256 (600 000 Runden, zufälliges Salz) -> AES-256-GCM, passend zu WebCrypto in assets/app.js.
// Die verschlüsselte Datei ist öffentlich abrufbar: nur ein langes Kennwort (Passphrase) schützt wirklich.
import { webcrypto as crypto } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'privat');
const ENC = path.join(ROOT, 'data', 'privat.enc');
const ITER = 600000;
const b64 = buf => Buffer.from(buf).toString('base64');

function frage(text) {
  if (process.env.LERNEN_PASSWORT) return Promise.resolve(process.env.LERNEN_PASSWORT);
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.includes(text)) rl.output.write(s); };  // Eingabe nicht anzeigen
    rl.question(text, antwort => { rl.close(); process.stdout.write('\n'); resolve(antwort); });
  });
}

async function schluessel(kennwort, salt) {
  const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(kennwort), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER },
    basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

function jsonDateien(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? jsonDateien(p) : e.name.endsWith('.json') ? [p] : [];
  });
}

async function verschluesseln() {
  const katalog = JSON.parse(fs.readFileSync(path.join(SRC, 'katalog.json'), 'utf8'));
  const dateien = {};
  for (const p of jsonDateien(SRC)) {
    const rel = path.relative(ROOT, p).split(path.sep).join('/');
    if (rel !== 'privat/katalog.json') dateien[rel] = JSON.parse(fs.readFileSync(p, 'utf8'));
  }
  // Verweise im Katalog prüfen, damit kein Quiz ins Leere zeigt
  const fehlt = JSON.stringify(katalog).match(/privat\/[^"]+\.json/g)?.filter(d => !dateien[d]) || [];
  if (fehlt.length) throw new Error(`Im Katalog verwiesen, aber nicht vorhanden: ${fehlt.join(', ')}`);

  const kennwort = await frage('Kennwort: ');
  if (!process.env.LERNEN_PASSWORT && kennwort !== await frage('Kennwort wiederholen: ')) throw new Error('Kennwörter stimmen nicht überein.');
  if (kennwort.length < 12) console.warn('Warnung: Kennwort unter 12 Zeichen. Die Datei ist öffentlich – eine lange Passphrase ist sicherer.');

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const klar = new TextEncoder().encode(JSON.stringify({ schule: katalog, dateien }));
  const daten = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await schluessel(kennwort, salt), klar);
  fs.writeFileSync(ENC, JSON.stringify({ v: 1, kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(iv), daten: b64(daten) }) + '\n');
  console.log(`${path.relative(ROOT, ENC)} geschrieben: ${Object.keys(dateien).length} Dateien, ${(klar.length / 1024).toFixed(0)} KB Klartext.`);
}

async function entschluesseln() {
  const enc = JSON.parse(fs.readFileSync(ENC, 'utf8'));
  const kennwort = await frage('Kennwort: ');
  const key = await schluessel(kennwort, Buffer.from(enc.salt, 'base64'));
  let klar;
  try {
    klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(enc.iv, 'base64') }, key, Buffer.from(enc.daten, 'base64'));
  } catch (e) { throw new Error('Kennwort falsch.'); }
  const { schule, dateien } = JSON.parse(new TextDecoder().decode(klar));
  const schreiben = (rel, obj) => {
    const p = path.join(ROOT, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n');
  };
  schreiben('privat/katalog.json', schule);
  for (const [rel, obj] of Object.entries(dateien)) schreiben(rel, obj);
  console.log(`privat/ wiederhergestellt: ${Object.keys(dateien).length + 1} Dateien.`);
}

const cmd = process.argv[2];
const fn = { verschluesseln, entschluesseln }[cmd];
if (!fn) {
  console.log('Aufruf: node tools/privat.mjs verschluesseln | entschluesseln');
  process.exit(1);
}
fn().catch(e => { console.error(e.message); process.exit(1); });
