# Minecraft-Webgame – «Wähle deinen Weg»

Eine interaktive Geschichte zum Roman **«Minecraft – Die Insel» von Max Brooks** im
Pixel-/Block-Look (Schulprojekt). Man liest eine Szene und
entscheidet, wie es weitergeht. Wer so handelt wie die Figur im Buch, kommt weiter. Wer
falsch wählt, «stirbt», erfährt, was im Buch wirklich passiert, und versucht es nochmals.
Am Ende gibt es einen Schlusstext und ein Quiz.

**Live:** https://minecraft-the-island.github.io/Minecraft-Webgame/

- Reines HTML/CSS/JavaScript: kein Framework, kein Build-Schritt, keine npm-Pakete.
- **Alle Inhalte stehen in [`story.json`](story.json)**, nichts davon ist im Code fest eingebaut.
  Das Format ist in [`STORY_FORMAT.md`](STORY_FORMAT.md) erklärt, dort steht auch ein fertiger
  Prompt, mit dem Claude aus euren Kapitelzusammenfassungen eine `story.json` erstellt.
- Die `story.json` erzählt das Buch vom Prolog bis zum Epilog in **8 Spielkapiteln** mit je
  ca. 3 Buchkapiteln, 17 Szenen und 8 Quizfragen. Ein Durchgang dauert etwa 13 Minuten.
- Läuft auf iPhone (Safari) und am Laptop. Der Fortschritt wird im Browser gespeichert.
- Extras: animierter Titelbildschirm, 8 Erfolge, eigene 8-Bit-Sounds (abschaltbar) und eine
  **Story-Karte** mit allen Lösungen zum Prüfen.

---

## Ordner und Dateien

```text
index.html             Gerüst aller Bildschirme (Menü, Szene, Tod, Lektion, Kapitel, Erfolge, Ende, Quiz)
karte.html             Story-Karte: ganzer Aufbau mit Lösungen und Fallen (Spoiler!)
story.json             DIE Geschichte – die einzige Datei, die ihr normalerweise ändert
STORY_FORMAT.md        Format von story.json + Prompt für Claude
check-story.js         Prüft story.json (Node.js, ohne Pakete)
css/style.css          Aussehen; Farben und Schriften stehen oben als Variablen
css/karte.css          Zusätzliches Aussehen der Story-Karte
js/app.js              Spiellogik inkl. Erfolge
js/sound.js            Eigene 8-Bit-Sounds (im Browser erzeugt, keine Audiodateien)
js/karte.js            Logik der Story-Karte
js/story-validator.js  Prüfregeln – benutzt von App, Story-Karte UND check-story.js
bilder/                Szenenbilder: Ankunft, Muh, das brennende Haus, Aufbruch (Feld "bild")
img/                   Eigene Pixel-Art: Hintergrund, Stein-Buttons, Titelbild (Insel), Icons
fonts/                 Press Start 2P und VT323 (lokal, SIL Open Font License)
apple-touch-icon.png   Icon, wenn man die Seite auf dem iPhone zum Home-Bildschirm hinzufügt
.github/workflows/     Prüft story.json bei jedem Push und veröffentlicht die Seite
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

---

## story.json prüfen

```bash
node check-story.js              # prüft ./story.json
node check-story.js andere.json  # prüft eine andere Datei
```

Braucht nur [Node.js](https://nodejs.org) (keine `npm install`). Das Skript findet:

- kaputtes JSON, mit Zeile, Spalte und Ausschnitt,
- fehlende oder falsch geschriebene Felder (z. B. `gameover` statt `gameOver`),
- `next`-Verweise auf Szenen, die es nicht gibt,
- Szenen, die man vom Start aus nie erreicht, und Sackgassen,
- Quizfragen, bei denen `richtig` nicht zu den Antworten passt,
- Bilder, die im Ordner fehlen.

**Fehler** (rot) müssen behoben werden, sonst zeigt die Web-App eine Fehlerseite.
**Warnungen** (gelb) sind Hinweise, das Spiel läuft trotzdem. Exit-Code: 0 = ok, 1 = Fehler,
2 = Datei fehlt oder ist kein JSON.

Dieselbe Prüfung läuft auf GitHub bei jedem Push automatisch (siehe *Deployment*).

### Story-Karte

**https://minecraft-the-island.github.io/Minecraft-Webgame/karte.html** (lokal:
`http://localhost:8000/karte.html`) zeigt die ganze Geschichte auf einer Seite:

- das Prüfergebnis (dieselben Regeln wie `check-story.js`, dazu fehlende Bilder),
- Zahlen: Kapitel, Szenen, Enden, Fallen, Länge des Weges, Quizfragen,
- den **Lösungsweg** vom Start bis zum Ende,
- pro Kapitel die Lektion und alle Szenen mit Pfeilen, «WEITER»- und «TOD»-Wahlen samt Erklärung,
- das Quiz mit den richtigen Antworten.

Mit **«Andere Datei prüfen»** (oder Datei auf die Seite ziehen) lässt sich eine neue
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
Ist `story.json` fehlerhaft, wird **nicht** veröffentlicht: Die alte Version bleibt online,
und im Tab **Actions** steht ein rotes ✗ mit der genauen Fehlermeldung.

---

## Deployment (GitHub Pages)

Bei jedem Push auf `main` läuft die Action `.github/workflows/pages.yml`:

1. **story.json prüfen** – `node check-story.js`. Fehler erscheinen rot im Lauf.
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
- **Titelbild:** die Insel mit Erdhütte, Apfelbaum und Muh vor dem Abendmeer mit eckiger Sonne
  (`img/titel-*.svg`). Meer, Wellen und Wolken ziehen langsam vorbei, Tempo in
  `css/style.css` (`.sky__sea`, `.sky__waves`, `.sky__clouds`). Bei «Bewegung reduzieren» im
  Betriebssystem steht alles still.

## Erfolge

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

Die Erfolge sind allgemein formuliert und passen zu jeder Geschichte. Erfolge, die mit einer
Geschichte nicht möglich sind (z. B. ohne Quiz), werden ausgeblendet.

## Spielstand

Der Fortschritt (aktuelle Szene, erreichte Kapitel, Tode, Erfolge, bestes Quiz-Ergebnis) wird
im `localStorage` des Browsers gespeichert, pro Gerät und Browser. Er gehört zum Titel in
`meta.titel`. Ändert sich der Titel, beginnt man von vorn. Zurücksetzen: Startmenü →
**Kapitel** → **Fortschritt löschen**. Im privaten Modus speichern manche Browser nichts,
das Spiel läuft trotzdem.

---

## Rechtliches und Credits

- **Schriften:** [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) (CodeMan38)
  und [VT323](https://fonts.google.com/specimen/VT323) (Peter Hull), beide unter der
  SIL Open Font License 1.1, Lizenztexte in `fonts/`. Sie liegen lokal im Projekt, es werden
  keine Daten an Google übertragen.
- **Grafiken:** ausschliesslich eigene Pixel-Art (`img/`, `bilder/`) und CSS. Es werden keine
  Original-Minecraft-Texturen, -Logos oder -Sounds verwendet.
- **Sounds:** eigene Tonfolgen, die der Browser beim Spielen erzeugt. Keine Musik oder
  Geräusche aus Minecraft oder von anderen.
- **Buchinhalt:** nach «Minecraft – Die Insel» von Max Brooks, in eigenen Worten nacherzählt,
  ohne wörtliche Zitate. Die Lektionen sind die Leitsätze der Buchkapitel.
- Kein offizielles Minecraft-Produkt. Nicht von Mojang oder Microsoft genehmigt oder mit
  ihnen verbunden.
