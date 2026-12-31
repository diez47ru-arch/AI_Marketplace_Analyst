/* ============================================================
   Целевые тесты точечных исправлений этапа 2 (замечания 1–5):
   1) краткое сообщение о несоответствии — проверяется вручную (UI),
      здесь — техническая часть: блокирующие ошибки парсера;
   2) только точные заголовки; один столбец ≠ несколько показателей;
   3) все 12 месяцев · некорректные даты · обратный порядок дат;
   4) строка 13 — действительно итог магазина;
   5) токены замен файлов — вручную (UI); здесь — регресс базиса.
============================================================ */
'use strict';
const PROJ = require('path').resolve(__dirname, '..');
global.window = {};
global.XLSX = require(PROJ + '/js/vendor/xlsx.full.min.js');
require(PROJ + '/js/funnel/parse.js');
require(PROJ + '/js/funnel/fixtures.js');

const P = global.window.FunnelParse;
const F = global.window.FunnelFixtures;
const COL = F.COLUMNS;
let fails = 0, checks = 0;
function check(name, cond, extra) {
  checks++;
  if (!cond) { fails++; console.log('FAIL: ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); }
  else console.log('ok: ' + name);
}
function bytes(wb) { return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }); }
function cloneWithWeek(weekIdx, mutator) {
  const wb = F.buildWorkbook(weekIdx);
  mutator(wb.Sheets[wb.SheetNames[0]]);
  return P.parseWorkbook(bytes(wb), 'clone.xlsx');
}
function setCell(ws, r, c, v) {
  const addr = XLSX.utils.encode_cell({ r: r, c: c });
  if (v === null) delete ws[addr];
  else ws[addr] = { v: v, t: typeof v === 'number' ? 'n' : 's' };
  const range = XLSX.utils.decode_range(ws['!ref']);
  range.e.r = Math.max(range.e.r, r); range.e.c = Math.max(range.e.c, c);
  ws['!ref'] = XLSX.utils.encode_range(range);
}

/* ---------- Регресс базиса после изменений ---------- */
const m1 = P.parseWorkbook(F.buildBytes(1), 'w1.xlsx');
const m2 = P.parseWorkbook(F.buildBytes(2), 'w2.xlsx');
check('0 блокирующих ошибок на фикстурах', m1.errors.length === 0 && m2.errors.length === 0, [m1.errors, m2.errors]);
check('23/23 столбца по точным заголовкам', m1.columnsResolvedCount === 23 && m2.columnsResolvedCount === 23);
P.FIELD_KEYS.forEach(function (k) { check('столбец ' + k, m1.columns[k] === COL[k]); });
check('сумма заказов w1 = 574072 (не «выручка»)', m1.totals.values.orderSum === 574072);
check('заказы w1 = 384, w2 = 351', m1.totals.values.ordersCount === 384 && m2.totals.values.ordersCount === 351);
check('сопоставимость ok', P.compareModels(m1, m2).ok === true);
check('строка 13 фикстур распознана как итог (артикул «Итог по магазину»)',
  m1.totals !== null && m1.totals.articleGuard === undefined && m1.totals.values.ordersCount === 384);

/* ---------- Замечание 2: только точные заголовки ---------- */
const partialHead = cloneWithWeek(1, ws => setCell(ws, 10, COL.viewsTotal, 'Показы за период'));
check('частичное совпадение «Показы за период» отклоняется (нет скрытого fallback)',
  partialHead.errors.some(e => e.indexOf('viewsTotal') >= 0 && e.indexOf('Частичные совпадения не используются') >= 0), partialHead.errors);
const typoHead = cloneWithWeek(1, ws => setCell(ws, 10, COL.ordersCount, 'Заказано товара'));
check('опечатка в заголовке «Заказано товара» — блокировка',
  typoHead.errors.some(e => e.indexOf('ordersCount') >= 0), typoHead.errors);
const dupHead = cloneWithWeek(1, ws => setCell(ws, 10, 18, 'Показы всего'));
check('одинаковые заголовки в 2 столбцах — ошибка неоднозначности',
  dupHead.errors.some(e => e.indexOf('неоднозначно') >= 0), dupHead.errors);

/* ---------- Замечание 3: месяцы, некорректные даты, обратный порядок ---------- */
const MONTHS = [['января', 0], ['февраля', 1], ['марта', 2], ['апреля', 3], ['мая', 4], ['июня', 5],
  ['июля', 6], ['августа', 7], ['сентября', 8], ['октября', 9], ['ноября', 10], ['декабря', 11]];
