/* Ronda 10 · solo para ver las maquetas: elegir otro filamento y que se ajusten gramos, costo y ganancia.
   En el sistema real todo esto sale de core. */
(function () {
  var DENS = { PLA: 1.24, PETG: 1.27 };          // g/cm³: los gramos se ajustan por el material
  var OTHER = 11.40;                             // luz, máquina y reserva por fallos del cocodrilo (no cambian)
  var BASE = { name: 'PLA Verde', mat: 'PLA', cg: 0.34 };
  var money = function (x) { return '$' + x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var gfmt = function (x) { return (Math.round(x * 10) / 10).toLocaleString('en-US') + ' g'; };
  var num = function (s) { return parseFloat(String(s).replace(/[^0-9.]/g, '')) || 0; };
  var $ = function (r, s) { return r.querySelector(s); };
  var set = function (r, k, t) { var e = $(r, '[data-o="' + k + '"]'); if (e) e.textContent = t; return e; };

  /* El switch de siempre: una opción elegida */
  document.querySelectorAll('[data-seg]').forEach(function (g) {
    g.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      g.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
      g.dispatchEvent(new CustomEvent('pick', { detail: b.getAttribute('data-v') }));
    });
  });
  document.querySelectorAll('[data-chk]').forEach(function (c) {
    c.setAttribute('aria-pressed', 'false');
    c.addEventListener('click', function () { var b = $(c, '.box'); var on = !b.classList.contains('on'); b.classList.toggle('on', on); c.setAttribute('aria-pressed', on); });
  });

  document.querySelectorAll('[data-fx]').forEach(function (fx) {
    var root = fx.closest('[data-x]'), kind = root.getAttribute('data-x');
    var g0 = num(fx.getAttribute('data-g')), gIn = $(fx, '[data-f="g"]'), tg = $(fx, '[data-tg]'), pw = $(fx, '.pk-w');
    var sel = null, touched = false;
    var qty = function () { var q = $(root, '[data-f="q"]'); return kind === 'ped' ? 2 : q ? Math.max(1, num(q.value)) : 1; };
    var price = function () { var p = $(root, '[data-f="price"]'); return p ? num(p.value) : 120 * qty(); };

    function draw() {
      var g = num(gIn.value), pc = (g * sel.cg + OTHER) * qty(), changed = sel.name !== BASE.name;
      set(fx, 'fx-name', sel.name);
      var was = set(fx, 'fx-was', 'en lugar de ' + BASE.name + ' (' + gfmt(g0) + ')'); was.hidden = !changed;
      set(fx, 'fx-cost', money(g * sel.cg));
      var sw = $(fx, '.fx-cur .sw circle'); if (sw) sw.setAttribute('fill', sel.hex);
      var m = $(fx, '[data-o="fx-msg"]');
      if (changed && sel.mat !== BASE.mat) {
        m.hidden = false;
        m.firstChild.textContent = 'El ' + sel.mat + ' pesa ' + (DENS[sel.mat] > DENS[BASE.mat] ? 'un poco más' : 'un poco menos') + ' que el ' + BASE.mat + ': ' + gfmt(g0) + ' de la pieza son ' + gfmt(g0 * DENS[sel.mat] / DENS[BASE.mat]) + '. Si tu laminador dice otra cosa, corrígelo.';
      } else if (changed) {
        m.hidden = false; m.firstChild.textContent = 'Mismo material: los mismos ' + gfmt(g0) + '. Solo cambia el costo por gramo.';
      } else m.hidden = true;
      set(fx, 'fx-roll', 'Sale del rollo ' + (sel.name === 'PETG Blanco' ? '#12 de PETG Blanco' : sel.name === 'PLA Verde' ? '#3 de PLA Verde' : 'abierto de ' + sel.name) + ' (el que ya está abierto)');
      set(root, 'fx-pc', money(pc));
      set(root, 'fx-pg', money(price() - pc));
      set(root, 'fx-ok', 'Suma ' + qty() + ' Cocodrilo articulado' + (changed ? ' en ' + sel.name : '') + ' a Existencias' + (changed ? ', aparte de los de ' + BASE.name + '.' : '.'));
      var sv = $(root, '[data-w="savevar"]'); if (sv) sv.hidden = !changed;
      set(root, 'fx-var', 'Guardar también como variante «' + sel.name + '»');
      var lab = $(root, '[data-f="label"]'); if (lab && !lab.dataset.own) lab.value = changed ? sel.name : '';
      var vs = $(document, '[data-o="var-save"]'); if (vs) vs.setAttribute('aria-disabled', changed ? 'false' : 'true');
    }
    function pick(b, keepG) {
      fx.querySelectorAll('.pk').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
      sel = { name: b.getAttribute('data-name'), mat: b.getAttribute('data-mat'), cg: num(b.getAttribute('data-cg')), hex: $(b, 'circle').getAttribute('fill') };
      if (!keepG) gIn.value = String(Math.round(g0 * DENS[sel.mat] / DENS[BASE.mat] * 10) / 10);
      draw();
    }
    fx.addEventListener('click', function (e) {
      var b = e.target.closest('.pk'); if (b) { pick(b); pw.hidden = true; tg.setAttribute('aria-expanded', 'false'); tg.focus(); return; }
    });
    tg.addEventListener('click', function () { pw.hidden = !pw.hidden; tg.setAttribute('aria-expanded', String(!pw.hidden)); if (!pw.hidden) { var on = $(pw, '.pk.on'); if (on) on.focus(); } });
    gIn.addEventListener('input', draw);
    root.addEventListener('input', function (e) { if (e.target.getAttribute('data-f') === 'label') e.target.dataset.own = '1'; if (e.target !== gIn) draw(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pw.hidden) { pw.hidden = true; tg.setAttribute('aria-expanded', 'false'); tg.focus(); } });
    pick($(fx, '.pk[data-fil="' + fx.getAttribute('data-cur') + '"]'), false);
  });


  /* Registrar placa: preparación una vez (la mayor) + la suma de cada renglón; el tiempo del laminador ajusta todo en proporción */
  var pl = document.querySelector('[data-x="placa"]');
  if (pl) {
    var hm = function (m) { m = Math.round(m); var h = Math.floor(m / 60), r = m % 60; return h ? h + ' h' + (r ? ' ' + r + ' min' : '') : r + ' min'; };
    var drawPl = function () {
      var rows = [].slice.call(pl.querySelectorAll('[data-row]')), prep = 0, sumT = 0, sumG = 0;
      rows.forEach(function (r) { var q = num($(r, '[data-f="q"]').value); if (q > 0) { prep = Math.max(prep, num(r.dataset.prep)); sumT += q * num(r.dataset.t); sumG += q * num(r.dataset.g); } });
      var rh = $(pl, '[data-f="rh"]').value, rm = $(pl, '[data-f="rm"]').value, rg = $(pl, '[data-f="rg"]').value;
      var real = (rh !== '' || rm !== '') ? num(rh) * 60 + num(rm) : null, k = real ? Math.max(0, real - prep) / sumT : 1, kg = rg !== '' ? num(rg) / sumG : 1;
      rows.forEach(function (r) { var q = num($(r, '[data-f="q"]').value), t = num(r.dataset.t), g = num(r.dataset.g);
        set(r, 'calc', q + ' × ' + (k === 1 ? t + ' min' : (Math.round(t * k * 10) / 10) + ' min') + ' · ' + Math.round(q * g * kg * 10) / 10 + ' g'); });
      set(pl, 'prep', hm(prep)); set(pl, 'print', hm(sumT)); set(pl, 'calc-t', hm(prep + sumT) + ' · ' + Math.round(sumG) + ' g');
      set(pl, 'grams', Math.round(sumG * kg) + ' g');
      var sc = $(pl, '[data-o="scale"]');
      if (real || rg !== '') { sc.hidden = false; var pct = Math.round((k - 1) * 100), pg = Math.round((kg - 1) * 100);
        sc.textContent = 'Con lo del laminador cada renglón tardó ' + (pct === 0 ? 'lo calculado' : Math.abs(pct) + ' % ' + (pct < 0 ? 'menos' : 'más')) + ' y usó ' + (pg === 0 ? 'los gramos calculados' : Math.abs(pg) + ' % ' + (pg < 0 ? 'menos' : 'más') + ' filamento') + '. El costo de cada pieza sale con esto.'; }
      else sc.hidden = true;
    };
    pl.addEventListener('input', drawPl); drawPl();
    $(pl, '[data-seg="res"]').addEventListener('pick', function (e) {
      var f = e.detail === 'fail'; pl.querySelectorAll('[data-w="fail"]').forEach(function (x) { x.hidden = !f; }); $(pl, '[data-w="failhint"]').hidden = !f;
    });
  }

  /* Vender con opciones: cada línea con su correa; costo = llavero + correa; precio = el del llavero + el extra */
  var vop = document.querySelector('[data-x="vop"]');
  if (vop) {
    var base = num(vop.dataset.base), pr = num(vop.dataset.price);
    var drawV = function () {
      var tot = 0, cost = 0, n = 0, by = {};
      vop.querySelectorAll('[data-line]').forEach(function (li) {
        var b = $(li, '.ui-seg .on'), q = num($(li, '[data-f="q"]').value), p = (pr + num(b.dataset.p)) * q;
        tot += p; cost += (base + num(b.dataset.c)) * q; n += q; by[b.dataset.v] = (by[b.dataset.v] || 0) + q; set(li, 'lt', money(p));
      });
      set(vop, 'op-tot', money(tot)); set(vop, 'op-c', money(cost)); set(vop, 'op-g', money(tot - cost));
      var NM = { negra: ['correa negra', 'correas negras'], roja: ['correa roja', 'correas rojas'], piel: ['de piel', 'de piel'] }, parts = [];
      Object.keys(by).forEach(function (k) { if (by[k]) parts.push(by[k] + ' ' + NM[k][by[k] === 1 ? 0 : 1]); });
      set(vop, 'op-msg', 'Salen ' + n + ' llaveros de Existencias y de Insumos ' + parts.join(' y ') + '.');
    };
    vop.addEventListener('input', drawV); vop.querySelectorAll('[data-seg]').forEach(function (g) { g.addEventListener('pick', drawV); }); drawV();
  }
  /* Vender: si hay de dos filamentos, eliges cuál sale */
  var ven = document.querySelector('[data-x="ven"]');
  if (ven) {
    var D = { plaverde: { n: 'PLA Verde', c: 28.40, left: 3 }, petgblanco: { n: 'PETG Blanco', c: 30.86, left: 2 } };
    $(ven, '[data-seg="which"]').addEventListener('pick', function (e) {
      var d = D[e.detail], o = e.detail === 'plaverde' ? D.petgblanco : D.plaverde;
      set(ven, 'v-c', money(d.c)); set(ven, 'v-g', money(120 - d.c));
      set(ven, 'v-msg', 'Sale 1 de ' + d.n + '; quedan ' + (d.left - 1) + ' en ' + d.n + ' y ' + o.left + ' en ' + o.n + '.');
    });
  }
  /* Variante rápida: «Más cosas» lleva a la calculadora de siempre */
  var vk = document.querySelector('[data-seg="vk"]');
  if (vk) vk.addEventListener('pick', function (e) {
    document.querySelector('[data-w="fil"]').hidden = e.detail !== 'fil';
    document.querySelector('[data-w="more"]').hidden = e.detail !== 'more';
    var b = document.querySelector('[data-o="var-save"]'); b.textContent = e.detail === 'fil' ? 'Guardar variante' : 'Abrir la calculadora';
    b.setAttribute('aria-disabled', 'false');
  });
})();
