const Viz = (() => {
  const { W, H, SIZE, FEATURES, PALETTE, BLOCK, HOLDOUT } = EcoCore;
  const shades = {
    ndvi: ['#533454', '#f1e0a7', '#166949'], ndwi: ['#7e4f3a', '#e8dfba', '#12618c'],
    ndbi: ['#176a62', '#e3e5cc', '#a34330'], band: ['#1d2a2c', '#f0f5eb'],
    confidence: ['#8a4c75', '#eed9aa', '#1a725d'], delta: ['#ae423c', '#e8e8cf', '#267254']
  };
  const flags = {
    change: '#f8bf61', urban: '#f18b68', waterGain: '#51bfd7', waterLoss: '#f7aa67', hot: '#f2be46',
    muted: '#364842', test: '#84b8d5', buffer: '#dabd75', train: '#61cd95', pool: '#284239',
    correct: '#74a99b', incorrect: '#f49a58'
  };
  const parsed = new Map();
  const scratch = document.createElement('canvas');
  scratch.width = W;
  scratch.height = H;
  const scratchCtx = scratch.getContext('2d');

  function color(hex) {
    if (!parsed.has(hex)) parsed.set(hex, hex.slice(1).match(/../g).map(v => parseInt(v, 16)));
    return parsed.get(hex);
  }

  function clamp(v, lo = 0, hi = 1) { return Math.min(hi, Math.max(lo, v)); }

  function ramp(palette, value) {
    if (!Number.isFinite(value)) return color('#60666a');
    const x = clamp(value) * (palette.length - 1);
    const a = Math.min(palette.length - 2, Math.floor(x)), f = x - a;
    const b = color(palette[a]), d = color(palette[a + 1]);
    return b.map((v, j) => v + f * (d[j] - v));
  }

  function composite(p, i, key) {
    const at = i * FEATURES;
    const units = key === 'rgb' ? [2, 1, 0] : [3, 2, 1];
    const scale = key === 'rgb' ? [1.55, 1.89, 1.86] : [1.72, 1.70, 1.58];
    return units.map((f, c) => Math.pow(clamp(p.features[at + f] * scale[c]), 0.8) * 244 + 11);
  }

  function draw(canvas, get, selection = null, showBlocks = false) {
    const image = scratchCtx.createImageData(W, H);
    for (let i = 0; i < SIZE; i++) {
      const [r, g, b] = get(i);
      const k = i * 4;
      image.data[k] = r;
      image.data[k + 1] = g;
      image.data[k + 2] = b;
      image.data[k + 3] = 255;
    }
    scratchCtx.putImageData(image, 0, 0);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(scratch, 0, 0, canvas.width, canvas.height);
    const unit = canvas.width / W;
    if (showBlocks) {
      ctx.strokeStyle = '#e7f1eaad';
      ctx.lineWidth = 1.5;
      for (const block of HOLDOUT) {
        ctx.strokeRect(block % (W / BLOCK) * BLOCK * unit + 1, Math.floor(block / (W / BLOCK)) * BLOCK * unit + 1,
          BLOCK * unit - 2, BLOCK * unit - 2);
      }
    }
    if (selection) {
      const x = (selection.x + .5) * unit, y = (selection.y + .5) * unit;
      ctx.beginPath();
      ctx.moveTo(x - 16, y); ctx.lineTo(x + 16, y);
      ctx.moveTo(x, y - 16); ctx.lineTo(x, y + 16);
      ctx.lineWidth = 5; ctx.strokeStyle = '#182a25'; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    }
  }

  function explore(canvas, period, layer, selected) {
    const index = ['ndvi', 'ndwi', 'ndbi'].indexOf(layer);
    draw(canvas, i => {
      if (layer === 'rgb' || layer === 'false') return composite(period, i, layer);
      if (layer === 'class' || layer === 'reference') {
        return color(PALETTE[layer === 'class' ? period.labels[i] : period.truth[i]]);
      }
      if (index >= 0) return ramp(shades[layer], (period.features[i * FEATURES + 5 + index] + 1) / 2);
      return ramp(shades.band, period.features[i * FEATURES + Number(layer.slice(1))] / 0.85);
    }, selected);
  }

  function audit(canvas, period, spatial, layer) {
    draw(canvas, i => {
      const split = spatial.split[i];
      if (layer === 'confidence') return ramp(shades.confidence, period.confidence[i]);
      if (layer === 'split') return color([flags.pool, flags.test, flags.buffer, flags.train][split]);
      if (split !== 1) return composite(period, i, 'rgb').map(v => 22 + 0.34 * v);
      return color(period.labels[i] === period.truth[i] ? flags.correct : flags.incorrect);
    }, null, layer !== 'confidence');
  }

  function change(canvas, p, data, layer, source) {
    const labels = source === 'reference' ? p.truth : p.labels;
    draw(canvas, i => {
      const base = color(PALETTE[labels[i]]);
      if (layer === 'class') return base;
      if (layer === 'delta') return ramp(shades.delta, (data.deltas[i] + 0.5) / 1);
      const f = data.flags[i];
      if (layer === 'changed' && (f & 1)) return color(flags.change);
      if (layer === 'urban' && (f & 2)) return color(flags.urban);
      if (layer === 'water' && (f & 4)) return color(flags.waterLoss);
      if (layer === 'water' && (f & 8)) return color(flags.waterGain);
      if (layer === 'hot' && (f & 16)) return color(flags.hot);
      return base.map((v, c) => 24 + v * 0.39 + c * 3);
    });
  }

  function baseChart(canvas, maximum, format) {
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const x = 74, y = 17, right = width - 28, bottom = height - 38;
    ctx.clearRect(0, 0, width, height);
    ctx.font = '16px "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    for (let j = 0; j <= 4; j++) {
      const py = bottom - (bottom - y) * j / 4;
      ctx.strokeStyle = '#dbe6df';
      ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(right, py); ctx.stroke();
      ctx.fillStyle = '#4e665e';
      ctx.fillText(format(maximum * j / 4), x - 8, py + 4);
    }
    ctx.textAlign = 'center';
    return { ctx, x, y, right, bottom };
  }

  function histogram(canvas, hist, nf) {
    const top = Math.max(4, Math.ceil(Math.max(...hist) / 100) * 100);
    const { ctx, x, y, right, bottom } = baseChart(canvas, top, v => nf(Math.round(v)));
    const w = (right - x) / hist.length;
    hist.forEach((count, i) => {
      const height = (bottom - y) * count / top;
      ctx.fillStyle = i < hist.length / 2 ? '#6d9b8b' : '#286d56';
      ctx.fillRect(x + i * w + 2, bottom - height, w - 4, height);
    });
    ctx.fillStyle = '#4e665e';
    ['−1', '−0.5', '0', '+0.5', '+1'].forEach((v, i) => ctx.fillText(v, x + (right - x) * i / 4, bottom + 25));
  }

  function spectra(canvas, data, bands, nf) {
    const top = Math.max(0.4, Math.ceil(Math.max(0, ...data.flat()) * 10) / 10);
    const { ctx, x, y, right, bottom } = baseChart(canvas, top, v => nf(v, 2));
    const pos = f => x + (right - x) * f / (bands.length - 1);
    ctx.fillStyle = '#4e665e';
    bands.forEach((band, f) => ctx.fillText(band, pos(f), bottom + 25));
    data.forEach((row, c) => {
      if (row.some(v => v === null)) return;
      const h = v => bottom - (bottom - y) * v / top;
      ctx.beginPath();
      ctx.lineWidth = 3;
      ctx.strokeStyle = PALETTE[c];
      row.forEach((v, f) => {
        if (f === 0) ctx.moveTo(pos(f), h(v));
        else ctx.lineTo(pos(f), h(v));
      });
      ctx.stroke();
      ctx.fillStyle = PALETTE[c];
      row.forEach((v, f) => {
        ctx.beginPath(); ctx.arc(pos(f), h(v), 4, 0, Math.PI * 2); ctx.fill();
      });
    });
  }

  return { draw, explore, audit, change, histogram, spectra, shades, flags };
})();
