/* Quick Cerebro · ronda 5 · tiempo y gramos del laminador en el artículo de un pedido.
   En el armado del pedido y en «Poner en producción»: abrir y cerrar «Impresión», recalcular al escribir el costo por
   pieza del artículo (docs/04 §2 con lo del laminador repartido entre las piezas que se imprimen), el resumen, el
   material y el tiempo. Si cambia la cantidad que se imprime, lo del laminador se quita con un aviso.
   En el detalle del pedido: las pestañas. Los datos del taller vienen en #lote-data. ES2017, sin innerHTML. */
(function () {
  'use strict';
  var src = document.getElementById('lote-data');
  if (!src) return;
  var D = JSON.parse(src.textContent);
  var S = D.s, PR = D.pr;

  // ---------- formatos (los mismos que el generador)
  function rhalf(x) { return Math.floor(x + 0.5); }
  function commas(s) { var p = s.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); return p.join('.'); }
  function money(x, cents) {
    var a = Math.abs(x);
    return (x < 0 ? '−$' : '$') + (cents === false ? commas(String(rhalf(a))) : commas(a.toFixed(2)));
  }
  function grams(g, d) {
    var s = commas(g.toFixed(d === undefined ? 1 : d));
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s + ' g';
  }
  function dur(minutes) {
    var t = rhalf(minutes), h = Math.floor(t / 60), m = t % 60;
    if (h && m) return h + ' h ' + m + ' min';
    return h ? h + ' h' : m + ' min';
  }
  function num(v) { var n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
  function sum(o) { var t = 0; for (var k in o) t += o[k]; return t; }
  function out(root, name) { return root.querySelectorAll('[data-o="' + name + '"]'); }
  function put(root, name, text) { var l = out(root, name); for (var i = 0; i < l.length; i++) l[i].textContent = text; }

  // ---------- regla: costo de una pieza (M + L + Q + E, más la reserva por fallos)
  function cost(minutes, g, extras) {
    var h = minutes / 60, M = 0;
    for (var k in g) M += g[k] * D.fil[k].cpg * (1 + S.purge / 100);
    var L = h * PR.kw * S.kwh, Q = h * PR.qh;
    var sub = M + L + Q + extras;
    var total = sub / (1 - S.fail / 100);
    return { M: M, L: L, Q: Q, E: extras, lm: L + Q, F: total - sub, total: total };
  }

  // ---------- un bloque «Impresión»: lo calculado con la pieza y, si está abierto, lo del laminador
  function readLote(block, p, n) {
    var x = block.querySelector('[data-x]'), st = block.querySelector('[data-s]');
    var calc = { min: p.min * n, g: {} };
    for (var k in p.g) calc.g[k] = p.g[k] * n;
    var one = cost(p.min, p.g, p.e);
    var r = { n: n, calc: calc, one: one, on: (!x.hidden || !st.hidden) && n > 0, use: calc, each: one, per: { min: p.min, g: p.g } };
    if (r.on) {
      var h = num(x.querySelector('[data-f="h"]').value), m = num(x.querySelector('[data-f="m"]').value);
      var lote = { min: h * 60 + m, g: {} };
      var gi = x.querySelectorAll('[data-f="g"]');
      for (var i = 0; i < gi.length; i++) lote.g[gi[i].getAttribute('data-k')] = Math.max(0, num(gi[i].value));
      var bad = lote.min <= 0;
      x.querySelector('.hm').classList.toggle('bad', bad);
      if (bad) lote.min = calc.min;
      r.use = lote;
      r.per = { min: lote.min / n, g: {} };
      for (var k2 in lote.g) r.per.g[k2] = lote.g[k2] / n;
      r.each = cost(r.per.min, r.per.g, p.e);
    }
    return r;
  }
  function paintLote(block, r) {
    block.hidden = r.n <= 0;
    put(block, 'n', String(r.n));
    put(block, 'nw', r.n === 1 ? 'pieza' : 'piezas');
    put(block, 'grp', r.n === 1 ? 'La pieza' : 'Las ' + r.n + ' piezas');
    put(block, 'c-sum', dur(r.calc.min) + ' · ' + grams(sum(r.calc.g)));
    put(block, 'c-time', dur(r.calc.min));
    for (var k in r.calc.g) put(block, 'c-g-' + k, grams(r.calc.g[k]));
    ['M', 'L', 'Q', 'E', 'F'].forEach(function (k) { put(block, 'c-' + k, money(r.one[k])); put(block, 'l-' + k, money(r.each[k])); });
    put(block, 'c-cost', money(r.one.total));
    put(block, 'l-per', dur(r.per.min) + ' · ' + grams(sum(r.per.g), 2));
    put(block, 'l-cost', money(r.each.total));
    if (r.on) put(block, 'l-sum', dur(r.use.min) + ' · ' + grams(sum(r.use.g)));
  }
  function isOn(block) { return !block.querySelector('[data-x]').hidden || !block.querySelector('[data-s]').hidden; }
  // «Cambiar»: abre lo del laminador con lo que ya tenía
  function change(block) {
    block.querySelector('[data-s]').hidden = true;
    block.querySelector('[data-x]').hidden = false;
    block.querySelector('[data-x] [data-f="h"]').focus();
  }
  // abrir con lo calculado («Poner los del laminador») o volver a lo de la pieza
  function setOpen(block, open, p, n) {
    var x = block.querySelector('[data-x]'), c = block.querySelector('[data-c]');
    block.querySelector('[data-s]').hidden = true;
    if (open) {
      var t = rhalf(p.min * n);
      x.querySelector('[data-f="h"]').value = String(Math.floor(t / 60));
      x.querySelector('[data-f="m"]').value = String(t % 60);
      var gi = x.querySelectorAll('[data-f="g"]');
      for (var i = 0; i < gi.length; i++) gi[i].value = String(Math.round(p.g[gi[i].getAttribute('data-k')] * n * 10) / 10);
    }
    x.hidden = !open;
    c.hidden = open;
    if (open) { block.querySelector('[data-o="notice"]').hidden = true; x.querySelector('[data-f="h"]').focus(); }
  }

  // ---------- armado del pedido
  var bld = document.querySelector('[data-bld]');
  if (bld) {
    var lines = bld.querySelectorAll('[data-line]');
    var state = [];
    for (var i = 0; i < lines.length; i++) state.push({ n: null });

    var where = function (el, stock, n) {
      while (el.firstChild) el.removeChild(el.firstChild);
      [[stock, 's', 'Existencias'], [n, 'p', 'Por imprimir']].forEach(function (w) {
        if (!w[0]) return;
        var s = document.createElement('span'), b = document.createElement('i');
        s.className = 'wp ' + w[1]; b.className = 'ui-num'; b.textContent = String(w[0]);
        s.appendChild(b); s.appendChild(document.createTextNode(w[2])); el.appendChild(s);
      });
    };

    var refresh = function () {
      var total = 0, costT = 0, listT = 0, pieces = 0, nStock = 0, nPrint = 0, mins = 0, need = {}, loteNames = [];
      for (var k in D.fil) need[k] = 0;
      for (var i = 0; i < lines.length; i++) {
        var ln = lines[i], p = D.prod[ln.getAttribute('data-p')];
        var qIn = ln.querySelector('[data-f="qty"]'), prIn = ln.querySelector('[data-f="price"]'), stIn = ln.querySelector('[data-f="stock"]');
        var qty = Math.max(1, rhalf(num(qIn.value)));
        var price = Math.max(0, num(prIn.value));
        var stock = Math.min(Math.max(0, rhalf(num(stIn.value))), p.free, qty);
        var n = qty - stock;
        var block = ln.querySelector('[data-lote]');
        // si cambió lo que se imprime, lo del laminador ya no vale
        if (state[i].n !== null && state[i].n !== n && isOn(block)) {
          setOpen(block, false, p, n);
          var nt = block.querySelector('[data-o="notice"]');
          nt.textContent = 'Las piezas por imprimir cambiaron de ' + state[i].n + ' a ' + n + ': se quitaron el tiempo y los gramos del laminador.';
          nt.hidden = false;
        }
        state[i].n = n;
        var r = readLote(block, p, n);
        paintLote(block, r);
        var unit = (stock * r.one.total + n * r.each.total) / qty;
        put(ln, 'total', money(qty * price));
        put(ln, 'sx-qty', String(qty));
        put(ln, 'sx-price', money(price, false));
        where(out(ln, 'where')[0], stock, n);
        var f = 'Lista ' + money(p.list, false);
        if (price < p.list) f += ' (descuento ' + rhalf((1 - price / p.list) * 100) + '%)';
        var gain = price - unit;
        f += ' · ' + (gain >= 0 ? 'ganancia' : 'pérdida') + ' ' + money(Math.abs(gain)) + ' por pieza';
        put(ln, 'foot', f);
        total += qty * price; costT += qty * unit; listT += qty * p.list; pieces += qty; nStock += stock; nPrint += n;
        if (n > 0) {
          mins += r.use.min;
          for (var g in r.use.g) need[g] += r.use.g[g] * (1 + S.purge / 100);
          if (r.on) loteNames.push(p.name);
        }
      }
      var supT = 0, sups = bld.querySelectorAll('[data-sup]');
      for (var q = 0; q < sups.length; q++) {
        var sd = D.sup[sups[q].getAttribute('data-sup')];
        var sq = Math.max(0, Math.min(100000, Math.round(num(sups[q].querySelector('[data-f="sq"]').value) * 100) / 100));
        supT += sq * sd.cost;
        put(sups[q], 'sup-t', money(sq * sd.cost));
        var sl = sd.avail - sq;
        put(sups[q], 'sup-left', sl >= 0 ? 'quedan ' + sl : 'faltan ' + (-sl));
      }
      costT += supT;
      put(bld, 's-sup', 'Incluye insumos del pedido: ' + money(supT));
      var profit = total - costT, floor = Math.ceil(costT / (1 - S.minm / 100));
      put(bld, 's-total', commas(String(rhalf(total))));
      put(bld, 's-total2', money(total, false));
      put(bld, 's-sum', money(total));
      put(bld, 'ref-0', money(listT, false) + ' · sin descuento');
      [5, 10, 15].forEach(function (d, j) { put(bld, 'ref-' + (j + 1), money(rhalf(listT * (1 - d / 100)), false)); });
      put(bld, 'floor', money(floor, false));
      put(bld, 's-cost', money(costT));
      put(bld, 's-cost-sub', pieces + ' ' + (pieces === 1 ? 'pieza' : 'piezas') + ' en ' + lines.length + ' ' + (lines.length === 1 ? 'línea' : 'líneas'));
      put(bld, 's-profit', money(profit));
      put(bld, 's-profit2', money(profit, false));
      put(bld, 's-pct', (total > 0 ? (profit / total * 100).toFixed(1) : '0.0') + '% de lo cobrado');
      put(bld, 's-owed', money(Math.max(0, total - D.paid)));
      put(bld, 's-stock', String(nStock));
      put(bld, 's-print', String(nPrint));
      var wb = out(bld, 'wb-s')[0];
      if (wb) wb.setAttribute('width', (nStock + nPrint ? nStock / (nStock + nPrint) * 100 : 0) + '%');
      put(bld, 's-hours', nPrint ? dur(mins) + ' de impresión' : 'Sin impresión');
      var lt = out(bld, 's-lote')[0];
      lt.hidden = !loteNames.length;
      put(bld, 's-lote-t', loteNames.join(' y ') + ': tiempo y gramos del laminador.');
      for (var k3 in D.fil) {
        put(bld, 'm-' + k3, grams(need[k3]));
        var left = D.fil[k3].avail - need[k3];
        put(bld, 'ml-' + k3, left >= 0 ? 'quedan ' + grams(left) : 'faltan ' + grams(-left));
      }
      var msg = out(bld, 's-msg')[0], txt;
      if (total < costT) { msg.className = 'msg bad'; txt = 'El total es menor que el costo: pérdida de ' + money(costT - total, false) + '.'; }
      else if (total < floor) { msg.className = 'msg warn'; txt = 'Total debajo del precio mínimo (' + money(floor, false) + '): si una impresión falla, la ganancia es casi nula.'; }
      else { msg.className = 'msg ok'; txt = 'Ganancia de ' + money(profit, false) + ' (' + (profit / costT).toFixed(1) + ' veces el costo).'; }
      put(bld, 's-msg-t', txt);
    };

    bld.addEventListener('input', function (e) {
      var f = e.target.getAttribute('data-f');
      if (f === 'h' || f === 'm' || f === 'g' || f === 'price' || f === 'sq') refresh();
    });
    bld.addEventListener('change', function (e) {
      var f = e.target.getAttribute('data-f');
      if (f === 'qty' || f === 'stock') refresh();
    });
    bld.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!b) return;
      var ln = b.closest('[data-line]'), p = D.prod[ln.getAttribute('data-p')];
      var act = b.getAttribute('data-act');
      if (act === 'list') { ln.querySelector('[data-f="price"]').value = String(p.list); refresh(); return; }
      var block = ln.querySelector('[data-lote]');
      var i = Array.prototype.indexOf.call(lines, ln);
      if (act === 'change') { change(block); refresh(); return; }
      setOpen(block, act === 'edit', p, state[i].n);
      if (act === 'reset') block.querySelector('[data-act="edit"]').focus();
      refresh();
    });
    refresh();
  }

  // ---------- Poner en producción: cada artículo con su tiempo, sus gramos y los rollos
  var dlg = document.querySelector('.dlg');
  var jobs = dlg ? dlg.querySelectorAll('[data-job]') : [];
  if (jobs.length) {
    var refreshD = function () {
      var left = {}, need = {}, mins = 0;
      for (var k in D.fil) { left[k] = D.fil[k].rolls.map(function (r) { return [r[0], r[2]]; }); need[k] = 0; }
      for (var i = 0; i < jobs.length; i++) {
        var job = jobs[i], pk = job.getAttribute('data-p'), p = D.prod[pk], n = Number(job.getAttribute('data-n'));
        var block = job.querySelector('[data-lote]');
        var r = readLote(block, p, n);
        paintLote(block, r);
        put(job, 'j-time', dur(r.use.min));
        var pl = dlg.querySelector('[data-plan="' + pk + '"] [data-o="p-time"]');
        if (pl) pl.textContent = dur(r.use.min);
        mins += r.use.min;
        for (var g in r.use.g) {
          var nd = r.use.g[g] * (1 + S.purge / 100), rest = nd;
          need[g] += nd;
          put(job, 'j-g-' + g, grams(r.use.g[g]) + ' + ' + S.purge + '% de purga = ' + grams(nd));
          var ul = job.querySelector('ul[data-k="' + g + '"]');
          left[g].forEach(function (roll) {
            var take = Math.min(roll[1], Math.max(0, rest)), before = roll[1];
            roll[1] -= take; rest -= take;
            var li = ul ? ul.querySelector('[data-roll="' + roll[0] + '"]') : null;
            if (!li) return;
            li.hidden = take <= 1e-9;
            var a = li.querySelector('.pk-a');
            a.firstChild.nodeValue = grams(before) + ' → ';
            a.querySelector('b').textContent = grams(roll[1]);
            li.querySelector('.take').textContent = '−' + grams(take);
            li.querySelector('.pk-b .ui-meta').textContent = roll[1] <= 0.05 ? 'se termina' : 'sigue con este';
          });
        }
      }
      for (var k2 in D.fil) {
        put(dlg, 'd-' + k2, grams(need[k2]));
        var l2 = D.fil[k2].avail - need[k2];
        put(dlg, 'dl-' + k2, l2 >= 0 ? 'quedan ' + grams(l2) : 'faltan ' + grams(-l2));
      }
      put(dlg, 'd-hours', dur(mins));
    };
    dlg.addEventListener('input', function (e) { if (e.target.getAttribute('data-f')) refreshD(); });
    dlg.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!b) return;
      var job = b.closest('[data-job]'), p = D.prod[job.getAttribute('data-p')];
      var block = job.querySelector('[data-lote]');
      if (b.getAttribute('data-act') === 'change') { change(block); refreshD(); return; }
      setOpen(block, b.getAttribute('data-act') === 'edit', p, Number(job.getAttribute('data-n')));
      if (b.getAttribute('data-act') === 'reset') block.querySelector('[data-act="edit"]').focus();
      refreshD();
    });
    refreshD();
  }

  // ---------- detalle del pedido: pestañas
  var tabs = document.querySelectorAll('.det-main [data-to]');
  for (var t = 0; t < tabs.length; t++) {
    tabs[t].addEventListener('click', function () {
      var to = this.getAttribute('data-to');
      for (var j = 0; j < tabs.length; j++) tabs[j].setAttribute('aria-selected', String(tabs[j] === this));
      var ps = document.querySelectorAll('.det-main [data-tab]');
      for (var q = 0; q < ps.length; q++) ps[q].hidden = ps[q].getAttribute('data-tab') !== to;
    });
  }
})();
