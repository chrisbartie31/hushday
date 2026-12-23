// Runs the dashboard without a window: node background.js start | stop
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const PORT = +process.env.PORT || 2027, DIR = process.env.DASHBOARD_DATA || path.join(__dirname, 'data'), LOG = path.join(DIR, 'server.log'), URL = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const running = async () => { try { const d = await (await fetch(`http://127.0.0.1:${PORT}/api/alive`, { signal: AbortSignal.timeout(2000) })).json(); return d.app === 'personal-dashboard' ? d.pid : 0; } catch (e) { return 0; } };
async function start() {
  if (await running()) return `The dashboard is already running: ${URL}`;
  fs.mkdirSync(DIR, { recursive: true });
  const log = fs.openSync(LOG, 'w'), child = spawn(process.execPath, [path.join(__dirname, 'server.js')], { cwd: __dirname, detached: true, windowsHide: true, stdio: ['ignore', log, log] });
  let ended = false; child.on('exit', () => { ended = true; }); child.unref();
  for (let i = 0; i < 100 && !ended; i++) { if (await running()) return `Dashboard running: ${URL}`; await sleep(150); }
  throw new Error('The dashboard did not start.\n' + fs.readFileSync(LOG, 'utf8'));
}
async function stop() {
  const pid = await running(); if (!pid) return 'The dashboard is not running.';
  process.kill(pid);
  for (let i = 0; i < 40; i++) { if (!await running()) return 'The dashboard has stopped.'; await sleep(100); }
  throw new Error('The dashboard is still running.');
}
const job = { start, stop }[process.argv[2]];
if (!job) { console.error('Use: node background.js start | stop'); process.exitCode = 1; } else job().then(console.log, (e) => { console.error(e.message); process.exitCode = 1; });
