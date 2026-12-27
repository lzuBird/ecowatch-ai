// End-to-end checks against a locally installed Chromium browser. No npm packages or server required.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { setTimeout: sleep } = require('node:timers/promises');

const root = path.join(__dirname, '..');
const work = path.resolve(process.argv[2] || path.join(root, '..', '..', 'work'));
const takeShots = process.argv.includes('--screenshots');

async function browserBinary() {
  const candidates = [
    process.env.ECOWATCH_BROWSER,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/chromium', '/usr/bin/google-chrome'
  ];
  for (const file of candidates.filter(Boolean)) {
    try { await fs.access(file); return file; } catch {}
  }
  throw new Error('Set ECOWATCH_BROWSER to a Chromium executable.');
}

function protocol(child) {
  const requests = new Map(), events = [];
  let id = 0, pending = Buffer.alloc(0);
  const fail = error => {
    for (const job of requests.values()) { clearTimeout(job.timer); job.reject(error); }
    requests.clear();
  };
  child.on('error', fail);
  child.on('exit', code => fail(new Error('Browser exited with code ' + code)));
  child.stdio[4].on('data', chunk => {
    pending = Buffer.concat([pending, chunk]);
    let end;
    while ((end = pending.indexOf(0)) >= 0) {
      const message = JSON.parse(pending.subarray(0, end).toString());
      pending = pending.subarray(end + 1);
      if (!message.id) { events.push(message); continue; }
      const request = requests.get(message.id);
      if (!request) continue;
      requests.delete(message.id);
      clearTimeout(request.timer);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    }
  });
  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const next = ++id;
      const timer = setTimeout(() => {
        requests.delete(next);
        reject(new Error('Timed out waiting for ' + method));
      }, 12000);
      requests.set(next, { resolve, reject, timer });
      child.stdio[3].write(JSON.stringify({ id: next, method, params, sessionId }) + '\0');
    });
  }
  return { send, events };
}

