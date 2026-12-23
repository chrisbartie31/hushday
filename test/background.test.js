const { test } = require('node:test'), assert = require('node:assert/strict'), { execFile } = require('node:child_process'), fs = require('fs'), os = require('os'), path = require('path');
const PORT = 26270 + process.pid % 500;
test('the background server starts once, answers and stops', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-test-'));
  const run = (what) => new Promise((ok) => execFile(process.execPath, [path.join(__dirname, '..', 'background.js'), what], { env: { ...process.env, PORT, DASHBOARD_DATA: dir } }, (e, out, err) => ok({ code: e ? e.code : 0, out: out + err })));
  const alive = () => fetch(`http://127.0.0.1:${PORT}/api/alive`).then((r) => r.json(), () => null);
  try {
    assert.match((await run('stop')).out, /not running/);
    const a = await run('start'); assert.equal(a.code, 0, a.out); const { pid } = await alive();
    assert.match((await run('start')).out, /already running/); assert.equal((await alive()).pid, pid);
    assert.match((await run('stop')).out, /has stopped/); assert.equal(await alive(), null);
    fs.writeFileSync(path.join(dir, 'dashboard.json'), '{broken'); const b = await run('start'); assert.equal(b.code, 1); assert.match(b.out, /Could not read/);
  } finally { await run('stop'); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});
