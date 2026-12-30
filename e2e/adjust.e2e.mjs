// Adjust (owner, 29 Dec 2026): one popup when the app says one number and the rig has another. Diesel tank, casing
// pipes, other items, feet of a hammer, cash with a manager: what is saved, why, Undo, for the owner, a manager and a
// view-only person. And the bottom bar, look E: the round cut, the green dot, nothing hidden behind New Bill.
import { startHarness, wait } from './harness.mjs';
import { RIGS, accessOf, lists, seed, readLists, managerLists, dayBefore as D, tools } from './tenrigs-data.mjs';

const h = await startHarness('adjust');
const { p, app, check, step, freshCompany, finish, openTile, closeSheets } = h;
const { top, tap, typeIn, shot, fits } = tools(h, wait);
await p.setViewport({ width: 360, height: 780, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
await freshCompany();

const all = lists();
for (const k of ['workers', 'attendance', 'cash', 'bills', 'vehicles', 'tools', 'stock']) all[k] = all[k].filter((x) => x.rigId === RIGS[0].id || x.rigId === RIGS[1].id);
all.bills = all.bills.filter((b) => b.billDate < D(1)); // no bore after the fill of yesterday
all.cash.push({ id: 'df1', type: 'diesel', litres: 300, rate: 92, amount: 27600, paidBy: 'upi', date: D(1), vehicleId: 'vr0', bunk: 'IOC', rigId: RIGS[0].id, holderId: 'u-own', holderName: 'Mani', createdAt: `${D(1)}T23:00:00Z` });
all.stock.push({ id: 'cap', type: 'item', kind: 'opening', key: 'end cap', name: 'End cap', unit: 'nos', qty: 15, day: D(5), rigId: RIGS[0].id, createdAt: `${D(5)}T00:00:00Z` });
await seed(p, app, all, accessOf('owner', RIGS.slice(0, 2)), wait);

const says = () => top((s) => ({ was: s.querySelector('.adj-two strong').innerText, real: s.querySelector('.adj-in').value, df: s.querySelector('.adj-df').innerText, save: s.querySelector('.adj-save').innerText, off: s.querySelector('.adj-save').disabled, ok: s.querySelector('.adj-ok:not([hidden]) span')?.innerText || '' }));
const why = (t) => top((s, t) => [...s.querySelectorAll('.adj-why button')].find((b) => b.textContent === t).click(), t);
const save = async () => { await top((s) => s.querySelector('.adj-save').click()); await wait(350); return says(); };
const undo = async () => { await top((s) => s.querySelector('.adj-ok button').click()); await wait(350); return says(); };
const close = async () => { await top((s) => s.querySelector('.is-close').click()); await wait(350); };
const stockCard = async (re) => { await closeSheets(); await openTile('Stock'); await tap(re); };

await step('AD1 diesel tank', async () => {
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await tap(/^Diesel/); await top((s) => s.querySelector('.df-trow[data-veh="vr0"]')?.click()); await wait(350);
    await tap(/^Adjust$/);
    const a = await says();
    check('AD1a starts with what the app says, nothing to save yet', a.was === '300 L' && a.real === '300' && a.off && /Same as the app/.test(a.df), a);
    await typeIn('.adj-in', '120');
    const b = await says();
    check('AD1b 180 L less; it asks why first', b.df === '180 L less than the app says' && b.off && b.save === 'Choose why', b);
    await why('Leak or spill'); await shot('diesel'); await fits('Adjust diesel');
    const c = await save();
    check('AD1c saved with why, and Undo is there', c.ok === 'Saved: 300 L → 120 L. Leak or spill. Today, by you.' && c.was === '120 L', c);
    await shot('diesel-saved');
    const l = await readLists(app); const r = l.vehicles.find((v) => v.id === 'vr0').tankReads.at(-1);
    check('AD1d kept: what the app said, why, who', r.litres === 120 && r.was === 300 && r.why === 'Leak or spill' && r.by?.name === 'Mani', r);
    check('AD1e no expense changed', JSON.stringify(l.cash) === JSON.stringify(all.cash), l.cash.length);
    const u = await undo();
    check('AD1f Undo: 300 L again', u.was === '300 L' && !u.ok && !(await readLists(app)).vehicles.find((v) => v.id === 'vr0').tankReads.length, u);
    await typeIn('.adj-in', '900'); await why('Not sure'); await top((s) => s.querySelector('.adj-save').click()); await wait(250);
    check('AD1g more than the tank holds is refused', /The tank holds 400 L/.test(await top((s) => s.innerText)), await says());
    await typeIn('.adj-in', '120'); await why('Taken out'); await typeIn('#adjTankNote', 'for Rig 2'); await save(); await close();
    const t = await top((s) => s.innerText);
    check('AD1h the tank page: about 120 L, and the line ADJUSTED with why', /about 120 L/.test(t) && /ADJUSTED/.test(t) && /300 L → 120 L/.test(t) && /Taken out: for Rig 2/.test(t), t.slice(0, 700));
    await shot('tank-page');
});

await step('AD2 pipes: 7", 10", in feet', async () => {
    await stockCard(/^Casing pipes 7/);
    const start = await top((s) => s.querySelector('.ps-box strong').innerText);
    check('AD2a one Adjust, no Count again / Adjustment', await top((s) => { const t = [...s.querySelectorAll('.ps-act-t')].map((x) => x.innerText).join('|'); return t === 'Purchase|Adjust'; }), start);
    await shot('pipes-page');
    await tap(/^Adjust/);
    const a = await says(); const n = parseInt(a.real, 10);
    await top((s) => { const b = [...s.querySelectorAll('.adj-pm button')]; b[0].click(); b[0].click(); }); await why('Cut or damaged');
    const b = await says();
    check('AD2b − − takes 2 pipes', b.real === String(Math.max(0, n - 2)) && /2 pipes less/.test(b.df), { a, b });
    await shot('pipes'); await fits('Adjust pipes');
    await save();
    await top((s) => s.querySelector('[data-size="casing2"]').click()); await wait(150);
    const c = await says();
    check('AD2c 10" has its own number and no old "Saved"', c.was.startsWith('40 pipes') && !c.ok, c);
    await tap(/^Type in feet$/); await typeIn('.adj-in', '790'); await why('Cut or damaged');
    const d = await says();
    check('AD2d in feet: a piece of 10 ft', d.was === '800 ft' && d.df === '10 ft less than the app says' && d.save === 'Save 790 ft', d);
    await save(); await close();
    const l = (await readLists(app)).stock.filter((e) => e.fix);
    check('AD2e two entries, −40 ft of 7" and −10 ft of 10"', l.length === 2 && l.some((e) => e.casing1Ft === -40 && !e.casing2Ft) && l.some((e) => e.casing2Ft === -10 && !e.casing1Ft) && l.every((e) => e.type === 'adjust' && e.rigId), l);
    const t = await top((s) => s.innerText);
    check('AD2f the entry says Adjusted and why', /Adjusted · /.test(t) && /Cut or damaged/.test(t) && /-2 pipes · -40 ft/.test(t), t.slice(0, 900));
});

await step('AD3 other item', async () => {
    await stockCard(/^Other items/); await top((s) => s.querySelector('.oi-row').click()); await wait(300);
    await tap(/^Adjust$/); await typeIn('.adj-in', '12'); await why('Lost'); await save();
    const u = await says();
    check('AD3 End cap 15 → 12', /15 → 12\b|15 .* → 12/.test(u.ok), u);
    await shot('item'); await close();
});

await step('AD4 a hammer that ran before the app', async () => {
    await stockCard(/^Hammers/); await top((s) => [...s.querySelectorAll('.tt-item .tt-row')].find((x) => /Mission/.test(x.innerText)).click()); await wait(350);
    const before = await top((s) => s.querySelector('.tl-feet strong').innerText);
    await fits('Hammers, one open'); await shot('hammer-row');
    await top((s) => s.querySelector('.tl-adjust').click()); await wait(350);
    const a = await says(); const was = Number(a.real);
    await typeIn('.adj-in', String(was + 4000)); await why('Used before the app'); await shot('hammer');
    const b = await save();
    check('AD4a 4,000 ft more', b.ok.includes('Used before the app') && Number(b.real) === was + 4000, { before, a, b });
    await close();
    check('AD4b the hammer shows it', (await top((s) => s.innerText.replace(/\s+/g, ' '))).includes(`${(was + 4000).toLocaleString('en-IN')} ft run of 10,000 ft`), await top((s) => s.innerText.slice(0, 600)));
    const t = (await readLists(app)).tools.find((x) => x.feetFix?.length);
    check('AD4c kept on the tool', t?.feetFix[0].ft === 4000 && t.feetFix[0].why === 'Used before the app', t?.feetFix);
});

await step('AD5 cash with a manager', async () => {
    await closeSheets();
    await app((r) => window.boreBillApp.openExpenses({ rigId: r }), RIGS[0].id); await wait(400);
    await app(() => document.querySelector('.ex-book').click()); await wait(350);
    if (!await tap(/^Venkatasubramanian/, 'label')) { await top((s) => s.querySelector('#caBookWhoPick, [id^="caBookWho"]').click()); await wait(300); await top((s) => [...s.querySelectorAll('.tt-pick')].find((x) => /Venkat/.test(x.innerText)).click()); await wait(350); }
    await tap(/^Adjust cash$/);
    const a = await says();
    check('AD5a cash with them: 30,000 − 1,000', a.was === '₹29,000' && /Adjust cash with Venkat/.test(await top((s) => s.innerText)), a);
    await typeIn('.adj-in', '27500'); await why('Short'); await shot('cash'); await fits('Adjust cash');
    const b = await save();
    check('AD5b saved', b.ok === 'Saved: ₹29,000 → ₹27,500. Short. Today, by you.' && b.was === '₹27,500', b);
    const e = (await readLists(app)).cash.find((x) => x.fix);
    check('AD5c one line, not an expense, nothing waits for Received', e.type === 'handover' && e.amount === 1500 && !!e.receivedAt && e.holderId === 'u-m0' && e.rigId === RIGS[0].id, e);
    await close();
    const t = await top((s) => s.innerText.replace(/\s+/g, ' '));
    check('AD5d the day book: a line of its own, not in Spent, and 27,500 tonight', /− Spent .*?− ₹0 Adjusted Counted and put right − ₹1,500/.test(t) && /Cash adjusted · Short/.test(t) && /₹29,000 → ₹27,500/.test(t) && /− ₹1,500/.test(t) && /₹27,500/.test(t), t.slice(0, 700));
    await shot('daybook'); await fits('Day book');
    await close();
    const page = await app(() => document.querySelector('.ex-page').innerText.replace(/\s+/g, ' '));
    check('AD5e spent today is still 0', /Spent today ₹0/i.test(page) && /Cash adjusted · Short/.test(page), page.slice(0, 500));
    await shot('expenses');
});

await step('AD6 a manager: pipes yes, cash no, Undo without deleting', async () => {
    const mine = managerLists(all, RIGS[0].id);
    await seed(p, app, mine, accessOf('manager', [RIGS[0]], { userId: 'u-m0', userName: 'Venkat' }), wait);
    await app(() => window.boreBillApp.openStock()); await wait(400); await tap(/^Casing pipes 7/);
    await tap(/^Adjust/); const a = await says(); await top((s) => s.querySelector('.adj-pm button').click()); await why('Lost'); await save();
    const u = await undo();
    const l = (await readLists(app)).stock;
    check('AD6a Undo: the old count; the entry stays as 0', u.was === a.was && l.filter((e) => e.undone).length === 1 && l.find((e) => e.undone).casing1Ft === 0, { a, u });
    await close();
    check('AD6b it is not in the list', !/Adjusted · /.test(await top((s) => s.innerText)));
    await closeSheets();
    await app((r) => window.boreBillApp.openExpenses({ rigId: r }), RIGS[0].id); await wait(400);
    await app(() => document.querySelector('.ex-book').click()); await wait(350);
    check('AD6c no Adjust cash for a manager', !(await top((s) => /Adjust cash/.test(s.innerText))));
    await closeSheets();
});

await step('AD7 view only: no Adjust anywhere', async () => {
    await seed(p, app, all, accessOf('viewer', RIGS.slice(0, 2), { userId: 'u-v', userName: 'Kumar', perms: { stock: true, expenses: true } }), wait);
    await app(() => window.boreBillApp.openStock()); await wait(400);
    const seen = () => top((s) => [...s.querySelectorAll('button')].filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden' && /^\s*Adjust/.test(b.innerText)).length);
    await tap(/^Casing pipes 7/); const a = await seen(); await close();
    await tap(/^Diesel/); await top((s) => s.querySelector('.df-trow')?.click()); await wait(300); const b = await seen();
    check('AD7 none', a === 0 && b === 0, { a, b });
    await closeSheets();
});

await step('AD8 the bar', async () => {
    await seed(p, app, all, accessOf('owner', RIGS.slice(0, 2)), wait);
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(200);
        for (const t of ['tab-home', 'tab-history', 'tab-expenses', 'tab-brand', 'tab-bill']) {
            await app((t) => document.querySelector(`.b-nav-item[data-tab="${t}"]`).click(), t); await wait(650);
            const s = await app((t) => {
                const bar = document.querySelector('.bottom-nav').getBoundingClientRect(); const on = document.querySelector(`.b-nav-item[data-tab="${t}"]`); const o = on.getBoundingClientRect();
                const dot = document.querySelector('.nav-dot'); const d = dot.getBoundingClientRect(); const fab = document.querySelector('.b-nav-fab .b-nav-icon').getBoundingClientRect();
                const lab = [...document.querySelectorAll('.b-nav-label')].map((x) => x.getBoundingClientRect());
                return { active: on.classList.contains('active'), off: Math.abs(d.left + 2.5 - (o.left + o.width / 2)), show: getComputedStyle(dot).opacity, in: d.bottom <= bar.bottom && lab.every((l) => l.bottom <= d.top + 1), fab: [Math.round(fab.width), Math.abs(fab.left + fab.width / 2 - innerWidth / 2) < 1], bottom: Math.round(bar.bottom) === innerHeight, wide: document.documentElement.scrollWidth <= innerWidth };
            }, t);
            check(`AD8 ${w} ${t}`, s.active && s.off < 1 && s.show === (t === 'tab-bill' ? '0' : '1') && s.in && s.fab[0] === 58 && s.fab[1] && s.bottom && s.wide, s);
            await p.screenshot({ path: `${h.OUT}/bar-${w}-${t}.png`, clip: { x: 0, y: 560, width: w, height: 240, scale: 1 }, captureBeyondViewport: false });
        }
    }
    await app(() => window.boreBillApp.switchTab('tab-expenses')); await app(() => window.boreBillApp.showToast('Saved')); await wait(500);
    const o = await app(() => { const f = document.querySelector('.b-nav-fab .b-nav-icon').getBoundingClientRect(); return { toast: Math.round(document.querySelector('.toast-container').getBoundingClientRect().bottom), add: Math.round(document.querySelector('.ex-add').getBoundingClientRect().bottom), fab: Math.round(f.top) }; });
    check('AD8z a message and Add expense stay above New Bill', o.toast <= o.fab && o.add <= o.fab, o);
    await p.screenshot({ path: `${h.OUT}/bar-expenses.png` });
});
await finish();
