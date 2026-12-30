// Expenses month by month and year by year (owner picked A + the year, 30 Dec 2026) in a real phone-sized browser.
//   Day | Month | Year, ‹ ›, all rigs together, where it went and its lines, a day and a month open with a tap,
//   Add expense from there, one person, a manager sees only their own, five widths, many names, big sums.
import { startHarness, wait } from './harness.mjs';
import { askCompany } from './ask-data.mjs';

const h = await startHarness('spendmonths');
const { p, OUT, check, app, step, finish, popupProblems, closeSheets } = h;
const text = () => app(() => document.getElementById('tab-expenses').innerText.replace(/\s+/g, ' '));
const tap = async (sel) => { const ok = await app((s) => { const b = document.querySelector(s); b?.click(); return Boolean(b); }, sel); await wait(250); return ok; };
const view = async (v) => { await app((v) => document.querySelector(`#tab-expenses input[name="caView"][value="${v}"]`).click(), v); await wait(250); };
const place = async (k) => { await tap('#caPlacePick'); await wait(150); await tap(`.tt-pick[data-key="${k}"]`); };
const bar = () => app(() => document.querySelector('#tab-expenses .ex-date-l').innerText.trim());
const big = () => app(() => [...document.querySelectorAll('#tab-expenses .ex-hero .ex-big')].map((x) => x.textContent));
const num = (t) => Number(t.replace(/[^\d−]/g, '').replace('−', '-'));
const shot = async (n) => { await app(() => window.scrollTo(0, 0)); await wait(150); await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: false }); };
const pad = (n) => String(n).padStart(2, '0');
const now = new Date(); const Y = now.getFullYear(); const M = now.getMonth() + 1;
const ym = (back) => { const at = Y * 12 + M - 1 - back; return `${Math.floor(at / 12)}-${pad((at % 12) + 1)}`; };
const NAME = (m) => new Date(`${m}-01T00:00:00`).toLocaleString('en-IN', { month: 'long' });

const fill = async (role = 'owner', perms = {}) => {
    const { rigs } = await askCompany(h, { role, perms });
    const cats = [['food', 'Food'], ['tea', 'Tea'], ['spares', 'Spares'], ['toll', 'Toll'], ['puncture', 'Puncture'], ['welding', 'Welding'], ['grease', 'Grease'], ['petrol', 'Petrol'], ['hose', 'Hose'], ['bolts', 'Bolts, nuts']];
    const more = [];
    for (let back = 0; back < 15; back += 1) for (let i = 0; i < 14; i += 1) {
        const [category, categoryLabel] = cats[(i + back) % cats.length]; const at = `${ym(back)}-01T06:00:00Z`; const who = i % 4 ? { id: 'u-own', name: 'Mani' } : { id: 'u-mgr', name: 'Senthil' };
        more.push({ id: `m${back}_${i}`, type: 'expense', category, categoryLabel, amount: 200 + ((i * 37 + back * 91) % 23) * 100, paidBy: i % 3 ? 'cash' : 'upi', holderId: who.id, holderName: who.name, by: who, rigId: i % 5 === 4 ? null : rigs[i % 2].id, date: `${ym(back)}-01`, createdAt: at, updatedAt: at });
    }
    await app((more) => { const l = (window.boreBillApp.loadFromStorage('borebill_cash') || []); window.boreBillApp.saveToStorage('borebill_cash', [...l, ...more]); }, more);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(700);
    await app(() => document.querySelector('.b-nav-item[data-tab="tab-expenses"]').click()); await wait(400);
    return rigs;
};
/** The same sum, counted by the test itself. */
const sum = (f) => app((f) => window.boreBillApp.loadFromStorage('borebill_cash').filter((e) => !e.deleted && ['expense', 'diesel', 'advance', 'wage'].includes(e.type) && e.date.startsWith(f.at) && (!f.rig || e.rigId === f.rig) && (!f.who || e.holderId === f.who)).reduce((t, e) => t + (Number(e.amount) || 0), 0), f);
let rigs = [];

