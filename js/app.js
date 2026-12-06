/*
 * app.js – Spiellogik der "Wähle deinen Weg"-Geschichte.
 * Alle Inhalte (Titel, Texte, Kapitel, Quiz …) kommen aus story.json.
 * Hier stehen nur die Beschriftungen der Bedienelemente.
 */
(function () {
  'use strict';

  // Welche Geschichte diese Seite spielt, steht im <body data-story="…">
  var STORY_URL = document.body.getAttribute('data-story') || 'story.json';
  var STORAGE_PREFIX = 'wdw-spielstand:';
  var DONE_PREFIX = 'wdw-durchgespielt:'; // + Dateiname, z. B. wdw-durchgespielt:story.json
  var SCREENS = ['loading', 'error', 'locked', 'menu', 'scene', 'death', 'lesson', 'chapters', 'achievements', 'end', 'quiz', 'result'];

  // Standard-Erfolge, allgemein formuliert. Eine Geschichte kann mit
  // "erfolge" in ihrer JSON-Datei eigene festlegen (siehe STORY_FORMAT.md).
  //   typ: tode (wert = Anzahl), kapitel (wert = Kapitelnummer erreicht),
  //        kapitel-sauber (wert = Anzahl Kapitel ohne Tod), lektionen,
  //        fallen, ende, makellos, quiz
  var DEFAULT_ACHIEVEMENTS = [
    { id: 'erster-tod', icon: 'totenkopf', name: 'Respawn!', typ: 'tode', wert: 1,
      text: 'Zum ersten Mal gestorben.' },
    { id: 'ohne-kratzer', icon: 'herz', name: 'Ohne Kratzer', typ: 'kapitel-sauber', wert: 1,
      text: 'Ein ganzes Kapitel ohne einen einzigen Tod geschafft.' },
    { id: 'buecherwurm', icon: 'buch', name: 'Bücherwurm', typ: 'lektionen',
      text: 'Die Lektionen aller Kapitel gelesen.' },
    { id: 'forscher', icon: 'lupe', name: 'Forscher', typ: 'fallen',
      text: 'Jede falsche Wahl einmal ausprobiert und gelesen, was im Buch wirklich passiert.' },
    { id: 'stehaufmaennchen', icon: 'pfeil', name: 'Stehaufmännchen', typ: 'tode', wert: 10,
      text: '10-mal gestorben und trotzdem weitergemacht.' },
    { id: 'am-ziel', icon: 'flagge', name: 'Am Ziel', typ: 'ende',
      text: 'Die Geschichte bis zum Ende gespielt.' },
    { id: 'makellos', icon: 'krone', name: 'Makellos', typ: 'makellos',
      text: 'Die ganze Geschichte vom Start bis zum Ende ohne einen Tod geschafft.' },
    { id: 'quiz-ass', icon: 'stern', name: 'Quiz-Ass', typ: 'quiz',
      text: 'Alle Quizfragen richtig beantwortet.' }
  ];
  var ACHIEVEMENTS = DEFAULT_ACHIEVEMENTS;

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
  var deathKeys = [];   // alle falschen Wahlen als "szenenId#index"
  var toastQueue = [];
  var toastBusy = false;
  var screenShownAt = 0; // Zeitpunkt des letzten Bildschirmwechsels (für den Doppelklick-Schutz)
  var CLICK_GUARD_MS = 350;

  function $(id) {
    return document.getElementById(id);
  }

  function filled(v) {
    return typeof v === 'string' && v.trim() !== '';
  }

  function sfx(name, delay) {
    if (window.Sound) window.Sound.play(name, delay);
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
    return {
      version: 1,
      current: null,
      reached: [],
      deaths: 0,          // Tode im aktuellen Durchgang
      totalDeaths: 0,     // Tode insgesamt
      chapterDeaths: 0,   // Tode im aktuellen Kapitel
      runFromStart: false, // Durchgang ohne Kapitelsprung?
      seenDeaths: [],
      lessonsSeen: [],
      cleanChapters: [],   // Kapitel, die einmal ohne Tod abgeschlossen wurden
      finished: false,     // Ende mindestens einmal erreicht
      flawless: false,     // einmal ohne Tod vom Start bis zum Ende
      quizPerfect: false,  // Quiz einmal fehlerlos
      achievements: [],
      quizBest: null
    };
  }

  function count(v) {
    return typeof v === 'number' && v >= 0 ? Math.floor(v) : 0;
  }

  // Gespeicherten Stand laden und gegen die aktuelle story.json prüfen
  function loadState() {
    return readStored() || freshState();
  }

  // Stand aus dem Speicher lesen (null, wenn keiner da ist)
  function readStored() {
    var s = freshState();
    var raw = storage.get(storageKey);
    if (!raw) return null;
    try {
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return null;
      if (typeof d.current === 'string' && graph.byId[d.current]) s.current = d.current;
      if (Array.isArray(d.reached)) {
        s.reached = d.reached.filter(function (nr) { return !!chapterByNr[nr]; });
      }
      s.deaths = count(d.deaths);
      s.totalDeaths = Math.max(count(d.totalDeaths), s.deaths);
      s.chapterDeaths = count(d.chapterDeaths);
      s.runFromStart = d.runFromStart === true;
      if (Array.isArray(d.seenDeaths)) {
        s.seenDeaths = d.seenDeaths.filter(function (k) { return deathKeys.indexOf(k) !== -1; });
      }
      if (Array.isArray(d.lessonsSeen)) {
        s.lessonsSeen = d.lessonsSeen.filter(function (nr) { return !!chapterByNr[nr]; });
      }
      if (Array.isArray(d.cleanChapters)) {
        s.cleanChapters = d.cleanChapters.filter(function (nr) { return !!chapterByNr[nr]; });
      }
      if (Array.isArray(d.achievements)) {
        s.achievements = d.achievements.filter(function (id) { return !!achievementById(id); });
      }
      // Ältere Spielstände kannten nur die Erfolge – daraus die Zustände ableiten
      s.finished = d.finished === true || s.achievements.indexOf('am-ziel') !== -1;
      s.flawless = d.flawless === true || s.achievements.indexOf('makellos') !== -1;
      s.quizPerfect = d.quizPerfect === true || s.achievements.indexOf('quiz-ass') !== -1;
      if (s.achievements.indexOf('ohne-kratzer') !== -1 && s.cleanChapters.length === 0 && chapters.length) {
        s.cleanChapters = [chapters[0].nr];
      }
      if (d.quizBest && typeof d.quizBest.score === 'number' && d.quizBest.total === quiz.length) {
        s.quizBest = { score: d.quizBest.score, total: d.quizBest.total };
      }
    } catch (e) {
      /* kaputter Spielstand -> neu anfangen */
    }
    return s;
  }

  function union(a, b) {
    var out = a.slice();
    b.forEach(function (v) {
      if (out.indexOf(v) === -1) out.push(v);
    });
    return out;
  }

  // Ein anderer Tab (oder eine alte Seite aus dem Zurück-Cache) kann inzwischen
  // weitergekommen sein: Erreichtes nie verlieren. Listen werden vereinigt,
  // Zähler und Bestwerte per Maximum. Der aktuelle Durchgang (Szene, Tode im
  // Durchgang/Kapitel) gehört dem Tab, der gerade speichert.
  function mergeStored(s, d) {
    s.reached = union(s.reached, d.reached);
    s.seenDeaths = union(s.seenDeaths, d.seenDeaths);
    s.lessonsSeen = union(s.lessonsSeen, d.lessonsSeen);
    s.cleanChapters = union(s.cleanChapters, d.cleanChapters);
    s.achievements = union(s.achievements, d.achievements);
    s.totalDeaths = Math.max(s.totalDeaths, d.totalDeaths, s.deaths);
    s.finished = s.finished || d.finished;
    s.flawless = s.flawless || d.flawless;
    s.quizPerfect = s.quizPerfect || d.quizPerfect;
    if (d.quizBest && (!s.quizBest || d.quizBest.score > s.quizBest.score)) {
      s.quizBest = { score: d.quizBest.score, total: d.quizBest.total };
    }
  }

  function saveState() {
    var d = readStored();
    if (d) mergeStored(state, d);
    storage.set(storageKey, JSON.stringify(state));
  }

  // Stand neu laden, falls ihn inzwischen ein anderer Tab geändert hat (oder die
  // Seite aus dem Zurück-Cache kommt), und den aktuellen Bildschirm neu aufbauen.
  function refreshFromStorage() {
    if (!story || !storage.available) return;
    var dlg = $('confirm-dialog');
    if (dlg && dlg.open) return;
    if (currentScreen === 'locked') {
      if (!isLocked()) {
        state = loadState();
        renderMenu();
      }
      return;
    }
    if (currentScreen === 'loading' || currentScreen === 'error') return;
    var fresh = loadState();
    if (JSON.stringify(fresh) === JSON.stringify(state)) return;
    var oldCurrent = state.current;
    state = fresh;
    switch (currentScreen) {
      case 'menu': renderMenu(); break;
      case 'chapters': renderChapters(); break;
      case 'achievements': renderAchievements(); break;
      case 'scene':
      case 'death':
      case 'lesson':
        // Anderswo weitergespielt (oder neu begonnen): dort weitermachen
        if (state.current !== oldCurrent) {
          lessonNext = null;
          if (hasSave()) renderScene();
          else renderMenu();
        }
        break;
      default:
        // Ende, Quiz, Ergebnis: laufende Anzeige nicht stören
        break;
    }
  }

  function hasSave() {
    return !!(state && state.current);
  }

  // Merken, dass diese Geschichte einmal durchgespielt wurde (schaltet z. B. die Vollversion frei)
  function markDone() {
    storage.set(doneKey(STORY_URL), '1');
  }

  function isDone(file) {
    return storage.get(doneKey(file)) === '1';
  }

  // "./story.json" und "story.json" sind dieselbe Datei
  function doneKey(file) {
    return DONE_PREFIX + String(file).replace(/^(?:\.\/)+/, '');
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
    screenShownAt = Date.now();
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

  // Doppelklick-Schutz: Der zweite Klick eines Doppelklicks/Doppeltippens soll nicht
  // gleich etwas auf dem neu aufgebauten Bildschirm auslösen. Nur Maus/Finger
  // (e.detail > 0) – Tastatur und button.click() haben detail 0 und gehen immer durch.
  function tooSoon(e) {
    return !!e && e.detail > 0 && Date.now() - screenShownAt < CLICK_GUARD_MS;
  }

  function guarded(fn) {
    return function (e) {
      if (tooSoon(e)) return;
      fn();
    };
  }

  function percent(id) {
    return Math.round(V.progressOf(graph, id) * 100);
  }

  /* ------------------------------------------------------------ Erfolge */

  function achievementById(id) {
    for (var i = 0; i < ACHIEVEMENTS.length; i++) {
      if (ACHIEVEMENTS[i].id === id) return ACHIEVEMENTS[i];
    }
    return null;
  }

  function lessonChapters() {
    return chapters.filter(hasLesson);
  }

  function wert(a) {
    return typeof a.wert === 'number' && a.wert >= 1 ? Math.floor(a.wert) : 1;
  }

  // Nur Erfolge anbieten, die mit dieser Geschichte überhaupt möglich sind
  function isAvailable(a) {
    switch (a.typ) {
      case 'tode':
      case 'fallen':
        return deathKeys.length > 0;
      case 'lektionen':
        return lessonChapters().length > 0;
      case 'quiz':
        return quiz.length > 0;
      case 'kapitel':
        return !!chapterByNr[wert(a)];
      case 'kapitel-sauber':
        return wert(a) <= chapters.length;
      default:
        return true;
    }
  }

  // Ist die Bedingung eines Erfolgs erfüllt?
  function isEarned(a) {
    switch (a.typ) {
      case 'tode': return state.totalDeaths >= wert(a);
      case 'kapitel': return isReached(wert(a));
      case 'kapitel-sauber': return state.cleanChapters.length >= wert(a);
      case 'lektionen':
        return lessonChapters().every(function (c) { return state.lessonsSeen.indexOf(c.nr) !== -1; });
      case 'fallen': return state.seenDeaths.length >= deathKeys.length;
      case 'ende': return state.finished;
      case 'makellos': return state.flawless;
      case 'quiz': return state.quizPerfect;
      default: return false;
    }
  }

  function checkAchievements() {
    ACHIEVEMENTS.forEach(function (a) {
      if (!hasAchievement(a.id) && isAvailable(a) && isEarned(a)) unlock(a.id);
    });
  }

  function hasAchievement(id) {
    return state.achievements.indexOf(id) !== -1;
  }

  function unlock(id) {
    var a = achievementById(id);
    if (!a || !isAvailable(a) || hasAchievement(id)) return;
    state.achievements.push(id);
    saveState();
    toastQueue.push({ icon: 'img/erfolg-' + (a.icon || 'stern') + '.svg', title: 'Erfolg erzielt!', name: a.name });
    if (!toastBusy) nextToast();
  }

  function notify(title, name, iconSrc) {
    toastQueue.push({ icon: iconSrc, title: title, name: name });
    if (!toastBusy) nextToast();
  }

  function nextToast() {
    var a = toastQueue.shift();
    if (!a) {
      toastBusy = false;
      return;
    }
    toastBusy = true;
    var region = $('toast-region');
    var el = document.createElement('div');
    el.className = 'toast';
    var icon = document.createElement('img');
    icon.className = 'toast__icon';
    icon.src = a.icon;
    icon.alt = '';
    var body = document.createElement('div');
    var title = document.createElement('p');
    title.className = 'toast__title';
    title.textContent = a.title;
    var name = document.createElement('p');
    name.className = 'toast__name';
    name.textContent = a.name;
    body.appendChild(title);
    body.appendChild(name);
    el.appendChild(icon);
    el.appendChild(body);
    region.appendChild(el);
    sfx('erfolg', 0.2);
    // Zeitgesteuert statt über animationend, damit es auch ohne Animation klappt
    setTimeout(function () {
      el.classList.add('is-leaving');
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
        nextToast();
      }, 380);
    }, 3200);
  }

  function progressText(a) {
    switch (a.typ) {
      case 'fallen': return state.seenDeaths.length + ' / ' + deathKeys.length;
      case 'lektionen': return state.lessonsSeen.length + ' / ' + lessonChapters().length;
      case 'tode': return wert(a) > 1 ? Math.min(state.totalDeaths, wert(a)) + ' / ' + wert(a) : '';
      case 'kapitel-sauber':
        return wert(a) > 1 ? Math.min(state.cleanChapters.length, wert(a)) + ' / ' + wert(a) : '';
      default: return '';
    }
  }

  function renderAchievements() {
    var list = $('achievement-list');
    list.textContent = '';
    var available = ACHIEVEMENTS.filter(isAvailable);
    var done = 0;
    available.forEach(function (a) {
      var unlocked = hasAchievement(a.id);
      if (unlocked) done += 1;
      var item = document.createElement('li');
      item.className = 'panel achievement' + (unlocked ? '' : ' is-locked');
      var icon = document.createElement('img');
      icon.className = 'achievement__icon';
      icon.src = 'img/erfolg-' + (a.icon || 'stern') + '.svg';
      icon.alt = '';
      var body = document.createElement('div');
      var name = document.createElement('p');
      name.className = 'achievement__name';
      name.textContent = a.name;
      var text = document.createElement('p');
      text.className = 'achievement__text';
      text.textContent = a.text;
      body.appendChild(name);
      body.appendChild(text);
      var prog = progressText(a);
      if (prog && !unlocked) {
        var pr = document.createElement('span');
        pr.className = 'achievement__progress';
        pr.textContent = prog;
        body.appendChild(pr);
      }
      item.setAttribute('aria-label', a.name + (unlocked ? ' (erreicht)' : ' (noch nicht erreicht)') + ': ' + a.text);
      item.appendChild(icon);
      item.appendChild(body);
      list.appendChild(item);
    });
    $('achievements-count').textContent = done + ' von ' + available.length + ' Erfolgen erreicht';
    show('achievements');
  }

  // Ein Kapitel wurde regulär abgeschlossen
  function checkChapterClean(nr) {
    if (state.chapterDeaths === 0 && state.cleanChapters.indexOf(nr) === -1) {
      state.cleanChapters.push(nr);
    }
  }

  /* ------------------------------------------------------------ Ton */

  function renderSoundButton() {
    var on = !window.Sound || window.Sound.isEnabled();
    $('btn-sound').setAttribute('aria-pressed', on ? 'true' : 'false');
    $('sound-label').textContent = on ? 'Ton: an' : 'Ton: aus';
    $('btn-sound').hidden = !window.Sound;
  }

  function toggleSound() {
    if (!window.Sound) return;
    window.Sound.setEnabled(!window.Sound.isEnabled());
    sfx('klick');
    renderSoundButton();
  }

  /* ------------------------------------------------------------ Hauptmenü */

  function renderMenu() {
    $('menu-title').textContent = meta.titel;
    $('menu-splash').textContent = meta.untertitel || '';
    $('menu-splash').hidden = !filled(meta.untertitel);
    $('menu-author').textContent = meta.autor || '';
    $('menu-author').hidden = !filled(meta.autor);
    $('btn-continue').disabled = !hasSave();
    var home = $('btn-home');
    if (home) {
      var f = meta.freischalten;
      home.hidden = !(f && filled(f.seite));
      if (f && filled(f.seite)) home.href = f.seite;
    }
    renderSoundButton();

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
    state.runFromStart = true;
    enterScene(story.start, { lesson: true });
  }

  function continueGame() {
    if (hasSave()) renderScene();
  }

  /* ------------------------------------------------------------ Szenen */

  // opts.lesson: true = Lektion sicher zeigen, false = nie, sonst nur bei Kapitelwechsel
  // opts.jump:   true = Sprung aus der Kapitelübersicht
  function enterScene(id, opts) {
    opts = opts || {};
    var scene = graph.byId[id];
    var prev = state.current ? graph.byId[state.current] : null;
    var chapterChanged = !prev || prev.kapitel !== scene.kapitel;
    var wantLesson = opts.lesson === true || (opts.lesson !== false && chapterChanged);

    if (prev && chapterChanged && !opts.jump) checkChapterClean(prev.kapitel);
    if (chapterChanged || opts.jump) state.chapterDeaths = 0;
    if (opts.jump) state.runFromStart = false;

    state.current = id;
    markReached(scene.kapitel);
    var firstFinish = false;
    if (isEnd(id)) {
      checkChapterClean(scene.kapitel);
      firstFinish = !state.finished;
      state.finished = true;
      if (state.runFromStart && state.deaths === 0) state.flawless = true;
      markDone();
    }
    saveState();
    // Die Freischaltung ist die wichtigste Meldung: vor den Erfolgen zeigen
    if (firstFinish && meta.erweiterung && storage.available) {
      notify('Freigeschaltet!', meta.erweiterung.titel, 'img/schloss-offen.svg');
    }
    checkAchievements();

    var ch = chapterByNr[scene.kapitel];
    if (wantLesson && hasLesson(ch)) {
      sfx('kapitel');
      showLesson(ch, renderScene);
    } else {
      if (prev) sfx('weiter');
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
    var sceneWrap = figure.parentNode;
    if (filled(scene.bild)) {
      figure.hidden = false;
      sceneWrap.classList.add('has-image');
      img.onload = function () {
        // Breite so begrenzen, dass das Bild nicht höher als ~34 % des Bildschirms wird
        if (img.naturalWidth && img.naturalHeight) {
          figure.style.maxWidth = 'calc(34vh * ' + (img.naturalWidth / img.naturalHeight).toFixed(4) + ')';
        }
      };
      img.onerror = function () {
        figure.hidden = true;
        sceneWrap.classList.remove('has-image');
        if (window.console) console.warn('[' + STORY_URL + '] Bild nicht gefunden: ' + scene.bild);
      };
      img.alt = 'Bild zur Szene';
      if (img.getAttribute('src') !== scene.bild) figure.style.maxWidth = '';
      img.src = scene.bild;
    } else {
      figure.hidden = true;
      sceneWrap.classList.remove('has-image');
      img.onload = null;
      img.onerror = null;
      img.removeAttribute('src');
    }

    setText($('scene-text'), scene.text);

    var box = $('scene-choices');
    box.textContent = '';
    var choices = Array.isArray(scene.choices) ? scene.choices : [];
    if (choices.length === 0) {
      box.appendChild(makeButton('Zum Abschluss', guarded(showEnd), { className: 'btn--choice', key: '1' }));
    } else {
      choices.forEach(function (choice, i) {
        box.appendChild(makeButton(choice.text, guarded(function () { choose(choice, i); }), {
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

  function choose(choice, index) {
    if (typeof choice.next === 'string') {
      enterScene(choice.next);
      return;
    }
    state.deaths += 1;
    state.totalDeaths += 1;
    state.chapterDeaths += 1;
    var key = state.current + '#' + index;
    if (state.seenDeaths.indexOf(key) === -1) state.seenDeaths.push(key);
    saveState();
    sfx('tod');
    showDeath(choice);
    checkAchievements();
  }

  function respawn() {
    sfx('respawn');
    renderScene();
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
    $('lesson-source').textContent = filled(ch.buchkapitel) ? 'Im Buch: ' + ch.buchkapitel : '';
    $('lesson-source').hidden = !filled(ch.buchkapitel);
    setText($('lesson-text'), ch.lektion);
    lessonNext = onNext;
    show('lesson');

    if (state.lessonsSeen.indexOf(ch.nr) === -1) {
      state.lessonsSeen.push(ch.nr);
      saveState();
    }
    checkAchievements();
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
        b.setAttribute('data-sfx', 'none');
        b.addEventListener('click', guarded(function () {
          enterScene(entry, { lesson: true, jump: true });
        }));
      } else {
        title.textContent = '???';
      }
      if (filled(ch.buchkapitel)) {
        var sub = document.createElement('span');
        sub.className = 'chapter-btn__sub';
        sub.textContent = 'Im Buch: ' + ch.buchkapitel;
        title.appendChild(sub);
      }
      if (!open) {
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

    renderExtension();
    $('btn-reset').disabled = !hasSave() && state.reached.length === 0 && !state.quizBest &&
      state.achievements.length === 0;
    show('chapters');
  }

  // Vollversion o. Ä. (meta.erweiterung) – erst nach dem ersten Durchspielen anwählbar
  function renderExtension() {
    var box = $('chapter-extension');
    box.textContent = '';
    var ext = meta.erweiterung;
    box.hidden = !ext;
    if (!ext) return;
    // Ohne Speicher (z. B. blockierte Website-Daten) kann die Vollversion die
    // Freischaltung nicht lesen – dann den Knopf auch hier nicht als offen zeigen
    var open = storage.available && (state.finished || isDone(STORY_URL));
    var el = document.createElement(open ? 'a' : 'button');
    el.className = 'btn chapter-btn chapter-btn--extension';
    var star = document.createElement('img');
    star.className = 'chapter-btn__icon';
    star.src = open ? 'img/schloss-offen.svg' : 'img/schloss.svg';
    star.alt = '';
    el.appendChild(star);
    var title = document.createElement('span');
    title.className = 'chapter-btn__title';
    title.textContent = ext.titel;
    var sub = document.createElement('span');
    sub.className = 'chapter-btn__sub';
    sub.textContent = open
      ? (filled(ext.text) ? ext.text : 'Jetzt spielen')
      : !storage.available
        ? 'Gesperrt – dieser Browser speichert keinen Fortschritt, darum kann nichts freigeschaltet werden.'
        : 'Gesperrt – spiele die Geschichte einmal bis zum Ende.';
    title.appendChild(sub);
    el.appendChild(title);
    if (open) {
      el.href = ext.seite;
    } else {
      el.type = 'button';
      el.disabled = true;
    }
    box.appendChild(el);
  }

  function resetProgress() {
    confirmDialog(
      'Fortschritt löschen?',
      'Spielstand, freigeschaltete Kapitel, Erfolge und Quiz-Bestwert werden auf diesem Gerät gelöscht.',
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
    sfx('ende');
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
      box.appendChild(makeButton(text, guarded(function () { answerQuestion(i); }), {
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

    sfx(correct ? 'richtig' : 'falsch');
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
    if (total > 0 && score === total) {
      state.quizPerfect = true;
      saveState();
    }
    checkAchievements();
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
        summary = 'Die Seite wurde direkt als Datei geöffnet (file://). So darf der Browser ' + STORY_URL + ' nicht laden.';
        help = serverHelp;
        break;
      case 'network':
        summary = STORY_URL + ' konnte nicht geladen werden – vermutlich gibt es gerade keine Internetverbindung.';
        help = ['Prüfe die Internetverbindung und tippe auf «Erneut versuchen».'];
        break;
      case 'http':
        if (problem.status === 404) {
          summary = 'Die Datei ' + STORY_URL + ' wurde nicht gefunden (Fehler 404).';
          help = [
            'Die Datei muss genau <code>' + STORY_URL + '</code> heissen (alles klein) und im selben Ordner wie diese Seite liegen.',
            'Auf GitHub: Ist ' + STORY_URL + ' committet und auf <code>main</code> gepusht? Nach dem Pushen dauert es 1–2 Minuten, bis die Seite aktualisiert ist.'
          ];
        } else {
          summary = 'Der Server hat beim Laden von ' + STORY_URL + ' mit Fehler ' + problem.status + ' geantwortet.';
          help = ['Warte kurz und tippe auf «Erneut versuchen».'];
        }
        break;
      case 'json':
        summary = STORY_URL + ' ist kein gültiges JSON – irgendwo stimmt ein Zeichen nicht.';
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
        summary = STORY_URL + ' ist gültiges JSON, passt aber nicht zum erwarteten Aufbau (' +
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
          'Die <a href="karte.html?datei=' + encodeURIComponent(STORY_URL) + '">Story-Karte</a> zeigt alle Fehler und den ganzen Aufbau der Geschichte.',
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
          result.warnings.forEach(function (w) { console.warn('[' + STORY_URL + '] ' + w); });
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
    deathKeys = [];
    graph.bfsOrder.forEach(function (id) { // nur erreichbare Szenen
      var sc = graph.byId[id];
      (Array.isArray(sc.choices) ? sc.choices : []).forEach(function (c, i) {
        if (typeof c.gameOver === 'string') deathKeys.push(id + '#' + i);
      });
    });
    ACHIEVEMENTS = Array.isArray(story.erfolge) && story.erfolge.length ? story.erfolge : DEFAULT_ACHIEVEMENTS;
    storageKey = STORAGE_PREFIX + meta.titel;
    state = loadState();
    if (state.finished) markDone();
    document.title = meta.titel;
    // Test-Link: vollversion.html?freischalten öffnet die Sperre ohne Durchspielen
    var testUnlock = !!meta.freischalten &&
      /(?:^|&)freischalten(?:=|&|$)/.test(window.location.search.slice(1));
    if (testUnlock) {
      storage.set(doneKey(meta.freischalten.datei), '1');
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    }
    if (!testUnlock && isLocked()) {
      renderLocked();
      return;
    }
    renderMenu();
    if (testUnlock) notify('Freigeschaltet!', 'Testmodus: ' + meta.titel, 'img/schloss-offen.svg');
  }

  /* ------------------------------------------------------------ Gesperrt */

  function isLocked() {
    return !!meta.freischalten && !isDone(meta.freischalten.datei);
  }

  function renderLocked() {
    var f = meta.freischalten;
    $('locked-title').textContent = meta.titel;
    $('locked-text').textContent = filled(f.text)
      ? f.text
      : 'Spiele zuerst die normale Geschichte einmal bis zum Ende.';
    var back = $('btn-locked-back');
    back.href = filled(f.seite) ? f.seite : './';
    show('locked');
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
    bind('btn-achievements', renderAchievements);
    bind('btn-achievements-back', renderMenu);
    bind('btn-sound', toggleSound);
    bind('btn-scene-menu', renderMenu);
    bind('btn-scene-lesson', function () {
      sfx('seite');
      showLesson(chapterByNr[graph.byId[state.current].kapitel], renderScene);
    });
    bind('btn-respawn', guarded(respawn));
    bind('btn-death-menu', guarded(renderMenu));
    bind('btn-lesson-next', guarded(function () {
      var fn = lessonNext;
      lessonNext = null;
      (fn || renderScene)();
    }));
    bind('btn-chapters-back', renderMenu);
    bind('btn-reset', resetProgress);
    bind('btn-quiz', startQuiz);
    bind('btn-end-menu', renderMenu);
    bind('btn-quiz-next', nextQuestion);
    bind('btn-quiz-again', startQuiz);
    bind('btn-result-menu', renderMenu);

    // Ohne diesen leeren Listener zeigt Safari auf dem iPhone den :active-Effekt nicht an
    document.addEventListener('touchstart', function () {}, { passive: true });

    // Klick-Geräusch für normale Buttons. Antwort-Buttons und Buttons mit
    // data-sfx="none" spielen ihren eigenen Sound.
    ['btn-start', 'btn-respawn', 'btn-sound', 'btn-scene-lesson'].forEach(function (id) {
      $(id).setAttribute('data-sfx', 'none');
    });
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.btn') : null;
      if (!b || b.disabled || b.classList.contains('btn--choice')) return;
      if (b.getAttribute('data-sfx') === 'none') return;
      sfx('klick');
    });

    // Anderer Tab hat gespeichert, Tab wieder sichtbar oder Seite aus dem
    // Zurück-Cache (Safari): Spielstand und Sperre neu prüfen
    window.addEventListener('storage', function (e) {
      if (e.key === null || e.key === storageKey || e.key.indexOf(DONE_PREFIX) === 0) refreshFromStorage();
    });
    window.addEventListener('pageshow', function (e) {
      if (e.persisted) refreshFromStorage();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') refreshFromStorage();
    });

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
