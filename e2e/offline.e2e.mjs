// No signal at the rig: the app and the report page open from the phone, also right after an update, and the
// report shows its numbers when the icon server cannot be reached. Weak signal: other servers (fonts, icons, PDF,
// cloud) take the call and never answer.
//   npm run build   then   node e2e/offline.e2e.mjs      (own small server, so the signal can be cut)
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';

const DIST = path.resolve('dist');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
let signal = 'good'; // good | none | weak (a page takes 9 seconds) | cut (the page comes, the app's file does not)
let release = ''; // set = the next update: main and the report script have new file names
const asked = [];
const newName = (s) => (release ? s.replace(/(main|dashboard)-[\w-]{8}\.js/g, `$1-${release}.js`) : s);
const server = http.createServer(async (req, res) => {
    if (signal === 'none') { req.socket.destroy(); return; }
    const file = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html');
    asked.push(file);
    if (signal === 'cut' && /\/assets\/main-/.test(file)) { req.socket.destroy(); return; }
    if (signal === 'weak' && file.endsWith('.html')) await wait(9000);
    let at = path.join(DIST, file);
    const m = release && new RegExp(`^/assets/(main|dashboard)-${release}\\.js$`).exec(file);
    if (m) at = path.join(DIST, 'assets', fs.readdirSync(path.join(DIST, 'assets')).find((f) => f.startsWith(`${m[1]}-`) && f.endsWith('.js')));
    if (!fs.existsSync(at)) { res.writeHead(404); res.end(); return; }
    let body = fs.readFileSync(at);
    if (release && file === '/version.json') body = JSON.stringify({ version: '9.9.9', build: String(Date.now() + 1e9), headline: release });
    if (at.endsWith('.html')) body = newName(body.toString());
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(at)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://localhost:${server.address().port}`;
const others = net.createServer((c) => { c.on('error', () => {}); if (signal !== 'weak') c.destroy(); });
await new Promise((r) => others.listen(0, '127.0.0.1', r));

const results = [];
const check = (name, ok, detail = '') => results.push({ ok: !!ok, name, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) });
// Every other server is unreachable (icons, PDF, fonts, cloud).
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: [`--host-resolver-rules=MAP * 127.0.0.1:${others.address().port} , EXCLUDE localhost`] });
const p = await browser.newPage();
await p.setViewport({ width: 411, height: 890, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
let errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const open = async (page) => { errors = []; const t = Date.now(); await p.goto(`${BASE}/${page}`, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch((e) => errors.push(e.message)); await wait(1200); return Date.now() - t - 1200; };
const inApp = () => p.evaluate(() => ({ app: !!window.boreBillApp?.history, bills: window.boreBillApp?.history?.length })).catch((e) => ({ error: e.message }));
const report = () => p.evaluate(() => ({ billed: document.getElementById('kpiTotalBilled')?.textContent, bores: document.getElementById('kpiTotalBores')?.textContent })).catch((e) => ({ error: e.message }));
const good = (r) => r.billed === '₹85,000' && r.bores === '1' && errors.length === 0;

await open('index.html');
await p.evaluate(async () => {
    const a = window.boreBillApp; const d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    a.history = [{ id: 'b1', billNo: '1', billDate: day, createdAt: d.toISOString(), custName: 'Murugan', custPhone: '+91 9842712345', snapshot: { docType: 'INVOICE', grandTotal: 85000, totalDepth: 500 }, payments: [] }];
    a.saveToStorage('borebill_history', a.history);
    await navigator.serviceWorker.ready;
});
// Until the phone has the pages and their files.
await p.waitForFunction(async () => !!(await caches.match('./dashboard.html')) && navigator.serviceWorker.controller, { timeout: 20000 }).catch(() => {});
await wait(1500);

signal = 'none';
await open('index.html'); let a = await inApp();
check('O1 no signal: the app opens with its bills', a.app && a.bills === 1, { a, errors });
await open('dashboard.html'); let r = await report();
check('O2 no signal: the report opens with its numbers (never opened before)', good(r), { r, errors });

// Chittu was never opened: its page and all that this page needs came with the app (App errors, 31 Dec 2026: "File is missing: askStage.js").
await open('index.html');
const chittu = await p.evaluate(async () => { try { await window.boreBillApp.openAsk(); } catch (e) { return e.message; } await new Promise((ok) => setTimeout(ok, 1200)); return !!document.querySelector('.ask-sheet'); }).catch((e) => e.message);
check('O2b no signal: Chittu opens (never opened before)', chittu === true && !errors.length, { chittu, errors });

signal = 'good';
await open('dashboard.html'); r = await report();
check('O3 icon server not reached: the report still shows its numbers', good(r), { r, errors });

release = 'NewRel01';
await open('index.html'); await wait(1500);
const got = asked.filter((f) => f.includes(release));
signal = 'none';
await open('index.html'); a = await inApp();
check('O4 after an update, no signal: the new app opens', a.app && a.bills === 1 && got.includes(`/assets/main-${release}.js`), { a, errors, got });
await open('dashboard.html'); r = await report();
check('O5 after an update, no signal: the report opens too', good(r), { r, errors, got });

const version = () => p.evaluate(() => /main-([\w-]{8})\.js/.exec(document.querySelector('script[src*="main-"]')?.src || '')?.[1]).catch(() => '');
signal = 'cut'; release = 'NewRel02';
await open('index.html'); const during = { ...await inApp(), v: await version() };
signal = 'none';
await open('index.html'); const after = { ...await inApp(), v: await version() };
check('O7 the signal is lost in the middle of an update: the app still opens, now and later', during.app && after.app && after.bills === 1, { during, after, errors });
signal = 'good';
await open('index.html'); await wait(1500); await open('index.html');
check('O8 with signal again: the new version', (await version()) === 'NewRel02' && (await inApp()).app, { v: await version(), errors });
for (const v of ['NewRel03', 'NewRel04', 'NewRel05']) { release = v; await open('index.html'); await wait(700); }
signal = 'none';
await open('?reminders=1'); const m = { ...await inApp(), v: await version() };
check('O9 a phone message opens the app with no signal, some updates later', m.app && m.v === 'NewRel05', { m, errors });
const kept = await p.evaluate(async () => { const out = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(r.url.replace(location.origin, '')); return out; }).catch(() => []);
check('O10 nothing piles up on the phone', !kept.some((u) => /version\.json/.test(u)) && kept.filter((u) => /\/assets\/main-.*js/.test(u)).length <= 2, kept.filter((u) => /version|main|index|^\/(\?|$)/.test(u)));

signal = 'weak'; // 4 s for the page + 2.5 s for the fonts list (never on this phone: the real one is kept)
const ms = await open('index.html'); a = await inApp();
const paint = await p.evaluate(() => Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0));
check('O6 weak signal (a page takes 9 s, other servers never answer): the app opens from the phone', a.app && ms < 8500 && paint > 0 && paint < 8500, { ms, paint, a });

signal = 'good'; release = 'NewRel06';
await open('index.html'); await wait(500); await open('index.html');
release = 'NewRel07';
await p.evaluate(() => window.__drillrigCheckUpdate()); await wait(300);
const pill = await p.evaluate(() => document.getElementById('appUpdatePill')?.innerText || '');
await wait(1500); signal = 'weak'; // the files came while the pill was on the screen
const t0 = Date.now();
await Promise.all([p.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => {}), p.evaluate(() => document.querySelector('#appUpdatePill .aup-go')?.click())]);
await p.waitForFunction(() => window.boreBillApp?.history?.length === 1, { timeout: 8000 }).catch(() => {});
const up = { ...await inApp(), v: await version(), ms: Date.now() - t0 };
check('O11 "New update ready" > Update: the new version, also when the signal gets weak', /update ready/i.test(pill) && up.app && up.v === 'NewRel07' && up.ms < 9500, { pill, up, errors });

let failed = 0;
for (const x of results) { if (!x.ok) failed++; console.log(`${x.ok ? 'PASS' : 'FAIL'}  ${x.name}${x.ok ? '' : `\n      ${x.detail}`}`); }
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close(); server.closeAllConnections?.(); server.close(); others.close();
process.exit(failed ? 1 : 0);
