import { ik, symbol, art, endung, ordnerSvg } from './symbole.js';
import * as D from './dav.js';
const { esc } = D;

// ---------- Zustand ----------
const L = (k, s) => { try { const v = localStorage.getItem('wolke.' + k); return v == null ? s : JSON.parse(v); } catch { return s; } };
const S = (k, v) => { try { localStorage.setItem('wolke.' + k, JSON.stringify(v)); } catch {} };
const Z = {
  ich: null, ansicht: 'dateien', pfad: '/', eintraege: [], selbst: null, gewaehlt: new Set(), anker: null, fokus: -1,
  layout: L('layout', {}), sort: L('sort', { feld: 'name', ab: false }), versteckte: L('versteckte', false),
  ablage: null, laedt: false, fehler: null, suchbegriff: '', zwischen: null, speicher: null, auswahlModus: false, mehrFotos: null,
};
// Ablage-Kurzwahl und Server-Orte kommen aus den Einstellungen des Servers (/api/ich)
let ABLAGE = [];
const ANSICHTEN = {
  heute: ['Heute', 'haus'],
  dateien: ['Alle Dateien', 'ordner'], zuletzt: ['Zuletzt', 'uhr'], favoriten: ['Favoriten', 'stern'], fotos: ['Fotos', 'foto'],
  geteilt: ['Geteilt', 'teilen'], papierkorb: ['Papierkorb', 'papierkorb'], suche: ['Suche', 'suche'],
  server: ['Server', 'bildschirm'], serversuche: ['Suche auf dem Server', 'suche'],
};
let SERVER_ORTE = [];
const geraet = () => Z.ich?.geraet || 'Server';
const hatServer = () => !!Z.ich?.server;
const nichtAutoMessen = () => Z.ich?.server?.nichtAutoMessen || ['/'];
const istServer = () => Z.ansicht === 'server' || Z.ansicht === 'serversuche';
const serverHash = p => '#/server/' + encodeURIComponent(p);
const istTouch = matchMedia('(pointer: coarse)').matches;
const istHandy = () => matchMedia('(max-width: 760px)').matches;
const $ = (s, w = document) => w.querySelector(s);
const $$ = (s, w = document) => [...w.querySelectorAll(s)];
const istMac = /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = istMac ? '⌘' : 'Strg';

// ---------- Format ----------
const zahl = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
export function groesse(n) {
  if (n == null || n < 0) return '–';
  if (n < 1024) return `${n} Byte`;
  const e = ['KB', 'MB', 'GB', 'TB']; let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < e.length - 1);
  return `${zahl.format(n < 10 ? Math.round(n * 10) / 10 : Math.round(n))} ${e[i]}`;
}
const zeitF = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
const tagF = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });
const vollF = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const langF = new Intl.DateTimeFormat('de-DE', { dateStyle: 'full', timeStyle: 'short' });
const monatF = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' });
export function datum(d) {
  if (!d || isNaN(d)) return '–';
  const jetzt = new Date(); const h = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate());
  const diff = (h - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5;
  if (Date.now() - d < 60e3) return 'Gerade eben';
  if (diff === 0) return `Heute, ${zeitF.format(d)}`;
  if (diff === 1) return `Gestern, ${zeitF.format(d)}`;
  if (d.getFullYear() === jetzt.getFullYear()) return tagF.format(d);
  return vollF.format(d);
}
export const datumLang = d => (d && !isNaN(d)) ? langF.format(d) : '–';

// ---------- Meldungen ----------
export function meldung(text, { fehler = false, aktion, beiAktion, dauer = 4200 } = {}) {
  const el = document.createElement('div');
  el.className = 'meldung' + (fehler ? ' fehler' : '');
  el.innerHTML = `${fehler ? ik('warnung') : ''}<span>${esc(text)}</span>${aktion ? `<button>${esc(aktion)}</button>` : ''}`;
  if (aktion) el.querySelector('button').onclick = () => { el.remove(); beiAktion(); };
  $('#meldungen').append(el);
  setTimeout(() => { el.style.transition = 'opacity .25s, transform .25s'; el.style.opacity = '0'; el.style.transform = 'translateY(6px)'; setTimeout(() => el.remove(), 260); }, dauer);
}
const fehlerMeldung = e => { if (e?.status !== 401) meldung(e?.message || 'Unbekannter Fehler', { fehler: true }); };

// ---------- Schichten (Menü, Dialog) ----------
let offenesMenue = null;
function menueZu() { if (offenesMenue) { offenesMenue.remove(); offenesMenue = null; document.removeEventListener('keydown', menueTasten, true); } }
function menueTasten(ev) {
  if (!offenesMenue) return;
  const knoepfe = $$('button', offenesMenue);
  let i = knoepfe.findIndex(b => b.classList.contains('fokus'));
  if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); menueZu(); }
  else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault(); ev.stopPropagation();
    knoepfe[i]?.classList.remove('fokus');
    i = ev.key === 'ArrowDown' ? (i + 1) % knoepfe.length : (i - 1 + knoepfe.length) % knoepfe.length;
    knoepfe[i].classList.add('fokus');
  } else if (ev.key === 'Enter' && i >= 0) { ev.preventDefault(); ev.stopPropagation(); knoepfe[i].click(); }
}
// punkte: [{t, ik, f, gefahr, kuerzel, haken}] | '-' | {kopf}
export function menue(punkte, x, y, { blatt = istHandy() && istTouch } = {}) {
  menueZu();
  const m = document.createElement('div');
  m.className = 'menue' + (blatt ? ' als-blatt' : '');
  m.setAttribute('role', 'menu');
  m.innerHTML = punkte.filter(Boolean).map(p => p === '-' ? '<hr>' : p.kopf ? `<div class="menue-kopf">${esc(p.kopf)}</div>` :
    `<button role="menuitem" class="${p.gefahr ? 'gefahr' : ''}">${ik(p.ik || 'datei')}<span>${esc(p.t)}</span>${p.haken ? `<span class="haken-r">${ik('haken')}</span>` : ''}${p.kuerzel ? `<span class="kuerzel">${p.kuerzel}</span>` : ''}</button>`).join('');
  const knoepfe = $$('button', m);
  punkte.filter(p => p && p !== '-' && !p.kopf).forEach((p, i) => knoepfe[i].onclick = ev => { ev.stopPropagation(); menueZu(); p.f(); });
  document.body.append(m);
  if (!blatt) {
    const r = m.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
    m.style.top = (y + r.height > innerHeight - 8 ? Math.max(8, y - r.height) : y) + 'px';
  } else {
    const s = document.createElement('div'); s.className = 'schleier'; s.style.zIndex = 59; s.style.background = 'rgba(0,0,0,.25)';
    s.onclick = menueZu; document.body.append(s);
    const alt = m.remove.bind(m); m.remove = () => { s.remove(); alt(); };
  }
  offenesMenue = m;
  document.addEventListener('keydown', menueTasten, true);
  return m;
}
addEventListener('pointerdown', ev => { if (offenesMenue && !offenesMenue.contains(ev.target)) menueZu(); }, true);
addEventListener('resize', menueZu);

export function dialog({ titel, unter, inhalt, knoepfe = [], breit = false, beiZu, beiOffen }) {
  menueZu();
  const s = document.createElement('div');
  s.className = 'schleier' + (istHandy() ? ' blatt-schleier' : '');
  s.innerHTML = `<div class="dialog ${breit ? 'breit' : ''}" role="dialog" aria-modal="true"><div class="griff"></div>
    <div class="d-kopf"><div style="flex:1;min-width:0"><h2>${esc(titel)}</h2>${unter ? `<div class="unter">${esc(unter)}</div>` : ''}</div>
    <button class="ik klein" data-zu aria-label="Schließen">${ik('zu')}</button></div>
    <div class="d-inhalt"></div>${knoepfe.length ? '<div class="d-fuss"></div>' : ''}</div>`;
  const d = $('.dialog', s);
  const inh = $('.d-inhalt', s);
  if (typeof inhalt === 'string') inh.innerHTML = inhalt; else if (inhalt) inh.append(inhalt);
  let zu = false;
  const schliessen = (wert) => {
    if (zu) return; zu = true;
    s.style.transition = 'opacity .14s'; s.style.opacity = '0';
    setTimeout(() => s.remove(), 140);
    document.removeEventListener('keydown', taste, true);
    beiZu?.(wert);
  };
  const fuss = $('.d-fuss', s);
  for (const k of knoepfe) {
    const b = document.createElement('button');
    b.className = 'knopf ' + (k.art || 'zweit') + (k.links ? ' links' : '');
    b.innerHTML = (k.ik ? ik(k.ik) : '') + esc(k.t);
    b.onclick = async () => {
      if (k.f) {
        b.disabled = true;
        try { const r = await k.f(schliessen); if (r !== false) schliessen(k.wert); }
        catch (e) { fehlerMeldung(e); }
        finally { b.disabled = false; }
      } else schliessen(k.wert);
    };
    fuss.append(b);
  }
  $('[data-zu]', s).onclick = () => schliessen();
  s.addEventListener('pointerdown', ev => { if (ev.target === s) s._unten = true; });
  s.addEventListener('click', ev => { if (ev.target === s && s._unten) schliessen(); s._unten = false; });
  function taste(ev) {
    if (!document.body.contains(s)) return;
    if (ev.key === 'Escape') { ev.stopPropagation(); schliessen(); }
    if (ev.key === 'Enter' && !ev.isComposing && ev.target.tagName !== 'TEXTAREA' && ev.target.tagName !== 'BUTTON') {
      const haupt = $('.d-fuss .knopf.haupt, .d-fuss .knopf.gefahr', s);
      if (haupt) { ev.preventDefault(); haupt.click(); }
    }
  }
  document.addEventListener('keydown', taste, true);
  $('#schichten').append(s);
  beiOffen?.(d, schliessen);
  // Wischen nach unten schließt das Blatt
  if (istHandy()) {
    let y0 = null;
    $('.griff', s).parentElement.addEventListener('touchstart', ev => { if (ev.target.closest('.d-kopf, .griff')) y0 = ev.touches[0].clientY; }, { passive: true });
    d.addEventListener('touchmove', ev => { if (y0 != null) { const dy = Math.max(0, ev.touches[0].clientY - y0); d.style.transform = `translateY(${dy}px)`; } }, { passive: true });
    d.addEventListener('touchend', ev => { if (y0 != null) { const dy = ev.changedTouches[0].clientY - y0; y0 = null; if (dy > 90) schliessen(); else d.style.transform = ''; } });
  }
  return { el: d, schliessen };
}
export function frage(titel, text, { ja = 'OK', gefahr = false, nein = 'Abbrechen' } = {}) {
  return new Promise(ok => dialog({
    titel, inhalt: text ? `<p>${esc(text)}</p>` : '',
    knoepfe: [{ t: nein, wert: false }, { t: ja, art: gefahr ? 'gefahr' : 'haupt', wert: true }], beiZu: w => ok(!!w),
  }));
}
export function eingabe(titel, { wert = '', knopf = 'OK', platzhalter = '', auswahlBisPunkt = false, pruefe } = {}) {
  return new Promise(ok => {
    let ergebnis = null;
    const { el } = dialog({
      titel, inhalt: `<input class="eingabe" type="text" autocomplete="off" spellcheck="false" placeholder="${esc(platzhalter)}" value="${esc(wert)}"><div class="fehlertext"></div>`,
      knoepfe: [{ t: 'Abbrechen' }, { t: knopf, art: 'haupt', f: () => {
        const v = $('input', el).value.trim();
        const f = !v ? 'Bitte einen Namen eingeben' : (pruefe?.(v) || '');
        if (f) { $('.fehlertext', el).textContent = f; return false; }
        ergebnis = v;
      } }],
      beiZu: () => ok(ergebnis),
    });
    const inp = $('input', el);
    setTimeout(() => { inp.focus(); const p = wert.lastIndexOf('.'); inp.setSelectionRange(0, auswahlBisPunkt && p > 0 ? p : wert.length); }, 30);
    inp.oninput = () => { $('.fehlertext', el).textContent = ''; };
  });
}
function namePruefen(v) {
  if (/[\\/]/.test(v)) return 'Der Name darf kein „/“ oder „\\“ enthalten';
  if (v === '.' || v === '..') return 'Dieser Name ist nicht erlaubt';
  if (/\.(part|filepart)$/i.test(v) || v === '.htaccess') return 'Diese Endung ist in Nextcloud nicht erlaubt';
  return '';
}

// ---------- Anmeldung ----------
let vorab = null;
async function zeigeAnmeldung(hinweis = '') {
  if (!vorab) vorab = await fetch('/api/vorab').then(r => r.json()).catch(() => ({}));
  $('#app').innerHTML = `<div class="anmeldung"><form autocomplete="on">
    <div class="wolke-logo"></div><h1>Wolke</h1><p class="unter">Deine Dateien auf ${esc(vorab.name || 'deiner Nextcloud')}</p>
    <label class="feld"><span>Nextcloud-Benutzer</span><input class="eingabe" name="username" autocomplete="username" autocapitalize="off" spellcheck="false" required value="${esc(vorab.benutzer || '')}"></label>
    <label class="feld"><span>Passwort</span><input class="eingabe" type="password" name="password" autocomplete="current-password" required></label>
    <div class="fehlertext">${esc(hinweis)}</div>
    <button class="knopf haupt" type="submit">Anmelden</button>
    <div class="fuss">Die Anmeldung wird mit Nextcloud geprüft. Danach bleibst du 90 Tage angemeldet.</div>
  </form></div>`;
  const f = $('form');
  setTimeout(() => (f.username.value ? f.password : f.username).focus(), 50);
  f.onsubmit = async ev => {
    ev.preventDefault();
    const b = $('button', f); b.disabled = true; b.innerHTML = '<span class="laedt-ring" style="width:16px;height:16px;border-color:rgba(255,255,255,.4);border-top-color:#fff"></span>';
    try {
      await D.apiJson('/api/anmelden', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keinAbmelden: true,
        body: JSON.stringify({ user: f.username.value, pass: f.password.value }) });
      await start();
    } catch (e) {
      $('.fehlertext', f).textContent = e.message; b.disabled = false; b.textContent = 'Anmelden';
      f.password.select();
    }
  };
}
D.beiAbgelaufen(() => { if (Z.ich) { Z.ich = null; zeigeAnmeldung('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.'); } });

// ---------- Gerüst ----------
function geruest() {
  const ablage = ABLAGE.map(([n, f]) => `<button class="nav-eintrag" data-ort="/${esc(n)}"><span class="punkt" style="background:${f}"></span>${esc(n.replace(/^_/, ''))}</button>`).join('');
  $('#app').innerHTML = `<div class="rahmen">
  <aside class="seitenleiste">
    <div class="marke"><div class="wolke-logo"></div><span>Wolke</span><small>${esc(geraet())}</small></div>
    <div class="segment quelle${hatServer() ? '' : ' versteckt'}" id="quelle"><button data-q="cloud">${ik('wolke')}Cloud</button><button data-q="server">${ik('bildschirm')}Server</button></div>
    <div id="nav-cloud">
    ${['heute', 'dateien', 'zuletzt', 'favoriten', 'fotos', 'geteilt'].map(a => `<button class="nav-eintrag" data-ansicht="${a}">${ik(ANSICHTEN[a][1])}${ANSICHTEN[a][0]}</button>`).join('')}
    ${ABLAGE.length ? `<div class="nav-titel">Ablage</div>${ablage}` : ''}
    <div class="nav-titel">Mehr</div>
    <button class="nav-eintrag" data-ansicht="papierkorb">${ik('papierkorb')}Papierkorb</button>
    </div>
    <div id="nav-server" class="versteckt">
      <button class="nav-eintrag" data-server-ort="">${ik('info')}Wo liegt was</button>
      <div class="nav-titel">Orte auf ${esc(geraet())}</div>
      ${SERVER_ORTE.map(([p, n, i]) => `<button class="nav-eintrag" data-server-ort="${esc(p)}">${ik(i)}${esc(n)}</button>`).join('')}
      <div class="hinweis" style="margin:14px 4px 0">${ik('schloss')}<span>Nur lesen: Hier wird nichts gelöscht, verschoben oder umbenannt.</span></div>
    </div>
    <div class="platz"></div>
    <div class="speicher" id="speicher"><div class="zeile"><span>Speicher</span><b>…</b></div><div class="balken"><i style="width:0"></i></div></div>
    <div class="konto"><div class="avatar">${esc((Z.ich.name || Z.ich.user)[0].toUpperCase())}</div><div class="name">${esc(Z.ich.name)}</div>
      <button class="ik klein" id="einstellungen" title="Einstellungen">${ik('einstellungen')}</button></div>
  </aside>
  <main class="hauptbereich">
    <header class="kopf">
      <button class="mobil-zurueck versteckt" id="zurueck">${ik('links')}<span></span></button>
      <nav class="krumen" id="krumen"></nav>
      <div class="mobil-titel" id="mtitel"></div>
      <button class="befehl-knopf" id="befehl-knopf">${ik('suche')}<span>Suchen oder springen …</span><kbd>${MOD} K</kbd></button><input id="suche" type="search" hidden>
      <div class="werkzeuge" id="werkzeuge"></div>
    </header>
    <div id="auswahlleiste"></div>
    <div class="arbeitsflaeche"><div class="inhalt" id="inhalt" tabindex="-1"></div><aside class="inspektor" id="inspektor" aria-label="Inspektor"></aside></div>
  </main>
  </div>
  <div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="drop-flaeche" aria-hidden="true"><div class="df-ring"></div><div class="df-text">${ik('hoch')}<b>Loslassen zum Hochladen</b><span id="df-ziel"></span></div></div>
  <nav class="unten-leiste">${[['heute', 'Heute', 'haus'], ['dateien', 'Dateien', 'ordner'], ['fotos', 'Fotos', 'foto'], ['server', 'Server', 'bildschirm'], ['mehr', 'Mehr', 'mehrMenue']]
    .filter(([a]) => a !== 'server' || hatServer()).map(([a, t, i]) => `<button data-tab="${a}">${ik(i)}${t}</button>`).join('')}</nav>
  <button class="fab" id="fab" aria-label="Neu">${ik('plus')}</button>
  <input type="file" id="w-dateien" multiple hidden><input type="file" id="w-ordner" webkitdirectory multiple hidden>
  <input type="file" id="w-kamera" accept="image/*,video/*" capture="environment" hidden>`;

  $$('.seitenleiste [data-ansicht]').forEach(b => b.onclick = () => gehe(b.dataset.ansicht === 'dateien' ? '#/dateien' : '#/' + b.dataset.ansicht));
  $$('.seitenleiste [data-ort]').forEach(b => {
    b.onclick = () => gehe('#/dateien' + kodPfad(b.dataset.ort));
    dropZiel(b, () => b.dataset.ort);
  });
  $$('#quelle [data-q]').forEach(b => b.onclick = () => { if (b.dataset.q === 'server') { if (!istServer()) gehe('#/server'); } else if (istServer()) gehe('#/dateien'); });
  $$('.seitenleiste [data-server-ort]').forEach(b => b.onclick = () => gehe(b.dataset.serverOrt ? serverHash(b.dataset.serverOrt) : '#/server'));
  $$('.unten-leiste [data-tab]').forEach(b => b.onclick = () => b.dataset.tab === 'mehr' ? mehrBlatt() : gehe('#/' + b.dataset.tab));
  $('#einstellungen').onclick = einstellungen;
  $('#befehl-knopf').onclick = () => befehlsleiste();
  inspektorBinden();
  wischZurueck();
  $('#fab').onclick = ev => neuMenue(ev, true);
  $('#zurueck').onclick = () => { if (Z.ansicht === 'dateien' && Z.pfad !== '/') gehe('#/dateien' + kodPfad(D.elternPfad(Z.pfad))); else if (Z.ansicht === 'server' && Z.pfad) gehe(Z.pfad === '/' ? '#/server' : serverHash(D.elternPfad(Z.pfad))); else history.back(); };
  const such = $('#suche');
  let t = null;
  such.oninput = () => { clearTimeout(t); t = setTimeout(() => sucheStarten(such.value), 280); };
  such.onkeydown = ev => { if (ev.key === 'Escape') { such.value = ''; such.blur(); if (Z.ansicht === 'suche') history.back(); } if (ev.key === 'ArrowDown') { ev.preventDefault(); $('#inhalt').focus(); bewegeFokus(1, ev); } };
  $('#w-dateien').onchange = ev => { hochladenListe([...ev.target.files].map(f => ({ datei: f, rel: f.name })), zielOrdner()); ev.target.value = ''; };
  $('#w-ordner').onchange = ev => { hochladenListe([...ev.target.files].map(f => ({ datei: f, rel: f.webkitRelativePath || f.name })), zielOrdner()); ev.target.value = ''; };
  $('#w-kamera').onchange = ev => { hochladenListe([...ev.target.files].map(f => ({ datei: umbenannt(f), rel: umbenannt(f).name })), zielOrdner()); ev.target.value = ''; };

  const inh = $('#inhalt');
  inh.addEventListener('click', klickInhalt);
  inh.addEventListener('dblclick', doppelklick);
  inh.addEventListener('contextmenu', rechtsklick);
  inh.addEventListener('scroll', () => { $('.kopf').classList.toggle('mit-linie', inh.scrollTop > 4); nachladenPruefen(); }, { passive: true });
  langDruecken(inh);
  dateiDrop(inh);
  speicherLaden();
}
const kodPfad = p => p.split('/').map(encodeURIComponent).join('/').replace(/\/$/, '');
const zielOrdner = () => Z.ansicht === 'dateien' ? Z.pfad : '/';
function umbenannt(f) {
  if (!/^(image|IMG_\d+|photo|bild)\.\w+$/i.test(f.name) && f.name) return f;
  const d = new Date(); const p = n => String(n).padStart(2, '0');
  const ext = (f.name.split('.').pop() || (f.type.split('/')[1] || 'png')).toLowerCase();
  return new File([f], `Foto ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}.${ext}`, { type: f.type, lastModified: f.lastModified });
}

async function speicherLaden() {
  try {
    const s = await D.apiJson('/api/speicher');
    Z.speicher = s;
    const el = $('#speicher'); if (!el) return;
    const ges = s.kontingent || (s.platte ? s.belegt + s.platte.frei : 0);
    const anteil = ges ? Math.max(1.5, Math.min(100, s.belegt / ges * 100)) : 0;
    el.innerHTML = `<div class="zeile"><span>Speicher</span><b>${groesse(s.belegt)}</b></div><div class="balken"><i style="width:${anteil}%"></i></div>
      <div class="zeile" style="margin:7px 0 0"><span>${s.kontingent ? `von ${groesse(s.kontingent)}` : s.platte ? `${groesse(s.platte.frei)} frei auf der Platte` : ''}</span></div>`;
    el.title = s.platte ? `Platte: ${groesse(s.platte.gesamt - s.platte.frei)} von ${groesse(s.platte.gesamt)} belegt` : '';
  } catch {}
}

