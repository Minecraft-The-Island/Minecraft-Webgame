# Minecraft-Webgame – «Wähle deinen Weg»

Eine interaktive Geschichte zu einem Roman im Pixel-/Block-Look. Man liest eine Szene und
entscheidet, wie es weitergeht. Wer so handelt wie die Figur im Buch, kommt weiter. Wer
falsch wählt, «stirbt», erfährt, was im Buch wirklich passiert, und versucht es nochmals.
Am Ende gibt es einen Schlusstext und ein Quiz.

**Live:** https://minecraft-the-island.github.io/Minecraft-Webgame/

- Reines HTML/CSS/JavaScript: kein Framework, kein Build-Schritt, keine npm-Pakete.
- **Alle Inhalte stehen in [`story.json`](story.json)**, nichts davon ist im Code fest eingebaut.
  Das Format ist in [`STORY_FORMAT.md`](STORY_FORMAT.md) erklärt, dort steht auch ein fertiger
  Prompt, mit dem Claude aus euren Kapitelzusammenfassungen eine `story.json` erstellt.
- Die mitgelieferte `story.json` ist eine **erfundene Platzhalter-Geschichte**.
- Läuft auf iPhone (Safari) und am Laptop. Der Fortschritt wird im Browser gespeichert.

---

## Ordner und Dateien

```text
index.html             Gerüst aller Bildschirme (Menü, Szene, Tod, Lektion, Kapitel, Ende, Quiz)
story.json             DIE Geschichte – die einzige Datei, die ihr normalerweise ändert
STORY_FORMAT.md        Format von story.json + Prompt für Claude
check-story.js         Prüft story.json (Node.js, ohne Pakete)
css/style.css          Aussehen; Farben und Schriften stehen oben als Variablen
js/app.js              Spiellogik
js/story-validator.js  Prüfregeln – benutzt von der App UND von check-story.js
bilder/                Bilder zu den Szenen (Feld "bild" in story.json)
img/                   Eigene Pixel-Art: Hintergrund, Stein-Buttons, Icons
fonts/                 Press Start 2P und VT323 (lokal, SIL Open Font License)
apple-touch-icon.png   Icon, wenn man die Seite auf dem iPhone zum Home-Bildschirm hinzufügt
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

---

## Die eigene Geschichte einsetzen

1. Mit dem Prompt aus [`STORY_FORMAT.md`](STORY_FORMAT.md#prompt-für-einen-anderen-claude-chat)
   in einem Claude-Chat die neue `story.json` erstellen lassen.
2. Die vorhandene `story.json` im Hauptordner **ersetzen** (gleicher Name, alles klein).
3. `node check-story.js` ausführen, bis keine Fehler mehr kommen.
4. Lokal testen und den Inhalt **mit dem Buch vergleichen**.
5. Optional Bilder in `bilder/` legen und in der Szene eintragen: `"bild": "bilder/k1s1.png"`.
   Die beiden Beispielbilder (`bilder/beispiel-*.svg`) könnt ihr dann löschen.
6. Committen und auf `main` pushen:

   ```bash
   git add story.json bilder/
   git commit -m "Geschichte zum Roman eingefügt"
   git push
   ```

Nach 1–2 Minuten ist die neue Version online. Zeigt der Browser noch die alte Fassung, die
Seite neu laden (Browser speichern Dateien von GitHub Pages bis zu 10 Minuten zwischen).

---

## Deployment (GitHub Pages)

Die Seite wird direkt aus dem Branch `main` veröffentlicht, ohne Build-Schritt.

Einmalig einrichten (Repo-Admin):

1. Auf GitHub im Repository **Settings → Pages** öffnen.
2. Bei **Build and deployment → Source** «**Deploy from a branch**» wählen.
3. **Branch: `main`**, **Ordner: `/ (root)`** → **Save**.

Danach wird jeder Push auf `main` automatisch veröffentlicht. Den Fortschritt sieht man im
Tab **Actions** («pages build and deployment»). Die Adresse ist
**https://minecraft-the-island.github.io/Minecraft-Webgame/**.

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

## Spielstand

Der Fortschritt (aktuelle Szene, erreichte Kapitel, Anzahl Tode, bestes Quiz-Ergebnis) wird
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
- **Buchinhalt:** in eigenen Worten nacherzählt, ohne wörtliche Zitate.
- Kein offizielles Minecraft-Produkt. Nicht von Mojang oder Microsoft genehmigt oder mit
  ihnen verbunden.
