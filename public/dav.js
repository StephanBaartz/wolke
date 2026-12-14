// Zugriff auf die Nextcloud über den eigenen Vermittler (/dav, /api, /vorschau).
export const NS = { d: 'DAV:', oc: 'http://owncloud.org/ns', nc: 'http://nextcloud.org/ns' };
export const Konto = { user: '' };

export class Fehler extends Error {
  constructor(text, status) { super(text); this.status = status; }
}
let beiAbmeldung = () => {};
export function beiAbgelaufen(fn) { beiAbmeldung = fn; }

export async function anfrage(url, opt = {}) {
  const kopf = { 'X-Wolke': '1', ...(opt.headers || {}) };
  let r;
  try { r = await fetch(url, { credentials: 'same-origin', ...opt, headers: kopf }); }
  catch { throw new Fehler('Keine Verbindung zum Server. Bist du im richtigen Netz?', 0); }
  if (r.status === 401 && !opt.keinAbmelden) { beiAbmeldung(); throw new Fehler('Bitte erneut anmelden', 401); }
  return r;
}
export async function apiJson(url, opt = {}) {
  const r = await anfrage(url, opt);
  let d = null; try { d = await r.json(); } catch {}
  if (!r.ok) throw new Fehler(d?.fehler || fehlerText(r.status), r.status);
  return d;
}
export function fehlerText(s) {
  return ({ 403: 'Dafür fehlt die Berechtigung', 404: 'Nicht gefunden – vielleicht wurde es inzwischen verschoben', 405: 'Das gibt es dort schon',
    409: 'Der Zielordner existiert nicht', 412: 'Die Datei wurde inzwischen woanders geändert', 413: 'Die Datei ist zu groß',
    423: 'Die Datei ist gerade gesperrt (wird woanders bearbeitet)', 507: 'Kein Speicherplatz mehr frei', 502: 'Nextcloud antwortet nicht',
    500: 'Fehler in Nextcloud', 503: 'Nextcloud ist gerade im Wartungsmodus' })[s] || `Fehler (${s})`;
}

