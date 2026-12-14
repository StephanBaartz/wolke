# Wolke

Eine eigene, schnelle Oberfläche für **Nextcloud** – zum Ansehen, Ordnen und Teilen deiner Dateien im Browser und als App auf dem Handy (PWA).
Nextcloud bleibt der Speicher: Die Wolke spricht nur über WebDAV/OCS mit deiner Nextcloud. Sync-Programm am Rechner, Handy-App und die normale Nextcloud-Oberfläche funktionieren weiter wie bisher.

![Startseite „Heute“](docs/heute.png)

| Ordner als Galerie | Server-Reiter (nur lesen) | Fotos am Handy |
|---|---|---|
| ![Dateien](docs/dateien.png) | ![Server](docs/server.png) | ![Fotos am Handy](docs/handy-fotos.png) |

*(Bilder aus einer Test-Nextcloud mit Beispieldateien.)*

## Was sie kann

- **Heute**: zuletzt geänderte Dateien, deine Bereiche, Schnellzugriffe
- **Dateien** als Galerie, Zeitstrahl, Stapel oder Liste; Ziehen & Ablegen, Hochladen, Umbenennen, Verschieben, Papierkorb
- **Fotos**: alle Bilder und Videos nach Monat, Großansicht mit Wischen
- **Vorschau** für Bilder, Videos, Audio, PDF (mit Suche), Markdown, Text und Code
- **Teilen**: Links mit Passwort, Ablaufdatum, nur Ansicht/Hochladen
- **Suche und Befehlsleiste** (Strg/⌘ + K), Favoriten, ZIP-Download
- **Ablage-Kurzwahl**: feste Ordner in der obersten Ebene als farbige Bereiche (einstellbar)
- **Hell/Dunkel**, als App auf dem Startbildschirm installierbar
- **Optional**:
  - *Server-Reiter* – ausgewählte Ordner des Rechners ansehen, **nur lesen**, mit Ordnergrößen, Suche und „In Nextcloud kopieren“
  - *Paperless-ngx* – Knopf „An Paperless senden“ bei PDFs und Bildern
  - *Immich* – Link zur Foto-Mediathek in der Fotos-Ansicht

  Ist etwas davon nicht eingestellt, wird es einfach ausgeblendet.

Kein Build-Schritt, keine Datenbank: ein kleiner Node-Server (`server.mjs`) plus statische Dateien in `public/`.

## Voraussetzungen