// ---------- Weiche ----------
export function gehe(hash, quelle) { uebergangVorbereiten(quelle); if (location.hash !== hash) location.hash = hash; else laden(); }
addEventListener('hashchange', () => { if (Z.ich) laden(); });
function leseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [kopf, ...rest] = h.split('/');
  const ansicht = ANSICHTEN[kopf] ? kopf : (kopf ? 'dateien' : 'heute');
  let pfad = '/';
  if (ansicht === 'dateien') pfad = '/' + rest.map(x => { try { return decodeURIComponent(x); } catch { return x; } }).filter(Boolean).join('/');
  let q = ansicht === 'suche' ? decodeURIComponent(rest.join('/')) : '';
  if (ansicht === 'server') { try { pfad = rest.length && rest[0] ? decodeURIComponent(rest[0]) : ''; } catch { pfad = ''; } }
  if (ansicht === 'serversuche') { try { q = decodeURIComponent(rest[0] || ''); pfad = decodeURIComponent(rest[1] || '%2F'); } catch { pfad = '/'; } }
  return { ansicht, pfad, q };
}
let ladeNr = 0;
async function laden({ still = false } = {}) {
  const { ansicht, pfad, q } = leseHash();
  if ((ansicht === 'server' || ansicht === 'serversuche') && !hatServer()) return gehe('#/dateien');
  const nr = ++ladeNr;
  const wechsel = ansicht !== Z.ansicht || pfad !== Z.pfad;
  Z.ansicht = ansicht; Z.pfad = pfad;
  if (wechsel) { Z.gewaehlt.clear(); Z.fokus = -1; Z.anker = null; Z.auswahlModus = false; Z.mehrFotos = null; }
  if (ansicht === 'suche' || ansicht === 'serversuche') { Z.suchbegriff = q; if ($('#suche') && document.activeElement !== $('#suche')) $('#suche').value = q; }
  else if ($('#suche') && document.activeElement !== $('#suche')) $('#suche').value = '';
  navMarkieren(); kopfZeichnen();
  if (!still) { Z.laedt = true; Z.fehler = null; if (wechsel) { Z.eintraege = []; mitUebergang(() => inhaltZeichnen()); } }
  try {
    let liste = [], selbst = null;
    if (ansicht === 'heute') { Z.heute = await heuteLaden(); liste = Z.heute.zuletzt; }
    else if (ansicht === 'dateien') ({ eintraege: liste, selbst } = await D.auflisten(pfad));
    else if (ansicht === 'zuletzt') liste = await D.suchen({ wo: `<d:not><d:is-collection/></d:not>`, anzahl: 80 }).catch(() =>
      D.suchen({ wo: `<d:not><d:like><d:prop><d:getcontenttype/></d:prop><d:literal>httpd/unix-directory</d:literal></d:like></d:not>`, anzahl: 80 }));
    else if (ansicht === 'favoriten') liste = await D.favoriten();
    else if (ansicht === 'fotos') liste = await fotosLaden(0);
    else if (ansicht === 'geteilt') liste = await geteiltLaden();
    else if (ansicht === 'papierkorb') liste = await D.papierkorb();
    else if (ansicht === 'server') { if (pfad) { const d = await D.apiJson('/api/server/liste?pfad=' + encodeURIComponent(pfad)); liste = d.eintraege.map(serverEintrag); selbst = { groesse: d.ordnerGroesse, platte: d.platte }; } else { Z.orte = await D.apiJson('/api/server/orte'); liste = []; } }
    else if (ansicht === 'serversuche') { const d = q.trim().length > 1 ? await D.apiJson(`/api/server/suche?pfad=${encodeURIComponent(pfad)}&q=${encodeURIComponent(q.trim())}`) : { eintraege: [] }; liste = d.eintraege.map(serverEintrag); selbst = { abgebrochen: d.abgebrochen }; }
    else if (ansicht === 'suche') liste = q.trim() ? await D.suchen({ wo: `<d:like><d:prop><d:displayname/></d:prop><d:literal>%${esc(q.trim().replace(/[%_]/g, m => '\\' + m))}%</d:literal></d:like>`, anzahl: 200 }) : [];
    if (nr !== ladeNr) return;
    if (ansicht === 'suche' && q) liste.sort((a, b) => (b.name.toLowerCase().startsWith(q.toLowerCase()) - a.name.toLowerCase().startsWith(q.toLowerCase())) || (b.ordner - a.ordner) || b.geaendert - a.geaendert);
    Z.eintraege = liste; Z.selbst = selbst; Z.laedt = false;
    // Auswahl auf noch vorhandene Einträge begrenzen
    const da = new Set(liste.map(schluessel)); for (const k of [...Z.gewaehlt]) if (!da.has(k)) Z.gewaehlt.delete(k);
  } catch (e) {
    if (nr !== ladeNr) return;
    Z.laedt = false; Z.fehler = e; Z.eintraege = [];
  }
  inhaltZeichnen();
  kopfZeichnen();
  if (ansicht === 'server') serverGroessen(nr);
}
function serverEintrag(x) {
  return { ...x, server: true, geaendert: new Date(x.geaendert), groesse: x.groesse ?? -1, id: null, etag: '',
    vorschau: x.lesbar && /^(image|video)\//.test(x.mime) && !/heic|x-matroska/.test(x.mime), fav: false, geteilt: false };
}
// Ordnergrößen nachladen (Server misst schonend im Hintergrund)
async function serverGroessen(nr) {
  const welche = () => Z.ansicht === 'server' ? (Z.pfad ? Z.eintraege.filter(e => e.ordner && e.lesbar && !e.mount && e.groesse < 0 && !e._grund).map(e => e.pfad)
    : (Z.orte?.gruppen || []).flatMap(g => g.orte).filter(o => o.lesbar && o.groesse == null && !o.grund && !nichtAutoMessen().includes(o.pfad)).map(o => o.pfad)) : [];
  for (let runde = 0; runde < 30; runde++) {
    const pf = welche(); if (!pf.length || nr !== ladeNr) return;
    let d; try { d = await D.apiJson('/api/server/groessen?warten=6000', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pfade: pf }) }); } catch { return; }
    if (nr !== ladeNr) return;
    for (const [p, g] of Object.entries(d.groessen)) {
      const e = Z.eintraege.find(x => x.pfad === p); if (e) { e.groesse = g.bytes ?? -1; e._teil = g.teil; e._grund = g.grund || (g.bytes == null ? 'nicht messbar' : null); }
      for (const gr of Z.orte?.gruppen || []) for (const o of gr.orte) if (o.pfad === p) { o.groesse = g.bytes; o.grund = g.grund || (g.bytes == null ? 'nicht messbar' : null); }
    }
    if (Z.ansicht !== 'server') return;
    if (!Z.pfad) inhaltZeichnen(true); else { groessenAktualisieren(); karteZeichnen(); }
    if (!d.offen) return;
  }
}
function groessenAktualisieren() {
  $$('#inhalt [data-i]').forEach(el => {
    const e = liste[+el.dataset.i]; if (!e?.ordner) return;
    const g = $('.groesse', el); if (g) { g.textContent = e.groesse >= 0 ? (e._teil ? '≥ ' : '') + groesse(e.groesse) : (e._grund ? '–' : '…'); g.title = e._grund || (e._teil ? 'Teilweise ohne Leserecht oder ohne ausgenommene Ordner gezählt' : ''); }
    const u = $('.kachel .unter', el.parentElement) && el.classList.contains('kachel') ? $('.unter', el) : null;
    if (u && e.groesse >= 0) u.textContent = groesse(e.groesse);
  });
}
const schluessel = e => e.papierkorb ? e.href : (e._teilId ? 's' + e._teilId : e.pfad);
async function fotosLaden(ab) {
  const wo = `<d:or><d:like><d:prop><d:getcontenttype/></d:prop><d:literal>image/%</d:literal></d:like><d:like><d:prop><d:getcontenttype/></d:prop><d:literal>video/%</d:literal></d:like></d:or>`;
  const l = await D.suchen({ wo, anzahl: 150, ab_nr: ab });
  Z.mehrFotos = l.length === 150 ? ab + 150 : null;
  return l;
}
let laedtNach = false;
async function nachladenPruefen() {
  if (Z.ansicht !== 'fotos' || Z.mehrFotos == null || laedtNach) return;
  const inh = $('#inhalt'); if (inh.scrollTop + inh.clientHeight < inh.scrollHeight - 800) return;
  laedtNach = true;
  try { const neu = await fotosLaden(Z.mehrFotos); Z.eintraege = Z.eintraege.concat(neu); inhaltZeichnen(true); } catch {} finally { laedtNach = false; }
}
async function geteiltLaden() {
  const l = await D.apiJson('/api/freigaben?mitmir=1');
  const nachPfad = new Map();
  for (const s of l) {
    const pf = s._mitMir ? s.file_target : s.path;
    const k = (s._mitMir ? 'm' : 'e') + pf;
    const v = nachPfad.get(k) || { pfad: pf, name: pf.split('/').pop(), ordner: s.item_type === 'folder', id: String(s.file_source || s.item_source),
      mime: s.mimetype, groesse: s.item_size, geaendert: new Date((s.item_mtime || s.stime) * 1000), geteilt: true, etag: '', vorschau: /^(image|video)\//.test(s.mimetype || '') || s.mimetype === 'application/pdf',
      _teile: [], _mitMir: !!s._mitMir, _teilId: s.id, fav: false };
    v._teile.push(s); nachPfad.set(k, v);
  }
  return [...nachPfad.values()];
}

function quelleZeigen(q) {
  $$('#quelle [data-q]').forEach(b => b.classList.toggle('an', b.dataset.q === q));
  $('#nav-cloud')?.classList.toggle('versteckt', q !== 'cloud');
  $('#nav-server')?.classList.toggle('versteckt', q !== 'server');
  document.body.classList.toggle('server-modus', q === 'server');
}
function serverUebersicht() {
  const o = Z.orte; if (!o) return '';
  const farbe = a => a > .9 ? 'var(--rot)' : a > .75 ? 'var(--gelb)' : 'var(--akzent)';
  const platten = o.platten.map(p => {
    const a = p.gesamt ? p.belegt / p.gesamt : 0;
    return `<button class="platte-karte" data-gehe="${esc(p.ziel)}" style="--a:${(a * 100).toFixed(1)};--f:${farbe(a)}"><div class="pk-ring"><span>${Math.round(a * 100)}<small>%</small></span></div><div class="pk-oben">${ik('bildschirm')}<b>${esc(p.name)}</b><span>${esc(p.ziel)}</span></div>
      <div class="pk-zahl"><b>${groesse(p.frei)}</b> frei</div><div class="balken dick"><i style="width:${(a * 100).toFixed(1)}%;background:${farbe(a)}"></i></div>
      <div class="pk-unter">${groesse(p.belegt)} von ${groesse(p.gesamt)} belegt · ${Math.round(a * 100)} %</div></button>`;
  }).join('');
  const gruppen = o.gruppen.map(g => `<div class="ort-gruppe"><div class="nav-titel" style="padding:0 2px 8px">${esc(g.gruppe)}</div><div class="ort-raster">${g.orte.map(x => `
    <button class="ort-karte ${x.lesbar ? '' : 'gesperrt'}" data-gehe="${esc(x.pfad)}"><span class="symbol">${ordnerSvg()}</span>
      <div class="ok-text"><b>${esc(x.titel)}</b><span>${esc(x.pfad)}</span>${x.text ? `<small>${esc(x.text)}</small>` : ''}</div>
      <div class="ok-groesse">${!x.lesbar ? ik('schloss') : x.groesse != null ? groesse(x.groesse) : x.grund ? '<span title="' + esc(x.grund) + '">' + (/root/.test(x.grund) ? ik('schloss') : '–') + '</span>' : nichtAutoMessen().includes(x.pfad) ? '' : '<span class="laedt-ring klein"></span>'}</div></button>`).join('')}</div></div>`).join('');
  return `<div class="platten">${platten}</div>${gruppen}<div class="hinweis" style="margin:4px 24px 24px">${ik('info')}<span>Ordnergrößen werden nacheinander mit niedriger Priorität gemessen und einen Tag lang gemerkt. Ordner aus der Einstellung „nieMessen“ werden bewusst nicht durchgezählt.</span></div>`;
}
function navMarkieren() {
  $$('.seitenleiste .nav-eintrag').forEach(b => {
    const an = b.dataset.ansicht ? (b.dataset.ansicht === Z.ansicht && !(Z.ansicht === 'dateien' && ABLAGE.some(([n]) => Z.pfad === '/' + n || Z.pfad.startsWith('/' + n + '/'))))
      : (Z.ansicht === 'dateien' && (Z.pfad === b.dataset.ort || Z.pfad.startsWith(b.dataset.ort + '/')));
    b.classList.toggle('aktiv', !!an);
  });
  $$('.unten-leiste [data-tab]').forEach(b => b.classList.toggle('aktiv', b.dataset.tab === Z.ansicht || (b.dataset.tab === 'server' && istServer()) || (b.dataset.tab === 'mehr' && ['geteilt', 'papierkorb', 'favoriten'].includes(Z.ansicht))));
  $$('.seitenleiste [data-server-ort]').forEach(b => b.classList.toggle('aktiv', Z.ansicht === 'server' && (b.dataset.serverOrt === '' ? !Z.pfad : Z.pfad === b.dataset.serverOrt)));
  quelleZeigen(istServer() ? 'server' : 'cloud');
  const name = Z.ansicht === 'dateien' ? (Z.pfad === '/' ? 'Dateien' : Z.pfad.split('/').pop()) : Z.ansicht === 'server' ? (Z.pfad ? (Z.pfad.split('/').pop() || '/') : 'Wo liegt was') : ANSICHTEN[Z.ansicht][0];
  document.title = `${name} – Wolke`;
}

// ---------- Kopfzeile ----------
function kopfZeichnen() {
  const kr = $('#krumen'); if (!kr) return;
  if (Z.ansicht === 'dateien') {
    const teile = Z.pfad.split('/').filter(Boolean);
    let acc = '';
    kr.innerHTML = `<button data-p="/">Dateien</button>` + teile.map(t => { acc += '/' + t; return `<span class="trenner">${ik('rechts')}</span><button data-p="${esc(acc)}" title="${esc(t)}">${esc(t)}</button>`; }).join('');
    $$('button', kr).forEach(b => { b.onclick = () => gehe('#/dateien' + kodPfad(b.dataset.p)); dropZiel(b, () => b.dataset.p); });
  } else if (Z.ansicht === 'server') {
    const teile = Z.pfad ? Z.pfad.split('/').filter(Boolean) : [];
    let acc = '';
    kr.innerHTML = `<button data-p="">${esc(geraet())}</button>` + (Z.pfad ? `<span class="trenner">${ik('rechts')}</span><button data-p="/">/</button>` : '') + teile.map(t => { acc += '/' + t; return `<span class="trenner">${ik('rechts')}</span><button data-p="${esc(acc)}" title="${esc(acc)}">${esc(t)}</button>`; }).join('');
    $$('button', kr).forEach(b => b.onclick = () => gehe(b.dataset.p ? serverHash(b.dataset.p) : '#/server'));
  } else kr.innerHTML = `<button>${esc(Z.ansicht === 'suche' || Z.ansicht === 'serversuche' ? `Suche: „${Z.suchbegriff}“` : ANSICHTEN[Z.ansicht][0])}</button>`;
  // Handy
  const zur = $('#zurueck');
  const mt = $('#mtitel');
  const tief = (Z.ansicht === 'dateien' && Z.pfad !== '/') || (Z.ansicht === 'server' && !!Z.pfad);
  zur.classList.toggle('versteckt', !(tief || Z.ansicht === 'suche' || Z.ansicht === 'serversuche' || ((Z.ansicht === 'geteilt' || Z.ansicht === 'papierkorb') && istHandy())));
  $('span', zur).textContent = Z.ansicht === 'server' && tief ? (Z.pfad === '/' ? 'Übersicht' : (D.elternPfad(Z.pfad).split('/').pop() || '/')) : tief ? (D.elternPfad(Z.pfad) === '/' ? 'Dateien' : D.elternPfad(Z.pfad).split('/').pop()) : 'Zurück';
  mt.textContent = Z.auswahlModus ? (Z.gewaehlt.size ? `${Z.gewaehlt.size} ausgewählt` : 'Objekte auswählen') : '';
  const w = $('#werkzeuge');
  const datei = ['dateien', 'zuletzt', 'favoriten', 'suche', 'geteilt', 'serversuche'].includes(Z.ansicht) || (Z.ansicht === 'server' && !!Z.pfad);
  const lay = layout();
  if (istHandy()) {
    w.innerHTML = Z.auswahlModus ? `<button class="knopf" style="color:var(--akzent-text);font-weight:600;font-size:16px" id="w-fertig">Fertig</button>`
      : `<button class="ik" id="w-mehr" aria-label="Mehr">${ik('mehrMenue')}</button>`;
  } else {
    w.innerHTML = `${datei ? `<div class="ansicht-wahl nur-gross">${ANSICHT_WAHL.filter(([l]) => l !== 'zeit' || !istServer()).map(([l, t, i]) => `<button class="${lay === l ? 'an' : ''}" data-lay="${l}" title="${t}">${ik(i)}<span>${t}</span></button>`).join('')}</div>
      <button class="ik nur-gross" id="w-sort" title="Sortieren">${ik('sortieren')}</button><span class="trennstrich"></span>` : ''}
      ${!istHandy() ? `<button class="ik nur-gross ${Z.inspektor ? 'an' : ''}" id="w-insp" title="Inspektor (I)">${ik('seitenpanel')}</button>` : ''}
      ${Z.ansicht === 'dateien' ? `<button class="knopf haupt" id="w-neu">${ik('plus')}Neu</button>` : ''}
      ${istServer() ? `<span class="chip" title="Auf dem Server-Reiter wird nichts verändert">${ik('schloss')}Nur lesen</span>` : ''}
      ${Z.ansicht === 'papierkorb' && Z.eintraege.length ? `<button class="knopf gefahr-leise" id="w-leeren">${ik('papierkorb')}Papierkorb leeren</button>` : ''}`;
  }
  $$('[data-lay]', w).forEach(b => b.onclick = () => layoutSetzen(b.dataset.lay));
  $('#w-sort', w)?.addEventListener('click', ev => sortMenue(ev.currentTarget));
  $('#w-insp', w)?.addEventListener('click', () => inspektorUmschalten());
  $('#w-neu', w)?.addEventListener('click', ev => neuMenue(ev));
  $('#w-leeren', w)?.addEventListener('click', papierkorbLeeren);
  $('#w-mehr', w)?.addEventListener('click', ev => handyMehr(ev.currentTarget));
  $('#w-fertig', w)?.addEventListener('click', () => { Z.auswahlModus = false; Z.gewaehlt.clear(); auswahlZeichnen(); kopfZeichnen(); });
  document.body.classList.toggle('auswahl-modus', Z.auswahlModus || (istHandy() && Z.gewaehlt.size > 0));
}
function layout() {
  if (Z.ansicht === 'heute') return 'heute';
  if (Z.ansicht === 'fotos') return 'fotos';
  if (Z.ansicht === 'papierkorb') return 'liste';
  if (Z.ansicht === 'server') return Z.layout['server:' + Z.pfad] || 'liste';
  return Z.layout[Z.ansicht === 'dateien' ? Z.pfad : Z.ansicht] || Z.layout._standard || (['papierkorb', 'geteilt'].includes(Z.ansicht) ? 'liste' : 'raster');
}
function layoutSetzen(l) {
  Z.layout[Z.ansicht === 'dateien' ? Z.pfad : Z.ansicht === 'server' ? 'server:' + Z.pfad : Z.ansicht] = l; S('layout', Z.layout);
  inhaltZeichnen(); kopfZeichnen();
}
function sortMenue(el) {
  const r = el.getBoundingClientRect();
  const s = Z.sort;
  const setz = (feld, ab) => { Z.sort = { feld, ab }; S('sort', Z.sort); inhaltZeichnen(); };
  menue([
    { kopf: 'Sortieren nach' },
    { t: 'Name', ik: 'datei', haken: s.feld === 'name', f: () => setz('name', s.feld === 'name' ? s.ab : false) },
    { t: 'Änderungsdatum', ik: 'uhr', haken: s.feld === 'datum', f: () => setz('datum', s.feld === 'datum' ? s.ab : true) },
    { t: 'Größe', ik: 'sortieren', haken: s.feld === 'groesse', f: () => setz('groesse', s.feld === 'groesse' ? s.ab : true) },
    { t: 'Art', ik: 'raster', haken: s.feld === 'art', f: () => setz('art', false) },
    '-',
    { t: 'Aufsteigend', ik: 'hoch', haken: !s.ab, f: () => setz(s.feld, false) },
    { t: 'Absteigend', ik: 'runter', haken: s.ab, f: () => setz(s.feld, true) },
  ], r.left, r.bottom + 6);
}
const kollator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
function sortiert(liste) {
  if (['heute', 'zuletzt', 'suche', 'fotos', 'papierkorb', 'serversuche'].includes(Z.ansicht)) return liste;
  const { feld, ab } = Z.sort;
  const f = ab ? -1 : 1;
  return [...liste].sort((a, b) => {
    if (a.ordner !== b.ordner) return a.ordner ? -1 : 1;
    let v = 0;
    if (feld === 'datum') v = a.geaendert - b.geaendert;
    else if (feld === 'groesse') v = a.groesse - b.groesse;
    else if (feld === 'art') v = kollator.compare(endung(a.name), endung(b.name));
    return (v * f) || kollator.compare(a.name, b.name) * (feld === 'name' ? f : 1);
  });
}
function sichtbar() {
  let l = Z.eintraege;
  if (!Z.versteckte) l = l.filter(e => !e.name.startsWith('.'));
  return sortiert(l);
}

