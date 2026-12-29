/* Куранты: записи трёх настоящих колоколов (источник и лицензия в sounds/SOURCES.txt). */
(function () {
  'use strict';
  var NY = (window.NY = window.NY || {});

  var STRIKE = 2.75;     // секунд между ударами
  var DEEP = 0.75;       // бой часов: большой колокол звучит ниже, как башенный
  var FILES = { big: 'sounds/bell-big.m4a', middle: 'sounds/bell-middle.m4a', small: 'sounds/bell-small.m4a' };

  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, bells = null, loading = null, showBus = null, enabled = false;

  // файлы скачиваются сразу, а расшифровываются, когда включат звук
  var files = {};
  Object.keys(FILES).forEach(function (k) {
    files[k] = fetch(FILES[k]).then(function (r) {
      if (!r.ok) throw new Error(FILES[k] + ': ' + r.status);
      return r.arrayBuffer();
    });
    files[k].catch(function () {});
  });

  function load() {
    if (loading) return loading;
    ctx = new AC();
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(comp);
    comp.connect(ctx.destination);
    loading = Promise.all(Object.keys(FILES).map(function (k) {
      return files[k].then(function (data) {
        return new Promise(function (ok, no) { ctx.decodeAudioData(data, ok, no); });
      }).then(function (buffer) { return [k, buffer]; });
    })).then(function (list) {
      bells = {};
      list.forEach(function (p) { bells[p[0]] = p[1]; });
      return true;
    });
    return loading;
  }

  function bus() {
    var g = ctx.createGain();
    g.connect(master);
    return g;
  }

  function hit(out, when, name, vol, rate) {
    if (when < ctx.currentTime) return;
    var s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = bells[name];
    s.playbackRate.value = rate || 1;
    g.gain.value = vol;
    s.connect(g);
    g.connect(out);
    s.start(when);
  }
  function toll(out, when) { hit(out, when, 'big', 0.85, DEEP); }

  // перебор сверху вниз: малый, средний, большой
  function chime(out, when) {
    hit(out, when, 'small', 0.34);
    hit(out, when + 1.1, 'middle', 0.38);
    hit(out, when + 2.2, 'big', 0.42);
  }

  // праздничный звон: каждый колокол качается в своём темпе и постепенно стихает
  function ringing(out, start, seconds) {
    [['big', 2.1, 0.42], ['middle', 1.72, 0.32], ['small', 1.45, 0.24]].forEach(function (b, n) {
      for (var t = n * 0.6; t < seconds; t += b[1]) {
        hit(out, start + t, b[0], b[2] * Math.min(1, (seconds - t) / 6));
      }
    });
  }

  var api = {
    STRIKE: STRIKE,

    get enabled() { return enabled; },
    get supported() { return !!AC; },

    // вызывать по нажатию: иначе браузер не даст звуку пойти
    enable: function () {
      if (!AC) return Promise.resolve(false);
      var ready = load();
      ctx.resume().catch(function () {});
      return ready.then(function () { enabled = true; return true; }, function (e) {
        console.error('Колокола не загрузились', e);
        return false;
      });
    },

    disable: function () {
      enabled = false;
      api.cancelShow();
      if (ctx) ctx.suspend();
    },

    // браузер мог усыпить звук, пока вкладка была в фоне
    keepAwake: function () {
      if (enabled && ctx.state === 'suspended') ctx.resume().catch(function () {});
    },

    // один удар, чтобы было слышно, что звук включился
    test: function () { if (enabled) toll(bus(), ctx.currentTime + 0.05); },

    // бой часов: перебор и n ударов
    hourly: function (n) {
      if (!enabled) return;
      var out = bus(), t0 = ctx.currentTime + 0.1;
      chime(out, t0);
      for (var k = 0; k < n; k++) toll(out, t0 + 5.5 + k * STRIKE);
    },

    // тихий удар, когда появляется имя
    name: function () { if (enabled && showBus) hit(showBus, ctx.currentTime + 0.03, 'middle', 0.2); },

    // вся полночь: переборы, 12 ударов, праздничный звон.
    // secToZero — сколько секунд осталось до полуночи (может быть отрицательным).
    scheduleShow: function (secToZero) {
      if (!enabled) return;
      api.cancelShow();
      var out = (showBus = bus()), t0 = ctx.currentTime + secToZero, k;
      for (k = 0; k < 4; k++) chime(out, t0 - 20 + k * 4);
      for (k = 0; k < 12; k++) toll(out, t0 + k * STRIKE);
      ringing(out, t0 + 12 * STRIKE + 0.6, 14);
    },

    cancelShow: function () {
      if (!showBus) return;
      var b = showBus;
      showBus = null;
      b.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
      setTimeout(function () { b.disconnect(); }, 2000);
    }
  };

  NY.audio = api;
})();
