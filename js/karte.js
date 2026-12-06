/*
 * karte.js – zeichnet die Story-Karte: Prüfergebnis, Lösungsweg,
 * alle Szenen pro Kapitel mit ihren Wahlen und das Quiz mit Lösungen.
 * Prüft story.json vom Server oder eine lokale Datei (Auswahl oder Drag & Drop).
 * Alle Texte aus der Datei werden nur als Text eingesetzt, nie als HTML.
 */
(function () {
  'use strict';

  var V = window.StoryValidator;
  var out = document.getElementById('k-out');
  var localChosen = false; // Lokale Datei gewählt? Dann die Server-Antwort nicht mehr zeigen

  // Welche Datei? karte.html?datei=story-voll.json – nur einfache .json-Namen im selben Ordner
  var FILE = (function () {
    var m = /[?&]datei=([^&#]*)/.exec(location.search);
    var name = m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
    return /^[A-Za-z0-9_-]+\.json$/.test(name) ? name : 'story.json';
  })();

  function $(id) {
    return document.getElementById(id);
  }

  function el(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }

  function isObj(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  function filled(v) {
    return typeof v === 'string' && v.trim() !== '';
  }

  function paragraphs(parent, text) {
    String(text || '').split(/\n+/).forEach(function (part) {
      if (part.trim()) parent.appendChild(el('p', null, part.trim()));
    });
  }

  function anchor(id) {
    return 'szene-' + String(id).replace(/[^A-Za-z0-9_-]/g, '_');
  }

  function section(title, className) {
    var s = el('section', 'k-section' + (className ? ' ' + className : ''));
    s.appendChild(el('h2', 'section-title', title));
    out.appendChild(s);
    return s;
  }

  function tag(text, kind) {
    return el('span', 'k-tag k-tag--' + kind, text);
  }

  /* ------------------------------------------------------------ Prüfung */

  function renderCheck(result) {
    var s = section('Prüfung', 'k-check');
    var box = el('div', 'panel');
    s.appendChild(box);

    var status = el('p', 'k-status');
    box.appendChild(status);

    var errList = el('ul', 'k-list k-list--bad');
    var warnList = el('ul', 'k-list k-list--warn');
    result.errors.forEach(function (m) { errList.appendChild(el('li', null, m)); });
    result.warnings.forEach(function (m) { warnList.appendChild(el('li', null, m)); });
    box.appendChild(errList);
    box.appendChild(warnList);

    function update() {
      var e = errList.children.length;
      var w = warnList.children.length;
      errList.hidden = e === 0;
      warnList.hidden = w === 0;
      if (e) {
        status.className = 'k-status k-status--bad';
        status.textContent = e + ' Fehler' + (w ? ', ' + w + (w === 1 ? ' Warnung' : ' Warnungen') : '') +
          ' – das Spiel zeigt eine Fehlerseite';
      } else if (w) {
        status.className = 'k-status k-status--warn';
        status.textContent = 'Keine Fehler, ' + w + (w === 1 ? ' Warnung' : ' Warnungen');
      } else {
        status.className = 'k-status k-status--ok';
        status.textContent = 'Alles in Ordnung';
      }
    }
    update();

    return {
      addWarning: function (m) {
        if (s.parentNode !== out) return; // inzwischen wurde eine andere Datei gezeigt
        warnList.appendChild(el('li', null, m));
        update();
      }
    };
  }

  // Gibt es die Datei auf dem Server? Ruft onMissing nur bei einer klaren Antwort
  // «nicht da» auf – ohne Server (file://) oder ohne Netz wird nichts gemeldet.
  function checkFile(url, onMissing) {
    function ask(method) {
      return fetch(url, { method: method, cache: 'no-cache' });
    }
    ask('HEAD')
      .then(function (res) {
        // Manche Server kennen HEAD nicht – dann normal anfragen
        return res.status === 405 || res.status === 501 ? ask('GET') : res;
      })
      .then(function (res) {
        if (!res.ok) onMissing();
      })
      .catch(function () { /* nicht prüfbar */ });
  }

  // Gibt es die Bilder und verlinkten Dateien wirklich? (geht nur im Browser
  // asynchron) – dieselben Prüfungen wie in check-story.js
  function checkFiles(story, check) {
    if (!isObj(story)) return;
    V.achievementIcons(story).forEach(function (icon) {
      checkFile('img/erfolg-' + icon + '.svg', function () {
        check.addWarning('Erfolgs-Icon "img/erfolg-' + icon + '.svg" wurde nicht gefunden.');
      });
    });
    if (isObj(story.meta)) {
      [['erweiterung', 'seite'], ['freischalten', 'seite'], ['freischalten', 'datei']].forEach(function (p) {
        var o = story.meta[p[0]];
        var rel = isObj(o) && typeof o[p[1]] === 'string' ? o[p[1]] : '';
        if (!rel || /^[a-z]+:\/\//i.test(rel)) return;
        if (rel === './' || /\/$/.test(rel)) rel += 'index.html';
        checkFile(rel.replace(/^\/+/, ''), function () {
          check.addWarning('meta.' + p[0] + '.' + p[1] + ': "' + o[p[1]] + '" wurde nicht gefunden.');
        });
      });
    }
    if (!Array.isArray(story.szenen)) return;
    story.szenen.forEach(function (s) {
      if (!isObj(s) || !filled(s.bild)) return;
      if (/^[a-z]+:\/\//i.test(s.bild)) return;
      var img = new Image();
      img.onerror = function () {
        check.addWarning('Szene "' + s.id + '": Bild "' + s.bild + '" wurde nicht gefunden (Gross-/Kleinschreibung beachten).');
      };
      img.src = s.bild;
    });
  }

  /* ------------------------------------------------------------ Geschichte */

  function renderMeta(story) {
    var meta = isObj(story.meta) ? story.meta : {};
    if (filled(meta.titel)) {
      $('k-title').textContent = meta.titel;
      document.title = 'Story-Karte – ' + meta.titel;
    }
    var s = section('Angaben (meta)');
    var box = el('dl', 'panel k-meta');
    var rows = [['Titel', meta.titel], ['Autor', meta.autor], ['Untertitel', meta.untertitel], ['Schlusstext', meta.schluss]];
    if (isObj(meta.erweiterung)) {
      rows.push(['Erweiterung', (meta.erweiterung.titel || '') + ' → ' + (meta.erweiterung.seite || '?') +
        (filled(meta.erweiterung.text) ? '\n' + meta.erweiterung.text : '')]);
    }
    if (isObj(meta.freischalten)) {
      rows.push(['Gesperrt bis', (meta.freischalten.datei || '?') + ' einmal durchgespielt ist' +
        (filled(meta.freischalten.text) ? '\n' + meta.freischalten.text : '')]);
    }
    rows.forEach(function (row) {
        box.appendChild(el('dt', null, row[0]));
        var dd = el('dd');
        if (filled(row[1])) paragraphs(dd, row[1]);
        else dd.appendChild(el('span', 'k-empty', '(leer)'));
        box.appendChild(dd);
      });
    s.appendChild(box);
  }

  function renderStats(story, graph) {
    var s = section('Übersicht');
    var grid = el('div', 'k-stats');
    var traps = 0;
    graph.order.forEach(function (id) {
      var sc = graph.byId[id];
      (Array.isArray(sc.choices) ? sc.choices : []).forEach(function (c) {
        if (isObj(c) && c.gameOver !== undefined) traps++;
      });
    });
    var ends = graph.ends.filter(function (id) { return graph.distStart[id] !== undefined; });
    var shortest = graph.distEnd[story.start];
    var time = V.estimatePlaytime(story, graph);
    [
      [Array.isArray(story.kapitel) ? story.kapitel.length : 0, 'Kapitel'],
      [graph.order.length, 'Szenen'],
      [ends.length, ends.length === 1 ? 'Ende' : 'Enden'],
      [traps, 'Fallen (Game Over)'],
      [shortest === undefined ? '–' : shortest, 'Schritte bis zum Ende'],
      [Array.isArray(story.quiz) ? story.quiz.length : 0, 'Quizfragen'],
      [time ? '~' + time.minutes : '–', 'Minuten Spielzeit (geschätzt)', time && time.minutes > time.target]
    ].forEach(function (item) {
      var box = el('div', 'panel k-stat' + (item[2] ? ' k-stat--over' : ''));
      box.appendChild(el('span', 'k-stat__num', item[0]));
      box.appendChild(el('span', 'k-stat__label', item[1]));
      grid.appendChild(box);
    });
    s.appendChild(grid);
    if (time) {
      s.appendChild(el('p', 'k-hint',
        'Spielzeit: ein Durchgang auf dem Lösungsweg mit Lektionen, ein paar Toden, Schluss und Quiz ' +
        '(ca. ' + time.words + ' Wörter). Ziel: höchstens ' + time.target + ' Minuten.'));
    }
  }

  // Kürzester Weg vom Start zu einem Ende – das ist der «Lösungsweg»
  function renderSolution(story, graph) {
    if (graph.distEnd[story.start] === undefined) return;
    var s = section('Lösungsweg');
    var list = el('ol', 'panel k-path');
    V.solutionPath(graph, story.start).forEach(function (step) {
      var item = el('li', step.choice ? null : 'k-path__end');
      var link = el('a', 'k-link', step.id);
      link.href = '#' + anchor(step.id);
      item.appendChild(link);
      item.appendChild(document.createTextNode(step.choice ? ': «' + step.choice.text + '»' : ': Ende der Geschichte'));
      list.appendChild(item);
    });
    s.appendChild(list);
  }

  function renderChoice(choice, index, scene, graph) {
    var item = el('li', 'k-choice');
    if (!isObj(choice)) {
      item.className += ' k-choice--bad';
      item.appendChild(tag('FEHLER', 'bad'));
      item.appendChild(el('div', null, 'Wahl ' + (index + 1) + ' ist kein Objekt.'));
      return item;
    }
    var body = el('div');
    body.appendChild(el('p', 'k-choice__text', choice.text || '(ohne Text)'));

    if (typeof choice.next === 'string' && choice.gameOver === undefined) {
      item.className += ' k-choice--next';
      item.appendChild(tag('WEITER', 'next'));
      var target = graph.byId[choice.next];
      var line = el('p', 'k-choice__target');
      if (target) {
        var link = el('a', 'k-link', '→ ' + choice.next);
        link.href = '#' + anchor(choice.next);
        line.appendChild(link);
        if (target.kapitel !== scene.kapitel) {
          line.appendChild(document.createTextNode(' (weiter in Kapitel ' + target.kapitel + ')'));
        }
      } else {
        line.className += ' k-bad';
        line.textContent = '→ ' + choice.next + ' – diese Szene gibt es nicht!';
      }
      body.appendChild(line);
    } else if (choice.gameOver !== undefined && choice.next === undefined) {
      item.className += ' k-choice--over';
      item.appendChild(tag('TOD', 'over'));
      var over = el('div', 'k-over');
      paragraphs(over, choice.gameOver);
      body.appendChild(over);
    } else {
      item.className += ' k-choice--bad';
      item.appendChild(tag('FEHLER', 'bad'));
      body.appendChild(el('p', 'k-bad', 'Braucht genau eines: "next" oder "gameOver".'));
    }
    item.appendChild(body);
    return item;
  }

  function renderScene(scene, story, graph) {
    var card = el('article', 'panel k-scene');
    card.id = anchor(scene.id);

    var head = el('header', 'k-scene__head');
    head.appendChild(el('span', 'k-id', scene.id));
    if (scene.id === story.start) head.appendChild(tag('START', 'start'));
    var choices = Array.isArray(scene.choices) ? scene.choices : [];
    if (choices.length === 0) head.appendChild(tag('ENDE', 'end'));
    if (graph.distStart[scene.id] === undefined) head.appendChild(tag('NICHT ERREICHBAR', 'bad'));
    card.appendChild(head);

    if (filled(scene.bild)) {
      var img = el('img', 'k-thumb');
      img.alt = 'Bild: ' + scene.bild;
      img.onerror = function () {
        img.replaceWith(el('p', 'k-bad', 'Bild fehlt: ' + scene.bild));
      };
      img.src = scene.bild;
      card.appendChild(img);
    }

    var text = el('div', 'k-text');
    paragraphs(text, scene.text);
    card.appendChild(text);

    if (choices.length) {
      var list = el('ul', 'k-choices');
      choices.forEach(function (c, i) { list.appendChild(renderChoice(c, i, scene, graph)); });
      card.appendChild(list);
    }
    return card;
  }

  function leadsTo(scene, id) {
    return (Array.isArray(scene.choices) ? scene.choices : []).some(function (c) {
      return isObj(c) && c.next === id;
    });
  }

  function renderFlow(container, scenes, story, graph) {
    var flow = el('div', 'k-flow');
    scenes.forEach(function (sc, i) {
      if (i > 0 && leadsTo(scenes[i - 1], sc.id)) {
        flow.appendChild(el('div', 'k-arrow'));
      } else if (i > 0) {
        flow.appendChild(el('div', 'k-gap'));
      }
      flow.appendChild(renderScene(sc, story, graph));
    });
    container.appendChild(flow);
  }

  function renderChapters(story, graph) {
    var chapters = (Array.isArray(story.kapitel) ? story.kapitel : [])
      .filter(function (k) { return isObj(k); })
      .slice()
      .sort(function (a, b) { return a.nr - b.nr; });

    // Spielreihenfolge zuerst, unerreichbare Szenen danach
    var ordered = graph.bfsOrder.slice();
    graph.order.forEach(function (id) {
      if (ordered.indexOf(id) === -1) ordered.push(id);
    });
    var used = {};

    chapters.forEach(function (k) {
      var s = section('Kapitel ' + k.nr + ': ' + (k.titel || '(ohne Titel)'), 'k-chapter');
      if (filled(k.buchkapitel)) s.appendChild(el('p', 'k-hint k-source', 'Im Buch: ' + k.buchkapitel));
      var lesson = el('div', 'k-lesson');
      lesson.appendChild(el('p', 'k-lesson__label', 'Lektion (erscheint beim Betreten des Kapitels)'));
      if (filled(k.lektion)) paragraphs(lesson, k.lektion);
      else lesson.appendChild(el('p', 'k-empty', '(keine Lektion)'));
      s.appendChild(lesson);

      var scenes = ordered
        .map(function (id) { return graph.byId[id]; })
        .filter(function (sc) { return sc.kapitel === k.nr; });
      scenes.forEach(function (sc) { used[sc.id] = true; });
      if (scenes.length) renderFlow(s, scenes, story, graph);
      else s.appendChild(el('p', 'k-bad', 'Dieses Kapitel hat keine Szenen.'));
    });

    var rest = ordered.filter(function (id) { return !used[id]; }).map(function (id) { return graph.byId[id]; });
    if (rest.length) {
      var s = section('Szenen ohne gültiges Kapitel');
      renderFlow(s, rest, story, graph);
    }
  }

  function renderQuiz(story) {
    if (!Array.isArray(story.quiz) || story.quiz.length === 0) return;
    var s = section('Quiz mit Lösungen');
    var list = el('ol', 'k-quiz');
    story.quiz.forEach(function (f) {
      var item = el('li', 'panel k-question');
      if (!isObj(f)) {
        item.appendChild(el('p', 'k-bad', 'Keine gültige Frage.'));
        list.appendChild(item);
        return;
      }
      item.appendChild(el('p', 'k-question__text', f.frage || '(ohne Frage)'));
      var answers = el('ul', 'k-answers');
      (Array.isArray(f.antworten) ? f.antworten : []).forEach(function (a, i) {
        var li = el('li', 'k-answer' + (i === f.richtig ? ' is-right' : ''));
        li.appendChild(el('span', 'k-answer__key', String.fromCharCode(65 + i)));
        li.appendChild(el('span', null, a));
        if (i === f.richtig) li.appendChild(tag('RICHTIG', 'next'));
        answers.appendChild(li);
      });
      item.appendChild(answers);
      list.appendChild(item);
    });
    s.appendChild(list);
  }

  var TYPE_TEXT = {
    'tode': function (w) { return w + '× gestorben'; },
    'kapitel': function (w) { return 'Kapitel ' + w + ' erreicht'; },
    'kapitel-sauber': function (w) { return w + (w === 1 ? ' Kapitel' : ' Kapitel') + ' ohne Tod'; },
    'lektionen': function () { return 'alle Lektionen gelesen'; },
    'fallen': function () { return 'alle Fallen gesehen'; },
    'ende': function () { return 'Ende erreicht'; },
    'makellos': function () { return 'ganz ohne Tod durch'; },
    'quiz': function () { return 'Quiz fehlerlos'; }
  };

  function renderAchievements(story) {
    if (!Array.isArray(story.erfolge) || story.erfolge.length === 0) return;
    var s = section('Eigene Erfolge (' + story.erfolge.length + ')');
    var list = el('ul', 'k-achievements');
    story.erfolge.forEach(function (a) {
      if (!isObj(a)) return;
      var item = el('li', 'panel k-achievement');
      var icon = el('img', 'k-achievement__icon');
      icon.src = 'img/erfolg-' + (/^[a-z0-9-]+$/.test(String(a.icon)) ? a.icon : 'stern') + '.svg';
      icon.alt = '';
      item.appendChild(icon);
      var body = el('div');
      body.appendChild(el('p', 'k-achievement__name', a.name || '(ohne Name)'));
      body.appendChild(el('p', 'k-achievement__text', a.text || ''));
      var how = TYPE_TEXT[a.typ];
      var w = typeof a.wert === 'number' ? a.wert : 1;
      body.appendChild(tag(how ? how(w) : 'unbekannter Typ', how ? 'next' : 'over'));
      item.appendChild(body);
      list.appendChild(item);
    });
    s.appendChild(list);
  }

  /* ------------------------------------------------------------ Ablauf */

  function renderJsonError(error) {
    var s = section('Prüfung', 'k-check');
    var box = el('div', 'panel');
    box.appendChild(el('p', 'k-status k-status--bad', 'Kein gültiges JSON'));
    box.appendChild(el('p', null, error.line
      ? 'Fehler in Zeile ' + error.line + ', Spalte ' + error.column + ': ' + error.message
      : error.message));
    if (error.snippet) box.appendChild(el('pre', 'k-snippet', error.snippet));
    box.appendChild(el('p', 'k-hint',
      'Häufig: Komma nach dem letzten Eintrag, fehlendes Komma oder ein gerades Anführungszeichen " im Text.'));
    s.appendChild(box);
  }

  function render(text, label) {
    out.textContent = '';
    $('k-title').textContent = 'Story-Karte';
    $('k-source').textContent = 'Geprüft: ' + label;

    var parsed = V.parseJson(text);
    if (!parsed.ok) {
      renderJsonError(parsed.error);
      return;
    }
    var story = parsed.data;
    var result = V.validate(story);
    var check = renderCheck(result);
    checkFiles(story, check);
    if (!isObj(story)) return;

    try {
      var graph = V.analyze(story);
      renderMeta(story);
      renderStats(story, graph);
      renderSolution(story, graph);
      renderChapters(story, graph);
      renderQuiz(story);
      renderAchievements(story);
    } catch (e) {
      out.appendChild(el('p', 'k-bad',
        'Die Karte kann erst vollständig gezeichnet werden, wenn die Fehler oben behoben sind.'));
      if (window.console) console.error(e);
    }
  }

  function readFile(file) {
    if (!file) return;
    localChosen = true;
    var reader = new FileReader();
    reader.onload = function () {
      render(String(reader.result), file.name + ' (lokale Datei, nicht hochgeladen)');
      window.scrollTo(0, 0);
    };
    reader.onerror = function () {
      out.textContent = '';
      out.appendChild(el('p', 'k-bad', 'Die Datei konnte nicht gelesen werden.'));
    };
    reader.readAsText(file, 'utf-8');
  }

  function loadFromServer() {
    var loading = out.querySelector('.karte-note');
    if (loading) loading.textContent = FILE + ' wird geladen …';
    // Umschalter zwischen den Geschichten und passender «Zum Spiel»-Link
    Array.prototype.forEach.call(document.querySelectorAll('[data-datei]'), function (a) {
      if (a.getAttribute('data-datei') === FILE) a.setAttribute('aria-current', 'page');
    });
    var play = $('k-play');
    if (play && FILE === 'story-voll.json') play.href = 'vollversion.html';

    fetch(FILE, { cache: 'no-cache' })
      .then(function (res) {
        if (!res.ok) throw new Error(FILE + ' wurde nicht gefunden (Fehler ' + res.status + ').');
        return res.text();
      })
      .then(function (text) {
        if (!localChosen) render(text, FILE + ' auf dem Server');
      })
      .catch(function (e) {
        if (localChosen) return;
        out.textContent = '';
        var msg = location.protocol === 'file:'
          ? 'Die Seite wurde direkt als Datei geöffnet. Starte einen lokalen Server (siehe README) oder wähle oben eine Datei aus.'
          : (e && e.message ? e.message : FILE + ' konnte nicht geladen werden.');
        out.appendChild(el('p', 'k-bad', msg));
      });
  }

  function bindFileInput() {
    var input = $('k-file');
    $('k-file-btn').addEventListener('click', function () { input.click(); });
    input.addEventListener('change', function () {
      readFile(input.files && input.files[0]);
      input.value = '';
    });

    var drop = $('k-drop');
    var depth = 0;
    function hasFiles(e) {
      return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1;
    }
    window.addEventListener('dragenter', function (e) {
      if (!hasFiles(e)) return;
      depth++;
      drop.hidden = false;
    });
    window.addEventListener('dragleave', function () {
      depth = Math.max(0, depth - 1);
      if (depth === 0) drop.hidden = true;
    });
    window.addEventListener('dragover', function (e) {
      if (hasFiles(e)) e.preventDefault();
    });
    window.addEventListener('drop', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      drop.hidden = true;
      readFile(e.dataTransfer.files[0]);
    });
  }

  if (!V) {
    out.textContent = 'js/story-validator.js wurde nicht geladen.';
    return;
  }
  bindFileInput();
  loadFromServer();
})();
