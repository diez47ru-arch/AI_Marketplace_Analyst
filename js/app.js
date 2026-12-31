/* ============================================================
   js/app.js — интерактив демо-панели и страницы
   ------------------------------------------------------------
   Отвечает за: вкладки демо-панели, переключение магазина/
   маркетплейса/периода, таблицы, фильтры, воронку, план-факт,
   ИИ-рекомендации, счётчики-KPI, форму заявки, меню, анимации.
   Данные берутся ТОЛЬКО из js/data.js (тестовые).
============================================================ */

/* Тестовый режим ?screenshot=1 включается ПЕРВЫМ — до первой отрисовки,
   чтобы счётчики и анимации не стартовали. Обычных посетителей не касается. */
if (new URLSearchParams(location.search).has('screenshot')) {
  document.documentElement.classList.add('fx-off');
}

/* ---------- Состояние панели ---------- */
var state = {
  store: 'alpha',          /* alpha | beta | gamma */
  market: 'ozon',          /* ozon (работает) | wb (в планах) */
  period: 30,              /* 7 | 30 дней */
  tab: 'overview',
  productFilter: 'all',
  productSort: { key: null, dir: 'desc' },
  funnelSku: null
};

/* Текущий набор тестовых данных */
function ds() {
  return DEMO_DATA[state.store].ozon;
}

