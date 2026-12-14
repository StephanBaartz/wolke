// Server-Reiter: Dateien direkt auf dem Rechner ansehen – NUR LESEN.
// Läuft mit den Rechten des Dienstbenutzers. Nichts wird verändert, gelöscht oder verschoben.
// Gelesen wird nur innerhalb der eingestellten Wurzeln (server.wurzeln).
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { CFG, DATEN } from './einstellungen.mjs';

const CACHE_VORSCHAU = path.join(DATEN, 'vorschau-server');
const CACHE_GROESSE = path.join(DATEN, 'groessen.json');
fs.mkdirSync(CACHE_VORSCHAU, { recursive: true, mode: 0o700 });

const S = CFG.server;
const NIE_MESSEN = ['/proc', '/sys', '/dev', '/run', ...S.nieMessen];
const GESPERRT = ['/proc', '/sys', '/dev'];
const WURZELN = S.wurzeln;
// Pfad liegt in einer Wurzel?
const innen = p => WURZELN.some(w => w === '/' || p === w || p.startsWith(w + '/'));
// Pfad liegt oberhalb einer Wurzel (nur zum Hinnavigieren, zeigt dann nur den Weg zu den Wurzeln)
const oberhalb = p => !innen(p) && WURZELN.some(w => p === '/' || w.startsWith(p + '/'));
// Auch Verweise (Symlinks) dürfen nicht aus den Wurzeln herausführen
async function echtInnen(p) {
  try { return innen(await fsp.realpath(p)); } catch (e) { return e.code === 'ENOENT' ? innen(p) : false; }
}

// Wichtige Orte für den Startblick „Wo liegt was“
const ORTE = S.orte;

const TYPEN = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp',
  heic: 'image/heic', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/ogg', aac: 'audio/aac',
  pdf: 'application/pdf', json: 'application/json', zip: 'application/zip', gz: 'application/gzip', html: 'text/html', htm: 'text/html',
  md: 'text/markdown', csv: 'text/csv', xml: 'text/xml', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css',
};
const TEXT_ENDUNGEN = /\.(txt|md|log|conf|cfg|ini|yml|yaml|toml|env|sh|py|js|mjs|cjs|ts|json|service|timer|socket|rules|list|csv|tsv|sql|xml|html|css|go|rs|c|h|php|rb|lua)$/i;
function mimeVon(name) {
  const e = name.toLowerCase().split('.').pop();
  if (TYPEN[e]) return TYPEN[e];
  if (TEXT_ENDUNGEN.test(name) || /^(Dockerfile|Makefile|Caddyfile|README|LICENSE|hosts|fstab|crontab|\.?[a-z]+rc)$/i.test(name)) return 'text/plain';
  return 'application/octet-stream';
}

function sauber(p) {
  if (typeof p !== 'string' || !p.startsWith('/') || p.includes('\0')) return null;
  const r = path.posix.normalize(p);
  return r.length > 1 ? r.replace(/\/$/, '') : r;
}
const gesperrt = p => GESPERRT.some(g => p === g || p.startsWith(g + '/'));

// ---------- Ordner lesen ----------
async function liste(p) {
  let namen;
  try { namen = await fsp.readdir(p, { withFileTypes: true }); }
  catch (e) { return { fehler: e.code === 'EACCES' || e.code === 'EPERM' ? 'Kein Zugriff – dieser Ordner gehört einem anderen Benutzer (z. B. root).' : e.code === 'ENOENT' ? 'Diesen Ordner gibt es nicht.' : e.code === 'ENOTDIR' ? 'Das ist kein Ordner.' : `Nicht lesbar (${e.code})`, code: e.code === 'ENOENT' ? 404 : 403 }; }
  if (namen.length > 5000) namen = namen.slice(0, 5000);
  const ein = await Promise.all(namen.map(async d => {
    const voll = path.posix.join(p, d.name);
    let st = null, link = null;
    try {
      if (d.isSymbolicLink()) { link = await fsp.readlink(voll).catch(() => '?'); st = await fsp.stat(voll).catch(() => null); }
      else st = await fsp.lstat(voll);
    } catch {}
    const ordner = st ? st.isDirectory() : d.isDirectory();
    let lesbar = true;
    try { await fsp.access(voll, ordner ? fs.constants.R_OK | fs.constants.X_OK : fs.constants.R_OK); } catch { lesbar = false; }
    const spezial = st && !st.isFile() && !st.isDirectory();
    return {
      name: d.name, pfad: voll, ordner, groesse: ordner ? null : (st?.size ?? 0), geaendert: st ? st.mtimeMs : 0,
      mime: ordner ? 'httpd/unix-directory' : spezial ? 'inode/special' : mimeVon(d.name), lesbar, link, kaputt: !!link && !st,
      besitzer: st?.uid === process.getuid?.() ? null : (st?.uid === 0 ? 'root' : st ? String(st.uid) : null),
      rechte: st ? (st.mode & 0o777).toString(8) : null, spezial, mount: false,
    };
  }));
  const groessen = groessenCache();
  for (const e of ein) if (e.ordner) { const g = groessen[e.pfad]; if (g && Date.now() - g.zeit < 864e5) { e.groesse = g.bytes; e.geschaetzt = g.teil; } }
  return { eintraege: ein, ordnerGroesse: groessen[p]?.bytes ?? null };
}