// ---------- Inhalt zeichnen ----------
let liste = [];
let beobachter = null;
function bildBeobachter() {
  beobachter?.disconnect();
  beobachter = new IntersectionObserver(eintr => {
    for (const x of eintr) if (x.isIntersecting) {
      const img = x.target; beobachter.unobserve(img);
      img.onload = () => img.classList.add('da');
      img.onerror = () => { const p = img.closest('.bild, .symbol'); if (p && img.dataset.ersatz) { img.remove(); p.insertAdjacentHTML('afterbegin', img.dataset.ersatz); } };
      img.src = img.dataset.src;
    }
  }, { root: $('#inhalt'), rootMargin: '300px 0px' });
  $$('img[data-src]', $('#inhalt')).forEach(i => beobachter.observe(i));
}
function inhaltZeichnen(scrollBehalten = false) {
  const inh = $('#inhalt'); if (!inh) return;
  const scroll = inh.scrollTop;
  liste = sichtbar();
  const lay = layout();
  kontextFarbe(); document.body.classList.toggle('heute-an', Z.ansicht === 'heute');
  let html = Z.ansicht === 'heute' ? '' : bereichKopf();
  if (Z.ansicht === 'heute') html += Z.heute && !Z.fehler ? heuteHtml() : Z.fehler ? leer('fehler') : heuteSkelett();
  else if (Z.laedt && !Z.eintraege.length) html += skelett(lay);
  else if (Z.fehler) html += leer('fehler');
  else if (Z.ansicht === 'server' && !Z.pfad) html += serverUebersicht();
  else if (!liste.length) html += leer(Z.ansicht);
  else if (lay === 'fotos') html += fotosHtml();
  else if (lay === 'raster') html += `<div class="raster" role="listbox" aria-multiselectable="true">${liste.map(kachelHtml).join('')}</div>`;
  else if (lay === 'zeit') html += zeitHtml();
  else if (lay === 'art') html += artHtml();
  else html += listeHtml();
  inh.innerHTML = html;
  bereichKopfBinden();
  if (scrollBehalten) inh.scrollTop = scroll; else inh.scrollTop = 0;
  if (Z.ansicht === 'server' && Z.pfad) karteZeichnen();
  bildBeobachter();
  collagenBeobachten();
  pdfSeitenBeobachten($('#inhalt'));
  auswahlZeichnen();
  // Zeilen ziehbar machen
  if (!istTouch) $$('[data-i]', inh).forEach(el => { if (!liste[+el.dataset.i]?.papierkorb) el.draggable = true; });
  $$('[data-i]', inh).forEach(el => { const e = liste[+el.dataset.i]; if (e?.ordner && !e.papierkorb) dropZiel(el, () => e.pfad); });
}
function bereichKopf() {
  const handy = istHandy();
  let titel = '', meta = '', extra = '';
  if (Z.ansicht === 'dateien') {
    titel = Z.pfad === '/' ? 'Dateien' : Z.pfad.split('/').pop();
    const n = Z.eintraege.filter(e => Z.versteckte || !e.name.startsWith('.'));
    const o = n.filter(e => e.ordner).length;
    meta = Z.laedt ? '' : [o ? `${o} ${o === 1 ? 'Ordner' : 'Ordner'}` : '', n.length - o ? `${n.length - o} ${n.length - o === 1 ? 'Datei' : 'Dateien'}` : '', Z.selbst ? groesse(Z.selbst.groesse) : ''].filter(Boolean).join(' · ');
    if (Z.pfad === '/' ) extra = `<div class="schnell">${ABLAGE.map(([nm, f]) => `<button class="chip" data-ort="/${esc(nm)}"><span class="punkt" style="background:${f}"></span>${esc(nm.replace(/^_/, ''))}</button>`).join('')}</div>`;
  } else if (Z.ansicht === 'server') {
    titel = Z.pfad ? (Z.pfad === '/' ? '/' : Z.pfad.split('/').pop()) : 'Wo liegt was';
    const pl = Z.selbst?.platte;
    meta = !Z.pfad ? `${geraet()} · Platten und wichtige Orte · nur lesen` : Z.laedt ? '' : [Z.pfad, `${liste.length} Objekte`, pl ? `Platte ${groesse(pl.belegt)} von ${groesse(pl.gesamt)} belegt` : ''].filter(Boolean).join(' · ');
  } else if (Z.ansicht === 'serversuche') { titel = 'Suche auf dem Server'; meta = Z.laedt ? `Suche in ${Z.pfad} läuft …` : `${liste.length}${Z.selbst?.abgebrochen ? '+' : ''} Treffer für „${Z.suchbegriff}“ in ${Z.pfad}${Z.selbst?.abgebrochen ? ' (gekürzt)' : ''}`; }
  else if (Z.ansicht === 'suche') { titel = 'Suche'; meta = Z.laedt ? 'Suche läuft …' : `${liste.length} Treffer für „${Z.suchbegriff}“`; }
  else {
    titel = ANSICHTEN[Z.ansicht][0];
    meta = ({ zuletzt: 'Zuletzt geänderte Dateien', favoriten: 'Mit Stern markiert', fotos: 'Bilder und Videos, neueste zuerst', geteilt: 'Per Link oder mit anderen geteilt',
      papierkorb: Z.eintraege.length ? `${Z.eintraege.length} Objekte · ${groesse(Z.eintraege.reduce((s, e) => s + e.groesse, 0))} · Nextcloud leert automatisch nach 30 Tagen` : '' })[Z.ansicht];
  }
  const mobilSuche = handy && ['dateien', 'suche', 'zuletzt', 'favoriten', 'server', 'serversuche'].includes(Z.ansicht) && (Z.pfad === '/' || Z.ansicht !== 'dateien')
    ? `<label class="mobil-suche">${ik('suche')}<input id="msuche" type="search" placeholder="Suchen" value="${esc(Z.ansicht === 'suche' || Z.ansicht === 'serversuche' ? Z.suchbegriff : '')}"></label>` : '';
  let fotosKarte = '';
  if (Z.ansicht === 'fotos' && Z.ich.immich) fotosKarte = `<div class="immich-karte"><div class="ikon">${immichLogo()}</div><div><b>Alle Fotos in Immich</b><span>Die komplette Mediathek mit Gesichtern, Orten und Alben.</span></div>
    <a class="knopf rand" href="${esc(Z.ich.immich)}" target="_blank" rel="noopener">${ik('oeffnen')}Öffnen</a></div>`;
  return `<div class="bereich-kopf"><div><h1>${esc(titel)}</h1>${meta ? `<div class="meta">${esc(meta)}</div>` : ''}</div>
    <div class="rechts">${Z.ansicht === 'dateien' && Z.pfad !== '/' ? `<button class="ik" id="b-info" title="Ordner-Infos">${ik('info')}</button><button class="ik" id="b-teilen" title="Ordner teilen">${ik('teilen')}</button>` : ''}</div></div>
    ${mobilSuche}${extra}${fotosKarte}`;
}
function bereichKopfBinden() {
  $$('#inhalt .chip[data-ort]').forEach(b => { b.onclick = () => gehe('#/dateien' + kodPfad(b.dataset.ort)); dropZiel(b, () => b.dataset.ort); });
  $('#b-info')?.addEventListener('click', () => Z.selbst && infoDialog({ ...Z.selbst, pfad: Z.pfad, name: Z.pfad.split('/').pop() }));
  $('#b-teilen')?.addEventListener('click', () => Z.selbst && teilenDialog({ ...Z.selbst, pfad: Z.pfad, name: Z.pfad.split('/').pop() }));
  const ms = $('#msuche');
  if (ms) { let t; ms.oninput = () => { clearTimeout(t); t = setTimeout(() => sucheStarten(ms.value, true), 320); }; if (Z.ansicht === 'suche' || Z.ansicht === 'serversuche') { ms.focus(); ms.setSelectionRange(ms.value.length, ms.value.length); } }
}
function immichLogo() {
  return `<svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 3.5c2 0 3.6 1.5 3.6 3.6 0 1.3-.6 2.4-1.6 3.1-1-1.6-1.6-3.4-2-5.2V3.5z" fill="#fa2921"/><path d="M20.5 12c0 2-1.5 3.6-3.6 3.6-1.3 0-2.4-.6-3.1-1.6 1.6-1 3.4-1.6 5.2-2h1.5z" fill="#18c964"/><path d="M12 20.5c-2 0-3.6-1.5-3.6-3.6 0-1.3.6-2.4 1.6-3.1 1 1.6 1.6 3.4 2 5.2v1.5z" fill="#4285f4"/><path d="M3.5 12c0-2 1.5-3.6 3.6-3.6 1.3 0 2.4.6 3.1 1.6-1.6 1-3.4 1.6-5.2 2H3.5z" fill="#ffb400"/></svg>`;
}
function leer(art) {
  const bild = (pfade, farbe = 'var(--akzent)') => `<svg class="bildchen" viewBox="0 0 120 120" fill="none"><circle cx="60" cy="60" r="54" fill="var(--schweben)"/><g stroke="${farbe}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${pfade}</g></svg>`;
  const T = {
    dateien: [ordnerSvg().replace('<svg', '<svg class="bildchen"'), 'Dieser Ordner ist leer', istTouch ? 'Tippe auf ＋, um Dateien hochzuladen oder einen Ordner anzulegen.' : 'Ziehe Dateien oder ganze Ordner hierher – oder lege mit „Neu“ etwas an.',
      `<button class="knopf haupt" data-leer="hoch">${ik('hoch')}Hochladen</button>`],
    zuletzt: [bild('<circle cx="60" cy="60" r="24"/><path d="M60 46v14l9 6"/>'), 'Noch nichts geändert', 'Hier erscheinen Dateien, an denen du zuletzt gearbeitet hast.'],
    favoriten: [bild('<path d="m60 34 7.6 15.4 17 2.5-12.3 12 2.9 16.9L60 72.8 44.8 80.8l2.9-16.9-12.3-12 17-2.5z"/>', '#f5a524'), 'Noch keine Favoriten', 'Markiere wichtige Dateien und Ordner mit einem Stern, dann findest du sie hier sofort.'],
    fotos: [bild('<rect x="34" y="38" width="52" height="44" rx="8"/><circle cx="50" cy="54" r="5"/><path d="m86 70-14-14-26 26"/>'), 'Keine Fotos gefunden', 'Bilder und Videos aus deinen Ordnern erscheinen hier automatisch.'],
    geteilt: [bild('<circle cx="76" cy="42" r="8"/><circle cx="44" cy="60" r="8"/><circle cx="76" cy="78" r="8"/><path d="m51 56 18-10M51 64l18 10"/>'), 'Nichts geteilt', 'Teile eine Datei oder einen Ordner per Link – über das Menü oder die Taste S.'],
    papierkorb: [bild('<path d="M40 44h40M52 44v-5a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v5M45 44l3 38a5 5 0 0 0 5 4.5h14a5 5 0 0 0 5-4.5l3-38"/>', 'var(--gruen)'), 'Der Papierkorb ist leer', 'Gelöschte Dateien landen hier und können 30 Tage lang wiederhergestellt werden.'],
    server: [bild('<rect x="38" y="36" width="44" height="48" rx="6"/><path d="M48 50h24M48 60h24M48 70h14"/>'), 'Leerer Ordner', 'In diesem Ordner liegt nichts.'],
    serversuche: [bild('<circle cx="56" cy="56" r="18"/><path d="m82 82-13-13"/>'), 'Keine Treffer', `Unter ${Z.pfad} wurde nichts mit „${Z.suchbegriff}“ im Namen gefunden.`],
    suche: [bild('<circle cx="56" cy="56" r="18"/><path d="m82 82-13-13"/>'), Z.suchbegriff ? 'Keine Treffer' : 'Wonach suchst du?', Z.suchbegriff ? `Für „${Z.suchbegriff}“ wurde nichts gefunden. Versuche einen Teil des Namens.` : 'Gib einen Teil eines Datei- oder Ordnernamens ein.'],
    fehler: [bild(Z.fehler?.status === 403 ? '<rect x="42" y="56" width="36" height="28" rx="5"/><path d="M48 56v-8a12 12 0 0 1 24 0v8"/>' : '<path d="M60 36 34 82h52z"/><path d="M60 54v12M60 74v1"/>', Z.fehler?.status === 403 ? 'var(--text-3)' : 'var(--rot)'), Z.fehler?.status === 404 ? 'Ordner nicht gefunden' : Z.fehler?.status === 403 ? 'Kein Zugriff' : 'Das hat nicht geklappt', Z.fehler?.message || '',
      `<button class="knopf zweit" data-leer="neu">${ik('wiederherstellen')}Erneut versuchen</button>`],
  }[art];
  return `<div class="leer">${T[0]}<h2>${esc(T[1])}</h2><p>${esc(T[2])}</p>${T[3] || ''}</div>`;
}
function zeileHtml(e, i) {
  const vor = vorschauBild(e, 64, true);
  const ort = ['zuletzt', 'favoriten', 'suche', 'geteilt', 'serversuche'].includes(Z.ansicht) ? D.elternPfad(e.pfad) : null;
  let unter = e.papierkorb ? `${datum(e.geloescht)} · aus ${e.ort.replace(/\/[^/]*$/, '') || '/'}` : `${datum(e.geaendert)}${e.ordner ? '' : ' · ' + groesse(e.groesse)}`;
  if (ort && !e.papierkorb) unter = `${ort === '/' ? 'Dateien' : ort.split('/').pop()} · ${unter}`;
  if (e._teile) unter = teilZusammenfassung(e);
  if (e.server && !e.lesbar) unter = 'Kein Zugriff' + (e.besitzer ? ` · gehört ${e.besitzer}` : '');
  if (e.server && e.link) unter = `→ ${e.link}${e.kaputt ? ' (Ziel fehlt)' : ''}`;
  const serverMarke = e.server ? (!e.lesbar ? ik('schloss', 'geteilt-ik') : e.link ? ik('link', 'geteilt-ik') : e.mount ? '<span class="chip" style="height:20px;font-size:11px;padding:0 7px">Platte</span>' : '') : '';
  const datumSp = e.papierkorb ? datum(e.geloescht) : (e._teile ? teilZusammenfassung(e) : datum(e.geaendert));
  const gr = e.ordner && e.server ? (e.groesse >= 0 ? (e._teil ? '≥ ' : '') + groesse(e.groesse) : (e.lesbar && !e.mount && !e._grund && Z.ansicht === 'server' ? '…' : '–')) : (e.ordner && !e.groesse ? '–' : groesse(e.groesse));
  return `<div class="zeile ${e.server && !e.lesbar ? 'gesperrt' : ''}" data-i="${i}" role="option" title="${esc(e.server ? e.pfad : e.name)}" style="--f:${e.server ? '#21b6c9' : farbeFuer(e.pfad)}">
    <div class="name"><div class="symbol">${vor}</div><div style="min-width:0"><div class="titel">${esc(e.name)}</div><div class="unter">${esc(unter)}</div>
    ${ort && !istHandy() ? `<div class="unter" style="display:block">${esc(ort === '/' ? 'Dateien' : ort)}</div>` : ''}</div>
    ${e.fav ? ik('stern', 'stern') : ''}${e.geteilt && !e._teile ? ik('link', 'geteilt-ik') : ''}${serverMarke}</div>
    <div class="datum" title="${esc(datumLang(e.papierkorb ? e.geloescht : e.geaendert))}">${esc(datumSp)}</div>
    <div class="groesse" title="${esc(e._grund || '')}">${gr}</div>
    <button class="ik klein mehr" data-mehr aria-label="Aktionen">${ik('mehr')}</button></div>`;
}
function teilZusammenfassung(e) {
  if (e._mitMir) return `Mit dir geteilt von ${e._teile[0].displayname_owner || e._teile[0].uid_owner}`;
  const links = e._teile.filter(s => s.share_type === 3);
  const andere = e._teile.length - links.length;
  const t = [];
  if (links.length) t.push(links.length === 1 ? 'Link' : `${links.length} Links`);
  if (andere) t.push(`${andere}× mit Personen`);
  const ab = links.map(s => s.expiration).filter(Boolean).sort()[0];
  return t.join(' · ') + (ab ? ` · bis ${vollF.format(new Date(ab.replace(' ', 'T')))}` : '');
}
function listeHtml() {
  const s = Z.sort;
  const pf = f => s.feld === f ? (s.ab ? ' ↓' : ' ↑') : '';
  const kopf = Z.ansicht === 'papierkorb'
    ? `<div class="liste-kopf"><span>Name</span><span>Gelöscht</span><span style="text-align:right">Größe</span><span></span></div>`
    : `<div class="liste-kopf"><button data-sort="name" class="${s.feld === 'name' ? 'an' : ''}">Name${pf('name')}</button><button data-sort="datum" class="${s.feld === 'datum' ? 'an' : ''}">${Z.ansicht === 'geteilt' ? 'Freigabe' : 'Geändert'}${pf('datum')}</button><button data-sort="groesse" class="r ${s.feld === 'groesse' ? 'an' : ''}">Größe${pf('groesse')}</button><span></span></div>`;
  return `<div class="liste" role="listbox" aria-multiselectable="true">${kopf}<div class="liste-gruppe">${liste.map(zeileHtml).join('')}</div></div>`;
}
function pdfStatt(e) {
  return art(e) === 'pdf' && !e.vorschau && !e.papierkorb && (e.id || (e.server && e.lesbar)) && e.groesse > 0 && e.groesse < 30e6;
}
const pdfImg = e => `<img class="pdf-seite" data-pdf="${esc(D.inhaltUrl(e))}" data-k="${esc(e.pfad + ':' + (e.etag || +e.geaendert))}" alt="">`;
function vorschauBild(e, g, klein) {
  const sym = symbol(e);
  if (!klein && pdfStatt(e)) return sym + pdfImg(e);
  if (e.ordner || !e.vorschau || (!e.id && !e.server) || e.papierkorb) return sym;
  const a = art(e);
  if (!['bild', 'video', 'pdf', 'dokument', 'tabelle', 'praesentation', 'text', 'audio'].includes(a)) return sym;
  if (klein && !['bild', 'video'].includes(a)) return sym;
  return `<img ${klein ? 'class="mini"' : ''} data-src="${D.vorschauUrl(e, g, !klein && a !== 'bild' && a !== 'video')}" alt="" data-ersatz="${esc(sym)}" decoding="async">`;
}
function kachelHtml(e, i) {
  const a = art(e);
  const col = e.ordner && !e.server && !e.papierkorb && e.pfad ? ` data-collage="${esc(e.pfad)}" data-etag="${esc(e.etag || '')}"` : '';
  const unter = e.server && !e.lesbar ? 'Kein Zugriff' : e.ordner ? (e.server ? (e.groesse >= 0 ? groesse(e.groesse) : '…') : (e.groesse ? groesse(e.groesse) + ' · ' : '') + datum(e.geaendert)) : `${groesse(e.groesse)} · ${datum(e.geaendert)}`;
  return `<div class="kachel ${e.ordner ? 'ist-ordner' : ''} ${e.server && !e.lesbar ? 'gesperrt' : ''}" data-i="${i}" role="option" title="${esc(e.name)}" style="--f:${e.server ? '#21b6c9' : farbeFuer(e.pfad)}">
    <div class="haken">${ik('haken')}</div>
    <div class="bild" data-art="${a}"${col}>${vorschauBild(e, 384, false)}${a === 'video' && e.vorschau ? `<span class="film">${ik('play')}</span>` : ''}</div>
    <div class="k-text"><div class="titel">${esc(e.name)}</div><div class="unter">${esc(unter)}</div></div>
    ${e.fav ? ik('stern', 'stern') : ''}</div>`;
}
function fotosHtml() {
  let html = '<div class="fotos">', monat = '';
  liste.forEach((e, i) => {
    const m = monatF.format(e.geaendert);
    if (m !== monat) { monat = m; html += `<div class="monat">${esc(m)}</div>`; }
    html += `<div class="foto" data-i="${i}" title="${esc(e.name)}"><div class="haken">${ik('haken')}</div>${e.vorschau ? `<img data-src="${D.vorschauUrl(e, 256)}" alt="" decoding="async">` : `<div style="padding:24%">${symbol(e)}</div>`}${art(e) === 'video' ? '<span class="film" style="position:absolute;bottom:6px;right:6px;color:#fff;background:rgba(0,0,0,.5);border-radius:5px;padding:1px 5px;font-size:11px;font-weight:600">▶</span>' : ''}</div>`;
  });
  return html + '</div>' + (Z.mehrFotos != null ? '<div class="mitte"><div class="laedt-ring"></div></div>' : '');
}

// ================= Wolke 2: Raum, Farben, Ansichten, Inspektor, Karte, Befehlsleiste =================
const ANSICHT_WAHL = [['raster', 'Galerie', 'raster'], ['zeit', 'Zeitstrahl', 'kalender'], ['art', 'Stapel', 'stapel'], ['liste', 'Liste', 'liste']];
const PALETTE = ['#7c6cff', '#21b6c9', '#f2994a', '#ef5b8c', '#3fbf7f', '#b26cff', '#e8b13c', '#4f8cff', '#ff7a59', '#2fc4a8'];
function farbeFuer(pfad = '/') {
  const top = (pfad || '/').split('/').filter(Boolean)[0];
  if (!top) return '#7c6cff';
  const a = ABLAGE.find(([n]) => n === top); if (a) return a[1];
  let h = 0; for (const c of top) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
function kontextFarbe() {
  const c = Z.ansicht === 'dateien' ? farbeFuer(Z.pfad) : istServer() ? '#21b6c9' : Z.ansicht === 'fotos' ? '#f2994a' : Z.ansicht === 'papierkorb' ? '#8e8e93'
    : Z.ansicht === 'favoriten' ? '#e8b13c' : '#7c6cff';
  document.documentElement.style.setProperty('--kontext', c);
}
const grossName = n => String(n || '').replace(/^./, c => c.toUpperCase());

// ---------- Übergänge (View Transitions) ----------
let vtQuelle = null, vtRichtung = 'vor';
function uebergangVorbereiten(quelle) { vtQuelle = quelle || vtQuelle; }
function tiefe(h) { return (h || '').split('/').filter(Boolean).length; }
let vtAlt = location.hash;
function mitUebergang(fn) {
  const neu = location.hash;
  vtRichtung = tiefe(neu) >= tiefe(vtAlt) ? 'vor' : 'zurueck'; vtAlt = neu;
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) { vtQuelle = null; return fn(); }
  document.documentElement.dataset.vt = vtRichtung;
  const q = vtQuelle && document.contains(vtQuelle) ? vtQuelle : null; vtQuelle = null;
  if (q) q.style.viewTransitionName = 'held';
  const t = document.startViewTransition(() => { if (q) q.style.viewTransitionName = ''; fn(); const h = $('#inhalt .bereich-kopf h1'); if (q && h) h.style.viewTransitionName = 'held'; });
  t.finished.finally(() => { const h = $('#inhalt .bereich-kopf h1'); if (h) h.style.viewTransitionName = ''; delete document.documentElement.dataset.vt; });
}

