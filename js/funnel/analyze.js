/* ============================================================
   js/funnel/analyze.js — сопоставление товаров и метрики
   ------------------------------------------------------------
   Вход: две модели parse.js (неделя 1 — ранняя, неделя 2 —
   последняя). Выход: сопоставленные товары, значения за обе
   недели и динамика; итоги магазина по официальной строке 13.

   Правила (согласованы, версия 0.3):
   • идентификатор прежде всего SKU; артикул — только при
     однозначном соответствии 1:1 во всём наборе товаров КАЖДОЙ
     недели (включая товары без SKU) и совпадении непустых
     нормализованных названий — разные размеры/варианты не
     объединяются;
   • строки одного SKU: полностью одинаковые — учитываются один
     раз (без суммирования одинаковых значений); различающиеся
     заполненные значения — признак неоднозначности: не
     формируется смешанная строка, конфликтующие показатели
     исключаются из сравнения, выводится предупреждение;
   • товары без SKU не объединяются в общую группу — каждая
     строка обрабатывается отдельно (сопоставление по артикулу
     допускается на тех же условиях 1:1);
   • относительные показатели НЕ суммируются;
   • конверсии сравниваются в процентных пунктах, абсолюты —
     в % (разные величины, не смешиваются);
   • итоги магазина — ТОЛЬКО официальная строка 13;
   • условный показатель переходов в карточку — расчётный,
     НЕ официальный CTR Ozon (источники трафика различаются).
============================================================ */

