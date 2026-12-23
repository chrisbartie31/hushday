const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs');
const make = require('../scripts/serve-for-tests.js'), PW = 'example-pass-1', DAY = 'day_2027-01-01', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let port = 27270 + process.pid % 500 * 8;
const using = (name, seed, run) => test(name, async () => { const d = make(port++); d.env.DASHBOARD_NOTIFY_FILE = d.file('shown.txt'); seed?.(d); await d.start(); try { await run(d); } finally { await d.end(); } });
const write = async (d, mood) => assert.equal((await d.call('POST', '/api/data', { id: DAY, patch: { mood } })).code, 200), mood = async (d) => (await d.call('GET', '/api/data')).json()[DAY]?.mood;
const shown = (d) => fs.existsSync(d.file('shown.txt')) ? d.read('shown.txt').trim().split('\n').length : 0;
const today = () => { const t = new Date(); return [t.getFullYear(), t.getMonth() + 1, t.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); };

using('a backup can be restored and the restore undone', null, async (d) => {
  await d.enter('setup', { password: PW }); await write(d, 2);
  fs.copyFileSync(d.file('dashboard.json'), d.file('backups', '2026-12-30.json')); await write(d, 5);
  assert.ok((await d.call('GET', '/api/backups')).json().some((b) => b.id === '2026-12-30' && b.days === 1));
  assert.equal((await d.call('POST', '/api/restore', { id: '2026-12-30' })).code, 200); assert.equal(await mood(d), 2);
  assert.equal((await d.call('GET', '/api/backups')).json()[0].id, 'undo');
  assert.equal((await d.call('POST', '/api/restore', { id: 'undo' })).code, 200); assert.equal(await mood(d), 5);
  await d.stop(); await d.start(); assert.equal(await mood(d), 5);
});
using('a bad backup changes nothing, and signed-out callers get nothing', null, async (d) => {
  await d.enter('setup', { password: PW }); await write(d, 4);
  fs.writeFileSync(d.file('backups', '2026-12-29.json'), '{broken'); const before = d.read('dashboard.json');
  assert.equal((await d.call('POST', '/api/restore', { id: '2026-12-29' })).code, 409);
  for (const id of ['../dashboard', '2020-01-01', null, 7]) assert.equal((await d.call('POST', '/api/restore', { id })).code, 404);
  assert.equal(d.read('dashboard.json'), before);
  for (const [m, u] of [['GET', 'backups'], ['GET', 'reminder'], ['POST', 'restore'], ['POST', 'reminder'], ['POST', 'reminder-test']]) assert.equal((await d.call(m, '/api/' + u, m === 'POST' ? {} : null, { Cookie: '' })).code, 401);
});
using('the reminder shows once an evening, also while locked', (d) => fs.writeFileSync(d.file('reminder.json'), '{"on":true,"time":"00:00"}'), async (d) => {
  await sleep(1500); assert.equal(shown(d), 1);
  await d.stop(); await d.start(); await sleep(1500); assert.equal(shown(d), 1); assert.equal(JSON.parse(d.read('reminder.json')).last, today());
});
using('the reminder stays quiet after a recent save, or when off', (d) => { fs.writeFileSync(d.file('reminder.json'), '{"on":true,"time":"00:00"}'); fs.writeFileSync(d.file('dashboard.json'), '{}'); }, async (d) => {
  await sleep(1500); assert.equal(shown(d), 0);
  await d.enter('setup', { password: PW });
  assert.equal((await d.call('POST', '/api/reminder', { on: true, time: '25:00' })).code, 400);
  assert.equal((await d.call('POST', '/api/reminder', { on: true, time: '00:00' })).code, 200); assert.equal(JSON.parse(d.read('reminder.json')).last, today()); // already past, so tomorrow
  assert.equal((await d.call('POST', '/api/reminder-test', {})).code, 200); assert.equal(shown(d), 1);
  assert.equal((await d.call('POST', '/api/reminder', { on: false, time: '21:15' })).code, 200); assert.deepEqual((await d.call('GET', '/api/reminder')).json(), { on: false, time: '21:15' });
});
