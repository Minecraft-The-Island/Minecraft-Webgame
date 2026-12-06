# Minecraft-Webgame – «Wähle deinen Weg»

Eine interaktive Geschichte zum Roman **«Minecraft – Die Insel» von Max Brooks** im
Pixel-/Block-Look (Schulprojekt). Man liest eine Szene und
entscheidet, wie es weitergeht. Wer so handelt wie die Figur im Buch, kommt weiter. Wer
falsch wählt, «stirbt», erfährt, was im Buch wirklich passiert, und versucht es nochmals.
Am Ende gibt es einen Schlusstext und ein Quiz. Wer das Spiel einmal durchgespielt hat, schaltet
die **Vollversion** frei: das ganze Buch, Kapitel für Kapitel.

**Live:** https://minecraft-the-island.github.io/Minecraft-Webgame/

- Reines HTML/CSS/JavaScript: kein Framework, kein Build-Schritt, keine npm-Pakete.
- **Alle Inhalte stehen in JSON-Dateien**, nichts davon ist im Code fest eingebaut.
  Das Format ist in [`STORY_FORMAT.md`](STORY_FORMAT.md) erklärt, dort steht auch ein fertiger
  Prompt, mit dem Claude aus euren Kapitelzusammenfassungen eine `story.json` erstellt.

| | Normales Spiel | Vollversion |
|---|---|---|
| Datei | [`story.json`](story.json) | [`story-voll.json`](story-voll.json) |
| Seite | `index.html` | `vollversion.html` (Nacht-Design mit Mond) |
| Kapitel | 12 Spielkapitel, je 1–3 Buchkapitel | 23 Kapitel = 23 Buchkapitel (Prolog bis Epilog) |
| Entscheidungen | 23 (1–3 pro Kapitel, je nach Handlung) | 64 (2–4 pro Kapitel, je nach Handlung) |
| Quizfragen | 10 | 16 |
| Spielzeit | ca. 13 Minuten | ca. 29 Minuten |
| Erfolge | 8 allgemeine | 12 eigene zum Buch |
| Zugang | immer | erst nach einmal Durchspielen des normalen Spiels |

- Läuft auf iPhone und iPad (Safari, hoch und quer) und am Laptop. Der Fortschritt wird im
  Browser gespeichert.
- Extras: animierter Titelbildschirm, 12 animierte Szenenbilder, Erfolge, eigene
  8-Bit-Sounds (abschaltbar) und eine **Story-Karte** mit allen Lösungen zum Prüfen.

---

## Ordner und Dateien

```text
index.html             Normales Spiel: Gerüst aller Bildschirme (Menü, Szene, Tod, Lektion, …)
vollversion.html       Vollversion: dasselbe Gerüst, lädt story-voll.json (<body data-story="…">)
karte.html             Story-Karte: ganzer Aufbau mit Lösungen und Fallen (Spoiler!)
story.json             Geschichte des normalen Spiels (12 Kapitel)
story-voll.json        Geschichte der Vollversion (23 Kapitel, 64 Entscheidungen, eigene Erfolge)
STORY_FORMAT.md        Format der Story-Dateien + Prompt für Claude
check-story.js         Prüft eine Story-Datei (Node.js, ohne Pakete)
css/style.css          Aussehen; Farben und Schriften stehen oben als Variablen
css/karte.css          Zusätzliches Aussehen der Story-Karte
js/app.js              Spiellogik inkl. Erfolge
js/sound.js            Eigene 8-Bit-Sounds (im Browser erzeugt, keine Audiodateien)
js/karte.js            Logik der Story-Karte
js/story-validator.js  Prüfregeln – benutzt von App, Story-Karte UND check-story.js
bilder/                12 animierte Szenenbilder (SVG, Feld "bild"), z. B. Ankunft, Höhle, Muh, Turm
img/                   Eigene Pixel-Art: Spiel-Hintergrund (spiel-*.svg), Titelbild, Erfolgs-Icons
fonts/                 Press Start 2P und VT323 (lokal, SIL Open Font License)
apple-touch-icon.png   Icon, wenn man die Seite auf dem iPhone zum Home-Bildschirm hinzufügt
.github/workflows/     Prüft beide Story-Dateien bei jedem Push und veröffentlicht die Seite
.nojekyll              Leere Datei: GitHub Pages liefert alles unverändert aus
```

---

## Lokal testen

Ein Doppelklick auf `index.html` reicht **nicht**: Browser blockieren dann das Laden von
`story.json` (die App zeigt in diesem Fall eine Fehlerseite mit Anleitung). Es braucht einen
kleinen lokalen Webserver, Python genügt:

```bash
cd Pfad/zum/Minecraft-Webgame
python3 -m http.server 8000
```

Dann im Browser **http://localhost:8000** öffnen. Beenden mit `Ctrl` + `C`.
Unter Windows heisst der Befehl meist `py -m http.server 8000`.

### Auf dem iPhone testen (gleiches WLAN wie der Laptop)

```bash
python3 -m http.server 8000 --bind 0.0.0.0
```

Die IP-Adresse des Laptops herausfinden (macOS: `ipconfig getifaddr en0`, Windows: `ipconfig`)
und auf dem iPhone in Safari `http://<IP-Adresse>:8000` öffnen, z. B. `http://192.168.1.23:8000`.
Auf dem iPad genauso. Im Querformat stehen Bild und Text nebeneinander, damit alle Wahlen ohne
Scrollen sichtbar sind.

---

## Story-Dateien prüfen

```bash
node check-story.js                  # prüft ./story.json (normales Spiel)
node check-story.js story-voll.json  # prüft die Vollversion
```

Braucht nur [Node.js](https://nodejs.org) (keine `npm install`). Das Skript findet:

- kaputtes JSON, mit Zeile, Spalte und Ausschnitt,
- fehlende oder falsch geschriebene Felder (z. B. `gameover` statt `gameOver`),
- `next`-Verweise auf Szenen, die es nicht gibt,
- Szenen, die man vom Start aus nie erreicht, und Sackgassen,
- Quizfragen, bei denen `richtig` nicht zu den Antworten passt,
- Bilder, Erfolgs-Icons und verlinkte Seiten, die im Ordner fehlen,
- eine geschätzte Spielzeit über dem Ziel (`meta.zielzeit`, sonst 15 Minuten).

**Fehler** (rot) müssen behoben werden, sonst zeigt die Web-App eine Fehlerseite.
**Warnungen** (gelb) sind Hinweise, das Spiel läuft trotzdem. Exit-Code: 0 = ok, 1 = Fehler,
2 = Datei fehlt oder ist kein JSON.

Dieselbe Prüfung läuft auf GitHub bei jedem Push automatisch (siehe *Deployment*).

### Story-Karte

**https://minecraft-the-island.github.io/Minecraft-Webgame/karte.html** (lokal:
`http://localhost:8000/karte.html`) zeigt die ganze Geschichte auf einer Seite:

- das Prüfergebnis (dieselben Regeln wie `check-story.js`, dazu fehlende Bilder, Erfolgs-Icons und verlinkte Seiten),
- Zahlen: Kapitel, Szenen, Enden, Fallen, Länge des Weges, Quizfragen,
- den **Lösungsweg** vom Start bis zum Ende,
- pro Kapitel die Lektion und alle Szenen mit Pfeilen, «WEITER»- und «TOD»-Wahlen samt Erklärung,
- das Quiz mit den richtigen Antworten,
- bei der Vollversion die eigenen Erfolge und wovon die Freischaltung abhängt.

Oben wechselt man zwischen **story.json** und **story-voll.json**
(`karte.html?datei=story-voll.json`). Mit **«Andere Datei prüfen»** (oder Datei auf die Seite ziehen) lässt sich eine neue
`story.json` prüfen, **bevor** sie hochgeladen wird. Die Datei bleibt dabei auf dem Gerät.
Die Karte ist im Spiel nicht verlinkt, weil sie alle Lösungen verrät.

---

## Die Geschichte ändern

