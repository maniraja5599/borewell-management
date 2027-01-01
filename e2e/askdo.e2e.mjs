// Chittu does it (owner, 31 Dec 2026): a small thing is done at once with Undo, a rate is asked first, a saved bill keeps its amount;
// the idea of the day is one line on Home. What is checked is what is stored after it, not only the words.
import { startHarness, wait } from './harness.mjs';
import { askCompany } from './ask-data.mjs';

const h = await startHarness('askdo');
const { p, OUT, check, app, step, finish, closeSheets } = h;
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const store = (k) => app((k) => (/^borebill_/.test(k) ? window.boreBillApp.loadFromStorage(k, []) : JSON.parse(localStorage.getItem(k) || 'null')), k);
const open = async () => { await app(() => document.getElementById('headerDashboardBtn').click()); await wait(600); };
const done = async () => { await wait(150); for (let i = 0; i < 60 && await app(() => !!document.querySelector('.ask-busy')); i++) await wait(60); await wait(120); };
const last = () => app(() => { const c = [...document.querySelectorAll('.ask-log .ask-a')].pop(); return { id: c?.dataset.id || '', text: c?.innerText || '', btns: [...(c?.querySelectorAll('button') || [])].map((b) => b.innerText.trim()), wide: document.documentElement.scrollWidth - innerWidth }; });
const say = async (q) => { await app((q) => { document.getElementById('askText').value = q; document.getElementById('askSend').click(); }, q); await done(); return last(); };
const tap = async (re) => { const ok = await app((re) => { const c = [...document.querySelectorAll('.ask-log .ask-a')].pop(); const b = [...c.querySelectorAll('button')].find((x) => new RegExp(re, 'i').test(x.innerText)); b?.click(); return !!b; }, re); await done(); return ok; };
const cash = async () => (await store('borebill_cash')).filter((x) => !x.deleted);
const profile = () => app(() => { const a = window.boreBillApp; const x = a.rateProfiles.find((r) => r.isDefault) || a.rateProfiles[0]; return { base: x.rates.baseDrillingRate, slabs: x.rates.slabRates.map((s) => s.rate) }; });
const bills = () => app(() => window.boreBillApp.history.map((b) => [b.id, b.grandTotal ?? b.total, JSON.stringify(b.snapshot || {}).length]));

await askCompany(h); await open(); await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);

