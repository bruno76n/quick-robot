/* Quick Cerebro · ronda 9 · Simplificar. Solo para ver las maquetas: ES2017, sin innerHTML. La interfaz real va en React con core. */
(function () {
  'use strict';
  function num(v) { var n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
  function money(x) { var s = '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return x < 0 ? '−' + s : s; }
  function put(k, t) { var el = document.querySelector('[data-o="' + k + '"]'); if (el) el.textContent = t; }
  function disable(btn, off) { if (!btn) return; if (off) btn.setAttribute('aria-disabled', 'true'); else btn.removeAttribute('aria-disabled'); }
  function mark(root, v) {
    var all = root.querySelectorAll('[data-v]');
    for (var i = 0; i < all.length; i++) {
      var on = all[i].getAttribute('data-v') === v;
      all[i].classList.toggle('on', on);
      all[i].setAttribute('aria-checked', on ? 'true' : 'false');
    }
  }
  function onSeg(root, fn) {
    if (!root) return;
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-v]');
      if (!b || !root.contains(b)) return;
      mark(root, b.getAttribute('data-v'));
      fn(b.getAttribute('data-v'));
    });
  }
  function seg(k) { return document.querySelector('[data-seg="' + k + '"]'); }
  function val(f) { var el = document.querySelector('[data-f="' + f + '"]'); return el ? el.value : ''; }

  /* Menú «Cuadrar» */
  var mn = document.querySelector('[data-mn]');
  if (mn) {
    var mb = mn.querySelector('[data-mn-b]');
    mb.addEventListener('click', function () { var o = !mn.classList.contains('open'); mn.classList.toggle('open', o); mb.setAttribute('aria-expanded', o ? 'true' : 'false'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { mn.classList.remove('open'); mb.setAttribute('aria-expanded', 'false'); } });
  }

  /* Cajón de Filamentos: se abre al tocar un rollo; Esc, × o un clic fuera lo cierran */
  var dg = document.querySelector('[data-drawer]');
  if (dg) {
    var dr = dg.querySelector('.drawer'), cur = null;
    var tx = function (el, s) { if (el) el.textContent = s; };
    var gfmt = function (x) { return Math.round(x).toLocaleString('en-US') + ' g'; };
    var narrow = function () { return window.matchMedia('(max-width: 1099px)').matches; };
    var closeDr = function (back) {
      dg.classList.remove('open');
      if (cur) { cur.classList.remove('on'); cur.setAttribute('aria-expanded', 'false'); if (back) { cur.focus(); if (narrow()) cur.scrollIntoView({ block: 'center' }); } }
      cur = null;
    };
    var fill = function (row) {
      var sec = row.closest('.fg'), fil = sec.querySelector('.fg-n b').textContent, brand = row.querySelector('.rr-b b').textContent;
      var m = /([\d,]+) g de ([\d,]+) g/.exec(row.querySelector('.rr-m .ui-meta').textContent);
      var left = num(m[1]), tot = num(m[2]), free = !!row.querySelector('.rr-b .ui-pill'), price = row.querySelector('.rr-b .ui-num');
      var pill = row.querySelector(':scope > .ui-pill'), dp = dr.querySelector('.ui-ph .ui-pill'), kv = dr.querySelectorAll('.mini-kv dd');
      var inp = dr.querySelectorAll('.f2 .ui-input b'), lbl = dr.querySelectorAll('.f2 .ui-lbl'), h = dr.querySelector('.hint0');
      tx(dr.querySelector('.rnum'), row.querySelector('.rnum').textContent);
      tx(dr.querySelector('.dr-h b'), fil + ' · ' + brand);
      tx(dp, pill.textContent); dp.className = pill.className;
      tx(kv[0], gfmt(left)); tx(kv[1], gfmt(tot)); tx(kv[2], free ? 'Sin costo' : (price ? price.textContent : ''));
      h.hidden = !free;
      tx(h, 'Incluido con la impresora. Para calcular piezas, ' + fil + ' usa ' + sec.querySelector('.fg-c b').textContent + ' (' + sec.querySelector('.fg-c .ui-meta').textContent + ').');
      tx(lbl[1], 'Carrete vacío (' + brand + ')');
      tx(inp[0], String(left + 248)); tx(inp[1], '248');
      tx(dr.querySelector('.weigh-r b'), gfmt(left));
    };
    dg.addEventListener('click', function (e) {
      if (e.target.closest('[data-dr-x]')) { closeDr(true); return; }
      var row = e.target.closest('.rr');
      if (!row || !dg.contains(row)) return;
      if (row === cur) { closeDr(false); return; }
      if (cur) { cur.classList.remove('on'); cur.setAttribute('aria-expanded', 'false'); }
      cur = row; row.classList.add('on'); row.setAttribute('aria-expanded', 'true');
      fill(row); dg.classList.add('open');
      if (narrow()) dr.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    dg.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('rr')) { e.preventDefault(); e.target.click(); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && cur) closeDr(true); });
    document.addEventListener('click', function (e) { if (cur && !e.target.closest('.drawer') && !e.target.closest('.rr')) closeDr(false); });
  }

  /* Nuevo gasto: una categoría de material avisa que no se resta otra vez de la ganancia */
  var g = document.querySelector('[data-gasto]');
  if (g) {
    var cat = g.querySelector('[data-f="cat"]'), gm = g.querySelector('[data-o="g-mat"]'), go = g.querySelector('[data-o="g-op"]');
    var upd = function () { var mat = cat.options[cat.selectedIndex].hasAttribute('data-mat'); gm.hidden = !mat; go.hidden = mat; };
    cat.addEventListener('change', upd); upd();
  }

  /* Registrar impresión: dos preguntas; lo demás aparece cuando hace falta */
  var m = document.querySelector('[data-imp]');
  if (m) {
    var what = 'pieza', why = 'stock', how = 'ok', dest = 'none';
    var wseg = seg('what'), yseg = seg('why'), hseg = seg('how'), dseg = seg('dest');
    var show = function (k, on) { var els = m.querySelectorAll('[data-w="' + k + '"]'); for (var i = 0; i < els.length; i++) els[i].hidden = !on; };
    var LOSS = { pieza: { cost: 17.07, res: 0.90, ped: '#10 · 25 tacitas llavero' }, otra: { cost: 10.24, res: 1.01, ped: '#12 · Llavero de taza' } };
    var draw = function () {
      var loss = what === 'otra' || how === 'fail', L = LOSS[what];
      show('pieza', what === 'pieza'); show('otra', what === 'otra'); show('loss', loss); show('okmsg', what === 'pieza' && how === 'ok');
      put('d-ped', 'Pedido ' + L.ped);
      put('l-cost', money(L.cost));
      if (loss) {
        if (dest === 'order') put('l-msg', 'Va al pedido ' + L.ped.split(' · ')[0] + ': su reserva por fallos (' + money(L.res) + ') cubre los primeros fallos; el resto baja su ganancia (' + money(L.cost - L.res) + ').');
        else put('l-msg', 'Sin pedido: la pérdida de ' + money(L.cost) + ' resta a la ganancia neta en Reportes hasta que se ligue a un pedido.');
      }
      var t = why === 'stock' ? 'Suma 1 pieza a Existencias.' : (why === 'order' ? 'Queda para el pedido.' : 'Es una prueba: no suma a Existencias ni baja la ganancia.');
      put('ok-msg', t);
      put('f-name', what === 'pieza' ? 'PLA Blanco · 18 g con purga 18.9 g' : 'PLA Blanco · 18 g con purga 18.9 g');
    };
    onSeg(wseg, function (v) { what = v; draw(); });
    onSeg(yseg, function (v) { why = v; draw(); });
    onSeg(hseg, function (v) { how = v; draw(); });
    onSeg(dseg, function (v) { dest = v; draw(); });
    var tg = m.querySelector('[data-tg]'), rl = m.querySelector('[data-w="rolls"]');
    if (tg) tg.addEventListener('click', function () { rl.hidden = !rl.hidden; tg.setAttribute('aria-expanded', rl.hidden ? 'false' : 'true'); });
    draw();
  }
})();
