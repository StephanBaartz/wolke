// Wolke – eigene Oberfläche über Nextcloud.
// Nextcloud bleibt Speicher; dieser Server liefert die PWA aus und vermittelt
// WebDAV/OCS/Vorschau mit dem App-Passwort der Sitzung. Keine Abhängigkeiten außer Node.
// Einstellungen: siehe einstellungen.mjs, config.example.json und README.md.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import * as SV from './serverdateien.mjs';
import { CFG, DATEN, darfServer } from './einstellungen.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const NC = CFG.nextcloud;
const PORT = CFG.port;
const SITZ_DATEI = path.join(DATEN, 'sitzungen.json');
const TAGE = 90;
const EINBETTEN = ["'self'", ...CFG.frameAncestors].join(' ');
const COOKIE_SICHER = CFG.cookieSicher ? ' Secure;' : '';
const VERSION = fs.readFileSync(path.join(HIER, 'public', 'version.txt'), 'utf8').trim();

// ---------- Sitzungen ----------
let sitzungen = {};
try { sitzungen = JSON.parse(fs.readFileSync(SITZ_DATEI, 'utf8')); } catch {}
let speichernGeplant = null;
function sitzungenSpeichern() {
  clearTimeout(speichernGeplant);
  speichernGeplant = setTimeout(() => {
    const tmp = SITZ_DATEI + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(sitzungen), { mode: 0o600 });
    fs.renameSync(tmp, SITZ_DATEI);
  }, 200);
}
const hash = s => crypto.createHash('sha256').update(s).digest('hex');
function cookies(req) {
  const o = {};
  for (const t of (req.headers.cookie || '').split(';')) {
    const i = t.indexOf('='); if (i > 0) o[t.slice(0, i).trim()] = decodeURIComponent(t.slice(i + 1).trim());
  }
  return o;
}
function sitzung(req) {
  const sid = cookies(req).wolke_sid; if (!sid) return null;
  const s = sitzungen[hash(sid)]; if (!s) return null;
  if (Date.now() - s.zuletzt > TAGE * 864e5) { delete sitzungen[hash(sid)]; sitzungenSpeichern(); return null; }
  if (Date.now() - s.zuletzt > 36e5) { s.zuletzt = Date.now(); sitzungenSpeichern(); }
  return s;
}
const basic = s => 'Basic ' + Buffer.from(`${s.user}:${s.pw}`).toString('base64');

// ---------- Anmelde-Bremse ----------
const fehlversuche = new Map();
function clientIp(req) {
  // Hinter einem Proxy zählt der letzte Eintrag (den setzt der Proxy selbst, er ist nicht fälschbar).
  if (CFG.hinterProxy) { const v = (req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean); if (v.length) return v[v.length - 1]; }
  return req.socket.remoteAddress;
}
function gebremst(ip) {
  const f = fehlversuche.get(ip); if (!f) return false;
  if (Date.now() - f.seit > 15 * 6e4) { fehlversuche.delete(ip); return false; }
  return f.n >= 6;
}

