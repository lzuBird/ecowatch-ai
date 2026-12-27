const EcoExport = (() => {
  const C = EcoCore;
  const origin = 'Synthetic Remote Sensing Data';
  const modelName = 'EcoWatch AI';

  function download(filename, payload) {
    const url = typeof payload === 'string' ? payload : URL.createObjectURL(payload);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    if (typeof payload !== 'string') setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function csv(run) {
    const rows = [['data_origin', 'section', 'epoch', 'source', 'measure', 'group', 'destination', 'value', 'unit']];
    function add(section, epoch, source, measure, group, destination, value, unit) {
      rows.push([origin, section, epoch, source, measure, group, destination, value ?? '', unit]);
    }
    add('metadata', '', '', 'seed', '', '', C.SEED, 'integer');
    add('metadata', '', '', 'pixel_size', '', '', C.CELL, 'm');
    add('metadata', '', '', 'holdout_blocks', '', '', C.HOLDOUT.join(' '), 'zero-based row-major');
    add('metadata', '', '', 'holdout_buffer', '', '', C.BUFFER, 'cells');
    add('metadata', 'T1', '', 'actual_training_sample', '', '', run.spatial.train.length, 'cells');
    for (const [key, value] of Object.entries(run.cfg)) {
      add('settings', '', '', key, '', '', value, ['urban', 'degradation', 'restoration', 'noise'].includes(key) ? 'intensity_0_100' : 'count');
    }
    run.spatial.sampleCounts.forEach((n, i) => add('training', 'T1', '', 'actual_training_sample', C.CLASS_EN[i], '', n, 'cells'));
    run.periods.forEach((p, i) => {
      const epoch = 'T' + (i + 1);
      ['oa', 'precision', 'recall', 'f1'].forEach(key => add('validation', epoch, 'held-out', key === 'oa' ? key : 'macro_' + key, '', '', p.metrics[key], 'fraction'));
      const truthCount = Array(C.CLASSES).fill(0);
      p.truth.forEach(c => { truthCount[c]++; });
      C.CLASS_EN.forEach((name, c) => {
        add('area', epoch, 'prediction', 'class_area', name, '', p.stats.counts[c] * C.HA, 'ha');
        add('area', epoch, 'reference', 'class_area', name, '', truthCount[c] * C.HA, 'ha');
        ['precision', 'recall', 'f1', 'support'].forEach(key => add('validation', epoch, 'held-out', key, name, '', p.metrics.rows[c][key], key === 'support' ? 'cells' : 'fraction'));
        p.metrics.confusion[c].forEach((n, j) => add('confusion', epoch, 'held-out', 'reference_to_prediction', name, C.CLASS_EN[j], n, 'cells'));
        p.stats.spectra[c].forEach((mean, f) => add('spectra', epoch, 'prediction', 'mean_reflectance', name, C.BAND_NAMES[f], mean, 'fraction'));
      });
      ['NDVI', 'NDWI', 'NDBI'].forEach((name, index) => {
        add('index', epoch, 'reflectance', 'mean', name, '', p.stats.means[index], 'index');
        add('index', epoch, 'reflectance', 'valid_count', name, '', p.stats.valid[index], 'cells');
        p.stats.hist[index].forEach((n, bin) => {
          const start = -1 + bin / 12, end = -1 + (bin + 1) / 12;
          const interval = '[' + start.toFixed(6) + ', ' + end.toFixed(6) + (bin === 23 ? ']' : ')');
          add('histogram', epoch, 'reflectance', 'bin_count', name, interval, n, 'cells');
        });
      });
    });
    for (const source of ['prediction', 'reference']) {
      const data = run[source];
      data.transitions.forEach((row, i) => row.forEach((n, j) =>
        add('transitions', 'T1→T2', source, 'land_cover_transition', C.CLASS_EN[i], C.CLASS_EN[j], n * C.HA, 'ha')));
      ['differing', 'urban', 'waterGain', 'waterLoss', 'greenGain', 'greenLoss', 'hotspots'].forEach(key =>
        add('change', 'T1→T2', source, key, '', '', data[key] * C.HA, 'ha'));
      add('change', 'T1→T2', source, 'net_water', '', '', (data.waterGain - data.waterLoss) * C.HA, 'ha');
    }
    add('change', 'T1→T2', 'reflectance', 'mean_ndvi_delta', '', '', run.prediction.meanDelta, 'index');
    const quoted = rows.map(row => row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',')).join('\r\n');
    download('EcoWatch-AI-analysis.csv', new Blob(['\uFEFF', quoted, '\r\n'], { type: 'text/csv;charset=utf-8' }));
  }

  function report(run, source, ui) {
    const { text: t, classes, fmt, percent, ha, table, matrix, auditTable, changeRows, lang } = ui;
    const delta = run[source];
    const maps = run.periods.map((p, epoch) => {
      const canvas = document.createElement('canvas');
      canvas.width = 768;
      canvas.height = 512;
      Viz.change(canvas, p, delta, epoch ? 'changed' : 'class', source);
      return '<figure><img alt="' + t(epoch ? 'changed' : 'p1') + '" src="' + canvas.toDataURL('image/png') +
        '"><figcaption>' + (epoch ? t('p2') + ' · ' + t('changed') : t('p1')) + '</figcaption></figure>';
    });
    const legend = '<p class="map-key">' + classes().map((name, i) => '<span><i style="background:' +
      C.PALETTE[i] + '"></i>' + name + '</span>').join(' ') +
      '<span><i style="background:' + Viz.flags.change + '"></i>' + t('changeArea') + '</span></p>';
    const validation = table([t('period'), t('oa'), t('macroP'), t('macroR'), t('macroF'), t('testCells')], run.periods.map((p, i) =>
      [t(i ? 'p2' : 'p1'), percent(p.metrics.oa), percent(p.metrics.precision), percent(p.metrics.recall), percent(p.metrics.f1), fmt(p.metrics.total)]));
    const perClass = run.periods.map((p, i) => '<h3>' + t(i ? 'p2' : 'p1') + '</h3>' +
      '<div class="scroll">' + auditTable(p.metrics) + '</div><div class="scroll">' + matrix(p.metrics.confusion, '↘', 'count') + '</div>').join('');
    const cover = table([t('className'), t('p1'), t('p2')], classes().map((name, i) => [
      name, ...run.periods.map(p => ha(p.stats.counts[i]))
    ]));
    const meanIndices = table([t('indices'), t('p1'), t('p2')], ['NDVI', 'NDWI', 'NDBI'].map((name, i) => [
      name, ...run.periods.map(p => fmt(p.stats.means[i], 3))
    ]));
    const settings = table([t('settings'), lang === 'zh-CN' ? '数值' : 'Value'], Object.entries(run.cfg).map(([key, value]) => [t(key), fmt(value)]).concat([
      [t('seed'), fmt(C.SEED)], [t('trainCells'), fmt(run.spatial.train.length)]
    ]));
    const html = '<!doctype html><html lang="' + lang + '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>EcoWatch AI · ' + t('report') + '</title><style>' +
      'body{margin:30px auto;padding:0 18px;max-width:1000px;font:16px/1.55 system-ui,sans-serif;color:#193d31}h1,h2{line-height:1.2}' +
      'small{font-weight:700}p,figure{margin:12px 0}.maps{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:12px}' +
      'img{width:100%;display:block}table{width:100%;border-collapse:collapse;margin:14px 0;color:#17372b}th,td{border:1px solid #d2e1d6;padding:6px 9px;text-align:left}' +
      'th{background:#e8f0e8}figcaption{color:#486052}.scroll{overflow:auto}.map-key{display:flex;flex-wrap:wrap;gap:8px 13px;font-size:13px}' +
      '.map-key i,.matrix-row-label i{display:inline-block;width:10px;height:10px;margin-right:5px}.source{display:inline-block;background:#deeee3;padding:4px 9px}' +
      '</style><body><small class="source">' + origin + '</small><h1>' + modelName + ' · ' + t('changeTitle') + '</h1><p>' + t('reportCaveat') +
      '</p><p>192 × 128 · 30 m · ' + t('seed') + ' ' + C.SEED + '</p><h2>' + t('ecoInterpretation') + '</h2><p>' +
      t(source === 'prediction' ? 'modelSourceNote' : 'referenceSourceNote') + ' ' + t('ndviNote') + ' ' + t('hotLimit') +
      '</p><div class="maps">' + maps.join('') + '</div>' + legend + table([t('changeSummary'), 'T2 − T1'], changeRows(delta)) +
      '<p>' + t('hotRule') + ' ' + t('vegetation') + '.</p><h2>' + t('transition') + '</h2><p>' + t('transitionSub') +
      '</p><div class="scroll">' + matrix(delta.transitions, 'T1 ↘ T2', 'area') + '</div><h2>' + t('areaTitle') + '</h2>' + cover +
      '<h2>' + t('indices') + ' · ' + t('mean') + '</h2>' + meanIndices + '<h2>' + t('heldOut') + '</h2><p>' +
      t('auditSub') + ' ' + t('splitNote') + ' ' + t('supportNote') + ' ' + t('confusionSub') + '</p><div class="scroll">' + validation +
      '</div>' + perClass + '<h2>' + t('settings') + '</h2>' + settings +
      '<p>' + t('trainingMethod') + ' ' + t('trainingLimit') + '</p></body></html>';
    download('EcoWatch-AI-report.html', new Blob([html], { type: 'text/html;charset=utf-8' }));
  }

  function png(panes) {
    const mapWidth = panes[0][0].width, mapHeight = panes[0][0].height;
    const padding = 28, header = 118, footer = 84, gap = 20;
    const canvas = document.createElement('canvas');
    canvas.width = panes.length * mapWidth + (panes.length - 1) * gap + padding * 2;
    canvas.height = header + mapHeight + footer;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f1f5ee';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#1b493c'; ctx.font = '700 29px "Segoe UI", sans-serif';
    ctx.fillText(modelName + '  |  ' + origin, padding, 44);
    ctx.font = '20px "Segoe UI", sans-serif';
    ctx.fillText(C.W + ' × ' + C.H + ' cells  ·  ' + C.CELL + ' m  ·  Local grid  ·  Seed ' + C.SEED, padding, 75);
    panes.forEach(([map, label, legend], i) => {
      const x = padding + i * (mapWidth + gap);
      ctx.fillStyle = '#1b493c'; ctx.font = '700 19px "Segoe UI", sans-serif';
      ctx.fillText(label, x, 105);
      ctx.drawImage(map, x, header);
      ctx.fillStyle = '#102c24';
      ctx.fillRect(x + 10, header + mapHeight - 42, 262, 32);
      ctx.fillRect(x + 11, header + 7, 51, 26);
      ctx.fillStyle = '#fff';
      ctx.font = '16px "Segoe UI", sans-serif';
      ctx.fillText('0', x + 20, header + mapHeight - 21);
      ctx.fillRect(x + 43, header + mapHeight - 25, mapWidth * (30 / C.W), 3);
      ctx.fillText('900 m', x + 50 + mapWidth * (30 / C.W), header + mapHeight - 21);
      ctx.fillText('N ↑', x + 24, header + 27);
      ctx.fillStyle = '#1b493c'; ctx.font = '18px "Segoe UI", sans-serif';
      let cursor = x;
      const y = header + mapHeight + 29;
      if (!legend.children.length) ctx.fillText(legend.textContent.trim(), cursor, y);
      for (const item of legend.children) {
        const swatch = item.querySelector('i');
        if (swatch?.classList.contains('ramp')) {
          const [start, end] = [...item.childNodes].filter(node => node.nodeType === 3).map(node => node.textContent.trim());
          if (start) {
            ctx.fillText(start, cursor, y);
            cursor += ctx.measureText(start).width + 8;
          }
          const stops = swatch.style.backgroundImage.match(/rgb\([^)]+\)/g) || [];
          const gradient = ctx.createLinearGradient(cursor, 0, cursor + 100, 0);
          stops.forEach((color, j) => gradient.addColorStop(j / Math.max(1, stops.length - 1), color));
          ctx.fillStyle = gradient; ctx.fillRect(cursor, y - 13, 100, 12);
          ctx.fillStyle = '#1b493c';
          ctx.fillText(end || '', cursor + 108, y);
          continue;
        }
        if (swatch) {
          ctx.fillStyle = swatch.style.background;
          ctx.fillRect(cursor, y - 13, 14, 14);
          cursor += 21;
        }
        ctx.fillStyle = '#1b493c';
        ctx.fillText(item.textContent, cursor, y);
        cursor += ctx.measureText(item.textContent).width + 20;
      }
    });
    download('EcoWatch-AI-map.png', canvas.toDataURL('image/png'));
  }

  return { csv, report, png };
})();
