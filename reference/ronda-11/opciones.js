/* Ronda 11 · solo para ver las maquetas (en el sistema sale de core). El switch y las casillas los maneja filamento.js. */
(function () {
  var num = function (s) { return parseFloat(String(s).replace(/[^0-9.]/g, '')) || 0; };
  var money = function (x) { return '$' + x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var $ = function (r, s) { return r.querySelector(s); };
  var set = function (r, k, t) { var e = $(r, '[data-o="' + k + '"]'); if (e) e.textContent = t; return e; };
  var hm = function (m) { var h = Math.floor(m / 60), r = Math.round(m % 60); return h ? h + ' h' + (r ? ' ' + r + ' min' : '') : r + ' min'; };

  /* Editar grupo: cuántas se eligen y qué usa la opción */
  var g = document.querySelector('[data-x="grp"]');
  if (g) {
    var rule = function () {
      var many = $(g, '[data-seg="cnt"] .on').dataset.v === 'many', req = $(g, '[data-seg="req"] .on').dataset.v === 'req', n = num($(g, '[data-f="n"]').value) || 1;
      $(g, '[data-w="n"]').hidden = !many; $(g, '[data-w="rep"]').hidden = !many;
      set(g, 'g-rule', req ? 'Al vender hay que elegir exactamente ' + (many ? n : 1) + '.' : 'Al vender se puede elegir ' + (many ? 'de 0 a ' + n : 'una o ninguna') + '.');
    };
    g.querySelectorAll('[data-seg="cnt"],[data-seg="req"]').forEach(function (x) { x.addEventListener('pick', rule); });
    g.addEventListener('input', rule); rule();
    $(g, '[data-seg="kind"]').addEventListener('pick', function (e) { ['ins', 'prod', 'none'].forEach(function (k) { $(g, '[data-w="' + k + '"]').hidden = k !== e.detail; }); });
  }

  /* Vender el muñeco: cada línea con o sin base; la base sale de Existencias */
  var vm = document.querySelector('[data-x="vmu"]');
  if (vm) {
    var base = num(vm.dataset.base), pr = num(vm.dataset.price), HAY = 3;
    var drawM = function () {
      var tot = 0, cost = 0, n = 0, b = 0;
      vm.querySelectorAll('[data-line]').forEach(function (li) {
        var o = $(li, '.ui-seg .on'), q = num($(li, '[data-f="q"]').value), p = (pr + num(o.dataset.p)) * q;
        tot += p; cost += (base + num(o.dataset.c)) * q; n += q; if (o.dataset.v === 'si') b += q; set(li, 'lt', money(p));
      });
      set(vm, 'op-tot', money(tot)); set(vm, 'op-c', money(cost)); set(vm, 'op-g', money(tot - cost));
      set(vm, 'op-msg', 'Salen ' + n + ' muñecos' + (b ? ' y ' + b + (b === 1 ? ' base' : ' bases') : '') + ' de Existencias.');
      var w = $(vm, '[data-o="op-warn"]'), sv = document.querySelector('[data-o="save"]');
      w.hidden = b <= HAY; if (b > HAY) w.firstChild.textContent = 'Solo hay ' + HAY + ' bases. Baja la cantidad con base o imprime más bases.';
      if (sv) sv.setAttribute('aria-disabled', b > HAY ? 'true' : 'false');
    };
    vm.addEventListener('input', drawM); vm.querySelectorAll('[data-seg]').forEach(function (x) { x.addEventListener('pick', drawM); }); drawM();
  }

  /* Vender el llavero: 1 llavero y exactamente 3 teclas */
  var vl = document.querySelector('[data-x="vlt"]');
  if (vl) {
    var NM = { neg: 'letra negra', ama: 'amarilla', roj: 'roja' }, need = num(vl.dataset.need);
    var drawL = function () {
      var rows = [].slice.call(vl.querySelectorAll('[data-step]')), tot = 0, parts = [];
      rows.forEach(function (r) { var k = num(set(r, 'n', $(r, '[data-o="n"]').textContent).textContent); tot += k; if (k) parts.push(k + ' ' + NM[r.dataset.step]); });
      rows.forEach(function (r) { var k = num($(r, '[data-o="n"]').textContent);
        $(r, '[data-d="1"]').setAttribute('aria-disabled', tot >= need || k >= num(r.dataset.hay) ? 'true' : 'false');
        $(r, '[data-d="-1"]').setAttribute('aria-disabled', k <= 0 ? 'true' : 'false'); });
      var col = $(vl, '[data-seg="col"] .on'), c = num(vl.dataset.base) + num(col.dataset.c) + tot * num(vl.dataset.tec);
      set(vl, 'tc', 'Elige ' + need + ' · llevas ' + tot);
      set(vl, 'op-c', money(c)); set(vl, 'op-g', money(79 - c));
      var ok = tot === need, sv = document.querySelector('[data-o="save"]'); if (sv) sv.setAttribute('aria-disabled', ok ? 'false' : 'true');
      set(vl, 'op-msg', ok ? 'Sale 1 llavero de teclas, 1 llavero ' + (col.dataset.v === 'cad' ? 'de cadenita' : 'de color') + ' de Insumos y 3 teclas de Existencias (' + parts.join(', ') + ').' : (need - tot === 1 ? 'Falta 1 tecla' : 'Faltan ' + (need - tot) + ' teclas') + ': el llavero lleva ' + need + '.');
    };
    vl.addEventListener('click', function (e) { var b = e.target.closest('[data-d]'); if (!b || b.getAttribute('aria-disabled') === 'true') return; var o = $(b.closest('[data-step]'), '[data-o="n"]'); o.textContent = Math.max(0, num(o.textContent) + (b.dataset.d === '-1' ? -1 : 1)); drawL(); });
    $(vl, '[data-seg="col"]').addEventListener('pick', drawL); drawL();
  }

  /* Placa con varios colores en un renglón */
  var pc = document.querySelector('[data-x="plc"]');
  if (pc) {
    var t = num(pc.dataset.t), prep = num(pc.dataset.prep), gw = num(pc.dataset.gw), gl = num(pc.dataset.gl);
    var drawP = function () {
      var rows = [].slice.call(pc.querySelectorAll('[data-vc]')), n = 0, roll = '', out = '';
      rows.forEach(function (r) { var q = num($(r, '[data-f="vq"]').value), nm = $(r, '.fil-n b').textContent, sw = $(r, 'svg').outerHTML; n += q;
        if (q) { roll += '<li>' + sw + nm + ': ' + (Math.round(q * gl * 10) / 10) + ' g de letra · rollo abierto</li>'; out += '<li>+' + q + ' teclas con letra ' + ({ 'PLA Negro': 'negra', 'PLA Amarillo': 'amarilla', 'PLA Rojo': 'roja' }[nm] || nm) + ' a Existencias.</li>'; } });
      set(pc, 'calc', n + ' × ' + t + ' min · ' + n * gw + ' g blanco + ' + Math.round(n * gl * 10) / 10 + ' g de letra');
      set(pc, 'cnt', n + ' teclas × ' + t + ' min'); set(pc, 'print', hm(n * t)); set(pc, 'calc-t', hm(prep + n * t));
      $(pc, '[data-o="rolls"]').innerHTML = '<li>' + document.querySelector('.pl-f svg').outerHTML + 'PLA Blanco: ' + n * gw + ' g · rollo abierto</li>' + roll;
      $(pc, '[data-o="out"]').innerHTML = out;
    };
    pc.addEventListener('input', drawP);
    $(pc, '[data-seg="vc"]').addEventListener('pick', function (e) { $(pc, '.vc-l').hidden = e.detail !== 'many'; });
    drawP();
  }
})();
