// Ask DrillRig, second part (owner, 29 Dec 2026: "never wrong information"): the numbers Chittu says are added up here again from the
// stored bills and expenses, on their own; what was not entered is said; two questions in one; what it could not use; the answer has
// the room after Chittu's feeling; what may be asked next; a word that was taught; who sees what; its visit on the Home page.
import { startHarness, wait } from './harness.mjs';
import { askCompany } from './ask-data.mjs';

const h = await startHarness('ask2');
const { p, OUT, check, app, step, finish, closeSheets } = h;
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const open = async () => { await app(() => document.getElementById('headerDashboardBtn').click()); await wait(600); };
const done = async () => { await wait(150); for (let i = 0; i < 60 && await app(() => !!document.querySelector('.ask-busy')); i++) await wait(60); await wait(60); };
const answers = () => app(() => { const l = [...document.querySelectorAll('.ask-log > *')]; const at = l.map((x) => x.className).lastIndexOf('ask-q'); return l.slice(at + 1).filter((x) => x.classList.contains('ask-a')).map((c) => ({ id: c.dataset.id, head: c.querySelector('.ask-head')?.innerText || '', text: c.innerText.replace(/\s+/g, ' '), tags: [...c.querySelectorAll('.ask-tags > *')].map((x) => x.innerText.trim()), skip: c.querySelector('.ask-skip')?.innerText || '' })); });
const all = async (q) => { await app((q) => { document.getElementById('askText').value = q; document.getElementById('askSend').click(); }, q); await done(); return answers(); };
const ask = async (q) => (await all(q))[0] || { head: '', text: '', tags: [], skip: '' };
const rs = (t, re = /₹([\d,]+)/) => Number((String(t).match(re)?.[1] || 'x').replace(/,/g, ''));
const num = (t, re) => Number((String(t).match(re)?.[1] || 'x').replace(/,/g, '')) * (/\bloss\b/i.test(t) ? -1 : 1); // a rig can have a loss while the whole earns

const { D, data } = await askCompany(h); await open();
await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
// ------------------------------------------------ the same sums, made here from what is stored
const ym = D(0).slice(0, 7);
const stored = await app(() => { const a = window.boreBillApp; const F = (b) => (a.isQuotation ? !a.isQuotation(b) : true); return a.history.filter((b) => b && !b.deleted && F(b)).map((b) => ({ id: b.id, date: String(b.date || b.createdAt).slice(0, 10), rig: b.rigId, inv: (b.docType || b.snapshot?.docType || b.type || ''), pay: (b.payments || []).map((x) => ({ amount: Number(x.amount) || 0, date: String(x.date || '').slice(0, 10), mode: x.mode || '', com: !!x.agentCommission })) })); });

