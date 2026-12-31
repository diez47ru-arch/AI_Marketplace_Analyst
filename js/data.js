/* ============================================================
   js/data.js — ДЕМО-ДАННЫЕ ДЕМОНСТРАЦИОННОЙ ПАНЕЛИ
   ------------------------------------------------------------
   ВАЖНО: ЭТО ТЕСТОВЫЕ ДАННЫЕ. Все магазины вымышленные,
   все цифры придуманы для демонстрации интерфейса.
   Никакие реальные кабинеты, API и магазины не подключены.
   ------------------------------------------------------------
   Структура: DEMO_DATA[магазин].ozon.{разделы}
   Каждый раздел читается в js/app.js и рисуется в js/charts.js.
============================================================ */

/* Помощник: детерминированная «случайность» — данные всегда одинаковые */
function demoNoise(i, seed) {
  var x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x); // 0..1, фиксированное для каждого i
}

/* Помощник: дневной ряд за N дней (растущий тренд + зерно-шум) */
function demoSeries(days, base, trend, noiseShare, seed) {
  var out = [];
  for (var i = 0; i < days; i++) {
    var wobble = (demoNoise(i, seed) - 0.5) * 2 * noiseShare * base; // ±доля от базы
    var v = base + trend * i + wobble;
    var dow = (i + 3) % 7; // «выходные» проседают (зерно: 5,6)
    if (dow === 5 || dow === 6) v *= 0.88;
    out.push(Math.round(v));
  }
  return out;
}

/* 30 дневных подписей ноября (тестовый период: 1–30 ноября) */
var DEMO_DAYS = [];
for (var d = 1; d <= 30; d++) DEMO_DAYS.push(d + ' ноя');

