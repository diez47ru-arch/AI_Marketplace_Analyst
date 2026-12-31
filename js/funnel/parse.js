/* ============================================================
   js/funnel/parse.js — чтение XLSX-отчётов Ozon (расширенный
   отчёт аналитики Seller)
   ------------------------------------------------------------
   Структура отчёта (1-based строки):
     1  — период отчёта (текст, может быть объединённой ячейкой)
     8  — название продавца
     10 — группы показателей
     11 — названия показателей (по ним определяем столбцы!)
     12 — определения показателей Ozon
     13 — итоги/средние магазина (в товарные данные НЕ входит)
     14+— строки товаров
   Правила:
   • столбцы определяются ТОЛЬКО по заголовкам строки 11
     (сначала точное совпадение, затем однозначное вхождение
     ключа); буква столбца — лишь подсказка в сообщениях,
     запасным сопоставлением не является;
   • нет или неоднозначность обязательного показателя —
     блокирующая ошибка, анализ не запускается;
   • отсутствие товарных строк и итога магазина — ошибки;
   • ограничения по числу строк нет (ограничение 5000 снято);
   • отсутствующие значения → null (никогда не ноль);
   • дубли SKU НЕ суммируются автоматически — помечаются
     и выводятся в статистику для проверки природы.
============================================================ */

