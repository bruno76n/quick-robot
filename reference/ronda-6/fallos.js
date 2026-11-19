/* Quick Cerebro · ronda 6 · Registrar impresión fallida. ES2017, sin innerHTML.
   Escribir horas o gramos recalcula el costo del fallo (filamento con purga, luz y máquina) y lo que pasa con el pedido. */
(function () {
  'use strict';
  var K = { kwh: 3, kw: 0.08, mach: 1.8, cpg: 0.38, purge: 0.05, fail: 0.05, price: 150 };
  function num(v) { var n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
  function money(x) { var s = '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return x < 0 ? '−' + s : s; }
  var h = document.querySelector('[data-f="h"]'), g = document.querySelector('[data-f="g"]');
  var picks = document.querySelectorAll('[data-pick]');
  for (var i = 0; i < picks.length; i++) {
    picks[i].addEventListener('click', function (e) {
      var li = e.target.closest('li'); if (!li || !this.contains(li)) return;
      var all = this.querySelectorAll('li'); for (var j = 0; j < all.length; j++) all[j].classList.remove('on');
      li.classList.add('on'); if (h) refresh();
    });
  }
  function put(k, t) { var el = document.querySelector('[data-o="' + k + '"]'); if (el) el.textContent = t; }
  function refresh() {
    var hh = Math.max(0, Math.min(1000, num(h.value))), gg = Math.max(0, Math.min(100000, num(g.value)));
    var M = gg * K.cpg * (1 + K.purge), L = hh * K.kw * K.kwh, Q = hh * K.mach, F = M + L + Q;
    put('fc', money(F)); put('fm', money(M)); put('fl', money(L)); put('fq', money(Q));
    var on = document.querySelector('[data-pick] li.on'), p = on ? on.getAttribute('data-p') : '10', box = document.querySelector('[data-o="fmsg"]');
    if (p === '10') {
      var res = 17.07 * K.fail / (1 - K.fail), exc = Math.max(0, F - res);
      put('ftxt', exc > 0 ? 'Va al pedido #10: su reserva por fallos (' + money(res) + ') cubre los primeros fallos; el resto baja su ganancia (' + money(exc) + ').'
        : 'Va al pedido #10: su reserva por fallos (' + money(res) + ') cubre este fallo; la ganancia no cambia.');
      box.className = exc > 0 ? 'msg warn' : 'msg ok';
    } else if (p === '9') {
      var r9 = 7.36, ex9 = Math.max(0, F - r9);
      put('ftxt', ex9 > 0 ? 'Va al pedido #9: su reserva por fallos ($7.36) cubre los primeros fallos; el resto baja su ganancia (' + money(ex9) + ').' : 'Va al pedido #9: su reserva por fallos ($7.36) cubre este fallo; la ganancia no cambia.');
      box.className = ex9 > 0 ? 'msg warn' : 'msg ok';
    } else {
      put('ftxt', 'Sin pedido: la pérdida de ' + money(F) + ' resta a la ganancia neta en Reportes hasta que se ligue a un pedido.');
      box.className = 'msg warn';
    }
  }
  if (h && g) { h.addEventListener('input', refresh); g.addEventListener('input', refresh); }
})();
