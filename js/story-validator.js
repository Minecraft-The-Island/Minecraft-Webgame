/*
 * story-validator.js
 * Prüft eine story.json und berechnet den Szenen-Graphen.
 * Wird von der Web-App (Browser) UND von check-story.js (Node) benutzt,
 * damit beide genau dieselben Regeln anwenden.
 *
 *   StoryValidator.validate(story)   -> { errors: [...], warnings: [...] }
 *   StoryValidator.analyze(story)    -> Graph-Infos (Distanzen, Enden, Kapitelstarts)
 *   StoryValidator.solutionPath(graph, start) -> kürzester Weg zum Ende
 *   StoryValidator.estimatePlaytime(story)    -> { minutes, seconds, words, scenes, target }
 *   StoryValidator.parseJson(text)   -> { ok, data } oder { ok:false, error:{ message, line, column, snippet } }
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.StoryValidator = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KNOWN_KEYS = {
    root: ['meta', 'kapitel', 'start', 'szenen', 'quiz', 'erfolge'],
    meta: ['titel', 'autor', 'untertitel', 'schluss', 'zielzeit', 'erweiterung', 'freischalten'],
    erweiterung: ['titel', 'text', 'seite'],
    freischalten: ['datei', 'seite', 'text'],
    kapitel: ['nr', 'titel', 'buchkapitel', 'lektion'],
    szene: ['id', 'kapitel', 'text', 'bild', 'choices'],
    choice: ['text', 'next', 'gameOver'],
    quiz: ['frage', 'antworten', 'richtig'],
    erfolg: ['id', 'icon', 'name', 'text', 'typ', 'wert']
  };

  // Erfolgs-Arten (siehe STORY_FORMAT.md); bei denen mit true braucht es "wert"
  var ACHIEVEMENT_TYPES = {
    'tode': true,
    'kapitel': true,
    'kapitel-sauber': true,
    'lektionen': false,
    'fallen': false,
    'ende': false,
    'makellos': false,
    'quiz': false
  };

  function isObj(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  function isStr(v) {
    return typeof v === 'string';
  }

  function isFilledStr(v) {
    return typeof v === 'string' && v.trim() !== '';
  }

  function isInt(v) {
    return typeof v === 'number' && isFinite(v) && Math.floor(v) === v;
  }

  function q(v) {
    return '"' + String(v) + '"';
  }

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  // Unbekannte Felder melden (Tippfehler wie "gameover" statt "gameOver")
  function checkUnknownKeys(obj, kind, where, warn) {
    var known = KNOWN_KEYS[kind];
    Object.keys(obj).forEach(function (key) {
      if (known.indexOf(key) !== -1) return;
      var hint = '';
      for (var i = 0; i < known.length; i++) {
        if (known[i].toLowerCase() === key.toLowerCase().replace(/[_\s-]/g, '')) {
          hint = ' – meintest du ' + q(known[i]) + '?';
          break;
        }
      }
      warn(where + ': unbekanntes Feld ' + q(key) + ' wird ignoriert' + hint);
    });
  }

  // meta.erweiterung / meta.freischalten: Objekt mit Pflichtfeldern aus Text
  function checkLink(meta, key, required, err, warn) {
    if (!hasOwn(meta, key)) return;
    var obj = meta[key];
    var where = 'meta.' + key;
    if (!isObj(obj)) {
      err(where + ' muss ein Objekt { … } sein.');
      return;
    }
    checkUnknownKeys(obj, key, where, warn);
    required.forEach(function (f) {
      if (!isFilledStr(obj[f])) err(where + '.' + f + ' fehlt oder ist leer.');
    });
    Object.keys(obj).forEach(function (f) {
      if (hasOwn(obj, f) && !isStr(obj[f])) err(where + '.' + f + ' muss Text sein.');
    });
    ['seite', 'datei'].forEach(function (f) {
      if (isStr(obj[f]) && (obj[f].charAt(0) === '/' || /^[a-z]+:\/\//i.test(obj[f]))) {
        warn(where + '.' + f + ' sollte ein relativer Pfad sein, z. B. "vollversion.html" – sonst klappt es auf GitHub Pages nicht.');
      }
    });
  }

  function sceneLabel(scene, index) {
    if (isObj(scene) && isFilledStr(scene.id)) return 'Szene ' + q(scene.id);
    return 'szenen[' + index + ']';
  }

  /* ------------------------------------------------------------------ Graph */

  function analyze(story) {
    var szenen = (story && Array.isArray(story.szenen)) ? story.szenen : [];
    var byId = {};
    var order = [];
    szenen.forEach(function (s) {
      if (isObj(s) && isFilledStr(s.id) && !hasOwn(byId, s.id)) {
        byId[s.id] = s;
        order.push(s.id);
      }
    });

    var succ = {};
    var pred = {};
    var ends = [];
    order.forEach(function (id) {
      succ[id] = [];
      pred[id] = pred[id] || [];
    });
    order.forEach(function (id) {
      var s = byId[id];
      var choices = Array.isArray(s.choices) ? s.choices : [];
      if (choices.length === 0) ends.push(id);
      choices.forEach(function (c) {
        if (isObj(c) && isStr(c.next) && hasOwn(byId, c.next) && succ[id].indexOf(c.next) === -1) {
          succ[id].push(c.next);
          pred[c.next].push(id);
        }
      });
    });

    // Breitensuche vom Start: Distanz + Reihenfolge
    var distStart = {};
    var bfsOrder = [];
    var start = story && story.start;
    if (isStr(start) && hasOwn(byId, start)) {
      distStart[start] = 0;
      var queue = [start];
      while (queue.length) {
        var cur = queue.shift();
        bfsOrder.push(cur);
        succ[cur].forEach(function (n) {
          if (!hasOwn(distStart, n)) {
            distStart[n] = distStart[cur] + 1;
            queue.push(n);
          }
        });
      }
    }

    // Rückwärts-Breitensuche von allen Enden: Distanz bis zum nächsten Ende
    var distEnd = {};
    var rq = [];
    ends.forEach(function (id) {
      distEnd[id] = 0;
      rq.push(id);
    });
    while (rq.length) {
      var r = rq.shift();
      pred[r].forEach(function (p) {
        if (!hasOwn(distEnd, p)) {
          distEnd[p] = distEnd[r] + 1;
          rq.push(p);
        }
      });
    }

    // Erste Szene jedes Kapitels (in Spielreihenfolge, sonst Dateireihenfolge)
    var chapterEntry = {};
    bfsOrder.forEach(function (id) {
      var k = byId[id].kapitel;
      if (!hasOwn(chapterEntry, k)) chapterEntry[k] = id;
    });
    order.forEach(function (id) {
      var k = byId[id].kapitel;
      if (!hasOwn(chapterEntry, k)) chapterEntry[k] = id;
    });

    var maxDist = 0;
    Object.keys(distStart).forEach(function (id) {
      if (distStart[id] > maxDist) maxDist = distStart[id];
    });

    return {
      byId: byId,
      order: order,
      succ: succ,
      ends: ends,
      distStart: distStart,
      distEnd: distEnd,
      bfsOrder: bfsOrder,
      chapterEntry: chapterEntry,
      maxDist: maxDist
    };
  }

  // Kürzester Weg vom Start zu einem Ende («Lösungsweg»):
  // [{ id, choice }, …, { id: Ende, choice: null }] oder null
  function solutionPath(graph, start) {
    if (!graph || !hasOwn(graph.distEnd, start)) return null;
    var steps = [];
    var id = start;
    while (graph.distEnd[id] > 0 && steps.length < 10000) {
      var pick = null;
      var choices = Array.isArray(graph.byId[id].choices) ? graph.byId[id].choices : [];
      for (var i = 0; i < choices.length && !pick; i++) {
        var c = choices[i];
        if (isObj(c) && isStr(c.next) && graph.distEnd[c.next] === graph.distEnd[id] - 1) pick = c;
      }
      if (!pick) break;
      steps.push({ id: id, choice: pick });
      id = pick.next;
    }
    steps.push({ id: id, choice: null });
    return steps;
  }

  /* -------------------------------------------------------------- Spielzeit */

  // Grobe Schätzung für einen Durchgang auf dem Lösungsweg: lesen mit ca.
  // 200 Wörtern pro Minute, pro Klick 3 Sekunden (inkl. Überlegen), bei jeder
  // vierten Entscheidung ein Tod mit Respawn, dazu Lektionen, Schluss und Quiz.
  // (Erste Fassung rechnete mit 160 Wörtern und 4 s – echte Durchgänge waren schneller.)
  var TARGET_MINUTES = 15;
  var WORDS_PER_SECOND = 200 / 60;
  var CLICK_SECONDS = 3;
  var DEATH_RATE = 0.25;

  function targetMinutes(story) {
    var z = story && isObj(story.meta) ? story.meta.zielzeit : undefined;
    return isInt(z) && z > 0 ? z : TARGET_MINUTES;
  }

  function countWords(v) {
    if (!isStr(v)) return 0;
    return v.split(/\s+/).filter(function (w) { return /[0-9A-Za-zÀ-ÿ]/.test(w); }).length;
  }

  function estimatePlaytime(story, graph) {
    graph = graph || analyze(story);
    var path = solutionPath(graph, story && story.start);
    if (!path) return null;

    var chapters = {};
    (Array.isArray(story.kapitel) ? story.kapitel : []).forEach(function (k) {
      if (isObj(k) && !hasOwn(chapters, k.nr)) chapters[k.nr] = k;
    });

    var words = 0;
    var clicks = 0;
    var overWords = 0;
    var overCount = 0;
    var seenChapter = {};
    path.forEach(function (step) {
      var s = graph.byId[step.id];
      if (!hasOwn(seenChapter, s.kapitel) && hasOwn(chapters, s.kapitel)) {
        seenChapter[s.kapitel] = true;
        words += countWords(chapters[s.kapitel].titel) + countWords(chapters[s.kapitel].lektion);
        clicks++;
      }
      words += countWords(s.text);
      clicks++;
      (Array.isArray(s.choices) ? s.choices : []).forEach(function (c) {
        if (!isObj(c)) return;
        words += countWords(c.text);
        if (isStr(c.gameOver)) {
          overWords += countWords(c.gameOver);
          overCount++;
        }
      });
    });

    var deaths = overCount ? (path.length - 1) * DEATH_RATE : 0;
    words += deaths * (overWords / overCount || 0);
    clicks += deaths;

    if (isObj(story.meta)) {
      words += countWords(story.meta.schluss);
      clicks++;
    }
    (Array.isArray(story.quiz) ? story.quiz : []).forEach(function (f) {
      if (!isObj(f)) return;
      words += countWords(f.frage);
      (Array.isArray(f.antworten) ? f.antworten : []).forEach(function (a) { words += countWords(a); });
      clicks += 2; // antworten + weiter
    });

    var seconds = words / WORDS_PER_SECOND + clicks * CLICK_SECONDS;
    return {
      seconds: Math.round(seconds),
      minutes: Math.max(1, Math.round(seconds / 60)),
      words: Math.round(words),
      scenes: path.length,
      target: targetMinutes(story)
    };
  }

  // Fortschritt 0..1 einer Szene (für die XP-Leiste)
  function progressOf(graph, id) {
    if (!graph || !hasOwn(graph.byId, id)) return 0;
    var de = graph.distEnd[id];
    var ds = graph.distStart[id];
    if (de === 0) return 1;
    if (ds === undefined) return 0;
    if (de === undefined) return graph.maxDist ? ds / (graph.maxDist + 1) : 0;
    return ds / (ds + de);
  }

  /* ------------------------------------------------------------- Validierung */

  function validate(story) {
    var errors = [];
    var warnings = [];
    function err(msg) { errors.push(msg); }
    function warn(msg) { warnings.push(msg); }

    if (!isObj(story)) {
      err('Die Datei muss ein JSON-Objekt sein, also mit { beginnen und mit } enden.');
      return { errors: errors, warnings: warnings };
    }
    checkUnknownKeys(story, 'root', 'Oberste Ebene', warn);

    /* meta */
    var meta = story.meta;
    if (!isObj(meta)) {
      err('"meta" fehlt oder ist kein Objekt { … }.');
    } else {
      checkUnknownKeys(meta, 'meta', 'meta', warn);
      if (!isFilledStr(meta.titel)) err('meta.titel fehlt oder ist leer.');
      ['autor', 'untertitel', 'schluss'].forEach(function (key) {
        if (!hasOwn(meta, key)) {
          warn('meta.' + key + ' fehlt (wird leer gelassen). Wenn gewollt: "' + key + '": "" eintragen.');
        } else if (!isStr(meta[key])) {
          err('meta.' + key + ' muss Text in Anführungszeichen sein.');
        }
      });
      if (isStr(meta.schluss) && meta.schluss.trim() === '') {
        warn('meta.schluss ist leer – am Ende wird kein Schlusstext angezeigt.');
      }
      if (hasOwn(meta, 'zielzeit') && !(isInt(meta.zielzeit) && meta.zielzeit > 0)) {
        err('meta.zielzeit muss eine ganze Zahl in Minuten sein (ohne Anführungszeichen), z. B. 15.');
      }
      checkLink(meta, 'erweiterung', ['titel', 'seite'], err, warn);
      checkLink(meta, 'freischalten', ['datei', 'seite'], err, warn);
      if (isObj(meta.freischalten) && isFilledStr(meta.freischalten.datei)) {
        var datei = meta.freischalten.datei;
        if (!/\.json$/i.test(datei)) {
          warn('meta.freischalten.datei sollte eine .json-Datei sein, z. B. "story.json".');
        }
        // Gemerkt wird «durchgespielt» unter dem reinen Dateinamen (data-story der Seite)
        if (/[\/\\]/.test(datei) && datei.charAt(0) !== '/' && !/^[a-z]+:\/\//i.test(datei)) {
          warn('meta.freischalten.datei sollte nur der Dateiname sein, z. B. "story.json" – ohne "./" und ohne Ordner' +
            (/^(?:\.\/)+[^\/\\]+$/.test(datei) ? ' ("./" wird ignoriert).' : ', sonst bleibt die Seite gesperrt.'));
        }
      }
    }

    /* kapitel */
    var chapterNrs = {};
    if (!Array.isArray(story.kapitel) || story.kapitel.length === 0) {
      err('"kapitel" fehlt oder ist leer. Es braucht mindestens ein Kapitel [ { "nr": 1, … } ].');
    } else {
      story.kapitel.forEach(function (k, i) {
        var where = 'kapitel[' + i + ']';
        if (!isObj(k)) {
          err(where + ' ist kein Objekt { … }.');
          return;
        }
        checkUnknownKeys(k, 'kapitel', where, warn);
        if (!isInt(k.nr) || k.nr < 1) {
          err(where + ': "nr" muss eine ganze Zahl ab 1 sein (ohne Anführungszeichen), gefunden: ' + JSON.stringify(k.nr) + '.');
        } else if (hasOwn(chapterNrs, k.nr)) {
          err(where + ': Kapitel-Nummer ' + k.nr + ' kommt doppelt vor.');
        } else {
          chapterNrs[k.nr] = true;
          where = 'Kapitel ' + k.nr;
        }
        if (!isFilledStr(k.titel)) err(where + ': "titel" fehlt oder ist leer.');
        if (hasOwn(k, 'buchkapitel') && !isStr(k.buchkapitel)) {
          err(where + ': "buchkapitel" muss Text sein, z. B. "Kapitel 3 bis 5".');
        }
        if (hasOwn(k, 'lektion') && !isStr(k.lektion)) {
          err(where + ': "lektion" muss Text sein.');
        } else if (!isFilledStr(k.lektion)) {
          warn(where + ': "lektion" fehlt oder ist leer – beim Kapitelwechsel wird keine Buchseite gezeigt.');
        }
      });
    }

    /* szenen */
    var ids = {};
    var chapterHasScene = {};
    if (!Array.isArray(story.szenen) || story.szenen.length === 0) {
      err('"szenen" fehlt oder ist leer.');
    } else {
      // Erst alle IDs sammeln, damit next-Verweise geprüft werden können
      story.szenen.forEach(function (s, i) {
        if (!isObj(s)) return;
        if (!isFilledStr(s.id)) return;
        if (hasOwn(ids, s.id)) {
          err('Szene ' + q(s.id) + ' (szenen[' + i + ']): die ID kommt doppelt vor.');
        } else {
          ids[s.id] = i;
        }
      });

      story.szenen.forEach(function (s, i) {
        var where = sceneLabel(s, i);
        if (!isObj(s)) {
          err('szenen[' + i + '] ist kein Objekt { … }.');
          return;
        }
        checkUnknownKeys(s, 'szene', where, warn);
        if (!isFilledStr(s.id)) err('szenen[' + i + ']: "id" fehlt oder ist leer.');
        else if (/\s/.test(s.id)) warn(where + ': die ID enthält Leerzeichen – besser nur Buchstaben/Zahlen wie "k1s2".');

        if (!isInt(s.kapitel)) {
          err(where + ': "kapitel" muss eine Kapitel-Nummer sein (ohne Anführungszeichen), gefunden: ' + JSON.stringify(s.kapitel) + '.');
        } else if (Array.isArray(story.kapitel) && !hasOwn(chapterNrs, s.kapitel)) {
          err(where + ': Kapitel ' + s.kapitel + ' gibt es in "kapitel" nicht.');
        } else {
          chapterHasScene[s.kapitel] = true;
          var m = isStr(s.id) ? /^k(\d+)s\d+$/i.exec(s.id) : null;
          if (m && Number(m[1]) !== s.kapitel) {
            warn(where + ': die ID deutet auf Kapitel ' + m[1] + ', die Szene steht aber in Kapitel ' + s.kapitel + '.');
          }
        }

        if (!isFilledStr(s.text)) err(where + ': "text" fehlt oder ist leer.');

        if (hasOwn(s, 'bild')) {
          if (!isStr(s.bild)) {
            err(where + ': "bild" muss ein Dateipfad als Text sein.');
          } else if (s.bild.trim() !== '') {
            if (s.bild.charAt(0) === '/') {
              warn(where + ': "bild" beginnt mit "/" – auf GitHub Pages funktioniert das nicht. Relativ schreiben, z. B. "bilder/' + s.bild.replace(/^\/+/, '').split('/').pop() + '".');
            }
            if (s.bild.indexOf('\\') !== -1) warn(where + ': "bild" enthält "\\" – im Web immer "/" verwenden.');
            if (/^[a-z]+:\/\//i.test(s.bild)) warn(where + ': "bild" zeigt auf eine externe Adresse – besser die Datei ins Projekt legen.');
          }
        }

        if (!hasOwn(s, 'choices')) return; // Ende der Geschichte
        if (!Array.isArray(s.choices)) {
          err(where + ': "choices" muss eine Liste [ … ] sein.');
          return;
        }
        var nextCount = 0;
        s.choices.forEach(function (c, j) {
          var cw = where + ', Wahl ' + (j + 1);
          if (!isObj(c)) {
            err(cw + ' ist kein Objekt { … }.');
            return;
          }
          checkUnknownKeys(c, 'choice', cw, warn);
          if (!isFilledStr(c.text)) err(cw + ': "text" fehlt oder ist leer.');
          var hasNext = hasOwn(c, 'next');
          var hasOver = hasOwn(c, 'gameOver');
          if (hasNext && hasOver) {
            err(cw + ': hat "next" UND "gameOver" – es darf nur eines davon geben.');
          } else if (!hasNext && !hasOver) {
            err(cw + ': braucht entweder "next" (weiter) oder "gameOver" (Tod mit Erklärung).');
          } else if (hasNext) {
            if (!isFilledStr(c.next)) {
              err(cw + ': "next" muss eine Szenen-ID als Text sein.');
            } else if (!hasOwn(ids, c.next)) {
              err(cw + ': "next" verweist auf ' + q(c.next) + ' – diese Szene gibt es nicht.');
            } else {
              nextCount++;
              if (c.next === s.id) warn(cw + ': "next" zeigt auf die eigene Szene (Endlosschleife).');
            }
          } else if (!isFilledStr(c.gameOver)) {
            err(cw + ': "gameOver" muss eine Erklärung als Text enthalten.');
          }
        });
        if (s.choices.length > 0 && nextCount === 0) {
          err(where + ': keine Wahl führt weiter (nur "gameOver") – hier bleibt man stecken. Mindestens eine Wahl braucht "next".');
        }
        if (nextCount > 1) {
          warn(where + ': ' + nextCount + ' Wahlen führen weiter. Erlaubt, aber normalerweise folgt genau eine Wahl dem Buch.');
        }
      });

      if (Array.isArray(story.kapitel)) {
        story.kapitel.forEach(function (k) {
          if (isObj(k) && isInt(k.nr) && !chapterHasScene[k.nr]) {
            warn('Kapitel ' + k.nr + ' hat keine einzige Szene.');
          }
        });
      }
    }

    /* start */
    if (!isFilledStr(story.start)) {
      err('"start" fehlt – dort steht die ID der ersten Szene, z. B. "k1s1".');
    } else if (Array.isArray(story.szenen) && !hasOwn(ids, story.start)) {
      err('"start" verweist auf ' + q(story.start) + ' – diese Szene gibt es nicht.');
    }

    /* Erreichbarkeit (nur sinnvoll, wenn die Grundstruktur stimmt) */
    if (Array.isArray(story.szenen) && isFilledStr(story.start) && hasOwn(ids, story.start)) {
      var g = analyze(story);
      var unreachable = g.order.filter(function (id) { return !hasOwn(g.distStart, id); });
      if (unreachable.length) {
        warn('Diese Szenen sind vom Start aus nicht erreichbar: ' + unreachable.map(q).join(', ') + '.');
      }
      var reachableEnds = g.ends.filter(function (id) { return hasOwn(g.distStart, id); });
      if (reachableEnds.length === 0) {
        err('Vom Start aus ist kein Ende erreichbar (Ende = Szene ohne "choices"). Die Geschichte kann nie fertig werden.');
      } else {
        var stuck = g.bfsOrder.filter(function (id) { return !hasOwn(g.distEnd, id); });
        if (stuck.length) {
          warn('Von diesen Szenen aus kommt man nie zu einem Ende (Schleife): ' + stuck.map(q).join(', ') + '.');
        }
        var time = errors.length ? null : estimatePlaytime(story, g);
        if (time && time.minutes > time.target) {
          warn('Geschätzte Spielzeit ca. ' + time.minutes + ' Minuten – Ziel sind höchstens ' + time.target +
            ' (meta.zielzeit). Texte kürzen oder Kapitel zusammenlegen.');
        }
      }
    }

    /* quiz */
    if (!hasOwn(story, 'quiz')) {
      warn('"quiz" fehlt – am Ende gibt es kein Quiz.');
    } else if (!Array.isArray(story.quiz)) {
      err('"quiz" muss eine Liste [ … ] sein.');
    } else {
      if (story.quiz.length === 0) warn('"quiz" ist leer – am Ende gibt es kein Quiz.');
      story.quiz.forEach(function (f, i) {
        var where = 'Quizfrage ' + (i + 1);
        if (!isObj(f)) {
          err(where + ' ist kein Objekt { … }.');
          return;
        }
        checkUnknownKeys(f, 'quiz', where, warn);
        if (!isFilledStr(f.frage)) err(where + ': "frage" fehlt oder ist leer.');
        if (!Array.isArray(f.antworten) || f.antworten.length < 2) {
          err(where + ': "antworten" muss eine Liste mit mindestens 2 Antworten sein.');
          return;
        }
        f.antworten.forEach(function (a, j) {
          if (!isFilledStr(a)) err(where + ': Antwort ' + (j + 1) + ' ist leer oder kein Text.');
        });
        if (!isInt(f.richtig)) {
          err(where + ': "richtig" muss eine Zahl sein (0 = erste Antwort, 1 = zweite, …), gefunden: ' + JSON.stringify(f.richtig) + '.');
        } else if (f.richtig < 0 || f.richtig >= f.antworten.length) {
          err(where + ': "richtig" ist ' + f.richtig + ', erlaubt ist 0 bis ' + (f.antworten.length - 1) +
            ' (Zählung beginnt bei 0).');
        }
      });
    }

    /* erfolge (optional – sonst gelten die Standard-Erfolge der App) */
    if (hasOwn(story, 'erfolge')) {
      if (!Array.isArray(story.erfolge) || story.erfolge.length === 0) {
        err('"erfolge" muss eine Liste [ … ] mit mindestens einem Erfolg sein (oder ganz weglassen).');
      } else {
        var achIds = {};
        story.erfolge.forEach(function (a, i) {
          var where = 'Erfolg ' + (i + 1);
          if (!isObj(a)) {
            err(where + ' ist kein Objekt { … }.');
            return;
          }
          if (isFilledStr(a.name)) where += ' (' + q(a.name) + ')';
          checkUnknownKeys(a, 'erfolg', where, warn);
          if (!isFilledStr(a.id)) {
            err(where + ': "id" fehlt oder ist leer.');
          } else if (hasOwn(achIds, a.id)) {
            err(where + ': die ID ' + q(a.id) + ' kommt doppelt vor.');
          } else {
            achIds[a.id] = true;
          }
          if (!isFilledStr(a.name)) err(where + ': "name" fehlt oder ist leer.');
          if (!isFilledStr(a.text)) err(where + ': "text" fehlt oder ist leer.');
          if (hasOwn(a, 'icon') && !(isStr(a.icon) && /^[a-z0-9-]+$/.test(a.icon))) {
            err(where + ': "icon" ist der Name einer Datei img/erfolg-NAME.svg, nur Kleinbuchstaben, Zahlen und "-".');
          }
          if (!isStr(a.typ) || !hasOwn(ACHIEVEMENT_TYPES, a.typ)) {
            err(where + ': "typ" muss eines davon sein: ' + Object.keys(ACHIEVEMENT_TYPES).map(q).join(', ') +
              '. Gefunden: ' + JSON.stringify(a.typ) + '.');
            return;
          }
          if (ACHIEVEMENT_TYPES[a.typ]) {
            if (!isInt(a.wert) || a.wert < 1) {
              err(where + ': Typ ' + q(a.typ) + ' braucht "wert" als ganze Zahl ab 1.');
            } else if (a.typ === 'kapitel' && !hasOwn(chapterNrs, a.wert)) {
              err(where + ': Kapitel ' + a.wert + ' gibt es nicht.');
            } else if (a.typ === 'kapitel-sauber' && Array.isArray(story.kapitel) && a.wert > story.kapitel.length) {
              err(where + ': es gibt nur ' + story.kapitel.length + ' Kapitel, "wert" ist ' + a.wert + '.');
            }
          } else if (hasOwn(a, 'wert')) {
            warn(where + ': Typ ' + q(a.typ) + ' braucht keinen "wert" – er wird ignoriert.');
          }
        });
      }
    }

    return { errors: errors, warnings: warnings };
  }

  // Alle Icon-Namen, die eine Geschichte braucht (für check-story.js)
  function achievementIcons(story) {
    if (!isObj(story) || !Array.isArray(story.erfolge)) return [];
    var out = [];
    story.erfolge.forEach(function (a) {
      var icon = isObj(a) && isFilledStr(a.icon) ? a.icon : 'stern';
      if (out.indexOf(icon) === -1) out.push(icon);
    });
    return out;
  }

  /* ------------------------------------------------------------ JSON parsen */

  function parseJson(text) {
    var src = String(text).replace(/^﻿/, '');
    try {
      return { ok: true, data: JSON.parse(src) };
    } catch (e) {
      return { ok: false, error: describeJsonError(src, e) };
    }
  }

  function describeJsonError(src, e) {
    var msg = (e && e.message) ? e.message : String(e);
    var line = null;
    var column = null;
    var m = /line (\d+) column (\d+)/i.exec(msg);
    if (m) {
      line = Number(m[1]);
      column = Number(m[2]);
    } else {
      m = /position (\d+)/i.exec(msg);
      if (m) {
        var pos = Number(m[1]);
        var before = src.slice(0, pos).split('\n');
        line = before.length;
        column = before[before.length - 1].length + 1;
      }
    }
    var snippet = '';
    if (line !== null) {
      var lines = src.split('\n');
      var from = Math.max(0, line - 3);
      var to = Math.min(lines.length, line + 1);
      var out = [];
      for (var i = from; i < to; i++) {
        var nr = String(i + 1);
        while (nr.length < 4) nr = ' ' + nr;
        out.push((i + 1 === line ? '>' : ' ') + nr + ' | ' + lines[i]);
        if (i + 1 === line && column) {
          out.push('        ' + new Array(column).join(' ') + '^');
        }
      }
      snippet = out.join('\n');
    }
    return { message: msg, line: line, column: column, snippet: snippet };
  }

  return {
    validate: validate,
    analyze: analyze,
    solutionPath: solutionPath,
    estimatePlaytime: estimatePlaytime,
    progressOf: progressOf,
    achievementIcons: achievementIcons,
    achievementTypes: Object.keys(ACHIEVEMENT_TYPES),
    parseJson: parseJson
  };
});
