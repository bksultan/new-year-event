/* Циферблат и салют. */
(function () {
  'use strict';
  var NY = (window.NY = window.NY || {});
  var SVG = 'http://www.w3.org/2000/svg';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(name, attrs) {
    var n = document.createElementNS(SVG, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  /* ---------- метки: гранёные часовые и тонкие минутные ---------- */
  function dial(ticks, marks) {
    var hours = [], i;
    for (i = 0; i < 60; i++) {
      ticks.appendChild(el('line', {
        x1: 500, y1: 18, x2: 500, y2: i % 5 ? 32 : 38, 'stroke-width': i % 5 ? 1.4 : 2.6,
        transform: 'rotate(' + i * 6 + ' 500 500)'
      }));
    }
    function baton(g, x) {
      g.appendChild(el('path', { d: 'M' + (x - 6) + ' 58 H' + x + ' V142 H' + (x - 6) + ' Z', fill: '#F6EBD0' }));
      g.appendChild(el('path', { d: 'M' + x + ' 58 H' + (x + 6) + ' V142 H' + x + ' Z', fill: '#BFA46C' }));
    }
    for (i = 1; i <= 12; i++) {
      var g = el('g', { 'class': 'mark', transform: 'rotate(' + i * 30 + ' 500 500)' });
      if (i === 12) { baton(g, 489); baton(g, 511); } else baton(g, 500);
      marks.appendChild(g);
      hours.push(g);
    }
    return {
      // горят первые k меток: по одной на каждый удар
      light: function (k) { hours.forEach(function (m, n) { m.classList.toggle('is-on', n < k); }); }
    };
  }

  /* ---------- салют в цвет циферблата ---------- */
  function fireworks(canvas) {
    var c = canvas.getContext('2d'), w = 0, h = 0, rockets = [], parts = [], raf = 0, last = 0;
    var COLORS = ['#F6EBD0', '#E6D3A8', '#CFA95F', '#FFFFFF'];

    function fit() {
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener('resize', fit);
    fit();

    function explode(r) {
      var n = 110 + Math.floor(Math.random() * 60), sp = h * (0.2 + Math.random() * 0.2);
      for (var i = 0; i < n; i++) {
        var a = Math.random() * 6.2832, v = sp * Math.sqrt(Math.random());
        parts.push({
          x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1,
          decay: 0.28 + Math.random() * 0.25, color: r.color, r: 0.6 + Math.random() * 0.9
        });
      }
    }

    function frame(ts) {
      var dt = Math.min(0.05, (ts - last) / 1000 || 0.016), i;
      last = ts;
      c.clearRect(0, 0, w, h);
      c.lineCap = 'round';
      for (i = rockets.length - 1; i >= 0; i--) {
        var r = rockets[i];
        r.y += r.vy * dt;
        c.globalAlpha = 0.6;
        c.fillStyle = '#E6D3A8';
        c.fillRect(r.x - 0.5, r.y, 1, h * 0.05);
        if (r.y <= r.ty) { explode(r); rockets.splice(i, 1); }
      }
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i], drag = Math.pow(0.35, dt);
        p.vx *= drag; p.vy = p.vy * drag + 46 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.life -= p.decay * dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        // искра с тонким хвостом
        var a = Math.min(1, p.life * 1.3), tx = p.vx * 0.2, ty = p.vy * 0.2;
        c.strokeStyle = p.color;
        c.lineWidth = p.r;
        c.globalAlpha = a * 0.3;
        c.beginPath(); c.moveTo(p.x - tx, p.y - ty); c.lineTo(p.x, p.y); c.stroke();
        c.lineWidth = p.r * 1.7;
        c.globalAlpha = a;
        c.beginPath(); c.moveTo(p.x - tx * 0.18, p.y - ty * 0.18); c.lineTo(p.x, p.y); c.stroke();
      }
      c.globalAlpha = 1;
      if (rockets.length || parts.length) raf = requestAnimationFrame(frame);
      else { c.clearRect(0, 0, w, h); raf = 0; }
    }

    return {
      launch: function () {
        if (reduced || document.hidden) return;
        if (!w) fit();
        rockets.push({
          x: w * (0.08 + Math.random() * 0.84), y: h,
          ty: h * (0.12 + Math.random() * 0.38), vy: -h * (0.7 + Math.random() * 0.25), color: pick(COLORS)
        });
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
      },
      clear: function () { rockets = []; parts = []; c.clearRect(0, 0, w, h); }
    };
  }

  NY.scene = { dial: dial, fireworks: fireworks, reduced: reduced };
})();