- Eine laufende **Nextcloud** (getestet mit Nextcloud 35; ZIP-Download braucht mindestens Version 30), erreichbar per WebDAV
- **Docker** mit Compose – oder **Node.js 20+** für den Weg ohne Docker
- **HTTPS** davor: z. B. [Caddy](https://caddyserver.com/), nginx oder [Tailscale](https://tailscale.com/) (`tailscale serve`). Die Anmeldung setzt ein Cookie, das nur über HTTPS gesendet wird.

> **Nicht offen ins Internet stellen.** Am besten nur im eigenen Netz oder über Tailscale/WireGuard erreichbar machen. Die Wolke hat eine Sperre gegen Passwort-Raten, aber weniger Angriffsfläche ist immer besser.

## Installation mit Docker (empfohlen)

1. Repo holen:
   ```bash
   git clone https://github.com/StephanBaartz/wolke.git
   cd wolke
   ```
2. Einstellungen anlegen:
   ```bash
   cp .env.example .env
   nano .env
   ```
   Wichtig ist nur `WOLKE_NEXTCLOUD` – wie die Wolke deine Nextcloud erreicht:
   | Nextcloud läuft … | Eintrag |
   |---|---|
   | auf demselben Rechner, ohne Docker, z. B. Port 8080 | `http://host.docker.internal:8080` |
   | in Docker im selben Netz (Container heißt `nextcloud`) | `http://nextcloud` |
   | auf einem anderen Rechner | `https://cloud.example.org` |
3. Starten:
   ```bash
   docker compose up -d --build
   docker compose logs -f wolke     # sollte „Wolke 2.0.0 auf 0.0.0.0:8777 → Nextcloud …“ zeigen
   ```
4. Die Wolke lauscht jetzt auf `127.0.0.1:8777`. HTTPS davorschalten, z. B.:
   - **Tailscale**: `sudo tailscale serve --bg --https=8466 http://127.0.0.1:8777` → `https://<rechner>.<tailnet>.ts.net:8466`
   - **Caddy** (`Caddyfile`):
     ```
     wolke.example.org {
       reverse_proxy 127.0.0.1:8777
     }
     ```
5. Im Browser öffnen und mit dem **Nextcloud-Benutzer und -Passwort** anmelden. Am Handy: „Zum Home-Bildschirm“ – dann läuft sie wie eine App.

### Nextcloud muss die Wolke kennen

Die Wolke ruft Nextcloud unter der Adresse aus `WOLKE_NEXTCLOUD` auf. Der Rechnername daraus muss in Nextclouds `trusted_domains` stehen, sonst antwortet Nextcloud mit „Zugriff über nicht vertrauenswürdige Domain“:

```bash
# Beispiel für Nextcloud in Docker; Nummer (2) = nächster freier Platz
docker exec -u www-data nextcloud php occ config:system:set trusted_domains 2 --value=host.docker.internal
```

### Noch keine Nextcloud?

`beispiele/docker-compose.mit-nextcloud.yml` startet Nextcloud (mit MariaDB) und Wolke zusammen. Passwörter darin vorher ändern, dann:

```bash
cp .env.example .env
docker compose -f beispiele/docker-compose.mit-nextcloud.yml up -d --build
```

## Installation ohne Docker (systemd)

```bash
sudo useradd -r -s /usr/sbin/nologin wolke
sudo git clone https://github.com/StephanBaartz/wolke.git /opt/wolke
cd /opt/wolke
sudo npm ci --omit=dev
sudo mkdir -p daten && sudo cp config.example.json daten/config.json
sudo nano daten/config.json            # mindestens "nextcloud" anpassen
sudo chown -R wolke:wolke daten && sudo chmod 700 daten && sudo chmod 600 daten/config.json
sudo cp beispiele/wolke.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now wolke
journalctl -u wolke -f
```

Für Vorschaubilder im Server-Reiter wird `ffmpeg` gebraucht (`sudo apt install ffmpeg`), sonst gibt es dort nur Symbole.

## Konfiguration

Alles lässt sich entweder in `daten/config.json` (Vorlage: `config.example.json`) oder über Umgebungsvariablen (Docker: `.env`) einstellen. Umgebungsvariablen gewinnen.

| config.json | Umgebung | Bedeutung | Vorgabe |
|---|---|---|---|
| `nextcloud` | `WOLKE_NEXTCLOUD` | **Pflicht.** Adresse, unter der die Wolke Nextcloud erreicht | – |
| `name` | `WOLKE_NAME` | Anzeigename (Anmeldeseite, Seitenleiste) | `Meine Cloud` |
| `nextcloudLink` | `WOLKE_NEXTCLOUD_LINK` | Link zur normalen Nextcloud-Oberfläche in den Einstellungen | ausgeblendet |
| `port` / `host` | `PORT` / `WOLKE_HOST` | Wo der Server lauscht | `8777` / `127.0.0.1` |
| `benutzerVorgabe` | `WOLKE_BENUTZER_VORGABE` | Benutzername auf der Anmeldeseite vorbelegen | leer |
| `cookieSicher` | `WOLKE_COOKIE_SICHER` | Cookie nur über HTTPS (nur zum Testen ausschalten) | an |
| `hinterProxy` | `WOLKE_HINTER_PROXY` | Steht ein Reverse-Proxy davor? (für die Sperre nach Fehlversuchen) | an |
| `frameAncestors` | `WOLKE_FRAME_ANCESTORS` | Seiten, die die Wolke im iframe zeigen dürfen (z. B. eigenes Dashboard) | keine |
| `datenPlatte` | `WOLKE_DATEN_PLATTE` | Pfad, dessen freier Platz unter „Speicher“ steht | `/` |
| `paperless` / `paperlessToken` / `paperlessUrl` | `WOLKE_PAPERLESS` / `WOLKE_PAPERLESS_TOKEN` / `WOLKE_PAPERLESS_LINK` | Paperless-ngx: API-Adresse, Token, Link für Menschen | aus |
| `immichUrl` | `WOLKE_IMMICH_LINK` | Link zu Immich in der Fotos-Ansicht | aus |
| `ablage` | `WOLKE_ABLAGE` | Ablage-Kurzwahl: `[["Ordner", "#farbe"], …]` bzw. `Ordner1,Ordner2`; `[]` blendet sie aus | 7 Beispielordner |
| `server.aktiv` | `WOLKE_SERVER` | Server-Reiter an/aus | aus |
| `server.wurzeln` | `WOLKE_SERVER_WURZELN` | Nur innerhalb dieser Ordner wird gelesen | `/` |
| `server.benutzer` | `WOLKE_SERVER_BENUTZER` | Nur diese Nextcloud-Benutzer sehen den Server-Reiter (leer = alle!) | alle |
| `server.schnellorte` | – | Kurzwahl in der Seitenleiste: `[Pfad, Titel, Symbol]` | aus den Wurzeln |
| `server.orte` | – | „Wo liegt was“: Gruppen mit `[Pfad, Titel, Beschreibung]` | aus den Wurzeln |
| `server.plattenNamen` | – | Namen für Einhängepunkte, z. B. `{"/mnt/daten": "Datenplatte"}` | – |
| `server.nieMessen` | – | Ordner, die nie durchgezählt/durchsucht werden (riesige Datenbanken …) | – |
| `server.nichtAutoMessen` | – | Orte, deren Größe auf der Übersicht nicht automatisch gemessen wird | `/` |

Symbole für `schnellorte`: `ordner`, `datei`, `wolke`, `bildschirm`, `einstellungen`, `wiederherstellen`.

### Server-Reiter mit Docker

Ordner des Rechners **schreibgeschützt** (`:ro`) einbinden – in `docker-compose.yml`:

```yaml
    volumes:
      - wolke-daten:/daten
      - /srv:/host/srv:ro
      - /var/log:/host/log:ro
```

und in `.env`:

```
WOLKE_SERVER=1
WOLKE_SERVER_WURZELN=/host/srv,/host/log
WOLKE_SERVER_BENUTZER=deinname
```

Der Container läuft als Benutzer `node` (UID 1000). Er sieht nur, was diese UID lesen darf; alles andere erscheint mit Schloss.

## Update

```bash
cd wolke
git pull
docker compose up -d --build          # mit Docker
# ohne Docker:
sudo npm ci --omit=dev && sudo systemctl restart wolke
```

Die Sitzungen bleiben erhalten (Volume `wolke-daten` bzw. Ordner `daten/`). Wer selbst an `public/` etwas ändert, erhöht die Zahl in `public/version.txt`, damit Browser die neue Fassung laden.

## Sicherheit

- **Anmeldung über Nextcloud**: Die Wolke prüft Benutzer und Passwort bei Nextcloud und lässt sich dafür ein eigenes **App-Passwort** geben. Dein eigentliches Passwort wird nirgends gespeichert. Mit Zwei-Faktor-Anmeldung in Nextcloud: vorher dort unter *Einstellungen → Sicherheit* ein App-Passwort erzeugen und dieses in der Wolke eingeben.
- **Abmelden** löscht das App-Passwort auch in Nextcloud. Geräte lassen sich zusätzlich in Nextcloud unter *Einstellungen → Sicherheit → Geräte & Sitzungen* („Wolke“) widerrufen.
- **Sitzungen** liegen in `daten/sitzungen.json` (Rechte 600). Cookie: `HttpOnly`, `Secure`, `SameSite=Lax`, 90 Tage.
- **Sperre nach Fehlversuchen**: Nach 6 falschen Anmeldungen ist eine Adresse 15 Minuten gesperrt.
- **Server-Reiter nur lesen**: Er kann nichts löschen, verschieben oder umbenennen. Er liest nur innerhalb von `server.wurzeln` (auch Verweise/Symlinks dürfen nicht heraus) und nie in `/proc`, `/sys`, `/dev`. Nur Benutzer aus `server.benutzer` sehen ihn. In Docker zusätzlich nur `:ro` einbinden.
- **Schutzköpfe**: strenge Content-Security-Policy, keine fremden Skripte oder Schriften (alles kommt aus `node_modules`), HTML/SVG aus der Cloud wird nur abgeschottet angezeigt, schreibende Anfragen brauchen einen eigenen Kopf (Schutz vor fremden Seiten).
- `daten/` und `.env` enthalten Geheimnisse (Sitzungen, ggf. Paperless-Token) – nie ins Git, nie teilen.

## Aufbau

- `server.mjs` – Auslieferung, Anmeldung, Vermittler `/dav/*` zu Nextcloud, Vorschaubilder, ZIP, Freigaben, Paperless
- `serverdateien.mjs` – Server-Reiter `/api/server/*` (lesen, Größen per `du`, Suche per `find`, Vorschau per `ffmpeg`)
- `einstellungen.mjs` – liest `config.json` und Umgebungsvariablen
- `public/` – die App (ohne Build): `app.js`, `dav.js`, `betrachter.js`, `pdfansicht.js`, `symbole.js`, CSS
- Bibliotheken lokal aus `node_modules`: pdf.js, highlight.js, marked, Inter

## Lizenz

MIT – siehe [LICENSE](LICENSE).
