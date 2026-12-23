// Runs the dashboard on this computer only, behind a password, and saves everything encrypted to data/dashboard.json.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFile } = require('child_process');
const PORT = +process.env.PORT || 2027, DIR = process.env.DASHBOARD_DATA || path.join(__dirname, 'data'), FILE = path.join(DIR, 'dashboard.json');
const HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
// The browser itself refuses anything the pages might try to load from, or send to, another address.
const POLICY = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const merge = (a, b) => { const o = { ...a }; for (const k of Object.keys(b)) if (k !== '__proto__') o[k] = isObj(b[k]) ? merge(isObj(o[k]) ? o[k] : {}, b[k]) : b[k]; return o; };

const readJson = (f, or) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return or; throw e; } };
const replace = (f, text) => { fs.writeFileSync(f + '.tmp', text, { mode: 0o600 }); fs.renameSync(f + '.tmp', f); }; // write aside, then swap, so a crash cannot leave half a file

/* ---------- encryption ----------
   A random key locks the entries (AES-256-GCM). That key is stored twice, locked once by the password and once by the
   recovery key. All of it sits in dashboard.json, so each backup can be opened on its own. */
const box = (key, buf) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); return Buffer.concat([iv, c.update(buf), c.final(), c.getAuthTag()]).toString('base64'); };
const unbox = (key, text) => { const b = Buffer.from(text, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12), { authTagLength: 16 }); d.setAuthTag(b.subarray(-16)); return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]); }; // throws on a wrong key or a changed file
const scrypt = (pw, salt, size = 32) => new Promise((ok, no) => crypto.scrypt(pw.normalize('NFKC'), Buffer.from(salt, 'hex'), size, { N: 65536, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (e, k) => e ? no(e) : ok(k)));
const derive = (secret, use) => Buffer.from(crypto.hkdfSync('sha256', secret, '', 'dashboard ' + use, 32)); // for secrets that are already random
const LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ0123456789'; // no I, L, O or U
const newRecovery = () => [...crypto.randomBytes(32)].map((n) => LETTERS[n % 32]).join('').match(/.{4}/g).join('-');
const cleanRecovery = (t) => t.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
const byRecovery = (t) => derive(cleanRecovery(t), 'recovery');
const byPassword = async (key, pw) => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, password: box(await scrypt(pw, salt), key) }; };
const isVault = (v) => v?.encrypted === 1;

const BACKUPS = path.join(DIR, 'backups'), AUTH = path.join(DIR, 'auth.json'), SESSIONS = path.join(DIR, 'sessions.json'), COOKIE = 'dashboard_session', DAY = 864e5;
const backups = () => fs.readdirSync(BACKUPS).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort().map((f) => path.join(BACKUPS, f));
fs.mkdirSync(BACKUPS, { recursive: true });
let stored, old, sessions; // old: the password file from before encryption, removed once the entries are locked
try { stored = readJson(FILE, null); } catch (e) { console.error(`Could not read ${FILE}. It was left untouched. Restore a copy from data/backups, then start again.`); process.exit(1); }
try { old = isVault(stored) ? null : readJson(AUTH, null); } catch (e) { console.error(`Could not read ${AUTH}. Delete it to choose a new password.`); process.exit(1); }
try { sessions = readJson(SESSIONS, {}); } catch (e) { sessions = {}; } // worst case, everyone signs in again
let vault = isVault(stored) ? stored : null, key = null, data = null, fails = 0, lockedUntil = 0, busy = false; // key and data are set only while someone is signed in
const lock = () => { key = data = null; };
function unlock(k) {
  if (key) return;
  try { data = JSON.parse(unbox(k, vault.data)); key = k; } catch (e) { lock(); throw Object.assign(new Error('The entries could not be unlocked.'), { damaged: true }); }
  tidy();
}
function tidy() { // lock anything still readable from before encryption
  for (const f of backups()) { let v; try { v = readJson(f); } catch (e) { console.error(`${f} is damaged and was left as it is. It may be readable without a password.`); continue; } if (!isVault(v)) replace(f, JSON.stringify({ ...vault, data: box(key, Buffer.from(JSON.stringify(v))) })); }
  fs.rmSync(AUTH, { force: true }); old = null;
}
const p2 = (n) => String(n).padStart(2, '0'), today = (d = new Date()) => [d.getFullYear(), p2(d.getMonth() + 1), p2(d.getDate())].join('-');
function save(next, keys = {}) {
  const bak = path.join(BACKUPS, today() + '.json');
  if (fs.existsSync(FILE) && !fs.existsSync(bak)) { // first save of the day keeps yesterday's state
    fs.copyFileSync(FILE, bak); backups().slice(0, -30).forEach((f) => fs.unlinkSync(f));
  }
  const v = { ...vault, ...keys, data: box(key, Buffer.from(JSON.stringify(next))) };
  replace(FILE, JSON.stringify(v)); vault = v; data = next;
}
async function encrypt(pw) { // first password, or first sign-in after an older version
  const k = crypto.randomBytes(32), recovery = newRecovery(), text = JSON.stringify(stored || {});
  const v = { encrypted: 1, ...await byPassword(k, pw), recovery: box(byRecovery(recovery), k), data: box(k, Buffer.from(text)) };
  if (!unbox(unbox(await scrypt(pw, v.salt), v.password), v.data).equals(Buffer.from(text))) throw new Error('The locked copy did not match.'); // prove it opens before replacing anything
  replace(FILE, JSON.stringify(v)); vault = v; stored = null; sessions = {}; unlock(k);
  return recovery;
}