/* Анимированный счётчик чисел (ru-формат) */
function animateNumber(el, to, format, ms) {
  var from = 0, t0 = performance.now(), dur = ms || 800;
  /* Мгновенно: при reduced-motion или в тестовом режиме скриншотов */
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.classList.contains('fx-off')) {
    el.textContent = format(to);
    return;
  }
  function frame(t) {
    var k = Math.min(1, (t - t0) / dur);
    var eased = 1 - Math.pow(1 - k, 3);
    el.textContent = format(from + (to - from) * eased);
    if (k < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/* ============================================================
   ВКЛАДКИ ДЕМО-ПАНЕЛИ
============================================================ */
var tabRenderers = {
  overview: renderOverview,
  products: renderProducts,
  ads: renderAds,
  funnel: renderFunnel,
  stock: renderStock,
  planfact: renderPlanfact,
  ai: renderAi
};

function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll('.pnav-btn').forEach(function (b) {
    var on = b.dataset.tab === tab;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  document.querySelectorAll('.ppage').forEach(function (p) {
    var on = p.id === 'tab-' + tab;
    p.classList.toggle('is-active', on);
    if (on) p.removeAttribute('hidden'); else p.setAttribute('hidden', '');
  });
  tabRenderers[tab]();
}

/* ============================================================
   ВКЛАДКА «ОБЗОР»
============================================================ */
function renderOverview() {
  var d = ds(), o = d.overview;

  /* Период подписи */
  document.getElementById('ovPeriodLabel').textContent =
    state.period === 7 ? '24–30 ноября (последние 7 дней)' : '1–30 ноября';

  /* KPI-карточки */
  var row = document.getElementById('kpiRow');
  row.innerHTML = '';
  o.kpis.forEach(function (k) {
    var card = document.createElement('div');
    card.className = 'kpi-card';
    var fmt = k.format === 'money' ? function (v) { return fmtMoney(v); }
             : k.format === 'percent' ? fmtPercent : fmtNum;
    var cls = (k.id === 'drr') ? (k.delta < 0 ? 'up' : 'down') : (k.delta < 0 ? 'down' : 'up');
    card.innerHTML =
      '<span class="kpi-label"><svg class="i" aria-hidden="true"><use href="#' + k.ico + '"/></svg>' +
      k.label + (k.hint ? ' <small style="color:inherit">· ' + k.hint + '</small>' : '') + '</span>' +
      '<span class="kpi-value">—</span>' +
      '<span class="kpi-delta ' + cls + '">' + deltaText(k) + '</span>';
    row.appendChild(card);
    animateNumber(card.querySelector('.kpi-value'), k.value, fmt, 900);
  });

  /* График выручки (за выбранный период) */
  var series = o.revenueSeries.slice(-state.period);
  var labels = DEMO_DAYS.slice(-state.period);
  var avg7 = series.slice(-7).reduce(function (a, b) { return a + b; }, 0) / 7;
  var avg7prev = series.slice(-14, -7).reduce(function (a, b) { return a + b; }, 0) / 7;
  var growth = avg7prev ? ((avg7 - avg7prev) / avg7prev * 100) : 0;
  var deltaPill = document.getElementById('ovRevDelta');
  var isUp = growth >= 0;
  deltaPill.textContent = (isUp ? '↑ +' : '↓ −') + Math.abs(growth).toFixed(1).replace('.', ',') + '%';
  deltaPill.className = 'pill ' + (isUp ? 'pill-up' : 'pill-down');
  lineChart(document.getElementById('revenueChart'), {
    labels: labels,
    series: [{ points: series, name: 'Выручка (тестовые данные)', area: true }],
    height: 250,
    ariaLabel: 'График выручки за ' + state.period + ' дней, тестовые данные'
  });
  document.getElementById('ovRevNote').textContent =
    'Средняя выручка за день: ' + fmtMoney(avg7) + '. Все показатели — тестовые.';

  document.getElementById('ovAiText').textContent = o.aiBanner.text;
  /* Клик по баннеру → вкладка «Рекомендации ИИ» (переход без якорного скролла) */
  document.getElementById('ovAiBanner').onclick = function (e) {
    e.preventDefault();
    switchTab('ai');
  };
}

function deltaText(k) {
  var sign = k.delta > 0 ? '+' : (k.delta === 0 ? '' : '−');
  var v = Math.abs(k.delta).toString().replace('.', ',');
  var unit = k.format === 'percent' ? ' п.п.' : '%';
  return sign + v + unit + ' к прошлому периоду';
}

/* ============================================================
   ВКЛАДКА «ТОВАРЫ И МАРЖА»
============================================================ */
function productClass(p) {
  if (p.margin >= 15) return 'good';
  if (p.margin >= 0) return 'low';
  return 'bad';
}
function renderProducts() {
  var d = ds();
  var rows = d.products.slice();

  /* Фильтр по маржинальности */
  var cls = { good: [], low: [], bad: [] };
  rows.forEach(function (p) { cls[productClass(p)].push(p); });
  if (state.productFilter !== 'all') rows = cls[state.productFilter];

  /* Сортировка по клику на заголовок */
  var sk = state.productSort.key;
  if (sk) {
    rows.sort(function (a, b) { return state.productSort.dir === 'desc' ? b[sk] - a[sk] : a[sk] - b[sk]; });
  }

  document.querySelectorAll('#productsTable .sortable').forEach(function (th) {
    var on = th.dataset.key === sk;
    th.classList.remove('sorted-asc', 'sorted-desc');
    if (on) th.classList.add(state.productSort.dir === 'desc' ? 'sorted-desc' : 'sorted-asc');
  });

  var tb = document.querySelector('#productsTable tbody');
  tb.innerHTML = '';
  rows.forEach(function (p) {
    var pc = productClass(p);
    var rowEl = document.createElement('tr');
    rowEl.className = 'row-' + (pc === 'good' ? 'good' : pc === 'bad' ? 'bad' : 'low');
    rowEl.innerHTML =
      '<td class="cell-strong">' + p.sku + '</td>' +
      '<td>' + p.name + '</td>' +
      '<td class="t-right">' + fmtMoney(p.revenue) + '</td>' +
      '<td class="t-right">' + fmtMoney(p.cost) + '</td>' +
      '<td class="t-right">' + fmtMoney(p.commission) + '</td>' +
      '<td class="t-right">' + fmtMoney(p.logistics) + '</td>' +
      '<td class="t-right">' + fmtMoney(p.ads) + '</td>' +
      '<td class="t-right ' + (p.profit >= 0 ? 'cell-good' : 'cell-bad') + '">' + fmtMoney(p.profit) + '</td>' +
      '<td class="t-right ' + (pc === 'good' ? 'cell-good' : pc === 'bad' ? 'cell-bad' : 'cell-warn') + '">' + fmtPercent(p.margin) + '</td>';
    tb.appendChild(rowEl);
  });
}

/* ============================================================
   ВКЛАДКА «ПРОДВИЖЕНИЕ И ДРР»
============================================================ */
function renderAds() {
  var d = ds(), a = d.ads;

  document.getElementById('adsTargetPill').textContent = 'Целевой ДРР: ' + a.targetDrr + '%';

  var series = a.daily.slice(-Math.min(state.period, 30));
  barChart(document.getElementById('adsChart'), {
    labels: DEMO_DAYS.slice(-series.length),
    values: series,
    height: 200,
    ariaLabel: 'Рекламный расход по дням, тестовые данные',
    tooltipName: 'Рекламный расход'
  });

  var tb = document.querySelector('#adsTable tbody');
  tb.innerHTML = '';
  a.campaigns.forEach(function (c) {
    var over = c.drr > a.targetDrr;
    var statusHtml = over
      ? '<span class="tag tag-bad">ДРР выше цели</span>'
      : '<span class="tag tag-good">В норме</span>';
    var tr = document.createElement('tr');
    if (over) tr.className = 'row-bad';
    tr.innerHTML =
      '<td class="cell-strong">' + c.name + '</td>' +
      '<td>' + c.type + '</td>' +
      '<td class="t-right">' + fmtMoney(c.spend) + '</td>' +
      '<td class="t-right">' + fmtPercent(c.ctr) + '</td>' +
      '<td class="t-right">' + c.cpc + ' ₽</td>' +
      '<td class="t-right">' + c.orders + '</td>' +
      '<td class="t-right">' + fmtMoney(c.revenue) + '</td>' +
      '<td class="t-right ' + (over ? 'cell-bad' : 'cell-good') + '">' + fmtPercent(c.drr) + '</td>' +
      '<td>' + statusHtml + '</td>';
    tb.appendChild(tr);
  });
}

/* ============================================================
   ВКЛАДКА «ВОРОНКА ПРОДАЖ»
============================================================ */
var FUNNEL_STEPS = [
  { key: 'impressions', name: 'Показы',   sub: 'видимость карточки' },
  { key: 'clicks',      name: 'Переходы', sub: 'клик в карточку', calc: 'CTR' },
  { key: 'cart',        name: 'Корзина',  sub: 'добавили в корзину' },
  { key: 'orders',      name: 'Заказы',   sub: 'оформлен заказ' },
  { key: 'buys',        name: 'Выкупы',   sub: 'оплачено и получено' }
];
/* Пороги конверсии, ниже которых этап считается слабым (тестовые ориентиры) */
var FUNNEL_MINS = { ctr: 2.5, cart: 17, orders: 45, buys: 75 };
var FUNNEL_FIX = {
  ctr: 'Слабая кликабельность: проверьте главное фото, цену и рейтинг карточки — до начала работы с рекламой.',
  cart: 'В карточку заходят, но не добавляют в корзину: сравните цену и описание с конкурентами.',
  orders: 'Из корзины не оформляют заказ: проверьте сроки доставки, отзывы и условия возврата.',
  buys: 'Заказы не выкупаются: проверьте отгрузку, сроки доставки и качество упаковки.'
};

function funnelConversions(f) {
  /* конверсии между этапами, % от предыдущего */
  return {
    ctr: f.clicks / f.impressions * 100,
    cart: f.cart / f.clicks * 100,
    orders: f.orders / f.cart * 100,
    buys: f.buys / f.orders * 100
  };
}

function renderFunnel() {
  var d = ds(), items = d.funnel;

  /* Список артикулов */
  var sel = document.getElementById('funnelSku');
  var prev = state.funnelSku;
  sel.innerHTML = '';
  items.forEach(function (f) {
    var op = document.createElement('option');
    op.value = f.sku;
    op.textContent = f.sku + ' · ' + f.name;
    sel.appendChild(op);
  });
  var chosen = items.find(function (f) { return prev && f.sku === prev; }) || items[0];
  state.funnelSku = chosen.sku;
  sel.value = chosen.sku;

  var conv = funnelConversions(chosen);
  var convKeys = ['ctr', 'cart', 'orders', 'buys'];
  var convPcts = convKeys.map(function (k) { return conv[k]; });
  var weakIdx = convPcts.indexOf(Math.min.apply(null, convPcts));

  var host = document.getElementById('funnelChart');
  host.innerHTML = '';
  var maxVal = chosen.impressions;

  FUNNEL_STEPS.forEach(function (s, i) {
    var val = chosen[s.key];
    var pctOfMax = Math.max(6, val / maxVal * 100);
    var isWeak = (i - 1 >= 0) && (i - 1 === weakIdx);
    var convHtml = '';
    if (i > 0) {
      var c = convPcts[i - 1];
      var nameKey = convKeys[i - 1];
      var label = nameKey === 'ctr' ? 'CTR ' : 'конверсия ';
      convHtml = '<small>' + label + c.toFixed(1).replace('.', ',') + '%</small>';
    }
    var barColor = 'linear-gradient(90deg,#7C3AED,#8B5CF6)';
    if (i === 3) barColor = 'linear-gradient(90deg,#4F46E5,#7C3AED)';
    if (i === 4) barColor = 'linear-gradient(90deg,#F97316,#C026D3)';

    var stepEl = document.createElement('div');
    stepEl.className = 'funnel-step' + (isWeak ? ' is-weak' : '');
    stepEl.innerHTML =
      '<span class="f-step-name">' + s.name + (convHtml || '<small>' + s.sub + '</small>') + '</span>' +
      '<span class="f-track"><span class="f-bar' + (isWeak ? ' is-weak' : '') + '" style="width:0%;background:' + barColor + '"></span></span>' +
      '<span class="f-step-val">' + fmtNum(val) + '</span>';
    host.appendChild(stepEl);
    /* Анимация ширины баров */
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        stepEl.querySelector('.f-bar').style.width = pctOfMax + '%';
      });
    });
  });

  document.getElementById('funnelHint').innerHTML =
    '<strong>Слабый этап: «' + FUNNEL_STEPS[weakIdx + 1].name + '».</strong> ' + FUNNEL_FIX[convKeys[weakIdx]];
}

