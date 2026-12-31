/* ============================================================
   Тесты этапа 3: сопоставление и метрики (синтетика этапа 2)
   Ожидаемые значения заранее посчитаны вручную.
============================================================ */
'use strict';
const PROJ = require('path').resolve(__dirname, '..');
global.window = {};
global.XLSX = require(PROJ + '/js/vendor/xlsx.full.min.js');
require(PROJ + '/js/funnel/parse.js');
require(PROJ + '/js/funnel/fixtures.js');
require(PROJ + '/js/funnel/analyze.js');

const P = global.window.FunnelParse;
const F = global.window.FunnelFixtures;
const A = global.window.FunnelAnalyze;
const COL = F.COLUMNS;
let fails = 0, checks = 0;
function check(name, cond, extra) {
  checks++;
  if (!cond) { fails++; console.log('FAIL: ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); }
  else console.log('ok: ' + name);
}
function near(a, b, eps) { return a !== null && a !== undefined && Math.abs(a - b) <= (eps || 0.011); }
function bytes(wb) { return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }); }
function cloneWithWeek(idx, mutator) {
  const wb = F.buildWorkbook(idx);
  mutator(wb.Sheets[wb.SheetNames[0]]);
  return P.parseWorkbook(bytes(wb), 'clone' + idx + '.xlsx');
}
function setCell(ws, r, c, v) {
  const addr = XLSX.utils.encode_cell({ r: r, c: c });
  if (v === null) delete ws[addr]; else ws[addr] = { v: v, t: typeof v === 'number' ? 'n' : 's' };
  const range = XLSX.utils.decode_range(ws['!ref']);
  range.e.r = Math.max(range.e.r, r); range.e.c = Math.max(range.e.c, c);
  ws['!ref'] = XLSX.utils.encode_range(range);
}
function getRowValues(ws, r) {
  const arr = [];
  for (let c = 0; c <= 71; c++) {
    const cell = ws[XLSX.utils.encode_cell({ r: r, c: c })];
    /* Объект-ячейка сохраняет процентный формат (z) копии */
    arr.push(cell ? { v: cell.v, t: cell.t, z: cell.z } : null);
  }
  return arr;
}
function addRows(ws, rows) {
  const range = XLSX.utils.decode_range(ws['!ref']);
  const start = range.e.r + 1;
  XLSX.utils.sheet_add_aoa(ws, rows, { origin: { r: start, c: 0 } });
  range.e.r = start + rows.length - 1;
  ws['!ref'] = XLSX.utils.encode_range(range);
}
function findMatch(an, sku) { return an.matches.filter(m => m.sku === sku)[0]; }
function analysis(m1, m2) { return A.analyzeTwoWeeks(m1, m2); }
/* Строка товара без SKU по позиции: имя, схема, артикул + значения */
function duckRow() {
  const a = [];
  a[COL.name] = 'Уточка для ванны светящаяся'; a[COL.scheme] = 'FBO'; a[COL.article] = 'KL-DUCK';
  a[COL.orderSum] = 9360; a[COL.position] = 29; a[COL.viewsTotal] = 8100; a[COL.viewsSearch] = 6723;
  a[COL.cartFromSearch] = 74; a[COL.visits] = 620; a[COL.convCardToCart] = 7.4;
  a[COL.cartFromCard] = 46; a[COL.cartTotal] = 120; a[COL.convCartToOrder] = 5.8;
  a[COL.ordersCount] = 7; a[COL.convOrderToBuyout] = 85.7; a[COL.buyoutCount] = 6;
  a[COL.avgPrice] = 1337; a[COL.priceIndex] = 1.05; a[COL.adrr] = 3.9;
  a[COL.stockEnd] = 20; a[COL.reviews] = 12; a[COL.rating] = 4.4;
  return a;
}

/* ---------- Базовые фикстуры ---------- */
const m1 = P.parseWorkbook(F.buildBytes(1), 'w1.xlsx');
const m2 = P.parseWorkbook(F.buildBytes(2), 'w2.xlsx');
const an = analysis(m1, m2);

check('статистика: matched 9, missing 1 (101110), new 0',
  an.stats.matched === 9 && an.stats.missing === 1 && an.stats.newInWeek2 === 0, an.stats);
check('резервное сопоставление не сработало без повода (matchedByArticle 0)', an.stats.matchedByArticle === 0);
const duck = findMatch(an, '101110');
check('101110: отсутствует во 2-й неделе', duck.status === 'missing' && duck.values2 === null && duck.values1.orderSum === 12480, duck && duck.status);

/* 101101: значения и динамика (ручной расчёт) */
const cup = findMatch(an, '101101');
check('101101: показы 21300 → 28100, Δ 6800, Δ% 31,9249 (сырое)',
  cup.values1.viewsTotal === 21300 && cup.values2.viewsTotal === 28100 &&
  cup.dynamics.viewsTotal.delta === 6800 && near(cup.dynamics.viewsTotal.rel, 31.9249, 0.011),
  cup.dynamics.viewsTotal);
