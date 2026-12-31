/* ============================================================
   js/charts.js — собственные SVG-графики (без библиотек)
   ------------------------------------------------------------
   Работает локально, без интернета. Рисует:
   • lineChart — линии с плавной кривой, тултипом и перекрестием
   • barChart  — тонкие бары с закруглённым верхом и тултипом
   Правила оформления по скиллу dataviz: тонкие линии 2px,
   сдержанная сетка, тултипы по умолчанию, одна шкала на ось.
============================================================ */

/* ---------- Форматирование значений (ru-RU) ---------- */
window.fmtNum = function (n) {
  return Math.round(n).toLocaleString('ru-RU');
};
/* 2413800 → «2,41 млн ₽»; 978400 → «978 400 ₽» */
window.fmtMoney = function (n, full) {
  if (full) return fmtNum(n) + ' ₽';
  var abs = Math.abs(n);
  if (abs >= 1e6) return (n / 1e6).toFixed(2).replace('.', ',') + ' млн ₽';
  if (abs >= 1e5) return fmtNum(n) + ' ₽';
  return fmtNum(n) + ' ₽';
};
window.fmtPercent = function (n) {
  /* Округляем до 2 знаков, чтобы при анимации счётчиков не мелькали длинные десятичные «хвосты» */
  var r = Math.round(n * 100) / 100;
  return String(r).replace('.', ',') + '%';
};

/* ---------- Общий тултип ---------- */
var tip = null;
function tipShow(html, x, y) {
  tip = tip || document.getElementById('chartTooltip');
  if (!tip) return;
  tip.innerHTML = html;
  tip.classList.add('show');
  var w = tip.offsetWidth, h = tip.offsetHeight;
  var px = Math.min(Math.max(x + 14, 8), window.innerWidth - w - 8);
  var py = (y - h - 12 < 8) ? y + 18 : y - h - 12;
  tip.style.left = px + 'px';
  tip.style.top = py + 'px';
}
function tipHide() {
  if (tip) tip.classList.remove('show');
}

/* ---------- Помощники SVG ---------- */
var SVG_NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs, parent) {
  var node = document.createElementNS(SVG_NS, tag);
  for (var k in attrs) node.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(node);
  return node;
}
/* «Хорошие» деления оси Y */
function niceCeil(v) {
  if (v <= 0) return 1;
  var exp = Math.pow(10, Math.floor(Math.log10(v)));
  var f = v / exp;
  var nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nf * exp;
}
/* Короткая подпись величины: 2413800 → 2,4 млн */
function shortVal(v) {
  var abs = Math.abs(v);
  if (abs >= 1e6) return (v / 1e6).toFixed(1).replace('.', ',').replace(',0', '') + ' млн';
  if (abs >= 1e3) return Math.round(v / 1e3) + ' тыс';
  return String(Math.round(v));
}
/* Сглаженная кривая через точки (Catmull-Rom → Безье) */
function smoothPath(pts) {
  if (pts.length < 2) return '';
  var d = 'M' + pts[0].x + ',' + pts[0].y;
  for (var i = 0; i < pts.length - 1; i++) {
    var p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    var c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
    var c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
    d += ' C' + c1x.toFixed(1) + ',' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ',' + c2y.toFixed(1) + ' ' + p2.x + ',' + p2.y;
  }
  return d;
}

/* Цвета графиков — согласованы с css/style.css (палитра проверена валидатором) */
var C = {
  series: '#7C3AED',   /* фиолетовый — основной ряд (факт) */
  ref:    '#8B87A6',   /* нейтраль — опорная линия плана */
  accent: '#F97316',   /* оранжевый — прогноз / цели (ряд с метками-подписями) */
  grid:   'rgba(22,18,58,.08)',
  label:  '#8B87A6'
};