/* ---------- restoring a backup ---------- */
const BEFORE = path.join(BACKUPS, 'before-restore.json'); // how things were before the last restore, so it can be undone
const backupFile = (id) => id === 'undo' ? BEFORE : /^\d{4}-\d\d-\d\d$/.test(id) ? path.join(BACKUPS, id + '.json') : null;
const openBackup = (f) => JSON.parse(unbox(key, readJson(f).data));
function listBackups() {
  const row = (id) => { try { const days = Object.keys(openBackup(backupFile(id))).filter((k) => k.startsWith('day_')); return { id, days: days.length }; } catch (e) { return { id, days: null }; } };
  return [...(fs.existsSync(BEFORE) ? ['undo'] : []), ...backups().reverse().map((f) => path.basename(f, '.json'))].map(row);
}
function restore(id) {
  const f = typeof id === 'string' && backupFile(id); if (!f || !fs.existsSync(f)) return [404, { error: 'That backup is not there any more.' }];
  let next; try { next = openBackup(f); } catch (e) { return [409, { error: 'That backup is damaged or was locked with a different key. Nothing was changed.' }]; }
  const current = fs.readFileSync(FILE, 'utf8'); replace(BEFORE, current); save(next); return [200, {}];
}

/* ---------- evening reminder ----------
   Kept outside the encrypted file, because it has to work while the entries are locked. */
