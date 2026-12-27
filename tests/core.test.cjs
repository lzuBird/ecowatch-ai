const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/core.js');
const sample = C.run();
const approx = (actual, expected, tolerance = 1e-7) => assert.ok(Math.abs(actual - expected) < tolerance, actual + ' ≠ ' + expected);
const sum = values => values.reduce((a, b) => a + b, 0);

test('NDVI, McFeeters NDWI and NDBI match arithmetic and guard invalid input', () => {
  const [ndvi, ndwi, ndbi] = C.spectralIndices(0.10, 0.18, 0.10, 0.50, 0.30);
  approx(ndvi, 2 / 3);
  approx(ndwi, -0.32 / 0.68);
  approx(ndbi, -0.25);
  assert.equal(C.normDiff(1, 0), 1);
  assert.equal(C.normDiff(0, 1), -1);
  for (const [a, b] of [[0, 0], [1e-9, 1e-9], [NaN, 0.4], [Infinity, 0.6], [-0.1, 0.5], [1e308, 1e308]]) {
    assert.ok(Number.isNaN(C.normDiff(a, b)));
  }
});

test('forest learns a separable boundary and changes predictions when training labels change', () => {
  const values = [0.05, 0.07, 0.16, 0.19, 0.80, 0.82, 0.90, 0.91];
  const training = new Float32Array(values.flatMap(x => Array(C.FEATURES).fill(x)));
  const labels = Uint8Array.of(0, 0, 0, 0, 4, 4, 4, 4);
  const inverse = Uint8Array.from(labels, x => 4 - x);
  // More sample rows preserve the minimum leaf size even with bootstrap variation.
  const rows = Array.from({ length: 80 }, (_, i) => i % 8);
  const probe = new Float32Array([...Array(C.FEATURES).fill(0.11), ...Array(C.FEATURES).fill(0.89)]);
  const cfg = C.settings();
  const a = C.predict(C.fitForest(training, labels, rows, cfg), probe);
  const b = C.predict(C.fitForest(training, inverse, rows, cfg), probe);
  assert.deepEqual([...a.labels], [0, 4]);
  assert.deepEqual([...b.labels], [4, 0]);
  assert.deepEqual([...a.confidence], [1, 1]);
  assert.throws(() => C.fitForest(training, labels, [], cfg), /empty/);
});

test('holdout is full-block, disjoint and separated from every sampled training cell', () => {
  const { train, test, split, sampleCounts } = sample.spatial;
  const held = new Set(test);
  const width = C.W / C.BLOCK;
  assert.equal(held.size, C.HOLDOUT.length * C.BLOCK ** 2);
  assert.equal(train.length, new Set(train).size);
  assert.equal(train.length, 1440);
  assert.deepEqual(sampleCounts, Array(C.CLASSES).fill(240));
  for (const i of test) {
    const block = Math.floor(Math.floor(i / C.W) / C.BLOCK) * width + Math.floor((i % C.W) / C.BLOCK);
    assert.ok(C.HOLDOUT.includes(block));
    assert.equal(split[i], 1);
  }
  for (const i of train) {
    const x = i % C.W, y = Math.floor(i / C.W);
    assert.equal(split[i], 3);
    for (let dy = -C.BUFFER; dy <= C.BUFFER; dy++) {
      for (let dx = -C.BUFFER; dx <= C.BUFFER; dx++) {
        if (x + dx < 0 || x + dx >= C.W || y + dy < 0 || y + dy >= C.H) continue;
        assert.equal(held.has((y + dy) * C.W + x + dx), false);
      }
    }
  }
});

test('precision, recall, F1, macro and empty cases use held-out observations', () => {
  const reference = [0, 0, 1, 1, 1, 0, 3], predicted = [0, 1, 1, 1, 0, 0, 4];
  const m = C.evaluate(reference, predicted, [0, 1, 2, 3, 4]);
  assert.deepEqual(m.confusion.slice(0, 2).map(row => row.slice(0, 2)), [[1, 1], [1, 2]]);
  approx(m.oa, 3 / 5);
  approx(m.rows[0].f1, 0.5);
  approx(m.rows[1].recall, 2 / 3);
  approx(m.rows[1].precision, 2 / 3);
  approx(m.f1, (1 / 2 + 2 / 3) / 2);
  assert.equal(m.rows[4].f1, null);
  assert.equal(C.evaluate(reference, predicted, []).oa, null);
  for (const period of sample.periods) {
    assert.equal(sum(period.metrics.confusion.flat()), sample.spatial.test.length);
    assert.ok(period.metrics.rows.every(row => row.support > 0));
    const matches = sample.spatial.test.filter(i => period.truth[i] === period.labels[i]).length;
    approx(period.metrics.oa, matches / sample.spatial.test.length);
  }
});

