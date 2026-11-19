/* Quick Cerebro · ronda 5 · Insumos. ES2017, sin innerHTML.
   «Se usa en» y la razón del ajuste se eligen con un toque; el ajuste calcula la diferencia al escribir lo que hay. */
(function () {
  'use strict';
  function num(v) { var n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
  function pick(group, attr) {
    group.addEventListener('click', function (e) {
      var b = e.target.closest('[' + attr + ']');
      if (!b || !group.contains(b)) return;
      var all = group.querySelectorAll('[' + attr + ']');
      for (var i = 0; i < all.length; i++) { all[i].classList.remove('on'); all[i].setAttribute('aria-pressed', 'false'); }
      b.classList.add('on'); b.setAttribute('aria-pressed', 'true');
    });
  }
  var g = document.querySelectorAll('.opts, .rsn');
  for (var i = 0; i < g.length; i++) pick(g[i], g[i].classList.contains('opts') ? 'data-opt' : 'data-rsn');

  var cnt = document.querySelector('[data-f="count"]');
  if (cnt) {
    var sys = parseFloat(document.querySelector('[data-o="sys"]').getAttribute('data-v'));
    var box = document.querySelector('[data-o="diff-box"]'), out = document.querySelector('[data-o="diff"]'), save = document.querySelector('[data-o="save"]');
    var word = function (n) { return n === 1 ? 'frasco' : 'frascos'; };
    var update = function () {
      var now = Math.max(0, Math.round(num(cnt.value) * 100) / 100), d = Math.round((now - sys) * 100) / 100;
      if (d === 0) { box.className = 'msg'; out.textContent = 'No hay diferencia: no se registra ningún ajuste.'; save.setAttribute('aria-disabled', 'true'); return; }
      save.removeAttribute('aria-disabled');
      box.className = d < 0 ? 'msg warn' : 'msg';
      out.textContent = (d < 0 ? 'Faltan ' : 'Sobran ') + Math.abs(d) + ' ' + word(Math.abs(d)) + ': la existencia queda en ' + now + '.';
    };
    cnt.addEventListener('input', update);
  }
})();