// ---------- Ordnergrößen (du im Hintergrund, eine Messung zur Zeit, schonend) ----------
let gCache = null;
function groessenCache() {
  if (!gCache) { try { gCache = JSON.parse(fs.readFileSync(CACHE_GROESSE, 'utf8')); } catch { gCache = {}; } }
  return gCache;
}
let gSpeichern = null;
function cacheSpeichern() {
  clearTimeout(gSpeichern);
  gSpeichern = setTimeout(() => { fs.writeFileSync(CACHE_GROESSE + '.tmp', JSON.stringify(gCache), { mode: 0o600 }); fs.renameSync(CACHE_GROESSE + '.tmp', CACHE_GROESSE); }, 1000);
}
const warteschlange = []; let misst = false;
const laufend = new Map();
function messen(p) {
  const c = groessenCache();
  if (c[p] && Date.now() - c[p].zeit < 864e5) return Promise.resolve(c[p]);
  if (laufend.has(p)) return laufend.get(p);
  const pr = new Promise(ok => { warteschlange.push({ p, ok }); naechsteMessung(); });
  laufend.set(p, pr);
  return pr;
}
async function naechsteMessung() {
  if (misst || !warteschlange.length) return;
  misst = true;
  const { p, ok } = warteschlange.shift();
  const ergebnis = await new Promise(fertig => {
    if (NIE_MESSEN.some(n => p === n || p.startsWith(n + '/'))) return fertig({ bytes: null, grund: GESPERRT.some(n => p === n || p.startsWith(n + '/')) || p.startsWith('/run') ? 'Systemordner' : 'Wird nicht durchgezählt (Einstellung nieMessen)' });
    const args = ['-n', '19', 'ionice', '-c3', 'timeout', '60', 'du', '-sxb'];
    for (const n of NIE_MESSEN) if (n.startsWith(p + '/')) args.push(`--exclude=${n}`);
    args.push(p);
    const k = spawn('nice', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let aus = '', fehlerTeil = false;
    k.stdout.on('data', d => aus += d);
    k.stderr.on('data', d => { if (/Permission|Keine Berechtigung|denied/i.test(d)) fehlerTeil = true; });
    k.on('close', code => {
      const bytes = parseInt(aus.split('\t')[0]);
      if (code === 124) return fertig({ bytes: null, grund: 'Sehr groß – Messung abgebrochen' });
      const teil = fehlerTeil || NIE_MESSEN.some(n => n.startsWith(p + '/'));
      if (fehlerTeil && (isNaN(bytes) || bytes < 1e6)) return fertig({ bytes: null, grund: 'Inhalt gehört root – ohne Leserecht nicht messbar' });
      fertig({ bytes: isNaN(bytes) ? null : bytes, teil });
    });
    k.on('error', () => fertig({ bytes: null }));
  });
  ergebnis.zeit = Date.now();
  groessenCache()[p] = ergebnis; cacheSpeichern();
  laufend.delete(p); ok(ergebnis);
  misst = false; naechsteMessung();
}

// ---------- Datenträger ----------
async function platten() {
  return new Promise(ok => {
    const k = spawn('df', ['-B1', '--output=source,fstype,size,used,avail,target', '-x', 'tmpfs', '-x', 'devtmpfs', '-x', 'squashfs', '-x', 'overlay', '-x', 'efivarfs']);
    let aus = ''; k.stdout.on('data', d => aus += d);
    k.on('close', () => ok(aus.trim().split('\n').slice(1).map(z => {
      const [quelle, typ, gesamt, belegt, frei, ...ziel] = z.trim().split(/\s+/);
      return { quelle, typ, gesamt: +gesamt, belegt: +belegt, frei: +frei, ziel: ziel.join(' ') };
    }).filter(x => !x.ziel.startsWith('/boot') && !x.ziel.startsWith('/snap'))));
    k.on('error', () => ok([]));
  });
}
const NAMEN_PLATTEN = S.plattenNamen;

async function orte() {
  const pl = await platten();
  const gr = groessenCache();
  const gruppen = await Promise.all(ORTE.map(async g => ({
    gruppe: g.gruppe,
    orte: (await Promise.all(g.orte.map(async ([p, titel, text]) => {
      if (!innen(p)) return null;
      const st = await fsp.stat(p).catch(() => null);
      if (!st) return null;
      let lesbar = true; try { await fsp.access(p, fs.constants.R_OK | fs.constants.X_OK); } catch { lesbar = false; }
      return { pfad: p, titel, text, lesbar, groesse: gr[p]?.bytes ?? null, grund: gr[p]?.grund || null };
    }))).filter(Boolean),
  })));
  const sichtbar = pl.filter(x => innen(x.ziel) || WURZELN.some(w => w.startsWith(x.ziel === '/' ? '/' : x.ziel + '/')));
  return { platten: sichtbar.map(x => ({ ...x, name: NAMEN_PLATTEN[x.ziel] || x.ziel })), gruppen };
}

// ---------- Suche (nach Name, mit Grenze) ----------
function suche(wo, q) {
  return new Promise(ok => {
    const muster = `*${q.replace(/[\\*?[\]]/g, m => '\\' + m)}*`;
    const args = ['-n', '19', 'ionice', '-c3', 'timeout', '12', 'find', wo, '-xdev'];
    for (const n of NIE_MESSEN) if (n === wo || n.startsWith(wo + '/') || wo === '/') args.push('(', '-path', n, '-prune', ')', '-o');
    args.push('-iname', muster, '-print');
    const k = spawn('nice', args, { stdio: ['ignore', 'pipe', 'ignore'] });
    const treffer = []; let rest = '';
    k.stdout.on('data', d => {
      rest += d; const z = rest.split('\n'); rest = z.pop();
      for (const t of z) { if (t && t !== wo && innen(t)) treffer.push(t); if (treffer.length >= 300) { k.kill(); break; } }
    });
    k.on('close', code => ok({ treffer, abgebrochen: code === 124 || treffer.length >= 300 }));
    k.on('error', () => ok({ treffer: [], abgebrochen: true }));
  });
}
async function eintragZu(p) {
  try {
    const st = await fsp.stat(p);
    return { name: path.posix.basename(p), pfad: p, ordner: st.isDirectory(), groesse: st.isDirectory() ? null : st.size, geaendert: st.mtimeMs,
      mime: st.isDirectory() ? 'httpd/unix-directory' : mimeVon(p), lesbar: true };
  } catch { return null; }
}

// ---------- Vorschaubilder (ffmpeg, zwischengespeichert) ----------
let vorschauLaeuft = 0; const vorschauWarten = [];
async function vorschau(p, g, res) {
  const st = await fsp.stat(p).catch(() => null);
  if (!st || !st.isFile()) { res.writeHead(404); return res.end(); }
  const m = mimeVon(p);
  if (!/^(image|video)\//.test(m) || st.size > 800 * 1024 * 1024) { res.writeHead(415); return res.end(); }
  const schl = crypto.createHash('sha1').update(`${p}|${st.size}|${st.mtimeMs}|${g}`).digest('hex');
  const ziel = path.join(CACHE_VORSCHAU, schl + '.jpg');
  if (!fs.existsSync(ziel)) {
    if (vorschauLaeuft >= 2) await new Promise(ok => vorschauWarten.push(ok));
    vorschauLaeuft++;
    try {
      await new Promise((ok, weh) => {
        const vf = `scale=${g}:${g}:force_original_aspect_ratio=increase,crop=${g}:${g}`;
        const args = ['-n', '15', 'ffmpeg', '-v', 'error', '-y', ...(m.startsWith('video') ? ['-ss', '1'] : []), '-i', p, '-frames:v', '1', '-vf', vf, '-q:v', '4', ziel + '.tmp.jpg'];
        const k = spawn('nice', args, { stdio: 'ignore' });
        const t = setTimeout(() => k.kill('SIGKILL'), 20000);
        k.on('close', c => { clearTimeout(t); c === 0 ? ok() : weh(); }); k.on('error', weh);
      });
      fs.renameSync(ziel + '.tmp.jpg', ziel);
    } catch { fs.rmSync(ziel + '.tmp.jpg', { force: true }); res.writeHead(415); return res.end(); }
    finally { vorschauLaeuft--; vorschauWarten.shift()?.(); }
  }
  res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' });
  await pipeline(fs.createReadStream(ziel), res).catch(() => {});
}

// ---------- Datei ausliefern (mit Range für Video/PDF) ----------
async function datei(req, res, p, herunterladen) {
  let st;
  try { st = await fsp.stat(p); } catch (e) { res.writeHead(e.code === 'ENOENT' ? 404 : 403, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ fehler: e.code === 'ENOENT' ? 'Nicht gefunden' : 'Kein Zugriff' })); }
  if (!st.isFile()) { res.writeHead(400); return res.end(); }
  try { await fsp.access(p, fs.constants.R_OK); } catch { res.writeHead(403, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ fehler: 'Kein Leserecht' })); }
  const typ = mimeVon(p);
  const kopf = {
    'Content-Type': typ.startsWith('text/') ? typ + '; charset=utf-8' : typ, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store',
    'Last-Modified': new Date(st.mtimeMs).toUTCString(),
  };
  if (herunterladen) kopf['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(path.posix.basename(p))}`;
  if (/html|xml|svg|javascript/.test(typ)) kopf['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (r && st.size) {
    let a = r[1] === '' ? st.size - +r[2] : +r[1];
    let b = r[1] === '' || r[2] === '' ? st.size - 1 : Math.min(+r[2], st.size - 1);
    if (a > b || a >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
    res.writeHead(206, { ...kopf, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Content-Length': b - a + 1 });
    return pipeline(fs.createReadStream(p, { start: a, end: b }), res).catch(() => {});
  }
  res.writeHead(200, { ...kopf, 'Content-Length': st.size });
  if (req.method === 'HEAD') return res.end();
  await pipeline(fs.createReadStream(p), res).catch(() => {});
}

// ---------- In Nextcloud kopieren ----------
async function nachNextcloud(p, ziel, h) {
  const st = await fsp.stat(p);
  if (!st.isFile()) throw Object.assign(new Error('Nur einzelne Dateien können kopiert werden'), { code: 400 });
  await fsp.access(p, fs.constants.R_OK).catch(() => { throw Object.assign(new Error('Keine Leserechte auf diese Datei'), { code: 403 }); });
  const zielPfad = (ziel.replace(/\/$/, '') + '/' + path.posix.basename(p)).split('/').map(encodeURIComponent).join('/');
  const url = `${h.NC}/remote.php/dav/files/${encodeURIComponent(h.user)}${zielPfad}`;
  // Nicht überschreiben
  const da = await fetch(url, { method: 'HEAD', headers: { Authorization: h.basic() } });
  if (da.ok) throw Object.assign(new Error('Im Zielordner gibt es schon eine Datei mit diesem Namen'), { code: 409 });
  const r = await fetch(url, {
    method: 'PUT', duplex: 'half', body: Readable.toWeb(fs.createReadStream(p)),
    headers: { Authorization: h.basic(), 'Content-Length': String(st.size), 'X-OC-Mtime': String(Math.floor(st.mtimeMs / 1000)), 'Content-Type': mimeVon(p) },
  });
  if (!r.ok) throw Object.assign(new Error(`Nextcloud hat abgelehnt (${r.status})`), { code: 502 });
  return { ok: true, groesse: st.size };
}

// ---------- Weiche ----------
export async function weiche(req, res, url, h) {
  const teil = url.pathname.slice('/api/server/'.length);
  const p = sauber(url.searchParams.get('pfad') || '/');
  if (!p) return h.json(res, 400, { fehler: 'Ungültiger Pfad' });
  if (gesperrt(p) && teil !== 'orte') return h.json(res, 403, { fehler: 'Systemordner werden nicht angezeigt' });
  if (teil !== 'orte' && teil !== 'groessen' && teil !== 'nachNextcloud') {
    const nurWeg = teil === 'liste' && oberhalb(p);
    if (!nurWeg && !(teil === 'suche' && oberhalb(p)) && !(await echtInnen(p))) return h.json(res, 403, { fehler: 'Dieser Ordner ist für die Wolke nicht freigegeben' });
  }
  if (teil === 'orte' && req.method === 'GET') return h.json(res, 200, await orte());
  if (teil === 'liste' && req.method === 'GET') {
    const l = await liste(p);
    if (l.fehler) return h.json(res, l.code, { fehler: l.fehler });
    if (oberhalb(p)) l.eintraege = l.eintraege.filter(e => innen(e.pfad) || oberhalb(e.pfad));
    const pl = await platten();
    const mount = pl.find(x => x.ziel === p);
    const kinderMounts = new Set(pl.map(x => x.ziel));
    l.eintraege.forEach(e => { if (kinderMounts.has(e.pfad)) e.mount = true; });
    return h.json(res, 200, { ...l, platte: mount || null });
  }
  if (teil === 'groessen' && req.method === 'POST') {
    // Größen der angefragten Unterordner messen (nacheinander) und zurückgeben, was schon da ist
    const { pfade } = JSON.parse(await h.koerper(req));
    const sauberL = (Array.isArray(pfade) ? pfade : []).map(sauber).filter(x => x && !gesperrt(x) && innen(x)).slice(0, 200);
    const warten = +(url.searchParams.get('warten') || 0);
    const alle = sauberL.map(x => messen(x).then(r => [x, r]));
    if (warten) await Promise.race([Promise.all(alle), new Promise(z => setTimeout(z, Math.min(warten, 20000)))]);
    const c = groessenCache();
    const aus = {}; for (const x of sauberL) if (c[x]) aus[x] = { bytes: c[x].bytes, teil: c[x].teil, grund: c[x].grund };
    return h.json(res, 200, { groessen: aus, offen: sauberL.filter(x => !c[x]).length });
  }
  if (teil === 'suche' && req.method === 'GET') {
    const q = (url.searchParams.get('q') || '').trim();
    if (q.length < 2) return h.json(res, 200, { eintraege: [] });
    // Oberhalb der Wurzeln: in jeder darunterliegenden Wurzel suchen
    const orteSuche = oberhalb(p) ? WURZELN.filter(w => p === '/' || w.startsWith(p + '/')) : [p];
    let treffer = [], abgebrochen = false;
    for (const wo of orteSuche) {
      const t = await suche(wo, q); treffer.push(...t.treffer); abgebrochen ||= t.abgebrochen;
      if (treffer.length >= 300) { abgebrochen = true; break; }
    }
    const ein = (await Promise.all(treffer.slice(0, 300).map(eintragZu))).filter(Boolean);
    return h.json(res, 200, { eintraege: ein, abgebrochen });
  }
  if (teil === 'datei' && (req.method === 'GET' || req.method === 'HEAD')) return datei(req, res, p, url.searchParams.get('herunterladen') === '1');
  if (teil === 'vorschau' && req.method === 'GET') return vorschau(p, Math.min(1024, Math.max(64, +url.searchParams.get('g') || 256)), res);
  if (teil === 'nachNextcloud' && req.method === 'POST') {
    const b = JSON.parse(await h.koerper(req));
    const quelle = sauber(b.pfad); const ziel = String(b.ziel || '/');
    if (!quelle || ziel.includes('..')) return h.json(res, 400, { fehler: 'Ungültige Angaben' });
    if (gesperrt(quelle) || !(await echtInnen(quelle))) return h.json(res, 403, { fehler: 'Diese Datei ist für die Wolke nicht freigegeben' });
    try { return h.json(res, 200, await nachNextcloud(quelle, ziel, h)); }
    catch (e) { return h.json(res, e.code && typeof e.code === 'number' ? e.code : 500, { fehler: e.message }); }
  }
  h.json(res, 404, { fehler: 'Unbekannt' });
}