// ---------- Heute ----------
async function heuteLaden() {
  const fotoWo = `<d:or><d:like><d:prop><d:getcontenttype/></d:prop><d:literal>image/%</d:literal></d:like><d:like><d:prop><d:getcontenttype/></d:prop><d:literal>video/%</d:literal></d:like></d:or>`;
  const [zuletzt, wurzel, fotos, favs] = await Promise.all([
    D.suchen({ wo: `<d:not><d:is-collection/></d:not>`, anzahl: 30 }).catch(() =>
      D.suchen({ wo: `<d:not><d:like><d:prop><d:getcontenttype/></d:prop><d:literal>httpd/unix-directory</d:literal></d:like></d:not>`, anzahl: 30 })).catch(() => []),
    D.auflisten('/').then(x => x.eintraege).catch(() => []),
    D.suchen({ wo: fotoWo, anzahl: 12 }).catch(() => []),
    D.favoriten().catch(() => []),
  ]);
  if (!Z.speicher) speicherLaden();
  return { zuletzt: zuletzt.filter(e => !e.name.startsWith('.') && !e.pfad.includes('/.')).slice(0, 10), wurzel: wurzel.filter(e => !e.name.startsWith('.')), fotos, favs: favs.slice(0, 6) };
}
function gruss() {
  const h = new Date().getHours();
  return h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 17 ? 'Hallo' : h < 22 ? 'Guten Abend' : 'Gute Nacht';
}
const tagLangF = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
function karteHtml(e, i) {
  const a = art(e); const ort = D.elternPfad(e.pfad);
  const bild = e.vorschau && ['bild', 'video', 'pdf', 'dokument', 'tabelle', 'praesentation', 'text'].includes(a)
    ? `<img data-src="${D.vorschauUrl(e, 512, a !== 'bild' && a !== 'video')}" alt="" decoding="async" data-ersatz="${esc(symbol(e))}">` : pdfStatt(e) ? symbol(e) + pdfImg(e) : symbol(e);
  return `<div class="karte" data-i="${i}" role="option" style="--f:${farbeFuer(e.pfad)}" title="${esc(e.pfad)}">
    <div class="k-bild bild" data-art="${a}">${bild}${a === 'video' ? `<span class="film">${ik('play')}</span>` : ''}</div>
    <div class="k-text"><div class="titel">${esc(e.name)}</div><div class="unter"><span class="punkt"></span>${esc(ort === '/' ? 'Dateien' : ort.split('/').pop())} · ${esc(datum(e.geaendert))}</div></div></div>`;
}
function heuteHtml() {
  const h = Z.heute; const name = grossName(Z.ich.name || Z.ich.user);
  const reihenfolge = [...ABLAGE.map(([n]) => n)];
  const bereiche = [...h.wurzel.filter(e => e.ordner)].sort((a, b) => {
    const ia = reihenfolge.indexOf(a.name), ib = reihenfolge.indexOf(b.name);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || b.groesse - a.groesse;
  });
  const gesamt = h.wurzel.reduce((s, e) => s + (e.groesse || 0), 0) || 1;
  const top = [...h.wurzel].filter(e => e.groesse > 0).sort((a, b) => b.groesse - a.groesse).slice(0, 6);
  let acc = 0;
  const segmente = top.map(e => { const von = acc; acc += e.groesse / gesamt * 100; return `${farbeFuer(e.pfad)} ${von.toFixed(2)}% ${acc.toFixed(2)}%`; });
  segmente.push(`var(--ring-rest) ${acc.toFixed(2)}% 100%`);
  const sp = Z.speicher;
  const fotos = h.fotos.filter(e => e.vorschau).slice(0, 7);
  return `<section class="heute">
    <header class="h-held">
      <div class="h-datum">${esc(tagLangF.format(new Date()))}</div>
      <h1>${esc(gruss())}, <span class="verlauf-text">${esc(name)}</span>.</h1>
      <button class="h-befehl" data-tat="befehl">${ik('suche')}<span>Suchen, öffnen, springen …</span><kbd>${MOD} K</kbd></button>
      <div class="h-schnell">
        <button data-tat="hoch">${ik('hoch')}<span>Hochladen</span></button>
        <button data-tat="ordner">${ik('ordnerPlus')}<span>Neuer Ordner</span></button>
        ${istTouch ? `<button data-tat="kamera">${ik('kamera')}<span>Foto</span></button>` : ''}
        <button data-hash="#/fotos">${ik('foto')}<span>Fotos</span></button>
        ${hatServer() ? `<button data-hash="#/server">${ik('bildschirm')}<span>Server</span></button>` : ''}
      </div>
    </header>
    ${h.zuletzt.length ? `<div class="h-abschnitt"><h2>Weiter, wo du warst</h2><button class="h-mehr" data-hash="#/zuletzt">Alle ${ik('rechts')}</button></div>
    <div class="h-karten" role="listbox">${h.zuletzt.map(karteHtml).join('')}</div>` : ''}
    <div class="h-abschnitt"><h2>Deine Bereiche</h2><button class="h-mehr" data-hash="#/dateien">Alle Dateien ${ik('rechts')}</button></div>
    <div class="h-bereiche">${bereiche.map(e => `<button class="bereich" data-ort="${esc(e.pfad)}" style="--f:${farbeFuer(e.pfad)}">
      <div class="b-collage" data-collage="${esc(e.pfad)}" data-etag="${esc(e.etag)}"></div>
      <div class="b-glas"><b>${esc(e.name.replace(/^_/, ''))}</b><span>${e.groesse ? groesse(e.groesse) : 'leer'}</span></div></button>`).join('')}</div>
    <div class="h-zweier">
      ${fotos.length ? `<button class="h-fotos" data-hash="#/fotos"><div class="hf-mosaik">${fotos.map(e => `<img data-src="${D.vorschauUrl(e, 384)}" alt="" decoding="async">`).join('')}</div>
        <div class="hf-text"><b>Neue Fotos</b><span>${esc(datum(fotos[0].geaendert))} · ${h.fotos.length >= 12 ? 'und mehr' : h.fotos.length + ' Bilder'}</span></div></button>` : ''}
      <div class="h-speicher"><div class="hs-ring" style="background:conic-gradient(${segmente.join(',')})"><div><b>${groesse(gesamt)}</b><span>in der Wolke</span></div></div>
        <div class="hs-legende">${top.map(e => `<button data-ort="${esc(e.pfad)}"><i style="background:${farbeFuer(e.pfad)}"></i><span>${esc(e.name.replace(/^_/, ''))}</span><b>${groesse(e.groesse)}</b></button>`).join('')}
        ${sp?.platte ? `<div class="hs-frei">${groesse(sp.platte.frei)} frei auf der Platte</div>` : ''}</div></div>
      ${h.favs.length ? `<div class="h-favs"><div class="hv-kopf">${ik('stern')}<b>Favoriten</b></div>${h.favs.map((e, k) => `<button data-fav="${k}"><span class="symbol">${symbol(e)}</span><span class="hv-name">${esc(e.name)}</span></button>`).join('')}</div>` : ''}
    </div>
  </section>`;
}
function heuteSkelett() {
  return `<section class="heute"><header class="h-held"><div class="sk" style="width:160px;height:14px"></div><div class="sk" style="width:min(520px,80%);height:52px;margin:14px 0 26px"></div><div class="sk" style="width:min(640px,100%);height:58px;border-radius:20px"></div></header>
    <div class="h-abschnitt"><div class="sk" style="width:200px;height:20px"></div></div><div class="h-karten">${'<div class="karte"><div class="k-bild sk"></div><div class="k-text"><div class="sk" style="height:12px;width:70%"></div></div></div>'.repeat(6)}</div></section>`;
}
function skelett(lay) {
  if (lay === 'liste') return `<div class="liste"><div class="liste-gruppe">${Array.from({ length: 9 }, (_, i) => `<div class="zeile sk-zeile"><div class="name"><div class="sk" style="width:32px;height:32px;border-radius:9px"></div><div class="sk" style="height:12px;width:${30 + (i * 37) % 40}%"></div></div></div>`).join('')}</div></div>`;
  return `<div class="raster">${'<div class="kachel"><div class="bild sk"></div><div class="k-text"><div class="sk" style="height:11px;width:70%"></div></div></div>'.repeat(12)}</div>`;
}
async function heuteTat(t) {
  if (t === 'befehl') return befehlsleiste();
  if (t === 'hoch') return $('#w-dateien').click();
  if (t === 'kamera') return $('#w-kamera').click();
  if (t === 'ordner') return neuerOrdner();
}
// Favorit auf der Heute-Seite öffnen
document.addEventListener('click', async ev => {
  const b = ev.target.closest?.('#inhalt [data-fav]'); if (!b || !Z.heute) return;
  const e = Z.heute.favs[+b.dataset.fav]; if (!e) return;
  if (e.ordner) return gehe('#/dateien' + kodPfad(e.pfad), b);
  const { betrachter } = await import('./betrachter.js'); betrachter([e], 0, aktionenFuer);
});

function bilderEinblenden(w) {
  $$('img:not(.da)', w).forEach(img => {
    const ok = () => img.classList.add('da');
    if (img.complete && img.naturalWidth) ok(); else img.addEventListener('load', ok, { once: true });
    img.addEventListener('error', () => { if (img.dataset.s) img.outerHTML = `<div class="i-symbol">${img.dataset.s}</div>`; else img.style.display = 'none'; }, { once: true });
  });
}
// ---------- PDF: erste Seite als Vorschau (nur sichtbare, eine nach der anderen, gemerkt) ----------
const PDFC = new Map(); const pdfWarte = []; let pdfLaeuft = 0, pdfjsMod = null, pdfBeob = null;
function pdfSeitenBeobachten(w) {
  if (!pdfBeob) pdfBeob = new IntersectionObserver(eintr => { for (const x of eintr) if (x.isIntersecting) { pdfBeob.unobserve(x.target); pdfSeite(x.target); } }, { rootMargin: '200px' });
  $$('img[data-pdf]:not([src])', w).forEach(i => pdfBeob.observe(i));
}
function pdfSeite(img) {
  const k = img.dataset.k;
  const fertig = u => { img.addEventListener('load', () => img.classList.add('da'), { once: true }); img.src = u; };
  if (PDFC.has(k)) return fertig(PDFC.get(k));
  pdfWarte.push([img, k, fertig]); pdfWeiter();
}
async function pdfWeiter() {
  while (pdfLaeuft < 1 && pdfWarte.length) {
    const [img, k, fertig] = pdfWarte.shift();
    if (!document.contains(img)) continue;
    if (PDFC.has(k)) { fertig(PDFC.get(k)); continue; }
    pdfLaeuft++;
    try { const u = await pdfZeichnen(img.dataset.pdf); PDFC.set(k, u); if (document.contains(img)) fertig(u); } catch { img.style.display = 'none'; }
    finally { pdfLaeuft--; }
  }
}
async function pdfZeichnen(url) {
  if (!pdfjsMod) { pdfjsMod = await import('/lib/pdfjs/pdf.min.mjs'); pdfjsMod.GlobalWorkerOptions.workerSrc = '/lib/pdfjs/pdf.worker.min.mjs'; }
  const doc = await pdfjsMod.getDocument({ url, disableAutoFetch: true, isEvalSupported: false, cMapUrl: '/lib/pdfjs-cmaps/', cMapPacked: true, standardFontDataUrl: '/lib/pdfjs-fonts/' }).promise;
  try {
    const seite = await doc.getPage(1);
    const v1 = seite.getViewport({ scale: 1 }); const vp = seite.getViewport({ scale: 440 / v1.width });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await seite.render({ canvasContext: ctx, viewport: vp }).promise;
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .82));
    return URL.createObjectURL(blob);
  } finally { doc.destroy(); }
}
// ---------- Collagen (Titelbild aus Ordnerinhalt, klein und gemerkt) ----------
const COL = new Map(); let colLaeuft = 0; const colWarte = [];
let colBeob = null;
function collagenBeobachten() {
  colBeob?.disconnect();
  colBeob = new IntersectionObserver(eintr => {
    for (const x of eintr) if (x.isIntersecting) { colBeob.unobserve(x.target); collageHolen(x.target); }
  }, { root: $('#inhalt'), rootMargin: '200px 0px' });
  $$('#inhalt [data-collage]').forEach(el => colBeob.observe(el));
}
function collageMalen(el, bilder) {
  if (!bilder?.length) { el.classList.add('ohne'); return; }
  const n = Math.min(bilder.length, 4);
  el.insertAdjacentHTML('afterbegin', `<div class="collage n${n}">${bilder.slice(0, n).map(b => `<img src="${D.vorschauUrl(b, 256)}" alt="" decoding="async">`).join('')}</div>`);
  el.classList.add('mit-collage'); bilderEinblenden(el);
}
function collageHolen(el) {
  const pfad = el.dataset.collage, etag = el.dataset.etag || '';
  const k = 'col:' + pfad + ':' + etag;
  if (COL.has(k)) return collageMalen(el, COL.get(k));
  try { const s = sessionStorage.getItem('wolke.' + k); if (s) { COL.set(k, JSON.parse(s)); return collageMalen(el, COL.get(k)); } } catch {}
  colWarte.push([el, pfad, k]); colWeiter();
}
async function colWeiter() {
  while (colLaeuft < 2 && colWarte.length) {
    const [el, pfad, k] = colWarte.shift();
    if (!document.contains(el)) continue;
    colLaeuft++;
    D.auflisten(pfad).then(({ eintraege }) => {
      const b = eintraege.filter(e => !e.ordner && e.vorschau && /^(image|video)\//.test(e.mime)).sort((a, c) => c.geaendert - a.geaendert).slice(0, 4)
        .map(e => ({ id: e.id, etag: e.etag, pfad: e.pfad }));
      COL.set(k, b); try { sessionStorage.setItem('wolke.' + k, JSON.stringify(b)); } catch {}
      if (document.contains(el)) collageMalen(el, b);
    }).catch(() => {}).finally(() => { colLaeuft--; colWeiter(); });
  }
}

// ---------- Zeitstrahl und Stapel ----------
function zeitHtml() {
  const gruppen = new Map();
  liste.map((e, i) => [e, i]).sort((a, b) => b[0].geaendert - a[0].geaendert).forEach(([e, i]) => {
    const m = isNaN(e.geaendert) ? 'Ohne Datum' : monatF.format(e.geaendert);
    if (!gruppen.has(m)) gruppen.set(m, []); gruppen.get(m).push([e, i]);
  });
  return `<div class="zeitstrahl">${[...gruppen].map(([m, l]) => `<section class="zs-monat"><div class="zs-kopf"><span class="zs-punkt"></span><h3>${esc(m)}</h3><span>${l.length} ${l.length === 1 ? 'Objekt' : 'Objekte'}</span></div>
    <div class="raster zs-raster" role="listbox">${l.map(([e, i]) => kachelHtml(e, i)).join('')}</div></section>`).join('')}</div>`;
}
const ART_EINZELN = { bild: 'Bild', video: 'Video', pdf: 'PDF-Dokument', dokument: 'Dokument', tabelle: 'Tabelle', praesentation: 'Präsentation', audio: 'Audio', text: 'Text', archiv: 'Archiv', sonst: 'Datei' };
const ART_NAMEN = { ordner: 'Ordner', bild: 'Bilder', video: 'Videos', pdf: 'PDFs', dokument: 'Dokumente', tabelle: 'Tabellen', praesentation: 'Präsentationen', audio: 'Musik & Audio', text: 'Text & Code', archiv: 'Archive', sonst: 'Sonstiges' };
function artHtml() {
  const gruppen = new Map(Object.keys(ART_NAMEN).map(k => [k, []]));
  liste.forEach((e, i) => { const a = art(e); (gruppen.get(a) || gruppen.get('sonst')).push([e, i]); });
  return `<div class="stapel">${[...gruppen].filter(([, l]) => l.length).map(([a, l]) => `<section class="st-gruppe"><div class="st-kopf"><h3>${ART_NAMEN[a]}</h3><span>${l.length} · ${groesse(l.reduce((s, [e]) => s + Math.max(0, e.groesse || 0), 0))}</span></div>
    <div class="st-reihe" role="listbox">${l.map(([e, i]) => kachelHtml(e, i)).join('')}</div></section>`).join('')}</div>`;
}

// ---------- Inspektor ----------
Z.inspektor = L('inspektor', true);
function inspektorUmschalten() { Z.inspektor = !Z.inspektor; S('inspektor', Z.inspektor); inspektorZeichnen(); kopfZeichnen(); }
function inspektorBinden() {
  $('#inspektor').addEventListener('click', ev => {
    const b = ev.target.closest('[data-ia]'); if (!b) return;
    const g = gewaehlte(); const e = g[0];
    const a = b.dataset.ia;
    if (a === 'zu') return inspektorUmschalten();
    if (a === 'oeffnen') return oeffnen(e);
    if (a === 'info') return infoDialog(e || { ...Z.selbst, pfad: Z.pfad, name: Z.pfad.split('/').pop() });
    if (a === 'versionen') return versionenDialog(e);
    if (a === 'ordner-teilen') return teilenDialog({ ...Z.selbst, pfad: Z.pfad, name: Z.pfad.split('/').pop() });
    auswahlAktion(a);
  });
}
let inspNr = 0;
function inspektorZeichnen() {
  const el = $('#inspektor'); if (!el) return;
  const an = Z.inspektor && !istHandy() && !['heute'].includes(Z.ansicht) && !(Z.ansicht === 'server' && !Z.pfad) && !(Z.ansicht === 'fotos' && !Z.gewaehlt.size);
  document.body.classList.toggle('inspektor-an', an);
  if (!an) { el.innerHTML = ''; return; }
  const g = gewaehlte(); const nr = ++inspNr;
  const kn = (a, t, i, kl = '') => `<button class="i-knopf ${kl}" data-ia="${a}">${ik(i)}<span>${t}</span></button>`;
  const zu = `<button class="ik klein i-zu" data-ia="zu" title="Inspektor ausblenden (I)">${ik('zu')}</button>`;
  if (g.length === 1) {
    const e = g[0]; const a = art(e);
    const gross = e.ordner ? `<div class="i-ordner" style="--f:${farbeFuer(e.pfad)}" ${!e.server && !e.papierkorb ? `data-collage="${esc(e.pfad)}" data-etag="${esc(e.etag || '')}"` : ''}>${symbol(e)}</div>`
      : e.vorschau && (e.id || e.server) && !e.papierkorb && ['bild', 'video', 'pdf', 'dokument', 'tabelle', 'praesentation', 'text'].includes(a)
        ? `<img src="${D.vorschauUrl(e, 640, a !== 'bild' && a !== 'video')}" alt="" data-s="${esc(symbol(e))}">`
        : pdfStatt(e) ? `<div class="i-symbol">${symbol(e)}${pdfImg(e)}</div>` : `<div class="i-symbol">${symbol(e)}</div>`;
    const zeilen = [
      ['Art', e.ordner ? 'Ordner' : (ART_EINZELN[a] || 'Datei') + (endung(e.name) ? ' · ' + endung(e.name).toUpperCase() : '')],
      ['Größe', e.ordner && e.server && e.groesse < 0 ? '…' : groesse(e.groesse)],
      [e.papierkorb ? 'Gelöscht' : 'Geändert', datumLang(e.papierkorb ? e.geloescht : e.geaendert)],
      ['Ort', e.server ? D.elternPfad(e.pfad) : (D.elternPfad(e.pfad) === '/' ? 'Dateien' : 'Dateien' + D.elternPfad(e.pfad))],
      e.server && e.besitzer && ['Besitzer', e.besitzer],
      e.geteilt && ['Geteilt', 'Ja, per Link oder mit Personen'],
    ].filter(Boolean);
    const knoepfe = e.papierkorb ? kn('herstellen', 'Wiederherstellen', 'wiederherstellen', 'haupt') + kn('endgueltig', 'Endgültig löschen', 'papierkorb', 'gefahr')
      : e.server ? kn('oeffnen', 'Öffnen', 'oeffnen', 'haupt') + (!e.ordner ? kn('laden', 'Laden', 'runter') + kn('nachnc', 'In Nextcloud', 'wolke') : '') + kn('pfad', 'Pfad kopieren', 'kopieren') + kn('info', 'Details', 'info')
      : kn('oeffnen', 'Öffnen', 'oeffnen', 'haupt') + kn('teilen', 'Teilen', 'teilen') + kn('laden', 'Laden', 'runter') + kn('fav', e.fav ? 'Favorit ✓' : 'Favorit', 'stern', e.fav ? 'an' : '')
        + kn('verschieben', 'Verschieben', 'verschieben') + (!e.ordner ? kn('versionen', 'Versionen', 'verlauf') : '') + kn('info', 'Details', 'info') + kn('loeschen', 'Löschen', 'papierkorb', 'gefahr');
    el.innerHTML = `<div class="i-innen" style="--f:${farbeFuer(e.pfad)}">${zu}<div class="i-vorschau">${gross}</div>
      <h3 class="i-name">${esc(e.name)}</h3><table class="i-tab">${zeilen.map(([k, v]) => `<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join('')}</table>
      <div class="i-knoepfe">${knoepfe}</div></div>`;
    $$('[data-collage]', el).forEach(collageHolen);
    bilderEinblenden(el); pdfSeitenBeobachten(el);
    return;
  }
  if (g.length > 1) {
    const summe = g.reduce((s, e) => s + Math.max(0, e.groesse || 0), 0);
    const bilder = g.filter(e => e.vorschau && (e.id || e.server) && /^(image|video)\//.test(e.mime || '')).slice(0, 3);
    el.innerHTML = `<div class="i-innen">${zu}<div class="i-stapel">${bilder.length ? bilder.map((e, k) => `<img src="${D.vorschauUrl(e, 256)}" style="--k:${k}" alt="">`).join('') : `<div class="i-symbol">${ik('mehrAuswahl')}</div>`}</div>
      <h3 class="i-name">${g.length} ausgewählt</h3><table class="i-tab"><tr><td>Zusammen</td><td>${groesse(summe)}</td></tr><tr><td>Ordner</td><td>${g.filter(e => e.ordner).length}</td></tr><tr><td>Dateien</td><td>${g.filter(e => !e.ordner).length}</td></tr></table>
      <div class="i-knoepfe">${Z.ansicht === 'papierkorb' ? kn('herstellen', 'Wiederherstellen', 'wiederherstellen', 'haupt') : istServer() ? kn('laden', 'Laden', 'runter', 'haupt') + kn('nachnc', 'In Nextcloud', 'wolke') : kn('laden', 'Als ZIP laden', 'runter', 'haupt') + kn('verschieben', 'Verschieben', 'verschieben') + kn('kopieren', 'Kopieren', 'kopieren') + kn('fav', 'Favorit', 'stern') + kn('loeschen', 'Löschen', 'papierkorb', 'gefahr')}</div></div>`;
    return;
  }
  // Nichts gewählt: Überblick über den Ordner
  const arten = new Map();
  for (const e of liste) { const a = art(e); const v = arten.get(a) || { n: 0, g: 0 }; v.n++; v.g += Math.max(0, e.groesse || 0); arten.set(a, v); }
  const summe = [...arten.values()].reduce((s, v) => s + v.g, 0) || 1;
  const FA = { ordner: 'var(--kontext)', bild: '#f2994a', video: '#b26cff', pdf: '#ef5b5b', dokument: '#4f8cff', tabelle: '#3fbf7f', praesentation: '#ff8a3d', audio: '#ef5b8c', text: '#8e8e93', archiv: '#a2845e', sonst: '#8e8e93' };
  const titel = Z.ansicht === 'dateien' ? (Z.pfad === '/' ? 'Dateien' : Z.pfad.split('/').pop()) : Z.ansicht === 'server' ? (Z.pfad.split('/').pop() || '/') : ANSICHTEN[Z.ansicht][0];
  el.innerHTML = `<div class="i-innen">${zu}<div class="i-ueberblick"><div class="i-ordner gross" style="--f:var(--kontext)">${ordnerSvg()}</div></div>
    <h3 class="i-name">${esc(titel)}</h3><div class="i-unter">${liste.length} Objekte${Z.selbst?.groesse ? ' · ' + groesse(Z.selbst.groesse) : ''}</div>
    ${liste.length ? `<div class="i-balken">${[...arten].sort((a, b) => b[1].g - a[1].g).map(([a, v]) => `<i style="flex:${Math.max(v.g / summe, .015)};background:${FA[a]}" title="${ART_NAMEN[a]}"></i>`).join('')}</div>
    <div class="i-arten">${[...arten].sort((a, b) => b[1].n - a[1].n).map(([a, v]) => `<div><i style="background:${FA[a]}"></i><span>${ART_NAMEN[a]}</span><b>${v.n}</b></div>`).join('')}</div>` : ''}
    <p class="i-tipp">Wähle etwas aus, um es hier groß zu sehen. Doppelklick öffnet, <kbd>Leertaste</kbd> zeigt die Vorschau.</p>
    ${Z.ansicht === 'dateien' && Z.pfad !== '/' ? `<div class="i-knoepfe">${kn('ordner-teilen', 'Ordner teilen', 'teilen')}${kn('info', 'Details', 'info')}</div>` : ''}</div>`;
  void nr;
}

// ---------- Server-Karte (Treemap) ----------
function quadratisch(items, x, y, w, h) {
  const out = []; let reihe = []; const rest = items.slice();
  const schlecht = (r, seite) => { const s = r.reduce((a, b) => a + b.v, 0); const mx = Math.max(...r.map(q => q.v)), mn = Math.min(...r.map(q => q.v)); return Math.max(seite * seite * mx / (s * s), (s * s) / (seite * seite * mn)); };
  const legen = () => {
    if (!reihe.length) return; const s = reihe.reduce((a, b) => a + b.v, 0);
    if (w >= h) { const rw = s / h; let yy = y; for (const r of reihe) { const rh = r.v / rw; out.push({ ...r, x, y: yy, w: rw, h: rh }); yy += rh; } x += rw; w -= rw; }
    else { const rh = s / w; let xx = x; for (const r of reihe) { const rw = r.v / rh; out.push({ ...r, x: xx, y, w: rw, h: rh }); xx += rw; } y += rh; h -= rh; }
    reihe = [];
  };
  while (rest.length) { const seite = Math.min(w, h); const it = rest[0]; if (!reihe.length || schlecht([...reihe, it], seite) <= schlecht(reihe, seite)) { reihe.push(it); rest.shift(); } else legen(); }
  legen(); return out;
}
function karteZeichnen() {
  const inh = $('#inhalt'); if (!inh || Z.ansicht !== 'server' || !Z.pfad) return;
  let k = $('.baumkarte', inh);
  const mit = liste.map((e, i) => ({ e, i })).filter(x => x.e.groesse > 0);
  if (mit.length < 2) { k?.remove(); return; }
  if (!k) { k = document.createElement('div'); k.className = 'baumkarte'; ($('.bereich-kopf', inh) || inh.firstChild)?.after(k); k.addEventListener('click', ev => { const r = ev.target.closest('[data-k]'); if (!r) return; const e = liste[+r.dataset.k]; if (!e) return; if (e.ordner) gehe(serverHash(e.pfad), r); else { waehle(+r.dataset.k); $(`#inhalt [data-i="${r.dataset.k}"]`)?.scrollIntoView({ block: 'nearest' }); } }); }
  const W = k.clientWidth || 800, H = k.clientHeight || 220;
  mit.sort((a, b) => b.e.groesse - a.e.groesse);
  const haupt = mit.slice(0, 24); const rest = mit.slice(24).reduce((s, x) => s + x.e.groesse, 0);
  const gesamt = haupt.reduce((s, x) => s + x.e.groesse, 0) + rest;
  const items = haupt.map(x => ({ ...x, v: x.e.groesse / gesamt * W * H }));
  if (rest > 0) items.push({ e: { name: `${mit.length - 24} weitere`, groesse: rest }, i: -1, v: rest / gesamt * W * H });
  const felder = quadratisch(items, 0, 0, W, H);
  k.innerHTML = felder.map((f, n) => {
    const c = f.i < 0 ? '#8e8e93' : f.e.ordner ? PALETTE[n % PALETTE.length] : '#8e8e93';
    const gross = f.w > 70 && f.h > 34;
    return `<div class="bk-feld ${f.e.ordner ? 'ordner' : ''}" ${f.i >= 0 ? `data-k="${f.i}"` : ''} style="left:${f.x / W * 100}%;top:${f.y / H * 100}%;width:${f.w / W * 100}%;height:${f.h / H * 100}%;--f:${c}" title="${esc(f.e.name)} · ${groesse(f.e.groesse)}">
      ${gross ? `<b>${esc(f.e.name)}</b><span>${groesse(f.e.groesse)} · ${Math.round(f.e.groesse / gesamt * 100)} %</span>` : ''}</div>`;
  }).join('');
}

// ---------- Befehlsleiste (⌘K) ----------
function befehlsleiste() {
  if ($('.befehl-schleier')) return;
  menueZu();
  const s = document.createElement('div'); s.className = 'befehl-schleier';
  s.innerHTML = `<div class="befehl" role="dialog" aria-label="Befehlsleiste"><label class="b-eingabe">${ik('suche')}<input placeholder="${istServer() ? 'Auf dem Server suchen oder springen …' : 'Datei, Ordner oder Befehl …'}" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></label><div class="b-liste"></div>
    <div class="b-fuss"><span><kbd>↑</kbd><kbd>↓</kbd> wählen</span><span><kbd>↵</kbd> öffnen</span><span><kbd>⇧↵</kbd> alle Treffer</span></div></div>`;
  $('#schichten').append(s);
  const inp = $('input', s), box = $('.b-liste', s);
  let punkte = [], fokus = 0, dateien = [], nr = 0, t = null;
  const zu = () => { s.classList.add('zu'); setTimeout(() => s.remove(), 140); };
  s.addEventListener('pointerdown', ev => { if (ev.target === s) zu(); });
  const orte = () => [
    ...['heute', 'dateien', 'zuletzt', 'favoriten', 'fotos', 'geteilt', 'papierkorb'].map(a => ({ t: ANSICHTEN[a][0], u: 'Ansicht', ik: ANSICHTEN[a][1], f: () => gehe('#/' + a) })),
    ...(Z.heute?.wurzel || ABLAGE.map(([n]) => ({ name: n, pfad: '/' + n, ordner: true }))).filter(e => e.ordner).map(e => ({ t: e.name.replace(/^_/, ''), u: 'Bereich', farbe: farbeFuer(e.pfad), f: () => gehe('#/dateien' + kodPfad(e.pfad)) })),
    ...(hatServer() ? [{ t: 'Wo liegt was', u: 'Server', ik: 'bildschirm', f: () => gehe('#/server') }] : []),
    ...SERVER_ORTE.map(([p, n, i]) => ({ t: n, u: 'Server · ' + p, ik: i, f: () => gehe(p === '/' ? serverHash('/') : serverHash(p)) })),
  ];
  const taten = () => [
    Z.ansicht === 'dateien' && { t: 'Dateien hochladen', u: 'Aktion', ik: 'hoch', k: 'U', f: () => $('#w-dateien').click() },
    Z.ansicht === 'dateien' && { t: 'Neuer Ordner', u: 'Aktion', ik: 'ordnerPlus', k: 'N', f: neuerOrdner },
    { t: 'Hell / Dunkel umschalten', u: 'Aktion', ik: 'mond', f: () => { const d = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches); S('thema', d ? 'light' : 'dark'); themaSetzen(d ? 'light' : 'dark'); } },
    { t: 'Einstellungen', u: 'Aktion', ik: 'einstellungen', f: einstellungen },
    { t: 'Tastenkürzel', u: 'Aktion', ik: 'info', k: '?', f: kuerzelHilfe },
  ].filter(Boolean);
  const passt = (q, x) => !q || (x.t + ' ' + x.u).toLowerCase().includes(q.toLowerCase());
  const zeichnen = () => {
    const q = inp.value.trim();
    const o = orte().filter(x => passt(q, x)).slice(0, q ? 6 : 9);
    const a = taten().filter(x => passt(q, x)).slice(0, q ? 3 : 5);
    const d = dateien.map(e => ({ t: e.name, u: (D.elternPfad(e.pfad) === '/' ? 'Dateien' : D.elternPfad(e.pfad).slice(1)) + (e.ordner ? '' : ' · ' + groesse(e.groesse)), sym: symbol(e), e,
      f: () => e.ordner ? gehe('#/dateien' + kodPfad(e.pfad)) : import('./betrachter.js').then(m => m.betrachter(dateien.filter(x => !x.ordner), Math.max(0, dateien.filter(x => !x.ordner).indexOf(e)), aktionenFuer)) }));
    const alle = q ? { t: `Überall nach „${q}“ suchen`, u: istServer() ? 'Server' : 'Suche', ik: 'suche', f: () => sucheStarten(q) } : null;
    const gruppen = [['Treffer', d], ['Springen', o], ['Aktionen', a]].filter(([, l]) => l.length);
    punkte = [...(alle ? [alle] : []), ...gruppen.flatMap(([, l]) => l)];
    fokus = Math.min(fokus, Math.max(0, punkte.length - 1));
    let i = 0;
    const zeile = x => `<button class="b-punkt ${i === fokus ? 'fokus' : ''}" data-n="${i++}"><span class="b-sym" ${x.farbe ? `style="--f:${x.farbe}"` : ''}>${x.sym || (x.farbe ? '<i class="b-farbe"></i>' : ik(x.ik || 'datei'))}</span><span class="b-t"><b>${esc(x.t)}</b><small>${esc(x.u)}</small></span>${x.k ? `<kbd>${x.k}</kbd>` : ''}</button>`;
    box.innerHTML = (alle ? zeile(alle) : '') + gruppen.map(([g, l]) => `<div class="b-gruppe">${g}</div>${l.map(zeile).join('')}`).join('')
      + (q && !d.length && nr ? `<div class="b-leer">${dateienLaeuft ? '<span class="laedt-ring klein"></span> Suche …' : 'Keine Dateien mit diesem Namen'}</div>` : '');
    $(`.b-punkt.fokus`, box)?.scrollIntoView({ block: 'nearest' });
  };
  let dateienLaeuft = false;
  const suche = async () => {
    const q = inp.value.trim(); const meine = ++nr;
    if (q.length < 2 || istServer()) { dateien = []; dateienLaeuft = false; return zeichnen(); }
    dateienLaeuft = true; zeichnen();
    try {
      const l = await D.suchen({ wo: `<d:like><d:prop><d:displayname/></d:prop><d:literal>%${esc(q.replace(/[%_]/g, m => '\\' + m))}%</d:literal></d:like>`, anzahl: 8 });
      if (meine !== nr) return;
      dateien = l.sort((a, b) => (b.name.toLowerCase().startsWith(q.toLowerCase()) - a.name.toLowerCase().startsWith(q.toLowerCase())) || b.geaendert - a.geaendert);
    } catch { if (meine === nr) dateien = []; }
    dateienLaeuft = false; if (meine === nr) zeichnen();
  };
  inp.oninput = () => { fokus = 0; zeichnen(); clearTimeout(t); t = setTimeout(suche, 220); };
  inp.onkeydown = ev => {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); return zu(); }
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); fokus = (fokus + (ev.key === 'ArrowDown' ? 1 : -1) + punkte.length) % Math.max(1, punkte.length); zeichnen(); }
    if (ev.key === 'Enter') { ev.preventDefault(); const q = inp.value.trim(); if (ev.shiftKey && q) { zu(); return sucheStarten(q); } const p = punkte[fokus]; if (p) { zu(); p.f(); } }
  };
  box.addEventListener('click', ev => { const b = ev.target.closest('[data-n]'); if (!b) return; const p = punkte[+b.dataset.n]; zu(); p?.f(); });
  box.addEventListener('pointermove', ev => { const b = ev.target.closest('[data-n]'); if (b && +b.dataset.n !== fokus) { fokus = +b.dataset.n; $$('.b-punkt', box).forEach(x => x.classList.toggle('fokus', x === b)); } });
  zeichnen(); setTimeout(() => inp.focus(), 20);
}

