/* ============================================================
   js/funnel/fixtures.js — синтетические тестовые отчёты
   ------------------------------------------------------------
   Два XLSX-отчёта в структуре расширенного отчёта аналитики
   Ozon (строки: 1 — период, 8 — продавец, 10 — группы,
   11 — названия показателей, 12 — определения, 13 — итог
   магазина, 14+ — товары). ВСЕ ДАННЫЕ ВЫДУМАННЫЕ, реального
   коммерческого содержания нет. Используются для:
   • скачиваемых тестовых файлов (кнопки на странице);
   • режима «Попробовать на тестовых данных» (этап 3);
   • автотеста (этап 5).
   Тот же путь данных, что и у реальных файлов:
   workbook → XLSX.write → массив байтов → FunnelParse.parseWorkbook.
============================================================ */

(function (root) {
  'use strict';

  /* ---------- Метаданные тестовых периодов ---------- */
  var META = {
    seller: 'Тестовый продавец «Витрина Дети» (демо)',
    weeks: [
      { index: 1, label: 'неделя 1 (ранняя)', startText: '11.12.2026', endText: '17.12.2026', fileName: 'Ozon_test_week1_2026-12-11_17.xlsx' },
      { index: 2, label: 'неделя 2 (последняя)', startText: '18.12.2026', endText: '24.12.2026', fileName: 'Ozon_test_week2_2026-12-18_24.xlsx' }
    ]
  };

  /* Буквы → индексы столбцов (0-based), см. структуру отчёта */
  var COL = { name: 0, scheme: 6, sku: 7, article: 8, orderSum: 11, position: 15,
    viewsTotal: 17, viewsSearch: 21, cartFromSearch: 25, visits: 29, convCardToCart: 31,
    cartFromCard: 33, cartTotal: 37, convCartToOrder: 39, ordersCount: 41,
    convOrderToBuyout: 45, buyoutCount: 47, avgPrice: 57, priceIndex: 61,
    adrr: 63, stockEnd: 67, reviews: 70, rating: 71 };

  /* Названия показателей (строка 11). Столбцы A–I в оригинальных
     отчётах объединены вертикально со строкой 10 (значение — в
     строке 10), поэтому здесь A–I пусты. */
  var HEADERS = {};
  HEADERS[COL.orderSum] = 'Заказано на сумму, ₽';
  HEADERS[COL.position] = 'Позиция в поиске и каталоге';
  HEADERS[COL.viewsTotal] = 'Показы всего';
  HEADERS[COL.viewsSearch] = 'Показы в поиске и каталоге';
  HEADERS[COL.cartFromSearch] = 'Добавления из поиска и каталога в корзину';
  HEADERS[COL.visits] = 'Посещения карточки товара';
  HEADERS[COL.convCardToCart] = 'Конверсия из карточки в корзину, %';
  HEADERS[COL.cartFromCard] = 'Добавления из карточки в корзину';
  HEADERS[COL.cartTotal] = 'Добавления в корзину всего';
  HEADERS[COL.convCartToOrder] = 'Конверсия из корзины в заказ по Ozon, %';
  HEADERS[COL.ordersCount] = 'Заказано товаров';
  HEADERS[COL.convOrderToBuyout] = 'Конверсия из заказа в выкуп, %';
  HEADERS[COL.buyoutCount] = 'Выкуплено товаров';
  HEADERS[COL.avgPrice] = 'Средняя цена';
  HEADERS[COL.priceIndex] = 'Индекс цен';
  HEADERS[COL.adrr] = 'ДРР, %';
  HEADERS[COL.stockEnd] = 'Остаток на конец периода';
  HEADERS[COL.reviews] = 'Отзывы';
  HEADERS[COL.rating] = 'Рейтинг товара';

  /* Группы (строка 10). Для объединённых столбцов A–I строка 10
     содержит и само значение заголовка: «Товары», «Схема работы»,
     «SKU», «Артикул» — как в оригинальных отчётах Ozon. */
  var GROUPS = {};
  GROUPS[COL.name] = 'Товары';
  GROUPS[COL.scheme] = 'Схема работы';
  GROUPS[COL.sku] = 'SKU';
  GROUPS[COL.article] = 'Артикул';
  GROUPS[COL.orderSum] = 'Заказы'; GROUPS[COL.position] = 'Показы';
  GROUPS[COL.viewsTotal] = 'Показы'; GROUPS[COL.viewsSearch] = 'Показы в поиске';
  GROUPS[COL.cartFromSearch] = 'Добавления в корзину'; GROUPS[COL.visits] = 'Воронка';
  GROUPS[COL.convCardToCart] = 'Воронка'; GROUPS[COL.cartFromCard] = 'Добавления в корзину';
  GROUPS[COL.cartTotal] = 'Добавления в корзину'; GROUPS[COL.convCartToOrder] = 'Воронка';
  GROUPS[COL.ordersCount] = 'Заказы'; GROUPS[COL.convOrderToBuyout] = 'Выкупы';
  GROUPS[COL.buyoutCount] = 'Выкупы'; GROUPS[COL.avgPrice] = 'Цены';
  GROUPS[COL.priceIndex] = 'Цены'; GROUPS[COL.adrr] = 'Реклама';
  GROUPS[COL.stockEnd] = 'Остатки'; GROUPS[COL.reviews] = 'Отзывы';
  GROUPS[COL.rating] = 'Отзывы';

  var DEFINITIONS = {};
  DEFINITIONS[COL.viewsTotal] = 'Показы всего — число показов карточки за период.';
  DEFINITIONS[COL.visits] = 'Посещения карточки товара — число переходов в карточку.';
  DEFINITIONS[COL.convCardToCart] = 'Конверсия из карточки в корзину, % — показатель Ozon.';
  DEFINITIONS[COL.convCartToOrder] = 'Конверсия из корзины в заказ по Ozon, % — показатель Ozon.';
  DEFINITIONS[COL.convOrderToBuyout] = 'Конверсия из заказа в выкуп, % — показатель Ozon.';
  DEFINITIONS[COL.adrr] = 'ДРР, % — доля рекламных расходов в заказах.';
  DEFINITIONS[COL.cartFromSearch] = 'Добавления в корзину напрямую из поиска и каталога (минуя карточку).';

  /* ---------- Синтетические товары ----------
     Задаются «сырые» абсолютные показатели; относительные Ozon
     вычисляются из них, чтобы отчёт был внутренне согласован.
     null — отсутствующее значение (проверка на «—» без нулей).
     Неделя 2: AT заметно ниже — незавершённые выкупы свежей недели. */
  var PRODUCTS = [
    { sku: '101101', article: 'KL-CUP-250', name: 'Чашка детская с трубочкой, 250 мл', scheme: 'FBS',
      w1: { views: 21300, visits: 1980, cart: 342, orders: 48, buyout: 39, sum: 58080, pos: 14, price: 1210, rIdx: 0.94, adrr: 7.2, stock: 148, rev: 62, rat: 4.8 },
      w2: { views: 28100, visits: 2610, cart: 455, orders: 62, buyout: 34, sum: 73160, pos: 9,  price: 1180, rIdx: 0.95, adrr: 8.4, stock: 111, rev: 64, rat: 4.8 } },
    { sku: '101102', article: 'KL-SPN-6', name: 'Набор ложек с футляром, 6 шт', scheme: 'FBS',
      w1: { views: 17800, visits: 1520, cart: 298, orders: 35, buyout: 29, sum: 39480, pos: 11, price: 1128, rIdx: 1.02, adrr: 5.1, stock: 96, rev: 41, rat: 4.7 },
      w2: { views: 16400, visits: 1290, cart: 214, orders: 21, buyout: 11, sum: 22680, pos: 19, price: 1080, rIdx: 1.08, adrr: 6.3, stock: 88, rev: 42, rat: 4.7 } },
    { sku: '101103', article: 'KL-BIB-3', name: 'Слюнявчики набором, 3 шт', scheme: 'FBO',
      w1: { views: 12500, visits: 890, cart: 176, orders: 22, buyout: 18, sum: 21120, pos: 23, price: 960, rIdx: 0.99, adrr: 9.8, stock: 64, rev: 27, rat: 4.6 },
      w2: { views: 13100, visits: null, cart: 118, orders: 9, buyout: 4, sum: 8640, pos: 31, price: 960, rIdx: 1.05, adrr: 11.5, stock: 57, rev: 28, rat: 4.6 } },
    { sku: '101104', article: 'KL-BOW-K', name: 'Набор резинок для волос kids', scheme: 'FBS',
      w1: { views: 30200, visits: 2410, cart: 508, orders: 56, buyout: 47, sum: 52832, pos: 7, price: 944, rIdx: 0.97, adrr: 4.2, stock: 210, rev: 88, rat: 4.9 },
      w2: { views: 31500, visits: 2520, cart: 531, orders: 58, buyout: 31, sum: 53940, pos: 8, price: 930, rIdx: 0.98, adrr: 4.5, stock: 195, rev: 90, rat: 4.9 } },
    { sku: '101105', article: 'KL-TBTH-Gel', name: 'Паста зубная детская, гель 50 мл', scheme: 'FBO',
      w1: { views: 19000, visits: 1730, cart: 358, orders: 41, buyout: 34, sum: 27470, pos: 16, price: 670, rIdx: 1.03, adrr: null, stock: 130, rev: 33, rat: 4.5 },
      w2: { views: 18200, visits: 1610, cart: 302, orders: 33, buyout: 18, sum: 21780, pos: 15, price: 660, rIdx: 1.03, adrr: null, stock: 121, rev: 34, rat: 4.5 } },
    { sku: '101106', article: 'KL-RUC-M', name: 'Рюкзак детский малый, принт', scheme: 'FBS',
      w1: { views: 9800, visits: 760, cart: 141, orders: 18, buyout: 15, sum: 37260, pos: 27, price: 2070, rIdx: 1.01, adrr: 6.6, stock: 44, rev: 19, rat: 4.8 },
      w2: { views: 11900, visits: 940, cart: 189, orders: 24, buyout: 13, sum: 50880, pos: 22, price: 2120, rIdx: 1.0, adrr: 6.1, stock: 37, rev: 20, rat: 4.8 } },
    { sku: '101107', article: 'KL-SET-Gift', name: 'Подарочный набор «Малыш», 5 предметов', scheme: 'FBS',
      w1: { views: 26400, visits: 2230, cart: 396, orders: 64, buyout: 53, sum: 147840, pos: 12, price: 2310, rIdx: 0.96, adrr: 8.9, stock: 82, rev: 51, rat: 4.7 },
      w2: { views: 22700, visits: 1740, cart: 265, orders: 44, buyout: 25, sum: 102960, pos: 18, price: 2340, rIdx: 0.97, adrr: 9.6, stock: 74, rev: 53, rat: 4.7 } },
    { sku: '101108', article: 'KL-SIP-100', name: 'Стакан-непроливайка 350 мл', scheme: 'FBS',
      w1: { views: 11200, visits: 940, cart: 163, orders: 27, buyout: 22, sum: 31050, pos: 20, price: 1150, rIdx: 0.99, adrr: 5.8, stock: 77, rev: 24, rat: 4.6 },
      w2: { views: 11900, visits: 1010, cart: 171, orders: 25, buyout: 14, sum: 28750, pos: 21, price: 1150, rIdx: 1.0, adrr: 5.5, stock: 70, rev: 25, rat: 4.6 } },
    { sku: '101109', article: 'KL-TRK-3L', name: 'Трек-сортер с машинками, 3 уровня', scheme: 'FBS',
      w1: { views: 24600, visits: 2050, cart: 402, orders: 52, buyout: 43, sum: 132600, pos: 10, price: 2550, rIdx: 0.95, adrr: 7.4, stock: 58, rev: 47, rat: 4.8 },
      w2: { views: 33400, visits: 2780, cart: 567, orders: 71, buyout: 39, sum: 185270, pos: 6, price: 2610, rIdx: 0.96, adrr: 7.9, stock: 9, rev: 49, rat: 4.8 } },
    /* Товар только в неделе 1: сопоставление по SKU не найдёт пару */
    { sku: '101110', article: 'KL-DUCK', name: 'Уточка для ванны светящаяся', scheme: 'FBO',
      w1: { views: 7900, visits: 610, cart: 108, orders: 15, buyout: 13, sum: 12480, pos: 29, price: 832, rIdx: 1.04, adrr: 3.9, stock: 26, rev: 12, rat: 4.4 },
      w2: null }
  ];

  /* Дубликат SKU 101107 в ОБОИХ неделях: повторная строка (разделение
     строки в отчёте) — показы, посещения, корзина отсутствуют (null),
     есть только заказы/сумма. Относительные показатели null — их
     нельзя суммировать вслепую (поправка 4 методологии). */
  var DUP_ROWS = {
    1: { sku: '101107', article: 'KL-SET-Gift', name: 'Подарочный набор «Малыш», 5 предметов', scheme: 'FBS',
      views: null, visits: null, cart: null, cartFromSearch: null,
      orders: 6, buyout: 5, sum: 13860, pos: 12, price: null, rIdx: null, adrr: null, stock: null, rev: null, rat: null },
    2: { sku: '101107', article: 'KL-SET-Gift', name: 'Подарочный набор «Малыш», 5 предметов', scheme: 'FBS',
      views: null, visits: null, cart: null, cartFromSearch: null,
      orders: 4, buyout: 2, sum: 9360, pos: 18, price: null, rIdx: null, adrr: null, stock: null, rev: null, rat: null }
  };

  /* Процентные поля: приходят как доля (0.125) с Excel-форматом % */
  var PCT_COLS = [COL.convCardToCart, COL.convCartToOrder, COL.convOrderToBuyout, COL.adrr];

  function round1(n) { return n === null ? null : Math.round(n * 10) / 10; }

  /* Сборка одной строки товара (массив длиной до BT) */
  function productRow(w) {
    var cartFromSearch = (w.cartFromSearch !== undefined) ? w.cartFromSearch
      : (w.cart === null ? null : Math.round(w.cart * 0.62));
    var cartFromCard = (w.cart === null) ? null : w.cart - cartFromSearch;
    var convCard = (w.visits === null || cartFromCard === null) ? null : round1(cartFromCard / w.visits * 100);
    var convCart = (w.cart === null || w.cart === 0) ? null : round1(w.orders / w.cart * 100);
    var convBuy = (w.orders === null || w.orders === 0) ? null : round1(w.buyout / w.orders * 100);
    var a = [];
    a[COL.name] = w.name; a[COL.scheme] = w.scheme; a[COL.sku] = w.sku; a[COL.article] = w.article;
    a[COL.orderSum] = w.sum; a[COL.position] = w.pos;
    a[COL.viewsTotal] = w.views; a[COL.viewsSearch] = w.views === null ? null : Math.round(w.views * 0.83);
    a[COL.cartFromSearch] = cartFromSearch; a[COL.visits] = w.visits;
    a[COL.convCardToCart] = convCard; a[COL.cartFromCard] = cartFromCard; a[COL.cartTotal] = w.cart;
    a[COL.convCartToOrder] = convCart; a[COL.ordersCount] = w.orders;
    a[COL.convOrderToBuyout] = convBuy; a[COL.buyoutCount] = w.buyout;
    a[COL.avgPrice] = w.price; a[COL.priceIndex] = w.rIdx; a[COL.adrr] = w.adrr;
    a[COL.stockEnd] = w.stock; a[COL.reviews] = w.rev; a[COL.rating] = w.rat;
    return a;
  }

  /* Итог магазина (строка 13): абсолютные — суммы,
     относительные — вычислены из сумм (проценты не суммируются) */
  function totalsRow(productRowsList) {
    var sums = function (col) {
      var total = 0, any = false;
      productRowsList.forEach(function (r) {
        if (typeof r[col] === 'number') { total += r[col]; any = true; }
      });
      return any ? total : null;
    };
    var views = sums(COL.viewsTotal), visits = sums(COL.visits),
      cartFromSearch = sums(COL.cartFromSearch), cartFromCard = sums(COL.cartFromCard),
      cartTotal = sums(COL.cartTotal), orders = sums(COL.ordersCount),
      buyout = sums(COL.buyoutCount), orderSum = sums(COL.orderSum);
    var a = [];
    /* Как в оригинальных отчётах Ozon: A13 = «Итого и среднее»,
       G13/H13/I13 = «–» (прочерки-заполнители, не нули) */
    a[COL.name] = 'Итого и среднее';
    a[COL.scheme] = '–'; a[COL.sku] = '–'; a[COL.article] = '–';
    a[COL.orderSum] = orderSum; a[COL.position] = 18;
    a[COL.viewsTotal] = views; a[COL.viewsSearch] = sums(COL.viewsSearch);
    a[COL.cartFromSearch] = cartFromSearch; a[COL.visits] = visits;
    a[COL.convCardToCart] = (visits > 0 && cartFromCard !== null) ? round1(cartFromCard / visits * 100) : null;
    a[COL.cartFromCard] = cartFromCard; a[COL.cartTotal] = cartTotal;
    a[COL.convCartToOrder] = (cartTotal > 0) ? round1(orders / cartTotal * 100) : null;
    a[COL.ordersCount] = orders;
    a[COL.convOrderToBuyout] = (orders > 0) ? round1(buyout / orders * 100) : null;
    a[COL.buyoutCount] = buyout;
    a[COL.avgPrice] = (orders > 0 && orderSum !== null) ? Math.round(orderSum / orders) : null;
    a[COL.priceIndex] = 0.99; a[COL.adrr] = 7.3; a[COL.stockEnd] = sums(COL.stockEnd);
    a[COL.reviews] = sums(COL.reviews); a[COL.rating] = 4.7;
    return a;
  }

  /* Строка из разреженного объекта {colIndex: текст} */
  function fieldsRow(map) {
    var a = [];
    Object.keys(map).forEach(function (k) { a[+k] = map[k]; });
    return a;
  }

  /* ---------- Сборка книги: шапка (0–11) → итог (12) → товары (13+) ---------- */
  function buildWorkbook(weekIdx) {
    var week = META.weeks.filter(function (w) { return w.index === weekIdx; })[0];

    /* Строки 1–12 (индексы 0–11) */
    var head = [];
    head[0] = ['Общая статистика: ' + week.startText + ' - ' + week.endText + ' (7 дней)'];
    head[1] = ['Расширенный отчёт аналитики'];
    head[2] = ['Группировка: товары'];
    head[3] = ['Все данные в файле синтетические — подготовлены для демонстрации анализатора.'];
    head[7] = ['Продавец: ' + META.seller];
    head[9] = fieldsRow(GROUPS);
    head[10] = fieldsRow(HEADERS);
    head[11] = fieldsRow(DEFINITIONS);

    /* Товарные строки (строки 14+, индексы 13+) */
    var productRows = [];
    PRODUCTS.forEach(function (p) {
      var w = weekIdx === 1 ? p.w1 : p.w2;
      if (w) {
        productRows.push(productRow({ sku: p.sku, article: p.article, name: p.name, scheme: p.scheme,
          views: w.views, visits: w.visits, cart: w.cart, orders: w.orders, buyout: w.buyout,
          sum: w.sum, pos: w.pos, price: w.price, rIdx: w.rIdx, adrr: w.adrr, stock: w.stock,
          rev: w.rev, rat: w.rat }));
        var dup = DUP_ROWS[weekIdx];
        if (dup && dup.sku === p.sku) productRows.push(productRow(dup));
      }
    });

    /* Полный лист: шапка → итог магазина → товары */
    var aoa = head.concat([totalsRow(productRows)], productRows);
    var ws = XLSX.utils.aoa_to_sheet(aoa.map(function (r) { return r || []; }));

    /* Процентные ячейки товаров: доля (0.125) + формат '%' */
    productRows.forEach(function (r, i) {
      var rowIdx = 13 + i;
      PCT_COLS.forEach(function (colIdx) {
        var addr = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx });
        var cell = ws[addr];
        if (cell && typeof cell.v === 'number') { cell.v = cell.v / 100; cell.z = '0.0%'; }
      });
    });

    ws['!cols'] = new Array(72).fill({ wch: 18 });
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 20 } },
      { s: { r: 7, c: 0 }, e: { r: 7, c: 10 } },
      /* Вертикальные склейки заголовков A–I между строками 10 и 11 */
      { s: { r: 9, c: COL.name }, e: { r: 10, c: COL.name } },
      { s: { r: 9, c: COL.scheme }, e: { r: 10, c: COL.scheme } },
      { s: { r: 9, c: COL.sku }, e: { r: 10, c: COL.sku } },
      { s: { r: 9, c: COL.article }, e: { r: 10, c: COL.article } }
    ];

    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Детальный отчёт');
    return wb;
  }

  var api = {
    version: '0.2.3 (структура оригинальных отчётов)',
    META: META,
    COLUMNS: COL,
    HEADERS: HEADERS,
    buildWorkbook: buildWorkbook,
    /* Массив байтов готового XLSX — тот же вход, что и у реальных файлов */
    buildBytes: function (weekIdx) {
      return XLSX.write(buildWorkbook(weekIdx), { bookType: 'xlsx', type: 'array' });
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.FunnelFixtures = api;
})(typeof window !== 'undefined' ? window : global);
