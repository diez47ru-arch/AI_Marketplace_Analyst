/* ============================================================
   js/funnel/render.js — отрисовка результатов (v0.3.2)
   ------------------------------------------------------------
   ЭТАП 2: карточка «Проверка отчётов».
   ЭТАП 3: KPI-карточки (обе недели + абсолютная и относительная
   динамика), сравнительная воронка на общей линейной шкале
   (точная ширина полос без минимальной ширины, выровненные
   строки недель — высота строки = максимум из двух недель),
   динамика только во второй колонке; конверсии — в п.п. и % ;
   фактическая конверсия «карточка → корзина» выводится в обеих
   колонках (изменение — во второй); расчётный показатель — с
   относительной динамикой; выкуп последней недели — нейтральные
   цвета и подписи; суммы — без переноса рубля. Предупреждения
   анализа показываются даже без итоговых данных магазина.
   ЭТАП 4: таблица с фильтрами по статусам, позиции и
   рекомендации (заглушки).
   Отсутствующие значения — «—», без нулей и подмен.
============================================================ */

window.FunnelRender = {
  version: '0.3.2 (этап 3: выровненные строки, конверсия карточка→корзина, компактные KPI)',

  fmtDate: function (d) {
    if (!d) return '—';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear();
  },
  /* Деньги: неразрывные пробелы (рубль не переносится на новую строку) */
  NBSP: ' ',
  fmtMoneyFull: function (v) {
    if (!(typeof v === 'number' && isFinite(v))) return '—';
    return fmtNum(v).replace(/[  ]/g, ' ') + ' ₽';
  },
  fmtNumSafe: function (v) {
    return (typeof v === 'number' && isFinite(v)) ? fmtNum(v) : '—';
  },
  fmtRel1: function (v) {
    if (v === null || typeof v === 'undefined' || !isFinite(v)) return '—';
    return String(Math.round(v * 10) / 10).replace('.', ',');
  },
  fmtPp: function (v) {
    if (v === null || typeof v === 'undefined' || !isFinite(v)) return '—';
    return String(Math.round(v * 100) / 100).replace('.', ',');
  },
  fmtPct1: function (v) {
    if (v === null || typeof v === 'undefined' || !isFinite(v)) return '—';
    return String(Math.round(v * 10) / 10).replace('.', ',') + '%';
  },
  fmtSign: function (v) { return v > 0 ? '+' : (v < 0 ? '−' : ''); },

  /* ============================================================
     ЭТАП 2: проверка отчётов
  ============================================================ */
  renderValidation: function (week1, week2) {
    var results = FunnelRender.checkModels(week1, week2);
    FunnelRender.paintValidation(results);
    return results;
  },

  checkModels: function (week1, week2) {
    var items = [];
    var errors = 0, warns = 0;
    function item(status, text) {
      if (status === 'bad') errors++;
      if (status === 'warn') warns++;
      items.push({ status: status, text: text });
    }

    var cmp = FunnelParse.compareModels(week1, week2);
    cmp.items.forEach(function (it) { item(it.status, it.text); });

    function statsLine(m, label) {
      var s = m.stats;
      var txt = label + ': товарных строк ' + s.rowsCount + ', уникальных SKU ' + s.uniqueSkuCount;
      if (s.duplicateSkuRows > 0) txt += ', повторяющихся SKU-строк ' + s.duplicateSkuRows;
      if (s.rowsWithoutSku > 0) txt += ', строк без SKU ' + s.rowsWithoutSku;
      return txt + '.';
    }
    item('ok', statsLine(week1, 'Неделя 1'));
    item('ok', statsLine(week2, 'Неделя 2'));

    [week1, week2].forEach(function (m, i) {
      if (m.stats.duplicateSkuRows > 0) {
        item('warn', 'Неделя ' + (i + 1) + ': повторные SKU-строки не суммировались — их природа проверяется при анализе.');
      }
    });
    [week1, week2].forEach(function (m, i) {
      if (m.stats.rowsWithoutSku > 0) {
        item('warn', 'Неделя ' + (i + 1) + ': ' + m.stats.rowsWithoutSku + ' строк(ы) без SKU — сопоставление по SKU для них невозможно.');
      }
    });

    if (week1.totals && week2.totals) {
      item('ok', 'Итоговые строки магазина (строка 13) найдены в обоих отчётах и используются как официальные итоги.');
    }

    var missing = week1.rows.concat(week2.rows).filter(function (r) {
      return r.viewsTotal === null || r.visits === null;
    }).length;
    if (missing > 0) {
      item('warn', 'Строк с отсутствующими показателями (показы/посещения): ' + missing +
        '. Отсутствующие значения выводятся как «—» и не заменяются нулями.');
    }

    week1.warnings.concat(week2.warnings).forEach(function (w) { item('warn', w); });

    return { ok: errors === 0, errors: errors, warns: warns, items: items };
  },

  paintValidation: function (results) {
    var list = document.getElementById('validationList');
    var note = document.getElementById('validationNote');
    var pill = document.getElementById('validationPill');
    var card = document.getElementById('validationCard');
    if (!list || !pill || !card) return;

    list.innerHTML = '';
    results.items.forEach(function (it) {
      var li = document.createElement('li');
      var ico = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      ico.setAttribute('class', 'i ' + it.status);
      var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', it.status === 'ok' ? '#i-check' : (it.status === 'warn' ? '#i-info' : '#i-alert'));
      ico.appendChild(use);
      li.appendChild(ico);
      var span = document.createElement('span');
      span.textContent = it.text;
      li.appendChild(span);
      list.appendChild(li);
    });
    pill.textContent = results.ok
      ? (results.warns > 0 ? 'Готово с замечаниями' : 'Отчёты сопоставимы')
      : 'Сравнение недоступно';
    pill.className = 'fa-status-pill ' + (results.ok ? 'fa-status-good' : 'fa-status-bad');
    note.textContent = '';
    card.hidden = false;
  },

  /* ============================================================
     ЭТАП 3: KPI-карточки — значения обеих недель + динамика
  ============================================================ */

  renderStoreKpis: function (analyzed) {
    var row = document.getElementById('storeKpis');
    if (!row) return;
    row.innerHTML = '';
    var store = analyzed.store;
    if (!store) {
      var hint = document.createElement('p');
      hint.className = 'hint';
      hint.textContent = 'Официальные итоги магазина недоступны — KPI не рассчитаны.';
      row.appendChild(hint);
      return;
    }
    var v1 = store.values1, v2 = store.values2;
    var cards = [
      { label: 'Показы всего', key: 'viewsTotal', money: false, ico: 'i-bars' },
      { label: 'Посещения карточки', key: 'visits', money: false, ico: 'i-target' },
      { label: 'Добавления в корзину всего', key: 'cartTotal', money: false, ico: 'i-box' },
      { label: 'Заказано товаров', key: 'ordersCount', money: false, ico: 'i-funnel' },
      { label: 'Сумма заказов', key: 'orderSum', money: true, ico: 'i-rocket' },
      { label: 'Выкуплено товаров', key: 'buyoutCount', money: false, ico: 'i-check',
        neutralDelta: true,
        neutralNote: 'оценка предварительная — выкупы последней недели могут быть неполными' }
    ];
    cards.forEach(function (c) {
      var d = store.dynamics[c.key];
      var card = document.createElement('div');
      card.className = 'kpi-card';
      var label = document.createElement('span');
      label.className = 'kpi-label';
      label.innerHTML = '<svg class="i" aria-hidden="true"><use href="#' + c.ico + '"/></svg>' + c.label;
      var value = document.createElement('span');
      value.className = 'kpi-value';
      value.textContent = c.money ? FunnelRender.fmtMoneyFull(v2[c.key]) : FunnelRender.fmtNumSafe(v2[c.key]);
      var sub = document.createElement('span');
      sub.className = 'kpi-sub';
      sub.textContent = 'нед. 1: ' + (c.money ? FunnelRender.fmtMoneyFull(v1[c.key]) : FunnelRender.fmtNumSafe(v1[c.key]));
      var dt = FunnelRender.kpiDeltaText(d, c.money, !!c.neutralDelta, !!c.money);
      var delta = document.createElement('span');
      delta.className = dt.cls;
      delta.textContent = dt.text;
      card.appendChild(label);
      card.appendChild(value);
      card.appendChild(sub);
      card.appendChild(delta);
      if (c.neutralNote) {
        var note = document.createElement('span');
        note.className = 'kpi-sub fa-neutral';
        note.textContent = c.neutralNote;
        card.appendChild(note);
      }
      row.appendChild(card);
    });
  },

  /* Динамика KPI: абсолютное (+₽ для денег) и относительное изменение */
  kpiDeltaText: function (d, isMoney, neutralDelta, addRuble) {
    if (!d || d.delta === null || d.delta === undefined) {
      return { cls: 'kpi-delta flat', text: 'динамика недоступна — значения отсутствуют' };
    }
    var sign = FunnelRender.fmtSign(d.delta);
    var absPart = fmtNum(Math.abs(Math.round(d.delta * 100) / 100));
    if (addRuble) absPart = absPart.replace(/[  ]/g, ' ') + ' ₽';
    var txt = 'Δ ' + sign + absPart;
    if (d.rel !== null && d.rel !== undefined && isFinite(d.rel)) {
      txt += ' · ' + sign + FunnelRender.fmtRel1(Math.abs(d.rel)) + '%';
    }
    var cls = neutralDelta ? 'kpi-delta flat' :
      ('kpi-delta ' + (d.delta > 0 ? 'up' : (d.delta < 0 ? 'down' : 'flat')));
    return { cls: cls, text: txt + ' к нед. 1' };
  },

  /* ============================================================
     ЭТАП 3: сравнительная воронка (общая линейная шкала)
  ============================================================ */

  renderFunnel: function (analyzed) {
    var grid = document.getElementById('funnelGrid');
    if (!grid) return;
    grid.innerHTML = '';
    var store = analyzed.store;
    /* Предупреждения показываются даже без официальных итогов */
    FunnelRender.renderAnalysisWarnings(analyzed);
    if (!store) return;

    var v1 = store.values1, v2 = store.values2;
    var maxViews = Math.max(v1.viewsTotal || 0, v2.viewsTotal || 0) || 1;
    var wk1 = analyzed.weeks[0], wk2 = analyzed.weeks[1];
    var dAll = store.dynamics;

    [1, 2].forEach(function (ref) {
      var v = ref === 1 ? v1 : v2;
      var wk = ref === 1 ? wk1 : wk2;
      var isSecond = ref === 2;

      var col = document.createElement('div');
      col.className = 'fa-funnel-col' + (isSecond ? ' fa-funnel-col-main' : '');
      var title = document.createElement('div');
      title.className = 'fa-funnel-col-title';
      title.textContent = 'Неделя ' + wk.weekNo + ' · ' + FunnelRender.fmtDate(wk.start) + ' – ' +
        FunnelRender.fmtDate(wk.end) + (isSecond ? ' · последняя' : ' · ранняя');
      col.appendChild(title);

      function rateText(vv) {
        var r = FunnelAnalyze.calcRateToVisit(vv.visits, vv.viewsTotal);
        return r === null ? null : FunnelRender.fmtRel1(r) + '% (расчётный, не CTR Ozon)';
      }

      /* Одинаковый состав строк в обеих колонках; динамика — только во второй */
      var stepsData = [
        { name: 'Показы всего', val: v.viewsTotal, sub: null,
          countDelta: dAll.viewsTotal, kind: 'count' },
        { name: 'Показы в поиске и каталоге', val: v.viewsSearch, sub: null,
          countDelta: dAll.viewsSearch, kind: 'count' },
        { name: 'Посещения карточки', val: v.visits,
          sub: rateText(v) ? 'условный показатель переходов: ' + rateText(v) : null,
          countDelta: dAll.visits, kind: 'count',
          extraDelta: isSecond ? textRateDelta(dAll.rateToVisit) : null },
        { name: 'Добавления в корзину', val: v.cartTotal,
          sub: 'напрямую из поиска: ' + FunnelRender.fmtNumSafe(v.cartFromSearch) +
            ' · из карточки: ' + FunnelRender.fmtNumSafe(v.cartFromCard) +
            ' · карточка → корзина: ' + FunnelRender.fmtPct1(v.convCardToCart),
          countDelta: dAll.cartTotal, kind: 'count',
          extraDelta: isSecond ? textConvDelta(dAll.convCardToCart, 'карточка → корзина') : null },
        { name: 'Заказано товаров', val: v.ordersCount,
          sub: 'корзина → заказ (Ozon): ' + FunnelRender.fmtPct1(v.convCartToOrder),
          countDelta: dAll.ordersCount, kind: 'count',
          extraDelta: isSecond ? textConvDelta(dAll.convCartToOrder, 'корзина → заказ') : null },
        { name: 'Выкуплено товаров', val: v.buyoutCount,
          sub: 'заказ → выкуп (Ozon): ' + FunnelRender.fmtPct1(v.convOrderToBuyout),
          countDelta: dAll.buyoutCount, kind: 'count',
          extraDelta: isSecond ? textConvDelta(dAll.convOrderToBuyout, 'заказ → выкуп') : null,
          neutral: isSecond ? 'оценка предварительная — выкупы последней недели могут быть неполными' : null }
      ];

      var host = document.createElement('div');
      host.className = 'funnel-host';
      stepsData.forEach(function (st) {
        var step = document.createElement('div');
        step.className = 'funnel-step';
        var nameBox = document.createElement('span');
        nameBox.className = 'f-step-name';
        nameBox.appendChild(document.createTextNode(st.name));
        if (st.sub) {
          var subEl = document.createElement('small');
          subEl.textContent = st.sub;
          nameBox.appendChild(subEl);
        }
        if (st.neutral) {
          var neutralEl = document.createElement('small');
          neutralEl.className = 'fa-neutral';
          neutralEl.textContent = st.neutral;
          nameBox.appendChild(neutralEl);
        }
        var track = document.createElement('div');
        track.className = 'f-track';
        var bar = document.createElement('div');
        bar.className = 'f-bar ' + (isSecond ? 'fa-bar-w2' : 'fa-bar-w1');
        /* Точное отношение к общей шкале; 0% для нуля и отсутствия */
        var share = (st.val === null || st.val === 0) ? 0 : st.val / maxViews * 100;
        bar.style.width = share + '%';
        track.appendChild(bar);
        var valBox = document.createElement('span');
        valBox.className = 'f-step-val';
        valBox.appendChild(document.createTextNode(FunnelRender.fmtNumSafe(st.val)));
        if (isSecond) {
          var small = document.createElement('small');
          small.textContent = FunnelRender.funnelDeltaText(st);
          valBox.appendChild(small);
        }
        step.appendChild(nameBox);
        step.appendChild(track);
        step.appendChild(valBox);
        host.appendChild(step);
      });
      col.appendChild(host);
      grid.appendChild(col);
    });

    /* Выравнивание строк недель: высота каждой пары строк равна
       максимуму из двух колонок — строки воронки не «плывут».
       Откладывается до следующего кадра отрисовки: на момент
       вызова результаты могут быть ещё скрыты (offsetHeight = 0). */
    var alignRows = function () {
      var hosts = grid.querySelectorAll('.funnel-host');
      if (hosts.length !== 2) return;
      var host1 = hosts[0], host2 = hosts[1];
      var rowCount = Math.min(host1.children.length, host2.children.length);
      for (var i = 0; i < rowCount; i++) {
        var step1 = host1.children[i], step2 = host2.children[i];
        var h1 = step1.offsetHeight, h2 = step2.offsetHeight;
        if (isFinite(h1) && isFinite(h2) && h1 !== h2) {
          var rowMin = Math.max(h1, h2);
          step1.style.minHeight = rowMin + 'px';
          step2.style.minHeight = rowMin + 'px';
        }
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(alignRows);
    } else {
      alignRows();
    }
  },

  /* «+0,1 п.п. (+1,4%)» / «динамика недоступна» */
  convDeltaText: function (d) {
    if (!d || d.delta === null || d.delta === undefined) return 'динамика недоступна';
    var sign = FunnelRender.fmtSign(d.delta);
    var txt = sign + FunnelRender.fmtPp(Math.abs(d.delta)) + ' п.п.';
    if (d.rel !== null && d.rel !== undefined && isFinite(d.rel)) {
      txt += ' (' + sign + FunnelRender.fmtRel1(Math.abs(d.rel)) + '%)';
    }
    return txt;
  },

  /* Строка динамики во второй колонке: количество + конверсия/переходы */
  funnelDeltaText: function (st) {
    var parts = [];
    var rel = (st.countDelta && st.countDelta.rel !== null) ? st.countDelta.rel : null;
    if (rel !== null) {
      parts.push(FunnelRender.fmtSign(rel) + FunnelRender.fmtRel1(Math.abs(rel)) + '%');
    }
    if (st.extraDelta) parts.push(st.extraDelta);
    if (parts.length === 0) return '—';
    return parts.join(' · ');
  },

  /* Сводка сопоставления и предупреждения анализа (даже без итогов) */
  renderAnalysisWarnings: function (analyzed) {
    var box = document.getElementById('analysisWarnings');
    if (!box) return;
    box.innerHTML = '';
    var s = analyzed.stats;
    var intro = document.createElement('li');
    intro.className = 'ok';
    var p = document.createElement('span');
    p.textContent = 'Сопоставление товаров: SKU совпали — ' + (s.matched - s.matchedByArticle) +
      '; по артикулу (1:1) — ' + s.matchedByArticle + '; отсутствуют во 2-й неделе — ' + s.missing +
      '; появились во 2-й — ' + s.newInWeek2 + '; строк без SKU — ' + s.noSkuItems +
      '; товары с неоднозначными повторами — ' + s.ambiguous + '.';
    intro.appendChild(p);
    box.appendChild(intro);
    analyzed.warnings.forEach(function (w) {
      var li = document.createElement('li');
      li.className = 'warn';
      var p2 = document.createElement('span');
      p2.textContent = w;
      li.appendChild(p2);
      box.appendChild(li);
    });
  },

  /* ============================================================
     ЭТАП 4 (заглушки): таблица с фильтрами по статусам
     (в обеих · появились · отсутствуют · неоднозначные),
     проблемные позиции и рекомендации
  ============================================================ */
  renderProductTable: function () {
    throw new Error('render.js: таблица реализуется на этапе 4');
  },
  renderProblemsAndRecommendations: function () {
    throw new Error('render.js: рекомендации реализуются на этапе 4');
  }
};

/* Подписи динамики конверсий и расчётного показателя (не поля объекта) */
function textConvDelta(d, label) {
  return label.toLowerCase() + ': ' + window.FunnelRender.convDeltaText(d);
}
function textRateDelta(d) {
  if (!d) return null;
  var parts = [];
  if (d.delta !== null && d.delta !== undefined) {
    var sign = window.FunnelRender.fmtSign(d.delta);
    parts.push('переходы ' + sign + String(Math.abs(Math.round(d.delta * 100) / 100)).replace('.', ',') + ' п.п.' +
      (d.rel !== null && d.rel !== undefined ? ' (' + sign + window.FunnelRender.fmtRel1(Math.abs(d.rel)) + '%)' : ''));
  }
  return parts.length ? parts.join(' ') : null;
}