// ---------- Wischen zum Zurück (Handy) ----------
function wischZurueck() {
  const inh = $('#inhalt'); let x0 = null, y0 = 0, dx = 0, aktiv = false;
  inh.addEventListener('touchstart', ev => { const t = ev.touches[0]; if (t.clientX > 28 || ev.touches.length > 1) { x0 = null; return; } x0 = t.clientX; y0 = t.clientY; dx = 0; aktiv = false; }, { passive: true });
  inh.addEventListener('touchmove', ev => {
    if (x0 == null) return; const t = ev.touches[0]; dx = t.clientX - x0;
    if (!aktiv && Math.abs(t.clientY - y0) > 30) { x0 = null; inh.style.transform = ''; return; }
    if (dx > 10) { aktiv = true; inh.style.transition = 'none'; inh.style.transform = `translateX(${Math.min(dx, 160) * .6}px)`; inh.style.opacity = String(1 - Math.min(dx, 160) / 500); }
  }, { passive: true });
  const ende = () => {
    if (x0 == null) return; x0 = null;
    inh.style.transition = 'transform .22s cubic-bezier(.2,.9,.3,1), opacity .22s'; inh.style.transform = ''; inh.style.opacity = '';
    if (aktiv && dx > 90) { const z = $('#zurueck'); if (z && !z.classList.contains('versteckt')) z.click(); else if (Z.ansicht !== 'heute') history.back(); }
  };
  inh.addEventListener('touchend', ende); inh.addEventListener('touchcancel', ende);
}

// ---------- Auswahl ----------
function auswahlZeichnen() {
  $$('#inhalt [data-i]').forEach(el => {
    const e = liste[+el.dataset.i];
    const an = e && Z.gewaehlt.has(schluessel(e));
    el.classList.toggle('gewaehlt', an); el.setAttribute('aria-selected', an ? 'true' : 'false');
    el.classList.toggle('geschnitten', !!(Z.zwischen?.modus === 'ausschneiden' && e && Z.zwischen.eintraege.some(x => x.pfad === e.pfad)));
  });
  const n = Z.gewaehlt.size;
  inspektorZeichnen();
  const leiste = $('#auswahlleiste');
  if (!n && !Z.auswahlModus) { leiste.innerHTML = ''; document.body.classList.remove('auswahl-modus'); return; }
  const g = gewaehlte();
  const pk = Z.ansicht === 'papierkorb';
  const k = (id, t, i, kl = 'zweit') => `<button class="knopf ${kl}" data-a="${id}" ${!n ? 'disabled' : ''}>${ik(i)}<span>${t}</span></button>`;
  if (istServer()) {
    leiste.innerHTML = `<div class="leiste-auswahl"><span class="anzahl">${n} ausgewählt</span>${k('laden', 'Laden', 'runter')}${k('nachnc', 'In Nextcloud', 'wolke')}${k('pfad', 'Pfad kopieren', 'kopieren')}
      <span class="platz-flex" style="flex:1"></span><button class="ik klein platz-flex" data-a="aufheben" title="Auswahl aufheben (Esc)">${ik('zu')}</button></div>`;
    $$('[data-a]', leiste).forEach(b => b.onclick = () => auswahlAktion(b.dataset.a));
    document.body.classList.toggle('auswahl-modus', istHandy());
    return;
  }
  leiste.innerHTML = `<div class="leiste-auswahl"><span class="anzahl">${n} ausgewählt</span>${pk
    ? k('herstellen', 'Wiederherstellen', 'wiederherstellen') + k('endgueltig', 'Endgültig löschen', 'papierkorb', 'gefahr-leise')
    : k('laden', 'Laden', 'runter') + (n === 1 ? k('teilen', 'Teilen', 'teilen') : '') + k('verschieben', 'Verschieben', 'verschieben') + k('kopieren', 'Kopieren', 'kopieren') +
      k('fav', g.every(e => e.fav) && n ? 'Kein Favorit' : 'Favorit', 'stern') + k('loeschen', 'Löschen', 'papierkorb', 'gefahr-leise')}
    <span class="platz-flex" style="flex:1"></span><button class="ik klein platz-flex" data-a="aufheben" title="Auswahl aufheben (Esc)">${ik('zu')}</button></div>`;
  $$('[data-a]', leiste).forEach(b => b.onclick = () => auswahlAktion(b.dataset.a));
  document.body.classList.toggle('auswahl-modus', istHandy());
  if (istHandy()) $('#mtitel').textContent = Z.auswahlModus || n ? (n ? `${n} ausgewählt` : 'Objekte auswählen') : '';
}
const gewaehlte = () => liste.filter(e => Z.gewaehlt.has(schluessel(e)));
function auswahlAktion(a) {
  const g = gewaehlte();
  if (a === 'aufheben') { Z.gewaehlt.clear(); Z.auswahlModus = false; auswahlZeichnen(); kopfZeichnen(); return; }
  if (a === 'laden') return herunterladen(g);
  if (a === 'nachnc') return nachNextcloud(g);
  if (a === 'pfad') return kopieren(g.map(e => e.pfad).join('\n'), 'Pfad kopiert');
  if (a === 'teilen') return teilenDialog(g[0]);
  if (a === 'verschieben') return verschiebenDialog(g, false);
  if (a === 'kopieren') return verschiebenDialog(g, true);
  if (a === 'fav') return favorit(g, !g.every(e => e.fav));
  if (a === 'loeschen') return loeschenAktion(g);
  if (a === 'herstellen') return papierkorbHerstellen(g);
  if (a === 'endgueltig') return papierkorbEndgueltig(g);
}
function waehle(i, ev = {}) {
  const e = liste[i]; if (!e) return;
  const k = schluessel(e);
  if (ev.shiftKey && Z.anker != null) {
    const [a, b] = [Math.min(Z.anker, i), Math.max(Z.anker, i)];
    if (!(ev.metaKey || ev.ctrlKey)) Z.gewaehlt.clear();
    for (let j = a; j <= b; j++) Z.gewaehlt.add(schluessel(liste[j]));
  } else if (ev.metaKey || ev.ctrlKey || ev.umschalten) {
    Z.gewaehlt.has(k) ? Z.gewaehlt.delete(k) : Z.gewaehlt.add(k); Z.anker = i;
  } else { Z.gewaehlt.clear(); Z.gewaehlt.add(k); Z.anker = i; }
  Z.fokus = i;
  auswahlZeichnen();
  if (istHandy()) kopfZeichnen();
}
function klickInhalt(ev) {
  const hashK = ev.target.closest('[data-hash]');
  if (hashK) return gehe(hashK.dataset.hash);
  const ortK = ev.target.closest('[data-ort]');
  if (ortK && !ortK.closest('[data-i]')) return gehe('#/dateien' + kodPfad(ortK.dataset.ort), ortK);
  const tatK = ev.target.closest('[data-tat]');
  if (tatK) return heuteTat(tatK.dataset.tat, tatK);
  const gehK = ev.target.closest('[data-gehe]');
  if (gehK) return gehe(serverHash(gehK.dataset.gehe));
  const leerKnopf = ev.target.closest('[data-leer]');
  if (leerKnopf) { leerKnopf.dataset.leer === 'hoch' ? $('#w-dateien').click() : laden(); return; }
  const sortK = ev.target.closest('[data-sort]');
  if (sortK) { const f = sortK.dataset.sort; Z.sort = { feld: f, ab: Z.sort.feld === f ? !Z.sort.ab : f !== 'name' }; S('sort', Z.sort); inhaltZeichnen(true); return; }
  const el = ev.target.closest('[data-i]');
  if (!el) { if (!ev.target.closest('.bereich-kopf, .schnell, .immich-karte, .mobil-suche, .baumkarte') && !Z.auswahlModus) { Z.gewaehlt.clear(); auswahlZeichnen(); } return; }
  const i = +el.dataset.i; const e = liste[i];
  if (e?.ordner) uebergangVorbereiten(el);
  if (ev.target.closest('[data-mehr]')) {
    if (!Z.gewaehlt.has(schluessel(e))) waehle(i);
    const r = ev.target.closest('[data-mehr]').getBoundingClientRect();
    return kontextMenue(r.right - 220, r.bottom + 4);
  }
  if (Z.ansicht === 'heute' && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) return oeffnen(e);
  if (istTouch || Z.auswahlModus) {
    if (Z.auswahlModus || Z.gewaehlt.size) { waehle(i, { umschalten: true }); if (!Z.gewaehlt.size && !Z.auswahlModus) auswahlZeichnen(); return; }
    return oeffnen(e);
  }
  waehle(i, ev);
}
function doppelklick(ev) {
  if (istTouch) return;
  const el = ev.target.closest('[data-i]'); if (!el || ev.target.closest('[data-mehr]')) return;
  uebergangVorbereiten(el); oeffnen(liste[+el.dataset.i]);
}
function rechtsklick(ev) {
  if (ev.target.closest('input, textarea')) return;
  ev.preventDefault();
  const el = ev.target.closest('[data-i]');
  if (el) { const i = +el.dataset.i; if (!Z.gewaehlt.has(schluessel(liste[i]))) waehle(i); kontextMenue(ev.clientX, ev.clientY); }
  else hintergrundMenue(ev.clientX, ev.clientY);
}
function langDruecken(inh) {
  let t = null, x0 = 0, y0 = 0, ausgeloest = false;
  inh.addEventListener('touchstart', ev => {
    const el = ev.target.closest('[data-i]'); if (!el || ev.touches.length > 1) return;
    x0 = ev.touches[0].clientX; y0 = ev.touches[0].clientY; ausgeloest = false;
    t = setTimeout(() => {
      ausgeloest = true; navigator.vibrate?.(10);
      const i = +el.dataset.i;
      if (Z.auswahlModus) { waehle(i, { umschalten: true }); return; }
      if (!Z.gewaehlt.has(schluessel(liste[i]))) { Z.gewaehlt.clear(); Z.gewaehlt.add(schluessel(liste[i])); auswahlZeichnen(); }
      kontextMenue(x0, y0);
    }, 430);
  }, { passive: true });
  const ab = () => { clearTimeout(t); t = null; };
  inh.addEventListener('touchmove', ev => { if (Math.hypot(ev.touches[0].clientX - x0, ev.touches[0].clientY - y0) > 8) ab(); }, { passive: true });
  inh.addEventListener('touchend', ev => { ab(); if (ausgeloest) { ev.preventDefault(); ausgeloest = false; } });
  inh.addEventListener('touchcancel', ab);
}

