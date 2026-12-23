// Runs the dashboard on this computer only, behind a password, and saves everything to data/dashboard.json.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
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

/* ---------- password and sessions ---------- */
const AUTH = path.join(DIR, 'auth.json'), SESSIONS = path.join(DIR, 'sessions.json'), COOKIE = 'dashboard_session', DAY = 864e5;
const load = (f, or) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return or; console.error(`Could not read ${f}. See "Forgot your password" in the README.`); process.exit(1); } };
const store = (f, v) => { fs.writeFileSync(f + '.tmp', JSON.stringify(v), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); };
let auth = load(AUTH, null), sessions = load(SESSIONS, {}), fails = 0, lockedUntil = 0, busy = false;
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const scrypt = (pw, salt) => new Promise((ok, no) => crypto.scrypt(pw.normalize('NFKC'), Buffer.from(salt, 'hex'), 64, { N: 65536, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (e, k) => e ? no(e) : ok(k)));
async function setPassword(pw) { const salt = crypto.randomBytes(16).toString('hex'), hash = (await scrypt(pw, salt)).toString('hex'); store(AUTH, { salt, hash }); auth = { salt, hash }; }
const matches = async (pw) => crypto.timingSafeEqual(await scrypt(pw, auth.salt), Buffer.from(auth.hash, 'hex'));
const token = (req) => (req.headers.cookie || '').split(/; */).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
const signedIn = (req) => { const t = token(req); return !!t && sessions[sha(t)] > Date.now(); }; // only hashes are stored, so the file cannot be used to sign in
function startSession(keep) {
  const t = crypto.randomBytes(32).toString('hex'), now = Date.now();
  sessions = Object.fromEntries(Object.entries(sessions).filter(([, until]) => until > now)); sessions[sha(t)] = now + (keep ? 30 : 1) * DAY; store(SESSIONS, sessions);
  return `${COOKIE}=${t}; HttpOnly; SameSite=Strict; Path=/${keep ? '; Max-Age=2592000' : ''}`;
}
const LONG = 'Use at least 8 characters.', okPw = (p) => typeof p === 'string' && p.length >= 8 && p.length <= 200;
async function account(action, b, req) { // returns [status, body, cookie]
  if (action === 'logout') { delete sessions[sha(token(req))]; store(SESSIONS, sessions); return [200, {}, `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`]; }
  if (action === 'setup') {
    if (auth) return [409, { error: 'A password is already set. Reload the page to sign in.' }];
    if (!okPw(b.password)) return [400, { error: LONG }];
    await setPassword(b.password); return [200, {}, startSession(b.keep)];
  }
  if (action === 'password' && !signedIn(req)) return [401, { error: 'Sign in again first.' }];
  if (!auth) return [409, { error: 'Choose a password first. Reload the page.' }];
  const wait = Math.ceil((lockedUntil - Date.now()) / 1000);
  if (wait > 0) return [429, { error: `Too many tries. Wait ${wait} seconds.` }];
  if (action === 'password' && !okPw(b.next)) return [400, { error: LONG }];
  if (typeof b.password !== 'string' || b.password.length > 200 || !await matches(b.password)) {
    if (++fails >= 5) lockedUntil = Date.now() + Math.min(30 * 2 ** (fails - 5), 900) * 1000;
    return [403, { error: 'That password is not right.' }];
  }
  fails = 0; lockedUntil = 0;
  if (action === 'password') { await setPassword(b.next); sessions = {}; } // signs out every other browser
  return [200, {}, startSession(b.keep)];
}

http.createServer((req, res) => {
  const send = (code, body, type = 'application/json', more = {}) => { res.writeHead(code, { ...more, 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(body); };
  const from = req.headers.origin; // other websites open in the browser must not reach this data
  if (!HOSTS.includes(req.headers.host) || (from && !HOSTS.includes(from.replace('http://', '')))) return send(403, '{}');
  const url = req.url.split('?')[0];
  const inside = signedIn(req), go = (to) => send(302, '', 'text/plain', { Location: to });
  if (req.method === 'GET' && url === '/login') return inside ? go('/') : send(200, fs.readFileSync(path.join(__dirname, 'login.html'), 'utf8').replace('data-first="no"', `data-first="${auth ? 'no' : 'yes'}"`), 'text/html');
  // The demo page carries only made-up entries, so it needs no password. The real ones stay behind /api/data.
  if (req.method === 'GET' && url === '/demo') return send(200, fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html');
  if (req.method === 'GET' && url === '/demo.js') return send(200, fs.readFileSync(path.join(__dirname, 'demo.js')), 'text/javascript');
  if (req.method === 'GET' && (url === '/' || url === '/index.html')) return !inside ? go('/login') : send(200, fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html');
  const action = /^\/api\/(setup|login|logout|password)$/.exec(url)?.[1];
  if (!inside && !action) return send(401, '{}');
  if (req.method === 'GET' && url === '/api/data') return send(200, JSON.stringify(data));
  if (req.method === 'POST' && (action || url === '/api/data') && /^application\/json/.test(req.headers['content-type'] || '')) {
    const parts = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > 1e6) req.destroy(); else parts.push(c); });
    req.on('end', async () => {
      let b; try { b = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch (e) { return send(400, '{}'); }
      if (action) {
        if (busy) return send(429, JSON.stringify({ error: 'One moment, then try again.' })); // one guess at a time
        busy = true;
        try { const [code, body, cookie] = await account(action, isObj(b) ? b : {}, req); send(code, JSON.stringify(body), undefined, cookie ? { 'Set-Cookie': cookie } : {}); } catch (e) { console.error('Sign-in problem:', e.message); send(500, JSON.stringify({ error: 'Something went wrong. Check the dashboard window.' })); } finally { busy = false; }
        return;
      }
      if (!/^[a-z]+(_[\w-]+)?$/i.test(b?.id || '') || !isObj(b.patch)) return send(400, '{}');
      const next = { ...data, [b.id]: merge(data[b.id] || {}, b.patch) };
      try { save(next); data = next; send(200, '{}'); } catch (e) { console.error('Save failed:', e.message); send(500, '{}'); }
    });
    return;
  }
  send(404, '{}');
}).on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `The dashboard is already running: http://localhost:${PORT}` : e.message); process.exit(1); })
  .listen(PORT, '127.0.0.1', () => console.log(`Dashboard running: http://localhost:${PORT}\nSaving to ${FILE}\nClose this window to stop it.`));