/* ============================================================
   ВКЛАДКА «ПОСТАВКИ И ОСТАТКИ»
============================================================ */
function daysClass(days) {
  if (days < 7) return 'bad';
  if (days < 14) return 'warn';
  return 'good';
}
function renderStock() {
  var d = ds(), items = d.stock;
  var cards = document.getElementById('stockCards');
  cards.innerHTML = '';

  items.forEach(function (s) {
    var dc = daysClass(s.daysLeft);
    var color = dc === 'bad' ? 'var(--bad)' : dc === 'warn' ? 'var(--warn)' : 'var(--good)';
    var width = Math.min(100, s.daysLeft / 45 * 100);
    var card = document.createElement('div');
    card.className = 'stock-card';
    card.innerHTML =
      '<div class="stock-card-top"><span class="stock-sku">' + s.sku + '</span>' +
      '<span class="stock-days" style="color:' + color + '">' +
      s.daysLeft.toFixed(1).replace('.', ',') + ' дн. запаса</span></div>' +
      '<div class="stock-name">' + s.name + '</div>' +
      '<div class="stock-track"><div class="stock-fill" style="width:0%;background:' + color + '"></div></div>' +
      '<div class="stock-meta">Остаток: ' + s.stock + ' шт. · Скорость: ' + s.daily + ' шт./день</div>';
    cards.appendChild(card);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        card.querySelector('.stock-fill').style.width = width + '%';
      });
    });
  });

  /* Таблица рекомендаций поставки */
  var tb = document.querySelector('#supplyTable tbody');
  tb.innerHTML = '';
  items.forEach(function (s) {
    var dc = daysClass(s.daysLeft);
    var in14 = s.stock - s.daily * 14;
    var qty = Math.max(0, Math.ceil(s.daily * 30 * 1.1 - s.stock));
    var rec;
    if (s.daysLeft < 7) rec = '<span class="tag tag-bad">Срочно: поставить ' + fmtNum(qty) + ' шт.</span>';
    else if (s.daysLeft < 14) rec = '<span class="tag tag-warn">Поставить ' + fmtNum(qty) + ' шт.</span>';
    else rec = '<span class="tag tag-good">Запаса хватает</span>';

    var tr = document.createElement('tr');
    if (dc === 'bad') tr.className = 'row-bad';
    tr.innerHTML =
      '<td class="cell-strong">' + s.sku + '</td>' +
      '<td>' + s.name + '</td>' +
      '<td class="t-right">' + s.stock + '</td>' +
      '<td class="t-right">' + s.daily + ' шт./д.</td>' +
      '<td class="t-right ' + (in14 <= 0 ? 'cell-bad' : '') + '">' + fmtNum(in14) + ' шт.</td>' +
      '<td>' + rec + '</td>';
    tb.appendChild(tr);
  });
}