// ---------- Öffnen ----------
async function oeffnen(e) {
  if (!e) return;
  if (e.papierkorb) return papierkorbMenue(e);
  if (e.server && e.ordner) { if (!e.lesbar) return meldung('Kein Zugriff auf diesen Ordner', { fehler: true }); return gehe(serverHash(e.pfad)); }
  if (e.server && (!e.lesbar || e.spezial)) return meldung(e.spezial ? 'Das ist eine Spezialdatei (Gerät, Socket o. Ä.)' : 'Keine Leserechte auf diese Datei', { fehler: true });
  if (e.ordner) { if (e._mitMir || e._teile) return gehe('#/dateien' + kodPfad(e.pfad)); return gehe('#/dateien' + kodPfad(e.pfad)); }
  const dateien = liste.filter(x => !x.ordner && !x.papierkorb && (!x.server || (x.lesbar && !x.spezial)));
  const { betrachter } = await import('./betrachter.js');
  betrachter(dateien, Math.max(0, dateien.indexOf(e)), aktionenFuer);
}
// Aktionen, die der Betrachter anbietet
const aktionenFuer = {
  teilen: e => teilenDialog(e), laden: e => herunterladen([e]), info: e => infoDialog(e), versionen: e => versionenDialog(e),
  paperless: e => anPaperless(e), loeschen: async e => { await loeschenAktion([e]); return true; },
  favorit: async e => { await favorit([e], !e.fav); return e.fav; }, gespeichert: () => laden({ still: true }),
  nachNextcloud: e => nachNextcloud([e]), pfadKopieren: e => kopieren(e.pfad, 'Pfad kopiert'),
  paperlessDa: () => !!Z.ich.paperless, menue: (...a) => menue(...a), meldung, frage, fehlerMeldung, groesse, datum, datumLang,
};

// ---------- Menüs ----------
function kontextMenue(x, y) {
  const g = gewaehlte(); if (!g.length) return;
  if (Z.ansicht === 'papierkorb') return papierkorbMenue(null, x, y);
  const e = g[0]; const eins = g.length === 1;
  if (e.server) {
    const dateienG = g.filter(z => !z.ordner && z.lesbar && !z.spezial);
    return menue([
      eins ? { kopf: e.pfad } : { kopf: `${g.length} Objekte` },
      eins && e.lesbar && { t: e.ordner ? 'Öffnen' : 'Ansehen', ik: e.ordner ? 'ordner' : 'auge', f: () => oeffnen(e), kuerzel: '↵' },
      eins && Z.ansicht === 'serversuche' && { t: 'Im Ordner zeigen', ik: 'ordner', f: () => gehe(serverHash(D.elternPfad(e.pfad))) },
      dateienG.length && { t: dateienG.length > 1 ? `${dateienG.length} Dateien herunterladen` : 'Herunterladen', ik: 'runter', f: () => herunterladen(dateienG) },
      dateienG.length && { t: 'In Nextcloud kopieren …', ik: 'wolke', f: () => nachNextcloud(dateienG) },
      '-',
      { t: eins ? 'Pfad kopieren' : 'Pfade kopieren', ik: 'kopieren', f: () => kopieren(g.map(z => z.pfad).join('\n'), eins ? 'Pfad kopiert' : 'Pfade kopiert') },
      eins && { t: 'Informationen', ik: 'info', f: () => infoDialog(e), kuerzel: 'I' },
    ], x, y);
  }
  const pp = eins && !e.ordner && /pdf|bild/.test(art(e)) && Z.ich.paperless;
  const ablageZiele = ABLAGE.filter(([n]) => !e.pfad.startsWith('/' + n + '/') || g.length > 1);
  menue([
    eins ? { kopf: e.name } : { kopf: `${g.length} Objekte` },
    eins && { t: e.ordner ? 'Öffnen' : 'Ansehen', ik: e.ordner ? 'ordner' : 'auge', f: () => oeffnen(e), kuerzel: '↵' },
    eins && Z.ansicht !== 'dateien' && { t: 'Im Ordner zeigen', ik: 'ordner', f: () => imOrdnerZeigen(e) },
    { t: g.length > 1 || e.ordner ? 'Als ZIP herunterladen' : 'Herunterladen', ik: 'runter', f: () => herunterladen(g) },
    eins && { t: 'Teilen …', ik: 'teilen', f: () => teilenDialog(e), kuerzel: 'S' },
    '-',
    { t: g.every(x => x.fav) ? 'Aus Favoriten entfernen' : 'Zu Favoriten', ik: 'stern', f: () => favorit(g, !g.every(x => x.fav)) },
    eins && !e._mitMir && { t: 'Umbenennen …', ik: 'stift', f: () => umbenennen(e), kuerzel: 'F2' },
    { t: 'Verschieben …', ik: 'verschieben', f: () => verschiebenDialog(g, false) },
    { t: 'Ablegen in …', ik: 'ordnerHoch', f: () => menue([{ kopf: 'Schnell ablegen in' }, ...ablageZiele.map(([n]) => ({ t: n.replace(/^_/, ''), ik: 'ordner', f: () => verschiebenNach(g, '/' + n, false) }))], x, y) },
    { t: 'Kopieren nach …', ik: 'kopieren', f: () => verschiebenDialog(g, true) },
    { t: 'Ausschneiden', ik: 'ausschneiden', f: () => zwischenablage('ausschneiden'), kuerzel: `${MOD}X` },
    '-',
    eins && !e.ordner && { t: 'Versionen …', ik: 'verlauf', f: () => versionenDialog(e) },
    pp && { t: 'An Paperless senden', ik: 'paperless', f: () => anPaperless(e) },
    eins && { t: 'Informationen', ik: 'info', f: () => infoDialog(e), kuerzel: 'I' },
    '-',
    { t: 'In den Papierkorb', ik: 'papierkorb', gefahr: true, f: () => loeschenAktion(g), kuerzel: istMac ? '⌘⌫' : 'Entf' },
  ], x, y);
}
function hintergrundMenue(x, y) {
  if (Z.ansicht !== 'dateien') return;
  menue([
    { t: 'Neuer Ordner', ik: 'ordnerPlus', f: neuerOrdner, kuerzel: 'N' },
    { t: 'Neue Textdatei', ik: 'dateiPlus', f: neueTextdatei },
    '-',
    { t: 'Dateien hochladen', ik: 'hoch', f: () => $('#w-dateien').click(), kuerzel: 'U' },
    { t: 'Ordner hochladen', ik: 'ordnerHoch', f: () => $('#w-ordner').click() },
    Z.zwischen && { t: `Einfügen (${Z.zwischen.eintraege.length})`, ik: 'einfuegen', f: einfuegen, kuerzel: `${MOD}V` },
    '-',
    { t: layout() === 'liste' ? 'Als Raster anzeigen' : 'Als Liste anzeigen', ik: layout() === 'liste' ? 'raster' : 'liste', f: () => layoutSetzen(layout() === 'liste' ? 'raster' : 'liste') },
    { t: 'Alles auswählen', ik: 'mehrAuswahl', f: allesWaehlen, kuerzel: `${MOD}A` },
  ], x, y);
}
function neuMenue(ev, fab = false) {
  const r = ev.currentTarget.getBoundingClientRect();
  if (fab && Z.ansicht !== 'dateien') { gehe('#/dateien'); }
  menue([
    { t: 'Dateien hochladen', ik: 'hoch', f: () => $('#w-dateien').click() },
    istTouch && { t: 'Foto oder Video aufnehmen', ik: 'foto', f: () => $('#w-kamera').click() },
    { t: 'Ordner hochladen', ik: 'ordnerHoch', f: () => $('#w-ordner').click() },
    '-',
    { t: 'Neuer Ordner', ik: 'ordnerPlus', f: neuerOrdner },
    { t: 'Neue Textdatei', ik: 'dateiPlus', f: neueTextdatei },
  ], fab ? r.right - 240 : r.right - 230, fab ? r.top - 230 : r.bottom + 6);
}
function handyMehr(el) {
  const r = el.getBoundingClientRect();
  const d = Z.ansicht === 'dateien';
  menue([
    { t: 'Auswählen', ik: 'mehrAuswahl', f: () => { Z.auswahlModus = true; kopfZeichnen(); auswahlZeichnen(); } },
    ...(!['fotos', 'papierkorb', 'heute'].includes(Z.ansicht) && !(Z.ansicht === 'server' && !Z.pfad) ? [{ kopf: 'Ansicht' }, ...ANSICHT_WAHL.filter(([l]) => l !== 'zeit' || !istServer()).map(([l, t, i]) => ({ t, ik: i, haken: layout() === l, f: () => layoutSetzen(l) })), '-'] : []),
    !['fotos', 'papierkorb', 'zuletzt', 'suche', 'serversuche'].includes(Z.ansicht) && !(Z.ansicht === 'server' && !Z.pfad) && { t: 'Sortieren …', ik: 'sortieren', f: () => sortMenue(el) },
    d && '-', d && { t: 'Neuer Ordner', ik: 'ordnerPlus', f: neuerOrdner },
    d && Z.pfad !== '/' && { t: 'Ordner teilen …', ik: 'teilen', f: () => teilenDialog({ ...Z.selbst, pfad: Z.pfad, name: Z.pfad.split('/').pop() }) },
    d && Z.zwischen && { t: `Hier einfügen (${Z.zwischen.eintraege.length})`, ik: 'einfuegen', f: einfuegen },
    Z.ansicht === 'papierkorb' && Z.eintraege.length && { t: 'Papierkorb leeren', ik: 'papierkorb', gefahr: true, f: papierkorbLeeren },
  ], r.right - 230, r.bottom + 6);
}
function mehrBlatt() {
  menue([
    { kopf: 'Mehr' },
    { t: 'Zuletzt', ik: 'uhr', f: () => gehe('#/zuletzt') },
    { t: 'Favoriten', ik: 'stern', f: () => gehe('#/favoriten') },
    { t: 'Geteilt', ik: 'teilen', f: () => gehe('#/geteilt') },
    { t: 'Papierkorb', ik: 'papierkorb', f: () => gehe('#/papierkorb') },
    '-',
    ...ABLAGE.map(([n]) => ({ t: n.replace(/^_/, ''), ik: 'ordner', f: () => gehe('#/dateien' + kodPfad('/' + n)) })),
    '-',
    { t: 'Einstellungen', ik: 'einstellungen', f: einstellungen },
  ], 0, 0, { blatt: true });
}
function imOrdnerZeigen(e) {
  const ziel = D.elternPfad(e.pfad);
  gehe('#/dateien' + kodPfad(ziel));
  const warte = setInterval(() => {
    if (Z.laedt || Z.pfad !== ziel) return;
    clearInterval(warte);
    const i = liste.findIndex(x => x.pfad === e.pfad);
    if (i >= 0) { waehle(i); $(`[data-i="${i}"]`)?.scrollIntoView({ block: 'center' }); }
  }, 60);
  setTimeout(() => clearInterval(warte), 6000);
}

