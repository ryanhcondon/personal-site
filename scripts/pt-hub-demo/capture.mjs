// Headless Chrome over CDP: sign in to the demo hub and capture 2x screenshots.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
const OUT = process.argv[2], BASE = 'http://localhost:5310', SEASON = 'z9f3mm44qd';
const token = (await (await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'demo_ryan', password: 'demo-ryan-password-1' }) })).json()).token;
if (!token) throw new Error('no token');
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=9333', `--user-data-dir=${mkdtempSync('/tmp/cdp-')}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let ws; for (let i = 0; i < 50; i++) { try { const t = await (await fetch('http://127.0.0.1:9333/json')).json(); const p = t.find(x => x.type === 'page'); ws = new WebSocket(p.webSocketDebuggerUrl); break; } catch { await sleep(200); } }
await new Promise(r => ws.onopen = r);
let n = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const cdp = (method, params = {}) => new Promise(r => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
await cdp('Page.enable'); await cdp('Runtime.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: 1200, height: 760, deviceScaleFactor: 2, mobile: false });
await cdp('Page.navigate', { url: BASE + '/login' }); await sleep(1500);
await ev(`localStorage.setItem('pthub.session', ${JSON.stringify(token)})`);
// [file, path, tab to click, heading to scroll to]. SEASON and the meetings
// board id come from what seed-demo.mjs prints.
const shots = [
  ['hub', `/s/${SEASON}`, null, null],
  ['expenses-list', `/s/${SEASON}/expenses`, null, null],
  ['expenses-settle', `/s/${SEASON}/expenses`, 'Settle up', null],
  ['deck-board', `/s/${SEASON}/lockin`, null, null],
  ['meetings-everyone', `/s/${SEASON}/meetings/arxxr5dh`, 'Everyone', 'Everyone'],
];
for (const [name, path, click, scrollTo] of shots) {
  await cdp('Page.navigate', { url: BASE + path }); await sleep(2500);
  if (name.startsWith('meetings')) { await ev(`[...document.querySelectorAll('*')].find(e => e.children.length === 0 && e.textContent.trim() === 'Limited strategy meeting')?.click()`); await sleep(1500); }
  if (click) { await ev(`[...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith(${JSON.stringify(click)}))?.click()`); await sleep(1000); }
  if (scrollTo) await ev(`(() => { const h = [...document.querySelectorAll('h2,h3')].find(x => x.textContent.trim().startsWith(${JSON.stringify(scrollTo)})); window.scrollTo(0, h.getBoundingClientRect().top + scrollY - 70); })()`);
  else await ev('window.scrollTo(0,0)');
  await sleep(500);
  const { result } = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(result.data, 'base64')); console.log('saved', name);
}
ws.close(); chrome.kill();
