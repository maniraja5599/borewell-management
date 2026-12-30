// Chittu in Hindi, Kannada, Telugu and Malayalam (owner, 30 Dec 2026): asked in their own letters and in English letters, answered in the
// language, with the same numbers as in English; every sentence has its words; nothing comes for a phone that never asks in them.
import { startHarness, wait } from './harness.mjs';
import { askCompany } from './ask-data.mjs';
import hi from '../src/features/ask/tell/hi.js';
import kn from '../src/features/ask/tell/kn.js';
import te from '../src/features/ask/tell/te.js';
import ml from '../src/features/ask/tell/ml.js';

const h = await startHarness('asklang');
const { p, OUT, check, app, step, finish, closeSheets } = h;
const ALL = { hi, kn, te, ml }; const SCRIPT = { hi: /[ऀ-ॿ]/, kn: /[ಀ-೿]/, te: /[ఀ-౿]/, ml: /[ഀ-ൿ]/ };
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const got = []; p.on('request', (r) => { if (/askModelMore|\/tell\//.test(r.url())) got.push(r.url().split('/').pop()); });
const open = async () => { await app(() => document.getElementById('headerDashboardBtn').click()); await wait(500); };
const done = async () => { await wait(100); for (let i = 0; i < 80 && await app(() => !!document.querySelector('.ask-busy')); i++) await wait(50); await wait(40); };
const ask = async (q) => { await app((q) => { document.getElementById('askText').value = q; document.getElementById('askSend').click(); }, q); await done(); return app(() => { const c = [...document.querySelectorAll('.ask-log > .ask-a')].pop(); return { id: c?.dataset.id || '', head: c?.querySelector('.ask-head')?.innerText || '', text: c?.innerText.replace(/\s+/g, ' ') || '' }; }); };
const gaps = () => app(async () => { let m; try { m = await import('/src/features/ask/askSay.js'); } catch { return []; } const l = [...m.missing]; m.missing.clear(); return l; }); // only against the dev server; tests/askTell.test.js looks at all of them
const money = (t) => (t.match(/₹[\d,]+|\d[\d,]* L\b/g) || []).join(' ');

await askCompany(h); await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await open();
await step('L1 nothing extra comes for English and Tamil', async () => {
    await ask('who has to pay'); await ask('intha maasam laabam evlo'); await ask('டீசல் எவ்வளவு இருக்கு'); check('L1 no file of another language', !got.length, got);
});
const ENGLISH = {}; for (const [id, q] of [['due', 'who has to pay'], ['cash', 'cash in hand'], ['diesel', 'diesel left'], ['topay', 'what do i have to pay']]) ENGLISH[id] = money((await ask(q)).head);
for (const [l, d] of Object.entries(ALL)) {
    await step(`L2 ${l}`, async () => {
        const bad = []; const plain = [];
        for (const [id, [own, eng]] of Object.entries(d.asks)) for (const q of [own[0], eng[0]]) {
            const a = await ask(q); if (a.id !== id) bad.push([q, a.id]); if (!SCRIPT[l].test(a.head)) plain.push([q, a.head]);
            if (ENGLISH[id] !== undefined && money(a.head) !== ENGLISH[id]) bad.push([q, a.head, ENGLISH[id]]);
        }
        check(`L2 ${l}: every question is understood, with the numbers of the English answer`, !bad.length, bad); check(`L2 ${l}: every answer is in the language`, !plain.length, plain);
        const g = await gaps(); check(`L2 ${l}: no sentence without its words`, !g.length, g); await shot(`l2-${l}`);
        const w = await app(() => { const s = document.querySelector('.ask-sheet .tt-body, .ask-log'); return [s.scrollWidth, s.clientWidth]; }); check(`L2 ${l}: nothing is wider than the page`, w[0] <= w[1] + 1, w);
    });
}
await step('L3 while typing', async () => {
    const type = async (t) => { await app((t) => { const b = document.getElementById('askText'); b.value = t; b.dispatchEvent(new Event('input', { bubbles: true })); }, t); await wait(350); return app(() => [...document.querySelectorAll('.ask-hint')].map((x) => x.innerText.trim())); };
    for (const [l, t] of [['hi', 'डीज'], ['te', 'డీజ'], ['kn', 'ಡೀಸ'], ['ml', 'ഡീസ']]) { const r = await type(t); check(`L3 ${l} own letters`, r.length && r.every((x) => SCRIPT[l].test(x)), r); }
    await ask('kitna diesel bacha hai'); const r = await type('kitna d'); check('L3 English letters after a Hindi question', r.some((x) => /kitna/.test(x)), r); await shot('l3');
    await type('');
});
await step('L4 not understood: said in the language, choices to tap', async () => {
    const a = await ask('ನನ್ನ ಬೆಕ್ಕು ಎಲ್ಲಿದೆ'); check('L4 kn', SCRIPT.kn.test(a.head) && a.id !== 'due', a.head); await shot('l4');
    const b = await ask('ਕਿੰਨਾ ਡੀਜ਼ਲ'); check('L4b another script: it says so', /still learning your language/.test(b.head) && /Hindi, Kannada, Telugu or Malayalam/.test(b.text), b.text);
});
await step('L5 opened again: the language is there at once', async () => {
    await ask('टैंक में कितना डीजल है'); await closeSheets(); const s = await app(() => JSON.parse(localStorage.getItem('drillrig_ask') || '{}').lang); check('L5 it is kept', s === 'hi', s);
});
await finish();