await step('B1 what the rigs did adds up to the whole', async () => {
    for (const [q, re] of [['bores this month', /([\d,]+) ft/], ['profit this month', /₹([\d,]+)/], ['collection this month', /₹([\d,]+)/], ['expenses this month', /₹([\d,]+)/], ['diesel used this month', /([\d,]+) L/], ['bores last month', /([\d,]+) ft/], ['collection last month', /₹([\d,]+)/]]) {
        const whole = num((await ask(q)).head, re); const parts = []; for (const r of [1, 2]) parts.push(num((await ask(`rig ${r} ${q}`)).head, re) || 0);
        check(`B1 ${q}`, whole > 0 && Math.abs(parts[0] + parts[1] - whole) <= (/profit/.test(q) ? 1500 : 0) /* each is said rounded: "about" */ + (/profit|expenses/.test(q) ? data.borebill_cash.filter((e) => !e.rigId).reduce((t, e) => t + (Number(e.amount) || 0), 0) : 0) + 1, [whole, parts]);
    }
});
await step('B2 money that came: added here from the payments', async () => {
    const pays = stored.flatMap((b) => b.pay.filter((x) => !x.com).map((x) => ({ ...x, date: x.date || b.date }))); const books = data.borebill_bookings.flatMap((b) => b.payments.map((x) => ({ ...x })));
    const sum = (f) => Math.round([...pays, ...books].filter(f).reduce((t, x) => t + x.amount, 0));
    let a = await ask('collection this month'); check('B2 this month', rs(a.head) === sum((x) => x.date.startsWith(ym)), [a.head, sum((x) => x.date.startsWith(ym))]);
    a = await ask('gpay collection this month'); check('B2b by UPI', rs(a.head) === sum((x) => x.date.startsWith(ym) && /upi/i.test(x.mode)), [a.head, sum((x) => x.date.startsWith(ym) && /upi/i.test(x.mode))]);
    a = await ask('only cash collection this month'); check('B2c in cash', rs(a.head) === sum((x) => x.date.startsWith(ym) && /^cash/i.test(x.mode)), [a.head, sum((x) => x.date.startsWith(ym) && /^cash/i.test(x.mode))]);
    a = await ask('collection last 3 months'); check('B2d three months', rs(a.head) > sum((x) => x.date.startsWith(ym)), a.head);
});
await step('B3 expenses: added here', async () => {
    const out = data.borebill_cash.filter((e) => ['expense', 'diesel', 'advance', 'wage'].includes(e.type) && e.date.startsWith(ym)); const sum = (f) => out.filter(f).reduce((t, e) => t + e.amount, 0);
    let a = await ask('total expense this month'); check('B3 all', rs(a.head) === sum(() => true), [a.head, sum(() => true)]);
    a = await ask('spares selavu evlo'); check('B3b spares', rs(a.head) === sum((e) => e.category === 'spares'), a.head);
    a = await ask('expenses above 5000 this month'); check('B3c above 5,000', rs(a.head.replace('₹5,000', '')) === sum((e) => e.amount > 5000), a.head);
    a = await ask('diesel used this month'); check('B3d litres', num(a.head, /([\d,]+) L/) === out.filter((e) => e.type === 'diesel').reduce((t, e) => t + e.litres, 0), a.head);
});
await step('B4 what was not entered is said, no false litres for a foot', async () => {
    let a = await ask('profit last month'); check('B4 no expenses that month', /Expenses are not entered last month/.test(a.text), a.text);
    a = await ask('average diesel for a foot last 3 months'); check('B4b it does not say a number', /cannot say yet/.test(a.head) && /entered only from/.test(a.text), a.text);
    a = await ask('bank balance'); check('B4c the bank', /do not know your bank balance/.test(a.head), a.head);
    a = await ask('profit in Salem'); check('B4d a word it cannot use is said', /did not use/i.test(a.skip) && /Salem/.test(a.skip), a.skip);
});
await step('B5 thinking: why, against, two rigs, most, enough, today', async () => {
    let a = await ask('laabam yen kammi'); const was = [rs((await ask('profit this month')).head), rs((await ask('profit last month')).head)];
    check('B5 less than last month: how much, and the main reason', Math.abs(was[1] - was[0] - rs(a.head)) <= 1000 && /kammi\. Periya kaaranam: /.test(a.head), [a.head, was]);
    a = await ask('this month against last month'); check('B5b the same number of days', /took the same number of days/.test(a.text) || new Date().getDate() >= new Date(new Date().getFullYear(), new Date().getMonth(), 0).getDate(), a.text); // at the end of a month the whole last month is as long
    a = await ask('why is rig 2 less than rig 1'); check('B5c two rigs side by side', /below Rig 1 in feet/.test(a.head) && /Why: a bore of Rig 2/.test(a.text) && !a.skip, a.text); await shot('b5');
    a = await ask('which village has the most bores'); check('B5d counted in bores', /\d bores?/.test(a.head), a.head);
    a = await ask('bores deeper than 800 feet'); check('B5e till now, deeper only', /1 bore till now, 900 ft/.test(a.head), a.head);
    a = await ask('pipe podhuma'); check('B5f enough?', /podhaadhu|not enough/i.test(a.head), a.head);
    a = await ask('what should i do today'); check('B5g what needs me', /need/.test(a.head) && /Attendance/.test(a.text), a.head);
    await ask('shop dues'); a = await ask('today'); check('B5h "today" is a new question here', a.id === 'summary', [a.id, a.head]);
});
await step('B6 two questions in one, tags, and what may come next', async () => {
    const l = await all('rig 2 laabam evlo and diesel evlo iruku'); check('B6 two answers', l.length === 2 && l[0].id === 'profit' && l[1].id === 'diesel', l.map((x) => x.id));
    const a = await ask('rig 1 collection last 3 months'); check('B6b tags of what it understood', a.tags.some((t) => /Rig 1/.test(t)) && a.tags.some((t) => /1 \w+ to/.test(t)), a.tags);
    const next = await app(() => [...document.querySelectorAll('.ask-chip.is-next')].map((x) => x.innerText)); check('B6c the next questions belong to it', next.includes('Rig 2') && next.length >= 3, next);
    await app(() => [...document.querySelectorAll('.ask-chip.is-next')].find((x) => x.innerText === 'Rig 2').click()); await done(); const b = (await answers())[0]; check('B6d a tap goes on: rig 2, the same time', b?.id === 'got' && b.tags.some((t) => /Rig 2/.test(t)) && b.tags.some((t) => /1 \w+ to/.test(t)), b);
    await app(() => { const x = document.getElementById('askText'); x.focus(); x.value = 'dies'; x.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(500);
    const hints = await app(() => document.querySelector('.ask-hints')?.innerText || ''); check('B6e typing: questions come', /diesel/i.test(hints), hints); await shot('b6');
    await app(() => { const x = document.getElementById('askText'); x.value = ''; x.dispatchEvent(new Event('input', { bubbles: true })); x.blur(); }); await closeSheets();
});
await step('B7 Chittu stays on the edge of the card, the page behind stays in sight', async () => {
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]); await open();
    const at = () => app(() => { const b = document.querySelector('.ask-scene .ask-bird').getBoundingClientRect(); const c = document.querySelector('.ask-sheet').getBoundingClientRect(); return { over: Math.round(c.top - b.top), top: Math.round(c.top), h: Math.round(c.height), share: c.height / innerHeight }; });
    const a = await at(); await ask('who has to pay'); const b = await at(); check('B7 half of it over the edge, the card is small', b.over > 30 && b.over < 80 && b.share < 0.72 && b.top > 150, b); check('B7b nothing jumps: the card keeps its size', a.top === b.top && a.h === b.h, [a, b]); await shot('b7');
    await app(() => { document.getElementById('askText').value = 'diesel left'; document.getElementById('askSend').click(); }); await wait(900); const prop = await app(() => { const x = document.querySelector('.ask-prop')?.getBoundingClientRect(); return x && [Math.round(x.top), Math.round(x.right), Math.round(document.querySelector('.ask-sheet').getBoundingClientRect().top - x.bottom)]; }); check('B7c the real thing stands beside it on the edge, whole', prop && prop[0] >= 0 && prop[1] <= await app(() => innerWidth) && Math.abs(prop[2]) < 6, prop); await shot('b7c'); await done(); await closeSheets();
});
await step('B7x Chittu plays on the edge (owner, 31 Dec 2026)', async () => {
    await closeSheets(); await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]); await open(); for (let i = 0; i < 50 && !await app(() => !!document.querySelector('.ask-scene drill-bird')); i++) await wait(200);
    const seen = new Set(); let last = ''; const bad = [];
    for (let i = 0; i < 110 && seen.size < 6; i++) { await wait(250); const m = await app(() => { const t = document.querySelector('.ask-scene drill-bird'); const b = t?.parentElement; const r = b?.getBoundingClientRect(); return { m: t?.getAttribute('mood'), edge: b?.classList.contains('is-pace'), clip: getComputedStyle(b).clipPath, left: r.left, w: innerWidth - r.right }; }); if (m.m !== last && m.m !== 'calm') { last = m.m; seen.add(m.m); if (m.left < -2 || m.w < -2 || (m.m === 'peek' && m.clip === 'none')) bad.push(m); await wait(900); await shot(`b7x_${m.m}`); } }
    check('B7x it plays by itself, many different things, inside the screen', seen.size >= 5 && !bad.length, [[...seen], bad]);
    const mood = () => app(() => { const t = document.querySelector('.ask-scene drill-bird'); return { m: t.getAttribute('mood'), edge: t.parentElement.classList.contains('is-pace') }; });
    const l = []; for (let k = 0; k < 2; k++) { let o = await mood(); for (let i = 0; i < 300 && (!o.edge || ['peek', 'slip'].includes(o.m)); i++) { await wait(200); o = await mood(); } await wait(700); const r = await app(() => { const x = document.querySelector('.ask-scene .ask-bird').getBoundingClientRect(); return [x.left + x.width / 2, x.top + 60]; }); await p.touchscreen.tap(...r); await wait(150); l.push([o.m, (await mood()).m]); }
    check('B7y tapped up there: it does another thing', l.every(([a, b]) => ['tickle', 'happy', 'rasp', 'sneeze', 'laugh', 'stand'].includes(b)) && l[0][1] !== l[1][1], l);
    check('B7z the card itself is still tapped: a question below it is asked', (await ask('who has to pay')).head.length > 5);
});
await step('B7t the small one on top plays too (owner, 1 Jan 2027)', async () => {
    await closeSheets(); await app(() => window.boreBillApp.switchTab('tab-home', false, false)); await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    const at = () => app(() => { const b = document.getElementById('headerDashboardBtn'); const i = b.querySelector('.ask-face'); const r = i.getBoundingClientRect(); return { t: b.dataset.trick || '', play: i.classList.contains('is-play'), ok: i.complete && i.naturalWidth, l: Math.round(r.left), r: Math.round(innerWidth - r.right) }; });
    const seen = new Map(); for (let i = 0; i < 420 && seen.size < 2; i++) { await wait(200); const o = await at(); if (o.t && o.play && o.ok) seen.set(o.t, o); }
    check('B7t it plays by itself on the button, each time another thing', seen.size === 2 && [...seen.values()].every((o) => o.ok === 164 && o.l >= 0), [...seen]);
    let o = await at(); for (let i = 0; i < 60 && o.play; i++) { await wait(200); o = await at(); } check('B7u afterwards it stands there as always', !o.play && !!o.ok && !o.t, o);
    await app(() => document.getElementById('headerDashboardBtn').click()); for (let i = 0; i < 30 && !await app(() => !!document.querySelector('.ask-sheet')); i++) await wait(200); check('B7v a tap opens Ask DrillRig', await app(() => !!document.querySelector('.ask-sheet'))); await closeSheets();
});
await step('B8 its visit on Home', async () => {
    await closeSheets(); await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    for (let i = 0; i < 60 && !await app(() => !!window.boreBillApp.chittuVisit); i++) await wait(200); // it is fetched some seconds after the start
    await app(() => window.boreBillApp.switchTab('tab-home', false, false)); await wait(500);
    const said = []; const visit = async (w, hh) => { await p.setViewport({ width: w, height: hh, deviceScaleFactor: 1.5, isMobile: w < 1000, hasTouch: w < 1000 }); await wait(250); for (let i = 0; i < 60 && !await app(() => !!window.boreBillApp?.chittuVisit); i++) await wait(200); await closeSheets(); await app(() => { window.boreBillApp.switchTab('tab-home', false, false); window.boreBillApp.chittuVisit({ force: true }); }); for (let i = 0; i < 90 && !await app(() => !!document.querySelector('.cv-bubble:not([hidden])')); i++) { await wait(120); if (i % 8 === 7 && !await app(() => !!document.getElementById('chittuVisit'))) { await closeSheets(); await app(() => { window.boreBillApp.chittuVisit({ force: true }); }); } } /* the popups of the start go first */ await wait(250); };
    for (const [w, hh] of [[360, 740], [411, 860], [430, 932], [1366, 800]]) {
        await visit(w, hh);
        const v = await app(() => { const r = (s) => document.querySelector(s)?.getBoundingClientRect(); const b = r('.cv-bubble'); if (!b) return { none: true }; const n = document.querySelector('.bottom-nav').getBoundingClientRect(); const plus = [...document.querySelectorAll('.bottom-nav *')].map((e) => e.getBoundingClientRect()).filter((e) => e.width && n.top > innerHeight / 2).reduce((t, e) => Math.min(t, e.top), 1e9); return { side: document.documentElement.scrollWidth - innerWidth, right: innerWidth - b.right, over: b.bottom - plus, x: r('.cv-x').width, xh: r('.cv-x').height, say: r('.cv-say').height, text: document.querySelector('.cv-t').innerText }; });
        check(`B8 ${w}: inside, above the bar, big enough to tap`, !v.none && v.side <= 0 && v.right >= 0 && v.over <= 0 && v.x >= 44 && v.xh >= 44 && v.say >= 44 && !/undefined|NaN/.test(v.text), v); await shot(`b8_${w}`);
        said.push(v.text); check(`B8b ${w}: not what Home shows already`, !/bores? tomorrow|pipes short/i.test(v.text), v.text);
        if (w !== 1366) { await app(() => document.querySelector('.cv-x').click()); await wait(1700); check(`B8c ${w}: ✕ and it is gone, back on its button`, await app(() => !document.getElementById('chittuVisit') && !document.querySelector('#headerDashboardBtn.is-out'))); }
    }
    await app(() => window.boreBillApp.switchTab('tab-history', false, false)); await wait(800); check('B8d another page: it goes at once', await app(() => !document.getElementById('chittuVisit')));
    check('B8d2 another thing each time, real numbers in it', new Set(said).size === said.length && said.some((t) => /\d/.test(t)), said);
    check('B8e it does not come by itself so soon', (await app(() => window.boreBillApp.chittuVisit())) === false);
    await app(() => window.boreBillApp.switchTab('tab-home', false, false)); await wait(400); await visit(411, 860); await app(() => document.querySelector('.cv-say').click()); await wait(1500);
    check('B8f a tap: the answer or its page', await app(() => !!document.querySelector('.tt-sheet, .modal.active, .modal.show')), await app(() => document.body.className)); await shot('b8_tap'); await closeSheets();
    check('B8g nothing left behind', await app(() => !document.getElementById('chittuVisit') && !document.querySelector('.tt-sheet')));
    await open(); await app(() => document.querySelector('.ask-headface').click()); await wait(400); const s = await app(() => { const x = document.getElementById('askVisits'); x?.click(); return [!!x, JSON.parse(localStorage.getItem('drillrig_ask')).visit?.off]; }); check('B8h it can be switched off', s[0] && s[1] === true, s); await closeSheets();
});
await step('B9 a manager and a driver: only what is theirs', async () => {
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await askCompany(h, { role: 'manager' }); await open(); const no = [];
    for (const q of ['profit this month', 'rig 2 profit', 'why is the profit less', 'emi to pay', 'who should i pay']) { const a = await ask(q); if (!/Only the owner sees this/.test(a.head) || /₹/.test(a.text)) no.push([q, a.text]); }
    check('B9 the owner\'s money is not said to a manager', !no.length, no);
    let a = await ask('cash in hand'); check('B9b only his own cash', /^Cash with you/.test(a.head) && !/Ravi/.test(a.text), a.text); a = await ask('why is rig 2 less than rig 1'); check('B9c no spending in the comparison', !/Spent|Profit/.test(a.text), a.text);
    await closeSheets(); await askCompany(h, { role: 'driver' }); await open(); const bad = [];
    for (const q of ['profit this month', 'cash in hand', 'this month spent', 'salary to pay', 'diesel left', 'expense for a foot', 'agent commission', 'shop dues']) { const x = await ask(q); if (/₹/.test(x.text)) bad.push([q, x.text]); }
    check('B9d a driver sees none of these', !bad.length, bad);
});
await finish();