check('101101: конверсия корзина→заказ 14,0 → 13,6 (Δ −0,4 п.п., rel −2,86%)',
  near(cup.dynamics.convCartToOrder.old, 14.0, 1e-6) && near(cup.dynamics.convCartToOrder.nw, 13.6, 1e-6) &&
  near(cup.dynamics.convCartToOrder.delta, -0.4, 0.011) && near(cup.dynamics.convCartToOrder.rel, -2.8571, 0.05),
  cup.dynamics.convCartToOrder);
check('101101: расчётный показатель переходов (сырой): 10,2464 → 10,2393',
  near(cup.dynamics.rateToVisit.old, 10.2464, 0.011) && near(cup.dynamics.rateToVisit.nw, 10.2393, 0.011) &&
  cup.dynamics.rateToVisit.isCalc === true, cup.dynamics.rateToVisit);
check('101101: из карточки 130 → 173 (Δ 43)',
  cup.values1.cartFromCard === 130 && cup.values2.cartFromCard === 173 && cup.dynamics.cartFromCard.delta === 43);
check('101101: сумма заказов +15080 (Δ% 25,9642, сырое)',
  cup.dynamics.orderSum.delta === 15080 && near(cup.dynamics.orderSum.rel, 25.9642, 0.011),
  cup.dynamics.orderSum);

/* 101107 (конфликтующие повторы фикстур): конфликтные поля исключены */
const gift = findMatch(an, '101107');
check('101107: помечен неоднозначным; заказы/выкуп/сумма исключены (null, не 0)',
  gift.ambiguous === true && gift.values1.ordersCount === null && gift.values1.buyoutCount === null &&
  gift.values1.orderSum === null, gift.values1);
check('101107: согласованное сохранено (показы 26400, корзина 396)',
  gift.values1.viewsTotal === 26400 && gift.values1.cartTotal === 396);
check('предупреждение о неоднозначности 101107 — названия показателей на русском',
  an.warnings.some(w => w.indexOf('101107') >= 0 && w.indexOf('не объединялись') >= 0 &&
    w.indexOf('сумма заказов') >= 0 && w.indexOf('выкуплено товаров') >= 0), an.warnings);
check('относительная динамика конверсии товара: −2,9% при базе 14,0',
  near(cup.dynamics.convCartToOrder.rel, -2.857, 0.05), cup.dynamics.convCartToOrder.rel);

/* ---------- Официальные итоги магазина (строка 13) ---------- */
const s = an.store;
check('КПИ нед. 1 из официального итога: заказы 384, сумма 574072',
  s.values1.ordersCount === 384 && s.values1.orderSum === 574072, s.values1);
check('КПИ нед. 2: заказы 351, сумма 557420, выкуп 191',
  s.values2.ordersCount === 351 && s.values2.orderSum === 557420 && s.values2.buyoutCount === 191, s.values2);
check('показы: 180700 → 187200 (Δ 6500, Δ% 3,5971)',
  s.values1.viewsTotal === 180700 && s.values2.viewsTotal === 187200 &&
  s.dynamics.viewsTotal.delta === 6500 && near(s.dynamics.viewsTotal.rel, 3.5971, 0.011),
  s.dynamics.viewsTotal);
check('посещения: 15120 → 14500', s.values1.visits === 15120 && s.values2.visits === 14500);
check('прямые добавления из поиска: 1793 → 1743 (Δ −50)',
  s.values1.cartFromSearch === 1793 && s.values2.cartFromSearch === 1743 && s.dynamics.cartFromSearch.delta === -50,
  [s.values1.cartFromSearch, s.values2.cartFromSearch]);
check('из карточки: 1099 → 1069; всего 2892 → 2812',
  s.values1.cartFromCard === 1099 && s.values2.cartFromCard === 1069 &&
  s.values1.cartTotal === 2892 && s.values2.cartTotal === 2812);
check('конверсии магазина: корзина→заказ 13,3 → 12,5 (Δ −0,8 п.п.)',
  near(s.values1.convCartToOrder, 13.3, 1e-6) && near(s.values2.convCartToOrder, 12.5, 1e-6) &&
  near(s.dynamics.convCartToOrder.delta, -0.8, 0.011), s.dynamics.convCartToOrder);
check('выкуп: 82,8 → 54,4 (Δ −28,4 п.п.), помечен предварительно',
  near(s.values1.convOrderToBuyout, 82.8, 1e-6) && near(s.values2.convOrderToBuyout, 54.4, 1e-6) &&
  near(s.dynamics.convOrderToBuyout.delta, -28.4, 0.011) && s.buyoutPreliminary === true);
