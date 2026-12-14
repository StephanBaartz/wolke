// Linien-Symbole (eigene Zeichnung im Stil von Lucide/SF Symbols) und Dateityp-Symbole.
const P = {
  haus: '<path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-5.5h-6v5.5H5.5A1.5 1.5 0 0 1 4 19z"/>',
  seitenpanel: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M14.5 4.5v15"/>',
  stapel: '<path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8z"/><path d="m3.5 12 8.5 4.5 8.5-4.5"/><path d="m3.5 16 8.5 4.5 8.5-4.5"/>',
  funke: '<path d="M12 3.5c.6 3.9 2.6 5.9 6.5 6.5-3.9.6-5.9 2.6-6.5 6.5-.6-3.9-2.6-5.9-6.5-6.5 3.9-.6 5.9-2.6 6.5-6.5z"/><path d="M18.5 15.5c.3 1.6 1 2.3 2.5 2.5-1.5.3-2.2 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.2 2.2-.9 2.5-2.5z"/>',
  kamera: '<path d="M4 8.5A2 2 0 0 1 6 6.5h1.8L9.3 4.5h5.4l1.5 2H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.5"/>',
  ordner: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6l2 2h7.4A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>',
  uhr: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  stern: '<path d="m12 3.5 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  teilen: '<circle cx="17.5" cy="6" r="2.5"/><circle cx="6.5" cy="12" r="2.5"/><circle cx="17.5" cy="18" r="2.5"/><path d="m8.7 10.8 6.6-3.6M8.7 13.2l6.6 3.6"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.3 1.3"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.3-1.3"/>',
  foto: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m21 15.5-4.5-4.5L7 20.5"/>',
  papierkorb: '<path d="M4.5 7h15M9.5 7V5.2c0-.7.5-1.2 1.2-1.2h2.6c.7 0 1.2.5 1.2 1.2V7M6.5 7l.8 11.2A2 2 0 0 0 9.3 20h5.4a2 2 0 0 0 2-1.8L17.5 7"/><path d="M10.2 11v5M13.8 11v5"/>',
  suche: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  hoch: '<path d="M12 16V4.5M7 9l5-5 5 5"/><path d="M4.5 15v2.5A2.5 2.5 0 0 0 7 20h10a2.5 2.5 0 0 0 2.5-2.5V15"/>',
  runter: '<path d="M12 4v11.5M7 11l5 5 5-5"/><path d="M4.5 15v2.5A2.5 2.5 0 0 0 7 20h10a2.5 2.5 0 0 0 2.5-2.5V15"/>',
  raster: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
  liste: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r=".9" fill="currentColor"/><circle cx="4.8" cy="12" r=".9" fill="currentColor"/><circle cx="4.8" cy="17.5" r=".9" fill="currentColor"/>',
  sortieren: '<path d="M7 4.5v15M3.8 16.3 7 19.5l3.2-3.2M17 19.5v-15M13.8 7.7 17 4.5l3.2 3.2"/>',
  mehr: '<circle cx="5.5" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  zu: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  links: '<path d="m15 5-7 7 7 7"/>',
  rechts: '<path d="m9 5 7 7-7 7"/>',
  stift: '<path d="M4 20h4l10.3-10.3a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="m13.5 8.5 3 3"/>',
  verschieben: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6l2 2h7.4A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="M9 13.5h6M12.5 11l2.5 2.5-2.5 2.5"/>',
  kopieren: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5"/><path d="M15.5 8.5V6.5A2.5 2.5 0 0 0 13 4H6.5A2.5 2.5 0 0 0 4 6.5V13a2.5 2.5 0 0 0 2.5 2.5h2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
  verlauf: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4.5V8.5h4"/><path d="M12 8v4.3l2.8 1.7"/>',
  wiederherstellen: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/>',
  ordnerPlus: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6l2 2h7.4A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="M12 10.5v6M9 13.5h6"/>',
  dateiPlus: '<path d="M14 3.5H7.5A2.5 2.5 0 0 0 5 6v12a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 18V8.5z"/><path d="M14 3.5v5h5M12 11.5v6M9 14.5h6"/>',
  datei: '<path d="M14 3.5H7.5A2.5 2.5 0 0 0 5 6v12a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 18V8.5z"/><path d="M14 3.5v5h5"/>',
  ordnerHoch: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6l2 2h7.4A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="M12 17v-6M9.5 13.5 12 11l2.5 2.5"/>',
  abmelden: '<path d="M14.5 4.5h2.5A2.5 2.5 0 0 1 19.5 7v10a2.5 2.5 0 0 1-2.5 2.5h-2.5"/><path d="M10 16.5 5.5 12 10 7.5M5.5 12h10"/>',
  sonne: '<circle cx="12" cy="12" r="3.8"/><path d="M12 2.8v1.8M12 19.4v1.8M2.8 12h1.8M19.4 12h1.8M5.5 5.5l1.3 1.3M17.2 17.2l1.3 1.3M5.5 18.5l1.3-1.3M17.2 6.8l1.3-1.3"/>',
  mond: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  bildschirm: '<rect x="3" y="4.5" width="18" height="12" rx="2.5"/><path d="M9 20h6M12 16.5V20"/>',
  haken: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  schloss: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  kalender: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  auge: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  hochladen2: '<path d="M7.5 18.5a5 5 0 0 1-.9-9.9 6.5 6.5 0 0 1 12.5 1.5 4.3 4.3 0 0 1-1.1 8.4"/><path d="M12 20v-7.5M9 15l3-3 3 3"/>',
  wolke: '<path d="M7.5 19a5 5 0 0 1-.9-9.92A6.5 6.5 0 0 1 19.1 9.6 4.75 4.75 0 0 1 18 19H7.5Z"/>',
  ausschneiden: '<circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/><path d="m8.3 15.7 9.2-11.2M15.7 15.7 6.5 4.5"/>',
  einfuegen: '<rect x="5" y="4.5" width="14" height="16" rx="2.5"/><path d="M9 4.5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v.5M9 11h6M9 15h4"/>',
  paperless: '<path d="M6 20.5V6A2.5 2.5 0 0 1 8.5 3.5h7A2.5 2.5 0 0 1 18 6v14.5l-3-2-3 2-3-2z"/><path d="M9.5 8.5h5M9.5 12h5"/>',
  oeffnen: '<path d="M14 4.5h5.5V10M19.5 4.5 11 13M18 14v3.5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 4 17.5v-9A2.5 2.5 0 0 1 6.5 6H10"/>',
  zoomPlus: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2M11 8.5v5M8.5 11h5"/>',
  zoomMinus: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2M8.5 11h5"/>',
  breite: '<path d="M4 12h16M7.5 8.5 4 12l3.5 3.5M16.5 8.5 20 12l-3.5 3.5"/>',
  drehen: '<path d="M20 12a8 8 0 1 1-2.3-5.7L20 8.5"/><path d="M20 4v4.5h-4.5"/>',
  speichern: '<path d="M5 5.5A1.5 1.5 0 0 1 6.5 4h9.4L20 8.1v10.4a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 5 18.5z"/><path d="M8.5 4v4.5h6V4M8 20v-6h8v6"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  musik: '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  warnung: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.1"/>',
  mehrAuswahl: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12.5 3 3 5.5-6"/>',
  einstellungen: '<circle cx="12" cy="12" r="3"/><path d="M19.4 14.6a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.2a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7h-.2a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.2-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 .9-1.5V3.5a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.7-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5.9h.2a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  mehrMenue: '<circle cx="12" cy="12" r="8.5"/><circle cx="8" cy="12" r=".9" fill="currentColor"/><circle cx="12" cy="12" r=".9" fill="currentColor"/><circle cx="16" cy="12" r=".9" fill="currentColor"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/>',
};
export function ik(name, kl = '') {
  return `<svg class="i ${kl}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.datei}</svg>`;
}

