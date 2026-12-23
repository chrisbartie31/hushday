const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), crypto = require('crypto');
const make = require('../scripts/serve-for-tests.js'), PW = 'example-pass-1', PW2 = 'example-pass-2', SECRET = 'a very private thought', DAY = 'day_2027-01-01';
const write = (d) => d.call('POST', '/api/data', { id: DAY, patch: { journal: SECRET } }), entry = async (d) => (await d.call('GET', '/api/data')).json()[DAY]?.journal;
let port = 21270 + process.pid % 500 * 8;
const using = (name, seed, run) => test(name, async () => { const d = make(port++); seed?.(d); await d.start(); try { await run(d); } finally { await d.end(); } });
const everything = (d) => fs.readdirSync(d.dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => fs.readFileSync(require('path').join(f.parentPath, f.name), 'utf8')).join('\n');

using('nothing readable reaches the disk, backups included', null, async (d) => {
  const { recovery } = (await d.enter('setup', { password: PW })).json();
  assert.match(recovery, /^([A-Z0-9]{4}-){7}[A-Z0-9]{4}$/);
  assert.equal((await write(d)).code, 200); await write(d);
  const all = everything(d);
  assert.equal(fs.readdirSync(d.file('backups')).length, 1);
  for (const s of [SECRET, DAY, PW, recovery, recovery.replaceAll('-', '')]) assert.ok(!all.includes(s));
  await d.stop(); await d.start(); assert.equal(await entry(d), SECRET); // the browser stays signed in
});
using('the recovery key sets a new password and keeps the entries', null, async (d) => {
  const { recovery } = (await d.enter('setup', { password: PW })).json(); await write(d); await d.enter('logout', {});
  assert.equal((await d.call('GET', '/api/data')).code, 401);
  assert.equal((await d.enter('recover', { recovery: 'AAAA-BBBB', next: PW2 })).code, 403);
  assert.equal((await d.enter('recover', { recovery: recovery.toLowerCase().replaceAll('-', ' '), next: PW2 })).code, 200);
  assert.equal(await entry(d), SECRET);
  assert.equal((await d.call('POST', '/api/login', { password: PW })).code, 403);
  await d.stop(); await d.start(); d.cookie = ''; await d.enter('login', { password: PW2 }); assert.equal(await entry(d), SECRET);
});
using('a new recovery key replaces the old one', null, async (d) => {
  const first = (await d.enter('setup', { password: PW })).json().recovery; await write(d);
  assert.equal((await d.call('POST', '/api/recovery', { password: 'wrong-pass' })).code, 403);
  const second = (await d.enter('recovery', { password: PW })).json().recovery; assert.notEqual(first, second);
  assert.equal(await entry(d), SECRET); // still signed in
  assert.equal((await d.call('POST', '/api/recovery', { password: PW }, { Cookie: '' })).code, 401);
  assert.equal((await d.enter('recover', { recovery: first, next: PW2 })).code, 403);
  assert.equal((await d.enter('recover', { recovery: second, next: PW2 })).code, 200);
});
const plain = JSON.stringify({ [DAY]: { journal: SECRET } }), seedPlain = (d) => { fs.mkdirSync(d.file('backups')); fs.writeFileSync(d.file('dashboard.json'), plain); fs.writeFileSync(d.file('backups', '2026-12-01.json'), plain); };
using('entries from before there was a password are kept and locked', seedPlain, async (d) => {
  await d.enter('setup', { password: PW }); assert.equal(await entry(d), SECRET); assert.ok(!everything(d).includes(SECRET));
});
using('entries from the older password version are kept and locked', (d) => {
  seedPlain(d); const salt = crypto.randomBytes(16).toString('hex'), hash = crypto.scryptSync(PW, Buffer.from(salt, 'hex'), 64, { N: 65536, r: 8, p: 1, maxmem: 2 ** 27 }).toString('hex');
  fs.writeFileSync(d.file('auth.json'), JSON.stringify({ salt, hash })); fs.writeFileSync(d.file('sessions.json'), JSON.stringify({ abc: Date.now() + 1e9 }));
}, async (d) => {
  assert.equal((await d.call('POST', '/api/setup', { password: PW2 })).code, 409);
  assert.equal((await d.enter('login', { password: 'wrong-pass' })).code, 403); assert.equal(d.read('dashboard.json'), plain);
  assert.ok((await d.enter('login', { password: PW })).json().recovery);
  assert.equal(await entry(d), SECRET); assert.ok(!everything(d).includes(SECRET)); assert.ok(!fs.existsSync(d.file('auth.json')));
  await d.stop(); fs.copyFileSync(d.file('backups', '2026-12-01.json'), d.file('dashboard.json')); await d.start(); // a backup opens on its own
  d.cookie = ''; assert.equal((await d.enter('login', { password: PW })).json().recovery, undefined); assert.equal(await entry(d), SECRET);
});
using('a damaged file is reported and never overwritten', null, async (d) => {
  await d.enter('setup', { password: PW }); await write(d); await d.stop();
  const v = JSON.parse(d.read('dashboard.json')), b = Buffer.from(v.data, 'base64'); b[20] ^= 1; const bad = JSON.stringify({ ...v, data: b.toString('base64') }); fs.writeFileSync(d.file('dashboard.json'), bad);
  await d.start(); assert.equal((await write(d)).code, 401);
  const r = await d.enter('login', { password: PW }); assert.equal(r.code, 500); assert.match(r.text, /damaged/); assert.equal(d.read('dashboard.json'), bad);
});
