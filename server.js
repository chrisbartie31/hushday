// Runs the dashboard on this computer only and saves everything to data/dashboard.json.
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = +process.env.PORT || 2027, DIR = process.env.DASHBOARD_DATA || path.join(__dirname, 'data'), FILE = path.join(DIR, 'dashboard.json');
const HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const merge = (a, b) => { const o = { ...a }; for (const k of Object.keys(b)) if (k !== '__proto__') o[k] = isObj(b[k]) ? merge(isObj(o[k]) ? o[k] : {}, b[k]) : b[k]; return o; };

fs.mkdirSync(path.join(DIR, 'backups'), { recursive: true });
let data = {};
if (fs.existsSync(FILE)) {
  try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) {
    console.error(`Could not read ${FILE}. It was left untouched. Restore a copy from data/backups, then start again.`); process.exit(1);
  }
}
function save(next) {
  const d = new Date(), stamp = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'), bak = path.join(DIR, 'backups', stamp + '.json');
  if (fs.existsSync(FILE) && !fs.existsSync(bak)) { // first save of the day keeps yesterday's state
    fs.copyFileSync(FILE, bak);
    fs.readdirSync(path.dirname(bak)).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort().slice(0, -30).forEach((f) => fs.unlinkSync(path.join(path.dirname(bak), f)));
  }
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(next, null, 1)); // write aside, then swap, so a crash cannot leave half a file
  fs.renameSync(FILE + '.tmp', FILE);
}
http.createServer((req, res) => {
  const send = (code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(body); };
  const from = req.headers.origin; // other websites open in the browser must not reach this data
  if (!HOSTS.includes(req.headers.host) || (from && !HOSTS.includes(from.replace('http://', '')))) return send(403, '{}');
  const url = req.url.split('?')[0];
  if (req.method === 'GET' && (url === '/' || url === '/index.html')) return send(200, fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html');
  if (req.method === 'GET' && url === '/api/data') return send(200, JSON.stringify(data));
  if (req.method === 'POST' && url === '/api/data' && /^application\/json/.test(req.headers['content-type'] || '')) {
    const parts = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > 1e6) req.destroy(); else parts.push(c); });
    req.on('end', () => {
      let b; try { b = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch (e) { return send(400, '{}'); }
      if (!/^[a-z]+(_[\w-]+)?$/i.test(b?.id || '') || !isObj(b.patch)) return send(400, '{}');
      const next = { ...data, [b.id]: merge(data[b.id] || {}, b.patch) };
      try { save(next); data = next; send(200, '{}'); } catch (e) { console.error('Save failed:', e.message); send(500, '{}'); }
    });
    return;
  }
  send(404, '{}');
}).on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `The dashboard is already running: http://localhost:${PORT}` : e.message); process.exit(1); })
  .listen(PORT, '127.0.0.1', () => console.log(`Dashboard running: http://localhost:${PORT}\nSaving to ${FILE}\nClose this window to stop it.`));
