/* Quick Cerebro · ronda 7 · Corregir sin parches. ES2017, sin innerHTML.
   Dividir un insumo (paso 1): la suma de las partes se compara con lo pagado.
   Corregir lo gastado: escribir lo real recalcula el costo del artículo y el cambio en la ganancia. */
(function () {
  'use strict';
  function num(v) { var n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
  function money(x) { var s = '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return x < 0 ? '−' + s : s; }
  function put(root, k, t) { var el = root.querySelector('[data-o="' + k + '"]'); if (el) el.textContent = t; }

  var parts = document.querySelector('[data-parts]');
  if (parts) {
    var total = parseFloat(parts.getAttribute('data-total'));
    var sumNow = function () {
      var rows = parts.querySelectorAll('[data-part]'), sum = 0;
      for (var i = 0; i < rows.length; i++) {
        var q = Math.max(0, num(rows[i].querySelector('[data-f="pq"]').value)), c = Math.max(0, num(rows[i].querySelector('[data-f="pc"]').value));
        var t = Math.round(q * c * 100) / 100; sum += t; put(rows[i], 'pt', money(t));
      }
      sum = Math.round(sum * 100) / 100;
      var ok = Math.abs(sum - total) < 0.005, d = Math.round((total - sum) * 100) / 100, box = document.querySelector('[data-o="sum-box"]'), nx = document.querySelector('[data-o="next"]');
      put(document, 'sum', ok ? 'Suma ' + money(sum) + ' de ' + money(total) + ': cuadra con la compra.' : 'Suma ' + money(sum) + ' de ' + money(total) + ': ' + (d > 0 ? 'faltan ' : 'sobran ') + money(Math.abs(d)) + '.');
      box.className = ok ? 'msg ok' : 'msg warn';
      if (ok) nx.removeAttribute('aria-disabled'); else nx.setAttribute('aria-disabled', 'true');
    };
    parts.addEventListener('input', sumNow);
  }

  var real = document.querySelectorAll('.cg [data-f="real"]');
  if (real.length) {
    var B = 2.94, FAIL = 0.05, PCS = 50, PRICE = 15, UNIT = 0.22, OLDC = (B + 0.44) / (1 - FAIL) * PCS;
    var recalc = function () {
      var e = 0;
      for (var i = 0; i < real.length; i++) e += Math.max(0, Math.round(num(real[i].value) * 100) / 100) * UNIT;
      var cost = (B + e / PCS) / (1 - FAIL) * PCS;
      put(document, 'c-new', money(cost)); put(document, 'c-d', money(OLDC - cost));
    };
    for (var j = 0; j < real.length; j++) real[j].addEventListener('input', recalc);
  }
})();

/* ---- Ronda 7 · segunda parte: cotizar, cancelar un pedido, filamento sin pieza */
(function () {
  'use strict';
  function num(v) { var n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
  function money(x) { var s = '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return x < 0 ? '−' + s : s; }
  function put(k, t) { var el = document.querySelector('[data-o="' + k + '"]'); if (el) el.textContent = t; }
  var K = { kwh: 3, kw: 0.08, mach: 1.8, purge: 0.05, fail: 0.05, g: 18, ins: 0.66, margin: 0.3 };

  /* Cotización: elegir el color y escribir horas, cantidad o precio recalcula el costo del llavero robot, el total y la ganancia */
  var robot = document.querySelector('[data-robot]');
  if (robot) {
    var COL = [{ n: 'Blanco', c: 0.38, h: 1.5 }, { n: 'Negro', c: 0.41, h: 1.8 }, { n: 'Amarillo', c: 0.39, h: 1.6 }];
    var typed = [null, null, null], cur = 1, TAZA = (2.94 + 0.66) / 0.95, TAZA_Q = 2, TAZA_P = 15;
    var f = function (k) { return robot.querySelector('[data-f="' + k + '"]'); };
    var cost = function (i, h) { return (K.g * COL[i].c * (1 + K.purge) + h * K.kw * K.kwh + h * K.mach + K.ins) / (1 - K.fail); };
    var hoursOf = function (i) { return typed[i] === null ? COL[i].h : typed[i]; };
    var render = function () {
      var qty = Math.max(0, Math.min(1000, num(f('rq').value))), price = Math.max(0, num(f('rp').value)), h = Math.max(0, Math.min(1000, num(f('rh').value)));
      typed[cur] = h;
      var rc = cost(cur, h);
      put('rc', money(rc));
      for (var i = 0; i < COL.length; i++) {
        var hi = hoursOf(i), ci = cost(i, hi);
        put('ch' + i, hi + ' h'); put('cc' + i, money(ci)); put('cm' + i, '$' + Math.ceil(Math.round(ci / (1 - K.margin) * 1e6) / 1e6));
      }
      var rows = document.querySelectorAll('[data-col]');
      for (var j = 0; j < rows.length; j++) rows[j].classList.toggle('on', j === cur);
      var total = TAZA_Q * TAZA_P + qty * price, cs = TAZA_Q * TAZA + qty * rc, g = total - cs;
      put('qt', money(total)); put('qcs', money(cs)); put('qg', money(g)); put('qm', (total > 0 ? Math.round(g / total * 1000) / 10 : 0).toFixed(1) + ' %');
    };
    var btns = robot.querySelectorAll('[data-c]');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function () {
        cur = parseInt(this.getAttribute('data-c'), 10);
        for (var k = 0; k < btns.length; k++) { var on = k === cur; btns[k].classList.toggle('on', on); btns[k].setAttribute('aria-pressed', on ? 'true' : 'false'); }
        f('rh').value = String(hoursOf(cur)); render();
      });
    }
    ['rq', 'rp', 'rh'].forEach(function (k) { f(k).addEventListener('input', render); });
  }

  /* Cancelar un pedido: qué pasa con el anticipo y con lo ya gastado */
  var cancel = document.querySelector('[data-cancel]');
  if (cancel) {
    var PAID = 200, kind = 'part';
    var ref = document.querySelector('[data-f="ref"]'), loss = document.querySelector('[data-f="loss"]');
    var calc = function () {
      var r = kind === 'all' ? PAID : kind === 'none' ? 0 : Math.max(0, Math.min(PAID, Math.round(num(ref.value) * 100) / 100));
      var l = Math.max(0, Math.round(num(loss.value) * 100) / 100), keep = PAID - r;
      put('x-ref', money(r)); put('x-keep', money(keep)); put('x-loss', money(-l)); put('x-net', money(keep - l));
      ref.disabled = kind !== 'part';
    };
    cancel.addEventListener('click', function (e) {
      var li = e.target.closest('li'); if (!li || !cancel.contains(li) || e.target.closest('.ui-input')) return;
      var all = cancel.querySelectorAll('li'); for (var i = 0; i < all.length; i++) all[i].classList.remove('on');
      li.classList.add('on'); kind = li.getAttribute('data-k'); calc();
    });
    ref.addEventListener('input', calc); loss.addEventListener('input', calc); calc();
  }

  /* Filamento sin pieza: el costo es todo pérdida; va a la reserva de un pedido o resta a la ganancia neta */
  var sp = document.querySelector('[data-pick] [data-p="12"]');
  if (sp) {
    var h = document.querySelector('[data-f="h"]'), g = document.querySelector('[data-f="g"]'), picks = document.querySelector('[data-pick]');
    var RES = (2 * (2.94 + 0.66) / 0.95 + (18 * 0.41 * 1.05 + 1.8 * 0.24 + 1.8 * 1.8 + 0.66) / 0.95) * K.fail;
    var refresh = function () {
      var hh = Math.max(0, Math.min(1000, num(h.value))), gg = Math.max(0, Math.min(100000, num(g.value)));
      var M = gg * 0.38 * (1 + K.purge), L = hh * K.kw * K.kwh, Q = hh * K.mach, F = M + L + Q;
      put('fc', money(F)); put('fm', money(M)); put('fl', money(L)); put('fq', money(Q));
      var on = picks.querySelector('li.on'), box = document.querySelector('[data-o="fmsg"]');
      if (on && on.getAttribute('data-p') === '12') {
        var exc = Math.max(0, F - RES);
        put('ftxt', exc > 0 ? 'Va al pedido #12: su reserva por fallos (' + money(RES) + ') cubre los primeros; el resto baja su ganancia (' + money(exc) + ').' : 'Va al pedido #12: su reserva por fallos (' + money(RES) + ') cubre este gasto; la ganancia no cambia.');
        box.className = exc > 0 ? 'msg warn' : 'msg ok';
      } else { put('ftxt', 'Sin pedido: la pérdida de ' + money(F) + ' resta a la ganancia neta en Reportes hasta que se ligue a un pedido.'); box.className = 'msg warn'; }
    };
    picks.addEventListener('click', function (e) {
      var li = e.target.closest('li'); if (!li || !picks.contains(li)) return;
      var all = picks.querySelectorAll('li'); for (var i = 0; i < all.length; i++) all[i].classList.remove('on');
      li.classList.add('on'); refresh();
    });
    h.addEventListener('input', refresh); g.addEventListener('input', refresh);
  }
})();

/* ---- Ajuste de la ronda 7 · recalcular lo gastado y el interruptor del costo al dividir */
(function () {
  'use strict';
  function put(root, k, t) { var el = root.querySelector('[data-o="' + k + '"]'); if (el) el.textContent = t; }

  var tbl = document.querySelector('[data-rc-t]');
  if (tbl) {
    var apply = document.querySelector('[data-o="apply"]');
    var refresh = function () {
      var rows = tbl.querySelectorAll('[data-rc]'), on = 0;
      for (var i = 0; i < rows.length; i++) {
        var btn = rows[i].querySelector('[data-chk]'), sel = btn.getAttribute('aria-checked') === 'true';
        var now = parseFloat(rows[i].getAttribute('data-now')), d = parseFloat(rows[i].getAttribute('data-d'));
        put(rows[i], 'after', String(sel ? now - d : now));
        rows[i].classList.toggle('off', !sel);
        var det = document.querySelectorAll('[data-sup="' + btn.getAttribute('data-chk') + '"]');
        for (var j = 0; j < det.length; j++) det[j].classList.toggle('off', !sel);
        if (sel) on++;
      }
      apply.textContent = on === 0 ? 'Aplicar' : 'Aplicar a ' + on + (on === 1 ? ' insumo' : ' insumos');
      if (on === 0) apply.setAttribute('aria-disabled', 'true'); else apply.removeAttribute('aria-disabled');
    };
    tbl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-chk]'); if (!btn) return;
      var sel = btn.getAttribute('aria-checked') !== 'true';
      btn.setAttribute('aria-checked', sel ? 'true' : 'false');
      btn.querySelector('.box').classList.toggle('on', sel);
      refresh();
    });
  }

  var cost = document.querySelector('[data-chk-cost]');
  if (cost) {
    cost.addEventListener('click', function () {
      var sel = cost.getAttribute('aria-checked') !== 'true';
      cost.setAttribute('aria-checked', sel ? 'true' : 'false');
      cost.querySelector('.box').classList.toggle('on', sel);
      document.querySelector('[data-o="cost-on"]').hidden = !sel;
      document.querySelector('[data-o="cost-off"]').hidden = sel;
    });
  }
})();
