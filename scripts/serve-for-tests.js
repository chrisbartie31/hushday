// A dashboard on its own port with its own temporary data, for the tests.
const { spawn } = require('node:child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
module.exports = (PORT) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-test-')); let server;
  const t = {
    dir, cookie: '', env: {}, file: (...p) => path.join(dir, ...p), read: (...p) => fs.readFileSync(path.join(dir, ...p), 'utf8'),
    start: () => new Promise((ok, no) => { server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DASHBOARD_DATA: dir, ...t.env } }); server.stdout.once('data', ok); server.once('exit', () => no(new Error('server stopped'))); }),
    stop: () => new Promise((ok) => { server.removeAllListeners('exit'); server.once('exit', ok); server.kill(); }),
    end: async () => { await t.stop(); fs.rmSync(dir, { recursive: true, force: true }); },
    call: (method, url, body, headers = {}) => new Promise((ok, no) => {
      const r = http.request({ port: PORT, host: '127.0.0.1', method, path: url, headers: { Host: `localhost:${PORT}`, 'Content-Type': 'application/json', Cookie: t.cookie, ...headers } }, (res) => { let s = ''; res.on('data', (c) => { s += c; }); res.on('end', () => ok({ code: res.statusCode, text: s, headers: res.headers, set: res.headers['set-cookie']?.[0], json: () => JSON.parse(s) })); });
      r.on('error', no); r.end(body && JSON.stringify(body));
    }),
    enter: async (url, body) => { const r = await t.call('POST', '/api/' + url, body); if (r.set) t.cookie = r.set.split(';')[0]; return r; },
  };
  return t;
};