/* ============================================================
   ВКЛАДКА «ПЛАН-ФАКТ»
============================================================ */
function renderPlanfact() {
  var d = ds(), p = d.planfact;
  document.getElementById('pfPeriodLabel').textContent = 'ноябрь (тестовый период)';

  var factLen = p.factDaily.length;
  var rest = 30 - factLen;
  var avgFact = factLen ? p.factDaily.reduce(function (a, b) { return a + b; }, 0) / factLen : 0;
  var factTotal = p.factDaily.reduce(function (a, b) { return a + b; }, 0);
  var forecastTail = Math.max(0, avgFact * 7 * rest / 7); /* rest дней по среднему факту */
  var forecastTotal = factTotal + forecastTail;

  var row = document.getElementById('pfKpiRow');
  row.innerHTML = '';
  [
    { label: 'План месяца', value: p.planTotal, format: function (v) { return fmtMoney(v); } },
    { label: 'Факт (начало ноября — сегодня)', value: factTotal, format: function (v) { return fmtMoney(v); } },
    { label: 'Выполнение плана', value: factTotal / p.planTotal * 100, format: fmtPercent },
    { label: 'Прогноз до конца месяца', value: forecastTotal, format: function (v) { return fmtMoney(v); } }
  ].forEach(function (k) {
    var card = document.createElement('div');
    card.className = 'kpi-card';
    card.innerHTML =
      '<span class="kpi-label">' + k.label + '</span>' +
      '<span class="kpi-value">—</span>';
    row.appendChild(card);
    animateNumber(card.querySelector('.kpi-value'), k.value, k.format, 900);
  });

  /* Ряды: план (пунктир), факт (сплошная), прогноз (пунктир из оранжевых точек) */
  var plan = p.planDaily;
  var fact = p.factDaily.concat(new Array(rest).fill(null));
  var forecast = new Array(factLen - 1).fill(null).concat([p.factDaily[factLen - 1]]);
  for (var i = 0; i < rest; i++) forecast.push(Math.round(avgFact));

  lineChart(document.getElementById('planfactChart'), {
    labels: DEMO_DAYS,
    series: [
      { points: plan, name: 'План', dash: 'dash', color: C.ref },
      { points: fact, name: 'Факт', area: true },
      { points: forecast, name: 'Прогноз', dash: 'dot', color: C.accent }
    ],
    height: 260,
    ariaLabel: 'План, факт и прогноз выручки по дням, тестовые данные'
  });
}