await step('A the month', async () => {
    rigs = await fill();
    check('A1 the page opens on Day, as before', /Today · /.test(await text()) && await app(() => document.querySelector('input[name="caView"]:checked').value) === 'day');
    await view('month');
    check('A2 the month is named with its year', (await bar()) === `${NAME(ym(0))} ${Y}`, await bar());
    const rig = await app(() => window.boreBillApp && document.querySelector('#caPlacePick strong').textContent);
    await place('all');
    const [all, before] = await big();
    check('A3 all rigs together: the sum is right', num(all) === await sum({ at: ym(0) }), [all, rig]);
    check('A4 beside it the month before', num(before) > 0 && num(before) <= await sum({ at: ym(1) }) && (await text()).includes(NAME(ym(1))), before);
    const t = await text(); check('A5 where it went, and every day', /Where it went/i.test(t) && /Day by day/i.test(t) && /the most in one day/.test(t), t.slice(0, 300));
    await shot('month'); await app(() => window.scrollTo(0, 700)); await wait(150); await p.screenshot({ path: `${OUT}/month-low.png` });
    await place(rigs[0].id); check('A6 one rig', num((await big())[0]) === await sum({ at: ym(0), rig: rigs[0].id }), await big());
    await tap('#tab-expenses .ex-date .tt-icon-btn'); check('A7 ‹ goes to the month before', (await bar()).startsWith(NAME(ym(1))) && num((await big())[0]) === await sum({ at: ym(1), rig: rigs[0].id }), await bar());
    await app(() => [...document.querySelectorAll('#tab-expenses .ex-date .tt-icon-btn')].pop().click()); await wait(200);
    check('A8 no month after this one', await app(() => [...document.querySelectorAll('#tab-expenses .ex-date .tt-icon-btn')].pop().disabled));
});
await step('B a thing, a day', async () => {
    await place('all'); const head = await app(() => { const b = document.querySelector('.ex-w'); return { name: b.querySelector('strong').textContent, sum: b.querySelector('b').textContent }; });
    await tap('.ex-w'); const lines = await app(() => ({ n: document.querySelectorAll('.tt-sheet .ex-ln').length, t: document.querySelector('.tt-sheet').innerText.replace(/\s+/g, ' ') }));
    check('B1 a tap on it shows its lines and the same sum', lines.n > 0 && lines.t.includes(head.name) && lines.t.includes(head.sum), [head, lines.t.slice(0, 200)]);
    const pr = await popupProblems('thing'); check('B2 the popup is clean', !pr.length, pr); await p.screenshot({ path: `${OUT}/thing.png` });
    await tap('.tt-sheet .ex-ln'); check('B3 a line opens its day', await app(() => document.querySelector('input[name="caView"]:checked').value) === 'day' && !(await app(() => document.querySelector('.tt-sheet'))));
    await view('month'); await app((d) => document.querySelector(`.ex-d[data-day="${d}"]`).click(), `${ym(0)}-01`); await wait(150);
    const say = await app(() => document.querySelector('.ex-dayline').innerText.replace(/\s+/g, ' ')); check('B4 a tap on a day tells its sum first', say.startsWith(`1 ${NAME(ym(0))}`) && /₹/.test(say), say);
    await tap('.ex-dayline'); check('B5 and opens it', /1 [A-Z][a-z]{2}|Today|Yesterday/.test(await bar()) && num((await big())[0]) > 0, [await bar(), await big()]);
});
await step('C the year', async () => {
    await view('month'); await place('all'); await tap('#tab-expenses button.ex-date-l');
    check('C1 a tap on the month opens its year', (await bar()) === String(Y));
    const rows = await app(() => [...document.querySelectorAll('.ex-w.is-month')].map((b) => [b.dataset.month, b.querySelector('b').textContent]));
    check('C2 every month, the latest first, adds up to the year', rows.length >= M && rows[0][0] === ym(0) && rows.reduce((t, r) => t + num(r[1]), 0) === num((await big())[0]) && num((await big())[0]) === await sum({ at: String(Y) }), [rows, await big()]);
    await shot('year'); await app(() => document.querySelector('.ex-w.is-month').scrollIntoView({ block: 'center' })); await wait(150); await p.screenshot({ path: `${OUT}/year-low.png` });
    await app((m) => document.querySelector(`.ex-w[data-month="${m}"]`)?.click(), rows[rows.length - 1][0]); await wait(250); check('C3 a month opens from there', (await bar()) === `${NAME(rows[rows.length - 1][0])} ${Y}`, await bar());
    await view('year'); await tap('#tab-expenses .ex-date .tt-icon-btn'); check('C4 the year before', (await bar()) === String(Y - 1) && num((await big())[0]) === await sum({ at: String(Y - 1) }), [await bar(), await big()]);
    check('C5 nothing older: ‹ stops', M > 3 ? await app(() => document.querySelector('#tab-expenses .ex-date .tt-icon-btn').disabled) : true);
});
await step('D add from the month, one person, back to Day', async () => {
    await view('month'); await app(() => { while (true) { const b = [...document.querySelectorAll('#tab-expenses .ex-date .tt-icon-btn')].pop(); if (b.disabled) break; b.click(); } }); await wait(200);
    await place(rigs[0].id); const was = num((await big())[0]);
    await tap('.ex-add'); await wait(300); for (const k of ['7', '0', '0']) await app((k) => [...document.querySelectorAll('.ap-key')].find((b) => b.textContent.trim() === k).click(), k);
    await app(() => [...document.querySelectorAll('.is-exadd .ex-t')].find((b) => b.textContent.trim() === 'Toll').click()); await wait(400); await closeSheets(); await wait(250);
    check('D1 Add expense works here and the month counts it', num((await big())[0]) === was + 700 && await app(() => document.querySelector('input[name="caView"]:checked').value) === 'month', [was, await big()]);
    const saved = await app(() => window.boreBillApp.loadFromStorage('borebill_cash').filter((e) => e.amount === 700 && e.category === 'toll').pop()?.date); check('D2 it is saved for today', saved === `${Y}-${pad(M)}-${pad(now.getDate())}`, saved);
    await place('all'); const ravi = async (name) => { await tap('#caWhoPick'); await app((n) => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.tt-pick')].find((b) => b.textContent.includes(n)).click(), name); await wait(200); };
    await ravi('Senthil'); check('D3 one person: only what they paid', num((await big())[0]) === await sum({ at: ym(0), who: 'u-mgr' }), await big()); await ravi('Everyone');
    await view('day'); check('D4 Day is as it was, with a real rig', /Today · |Yesterday · /.test(await text()) && (await app(() => document.querySelector('#caPlacePick strong').textContent)) !== 'All rigs');
});
await step('E sizes and big sums', async () => {
    await app((m) => { const l = window.boreBillApp.loadFromStorage('borebill_cash'); l.push({ ...l[0], id: 'huge', type: 'expense', category: 'x', categoryLabel: 'A very long name of an expense typed by hand', amount: 9876543, date: `${m}-01`, holderId: 'u-own' }); window.boreBillApp.saveToStorage('borebill_cash', l); }, ym(0));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(700); await app(() => window.boreBillApp.openExpenses({ view: 'month' })); await wait(300);
    check('E0 opened from outside: this month, all rigs', (await bar()).startsWith(NAME(ym(0))) && (await app(() => document.querySelector('#caPlacePick strong').textContent)) === 'All rigs');
    for (const [w, hh] of [[360, 740], [411, 860], [430, 932], [844, 390], [1366, 800]]) for (const v of ['month', 'year']) {
        await p.setViewport({ width: w, height: hh, deviceScaleFactor: 1.5, isMobile: w < 1000, hasTouch: w < 1000 }); await wait(150); if (!(await app(() => document.querySelector('#tab-expenses.active .ex-page > *')))) { await wait(800); await app(() => window.boreBillApp.openExpenses({ view: 'month' })); await wait(300); } await view(v); await wait(150);
        const bad = await app(() => { const out = []; if (document.documentElement.scrollWidth > innerWidth + 1) out.push('side'); for (const e of document.querySelectorAll('#tab-expenses .ex-big, #tab-expenses .ex-w strong, #tab-expenses .ex-w b, #tab-expenses .ex-hero small, #tab-expenses .ex-hero span, #tab-expenses .ex-date-l span')) { const b = e.closest('.ex-hero > *, .ex-w, .ex-date-l').getBoundingClientRect(); const r = e.getBoundingClientRect(); if (r.right > b.right + 1 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') out.push(e.textContent); } return out; });
        check(`E ${w} ${v}`, !bad.length, bad); await shot(`w${w}_${v}`);
    }
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
});
await step('F a manager sees only their own lines', async () => {
    rigs = await fill('manager'); await view('month'); const t = await text(); const [all] = await big();
    const mine = await app(() => JSON.parse(localStorage.getItem('drillrig_access_v1') || '{}').userId);
    check('F1 their own sum, no names of others', num(all) === await sum({ at: ym(0), who: mine, rig: rigs[0].id }) && !/Everyone/.test(t), [all, mine, t.slice(0, 200)]);
    await shot('manager');
});
await finish();
