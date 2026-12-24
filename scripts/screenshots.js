// Retakes the README pictures from demo mode: node scripts/screenshots.js
// Uses an installed Chrome or Edge. Set BROWSER to its path if it is not found.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'docs'), PORT = 20990, DEBUG = 20991, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-shots-'));
const found = [process.env.BROWSER, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && fs.existsSync(p));
if (!found) { console.error('No Chrome or Edge found. Set BROWSER to its path.'); process.exit(1); }
const SHOTS = [['today', '/demo', 1440, 1000], ['trends', '/demo#trends', 1440, 1000], ['budget', '/demo#budget', 1440, 1000], ['login', '/login', 1440, 1000], ['phone-today', '/demo', 390, 844], ['phone-goals', '/demo#goals', 390, 844], ['phone-budget', '/demo#budget', 390, 844]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const server = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: { ...process.env, PORT, DASHBOARD_DATA: path.join(tmp, 'data') } });
  const browser = spawn(found, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${path.join(tmp, 'profile')}`, 'about:blank']);
  try {
    let tab; for (let i = 0; i < 60 && !tab; i++) { await sleep(250); try { tab = (await (await fetch(`http://127.0.0.1:${DEBUG}/json`)).json()).find((t) => t.type === 'page'); } catch (e) { /* still starting */ } }
    if (!tab) throw new Error('The browser did not start.');
    const ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = {}; let id = 0;
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (waiting[d.id]) { waiting[d.id](d); delete waiting[d.id]; } };
    const send = (method, params = {}) => new Promise((ok, no) => { waiting[++id] = (d) => d.error ? no(new Error(d.error.message)) : ok(d.result); ws.send(JSON.stringify({ id, method, params })); });
    fs.mkdirSync(OUT, { recursive: true });
    for (const [name, url, width, height] of SHOTS) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: width < 500 ? 2 : 1, mobile: width < 500 });
      await send('Page.navigate', { url: 'about:blank' }); await send('Page.navigate', { url: `http://localhost:${PORT}${url}` });
      await sleep(900); await send('Runtime.evaluate', { expression: 'document.fonts.ready.then(()=>1)', awaitPromise: true });
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data, 'base64')); console.log('docs/' + name + '.png');
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: 'about:blank' }); await send('Page.navigate', { url: `http://localhost:${PORT}/demo#trends` }); await sleep(900);
    const pic = await send('Runtime.evaluate', { expression: "document.querySelector('#yr').click(); new Promise((r) => setTimeout(() => r(document.querySelector('#ycv').toDataURL('image/png')), 600))", awaitPromise: true });
    fs.writeFileSync(path.join(OUT, 'year.png'), Buffer.from(pic.result.value.split(',')[1], 'base64')); console.log('docs/year.png');
    ws.close();
  } finally { browser.kill(); server.kill(); await sleep(800); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { console.warn('Temporary files left in ' + tmp); } }
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
