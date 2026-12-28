// Crash test (owner, 28 Dec 2026): a person who taps anywhere, types anything, goes back, loses the signal and opens the
// app again. Nothing may break: no script error, no "undefined" / "NaN" on the screen, no frozen page, and no bill lost.
//   npm run build && npx vite preview --port 4173   then   MONKEY_SEED=1 MONKEY_SEC=45 node e2e/monkey.e2e.mjs
// Same seed = same choices. Every fail says the seed and the last taps.
import { startHarness, wait, BASE } from './harness.mjs';
import { RIGS, accessOf, lists, seed } from './tenrigs-data.mjs';
import { buildDemo } from './demoData.mjs';

const SEED = Number(process.env.MONKEY_SEED || 1);
const SEC = Number(process.env.MONKEY_SEC || 45);
const ROLE = process.env.MONKEY_ROLE || 'owner';
let n = SEED * 2654435761 % 4294967296;
const rnd = () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

const { p, check, app, step, freshCompany, finish } = await startHarness(`monkey${SEED}`, { android: SEED % 2 === 1 });
const broken = []; const last = [];
p.on('pageerror', (e) => broken.push(`script error: ${e.message}`));
p.on('console', (m) => { if (m.type() === 'error' && /start step|Boot Error|"null" written/.test(m.text())) broken.push(m.text().slice(0, 200)); });
await p.setViewport({ width: pick([360, 390, 411, 430]), height: pick([640, 780, 860]), deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await freshCompany();
const data = lists();
const rates = await app(() => { const a = window.boreBillApp; const std = a.rateProfiles.find((x) => x.isDefault) || a.rateProfiles[0]; return { std, hard: a.rateProfiles.find((x) => x.id !== std.id) || std }; });
data.bills = buildDemo({ ...rates, phone: (r) => `+91${r}` }).history.map((b, i) => ({ ...b, rigId: RIGS[i % 3].id })); // bills of the real billing engine
await seed(p, app, data, accessOf(ROLE, RIGS.slice(0, 3)), wait);
await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
// A bill can only go by its own Delete (it is kept as deleted): the number of rows never gets smaller.
const rows = () => app(() => (window.boreBillApp?.history || []).length);
const before = await rows();

const WORDS = ['5', '0', '620', '99999999', '-5', '1.5', '', '  ', 'Ravi', '<b>x</b>', "O'Neil \"q\"", 'முருகன்', '😀', '9876543210', '2026-02-31', 'a'.repeat(300)];
const act = async () => {
    const r = rnd();
    if (r < 0.05) { last.push('back'); await app(() => { history.back(); }); return; }
    if (r < 0.07) { last.push('reload'); await p.setOfflineMode(false); await p.reload({ waitUntil: 'domcontentloaded' }); await wait(900); return; }
    if (r < 0.09) { const off = rnd() < 0.5; last.push(off ? 'no signal' : 'signal'); await p.setOfflineMode(off).catch(() => {}); await app((o) => window.dispatchEvent(new Event(o ? 'offline' : 'online')), off); return; }
    if (r < 0.13) { const w = pick([360, 411, 430, 640]); last.push(`turn ${w}`); await p.setViewport({ width: w, height: w === 640 ? 360 : 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); return; }
    if (r < 0.16) { last.push('scroll'); await app((d) => { for (const e of [document.scrollingElement, document.body, ...document.querySelectorAll('.tt-body,.tt-sheet')]) e.scrollTop += d; }, Math.round((rnd() - 0.3) * 900)); return; }
    // what a finger can really reach: the element on top at its own middle
    const hit = await app((q, word, twice) => {
        const all = [...document.querySelectorAll('button,a[href],input,select,textarea,summary,label,[role=button],[onclick]')].filter((e) => {
            if (e.disabled || e.type === 'file') return false;
            const b = e.getBoundingClientRect(); if (b.width < 4 || b.height < 4) return false;
            const x = b.left + b.width / 2, y = b.top + b.height / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
            const t = document.elementFromPoint(x, y); return t && (e === t || e.contains(t) || t.contains(e));
        });
        // A link that leaves the page (call, WhatsApp, the full report) is not this test.
        const list = all.filter((e) => !(e.tagName === 'A' && !/^#/.test(e.getAttribute('href') || '')) && !/sign out|delete my account|google/i.test(e.innerText || ''));
        if (!list.length) return null;
        const e = list[Math.floor(q * list.length)];
        const name = `${e.tagName.toLowerCase()} ${(e.id || e.getAttribute('aria-label') || e.innerText || e.className || '').toString().trim().replace(/\s+/g, ' ').slice(0, 40)}`;
        if (/^(INPUT|TEXTAREA)$/.test(e.tagName) && !/checkbox|radio|button|submit/.test(e.type)) { e.focus(); try { e.value = word; } catch { /* a box that takes no such value */ } e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return `${name} = "${word.slice(0, 20)}"`; }
        if (e.tagName === 'SELECT') { e.selectedIndex = Math.floor(q * 997) % Math.max(1, e.options.length); e.dispatchEvent(new Event('change', { bubbles: true })); return name; }
        e.click(); if (twice && e.isConnected) e.click(); // a quick double tap
        return twice ? `${name} x2` : name;
    }, rnd(), pick(WORDS), rnd() < 0.12);
    last.push(hit || 'nothing to tap');
};

let taps = 0; let slowest = 0; let words = '';
await step(`seed ${SEED}, ${ROLE}: ${SEC} seconds of random taps`, async () => {
    const end = Date.now() + SEC * 1000;
    while (Date.now() < end && !broken.length && !words) {
        try { await act(); } catch (e) { if (!/context was destroyed|detached|Cannot find context|navigat/i.test(e.message)) throw e; await wait(500); continue; }
        taps += 1; await wait(25 + rnd() * 60);
        if (last.length > 15) last.shift();
        const t0 = Date.now();
        words = await app(() => {
            const re = /\bundefined\b|\bNaN\b|\[object |\bInvalid Date\b/;
            if (!re.test(document.body?.innerText || '')) return '';
            const e = [...document.querySelectorAll('body *')].filter((x) => re.test(x.innerText || '')).pop(); // the innermost one
            return `${e?.className || e?.tagName}: ${(e?.innerText || '').slice(0, 120)}`;
        }).catch(() => '');
        slowest = Math.max(slowest, Date.now() - t0);
        if (last.at(-1) === 'nothing to tap') { await wait(400); }
    }
    check(`M1 seed ${SEED}: no script error`, !broken.length, { broken: broken.slice(0, 3), last });
    check(`M2 seed ${SEED}: no undefined / NaN on the screen`, !words, { words, last });
    check(`M3 seed ${SEED}: the page never stood still for 5 seconds`, slowest < 5000, { slowest });
    check(`M4 seed ${SEED}: enough taps (${taps})`, taps > SEC, { taps });
});
await step('after it: the app opens again, no bill is lost, a bill still counts', async () => {
    await p.setOfflineMode(false); await p.goto(`${BASE}/`, { waitUntil: 'networkidle0' }); await wait(1200);
    const after = await rows();
    check(`M5 seed ${SEED}: bills before ${before}, after ${after}`, after >= before, { before, after, last });
    const pages = await app(() => { const bad = []; for (const t of ['tab-home', 'tab-bill', 'tab-history', 'tab-customers', 'tab-expenses', 'tab-rates', 'tab-brand']) try { window.boreBillApp.switchTab(t, false, false); } catch (e) { bad.push(`${t}: ${e.message}`); } return bad; });
    check(`M6 seed ${SEED}: every page opens`, !pages.length && !broken.length, { pages, broken: broken.slice(0, 3) });
});
await finish();