/* ============================================================
   ВКЛАДКА «РЕКОМЕНДАЦИИ ИИ»
============================================================ */
function renderAi() {
  var d = ds();
  var host = document.getElementById('aiCards');
  host.innerHTML = '';
  d.aiRecs.forEach(function (r) {
    var card = document.createElement('article');
    card.className = 'ai-card prio-' + r.prio;
    card.innerHTML =
      '<div class="ai-card-head"><svg class="i" aria-hidden="true"><use href="#i-spark"/></svg>' +
      '<h4>' + r.sku + ' · ' + r.name + '</h4>' +
      '<span class="tag ' + (r.prio === 1 ? 'tag-bad' : r.prio === 2 ? 'tag-warn' : 'tag-good') + '">' +
      (r.prio === 1 ? 'Критично' : r.prio === 2 ? 'Важно' : 'На заметку') + '</span></div>' +
      '<div class="ai-rows">' +
      '<div class="ai-row"><span class="ai-row-label lb-problem">Проблема</span><span>' + r.problem + '</span></div>' +
      '<div class="ai-row"><span class="ai-row-label">Причина</span><span>' + r.cause + '</span></div>' +
      '<div class="ai-row"><span class="ai-row-label">Действие</span><span>' + r.action + '</span></div>' +
      '<div class="ai-row"><span class="ai-row-label lb-effect">Эффект</span><span class="ai-effect">' + r.effect + '</span></div>' +
      '</div>';
    host.appendChild(card);
  });
}

