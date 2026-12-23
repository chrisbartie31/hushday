const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('node:child_process');
test('the online demo holds only the demo page, its sample entries and the font', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-demo-'));
  try {
    execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'build-demo.js'), dir]);
    assert.deepEqual(fs.readdirSync(dir).sort(), ['demo.js', 'fonts', 'index.html']);
    const page = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    assert.match(page, /<html lang="en" data-demo="https:/); assert.match(page, /Content-Security-Policy" content="default-src 'none'/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
