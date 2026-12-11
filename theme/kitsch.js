// Thème Kitsch : les effets animés (traînée d'étoiles, confettis, pluie de paillettes, mascottes, boule à facettes, mise en
// perspective, titres qui ondulent, compteur de visites, code Konami). Le plugin charge tous les scripts de theme/ en
// permanence : celui-ci reste INERTE tant que <html data-theme> n'est pas « kitsch » (seul un MutationObserver sur cet
// attribut veille), s'active et se désactive à chaud, sans recharger la page, et NETTOIE TOUT en partant : nœuds ajoutés,
// écouteurs, requestAnimationFrame, variables et attributs posés sur <html>, styles en ligne des cartes et titres.
// Mouvement réduit (prefers-reduced-motion: reduce, suivi en direct) : rien ne démarre, aucun nœud, aucun écouteur de souris.
// Le décor (couleurs, cadres, animations CSS) est dans kitsch.css. Aucun champ n'est lu : le seul écouteur de clavier ne
// regarde que les touches tapées hors champ de saisie (code Konami). Ni réseau, ni eval, ni stockage durable (sessionStorage
// pour le numéro de visiteur seulement).
(function () {
  'use strict';

  var NAME = 'kitsch';
  var MAX = 60;                // plafond de particules, toutes sortes confondues
  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var COLORS = ['#ff4fa8', '#ffd23f', '#3fd0ff', '#5be37d', '#b36bff', '#ff9a3d', '#ffffff'];
  var KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
  var KIND = { star: 1, heart: 2, rect: 3, dot: 4 };

  var fx = null;               // état des effets, tant qu'ils tournent
  var watching = false;        // écouteur du mouvement réduit posé (seulement sous ce thème)
  var waiting = false;         // en attente du <body> (le script tourne dans le <head>)

  // formes unitaires (rayon 1), dessinées une fois
  var shapes = null;
  function makeShapes() {
    var star = new Path2D(), heart = new Path2D(), dot = new Path2D();
    star.moveTo(0, -1.3); star.lineTo(.3, -.3); star.lineTo(1.3, 0); star.lineTo(.3, .3);
    star.lineTo(0, 1.3); star.lineTo(-.3, .3); star.lineTo(-1.3, 0); star.lineTo(-.3, -.3); star.closePath();
    heart.moveTo(0, 1); heart.bezierCurveTo(-1.5, .1, -1.1, -1, -.5, -1);
    heart.bezierCurveTo(-.2, -1, 0, -.8, 0, -.55); heart.bezierCurveTo(0, -.8, .2, -1, .5, -1);
    heart.bezierCurveTo(1.1, -1, 1.5, .1, 0, 1); heart.closePath();
    dot.arc(0, 0, 1, 0, 6.2832);
    return { 1: star, 2: heart, 4: dot };
  }

  function rnd(a, b) { return a + Math.random() * (b - a); }

  // ---------- activation : suit data-theme et le mouvement réduit ----------
  function sync() {
    var want = root.getAttribute('data-theme') === NAME;
    if (!want) {
      stop();
      if (watching) { unwatch(); }
      return;
    }
    if (!watching && mq) { watching = true; if (mq.addEventListener) mq.addEventListener('change', sync); else if (mq.addListener) mq.addListener(sync); }
    if (mq && mq.matches) { stop(); return; }
    if (fx) return;
    if (!document.body) {   // le script est chargé dans le <head> : on attend la page, puis on revérifie le thème
      if (!waiting) { waiting = true; document.addEventListener('DOMContentLoaded', function () { waiting = false; sync(); }, { once: true }); }
      return;
    }
    start();
  }
  function unwatch() {
    watching = false;
    if (!mq) return;
    if (mq.removeEventListener) mq.removeEventListener('change', sync); else if (mq.removeListener) mq.removeListener(sync);
  }

  // ---------- démarrage ----------
  function start() {
    var S = fx = {
      listeners: [], box: null, canvas: null, ctx: null, w: 0, h: 0, dpr: 1, raf: 0, last: 0, hidden: false, resizing: false,
      n: MAX, kind: new Uint8Array(MAX), tr: new Uint8Array(MAX), col: new Uint8Array(MAX),
      x: new Float32Array(MAX), y: new Float32Array(MAX), vx: new Float32Array(MAX), vy: new Float32Array(MAX),
      g: new Float32Array(MAX), rot: new Float32Array(MAX), vr: new Float32Array(MAX), age: new Float32Array(MAX),
      life: new Float32Array(MAX), size: new Float32Array(MAX), ph: new Float32Array(MAX),
      px: 0, py: 0, moved: false, lx: -999, ly: -999, lastBurst: 0, ambientTarget: 0,
      keys: 0, queue: [],
      tilt: null, tiltRect: null, tiltX: 0, tiltY: 0, tiltDirty: false, tiltSel: '',
      mascots: [], titles: [], t: 0
    };
    shapes = shapes || makeShapes();
    var body = document.body;
    var login = !!document.querySelector('input[name="auth[password]"]');
    var coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    S.ambientTarget = coarse ? 8 : 14;
    S.tiltSel = login ? '#content' : 'fieldset, #menu p.links a';

    // conteneur unique : aria-hidden, pointer-events: none (kitsch.css), sans effet sur la mise en page ni sur le focus
    var box = S.box = document.createElement('div');
    box.id = 'kitsch-fx';
    box.setAttribute('aria-hidden', 'true');
    var canvas = S.canvas = document.createElement('canvas');
    box.appendChild(canvas);
    S.ctx = canvas.getContext('2d');
    var ball = document.createElement('div');
    ball.className = 'kitsch-ball';
    box.appendChild(ball);
    var nm = coarse ? 3 : 5;
    for (var i = 0; i < nm; i++) {
      var m = document.createElement('i');
      m.className = 'kitsch-m';
      m.setAttribute('data-m', String(i));
      box.appendChild(m);
      S.mascots.push({ el: m, fx: rnd(.05, .11), fy: rnd(.06, .12), px: rnd(0, 6.28), py: rnd(0, 6.28), s: rnd(.8, 1.15) });
    }
    body.appendChild(box);
    resize();
    for (var k = 0; k < S.ambientTarget; k++) {   // la pluie est déjà en route à l'ouverture de la page
      var p = spawn(k % 2 ? KIND.heart : KIND.star, rnd(0, S.w), 0, 0, rnd(26, 52), 0, rnd(14, 30), rnd(4, 7), false);
      if (p >= 0) { S.y[p] = rnd(0, S.h); S.age[p] = rnd(0, 6); }
    }

    visitor();
    splitTitles(S);

    // écouteurs : tous passifs, tous enregistrés pour être retirés d'un bloc
    on(window, 'resize', onResize);
    on(window, 'scroll', onScroll);
    on(document, 'pointermove', onMove);
    on(document, 'pointerdown', onDown);
    on(document, 'pointerover', onOver);
    on(document, 'keydown', onKey);
    on(document, 'visibilitychange', onVisibility);
    root.setAttribute('data-kitsch', 'fx');   // les lettres des titres sont en place : kitsch.css leur donne la main

    if (!document.hidden) { S.last = 0; S.raf = requestAnimationFrame(tick); }
  }

  function on(target, type, fn) {
    fx.listeners.push([target, type, fn]);
    target.addEventListener(type, fn, { passive: true });
  }

  // ---------- arrêt : tout ce que start() a posé disparaît ----------
  function stop() {
    var S = fx;
    if (!S) return;
    fx = null;
    if (S.raf) cancelAnimationFrame(S.raf);
    S.listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2]); });
    S.listeners.length = 0;
    releaseTilt(S);
    S.titles.forEach(function (r) { if (r.wrap.parentNode) r.wrap.parentNode.replaceChild(r.text, r.wrap); });
    S.titles.length = 0;
    if (S.box.parentNode) S.box.parentNode.removeChild(S.box);
    root.removeAttribute('data-kitsch');
    root.style.removeProperty('--kitsch-n');
    S.canvas = S.ctx = S.box = null;
  }

  // ---------- compteur de visites : stable pour la session, +1 à chaque page ----------
  function visitor() {
    var n = 0;
    try { n = parseInt(sessionStorage.getItem('kitsch-n'), 10) || 0; } catch (e) { n = 0; }
    n = n ? n + 1 : Math.floor(rnd(1200, 9000));
    try { sessionStorage.setItem('kitsch-n', String(n)); } catch (e) {}
    var s = String(n);
    while (s.length < 6) s = '0' + s;
    root.style.setProperty('--kitsch-n', '"' + s + '"');
  }

  // ---------- titres : les lettres ondulent une à une ----------
  // Le texte d'origine reste dans la page, caché à l'œil (lecteurs d'écran, copier-coller) ; les lettres, aria-hidden, le
  // doublent. Chaque mot reste insécable. Remis tel quel à l'arrêt.
  function splitTitles(S) {
    Array.prototype.forEach.call(document.querySelectorAll('#content h2'), function (h) {
      var i = 0;
      Array.prototype.slice.call(h.childNodes).forEach(function (node) {
        if (node.nodeType !== 3 || !/\S/.test(node.nodeValue) || node.nodeValue.length > 80) return;
        var wrap = document.createElement('span'), sr = document.createElement('span'), vis = document.createElement('span');
        wrap.className = 'kitsch-t';
        sr.className = 'kitsch-sr';
        sr.textContent = node.nodeValue;
        vis.className = 'kitsch-v';
        vis.setAttribute('aria-hidden', 'true');
        node.nodeValue.split(/(\s+)/).forEach(function (tok) {
          if (!tok) return;
          if (/^\s+$/.test(tok)) { vis.appendChild(document.createTextNode(tok)); return; }
          var w = document.createElement('span');
          w.className = 'kitsch-w';
          Array.prototype.forEach.call(tok, function (ch) {
            var c = document.createElement('span');
            c.className = 'kitsch-c';
            c.style.setProperty('--i', String(i++));
            c.textContent = ch;
            w.appendChild(c);
          });
          vis.appendChild(w);
        });
        wrap.appendChild(sr);
        wrap.appendChild(vis);
        h.replaceChild(wrap, node);
        S.titles.push({ wrap: wrap, text: node });
      });
    });
  }

  // ---------- particules ----------
  function free() {
    var S = fx, i, worst = -1, wr = -1;
    for (i = 0; i < S.n; i++) if (!S.kind[i]) return i;
    for (i = 0; i < S.n; i++) {   // plus de place : on prend la particule passagère la plus avancée dans sa vie
      if (S.tr[i]) { var r = S.age[i] / S.life[i]; if (r > wr) { wr = r; worst = i; } }
    }
    return worst;
  }
  function spawn(kind, x, y, vx, vy, g, life, size, transient) {
    var S = fx, i = free();
    if (i < 0) return -1;
    S.kind[i] = kind; S.tr[i] = transient ? 1 : 0; S.col[i] = (Math.random() * COLORS.length) | 0;
    S.x[i] = x; S.y[i] = y; S.vx[i] = vx; S.vy[i] = vy; S.g[i] = g; S.rot[i] = rnd(0, 6.28); S.vr[i] = rnd(-3, 3);
    S.age[i] = 0; S.life[i] = life; S.size[i] = size; S.ph[i] = rnd(0, 6.28);
    return i;
  }
  function burst(x, y, count, speed, gravity) {
    var kinds = [KIND.star, KIND.heart, KIND.rect, KIND.rect, KIND.dot];
    for (var k = 0; k < count; k++) {
      var a = rnd(0, 6.2832), v = rnd(speed * .35, speed);
      spawn(kinds[(Math.random() * kinds.length) | 0], x, y, Math.cos(a) * v, Math.sin(a) * v - speed * .25, gravity, rnd(.9, 1.6), rnd(3.5, 7), true);
    }
  }

  // ---------- événements ----------
  function onResize() {
    var S = fx;
    if (!S || S.resizing) return;
    S.resizing = true;
    requestAnimationFrame(function () { if (fx === S) { S.resizing = false; resize(); } else S.resizing = false; });
    S.tiltRect = null;
  }
  function onScroll() { if (fx) fx.tiltRect = null; }
  function resize() {
    var S = fx;
    S.dpr = Math.min(window.devicePixelRatio || 1, 2);
    S.w = window.innerWidth; S.h = window.innerHeight;
    S.canvas.width = Math.round(S.w * S.dpr);
    S.canvas.height = Math.round(S.h * S.dpr);
  }
  function onMove(e) {
    var S = fx;
    S.px = e.clientX; S.py = e.clientY; S.moved = true;
    if (S.tilt && e.pointerType === 'mouse') {
      if (!S.tiltRect) S.tiltRect = S.tilt.getBoundingClientRect();   // une lecture à l'entrée, jamais dans la boucle
      var r = S.tiltRect;
      if (r.width && r.height) {
        S.tiltX = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) - .5;
        S.tiltY = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) - .5;
        S.tiltDirty = true;
      }
    }
  }
  function onDown(e) {
    var S = fx, now = e.timeStamp;
    if (now - S.lastBurst < 90) return;
    S.lastBurst = now;
    burst(e.clientX, e.clientY, 14, 230, 320);
  }
  function onOver(e) {
    var S = fx;
    if (e.pointerType !== 'mouse') return;
    var t = e.target, el = t && t.closest ? t.closest(S.tiltSel) : null;
    if (el && el.closest('.footer')) el = null;   // jamais la barre d'actions collante
    if (el === S.tilt) return;
    releaseTilt(S);
    if (el) { S.tilt = el; S.tiltRect = null; el.setAttribute('data-kitsch-tilt', ''); }
  }
  function releaseTilt(S) {
    var el = S.tilt;
    S.tilt = null; S.tiltRect = null; S.tiltDirty = false;
    if (!el) return;
    el.removeAttribute('data-kitsch-tilt');
    el.style.removeProperty('--kitsch-rx');
    el.style.removeProperty('--kitsch-ry');
    if (!el.getAttribute('style')) el.removeAttribute('style');
  }
  // code Konami : seules les touches tapées hors champ de saisie sont regardées (on sort avant de lire e.key)
  function onKey(e) {
    var S = fx, t = e.target;
    if (e.isComposing || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) { S.keys = 0; return; }
    var k = String(e.key).toLowerCase();
    if (k === KONAMI[S.keys]) S.keys++; else S.keys = k === KONAMI[0] ? 1 : 0;
    if (S.keys === KONAMI.length) {
      S.keys = 0;
      var now = performance.now();
      for (var j = 0; j < 9; j++) S.queue.push({ at: now + j * 330, x: rnd(.15, .85) * S.w, y: rnd(.12, .55) * S.h });
    }
  }
  function onVisibility() {
    var S = fx;
    if (!S) return;
    if (document.hidden) {
      if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
    } else if (!S.raf) {
      S.last = 0;
      S.raf = requestAnimationFrame(tick);
    }
  }

  // ---------- boucle : une seule, partagée ----------
  function tick(now) {
    var S = fx;
    if (!S) return;
    S.raf = requestAnimationFrame(tick);
    var dt = S.last ? Math.min(.05, (now - S.last) / 1000) : .016;
    S.last = now;
    S.t += dt;
    var i, ctx = S.ctx, dpr = S.dpr, w = S.w, h = S.h, ambient = 0;

    // traînée d'étoiles derrière le pointeur : une au plus par image, tous les 26 px
    if (S.moved) {
      var dx = S.px - S.lx, dy = S.py - S.ly;
      if (dx * dx + dy * dy > 676) {
        spawn(Math.random() < .6 ? KIND.star : KIND.dot, S.px + rnd(-4, 4), S.py + rnd(-4, 4), rnd(-18, 18), rnd(10, 45), 60, rnd(.6, .95), rnd(3, 6), true);
        S.lx = S.px; S.ly = S.py;
      }
      S.moved = false;
    }
    // feux d'artifice du code Konami
    while (S.queue.length && S.queue[0].at <= now) { var q = S.queue.shift(); burst(q.x, q.y, 22, 210, 130); }

    // mise en perspective de la carte survolée
    if (S.tiltDirty && S.tilt) {
      S.tilt.style.setProperty('--kitsch-rx', (S.tiltX * 8).toFixed(2) + 'deg');
      S.tilt.style.setProperty('--kitsch-ry', (-S.tiltY * 8).toFixed(2) + 'deg');
      S.tiltDirty = false;
    }

    // mascottes : dérive lente (période de plusieurs dizaines de secondes), transform seulement
    for (i = 0; i < S.mascots.length; i++) {
      var m = S.mascots[i];
      var mx = (.5 + .46 * Math.sin(S.t * m.fx + m.px)) * (w - 34), my = (.5 + .44 * Math.sin(S.t * m.fy + m.py)) * (h - 34);
      m.el.style.transform = 'translate3d(' + mx.toFixed(1) + 'px,' + my.toFixed(1) + 'px,0) rotate(' + (Math.sin(S.t * .7 + m.px) * 12).toFixed(1) + 'deg) scale(' + m.s + ')';
    }

    // pluie de paillettes et de cœurs, en nombre constant
    for (i = 0; i < S.n; i++) if (S.kind[i] && !S.tr[i]) ambient++;
    if (ambient < S.ambientTarget) {
      spawn(Math.random() < .5 ? KIND.heart : KIND.star, rnd(0, w), -12, 0, rnd(26, 52), 0, rnd(14, 30), rnd(4, 7), false);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, S.canvas.width, S.canvas.height);
    for (i = 0; i < S.n; i++) {
      var kind = S.kind[i];
      if (!kind) continue;
      var age = S.age[i] += dt, life = S.life[i];
      if (age >= life || S.y[i] > h + 20) { S.kind[i] = 0; continue; }
      S.vy[i] += S.g[i] * dt;
      S.x[i] += (S.tr[i] ? S.vx[i] : Math.sin(age * 1.3 + S.ph[i]) * 16) * dt;
      S.y[i] += S.vy[i] * dt;
      S.rot[i] += S.vr[i] * dt;
      var a = S.tr[i] ? Math.min(1, (life - age) / (life * .45)) : Math.min(.6, age * 2, (life - age) * 2);
      if (a <= 0) continue;
      var sz = S.size[i] * (S.tr[i] ? 1 : .85 + .15 * Math.sin(age * 5 + S.ph[i])), c = Math.cos(S.rot[i]) * sz * dpr, s = Math.sin(S.rot[i]) * sz * dpr;
      ctx.setTransform(c, s, -s, c, S.x[i] * dpr, S.y[i] * dpr);
      ctx.globalAlpha = a;
      ctx.fillStyle = COLORS[S.col[i]];
      if (kind === KIND.rect) ctx.fillRect(-1, -.55, 2, 1.1); else ctx.fill(shapes[kind]);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- veille ----------
  if (!window.Path2D || !window.MutationObserver) return;
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  sync();
})();
