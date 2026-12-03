/*
 * app.js – Spiellogik der "Wähle deinen Weg"-Geschichte.
 * Alle Inhalte (Titel, Texte, Kapitel, Quiz …) kommen aus story.json.
 * Hier stehen nur die Beschriftungen der Bedienelemente.
 */
(function () {
  'use strict';

  var STORY_URL = 'story.json';
  var STORAGE_PREFIX = 'wdw-spielstand:';
  var SCREENS = ['loading', 'error', 'menu', 'scene', 'death', 'lesson', 'chapters', 'end', 'quiz', 'result'];

  var V = window.StoryValidator;

  var story = null;     // Inhalt von story.json
  var meta = null;
  var graph = null;     // Szenen-Graph (Distanzen, Kapitelstarts …)
  var chapters = [];    // Kapitel, nach Nummer sortiert
  var chapterByNr = {};
  var quiz = [];
  var state = null;     // Spielstand
  var storageKey = null;
  var currentScreen = 'loading';
  var lessonNext = null;
  var quizRun = null;

  function $(id) {
    return document.getElementById(id);
  }

  function filled(v) {
    return typeof v === 'string' && v.trim() !== '';
  }

  /* ------------------------------------------------------------ Speicher */

  var storage = (function () {
    var ls = null;
    try {
      ls = window.localStorage;
      var probe = '__wdw_probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
    } catch (e) {
      ls = null;
    }
    return {
      available: !!ls,
      get: function (key) {
        if (!ls) return null;
        try { return ls.getItem(key); } catch (e) { return null; }
      },
      set: function (key, value) {
        if (!ls) return false;
        try { ls.setItem(key, value); return true; } catch (e) { return false; }
      },
      remove: function (key) {
        if (!ls) return;
        try { ls.removeItem(key); } catch (e) { /* egal */ }
      }
    };
  })();

  function freshState() {
    return { version: 1, current: null, reached: [], deaths: 0, quizBest: null };
  }

  // Gespeicherten Stand laden und gegen die aktuelle story.json prüfen
  function loadState() {
    var s = freshState();
    var raw = storage.get(storageKey);
    if (!raw) return s;
    try {
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return s;
      if (typeof d.current === 'string' && graph.byId[d.current]) s.current = d.current;
      if (Array.isArray(d.reached)) {
        s.reached = d.reached.filter(function (nr) { return !!chapterByNr[nr]; });
      }
      if (typeof d.deaths === 'number' && d.deaths >= 0) s.deaths = Math.floor(d.deaths);
      if (d.quizBest && typeof d.quizBest.score === 'number' && d.quizBest.total === quiz.length) {
        s.quizBest = { score: d.quizBest.score, total: d.quizBest.total };
      }
    } catch (e) {
      /* kaputter Spielstand -> neu anfangen */
    }
    return s;
  }

  function saveState() {
    storage.set(storageKey, JSON.stringify(state));
  }

  function hasSave() {
    return !!(state && state.current);
  }

  /* ------------------------------------------------------------ Helfer */

  function isEnd(id) {
    var s = graph.byId[id];
    return !!s && (!Array.isArray(s.choices) || s.choices.length === 0);
  }

  function hasLesson(ch) {
    return !!ch && filled(ch.lektion);
  }

  function firstChapterNr() {
    return graph.byId[story.start].kapitel;
  }

  function isReached(nr) {
    return nr === firstChapterNr() || state.reached.indexOf(nr) !== -1;
  }

  function markReached(nr) {
    if (state.reached.indexOf(nr) === -1) state.reached.push(nr);
  }

  // Text mit Zeilenumbrüchen als Absätze einsetzen (immer als reiner Text, nie als HTML)
  function setText(el, text) {
    el.textContent = '';
    String(text || '').split(/\n+/).forEach(function (part) {
      part = part.trim();
      if (!part) return;
      var p = document.createElement('p');
      p.textContent = part;
      el.appendChild(p);
    });
  }

  function makeButton(label, onClick, options) {
    options = options || {};
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn' + (options.className ? ' ' + options.className : '');
    if (options.key) {
      var k = document.createElement('span');
      k.className = 'btn__key';
      k.setAttribute('aria-hidden', 'true');
      k.textContent = options.key;
      b.appendChild(k);
      var l = document.createElement('span');
      l.className = 'btn__label';
      l.textContent = label;
      b.appendChild(l);
    } else {
      b.textContent = label;
    }
    b.addEventListener('click', onClick);
    return b;
  }

  function show(name, focusId) {
    SCREENS.forEach(function (n) {
      var el = $('screen-' + n);
      if (!el) return;
      var active = n === name;
      el.hidden = !active;
      el.classList.toggle('is-active', active);
    });
    currentScreen = name;
    window.scrollTo(0, 0);
    var target = focusId ? $(focusId) : $('screen-' + name).querySelector('[tabindex="-1"]');
    if (target) {
      try {
        target.focus({ preventScroll: true });
      } catch (e) {
        target.focus();
      }
    }
  }

  function percent(id) {
    return Math.round(V.progressOf(graph, id) * 100);
  }

  /* ------------------------------------------------------------ Hauptmenü */

  function renderMenu() {
    $('menu-title').textContent = meta.titel;
    $('menu-splash').textContent = meta.untertitel || '';
    $('menu-splash').hidden = !filled(meta.untertitel);
    $('menu-author').textContent = meta.autor || '';
    $('menu-author').hidden = !filled(meta.autor);
    $('btn-continue').disabled = !hasSave();

    var status = '';
    if (!storage.available) {
      status = 'Hinweis: Dieser Browser speichert keinen Fortschritt (z. B. im privaten Modus).';
    } else if (hasSave()) {
      if (isEnd(state.current)) {
        status = 'Geschichte abgeschlossen.';
      } else {
        var ch = chapterByNr[graph.byId[state.current].kapitel];
        status = 'Spielstand: Kapitel ' + ch.nr + ' · ' + percent(state.current) + ' %';
      }
    }
    $('menu-status').textContent = status;
    show('menu');
  }

  function startNewGame() {
    if (hasSave()) {
      confirmDialog(
        'Neues Spiel starten?',
        'Dein aktueller Spielstand wird überschrieben. Bereits erreichte Kapitel bleiben freigeschaltet.',
        'Neu starten',
        doStartNewGame
      );
    } else {
      doStartNewGame();
    }
  }

  function doStartNewGame() {
    state.current = null;
    state.deaths = 0;
    enterScene(story.start, { lesson: true });
  }

  function continueGame() {
    if (hasSave()) renderScene();
  }

  /* ------------------------------------------------------------ Szenen */

  // opts.lesson: true = Lektion sicher zeigen, false = nie, sonst nur bei Kapitelwechsel
  function enterScene(id, opts) {
    opts = opts || {};
    var scene = graph.byId[id];
    var prev = state.current ? graph.byId[state.current] : null;
    var chapterChanged = !prev || prev.kapitel !== scene.kapitel;
    var wantLesson = opts.lesson === true || (opts.lesson !== false && chapterChanged);

    state.current = id;
    markReached(scene.kapitel);
    saveState();

    var ch = chapterByNr[scene.kapitel];
    if (wantLesson && hasLesson(ch)) {
      showLesson(ch, renderScene);
    } else {
      renderScene();
    }
  }

  function renderScene() {
    var scene = graph.byId[state.current];
    var ch = chapterByNr[scene.kapitel];

    $('scene-chapter').textContent = 'Kapitel ' + ch.nr + ': ' + ch.titel;
    $('btn-scene-lesson').hidden = !hasLesson(ch);
    updateXp(scene);

    var figure = $('scene-figure');
    var img = $('scene-img');
    if (filled(scene.bild)) {
      figure.hidden = false;
      img.onload = function () {
        // Breite so begrenzen, dass das Bild nicht höher als ~34 % des Bildschirms wird
        if (img.naturalWidth && img.naturalHeight) {
          figure.style.maxWidth = 'calc(34vh * ' + (img.naturalWidth / img.naturalHeight).toFixed(4) + ')';
        }
      };
      img.onerror = function () {
        figure.hidden = true;
        if (window.console) console.warn('[story.json] Bild nicht gefunden: ' + scene.bild);
      };
      img.alt = 'Bild zur Szene';
      if (img.getAttribute('src') !== scene.bild) figure.style.maxWidth = '';
      img.src = scene.bild;
    } else {
      figure.hidden = true;
      img.onload = null;
      img.onerror = null;
      img.removeAttribute('src');
    }

    setText($('scene-text'), scene.text);

    var box = $('scene-choices');
    box.textContent = '';
    var choices = Array.isArray(scene.choices) ? scene.choices : [];
    if (choices.length === 0) {
      box.appendChild(makeButton('Zum Abschluss', showEnd, { className: 'btn--choice', key: '1' }));
    } else {
      choices.forEach(function (choice, i) {
        box.appendChild(makeButton(choice.text, function () { choose(choice); }, {
          className: 'btn--choice',
          key: String(i + 1)
        }));
      });
    }
    show('scene', 'scene-text');
  }

  function updateXp(scene) {
    var p = percent(scene.id);
    $('xp-fill').style.width = p + '%';
    $('xp-level').textContent = p + '%';
    var xp = $('xp');
    xp.setAttribute('aria-valuenow', String(p));
    xp.setAttribute('aria-valuetext', p + ' Prozent der Geschichte');
  }

  function choose(choice) {
    if (typeof choice.next === 'string') {
      enterScene(choice.next);
    } else {
      state.deaths += 1;
      saveState();
      showDeath(choice);
    }
  }

  /* ------------------------------------------------------------ Tod */

  function showDeath(choice) {
    $('death-choice').textContent = 'Deine Wahl: «' + choice.text + '»';
    setText($('death-text'), choice.gameOver);
    $('death-score').textContent = 'Tode bisher: ' + state.deaths;
    show('death');
  }

  /* ------------------------------------------------------------ Lektion */

  function showLesson(ch, onNext) {
    var index = chapters.indexOf(ch);
    $('lesson-page').textContent = 'Seite ' + (index + 1) + ' von ' + chapters.length;
    $('lesson-kicker').textContent = 'Kapitel ' + ch.nr;
    $('lesson-title').textContent = ch.titel;
    setText($('lesson-text'), ch.lektion);
    lessonNext = onNext;
    show('lesson');
  }

  /* ------------------------------------------------------------ Kapitel */

  function renderChapters() {
    var list = $('chapter-list');
    list.textContent = '';
    var currentNr = hasSave() ? graph.byId[state.current].kapitel : null;

    chapters.forEach(function (ch) {
      var li = document.createElement('li');
      var entry = graph.chapterEntry[ch.nr];
      var open = isReached(ch.nr) && !!entry;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn chapter-btn';

      var nr = document.createElement('span');
      nr.className = 'chapter-btn__nr';
      nr.textContent = 'K' + ch.nr;
      b.appendChild(nr);

      var title = document.createElement('span');
      title.className = 'chapter-btn__title';
      b.appendChild(title);

      if (open) {
        title.textContent = ch.titel;
        if (ch.nr === currentNr) {
          var tag = document.createElement('span');
          tag.className = 'chapter-btn__tag';
          tag.textContent = 'Hier';
          b.appendChild(tag);
        }
        b.setAttribute('aria-label', 'Kapitel ' + ch.nr + ': ' + ch.titel + (ch.nr === currentNr ? ' (aktueller Spielstand)' : ''));
        b.addEventListener('click', function () {
          enterScene(entry, { lesson: true });
        });
      } else {
        title.textContent = '???';
        var lock = document.createElement('img');
        lock.className = 'chapter-btn__lock';
        lock.src = 'img/schloss.svg';
        lock.alt = '';
        b.appendChild(lock);
        b.disabled = true;
        b.setAttribute('aria-label', 'Kapitel ' + ch.nr + ' – noch nicht erreicht');
      }
      li.appendChild(b);
      list.appendChild(li);
    });

    $('btn-reset').disabled = !hasSave() && state.reached.length === 0 && !state.quizBest;
    show('chapters');
  }

  function resetProgress() {
    confirmDialog(
      'Fortschritt löschen?',
      'Spielstand, freigeschaltete Kapitel und Quiz-Bestwert werden auf diesem Gerät gelöscht.',
      'Löschen',
      function () {
        storage.remove(storageKey);
        state = freshState();
        renderChapters();
      }
    );
  }

  /* ------------------------------------------------------------ Ende & Quiz */

  function showEnd() {
    $('end-kicker').textContent = meta.titel;
    var endText = $('end-text');
    setText(endText, meta.schluss);
    endText.hidden = !filled(meta.schluss);

    var stats = state.deaths === 0
      ? 'Ohne einen einzigen Tod geschafft!'
      : 'Tode unterwegs: ' + state.deaths;
    if (state.quizBest) {
      stats += ' · Bestes Quiz: ' + state.quizBest.score + ' / ' + state.quizBest.total;
    }
    $('end-stats').textContent = stats;
    $('btn-quiz').hidden = quiz.length === 0;
    show('end');
  }

  function startQuiz() {
    quizRun = { index: 0, score: 0, answered: false };
    renderQuestion();
  }

  function renderQuestion() {
    var f = quiz[quizRun.index];
    quizRun.answered = false;
    $('quiz-progress').textContent = 'Frage ' + (quizRun.index + 1) + ' von ' + quiz.length;
    $('quiz-question').textContent = f.frage;

    var box = $('quiz-answers');
    box.textContent = '';
    f.antworten.forEach(function (text, i) {
      box.appendChild(makeButton(text, function () { answerQuestion(i); }, {
        className: 'btn--choice',
        key: String.fromCharCode(65 + i)
      }));
    });

    var fb = $('quiz-feedback');
    fb.textContent = '';
    fb.className = 'quiz-feedback';
    $('btn-quiz-next').hidden = true;
    show('quiz');
  }

  function answerQuestion(i) {
    if (quizRun.answered) return;
    quizRun.answered = true;
    var f = quiz[quizRun.index];
    var correct = i === f.richtig;
    if (correct) quizRun.score += 1;

    var buttons = $('quiz-answers').querySelectorAll('button');
    Array.prototype.forEach.call(buttons, function (b, j) {
      b.disabled = true;
      if (j === f.richtig) b.classList.add('is-correct');
      else if (j === i) b.classList.add('is-wrong');
    });

    var fb = $('quiz-feedback');
    fb.textContent = correct ? 'Richtig!' : 'Leider falsch. Richtig ist: ' + f.antworten[f.richtig];
    fb.className = 'quiz-feedback ' + (correct ? 'is-correct' : 'is-wrong');

    var next = $('btn-quiz-next');
    next.textContent = quizRun.index + 1 < quiz.length ? 'Nächste Frage' : 'Ergebnis anzeigen';
    next.hidden = false;
    next.focus();
  }

  function nextQuestion() {
    if (quizRun.index + 1 < quiz.length) {
      quizRun.index += 1;
      renderQuestion();
    } else {
      showResult();
    }
  }

  function showResult() {
    var score = quizRun.score;
    var total = quiz.length;
    var isNewBest = !state.quizBest || score > state.quizBest.score;
    if (isNewBest) {
      state.quizBest = { score: score, total: total };
      saveState();
    }

    $('result-score').textContent = score + ' / ' + total;
    var ratio = total ? score / total : 0;
    var text;
    if (ratio === 1) text = 'Perfekt! Du kennst die Geschichte richtig gut.';
    else if (ratio >= 0.5) text = 'Gut gemacht! Ein paar Details kannst du noch nachlesen.';
    else text = 'Lies die Lektionen nochmals durch und versuch es gleich noch einmal.';
    $('result-text').textContent = text;
    $('result-best').textContent = isNewBest
      ? 'Neuer Bestwert!'
      : 'Dein Bestwert: ' + state.quizBest.score + ' / ' + state.quizBest.total;
    show('result');
  }

  /* ------------------------------------------------------------ Dialog */

  function confirmDialog(title, text, okLabel, onOk) {
    var dlg = $('confirm-dialog');
    if (!dlg || typeof dlg.showModal !== 'function') {
      if (window.confirm(title + '\n\n' + text)) onOk();
      return;
    }
    $('confirm-title').textContent = title;
    $('confirm-text').textContent = text;
    $('confirm-ok').textContent = okLabel;
    dlg.returnValue = '';
    var onClose = function () {
      dlg.removeEventListener('close', onClose);
      if (dlg.returnValue === 'ok') onOk();
    };
    dlg.addEventListener('close', onClose);
    dlg.showModal();
  }

  /* ------------------------------------------------------------ Fehlerseite */

  function li(html) {
    var item = document.createElement('li');
    item.innerHTML = html; // nur eigene, feste Texte – nie Inhalte aus story.json
    return item;
  }

  function showError(problem) {
    var summary = '';
    var help = [];
    var details = $('error-details');
    details.textContent = '';
    details.hidden = true;

    var serverHelp = [
      'Öffne im Projektordner ein Terminal und starte: <code>python3 -m http.server 8000</code>',
      'Öffne dann im Browser <code>http://localhost:8000</code>'
    ];

    switch (problem.kind) {
      case 'file':
        summary = 'Die Seite wurde direkt als Datei geöffnet (file://). So darf der Browser story.json nicht laden.';
        help = serverHelp;
        break;
      case 'network':
        summary = 'story.json konnte nicht geladen werden – vermutlich gibt es gerade keine Internetverbindung.';
        help = ['Prüfe die Internetverbindung und tippe auf «Erneut versuchen».'];
        break;
      case 'http':
        if (problem.status === 404) {
          summary = 'Die Datei story.json wurde nicht gefunden (Fehler 404).';
          help = [
            'Die Datei muss genau <code>story.json</code> heissen (alles klein) und im selben Ordner wie <code>index.html</code> liegen.',
            'Auf GitHub: Ist story.json committet und auf <code>main</code> gepusht? Nach dem Pushen dauert es 1–2 Minuten, bis die Seite aktualisiert ist.'
          ];
        } else {
          summary = 'Der Server hat beim Laden von story.json mit Fehler ' + problem.status + ' geantwortet.';
          help = ['Warte kurz und tippe auf «Erneut versuchen».'];
        }
        break;
      case 'json':
        summary = 'story.json ist kein gültiges JSON – irgendwo stimmt ein Zeichen nicht.';
        var e = problem.error;
        var p = document.createElement('p');
        p.textContent = e.line
          ? 'Fehler in Zeile ' + e.line + ', Spalte ' + e.column + ': ' + e.message
          : 'Meldung des Browsers: ' + e.message;
        details.appendChild(p);
        if (e.snippet) {
          var pre = document.createElement('pre');
          pre.textContent = e.snippet;
          details.appendChild(pre);
        }
        details.hidden = false;
        help = [
          'Häufige Ursachen: ein Komma nach dem letzten Eintrag einer Liste, ein fehlendes Komma zwischen zwei Einträgen oder ein fehlendes Anführungszeichen.',
          'Gerade Anführungszeichen <code>"</code> im Text beenden den Text. Im Text darum «…» verwenden oder <code>\\"</code> schreiben.',
          'Genaue Prüfung mit Zeilenangabe: <code>node check-story.js</code>'
        ];
        break;
      case 'invalid':
        summary = 'story.json ist gültiges JSON, passt aber nicht zum erwarteten Aufbau (' +
          problem.errors.length + ' Fehler).';
        var ul = document.createElement('ul');
        problem.errors.slice(0, 20).forEach(function (msg) {
          var item = document.createElement('li');
          item.textContent = msg;
          ul.appendChild(item);
        });
        if (problem.errors.length > 20) {
          var more = document.createElement('li');
          more.textContent = '… und ' + (problem.errors.length - 20) + ' weitere.';
          ul.appendChild(more);
        }
        details.appendChild(ul);
        details.hidden = false;
        help = [
          'Vergleiche die Datei mit der Anleitung in <code>STORY_FORMAT.md</code>.',
          'Alle Fehler und Warnungen auf einen Blick: <code>node check-story.js</code>'
        ];
        break;
      default:
        summary = 'Beim Starten ist ein unerwarteter Fehler aufgetreten.';
        if (problem.error) {
          var msg = document.createElement('p');
          msg.textContent = String(problem.error && problem.error.message ? problem.error.message : problem.error);
          details.appendChild(msg);
          details.hidden = false;
        }
        help = ['Lade die Seite neu. Wenn der Fehler bleibt: Browser-Konsole öffnen und die Meldung prüfen.'];
    }

    $('error-summary').textContent = summary;
    var helpList = $('error-help');
    helpList.textContent = '';
    help.forEach(function (h) { helpList.appendChild(li(h)); });
    document.title = 'Fehler beim Laden';
    show('error');
  }

  /* ------------------------------------------------------------ Laden */

  function loadStory() {
    var request;
    try {
      request = fetch(STORY_URL, { cache: 'no-cache' });
    } catch (e) {
      request = Promise.reject(e);
    }
    return request
      .then(function (res) {
        if (!res.ok) throw { kind: 'http', status: res.status };
        return res.text();
      }, function (e) {
        throw { kind: location.protocol === 'file:' ? 'file' : 'network', error: e };
      })
      .then(function (text) {
        var parsed = V.parseJson(text);
        if (!parsed.ok) throw { kind: 'json', error: parsed.error };
        var result = V.validate(parsed.data);
        if (window.console) {
          result.warnings.forEach(function (w) { console.warn('[story.json] ' + w); });
        }
        if (result.errors.length) throw { kind: 'invalid', errors: result.errors };
        return parsed.data;
      });
  }

  function setup(data) {
    story = data;
    meta = story.meta;
    graph = V.analyze(story);
    chapters = story.kapitel.slice().sort(function (a, b) { return a.nr - b.nr; });
    chapterByNr = {};
    chapters.forEach(function (ch) { chapterByNr[ch.nr] = ch; });
    quiz = Array.isArray(story.quiz) ? story.quiz : [];
    storageKey = STORAGE_PREFIX + meta.titel;
    state = loadState();
    document.title = meta.titel;
    renderMenu();
  }

  /* ------------------------------------------------------------ Bedienung */

  function bind(id, fn) {
    $(id).addEventListener('click', fn);
  }

  function bindEvents() {
    bind('btn-retry', function () { window.location.reload(); });
    bind('btn-start', startNewGame);
    bind('btn-continue', continueGame);
    bind('btn-chapters', renderChapters);
    bind('btn-scene-menu', renderMenu);
    bind('btn-scene-lesson', function () {
      showLesson(chapterByNr[graph.byId[state.current].kapitel], renderScene);
    });
    bind('btn-respawn', renderScene);
    bind('btn-death-menu', renderMenu);
    bind('btn-lesson-next', function () {
      var fn = lessonNext;
      lessonNext = null;
      (fn || renderScene)();
    });
    bind('btn-chapters-back', renderMenu);
    bind('btn-reset', resetProgress);
    bind('btn-quiz', startQuiz);
    bind('btn-end-menu', renderMenu);
    bind('btn-quiz-next', nextQuestion);
    bind('btn-quiz-again', startQuiz);
    bind('btn-result-menu', renderMenu);

    // Ohne diesen leeren Listener zeigt Safari auf dem iPhone den :active-Effekt nicht an
    document.addEventListener('touchstart', function () {}, { passive: true });

    // Tastatur: 1–9 wählt eine Antwort (Szene) bzw. A–I / 1–9 im Quiz
    document.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      var dlg = $('confirm-dialog');
      if (dlg && dlg.open) return;
      var container = currentScreen === 'scene' ? $('scene-choices')
        : currentScreen === 'quiz' ? $('quiz-answers') : null;
      if (!container) return;
      var index = -1;
      if (/^[1-9]$/.test(e.key)) index = Number(e.key) - 1;
      else if (currentScreen === 'quiz' && /^[a-i]$/i.test(e.key)) index = e.key.toUpperCase().charCodeAt(0) - 65;
      if (index < 0) return;
      var button = container.querySelectorAll('button')[index];
      if (button && !button.disabled) {
        e.preventDefault();
        button.click();
      }
    });
  }

  function init() {
    bindEvents();
    if (!V) {
      showError({ kind: 'bug', error: 'js/story-validator.js wurde nicht geladen.' });
      return;
    }
    loadStory().then(setup).catch(function (problem) {
      if (problem && problem.kind) {
        showError(problem);
      } else {
        if (window.console) console.error(problem);
        showError({ kind: 'bug', error: problem });
      }
    });
  }

  init();
})();