window.FunnelAnalyze = (function () {
  'use strict';

  /* Абсолютные показатели (Δ в шт/₽, относительное изменение в %) */
  var ABS = ['viewsTotal', 'viewsSearch', 'visits', 'cartFromSearch',
    'cartFromCard', 'cartTotal', 'ordersCount', 'orderSum', 'buyoutCount'];
  /* Показатели уровня: конверсии/ДРР — Δ в п.п., прочие — Δ без % */
  var LEVEL = ['convCardToCart', 'convCartToOrder', 'convOrderToBuyout', 'adrr',
    'avgPrice', 'priceIndex', 'position', 'reviews', 'rating', 'stockEnd'];
  var TEXT_FIELDS = ['name', 'scheme', 'article'];

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  function normArticle(s) {
    return s ? String(s).toLowerCase().replace(/\s+/g, ' ').replace(/ё/g, 'е').trim() : '';
  }

  /* Условный показатель переходов в карточку (расчётный, не CTR Ozon).
     Значение хранится БЕЗ округления — округление только при выводе. */
  function calcRateToVisit(visits, views) {
    if (!isNum(visits) || !isNum(views)) return null;
    var denom = views - visits;
    if (denom <= 0) return null;
    return visits / denom * 100;
  }

  /* Относительное изменение, % — без промежуточного округления;
     считается только при положительной базе старого значения */
  function relChange(oldV, newV) {
    if (!isNum(oldV) || !isNum(newV) || oldV <= 0) return null;
    return (newV - oldV) / oldV * 100;
  }
  function absChange(oldV, newV) {
    if (!isNum(oldV) || !isNum(newV)) return null;
    return newV - oldV;
  }

  /* Русские названия показателей для предупреждений (без жаргона) */
  var METRIC_RU = {
    name: 'товар', scheme: 'схема работы', sku: 'SKU', article: 'артикул',
    viewsTotal: 'показы всего', viewsSearch: 'показы в поиске и каталоге',
    visits: 'посещения карточки',
    cartFromSearch: 'добавления в корзину из поиска и каталога',
    cartFromCard: 'добавления в корзину из карточки',
    cartTotal: 'добавления в корзину всего',
    ordersCount: 'заказано товаров', orderSum: 'сумма заказов',
    buyoutCount: 'выкуплено товаров',
    convCardToCart: 'конверсия из карточки в корзину',
    convCartToOrder: 'конверсия из корзины в заказ',
    convOrderToBuyout: 'конверсия из заказа в выкуп',
    avgPrice: 'средняя цена', priceIndex: 'индекс цен', adrr: 'ДРР',
    stockEnd: 'остаток на конец периода', reviews: 'отзывы', rating: 'рейтинг',
    position: 'позиция в поиске и каталоге'
  };

  function buildDynamics(v1, v2) {
    if (!v1 || !v2) return null;
    var d = {};
    ABS.forEach(function (k) {
      d[k] = { old: v1[k], nw: v2[k], delta: absChange(v1[k], v2[k]), rel: relChange(v1[k], v2[k]) };
    });
    /* Конверсии и другие показатели уровня: Δ без округления,
       относительная динамика — при положительной базе старого значения */
    LEVEL.forEach(function (k) {
      d[k] = { old: v1[k], nw: v2[k], delta: absChange(v1[k], v2[k]), rel: relChange(v1[k], v2[k]) };
    });
    d.rateToVisit = {
      old: calcRateToVisit(v1.visits, v1.viewsTotal),
      nw: calcRateToVisit(v2.visits, v2.viewsTotal),
      delta: null, rel: null, isCalc: true
    };
    if (isNum(d.rateToVisit.old) && isNum(d.rateToVisit.nw)) {
      d.rateToVisit.delta = d.rateToVisit.nw - d.rateToVisit.old;
      /* Относительная динамика расчётного показателя — при положительной базе */
      d.rateToVisit.rel = relChange(d.rateToVisit.old, d.rateToVisit.nw);
    }
    return d;
  }

  /* ---------- Склейка повторных строк одного SKU ----------
     • одинаковые заполненные значения — учитываются один раз;
     • различающиеся заполненные значения — конфликт: показатель
       исключается (null), помечается предупреждением;
     • null в одной из строк — значение из заполненной строки
       (нулями не замещается), это не конфликт. */
  function mergeSkuRows(rows, warnings, label, weekNo) {
    var fields = Object.keys(rows[0]).filter(function (k) {
      return k !== 'rowIndex' && k !== 'duplicate';
    });
    function equalVal(a, b) {
      if (isNum(a) && isNum(b)) return a === b;
      return String(a) === String(b);
    }
    var merged = {}, conflicts = [];
    fields.forEach(function (k) {
      var filled = [];
      rows.forEach(function (r) {
        var v = r[k];
        if (v === null || typeof v === 'undefined' || v === '') return;
        if (!filled.some(function (x) { return equalVal(x, v); })) filled.push(v);
      });
      if (filled.length === 0) { merged[k] = null; return; }
      if (filled.length === 1) { merged[k] = filled[0]; return; }
      /* Различающиеся заполненные значения */
      if (TEXT_FIELDS.indexOf(k) >= 0) {
        conflicts.push(k);
        merged[k] = filled[0];   /* имя берём первое, но помечаем неоднозначность */
      } else {
        conflicts.push(k);
        merged[k] = null;        /* недостоверный показатель исключён */
      }
    });
    /* sku обязателен в текстовых полях */
    merged.sku = rows[0].sku || null;
    if (conflicts.length > 0) {
      var ruNames = conflicts.map(function (k) { return METRIC_RU[k] || k; });
      warnings.push('Неделя ' + weekNo + ', SKU ' + label + ': повторные строки различаются по показателям «' +
        ruNames.join('», «') + '» — строки не объединялись в смешанную; конфликтующие показатели ' +
        'исключены из сравнения (данные неоднозначные). Проверьте отчёт.');
    }
    return { values: merged, conflicts: conflicts, mergedCount: rows.length };
  }

  /* ---------- Состояние недели: sku-записи и строки без SKU ---------- */
  function newWeekState(model, weekNo, warnings) {
    var out = { weekNo: weekNo, model: model, skuMap: {}, noSkuList: [] };
    var bySku = {};
    model.rows.forEach(function (r) {
      if (r.sku) {
        var key = String(r.sku).trim();
        if (!bySku[key]) bySku[key] = [];
        bySku[key].push(r);
      } else {
        /* Товар без SKU: отдельная сущность, склейки нет */
        out.noSkuList.push({
          rowIndex: r.rowIndex, article: r.article || null, name: r.name || null,
          values: r
        });
      }
    });
    Object.keys(bySku).forEach(function (key) {
      var res = mergeSkuRows(bySku[key], warnings, key, weekNo);
      out.skuMap[key] = {
        sku: key,
        article: res.values.article || null,
        name: res.values.name || null,
        values: res.values,
        rowsCount: res.mergedCount,
        conflicts: res.conflicts
      };
    });
    return out;
  }

  /* Плоский список сущностей недели: SKU-записи + строки без SKU */
  function entriesOf(state) {
    var list = [];
    Object.keys(state.skuMap).forEach(function (k) {
      var e = state.skuMap[k];
      list.push({ type: 'sku', id: 'sku:' + k, sku: k, article: e.article, name: e.name,
        values: e.values, rowsCount: e.rowsCount, conflicts: e.conflicts });
    });
    state.noSkuList.forEach(function (e, i) {
      list.push({ type: 'nosku', id: 'nosku:' + e.rowIndex, sku: null, article: e.article,
        name: e.name, values: e.values, rowsCount: 1, conflicts: [] });
    });
    return list;
  }

  /* ---------- Сопоставление двух недель ---------- */
  function pairWeeks(s1, s2, warnings) {
    var w1 = entriesOf(s1), w2 = entriesOf(s2);
    var used2 = {};
    var art1 = {}, art2 = {};   /* норм. артикул → численность сущностей */
    w1.forEach(function (e) {
      if (!e.article) return;
      var a = normArticle(e.article);
      art1[a] = (art1[a] || 0) + 1;
    });
    w2.forEach(function (e) {
      if (!e.article) return;
      var a = normArticle(e.article);
      art2[a] = (art2[a] || 0) + 1;
    });
    var w2BySku = {};
    w2.forEach(function (e) { if (e.sku) w2BySku[e.sku] = e; });

    var matches = [];
    /* 1. Прямое сопоставление по SKU */
    var pending = [];
    w1.forEach(function (e1) {
      if (e1.sku && w2BySku[e1.sku]) {
        used2[w2BySku[e1.sku].id] = true;
        matches.push(makeMatch(e1, w2BySku[e1.sku], 'both', 'sku'));
      } else {
        pending.push(e1);
      }
    });
    /* 2. Резерв: артикул, строго 1:1 в полном наборе каждой недели,
          названия непустые и совпадают. Неоднозначные записи
          (с конфликтующими повторами) из резервного сопоставления
          по артикулу исключаются. */
    pending.forEach(function (e1) {
      var a = e1.article ? normArticle(e1.article) : null;
      var canArticle = a && art1[a] === 1 && art2[a] === 1 &&
        e1.conflicts.length === 0 &&
        e1.name && String(e1.name).trim() !== '';
      if (canArticle) {
        var e2 = w2.filter(function (e) {
          return e.article && normArticle(e.article) === a && !used2[e.id];
        })[0];
        if (e2 && e2.conflicts.length === 0 && normName(e1.name) === normName(e2.name)) {
          used2[e2.id] = true;
          matches.push(makeMatch(e1, e2, 'both', 'article'));
          warnings.push('Товар «' + e1.name + '» сопоставлен по артикулу «' + e1.article +
            '»: SKU во втором отчёте не совпали' + (e1.sku || e2.sku ?
            ' (SKU ' + (e1.sku || '—') + ' ↔ ' + (e2.sku || '—') + ')' : '') +
            '. Проверьте корректность пары.');
          return;
        }
      }
      matches.push(makeMatch(e1, null, 'missing', 'sku'));
    });
    /* 3. Появившиеся во второй неделе */
    w2.forEach(function (e2) {
      if (used2[e2.id]) return;
      matches.push(makeMatch(null, e2, 'new', 'sku'));
    });
    return matches;
  }

  function normName(s) {
    return s ? String(s).toLowerCase().replace(/\s+/g, ' ').replace(/ё/g, 'е').trim() : '';
  }

  function makeMatch(e1, e2, status, matchedBy) {
    var notes = [];
    if (e1 && e1.conflicts.length) notes.push('Неделя 1: конфликтующие повторные строки — конфликтующие показатели исключены.');
    if (e2 && e2.conflicts.length) notes.push('Неделя 2: конфликтующие повторные строки — конфликтующие показатели исключены.');
    if (e1 && e2 && e1.name && e2.name && normName(e1.name) !== normName(e2.name)) {
      notes.push('Название изменилось между неделями: было «' + e1.name + '», стало «' + e2.name + '».');
    }
    return {
      sku: e1 ? e1.sku : (e2 ? e2.sku : null),
      article: (e2 && e2.article) ? e2.article : (e1 ? e1.article : null),
      name: (e2 && e2.name) ? e2.name : (e1 ? e1.name : null),
      values1: e1 ? e1.values : null,
      values2: e2 ? e2.values : null,
      status: status,            /* both | missing | new */
      matchedBy: matchedBy,      /* sku | article */
      warnings: notes,
      ambiguous: (!!e1 && e1.conflicts.length > 0) || (!!e2 && e2.conflicts.length > 0),
      rowsCount1: e1 ? e1.rowsCount : 0,
      rowsCount2: e2 ? e2.rowsCount : 0
    };
  }

  /* ---------- Итоги магазина: официальная строка 13 ---------- */
  function buildStore(model1, model2, warnings) {
    var t1 = model1.totals ? model1.totals.values : null;
    var t2 = model2.totals ? model2.totals.values : null;
    if (!t1 || !t2) {
      warnings.push('Официальный итог магазина (строка 13) отсутствует — итоговые KPI недоступны.');
      return null;
    }
    return {
      source: 'official_totals',
      values1: t1,
      values2: t2,
      dynamics: buildDynamics(t1, t2),
      buyoutPreliminary: true   /* выкуп последней недели может быть незавершённым */
    };
  }

  /* ---------- Главный вход ---------- */
  function analyzeTwoWeeks(model1, model2) {
    var blocked = (model1 && model1.errors && model1.errors.length > 0) ||
      (model2 && model2.errors && model2.errors.length > 0);
    if (!model1 || !model2 || blocked) {
      throw new Error('Отчёты не прошли проверку структуры — анализ невозможен.');
    }
    var warnings = [];
    var s1 = newWeekState(model1, 1, warnings);
    var s2 = newWeekState(model2, 2, warnings);
    var matches = pairWeeks(s1, s2, warnings);
    matches.forEach(function (m) {
      if (m.status === 'both') m.dynamics = buildDynamics(m.values1, m.values2);
    });
    var store = buildStore(model1, model2, warnings);

    var stats = {
      matched: matches.filter(function (m) { return m.status === 'both'; }).length,
      matchedByArticle: matches.filter(function (m) { return m.matchedBy === 'article' && m.status === 'both'; }).length,
      missing: matches.filter(function (m) { return m.status === 'missing'; }).length,
      newInWeek2: matches.filter(function (m) { return m.status === 'new'; }).length,
      noSkuItems: s1.noSkuList.length + s2.noSkuList.length,
      ambiguous: matches.filter(function (m) { return m.ambiguous; }).length
    };

    return {
      weeks: [
        { weekNo: 1, seller: model1.meta.seller, start: model1.meta.periodStart, end: model1.meta.periodEnd, fileName: model1.meta.fileName },
        { weekNo: 2, seller: model2.meta.seller, start: model2.meta.periodStart, end: model2.meta.periodEnd, fileName: model2.meta.fileName }
      ],
      isTestMode: false,
      store: store,
      matches: matches,
      stats: stats,
      warnings: warnings
    };
  }

  return {
    version: '0.3.1 (этап 3: сырая динамика, русские предупреждения)',
    METRIC_RU: METRIC_RU,
    ABS_FIELDS: ABS,
    LEVEL_FIELDS: LEVEL,
    analyzeTwoWeeks: analyzeTwoWeeks,
    buildDynamics: buildDynamics,
    calcRateToVisit: calcRateToVisit,
    relChange: relChange,
    absChange: absChange,
    mergeSkuRows: mergeSkuRows
  };
})();