async function check() {
  await fs.mkdir(work, { recursive: true });
  const profile = await fs.mkdtemp(path.join(work, 'ecowatch-browser-'));
  const downloads = path.join(profile, 'downloads');
  await fs.mkdir(downloads);
  const binary = await browserBinary();
  // Managed hosts may block Chromium's sandbox startup. Use this opt-in with the local test page only.
  const isolated = process.env.ECOWATCH_TEST_ISOLATED === '1'
    ? ['--no-sandbox', '--disable-crash-reporter', '--disable-breakpad'] : [];
  const child = spawn(binary, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', ...isolated, '--remote-debugging-pipe', '--user-data-dir=' + profile, 'about:blank'],
  { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const { send, events } = protocol(child);
  try {
    const version = await send('Browser.getVersion');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const page = (method, params) => send(method, params, sessionId);
    await page('Page.enable');
    await page('Runtime.enable');
    await page('Network.enable');
    await page('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, eventsEnabled: true });

    async function js(expression) {
      const { result, exceptionDetails } = await page('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    }
    const id = name => 'document.getElementById(' + JSON.stringify(name) + ')';
    const click = name => js(id(name) + '.click()');
    const read = name => js(id(name) + '.textContent');
    const select = (name, value, event = 'change') =>
      js(id(name) + '.value=' + JSON.stringify(value) + ';' + id(name) + '.dispatchEvent(new Event(' + JSON.stringify(event) + ',{bubbles:true}))');
    async function ready() {
      for (let i = 0; i < 160; i++) {
        if (await js('document.getElementById("workspace")?.getAttribute("aria-busy") === "false" && !document.getElementById("export-open").disabled')) return;
        await sleep(50);
      }
      throw new Error('Page did not complete an analysis.');
    }
    async function view(viewName) {
      await js('document.querySelector("[data-tab=' + viewName + ']").click();');
      for (let i = 0; i < 40; i++) {
        if (await js('!' + id('view-' + viewName) + '.hidden')) return;
        await sleep(25);
      }
      throw new Error('View did not activate: ' + viewName);
    }
    async function shot(name, viewport = null) {
      if (!takeShots) return;
      if (viewport) await page('Emulation.setDeviceMetricsOverride', viewport);
      await js('window.scrollTo(0,0);document.fonts.ready.then(()=>true)');
      await sleep(175);
      const { data } = await page('Page.captureScreenshot', { format: 'png', fromSurface: true });
      await fs.writeFile(path.join(root, 'screenshots', name + '.png'), Buffer.from(data, 'base64'));
      if (viewport) await page('Emulation.setDeviceMetricsOverride', desktop);
    }
    async function download(filename, button) {
      const file = path.join(downloads, filename);
      try { await fs.unlink(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      await click(button);
      for (let i = 0; i < 100; i++) {
        try { return await fs.readFile(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
        await sleep(60);
      }
      throw new Error('Missing download ' + filename + ': ' + await read('export-status'));
    }
    const canvasPNG = name => js(id(name) + '.toDataURL()');
    const noOverflow = () => js('document.documentElement.scrollWidth <= innerWidth + 1');
    const desktop = { width: 1440, height: 1120, deviceScaleFactor: 1.5, mobile: false };
    await page('Emulation.setDeviceMetricsOverride', desktop);
    await page('Page.navigate', { url: pathToFileURL(path.join(root, 'index.html')).href });
    await ready();
    assert.equal(await read('status'), 'Run complete · scores use synthetic test cells.');
    assert.match(await read('run-summary'), /84\.3%.*83\.7%.*1,440.*6,144/s);
    assert.equal(await noOverflow(), true);
    assert.equal(await js("document.querySelector('#main-map').getBoundingClientRect().width > 720"), true);
    await shot('01-natural-color');
    console.log('PASS file:// launch with emulated network offline, default metrics and desktop width');

    const rgb = await canvasPNG('main-map');
    await js('document.querySelector("[data-layer=false]").click()');
    assert.notEqual(await canvasPNG('main-map'), rgb);
    for (const key of ['ndvi', 'ndwi', 'ndbi', 'b0', 'b1', 'b2', 'b3', 'b4', 'reference']) {
      const previous = await canvasPNG('main-map');
      await select('layer', key);
      assert.notEqual(await canvasPNG('main-map'), previous, key);
    }
    await select('hist-index', 'NDBI');
    assert.match(await read('map-tag'), /NDBI/);
    await js('document.querySelector("[data-layer=class]").click()');
    const classified = await canvasPNG('main-map');
    await select('period', '1');
    assert.notEqual(await canvasPNG('main-map'), classified);
    await shot('02-land-cover');
    await shot('06-devpost-thumbnail', { ...desktop, width: 1680 });
    const bounds = await js('document.getElementById("main-map").getBoundingClientRect().toJSON()');
    const x = bounds.x + bounds.width * .72, y = bounds.y + bounds.height * .5;
    await page('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await page('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    const clicked = await read('inspect');
    assert.match(clicked, /Cell.*Model.*Vote.*NDVI/);
    await page('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight' });
    await page('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight' });
    assert.notEqual(await read('inspect'), clicked);
    console.log('PASS imagery composites, bands, indices, predicted and reference maps, statistics, pointer and keyboard inspection');

    await view('audit');
    assert.equal(await js('document.querySelectorAll("#confusion tbody td").length'), 36);
    assert.equal(await js('document.querySelectorAll("#class-metrics tbody tr").length'), 6);
    const split = await canvasPNG('audit-map');
    await select('diag', 'error');
    assert.notEqual(await canvasPNG('audit-map'), split);
    await shot('03-spatial-validation', { ...desktop, height: 1570 });
    await select('diag', 'confidence');
    assert.match(await read('diag-note'), /Fraction of trees/);
    await select('audit-period', '1');
    assert.match(await read('metrics'), /83\.7%/);
    console.log('PASS spatial split, test-only error map, vote confidence, matrices and T1/T2 scoring');

    await view('change');
    assert.match(await read('change-metrics'), /486\.4 ha/);
    const initialChange = await canvasPNG('map-b');
    await select('source', 'reference');
    assert.match(await read('change-metrics'), /172\.0 ha/);
    assert.notEqual(await canvasPNG('map-b'), initialChange);
    await shot('04-change-analysis', { ...desktop, height: 1360 });
    for (const layer of ['class', 'urban', 'water', 'delta', 'hot']) {
      const previous = await canvasPNG('map-b');
      await select('overlay', layer);
      assert.notEqual(await canvasPNG('map-b'), previous, layer);
    }
    assert.equal(await js('document.querySelectorAll("#transition tbody td").length'), 36);
    console.log('PASS aligned comparison, prediction/reference toggle and all change overlays');

    await click('export-open');
    assert.equal(await js(id('export-dialog') + '.open'), true);
    const csv = (await download('EcoWatch-AI-analysis.csv', 'csv')).toString('utf8');
    assert.match(csv, /Synthetic Remote Sensing Data/);
    assert.match(csv, /"validation","T2","held-out","oa","","","0\.8369140625"/);
    assert.match(csv, /"transitions","T1→T2","reference"/);
    const report = (await download('EcoWatch-AI-report.html', 'report')).toString();
    assert.match(report, /Synthetic Remote Sensing Data/);
    assert.match(report, /172\.0 ha/);
    assert.equal((report.match(/data:image\/png;base64,/g) || []).length, 2);
    const png = await download('EcoWatch-AI-map.png', 'png');
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(png.readUInt32BE(16), 2380);
    assert.equal(png.readUInt32BE(20), 970);
    await js(id('export-dialog') + '.close()');
    console.log('PASS download and parse CSV, standalone report with embedded maps, and dual-map PNG');

    const applied = await read('change-metrics');
    await select('setting-urban', '94', 'input');
    await select('setting-noise', '90', 'input');
    await select('setting-samples', '3600', 'input');
    await select('setting-trees', '55', 'input');
    await select('setting-depth', '16', 'input');
    await select('setting-mtry', '8', 'input');
    assert.match(await read('status'), /Settings changed/);
    assert.equal(await read('change-metrics'), applied);
    await click('run');
    assert.equal(await js(id('run') + '.disabled'), true);
    await ready();
    assert.match(await read('run-summary'), /3,600/);
    assert.match(await read('run-summary'), /Since the previous completed run/);
    assert.notEqual(await read('change-metrics'), applied);
    await click('reset');
    assert.equal(await js(id('setting-samples') + '.value'), '1440');
    assert.match(await read('status'), /Settings changed/);
    await click('run');
    await ready();
    assert.equal(await read('change-metrics'), applied);
    console.log('PASS staged parameter edits, genuine retraining and deterministic reset');

    await page('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
    await page('Emulation.setTouchEmulationEnabled', { enabled: true });
    await click('lang');
    assert.equal(await js('document.documentElement.lang'), 'zh-CN');
    await view('explore');
    await select('period', '0');
    await select('layer', 'ndvi');
    assert.equal(await noOverflow(), true);
    await shot('05-mobile-ndvi');
    await click('settings-jump');
    assert.equal(await js('document.activeElement.id'), 'setting-urban');
    assert.equal(await js('scrollY > 0'), true);
    await view('audit');
    assert.equal(await noOverflow(), true);
    await view('change');
    assert.equal(await noOverflow(), true);
    await click('lang');
    assert.equal(await js('document.documentElement.lang'), 'en');
    await view('explore');
    await select('layer', 'ndvi');
    assert.equal(await js(id('hist-index') + '.value'), 'NDVI');
    await click('export-open');
    const singlePNG = await download('EcoWatch-AI-map.png', 'png');
    assert.equal(singlePNG.readUInt32BE(16), 1208);
    assert.equal(singlePNG.readUInt32BE(20), 970);
    await js(id('export-dialog') + '.close()');
    await page('Page.navigate', { url: pathToFileURL(path.join(downloads, 'EcoWatch-AI-report.html')).href });
    let reportOpen = false;
    for (let i = 0; i < 70; i++) {
      reportOpen = await js('document.title.includes("EcoWatch AI") && document.images.length === 2 && [...document.images].every(image => image.complete && image.naturalWidth === 768) && document.body.textContent.includes("172.0 ha")');
      if (reportOpen) break;
      await sleep(35);
    }
    assert.equal(reportOpen, true);
    console.log('PASS single-map PNG with index legend and reopening the exported HTML, still offline');
    const exceptions = events.filter(e => e.method === 'Runtime.exceptionThrown');
    const errors = events.filter(e => e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error');
    const external = events.filter(e => e.method === 'Network.requestWillBeSent' && /^https?:/i.test(e.params.request.url));
    assert.deepEqual(exceptions, []);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('PASS Chinese/English, 390 px layouts, settings navigation, no runtime errors and no HTTP requests');
    console.log('Browser: ' + version.product + ' | ' + version.userAgent);
  } finally {
    await send('Browser.close').catch(() => child.kill());
  }
}

check().catch(error => { console.error(error); process.exitCode = 1; });