MONTHS.forEach(function (mm) {
  const txt = 'Общая статистика: 11 ' + mm[0] + ' 2026 - 17 ' + mm[0] + ' 2026';
  const r = cloneWithWeek(1, ws => setCell(ws, 0, 0, txt));
  check('месяц «' + mm[0] + '»: 11–17 числа, месяц №' + (mm[1] + 1) + ', 7 дней',
    r.errors.length === 0 && r.meta.periodStart.getDate() === 11 &&
    r.meta.periodStart.getMonth() === mm[1] && r.meta.periodDays === 7,
    [r.errors, r.meta.periodText]);
});
const badDate = cloneWithWeek(1, ws => setCell(ws, 0, 0, 'Период: 32.13.2026 - 39.99.2026'));
check('32.13.2026 отклоняется: ошибка, период не определён',
  badDate.errors.some(e => e.indexOf('Период') >= 0) && badDate.meta.periodStart === null);
const badFeb = cloneWithWeek(1, ws => setCell(ws, 0, 0, '05.02.2027 - 31.02.2027'));
check('период с корректной 05.02 и невозможной 31.02 отклоняется ЦЕЛИКОМ (не однодневный)',
  badFeb.meta.periodStart === null && badFeb.errors.some(e => e.indexOf('некорректную дату') >= 0),
  [badFeb.errors, badFeb.meta.periodStart]);
const reversed = cloneWithWeek(1, ws => setCell(ws, 0, 0, 'Общая статистика: 17.12.2026 - 11.12.2026 (7 дней)'));
check('обратный порядок дат: блокирующая ошибка «обратном порядке»',
  reversed.errors.some(e => e.indexOf('обратном порядке') >= 0), reversed.errors);
const reversedTxt = cloneWithWeek(1, ws => setCell(ws, 0, 0, '17 декабря 2026 — 11 декабря 2026'));
check('обратный порядок в текстовых датах тоже ловится',
  reversedTxt.errors.some(e => e.indexOf('обратном порядке') >= 0), reversedTxt.errors);
const reversedIso = cloneWithWeek(1, ws => setCell(ws, 0, 0, '2026-12-17 - 2026-12-11'));
check('обратный порядок в ISO-датах тоже ловится',
  reversedIso.errors.some(e => e.indexOf('обратном порядке') >= 0), reversedIso.errors);
const correct = cloneWithWeek(1, ws => setCell(ws, 0, 0, '11.12.2026 - 17.12.2026'));
check('правильный порядок дат — ошибок нет', correct.errors.length === 0, correct.errors);

/* ---------- Замечание 4: строка 13 — действительно итог ---------- */
const t13sku = cloneWithWeek(1, ws => { setCell(ws, 12, COL.sku, '999999'); setCell(ws, 12, COL.article, 'KL-BOGUS'); });
check('строка 13 с заполненным SKU — блокирующая ошибка «не похожа на итог»',
  t13sku.errors.some(e => e.indexOf('не похожа на итог') >= 0), t13sku.errors);
check('при ошибке строки 13 итог не попадает в модель', t13sku.totals === null && t13sku.rows.length === 0);
const t13name = cloneWithWeek(1, ws => setCell(ws, 12, COL.name, 'Чашка детская с трубочкой'));
check('строка 13 с «товарным» названием — блокирующая ошибка',
  t13name.errors.some(e => e.indexOf('не похожа на итог') >= 0), t13name.errors);
const t13label = cloneWithWeek(1, ws => setCell(ws, 12, COL.name, 'Итого по магазину'));
check('строка 13 с итоговой подписью в «товаре» — допустимо',
  t13label.errors.length === 0 && t13label.totals !== null, t13label.errors);

/* ---------- Замечание 5: регресс (двойная последовательная загрузка в Node) ---------- */
const again1 = P.parseWorkbook(F.buildBytes(1), 'w1-2.xlsx');
check('повторный разбор того же файла идентичен (нет «залипания» состояния)',
  again1.rows.length === m1.rows.length && again1.totals.values.ordersCount === 384);

console.log('\nПроверок: ' + checks + ' · Успешно: ' + (checks - fails) + ' · Ошибок: ' + fails);
process.exit(fails > 0 ? 1 : 0);