check('расчётный показатель переходов магазина (сырой): 9,1309 → 8,3957',
  near(s.dynamics.rateToVisit.old, 9.1309, 0.011) && near(s.dynamics.rateToVisit.nw, 8.3957, 0.011),
  s.dynamics.rateToVisit);
check('относительная динамика конверсий магазина (положительная база): −6,0% и −34,3%',
  near(s.dynamics.convCartToOrder.rel, -6.0150, 0.05) && near(s.dynamics.convOrderToBuyout.rel, -34.2995, 0.05),
  [s.dynamics.convCartToOrder.rel, s.dynamics.convOrderToBuyout.rel]);
check('относительная динамика расчётного показателя магазина: −8,05%',
  near(s.dynamics.rateToVisit.rel, -8.047, 0.06), s.dynamics.rateToVisit.rel);

/* ---------- Замечание 1: одинаковые повторы — один раз, без суммы ---------- */
const anIdentical = analysis(cloneWithWeek(1, ws => addRows(ws, [getRowValues(ws, 13)])), m2);
const identCup = findMatch(anIdentical, '101101');
check('одинаковый повтор 101101: заказы 48 (не 96), конфликта нет',
  identCup.values1.ordersCount === 48 && identCup.ambiguous === false && identCup.rowsCount1 === 2,
  identCup.values1.ordersCount);
check('одинаковый повтор не меняет сопоставление (matched 9, ambiguous только 101107)',
  anIdentical.stats.matched === 9 && anIdentical.stats.ambiguous === 1, anIdentical.stats);

/* ---------- Замечание 2: конфликтующие повторы — исключение ---------- */
const anConflict = analysis(cloneWithWeek(1, ws => {
  const row = getRowValues(ws, 14);
  row[41] = 99; row[47] = 1; row[11] = 9999; row[29] = 200;
  addRows(ws, [row]);
}), m2);
const confSpn = findMatch(anConflict, '101102');
check('конфликт: заказы/выкуп/сумма/посещения исключены (null)',
  confSpn.values1.ordersCount === null && confSpn.values1.buyoutCount === null &&
  confSpn.values1.orderSum === null && confSpn.values1.visits === null, confSpn.values1);
check('конфликт: согласованное сохранено (показы 17800), SKU помечен неоднозначным',
  confSpn.values1.viewsTotal === 17800 && confSpn.ambiguous === true);
check('два неоднозначных SKU (101107 и 101102)', anConflict.stats.ambiguous === 2, anConflict.stats);

/* ---------- Замечание 4: резерв по артикулу при пропавшем SKU ---------- */
const anArticle = analysis(m1, cloneWithWeek(2, ws => setCell(ws, 14, COL.sku, null)));
const spnByArt = findMatch(anArticle, '101102');
check('артикул 1:1: 101102 сопоставлен с KL-SPN-6 второй недели',
  spnByArt.status === 'both' && spnByArt.matchedBy === 'article' &&
  spnByArt.values2.orderSum === 22680, spnByArt && spnByArt.matchedBy);
check('артикул: в статистике matched 9 (8 по SKU + 1 по артикулу), matchedByArticle 1',
  anArticle.stats.matched === 9 && anArticle.stats.matchedByArticle === 1 && anArticle.stats.missing === 1,
  anArticle.stats);
check('предупреждение о сопоставлении по артикулу',
  anArticle.warnings.some(w => w.indexOf('по артикулу') >= 0), anArticle.warnings);

/* ---------- Замечание 4: товары без SKU сопоставляются построчно ---------- */
const anNoSkuPair = analysis(
  cloneWithWeek(1, ws => setCell(ws, 23, COL.sku, null)),       /* 101110 без SKU */
  cloneWithWeek(2, ws => addRows(ws, [duckRow()])));
const duckPair = anNoSkuPair.matches.filter(m => m.article === 'KL-DUCK')[0];
check('товар без SKU сопоставлен по артикулу (построчно)',
  duckPair && duckPair.status === 'both' && duckPair.sku === null && duckPair.matchedBy === 'article' &&
  duckPair.values2.orderSum === 9360, duckPair);
check('без SKU: matched 10, missing 0, new 0',
  anNoSkuPair.stats.matched === 10 && anNoSkuPair.stats.missing === 0 && anNoSkuPair.stats.newInWeek2 === 0,
  anNoSkuPair.stats);

/* ---------- Разные размеры/варианты НЕ объединяются ---------- */
const twoDucks = [duckRow(), duckRow()];
twoDucks[0][COL.article] = 'KL-DUCK'; twoDucks[0][COL.sku] = '999901';
twoDucks[0][COL.name] = 'Уточка для ванны светящаяся (размер L)';
twoDucks[1][COL.article] = 'KL-DUCK'; twoDucks[1][COL.sku] = '999902';
twoDucks[1][COL.name] = 'Уточка для ванны светящаяся (размер M)';
twoDucks[0][COL.sku] = '999901'; twoDucks[1][COL.sku] = '999902';
const anSizes = analysis(
  cloneWithWeek(1, ws => setCell(ws, 23, COL.sku, null)),
  cloneWithWeek(2, ws => addRows(ws, twoDucks)));
