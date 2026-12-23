const { test, before, after } = require('node:test'), assert = require('node:assert/strict');
const { spawn } = require('node:child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const PORT = 20270 + process.pid % 500, DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-test-')), PW = 'example-pass-1', PW2 = 'example-pass-2';
let server, cookie = '';
const start = () => new Promise((ok, no) => { server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DASHBOARD_DATA: DIR } }); server.stdout.once('data', ok); server.once('exit', () => no(new Error('server stopped'))); });
const stop = () => new Promise((ok) => { server.removeAllListeners('exit'); server.once('exit', ok); server.kill(); });
const call = (method, url, body, headers = {}) => new Promise((ok, no) => {
  const r = http.request({ port: PORT, host: '127.0.0.1', method, path: url, headers: { Host: `localhost:${PORT}`, 'Content-Type': 'application/json', Cookie: cookie, ...headers } }, (res) => { let t = ''; res.on('data', (c) => { t += c; }); res.on('end', () => ok({ code: res.statusCode, text: t, headers: res.headers, set: res.headers['set-cookie']?.[0] })); });
  r.on('error', no); r.end(body && JSON.stringify(body));
});
before(start); after(async () => { await stop(); fs.rmSync(DIR, { recursive: true, force: true }); });

test('everything is closed before a password is chosen', async () => {
  assert.equal((await call('GET', '/')).headers.location, '/login');
  assert.equal((await call('GET', '/api/data')).code, 401);
  assert.equal((await call('POST', '/api/data', { id: 'settings', patch: { a: 1 } })).code, 401);
  assert.match((await call('GET', '/login')).text, /data-first="yes"/);
});
test('the demo opens without a password and holds no real entries', async () => {
  assert.equal((await call('GET', '/demo')).code, 200);
  assert.match((await call('GET', '/demo.js')).text, /sampleData/);
  assert.equal((await call('GET', '/api/data')).code, 401);
});
test('setup needs a long enough password and works once', async () => {
  assert.equal((await call('POST', '/api/setup', { password: 'short' })).code, 400);
  const r = await call('POST', '/api/setup', { password: PW, keep: true });
  assert.equal(r.code, 200); assert.match(r.set, /HttpOnly; SameSite=Strict/); cookie = r.set.split(';')[0];
  assert.equal((await call('POST', '/api/setup', { password: PW2 })).code, 409);
  assert.ok(!fs.readFileSync(path.join(DIR, 'auth.json'), 'utf8').includes(PW));
  assert.ok(!fs.readFileSync(path.join(DIR, 'sessions.json'), 'utf8').includes(cookie.split('=')[1]));
});
test('entries merge and survive a restart, and so does the session', async () => {
  assert.equal((await call('GET', '/')).code, 200);
  await call('POST', '/api/data', { id: 'day_2027-01-01', patch: { done: { a: true } } });
  await call('POST', '/api/data', { id: 'day_2027-01-01', patch: { done: { b: true }, mood: 4 } });
  await stop(); await start();
  assert.deepEqual(JSON.parse((await call('GET', '/api/data')).text), { 'day_2027-01-01': { done: { a: true, b: true }, mood: 4 } });
});
test('other websites and bad ids are refused', async () => {
  assert.equal((await call('GET', '/api/data', null, { Host: 'evil.example' })).code, 403);
  assert.equal((await call('POST', '/api/login', { password: PW }, { Origin: 'https://evil.example' })).code, 403);
  assert.equal((await call('POST', '/api/data', { id: '../x', patch: {} })).code, 400);
  assert.equal((await call('GET', '/data/auth.json')).code, 404);
});
test('changing the password signs out old sessions', async () => {
  const old = cookie;
  assert.equal((await call('POST', '/api/password', { password: 'wrong-pass', next: PW2 })).code, 403);
  const r = await call('POST', '/api/password', { password: PW, next: PW2 }); assert.equal(r.code, 200);
  assert.equal((await call('GET', '/api/data')).code, 401);
  cookie = r.set.split(';')[0]; assert.notEqual(cookie, old); assert.equal((await call('GET', '/api/data')).code, 200);
});
test('signing out ends the session', async () => {
  await call('POST', '/api/logout', {});
  assert.equal((await call('GET', '/api/data')).code, 401);
  assert.equal((await call('POST', '/api/login', { password: PW })).code, 403);
  assert.equal((await call('POST', '/api/login', { password: PW2 })).code, 200);
});
test('repeated wrong passwords are locked out', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/login', { password: 'nope-nope' })).code, 403);
  assert.equal((await call('POST', '/api/login', { password: PW2 })).code, 429);
});
