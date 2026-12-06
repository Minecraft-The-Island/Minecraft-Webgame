# Das Format von `story.json`

Die ganze Geschichte steckt in **einer einzigen Datei**: `story.json` im Hauptordner
(neben `index.html`). Die App liest beim Start nur diese Datei. Titel, Autor, Kapitel,
Szenen, Lektionen, Schlusstext und Quiz kommen alle von dort. Wer die Datei austauscht,
hat ein neues Spiel, ohne eine einzige Zeile Code zu ändern.

Die **Vollversion** ist eine zweite Datei im selben Format: `story-voll.json`, geladen von
`vollversion.html`. Welche Datei eine Seite lädt, steht im `<body>`:
`<body data-story="story-voll.json">` (ohne Angabe: `story.json`). Was die Vollversion
zusätzlich nutzt (Sperre, eigene Erfolge, längere Zielzeit), steht weiter unten unter
[Vollversion](#vollversion-erweiterung-und-freischalten) und [Erfolge](#erfolge--eigene-erfolge-optional).

Weiter unten steht ein [fertiger Prompt](#prompt-für-einen-anderen-claude-chat), mit dem
ein anderer Claude-Chat aus euren Kapitelzusammenfassungen eine passende `story.json` baut.

---

## Aufbau im Überblick

```json
{
  "meta": { "titel": "", "autor": "", "untertitel": "", "schluss": "" },
  "kapitel": [ { "nr": 1, "titel": "", "buchkapitel": "optional", "lektion": "" } ],
  "start": "k1s1",
  "szenen": [
    { "id": "k1s1", "kapitel": 1, "text": "", "bild": "optional",
      "choices": [
        { "text": "", "next": "k1s2" },
        { "text": "", "gameOver": "Was im Buch wirklich passiert" }
      ] }
  ],
  "quiz": [ { "frage": "", "antworten": ["", "", ""], "richtig": 0 } ],
  "erfolge": [ "optional, siehe unten" ]
}
```

Vollständige Beispiele im Projekt, beide zu «Die Insel» nach dem Roman von Max Brooks:

- `story.json`: 12 Spielkapitel, 23 Entscheidungen (1–3 pro Kapitel), 10 Quizfragen (ca. 13 Minuten),
- `story-voll.json`: 23 Kapitel mit 64 Entscheidungen (2–4 pro Kapitel), 16 Quizfragen und
  12 eigene Erfolge (ca. 29 Minuten).

---

## `meta` – Angaben zum Spiel

| Feld         | Muss?               | Wo erscheint es?                                                                                     |
|--------------|---------------------|------------------------------------------------------------------------------------------------------|
| `titel`      | ja, nicht leer      | Gross im Startmenü und im Browser-Tab. Ausserdem gehört der Spielstand zu diesem Titel (siehe unten). |
| `autor`      | ja, darf leer sein  | Unter dem Titel, **genau so, wie es dasteht**. Zum Beispiel: `"nach dem Roman von Vorname Nachname"`. |
| `untertitel` | ja, darf leer sein  | Gelber, wackelnder Spruch neben dem Titel. Kurz halten (bis ca. 30 Zeichen).                         |
| `schluss`    | ja, darf leer sein  | Text auf dem Endbildschirm, bevor das Quiz startet.                                                  |
| `zielzeit`   | nein                | Höchste Spielzeit in Minuten (ganze Zahl), gegen die `check-story.js` prüft. Ohne Angabe: 15.        |
| `erweiterung`| nein                | Knopf zu einer weiteren Seite (z. B. Vollversion) in der Kapitelübersicht, siehe unten.               |
| `freischalten`| nein               | Sperrt diese Seite, bis eine andere Story einmal durchgespielt ist, siehe unten.                       |

Wenn ihr etwas nicht anzeigen wollt, das Feld nicht löschen, sondern leer lassen: `"untertitel": ""`.

## Vollversion: `erweiterung` und `freischalten`

Zwei optionale Felder in `meta` verbinden das normale Spiel mit der Vollversion.

**`meta.erweiterung`** in `story.json` – der Knopf unter dem letzten Kapitel:

```json
"erweiterung": {
  "titel": "Vollversion",
  "text": "Alle 23 Buchkapitel, mit 2 bis 4 Entscheidungen pro Kapitel",
  "seite": "vollversion.html"
}
```

Der Knopf ist gesperrt (Schloss), bis man diese Geschichte einmal bis zum Ende gespielt hat.
Beim ersten Durchspielen erscheint die Meldung «Freigeschaltet!», danach führt der Knopf auf
`seite`.

**`meta.freischalten`** in `story-voll.json` – die Sperre der Vollversion:

```json
"freischalten": {
  "datei": "story.json",
  "seite": "./",
  "text": "Die Vollversion wird freigeschaltet, sobald du das normale Spiel einmal bis zum Ende gespielt hast."
}
```

Solange `datei` auf diesem Gerät nicht durchgespielt ist, zeigt die Seite «Noch gesperrt»
mit `text` und einem Knopf zu `seite`. Im Startmenü der Vollversion führt «Normales Spiel»
ebenfalls zu `seite`. Alle Pfade relativ schreiben (nicht mit `/` oder `http` beginnen).
`datei` ist nur der **Dateiname** der anderen Geschichte im selben Ordner, z. B. `story.json`
(ohne `./` und ohne Ordner) – sonst meldet die Prüfung eine Warnung.

## `kapitel` – Liste der Kapitel

| Feld      | Bedeutung                                                                                     |
|-----------|-----------------------------------------------------------------------------------------------|
| `nr`      | Kapitelnummer: ganze Zahl ab 1, **ohne** Anführungszeichen, jede Nummer nur einmal.            |
| `titel`   | Kapitelname. Erscheint oben in der Szene, in der Kapitelübersicht und auf der Buchseite.       |
| `buchkapitel` | **Optional.** Welche Buchkapitel im Spielkapitel stecken, z. B. `"Kapitel 3 bis 5"`. Erscheint als «Im Buch: …» auf der Buchseite, in der Kapitelübersicht und in der Story-Karte. |
| `lektion` | Text der **Buch-und-Feder-Seite**, die erscheint, wenn man das Kapitel **betritt**.           |

Wichtig zur Lektion: Sie wird **am Anfang** des Kapitels gezeigt (bei Kapitel 1 direkt nach
«Spiel starten»). Formuliert sie darum als Leitgedanke («Achte in diesem Kapitel darauf, …»)
und verratet nicht, welche Wahl die richtige ist. Ist `lektion` leer, wird keine Buchseite
gezeigt. Über den Button «Lektion» kann man sie in jeder Szene nochmals lesen.

## `start`

Die ID der ersten Szene, zum Beispiel `"k1s1"`.

## `szenen` – die eigentliche Geschichte

| Feld      | Muss?    | Bedeutung                                                                                     |
|-----------|----------|-----------------------------------------------------------------------------------------------|
| `id`      | ja       | Eindeutiger Name der Szene, ohne Leerzeichen. Empfehlung: `k<Kapitel>s<Nummer>`, z. B. `"k2s3"`. |
| `kapitel` | ja       | Nummer des Kapitels, zu dem die Szene gehört (Zahl ohne Anführungszeichen).                   |
| `text`    | ja       | Was passiert, in der Du-Form. Neuer Absatz: `\n\n` in den Text schreiben.                     |
| `bild`    | nein     | Pfad zu einem Bild, **relativ** geschrieben: `"bilder/k1s1.png"` (nicht mit `/` beginnen).    |
| `choices` | nein     | Die Wahlmöglichkeiten. **Fehlt `choices`, ist die Szene ein Ende der Geschichte.**             |

### Eine Wahl (`choices`)

Jede Wahl hat einen `text` (die Beschriftung des Buttons, bis ca. 80 Zeichen) und
**genau eines** dieser beiden Felder:

- `"next": "k1s2"` – die Wahl folgt dem Buch, es geht mit der Szene `k1s2` weiter.
- `"gameOver": "…"` – die Wahl ist falsch. Es erscheint **«Du bist gestorben!»** mit diesem
  Text als Erklärung, was im Buch wirklich passiert. Mit «Respawn» geht es zurück zur
  selben Szene.

Die Regel für dieses Projekt: **Pro Szene folgt genau eine Wahl dem Buch** (`next`), die
anderen 1–2 Wahlen führen zu `gameOver`. Die richtige Wahl sollte nicht immer an derselben
Stelle stehen.

### Bilder

- Bilder in den Ordner `bilder/` legen und in `bild` relativ angeben: `"bilder/k2s1.png"`.
- Dateinamen ohne Leerzeichen und Umlaute, auf Gross-/Kleinschreibung achten
  (GitHub Pages unterscheidet `Bild.PNG` und `bild.png`).
- Querformat (z. B. 16:10 oder 16:9) passt am besten. Pixel-Art bleibt scharf.
- SVG-Bilder dürfen mit CSS im `<style>` der Datei animiert sein (so sind die Bilder in
  `bilder/` gemacht). Dazu immer `@media (prefers-reduced-motion: reduce)` mit
  `animation: none` einbauen.
- **Nur eigene Bilder verwenden** (selbst gezeichnet, eigene Pixel-Art, eigene Fotos) –
  keine Original-Minecraft-Texturen oder -Logos und keine Scans aus dem Buch.

## `quiz` – Fragen am Ende

| Feld        | Bedeutung                                                                     |
|-------------|-------------------------------------------------------------------------------|
| `frage`     | Die Frage.                                                                    |
| `antworten` | Liste mit 2–4 Antworten.                                                      |
| `richtig`   | **Position** der richtigen Antwort, gezählt ab **0**: 0 = erste, 1 = zweite …  |

```json
{ "frage": "Wo spielt die Geschichte?", "antworten": ["In Bern", "Auf einer Insel", "Im Weltall"], "richtig": 1 }
```

Hier ist «Auf einer Insel» richtig, weil es die zweite Antwort ist (Position 1).

## `erfolge` – eigene Erfolge (optional)

Ohne `erfolge` gibt es die 8 allgemeinen Erfolge (siehe `README.md`). Mit einer Liste
ersetzt sie diese ganz, so hat die Vollversion eigene Erfolge mit Bezug zum Buch.

```json
"erfolge": [
  { "id": "beste-freundin", "icon": "kuh", "name": "Beste Freundin",
    "text": "Muh ist deine Freundin geworden (Kapitel 10 erreicht).", "typ": "kapitel", "wert": 10 },
  { "id": "unverwuestlich", "icon": "krone", "name": "Unverwüstlich",
    "text": "Die ganze Vollversion ohne einen Tod geschafft.", "typ": "makellos" }
]
```

| Feld   | Bedeutung                                                                                   |
|--------|---------------------------------------------------------------------------------------------|
| `id`   | Eindeutiger Name, nur Kleinbuchstaben, Ziffern und `-`. Wird im Spielstand gespeichert.      |
| `icon` | Name eines Bildes `img/erfolg-<icon>.svg`, z. B. `kuh`, `apfel`, `diamant`, `fackel`, `wuerfel`, `kompass`, `totenkopf`, `herz`, `buch`, `lupe`, `pfeil`, `flagge`, `krone`, `stern`. |
| `name` | Kurzer Titel (erscheint in der Meldung und auf dem Erfolge-Bildschirm).                      |
| `text` | Was man dafür getan hat.                                                                    |
| `typ`  | Wann der Erfolg kommt, siehe Tabelle.                                                       |
| `wert` | Nur bei `tode`, `kapitel` und `kapitel-sauber`: eine ganze Zahl ab 1.                        |

| `typ`            | Erfolg kommt, wenn …                                               |
|------------------|--------------------------------------------------------------------|
| `tode`           | man insgesamt `wert`-mal gestorben ist                              |
| `kapitel`        | man Kapitel Nummer `wert` erreicht (das Kapitel muss es geben)      |
| `kapitel-sauber` | man `wert` Kapitel ohne Tod geschafft hat                           |
| `lektionen`      | man die Lektionen aller Kapitel gelesen hat                         |
| `fallen`         | man jede `gameOver`-Wahl einmal ausprobiert hat                     |
| `ende`           | man das Ende erreicht                                               |
| `makellos`       | man vom Start bis zum Ende ohne Tod und ohne Kapitelsprung spielt   |
| `quiz`           | man alle Quizfragen richtig beantwortet                             |

---

## So läuft das Spiel ab

1. **Startmenü** mit Titel, Untertitel und Autor aus `meta`.
2. **Spiel starten** → Buchseite mit der Lektion von Kapitel 1 → Szene `start`.
3. Wahl mit `next` → nächste Szene. Gehört sie zu einem neuen Kapitel, erscheint zuerst
   dessen Lektion.
4. Wahl mit `gameOver` → «Du bist gestorben!» mit Erklärung → **Respawn** zur selben Szene.
5. Szene ohne `choices` → Button «Zum Abschluss» → Schlusstext → **Quiz** mit Punktzahl.

Die **XP-Leiste** zeigt, wie weit man auf dem Weg vom Start bis zum Ende ist. Sie wird
automatisch aus den `next`-Verbindungen berechnet.

Der **Spielstand** wird im Browser gespeichert (localStorage) und gehört zu `meta.titel`.
Normales Spiel und Vollversion brauchen darum verschiedene Titel.
Ändert ihr den Titel, starten alle wieder von vorn. Zeigt ein alter Spielstand auf eine
Szene, die es nicht mehr gibt, wird er automatisch verworfen.

---

## Umfang und Spielzeit

Ziel im normalen Spiel: **ein Durchgang dauert höchstens 15 Minuten.** (Für die
Vollversion steht in `meta.zielzeit` 40 Minuten.) Die Zeit hängt vor allem an der Zahl
der Szenen und an der Textlänge. Ein langes Buch passt darum nicht 1:1 hinein:
**mehrere Buchkapitel werden zu einem Spielkapitel zusammengefasst** (z. B. 23 Buchkapitel
→ 12 Spielkapitel mit je 1–3 Buchkapiteln). Die Grenzen legt man am besten an
Wendepunkte der Handlung.

| Feld                  | Richtwert                                           |
|-----------------------|-----------------------------------------------------|
| Spielkapitel          | 12 (Vollversion: 1 pro Buchkapitel)                 |
| Szenen pro Kapitel    | 1–3 je nach Handlung (Vollversion: 2–4)             |
| Szenentext            | 3–4 kurze Sätze, höchstens ca. 60 Wörter             |
| Wahl                  | 2–3 pro Szene, je höchstens ca. 80 Zeichen           |
| `gameOver`-Erklärung  | 1–2 Sätze, höchstens ca. 30 Wörter                   |
| `lektion`             | 1–2 Sätze, höchstens ca. 30 Wörter                   |
| `schluss`             | 2–3 Sätze                                           |
| Quizfragen            | 10 (Vollversion: 16)                                |

Damit kommt man auf etwa **13 Minuten**. Die Vollversion mit 64 Entscheidungen dauert
ca. 29 Minuten.

Nicht jedes Kapitel braucht gleich viele Entscheidungen: ruhige Kapitel kommen mit 1–2 aus,
Höhepunkte (z. B. der Brand oder der Krieg gegen die Monsterfabriken) bekommen mehr.
Was zwischen zwei Szenen passiert, steht kurz im Text der nächsten Szene.

`check-story.js` und die Story-Karte **schätzen die Spielzeit** (Lösungsweg lesen mit ca.
200 Wörtern pro Minute, 3 Sekunden pro Klick, bei jeder vierten Entscheidung ein Tod,
dazu Lektionen, Schluss und Quiz) und warnen, wenn sie über `meta.zielzeit` (sonst
15 Minuten) liegt.

---

## JSON-Stolperfallen

- **Kommas:** zwischen zwei Einträgen ja, **nach dem letzten Eintrag nein**.
- **Anführungszeichen im Text:** Ein gerades `"` beendet den Text. Im Text darum «…»
  verwenden (oder `\"` schreiben).
- **Zahlen ohne Anführungszeichen:** `"nr": 1`, `"kapitel": 2`, `"richtig": 0`.
- **Gross-/Kleinschreibung zählt:** `gameOver` mit grossem O, `choices` klein.
- **Zeilenumbruch im Text:** `\n` (neuer Absatz: `\n\n`). Echte Zeilenumbrüche mitten in
  einem Text sind in JSON nicht erlaubt.
- Datei als **UTF-8** speichern (Standard in VS Code und den meisten Editoren).

## Prüfen

```bash
node check-story.js                  # story.json
node check-story.js story-voll.json  # Vollversion
```

Das Skript meldet:

- **Fehler** (rot): Die App würde eine Fehlerseite zeigen, z. B. kaputtes JSON (mit Zeile
  und Spalte), fehlende Pflichtfelder, `next` auf eine Szene, die es nicht gibt, eine
  Szene, in der jede Wahl zum Tod führt, oder ein `richtig`, das ausserhalb der Antworten liegt.
- **Warnungen** (gelb): Das Spiel läuft, aber etwas ist wahrscheinlich nicht gewollt, z. B.
  Szenen, die man nie erreicht, Tippfehler in Feldnamen (`gameover` statt `gameOver`),
  fehlende Bilder oder Erfolgs-Icons, mehrere «richtige» Wahlen in einer Szene oder eine
  geschätzte Spielzeit über der Zielzeit.

Am Schluss zeigt es eine Übersicht: Kapitel, Szenen pro Kapitel, Enden, Anzahl
Game-Over-Wahlen, kürzester Weg bis zum Ende, Anzahl Quizfragen, eigene Erfolge, Sperre und
geschätzte Spielzeit.

Ohne Terminal geht es mit der **Story-Karte** (`karte.html`): Sie zeigt dieselben Fehler und
Warnungen, dazu die ganze Geschichte mit Lösungsweg. Über «Andere Datei prüfen» kann man
eine neue `story.json` direkt im Browser prüfen, ohne sie hochzuladen.

---

## Prompt für einen anderen Claude-Chat

So geht's:

1. Einen **neuen Chat** mit Claude öffnen.
2. Den Prompt unten kopieren und alles in **[ECKIGEN KLAMMERN]** ersetzen, vor allem
   eure Kapitelzusammenfassungen einfügen.
3. Die Antwort als `story.json` speichern (die alte Datei ersetzen).
4. Mit `node check-story.js` oder der Story-Karte (`karte.html`) prüfen und Fehler beheben
   (oder die Meldungen an Claude zurückgeben: «Behebe diese Fehler: …»).
5. Lokal testen (siehe `README.md`) und **den Inhalt mit dem Buch vergleichen**. Die KI kann
   sich irren – ihr kennt das Buch.

Der Prompt fasst die Buchkapitel automatisch zu Spielkapiteln zusammen (siehe «Umfang und
Spielzeit»). Claude listet am Schluss auf, welche Buchkapitel in welchem Spielkapitel
stecken – das solltet ihr kurz kontrollieren. Wenn die Antwort mittendrin abbricht, bittet
Claude, die Datei als Download zu erstellen.

```text
Du hilfst mir bei einem Schulprojekt. Wir bauen eine interaktive «Wähle deinen Weg»-Geschichte
im Minecraft-Stil zu einem Roman. Erstelle daraus eine Datei story.json – genau im Format unten.

ANGABEN
- Buchtitel: [TITEL DES ROMANS]
- Autor/in des Romans: [VORNAME NACHNAME]
- Zielgruppe: [z. B. 8. Klasse, ca. 14 Jahre]
- Man spielt aus der Sicht von: [NAME DER HAUPTFIGUR]
- Anzahl Buchkapitel: [z. B. 23]
- Anzahl Spielkapitel: [z. B. 12]
- Anzahl Quizfragen: [z. B. 10]
- Ein Durchgang soll höchstens 15 Minuten dauern.

KAPITELZUSAMMENFASSUNGEN
[HIER EURE ZUSAMMENFASSUNGEN EINFÜGEN – pro Kapitel ein Abschnitt mit Nummer und Titel]

UMFANG
- Fasse die Buchkapitel zu der oben genannten Anzahl Spielkapitel zusammen. Lege die
  Grenzen an Wendepunkte der Handlung, nicht stur alle 3 Kapitel. Nummeriere die
  Spielkapitel neu ab 1.
- Pro Spielkapitel genau 2 Szenen (beim letzten Spielkapitel darf die zweite Szene das
  Ende sein). Wähle die wichtigsten Entscheidungsmomente der zusammengefassten Kapitel.
- Lieber kurz und spannend als vollständig: Nebenhandlungen weglassen.

REGELN FÜR DEN INHALT
1. Schreibe alles in eigenen Worten. Keine wörtlichen Zitate aus dem Buch – auch keine
   einzelnen Sätze oder Dialogzeilen übernehmen.
2. Halte dich an die Handlung aus meinen Zusammenfassungen. Erfinde nichts dazu, was die
   Handlung verändert. Wenn etwas in den Zusammenfassungen fehlt, lass es weg statt zu raten.
3. Die Spielerin oder der Spieler ist die Hauptfigur. Szenentexte in der Du-Form
   («Du stehst am Hafen …»), 3 bis 4 kurze Sätze, HÖCHSTENS 60 Wörter, spannend und
   passend für die Zielgruppe. Was zwischen zwei Szenen passiert, in einem Halbsatz
   überbrücken.
4. Jede Szene endet an einem Entscheidungsmoment aus dem Buch.
5. Jede Szene ausser der letzten hat 2 oder 3 Wahlmöglichkeiten:
   - GENAU EINE Wahl folgt dem Buch. Sie bekommt "next" mit der ID der nächsten Szene.
   - Die anderen 1–2 Wahlen sind plausible, aber falsche Entscheidungen. Sie bekommen
     "gameOver" mit einer Erklärung in 1–2 Sätzen (höchstens 30 Wörter): was im Buch
     WIRKLICH passiert und warum die falsche Wahl schiefgegangen wäre. Beginne mit «Im Buch …».
   - Die falschen Wahlen sollen nicht albern sein, sondern zum Nachdenken anregen.
   - Die richtige Wahl steht nicht immer an derselben Position.
   - Wahltexte höchstens ca. 80 Zeichen.
6. Die letzte Szene der Geschichte hat KEIN Feld "choices" – das markiert das Ende.
7. "lektion" (pro Spielkapitel, 1–2 Sätze, höchstens 30 Wörter) wird beim BETRETEN des
   Kapitels angezeigt. Formuliere sie als Leitgedanke («Achte in diesem Kapitel darauf, …»)
   und verrate nicht, welche Wahl richtig ist. Kapiteltitel kurz (höchstens ca. 25 Zeichen).
8. "schluss": 2–3 Sätze Rückblick auf die ganze Geschichte und was man daraus lernen kann.
9. "quiz": Fragen zum Inhalt des Buches mit je 3 Antworten. "richtig" ist die Position der
   richtigen Antwort, gezählt ab 0 (0 = erste Antwort). Verteile die richtigen Antworten
   auf verschiedene Positionen.
10. Sprache: Deutsch mit Schweizer Rechtschreibung (ss statt ß).
11. Für Anführungszeichen im Text NUR «…» verwenden, nie gerade Anführungszeichen ("),
    weil diese die JSON-Datei kaputt machen.

FORMAT (genau so, keine zusätzlichen Felder)
{
  "meta": { "titel": "", "autor": "", "untertitel": "", "schluss": "" },
  "kapitel": [ { "nr": 1, "titel": "", "buchkapitel": "Kapitel 1 bis 3", "lektion": "" } ],
  "start": "k1s1",
  "szenen": [
    { "id": "k1s1", "kapitel": 1, "text": "",
      "choices": [
        { "text": "", "next": "k1s2" },
        { "text": "", "gameOver": "Was im Buch wirklich passiert" }
      ] }
  ],
  "quiz": [ { "frage": "", "antworten": ["", "", ""], "richtig": 0 } ]
}

Zum Format:
- "titel" = Buchtitel. "autor" wird so angezeigt, wie es dasteht – schreibe
  «nach dem Roman von [VORNAME NACHNAME]». "untertitel" = kurzer, motivierender Spruch
  (höchstens 30 Zeichen).
- Szenen-IDs: "k<Kapitelnummer>s<Szenennummer>", z. B. "k1s1", "k1s2", "k2s1".
- "buchkapitel" = welche Buchkapitel im Spielkapitel stecken, z. B. "Prolog bis Kapitel 2".
- "nr", "kapitel" und "richtig" sind Zahlen ohne Anführungszeichen.
- Jede Wahl hat entweder "next" ODER "gameOver", nie beides.
- Das Feld "bild" weglassen – Bilder fügen wir selbst hinzu.
- "start" ist die ID der ersten Szene.
- Neue Absätze im Text mit \n\n.

BEVOR DU ANTWORTEST, PRÜFE SELBST
- Ist es gültiges JSON (Kommas, Klammern, Anführungszeichen)?
- Zeigt jedes "next" auf eine Szenen-ID, die es gibt?
- Führt der Weg der richtigen Wahlen vom Start bis zur letzten Szene, und ist jede
  Szene erreichbar?
- Hat jede Szene ausser der letzten genau eine Wahl mit "next"?
- Liegt jedes "richtig" zwischen 0 und Anzahl Antworten minus 1?
- Hält jeder Szenentext die 60 Wörter ein?

AUSGABE
Gib die fertige story.json als Datei zum Herunterladen aus. Falls das nicht geht: als einen
einzigen Codeblock. Schreib danach:
1. eine kurze Liste, welche Buchkapitel in welchem Spielkapitel stecken
   (z. B. «Spielkapitel 1 = Buchkapitel 1–3»),
2. in 2–3 Sätzen, an welchen Stellen du dir unsicher warst, damit wir sie im Buch
   nachprüfen können.
```