// ---------- Dateitypen ----------
const ENDUNGEN = {
  bild: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif', 'bmp', 'tif', 'tiff', 'svg', 'avif', 'raw', 'dng', 'cr2', 'nef', 'arw'],
  video: ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi', '3gp'],
  audio: ['mp3', 'm4a', 'aac', 'wav', 'flac', 'ogg', 'opus', 'aiff'],
  pdf: ['pdf'],
  text: ['txt', 'md', 'markdown', 'log', 'csv', 'tsv', 'json', 'xml', 'yml', 'yaml', 'ini', 'conf', 'cfg', 'toml', 'env', 'sh', 'bash', 'zsh',
    'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'h', 'cpp', 'hpp', 'cs', 'php', 'html', 'htm',
    'css', 'scss', 'less', 'sql', 'tex', 'bib', 'srt', 'vtt', 'service', 'gitignore', 'dockerfile', 'lua', 'r', 'pl', 'vue', 'svelte'],
  tabelle: ['xls', 'xlsx', 'ods', 'numbers'],
  dokument: ['doc', 'docx', 'odt', 'pages', 'rtf'],
  praesentation: ['ppt', 'pptx', 'odp', 'key'],
  archiv: ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'dmg', 'iso'],
};
const ART = {};
for (const [k, l] of Object.entries(ENDUNGEN)) for (const e of l) ART[e] = k;
export function endung(name) {
  const n = name.toLowerCase(); const i = n.lastIndexOf('.');
  return i > 0 ? n.slice(i + 1) : (n === 'dockerfile' ? 'dockerfile' : '');
}
export function art(e) {
  if (e.ordner) return 'ordner';
  const x = endung(e.name);
  if (ART[x]) return ART[x];
  const m = e.mime || '';
  if (m.startsWith('image/')) return 'bild';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  if (m.startsWith('text/')) return 'text';
  return 'sonst';
}
const FARBEN = {
  bild: ['#ff9f0a', 'BILD'], video: ['#bf5af2', 'VIDEO'], audio: ['#ff375f', 'AUDIO'], pdf: ['#ff453a', 'PDF'],
  text: ['#8e8e93', 'TXT'], tabelle: ['#30b158', 'XLS'], dokument: ['#2f7cf6', 'DOC'], praesentation: ['#ff8a00', 'PPT'],
  archiv: ['#a2845e', 'ZIP'], sonst: ['#8e8e93', ''],
};
const CODE = new Set(['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'h', 'cpp', 'hpp', 'cs', 'php', 'html', 'htm', 'css', 'scss', 'sql', 'sh', 'bash', 'json', 'yml', 'yaml', 'xml', 'lua', 'vue']);

export function ordnerSvg(besonders = '') {
  const id = 'o' + Math.random().toString(36).slice(2, 7);
  const zeichen = besonders ? `<g transform="translate(24 27)" fill="none" stroke="rgba(255,255,255,.92)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${besonders}</g>` : '';
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--ordner-c)"/><stop offset="1" stop-color="var(--ordner-b)"/></linearGradient><linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--ordner-a)"/><stop offset="1" stop-color="var(--ordner-b)"/></linearGradient></defs>
  <path d="M4 12.5A3.5 3.5 0 0 1 7.5 9h10.2c1 0 1.9.4 2.6 1.1l2.2 2.4h18A3.5 3.5 0 0 1 44 16v3H4z" fill="url(#${id}b)" opacity=".75"/>
  <rect x="4" y="15" width="40" height="26" rx="3.8" fill="url(#${id}a)"/><rect x="4" y="15" width="40" height="1.2" rx=".6" fill="rgba(255,255,255,.35)"/>${zeichen}</svg>`;
}
const ORDNER_ZEICHEN = {
  'Arbeit': '<rect x="-6" y="-3.5" width="12" height="8" rx="1.5"/><path d="M-2.5-3.5v-1.5h5v1.5"/>',
  'Finanzen': '<path d="M3.5-4.2a5 5 0 1 0 0 8.4M-6.5-1h7M-6.5 1.8h7"/>',
  'Gesundheit': '<path d="M0 5.5s-6-3.5-6-7.3A3.2 3.2 0 0 1 0-3.6a3.2 3.2 0 0 1 6 1.8C6 2 0 5.5 0 5.5z"/>',
  'Verträge & Versicherungen': '<path d="M0-5.5 5.5-3.5v3.2C5.5 3 3 5 0 6c-3-1-5.5-3-5.5-6.3v-3.2z"/>',
  'Persönliches': '<circle cx="0" cy="-2.2" r="2.6"/><path d="M-5 5.5a5 5 0 0 1 10 0"/>',
  'Bilder & Medien': '<rect x="-6" y="-4.5" width="12" height="9" rx="1.8"/><path d="m-6 3 3.5-3 5 4.5M2.5 2l1.5-1.5L6 2.5"/>',
  'Photos': '<rect x="-6" y="-4.5" width="12" height="9" rx="1.8"/><path d="m-6 3 3.5-3 5 4.5M2.5 2l1.5-1.5L6 2.5"/>',
  'Musik': '<path d="M-2 4.5V-4.5l6.5-1.3V3.2"/><circle cx="-3.6" cy="4.5" r="1.6"/><circle cx="2.9" cy="3.2" r="1.6"/>',
  'Tresor (vertraulich)': '<rect x="-4.5" y="-1" width="9" height="7" rx="1.5"/><path d="M-2.5-1v-2a2.5 2.5 0 0 1 5 0v2"/>',
  'Programmierung': '<path d="m-2.5-3.5-4 3.5 4 3.5M2.5-3.5l4 3.5-4 3.5"/>',
  'Bücher & Skripte': '<path d="M-6-4.5h4.5A1.5 1.5 0 0 1 0-3v8.5a1.5 1.5 0 0 0-1.5-1.5H-6zM6-4.5H1.5A1.5 1.5 0 0 0 0-3v8.5A1.5 1.5 0 0 1 1.5 4H6z"/>',
  'Notizen': '<path d="M-4.5-5h9v10h-9zM-2.5-2h5M-2.5 1h3.5"/>',
  '_Zu prüfen': '<circle cx="0" cy="0" r="5.2"/><path d="M0-2.5v3M0 2.6v.1"/>',
};
export function symbol(e, groesse = '') {
  const a = art(e);
  if (a === 'ordner') return ordnerSvg(ORDNER_ZEICHEN[e.name] || (e.geteilt ? '<circle cx="-2.5" cy="-1.5" r="2"/><path d="M-6.5 5a4 4 0 0 1 8 0M3 -3.5a2 2 0 1 1 0 4M4.5 5a3.5 3.5 0 0 0-1.5-3"/>' : ''));
  const ext = endung(e.name);
  let [farbe, label] = FARBEN[a] || FARBEN.sonst;
  if (a === 'text' && CODE.has(ext)) farbe = '#5e5ce6';
  if (a === 'text' && (ext === 'md' || ext === 'markdown')) farbe = '#0a84ff';
  label = (ext && ext.length <= 4 ? ext : label).toUpperCase();
  const fs = label.length > 3 ? 7.2 : 8.4;
  return `<svg viewBox="0 0 48 48" aria-hidden="true">
  <path d="M12 4h17l11 11v26a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" fill="var(--flaeche)" stroke="var(--linie-stark)" stroke-width="1.2"/>
  <path d="M29 4v8a3 3 0 0 0 3 3h8" fill="var(--schweben)" stroke="var(--linie-stark)" stroke-width="1.2" stroke-linejoin="round"/>
  ${label ? `<rect x="6" y="26" width="${label.length > 3 ? 30 : 26}" height="12" rx="3" fill="${farbe}"/><text x="${6 + (label.length > 3 ? 15 : 13)}" y="34.6" text-anchor="middle" font-family="-apple-system,Inter Wolke,sans-serif" font-weight="700" font-size="${fs}" fill="#fff" letter-spacing=".3">${label}</text>`
    : `<path d="M16 22h16M16 27h16M16 32h10" stroke="var(--text-3)" stroke-width="1.6" stroke-linecap="round"/>`}
  </svg>`;
}
export function istTextartig(e) { return art(e) === 'text' || (e.mime || '').startsWith('text/'); }
export function istCode(e) { return CODE.has(endung(e.name)); }
export function istMarkdown(e) { const x = endung(e.name); return x === 'md' || x === 'markdown'; }