const REMINDER = path.join(DIR, 'reminder.json'), QUIET = 3 * 36e5, okTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
let reminder = { on: false, time: '20:30', last: '' };
try { const r = readJson(REMINDER, {}); reminder = { on: r.on === true, time: okTime(r.time) ? r.time : '20:30', last: String(r.last || '') }; } catch (e) { console.error('The reminder settings could not be read, so the reminder is off.'); }
const clock = () => { const d = new Date(); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
function setReminder(b) {
  if (typeof b.on !== 'boolean' || !okTime(b.time)) return false;
  const r = { on: b.on, time: b.time, last: clock() >= b.time ? today() : '' }; // a time that has already passed starts tomorrow
  replace(REMINDER, JSON.stringify(r)); reminder = r; return true;
}
const TITLE = 'How was today?', TEXT = 'Take a minute to fill in your dashboard.'; // nothing private: it can show on a locked screen
const notify = () => new Promise((ok, no) => {
  if (process.env.DASHBOARD_NOTIFY_FILE) return fs.appendFile(process.env.DASHBOARD_NOTIFY_FILE, TITLE + '\n', (e) => e ? no(e) : ok()); // for the tests
  const toast = `$ErrorActionPreference='Stop'; [void][Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]; [void][Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom,ContentType=WindowsRuntime]; $x=New-Object Windows.Data.Xml.Dom.XmlDocument; $x.LoadXml('<toast activationType="protocol" launch="http://localhost:${PORT}"><visual><binding template="ToastGeneric"><text>${TITLE}</text><text>${TEXT}</text></binding></visual></toast>'); [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show((New-Object Windows.UI.Notifications.ToastNotification $x))`;
  const [cmd, args] = process.platform === 'win32' ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', toast]] : process.platform === 'darwin' ? ['osascript', ['-e', `display notification "${TEXT}" with title "${TITLE}"`]] : ['notify-send', [TITLE, TEXT]];
  execFile(cmd, args, { windowsHide: true, timeout: 20000 }, (e, out, err) => e ? no(new Error(err || e.message)) : ok());
});
function remind() {
  if (!reminder.on || reminder.last === today() || clock() < reminder.time) return;
  try {
    reminder.last = today(); replace(REMINDER, JSON.stringify(reminder)); // decided once an evening
    if (fs.existsSync(FILE) && Date.now() - fs.statSync(FILE).mtimeMs < QUIET) return; // already filled something in
    notify().catch((e) => console.error('The reminder could not be shown:', e.message));
  } catch (e) { console.error('Reminder problem:', e.message); }
}
setTimeout(remind, 1000); setInterval(remind, 30000);

/* ---------- password and sessions ---------- */
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const token = (req) => (req.headers.cookie || '').split(/; */).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
function signedIn(req) { // the cookie also unlocks the entries after a restart; the file holds only its hash and a locked key
  const t = token(req), s = t && vault && sessions[sha(t)];
  if (!s || !(s.until > Date.now())) return false;
  if (!key) try { unlock(unbox(derive(t, 'session'), s.key)); } catch (e) { return false; }
  return true;
}
function startSession(keep) {
  const t = crypto.randomBytes(32).toString('hex'), now = Date.now();
  sessions = Object.fromEntries(Object.entries(sessions).filter(([, s]) => s.until > now)); sessions[sha(t)] = { until: now + (keep ? 30 : 1) * DAY, key: box(derive(t, 'session'), key) }; replace(SESSIONS, JSON.stringify(sessions));
  return `${COOKIE}=${t}; HttpOnly; SameSite=Strict; Path=/${keep ? '; Max-Age=2592000' : ''}`;
}
const LONG = 'Use at least 8 characters.', okPw = (p) => typeof p === 'string' && p.length >= 8 && p.length <= 200, okText = (p) => typeof p === 'string' && p.length <= 200;
async function account(action, b, req) { // returns [status, body, cookie]
  if (action === 'logout') { delete sessions[sha(token(req))]; replace(SESSIONS, JSON.stringify(sessions)); lock(); return [200, {}, `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`]; }
  if (action === 'setup') {
    if (vault || old) return [409, { error: 'A password is already set. Reload the page to sign in.' }];
    if (!okPw(b.password)) return [400, { error: LONG }];
    const recovery = await encrypt(b.password); return [200, { recovery }, startSession(b.keep)];
  }
  if ((action === 'password' || action === 'recovery') && !signedIn(req)) return [401, { error: 'Sign in again first.' }];
  if (!vault && !(old && action === 'login')) return [409, { error: old ? 'Sign in with your password once first.' : 'Choose a password first. Reload the page.' }];
  const wait = Math.ceil((lockedUntil - Date.now()) / 1000);
  if (wait > 0) return [429, { error: `Too many tries. Wait ${wait} seconds.` }];
  if ((action === 'password' || action === 'recover') && !okPw(b.next)) return [400, { error: LONG }];
  let k = null; const given = action === 'recover' ? b.recovery : b.password;
  if (okText(given)) {
    if (!vault) { if (crypto.timingSafeEqual(await scrypt(given, old.salt, 64), Buffer.from(old.hash, 'hex'))) { const recovery = await encrypt(given); fails = 0; return [200, { recovery }, startSession(b.keep)]; } }
    else { const by = action === 'recover' ? byRecovery(given) : await scrypt(given, vault.salt); try { k = unbox(by, action === 'recover' ? vault.recovery : vault.password); } catch (e) { /* wrong */ } }
  }
  if (!k) {
    if (++fails >= 5) lockedUntil = Date.now() + Math.min(30 * 2 ** (fails - 5), 900) * 1000;
    return [403, { error: action === 'recover' ? 'That recovery key is not right.' : 'That password is not right.' }];
  }
  fails = 0; lockedUntil = 0;
  if (action === 'recovery') { const recovery = newRecovery(); unlock(k); save(data, { recovery: box(byRecovery(recovery), k) }); return [200, { recovery }]; }
  const keys = action === 'login' ? null : await byPassword(k, b.next);
  unlock(k);
  if (keys) { save(data, keys); sessions = {}; } // a new password signs out every other browser
  return [200, {}, startSession(b.keep)];
}

http.createServer((req, res) => {
  const send = (code, body, type = 'application/json', more = {}) => { res.writeHead(code, { ...more, 'Content-Security-Policy': POLICY, 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Content-Type': type.startsWith('font/') ? type : type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(body); };
  const from = req.headers.origin; // other websites open in the browser must not reach this data
  if (!HOSTS.includes(req.headers.host) || (from && !HOSTS.includes(from.replace('http://', '')))) return send(403, '{}');
  const url = req.url.split('?')[0];
  if (req.method === 'GET' && url === '/api/alive') return send(200, JSON.stringify({ app: 'personal-dashboard', pid: process.pid })); // lets background.js find it
  const inside = signedIn(req), go = (to) => send(302, '', 'text/plain', { Location: to });
  if (req.method === 'GET' && url === '/login') return inside ? go('/') : send(200, fs.readFileSync(path.join(__dirname, 'login.html'), 'utf8').replace('data-first="no"', `data-first="${vault || old ? 'no' : 'yes'}"`), 'text/html');
  // The demo page carries only made-up entries, so it needs no password. The real ones stay behind /api/data.
  if (req.method === 'GET' && url === '/demo') return send(200, fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html');
  if (req.method === 'GET' && url === '/demo.js') return send(200, fs.readFileSync(path.join(__dirname, 'demo.js')), 'text/javascript');
  const font = /^\/fonts\/(figtree(?:-latin|-latin-ext)?\.(css|woff2))$/.exec(url);
  if (req.method === 'GET' && font && fs.existsSync(path.join(__dirname, 'fonts', font[1]))) return send(200, fs.readFileSync(path.join(__dirname, 'fonts', font[1])), font[2] === 'css' ? 'text/css' : 'font/woff2');
  if (req.method === 'GET' && (url === '/' || url === '/index.html')) return !inside ? go('/login') : send(200, fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html');
  const action = /^\/api\/(setup|login|logout|password|recover|recovery)$/.exec(url)?.[1];
  if (!inside && !action) return send(401, '{}');
  if (req.method === 'GET' && url === '/api/data') return send(200, JSON.stringify(data));
  if (req.method === 'GET' && url === '/api/backups') return send(200, JSON.stringify(listBackups()));
  if (req.method === 'GET' && url === '/api/reminder') return send(200, JSON.stringify({ on: reminder.on, time: reminder.time }));
  const job = /^\/api\/(restore|reminder|reminder-test)$/.exec(url)?.[1];
  if (req.method === 'POST' && (action || job || url === '/api/data') && /^application\/json/.test(req.headers['content-type'] || '')) {
    const parts = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > 1e6) req.destroy(); else parts.push(c); });
    req.on('end', async () => {
      let b; try { b = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch (e) { return send(400, '{}'); }
      if (action) {
        if (busy) return send(429, JSON.stringify({ error: 'One moment, then try again.' })); // one guess at a time
        busy = true;
        try { const [code, body, cookie] = await account(action, isObj(b) ? b : {}, req); send(code, JSON.stringify(body), undefined, cookie ? { 'Set-Cookie': cookie } : {}); } catch (e) { console.error('Sign-in problem:', e.message); send(500, JSON.stringify({ error: e.damaged ? 'That is right, but the entries file is damaged. Restore a copy from data/backups.' : 'Something went wrong. Restart the dashboard and try again.' })); } finally { busy = false; }
        return;
      }
      if (!signedIn(req)) return send(401, '{}'); // signed out while this was arriving
      if (job) {
        try {
          if (job === 'reminder') return send(setReminder(isObj(b) ? b : {}) ? 200 : 400, '{}');
          if (job === 'reminder-test') { await notify(); return send(200, '{}'); }
          const [code, body] = restore(b?.id); return send(code, JSON.stringify(body));
        } catch (e) { console.error('Problem:', e.message); return send(500, JSON.stringify({ error: job === 'reminder-test' ? 'Your computer did not show the notification.' : 'That did not work. Restart the dashboard and try again.' })); }
      }
      if (!/^[a-z]+(_[\w-]+)?$/i.test(b?.id || '') || !isObj(b.patch)) return send(400, '{}');
      const next = { ...data, [b.id]: merge(data[b.id] || {}, b.patch) };
      try { save(next); send(200, '{}'); } catch (e) { console.error('Save failed:', e.message); send(500, '{}'); }
    });
    return;
  }
  send(404, '{}');
}).on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `The dashboard is already running: http://localhost:${PORT}` : e.message); process.exit(1); })
  .listen(PORT, '127.0.0.1', () => console.log(`Dashboard running: http://localhost:${PORT}\nSaving to ${FILE}\nTo stop it, press Ctrl+C or run: node background.js stop`));