window.FunnelParse = (function () {
  'use strict';

  /* ---------- Каталог показателей ----------
     key      — внутреннее имя
     letter   — ожидаемая колонка (только для сообщений об ошибках)
     exact    — точные нормализованные варианты заголовка.
                Частичным совпадением столбцы НЕ определяются.
     relative — относительный показатель (нельзя суммировать) */
  var FIELDS = [
    { key: 'name', letter: 'A', relative: false,
      exact: ['товар', 'товары', 'название товара', 'наименование товара'] },
    { key: 'scheme', letter: 'G', relative: false,
      exact: ['схема работы', 'схема'] },
    { key: 'sku', letter: 'H', relative: false,
      exact: ['sku'] },
    { key: 'article', letter: 'I', relative: false,
      exact: ['артикул продавца', 'артикул'] },
    { key: 'orderSum', letter: 'L', relative: false,
      exact: ['заказано на сумму', 'заказано на сумму ₽'] },
    { key: 'position', letter: 'P', relative: true,
      exact: ['позиция в поиске и каталоге', 'позиция товара в поиске и каталоге'] },
    { key: 'viewsTotal', letter: 'R', relative: false,
      exact: ['показы всего'] },
    { key: 'viewsSearch', letter: 'V', relative: false,
      exact: ['показы в поиске и каталоге'] },
    { key: 'cartFromSearch', letter: 'Z', relative: false,
      exact: ['добавления из поиска и каталога в корзину'] },
    { key: 'visits', letter: 'AD', relative: false,
      exact: ['посещения карточки товара', 'посещения карточек товара'] },
    { key: 'convCardToCart', letter: 'AF', relative: true,
      exact: ['конверсия из карточки в корзину'] },
    { key: 'cartFromCard', letter: 'AH', relative: false,
      exact: ['добавления из карточки в корзину'] },
    { key: 'cartTotal', letter: 'AL', relative: false,
      exact: ['добавления в корзину всего'] },
    { key: 'convCartToOrder', letter: 'AN', relative: true,
      exact: ['конверсия из корзины в заказ по ozon', 'конверсия из корзины в заказ'] },
    { key: 'ordersCount', letter: 'AP', relative: false,
      exact: ['заказано товаров'] },
    { key: 'convOrderToBuyout', letter: 'AT', relative: true,
      exact: ['конверсия из заказа в выкуп'] },
    { key: 'buyoutCount', letter: 'AV', relative: false,
      exact: ['выкуплено товаров'] },
    { key: 'avgPrice', letter: 'BF', relative: true,
      exact: ['средняя цена', 'средняя цена товара'] },
    { key: 'priceIndex', letter: 'BJ', relative: true,
      exact: ['индекс цен', 'индекс цен товара'] },
    { key: 'adrr', letter: 'BL', relative: true,
      exact: ['дрр'] },
    { key: 'stockEnd', letter: 'BP', relative: false,
      exact: ['остаток на конец периода', 'остатки на конец периода',
        'остаток товаров на конец периода'] },
    { key: 'reviews', letter: 'BS', relative: true,
      exact: ['отзывы'] },
    { key: 'rating', letter: 'BT', relative: true,
      exact: ['рейтинг товара', 'рейтинг'] }
  ];

  var ABSOLUTE_FIELDS = FIELDS.filter(function (f) {
    return !f.relative && ['name', 'scheme', 'sku', 'article'].indexOf(f.key) < 0;
  }).map(function (f) { return f.key; });

  /* ---------- Утилиты ---------- */

  function norm(s) {
    if (s === null || typeof s === 'undefined') return '';
    return String(s).toLowerCase().replace(/\s+/g, ' ').replace(/[,%№.«»"]/g, '').trim();
  }

  /* 'AD' → 29; 'A' → 0 (используется только в текстах ошибок) */
  function colFromLetter(letter) {
    var n = 0;
    for (var i = 0; i < letter.length; i++) n = n * 26 + (letter.charCodeAt(i) - 64);
    return n - 1;
  }

  /* Число из ячейки любого вида → number | null.
     Процентный формат: доля (0.125) → пункты % (12.5). */
  function toNumber(cell) {
    if (!cell) return null;
    var v = cell.v;
    if (v === null || typeof v === 'undefined' || v === '') return null;
    if (v instanceof Date) return null;
    if (typeof v === 'number') {
      if (!isFinite(v)) return null;
      var fmt = String(cell.z || '') + ' ' + String(cell.w || '');
      if (fmt.indexOf('%') >= 0) return v * 100;
      return v;
    }
    if (typeof v === 'string') {
      var s = v.replace(/\s+/g, '').replace(',', '.');
      var isPct = s.indexOf('%') >= 0;
      s = s.replace(/[%₽]/g, '');
      if (s === '' || s === '-' || s === '—' || s === '–' || s === '#N/A') return null;
      var n = Number(s);
      return isFinite(n) ? n : null;
    }
    if (typeof v === 'boolean') return v ? 1 : 0;
    return null;
  }

  function toText(cell) {
    if (!cell || typeof cell.v === 'undefined' || cell.v === null) return null;
    var s = String(cell.v).replace(/\s+/g, ' ').trim();
    return s === '' ? null : s;
  }

  function readCell(ws, r, c) {
    return ws[XLSX.utils.encode_cell({ r: r, c: c })] || null;
  }
  function readNumber(ws, r, c) { return toNumber(readCell(ws, r, c)); }
  function readText(ws, r, c) { return toText(readCell(ws, r, c)); }

  /* ---------- Период (строка 1) ---------- */
  function makeValidDate(y, mo, d) {
    var dt = new Date(y, mo, d);
    /* Отсекаем «перескоки» вроде 31.02 → 3 марта и 32.13 → мусор */
    if (dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d) return null;
    if (y < 2000 || y > 2100) return null;
    return dt;
  }

  /* Все 12 русских названий месяцев (в творительном падеже) */
  var RU_MONTHS = {
    'января': 0, 'февраля': 1, 'марта': 2, 'апреля': 3, 'мая': 4, 'июня': 5,
    'июля': 6, 'августа': 7, 'сентября': 8, 'октября': 9, 'ноября': 10, 'декабря': 11
  };

  /* До двух дат из текста строки 1: 11.12.2026 · 2026-12-11 ·
     «11 декабря 2026». Некорректные даты (32.13, 31.02) не
     принимаются вовсе. Если в периоде одна корректная дата и
     одна невозможная — период отклоняется ЦЕЛИКОМ (не
     превращается в однодневный). Обратный порядок дат —
     отдельная блокирующая ошибка. */
  function parsePeriodRow(ws) {
    var texts = [];
    for (var c = 0; c < 40; c++) {
      var t = readText(ws, 0, c);
      if (t) texts.push(t);
    }
    var raw = texts.join(' ');
    var anchors = [];   /* { pos, dt|null } — все кандидаты дат */
    var m;

    /* ISO: 2026-12-11 */
    var reIso = /(\d{4})-(\d{1,2})-(\d{1,2})/g;
    while ((m = reIso.exec(raw)) !== null) {
      anchors.push({ pos: m.index, dt: makeValidDate(+m[1], +m[2] - 1, +m[3]) });
    }

    /* Числовой: 11.12.2026 (4-значный год) */
    var reNum = /(\d{1,2})[.\-\/](\d{1,2})[.\-\/](\d{4})/g;
    while ((m = reNum.exec(raw)) !== null) {
      anchors.push({ pos: m.index, dt: makeValidDate(+m[3], +m[2] - 1, +m[1]) });
    }

    /* Текстовый: «11 декабря 2026» · «11 декабря». Слово, не
       являющееся месяцем («7 дней»), кандидатом даты не считается
       и не превращается в «невозможную дату». */
    var reTxt = /(\d{1,2})\s+([а-яё]+)(?:\s+(\d{4}))?/g;
    while ((m = reTxt.exec(raw)) !== null) {
      var mo = RU_MONTHS[m[2].toLowerCase()];
      if (mo === undefined) continue;
      var y = m[3] ? +m[3] : new Date().getFullYear();
      anchors.push({ pos: m.index, dt: makeValidDate(y < 100 ? 2000 + y : y, mo, +m[1]) });
    }

    if (anchors.length === 0) {
      return { start: null, end: null, days: null, raw: raw, reversed: false, mixedInvalid: false };
    }

    var invalidCount = anchors.filter(function (a) { return a.dt === null; }).length;
    var validUnique = [];
    anchors.forEach(function (a) {
      if (a.dt === null) return;
      if (validUnique.some(function (v) { return v.getTime() === a.dt.getTime(); })) return;
      validUnique.push(a.dt);
    });

    /* Одна корректная дата + одна невозможная → период отклоняется целиком */
    if (anchors.length >= 2 && invalidCount > 0 && validUnique.length < 2) {
      return { start: null, end: null, days: null, raw: raw, reversed: false, mixedInvalid: true };
    }

    /* Даты в порядке появления (для обратного порядка), потом min/max */
    var orderedValid = anchors.filter(function (a) { return a.dt !== null; })
      .sort(function (a, b) { return a.pos - b.pos; })
      .map(function (a) { return a.dt; });
    var reversed = orderedValid.length >= 2 &&
      orderedValid[0].getTime() > orderedValid[1].getTime();
    var dates = validUnique.sort(function (a, b) { return a - b; });
    var start = dates[0], end = dates[dates.length - 1];
    return {
      start: start, end: end,
      days: Math.round((end - start) / 86400000) + 1,
      raw: raw, reversed: reversed, mixedInvalid: false
    };
  }

  /* ---------- Продавец (строка 8) ---------- */
  function parseSellerRow(ws) {
    var parts = [];
    for (var c = 0; c < 8; c++) {
      var t = readText(ws, 7, c);
      if (t) parts.push(t);
    }
    var joined = parts.join(' ').replace(/^продавец\s*:?\s*/i, '').trim();
    return joined === '' ? null : joined;
  }

  /* ---------- Столбцы: строго по заголовкам строки 11 ----------
     Только точное совпадение с явными вариантами. Частичные
     совпадения не используются вовсе. Заголовки столбцов A–I в
     оригинальных отчётах Ozon объединены вертикально между
     строками 10 и 11 (значение — в строке 10), поэтому пустая
     ячейка строки 11 достраивается по информации о склейках
     (!merges SheetJS). Дополнительно проверяется, что один
     столбец не соответствует нескольким показателям. */
  function resolveColumns(ws, headersRow, lastCol, errors) {
    var merges = ws['!merges'] || [];
    function headerText(c) {
      var t = readText(ws, headersRow, c);
      if (t) return norm(t);
      /* Ячейка строки 11 пуста: ищем склейку, накрывающую её,
         и берём значение из её верхней строки (строка 10) */
      for (var i = 0; i < merges.length; i++) {
        var g = merges[i];
        if (g.s.r <= headersRow && g.e.r >= headersRow && g.s.c <= c && g.e.c >= c) {
          var v = readText(ws, g.s.r, c);
          if (v) return norm(v);
        }
      }
      return '';
    }
    var headers = [];
    for (var c = 0; c <= lastCol + 6; c++) headers[c] = headerText(c);

    var resolved = {}, resolvedCount = 0;
    var claimed = {};   /* колонка → [показатели] */
    FIELDS.forEach(function (f) {
      var exactIdxs = [];
      for (var c = 0; c < headers.length; c++) {
        var h = headers[c];
        if (!h) continue;
        for (var e = 0; e < f.exact.length; e++) {
          if (h === f.exact[e]) { exactIdxs.push(c); break; }
        }
      }
      if (exactIdxs.length === 1) {
        resolved[f.key] = exactIdxs[0];
        resolvedCount++;
        if (!claimed[exactIdxs[0]]) { claimed[exactIdxs[0]] = []; }
        claimed[exactIdxs[0]].push(f.key);
        return;
      }
      if (exactIdxs.length > 1) {
        errors.push('Столбец «' + f.key + '»: заголовок «' + f.exact[0] + '» найден в ' +
          exactIdxs.length + ' столбцах — сопоставление неоднозначно. Проверьте файл.');
        return;
      }
      /* Частичное совпадение отвергается осознанно — блокирующая ошибка */
      errors.push('Столбец «' + f.key + '» (' + f.letter + '): точный заголовок не найден в строке 11. ' +
        'Ожидается один из вариантов: «' + f.exact.join('» / «') + '». Частичные совпадения не используются. Анализ заблокирован.');
    });

    /* Один столбец не должен соответствовать нескольким показателям */
    Object.keys(claimed).forEach(function (colIdx) {
      var keys = claimed[colIdx];
      if (keys.length > 1) {
        errors.push('Столбец №' + colIdx + ' («' + headers[colIdx] + '») соответствует ' +
          'нескольким показателям (' + keys.join(', ') + ') — сопоставление неоднозначно.');
      }
    });

    return { resolved: resolved, resolvedCount: resolvedCount, total: FIELDS.length };
  }

  /* Прочерк-заполнитель («–», «—», «-», пусто) — не идентификатор и не ноль */
  function isPlaceholder(s) {
    if (s === null) return true;
    var n = norm(s);
    return n === '' || n === '—' || n === '–' || n === '-';
  }

  /* Точные допустимые итоговые подписи строки 13 (сравнение целиком) */
  var TOTAL_LABELS = ['итого и среднее', 'итог и среднее', 'итого', 'итог',
    'итоги', 'итоговая строка', 'итого по магазину', 'итог по магазину', 'общий итог'];

  /* Значения показателей одной строки по разрешённым столбцам.
     Прочерки-заполнители в текстовых полях → null (отсутствие). */
  function readMetricsRow(ws, rowIdx, resolved) {
    var out = {};
    FIELDS.forEach(function (f) {
      if (['name', 'scheme', 'sku', 'article'].indexOf(f.key) >= 0) {
        var t = (resolved[f.key] === undefined) ? null : readText(ws, rowIdx, resolved[f.key]);
        out[f.key] = (t !== null && isPlaceholder(t)) ? null : t;
      } else {
        out[f.key] = (resolved[f.key] === undefined) ? null : readNumber(ws, rowIdx, resolved[f.key]);
      }
    });
    return out;
  }

  function isProductRow(m) {
    return ((m.sku && String(m.sku).trim() !== '') || (m.article && String(m.article).trim() !== ''));
  }

  /* ---------- Главный вход: массив байтов → модель ---------- */
  function parseWorkbook(data, fileName) {
    if (typeof XLSX === 'undefined') {
      throw new Error('Библиотека XLSX не найдена. Она должна лежать локально в js/vendor/.');
    }
    var wb = XLSX.read(data, { type: 'array', cellDates: false });
    var ws = wb.Sheets[wb.SheetNames[0]];
    if (!ws) throw new Error('В файле нет листов: ' + fileName);

    var range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
    var errors = [], warnings = [];

    /* 1. Период (строка 1) */
    var period = parsePeriodRow(ws);
    if (!period.start && !period.mixedInvalid) {
      errors.push('Период отчёта не распознан в строке 1. Найденный текст: «' +
        String(period.raw).slice(0, 140) + '».');
    } else if (period.mixedInvalid) {
      /* Одна корректная дата + одна невозможная — период отклоняется целиком */
      errors.push('Период содержит некорректную дату и отклонён целиком (не свожу его к однодневному). ' +
        'Найденный текст: «' + String(period.raw).slice(0, 140) + '».');
    } else if (period.reversed) {
      /* Обратный порядок дат внутри периода — блокирующая ошибка */
      errors.push('Даты периода в строке 1 идут в обратном порядке (конец периода раньше начала): «' +
        String(period.raw).slice(0, 140) + '». Проверьте отчёт.');
    }

    /* 2. Продавец (строка 8) */
    var seller = parseSellerRow(ws);
    if (!seller) errors.push('Название продавца не найдено в строке 8.');

    /* 3. Столбцы строго по заголовкам (строка 11) */
    var colRes = resolveColumns(ws, 10, range.e.c, errors);
    var resolved = colRes.resolved;

    var model = {
      meta: {
        fileName: fileName || null,
        sheetName: wb.SheetNames[0],
        seller: seller,
        periodStart: period.start,
        periodEnd: period.end,
        periodDays: period.days,
        periodText: period.raw,
        periodIsSingleDay: !!period.start && period.days === 1
      },
      columns: resolved,
      columnsResolvedCount: colRes.resolvedCount,
      columnsTotal: colRes.total,
      stats: null,
      rows: [],
      totals: null,
      absoluteFields: ABSOLUTE_FIELDS,
      errors: errors,
      warnings: warnings
    };
    if (errors.length > 0) return model;   /* блокирующие ошибки: разбор остановлен */

    /* 4. Итог магазина (строка 13) — обязателен, в товары не входит */
    var totalsValues = readMetricsRow(ws, 12, resolved);
    var totalsLabelParts = [];
    for (var c0 = 0; c0 < 8; c0++) { var t0 = readText(ws, 12, c0); if (t0) totalsLabelParts.push(t0); }
    var hasTotalsNumbers = ABSOLUTE_FIELDS.concat(['convCardToCart', 'convCartToOrder', 'convOrderToBuyout', 'adrr']).some(function (k) {
      return totalsValues[k] !== null;
    });
    if (!hasTotalsNumbers) {
      errors.push('Итоговая строка магазина (строка 13) не найдена или пуста. ' +
        (totalsLabelParts.join(' ') ? 'Текст строки: «' + totalsLabelParts.slice(0, 3).join(' ') + '».' : ''));
      return model;
    }
    /* Природа строки 13: SKU не должен быть заполнен (прочерк —
       допустим, как в оригинальных отчётах), а «товар» должен быть
       одной из точных итоговых подписей, иначе строка похожа на
       товарную — блокирующая ошибка */
    var tSku = totalsValues.sku, tName = totalsValues.name, tArticle = totalsValues.article;
    var skuFilled = !!tSku;                    /* прочерки уже нормализованы в null */
    var tNameOk = tName === null || TOTAL_LABELS.indexOf(norm(tName)) >= 0;
    var tArticleOk = tArticle === null || TOTAL_LABELS.indexOf(norm(tArticle)) >= 0;
    if (skuFilled || !tNameOk || !tArticleOk) {
      errors.push('Строка 13 не похожа на итог магазина — она выглядит как товарная строка ' +
        '(SKU заполнен: «' + [tSku, tName, tArticle].filter(Boolean).map(String).join(' | ').slice(0, 120) +
        '» либо подпись не является итоговой). Сверьте структуру отчёта.');
      return model;
    }
    model.totals = { label: totalsLabelParts.join(' '), values: totalsValues };

    /* 5. Товарные строки (строки 14+, без ограничения по числу) */
    var firstData = 13;
    for (var r = firstData; r <= range.e.r; r++) {
      var m = readMetricsRow(ws, r, resolved);
      if (!isProductRow(m)) continue;
      m.duplicate = false;
      m.rowIndex = r + 1;
      if (m.sku && String(m.sku).trim() !== '') m.sku = String(m.sku).trim();
      model.rows.push(m);
    }
    if (model.rows.length === 0) {
      errors.push('Товарные строки не найдены (ожидаются с 14-й строки). Разбор остановлен.');
      return model;
    }

    /* 6. Статистика: строки, уникальные SKU, дубли, строки без SKU */
    var seen = {}, skuCounts = {}, noSku = 0, uniqueSku = 0, dupSkuCount = 0;
    model.rows.forEach(function (row) {
      if (row.sku && row.sku.trim() !== '') {
        var key = String(row.sku);
        if (skuCounts[key]) {
          row.duplicate = true;
          dupSkuCount++;
        } else {
          skuCounts[key] = true; uniqueSku++;
        }
      } else {
        noSku++;
      }
    });
    model.stats = {
      rowsCount: model.rows.length,
      uniqueSkuCount: uniqueSku,
      duplicateSkuRows: dupSkuCount,
      rowsWithoutSku: noSku
    };

    /* 7. Сверка итога со строками по абсолютным показателям */
    ABSOLUTE_FIELDS.forEach(function (k) {
      var t = model.totals.values[k];
      if (t === null) return;
      var sum = 0, any = false;
      model.rows.forEach(function (row) { if (typeof row[k] === 'number') { sum += row[k]; any = true; } });
      if (any && Math.abs(sum - t) > Math.max(1, Math.abs(t) * 0.02)) {
        warnings.push('Итог строки 13 расходится с суммой товарных строк по «' + k +
          '»: итог ' + t + ', сумма строк ' + Math.round(sum * 100) / 100 + '. Проверьте отчёт.');
      }
    });

    return model;
  }

  /* ---------- Сопоставимость двух отчётов (чистая функция) ----------
     Используется и на странице, и в автотестах. Возвращает
     { ok, items: [{status: ok|warn|bad, text}] }. */
  function compareModels(a, b) {
    var items = [];
    function add(status, text) { items.push({ status: status, text: text }); }
    function per(m) {
      return {
        start: m.meta.periodStart ? m.meta.periodStart.getTime() : null,
        end: m.meta.periodEnd ? m.meta.periodEnd.getTime() : null,
        days: m.meta.periodDays,
        seller: m.meta.seller,
        single: m.meta.periodIsSingleDay
      };
    }
    var p1 = per(a), p2 = per(b);

    if (p1.start === null || p2.start === null) {
      add('bad', 'Период не определён в строке 1 одного из отчётов.');
      return { ok: false, items: items };
    }
    if (p1.days === 7 && p2.days === 7) add('ok', 'Оба отчёта недельные (по 7 дней).');
    else add('bad', 'Периоды не недельные. Сравнение требует по 7 дней с обеих сторон.');

    if (p1.end < p2.start) {
      var gap = Math.round((p2.start - p1.end) / 86400000) - 1;
      if (gap === 0) add('ok', 'Периоды идут подряд, без пересечения.');
      else add('warn', 'Между периодами пропуск ' + gap + ' дн. — сравнение недель будет неточным.');
    } else {
      add('bad', 'Периоды пересекаются или идут в неверном порядке: неделя 1 должна быть ранней.');
    }

    if (p1.seller && p2.seller) {
      if (p1.seller.replace(/\s+/g, ' ').toLowerCase() === p2.seller.replace(/\s+/g, ' ').toLowerCase()) {
        add('ok', 'Продавец в обоих отчётах совпадает: ' + p1.seller + '.');
      } else {
        add('bad', 'Продавцы различаются: «' + p1.seller + '» и «' + p2.seller +
          '». Сравнивать отчёты разных магазинов нельзя.');
      }
    } else {
      add('bad', 'Название продавца не найдено.');
    }

    var keysA = Object.keys(a.columns).sort().join('|');
    var keysB = Object.keys(b.columns).sort().join('|');
    if (keysA && keysB && keysA !== keysB) {
      add('bad', 'Наборы распознанных показателей различаются между файлами.');
    }

    var ok = items.every(function (it) { return it.status !== 'bad'; });
    return { ok: ok, items: items };
  }

  return {
    version: '0.2.3 (объединённые заголовки Ozon, итоги и даты)',
    FIELD_KEYS: FIELDS.map(function (f) { return f.key; }),
    RELATIVE_FIELDS: FIELDS.filter(function (f) { return f.relative; }).map(function (f) { return f.key; }),
    ABSOLUTE_FIELDS: ABSOLUTE_FIELDS,
    parseWorkbook: parseWorkbook,
    compareModels: compareModels
  };
})();
