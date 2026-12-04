/* WebAudio table sounds, a quiet room tone, haptics, and narration.
   Recorded lines live at /audio/narration/<id>.mp3. Missing files fall
   through to the on-screen line. */
(function (global) {
  "use strict";

  var ctx = null;
  var master = null;
  var sfxGain = null;
  var musicGain = null;
  var musicOn = false;
  var sfxOn = true;
  var musicWanted = true;
  var hapticsOn = true;
  var drone = [];
  var bellTimer = null;
  var currentVoice = null;
  var missing = {};

  function ac() {
    if (!sfxOn && !musicWanted) return null;
    if (!ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.8;
      master.connect(ctx.destination);
      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.9;
      sfxGain.connect(master);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0;
      musicGain.connect(master);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(f, dur, opt) {
    opt = opt || {};
    var a = ac();
    if (!a || !sfxOn) return;
    var t = a.currentTime + (opt.when || 0);
    var o = a.createOscillator();
    var g = a.createGain();
    o.type = opt.type || "sine";
    o.frequency.setValueAtTime(f, t);
    if (opt.slide) o.frequency.exponentialRampToValueAtTime(Math.max(1, opt.slide), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(opt.gain || 0.2, t + (opt.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(sfxGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function noise(dur, opt) {
    opt = opt || {};
    var a = ac();
    if (!a || !sfxOn) return;
    var t = a.currentTime + (opt.when || 0);
    var len = Math.max(1, Math.floor(a.sampleRate * dur));
    var buf = a.createBuffer(1, len, a.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    var s = a.createBufferSource();
    s.buffer = buf;
    var fl = a.createBiquadFilter();
    fl.type = opt.type || "bandpass";
    fl.Q.value = opt.q || 0.8;
    fl.frequency.setValueAtTime(opt.f || 1800, t);
    if (opt.f2) fl.frequency.exponentialRampToValueAtTime(opt.f2, t + dur);
    var g = a.createGain();
    g.gain.setValueAtTime(opt.gain || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl);
    fl.connect(g);
    g.connect(sfxGain);
    s.start(t);
    s.stop(t + dur);
  }

  var sfx = {
    card: function (w) { noise(0.05, { when: w || 0, gain: 0.28, f: 2800, q: 0.7 }); noise(0.03, { when: (w || 0) + 0.02, gain: 0.12, f: 800 }); },
    chip: function (w) { tone(2400, 0.08, { type: "triangle", gain: 0.16, when: w || 0 }); tone(3200, 0.06, { type: "triangle", gain: 0.1, when: (w || 0) + 0.03 }); },
    tick: function () { tone(1400, 0.04, { type: "triangle", gain: 0.08 }); },
    win: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.28, { type: "triangle", gain: 0.14, when: i * 0.07 }); });
      for (var i = 0; i < 5; i++) sfx.chip(0.32 + i * 0.05);
    },
    big: function () {
      [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.36, { type: "triangle", gain: 0.16, when: i * 0.08 }); });
      for (var i = 0; i < 8; i++) sfx.chip(0.45 + i * 0.05);
    },
    lose: function () { tone(330, 0.22, { type: "triangle", gain: 0.1, slide: 220 }); },
    wrong: function () { tone(196, 0.28, { type: "square", gain: 0.06, slide: 120 }); },
    right: function () { tone(880, 0.1, { gain: 0.12 }); tone(1174, 0.16, { gain: 0.12, when: 0.08 }); },
    dragon: function () {
      tone(98, 0.8, { type: "sawtooth", gain: 0.08, slide: 70 });
      [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.4, { type: "triangle", gain: 0.12, when: 0.12 + i * 0.09 }); });
    },
    pop: function () { noise(0.4, { gain: 0.35, type: "lowpass", f: 600, f2: 120 }); tone(180, 0.3, { type: "square", gain: 0.08, slide: 60 }); },
    badge: function () {
      [523, 784, 1047, 1568].forEach(function (f, i) { tone(f, 0.45, { type: "triangle", gain: 0.14, when: i * 0.12 }); });
    },
    click: function () { tone(660, 0.04, { type: "square", gain: 0.04 }); },
    clack: function () { noise(0.04, { gain: 0.22, f: 1800, q: 2 }); tone(2400, 0.06, { type: "triangle", gain: 0.14 }); tone(3100, 0.04, { type: "triangle", gain: 0.08, when: 0.03 }); },
    flip: function () { noise(0.05, { gain: 0.2, f: 2400, q: 1 }); tone(880, 0.05, { type: "square", gain: 0.04 }); },
    pigfill: function () { tone(520, 0.08, { type: "triangle", gain: 0.08, slide: 740 }); },
    wheel: function () { [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.16, { type: "triangle", gain: 0.12, when: i * 0.09 }); }); },
    level: function () { [392, 523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.34, { type: "triangle", gain: 0.15, when: i * 0.1 }); }); },
    nice: function () { sfx.win(); },
    mega: function () { [392, 523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.32, { type: "sawtooth", gain: 0.07, when: i * 0.07 }); tone(f, 0.32, { type: "triangle", gain: 0.12, when: i * 0.07 }); }); },
    epic: function () { sfx.mega(); sfx.dragon(); for (var i = 0; i < 12; i++) sfx.chip(0.2 + i * 0.06); }
  };

  function startMusic() {
    musicWanted = true;
    if (!musicOn) return;
    var a = ac();
    if (!a) return;
    if (drone.length) {
      musicGain.gain.cancelScheduledValues(a.currentTime);
      musicGain.gain.linearRampToValueAtTime(0.9, a.currentTime + 0.6);
      return;
    }
    musicGain.gain.setValueAtTime(0, a.currentTime);
    musicGain.gain.linearRampToValueAtTime(0.9, a.currentTime + 1.2);
    [[110, 0.045], [164.8, 0.03], [220, 0.012]].forEach(function (pair) {
      var o = a.createOscillator();
      var g = a.createGain();
      var f = a.createBiquadFilter();
      o.type = "sine";
      o.frequency.value = pair[0];
      g.gain.value = pair[1];
      f.type = "lowpass";
      f.frequency.value = 800;
      o.connect(f);
      f.connect(g);
      g.connect(musicGain);
      o.start();
      drone.push(o);
    });
    var roomLen = a.sampleRate * 2;
    var roomBuf = a.createBuffer(1, roomLen, a.sampleRate);
    var data = roomBuf.getChannelData(0);
    for (var i = 0; i < roomLen; i++) data[i] = Math.random() * 2 - 1;
    var src = a.createBufferSource();
    src.buffer = roomBuf;
    src.loop = true;
    var bp = a.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 500;
    bp.Q.value = 0.6;
    var rg = a.createGain();
    rg.gain.value = 0.02;
    src.connect(bp);
    bp.connect(rg);
    rg.connect(musicGain);
    src.start();
    drone.push(src);
    scheduleBell();
  }

  function scheduleBell() {
    if (bellTimer) clearTimeout(bellTimer);
    if (!musicOn || !musicWanted || !ctx) return;
    bellTimer = setTimeout(function () {
      var notes = [523.25, 587.33, 659.25, 783.99, 880];
      var f = notes[Math.floor(Math.random() * notes.length)];
      if (ctx && musicOn) {
        var t = ctx.currentTime;
        var o = ctx.createOscillator();
        var g = ctx.createGain();
        o.type = "sine";
        o.frequency.value = f;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.025, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
        o.connect(g);
        g.connect(musicGain);
        o.start(t);
        o.stop(t + 1.7);
      }
      scheduleBell();
    }, 2800 + Math.random() * 3400);
  }

  function stopMusic() {
    musicWanted = false;
    if (!ctx || !musicGain) return;
    musicGain.gain.cancelScheduledValues(ctx.currentTime);
    musicGain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
  }

  function setSfx(on) { sfxOn = !!on; if (sfxOn) ac(); }
  function setMusic(on) {
    musicOn = !!on;
    if (musicOn) startMusic();
    else stopMusic();
  }
  function setHaptics(on) { hapticsOn = !!on; }

  function buzz(pattern) {
    if (!hapticsOn || !global.navigator || typeof navigator.vibrate !== "function") return;
    try { navigator.vibrate(pattern); } catch (e) { /* some browsers refuse */ }
  }

  function speak(id) {
    if (!id || missing[id]) return;
    var url = "/audio/narration/" + id + ".mp3";
    try {
      var voice = new Audio(url);
      voice.preload = "auto";
      var failed = function () { missing[id] = true; };
      voice.addEventListener("error", failed);
      var played = voice.play();
      if (played && played.then) {
        played.then(function () {
          if (currentVoice && currentVoice !== voice) {
            try { currentVoice.pause(); } catch (e) { /* already ended */ }
          }
          currentVoice = voice;
        }).catch(function () { missing[id] = true; });
      }
    } catch (e) { missing[id] = true; }
  }

  function unlock() { ac(); if (musicOn && musicWanted) startMusic(); }

  global.WabAudio = {
    sfx: sfx,
    tone: tone,
    setSfx: setSfx,
    setMusic: setMusic,
    setHaptics: setHaptics,
    startMusic: startMusic,
    stopMusic: stopMusic,
    buzz: buzz,
    speak: speak,
    unlock: unlock
  };
})(typeof window !== "undefined" ? window : globalThis);