check('два размера с тем же артикулом: 1:1 нарушен — сопоставления нет (missing 1, new 2)',
  anSizes.stats.missing === 1 && anSizes.stats.newInWeek2 === 2 && anSizes.stats.matchedByArticle === 0 &&
  anSizes.stats.matched === 9, anSizes.stats);

/* ---------- Неоднозначные записи исключены из резервного сопоставления ---------- */
const anAmbArt = analysis(
  cloneWithWeek(1, ws => {
    const row = getRowValues(ws, 14);       /* база 101102 */
    row[41] = 99;                            /* различие по заказу — конфликт */
    const r = row.slice();
    r[COL.article] = null;                   /* дубль без артикула — 1:1 по артикулу соблюдён */
    addRows(ws, [r]);
  }),
  cloneWithWeek(2, ws => setCell(ws, 14, COL.sku, null)));  /* кандидат по артикулу */
const ambSpn = findMatch(anAmbArt, '101102');
check('неоднозначный SKU не сопоставляется по артикулу (статус missing)',
  ambSpn.status === 'missing' && ambSpn.matchedBy === 'sku' && ambSpn.values2 === null, ambSpn && ambSpn.status);
check('предупреждения о сопоставлении по артикулу отсутствуют',
  anAmbArt.warnings.every(w => w.indexOf('по артикулу') < 0), anAmbArt.warnings);
check('счётчик: matched 8, по артикулу 0, missing 2',
  anAmbArt.stats.matched === 8 && anAmbArt.stats.matchedByArticle === 0 && anAmbArt.stats.missing === 2,
  anAmbArt.stats);

/* ---------- Нулевые и отсутствующие значения в динамике ---------- */
const nullWeek = {};
['viewsTotal','viewsSearch','visits','cartFromSearch','cartFromCard','cartTotal',
 'ordersCount','orderSum','buyoutCount'].forEach(k => { nullWeek[k] = null; });
const zeroVisitDyn = A.buildDynamics(
  Object.assign({}, nullWeek, { viewsTotal: 100, visits: 0 }),
  Object.assign({}, nullWeek, { viewsTotal: 50, visits: 50 }));
check('нулевой знаменатель у расчётного показателя → null; ноль посещений — валидный ноль',
  zeroVisitDyn.rateToVisit.nw === null && zeroVisitDyn.visits.delta === 50 &&
  zeroVisitDyn.visits.rel === null, zeroVisitDyn);
const missVisitDyn = A.buildDynamics(
  Object.assign({}, nullWeek, { viewsTotal: 100, visits: 10 }),
  Object.assign({}, nullWeek, { viewsTotal: 50, visits: null }));
check('отсутствующее значение → динамика «—» (null), без подмены нулём',
  missVisitDyn.visits.delta === null && missVisitDyn.rateToVisit.nw === null, missVisitDyn);

/* ---------- Официальный итог приоритетнее суммы строк ---------- */
const anOfficial = analysis(cloneWithWeek(1, ws => setCell(ws, 12, COL.ordersCount, 999)), m2);
check('изменённая строка 13 (заказы 999) используется как официальный итог, не сумма строк',
  anOfficial.store.values1.ordersCount === 999, anOfficial.store.values1.ordersCount);

/* ---------- Утилиты: нули/отсутствия ---------- */
check('rateToVisit: посещения отсутствуют → null', A.calcRateToVisit(null, 1000) === null);
check('rateToVisit: показы = посещениям (деление на 0) → null', A.calcRateToVisit(1000, 1000) === null);
check('rateToVisit: посещения 0 из 50 → 0%', A.calcRateToVisit(0, 50) === 0);
check('relChange: база 0 → null (без деления на ноль)', A.relChange(0, 10) === null);
check('absChange: отсутствующее значение → null («—»)', A.absChange(null, 5) === null && A.absChange(5, null) === null);

/* ---------- Чистота повторного запуска ---------- */
const a1 = analysis(m1, m2), a2 = analysis(m1, m2);
check('повторный анализ идентичен (ядро без побочных эффектов)',
  JSON.stringify(a1.stats) === JSON.stringify(a2.stats) &&
  JSON.stringify(a1.store.values1) === JSON.stringify(a2.store.values1));

console.log('\nПроверок: ' + checks + ' · Успешно: ' + (checks - fails) + ' · Ошибок: ' + fails);
process.exit(fails > 0 ? 1 : 0);