test('same configuration reproduces labels, reflectance, samples, votes and diagnostics', () => {
  const repeat = C.run(C.DEFAULTS);
  assert.deepEqual(repeat, sample);
  for (const p of sample.periods) {
    assert.equal(p.features.length, C.SIZE * C.FEATURES);
    assert.equal(new Set(p.labels).size, C.CLASSES);
    assert.ok(p.confidence.every(v => v >= 1 / C.CLASSES && v <= 1));
    assert.equal(sum(p.stats.counts), C.SIZE);
    for (let i = 0; i < C.SIZE; i++) {
      const at = i * C.FEATURES;
      const values = p.features.slice(at, at + C.FEATURES);
      assert.ok(values.slice(0, 5).every(v => Number.isFinite(v) && v >= 0 && v <= 0.850001));
      const expected = C.spectralIndices(...values.slice(0, 5));
      expected.forEach((value, f) => approx(values[5 + f], value));
    }
    for (const distribution of p.stats.hist) assert.equal(sum(distribution), C.SIZE);
  }
});

test('scenario controls alter follow-up labels in the intended direction, retaining the baseline', () => {
  const old = C.synthesize(C.settings({ urban: 0, degradation: 0, restoration: 0 }));
  const count = (period, c) => period.truth.filter(v => v === c).length;
  for (const [control, c, sign] of [['urban', 4, 1], ['degradation', 0, -1], ['restoration', 0, 1]]) {
    const cfg = C.settings({ urban: 0, degradation: 0, restoration: 0, [control]: 100 });
    const scenes = C.synthesize(cfg);
    assert.deepEqual(old[0], scenes[0]);
    assert.ok((count(scenes[1], c) - count(old[1], c)) * sign > 0);
  }
  const a = C.synthesize(C.settings({ noise: 0 })), b = C.synthesize(C.settings({ noise: 100 }));
  a.forEach((p, i) => {
    assert.deepEqual(p.truth, b[i].truth);
    assert.notDeepEqual(p.features, b[i].features);
  });
});

test('transitions conserve area and flags match change definitions', () => {
  for (const key of ['prediction', 'reference']) {
    const data = sample[key], trans = data.transitions;
    const measure = bit => data.flags.filter(v => v & bit).length;
    assert.equal(sum(trans.flat()), C.SIZE);
    assert.equal(data.differing, C.SIZE - sum(trans.map((row, c) => row[c])));
    assert.equal(data.differing, measure(1));
    assert.equal(data.urban, measure(2));
    assert.equal(data.waterLoss, measure(4));
    assert.equal(data.waterGain, measure(8));
    assert.equal(data.hotspots, measure(16));
    assert.equal(data.waterGain - data.waterLoss, sum(trans.map(row => row[3])) - sum(trans[3]));
    const [a, b] = sample.periods;
    approx(data.meanDelta, b.stats.means[0] - a.stats.means[0]);
    for (let i = 0; i < C.SIZE; i++) {
      if (!(data.flags[i] & 16)) continue;
      const neighbors = [-C.W - 1, -C.W, -C.W + 1, -1, 0, 1, C.W - 1, C.W, C.W + 1];
      assert.ok(data.flags[i] & 1);
      assert.ok(Math.abs(data.deltas[i]) >= .15 - 1e-7);
      assert.ok(sum(neighbors.map(offset => data.flags[i + offset] & 1)) >= 5);
    }
  }
});

test('parameter minima, maxima, malformed inputs and missing summary data are handled', () => {
  const bad = C.settings({ urban: -50, degradation: Infinity, restoration: 101, noise: NaN, trees: '99', mtry: 111 });
  assert.equal(bad.urban, 0);
  assert.equal(bad.degradation, C.DEFAULTS.degradation);
  assert.equal(bad.restoration, 100);
  assert.equal(bad.noise, C.DEFAULTS.noise);
  assert.equal(bad.trees, C.DEFAULTS.trees);
  assert.equal(bad.mtry, 8);
  for (const side of [0, 1]) {
    const extremes = Object.fromEntries(Object.entries(C.LIMITS).map(([key, limit]) => [key, limit[side]]));
    const result = C.run(extremes);
    assert.deepEqual(result.cfg, extremes);
    assert.equal(result.spatial.train.length, extremes.samples);
    assert.equal(result.spatial.test.length, 6144);
    for (const p of result.periods) assert.ok(p.labels.length === C.SIZE && p.confidence.every(v => v > 0 && v <= 1));
  }
  const values = new Float32Array(C.FEATURES).fill(NaN, 5);
  const summary = C.summarize(values, Uint8Array.of(0));
  assert.deepEqual(summary.valid, [0, 0, 0]);
  assert.deepEqual(summary.means, [null, null, null]);
  assert.ok(summary.hist.every(h => sum(h) === 0));
});