/* ============================================================
   ПЕРЕКЛЮЧАТЕЛИ: магазин, маркетплейс, период
============================================================ */
function refreshPanel() {
  /* При смене магазина сбрасываем локальные выборы */
  state.funnelSku = null;
  state.productFilter = 'all';
  state.productSort = { key: null, dir: 'desc' };
  document.querySelectorAll('#productFilters .cf-btn').forEach(function (b) {
    b.classList.toggle('is-active', b.dataset.filter === 'all');
  });
  switchTab(state.tab);
  removeWbOverlay();
}

document.getElementById('storeSwitch').addEventListener('click', function (e) {
  var btn = e.target.closest('.seg-btn');
  if (!btn) return;
  document.querySelectorAll('#storeSwitch .seg-btn').forEach(function (b) {
    var on = b === btn;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  state.store = btn.dataset.store;
  refreshPanel();
});

document.getElementById('marketSwitch').addEventListener('click', function (e) {
  var btn = e.target.closest('.seg-btn');
  if (!btn) return;
  if (btn.dataset.market === 'wb') {
    /* Wildberries — поддержка в планах: показываем вежливую заглушку */
    showWbOverlay();
    return;
  }
  document.querySelectorAll('#marketSwitch .seg-btn').forEach(function (b) {
    var on = b === btn;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  state.market = btn.dataset.market;
  refreshPanel();
});

/* Заглушка «WB — в планах» */
function showWbOverlay() {
  removeWbOverlay();
  var content = document.querySelector('.panel-content');
  var ov = document.createElement('div');
  ov.className = 'wb-placeholder';
  ov.innerHTML =
    '<div class="wb-inner">' +
    '<span class="f-ico" style="margin:0 auto 16px"><svg class="i" aria-hidden="true"><use href="#i-rocket"/></svg></span>' +
    '<h4>Wildberries — в планах</h4>' +
    '<p>Поддержка Wildberries появится после запуска Ozon-версии. В демонстрации доступны только тестовые данные Ozon.</p>' +
    '</div>';
  content.appendChild(ov);
  clearTimeout(showWbOverlay._t);
  showWbOverlay._t = setTimeout(removeWbOverlay, 3200);
}
function removeWbOverlay() {
  var ov = document.querySelector('.wb-placeholder');
  if (ov) ov.remove();
}

document.getElementById('periodSelect').addEventListener('change', function () {
  state.period = Number(this.value);
  if (state.tab === 'overview' || state.tab === 'ads') tabRenderers[state.tab]();
});

/* ============================================================
   ВКЛАДКИ: клики по кнопкам сайдбара демо-панели
   (делегирование: один слушатель на весь сайдбар)
============================================================ */
document.getElementById('panelNav').addEventListener('click', function (e) {
  var btn = e.target.closest('.pnav-btn');
  if (!btn) return;
  switchTab(btn.dataset.tab);
});

/* Фильтры товаров */
document.getElementById('productFilters').addEventListener('click', function (e) {
  var btn = e.target.closest('.cf-btn');
  if (!btn) return;
  document.querySelectorAll('#productFilters .cf-btn').forEach(function (b) {
    b.classList.toggle('is-active', b === btn);
  });
  state.productFilter = btn.dataset.filter;
  renderProducts();
});

/* Сортировка таблицы товаров */
document.querySelectorAll('#productsTable .sortable').forEach(function (th) {
  th.addEventListener('click', function () {
    var key = th.dataset.key;
    if (state.productSort.key === key) {
      state.productSort.dir = state.productSort.dir === 'desc' ? 'asc' : 'desc';
    } else {
      state.productSort = { key: key, dir: 'desc' };
    }
    renderProducts();
  });
});

/* Выбор артикула воронки */
document.getElementById('funnelSku').addEventListener('change', function () {
  state.funnelSku = this.value;
  renderFunnel();
});

/* ============================================================
   ШАПКА, МЕНЮ, АНИМАЦИИ ПОЯВЛЕНИЯ
============================================================ */
var header = document.getElementById('siteHeader');
var burger = document.getElementById('burgerBtn');
var nav = document.getElementById('mainNav');

window.addEventListener('scroll', function () {
  header.classList.toggle('scrolled', window.scrollY > 12);
  highlightNav();
}, { passive: true });

burger.addEventListener('click', function () {
  var open = nav.classList.toggle('open');
  burger.setAttribute('aria-expanded', open ? 'true' : 'false');
});
nav.addEventListener('click', function (e) {
  if (e.target.tagName === 'A') {
    nav.classList.remove('open');
    burger.setAttribute('aria-expanded', 'false');
  }
});

/* Подсветка активного пункта меню */
var sections = ['features', 'demo', 'how', 'who', 'pricing', 'contacts'];
function highlightNav() {
  var y = window.scrollY + 140, current = '';
  sections.forEach(function (id) {
    var s = document.getElementById(id);
    if (s && s.offsetTop <= y) current = id;
  });
  document.querySelectorAll('.main-nav a').forEach(function (a) {
    a.classList.toggle('active', a.getAttribute('href') === '#' + current);
  });
}

/* Каскадное появление секций */
var io = new IntersectionObserver(function (entries) {
  entries.forEach(function (en) {
    if (en.isIntersecting) {
      en.target.classList.add('is-visible');
      io.unobserve(en.target);
    }
  });
}, { threshold: 0.12 });
document.querySelectorAll('.reveal, .reveal-row').forEach(function (elx) { io.observe(elx); });

/* Перерисовка графиков при изменении размера окна */
var rsTimer;
window.addEventListener('resize', function () {
  clearTimeout(rsTimer);
  rsTimer = setTimeout(function () { tabRenderers[state.tab](); }, 200);
});

/* ИИ-баннер в герое-тексте не нужен; на «Обзоре» клик назначен в renderOverview */
var heroBanner = document.getElementById('ovAiBanner');
heroBanner.addEventListener('keydown', function (e) {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); switchTab('ai'); }
});

/* ============================================================
   ФОРМА ЗАЯВКИ (демо: ничего не отправляет)
============================================================ */
document.getElementById('leadForm').addEventListener('submit', function (e) {
  e.preventDefault();
  var status = document.getElementById('formStatus');
  var ok = true;
  ['fName', 'fShop', 'fContact'].forEach(function (id) {
    var inp = document.getElementById(id);
    var valid = inp.value.trim().length > 1;
    inp.classList.toggle('is-error', !valid);
    if (!valid) ok = false;
  });
  status.classList.add('show');
  if (!ok) {
    status.textContent = 'Проверьте поля: имя, магазин и контакт нужно заполнить.';
    status.className = 'form-status show err';
    return;
  }
  status.textContent = 'Демо-режим: заявка не отправляется — данные остались на вашем компьютере.';
  status.className = 'form-status show ok';
  e.target.reset();
});

/* ============================================================
   СТАРТ
============================================================ */
header.classList.toggle('scrolled', window.scrollY > 12);
highlightNav();
switchTab('overview');

/* ============================================================
   АВТОТЕСТ — запускается ТОЛЬКО с адресом index.html?autotest=1
   Реально прогоняет все вкладки, магазины, периоды, фильтры,
   сортировку и воронку, перехватывает ошибки выполнения.
   На обычную работу сайта не влияет.
============================================================ */
if (new URLSearchParams(location.search).has('autotest')) {
  /* ?width=N — headless-браузеры держат минимальную ширину окна,
     поэтому для телефонного замера окно уменьшается программно */
  var forcedW = Number(new URLSearchParams(location.search).get('width'));
  if (forcedW > 200) {
    window.resizeTo(forcedW, 900);
  }
  function runTests() {
  var results = [];
  function tryRun(name, fn) {
    try { fn(); results.push(name + ':ok'); }
    catch (err) { results.push(name + ':ERROR: ' + err.message); }
  }
  var tabs = ['overview', 'products', 'ads', 'funnel', 'stock', 'planfact', 'ai'];

  tabs.forEach(function (t) { tryRun('tab-' + t, function () { switchTab(t); }); });

  /* Каждый магазин × все вкладки */
  ['alpha', 'beta', 'gamma'].forEach(function (s) {
    tryRun('store-' + s, function () {
      document.querySelector('#storeSwitch [data-store="' + s + '"]').click();
      tabs.forEach(function (t) { switchTab(t); });
    });
  });

  /* Период 7 дней */
  tryRun('period-7', function () {
    var sel = document.getElementById('periodSelect');
    sel.value = '7';
    sel.dispatchEvent(new Event('change'));
    switchTab('overview');
    switchTab('ads');
  });

  /* Фильтры товаров */
  ['bad', 'low', 'good', 'all'].forEach(function (f) {
    tryRun('filter-' + f, function () {
      document.querySelector('#productFilters [data-filter="' + f + '"]').click();
    });
  });

  /* Сортировка: два прохода по каждой колонке (desc + asc) */
  ['revenue', 'profit', 'margin'].forEach(function (k) {
    tryRun('sort-' + k, function () {
      document.querySelector('#productsTable .sortable[data-key="' + k + '"]').click();
      switchTab('products');
      document.querySelector('#productsTable .sortable[data-key="' + k + '"]').click();
      switchTab('products');
    });
  });

  /* Смена артикула воронки */
  tryRun('funnel-sku', function () {
    switchTab('funnel');
    var sel = document.getElementById('funnelSku');
    sel.selectedIndex = Math.min(1, sel.options.length - 1);
    sel.dispatchEvent(new Event('change'));
  });

  /* Заглушка WB */
  tryRun('market-wb', function () {
    document.querySelector('#marketSwitch [data-market="wb"]').click();
  });

  /* Форма: пустая отправка и заполненная */
  tryRun('form-empty', function () {
    document.getElementById('leadForm').dispatchEvent(new Event('submit'));
  });
  tryRun('form-filled', function () {
    document.getElementById('fName').value = 'Тест';
    document.getElementById('fShop').value = 'Тест-магазин';
    document.getElementById('fContact').value = '@test';
    document.getElementById('leadForm').dispatchEvent(new Event('submit'));
  });

  /* Настоящие клики по кнопкам сайдбара + проверка видимости вкладки */
  ['products', 'ads', 'funnel', 'stock', 'planfact', 'ai'].forEach(function (t) {
    tryRun('click-' + t, function () {
      document.querySelector('.pnav-btn[data-tab="' + t + '"]').click();
      var page = document.getElementById('tab-' + t);
      if (!page.classList.contains('is-active') || page.hasAttribute('hidden')) {
        throw new Error('вкладка ' + t + ' не стала видимой после клика');
      }
      var btn = document.querySelector('.pnav-btn[data-tab="' + t + '"]');
      if (!btn.classList.contains('is-active')) {
        throw new Error('кнопка ' + t + ' не активировалась после клика');
      }
    });
  });

  /* Поиск элементов шире окна (горизонтальное переполнение на узких экранах;
     таблицы внутри прокручиваемых контейнеров — ожидаемы и исключены) */
  tryRun('page-width', function () {
    results.push('page-width:' + document.documentElement.scrollWidth + 'px / окно ' + window.innerWidth + 'px');
    var wide = [];
    document.querySelectorAll('body *').forEach(function (elm) {
      if (elm.closest('.table-scroll')) return;          /* таблица в своей прокрутке — норм */
      if (elm.id === 'autotest-results') return;
      if (elm.classList.contains('blob')) return;        /* декоративные пятна — обрезаются родителем */
      if (elm.offsetWidth > window.innerWidth + 1) {
        var cls = (typeof elm.className === 'string' && elm.className) ? '.' + elm.className.split(' ')[0] : '';
        wide.push(elm.tagName.toLowerCase() + cls);
      }
    });
    results.push(wide.length ? 'wide-elems: ' + wide.slice(0, 10).join(', ') : 'wide-elems: none');
  });

  /* Итоги: в заголовок документа и в блок на странице */
  var bad = results.filter(function (r) { return r.indexOf('ERROR') > -1; });
  document.title = 'AUTOTEST|' + (bad.length ? bad.length + ' errors' : 'all ok') + '|' + results.join('|');
  var out = document.createElement('pre');
  out.id = 'autotest-results';
  out.style.cssText = 'position:fixed;top:0;left:0;z-index:9999;background:#fff;color:#000;font-size:11px;padding:8px;max-width:100%;white-space:pre-wrap;';
  out.textContent = 'AUTOTEST\n' + results.join('\n');
  document.body.appendChild(out);
  }
  /* Программный ресайз занимает время — даём окну примениться */
  if (forcedW > 200) { setTimeout(runTests, 500); } else { runTests(); }
}
