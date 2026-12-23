const { test, before, after } = require('node:test'), assert = require('node:assert/strict');
const d = require('../scripts/serve-for-tests.js')(20270 + process.pid % 500), { call } = d, PW = 'example-pass-1', PW2 = 'example-pass-2';
before(d.start); after(d.end);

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
test('pages use nothing from the internet', async () => {
  for (const url of ['/login', '/demo', '/demo.js', '/fonts/figtree.css']) {
    const r = await call('GET', url); assert.equal(r.code, 200);
    assert.doesNotMatch(r.text.replaceAll('http://www.w3.org/2000/svg', ''), /https?:\/\//);
    assert.match(r.headers['content-security-policy'], /default-src 'none'.*connect-src 'self'/);
  }
  for (const f of ['latin', 'latin-ext']) assert.equal((await call('GET', `/fonts/figtree-${f}.woff2`)).headers['content-type'], 'font/woff2');
  assert.equal((await call('GET', '/fonts/../server.js')).code, 401);
});
test('setup needs a long enough password and works once', async () => {
  assert.equal((await call('POST', '/api/setup', { password: 'short' })).code, 400);
  const r = await call('POST', '/api/setup', { password: PW, keep: true });
  assert.equal(r.code, 200); assert.match(r.set, /HttpOnly; SameSite=Strict/); d.cookie = r.set.split(';')[0];
  assert.equal((await call('POST', '/api/setup', { password: PW2 })).code, 409);
  assert.ok(!d.read('dashboard.json').includes(PW));
  assert.ok(!d.read('sessions.json').includes(d.cookie.split('=')[1]));
});
test('entries merge and survive a restart, and so does the session', async () => {
  assert.equal((await call('GET', '/')).code, 200);
  await call('POST', '/api/data', { id: 'day_2027-01-01', patch: { done: { a: true } } });
  await call('POST', '/api/data', { id: 'day_2027-01-01', patch: { done: { b: true }, mood: 4 } });
  await d.stop(); await d.start();
  assert.deepEqual(JSON.parse((await call('GET', '/api/data')).text), { 'day_2027-01-01': { done: { a: true, b: true }, mood: 4 } });
});
test('other websites and bad ids are refused', async () => {
  assert.equal((await call('GET', '/api/data', null, { Host: 'evil.example' })).code, 403);
  assert.equal((await call('POST', '/api/login', { password: PW }, { Origin: 'https://evil.example' })).code, 403);
  assert.equal((await call('POST', '/api/data', { id: '../x', patch: {} })).code, 400);
  assert.equal((await call('GET', '/data/dashboard.json')).code, 404);
});
test('changing the password signs out old sessions', async () => {
  const old = d.cookie;
  assert.equal((await call('POST', '/api/password', { password: 'wrong-pass', next: PW2 })).code, 403);
  const r = await call('POST', '/api/password', { password: PW, next: PW2 }); assert.equal(r.code, 200);
  assert.equal((await call('GET', '/api/data')).code, 401);
  d.cookie = r.set.split(';')[0]; assert.notEqual(d.cookie, old); assert.equal((await call('GET', '/api/data')).code, 200);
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
