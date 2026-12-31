/* ============================================================
   js/funnel/main.js — оркестрация страницы анализатора
   ------------------------------------------------------------
   Этап 2: загрузка двух файлов, синтетические скачиваемые
   отчёты, строгая проверка парсером.
   Анализ (кнопка «Запустить анализ») подключается на этапе 3.
   Всё работает локально: сетевых запросов нет.
============================================================ */

(function () {
  'use strict';

  document.body.classList.add('fa-page');

  /* ---------- Состояние страницы ---------- */
  var state = {
    files: { week1: null, week2: null },   /* { name, size, data } */
    parsed: { week1: null, week2: null },  /* результаты FunnelParse (или null, если некорректен) */
    validation: null,                      /* результат сопоставимости */
    analyzed: null,                        /* результат analyze.js (этап 3) */
    isTestMode: false,                     /* «Попробовать на тестовых данных» (этап 3) */
    _loadToken: { week1: 0, week2: 0 }     /* защита от гонки при быстрой замене файлов */
  };

  /* Скрытие устаревших результатов анализа */
  function hideResults() {
    state.analyzed = null;
    var results = document.getElementById('resultsArea');
    if (results) results.hidden = true;
  }

  /* ---------- Полный сброс позиции одного отчёта ----------
     Вызывается при ЛЮБОЙ новой загрузке в слот (замена файла,
     в т.ч. на некорректный): старые данные, результат проверки
     и устаревший анализ не переживают замену; запуск анализа
     блокируется до завершения новой проверки. */
  function resetWeek(weekKey) {
    state.files[weekKey] = null;
    state.parsed[weekKey] = null;
    state.validation = null;
    hideResults();
    state.isTestMode = false;
    var card = document.getElementById('validationCard');
    if (card) card.hidden = true;
    updateAnalyzeButton();
  }

  function resetBoth() {
    resetWeek('week1');
    resetWeek('week2');
  }

  /* ---------- Чтение файла в память (FileReader, без сети) ----------
     Токен загружки защищает от гонки: если файл быстро заменён,
     результат устаревшего чтения отбрасывается. */
  function readFile(file, weekKey) {
    /* Смешивание встроенных тестовых и реальных отчётов запрещено:
       загрузка реального файла после демо-режима очищает второй слот */
    var otherKey = weekKey === 'week1' ? 'week2' : 'week1';
    if (state.files[otherKey] && state.files[otherKey].test) {
      resetWeek(otherKey);
      setTileHint(otherKey, 'Свободно: тестовые данные удалены — смешивать встроенные тестовые и реальные отчёты нельзя', false, false);
    }
    var token = (state._loadToken[weekKey] || 0) + 1;
    state._loadToken[weekKey] = token;
    resetWeek(weekKey);
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) {
      setTileHint(weekKey, 'Файл должен быть в формате XLSX<br>(загружено: «' + escapeHtml(file.name) + '»)', true);
      return;
    }
    var reader = new FileReader();
    reader.onload = function (e) {
      if (state._loadToken[weekKey] !== token) return;   /* файл уже заменён — отбрасываем */
      state.files[weekKey] = { name: file.name, size: file.size, data: new Uint8Array(e.target.result) };
      setTileHint(weekKey, '<b>' + escapeHtml(file.name) + '</b><br>' + Math.round(file.size / 1024) + ' КБ — файл загружен', false, true);
      if (state.files.week1 && state.files.week2) runParsing();
      updateAnalyzeButton();
    };
    reader.onerror = function () {
      if (state._loadToken[weekKey] !== token) return;
      setTileHint(weekKey, 'Не удалось прочитать файл', true);
    };
    reader.readAsArrayBuffer(file);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function setTileHint(weekKey, html, isError, loaded) {
    var el = document.getElementById(weekKey === 'week1' ? 'hintWeek1' : 'hintWeek2');
    var tile = document.getElementById(weekKey === 'week1' ? 'dropWeek1' : 'dropWeek2');
    if (!el || !tile) return;
    el.innerHTML = html;
    el.style.color = isError ? 'var(--bad)' : '';
    tile.classList.toggle('is-loaded', !!loaded && !isError);
  }

  /* ---------- Запуск парсера по обоим файлам ---------- */
  function runParsing() {
    ['week1', 'week2'].forEach(function (k) {
      var f = state.files[k];
      if (!f) return;
      try {
        state.parsed[k] = FunnelParse.parseWorkbook(f.data, f.name);
      } catch (err) {
        state.parsed[k] = { fatal: true, errors: [err.message || String(err)] };
      }
    });

    var w1 = state.parsed.week1, w2 = state.parsed.week2;

    /* Фатальные сбои чтения (не XLSX вообще) */
    if ((w1 && w1.fatal) || (w2 && w2.fatal)) {
      var fat = [];
      if (w1 && w1.fatal) fat.push('неделя 1: ' + w1.errors[0]);
      if (w2 && w2.fatal) fat.push('неделя 2: ' + w2.errors[0]);
      showFatal(fat.map(function (t) { return t; }));
      return;
    }

    /* Блокирующие ошибки структуры: заголовки, итог, товарные строки, период, продавец */
    var bad = [];
    if (w1.errors && w1.errors.length) w1.errors.forEach(function (e) { bad.push('Неделя 1 — ' + e); });
    if (w2.errors && w2.errors.length) w2.errors.forEach(function (e) { bad.push('Неделя 2 — ' + e); });
    if (bad.length > 0) {
      state.parsed.week1 = w1.errors.length ? null : w1;
      state.parsed.week2 = w2.errors.length ? null : w2;
      showFatal(bad.map(function (t) { return { text: t }; }));
      return;
    }

    state.validation = FunnelRender.renderValidation(w1, w2);
    updateAnalyzeButton();
  }

  /* Карточка с ошибками: краткое понятное сообщение + технические
     подробности в раскрываемом блоке */
  function showFatal(errorItems) {
    var card = document.getElementById('validationCard');
    var pill = document.getElementById('validationPill');
    var list = document.getElementById('validationList');
    var note = document.getElementById('validationNote');
    if (pill) { pill.textContent = 'Сравнение недоступно'; pill.className = 'fa-status-pill fa-status-bad'; }
    if (card) card.hidden = false;
    if (note) note.textContent = '';
    if (list) {
      list.innerHTML = '';
      /* Краткое сообщение для пользователя */
      var liMain = document.createElement('li');
      var icoMain = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icoMain.setAttribute('class', 'i bad');
      var useMain = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      useMain.setAttribute('href', '#i-alert');
      icoMain.appendChild(useMain);
      liMain.appendChild(icoMain);
      var spanMain = document.createElement('span');
      spanMain.textContent = 'Загруженный файл не соответствует формату расширенного отчёта Ozon по воронке продаж. Анализ не запускается.';
      spanMain.style.fontWeight = '600';
      liMain.appendChild(spanMain);
      list.appendChild(liMain);
      /* Раскрываемые технические подробности: принимаем и строки,
         и объекты { text: '…' } — приводим к единому виду */
      var detailLines = (errorItems || []).map(function (it) {
        if (typeof it === 'string') return it;
        return (it && it.text) ? String(it.text) : String(it);
      }).filter(function (s) { return s !== ''; });
      if (detailLines.length > 0) {
        var liDetails = document.createElement('li');
        var details = document.createElement('details');
        details.className = 'fa-tech-details';
        var summary = document.createElement('summary');
        summary.textContent = 'Технические подробности ошибок';
        var ul = document.createElement('ul');
        detailLines.forEach(function (t) {
          var liT = document.createElement('li');
          liT.textContent = t;
          ul.appendChild(liT);
        });
        details.appendChild(summary);
        details.appendChild(ul);
        liDetails.appendChild(details);
        list.appendChild(liDetails);
      }
    }
    state.validation = null;
    updateAnalyzeButton();
  }

  /* ---------- Кнопка анализа: включается только при сопоставимых отчётах ---------- */
  function updateAnalyzeButton() {
    var btn = document.getElementById('btnAnalyze');
    if (!btn) return;
    var ok = !!(state.validation && state.validation.ok && state.parsed.week1 && state.parsed.week2);
    btn.disabled = !ok;
    btn.title = ok ? 'Сравнить неделю 1 и неделю 2' : 'Сначала загрузите два корректных отчёта';
  }

  /* ---------- Запуск анализа (этап 3) ---------- */
  function startAnalysis() {
    if (!(state.validation && state.validation.ok)) return;
    try {
      var analyzed = FunnelAnalyze.analyzeTwoWeeks(state.parsed.week1, state.parsed.week2);
      analyzed.isTestMode = state.isTestMode;
      state.analyzed = analyzed;
      FunnelRender.renderStoreKpis(analyzed);
      FunnelRender.renderFunnel(analyzed);
      var results = document.getElementById('resultsArea');
      if (results) results.hidden = false;
    } catch (err) {
      console.error('[funnel-analyzer] analysis error:', err);
      hideResults();   /* старые результаты не оставляем при ошибке анализа */
      showFatal([{ text: 'Не удалось выполнить анализ: ' + (err.message || err) }]);
    }
  }

  /* ---------- Демонстрационный режим: тот же парсер и ядро ---------- */
  function loadTestMode() {
    try {
      state.isTestMode = true;
      [1, 2].forEach(function (idx) {
        var key = idx === 1 ? 'week1' : 'week2';
        var meta = FunnelFixtures.META.weeks.filter(function (w) { return w.index === idx; })[0];
        var bytes = FunnelFixtures.buildBytes(idx);
        state.files[key] = { name: meta.fileName, size: bytes.byteLength, data: new Uint8Array(bytes), test: true };
        state.parsed[key] = FunnelParse.parseWorkbook(state.files[key].data, meta.fileName);
        state._loadToken[key] = (state._loadToken[key] || 0) + 1;   /* отменяем чтение реального файла в полёте */
        state.validation = null;
        setTileHint(key, '<b>' + escapeHtml(meta.fileName) + '</b><br>Тестовые данные (синтетические)', false, true);
      });
      var w1 = state.parsed.week1, w2 = state.parsed.week2;
      if (w1.errors.length || w2.errors.length) {
        showFatal(w1.errors.concat(w2.errors).map(function (t) { return { text: t }; }));
        return;
      }
      state.validation = FunnelRender.renderValidation(w1, w2);
      updateAnalyzeButton();
      if (state.validation.ok) startAnalysis();
    } catch (err) {
      console.error('[funnel-analyzer] test mode error:', err);
      hideResults();   /* предыдущие результаты не оставляем при ошибке демо */
      showFatal([{ text: 'Не удалось запустить демонстрационный режим: ' + (err.message || err) }]);
    }
  }

  /* ---------- Синтетические скачиваемые отчёты ---------- */
  function downloadFixture(weekIdx) {
    try {
      var bytes = FunnelFixtures.buildBytes(weekIdx);
      var meta = FunnelFixtures.META.weeks.filter(function (w) { return w.index === weekIdx; })[0];
      var blob = new Blob([bytes], { type: 'application/octet-stream' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = meta.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    } catch (err) {
      console.error('[funnel-analyzer] test download error:', err);
      showFatal([{ text: 'Не удалось создать тестовый файл: ' + (err.message || err) }]);
    }
  }

  /* ---------- События файлов: клик, перетаскивание ---------- */
  function wireFileInput(weekKey, tileId, inputId) {
    var input = document.getElementById(inputId);
    var tile = document.getElementById(tileId);
    if (!input || !tile) return;
    input.addEventListener('change', function () {
      if (input.files && input.files[0]) readFile(input.files[0], weekKey);
    });
    ['dragover', 'dragenter'].forEach(function (ev) {
      tile.addEventListener(ev, function (e) { e.preventDefault(); tile.classList.add('is-dragover'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      tile.addEventListener(ev, function (e) { e.preventDefault(); tile.classList.remove('is-dragover'); });
    });
    tile.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0], weekKey);
    });
  }

  /* ---------- Инициализация ---------- */
  function init() {
    var problems = [];
    if (typeof XLSX === 'undefined') problems.push('Библиотека js/vendor/xlsx.full.min.js не загрузилась.');
    if (typeof FunnelParse === 'undefined') problems.push('Модуль parse.js не загрузился.');
    if (typeof FunnelRender === 'undefined') problems.push('Модуль render.js не загрузился.');
    if (typeof FunnelFixtures === 'undefined') problems.push('Модуль fixtures.js не загрузился.');

    var note = document.getElementById('validationNote');
    if (problems.length > 0) {
      if (note) note.textContent = 'Проблема запуска страницы: ' + problems.join(' ');
      console.error('[funnel-analyzer]', problems);
      return;
    }

    wireFileInput('week1', 'dropWeek1', 'fileWeek1');
    wireFileInput('week2', 'dropWeek2', 'fileWeek2');
    document.getElementById('btnDownloadWeek1').disabled = false;
    document.getElementById('btnDownloadWeek2').disabled = false;
    document.getElementById('btnDownloadWeek1').title = 'Синтетический отчёт за 11–17.12.2026 (7 дней)';
    document.getElementById('btnDownloadWeek2').title = 'Синтетический отчёт за 18–24.12.2026 (7 дней)';
    document.getElementById('btnDownloadWeek1').addEventListener('click', function () { downloadFixture(1); });
    document.getElementById('btnDownloadWeek2').addEventListener('click', function () { downloadFixture(2); });
    document.getElementById('btnDemoData').disabled = false;
    document.getElementById('btnDemoData').title = 'Полный анализ на встроенных синтетических отчётах';
    document.getElementById('btnDemoData').addEventListener('click', loadTestMode);
    document.getElementById('btnAnalyze').addEventListener('click', startAnalysis);

    note.textContent = 'Готово к приёму файлов: библиотека SheetJS ' + XLSX.version +
      ', парсер ' + FunnelParse.version + '. Отчёты обрабатываются локально. Скачайте тестовые XLSX, загрузите свои два отчёта или нажмите «Попробовать на тестовых данных».';
    console.log('[funnel-analyzer] Этап 3: сопоставление, метрики и воронка готовы.');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  /* Для автотеста (этап 5) */
  window.FunnelApp = { state: state, version: '0.3.2 (этап 3, доработка)', runParsing: runParsing, downloadFixture: downloadFixture, startAnalysis: startAnalysis, loadTestMode: loadTestMode };
})();