// ---------- Aktionen ----------
function herunterladen(g) {
  if (!g.length) return;
  if (g[0].server) {
    const d = g.filter(e => !e.ordner && e.lesbar);
    if (!d.length) return meldung('Ordner vom Server lassen sich nicht herunterladen – nur einzelne Dateien', { fehler: true });
    d.forEach((e, i) => setTimeout(() => { const a = document.createElement('a'); a.href = D.ladeUrl(e); a.download = ''; document.body.append(a); a.click(); a.remove(); }, i * 400));
    return;
  }
  let url;
  if (g.length === 1 && !g[0].ordner) url = D.ladeUrl(g[0]);
  else if (g.length === 1) url = `/api/zip?ordner=${encodeURIComponent(g[0].pfad)}&name=${encodeURIComponent(g[0].name)}`;
  else {
    const eltern = new Set(g.map(e => D.elternPfad(e.pfad)));
    if (eltern.size > 1) { g.forEach((e, i) => setTimeout(() => herunterladen([e]), i * 400)); return; }
    const o = [...eltern][0];
    url = `/api/zip?ordner=${encodeURIComponent(o)}&dateien=${encodeURIComponent(JSON.stringify(g.map(e => e.name)))}&name=${encodeURIComponent((o === '/' ? 'Wolke' : o.split('/').pop()) + ' – Auswahl')}`;
  }
  const a = document.createElement('a'); a.href = url; a.download = ''; document.body.append(a); a.click(); a.remove();
  if (g.length > 1 || g[0].ordner) meldung('ZIP wird vorbereitet – der Download startet gleich.');
}
async function favorit(g, an) {
  try {
    await Promise.all(g.map(e => D.favoritSetzen(e.pfad, an)));
    g.forEach(e => e.fav = an);
    meldung(an ? (g.length === 1 ? 'Zu Favoriten hinzugefügt' : `${g.length} Favoriten hinzugefügt`) : 'Aus Favoriten entfernt');
    if (Z.ansicht === 'favoriten' && !an) laden({ still: true }); else inhaltZeichnen(true);
  } catch (e) { fehlerMeldung(e); }
}
async function umbenennen(e) {
  const neu = await eingabe(e.ordner ? 'Ordner umbenennen' : 'Datei umbenennen', { wert: e.name, knopf: 'Umbenennen', auswahlBisPunkt: !e.ordner, pruefe: namePruefen });
  if (!neu || neu === e.name) return;
  if (!e.ordner && endung(neu) !== endung(e.name) && endung(e.name)) {
    if (!await frage('Endung ändern?', `Soll die Endung wirklich von „.${endung(e.name)}“ zu „${endung(neu) ? '.' + endung(neu) : 'keiner Endung'}“ geändert werden?`, { ja: 'Ändern' })) return;
  }
  try {
    await D.verschieben(e.pfad, D.verbinde(D.elternPfad(e.pfad), neu));
    meldung(`Umbenannt in „${neu}“`);
    await laden({ still: true });
    const i = liste.findIndex(x => x.name === neu); if (i >= 0) waehle(i);
  } catch (x) { fehlerMeldung(x); }
}
async function neuerOrdner() {
  if (Z.ansicht !== 'dateien') return;
  const n = await eingabe('Neuer Ordner', { platzhalter: 'Name des Ordners', knopf: 'Anlegen', pruefe: v => namePruefen(v) || (Z.eintraege.some(e => e.name.toLowerCase() === v.toLowerCase()) ? 'Diesen Namen gibt es hier schon' : '') });
  if (!n) return;
  try { await D.ordnerAnlegen(D.verbinde(Z.pfad, n)); await laden({ still: true }); const i = liste.findIndex(x => x.name === n); if (i >= 0) { waehle(i); $(`[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest' }); } }
  catch (e) { fehlerMeldung(e); }
}
async function neueTextdatei() {
  if (Z.ansicht !== 'dateien') return;
  const n = await eingabe('Neue Textdatei', { wert: 'Notiz.md', knopf: 'Anlegen', auswahlBisPunkt: true, pruefe: v => namePruefen(v) || (Z.eintraege.some(e => e.name.toLowerCase() === v.toLowerCase()) ? 'Diesen Namen gibt es hier schon' : '') });
  if (!n) return;
  try {
    await D.textSpeichern(D.verbinde(Z.pfad, n), n.endsWith('.md') ? `# ${n.replace(/\.md$/, '')}\n\n` : '');
    await laden({ still: true });
    const e = liste.find(x => x.name === n);
    if (e) { const { betrachter } = await import('./betrachter.js'); betrachter([e], 0, aktionenFuer, { bearbeiten: true }); }
  } catch (e) { fehlerMeldung(e); }
}
async function loeschenAktion(g) {
  if (!g.length) return;
  const ohne = g.filter(e => !e._mitMir);
  try {
    for (const e of ohne) await D.loeschen(e.pfad);
    Z.gewaehlt.clear();
    const namen = ohne.map(e => ({ name: e.name, ort: e.pfad }));
    meldung(ohne.length === 1 ? `„${ohne[0].name}“ in den Papierkorb gelegt` : `${ohne.length} Objekte in den Papierkorb gelegt`,
      { aktion: 'Rückgängig', beiAktion: () => rueckgaengigLoeschen(namen), dauer: 7000 });
    await laden({ still: true }); speicherLaden();
  } catch (e) { fehlerMeldung(e); laden({ still: true }); }
}
async function rueckgaengigLoeschen(namen) {
  try {
    const pk = await D.papierkorb();
    let n = 0;
    for (const x of namen) {
      const t = pk.find(p => p.name === x.name && (p.ort === x.ort || p.ort === x.ort.replace(/^\//, '/')));
      if (t) { await D.ausPapierkorbHolen(t); n++; }
    }
    meldung(n ? 'Wiederhergestellt' : 'Im Papierkorb nicht mehr gefunden', { fehler: !n });
    laden({ still: true });
  } catch (e) { fehlerMeldung(e); }
}
function zwischenablage(modus) {
  const g = gewaehlte().filter(e => !e.papierkorb); if (!g.length) return;
  Z.zwischen = { modus, eintraege: g };
  meldung(`${g.length === 1 ? `„${g[0].name}“` : g.length + ' Objekte'} ${modus === 'ausschneiden' ? 'ausgeschnitten' : 'kopiert'} – im Zielordner ${MOD}V drücken`);
  auswahlZeichnen();
}
async function einfuegen() {
  if (!Z.zwischen || Z.ansicht !== 'dateien') return;
  const { modus, eintraege } = Z.zwischen;
  await verschiebenNach(eintraege, Z.pfad, modus === 'kopieren');
  if (modus === 'ausschneiden') Z.zwischen = null;
}
async function verschiebenNach(g, ziel, kopie) {
  const ok = []; let fehler = null;
  for (const e of g) {
    if (!kopie && D.elternPfad(e.pfad) === ziel) continue;
    if (e.ordner && (ziel === e.pfad || ziel.startsWith(e.pfad + '/'))) { fehler = new Error(`„${e.name}“ kann nicht in sich selbst ${kopie ? 'kopiert' : 'verschoben'} werden`); continue; }
    let name = e.name;
    if (kopie && D.elternPfad(e.pfad) === ziel) name = kopieName(e.name, Z.eintraege.map(x => x.name));
    try { await D.verschieben(e.pfad, D.verbinde(ziel, name), kopie); ok.push(e); }
    catch (x) {
      if (x.status === 412) {
        const w = await frage('Name schon vorhanden', `Im Ziel gibt es bereits „${e.name}“. Ersetzen? Die vorhandene Datei landet als Version bzw. im Papierkorb.`, { ja: 'Ersetzen', gefahr: true });
        if (w) { try { await D.verschieben(e.pfad, D.verbinde(ziel, name), kopie, true); ok.push(e); } catch (y) { fehler = y; } }
      } else fehler = x;
    }
  }
  if (fehler) fehlerMeldung(fehler);
  if (ok.length) {
    const zn = ziel === '/' ? 'Dateien' : ziel.split('/').pop();
    meldung(`${ok.length === 1 ? `„${ok[0].name}“` : ok.length + ' Objekte'} ${kopie ? 'kopiert' : 'verschoben'} nach „${zn}“`,
      { aktion: 'Öffnen', beiAktion: () => gehe('#/dateien' + kodPfad(ziel)) });
  }
  Z.gewaehlt.clear();
  laden({ still: true });
}
function kopieName(name, vorhanden) {
  const p = name.lastIndexOf('.');
  const [b, x] = p > 0 ? [name.slice(0, p), name.slice(p)] : [name, ''];
  for (let i = 1; ; i++) { const n = `${b} (Kopie${i > 1 ? ' ' + i : ''})${x}`; if (!vorhanden.includes(n)) return n; }
}
function freierName(name, vorhanden) {
  const set = new Set(vorhanden.map(v => v.toLowerCase()));
  if (!set.has(name.toLowerCase())) return name;
  const p = name.lastIndexOf('.');
  const [b, x] = p > 0 ? [name.slice(0, p), name.slice(p)] : [name, ''];
  for (let i = 2; ; i++) { const n = `${b} (${i})${x}`; if (!set.has(n.toLowerCase())) return n; }
}

// Ordnerwahl für Verschieben/Kopieren
function verschiebenDialog(g, kopie, eigen) {
  if (!g.length) return;
  let pfad = eigen?.start || (Z.ansicht === 'dateien' ? Z.pfad : D.elternPfad(g[0].pfad));
  const box = document.createElement('div');
  box.innerHTML = `<div class="ordnerwahl"><div class="ow-kopf"><button class="ik klein" data-hoch title="Übergeordneter Ordner">${ik('links')}</button><div class="pfad"></div>
    <button class="ik klein" data-neu title="Neuer Ordner">${ik('ordnerPlus')}</button></div><div class="ow-liste"></div></div>`;
  const zeigen = async () => {
    $('.pfad', box).textContent = pfad === '/' ? 'Dateien' : pfad.split('/').pop();
    $('[data-hoch]', box).disabled = pfad === '/'; $('[data-hoch]', box).style.opacity = pfad === '/' ? .3 : 1;
    const l = $('.ow-liste', box); l.innerHTML = '<div class="mitte" style="padding:40px"><div class="laedt-ring"></div></div>';
    try {
      const { eintraege } = await D.auflisten(pfad);
      const o = eintraege.filter(e => e.ordner && !e.name.startsWith('.')).sort((a, b) => kollator.compare(a.name, b.name));
      l.innerHTML = o.length ? o.map(e => `<button data-p="${esc(e.pfad)}" class="${g.some(x => x.pfad === e.pfad) ? 'aus' : ''}"><span class="symbol">${symbol(e)}</span><span>${esc(e.name)}</span>${ik('rechts')}</button>`).join('')
        : '<div class="ow-leer">Keine Unterordner</div>';
      $$('button', l).forEach(b => b.onclick = () => { pfad = b.dataset.p; zeigen(); });
    } catch (e) { l.innerHTML = `<div class="ow-leer">${esc(e.message)}</div>`; }
    hauptK.lastChild.textContent = eigen?.knopf || `${kopie ? 'Hierher kopieren' : 'Hierher verschieben'}`;
  };
  const { el } = dialog({
    titel: eigen?.titel || (kopie ? 'Kopieren nach …' : 'Verschieben nach …'), unter: g.length === 1 ? g[0].name : `${g.length} Objekte`, inhalt: box,
    knoepfe: [{ t: 'Abbrechen' }, { t: eigen?.knopf || (kopie ? 'Hierher kopieren' : 'Hierher verschieben'), art: 'haupt', f: () => { eigen ? eigen.f(pfad) : verschiebenNach(g, pfad, kopie); } }],
  });
  const hauptK = $('.d-fuss .knopf.haupt', el);
  $('[data-hoch]', box).onclick = () => { pfad = D.elternPfad(pfad); zeigen(); };
  $('[data-neu]', box).onclick = async () => {
    const n = await eingabe('Neuer Ordner', { knopf: 'Anlegen', pruefe: namePruefen });
    if (n) { try { await D.ordnerAnlegen(D.verbinde(pfad, n)); pfad = D.verbinde(pfad, n); zeigen(); } catch (e) { fehlerMeldung(e); } }
  };
  zeigen();
}

// ---------- Vom Server in die Cloud ----------
function nachNextcloud(g) {
  g = g.filter(e => !e.ordner && e.lesbar);
  if (!g.length) return;
  verschiebenDialog(g, true, { titel: 'In Nextcloud kopieren nach …', knopf: 'Hierher kopieren', start: L('nachNcZiel', '/_Zu prüfen'), f: async ziel => {
    S('nachNcZiel', ziel);
    const gesamt = g.reduce((s, e) => s + Math.max(0, e.groesse), 0);
    meldung(`Kopiere ${g.length === 1 ? `„${g[0].name}“` : g.length + ' Dateien'} (${groesse(gesamt)}) in die Cloud …`, { dauer: 3000 });
    let ok = 0;
    for (const e of g) {
      try { await D.apiJson('/api/server/nachNextcloud', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pfad: e.pfad, ziel }) }); ok++; }
      catch (x) { meldung(`${e.name}: ${x.message}`, { fehler: true, dauer: 6000 }); }
    }
    if (ok) meldung(`${ok} ${ok === 1 ? 'Datei' : 'Dateien'} in „${ziel === '/' ? 'Dateien' : ziel.split('/').pop()}“ kopiert`, { aktion: 'Öffnen', beiAktion: () => gehe('#/dateien' + kodPfad(ziel)), dauer: 7000 });
    speicherLaden();
  } });
}

// ---------- Info ----------
async function infoDialog(e) {
  if (e.server) {
    const zeilen = [['Pfad', e.pfad], ['Art', e.ordner ? (e.mount ? 'Ordner (eigene Platte)' : 'Ordner') : e.mime], ['Größe', e.groesse >= 0 ? groesse(e.groesse) + (e._teil ? ' (mindestens)' : '') : (e._grund || '–')],
      ['Geändert', datumLang(e.geaendert)], ['Besitzer', e.besitzer || 'Wolke-Dienst'], ['Rechte', e.rechte ? e.rechte.padStart(3, '0') : '–'], ['Lesbar', e.lesbar ? 'Ja' : 'Nein'], e.link && ['Verweis auf', e.link]].filter(Boolean);
    return dialog({ titel: e.name, unter: 'Server · nur lesen', inhalt: `<div class="info-kopf"><div class="symbol">${symbol(e)}</div><div><b>${esc(e.name)}</b><div style="color:var(--text-2);font-size:13px">${esc(D.elternPfad(e.pfad))}</div></div></div>
      <table class="info-tab">${zeilen.map(([k, v]) => `<tr><td>${k}</td><td style="word-break:break-all">${esc(v)}</td></tr>`).join('')}</table>`,
      knoepfe: [{ t: 'Pfad kopieren', links: true, f: () => { kopieren(e.pfad, 'Pfad kopiert'); } }, !e.ordner && e.lesbar && { t: 'In Nextcloud kopieren', ik: 'wolke', f: () => { nachNextcloud([e]); } }, { t: 'Fertig', art: 'haupt' }].filter(Boolean) });
  }
  let x = e;
  try { if (!e.papierkorb && !e._teile) x = { ...e, ...(await D.eigenschaften(e.pfad)) }; } catch {}
  const bild = x.vorschau && x.id ? `<img src="${D.vorschauUrl(x, 256)}" alt="">` : `<div class="symbol">${symbol(x)}</div>`;
  const zeilen = [
    ['Art', x.ordner ? 'Ordner' : (x.mime || '–')], ['Größe', groesse(x.groesse) + (x.groesse >= 1024 ? ` (${x.groesse.toLocaleString('de-DE')} Byte)` : '')],
    ['Geändert', datumLang(x.geaendert)], ['Ort', D.elternPfad(x.pfad) === '/' ? 'Dateien' : 'Dateien' + D.elternPfad(x.pfad)],
    ['Favorit', x.fav ? 'Ja ★' : 'Nein'], ['Geteilt', x.geteilt ? 'Ja' : 'Nein'], x.extern && ['Speicher', 'Externer Speicher'],
  ].filter(Boolean);
  dialog({
    titel: x.name, inhalt: `<div class="info-kopf">${bild}<div><b>${esc(x.name)}</b><div style="color:var(--text-2);font-size:13px">${esc(x.ordner ? 'Ordner' : groesse(x.groesse))}</div></div></div>
      <table class="info-tab">${zeilen.map(([k, v]) => `<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join('')}</table>`,
    knoepfe: [
      !x.ordner && { t: 'Versionen', ik: 'verlauf', links: true, f: () => { versionenDialog(x); } },
      { t: 'Teilen', ik: 'teilen', f: () => { teilenDialog(x); } },
      { t: 'Fertig', art: 'haupt' },
    ].filter(Boolean),
  });
}

// ---------- Teilen ----------
async function teilenDialog(e) {
  if (!e) return;
  const box = document.createElement('div');
  box.innerHTML = '<div class="mitte" style="padding:30px"><div class="laedt-ring"></div></div>';
  const { el } = dialog({ titel: `„${e.name}“ teilen`, unter: e.ordner ? 'Ordner' : groesse(e.groesse), inhalt: box, breit: true,
    knoepfe: [{ t: 'Neuen Link erstellen', ik: 'link', links: true, f: async () => { await neuerLink(); return false; } }, { t: 'Fertig', art: 'haupt' }] });
  let links = [];
  const laden_ = async () => {
    try { links = (await D.apiJson(`/api/freigaben?pfad=${encodeURIComponent(e.pfad)}`)).filter(s => s.share_type === 3 || s.share_type === 0 || s.share_type === 1); }
    catch (x) { box.innerHTML = `<div class="hinweis">${ik('warnung')}${esc(x.message)}</div>`; return; }
    zeichnen();
  };
  const neuerLink = async () => {
    try {
      const s = await D.apiJson('/api/freigaben', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pfad: e.pfad, rechte: 1 }) });
      links.unshift(s); zeichnen(s.id);
      kopieren(s.url, 'Link erstellt und kopiert');
      if (Z.ansicht === 'geteilt' || !e.geteilt) { e.geteilt = true; laden({ still: true }); }
    } catch (x) { fehlerMeldung(x); }
  };
  const aendern = async (s, daten, text) => {
    try {
      const n = await D.apiJson(`/api/freigaben/${s.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten) });
      Object.assign(s, n && n.id ? n : {}); if ('password' in daten) s._pw = !!daten.password;
      meldung(text); zeichnen(s.id);
    } catch (x) { fehlerMeldung(x); zeichnen(s.id); }
  };
  const zeichnen = (offen) => {
    const personen = links.filter(s => s.share_type !== 3);
    const nurLinks = links.filter(s => s.share_type === 3);
    box.innerHTML = (nurLinks.length ? '' : `<div class="leer" style="padding:20px 10px 10px">${ik('link').replace('class="i "', 'class="i" style="width:40px;height:40px;color:var(--akzent)"')}
        <h2 style="margin-top:12px">Noch kein Link</h2><p>Erstelle einen Link, um „${esc(e.name)}“ mit jemandem zu teilen – auf Wunsch mit Passwort und Ablaufdatum.</p></div>`) +
      nurLinks.map((s, n) => {
        const rechte = +s.permissions;
        const modus = rechte === 4 ? 'ablage' : rechte & 2 ? 'bearbeiten' : 'lesen';
        const hatPw = s._pw ?? !!s.password;
        return `<div class="link-karte" data-id="${s.id}">
          <div class="lk-oben"><div class="lk-ikon">${ik('link')}</div><div class="lk-text"><b>${esc(s.label || (nurLinks.length > 1 ? `Link ${n + 1}` : 'Teilen-Link'))}</b><span>${esc(s.url)}</span></div>
          <button class="knopf haupt" data-k="kopieren" style="height:30px">${ik('kopieren')}Kopieren</button>
          <button class="ik klein ${String(offen) === String(s.id) ? 'an' : ''}" data-k="mehr" title="Optionen">${ik('einstellungen')}</button></div>
          <div class="lk-optionen ${String(offen) === String(s.id) ? '' : 'versteckt'}">
            <div class="opt">${ik('auge')}<div class="opt-text">Berechtigung</div><div class="segment">
              <button data-r="lesen" class="${modus === 'lesen' ? 'an' : ''}">Nur ansehen</button>
              ${e.ordner ? `<button data-r="bearbeiten" class="${modus === 'bearbeiten' ? 'an' : ''}">Bearbeiten</button><button data-r="ablage" class="${modus === 'ablage' ? 'an' : ''}">Nur hochladen</button>`
                : `<button data-r="bearbeiten" class="${modus === 'bearbeiten' ? 'an' : ''}">Bearbeiten</button>`}</div></div>
            <div class="opt">${ik('kalender')}<div class="opt-text">Ablaufdatum<small>${s.expiration ? 'Link endet am ' + vollF.format(new Date(s.expiration.replace(' ', 'T'))) : 'Läuft nie ab'}</small></div>
              <input type="date" data-k="ablauf" value="${s.expiration ? s.expiration.slice(0, 10) : ''}" min="${new Date(Date.now() + 864e5).toISOString().slice(0, 10)}"></div>
            <div class="opt">${ik('schloss')}<div class="opt-text">Passwortschutz<small>${hatPw ? 'Passwort ist gesetzt' : 'Jeder mit dem Link kann öffnen'}</small></div>
              <button class="schalter ${hatPw ? 'an' : ''}" data-k="pw" aria-label="Passwort"></button></div>
            <div class="opt">${ik('stift')}<div class="opt-text">Bezeichnung<small>Nur für dich sichtbar</small></div><input type="text" data-k="label" placeholder="z. B. Steuerberater" value="${esc(s.label || '')}"></div>
            <div class="opt">${ik('runter')}<div class="opt-text">Herunterladen verbergen</div><button class="schalter ${s.hide_download ? 'an' : ''}" data-k="hd"></button></div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <span style="font-size:12px;color:var(--text-3)">Erstellt ${esc(datum(new Date(s.stime * 1000)))} · Nur im Tailnet erreichbar</span>
              <button class="knopf gefahr-leise" data-k="weg" style="height:30px">${ik('papierkorb')}Link entfernen</button></div>
          </div></div>`;
      }).join('') +
      (personen.length ? `<div class="nav-titel" style="padding:14px 2px 6px">Mit Personen geteilt</div>` + personen.map(s => `<div class="vzeile"><div class="avatar">${esc((s.share_with_displayname || s.share_with || '?')[0])}</div><div class="vt"><b>${esc(s.share_with_displayname || s.share_with)}</b><span>${s.share_type === 1 ? 'Gruppe' : 'Benutzer'} · ${+s.permissions & 2 ? 'darf bearbeiten' : 'nur ansehen'}</span></div></div>`).join('') : '') +
      `<div class="hinweis">${ik('info')}<span>Links zeigen auf deine Nextcloud und funktionieren nur für Geräte, die deine Nextcloud erreichen.</span></div>`;
    $$('.link-karte', box).forEach(k => {
      const s = links.find(x => String(x.id) === k.dataset.id);
      $('[data-k="kopieren"]', k).onclick = () => kopieren(s.url);
      $('[data-k="mehr"]', k).onclick = () => { const o = $('.lk-optionen', k); o.classList.toggle('versteckt'); $('[data-k="mehr"]', k).classList.toggle('an', !o.classList.contains('versteckt')); };
      $$('[data-r]', k).forEach(b => b.onclick = () => aendern(s, { permissions: { lesen: 1, bearbeiten: e.ordner ? 15 : 3, ablage: 4 }[b.dataset.r] }, 'Berechtigung geändert'));
      $('[data-k="ablauf"]', k).onchange = ev => aendern(s, { expireDate: ev.target.value || '' }, ev.target.value ? 'Ablaufdatum gesetzt' : 'Ablaufdatum entfernt');
      $('[data-k="pw"]', k).onclick = async () => {
        if (s._pw ?? !!s.password) return aendern(s, { password: '' }, 'Passwort entfernt');
        const pw = await eingabe('Passwort für den Link', { wert: zufallsPasswort(), knopf: 'Setzen', pruefe: v => v.length < 8 ? 'Mindestens 8 Zeichen' : '' });
        if (pw) { await aendern(s, { password: pw }, 'Passwort gesetzt'); kopieren(`${s.url}\nPasswort: ${pw}`, 'Link und Passwort kopiert'); }
      };
      $('[data-k="hd"]', k).onclick = () => aendern(s, { hideDownload: s.hide_download ? 'false' : 'true' }, 'Gespeichert');
      $('[data-k="label"]', k).onchange = ev => aendern(s, { label: ev.target.value }, 'Bezeichnung gespeichert');
      $('[data-k="weg"]', k).onclick = async () => {
        if (!await frage('Link entfernen?', 'Wer den Link hat, kommt danach nicht mehr an die Datei.', { ja: 'Entfernen', gefahr: true })) return;
        try { await D.apiJson(`/api/freigaben/${s.id}`, { method: 'DELETE' }); links = links.filter(x => x !== s); zeichnen(); meldung('Link entfernt'); laden({ still: true }); }
        catch (x) { fehlerMeldung(x); }
      };
    });
  };
  laden_();
  return el;
}
function zufallsPasswort() {
  const z = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = crypto.getRandomValues(new Uint32Array(14));
  return [...a].map(x => z[x % z.length]).join('').replace(/(.{4})(.{5})(.{5})/, '$1-$2-$3');
}
async function kopieren(text, ok = 'In die Zwischenablage kopiert') {
  try { await navigator.clipboard.writeText(text); meldung(ok); }
  catch {
    const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.append(t); t.select();
    try { document.execCommand('copy'); meldung(ok); } catch { meldung('Kopieren nicht möglich', { fehler: true }); } t.remove();
  }
}

// ---------- Versionen ----------
async function versionenDialog(e) {
  const box = document.createElement('div');
  box.innerHTML = '<div class="mitte" style="padding:30px"><div class="laedt-ring"></div></div>';
  const { schliessen } = dialog({ titel: 'Versionen', unter: e.name, inhalt: box, knoepfe: [{ t: 'Fertig', art: 'haupt' }] });
  try {
    const v = await D.versionen(e);
    if (!v.length) { box.innerHTML = '<p>Für diese Datei gibt es noch keine älteren Versionen.</p>'; return; }
    box.innerHTML = `<p>Nextcloud speichert ältere Stände automatisch, wenn eine Datei geändert wird.</p><div class="vliste">${v.map((x, i) => `<div class="vzeile">
      <div class="symbol">${symbol({ name: e.name, mime: x.mime })}</div>
      <div class="vt"><b>${esc(x.label || datumLang(x.zeit))}</b><span>${esc(x.label ? datumLang(x.zeit) + ' · ' : '')}${groesse(x.groesse)}${x.autor ? ' · ' + esc(x.autor) : ''}</span></div>
      ${i === 0 ? '<span class="marke-aktuell">Aktuell</span>' : `<a class="ik klein" href="${esc(x.href)}" target="_blank" rel="noopener" title="Ansehen">${ik('auge')}</a>
        <button class="knopf zweit" data-i="${i}" style="height:30px">${ik('wiederherstellen')}Wiederherstellen</button>`}</div>`).join('')}</div>`;
    $$('[data-i]', box).forEach(b => b.onclick = async () => {
      const x = v[+b.dataset.i];
      if (!await frage('Version wiederherstellen?', `Die Datei wird auf den Stand vom ${datumLang(x.zeit)} zurückgesetzt. Der jetzige Stand bleibt als Version erhalten.`, { ja: 'Wiederherstellen' })) return;
      try { await D.versionHerstellen(x); meldung('Version wiederhergestellt'); schliessen(); laden({ still: true }); } catch (y) { fehlerMeldung(y); }
    });
  } catch (x) { box.innerHTML = `<div class="hinweis">${ik('warnung')}${esc(x.message)}</div>`; }
}

// ---------- Papierkorb ----------
function papierkorbMenue(e, x, y) {
  const g = e ? [e] : gewaehlte();
  if (e && !Z.gewaehlt.has(schluessel(e))) { Z.gewaehlt.clear(); Z.gewaehlt.add(schluessel(e)); auswahlZeichnen(); }
  const r = $(`[data-i="${liste.indexOf(g[0])}"]`)?.getBoundingClientRect();
  menue([
    { kopf: g.length === 1 ? `${g[0].name} · aus ${g[0].ort.replace(/\/[^/]*$/, '') || '/'}` : `${g.length} Objekte` },
    { t: 'Wiederherstellen', ik: 'wiederherstellen', f: () => papierkorbHerstellen(g) },
    { t: 'Endgültig löschen', ik: 'papierkorb', gefahr: true, f: () => papierkorbEndgueltig(g) },
  ], x ?? (r ? r.left + 60 : 100), y ?? (r ? r.bottom : 100));
}
async function papierkorbHerstellen(g) {
  try { for (const e of g) await D.ausPapierkorbHolen(e); meldung(g.length === 1 ? `„${g[0].name}“ wiederhergestellt` : `${g.length} Objekte wiederhergestellt`,
    { aktion: 'Zeigen', beiAktion: () => gehe('#/dateien' + kodPfad(D.elternPfad(g[0].ort))) }); }
  catch (e) { fehlerMeldung(e); }
  Z.gewaehlt.clear(); laden({ still: true }); speicherLaden();
}
async function papierkorbEndgueltig(g) {
  if (!await frage('Endgültig löschen?', g.length === 1 ? `„${g[0].name}“ wird unwiderruflich gelöscht.` : `${g.length} Objekte werden unwiderruflich gelöscht.`, { ja: 'Endgültig löschen', gefahr: true })) return;
  try { for (const e of g) await D.endgueltigLoeschen(e); meldung('Endgültig gelöscht'); } catch (e) { fehlerMeldung(e); }
  Z.gewaehlt.clear(); laden({ still: true }); speicherLaden();
}
async function papierkorbLeeren() {
  if (!await frage('Papierkorb leeren?', `Alle ${Z.eintraege.length} Objekte (${groesse(Z.eintraege.reduce((s, e) => s + e.groesse, 0))}) werden unwiderruflich gelöscht.`, { ja: 'Papierkorb leeren', gefahr: true })) return;
  try { await D.papierkorbLeeren(); meldung('Papierkorb geleert'); } catch (e) { fehlerMeldung(e); }
  laden(); speicherLaden();
}

// ---------- Paperless ----------
async function anPaperless(e) {
  if (!await frage('An Paperless senden?', `„${e.name}“ wird als Kopie an Paperless übergeben und dort verschlagwortet. Die Datei bleibt hier unverändert.`, { ja: 'Senden' })) return;
  meldung('Wird an Paperless übergeben …', { dauer: 2500 });
  try {
    await D.apiJson('/api/paperless', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pfad: e.pfad }) });
    meldung(`„${e.name}“ ist bei Paperless angekommen`, { aktion: 'Paperless öffnen', beiAktion: () => open(Z.ich.paperlessUrl, '_blank', 'noopener'), dauer: 7000 });
  } catch (x) { fehlerMeldung(x); }
}

// ---------- Suche ----------
function sucheStarten(q, handy = false) {
  q = q.trim();
  if (istServer()) {
    if (!q) { if (Z.ansicht === 'serversuche') history.back(); return; }
    const wo = Z.ansicht === 'serversuche' ? Z.pfad : (Z.pfad || Z.ich.server?.suchStart || '/');
    const h = '#/serversuche/' + encodeURIComponent(q) + '/' + encodeURIComponent(wo);
    if (Z.ansicht === 'serversuche') { history.replaceState(null, '', h); laden(); } else location.hash = h;
    return;
  }
  if (!q) { if (Z.ansicht === 'suche') history.back(); return; }
  const h = '#/suche/' + encodeURIComponent(q);
  if (Z.ansicht === 'suche') { history.replaceState(null, '', h); laden(); } else location.hash = h;
}