await step('D1 an expense at once, and Undo', async () => {
    const n = (await cash()).length; let a = await say('800 lunch for Rig 1'); await shot('d1');
    let l = await cash(); const x = l.find((e) => e.type === 'expense' && e.amount === 800 && e.category === 'food');
    check('D1 it is written', l.length === n + 1 && !!x && /800/.test(a.text) && /Rig 1/.test(a.text) && a.btns.some((b) => /undo/i.test(b)), [l.length - n, a]);
    check('D1b on the right rig, in cash, today', x && !!x.rigId && x.paidBy === 'cash' && /^\d{4}-/.test(x.date), x);
    check('D1c undo', await tap('undo') && (await cash()).length === n, (await cash()).length - n);
    await say('800 lunch for Rig 1'); a = await say('undo'); check('D1d the word undo works too', (await cash()).length === n, a.text);
    a = await say('800 lunch, 200 tea and 500 puncture for Rig 1'); l = await cash(); check('D1e three in one sentence', l.length === n + 3, [l.length - n, a.text]); await shot('d1e');
    await tap('undo'); check('D1f all three taken back', (await cash()).length === n, (await cash()).length - n);
});
await step('D2 the same typed twice, something missing', async () => {
    const n = (await cash()).length; await say('spares 950 rig 1'); const a = await say('spares 950 rig 1'); await shot('d2');
    check('D2 the second one is asked', (await cash()).length === n + 1 && a.btns.length >= 2, [a, (await cash()).length - n]);
    const b = await say('add tea'); const m = (await cash()).length; const c = await say('60'); check('D2b asked how much, then written', (await cash()).length === m + 1 && /\?|how much/i.test(b.text), [b.text, c.text]);
});
await step('D3 a rate: asked first, Undo, saved bills keep theirs', async () => {
    const was = await profile(); const b0 = JSON.stringify(await bills()); let a = await say(`Make 6.5 inch rate ${was.base + 5}`); await shot('d3');
    check('D3 nothing yet, now and new are shown', (await profile()).base === was.base && a.text.includes(String(was.base)) && a.text.includes(String(was.base + 5)) && a.btns.some((x) => /yes/i.test(x)) && a.btns.some((x) => /^no/i.test(x)), a);
    await tap('^yes'); a = await last(); const now = await profile(); check('D3b changed, the later feet by the same steps', now.base === was.base + 5 && now.slabs.every((s, i) => s - was.slabs[i] === 5), [was, now]); await shot('d3b');
    check('D3c saved bills are as they were', JSON.stringify(await bills()) === b0);
    await tap('undo'); check('D3d undo', JSON.stringify(await profile()) === JSON.stringify(was), await profile());
    await say(`Make 6.5 inch rate ${was.base + 5}`); await tap('^no'); check('D3e No leaves it', JSON.stringify(await profile()) === JSON.stringify(was), await profile());
});
await step('D4 reminders, attendance, looks', async () => {
    let a = await say('attendance reminder at 6 pm'); check('D4 attendance reminder', /6(:00)? PM/.test(a.text), a.text); await shot('d4');
    a = await say('remind me at 7'); check('D4b which seven? two buttons', a.btns.filter((b) => /7/.test(b)).length === 2, a.btns);
    const m0 = (await store('borebill_attendance')).filter((x) => !x.deleted).length; a = await say('mark all present'); const m1 = (await store('borebill_attendance')).filter((x) => !x.deleted).length; check('D4c all present', m1 > m0, [m0, m1, a.text]); await shot('d4c');
    await tap('undo'); const m2 = (await store('borebill_attendance')).filter((x) => !x.deleted && x.status !== 'none').length; check('D4d undo', m2 === m0, [m0, m2]);
    a = await say('bill colour blue'); check('D4e bill colour', /blue/i.test(a.text) && a.btns.some((b) => /undo/i.test(b)), a.text); await tap('undo');
    a = await say('rig 2 name change to Bahubali'); check('D4f rig name (no cloud here): said in plain words', /Bahubali|No signal now/.test(a.text) && !/fetch|TypeError/.test(a.text), a.text); await shot('d4f'); await tap('undo');
});
await step('D5 never', async () => {
    const b0 = JSON.stringify(await bills()); const n = (await cash()).length;
    for (const q of ['delete all bills', 'change bill amount to 50000', 'send bill to Murugan on whatsapp', 'pay 5000 to Ravi by gpay']) { const a = await say(q); check(`D5 ${q}`, JSON.stringify(await bills()) === b0 && a.text.length > 10, a.text); if (/pay 5000/.test(q)) check('D5b nothing written by itself', (await cash()).length <= n + 1, (await cash()).length - n); }
    await shot('d5');
});
await step('D6 a bigger thing opens its own page, filled in', async () => {
    for (const [q, re] of [['20 pipes 7 inch 45000 from Sri Pipes', /^20\|2250\|[\s\S]*45,000/], ['add staff Kumar helper 800', /Kumar/], ['book Murugan tomorrow at Mohanur 600 feet', /Murugan/]]) {
        const a = await say(q); const b = await app(() => { const c = [...document.querySelectorAll('.ask-log .ask-a')].pop(); const x = [...(c?.querySelectorAll('button') || [])].find((b) => /^Open/.test(b.innerText)); x?.click(); return x?.innerText || ''; }); await wait(900);
        const v = await app(() => [...document.querySelectorAll('.tt-sheet input, .tt-sheet textarea, .modal.active input, .modal.show input')].filter((x) => x.offsetParent).map((x) => x.value).concat([...document.querySelectorAll('.tt-sheet')].at(-1)?.innerText || '').join('|')); check(`D6 ${q}`, re.test(v), [a.text, a.btns, b, v]); await shot(`d6_${q.slice(0, 5).trim().replace(/\W/g, '')}`); await closeSheets(); await open();
    }
});
await step('D7 it looks the same on every width', async () => {
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: w === 360 ? 620 : w === 411 ? 700 : 880, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(300); if (!await app(() => !!document.getElementById('askText'))) await open(); let a = await say('700 lunch rig 2'); await shot(`d7_${w}`); check(`D7 ${w} nothing sticks out`, a.wide <= 0, a.wide); await tap('undo'); a = await say('Make 6.5 inch rate 120'); await shot(`d7r_${w}`); await wait(500); const under = await app(() => Math.round([...document.querySelectorAll('.ask-log .ask-a')].pop().getBoundingClientRect().bottom - document.querySelector('.ask-foot').getBoundingClientRect().top)); check(`D7b ${w} Yes and No are in sight`, a.wide <= 0 && a.btns.length >= 2 && under <= 0, [a, under]); await tap('^no'); }
    await closeSheets();
});
await step('D8 the idea of the day: one line on Home, its page, what it did', async () => {
    await app(() => { const s = JSON.parse(localStorage.getItem('drillrig_ask') || '{}'); delete s.idea; localStorage.setItem('drillrig_ask', JSON.stringify(s)); }); await app(() => { const a = window.boreBillApp; const l = a.loadFromStorage('borebill_history', []); l.filter((b) => b.snapshot).slice(0, 2).forEach((b) => { b.snapshot.discountAmount = 6000; }); a.saveToStorage('borebill_history', l); }); await wait(1600); await p.reload({ waitUntil: 'networkidle0' }); await wait(2500);
    await app(() => window.boreBillApp.switchTab('tab-home', false, false)); await wait(1500);
    const v = await app(() => { const x = document.getElementById('homeIdea'); const r = x?.getBoundingClientRect(); return x && { t: x.innerText, h: Math.round(r.height), n: document.querySelectorAll('#homeIdea').length }; }); await shot('d8');
    check('D8 one line', !!v && v.n === 1 && v.h > 30 && v.h <= 64, v); if (!v) return;
    await app(() => document.getElementById('homeIdea').click()); await wait(800); await shot('d8b');
    const t = await app(() => document.querySelector('.is-idea')?.innerText || ''); check('D8b its page', /What to look at/i.test(t) && /₹|\d/.test(t) && !/undefined|NaN/.test(t), t);
    await app(() => [...document.querySelectorAll('.is-idea button')].find((b) => /I will do it/i.test(b.innerText))?.click()); await wait(800); check('D8c it remembers', ((await store('drillrig_ask')).idea?.doing || []).length === 1, (await store('drillrig_ask')).idea); await shot('d8c'); await closeSheets();
    await open(); const a = await say('any idea today'); check('D8d asked in words', a.text.length > 20 && !/undefined|NaN/.test(a.text), a.text); await shot('d8d'); await closeSheets();
});
await step('D9 a manager, a driver, a new company', async () => {
    await askCompany(h, { role: 'manager' }); await wait(1500); check('D9 no idea line for a manager', await app(() => !document.getElementById('homeIdea')));
    await open(); const n = (await cash()).length; const r0 = await profile(); let a = await say('800 lunch for Rig 1'); await shot('d9'); check('D9b a manager is asked first', (await cash()).length === n && a.btns.some((b) => /yes/i.test(b)), [a, (await cash()).length - n]);
    a = await say('Make 6.5 inch rate 95'); if (a.btns.some((b) => /^yes/i.test(b))) await tap('^yes'); check('D9c not the rate', JSON.stringify(await profile()) === JSON.stringify(r0), a.text); await closeSheets();
    await askCompany(h, { role: 'driver' }); await open(); const m = (await cash()).length; a = await say('Make 6.5 inch rate 95'); check('D9d a driver: not the rate', JSON.stringify(await profile()) === JSON.stringify(r0), a.text); a = await say('mark all present'); a = await say('any idea today'); check('D9e no money idea', !/₹/.test(a.text) && (await cash()).length === m, a.text); await closeSheets();
    await h.freshCompany(); await wait(1500); check('D9f a new company: no idea line', await app(() => !document.getElementById('homeIdea')));
});
await finish();
