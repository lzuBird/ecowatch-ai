(function (root) {
  'use strict';

  const W = 192, H = 128, SIZE = W * H, CELL = 30, HA = CELL * CELL / 10000;
  const SEED = 48127, BLOCK = 32, BUFFER = 3, CLASSES = 6, FEATURES = 8;
  const HOLDOUT = [1, 5, 9, 12, 16, 20];
  const TEST_BLOCKS = new Set(HOLDOUT);
  const CLASS_EN = ['Forest', 'Grassland', 'Cropland', 'Water', 'Built-up', 'Bare ground'];
  const PALETTE = ['#1c6247', '#80b65a', '#e4c36e', '#387e9e', '#b97a6b', '#b4a699'];
  const BAND_NAMES = ['Blue', 'Green', 'Red', 'NIR', 'SWIR'];
  const SPECTRA = [
    [0.048, 0.091, 0.060, 0.440, 0.181],
    [0.071, 0.132, 0.106, 0.373, 0.237],
    [0.082, 0.147, 0.119, 0.401, 0.255],
    [0.081, 0.119, 0.063, 0.037, 0.022],
    [0.159, 0.179, 0.195, 0.247, 0.287],
    [0.133, 0.178, 0.219, 0.291, 0.365]
  ];
  const SOIL = [0.137, 0.165, 0.201, 0.290, 0.335];
  const DEFAULTS = { urban: 42, degradation: 27, restoration: 20, noise: 30, samples: 1440, trees: 25, depth: 9, mtry: 3 };
  const LIMITS = {
    urban: [0, 100, 1], degradation: [0, 100, 1], restoration: [0, 100, 1], noise: [0, 100, 1],
    samples: [120, 3600, 60], trees: [5, 55, 2], depth: [2, 16, 1], mtry: [1, 8, 1]
  };
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);

  function settings(raw = {}) {
    return Object.fromEntries(Object.entries(LIMITS).map(([key, [min, max, step]]) => {
      const value = Number.isFinite(raw[key]) ? raw[key] : DEFAULTS[key];
      return [key, min + Math.round((clamp(value, min, max) - min) / step) * step];
    }));
  }

  function hash(x, y, seed) {
    let z = Math.imul(x + 7919, 374761393) ^ Math.imul(y + 104729, 668265263) ^ Math.imul(seed, 1274126177);
    z = Math.imul(z ^ (z >>> 13), 1274126177);
    return ((z ^ (z >>> 16)) >>> 0) / 4294967296;
  }

  function random(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6D2B79F5) >>> 0;
      let n = Math.imul(state ^ (state >>> 15), state | 1);
      n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
      return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
    };
  }

  function noise(x, y, scale, seed) {
    const u = x / scale, v = y / scale, i = Math.floor(u), j = Math.floor(v);
    const a = smooth(u - i), b = smooth(v - j);
    return mix(mix(hash(i, j, seed), hash(i + 1, j, seed), a),
      mix(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), a), b);
  }

  function river(x) {
    return 75 - 0.16 * x + 13 * Math.sin(x * 0.038 + 0.6) + 6 * Math.sin(x * 0.074);
  }

  function region(x, y) {
    const a = noise(x, y, 27, SEED + 1), b = noise(x, y, 10, SEED + 2);
    const rough = (a - 0.5) * 0.62 + (b - 0.5) * 0.19;
    const riverDist = Math.abs(y - river(x));
    const lake = Math.hypot((x - 41) / 20, (y - 79) / 13) + rough;
    const inlet = Math.hypot((x - 56) / 12, (y - 86) / 14) + rough;
    const ponds = Math.hypot((x - 162) / 9, (y - 99) / 6) + rough;
    const water = Math.min(riverDist / (2.1 + 1.6 * a), lake, inlet, ponds);
    const city = Math.min(
      Math.hypot((x - 136) / 23, (y - 74) / 18),
      Math.hypot((x - 153) / 15, (y - 62) / 12),
      Math.hypot((x - 105) / 12, (y - 51) / 9),
      Math.hypot((x - 172) / 13, (y - 22) / 10)
    ) + rough;
    const ridge = Math.max(
      1 - Math.hypot((x - 33) / 54, (y - 19) / 34),
      1 - Math.hypot((x - 80) / 36, (y - 25) / 26),
      1 - Math.hypot((x - 27) / 49, (y - 119) / 21),
      1 - Math.hypot((x - 184) / 35, (y - 118) / 22)
    ) + rough;
    const quarry = Math.min(
      Math.hypot((x - 83) / 14, (y - 107) / 8),
      Math.hypot((x - 123) / 12, (y - 16) / 7),
      Math.hypot((x - 167) / 10, (y - 83) / 8)
    ) + rough;
    const u = x + 0.28 * y + 2 * a, v = y - 0.16 * x + 4 * a;
    const col = Math.floor(u / 10), row = Math.floor(v / 8);
    const field = hash(col, row, SEED + 5);
    const crop = field > 0.25 + 0.28 * a && u % 10 > 0.58 && ((v % 8) + 8) % 8 > 0.52;
    return { a, b, water, lake, inlet, ponds, riverDist, city, ridge, quarry, field, crop };
  }

  function landCover(p, epoch, cfg) {
    const urban = epoch ? cfg.urban / 100 : 0;
    const deg = epoch ? cfg.degradation / 100 : 0;
    const restore = epoch ? cfg.restoration / 100 : 0;
    const bank = Math.min(p.lake, p.inlet);
    // The follow-up has a lower reservoir shoreline and a slightly larger pond.
    const water = epoch ? Math.min(bank + 0.145, p.ponds - 0.16, p.riverDist / (2.1 + 1.6 * p.a)) : p.water;
    if (water < 1) return 3;
    if (p.city < 0.78 + 0.58 * urban && p.b > 0.18 + 0.13 * Math.max(0, p.city - 0.73)) return 4;
    if (bank < 1 && p.water < 1) return 5;
    if (p.quarry < 0.79 - 0.36 * restore) return 5;
    const planted = p.ridge > 0.03 && p.water < 2.6 && p.a > 0.67 - 0.47 * restore;
    if (restore > 0 && planted) return 0;
    const forestEdge = 0.127 + 0.06 * p.b + 0.23 * deg * (0.48 + p.a);
    if (p.ridge > forestEdge) return 0;
    if (p.ridge > 0.145 && deg > 0 && p.a < 0.20 + 0.42 * deg) return 5;
    if (p.ridge > -0.11 || water < 1.17) return 1;
    return p.crop ? 2 : 1;
  }

  function normDiff(a, b) {
    const denominator = a + b;
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b < 0 ||
        !Number.isFinite(denominator) || denominator <= 1e-6) return NaN;
    return (a - b) / denominator;
  }

  function spectralIndices(blue, green, red, nir, swir) {
    return [normDiff(nir, red), normDiff(green, nir), normDiff(swir, nir)];
  }

  function synthesize(cfg) {
    const periods = [0, 1].map(() => ({ truth: new Uint8Array(SIZE), features: new Float32Array(SIZE * FEATURES) }));
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const p = region(x, y);
        const adjacent = region(x + (hash(x, y, SEED + 7) - 0.5) * 5, y + (hash(x, y, SEED + 8) - 0.5) * 5);
        const local = noise(x, y, 5, SEED + 6) - 0.5;
        const canopy = (p.b - 0.5) * 0.13 + local * 0.085;
        const brightness = 0.86 + 0.22 * p.a + 0.16 * local;
        const grain = 0.007 + cfg.noise * 0.00056;
        for (let t = 0; t < periods.length; t++) {
          const { truth, features } = periods[t];
          const label = landCover(p, t, cfg), overlap = landCover(adjacent, t, cfg);
          truth[i] = label;
          const veg = label < 3;
          const soilAmount = veg ? clamp(0.1 + 0.47 * p.b + (label === 2 ? 0.34 * p.field : 0) -
            (label === 0 ? 0.15 : 0), 0, 0.8) : 0;
          const offset = i * FEATURES;
          for (let f = 0; f < 5; f++) {
            const boundary = overlap === label ? 0 : 0.10 + 0.29 * hash(x, y, SEED + 9);
            let value = mix(mix(SPECTRA[label][f], SOIL[f], soilAmount), SPECTRA[overlap][f], boundary);
            if (veg) {
              const vigor = canopy + (label === 2 ? (p.field - 0.5) * 0.11 : 0)
                + t * (noise(x, y, 20, SEED + 30) - 0.51) * 0.062;
              value += vigor * [0.06, 0.12, -0.48, 0.96, -0.37][f];
            }
            const sensor = (hash(x, y, SEED + 40 + f + t * 13) + hash(x, y, SEED + 80 + f + t * 13) - 1) * grain;
            const correlated = (noise(x, y, 16, SEED + 10 + f) - 0.5) * (veg ? 0.061 : 0.072);
            features[offset + f] = clamp(value * brightness + correlated + sensor, 0.002, 0.85);
          }
          const bands = features.subarray(offset, offset + 5);
          features.set(spectralIndices(...bands), offset + 5);
        }
      }
    }
    return periods;
  }

  function partition(labels, target) {
    const blocksAcross = W / BLOCK;
    const split = new Uint8Array(SIZE); // 0 train pool, 1 test, 2 buffer, 3 selected training
    const test = [];
    const trainPool = Array.from({ length: CLASSES }, () => []);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const block = Math.floor(y / BLOCK) * blocksAcross + Math.floor(x / BLOCK);
        if (TEST_BLOCKS.has(block)) {
          split[i] = 1;
          test.push(i);
          continue;
        }
        const buffered = HOLDOUT.some(testBlock => {
          const left = (testBlock % blocksAcross) * BLOCK, top = Math.floor(testBlock / blocksAcross) * BLOCK;
          return x >= left - BUFFER && x < left + BLOCK + BUFFER && y >= top - BUFFER && y < top + BLOCK + BUFFER;
        });
        if (buffered) split[i] = 2;
        else trainPool[labels[i]].push(i);
      }
    }
    const next = random(SEED + 199);
    for (const pool of trainPool) {
      for (let j = pool.length - 1; j > 0; j--) {
        const k = Math.floor(next() * (j + 1));
        [pool[j], pool[k]] = [pool[k], pool[j]];
      }
    }
    const train = [];
    const sampleCounts = Array(CLASSES).fill(0);
    const cap = Math.min(target, trainPool.reduce((sum, pool) => sum + pool.length, 0));
    while (train.length < cap) {
      trainPool.forEach((pool, c) => {
        if (train.length < cap && sampleCounts[c] < pool.length) train.push(pool[sampleCounts[c]++]);
      });
    }
    train.forEach(i => { split[i] = 3; });
    return { split, train, test, sampleCounts };
  }

  function argmax(values) {
    let best = 0;
    for (let c = 1; c < values.length; c++) if (values[c] > values[best]) best = c;
    return best;
  }

  function fitForest(features, labels, train, cfg, notify = () => {}) {
    if (!train.length) throw new Error('Training sample is empty.');
    const next = random(SEED + 509);
    const minLeaf = 4;
    function grow(sample, depth) {
      const counts = new Int32Array(CLASSES);
      for (const i of sample) counts[labels[i]]++;
      const label = argmax(counts), n = sample.length;
      if (depth >= cfg.depth || n < minLeaf * 2 || counts[label] === n) return { label };
      const choices = Array.from({ length: FEATURES }, (_, i) => i);
      let bestScore = counts.reduce((s, count) => s + count * count / n, 0) + 1e-9;
      let best = null;
      for (let k = 0; k < cfg.mtry; k++) {
        const j = k + Math.floor(next() * (FEATURES - k));
        [choices[k], choices[j]] = [choices[j], choices[k]];
        const feature = choices[k];
        const sorted = sample.slice().sort((a, b) => features[a * FEATURES + feature] - features[b * FEATURES + feature]);
        const left = new Int32Array(CLASSES), right = counts.slice();
        let l2 = 0, r2 = counts.reduce((s, count) => s + count * count, 0);
        for (let p = 1; p <= n - minLeaf; p++) {
          const c = labels[sorted[p - 1]];
          l2 += 2 * left[c] + 1;
          r2 += 1 - 2 * right[c];
          left[c]++;
          right[c]--;
          if (p < minLeaf) continue;
          const lo = features[sorted[p - 1] * FEATURES + feature], hi = features[sorted[p] * FEATURES + feature];
          if (lo === hi) continue;
          const score = l2 / p + r2 / (n - p);
          if (score > bestScore) {
            bestScore = score;
            best = { feature, threshold: (lo + hi) / 2, sorted, p };
          }
        }
      }
      return best ? {
        feature: best.feature, threshold: best.threshold,
        left: grow(best.sorted.slice(0, best.p), depth + 1),
        right: grow(best.sorted.slice(best.p), depth + 1)
      } : { label };
    }
    const forest = [];
    for (let t = 0; t < cfg.trees; t++) {
      const sample = train.map(() => train[Math.floor(next() * train.length)]);
      forest.push(grow(sample, 0));
      notify(t + 1);
    }
    return forest;
  }

  function predict(forest, features) {
    const n = features.length / FEATURES;
    const labels = new Uint8Array(n), confidence = new Float32Array(n);
    const votes = new Int32Array(CLASSES);
    for (let i = 0; i < n; i++) {
      votes.fill(0);
      for (const tree of forest) {
        let node = tree;
        while (node.label === undefined) {
          node = features[i * FEATURES + node.feature] <= node.threshold ? node.left : node.right;
        }
        votes[node.label]++;
      }
      const c = argmax(votes);
      labels[i] = c;
      confidence[i] = votes[c] / forest.length;
    }
    return { labels, confidence };
  }

  const matrix6 = () => Array.from({ length: CLASSES }, () => Array(CLASSES).fill(0));
  const divide = (a, b) => b ? a / b : null;

  function evaluate(reference, prediction, test) {
    const confusion = matrix6();
    for (const i of test) confusion[reference[i]][prediction[i]]++;
    const rows = confusion.map((row, c) => {
      const support = row.reduce((a, b) => a + b), predicted = confusion.reduce((sum, line) => sum + line[c], 0);
      const tp = row[c];
      return { support, predicted, tp, precision: divide(tp, predicted), recall: divide(tp, support), f1: divide(2 * tp, support + predicted) };
    });
    const macro = key => {
      const available = rows.map(row => row[key]).filter(value => value !== null);
      return divide(available.reduce((a, b) => a + b, 0), available.length);
    };
    return {
      confusion, rows, total: test.length, oa: divide(rows.reduce((sum, row) => sum + row.tp, 0), test.length),
      precision: macro('precision'), recall: macro('recall'), f1: macro('f1')
    };
  }

  function summarize(features, labels) {
    const counts = Array(CLASSES).fill(0);
    const sums = Array.from({ length: CLASSES }, () => Array(5).fill(0));
    const hist = Array.from({ length: 3 }, () => Array(24).fill(0));
    const means = [0, 0, 0], valid = [0, 0, 0];
    labels.forEach((c, i) => {
      counts[c]++;
      const offset = i * FEATURES;
      for (let f = 0; f < 5; f++) sums[c][f] += features[offset + f];
      for (let f = 0; f < 3; f++) {
        const v = features[offset + 5 + f];
        if (Number.isFinite(v)) {
          hist[f][clamp(Math.floor((v + 1) * 12), 0, 23)]++;
          means[f] += v;
          valid[f]++;
        }
      }
    });
    return { counts, spectra: sums.map((row, c) => row.map(sum => divide(sum, counts[c]))),
      hist, means: means.map((sum, f) => divide(sum, valid[f])), valid };
  }

  function changes(periods, source = 'prediction') {
    const [a, b] = periods.map(p => source === 'reference' ? p.truth : p.labels);
    const transitions = matrix6();
    const flags = new Uint8Array(SIZE), deltas = new Float32Array(SIZE);
    let differing = 0, urban = 0, waterGain = 0, waterLoss = 0, greenGain = 0, greenLoss = 0, sum = 0, valid = 0;
    a.forEach((c, i) => {
      const d = b[i];
      transitions[c][d]++;
      if (c !== d) { flags[i] |= 1; differing++; }
      if (c !== 4 && d === 4) { flags[i] |= 2; urban++; }
      if (c === 3 && d !== 3) { flags[i] |= 4; waterLoss++; }
      if (c !== 3 && d === 3) { flags[i] |= 8; waterGain++; }
      if (c < 3 && d >= 3) greenLoss++;
      if (c >= 3 && d < 3) greenGain++;
      const delta = periods[1].features[i * FEATURES + 5] - periods[0].features[i * FEATURES + 5];
      deltas[i] = delta;
      if (Number.isFinite(delta)) { sum += delta; valid++; }
    });
    let hotspots = 0;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        // The centre must change and at least five cells in its 3×3 neighbourhood must change.
        if (!(flags[i] & 1) || !Number.isFinite(deltas[i]) || Math.abs(deltas[i]) < 0.15) continue;
        let neighbors = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) neighbors += flags[i + dy * W + dx] & 1;
        }
        if (neighbors >= 5) { flags[i] |= 16; hotspots++; }
      }
    }
    return { transitions, flags, deltas, differing, urban, waterGain, waterLoss, greenGain, greenLoss,
      hotspots, meanDelta: divide(sum, valid) };
  }

  function run(raw, notify = () => {}) {
    const cfg = settings(raw);
    notify('simulate', 0);
    const periods = synthesize(cfg);
    const spatial = partition(periods[0].truth, cfg.samples);
    const forest = fitForest(periods[0].features, periods[0].truth, spatial.train, cfg,
      t => notify('train', t / cfg.trees));
    notify('predict', 1);
    const maps = periods.map(p => {
      const { labels, confidence } = predict(forest, p.features);
      return {
        ...p, labels, confidence, metrics: evaluate(p.truth, labels, spatial.test),
        stats: summarize(p.features, labels)
      };
    });
    return { cfg, spatial, periods: maps, prediction: changes(maps), reference: changes(maps, 'reference') };
  }

  const api = { W, H, SIZE, CELL, HA, SEED, BLOCK, BUFFER, HOLDOUT, CLASSES, FEATURES, CLASS_EN, PALETTE,
    BAND_NAMES, DEFAULTS, LIMITS, settings, normDiff, spectralIndices, synthesize, partition, fitForest,
    predict, evaluate, summarize, changes, run };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EcoCore = api;
})(globalThis);
