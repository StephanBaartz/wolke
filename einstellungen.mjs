// Einstellungen der Wolke: erst config.json (optional), dann Umgebungsvariablen (gewinnen).
// Alles außer der Nextcloud-Adresse ist optional. Fehlt Paperless/Immich, blendet die Oberfläche diese Extras aus.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
export const DATEN = process.env.WOLKE_DATEN || path.join(HIER, 'daten');
fs.mkdirSync(DATEN, { recursive: true, mode: 0o700 });

const CONFIG_DATEI = process.env.WOLKE_CONFIG || path.join(DATEN, 'config.json');
let datei = {};
try { datei = JSON.parse(fs.readFileSync(CONFIG_DATEI, 'utf8')); }
catch (e) { if (e.code !== 'ENOENT') { console.error(`config.json nicht lesbar (${CONFIG_DATEI}):`, e.message); process.exit(1); } }

const env = process.env;
const liste = s => String(s).split(',').map(x => x.trim()).filter(Boolean);
const jaNein = (s, vorgabe) => s == null || s === '' ? vorgabe : /^(1|ja|true|yes|on)$/i.test(String(s));
const ohneSchraegstrich = s => s ? String(s).replace(/\/+$/, '') : s;

const server = datei.server || {};
const FARBEN = ['#0a84ff', '#30b158', '#5e5ce6', '#ff375f', '#ff9f0a', '#bf5af2', '#8e8e93'];