const kod = p => p.split('/').map(encodeURIComponent).join('/');
export const dateiUrl = p => `/dav/files/${encodeURIComponent(Konto.user)}${kod(p)}`;
export const absolut = u => new URL(u, location.origin).href;
export const inhaltUrl = e => e.server ? `/api/server/datei?pfad=${encodeURIComponent(e.pfad)}` : dateiUrl(e.pfad);
export const ladeUrl = e => e.server ? inhaltUrl(e) + '&herunterladen=1' : dateiUrl(e.pfad) + '?herunterladen=1';
export function vorschauUrl(e, g = 256, seiten = false) {
  if (e.server) return `/api/server/vorschau?pfad=${encodeURIComponent(e.pfad)}&g=${Math.min(1024, g)}&m=${+e.geaendert || 0}`;
  return `/vorschau?id=${e.id}&g=${g}${seiten ? '&a=1' : ''}&e=${encodeURIComponent((e.etag || '').replace(/"/g, ''))}`;
}
export function elternPfad(p) { const t = p.replace(/\/$/, '').split('/'); t.pop(); return t.join('/') || '/'; }
export function verbinde(a, b) { return (a.replace(/\/$/, '') + '/' + b.replace(/^\//, '')); }

export const PROPS = `<d:getlastmodified/><d:getetag/><d:getcontenttype/><d:resourcetype/><d:getcontentlength/>
<oc:fileid/><oc:permissions/><oc:size/><oc:favorite/><nc:has-preview/><oc:share-types/><nc:mount-type/>`;

function kind(el, ns, name) { return el.getElementsByTagNameNS(ns, name)[0] || null; }
function txt(el, ns, name) { const k = kind(el, ns, name); return k ? k.textContent : ''; }

export function eintragAus(resp, praefix) {
  const href = kind(resp, NS.d, 'href').textContent;
  // Nur die Eigenschaften mit Status 200 nehmen
  let props = null;
  for (const ps of resp.getElementsByTagNameNS(NS.d, 'propstat')) {
    if (/ 200 /.test(txt(ps, NS.d, 'status'))) { props = kind(ps, NS.d, 'prop'); break; }
  }
  if (!props) return null;
  let teile = href.replace(/\/$/, '').split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
  const roh = teile.join('/');
  const i = roh.indexOf(praefix);
  const pfad = i >= 0 ? (roh.slice(i + praefix.length) || '/') : roh;
  const ordner = !!kind(props, NS.d, 'collection');
  const st = kind(props, NS.oc, 'share-types');
  return {
    href, pfad: pfad.startsWith('/') ? pfad : '/' + pfad, name: teile[teile.length - 1], ordner,
    groesse: +(txt(props, NS.oc, 'size') || txt(props, NS.d, 'getcontentlength') || 0),
    geaendert: new Date(txt(props, NS.d, 'getlastmodified')),
    mime: txt(props, NS.d, 'getcontenttype'), etag: txt(props, NS.d, 'getetag'), id: txt(props, NS.oc, 'fileid'),
    fav: txt(props, NS.oc, 'favorite') === '1', vorschau: txt(props, NS.nc, 'has-preview') === 'true',
    rechte: txt(props, NS.oc, 'permissions'), geteilt: !!(st && st.children.length), extern: txt(props, NS.nc, 'mount-type') === 'external',
  };
}
function parse(xml) { return new DOMParser().parseFromString(xml, 'application/xml'); }
const praefixDateien = () => `/files/${Konto.user}`;

export async function auflisten(pfad) {
  const r = await anfrage(dateiUrl(pfad.replace(/\/?$/, '/')), {
    method: 'PROPFIND', headers: { Depth: '1', 'Content-Type': 'application/xml' },
    body: `<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns"><d:prop>${PROPS}</d:prop></d:propfind>`,
  });
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
  const doc = parse(await r.text());
  const alle = [...doc.getElementsByTagNameNS(NS.d, 'response')].map(x => eintragAus(x, praefixDateien())).filter(Boolean);
  const selbst = alle.shift();
  return { selbst, eintraege: alle };
}
export async function eigenschaften(pfad) {
  const r = await anfrage(dateiUrl(pfad), {
    method: 'PROPFIND', headers: { Depth: '0', 'Content-Type': 'application/xml' },
    body: `<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns"><d:prop>${PROPS}</d:prop></d:propfind>`,
  });
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
  return eintragAus(parse(await r.text()).getElementsByTagNameNS(NS.d, 'response')[0], praefixDateien());
}

export async function suchen({ wo, sortiere = 'getlastmodified', ab = true, anzahl = 100, ab_nr = 0 }) {
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<d:searchrequest xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns" xmlns:ns="https://github.com/icewind1991/SearchDAV/ns">
<d:basicsearch><d:select><d:prop>${PROPS}</d:prop></d:select>
<d:from><d:scope><d:href>/files/${esc(Konto.user)}</d:href><d:depth>infinity</d:depth></d:scope></d:from>
<d:where>${wo}</d:where>
<d:orderby><d:order><d:prop><d:${sortiere}/></d:prop>${ab ? '<d:descending/>' : '<d:ascending/>'}</d:order></d:orderby>
<d:limit><d:nresults>${anzahl}</d:nresults>${ab_nr ? `<ns:firstresult>${ab_nr}</ns:firstresult>` : ''}</d:limit>
</d:basicsearch></d:searchrequest>`;
  const r = await anfrage('/dav/', { method: 'SEARCH', headers: { 'Content-Type': 'text/xml' }, body });
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
  const doc = parse(await r.text());
  return [...doc.getElementsByTagNameNS(NS.d, 'response')].map(x => eintragAus(x, praefixDateien())).filter(Boolean);
}
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export async function favoriten() {
  const r = await anfrage(dateiUrl('/'), {
    method: 'REPORT', headers: { 'Content-Type': 'application/xml' },
    body: `<?xml version="1.0"?><oc:filter-files xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns"><d:prop>${PROPS}</d:prop><oc:filter-rules><oc:favorite>1</oc:favorite></oc:filter-rules></oc:filter-files>`,
  });
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
  const doc = parse(await r.text());
  return [...doc.getElementsByTagNameNS(NS.d, 'response')].map(x => eintragAus(x, praefixDateien())).filter(Boolean);
}
export async function favoritSetzen(pfad, an) {
  const r = await anfrage(dateiUrl(pfad), {
    method: 'PROPPATCH', headers: { 'Content-Type': 'application/xml' },
    body: `<?xml version="1.0"?><d:propertyupdate xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:set><d:prop><oc:favorite>${an ? 1 : 0}</oc:favorite></d:prop></d:set></d:propertyupdate>`,
  });
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
}

export async function ordnerAnlegen(pfad) {
  const r = await anfrage(dateiUrl(pfad), { method: 'MKCOL' });
  if (!r.ok && r.status !== 405) throw new Fehler(r.status === 405 ? 'Diesen Namen gibt es schon' : fehlerText(r.status), r.status);
  return r.status;
}
export async function verschieben(von, nach, kopie = false, ueberschreiben = false) {
  const r = await anfrage(dateiUrl(von), {
    method: kopie ? 'COPY' : 'MOVE', headers: { Destination: absolut(dateiUrl(nach)), Overwrite: ueberschreiben ? 'T' : 'F' },
  });
  if (!r.ok) throw new Fehler(r.status === 412 ? 'Am Ziel gibt es schon etwas mit diesem Namen' : fehlerText(r.status), r.status);
}
export async function loeschen(pfad) {
  const r = await anfrage(dateiUrl(pfad), { method: 'DELETE' });
  if (!r.ok && r.status !== 404) throw new Fehler(fehlerText(r.status), r.status);
}
export async function textLaden(e) {
  const r = await anfrage(inhaltUrl(e));
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
  return { text: await r.text(), etag: r.headers.get('etag') || r.headers.get('oc-etag') };
}
export async function textSpeichern(pfad, text, etag) {
  const kopf = { 'Content-Type': 'text/plain; charset=utf-8' };
  if (etag) kopf['If-Match'] = etag;
  const r = await anfrage(dateiUrl(pfad), { method: 'PUT', headers: kopf, body: text });
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
  return r.headers.get('etag') || r.headers.get('oc-etag');
}

// ---------- Papierkorb ----------
export async function papierkorb() {
  const r = await anfrage(`/dav/trashbin/${encodeURIComponent(Konto.user)}/trash/`, {
    method: 'PROPFIND', headers: { Depth: '1', 'Content-Type': 'application/xml' },
    body: `<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns"><d:prop>
<nc:trashbin-filename/><nc:trashbin-original-location/><nc:trashbin-deletion-time/><d:getcontentlength/><d:resourcetype/><d:getcontenttype/><oc:fileid/><oc:size/><nc:has-preview/></d:prop></d:propfind>`,
  });
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
  const doc = parse(await r.text());
  const res = [...doc.getElementsByTagNameNS(NS.d, 'response')];
  res.shift();
  return res.map(x => {
    const p = kind(x, NS.d, 'prop');
    return {
      href: kind(x, NS.d, 'href').textContent, name: txt(p, NS.nc, 'trashbin-filename'),
      ort: '/' + txt(p, NS.nc, 'trashbin-original-location'), geloescht: new Date(+txt(p, NS.nc, 'trashbin-deletion-time') * 1000),
      ordner: !!kind(p, NS.d, 'collection'), groesse: +(txt(p, NS.oc, 'size') || txt(p, NS.d, 'getcontentlength') || 0),
      mime: txt(p, NS.d, 'getcontenttype'), id: txt(p, NS.oc, 'fileid'), papierkorb: true,
    };
  }).sort((a, b) => b.geloescht - a.geloescht);
}
const davRel = href => href.replace(/^.*\/remote\.php\/dav/, '/dav');
export async function ausPapierkorbHolen(e) {
  const ziel = `/dav/trashbin/${encodeURIComponent(Konto.user)}/restore/${encodeURIComponent(e.name)}`;
  const r = await anfrage(davRel(e.href), { method: 'MOVE', headers: { Destination: absolut(ziel), Overwrite: 'T' } });
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
}
export async function endgueltigLoeschen(e) {
  const r = await anfrage(davRel(e.href), { method: 'DELETE' });
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
}
export async function papierkorbLeeren() {
  const r = await anfrage(`/dav/trashbin/${encodeURIComponent(Konto.user)}/trash/`, { method: 'DELETE' });
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
}

// ---------- Versionen ----------
export async function versionen(e) {
  const r = await anfrage(`/dav/versions/${encodeURIComponent(Konto.user)}/versions/${e.id}/`, {
    method: 'PROPFIND', headers: { Depth: '1', 'Content-Type': 'application/xml' },
    body: `<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns" xmlns:nc="http://nextcloud.org/ns"><d:prop>
<d:getlastmodified/><d:getcontentlength/><d:getcontenttype/><nc:version-label/><nc:version-author/><nc:has-preview/></d:prop></d:propfind>`,
  });
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
  const doc = parse(await r.text());
  const res = [...doc.getElementsByTagNameNS(NS.d, 'response')];
  res.shift();
  return res.map(x => {
    const p = kind(x, NS.d, 'prop');
    return { href: davRel(kind(x, NS.d, 'href').textContent), zeit: new Date(txt(p, NS.d, 'getlastmodified')),
      groesse: +txt(p, NS.d, 'getcontentlength'), label: txt(p, NS.nc, 'version-label'), autor: txt(p, NS.nc, 'version-author'),
      mime: txt(p, NS.d, 'getcontenttype') };
  }).sort((a, b) => b.zeit - a.zeit);
}
export async function versionHerstellen(v) {
  const ziel = `/dav/versions/${encodeURIComponent(Konto.user)}/restore/target`;
  const r = await anfrage(v.href, { method: 'MOVE', headers: { Destination: absolut(ziel) } });
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
}

// ---------- Hochladen (klein: ein PUT, groß: Chunked Upload v2) ----------
const STUECK = 10 * 1024 * 1024;
const GROSS_AB = 24 * 1024 * 1024;
function xhrPut(url, koerper, kopf, beiFortschritt, signal) {
  return new Promise((ok, weh) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url);
    x.setRequestHeader('X-Wolke', '1');
    for (const [k, v] of Object.entries(kopf)) x.setRequestHeader(k, v);
    x.upload.onprogress = ev => beiFortschritt(ev.loaded);
    x.onload = () => (x.status >= 200 && x.status < 300) ? ok(x) : weh(new Fehler(x.status === 401 ? 'Bitte erneut anmelden' : fehlerText(x.status), x.status));
    x.onerror = () => weh(new Fehler('Verbindung abgebrochen', 0));
    x.onabort = () => weh(new Fehler('Abgebrochen', -1));
    if (signal) signal.addEventListener('abort', () => x.abort());
    x.send(koerper);
  });
}
export async function hochladen(datei, ziel, beiFortschritt, signal) {
  const mtime = Math.floor((datei.lastModified || Date.now()) / 1000);
  if (datei.size < GROSS_AB) {
    await xhrPut(dateiUrl(ziel), datei, { 'X-OC-Mtime': String(mtime), 'Content-Type': datei.type || 'application/octet-stream' }, beiFortschritt, signal);
    return;
  }
  const id = 'wolke-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const ordner = `/dav/uploads/${encodeURIComponent(Konto.user)}/${id}`;
  const dest = absolut(dateiUrl(ziel));
  let r = await anfrage(ordner, { method: 'MKCOL', headers: { Destination: dest } });
  if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
  try {
    let fertig = 0, nr = 1;
    for (let pos = 0; pos < datei.size; pos += STUECK, nr++) {
      const teil = datei.slice(pos, Math.min(pos + STUECK, datei.size));
      let versuch = 0;
      for (;;) {
        try {
          await xhrPut(`${ordner}/${nr}`, teil, { Destination: dest, 'OC-Total-Length': String(datei.size) },
            n => beiFortschritt(fertig + n), signal);
          break;
        } catch (e) {
          if (e.status === -1 || ++versuch > 3) throw e;
          await new Promise(z => setTimeout(z, 1500 * versuch));
        }
      }
      fertig += teil.size;
    }
    r = await anfrage(`${ordner}/.file`, { method: 'MOVE', headers: { Destination: dest, 'OC-Total-Length': String(datei.size), 'X-OC-Mtime': String(mtime), Overwrite: 'T' } });
    if (!r.ok) throw new Fehler(fehlerText(r.status), r.status);
  } catch (e) {
    anfrage(ordner, { method: 'DELETE' }).catch(() => {});
    throw e;
  }
}
