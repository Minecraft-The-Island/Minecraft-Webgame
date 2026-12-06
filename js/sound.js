/*
 * sound.js – eigene 8-Bit-Sounds, direkt im Browser erzeugt (Web Audio API).
 * Es werden keine Audiodateien geladen und keine fremden Sounds verwendet.
 *
 *   Sound.play('tod')        spielt einen Effekt
 *   Sound.isEnabled()        Ton an?
 *   Sound.setEnabled(true)   Ton an/aus (wird im Browser gespeichert)
 */
(function (root) {
  'use strict';

  var SETTINGS_KEY = 'wdw-einstellungen';
  var VOLUME = 0.3;
  // 0,1 s Stille als WAV – schaltet das iPhone in den Wiedergabe-Modus (siehe unlock)
  var SILENCE = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';

  var ctx = null;
  var master = null;
  var noiseBuffer = null;
  var unlocked = false;
  var enabled = readSetting();

  function readSetting() {
    try {
      var raw = root.localStorage.getItem(SETTINGS_KEY);
      var data = raw ? JSON.parse(raw) : {};
      return data.ton !== false;
    } catch (e) {
      return true;
    }
  }

  function writeSetting() {
    try {
      var raw = root.localStorage.getItem(SETTINGS_KEY);
      var data = raw ? JSON.parse(raw) : {};
      data.ton = enabled;
      root.localStorage.setItem(SETTINGS_KEY, JSON.stringify(data));
    } catch (e) {
      /* privater Modus o. Ä. – dann eben ohne Speichern */
    }
  }

  // Der AudioContext darf (v. a. auf dem iPhone) erst nach einem Tippen starten.
  // play() wird nur aus Klick-Handlern aufgerufen, das passt.
  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = VOLUME;
        master.connect(ctx.destination);
      } catch (e) {
        ctx = null;
        return null;
      }
    }
    if (ctx.state !== 'running' && ctx.resume) {
      try {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () { /* egal */ });
      } catch (e) { /* egal */ }
    }
    return ctx;
  }

  // Beim ersten Tippen/Klicken den Ton «freischalten».
  // iPhone: Web Audio ist sonst stumm, solange der Lautlos-Schalter an ist.
  //  - navigator.audioSession (Safari 17+) auf «playback» stellen
  //  - ältere iPhones: kurz eine stille <audio>-Datei abspielen, das wirkt gleich
  //  - einen leeren Puffer abspielen, damit der AudioContext sicher läuft
  function unlock() {
    if (unlocked || !enabled) return;
    unlocked = true;
    try {
      if (root.navigator.audioSession) root.navigator.audioSession.type = 'playback';
    } catch (e) { /* egal */ }
    try {
      var a = new root.Audio(SILENCE);
      a.setAttribute('playsinline', '');
      var p = a.play();
      if (p && p.catch) p.catch(function () { /* egal */ });
    } catch (e) { /* egal */ }
    var c = ensureContext();
    if (c) {
      try {
        var src = c.createBufferSource();
        src.buffer = c.createBuffer(1, 1, 22050);
        src.connect(c.destination);
        src.start(0);
      } catch (e) { /* egal */ }
    }
  }

  ['touchend', 'pointerup', 'click', 'keydown'].forEach(function (type) {
    root.document.addEventListener(type, unlock, { capture: true, passive: true });
  });

  // Nach dem Zurückkehren in den Tab (iPhone hält den Ton dann oft an)
  root.document.addEventListener('visibilitychange', function () {
    if (!root.document.hidden && ctx && ctx.state !== 'running' && enabled) ensureContext();
  });

  // Ein Ton mit kurzer Hüllkurve, optional mit Tonhöhen-Rutsch
  function tone(t, freq, dur, opts) {
    opts = opts || {};
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = opts.type || 'square';
    osc.frequency.setValueAtTime(freq, t);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(opts.slideTo, t + dur);
    var vol = opts.vol === undefined ? 0.5 : opts.vol;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // Rauschen (für Treffer, Seitenblättern)
  function noise(t, dur, opts) {
    opts = opts || {};
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
      var data = noiseBuffer.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    var filter = ctx.createBiquadFilter();
    filter.type = opts.filter || 'lowpass';
    filter.frequency.value = opts.freq || 1200;
    var gain = ctx.createGain();
    var vol = opts.vol === undefined ? 0.5 : opts.vol;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // Tonfolge: [[Frequenz, Dauer], …]
  function melody(t, notes, opts) {
    notes.forEach(function (n) {
      if (n[0]) tone(t, n[0], n[1] * 1.05, opts);
      t += n[1];
    });
  }

  var SOUNDS = {
    klick: function (t) {
      tone(t, 520, 0.05, { vol: 0.35 });
      tone(t + 0.03, 780, 0.04, { vol: 0.25 });
    },
    weiter: function (t) {
      melody(t, [[523, 0.07], [784, 0.12]], { vol: 0.35 });
    },
    tod: function (t) {
      noise(t, 0.22, { freq: 900, vol: 0.6 });
      tone(t, 300, 0.55, { type: 'sawtooth', slideTo: 70, vol: 0.45 });
      tone(t + 0.12, 150, 0.5, { type: 'square', slideTo: 55, vol: 0.25 });
    },
    respawn: function (t) {
      melody(t, [[392, 0.06], [523, 0.06], [659, 0.1]], { type: 'triangle', vol: 0.5 });
    },
    kapitel: function (t) {
      noise(t, 0.12, { filter: 'highpass', freq: 2500, vol: 0.25 });
      melody(t + 0.08, [[523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.2]], { type: 'triangle', vol: 0.55 });
    },
    seite: function (t) {
      noise(t, 0.14, { filter: 'highpass', freq: 2500, vol: 0.3 });
    },
    erfolg: function (t) {
      melody(t, [[784, 0.09], [988, 0.09], [1175, 0.09], [1568, 0.28]], { vol: 0.3 });
      melody(t, [[392, 0.09], [494, 0.09], [587, 0.09], [784, 0.28]], { type: 'triangle', vol: 0.4 });
    },
    richtig: function (t) {
      melody(t, [[659, 0.08], [988, 0.18]], { vol: 0.35 });
    },
    falsch: function (t) {
      melody(t, [[220, 0.12], [165, 0.26]], { type: 'square', vol: 0.3 });
    },
    ende: function (t) {
      melody(t, [[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.24], [784, 0.12], [1047, 0.4]], { type: 'triangle', vol: 0.55 });
      melody(t, [[262, 0.36], [392, 0.36], [523, 0.52]], { type: 'square', vol: 0.15 });
    }
  };

  root.Sound = {
    play: function (name, delay) {
      if (!enabled || !SOUNDS[name]) return;
      var c = ensureContext();
      if (!c) return;
      try {
        SOUNDS[name](c.currentTime + 0.01 + (delay || 0));
      } catch (e) {
        /* Ton ist Nebensache – niemals das Spiel stören */
      }
    },
    isEnabled: function () {
      return enabled;
    },
    setEnabled: function (value) {
      enabled = !!value;
      writeSetting();
      if (enabled) unlock();
    },
    // für Tests: läuft der Ton?
    state: function () {
      return ctx ? ctx.state : 'none';
    }
  };
})(window);
