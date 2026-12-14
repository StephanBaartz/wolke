// PDF-Betrachter mit pdf.js (lokal ausgeliefert): Seiten nach Bedarf zeichnen, Zoom, Seitensprung, Suche.
import { ik } from './symbole.js';
const $ = (s, w = document) => w.querySelector(s);
let pdfjs = null;

export async function pdfAnsicht(buehne, url, A) {
  if (!pdfjs) {
    pdfjs = await import('/lib/pdfjs/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '/lib/pdfjs/pdf.worker.min.mjs';
  }
  const w = document.createElement('div'); w.className = 'pdf';
  w.innerHTML = `<div class="pdf-leiste">
      <div class="seiten"><input type="text" inputmode="numeric" value="1" aria-label="Seite"><span>von <b>…</b></span></div>
      <span class="trennstrich"></span>
      <button class="ik klein" data-p="aus" title="Verkleinern (−)">${ik('zoomMinus')}</button>
      <span class="zoom">100 %</span>
      <button class="ik klein" data-p="ein" title="Vergrößern (+)">${ik('zoomPlus')}</button>
      <button class="ik klein" data-p="breite" title="Seitenbreite">${ik('breite')}</button>
      <span class="trennstrich"></span>
      <label class="pdf-suche">${ik('suche')}<input type="search" placeholder="Suchen" aria-label="Im PDF suchen"><small></small></label>
    </div><div class="pdf-seiten" tabindex="0"><div class="mitte"><div class="laedt-ring"></div></div></div>`;
  buehne.append(w);
  const seitenEl = $('.pdf-seiten', w);
  let doc;
  try {
    doc = await pdfjs.getDocument({
      url, withCredentials: true, httpHeaders: { 'X-Wolke': '1' }, rangeChunkSize: 524288, disableAutoFetch: true,
      cMapUrl: '/lib/pdfjs-cmaps/', cMapPacked: true, standardFontDataUrl: '/lib/pdfjs-fonts/', isEvalSupported: false,
    }).promise;
  } catch (e) {
    seitenEl.innerHTML = `<div class="leer"><h2>PDF lässt sich nicht öffnen</h2><p>${e?.name === 'PasswordException' ? 'Das PDF ist mit einem Passwort geschützt.' : 'Die Datei ist beschädigt oder kein gültiges PDF.'}</p></div>`;
    return () => {};
  }
  $('.seiten b', w).textContent = doc.numPages;
  const erste = await doc.getPage(1);
  const basis = erste.getViewport({ scale: 1 });
  let modusBreite = true, skala = 1;
  const breiteSkala = () => Math.min(1.45, (seitenEl.clientWidth - 32) / basis.width);
  skala = breiteSkala();
  const dpr = Math.min(2, devicePixelRatio || 1);
  seitenEl.innerHTML = '';
  const seiten = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const d = document.createElement('div'); d.className = 'pdf-seite'; d.dataset.n = n;
    d.innerHTML = `<span class="nr">${n}</span>`;
    seiten.push({ el: d, w: basis.width, h: basis.height, gezeichnet: 0, task: null, seite: n === 1 ? erste : null });
    seitenEl.append(d);
  }
  const masse = () => seiten.forEach(s => { s.el.style.width = s.w * skala + 'px'; s.el.style.height = s.h * skala + 'px'; });
  masse();
  $('.zoom', w).textContent = Math.round(skala * 100) + ' %';

  async function zeichne(s) {
    if (s.gezeichnet === skala || s.task) return;
    const n = +s.el.dataset.n;
    s.seite = s.seite || await doc.getPage(n);
    const vp = s.seite.getViewport({ scale: 1 });
    if (vp.width !== s.w || vp.height !== s.h) { s.w = vp.width; s.h = vp.height; s.el.style.width = s.w * skala + 'px'; s.el.style.height = s.h * skala + 'px'; }
    const v = s.seite.getViewport({ scale: skala * dpr });
    const c = document.createElement('canvas'); c.width = Math.floor(v.width); c.height = Math.floor(v.height);
    const sk = skala;
    s.task = s.seite.render({ canvasContext: c.getContext('2d'), viewport: v });
    try { await s.task.promise; } catch { s.task = null; return; }
    s.task = null;
    if (sk !== skala) return zeichne(s);
    s.el.querySelector('canvas')?.remove(); s.el.prepend(c); s.gezeichnet = sk;
    trefferZeichnen(s);
  }
  const io = new IntersectionObserver(eintr => { for (const x of eintr) if (x.isIntersecting) zeichne(seiten[+x.target.dataset.n - 1]); }, { root: seitenEl, rootMargin: '600px 0px' });
  seiten.forEach(s => io.observe(s.el));

  const zoom = (neu, breite = false) => {
    const mitte = (seitenEl.scrollTop + seitenEl.clientHeight / 2) / seitenEl.scrollHeight;
    modusBreite = breite; skala = Math.max(0.25, Math.min(5, neu));
    masse(); $('.zoom', w).textContent = Math.round(skala * 100) + ' %';
    seitenEl.scrollTop = mitte * seitenEl.scrollHeight - seitenEl.clientHeight / 2;
    seiten.forEach(s => { if (s.gezeichnet && s.gezeichnet !== skala) { const c = s.el.querySelector('canvas'); if (c) { /* CSS skaliert bis neu gezeichnet */ } } });
    clearTimeout(zoom.t); zoom.t = setTimeout(() => {
      const r = seitenEl.getBoundingClientRect();
      seiten.forEach(s => { const b = s.el.getBoundingClientRect(); if (b.bottom > r.top - 600 && b.top < r.bottom + 600) zeichne(s); else if (s.gezeichnet) { s.gezeichnet = 0; s.el.querySelector('canvas')?.remove(); } });
    }, 120);
  };
  $('[data-p="ein"]', w).onclick = () => zoom(skala * 1.2);
  $('[data-p="aus"]', w).onclick = () => zoom(skala / 1.2);
  $('[data-p="breite"]', w).onclick = () => zoom(breiteSkala(), true);
  seitenEl.addEventListener('wheel', ev => { if (ev.ctrlKey || ev.metaKey) { ev.preventDefault(); zoom(skala * Math.exp(-ev.deltaY * 0.01)); } }, { passive: false });
  const ro = new ResizeObserver(() => { if (modusBreite && Math.abs(breiteSkala() - skala) > 0.01) zoom(breiteSkala(), true); });
  ro.observe(seitenEl);
  // Pinch-Zoom auf dem Handy
  let pinch = null;
  seitenEl.addEventListener('touchstart', ev => { if (ev.touches.length === 2) pinch = { d: Math.hypot(ev.touches[0].clientX - ev.touches[1].clientX, ev.touches[0].clientY - ev.touches[1].clientY), s: skala }; }, { passive: true });
  seitenEl.addEventListener('touchmove', ev => {
    if (pinch && ev.touches.length === 2) {
      ev.preventDefault();
      const d = Math.hypot(ev.touches[0].clientX - ev.touches[1].clientX, ev.touches[0].clientY - ev.touches[1].clientY);
      const f = d / pinch.d; seitenEl.style.transformOrigin = '50% 50%'; seitenEl.style.transform = `scale(${f})`; pinch.f = f;
    }
  }, { passive: false });
  seitenEl.addEventListener('touchend', () => { if (pinch) { seitenEl.style.transform = ''; if (pinch.f) zoom(pinch.s * pinch.f); pinch = null; } });

  // Seitenanzeige
  const seiteIn = $('.seiten input', w);
  seitenEl.addEventListener('scroll', () => {
    const mitte = seitenEl.scrollTop + seitenEl.clientHeight / 3;
    let n = 1; for (const s of seiten) { if (s.el.offsetTop <= mitte) n = +s.el.dataset.n; else break; }
    if (document.activeElement !== seiteIn) seiteIn.value = n;
  }, { passive: true });
  const springe = n => { n = Math.max(1, Math.min(doc.numPages, n)); seitenEl.scrollTo({ top: seiten[n - 1].el.offsetTop - 12 }); seiteIn.value = n; };
  seiteIn.onchange = () => springe(parseInt(seiteIn.value) || 1);
  seiteIn.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); springe(parseInt(seiteIn.value) || 1); seiteIn.blur(); } };

  // Suche
  const texte = new Map();
  async function seitenText(n) {
    if (texte.has(n)) return texte.get(n);
    const s = seiten[n - 1]; s.seite = s.seite || await doc.getPage(n);
    const tc = await s.seite.getTextContent();
    const r = tc.items.filter(x => x.str != null);
    texte.set(n, r); return r;
  }
  let treffer = [], aktuell = -1, suchNr = 0;
  const norm = t => t.toLocaleLowerCase('de');
  async function suche(q) {
    const nr = ++suchNr;
    treffer = []; aktuell = -1; seiten.forEach(trefferZeichnen);
    const klein = $('.pdf-suche small', w);
    if (!q) { klein.textContent = ''; return; }
    klein.textContent = '…';
    const nq = norm(q);
    for (let n = 1; n <= doc.numPages; n++) {
      const items = await seitenText(n);
      if (nr !== suchNr) return;
      items.forEach((it, k) => {
        const t = norm(it.str); let p = t.indexOf(nq);
        while (p >= 0) { treffer.push({ n, k, p, l: nq.length }); p = t.indexOf(nq, p + 1); }
      });
      if (n % 10 === 0) klein.textContent = treffer.length ? `${treffer.length}…` : '…';
    }
    klein.textContent = treffer.length ? `0/${treffer.length}` : 'keine';
    seiten.forEach(trefferZeichnen);
    if (treffer.length) naechster(1);
  }
  function naechster(d) {
    if (!treffer.length) return;
    aktuell = (aktuell + d + treffer.length) % treffer.length;
    $('.pdf-suche small', w).textContent = `${aktuell + 1}/${treffer.length}`;
    const t = treffer[aktuell];
    seiten.forEach(trefferZeichnen);
    const s = seiten[t.n - 1];
    const box = s.el.querySelector('.treffer.aktuell');
    if (box) seitenEl.scrollTo({ top: s.el.offsetTop + box.offsetTop - seitenEl.clientHeight / 3, behavior: 'smooth' });
    else seitenEl.scrollTo({ top: s.el.offsetTop - 12 });
  }
  function trefferZeichnen(s) {
    s.el.querySelectorAll('.treffer').forEach(x => x.remove());
    const n = +s.el.dataset.n; const items = texte.get(n); if (!items) return;
    const vp = (s.seite || erste).getViewport({ scale: skala });
    treffer.forEach((t, idx) => {
      if (t.n !== n) return;
      const it = items[t.k];
      const [a, b, c, d, e, f] = pdfjs.Util.transform(vp.transform, it.transform);
      const hoehe = Math.hypot(c, d) || Math.hypot(a, b);
      const breite = it.width * skala;
      const len = Math.max(1, it.str.length);
      const div = document.createElement('div'); div.className = 'treffer' + (idx === aktuell ? ' aktuell' : '');
      div.style.left = e + breite * (t.p / len) + 'px';
      div.style.top = f - hoehe + 'px';
      div.style.width = Math.max(4, breite * (t.l / len)) + 'px';
      div.style.height = hoehe * 1.15 + 'px';
      s.el.append(div);
    });
  }
  const suchIn = $('.pdf-suche input', w);
  let st = null;
  suchIn.oninput = () => { clearTimeout(st); st = setTimeout(() => suche(suchIn.value.trim()), 350); };
  suchIn.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); if (treffer.length) naechster(ev.shiftKey ? -1 : 1); else suche(suchIn.value.trim()); } };

  const taste = ev => {
    if (ev.target === suchIn || ev.target === seiteIn) return;
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'f') { ev.preventDefault(); suchIn.focus(); suchIn.select(); }
    else if (ev.key === '+' || ev.key === '=') { ev.preventDefault(); zoom(skala * 1.2); }
    else if (ev.key === '-') { ev.preventDefault(); zoom(skala / 1.2); }
    else if (ev.key === '0') { zoom(breiteSkala(), true); }
    else if (ev.key === 'PageDown' || ev.key === 'ArrowRight') { ev.preventDefault(); springe((parseInt(seiteIn.value) || 1) + 1); }
    else if (ev.key === 'PageUp' || ev.key === 'ArrowLeft') { ev.preventDefault(); springe((parseInt(seiteIn.value) || 1) - 1); }
  };
  addEventListener('keydown', taste);
  seitenEl.focus({ preventScroll: true });
  return () => { removeEventListener('keydown', taste); io.disconnect(); ro.disconnect(); doc.destroy(); };
}