// ---------- Hochladen ----------
const H = { liste: [], laeuft: 0, el: null, zu: false };
function hochladenListe(dateien, ziel, { nachfragen = true } = {}) {
  if (!dateien.length) return;
  (async () => {
    // Namenskonflikte in der obersten Ebene klären
    let modus = 'beide';
    if (nachfragen && Z.ansicht === 'dateien' && ziel === Z.pfad) {
      const obenNamen = new Set(dateien.map(d => d.rel.split('/')[0]));
      const konflikt = [...obenNamen].filter(n => Z.eintraege.some(e => e.name.toLowerCase() === n.toLowerCase() && !e.ordner));
      if (konflikt.length) {
        modus = await new Promise(ok => dialog({
          titel: konflikt.length === 1 ? `„${konflikt[0]}“ gibt es schon` : `${konflikt.length} Dateien gibt es schon`,
          inhalt: `<p>Was soll mit ${konflikt.length === 1 ? 'der vorhandenen Datei' : 'den vorhandenen Dateien'} passieren? Beim Ersetzen bleibt der alte Stand als Version erhalten.</p>`,
          knoepfe: [{ t: 'Überspringen', wert: 'weg', links: true }, { t: 'Beide behalten', wert: 'beide' }, { t: 'Ersetzen', art: 'haupt', wert: 'ersetzen' }],
          beiZu: w => ok(w || null),
        }));
        if (!modus) return;
        const namen = Z.eintraege.map(e => e.name);
        dateien = dateien.filter(d => {
          const top = d.rel.split('/')[0];
          if (!konflikt.includes(top)) return true;
          if (modus === 'weg') return false;
          if (modus === 'beide') { const n = freierName(top, namen); namen.push(n); d.rel = n; }
          return true;
        });
      }
    }
    const ordnerDa = new Set();
    for (const d of dateien) {
      H.liste.push({ datei: d.datei, ziel: D.verbinde(ziel, d.rel), anzeige: d.rel, geladen: 0, status: 'wartet', ordnerDa, ctl: new AbortController() });
    }
    hochladenZeichnen();
    weiter();
  })();
}
async function weiter() {
  while (H.laeuft < 3) {
    const a = H.liste.find(x => x.status === 'wartet'); if (!a) break;
    a.status = 'laeuft'; H.laeuft++;
    (async () => {
      try {
        // Unterordner anlegen
        const teile = a.ziel.split('/').slice(1, -1); let p = '';
        for (const t of teile) { p += '/' + t; if (!a.ordnerDa.has(p)) { await D.ordnerAnlegen(p).catch(e => { if (e.status !== 405) throw e; }); a.ordnerDa.add(p); } }
        await D.hochladen(a.datei, a.ziel, n => { a.geladen = n; hochladenZeichnenGedrosselt(); }, a.ctl.signal);
        a.status = 'fertig'; a.geladen = a.datei.size;
      } catch (e) { a.status = e.status === -1 ? 'abgebrochen' : 'fehler'; a.fehler = e.message; }
      H.laeuft--; hochladenZeichnen(); weiter();
      if (!H.liste.some(x => x.status === 'wartet' || x.status === 'laeuft')) {
        const f = H.liste.filter(x => x.status === 'fertig').length, w = H.liste.filter(x => x.status === 'fehler').length;
        if (f) meldung(`${f} ${f === 1 ? 'Datei' : 'Dateien'} hochgeladen${w ? `, ${w} fehlgeschlagen` : ''}`, { fehler: !!w && !f });
        laden({ still: true }); speicherLaden();
        setTimeout(() => { if (!H.liste.some(x => x.status === 'wartet' || x.status === 'laeuft') && !H.liste.some(x => x.status === 'fehler')) { H.liste = []; hochladenZeichnen(); } }, 4000);
      }
    })();
  }
}
let drossel = 0;
function hochladenZeichnenGedrosselt() { if (Date.now() - drossel > 150) { drossel = Date.now(); hochladenZeichnen(); } }
function hochladenZeichnen() {
  if (!H.liste.length) { H.el?.remove(); H.el = null; return; }
  if (!H.el) { H.el = document.createElement('div'); H.el.className = 'hochladen'; document.body.append(H.el); }
  const ges = H.liste.reduce((s, x) => s + x.datei.size, 0), gel = H.liste.reduce((s, x) => s + x.geladen, 0);
  const offen = H.liste.filter(x => x.status === 'wartet' || x.status === 'laeuft').length;
  H.el.classList.toggle('zu', H.zu);
  H.el.innerHTML = `<div class="h-kopf"><b>${offen ? `${offen} ${offen === 1 ? 'Datei wird' : 'Dateien werden'} hochgeladen` : 'Hochladen abgeschlossen'}</b>
    <span style="font-size:12px;color:var(--text-2)">${groesse(gel)} von ${groesse(ges)}</span>
    <button class="ik klein" data-h="klapp">${ik(H.zu ? 'hoch' : 'runter')}</button><button class="ik klein" data-h="zu" title="${offen ? 'Alle abbrechen' : 'Schließen'}">${ik('zu')}</button></div>
    <div class="h-gesamt"><i style="width:${ges ? gel / ges * 100 : 0}%"></i></div>
    <div class="h-liste">${H.liste.slice(-60).map((x, i) => `<div class="h-eintrag"><div class="symbol">${symbol({ name: x.datei.name, mime: x.datei.type })}</div>
      <div class="ht"><b title="${esc(x.anzeige)}">${esc(x.anzeige)}</b>${x.status === 'laeuft' ? `<div class="balken"><i style="width:${x.datei.size ? x.geladen / x.datei.size * 100 : 0}%"></i></div>`
        : `<span>${x.status === 'fertig' ? groesse(x.datei.size) : x.status === 'fehler' ? esc(x.fehler) : x.status === 'abgebrochen' ? 'Abgebrochen' : 'Wartet …'}</span>`}</div>
      ${x.status === 'fertig' ? `<span class="ok">${ik('haken')}</span>` : x.status === 'fehler' ? `<span class="weh">${ik('warnung')}</span>` : ''}</div>`).join('')}</div>`;
  $('[data-h="klapp"]', H.el).onclick = () => { H.zu = !H.zu; hochladenZeichnen(); };
  $('[data-h="zu"]', H.el).onclick = () => { H.liste.forEach(x => { if (x.status === 'laeuft' || x.status === 'wartet') { x.status = x.status === 'wartet' ? 'abgebrochen' : x.status; x.ctl.abort(); } }); if (!offen) { H.liste = []; hochladenZeichnen(); } };
}
addEventListener('beforeunload', ev => { if (H.liste.some(x => x.status === 'laeuft' || x.status === 'wartet')) { ev.preventDefault(); ev.returnValue = ''; } });

// Ziehen & Ablegen
let ziehtIntern = null;
function dateiDrop(inh) {
  let tiefe = 0;
  const istDateien = ev => [...(ev.dataTransfer?.types || [])].includes('Files');
  inh.addEventListener('dragstart', ev => {
    const el = ev.target.closest?.('[data-i]'); if (!el) return;
    const i = +el.dataset.i; if (!Z.gewaehlt.has(schluessel(liste[i]))) waehle(i);
    ziehtIntern = gewaehlte();
    ev.dataTransfer.effectAllowed = 'copyMove';
    ev.dataTransfer.setData('text/plain', ziehtIntern.map(e => e.name).join('\n'));
    if (ziehtIntern.length > 1) {
      const b = document.createElement('div'); b.className = 'drop-hinweis'; b.style.position = 'absolute'; b.style.top = '-100px'; b.textContent = `${ziehtIntern.length} Objekte`;
      document.body.append(b); ev.dataTransfer.setDragImage(b, 20, 20); setTimeout(() => b.remove());
    }
  });
  inh.addEventListener('dragend', () => { ziehtIntern = null; });
  const dropAn = an => { document.body.classList.toggle('drop-an', an); inh.classList.toggle('drop-aktiv', an); const z = $('#df-ziel'); if (z) z.textContent = 'in „' + (Z.ansicht === 'dateien' && Z.pfad !== '/' ? Z.pfad.split('/').pop() : 'Dateien') + '“'; };
  document.addEventListener('dragenter', ev => { if (!istDateien(ev) || !['dateien', 'heute'].includes(Z.ansicht)) return; tiefe++; dropAn(true); });
  document.addEventListener('dragleave', ev => { if (!istDateien(ev)) return; if (--tiefe <= 0) { tiefe = 0; dropAn(false); } });
  document.addEventListener('dragover', ev => { if (istDateien(ev)) ev.preventDefault(); });
  document.addEventListener('drop', async ev => {
    if (!istDateien(ev)) return;
    ev.preventDefault(); tiefe = 0; dropAn(false);
    if (ev._erledigt || !['dateien', 'heute'].includes(Z.ansicht)) return;
    hochladenListe(await sammleDrop(ev.dataTransfer), zielOrdner());
  });
}
async function sammleDrop(dt) {
  const eintr = [...dt.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!eintr.length) return [...dt.files].map(f => ({ datei: f, rel: f.name }));
  const aus = [];
  const lies = (e, pre) => new Promise(ok => {
    if (e.isFile) e.file(f => { aus.push({ datei: f, rel: pre + f.name }); ok(); }, () => ok());
    else if (e.isDirectory) {
      const r = e.createReader(); const alle = [];
      const runde = () => r.readEntries(async l => { if (!l.length) { for (const k of alle) await lies(k, pre + e.name + '/'); ok(); } else { alle.push(...l); runde(); } }, () => ok());
      runde();
    } else ok();
  });
  for (const e of eintr) await lies(e, '');
  return aus;
}
function dropZiel(el, zielFn) {
  el.addEventListener('dragover', ev => {
    const intern = !!ziehtIntern; const dateien = [...ev.dataTransfer.types].includes('Files');
    if (!intern && !dateien) return;
    if (intern && ziehtIntern.some(e => e.pfad === zielFn())) return;
    ev.preventDefault(); ev.stopPropagation(); ev.dataTransfer.dropEffect = intern ? (ev.altKey ? 'copy' : 'move') : 'copy';
    el.classList.add('ziel-drop');
  });
  el.addEventListener('dragleave', () => el.classList.remove('ziel-drop'));
  el.addEventListener('drop', async ev => {
    el.classList.remove('ziel-drop');
    const ziel = zielFn();
    if (ziehtIntern) { ev.preventDefault(); ev.stopPropagation(); const g = ziehtIntern; ziehtIntern = null; verschiebenNach(g, ziel, ev.altKey); return; }
    if ([...ev.dataTransfer.types].includes('Files')) {
      ev.preventDefault(); ev._erledigt = true; $('#inhalt').classList.remove('drop-aktiv'); document.body.classList.remove('drop-an');
      const d = await sammleDrop(ev.dataTransfer);
      hochladenListe(d, ziel, { nachfragen: false });
      meldung(`Lädt hoch nach „${ziel === '/' ? 'Dateien' : ziel.split('/').pop()}“`);
    }
  });
}

// Einfügen aus der Zwischenablage (Bilder, Dateien)
document.addEventListener('paste', ev => {
  if (!Z.ich || ev.target.closest?.('input, textarea, [contenteditable]') || $('.betrachter')) return;
  const f = [...(ev.clipboardData?.files || [])];
  if (f.length) {
    ev.preventDefault();
    if (Z.ansicht !== 'dateien') return meldung('Zum Einfügen bitte erst einen Ordner öffnen', { fehler: true });
    const dt = new Date(); const p = n => String(n).padStart(2, '0');
    hochladenListe(f.map((x, i) => {
      const ext = (x.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
      const n = /^image\.\w+$/.test(x.name) || !x.name ? `Eingefügt ${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())} ${p(dt.getHours())}.${p(dt.getMinutes())}.${p(dt.getSeconds())}${i ? ' ' + (i + 1) : ''}.${ext}` : x.name;
      return { datei: new File([x], n, { type: x.type }), rel: n };
    }), Z.pfad);
  } else if (Z.zwischen && Z.ansicht === 'dateien') { ev.preventDefault(); einfuegen(); }
});

// ---------- Tastatur ----------
function spalten() {
  const r = $('#inhalt .raster, #inhalt .fotos'); if (!r) return 1;
  return getComputedStyle(r).gridTemplateColumns.split(' ').length;
}
function bewegeFokus(d, ev) {
  if (!liste.length) return;
  let i = Z.fokus < 0 ? (d > 0 ? 0 : liste.length - 1) : Math.max(0, Math.min(liste.length - 1, Z.fokus + d));
  if (ev.shiftKey) { if (Z.anker == null) Z.anker = Math.max(0, Z.fokus); waehle(i, { shiftKey: true }); } else waehle(i);
  $(`#inhalt [data-i="${i}"]`)?.scrollIntoView({ block: 'nearest' });
}
function allesWaehlen() { liste.forEach(e => Z.gewaehlt.add(schluessel(e))); auswahlZeichnen(); }
document.addEventListener('keydown', ev => {
  if (!Z.ich || $('.betrachter') || $('#schichten .schleier') || offenesMenue) return;
  const inEingabe = ev.target.closest?.('input, textarea, select, [contenteditable]');
  const mod = ev.metaKey || ev.ctrlKey;
  if (mod && ev.key.toLowerCase() === 'k' || (!inEingabe && ev.key === '/')) { ev.preventDefault(); befehlsleiste(); return; }
  if (inEingabe) return;
  const g = gewaehlte();
  const lay = layout(); const sp = lay === 'liste' ? 1 : spalten();
  if (istServer() && !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Enter', ' ', 'Escape', 'Backspace', 'v', 'i', 'd', 'r', '?'].includes(ev.key) && !(mod && ev.key.toLowerCase() === 'a')) return;
  if (istServer() && ev.key === 'Backspace' && (mod || g.length)) return;
  switch (true) {
    case ev.key === 'ArrowDown': ev.preventDefault(); return bewegeFokus(sp, ev);
    case ev.key === 'ArrowUp' && !mod && !ev.altKey: ev.preventDefault(); return bewegeFokus(-sp, ev);
    case ev.key === 'ArrowRight' && lay !== 'liste': ev.preventDefault(); return bewegeFokus(1, ev);
    case ev.key === 'ArrowLeft' && lay !== 'liste': ev.preventDefault(); return bewegeFokus(-1, ev);
    case (ev.key === 'ArrowUp' && (mod || ev.altKey)) || (ev.key === 'Backspace' && !mod && !g.length):
      ev.preventDefault(); if (Z.ansicht === 'dateien' && Z.pfad !== '/') gehe('#/dateien' + kodPfad(D.elternPfad(Z.pfad))); else if (Z.ansicht === 'server' && Z.pfad) gehe(Z.pfad === '/' ? '#/server' : serverHash(D.elternPfad(Z.pfad))); return;
    case ev.key === 'Enter' || (ev.key === 'ArrowDown' && mod): if (g.length === 1) { ev.preventDefault(); oeffnen(g[0]); } return;
    case ev.key === ' ': if (g.length === 1 && !g[0].ordner) { ev.preventDefault(); oeffnen(g[0]); } return;
    case ev.key === 'Escape': if (Z.gewaehlt.size || Z.auswahlModus) { Z.gewaehlt.clear(); Z.auswahlModus = false; auswahlZeichnen(); kopfZeichnen(); } return;
    case mod && ev.key.toLowerCase() === 'a': ev.preventDefault(); return allesWaehlen();
    case mod && ev.key.toLowerCase() === 'c': if (g.length) { ev.preventDefault(); zwischenablage('kopieren'); } return;
    case mod && ev.key.toLowerCase() === 'x': if (g.length) { ev.preventDefault(); zwischenablage('ausschneiden'); } return;
    case (ev.key === 'Delete' || (ev.key === 'Backspace' && mod)) && g.length > 0: ev.preventDefault();
      return Z.ansicht === 'papierkorb' ? papierkorbEndgueltig(g) : loeschenAktion(g);
    case ev.key === 'F2' && g.length === 1: ev.preventDefault(); return umbenennen(g[0]);
    case mod || ev.altKey: return;
    case ev.key === 'n': ev.preventDefault(); return neuerOrdner();
    case ev.key === 'u': ev.preventDefault(); return $('#w-dateien').click();
    case ev.key === 'v': { const l = ANSICHT_WAHL.map(x => x[0]).filter(x => x !== 'zeit' || !istServer()); return layoutSetzen(l[(l.indexOf(lay) + 1) % l.length]); }
    case ev.key === 'i': return istHandy() ? (g.length === 1 && infoDialog(g[0])) : inspektorUmschalten();
    case ev.key === 's' && g.length === 1: return teilenDialog(g[0]);
    case ev.key === 'f' && g.length > 0: return favorit(g, !g.every(e => e.fav));
    case ev.key === 'd' && g.length > 0: return herunterladen(g);
    case ev.key === 'r': return laden({ still: true });
    case ev.key === '?': return kuerzelHilfe();
  }
});
function kuerzelHilfe() {
  const k = [['↑ ↓ ← →', 'Auswahl bewegen (mit ⇧ erweitern)'], ['↵ / Leertaste', 'Öffnen / Vorschau'], [`${MOD} ↑ oder ⌫`, 'Übergeordneter Ordner'],
    [`${MOD} K oder /`, 'Suchen'], [`${MOD} A`, 'Alles auswählen'], [`${MOD} C / X / V`, 'Kopieren / Ausschneiden / Einfügen'], [`${MOD} V`, 'Bild aus der Zwischenablage hochladen'],
    [istMac ? '⌘ ⌫' : 'Entf', 'In den Papierkorb'], ['F2', 'Umbenennen'], ['N', 'Neuer Ordner'], ['U', 'Hochladen'], ['V', 'Liste/Raster wechseln'],
    ['S', 'Teilen'], ['I', 'Informationen'], ['F', 'Favorit an/aus'], ['D', 'Herunterladen'], ['R', 'Neu laden'], ['Esc', 'Auswahl aufheben'],
    ['Im Betrachter: ← →', 'Vorherige/nächste Datei'], [`${MOD} S`, 'Text speichern']];
  dialog({ titel: 'Tastenkürzel', inhalt: `<table class="info-tab">${k.map(([a, b]) => `<tr><td style="width:150px"><kbd style="font:600 12px var(--schrift);border:1px solid var(--linie-stark);border-radius:5px;padding:2px 6px;white-space:nowrap">${esc(a)}</kbd></td><td>${esc(b)}</td></tr>`).join('')}</table>`, knoepfe: [{ t: 'Fertig', art: 'haupt' }] });
}

// ---------- Einstellungen ----------
function einstellungen() {
  const t = L('thema', 'system');
  const box = document.createElement('div');
  box.innerHTML = `<div class="opt" style="margin-bottom:12px">${ik('sonne')}<div class="opt-text">Darstellung</div><div class="segment" id="e-thema">
      <button data-t="light" class="${t === 'light' ? 'an' : ''}">Hell</button><button data-t="dark" class="${t === 'dark' ? 'an' : ''}">Dunkel</button><button data-t="system" class="${t === 'system' ? 'an' : ''}">System</button></div></div>
    <div class="opt" style="margin-bottom:12px">${ik('raster')}<div class="opt-text">Standardansicht<small>Gilt für Ordner ohne eigene Wahl</small></div><div class="segment" id="e-lay">
      <button data-l="liste" class="${(Z.layout._standard || 'liste') === 'liste' ? 'an' : ''}">Liste</button><button data-l="raster" class="${Z.layout._standard === 'raster' ? 'an' : ''}">Raster</button></div></div>
    <div class="opt" style="margin-bottom:12px">${ik('auge')}<div class="opt-text">Versteckte Dateien zeigen<small>Namen, die mit „.“ beginnen</small></div><button class="schalter ${Z.versteckte ? 'an' : ''}" id="e-vers"></button></div>
    <div class="nav-titel" style="padding:12px 2px 6px">Verknüpft</div>
    <div class="vliste">
      ${Z.ich.nextcloudLink ? `<a class="vzeile" href="${esc(Z.ich.nextcloudLink)}" target="_blank" rel="noopener"><span class="symbol">${ordnerSvg()}</span><div class="vt"><b>Nextcloud (klassisch)</b><span>Für Admin-Dinge und Apps</span></div>${ik('oeffnen')}</a>` : ''}
      ${Z.ich.paperlessUrl ? `<a class="vzeile" href="${esc(Z.ich.paperlessUrl)}" target="_blank" rel="noopener"><span class="symbol" style="color:#17541f">${ik('paperless')}</span><div class="vt"><b>Paperless</b><span>Dokumente verschlagworten</span></div>${ik('oeffnen')}</a>` : ''}
      ${Z.ich.immich ? `<a class="vzeile" href="${esc(Z.ich.immich)}" target="_blank" rel="noopener"><span class="symbol">${immichLogo()}</span><div class="vt"><b>Immich</b><span>Alle Fotos</span></div>${ik('oeffnen')}</a>` : ''}
    </div>
    <div class="hinweis" style="margin-top:12px">${ik('info')}<span>Angemeldet als <b>${esc(Z.ich.user)}</b> · Wolke ${esc(Z.ich.version)} · Dateien liegen weiter in Nextcloud, Mac-Sync und Handy-App funktionieren wie bisher.</span></div>`;
  dialog({ titel: 'Einstellungen', inhalt: box, knoepfe: [{ t: 'Tastenkürzel', links: true, f: () => { kuerzelHilfe(); } }, { t: 'Abmelden', ik: 'abmelden', art: 'gefahr-leise', f: abmelden }, { t: 'Fertig', art: 'haupt' }] });
  $$('#e-thema button', box).forEach(b => b.onclick = () => {
    S('thema', b.dataset.t); themaSetzen(b.dataset.t);
    $$('#e-thema button', box).forEach(x => x.classList.toggle('an', x === b));
  });
  $$('#e-lay button', box).forEach(b => b.onclick = () => { Z.layout._standard = b.dataset.l; S('layout', Z.layout); $$('#e-lay button', box).forEach(x => x.classList.toggle('an', x === b)); inhaltZeichnen(true); kopfZeichnen(); });
  $('#e-vers', box).onclick = ev => { Z.versteckte = !Z.versteckte; S('versteckte', Z.versteckte); ev.currentTarget.classList.toggle('an', Z.versteckte); inhaltZeichnen(true); };
}
function themaSetzen(t) {
  if (t === 'system') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
  const dunkel = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  $$('meta[name="theme-color"]').forEach(m => { m.content = dunkel ? '#07080d' : '#f3f2ef'; m.removeAttribute('media'); });
}
async function abmelden() {
  if (!await frage('Abmelden?', 'Die Sitzung auf diesem Gerät wird beendet und das App-Passwort in Nextcloud entfernt.', { ja: 'Abmelden', gefahr: true })) return false;
  await D.apiJson('/api/abmelden', { method: 'POST' }).catch(() => {});
  Z.ich = null; zeigeAnmeldung();
}

// ---------- Start ----------
let vorherHandy = istHandy();
addEventListener('resize', () => { if (Z.ich && istHandy() !== vorherHandy) { vorherHandy = istHandy(); kopfZeichnen(); inhaltZeichnen(true); } });
async function start() {
  try { Z.ich = await D.apiJson('/api/ich', { keinAbmelden: true }); }
  catch (e) { if (e.status === 401) return zeigeAnmeldung(); $('#app').innerHTML = `<div class="anmeldung"><div class="leer"><h2>Wolke ist gerade nicht erreichbar</h2><p>${esc(e.message)}</p><button class="knopf haupt" onclick="location.reload()">Erneut versuchen</button></div></div>`; return; }
  D.Konto.user = Z.ich.user;
  ABLAGE = Z.ich.ablage || [];
  SERVER_ORTE = Z.ich.server?.schnellorte || [];
  const t = L('thema', 'system'); if (t !== 'system') themaSetzen(t);
  geruest();
  if (!location.hash) history.replaceState(null, '', '#/heute');
  laden();
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
start();