var DEMO_DATA = {

  /* ---------- Магазин «Альфа» (крупный, тестовый) ---------- */
  alpha: {
    ozon: {
      overview: {
        kpis: [
          { id:'revenue', label:'Выручка', ico:'i-bars',  value:2413800, delta:+12.4, format:'money' },
          { id:'profit',  label:'Прибыль', ico:'i-spark', value:284300,  delta:+8.6,  format:'money' },
          { id:'margin',  label:'Маржа',   ico:'i-clock', value:11.47,   delta:+1.2,  format:'percent' },
          { id:'drr',     label:'ДРР',     ico:'i-mega',  value:11.8,    delta:-0.9,  format:'percent', hint:'Ниже — лучше' }
        ],
        revenueSeries: demoSeries(30, 68000, 1300, 0.14, 1),
        aiBanner: { count:5, text:'Обнаружено 5 проблемных артикулов с потенциалом роста прибыли до +18%.' }
      },
      products: [
        { sku:'А-1041', name:'Футболка оверсайз, чёрная',   revenue:412000, cost:186000, commission:45300, logistics:52400, ads:18600, profit:74200,  margin:18.0 },
        { sku:'А-1087', name:'Худи детское, мятное',        revenue:376000, cost:158000, commission:41400, logistics:47200, ads:15800, profit:87600,  margin:23.3 },
        { sku:'А-1112', name:'Кроссовки беговые, синие',    revenue:338000, cost:172000, commission:37200, logistics:43300, ads:28600, profit:-8100,  margin:-2.4 },
        { sku:'А-1156', name:'Термокружка 500 мл',          revenue:291000, cost:118000, commission:32000, logistics:36800, ads:9600,   profit:69200,  margin:23.8 },
        { sku:'А-1183', name:'Носки набор 5 пар',           revenue:246000, cost:132000, commission:27000, logistics:21400, ads:7300,   profit:33400,  margin:13.6 },
        { sku:'А-1204', name:'Чехол для телефона универс.', revenue:224000, cost:118000, commission:24600, logistics:19800, ads:12400,  profit:12600,  margin:5.6  },
        { sku:'А-1251', name:'Зонт автоматический',         revenue:187000, cost:96000,  commission:20600, logistics:26800, ads:6100,   profit:14200,  margin:7.6  },
        { sku:'А-1299', name:'Пояс для йоги',               revenue:139600, cost:82000,  commission:15300, logistics:14200, ads:4800,   profit:-11700, margin:-8.4 }
      ],
      ads: {
        targetDrr:12,
        daily: demoSeries(30, 7900, 90, 0.18, 2),
        campaigns: [
          { name:'Альфа — футболка оверсайз',  type:'Поиск',      spend:48200, ctr:4.1, cpc:34, orders:214, revenue:649000, drr:7.4  },
          { name:'Альфа — худи детское',       type:'Поиск',      spend:41500, ctr:5.3, cpc:29, orders:198, revenue:587000, drr:7.1  },
          { name:'Альфа — кроссовки беговые',  type:'Поиск',      spend:52300, ctr:2.8, cpc:52, orders:96,  revenue:274000, drr:19.1 },
          { name:'Альфа — автокампания сезон', type:'Автокампания',spend:36800, ctr:3.4, cpc:21, orders:152, revenue:351000, drr:10.5 },
          { name:'Альфа — термокружка',        type:'Баннеры',    spend:18900, ctr:2.2, cpc:18, orders:87,  revenue:223000, drr:8.5  },
          { name:'Альфа — зонт автоматич.',    type:'Баннеры',    spend:14700, ctr:1.9, cpc:24, orders:41,  revenue:98000,  drr:15.0 }
        ]
      },
      funnel: [
        { sku:'А-1087', name:'Худи детское, мятное',
          impressions:186400, clicks:11200, cart:1780, orders:690, buys:603 },
        { sku:'А-1041', name:'Футболка оверсайз, чёрная',
          impressions:204800, clicks:9400,  cart:1320, orders:520, buys:472 },
        { sku:'А-1112', name:'Кроссовки беговые, синие',
          impressions:168200, clicks:7300,  cart:1410, orders:341, buys:247 },
        { sku:'А-1299', name:'Пояс для йоги',
          impressions:97400,  clicks:2600,  cart:880,  orders:147, buys:98   }
      ],
      stock: [
        { sku:'А-1087', name:'Худи детское, мятное',       stock:412, daily:41, daysLeft:10.0 },
        { sku:'А-1041', name:'Футболка оверсайз, чёрная',  stock:688, daily:34, daysLeft:20.2 },
        { sku:'А-1112', name:'Кроссовки беговые, синие',   stock:97,  daily:39, daysLeft:2.5  },
        { sku:'А-1156', name:'Термокружка 500 мл',         stock:530, daily:27, daysLeft:19.6 },
        { sku:'А-1299', name:'Пояс для йоги',              stock:344, daily:6,  daysLeft:57.3 }
      ],
      /* Дни запаса окрашиваются: <7 красный, <14 жёлтый, иначе зелёный */
      planfact: {
        planTotal:2600000, execPercent:92.8, factDaily:demoSeries(30,68000,1300,0.14,1).slice(0,26),
        planDaily:demoSeries(30,83000,900,0.05,3)
      },
      aiRecs: [
        { prio:1, sku:'А-1112', name:'Кроссовки беговые, синие', problem:'Товар убыточный: маржа −2,4%',
          cause:'Реклама съедает 8,5% выручки при ДРР кампании 19,1% (целевой — 12%). Выкупаемость 72%.',
          action:'Снизить ставку кампании «кроссовки беговые» на 30% и поднять цену на 4% до выхода на ДРР ≤ 12%.',
          effect:'+9 800 ₽ прибыли в месяц на артикуле' },
        { prio:1, sku:'А-1112', name:'Кроссовки беговые, синие', problem:'Дефицит через 2–3 дня',
          cause:'Остатка 97 шт. хватит на 2,5 дня при скорости 39 шт./день.',
          action:'Срочно поставить 500 шт. (кластер Юг) — срок поставки 5 дней.',
          effect:'Предотвращённая потеря выручки ≈ 450 000 ₽' },
        { prio:2, sku:'А-1299', name:'Пояс для йоги', problem:'Товар убыточный: маржа −8,4%',
          cause:'Высокая логистика на единицу (26,8 тыс ₽ при малом чеке) и слабый спрос: 6 выкупов в день.',
          action:'Снизить цену на 12% для роста выкупаемости или вывести из ассортимента после распродажи остатка.',
          effect:'+11 700 ₽ прибыли в месяц (устранение убытка)' },
        { prio:2, sku:'А-1087', name:'Худи детское, мятное', problem:'Скорый дефицит на прибыльном товаре',
          cause:'Запас 10 дней при марже 23,3% — самый прибыльный артикул магазина.',
          action:'Плановая поставка 600 шт. на следующей неделе до подъёма цен у поставщика.',
          effect:'Защита ~200 000 ₽ прибыли в месяц' },
        { prio:3, sku:'А-1204', name:'Чехол для телефона универс.', problem:'Низкая маржа 5,6%',
          cause:'Себестоимость 52,7% выручки + реклама 5,5%. Комиссии и логистика в норме.',
          action:'Запросить у поставщика скидку 6% при новой партии — тест изменений через 14 дней.',
          effect:'+2 800 ₽ прибыли в месяц' }
      ]
    }
  },

  /* ---------- Магазин «Бета» (средний, тестовый) ---------- */
  beta: {
    ozon: {
      overview: {
        kpis: [
          { id:'revenue', label:'Выручка', ico:'i-bars',  value:978400, delta:+4.1,  format:'money' },
          { id:'profit',  label:'Прибыль', ico:'i-spark', value:88900,  delta:-6.3,  format:'money' },
          { id:'margin',  label:'Маржа',   ico:'i-clock', value:9.08,   delta:-0.95, format:'percent' },
          { id:'drr',     label:'ДРР',     ico:'i-mega',  value:14.6,   delta:+1.7,  format:'percent', hint:'Ниже — лучше' }
        ],
        revenueSeries: demoSeries(30, 28000, 420, 0.16, 5),
        aiBanner: { count:3, text:'Прибыль снижается: 3 артикула тянут маржу вниз. Причина — рост ДРР до 14,6%.' }
      },
      products: [
        { sku:'Б-2011', name:'Плёнка полировочная, matte', revenue:214000, cost:92000,  commission:23500, logistics:27800, ads:16400, profit:32600,  margin:15.2 },
        { sku:'Б-2064', name:'Набор контейнеров для еды',  revenue:198000, cost:84000,  commission:21800, logistics:24600, ads:11800, profit:39100,  margin:19.7 },
        { sku:'Б-2092', name:'Чехол для телефона универс.',revenue:172000, cost:91000,  commission:18900, logistics:15400, ads:15600, profit:-5400,  margin:-3.1 },
        { sku:'Б-2118', name:'Свечи ароматические, 3 шт.', revenue:158000, cost:64000,  commission:17400, logistics:18700, ads:8200,   profit:36700,  margin:23.2 },
        { sku:'Б-2140', name:'Скакалка скоростная',        revenue:124400, cost:71000,  commission:13700, logistics:12100, ads:6900,   profit:8700,   margin:7.0  },
        { sku:'Б-2199', name:'Коврик для мыши XXL',        revenue:112000, cost:68000,  commission:12300, logistics:10900, ads:5400,   profit:-2600,  margin:-2.3 }
      ],
      ads: {
        targetDrr:12,
        daily: demoSeries(30, 4300, 55, 0.2, 7),
        campaigns: [
          { name:'Бета — плёнка полировоч.',  type:'Поиск',        spend:31200, ctr:3.6, cpc:22, orders:118, revenue:342000, drr:9.1 },
          { name:'Бета — контейнеры',         type:'Поиск',        spend:24800, ctr:4.2, cpc:19, orders:104, revenue:311000, drr:8.0 },
          { name:'Бета — чехол универс.',     type:'Поиск',        spend:28900, ctr:2.4, cpc:38, orders:71,  revenue:151000, drr:19.1 },
          { name:'Бета — свечи ароматич.',    type:'Баннеры',      spend:14600, ctr:3.1, cpc:15, orders:78,  revenue:214000, drr:6.8 },
          { name:'Бета — автокампания осень', type:'Автокампания', spend:21300, ctr:2.9, cpc:17, orders:64,  revenue:118000, drr:18.1 }
        ]
      },
      funnel: [
        { sku:'Б-2118', name:'Свечи ароматические, 3 шт.',
          impressions:121600, clicks:8600, cart:1520, orders:574, buys:505 },
        { sku:'Б-2064', name:'Набор контейнеров для еды',
          impressions:143200, clicks:6900, cart:1180, orders:421, buys:358 },
        { sku:'Б-2092', name:'Чехол для телефона универс.',
          impressions:176800, clicks:4600, cart:1310, orders:292, buys:181 }
      ],
      stock: [
        { sku:'Б-2064', name:'Набор контейнеров для еды', stock:308, daily:24, daysLeft:12.8 },
        { sku:'Б-2118', name:'Свечи ароматические, 3 шт.', stock:410, daily:22, daysLeft:18.6 },
        { sku:'Б-2092', name:'Чехол для телефона универс.', stock:56, daily:18, daysLeft:3.1 },
        { sku:'Б-2011', name:'Плёнка полировочная, matte', stock:196, daily:11, daysLeft:17.8 }
      ],
      planfact: {
        planTotal:1150000, execPercent:85.1, factDaily:demoSeries(30,28000,420,0.16,5).slice(0,26),
        planDaily:demoSeries(30,37000,280,0.06,9)
      },
      aiRecs: [
        { prio:1, sku:'Б-2092', name:'Чехол для телефона универс.', problem:'Товар убыточный: маржа −3,1%',
          cause:'ДРР кампании 19,1% при целевом 12%: реклама расходует больше, чем приносит с учётом себестоимости.',
          action:'Остановить кампанию на 7 дней и включить повторно с ценой +5% — измерить разницу маржи.',
          effect:'+5 400 ₽ прибыли в месяц' },
        { prio:1, sku:'Б-2092', name:'Чехол для телефона универс.', problem:'Дефицит через 3 дня',
          cause:'56 шт. при скорости 18 шт./день.',
          action:'Поставить 280 шт. в кластеры Юг + Центр (срок 4–6 дней).',
          effect:'Предотвращённая потеря выручки ≈ 150 000 ₽' },
        { prio:2, sku:'Б-2199', name:'Коврик для мыши XXL', problem:'Товар убыточный: маржа −2,3%',
          cause:'Себестоимость 60,7% выручки, логистика крупногабарита 9,7%.',
          action:'Тест цены +7% на 14 дней; при сохранении падения конверсии — выводить из ассортимента.',
          effect:'+2 600 ₽ прибыли в месяц' },
        { prio:3, sku:'Б-2011', name:'Плёнка полировочная, matte', problem:'Прибыль падает, маржа на границе нормы',
          cause:'Реклама выросла на 22% за месяц при том же трафике — ставка CPC выросла с 19 до 22 ₽.',
          action:'Снизить ставки по нецелевым запросам на 15%.',
          effect:'Ожидаемое восстановление маржи до ~17%' }
      ]
    }
  },

  /* ---------- Магазин «Гамма» (малый, тестовый) ---------- */
  gamma: {
    ozon: {
      overview: {
        kpis: [
          { id:'revenue', label:'Выручка', ico:'i-bars',  value:461200, delta:-7.8,  format:'money' },
          { id:'profit',  label:'Прибыль', ico:'i-spark', value:21600,  delta:-21.4, format:'money' },
          { id:'margin',  label:'Маржа',   ico:'i-clock', value:4.68,   delta:-0.8,  format:'percent' },
          { id:'drr',     label:'ДРР',     ico:'i-mega',  value:16.9,   delta:+3.2,  format:'percent', hint:'Ниже — лучше' }
        ],
        revenueSeries: demoSeries(30, 14500, -110, 0.18, 11),
        aiBanner: { count:2, text:'Продажи падают 3 недели подряд. Реклама не окупается: ДРР 16,9% при целевом 12%.' }
      },
      products: [
        { sku:'Г-3005', name:'Бермуды детские, лён',   revenue:142000, cost:61000,  commission:15600, logistics:17800, ads:9800, profit:24400, margin:17.2 },
        { sku:'Г-3041', name:'Полотенце вафельное 2ш', revenue:118000, cost:54000,  commission:13000, logistics:14700, ads:7100, profit:18400, margin:15.6 },
        { sku:'Г-3088', name:'Тапочки домашние, XL',   revenue:96400,  cost:58000,  commission:10600, logistics:12400, ads:6400, profit:-4600, margin:-4.8 },
        { sku:'Г-3102', name:'Зонт автоматический',    revenue:68800,  cost:39000,  commission:7600,  logistics:9200,  ads:3100, profit:-1600, margin:-2.3 },
        { sku:'Г-3147', name:'Шоппер экокожа',         revenue:36000,  cost:17000,  commission:4000,  logistics:5100,  ads:1600, profit:6300,  margin:17.5 }
      ],
      ads: {
        targetDrr:12,
        daily: demoSeries(30, 2300, 28, 0.22, 13),
        campaigns: [
          { name:'Гамма — бермуды детские', type:'Поиск',        spend:14900, ctr:3.9, cpc:16, orders:52,  revenue:226000, drr:6.6 },
          { name:'Гамма — полотенца',       type:'Поиск',        spend:11200, ctr:3.1, cpc:18, orders:39,  revenue:161000, drr:7.0 },
          { name:'Гамма — тапочки XL',      type:'Поиск',        spend:12600, ctr:1.8, cpc:29, orders:22,  revenue:64000,  drr:19.7 },
          { name:'Гамма — автокампания',    type:'Автокампания', spend:8300,  ctr:2.2, cpc:14, orders:28,  revenue:58000,  drr:14.3 }
        ]
      },
      funnel: [
        { sku:'Г-3005', name:'Бермуды детские, лён',
          impressions:84200, clicks:5100, cart:830, orders:311, buys:272 },
        { sku:'Г-3088', name:'Тапочки домашние, XL',
          impressions:76400, clicks:2400, cart:710, orders:168, buys:104 },
        { sku:'Г-3102', name:'Зонт автоматический',
          impressions:61900, clicks:1700, cart:540, orders:112, buys:76 }
      ],
      stock: [
        { sku:'Г-3005', name:'Бермуды детские, лён',   stock:212, daily:14, daysLeft:15.1 },
        { sku:'Г-3041', name:'Полотенце вафельное 2ш', stock:286, daily:11, daysLeft:26.0 },
        { sku:'Г-3088', name:'Тапочки домашние, XL',   stock:64,  daily:9,  daysLeft:7.1  },
        { sku:'Г-3147', name:'Шоппер экокожа',         stock:88,  daily:2,  daysLeft:44.0 }
      ],
      planfact: {
        planTotal:540000, execPercent:85.4, factDaily:demoSeries(30,14500,-110,0.18,11).slice(0,26),
        planDaily:demoSeries(30,17500,80,0.05,17)
      },
      aiRecs: [
        { prio:1, sku:'Г-3088', name:'Тапочки домашние, XL', problem:'Товар убыточный: маржа −4,8%',
          cause:'ДРР кампании 19,7% (целевой 12%) + слабая выкупаемость 62%: корзину набирают, но не выкупают.',
          action:'Пауза кампании на 7 дней, тест цены −8% и порога бесплатной доставки.',
          effect:'+4 600 ₽ прибыли в месяц' },
        { prio:1, sku:'Г-3088', name:'Тапочки домашние, XL', problem:'Остаток 7 дней',
          cause:'64 шт. при скорости 9 шт./день.',
          action:'Не пополнять до результата теста — решение о выводе артикула.',
          effect:'Исключён риск замороженных денег в убыточном товаре' },
        { prio:2, sku:'Г-3102', name:'Зонт автоматический', problem:'Товар убыточный: маржа −2,3%',
          cause:'Сезонный спрос ушёл: продажи падают, но реклама продолжает показываться.',
          action:'Остановить кампанию «зонт автоматич.» до следующего сезона.',
          effect:'+3 100 ₽ рекламы в месяц возвращается в прибыль' },
        { prio:3, sku:'Г-3005', name:'Бермуды детские, лён', problem:'Прибыльный товар — масштабировать',
          cause:'Маржа 17,2% при растущей воронке: конверсия в корзину 16,3% — выше средней панели.',
          action:'Увеличить остаток в следующей поставке на 30%, включить баннерную кампанию с ДРР ≤ 8%.',
          effect:'Потенциал +8 000 ₽ прибыли в месяц' }
      ]
    }
  }
};
