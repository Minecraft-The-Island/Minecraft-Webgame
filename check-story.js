#!/usr/bin/env node
/*
 * check-story.js – prüft eine story.json, bevor sie online geht.
 *
 *   node check-story.js                 prüft ./story.json
 *   node check-story.js andere.json     prüft eine andere Datei
 *
 * Braucht nur Node.js (keine npm-Pakete). Die Regeln stehen in
 * js/story-validator.js – dieselbe Datei benutzt auch die Web-App.
 *
 * Exit-Code: 0 = alles ok (Warnungen erlaubt), 1 = Fehler gefunden,
 *            2 = Datei fehlt oder ist kein gültiges JSON
 */
'use strict';

var fs = require('fs');
var path = require('path');
var V = require('./js/story-validator.js');

var useColor = process.stdout.isTTY && !process.env.NO_COLOR;
function paint(code, text) {
  return useColor ? '\u001b[' + code + 'm' + text + '\u001b[0m' : text;
}
// In GitHub Actions erscheinen Fehler/Warnungen zusätzlich als Markierung im Lauf
var inActions = process.env.GITHUB_ACTIONS === 'true';
function annotate(level, title, message) {
  if (!inActions) return;
  var clean = String(message).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  console.log('::' + level + ' title=' + title + '::' + clean);
}

var red = paint.bind(null, '31');
var yellow = paint.bind(null, '33');
var green = paint.bind(null, '32');
var bold = paint.bind(null, '1');
var dim = paint.bind(null, '2');

var file = path.resolve(process.argv[2] || path.join(__dirname, 'story.json'));
var shown = path.relative(process.cwd(), file);
if (!shown || shown.indexOf('..') === 0) shown = file;
console.log(bold('Prüfe ' + shown));
console.log('');

if (!fs.existsSync(file)) {
  console.log(red('✗ Datei nicht gefunden: ' + file));
  annotate('error', 'story.json', 'Datei nicht gefunden: ' + shown);
  process.exit(2);
}

var text = fs.readFileSync(file, 'utf8');
var parsed = V.parseJson(text);
if (!parsed.ok) {
  var e = parsed.error;
  console.log(red('✗ Kein gültiges JSON'));
  if (e.line) console.log(red('  Zeile ' + e.line + ', Spalte ' + e.column));
  console.log('  ' + e.message);
  if (e.snippet) {
    console.log('');
    console.log(e.snippet);
  }
  console.log('');
  console.log(dim('Tipps: Komma nach dem letzten Eintrag? Komma zwischen zwei Einträgen vergessen?'));
  console.log(dim('       Gerade Anführungszeichen " im Text als \\" schreiben oder «…» verwenden.'));
  annotate('error', 'story.json ist kein gültiges JSON',
    (e.line ? 'Zeile ' + e.line + ', Spalte ' + e.column + ': ' : '') + e.message);
  process.exit(2);
}

var story = parsed.data;
var result = V.validate(story);
var errors = result.errors.slice();
var warnings = result.warnings.slice();

