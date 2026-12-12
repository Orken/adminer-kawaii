// Thème SupaKitsch : le deuxième thème kitsch, encore plus chargé que Kitsch (theme/kitsch.js, dont il ne partage rien : tout est
// préfixé « supakitsch »). Le plugin charge tous les scripts de theme/ en permanence : celui-ci reste INERTE tant que
// <html data-theme> n'est pas « supakitsch » (seul un MutationObserver sur cet attribut veille), s'active et se désactive à
// chaud, sans recharger la page, et NETTOIE TOUT en partant : nœuds, écouteurs, requestAnimationFrame, variables et attributs
// posés sur <html>, libellé du bouton de connexion.
// Deux couches, pour que le mouvement réduit ne prive personne des contrôles :
//   - la couche « interface » (toujours, sous ce thème) : lecteur MIDI factice dans le menu (◀ ⏸ ▶ : des <button> natifs, AUCUN
//     son, rien n'est joué ni chargé), bouton et fenêtre <dialog> du livre d'or (factice : rien n'est envoyé ni enregistré),
//     compteur de visites, message défilant, libellé « ENTRER » de la connexion ;
//   - la couche « effets » (seulement sans prefers-reduced-motion, suivi en direct) : conteneur #supakitsch-fx (fixe, aria-hidden,
//     pointer-events: none) avec baguette magique et traînée de paillettes, éclat au clic, pluie d'étoiles et de cœurs (canvas,
//     80 particules au plus), mascottes SVG, boule à facettes, mise en perspective à la souris, lettres des titres qui ondulent,
//     feu d'artifice du code Konami. Un seul requestAnimationFrame, en pause quand l'onglet est masqué.
// Le décor (couleurs, cadres, animations CSS) est dans supakitsch.css. Aucun champ n'est lu : le seul écouteur de clavier ne
// regarde que les touches tapées hors champ de saisie (code Konami). Ni réseau, ni eval, ni son, ni stockage durable
// (sessionStorage pour le numéro de visiteur seulement).
(function () {
  'use strict';

  var NAME = 'supakitsch';
  var MAX = 80;                // plafond de particules, toutes sortes confondues
  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var COLORS = ['#ff2bb0', '#ffd400', '#00e5ff', '#7dff3a', '#8a5cff', '#ff7a00', '#ffffff'];
  var KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
  var KIND = { star: 1, heart: 2, rect: 3, dot: 4 };
  var TRACKS = ['macarena_remix.mid', 'sandstorm_8bit.mid', 'dragostea_din_tei.mid', 'lambada_deluxe.mid', 'scatman_jon.mid',
    'barbie_girl_midi.mid', 'cotton_eye_joe.mid', 'pokemon_theme.mid', 'ocarina_of_time.mid', 'oui_oui_gummibar.mid'];
  var GUESTS = [
    ['Super site !!!', 'xX_DarkMiaou_Xx', '12/03/1999'],
    ['Passe voir le mien ! (il est en construction aussi)', 'Kévin, webmaster de CoolSite.fr', '14/03/1999'],
    ['Trop beau le fond qui bouge, ça rame un peu sur mon 56k mais bravo', 'Sandrine76', '02/04/1999'],
    ['Echange de liens ? Je te mets sur mon webring !', 'LeRoiDuMIDI', '19/05/1999'],
    ['Je repasserai, gros bisous', 'Mamie_Internet', '23/05/1999'],
    ['Ta base de données est vraiment très bien rangée MDR', 'Dr_Index', '01/01/2000']
  ];
  var MESSAGES = [
    'BIENVENUE SUR MA BASE DE DONNÉES', 'SIGNEZ MON LIVRE D\'OR', 'MEILLEUR AVEC NETSCAPE 4.0 EN 800×600',
    'NE PAS OUBLIER DE FAIRE UNE SAUVEGARDE', 'MERCI DE VOTRE VISITE', 'ESSAYEZ LE CODE KONAMI', 'SITE OPTIMISÉ POUR VOTRE BONHEUR'
  ];

  var ui = null;               // couche interface, tant qu'elle est en place
  var fx = null;               // couche effets, tant qu'elle tourne
  var watching = false;        // écouteur du mouvement réduit posé (seulement sous ce thème)
  var waiting = false;         // en attente du <body> (le script tourne dans le <head>)
  var visit = 0;               // numéro de visiteur de cette page (calculé une fois par page, pas à chaque activation)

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
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  // ---------- activation : suit data-theme et le mouvement réduit ----------
  function sync() {
    var want = root.getAttribute('data-theme') === NAME;
    if (!want) {
      stopFx();
      stopUi();
      if (watching) unwatch();
      return;
    }
    if (!watching && mq) { watching = true; if (mq.addEventListener) mq.addEventListener('change', sync); else if (mq.addListener) mq.addListener(sync); }
    if (!document.body) {   // le script est chargé dans le <head> : on attend la page, puis on revérifie le thème
      if (!waiting) { waiting = true; document.addEventListener('DOMContentLoaded', function () { waiting = false; sync(); }, { once: true }); }
      return;
    }
    if (!ui) startUi();
    if (mq && mq.matches) stopFx(); else if (!fx) startFx();
    root.setAttribute('data-supakitsch', fx ? 'fx' : 'ui');
  }
  function unwatch() {
    watching = false;
    if (!mq) return;
    if (mq.removeEventListener) mq.removeEventListener('change', sync); else if (mq.removeListener) mq.removeListener(sync);
  }

  // ======================================================================================================================
  // Couche interface : lecteur MIDI factice, livre d'or, compteur, message défilant, libellé de connexion
  // ======================================================================================================================
  function startUi() {
    var U = ui = { dock: null, dlg: null, opener: null, deck: null, listeners: [], track: 0, login: null, loginValue: null, loginLabel: null };

    root.style.setProperty('--supakitsch-n', '"' + pad(visitor()) + '"');
    root.style.setProperty('--supakitsch-msg', cssString(ticker()));

    // page de connexion : « ENTRER » (le nom accessible garde « Login » : WCAG 2.5.3, libellé dans le nom)
    var login = document.querySelector('input[name="auth[password]"]');
    var submit = login && login.form ? login.form.querySelector('input[type="submit"]') : null;
    if (submit) {
      U.login = submit;
      U.loginValue = submit.getAttribute('value');
      U.loginLabel = submit.getAttribute('aria-label');
      submit.setAttribute('value', 'ENTRER');   // les deux ★ sont des dessins du CSS
      submit.setAttribute('aria-label', 'ENTRER (' + (U.loginValue || 'Login') + ')');
    }

    var menu = document.getElementById('menu');
    if (menu) {
      U.dock = buildDock(U);
      menu.appendChild(U.dock);
    }
    // les thèmes suivants (switcher.js) mesurent le menu au changement de thème : on le prévient, le menu a changé de taille
    window.dispatchEvent(new Event('resize'));
  }

  function stopUi() {
    var U = ui;
    if (!U) return;
    ui = null;
    if (U.dlg) {
      if (U.dlg.open) U.dlg.close();
      if (U.dlg.parentNode) U.dlg.parentNode.removeChild(U.dlg);
    }
    U.listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2]); });
    U.listeners.length = 0;
    if (U.dock && U.dock.parentNode) U.dock.parentNode.removeChild(U.dock);
    if (U.login) {
      if (U.loginValue === null) U.login.removeAttribute('value'); else U.login.setAttribute('value', U.loginValue);
      if (U.loginLabel === null) U.login.removeAttribute('aria-label'); else U.login.setAttribute('aria-label', U.loginLabel);
    }
    root.style.removeProperty('--supakitsch-n');
    root.style.removeProperty('--supakitsch-msg');
    root.removeAttribute('data-supakitsch');
    window.dispatchEvent(new Event('resize'));
  }

  function uon(U, target, type, fn) {
    U.listeners.push([target, type, fn]);
    target.addEventListener(type, fn);
  }

  // compteur de visites : stable pour la session, +1 à chaque page (calculé une fois par page)
  function visitor() {
    if (visit) return visit;
    var n = 0;
    try { n = parseInt(sessionStorage.getItem('supakitsch-n'), 10) || 0; } catch (e) { n = 0; }
    n = n ? n + 1 : Math.floor(rnd(1200, 9000));
    try { sessionStorage.setItem('supakitsch-n', String(n)); } catch (e) {}
    visit = n;
    return n;
  }
  function pad(n) {
    var s = String(n);
    while (s.length < 6) s = '0' + s;
    return s;
  }
  // message du marquee : les phrases dans un ordre qui change à chaque page, avec le numéro de visiteur
  function ticker() {
    var k = visit % MESSAGES.length, out = [];
    for (var i = 0; i < MESSAGES.length; i++) out.push(MESSAGES[(k + i) % MESSAGES.length]);
    out.splice(2, 0, 'VOUS ÊTES LE VISITEUR N° ' + pad(visit));
    return '★ ' + out.join(' ★ ') + ' ★ ♥ ♪ ✿ ♥ ★';
  }
  function cssString(s) { return '"' + s.replace(/[\\"\n]/g, '\\$&') + '"'; }

  // ---------- le dock du menu : lecteur MIDI, globe, compteur, boutons 88×31, « @ », livre d'or ----------
  function buildDock(U) {
    var dock = el('div'), i;
    dock.id = 'supakitsch-dock';

    // lecteur MIDI : faux, il ne joue rien ; il change le titre « en ce moment » et met l'égaliseur en pause
    var deck = U.deck = el('section', 'supakitsch-deck');
    deck.setAttribute('aria-label', 'Lecteur MIDI (pour de faux : aucun son)');
    var now = el('p', 'supakitsch-now');
    var note = el('span', '', '♪ ');
    note.setAttribute('aria-hidden', 'true');
    now.appendChild(note);
    now.appendChild(document.createTextNode('En ce moment :'));
    var title = el('span', 'supakitsch-track', TRACKS[U.track]);
    title.setAttribute('role', 'status');
    now.appendChild(title);
    deck.appendChild(now);
    var bar = el('div', 'supakitsch-bar');   // boutons et égaliseur sur une ligne
    var eq = el('div', 'supakitsch-eq');
    eq.setAttribute('aria-hidden', 'true');
    for (i = 0; i < 8; i++) eq.appendChild(el('i'));
    var ctl = el('div', 'supakitsch-ctl');
    var prev = button('supakitsch-prev', 'Morceau précédent');
    var play = button('supakitsch-play', 'Mettre en pause');
    var next = button('supakitsch-next', 'Morceau suivant');
    ctl.appendChild(prev); ctl.appendChild(play); ctl.appendChild(next);
    bar.appendChild(ctl); bar.appendChild(eq);
    deck.appendChild(bar);
    function go(d) {
      U.track = (U.track + d + TRACKS.length) % TRACKS.length;
      title.textContent = TRACKS[U.track];
    }
    uon(U, prev, 'click', function () { go(-1); });
    uon(U, next, 'click', function () { go(1); });
    uon(U, play, 'click', function () {
      var paused = deck.hasAttribute('data-paused');
      if (paused) deck.removeAttribute('data-paused'); else deck.setAttribute('data-paused', '');
      var label = paused ? 'Mettre en pause' : 'Reprendre la lecture';
      play.setAttribute('aria-label', label);
      play.title = label;
    });
    dock.appendChild(deck);

    // globe qui tourne et compteur à diodes (décor : aria-hidden)
    var info = el('div', 'supakitsch-info');
    info.setAttribute('aria-hidden', 'true');
    info.appendChild(el('div', 'supakitsch-globe'));
    var count = el('p', 'supakitsch-count', 'Vous êtes le visiteur n°');
    var digits = el('div', 'supakitsch-digits');
    pad(visit).split('').forEach(function (d) { digits.appendChild(el('i', '', d)); });
    count.appendChild(digits);
    info.appendChild(count);
    dock.appendChild(info);

    // boutons 88×31 d'époque, en CSS pur
    var btns = el('div', 'supakitsch-btns');
    btns.setAttribute('aria-hidden', 'true');
    [['MEILLEUR', 'NETSCAPE 4'], ['SANS', 'FRAMES !'], ['800 × 600', '16 MILLIONS'], ['WEBRING', '◀ ● ▶']].forEach(function (t) {
      var b = el('span');
      b.appendChild(document.createTextNode(t[0]));
      b.appendChild(document.createElement('br'));
      b.appendChild(document.createTextNode(t[1]));
      btns.appendChild(b);
    });
    dock.appendChild(btns);
    var at = el('p', 'supakitsch-at', 'Écrivez-moi : ');
    at.setAttribute('aria-hidden', 'true');
    at.appendChild(el('b', '', '@'));
    dock.appendChild(at);

    // livre d'or : un <dialog> natif (showModal, Echap, focus rendu au bouton)
    var sign = button('supakitsch-sign', 'Signez mon livre d\'or');
    sign.textContent = 'Signez mon livre d\'or';
    dock.appendChild(sign);
    if (typeof HTMLDialogElement === 'function') {
      var dlg = U.dlg = guestbook(U);
      document.body.appendChild(dlg);
      uon(U, sign, 'click', function (e) { U.opener = e.currentTarget; dlg.showModal(); });
      uon(U, dlg, 'close', function () {
        var o = U.opener;
        U.opener = null;
        if (o && o.isConnected) o.focus();   // explicitement : on ne compte pas sur la restauration native du focus
      });
      uon(U, dlg, 'click', function (e) {   // un clic sur le fond (hors de la fenêtre) la ferme
        var r = dlg.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
      });
    } else {
      sign.hidden = true;
    }
    return dock;
  }

  function button(cls, label) {
    var b = el('button', cls);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.title = label;
    return b;
  }

  function guestbook() {
    var dlg = el('dialog', 'supakitsch-guest');
    dlg.setAttribute('aria-labelledby', 'supakitsch-gt');
    var h = el('h3', 'supakitsch-gt', '★ Livre d\'or ★');
    h.id = 'supakitsch-gt';
    dlg.appendChild(h);
    dlg.appendChild(el('p', 'supakitsch-intro', 'Vos messages (pour de faux : rien n\'est envoyé ni enregistré).'));
    var list = el('ul', 'supakitsch-msgs');
    GUESTS.forEach(function (g) {
      var li = el('li');
      li.appendChild(el('q', '', g[0]));
      li.appendChild(el('small', '', g[1] + ' — ' + g[2]));
      list.appendChild(li);
    });
    dlg.appendChild(list);
    var form = el('form');
    form.method = 'dialog';   // le bouton ferme la fenêtre sans rien envoyer
    var close = el('button', '', 'Fermer');
    close.type = 'submit';
    form.appendChild(close);
    dlg.appendChild(form);
    return dlg;
  }

  // ======================================================================================================================
  // Couche effets : canvas de paillettes, mascottes, boule à facettes, perspective, titres qui ondulent, code Konami
  // ======================================================================================================================
  function startFx() {
    var S = fx = {
      listeners: [], box: null, canvas: null, ctx: null, w: 0, h: 0, dpr: 1, raf: 0, last: 0, resizing: false,
      n: MAX, kind: new Uint8Array(MAX), tr: new Uint8Array(MAX), col: new Uint8Array(MAX),
      x: new Float32Array(MAX), y: new Float32Array(MAX), vx: new Float32Array(MAX), vy: new Float32Array(MAX),
      g: new Float32Array(MAX), rot: new Float32Array(MAX), vr: new Float32Array(MAX), age: new Float32Array(MAX),
      life: new Float32Array(MAX), size: new Float32Array(MAX), ph: new Float32Array(MAX),
      px: 0, py: 0, moved: false, lx: -999, ly: -999, mouse: false, seen: 0, lastBurst: 0, ambientTarget: 0,
      keys: 0, queue: [],
      tilt: null, tiltRect: null, tiltX: 0, tiltY: 0, tiltDirty: false, tiltSel: '',
      mascots: [], titles: [], t: 0
    };
    shapes = shapes || makeShapes();
    var body = document.body;
    var login = !!document.querySelector('input[name="auth[password]"]');
    var coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    S.ambientTarget = coarse ? 8 : 14;
    S.tiltSel = login ? '#content' : '#content > form > fieldset, #content .links a, #menu p.links a';

    // conteneur unique : aria-hidden, pointer-events: none (supakitsch.css), sans effet sur la mise en page ni sur le focus
    var box = S.box = el('div');
    box.id = 'supakitsch-fx';
    box.setAttribute('aria-hidden', 'true');
    var canvas = S.canvas = el('canvas');
    box.appendChild(canvas);
    S.ctx = canvas.getContext('2d');
    box.appendChild(el('div', 'supakitsch-ball'));
    var nm = coarse ? 3 : 5;
    for (var i = 0; i < nm; i++) {
      var m = el('i', 'supakitsch-m');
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

    if (!login) splitTitles(S);

    // écouteurs : tous passifs, tous enregistrés pour être retirés d'un bloc
    on(window, 'resize', onResize);
    on(window, 'scroll', onScroll);
    on(document, 'pointermove', onMove);
    on(document, 'pointerdown', onDown);
    on(document, 'pointerover', onOver);
    on(document, 'pointerleave', onLeave);
    on(document, 'keydown', onKey);
    on(document, 'visibilitychange', onVisibility);

    if (!document.hidden) { S.last = 0; S.raf = requestAnimationFrame(tick); }
  }

  function on(target, type, fn) {
    fx.listeners.push([target, type, fn]);
    target.addEventListener(type, fn, { passive: true });
  }

  // ---------- arrêt : tout ce que startFx() a posé disparaît ----------
  function stopFx() {
    var S = fx;
    if (!S) return;
    fx = null;
    if (S.raf) cancelAnimationFrame(S.raf);
    S.listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2]); });
    S.listeners.length = 0;
    releaseTilt(S);
    S.titles.forEach(function (v) { if (v.parentNode) v.parentNode.removeChild(v); });
    S.titles.length = 0;
    if (S.box.parentNode) S.box.parentNode.removeChild(S.box);
    S.canvas = S.ctx = S.box = null;
    if (ui) root.setAttribute('data-supakitsch', 'ui');
  }

  // ---------- titres : les lettres ondulent une à une ----------
  // Le texte d'origine reste en place, intact (lecteurs d'écran, copier-coller, et l'autre thème kitsch qui le découpe à son tour) ;
  // le CSS le réduit à zéro et les lettres, aria-hidden, le doublent. Chaque mot reste insécable. Seuls les titres qui ne
  // contiennent que du texte (pas de lien) sont touchés.
  function splitTitles(S) {
    Array.prototype.forEach.call(document.querySelectorAll('#content h2'), function (h) {
      var text = h.textContent;
      if (h.children.length || !/\S/.test(text) || text.length > 80) return;
      var vis = el('span', 'supakitsch-v'), i = 0;
      vis.setAttribute('aria-hidden', 'true');
      text.split(/(\s+)/).forEach(function (tok) {
        if (!tok) return;
        if (/^\s+$/.test(tok)) { vis.appendChild(document.createTextNode(tok)); return; }
        var w = el('span', 'supakitsch-w');
        Array.prototype.forEach.call(tok, function (ch) {
          var c = el('span', 'supakitsch-c', ch);
          c.style.setProperty('--i', String(i++));
          w.appendChild(c);
        });
        vis.appendChild(w);
      });
      h.appendChild(vis);
      S.titles.push(vis);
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
    S.px = e.clientX; S.py = e.clientY; S.moved = true; S.seen = S.t;
    S.mouse = e.pointerType === 'mouse';
    if (S.tilt && S.mouse) {
      if (!S.tiltRect) S.tiltRect = S.tilt.getBoundingClientRect();   // une lecture à l'entrée, jamais dans la boucle
      var r = S.tiltRect;
      if (r.width && r.height) {
        S.tiltX = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) - .5;
        S.tiltY = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) - .5;
        S.tiltDirty = true;
      }
    }
  }
  function onLeave() { if (fx) fx.mouse = false; }
  function onDown(e) {
    var S = fx, now = e.timeStamp;
    if (now - S.lastBurst < 90) return;
    S.lastBurst = now;
    burst(e.clientX, e.clientY, 16, 240, 320);
  }
  function onOver(e) {
    var S = fx;
    if (e.pointerType !== 'mouse') return;
    var t = e.target, el2 = t && t.closest ? t.closest(S.tiltSel) : null;
    if (el2 && el2.closest('.footer')) el2 = null;   // jamais la barre d'actions collante
    if (el2 === S.tilt) return;
    releaseTilt(S);
    if (el2) { S.tilt = el2; S.tiltRect = null; el2.setAttribute('data-supakitsch-tilt', ''); }
  }
  function releaseTilt(S) {
    var e = S.tilt;
    S.tilt = null; S.tiltRect = null; S.tiltDirty = false;
    if (!e) return;
    e.removeAttribute('data-supakitsch-tilt');
    e.style.removeProperty('--supakitsch-rx');
    e.style.removeProperty('--supakitsch-ry');
    if (!e.getAttribute('style')) e.removeAttribute('style');
  }
  // code Konami : seules les touches tapées hors champ de saisie sont regardées (on sort avant de lire e.key)
  function onKey(e) {
    var S = fx, t = e.target;
    if (e.isComposing || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) || (ui && ui.dlg && ui.dlg.open)) { S.keys = 0; return; }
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

    // traînée de paillettes multicolores derrière le pointeur : une au plus par image, tous les 22 px
    if (S.moved) {
      var dx = S.px - S.lx, dy = S.py - S.ly;
      if (dx * dx + dy * dy > 484) {
        spawn(Math.random() < .6 ? KIND.star : KIND.dot, S.px + rnd(-4, 4), S.py + rnd(-4, 4), rnd(-22, 22), rnd(8, 40), 70, rnd(.6, 1), rnd(3, 6), true);
        S.lx = S.px; S.ly = S.py;
      }
      S.moved = false;
    }
    // feux d'artifice du code Konami
    while (S.queue.length && S.queue[0].at <= now) { var q = S.queue.shift(); burst(q.x, q.y, 22, 210, 130); }

    // mise en perspective de la carte survolée
    if (S.tiltDirty && S.tilt) {
      S.tilt.style.setProperty('--supakitsch-rx', (S.tiltX * 8).toFixed(2) + 'deg');
      S.tilt.style.setProperty('--supakitsch-ry', (-S.tiltY * 8).toFixed(2) + 'deg');
      S.tiltDirty = false;
    }

    // mascottes : dérive lente (période de plusieurs dizaines de secondes), transform seulement
    for (i = 0; i < S.mascots.length; i++) {
      var m = S.mascots[i];
      var mx = (.5 + .46 * Math.sin(S.t * m.fx + m.px)) * (w - 38), my = (.5 + .44 * Math.sin(S.t * m.fy + m.py)) * (h - 38);
      m.el.style.transform = 'translate3d(' + mx.toFixed(1) + 'px,' + my.toFixed(1) + 'px,0) rotate(' + (Math.sin(S.t * .7 + m.px) * 12).toFixed(1) + 'deg) scale(' + m.s + ')';
    }

    // pluie d'étoiles et de cœurs, en nombre constant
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

    // baguette magique : un manche et une étoile à la pointe du pointeur (souris seulement, quelques secondes après le dernier mouvement)
    if (S.mouse && S.t - S.seen < 3) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#2a0040'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(S.px + 4, S.py + 4); ctx.lineTo(S.px + 20, S.py + 20); ctx.stroke();
      ctx.strokeStyle = '#ffd400'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(S.px + 4, S.py + 4); ctx.lineTo(S.px + 20, S.py + 20); ctx.stroke();
      ctx.setTransform(Math.cos(S.t) * 5, Math.sin(S.t) * 5, -Math.sin(S.t) * 5, Math.cos(S.t) * 5, S.px, S.py);
      ctx.fillStyle = 'hsl(' + ((S.t * 70) % 360 | 0) + ' 100% 62%)';
      ctx.strokeStyle = '#2a0040'; ctx.lineWidth = .25;
      ctx.fill(shapes[KIND.star]); ctx.stroke(shapes[KIND.star]);
    }
  }

  // ---------- veille ----------
  if (!window.Path2D || !window.MutationObserver) return;
  new MutationObserver(function () {
    if (root.getAttribute('data-theme') !== NAME) sync();   // sortie : tout de suite
    else Promise.resolve().then(sync);                      // entrée : après les autres observateurs (l'autre thème kitsch a fini de partir)
  }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  sync();
})();
