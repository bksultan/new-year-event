/* Часы, отсчёт, полночь и телевизор. */
(function () {
  'use strict';
  var NY = window.NY, audio = NY.audio, scene = NY.scene;
  var $ = function (id) { return document.getElementById(id); };

  var STRIKE = audio.STRIKE;
  var STRIKES_END = 12 * STRIKE;   // когда отзвучал двенадцатый удар
  var SHOW_FROM = -60;             // последняя минута: на циферблате остаются только секунды

  var dial = scene.dial($('ticks'), $('marks'));
  var sky = scene.fireworks($('fireworks'));

  /* ---------- время ---------- */
  var offset = 0; // сдвиг часов для репетиции
  function now() { return Date.now() + offset; }

  // Ближайшая цель: Новый год, а с 1 по 13 января — Старый Новый год
  function computeTarget(ms) {
    var d = new Date(ms), y = d.getFullYear();
    if (d.getMonth() === 0 && d.getDate() < 14) return { kind: 'old', year: y, time: new Date(y, 0, 14).getTime() };
    return { kind: 'new', year: y + 1, time: new Date(y + 1, 0, 1).getTime() };
  }

  var target = computeTarget(now());
  (function resumeIfMidnight() {
    // страницу открыли прямо во время боя курантов
    var d = new Date(now());
    if (d.getMonth() === 0 && d.getDate() === 1 && d.getHours() === 0 && d.getMinutes() === 0) {
      target = { kind: 'new', year: d.getFullYear(), time: new Date(d.getFullYear(), 0, 1).getTime() };
    }
  })();

  function plural(n, forms) {
    var a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return forms[2];
    if (b > 1 && b < 5) return forms[1];
    return b === 1 ? forms[0] : forms[2];
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // цифры в ячейках одинаковой ширины, чтобы отсчёт не дёргался
  function setNum(node, text) {
    if (node.dataset.v === text) return;
    node.dataset.v = text;
    node.textContent = '';
    for (var i = 0; i < text.length; i++) {
      var s = document.createElement('span');
      s.className = 'digit';
      s.textContent = text[i];
      node.appendChild(s);
    }
  }

  /* ---------- два экрана: часы и телевизор ---------- */
  var shownView = null;
  function currentView() { return location.hash === '#tv' ? 'tv' : 'clock'; }
  function applyView() {
    var v = currentView();
    if (shownView === v) return;
    shownView = v;
    document.body.dataset.view = v;
    $('view-clock').hidden = v !== 'clock';
    $('view-tv').hidden = v !== 'tv';
    if (v === 'clock') {
      tv.pause();
      window.dispatchEvent(new Event('resize')); // холст салюта пересчитывает размер
    } else if (show.active) {
      closeShow();
    }
  }
  function go(view) {
    if (currentView() !== view) location.hash = view === 'tv' ? '#tv' : '#clock';
    applyView();
  }
  window.addEventListener('hashchange', applyView);

  function setMode(name) { document.body.dataset.mode = name; }

  /* ---------- отсчёт ---------- */
  var lastSecond = -1, lastHour = new Date(now()).getHours();

  function renderStatic() {
    var isNew = target.kind === 'new';
    $('year').textContent = target.year;
    $('occasion').textContent = isNew ? 'Новый год' : 'Старый Новый год';
    $('headline').textContent = isNew ? 'До Нового ' + target.year + ' года' : 'До Старого Нового года';
  }

  function renderCountdown(msLeft) {
    var s = Math.max(0, Math.ceil(msLeft / 1000));
    var d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    $('view-clock').classList.toggle('is-long', d > 99);
    setNum($('cd-d'), pad(d));
    setNum($('cd-h'), pad(h));
    setNum($('cd-m'), pad(m));
    setNum($('cd-s'), pad(sec));
    $('unit-d').textContent = plural(d, ['день', 'дня', 'дней']);
    $('unit-h').textContent = plural(h, ['час', 'часа', 'часов']);
    $('unit-m').textContent = plural(m, ['минута', 'минуты', 'минут']);
    $('unit-s').textContent = plural(sec, ['секунда', 'секунды', 'секунд']);
    document.title = show.finale ? 'С Новым ' + target.year + ' годом'
      : (d ? d + ' д ' : '') + pad(h) + ':' + pad(m) + ':' + pad(sec);
  }

  var turned = {};
  function turn(cls, deg) {
    var value = 'rotate(' + deg.toFixed(2) + ' 500 500)', parts = document.getElementsByClassName(cls); // стрелка и её тень
    if (turned[cls] === value) return;
    turned[cls] = value;
    for (var i = 0; i < parts.length; i++) parts[i].setAttribute('transform', value);
  }
  // Секундная стрелка шагает и встаёт на деление ровно тогда, когда меняется цифра счётчика:
  // шаг начинается за STEP мс до смены секунды и к её началу уже закончен.
  var STEP = 160;
  function renderHands() {
    var ms = now(), d = new Date(ms);
    var k = scene.reduced ? 0 : Math.max(0, (d.getMilliseconds() - 1000 + STEP) / STEP);
    var s = d.getSeconds() + k * k * (3 - 2 * k);
    var m = d.getMinutes() + d.getSeconds() / 60, h = (d.getHours() % 12) + m / 60;
    turn('hand-hour', h * 30);
    turn('hand-minute', m * 6);
    turn('hand-second', s * 6);
  }
  // стрелки и цифры обновляются в одном кадре
  function loop() {
    if (shownView !== 'tv') { tick(); renderHands(); }
    requestAnimationFrame(loop);
  }

  /* ---------- полночь ---------- */
  var show = { active: false, dismissed: false, rehearsal: false, lastK: 0, finale: false, audioSet: false, timers: [] };

  function later(fn, ms) { show.timers.push(setTimeout(fn, ms)); }

  function openShow() {
    go('clock');
    tv.pause();
    show.active = true; show.lastK = 0; show.finale = false; show.audioSet = false;
    setMode('show');
    requestWake();
  }

  function closeShow() {
    show.timers.forEach(clearTimeout);
    show.timers = [];
    audio.cancelShow();
    sky.clear();
    show.active = false;
    show.finale = false;
    $('greet').hidden = true;
    $('dial').classList.remove('is-striking');
    setMode('normal');
    show.dismissed = !show.rehearsal;
    show.rehearsal = false;
    offset = 0;
    lastHour = new Date(now()).getHours();
    target = computeTarget(now());
    if (target.kind !== 'new') show.dismissed = false;
    lastSecond = -1;
    renderStatic();
    tick();
  }

  function updateShow(t) {
    if (audio.enabled && !show.audioSet) { show.audioSet = true; audio.scheduleShow(-t); }
    if (t < 0) { $('final').textContent = Math.ceil(-t); return; }
    if (t < STRIKES_END) {
      // двенадцать ударов: каждый зажигает свою часовую метку
      var k = Math.min(12, Math.floor(t / STRIKE) + 1);
      if (k !== show.lastK) {
        show.lastK = k;
        $('dial').classList.add('is-striking');
        dial.light(k);
      }
      return;
    }
    if (!show.finale) finale();
  }

  function line(cls, text) {
    var p = document.createElement('p');
    p.className = cls;
    p.textContent = text;
    return p;
  }
  // заменить надпись целиком: новый узел каждый раз проявляется заново
  function say(cls, lines) {
    var box = document.createElement('div');
    box.className = 'say ' + cls;
    lines.forEach(function (n) { box.appendChild(n); });
    $('greet').textContent = '';
    $('greet').appendChild(box);
    return box;
  }

  var HELLO = 6, ALL = 14; // секунд: общее поздравление и общий список имён

  // общее поздравление, потом каждый по имени, потом все вместе. Возвращает длительность в секундах.
  function congratulate() {
    var people = (NY.names || []).map(function (n) { return Array.isArray(n) ? n : [n]; });
    say('say--hello', [line('', 'С Новым годом'), line('say__accent', target.year)]);
    if (!people.length) return HELLO;

    var each = Math.max(2.6, Math.min(5, 100 / people.length));
    people.forEach(function (p, i) {
      later(function () {
        var name = line('say__name', p[0]);
        name.style.setProperty('--len', Math.max(5, p[0].length));
        say('say--one', [line('say__small', 'С Новым годом'), name].concat(p[1] ? line('say__wish', p[1]) : []));
        audio.name();
        sky.launch();
      }, (HELLO + i * each) * 1000);
    });
    later(function () {
      var list = line('say__all', '');
      people.forEach(function (p) {
        var s = document.createElement('span');
        s.textContent = p[0];
        list.appendChild(s);
        list.appendChild(document.createTextNode(' '));
      });
      list.style.setProperty('--size', Math.max(3.2, Math.min(9, 26 / Math.sqrt(people.length))));
      say('say--all', [line('say__small', 'С Новым ' + target.year + ' годом'), list]);
      for (var i = 0; i < 4; i++) later(sky.launch, i * 250);
    }, (HELLO + people.length * each) * 1000);
    return HELLO + people.length * each + ALL;
  }

  function finale() {
    show.finale = true;
    setMode('finale');
    $('dial').classList.remove('is-striking');
    $('greet').hidden = false;
    var i, wait = Math.max(congratulate(), show.rehearsal ? 15 : NY.afterChimesDelay || 75);
    for (i = 0; i < wait / 0.7; i++) later(sky.launch, i * 700 + Math.random() * 400);
    // сразу после поздравлений начинается передача
    if (NY.afterChimes) later(function () { closeShow(); go('tv'); tv.tuneId(NY.afterChimes); }, wait * 1000);
    else later(closeShow, wait * 1000);
  }

  // прогнать полночь заранее: «Бой курантов» в программе передач
  function playChimes() {
    if (show.active) return;
    var next = new Date(new Date().getFullYear() + 1, 0, 1).getTime();
    go('clock');
    offset = next - 12000 - Date.now();
    target = { kind: 'new', year: new Date(next).getFullYear(), time: next };
    show.rehearsal = true;
    show.dismissed = false;
    enableSound().then(tick);
  }

  // Esc или нажатие на поздравление возвращает к часам
  $('greet').addEventListener('click', closeShow);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && show.active) closeShow(); });

  /* ---------- главный такт ---------- */
  function tick() {
    var ms = now(), left = target.time - ms, t = -left / 1000;

    if (target.kind === 'new' && !show.active && !show.dismissed && t >= SHOW_FROM && t < STRIKES_END + 20) openShow();
    if (show.active) {
      updateShow(t);
    } else if (t >= 0) {
      target = computeTarget(ms);
      show.dismissed = false;
      lastSecond = -1;
      renderStatic();
      left = target.time - ms;
    }

    var second = Math.floor(ms / 1000);
    if (second === lastSecond) return;
    lastSecond = second;
    renderCountdown(left);
    audio.keepAwake();

    // бой часов каждый час (полночь Нового года отбивает show; телевизор не перебиваем)
    var d = new Date(ms);
    if (d.getHours() !== lastHour) {
      lastHour = d.getHours();
      if (!show.active && d.getMinutes() === 0 && currentView() === 'clock') audio.hourly(lastHour % 12 || 12);
    }
  }

  /* ---------- звук, полный экран, экран не гаснет ---------- */
  var wake = null, muted = false;
  function requestWake() {
    if (!('wakeLock' in navigator) || wake) return;
    navigator.wakeLock.request('screen').then(function (lock) {
      wake = lock;
      lock.addEventListener('release', function () { wake = null; });
    }).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && audio.enabled) requestWake();
  });

  function renderSoundButton() {
    var b = $('btn-sound'), label = audio.enabled ? 'Выключить звук' : 'Включить звук';
    b.setAttribute('aria-pressed', audio.enabled ? 'true' : 'false');
    b.setAttribute('aria-label', label);
    b.title = label;
  }
  function enableSound() {
    return audio.enable().then(function (ok) {
      renderSoundButton();
      if (ok) requestWake();
      return ok;
    });
  }
  if (!audio.supported) $('btn-sound').hidden = true;
  $('btn-sound').addEventListener('click', function () {
    muted = audio.enabled;
    if (audio.enabled) { audio.disable(); renderSoundButton(); }
    else enableSound().then(function () { audio.test(); });
  });
  // браузер разрешает звук только после нажатия, поэтому годится любое первое нажатие на странице
  document.addEventListener('click', function (e) {
    if (!audio.enabled && !muted && audio.supported && !e.target.closest('#btn-sound')) enableSound();
  });

  if (!document.documentElement.requestFullscreen) $('btn-full').hidden = true;
  $('btn-full').addEventListener('click', function () {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(function () {});
  });

  // значки гаснут, когда мышь не трогают
  var idleTimer = 0;
  function active() {
    document.body.classList.remove('is-idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { document.body.classList.add('is-idle'); }, 3000);
  }
  ['pointermove', 'pointerdown', 'keydown'].forEach(function (n) { document.addEventListener(n, active); });

  /* ---------- телевизор ---------- */
  var tv = (function () {
    var flat = [], cur = -1, player = null, apiPromise = null, fails = 0, wanted = null, wantedStart = 0;
    var frame = $('tv-frame'), guide = $('guide'), closeBtn = $('guide-close'), nowText = $('tv-now');

    function node(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text) n.textContent = text;
      return n;
    }
    NY.programme.forEach(function (part) {
      var box = node('div', 'part'), ul = node('ul');
      box.appendChild(node('h3', '', part.part));
      part.items.forEach(function (item) {
        var li = node('li'), row = node('button', 'prog'), body = node('span');
        row.type = 'button';
        body.appendChild(node('span', 'prog__title', item.title));
        if (item.note) body.appendChild(node('span', 'prog__note', ' ' + item.note));
        row.appendChild(body);
        row.appendChild(node('time', '', item.time));
        if (item.chimes) {
          row.addEventListener('click', playChimes);
        } else {
          var i = flat.push(item) - 1;
          item.node = row;
          row.addEventListener('click', function () { fails = 0; tune(i); });
        }
        li.appendChild(row);
        ul.appendChild(li);
      });
      box.appendChild(ul);
      $('programme').appendChild(box);
    });

    function openGuide(open) {
      guide.hidden = !open;
      closeBtn.hidden = cur < 0; // закрывать программу есть смысл, только если что-то идёт
    }
    $('tv-guide').addEventListener('click', function () { openGuide(true); });
    closeBtn.addEventListener('click', function () { openGuide(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && currentView() === 'tv' && cur >= 0) openGuide(false);
    });

    function loadApi() {
      if (apiPromise) return apiPromise;
      apiPromise = new Promise(function (resolve, reject) {
        window.onYouTubeIframeAPIReady = function () { resolve(window.YT); };
        var s = document.createElement('script');
        s.src = 'https://www.youtube.com/iframe_api';
        s.onerror = reject;
        document.head.appendChild(s);
        setTimeout(function () { reject(new Error('timeout')); }, 7000);
      });
      return apiPromise;
    }

    function play(id, start) {
      wanted = id;
      wantedStart = start || 0;
      if (player && player.loadVideoById) { player.loadVideoById({ videoId: id, startSeconds: wantedStart }); return; }
      if (player) return; // плеер ещё создаётся и сам возьмёт wanted
      loadApi().then(function (YT) {
        if (player || wanted === null) return;
        frame.innerHTML = '<div id="yt-player"></div>';
        player = new YT.Player('yt-player', {
          width: '100%', height: '100%', videoId: wanted,
          playerVars: { autoplay: 1, rel: 0, playsinline: 1, start: wantedStart },
          events: {
            onReady: function (e) {
              var showing = e.target.getVideoData && e.target.getVideoData().video_id;
              if (wanted && showing !== wanted) e.target.loadVideoById({ videoId: wanted, startSeconds: wantedStart });
              else if (e.target.playVideo) e.target.playVideo();
            },
            onStateChange: function (e) {
              if (e.data === 1) fails = 0;
              if (e.data === 0) next();
            },
            onError: failed
          }
        });
      }).catch(function () {
        // API не загрузился: показываем обычным встроенным плеером, без автопереключения
        if (wanted === null) return;
        frame.innerHTML = '';
        var f = document.createElement('iframe');
        f.src = 'https://www.youtube.com/embed/' + encodeURIComponent(wanted) + '?autoplay=1&rel=0&playsinline=1&start=' + wantedStart;
        f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        f.referrerPolicy = 'strict-origin-when-cross-origin';
        f.title = 'Телевизор';
        frame.appendChild(f);
      });
    }

    function failed() {
      if (cur < 0) return;
      flat[cur].node.classList.add('is-dead');
      fails++;
      if (fails >= flat.length) {
        nowText.textContent = 'Видео не загружаются. Проверьте интернет.';
        $('tv-link').hidden = false;
        return;
      }
      nowText.textContent = 'Не показывается: ' + flat[cur].title + '. Включаю следующую.';
      setTimeout(next, 1800);
    }

    function mark(i) {
      flat.forEach(function (it, k) {
        it.node.classList.toggle('is-on', k === i);
        if (k === i) it.node.setAttribute('aria-current', 'true'); else it.node.removeAttribute('aria-current');
      });
    }

    function tune(i) {
      cur = i;
      mark(i);
      nowText.textContent = flat[i].title;
      $('tv-knob').style.transform = 'rotate(' + i * 30 + 'deg)';
      $('tv-link').href = 'https://www.youtube.com/watch?v=' + encodeURIComponent(flat[i].id);
      $('tv-link').hidden = true;
      openGuide(false);
      play(flat[i].id, flat[i].start);
    }

    function next() { if (cur >= 0) tune((cur + 1) % flat.length); }

    $('tv-next').addEventListener('click', function () { fails = 0; next(); });
    $('tv-off').addEventListener('click', function () {
      wanted = null;
      cur = -1;
      if (player && player.destroy) player.destroy();
      player = null;
      frame.innerHTML = '';
      mark(-1);
      nowText.textContent = '';
      $('tv-link').hidden = true;
      openGuide(true);
    });

    return {
      pause: function () { if (player && player.pauseVideo) player.pauseVideo(); },
      tuneId: function (id) {
        for (var i = 0; i < flat.length; i++) if (flat[i].id === id) { fails = 0; tune(i); return; }
      }
    };
  })();

  /* ---------- поехали ---------- */
  renderSoundButton();
  renderStatic();
  applyView();
  active();
  loop();
  setInterval(tick, 200); // и когда открыт телевизор или вкладка в фоне
})();
