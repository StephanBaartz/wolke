// Großansicht: Bilder (Wischen, Zoomen), Video/Audio (Streaming), PDF, Text/Markdown/Code (Ansehen + Bearbeiten).
import { ik, symbol, art, istTextartig, istCode, istMarkdown, endung } from './symbole.js';
import * as D from './dav.js';
const { esc } = D;
const $ = (s, w = document) => w.querySelector(s);

let offen = null;

export function betrachter(dateien, index, A, opt = {}) {
  if (offen) offen.zu();
  let i = index;
  let aufraeumen = null;
  let ungespeichert = false;
  const el = document.createElement('div');
  el.className = 'betrachter';
  el.innerHTML = `<div class="b-kopf">
      <button class="ik" data-b="zu" title="Schließen (Esc)" aria-label="Schließen">${ik('zu')}</button>
      <div class="b-titel"><b></b><span></span></div>
      <button class="ik" data-b="fav" title="Favorit (F)"></button>
      <button class="ik" data-b="teilen" title="Teilen">${ik('teilen')}</button>
      <button class="ik" data-b="laden" title="Herunterladen">${ik('runter')}</button>
      <button class="ik" data-b="mehr" title="Mehr">${ik('mehr')}</button>
    </div>
    <div class="b-buehne"></div>
    <button class="b-pfeil l" data-b="zurueck" aria-label="Vorherige">${ik('links')}</button>
    <button class="b-pfeil r" data-b="vor" aria-label="Nächste">${ik('rechts')}</button>`;
  document.body.append(el);
  const buehne = $('.b-buehne', el);
  history.pushState({ wolkeBetrachter: 1 }, '');

  const aktuelle = () => dateien[i];
  async function zeigen() {
    if (aufraeumen) { try { aufraeumen(); } catch {} aufraeumen = null; }
    ungespeichert = false;
    const e = aktuelle();
    $('.b-titel b', el).textContent = e.name;
    $('.b-titel span', el).textContent = `${A.groesse(e.groesse)} · ${A.datum(e.geaendert)}${dateien.length > 1 ? ` · ${i + 1} von ${dateien.length}` : ''}`;
    $('[data-b="fav"]', el).innerHTML = ik('stern');
    $('[data-b="fav"]', el).classList.toggle('versteckt', !!e.server);
    $('[data-b="teilen"]', el).classList.toggle('versteckt', !!e.server);
    $('[data-b="fav"] svg', el).style.cssText = e.fav ? 'fill:var(--gelb);stroke:var(--gelb)' : '';
    $('[data-b="zurueck"]', el).disabled = i === 0;
    $('[data-b="vor"]', el).disabled = i === dateien.length - 1;
    const a = art(e);
    el.classList.toggle('hell-inhalt', a === 'pdf' || a === 'text' || istTextartig(e));
    buehne.innerHTML = '';
    if (a === 'bild') aufraeumen = bild(e);
    else if (a === 'video') aufraeumen = video(e);
    else if (a === 'audio') aufraeumen = audio(e);
    else if (a === 'pdf') {
      buehne.innerHTML = '<div class="laedt-ring"></div>';
      const { pdfAnsicht } = await import('./pdfansicht.js');
      if (aktuelle() !== e) return;
      buehne.innerHTML = '';
      aufraeumen = await pdfAnsicht(buehne, D.inhaltUrl(e), A);
    }
    else if (istTextartig(e) && e.groesse < 5 * 1024 * 1024) aufraeumen = await text(e);
    else nichtAnzeigbar(e);
    // Nachbarn vorladen
    for (const n of [dateien[i + 1], dateien[i - 1]]) if (n && art(n) === 'bild' && n.vorschau) { const im = new Image(); im.src = D.vorschauUrl(n, 2048, true); }
  }
  function gehe(d) {
    const n = i + d; if (n < 0 || n >= dateien.length) return;
    if (ungespeichert && !confirm('Ungespeicherte Änderungen verwerfen?')) return;
    i = n; zeigen();
  }

  // ---- Bild ----
  function bild(e) {
    const seite = document.createElement('div'); seite.className = 'seite'; seite.style.position = 'absolute'; seite.style.inset = '0';
    const img = document.createElement('img'); img.className = 'voll'; img.alt = e.name; img.draggable = false;
    const ext = endung(e.name);
    const direkt = e.server || ['gif', 'svg', 'webp', 'avif'].includes(ext) || !e.vorschau;
    img.src = direkt ? D.inhaltUrl(e) : D.vorschauUrl(e, 2048, true);
    img.onerror = () => { if (!direkt && !img.dataset.zweit) { img.dataset.zweit = 1; img.src = D.inhaltUrl(e); } else nichtAnzeigbar(e, 'Dieses Bild kann der Browser nicht anzeigen.'); };
    seite.append(img); buehne.append(seite);
    // Zoomen und Verschieben
    let s = 1, x = 0, y = 0;
    const setze = (anim) => { img.style.transition = anim ? 'transform .2s ease' : 'none'; img.style.transformOrigin = '50% 50%'; img.style.transform = `translate(${x}px, ${y}px) scale(${s})`; };
    const begrenze = () => { if (s <= 1) { s = 1; x = 0; y = 0; } };
    const zoomUm = (f, cx, cy) => {
      const r = seite.getBoundingClientRect();
      const ox = cx - r.left - r.width / 2, oy = cy - r.top - r.height / 2;
      const ns = Math.min(8, Math.max(1, s * f));
      x = ox - (ox - x) * (ns / s); y = oy - (oy - y) * (ns / s); s = ns; begrenze(); setze(false);
    };
    seite.addEventListener('wheel', ev => { ev.preventDefault(); if (ev.ctrlKey || ev.metaKey || s > 1 || Math.abs(ev.deltaY) < 40) zoomUm(Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.002)), ev.clientX, ev.clientY); }, { passive: false });
    seite.addEventListener('dblclick', ev => { if (s > 1) { s = 1; x = 0; y = 0; setze(true); } else { zoomUm(2.5, ev.clientX, ev.clientY); setze(true); } });
    const zeiger = new Map(); let start = null, wisch = null;
    seite.addEventListener('pointerdown', ev => {
      seite.setPointerCapture(ev.pointerId); zeiger.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (zeiger.size === 1) { start = { x: ev.clientX, y: ev.clientY, ox: x, oy: y, t: Date.now() }; wisch = null; }
      if (zeiger.size === 2) { const [a, b] = [...zeiger.values()]; start = { d: Math.hypot(a.x - b.x, a.y - b.y), s, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, ox: x, oy: y }; }
    });
    seite.addEventListener('pointermove', ev => {
      if (!zeiger.has(ev.pointerId)) return;
      zeiger.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (zeiger.size === 2 && start?.d) {
        const [a, b] = [...zeiger.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        const ns = Math.min(8, Math.max(1, start.s * d / start.d));
        const r = seite.getBoundingClientRect(); const ox = start.cx - r.left - r.width / 2, oy = start.cy - r.top - r.height / 2;
        x = ox - (ox - start.ox) * (ns / start.s); y = oy - (oy - start.oy) * (ns / start.s); s = ns; setze(false);
      } else if (zeiger.size === 1 && start && !start.d) {
        const dx = ev.clientX - start.x, dy = ev.clientY - start.y;
        if (s > 1) { x = start.ox + dx; y = start.oy + dy; setze(false); }
        else if (ev.pointerType !== 'mouse' || ev.buttons) {
          if (!wisch && Math.hypot(dx, dy) > 10) wisch = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
          if (wisch === 'h') { img.style.transition = 'none'; img.style.transform = `translateX(${dx}px)`; }
          if (wisch === 'v' && dy > 0) { img.style.transition = 'none'; img.style.transform = `translateY(${dy}px) scale(${1 - Math.min(dy, 300) / 1500})`; el.style.background = `rgba(11,11,13,${1 - Math.min(dy, 300) / 450})`; }
        }
      }
    });
    const ende = ev => {
      zeiger.delete(ev.pointerId);
      if (zeiger.size === 0 && start && !start.d && s <= 1) {
        const dx = ev.clientX - start.x, dy = ev.clientY - start.y, schnell = Date.now() - start.t < 300;
        if (wisch === 'h' && (Math.abs(dx) > 90 || (schnell && Math.abs(dx) > 40))) {
          const d = dx < 0 ? 1 : -1;
          if (dateien[i + d]) { img.style.transition = 'transform .18s ease, opacity .18s'; img.style.transform = `translateX(${dx < 0 ? -innerWidth : innerWidth}px)`; img.style.opacity = '0'; setTimeout(() => gehe(d), 170); return; }
        }
        if (wisch === 'v' && dy > 120) { zu(); return; }
        el.style.background = ''; img.style.transition = 'transform .2s ease'; img.style.transform = '';
      }
      if (zeiger.size === 0) { begrenze(); if (s === 1) setze(true); start = null; }
      if (zeiger.size === 1) { const [p] = [...zeiger.values()]; start = { x: p.x, y: p.y, ox: x, oy: y, t: Date.now() }; }
    };
    seite.addEventListener('pointerup', ende); seite.addEventListener('pointercancel', ende);
    return () => {};
  }

  // ---- Video / Audio ----
  function video(e) {
    const v = document.createElement('video');
    v.controls = true; v.playsInline = true; v.autoplay = true; v.preload = 'metadata';
    if (e.vorschau && !e.server) v.poster = D.vorschauUrl(e, 1024, true);
    v.src = D.inhaltUrl(e);
    v.onerror = () => nichtAnzeigbar(e, 'Dieses Videoformat kann der Browser nicht abspielen. Lade es herunter oder öffne es in Jellyfin.');
    const s = document.createElement('div'); s.className = 'seite'; s.style.position = 'absolute'; s.style.inset = '0'; s.append(v); buehne.append(s);
    return () => { v.pause(); v.removeAttribute('src'); v.load(); };
  }
  function audio(e) {
    const k = document.createElement('div'); k.className = 'audio-karte';
    k.innerHTML = `<div class="cover">${ik('musik')}</div><b>${esc(e.name.replace(/\.[^.]+$/, ''))}</b><audio controls autoplay preload="metadata"></audio>`;
    const au = $('audio', k); au.src = D.inhaltUrl(e);
    au.onended = () => { if (dateien[i + 1] && art(dateien[i + 1]) === 'audio') gehe(1); };
    buehne.append(k);
    return () => { au.pause(); au.removeAttribute('src'); au.load(); };
  }

  // ---- Text / Markdown / Code ----
  async function text(e) {
    const t = document.createElement('div'); t.className = 'text-ansicht';
    t.innerHTML = '<div class="mitte"><div class="laedt-ring"></div></div>';
    buehne.append(t);
    let { text: inhalt, etag } = await D.textLaden(e).catch(x => { A.fehlerMeldung(x); return { text: null }; });
    if (inhalt == null) { nichtAnzeigbar(e); return () => {}; }
    if (aktuelle() !== e) return () => {};
    const md = istMarkdown(e), code = istCode(e);
    let modus = !e.server && (opt.bearbeiten || (!md && !code)) ? 'bearbeiten' : 'lesen';
    opt.bearbeiten = false;
    const zeichnen = async () => {
      t.innerHTML = `<div class="t-leiste"><span class="status">${modus === 'bearbeiten' ? (ungespeichert ? 'Ungespeicherte Änderungen' : 'Bearbeiten · ' + (navigator.platform.includes('Mac') ? '⌘' : 'Strg') + ' S speichert') : (md ? 'Markdown' : code ? endung(e.name).toUpperCase() : 'Text')}</span>
        ${e.server ? '<span style="font-size:12px;color:var(--text-3)">Nur lesen (Server)</span>' : ''}${(md || code) && !e.server ? `<div class="segment"><button data-m="lesen" class="${modus === 'lesen' ? 'an' : ''}">Ansehen</button><button data-m="bearbeiten" class="${modus === 'bearbeiten' ? 'an' : ''}">Bearbeiten</button></div>` : ''}
        ${modus === 'bearbeiten' ? `<button class="knopf haupt" data-m="speichern" ${ungespeichert ? '' : 'disabled'} style="height:30px">${ik('speichern')}Sichern</button>` : ''}</div>`;
      if (modus === 'bearbeiten') {
        const ta = document.createElement('textarea'); ta.value = inhalt; ta.spellcheck = md || !code; t.append(ta);
        ta.oninput = () => { if (!ungespeichert) { ungespeichert = true; $('.status', t).textContent = 'Ungespeicherte Änderungen'; $('[data-m="speichern"]', t).disabled = false; } };
        ta.onkeydown = ev => {
          if (ev.key === 'Tab' && !ev.shiftKey) { ev.preventDefault(); const a = ta.selectionStart; ta.setRangeText(code ? '  ' : '\t', a, ta.selectionEnd, 'end'); ta.oninput(); }
        };
        setTimeout(() => ta.focus(), 50);
      } else {
        const l = document.createElement('div'); l.className = 'lesen';
        if (md) {
          const { marked } = await import('/lib/marked/marked.esm.js');
          l.innerHTML = `<div class="markdown">${marked.parse(inhalt, { gfm: true, breaks: false })}</div>`;
          l.querySelectorAll('a').forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
          l.querySelectorAll('img').forEach(im => { const s = im.getAttribute('src') || ''; if (!/^(https?:|data:)/.test(s)) im.src = D.inhaltUrl({ server: e.server, pfad: D.verbinde(D.elternPfad(e.pfad), s) }); });
        } else {
          const pre = document.createElement('pre'); const c = document.createElement('code'); c.textContent = inhalt; pre.append(c); l.append(pre);
          if (inhalt.length < 400000) {
            try {
              const hljs = (await import('/lib/hljs/highlight.min.js')).default;
              const sprache = { yml: 'yaml', htm: 'xml', html: 'xml', vue: 'xml', sh: 'bash', zsh: 'bash', mjs: 'javascript', cjs: 'javascript', py: 'python', rs: 'rust', kt: 'kotlin', md: 'markdown' }[endung(e.name)] || endung(e.name);
              const r = hljs.getLanguage(sprache) ? hljs.highlight(inhalt, { language: sprache }) : hljs.highlightAuto(inhalt);
              c.innerHTML = r.value; c.className = 'hljs';
            } catch {}
          }
        }
        t.append(l);
      }
      t.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
        if (b.dataset.m === 'speichern') return speichern();
        if (b.dataset.m === modus) return;
        if (modus === 'bearbeiten') inhalt = $('textarea', t).value;
        modus = b.dataset.m; zeichnen();
      });
    };
    const speichern = async () => {
      const ta = $('textarea', t); if (!ta) return;
      try {
        etag = await D.textSpeichern(e.pfad, ta.value, etag);
        inhalt = ta.value; ungespeichert = false;
        $('.status', t).textContent = 'Gesichert ✓'; $('[data-m="speichern"]', t).disabled = true;
        A.gespeichert();
      } catch (x) {
        if (x.status === 412) {
          if (await A.frage('Datei wurde woanders geändert', 'Seit dem Öffnen hat sich die Datei geändert (z. B. auf dem Mac). Trotzdem überschreiben? Der andere Stand bleibt als Version erhalten.', { ja: 'Überschreiben', gefahr: true })) {
            etag = null; return speichern();
          }
        } else A.fehlerMeldung(x);
      }
    };
    t._speichern = speichern;
    zeichnen();
    return () => {};
  }

  function nichtAnzeigbar(e, text) {
    buehne.innerHTML = '';
    const k = document.createElement('div'); k.className = 'nicht-anzeigbar';
    k.innerHTML = `<div class="symbol">${symbol(e)}</div><b style="font-size:17px">${esc(e.name)}</b><p>${esc(text || 'Für diese Datei gibt es keine Vorschau.')}</p>
      <button class="knopf haupt">${ik('runter')}Herunterladen (${esc(A.groesse(e.groesse))})</button>`;
    $('button', k).onclick = () => A.laden(e);
    buehne.append(k);
  }

  // ---- Bedienung ----
  function zu(ausVerlauf = false) {
    if (ungespeichert && !confirm('Ungespeicherte Änderungen verwerfen?')) { if (ausVerlauf) history.pushState({ wolkeBetrachter: 1 }, ''); return; }
    if (aufraeumen) { try { aufraeumen(); } catch {} }
    removeEventListener('keydown', taste, true); removeEventListener('popstate', zurueck);
    el.style.transition = 'opacity .15s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 150);
    offen = null;
    if (!ausVerlauf && history.state?.wolkeBetrachter) history.back();
  }
  const zurueck = () => zu(true);
  addEventListener('popstate', zurueck);
  function taste(ev) {
    if (document.querySelector('#schichten .schleier') || document.querySelector('.menue')) return;
    const inText = ev.target.closest?.('textarea, input');
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 's') { ev.preventDefault(); $('.text-ansicht', el)?._speichern?.(); return; }
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); if (inText) ev.target.blur(); else zu(); return; }
    if (inText) return;
    if (ev.key === 'ArrowRight' && !ev.target.closest?.('.pdf')) { ev.preventDefault(); gehe(1); }
    if (ev.key === 'ArrowLeft' && !ev.target.closest?.('.pdf')) { ev.preventDefault(); gehe(-1); }
    if (ev.key === 'f' && !aktuelle().server) knopf('fav');
    if (ev.key === ' ' && art(aktuelle()) === 'bild') { ev.preventDefault(); zu(); }
  }
  addEventListener('keydown', taste, true);
  async function knopf(b, ev) {
    const e = aktuelle();
    if (b === 'zu') return zu();
    if (b === 'vor') return gehe(1);
    if (b === 'zurueck') return gehe(-1);
    if (b === 'teilen') return A.teilen(e);
    if (b === 'laden') return A.laden(e);
    if (b === 'fav') { await A.favorit(e); $('[data-b="fav"] svg', el).style.cssText = e.fav ? 'fill:var(--gelb);stroke:var(--gelb)' : ''; return; }
    if (b === 'mehr') {
      const r = ev.currentTarget.getBoundingClientRect();
      if (e.server) return A.menue([
        { t: 'Informationen', ik: 'info', f: () => A.info(e) },
        { t: 'In Nextcloud kopieren …', ik: 'wolke', f: () => A.nachNextcloud(e) },
        { t: 'Pfad kopieren', ik: 'kopieren', f: () => A.pfadKopieren(e) },
        { t: 'In neuem Tab öffnen', ik: 'oeffnen', f: () => open(D.inhaltUrl(e), '_blank', 'noopener') },
      ], r.right - 230, r.bottom + 6);
      return A.menue([
        { t: 'Informationen', ik: 'info', f: () => A.info(e) },
        { t: 'Versionen …', ik: 'verlauf', f: () => A.versionen(e) },
        { t: 'In neuem Tab öffnen', ik: 'oeffnen', f: () => open(D.inhaltUrl(e), '_blank', 'noopener') },
        A.paperlessDa() && /pdf|bild/.test(art(e)) && { t: 'An Paperless senden', ik: 'paperless', f: () => A.paperless(e) },
        '-',
        { t: 'In den Papierkorb', ik: 'papierkorb', gefahr: true, f: async () => {
          if (await A.loeschen(e)) { dateien.splice(i, 1); if (!dateien.length) return zu(); i = Math.min(i, dateien.length - 1); zeigen(); }
        } },
      ], r.right - 230, r.bottom + 6);
    }
  }
  el.addEventListener('click', ev => { const b = ev.target.closest('[data-b]'); if (b) knopf(b.dataset.b, { currentTarget: b }); });
  buehne.addEventListener('click', ev => { if (ev.target === buehne && art(aktuelle()) !== 'pdf') zu(); });

  offen = { zu };
  zeigen();
}