1. Kleine Änderungen direkt in `story.json` machen. Für eine ganz neue Fassung mit dem Prompt
   aus [`STORY_FORMAT.md`](STORY_FORMAT.md#prompt-für-einen-anderen-claude-chat) in einem
   Claude-Chat eine neue `story.json` erstellen lassen.
2. Eine neue Fassung ersetzt die vorhandene `story.json` im Hauptordner (gleicher Name, alles klein).
3. `node check-story.js` ausführen (oder die Datei in der Story-Karte prüfen), bis keine
   Fehler mehr kommen.
4. Lokal testen und den Inhalt **mit dem Buch vergleichen** – die Story-Karte hilft dabei.
5. Optional Bilder in `bilder/` legen und in der Szene eintragen: `"bild": "bilder/k1s1.png"`.
6. Committen und auf `main` pushen:

   ```bash
   git add story.json bilder/
   git commit -m "Geschichte angepasst"
   git push
   ```

Nach 1–2 Minuten ist die neue Version online. Zeigt der Browser noch die alte Fassung, die
Seite neu laden (Browser speichern Dateien von GitHub Pages bis zu 10 Minuten zwischen).
Ist eine der beiden Story-Dateien fehlerhaft, wird **nicht** veröffentlicht: Die alte Version bleibt online,
und im Tab **Actions** steht ein rotes ✗ mit der genauen Fehlermeldung.

---

## Deployment (GitHub Pages)

Bei jedem Push auf `main` läuft die Action `.github/workflows/pages.yml`:

1. **Prüfen** – `node check-story.js` und `node check-story.js story-voll.json`. Fehler
   erscheinen rot im Lauf.
2. **Veröffentlichen** – nur wenn die Prüfung bestanden ist. Die Dateien werden unverändert
   veröffentlicht, es gibt keinen Build-Schritt.

Bei Pull Requests wird nur geprüft, nicht veröffentlicht.

Einmalig einrichten (Repo-Admin): **Settings → Pages → Build and deployment → Source:
«GitHub Actions»**. Den Fortschritt sieht man im Tab **Actions** («Prüfen und
veröffentlichen»), dort kann man einen Lauf auch mit «Run workflow» von Hand starten.
Die Adresse ist **https://minecraft-the-island.github.io/Minecraft-Webgame/**.

Alle Pfade in der App sind relativ (`story.json`, `css/style.css`, `bilder/…`), deshalb
funktioniert sie im Unterordner `/Minecraft-Webgame/` genauso wie lokal.

---

## Anpassen

- **Farben und Schriften:** oben in `css/style.css` im Block `:root`.
- **Schrift der Antwort-Buttons:** `--font-choice`. Standard ist VT323, weil längere Sätze
  so auf dem iPhone besser lesbar sind. Wer auch hier Press Start 2P möchte:
  `--font-choice: var(--font-pixel);`
- **Beschriftungen der Bedienelemente** (z. B. «Spiel starten», «Respawn») stehen in
  `index.html` bzw. `js/app.js`. Alle Inhalte der Geschichte stehen in `story.json`.
- **Tastatur am Laptop:** `1`–`9` wählt eine Antwort, im Quiz auch `A`–`D`.
- **Sounds:** in `js/sound.js` (Tonfolgen in Hertz, Lautstärke in `VOLUME`). Im Startmenü
  lässt sich der Ton mit «Ton: an/aus» abschalten, die Einstellung wird gespeichert.
- **Hintergrund im Spiel:** ein ruhiger Pixel-Nachthimmel mit Sternen und Inseln über dem Meer
  (`img/spiel-sterne.svg`, `img/spiel-land.svg`, in der Vollversion `img/spiel-land-nacht.svg`).
  Die Himmelsfarben stehen in `css/style.css` als `--sky`, die Pixelgrösse als `--bp`.
- **Titelbild:** die Insel mit Erdhütte, Apfelbaum und Muh vor dem Abendmeer mit eckiger Sonne
  (`img/titel-*.svg`). Meer, Wellen und Wolken ziehen langsam vorbei, Tempo in
  `css/style.css` (`.sky__sea`, `.sky__waves`, `.sky__clouds`). Bei «Bewegung reduzieren» im
  Betriebssystem steht alles still.

## Vollversion

- Im normalen Spiel steht in **Kapitel** unter dem letzten Kapitel der Knopf **«Vollversion»**.
  Er ist gesperrt, bis man das normale Spiel einmal bis zum Ende gespielt hat. Dann erscheint
  die Meldung «Freigeschaltet!» und der Knopf führt auf `vollversion.html`.
- Wer `vollversion.html` direkt öffnet, ohne das normale Spiel geschafft zu haben, sieht
  «Noch gesperrt» und einen Knopf zurück zum normalen Spiel.
- **Zum Testen** (z. B. vor einer Präsentation) öffnet der Link
  **https://minecraft-the-island.github.io/Minecraft-Webgame/vollversion.html?freischalten**
  die Vollversion sofort, ohne Durchspielen. Das gilt danach dauerhaft auf diesem Gerät und
  Browser, auch für den Knopf im normalen Spiel. Wieder sperren: in den Website-Daten des
  Browsers den Eintrag `wdw-durchgespielt:story.json` löschen (oder die Website-Daten der Seite).
- Die Vollversion hat einen eigenen Spielstand und eigene Erfolge. Im Startmenü führt
  **«Normales Spiel»** zurück.
- Gesteuert wird das über zwei Felder in den Story-Dateien: `meta.erweiterung` in
  `story.json` (der Knopf) und `meta.freischalten` in `story-voll.json` (die Sperre), siehe
  [`STORY_FORMAT.md`](STORY_FORMAT.md#vollversion-erweiterung-und-freischalten).

## Erfolge

### Normales Spiel

| Erfolg          | So bekommt man ihn                                                   |
|-----------------|----------------------------------------------------------------------|
| Respawn!        | zum ersten Mal sterben                                               |
| Ohne Kratzer    | ein ganzes Kapitel ohne Tod schaffen                                 |
| Bücherwurm      | die Lektionen aller Kapitel lesen                                    |
| Forscher        | jede falsche Wahl einmal ausprobieren (und die Erklärung lesen)      |
| Stehaufmännchen | 10-mal sterben                                                       |
| Am Ziel         | die Geschichte bis zum Ende spielen                                  |
| Makellos        | vom Start bis zum Ende ohne Tod und ohne Kapitelsprung               |
| Quiz-Ass        | alle Quizfragen richtig beantworten                                  |

Diese Erfolge sind allgemein formuliert und passen zu jeder Geschichte. Erfolge, die mit einer
Geschichte nicht möglich sind (z. B. ohne Quiz), werden ausgeblendet.

### Vollversion

Die Vollversion bringt in `story-voll.json` (Feld `erfolge`) eigene Erfolge mit Bezug zum Buch:

| Erfolg            | So bekommt man ihn                                         |
|-------------------|------------------------------------------------------------|
| Niemals aufgeben  | Kapitel 2 erreichen (der erste Apfel ist erkämpft)         |
| Gestolpert        | zum ersten Mal sterben                                     |
| Beste Freundin    | Kapitel 10 erreichen (Muh ist deine Freundin)              |
| Diamantenfieber   | Kapitel 16 erreichen                                       |
| Aus der Asche     | Kapitel 18 erreichen (nach dem brennenden Haus)            |
| Weg des Würfels   | sechs Kapitel ohne einen einzigen Tod                      |
| Bücherwurm        | alle 23 Lektionen lesen                                    |
| Forscher          | jede falsche Wahl einmal ausprobieren                      |
| Hartnäckig        | 25-mal sterben und weitermachen                            |
| Unverwüstlich     | das ganze Buch vom Start bis zum Ende ohne Tod             |
| Komfortzone verlassen | die Vollversion bis zum Ende spielen                   |
| Lektionen-Meister | alle 16 Quizfragen richtig                                 |

## Spielstand

Der Fortschritt (aktuelle Szene, erreichte Kapitel, Tode, Erfolge, bestes Quiz-Ergebnis) wird
im `localStorage` des Browsers gespeichert, pro Gerät und Browser. Er gehört zum Titel in
`meta.titel`, normales Spiel und Vollversion haben also getrennte Spielstände. Ändert sich der
Titel, beginnt man von vorn. Dass das normale Spiel einmal durchgespielt wurde, wird zusätzlich
unter `wdw-durchgespielt:story.json` gemerkt. Die Vollversion bleibt deshalb offen, auch wenn
man den Fortschritt des normalen Spiels löscht. Zurücksetzen: Startmenü →
**Kapitel** → **Fortschritt löschen**. Im privaten Modus speichern manche Browser nichts,
das Spiel läuft trotzdem.

---

## Rechtliches und Credits

- **Schriften:** [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) (CodeMan38)
  und [VT323](https://fonts.google.com/specimen/VT323) (Peter Hull), beide unter der
  SIL Open Font License 1.1, Lizenztexte in `fonts/`. Sie liegen lokal im Projekt, es werden
  keine Daten an Google übertragen.
- **Grafiken:** ausschliesslich eigene Pixel-Art (`img/`, `bilder/`) und CSS. Die Szenenbilder
  sind mit CSS im SVG animiert (Wellen, Feuer, Lava, Sterne), bei «Bewegung reduzieren» stehen
  sie still. Es werden keine
  Original-Minecraft-Texturen, -Logos oder -Sounds verwendet.
- **Sounds:** eigene Tonfolgen, die der Browser beim Spielen erzeugt. Keine Musik oder
  Geräusche aus Minecraft oder von anderen.
- **Buchinhalt:** nach «Minecraft – Die Insel» von Max Brooks, in eigenen Worten nacherzählt,
  ohne wörtliche Zitate. Die Lektionen sind die Leitsätze der Buchkapitel.
- Kein offizielles Minecraft-Produkt. Nicht von Mojang oder Microsoft genehmigt oder mit
  ihnen verbunden.
