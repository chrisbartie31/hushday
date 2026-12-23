// Builds the online demo, a static copy that only ever shows sample entries: node scripts/build-demo.js [folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.resolve(process.argv[2] || path.join(ROOT, 'site'));
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('index.html no longer contains: ' + a); return s.replace(a, () => b); };
const policy = /const POLICY = "([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8'))[1].replace("; frame-ancestors 'none'", ''); // a page cannot set that one itself
let page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
page = swap(page, '<html lang="en">', '<html lang="en" data-demo="https://github.com/chrisbartie31/hushday">');
page = swap(page, '<title>Hushday</title>', `<meta http-equiv="Content-Security-Policy" content="${policy}">\n<title>Hushday demo</title>\n<meta name="description" content="Try Hushday with made-up entries. The real one runs on your own computer and keeps your journal encrypted.">`);
fs.mkdirSync(path.join(OUT, 'fonts'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), page);
fs.copyFileSync(path.join(ROOT, 'demo.js'), path.join(OUT, 'demo.js'));
for (const f of fs.readdirSync(path.join(ROOT, 'fonts'))) fs.copyFileSync(path.join(ROOT, 'fonts', f), path.join(OUT, 'fonts', f));
console.log('Demo built in ' + OUT);