export const CFG = {
  // Anzeigename des Servers (Anmeldeseite, Seitenleiste, Krümelpfad im Server-Reiter)
  name: env.WOLKE_NAME || datei.name || 'Meine Cloud',
  // Nextcloud-Adresse, unter der die Wolke Nextcloud erreicht (intern, z. B. http://127.0.0.1:8080 oder http://nextcloud)
  nextcloud: ohneSchraegstrich(env.WOLKE_NEXTCLOUD || datei.nextcloud),
  // Adresse der klassischen Nextcloud-Oberfläche für Menschen (Link in den Einstellungen); optional
  nextcloudLink: ohneSchraegstrich(env.WOLKE_NEXTCLOUD_LINK || datei.nextcloudLink || '') || null,
  port: +(env.PORT || env.WOLKE_PORT || datei.port || 8777),
  host: env.WOLKE_HOST || datei.host || '127.0.0.1',
  // Vorbelegter Benutzername auf der Anmeldeseite (leer = nichts vorbelegt)
  benutzerVorgabe: env.WOLKE_BENUTZER_VORGABE ?? datei.benutzerVorgabe ?? '',
  // Cookie nur über HTTPS (Standard). Nur für Tests über http://<IP> auf false setzen.
  cookieSicher: jaNein(env.WOLKE_COOKIE_SICHER, datei.cookieSicher ?? true),
  // Läuft die Wolke hinter einem Reverse-Proxy (Caddy, nginx, tailscale serve), der X-Forwarded-For setzt?
  hinterProxy: jaNein(env.WOLKE_HINTER_PROXY, datei.hinterProxy ?? true),
  // Wer die Wolke in einem iframe einbetten darf (zusätzlich zu 'self'), z. B. ein eigenes Dashboard
  frameAncestors: env.WOLKE_FRAME_ANCESTORS != null ? liste(env.WOLKE_FRAME_ANCESTORS) : (datei.frameAncestors || []),
  // Pfad, dessen freier Platz unter „Speicher“ angezeigt wird (Platte, auf der die Nextcloud-Daten liegen)
  datenPlatte: env.WOLKE_DATEN_PLATTE || datei.datenPlatte || '/',
  // Paperless-ngx (optional): interne API-Adresse + Token, Link für Menschen
  paperless: ohneSchraegstrich(env.WOLKE_PAPERLESS || datei.paperless || '') || null,
  paperlessToken: env.WOLKE_PAPERLESS_TOKEN || datei.paperlessToken || null,
  paperlessUrl: ohneSchraegstrich(env.WOLKE_PAPERLESS_LINK || datei.paperlessUrl || '') || null,
  // Immich (optional): nur ein Link in der Fotos-Ansicht
  immichUrl: ohneSchraegstrich(env.WOLKE_IMMICH_LINK || datei.immichUrl || '') || null,
  // Ablage-Kurzwahl: Ordner in der obersten Ebene, die als farbige Bereiche erscheinen. [] blendet sie aus.
  ablage: datei.ablage || (env.WOLKE_ABLAGE != null ? liste(env.WOLKE_ABLAGE).map((n, i) => [n, FARBEN[i % FARBEN.length]]) : [
    ['Arbeit', '#0a84ff'], ['Finanzen', '#30b158'], ['Verträge & Versicherungen', '#5e5ce6'], ['Gesundheit', '#ff375f'],
    ['Persönliches', '#ff9f0a'], ['Bilder & Medien', '#bf5af2'], ['_Zu prüfen', '#8e8e93'],
  ]),
  // Server-Reiter: Dateien des Rechners ansehen (NUR LESEN). Standard: aus.
  server: {
    aktiv: jaNein(env.WOLKE_SERVER, server.aktiv ?? false),
    // Nur diese Nextcloud-Benutzer sehen den Server-Reiter. Leer = alle, die sich anmelden können.
    benutzer: env.WOLKE_SERVER_BENUTZER != null ? liste(env.WOLKE_SERVER_BENUTZER) : (server.benutzer || []),
    // Nur innerhalb dieser Ordner darf gelesen werden (Docker: die eingebundenen :ro-Ordner)
    wurzeln: (env.WOLKE_SERVER_WURZELN != null ? liste(env.WOLKE_SERVER_WURZELN) : (server.wurzeln || ['/'])).map(p => path.posix.normalize(p).replace(/(.)\/$/, '$1')),
    // Startordner für die Suche, wenn man in „Wo liegt was“ sucht
    suchStart: env.WOLKE_SERVER_SUCHSTART || server.suchStart || null,
    // Kurzwahl in der Seitenleiste: [Pfad, Titel, Symbol]
    schnellorte: server.schnellorte || null,
    // „Wo liegt was“: Gruppen mit [Pfad, Titel, Beschreibung]
    orte: server.orte || null,
    // Anzeigenamen für Einhängepunkte: { "/": "System-SSD", "/mnt/daten": "Datenplatte" }
    plattenNamen: server.plattenNamen || { '/': 'System' },
    // Ordner, die nie per du gemessen oder durchsucht werden (z. B. riesige Datenbanken)
    nieMessen: server.nieMessen || [],
    // Ordner, deren Größe auf der Übersicht nicht automatisch gemessen wird (z. B. große Sicherungsplatten)
    nichtAutoMessen: server.nichtAutoMessen || ['/'],
  },
};

// Sinnvolle Vorgaben für den Server-Reiter aus den Wurzeln ableiten
{
  const s = CFG.server;
  const symbolFuer = i => ['ordner', 'bildschirm', 'wiederherstellen', 'einstellungen', 'datei'][i % 5];
  if (!s.schnellorte) s.schnellorte = s.wurzeln.map((p, i) => [p, p === '/' ? 'Wurzel (/)' : path.posix.basename(p), symbolFuer(i)]);
  if (!s.orte) s.orte = [{ gruppe: 'Freigegebene Ordner', orte: s.wurzeln.map(p => [p, p === '/' ? 'Wurzel' : path.posix.basename(p), '']) }];
  if (!s.suchStart) s.suchStart = s.wurzeln[0];
}

if (!CFG.nextcloud) {
  console.error('Fehlende Einstellung: Nextcloud-Adresse. Setze WOLKE_NEXTCLOUD (z. B. http://127.0.0.1:8080) oder "nextcloud" in config.json.');
  process.exit(1);
}

export function darfServer(user) {
  const s = CFG.server;
  return s.aktiv && (!s.benutzer.length || s.benutzer.includes(user));
}