// Zusätzlich (nur hier möglich): Gibt es die Dateien wirklich?
// Jeder Pfadteil wird exakt verglichen: Mac und Windows finden "Bild.PNG" auch
// als "bild.png", GitHub Pages aber nicht.
var baseDir = path.dirname(file);
function exists(rel) {
  var parts = rel.replace(/^\/+/, '').split(/[?#]/)[0].split(/[\/\\]/);
  var dir = baseDir;
  for (var i = 0; i < parts.length; i++) {
    var name = parts[i];
    if (name === '' || name === '.') continue;
    if (name === '..') {
      dir = path.dirname(dir);
      continue;
    }
    var entries;
    try {
      entries = fs.readdirSync(dir);
    } catch (e) {
      return false; // kein Ordner (oder nicht lesbar)
    }
    // Umlaute vergleichbar machen (macOS speichert Dateinamen zerlegt)
    var wanted = name.normalize('NFC');
    var found = entries.some(function (entry) { return entry.normalize('NFC') === wanted; });
    if (!found) return false;
    dir = path.join(dir, name);
  }
  return true;
}
V.achievementIcons(story).forEach(function (icon) {
  if (!exists('img/erfolg-' + icon + '.svg')) {
    warnings.push('Erfolgs-Icon "img/erfolg-' + icon + '.svg" wurde nicht gefunden.');
  }
});
if (story && story.meta && typeof story.meta === 'object') {
  [['erweiterung', 'seite'], ['freischalten', 'seite'], ['freischalten', 'datei']].forEach(function (p) {
    var o = story.meta[p[0]];
    var rel = o && typeof o[p[1]] === 'string' ? o[p[1]] : '';
    if (!rel || /^[a-z]+:\/\//i.test(rel)) return;
    if (rel === './' || /\/$/.test(rel)) rel += 'index.html';
    if (!exists(rel)) warnings.push('meta.' + p[0] + '.' + p[1] + ': "' + o[p[1]] + '" wurde nicht gefunden.');
  });
}
if (story && Array.isArray(story.szenen)) {
  story.szenen.forEach(function (s) {
    if (!s || typeof s.bild !== 'string' || s.bild.trim() === '') return;
    if (/^[a-z]+:\/\//i.test(s.bild)) return;
    if (!exists(s.bild)) {
      warnings.push('Szene "' + s.id + '": Bild "' + s.bild + '" wurde nicht gefunden (Gross-/Kleinschreibung beachten).');
    }
  });
}

if (errors.length) {
  console.log(red(bold('✗ ' + errors.length + ' Fehler')));
  errors.forEach(function (m) {
    console.log(red('  • ') + m);
    annotate('error', shown, m);
  });
  console.log('');
}
if (warnings.length) {
  console.log(yellow(bold('! ' + warnings.length + (warnings.length === 1 ? ' Warnung' : ' Warnungen'))));
  warnings.forEach(function (m) {
    console.log(yellow('  • ') + m);
    annotate('warning', shown, m);
  });
  console.log('');
}

// Übersicht (nur wenn die Grundstruktur stimmt)
if (!errors.length) {
  var g = V.analyze(story);
  var reachableEnds = g.ends.filter(function (id) { return g.distStart[id] !== undefined; });
  var gameOvers = 0;
  story.szenen.forEach(function (s) {
    (Array.isArray(s.choices) ? s.choices : []).forEach(function (c) {
      if (c && c.gameOver !== undefined) gameOvers++;
    });
  });
  var quizCount = Array.isArray(story.quiz) ? story.quiz.length : 0;
  var shortest = g.distEnd[story.start];

  console.log(bold('Übersicht'));
  console.log('  Titel:            ' + story.meta.titel);
  console.log('  Kapitel:          ' + story.kapitel.length);
  story.kapitel.slice().sort(function (a, b) { return a.nr - b.nr; }).forEach(function (k) {
    var count = story.szenen.filter(function (s) { return s.kapitel === k.nr; }).length;
    console.log(dim('                    ' + k.nr + '. ' + k.titel + ' (' + count + (count === 1 ? ' Szene)' : ' Szenen)')));
  });
  console.log('  Szenen:           ' + story.szenen.length);
  console.log('  Enden:            ' + reachableEnds.length + ' (' + reachableEnds.join(', ') + ')');
  console.log('  Game-Over-Wahlen: ' + gameOvers);
  console.log('  Kürzester Weg:    ' + shortest + (shortest === 1 ? ' Entscheidung' : ' Entscheidungen') + ' bis zum Ende');
  console.log('  Quizfragen:       ' + quizCount);
  if (Array.isArray(story.erfolge)) console.log('  Eigene Erfolge:   ' + story.erfolge.length);
  if (story.meta.freischalten) console.log('  Gesperrt bis:     ' + story.meta.freischalten.datei + ' durchgespielt ist');
  var time = V.estimatePlaytime(story, g);
  if (time) {
    var line = 'ca. ' + time.minutes + ' min (Ziel: höchstens ' + time.target + ' min, ' + time.words + ' Wörter)';
    console.log('  Spielzeit:        ' + (time.minutes > time.target ? yellow(line) : line));
  }
  console.log('');
}

if (errors.length) {
  console.log(red('Bitte die Fehler beheben – sonst zeigt die Web-App eine Fehlerseite.'));
  process.exit(1);
}
console.log(green(warnings.length
  ? '✓ Keine Fehler. Die Warnungen solltest du dir trotzdem anschauen.'
  : '✓ Alles in Ordnung!'));
process.exit(0);
