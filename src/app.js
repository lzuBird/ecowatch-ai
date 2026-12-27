(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const C = EcoCore;
  const state = {
    lang: 0, layer: 'rgb', view: 'explore', selected: null, result: null, prior: null, busy: false,
    phase: 'simulate', progress: 0, error: false
  };
  const text = key => EN_ZH[key]?.[state.lang] || key;
  const classes = () => ['f0', 'f1c', 'f2', 'f3', 'f4', 'f5'].map(text);
  const fmt = (value, digits = 0) => {
    if (!Number.isFinite(value)) return '—';
    const display = Math.abs(value) < 0.5 / 10 ** digits ? 0 : value;
    return display.toLocaleString(state.lang ? 'zh-CN' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  };
  const percent = value => Number.isFinite(value) ? fmt(value * 100, 1) + '%' : '—';
  const numberSign = (value, digits = 1) => (value >= 0.5 / 10 ** digits ? '+' : '') + fmt(value, digits);
  const ha = count => fmt(count * C.HA, 1) + ' ha';
  const classItems = () => classes().map((name, i) => [name, C.PALETTE[i]]);
  const scenarioKeys = ['urban', 'degradation', 'restoration', 'noise'];
  const forestKeys = ['samples', 'trees', 'depth', 'mtry'];
  const inputs = [...scenarioKeys, ...forestKeys];
  const indexKeys = ['ndvi', 'ndwi', 'ndbi'];
  const formulas = ['(NIR − R) / (NIR + R)', '(G − NIR) / (G + NIR)', '(SWIR − NIR) / (SWIR + NIR)'];

  function layerTitle(layer) {
    if (indexKeys.includes(layer)) return layer.toUpperCase();
    if (/^b[0-4]$/.test(layer)) return [text('blue'), text('green'), text('red'), 'NIR', 'SWIR'][Number(layer[1])];
    return text(layer);
  }

  function legend(items) {
    return items.map(([name, color]) => '<span>' + (color ? '<i style="background:' + color + '"></i>' : '') + name + '</span>').join('');
  }

  function gradient(colors, left, right, label = '') {
    return '<span>' + left + ' <i class="ramp" style="background:linear-gradient(90deg,' + colors.join(',') +
      ')"></i> ' + right + '</span> ' + label;
  }

  function classLabel(name, i) {
    return '<span class="matrix-row-label"><i style="background:' + C.PALETTE[i] + '"></i>' + name + '</span>';
  }

  function table(columns, rows, className = '') {
    return '<table class="' + className + '"><thead><tr>' +
      columns.map(label => '<th scope="col">' + label + '</th>').join('') +
      '</tr></thead><tbody>' + rows.map(([name, ...data]) =>
        '<tr><th scope="row">' + name + '</th>' + data.map(value =>
          typeof value === 'object' ? '<td class="' + value.className + '" style="' + value.style + '">' + value.display + '</td>' :
            '<td>' + value + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
  }

  function matrix(data, axis, mode) {
    const names = classes();
    const max = Math.max(1, ...data.flat());
    const count = mode === 'count';
    const rows = data.map((row, i) => [classLabel(names[i], i), ...row.map((v, j) => {
      const base = i === j ? '39,116,84' : count ? '166,93,48' : '77,136,147';
      const alpha = v ? 0.10 + 0.26 * Math.sqrt(v / max) : 0.02;
      return { display: count ? fmt(v) : fmt(v * C.HA, 2), className: i === j ? 'diagonal' : '',
        style: 'background-color:rgba(' + base + ',' + alpha + ')' };
    })]);
    return table([axis, ...names], rows, 'matrix');
  }

  function stat(name, value, foot) {
    return '<div class="stat"><h3>' + name + '</h3><strong>' + value + '</strong><small>' + foot + '</small></div>';
  }

  function controls(container, keys) {
    $(container).innerHTML = keys.map(key => {
      const [min, max, step] = C.LIMITS[key];
      return '<div class="range"><label for="setting-' + key + '"><span data-i18n="' + key + '"></span>' +
        '<output id="value-' + key + '" for="setting-' + key + '"></output></label>' +
        '<input type="range" id="setting-' + key + '" value="' + C.DEFAULTS[key] + '" min="' + min +
        '" max="' + max + '" step="' + step + '"></div>';
    }).join('');
  }

  function pendingSettings() {
    return C.settings(Object.fromEntries(inputs.map(key => [key, $('setting-' + key).valueAsNumber])));
  }

  function status() {
    const cfg = pendingSettings();
    const dirty = state.result && inputs.some(key => state.result.cfg[key] !== cfg[key]);
    inputs.forEach(key => {
      const value = fmt(cfg[key]) + (scenarioKeys.includes(key) ? ' / 100' : '');
      $('value-' + key).textContent = value;
      if (scenarioKeys.includes(key)) $('setting-' + key).setAttribute('aria-valuetext', value + ' · ' + text('scenPct'));
    });
    $('status').dataset.state = state.error ? 'error' : dirty && !state.busy ? 'pending' : 'normal';
    $('status').textContent = state.busy
      ? text(state.phase) + (state.phase === 'train' ? ' ' + Math.round(state.progress * 100) + '%' : '')
      : text(state.error ? 'failed' : dirty ? 'pending' : state.result ? 'ready' : 'noResult');
    $('progress').hidden = !state.busy;
    $('progress').setAttribute('aria-valuenow', Math.round(state.progress * 100));
    $('progress').firstElementChild.style.width = Math.round(state.progress * 100) + '%';
    $('run').disabled = state.busy;
    $('reset').disabled = state.busy;
    $('export-open').disabled = !state.result;
    $('workspace').setAttribute('aria-busy', state.busy);
  }

  function translate() {
    document.documentElement.lang = state.lang ? 'zh-CN' : 'en';
    document.title = 'EcoWatch AI | ' + text('title');
    $('lang').textContent = state.lang ? 'EN' : '中文';
    $('lang').setAttribute('aria-label', state.lang ? 'Switch to English' : '切换到中文');
    $('zh-synthetic').hidden = !state.lang;
    $('export-dialog').querySelector('.close').setAttribute('aria-label', text('close'));
    document.querySelectorAll('[data-i18n]').forEach(element => {
      const value = text(element.dataset.i18n);
      if (element.tagName === 'OPTGROUP') element.label = value;
      else element.textContent = value;
    });
    $('formula-content').innerHTML = indexKeys.map((key, i) => '<p><strong>' + key.toUpperCase() + '</strong> = ' +
      formulas[i] + '</p>').join('') + '<p>' + text('formulaRange') + '</p>';
    $('training-details').innerHTML = '<p>' + text('trainingMethod') + '</p><p>' + text('trainingLimit') + '</p>';
    render();
    status();
  }

  function render() {
    if (!state.result) return;
    let metrics = [
      [text('baselineOA'), percent(state.result.periods[0].metrics.oa)],
      [text('followOA'), percent(state.result.periods[1].metrics.oa)],
      [text('trainCells'), fmt(state.result.spatial.train.length)],
      [text('testCells'), fmt(state.result.spatial.test.length)]
    ].map(([label, value]) => '<p><span>' + label + '</span><strong>' + value + '</strong></p>').join('');
    if (state.prior) {
      const scoreShift = state.result.periods.map((p, i) => numberSign((p.metrics.oa - state.prior.oa[i]) * 100));
      const areaShift = numberSign((state.result.prediction.differing - state.prior.changed) * C.HA);
      metrics += '<h3>' + text('priorRun') + '</h3><p><span>' + text('scoreShift') + '</span><strong>' +
        scoreShift.join(' / ') + ' ' + text('pp') + '</strong></p><p><span>' + text('areaShift') +
        '</span><strong>' + areaShift + ' ha</strong></p>';
    }
    $('run-summary').innerHTML = metrics;
    if (state.view === 'audit') renderAudit();
    else if (state.view === 'change') renderChange();
    else renderExplore();
  }

  function renderExploreMap() {
    const i = Number($('period').value);
    const p = state.result.periods[i];
    const layer = state.layer;
    Viz.explore($('main-map'), p, layer, state.selected);
    $('map-tag').textContent = 'T' + (i + 1) + ' · ' + layerTitle(layer);
    $('main-map').setAttribute('aria-label', $('map-tag').textContent + '. ' + text('mapCanvas'));
    let key;
    if (layer === 'class' || layer === 'reference') key = legend(classItems());
    else if (layer === 'rgb' || layer === 'false') key = legend([[text(layer === 'rgb' ? 'rgbLegend' : 'falseLegend')]]);
    else if (indexKeys.includes(layer)) key = gradient(Viz.shades[layer], '−1', '+1', layerTitle(layer));
    else key = gradient(Viz.shades.band, '0', '0.85', text('reflectance'));
    $('main-legend').innerHTML = key;
    if (!state.selected) {
      $('inspect').textContent = text('inspectHelp');
      return;
    }
    const { x, y } = state.selected;
    const cell = y * C.W + x, offset = cell * C.FEATURES, names = classes();
    const details = indexKeys.map((id, k) => id.toUpperCase() + ' ' + fmt(p.features[offset + 5 + k], 2));
    if (/^b[0-4]$/.test(layer)) details.unshift(layerTitle(layer) + ' ' + fmt(p.features[offset + Number(layer[1])], 3));
    $('inspect').textContent = text('pixel') + ' (' + x + ', ' + y + ') · ' + text('model') + ' ' + names[p.labels[cell]] +
      ' · ' + text('vote') + ' ' + percent(p.confidence[cell]) + ' · ' + text('reference') + ' ' + names[p.truth[cell]] + ' · ' + details.join(' · ');
  }

  function renderExplore() {
    document.querySelectorAll('[data-layer]').forEach(button => button.setAttribute('aria-pressed', button.dataset.layer === state.layer));
    $('layer').value = ['class', 'rgb', 'false'].includes(state.layer) ? '' : state.layer;
    renderExploreMap();
    const p = state.result.periods[Number($('period').value)];
    const stats = p.stats, max = Math.max(...stats.counts, 1);
    $('area-bars').innerHTML = classItems().map(([name, color], c) => '<div class="area-row"><span>' + name +
      '</span><span class="area-track" aria-hidden="true"><i style="width:' + (100 * stats.counts[c] / max) + '%;background:' +
      color + '"></i></span><b>' + fmt(stats.counts[c] * C.HA, 1) + '</b></div>').join('');
    const index = indexKeys.indexOf($('hist-index').value.toLowerCase());
    Viz.histogram($('histogram'), stats.hist[index], fmt);
    $('histogram').setAttribute('aria-label', $('hist-index').value + ' · ' + text('distTitle') + ' · ' + text('mean') + ' ' + fmt(stats.means[index], 3));
    $('hist-formula').textContent = formulas[index] + ' · ' + text('mean') + ' ' + fmt(stats.means[index], 3);
    Viz.spectra($('spectra'), stats.spectra, ['blue', 'green', 'red', 'NIR', 'SWIR'].map(text), fmt);
    $('spectra').setAttribute('aria-label', text('spectraSub'));
    $('spectra-legend').innerHTML = legend(classItems());
  }

  function auditTable(metrics, allPeriods) {
    const header = [text('className'), text('precision'), text('recall'), text('f1'), text('support')];
    if (allPeriods) header.push(text('p1') + ' · F1', text('p2') + ' · F1');
    return table(header, metrics.rows.map((row, i) => {
      const result = [classLabel(classes()[i], i), percent(row.precision), percent(row.recall), percent(row.f1), fmt(row.support)];
      if (allPeriods) result.push(...allPeriods.map(p => percent(p.metrics.rows[i].f1)));
      return result;
    }));
  }

  function renderAudit() {
    const i = Number($('audit-period').value);
    const p = state.result.periods[i], m = p.metrics;
    $('metrics').innerHTML = [
      stat(text('oa'), percent(m.oa), fmt(m.total) + ' ' + text('cellsTest')),
      stat(text('macroP'), percent(m.precision), text(i ? 'p2' : 'p1')),
      stat(text('macroR'), percent(m.recall), text(i ? 'p2' : 'p1')),
      stat(text('macroF'), percent(m.f1), text(i ? 'p2' : 'p1'))
    ].join('');
    $('confusion').innerHTML = matrix(m.confusion, '↘', 'count');
    $('class-metrics').innerHTML = auditTable(m, state.result.periods);
    const layer = $('diag').value, flags = Viz.flags;
    $('diag-note').textContent = text(layer + 'Note');
    $('audit-tag').textContent = 'T' + (i + 1) + ' · ' + text(layer);
    $('audit-map').setAttribute('aria-label', $('audit-tag').textContent);
    Viz.audit($('audit-map'), p, state.result.spatial, layer);
    const items = layer === 'split'
      ? [[text('testRole'), flags.test], [text('bufferRole'), flags.buffer], [text('sampleRole'), flags.train], [text('poolRole'), flags.pool]]
      : [[text('incorrect'), flags.incorrect], [text('correct'), flags.correct], [text('outsideTest'), flags.muted]];
    $('audit-legend').innerHTML = layer === 'confidence' ? gradient(Viz.shades.confidence, '0%', '100%') : legend(items);
  }

  function changeRows(data) {
    return [
      [text('changeArea'), ha(data.differing)], [text('urbanExtent'), ha(data.urban)],
      [text('waterGain'), ha(data.waterGain)], [text('waterLoss'), ha(data.waterLoss)],
      [text('waterNet'), numberSign((data.waterGain - data.waterLoss) * C.HA) + ' ha'],
      [text('greenGain'), ha(data.greenGain)], [text('greenLoss'), ha(data.greenLoss)],
      [text('meanDelta'), numberSign(data.meanDelta, 3)], [text('hotspots'), ha(data.hotspots)]
    ];
  }

  function renderChange() {
    const source = $('source').value, layer = $('overlay').value, data = state.result[source];
    const [a, b] = state.result.periods;
    const flags = Viz.flags;
    $('change-source-note').textContent = text(source === 'prediction' ? 'modelSourceNote' : 'referenceSourceNote');
    $('change-metrics').innerHTML = [
      stat(text('changeArea'), ha(data.differing), percent(data.differing / C.SIZE) + ' · ' + text(source === 'prediction' ? 'modelSource' : 'reference')),
      stat(text('urbanExtent'), ha(data.urban), 'T1 → T2'),
      stat(text('waterNet'), numberSign((data.waterGain - data.waterLoss) * C.HA) + ' ha', 'T1 → T2'),
      stat(text('meanDelta'), numberSign(data.meanDelta, 3), 'NDVI T2 − T1')
    ].join('');
    Viz.change($('map-a'), a, data, 'class', source);
    Viz.change($('map-b'), b, data, layer, source);
    $('map-a').setAttribute('aria-label', text('p1') + ' · ' + text('class'));
    $('change-tag').textContent = 'T2 · ' + text(layer === 'hot' ? 'hotspots' : layer === 'urban' ? 'urbanExtent' : layer === 'water' ? 'waterChange' : layer);
    $('map-b').setAttribute('aria-label', $('change-tag').textContent);
    const overlayItems = {
      changed: [[text('changeArea'), flags.change]],
      urban: [[text('urbanExtent'), flags.urban]],
      water: [[text('waterGain'), flags.waterGain], [text('waterLoss'), flags.waterLoss]],
      hot: [[text('hotspot'), flags.hot]]
    };
    const key = layer === 'delta' ? gradient(Viz.shades.delta, '≤ −0.5', '≥ +0.5') :
      layer === 'class' ? legend(classItems()) : legend(overlayItems[layer]);
    $('change-legends').innerHTML = '<div class="compare-key"><strong>T1</strong><div class="legend">' + legend(classItems()) +
      '</div></div><div class="compare-key"><strong>T2</strong><div class="legend">' + key + '</div></div>';
    $('transition').innerHTML = matrix(data.transitions, 'T1 ↘ T2', 'area');
    $('change-table').innerHTML = table([text('changeSummary'), 'T2 − T1'], changeRows(data));
  }

  function setView() {
    const key = window.location.hash.slice(1);
    state.view = ['explore', 'audit', 'change'].includes(key) ? key : 'explore';
    document.querySelectorAll('[data-tab]').forEach(link => {
      const active = link.dataset.tab === state.view;
      $('view-' + link.dataset.tab).hidden = !active;
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    render();
  }

  function runInWorker(cfg, onProgress) {
    return new Promise((resolve, reject) => {
      const job = 'onmessage = event => { try { const result = EcoCore.run(event.data, (phase, value) => postMessage({phase, value})); postMessage({result}); } catch (error) { postMessage({error: error.message}); } };';
      const url = URL.createObjectURL(new Blob([$('core-source').textContent, '\n', job], { type: 'text/javascript' }));
      let worker;
      try { worker = new Worker(url); }
      catch (error) { URL.revokeObjectURL(url); reject(error); return; }
      function finish() { worker.terminate(); URL.revokeObjectURL(url); }
      worker.onerror = event => { event.preventDefault(); finish(); reject(new Error(event.message)); };
      worker.onmessage = ({ data }) => {
        if (data.phase) onProgress(data.phase, data.value);
        else {
          finish();
          if (data.error) reject(new Error(data.error));
          else resolve(data.result);
        }
      };
      worker.postMessage(cfg);
    });
  }

  async function analyze() {
    if (state.busy) return;
    const cfg = pendingSettings();
    state.busy = true;
    state.error = false;
    const update = (phase, value) => { state.phase = phase; state.progress = value; status(); };
    update('simulate', 0);
    try {
      let result;
      try { result = await runInWorker(cfg, update); }
      catch {
        await new Promise(resolve => setTimeout(resolve, 30));
        result = C.run(cfg, update);
      }
      state.prior = state.result ? {
        oa: state.result.periods.map(p => p.metrics.oa),
        changed: state.result.prediction.differing
      } : null;
      state.result = result;
      render();
    } catch (error) {
      state.error = true;
      console.error(error);
    } finally {
      state.busy = false;
      status();
    }
  }

  function inspect(x, y) {
    if (!state.result) return;
    state.selected = { x: Math.max(0, Math.min(C.W - 1, x)), y: Math.max(0, Math.min(C.H - 1, y)) };
    renderExploreMap();
  }

  controls('scenario-controls', scenarioKeys);
  controls('forest-controls', forestKeys);
  inputs.forEach(key => $('setting-' + key).addEventListener('input', status));
  $('run').addEventListener('click', analyze);
  $('reset').addEventListener('click', () => {
    inputs.forEach(key => { $('setting-' + key).value = C.DEFAULTS[key]; });
    status();
  });
  $('settings-jump').addEventListener('click', () => {
    $('setting-urban').focus({ preventScroll: true });
    document.querySelector('.control-card').scrollIntoView({ block: 'start' });
  });
  $('lang').addEventListener('click', () => { state.lang = 1 - state.lang; translate(); });
  window.addEventListener('hashchange', setView);
  document.querySelectorAll('[data-layer]').forEach(button => button.addEventListener('click', () => {
    state.layer = button.dataset.layer;
    render();
  }));
  $('layer').addEventListener('change', event => {
    state.layer = event.target.value || 'rgb';
    if (indexKeys.includes(state.layer)) $('hist-index').value = state.layer.toUpperCase();
    render();
  });
  $('hist-index').addEventListener('change', () => {
    state.layer = $('hist-index').value.toLowerCase();
    render();
  });
  ['period', 'audit-period', 'diag', 'source', 'overlay'].forEach(id => $(id).addEventListener('change', render));
  $('main-map').addEventListener('click', event => {
    const bbox = event.currentTarget.getBoundingClientRect();
    inspect(Math.floor((event.clientX - bbox.left) * C.W / bbox.width), Math.floor((event.clientY - bbox.top) * C.H / bbox.height));
  });
  $('main-map').addEventListener('keydown', event => {
    const deltas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (event.key === 'Escape') { state.selected = null; if (state.result) renderExploreMap(); return; }
    if (!deltas[event.key]) return;
    event.preventDefault();
    const { x, y } = state.selected || { x: Math.floor(C.W / 2), y: Math.floor(C.H / 2) };
    const [dx, dy] = deltas[event.key];
    inspect(x + dx, y + dy);
  });
  $('export-open').addEventListener('click', () => {
    $('export-status').textContent = '';
    $('export-dialog').showModal();
  });
  for (const id of ['csv', 'report', 'png']) {
    $(id).addEventListener('click', () => {
      if (!state.result) return;
      try {
        const data = state.result, source = $('source').value;
        const vocabulary = { text, classes, fmt, percent, ha, table, matrix, auditTable, changeRows, lang: document.documentElement.lang };
        if (id === 'csv') EcoExport.csv(data);
        else if (id === 'report') EcoExport.report(data, source, vocabulary);
        else {
          const panes = state.view === 'explore'
            ? [[$('main-map'), $('map-tag').textContent, $('main-legend')]]
            : state.view === 'audit'
              ? [[$('audit-map'), $('audit-tag').textContent, $('audit-legend')]]
              : [[$('map-a'), text('p1') + ' · ' + $('source').selectedOptions[0].textContent, $('change-legends').children[0].lastElementChild],
                [$('map-b'), $('change-tag').textContent, $('change-legends').children[1].lastElementChild]];
          EcoExport.png(panes);
        }
        $('export-status').textContent = text('downloaded');
      } catch (error) {
        $('export-status').textContent = text('exportFailed');
        console.error(error);
      }
    });
  }
  translate();
  setView();
  analyze();
})();