/* ============================================================
   lineChart(host, {
     labels: ['1 ноя', ...],
     series: [
       { points:[v,...], color, dash:'none'|'dash'|'dot', area:true, name:'Факт',
         forecastFrom: 26 (необяз.) — точки с этого индекса рисуются отдельной линией }
     ]
   })
============================================================ */
function lineChart(host, opts) {
  host.innerHTML = '';
  var W = Math.max(320, host.clientWidth || 640);
  var H = (opts.height || 260);
  var M = { l: 58, r: 18, t: 14, b: 28 };
  var iw = W - M.l - M.r, ih = H - M.t - M.b;
  var labels = opts.labels || [];
  var n = labels.length;

  /* границы по всем рядам (null-точки пропускаются — разрыв ряда) */
  var yMax = 0;
  opts.series.forEach(function (s) { s.points.forEach(function (v) { if (v != null && v > yMax) yMax = v; }); });
  yMax = niceCeil(yMax * 1.06);

  var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img' }, null);
  svg.style.maxWidth = '100%';
  if (opts.ariaLabel) svg.setAttribute('aria-label', opts.ariaLabel);

  /* сетка + подписи Y */
  for (var t = 0; t <= 4; t++) {
    var yv = yMax * t / 4;
    var y = M.t + ih - ih * t / 4;
    el('line', { x1: M.l, y1: y, x2: W - M.r, y2: y, stroke: C.grid, 'stroke-width': 1 }, svg);
    var txt = el('text', { x: M.l - 8, y: y + 4, 'text-anchor': 'end', 'font-size': 11, fill: C.label }, svg);
    txt.textContent = shortVal(yv);
  }
  /* подписи X — примерно 6 штук */
  var step = Math.max(1, Math.round(n / 6));
  for (var i = 0; i < n; i += step) {
    var tx = M.l + iw * (n === 1 ? 0.5 : i / (n - 1));
    var tx2 = el('text', { x: tx, y: H - 8, 'text-anchor': 'middle', 'font-size': 11, fill: C.label }, svg);
    tx2.textContent = labels[i];
  }

  var uid = 'g' + Math.floor(Math.random() * 1e6);
  var defs = el('defs', {}, svg);
  var grad = el('linearGradient', { id: uid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  el('stop', { offset: '0%', 'stop-color': C.series, 'stop-opacity': .18 }, grad);
  el('stop', { offset: '100%', 'stop-color': C.series, 'stop-opacity': 0 }, grad);

  function xAt(i) { return M.l + iw * (n === 1 ? 0.5 : i / (n - 1)); }
  function yAt(v) { return M.t + ih - ih * v / yMax; }

  var drawn = [];
  opts.series.forEach(function (s, si) {
    var dash = s.dash === 'dash' ? '7 5' : s.dash === 'dot' ? '3 5' : 'none';
    var color = s.color || C.series;

    /* Разбиваем ряд на непрерывные отрезки (null = разрыв, напр. факт обрывается сегодня) */
    var runs = [], cur = [];
    s.points.forEach(function (v, i) {
      if (v == null) { if (cur.length) { runs.push(cur); cur = []; } }
      else cur.push({ x: xAt(i), y: yAt(v), v: v, i: i });
    });
    if (cur.length) runs.push(cur);

    var byIndex = {};
    runs.forEach(function (pts) {
      pts.forEach(function (p) { byIndex[p.i] = p; });

      if (s.area) {
        var area = 'M' + pts[0].x + ',' + yAt(0) + ' L' + pts.map(function (p) { return p.x + ',' + p.y; }).join(' L') + ' L' + pts[pts.length - 1].x + ',' + yAt(0) + ' Z';
        el('path', { d: area, fill: 'url(#' + uid + ')' }, svg);
      }
      var path = el('path', { d: smoothPath(pts), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linecap': 'round' }, svg);
      if (dash !== 'none') path.setAttribute('stroke-dasharray', dash);
      /* Анимация: линия «прорисовывается» (только сплошные основные ряды) */
      if (dash === 'none' && !s.noAnim) {
        try {
          var len = path.getTotalLength();
          path.style.strokeDasharray = len;
          path.style.strokeDashoffset = len;
          path.style.transition = 'stroke-dashoffset 1.1s cubic-bezier(.4,0,.2,1)';
          requestAnimationFrame(function () { path.style.strokeDashoffset = '0'; });
        } catch (e) { /* getTotalLength может не работать до вставки в DOM */ }
      }
    });
    drawn.push({ byIndex: byIndex, color: color, name: s.name });
  });

  /* Слой наведения: перекрестие + тултип (правило dataviz: hover по умолчанию) */
  var cross = el('line', { x1: 0, y1: M.t, x2: 0, y2: M.t + ih, stroke: 'rgba(22,18,58,.25)', 'stroke-width': 1, 'stroke-dasharray': '3 3', opacity: 0 }, svg);
  var dots = drawn.map(function (s) {
    return el('circle', { r: 4, fill: s.color, stroke: '#fff', 'stroke-width': 2, opacity: 0, cx: 0, cy: 0 }, svg);
  });
  var hover = el('rect', { x: M.l, y: M.t, width: iw, height: ih, fill: 'transparent' }, svg);
  hover.addEventListener('mousemove', function (ev) {
    var r = svg.getBoundingClientRect();
    var mx = (ev.clientX - r.left) * (W / r.width) - M.l;
    var i = Math.max(0, Math.min(n - 1, Math.round(mx / iw * (n - 1))));
    cross.setAttribute('x1', xAt(i)); cross.setAttribute('x2', xAt(i)); cross.setAttribute('opacity', 1);
    var html = '<b>' + labels[i] + '</b>';
    drawn.forEach(function (s, si) {
      var p = s.byIndex[i];
      if (p) {
        dots[si].setAttribute('cx', xAt(i));
        dots[si].setAttribute('cy', p.y);
        dots[si].setAttribute('opacity', 1);
      } else {
        dots[si].setAttribute('opacity', 0);
      }
      if (p && s.name !== 'План') html += s.name + ': ' + fmtMoney(p.v) + '<br>';
    });
    tipShow(html, ev.clientX, ev.clientY);
  });
  hover.addEventListener('mouseleave', function () {
    cross.setAttribute('opacity', 0);
    dots.forEach(function (d) { d.setAttribute('opacity', 0); });
    tipHide();
  });

  host.appendChild(svg);
}

/* ============================================================
   barChart(host, {
     labels: [...], values: [...],
     color, target:{value, label} — целевая линия,
     valueFmt: fn(v) — подпись в тултипе
   })
============================================================ */
function barChart(host, opts) {
  host.innerHTML = '';
  var W = Math.max(320, host.clientWidth || 640);
  var H = (opts.height || 240);
  var M = { l: 58, r: 18, t: 14, b: 28 };
  var iw = W - M.l - M.r, ih = H - M.t - M.b;
  var labels = opts.labels || [], values = opts.values || [];
  var n = values.length;
  var yMax = niceCeil(Math.max.apply(null, values) * 1.1);

  var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img' }, null);
  svg.style.maxWidth = '100%';
  if (opts.ariaLabel) svg.setAttribute('aria-label', opts.ariaLabel);

  for (var t = 0; t <= 3; t++) {
    var y = M.t + ih - ih * t / 3;
    el('line', { x1: M.l, y1: y, x2: W - M.r, y2: y, stroke: C.grid, 'stroke-width': 1 }, svg);
    var txt = el('text', { x: M.l - 8, y: y + 4, 'text-anchor': 'end', 'font-size': 11, fill: C.label }, svg);
    txt.textContent = shortVal(yMax * t / 3);
  }
  var step = Math.max(1, Math.round(n / 6));
  for (var i = 0; i < n; i += step) {
    var tx = M.l + iw * (i + 0.5) / n;
    var tx2 = el('text', { x: tx, y: H - 8, 'text-anchor': 'middle', 'font-size': 11, fill: C.label }, svg);
    tx2.textContent = labels[i];
  }

  /* Целевая линия (пунктир, оранжевый) */
  if (opts.target) {
    var ty = M.t + ih - ih * opts.target.value / yMax;
    el('line', { x1: M.l, y1: ty, x2: W - M.r, y2: ty, stroke: C.accent, 'stroke-width': 1.5, 'stroke-dasharray': '6 5' }, svg);
    var tl = el('text', { x: W - M.r, y: ty - 5, 'text-anchor': 'end', 'font-size': 11, fill: C.accent, 'font-weight': 600 }, svg);
    tl.textContent = opts.target.label;
  }

  var slot = iw / n;
  var bw = Math.min(14, slot * 0.55);
  var hoverX = el('rect', { x: 0, y: M.t, width: slot, height: ih, fill: 'rgba(124,58,237,.06)', opacity: 0 }, svg);

  values.forEach(function (v, i) {
    var x = M.l + slot * (i + 0.5) - bw / 2;
    var yTop = M.t + ih - ih * v / yMax;
    var r = Math.min(4, bw / 2);
    /* Бары: тонкие, скруглён только верх (по дата-виз правилам) */
    var d = 'M' + x + ',' + (M.t + ih) +
            ' L' + x + ',' + (yTop + r) +
            ' Q' + x + ',' + yTop + ' ' + (x + r) + ',' + yTop +
            ' L' + (x + bw - r) + ',' + yTop +
            ' Q' + (x + bw) + ',' + yTop + ' ' + (x + bw) + ',' + (yTop + r) +
            ' L' + (x + bw) + ',' + (M.t + ih) + ' Z';
    el('path', { d: d, fill: opts.color || C.series, opacity: .92 }, svg);
  });

  hoverX.setAttribute('y', M.t);
  hoverX.setAttribute('height', ih);

  /* Наведение по всей колонке: подсветка + тултип */
  values.forEach(function (v, i) {
    var zone = el('rect', { x: M.l + slot * i, y: M.t, width: slot, height: ih, fill: 'transparent' }, svg);
    zone.addEventListener('mousemove', function (ev) {
      hoverX.setAttribute('x', M.l + slot * i);
      hoverX.setAttribute('opacity', 1);
      tipShow('<b>' + labels[i] + '</b>' + (opts.tooltipName || 'Значение') + ': ' +
        (opts.valueFmt ? opts.valueFmt(v) : fmtNum(v)), ev.clientX, ev.clientY);
    });
    zone.addEventListener('mouseleave', function () {
      hoverX.setAttribute('opacity', 0);
      tipHide();
    });
  });

  host.appendChild(svg);
}