// ---------- Hilfen ----------
function sicherheitsKoepfe(res) {
  res.setHeader('Content-Security-Policy',
    `default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; ` +
    `script-src 'self'; worker-src 'self' blob:; connect-src 'self'; font-src 'self' data:; object-src 'none'; ` +
    `frame-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors ${EINBETTEN}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
}
function json(res, code, obj, extra = {}) {
  const b = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
  res.end(b);
}
async function koerper(req, max = 1e6) {
  const teile = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw new Error('zu groß'); teile.push(c); }
  return Buffer.concat(teile).toString('utf8');
}
function ocsFehler(d) {
  return d?.ocs?.meta?.message || 'Unbekannter Fehler';
}

// ---------- Statische Dateien ----------
const TYPEN = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
  '.bcmap': 'application/octet-stream', '.pfb': 'application/octet-stream', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8',
};
const BIBLIO = {
  '/lib/pdfjs/': path.join(HIER, 'node_modules/pdfjs-dist/build/'),
  '/lib/pdfjs-cmaps/': path.join(HIER, 'node_modules/pdfjs-dist/cmaps/'),
  '/lib/pdfjs-fonts/': path.join(HIER, 'node_modules/pdfjs-dist/standard_fonts/'),
  '/lib/hljs/': path.join(HIER, 'node_modules/@highlightjs/cdn-assets/es/'),
  '/lib/marked/': path.join(HIER, 'node_modules/marked/lib/'),
  '/lib/inter/': path.join(HIER, 'node_modules/@fontsource-variable/inter/files/'),
};
async function statisch(req, res, pfad) {
  let datei = null, lange = false;
  for (const [pre, dir] of Object.entries(BIBLIO)) {
    if (pfad.startsWith(pre)) { datei = path.join(dir, pfad.slice(pre.length)); lange = true; if (!datei.startsWith(dir)) return false; }
  }
  if (!datei) {
    if (pfad === '/' || !path.extname(pfad)) pfad = '/index.html';
    const pub = path.join(HIER, 'public');
    datei = path.join(pub, pfad);
    if (!datei.startsWith(pub)) return false;
  }
  let st; try { st = await fsp.stat(datei); } catch { return false; }
  if (!st.isFile()) return false;
  const typ = TYPEN[path.extname(datei)] || 'application/octet-stream';
  const etag = `"${st.size.toString(36)}-${st.mtimeMs.toString(36)}"`;
  const istHtml = typ.startsWith('text/html') || pfad === '/sw.js';
  const kopf = {
    'Content-Type': typ, ETag: etag,
    'Cache-Control': istHtml ? 'no-cache' : (lange || /[?&]v=/.test(req.url) ? 'public, max-age=31536000, immutable' : 'no-cache'),
  };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, kopf); return res.end(), true; }
  if (istHtml && datei.endsWith('index.html')) {
    const t = (await fsp.readFile(datei, 'utf8')).replaceAll('__V__', VERSION);
    res.writeHead(200, kopf); res.end(t); return true;
  }
  kopf['Content-Length'] = st.size;
  res.writeHead(200, kopf);
  if (req.method === 'HEAD') return res.end(), true;
  await pipeline(fs.createReadStream(datei), res).catch(() => {});
  return true;
}

// ---------- Vermittler zu Nextcloud ----------
const DAV_METHODEN = new Set(['GET', 'HEAD', 'PUT', 'DELETE', 'MKCOL', 'MOVE', 'COPY', 'PROPFIND', 'PROPPATCH', 'SEARCH', 'REPORT']);
const DURCH_REQ = ['depth', 'overwrite', 'range', 'if-range', 'if-match', 'if-none-match', 'content-type', 'content-length',
  'oc-total-length', 'x-oc-mtime', 'oc-checksum', 'accept', 'x-nc-files'];
const DURCH_RES = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'oc-etag', 'oc-fileid',
  'last-modified', 'content-disposition', 'x-oc-mtime'];

function davPfadErlaubt(rest, user) {
  // rest beginnt mit /files/<user>/, /trashbin/<user>/, /versions/<user>/, /uploads/<user>/ oder ist / (SEARCH)
  const roh = rest.split('?')[0];
  let dec; try { dec = decodeURIComponent(roh); } catch { return false; }
  if (dec.split('/').includes('..')) return false;
  if (roh === '/' || roh === '') return true;
  const m = /^\/(files|trashbin|versions|uploads)\/([^/]+)(\/|$)/.exec(dec);
  return !!m && m[2] === user;
}

async function davVermitteln(req, res, s, rest) {
  if (!DAV_METHODEN.has(req.method)) return json(res, 405, { fehler: 'Methode nicht erlaubt' });
  if (!davPfadErlaubt(rest, s.user)) return json(res, 403, { fehler: 'Kein Zugriff auf diesen Pfad' });
  const kopf = { Authorization: basic(s), 'OCS-APIRequest': 'true', 'X-Requested-With': 'XMLHttpRequest', 'Accept-Encoding': 'identity' };
  for (const h of DURCH_REQ) if (req.headers[h]) kopf[h] = req.headers[h];
  const ip = clientIp(req); if (ip) kopf['X-Forwarded-For'] = ip;
  if (req.headers.destination) {
    const d = new URL(req.headers.destination, 'http://x');
    const dr = d.pathname.replace(/^\/dav/, '');
    if (!davPfadErlaubt(dr, s.user)) return json(res, 403, { fehler: 'Ziel nicht erlaubt' });
    kopf.Destination = `${NC}/remote.php/dav${dr}`;
  }
  const mitKoerper = !['GET', 'HEAD', 'DELETE', 'MKCOL', 'MOVE', 'COPY'].includes(req.method);
  const ctl = new AbortController();
  res.on('close', () => { if (!res.writableFinished) ctl.abort(); });
  let r;
  try {
    r = await fetch(`${NC}/remote.php/dav${rest}`, {
      method: req.method, headers: kopf, redirect: 'manual', signal: ctl.signal,
      body: mitKoerper ? Readable.toWeb(req) : undefined, duplex: mitKoerper ? 'half' : undefined,
    });
  } catch (e) {
    if (ctl.signal.aborted) return;
    return json(res, 502, { fehler: 'Nextcloud nicht erreichbar' });
  }
  if (r.status === 401) { return json(res, 401, { fehler: 'Anmeldung abgelaufen' }); }
  const aus = { 'Cache-Control': 'no-store' };
  for (const h of DURCH_RES) { const v = r.headers.get(h); if (v) aus[h] = v; }
  // fetch entpackt gzip selbst – dann stimmt die Länge nicht mehr
  if (r.headers.get('content-encoding')) delete aus['content-length'];
  if (req.method === 'GET' && /[?&]herunterladen=1/.test(req.url) && !aus['content-disposition']) {
    const name = decodeURIComponent(rest.split('?')[0].split('/').filter(Boolean).pop() || 'download');
    aus['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;
  }
  // Ausführbare Inhalte nie als HTML ausliefern (Schutz vor gespeicherten Skripten)
  if (req.method === 'GET' && /html|xml|svg|javascript/i.test(aus['content-type'] || '') && !/[?&]herunterladen=1/.test(req.url)) {
    aus['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";
  }
  res.writeHead(r.status, aus);
  if (!r.body) return res.end();
  await pipeline(Readable.fromWeb(r.body), res).catch(() => {});
}

// ZIP: ganzer Ordner oder Auswahl daraus (Nextcloud ≥ 30 liefert ZIP per Accept-Kopf)
async function zipVermitteln(req, res, s, url) {
  const ordner = url.searchParams.get('ordner') || '/';
  const dateien = url.searchParams.get('dateien');
  const rest = `/files/${s.user}${ordner.split('/').map(encodeURIComponent).join('/')}`;
  if (!davPfadErlaubt(rest, s.user)) return json(res, 403, { fehler: 'Kein Zugriff' });
  const kopf = { Authorization: basic(s), Accept: 'application/zip' };
  if (dateien) kopf['X-NC-Files'] = dateien;
  const ctl = new AbortController();
  res.on('close', () => { if (!res.writableFinished) ctl.abort(); });
  let r;
  try { r = await fetch(`${NC}/remote.php/dav${rest.replace(/\/?$/, '/')}`, { headers: kopf, signal: ctl.signal }); }
  catch { return ctl.signal.aborted ? undefined : json(res, 502, { fehler: 'Nextcloud nicht erreichbar' }); }
  if (!r.ok) return json(res, r.status, { fehler: 'ZIP konnte nicht erstellt werden' });
  const name = (url.searchParams.get('name') || ordner.split('/').filter(Boolean).pop() || 'Wolke') + '.zip';
  res.writeHead(200, {
    'Content-Type': 'application/zip', 'Cache-Control': 'no-store',
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
  });
  await pipeline(Readable.fromWeb(r.body), res).catch(() => {});
}

async function vorschau(req, res, s, url) {
  const q = new URLSearchParams();
  q.set('fileId', url.searchParams.get('id') || '');
  const g = Math.min(4096, Math.max(32, +url.searchParams.get('g') || 256));
  q.set('x', g); q.set('y', g);
  const cover = url.searchParams.get('a') !== '1';
  q.set('a', cover ? '0' : '1'); q.set('mode', cover ? 'cover' : 'fill'); q.set('forceIcon', '0');
  if (url.searchParams.get('e')) q.set('c', url.searchParams.get('e'));
  let r;
  try { r = await fetch(`${NC}/index.php/core/preview?${q}`, { headers: { Authorization: basic(s) } }); }
  catch { return json(res, 502, { fehler: 'Nextcloud nicht erreichbar' }); }
  if (!r.ok) { res.writeHead(r.status === 404 ? 404 : 502, { 'Cache-Control': 'no-store' }); return res.end(); }
  res.writeHead(200, {
    'Content-Type': r.headers.get('content-type') || 'image/png',
    'Cache-Control': url.searchParams.get('e') ? 'private, max-age=2592000, immutable' : 'private, max-age=3600',
  });
  await pipeline(Readable.fromWeb(r.body), res).catch(() => {});
}

// OCS: nur Teilen + Benutzer
async function ocs(s, methode, pfad, form) {
  const r = await fetch(`${NC}/ocs/v2.php/${pfad}${pfad.includes('?') ? '&' : '?'}format=json`, {
    method: methode,
    headers: { Authorization: basic(s), 'OCS-APIRequest': 'true', Accept: 'application/json',
      ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  let d = null; try { d = await r.json(); } catch {}
  return { status: r.status, d };
}

async function speicher(res, s) {
  const r = await fetch(`${NC}/remote.php/dav/files/${s.user}/`, {
    method: 'PROPFIND', headers: { Authorization: basic(s), Depth: '0', 'Content-Type': 'application/xml' },
    body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:quota-used-bytes/><d:quota-available-bytes/></d:prop></d:propfind>',
  });
  const t = await r.text();
  const belegt = +(/<d:quota-used-bytes>(-?\d+)/.exec(t)?.[1] || 0);
  let verfuegbar = +(/<d:quota-available-bytes>(-?\d+)/.exec(t)?.[1] || -3);
  let platte = null;
  try {
    const st = await fsp.statfs(CFG.datenPlatte || '/');
    platte = { frei: st.bavail * st.bsize, gesamt: st.blocks * st.bsize };
  } catch {}
  json(res, 200, { belegt, kontingent: verfuegbar >= 0 ? belegt + verfuegbar : null, platte });
}

async function anPaperless(req, res, s) {
  if (!CFG.paperlessToken || !CFG.paperless) return json(res, 501, { fehler: 'Paperless ist nicht eingerichtet' });
  const { pfad } = JSON.parse(await koerper(req));
  const rest = `/files/${s.user}${pfad.split('/').map(encodeURIComponent).join('/')}`;
  if (!davPfadErlaubt(rest, s.user)) return json(res, 403, { fehler: 'Kein Zugriff' });
  const r = await fetch(`${NC}/remote.php/dav${rest}`, { headers: { Authorization: basic(s) } });
  if (!r.ok) return json(res, r.status, { fehler: 'Datei nicht lesbar' });
  const groesse = +r.headers.get('content-length');
  if (groesse > 200 * 1024 * 1024) return json(res, 413, { fehler: 'Datei zu groß für Paperless (max. 200 MB)' });
  const blob = new Blob([await r.arrayBuffer()], { type: r.headers.get('content-type') || 'application/octet-stream' });
  const fd = new FormData();
  const name = pfad.split('/').pop();
  fd.append('document', blob, name);
  fd.append('title', name.replace(/\.[^.]+$/, ''));
  const p = await fetch(`${CFG.paperless}/api/documents/post_document/`, {
    method: 'POST', headers: { Authorization: `Token ${CFG.paperlessToken}` }, body: fd,
  });
  const t = await p.text();
  if (!p.ok) return json(res, 502, { fehler: 'Paperless hat abgelehnt: ' + t.slice(0, 200) });
  json(res, 200, { ok: true, aufgabe: t.replace(/"/g, ''), link: CFG.paperlessUrl });
}

// ---------- Anmeldung ----------
async function anmelden(req, res) {
  const ip = clientIp(req);
  if (gebremst(ip)) return json(res, 429, { fehler: 'Zu viele Versuche. Bitte in 15 Minuten erneut probieren.' });
  let user, pass;
  try { ({ user, pass } = JSON.parse(await koerper(req, 1e4))); } catch { return json(res, 400, { fehler: 'Ungültige Anfrage' }); }
  user = String(user || '').trim(); pass = String(pass || '');
  if (!user || !pass) return json(res, 400, { fehler: 'Bitte Benutzer und Passwort eingeben' });
  const auth = 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64');
  const kopf = { Authorization: auth, 'OCS-APIRequest': 'true', Accept: 'application/json', 'X-Forwarded-For': ip,
    'User-Agent': `Wolke (${CFG.name})` };
  let r;
  try { r = await fetch(`${NC}/ocs/v2.php/core/getapppassword?format=json`, { headers: kopf }); }
  catch { return json(res, 502, { fehler: 'Nextcloud ist gerade nicht erreichbar' }); }
  let appPw = null;
  if (r.ok) appPw = (await r.json())?.ocs?.data?.apppassword;
  else if (r.status === 403) {
    // Es wurde bereits ein App-Passwort eingegeben – dann direkt verwenden.
    const u = await fetch(`${NC}/ocs/v2.php/cloud/user?format=json`, { headers: kopf });
    if (u.ok) appPw = pass;
  }
  if (!appPw) {
    const f = fehlversuche.get(ip) || { n: 0, seit: Date.now() };
    f.n++; fehlversuche.set(ip, f);
    return json(res, 401, { fehler: 'Benutzer oder Passwort stimmt nicht' });
  }
  fehlversuche.delete(ip);
  // Richtigen Benutzernamen (Groß/Klein) holen
  const ich = await fetch(`${NC}/ocs/v2.php/cloud/user?format=json`, {
    headers: { Authorization: 'Basic ' + Buffer.from(`${user}:${appPw}`).toString('base64'), 'OCS-APIRequest': 'true' },
  }).then(x => x.json()).catch(() => null);
  const id = ich?.ocs?.data?.id || user;
  const sid = crypto.randomBytes(32).toString('base64url');
  sitzungen[hash(sid)] = { user: id, name: ich?.ocs?.data?.displayname || id, pw: appPw, seit: Date.now(), zuletzt: Date.now(),
    geraet: String(req.headers['user-agent'] || '').slice(0, 160) };
  sitzungenSpeichern();
  json(res, 200, { ok: true }, {
    'Set-Cookie': `wolke_sid=${sid}; Path=/; HttpOnly;${COOKIE_SICHER} SameSite=Lax; Max-Age=${TAGE * 86400}`,
  });
}

async function abmelden(req, res) {
  const sid = cookies(req).wolke_sid;
  const s = sid && sitzungen[hash(sid)];
  if (s) {
    // App-Passwort in Nextcloud wieder entfernen
    await fetch(`${NC}/ocs/v2.php/core/apppassword`, {
      method: 'DELETE', headers: { Authorization: basic(s), 'OCS-APIRequest': 'true' },
    }).catch(() => {});
    delete sitzungen[hash(sid)]; sitzungenSpeichern();
  }
  json(res, 200, { ok: true }, { 'Set-Cookie': `wolke_sid=; Path=/; HttpOnly;${COOKIE_SICHER} SameSite=Lax; Max-Age=0` });
}

// ---------- Weiche ----------
const server = http.createServer(async (req, res) => {
  sicherheitsKoepfe(res);
  const url = new URL(req.url, 'http://wolke');
  const p = url.pathname;
  try {
    if (p === '/api/gesund') return json(res, 200, { ok: true, version: VERSION });
    // Öffentlich (vor der Anmeldung): nur Anzeigename und Vorbelegung
    if (p === '/api/vorab') return json(res, 200, { name: CFG.name, benutzer: CFG.benutzerVorgabe });
    const schreibend = !['GET', 'HEAD', 'PROPFIND', 'SEARCH', 'REPORT'].includes(req.method);
    if ((p.startsWith('/api/') || p.startsWith('/dav/')) && schreibend) {
      // Schutz vor fremden Seiten: eigener Kopf ist Pflicht (löst bei fremder Herkunft eine Vorabprüfung aus)
      if (req.headers['x-wolke'] !== '1') return json(res, 403, { fehler: 'Anfrage abgelehnt' });
    }
    if (p === '/api/anmelden' && req.method === 'POST') return await anmelden(req, res);
    if (p === '/api/abmelden' && req.method === 'POST') return await abmelden(req, res);

    if (p.startsWith('/api/') || p.startsWith('/dav/') || p === '/vorschau') {
      const s = sitzung(req);
      if (!s) return json(res, 401, { fehler: 'Nicht angemeldet' });
      if (p === '/api/ich') {
        const sv = darfServer(s.user) ? CFG.server : null;
        return json(res, 200, {
          user: s.user, name: s.name, paperless: !!(CFG.paperlessToken && CFG.paperless), immich: CFG.immichUrl || null,
          paperlessUrl: CFG.paperlessUrl || null, version: VERSION, geraet: CFG.name, nextcloudLink: CFG.nextcloudLink,
          ablage: CFG.ablage,
          server: sv ? { schnellorte: sv.schnellorte, suchStart: sv.suchStart, nichtAutoMessen: sv.nichtAutoMessen } : null });
      }
      if (p.startsWith('/dav/')) return await davVermitteln(req, res, s, req.url.slice(4));
      if (p === '/vorschau') return await vorschau(req, res, s, url);
      if (p === '/api/zip') return await zipVermitteln(req, res, s, url);
      if (p === '/api/speicher') return await speicher(res, s);
      if (p === '/api/paperless' && req.method === 'POST') return await anPaperless(req, res, s);
      if (p.startsWith('/api/server/')) {
        if (!darfServer(s.user)) return json(res, 403, { fehler: 'Der Server-Reiter ist für dieses Konto nicht freigegeben' });
        return await SV.weiche(req, res, url, { json, basic: () => basic(s), NC, user: s.user, koerper });
      }
      if (p === '/api/freigaben') {
        // Freigaben: ?pfad=/x (für eine Datei) oder alle eigenen
        if (req.method === 'GET') {
          const pf = url.searchParams.get('pfad');
          const q = pf ? `apps/files_sharing/api/v1/shares?path=${encodeURIComponent(pf)}&reshares=true`
                       : 'apps/files_sharing/api/v1/shares';
          const { status, d } = await ocs(s, 'GET', q);
          if (status !== 200) return json(res, status === 404 ? 200 : status, status === 404 ? [] : { fehler: ocsFehler(d) });
          let liste = d.ocs.data;
          if (url.searchParams.get('mitmir') === '1') {
            const m = await ocs(s, 'GET', 'apps/files_sharing/api/v1/shares?shared_with_me=true');
            liste = liste.concat((m.d?.ocs?.data || []).map(x => ({ ...x, _mitMir: true })));
          }
          return json(res, 200, liste);
        }
        if (req.method === 'POST') {
          const b = JSON.parse(await koerper(req));
          const { status, d } = await ocs(s, 'POST', 'apps/files_sharing/api/v1/shares', {
            path: b.pfad, shareType: '3', permissions: String(b.rechte || 1), ...(b.label ? { label: b.label } : {}) });
          return json(res, status === 200 ? 200 : 400, status === 200 ? d.ocs.data : { fehler: ocsFehler(d) });
        }
      }
      const fm = /^\/api\/freigaben\/(\d+)$/.exec(p);
      if (fm) {
        if (req.method === 'PUT') {
          const b = JSON.parse(await koerper(req));
          const erlaubt = ['expireDate', 'password', 'permissions', 'label', 'note', 'hideDownload'];
          let letzte = null;
          for (const k of erlaubt) if (k in b) {
            const { status, d } = await ocs(s, 'PUT', `apps/files_sharing/api/v1/shares/${fm[1]}`, { [k]: String(b[k] ?? '') });
            if (status !== 200) return json(res, 400, { fehler: ocsFehler(d) });
            letzte = d.ocs.data;
          }
          return json(res, 200, letzte || {});
        }
        if (req.method === 'DELETE') {
          const { status, d } = await ocs(s, 'DELETE', `apps/files_sharing/api/v1/shares/${fm[1]}`);
          return json(res, status === 200 ? 200 : 400, status === 200 ? { ok: true } : { fehler: ocsFehler(d) });
        }
      }
      return json(res, 404, { fehler: 'Unbekannt' });
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (await statisch(req, res, p)) return;
    }
    json(res, 404, { fehler: 'Nicht gefunden' });
  } catch (e) {
    console.error(new Date().toISOString(), req.method, p, e);
    if (!res.headersSent) json(res, 500, { fehler: 'Interner Fehler' }); else res.destroy();
  }
});
server.requestTimeout = 0;
server.headersTimeout = 60000;
server.listen(PORT, CFG.host, () => console.log(`Wolke ${VERSION} auf ${CFG.host}:${PORT} → Nextcloud ${NC}` +
  (CFG.server.aktiv ? ` · Server-Reiter an (${CFG.server.wurzeln.join(', ')})` : '') +
  (CFG.paperless && CFG.paperlessToken ? ' · Paperless an' : '') + (CFG.immichUrl ? ' · Immich-Link an' : '')));
