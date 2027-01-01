// Menu › Reports and the dealer kinds (owner, 23 Dec 2026, canvas "Dealers and reports") in a phone-sized
// browser: every report opens with its total, dates / rig / dealer change it, Excel and PDF are saved,
// a manager and an office person see only their reports; diesel on credit → the bunk → Pay dealer;
// kinds, Last used / Others, hide and show again; 5,000 bills do not hang the phone.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/reports.e2e.mjs                             (in another)
import fs from 'node:fs';
import { startHarness, wait } from './harness.mjs';

const { p, OUT, DL, check, app, step, freshCompany, finish, popupProblems } = await startHarness('reports');
const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
const day = (back) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const R1 = '00000000-0000-4000-8000-00000000cc01';
const R2 = '00000000-0000-4000-8000-00000000cc02';

async function seed(role = 'owner', { perms = {}, many = 0, oneRig = false } = {}) {
    await app((role, R1, R2, perms, oneRig) => {
        const rigs = [{ id: R1, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false }, { id: R2, name: 'Rig 2', bill_prefix: 'SR', active: true, archived: false }].slice(0, oneRig ? 1 : 2);
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms, rigs, companies: [], invites: [], currentRigId: R1, updatedAt: Date.now() }));
    }, role, R1, R2, perms, oneRig);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(700);
    await app((d, R1, R2, many) => {
        const a = window.boreBillApp;
        const bill = (id, day, total, paid, rigId, x = {}) => ({ id, billNo: id, billDate: day, createdAt: `${day}T10:00:00Z`, custName: 'Ravi Kumar', custPhone: '9842700001', custLocation: 'Omalur', custDistrict: 'Salem', rigId,
            snapshot: { docType: 'INVOICE', grandTotal: total, totalDepth: 450, pvc7Length: 0, pvc10Length: 0, billItems: [] }, payments: paid ? [{ id: `p${id}`, date: day, amount: paid, mode: 'UPI' }] : [], ...x });
        a.history = [bill('SM-1', d[0], 90000, 40000, R1, { custName: 'முருகன் Traders', work: { compStart: 100, compEnd: 105, operatorId: 'w1', bits: [] } }), bill('SM-2', d[40], 60000, 60000, R1), bill('SR-1', d[0], 50000, 0, R2),
            ...Array.from({ length: many }, (_, i) => bill(`SM-${i + 10}`, d[i % 41], 50000 + i, i % 3 ? 50000 + i : 0, R1))];
        a.saveToStorage('borebill_history', a.history);
        a.saveToStorage('borebill_tools', [{ id: 't1', tool: 'bit', code: 'KB-1', brand: 'Mission', from: 'Salem Drilling Tools', status: 'active', rigId: R1, purchasedOn: d[5], price: 9200, payLater: true, buyId: 'b1' }]);
        a.saveToStorage('borebill_stock', [{ id: 's1', type: 'purchase', dealer: 'Sri Balaji Pipes', date: d[2], casing1Pipes: 40, amount: 52000, payLater: true, rigId: R1, createdAt: `${d[2]}T10:00:00Z` }, { id: 's2', type: 'purchase', dealer: 'Kaveri PVC', date: d[30], casing1Pipes: 10, amount: 13000, rigId: R1, createdAt: `${d[30]}T10:00:00Z` }]);
        a.saveToStorage('borebill_cash', [{ id: 'c1', type: 'expense', category: 'food', categoryLabel: 'Food', amount: 800, date: d[0], paidBy: 'cash', holderId: 'u1', holderName: 'Mani', rigId: R1 }, { id: 'c2', type: 'advance', workerId: 'w1', workerName: 'Kumar', amount: 2000, date: d[0], paidBy: 'cash', holderId: 'u1', holderName: 'Mani', rigId: R1 }]);
        a.saveToStorage('borebill_workers', [{ id: 'w1', name: 'Kumar', type: 'operator', wages: [{ from: '2020-01-01', perDay: 900 }], rigId: R1, status: 'active' }]);
        a.saveToStorage('borebill_attendance', [{ id: `att_w1_${d[0]}`, workerId: 'w1', date: d[0], status: 'present', rigId: R1 }]);
        a.saveToStorage('borebill_dealers', []);
        a.switchTab('tab-brand');
    }, Array.from({ length: 41 }, (_, i) => day(i)), R1, R2, many);
    await wait(300);
}
// The popup's own words: a message in its row (toastPlace.js) is not part of the list.
const top = () => app(() => [...([...document.querySelectorAll('.tt-sheet')].pop()?.children || [])].filter((x) => x.id !== 'toastContainer').map((x) => x.innerText).join('\n'));
const inTop = (sel, re) => app((sel, src) => { const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll(sel)].find((x) => new RegExp(src).test(x.innerText.trim())); if (b) b.click(); return !!b; }, sel, re.source);
const closeAll = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
const report = async (key, opts) => { await closeAll(); await app((k, o) => { window.boreBillApp.openReport(k, o); }, key, opts); await wait(350); };
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const saved = async (ext) => { for (let i = 0; i < 60; i += 1) { const f = fs.readdirSync(DL).find((x) => x.endsWith(ext)); if (f) { await wait(150); const b = fs.readFileSync(`${DL}/${f}`); fs.renameSync(`${DL}/${f}`, `${OUT}/${f}`); return { f, b }; } await wait(250); } return null; };

await freshCompany();
await step('R0 new user: no Reports tile before the first bill', async () => {
    check('R0 no tile yet', !(await app(() => { window.boreBillApp.switchTab('tab-brand'); return [...document.querySelectorAll('.menu-tile strong')].some((x) => x.textContent === 'Reports'); })));
});
await step('R1 Menu › Reports: 9 reports, Full report first', async () => {
    await seed();
    check('R1a tile in the Menu', await app(() => { const t = [...document.querySelectorAll('.menu-tile')].find((x) => /^Reports/.test(x.innerText)); t?.click(); return !!t; }));
    await wait(400);
    const keys = await app(() => [...document.querySelectorAll('[data-report]')].map((x) => x.dataset.report));
    check('R1b all 9', keys.join() === 'full,gst,bills,payments,collect,expenses,dealers,staff,work', keys);
    check('R1c nothing overlaps', !(await popupProblems('list')).length, await popupProblems('list'));
    await shot('r1-list');
});
await step('R2 dates and rig change the total', async () => {
    await inTop('[data-report]', /^All bills/); await wait(400);
    let t = await top();
    check('R2a this month: two rigs added up', /₹1,40,000/.test(t) && /₹1,00,000/.test(t), t);
    await inTop('.tt-seg label', /^Rig 2$/); await wait(200);
    t = await top();
    check('R2b Rig 2 only', /₹50,000/.test(t) && !/₹1,40,000/.test(t), t);
    await inTop('.tt-seg label', /^All rigs$/);
    await inTop('.rx-chips button', /^3 months$/); await wait(200);
    check('R2c 3 months has the older bill', /₹2,00,000/.test(await top()), await top());
    await app(() => { const i = document.getElementById('rxFrom'); i.value = '2020-01-01'; i.dispatchEvent(new Event('change', { bubbles: true })); const o = document.getElementById('rxTo'); o.value = '2020-01-31'; o.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(200);
    check('R2d no bills in these dates: says so, buttons off', /Nothing in these dates/.test(await top()) && await app(() => [...document.querySelectorAll('.tt-sheet .lg-wide')].every((b) => b.disabled)));
    check('R2e Choose dates is marked', await app(() => document.querySelector('.rx-chips .is-on')?.dataset.p === 'dates'));
});
for (const w of [360, 411, 430]) {
    await step(`R3 ${w} px`, async () => {
        await p.setViewport({ width: w, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
        for (const k of ['expenses', 'dealers', 'staff']) {
            await report(k); const pr = await popupProblems(k);
            check(`R3 ${w} ${k}: nothing overlaps or sticks out`, !pr.length, pr);
            await shot(`r3-${k}-${w}`);
        }
    });
}
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
await step('R4 every report: Excel and PDF are saved', async () => {
    for (const k of ['full', 'bills', 'payments', 'collect', 'expenses', 'dealers', 'staff', 'work']) {
        await report(k);
        await inTop('button', /^Download$/);
        const x = await saved('.xlsx');
        check(`R4 ${k} Excel`, x && x.b.slice(0, 2).toString() === 'PK', x?.f);
        await inTop('.tt-seg label', /^PDF$/); await wait(100);
        await inTop('button', /^Download$/);
        const y = await saved('.pdf');
        check(`R4 ${k} PDF`, y && y.b.slice(0, 5).toString() === '%PDF-' && y.b.length > 10000, `${y?.f} ${await top()}`);
    }
});
await step('R5 one dealer: from the dealer page, whole year; Send on WhatsApp without a Share list saves the file', async () => {
    await closeAll(); await app(() => window.boreBillApp.openDealers()); await wait(400); await shot('d1-dealers');
    check('R5a last used on top', /Sri Balaji Pipes/.test(await app(() => document.querySelector('.lg-drow').innerText)));
    check('R5b kinds to tap', await app(() => [...document.querySelectorAll('.dk-chips button')].map((x) => x.innerText).join()) === 'All 3,Pipes 2,Bits 1');
    await inTop('.lg-drow', /Sri Balaji/); await wait(400); await shot('d3-dealer');
    check('R5c dealer page: nothing overlaps', !(await popupProblems('dealer')).length, await popupProblems('dealer'));
    await inTop('button', /^Download$/); await wait(400);
    const t = await top();
    check('R5d its report', /Sri Balaji Pipes/.test(t) && /₹52,000/.test(t), t);
    await inTop('button', /^Send on WhatsApp$/);
    const x = await saved('.xlsx');
    check('R5e file name has the dealer', /Dealers-Sri-Balaji-Pipes/.test(x?.f || ''), x?.f);
    check('R5f says attach it in WhatsApp', /attach it in WhatsApp/.test(await top()));
});
await step('D1 add a diesel bunk; diesel on credit; pay it; money counts once', async () => {
    await closeAll(); await app(() => window.boreBillApp.openDealers()); await wait(400);
    await inTop('button', /^Add dealer$/); await wait(400);
    await app(() => { const i = document.getElementById('dlName'); i.value = 'KP Bunk'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.dk-pick [data-kind=diesel]').click(); });
    await shot('d2-form');
    check('D1a form: nothing overlaps', !(await popupProblems('form')).length, await popupProblems('form'));
    await inTop('button', /^Save$/); await wait(500);
    check('D1b diesel bunk in the list with its kind', /KP Bunk[\s\S]*Diesel/.test(await top()), await top());
    await app((R1, d) => { const a = window.boreBillApp; a.saveToStorage('borebill_cash', [...a.loadFromStorage('borebill_cash', []), { id: 'dz', type: 'diesel', date: d, litres: 100, rate: 95, bunk: 'KP Bunk', amount: 0, dueAmount: 9500, payLater: true, rigId: R1, createdAt: new Date().toISOString() }]); window.dispatchEvent(new CustomEvent('drillrig:cash-changed')); }, R1, day(0)); await wait(400);
    check('D1c the bunk is owed ₹9,500', /₹9,500/.test(await app(() => [...document.querySelectorAll('.lg-drow')].find((x) => /KP Bunk/.test(x.innerText)).innerText)));
    await report('expenses'); check('D1d not spent yet, and the report says so', /₹2,800/.test(await top()) && /1 diesel bill on credit/.test(await top()), await top());
    await closeAll(); await app(() => window.boreBillApp.openDealers()); await wait(400); await inTop('.lg-drow', /KP Bunk/); await wait(400);
    await inTop('button', /^Pay dealer$/); await wait(400); await app(() => { const b = [...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.lg-wide'); b[b.length - 1].click(); }); await wait(500);
    check('D1e all paid', /all paid/i.test(await top()), await top());
    await report('expenses'); check('D1f spent once', /₹12,300/.test(await top()), await top());
});
await step('D2 hide and show again; a dealer with money to pay cannot be hidden', async () => {
    await closeAll(); await app(() => window.boreBillApp.openDealers()); await wait(400); await inTop('.lg-drow', /Sri Balaji/); await wait(300); await inTop('.dk-link', /Hide/); await wait(300);
    check('D2a owed: refused', /still have to pay/.test(await top()));
    await closeAll(); await app(() => window.boreBillApp.openDealers()); await wait(400); await inTop('.lg-drow', /Kaveri/); await wait(300); await inTop('.dk-link', /Hide/); await wait(500);
    const t = await top();
    await shot('d2-hidden'); check('D2b hidden', !/Kaveri/.test(t) && /Hidden dealers · 1/.test(t), t);
    await inTop('button', /^Hidden dealers/); await wait(200); await inTop('.lg-drow', /Kaveri/); await wait(300); await inTop('button', /^Show again$/); await wait(300);
    await closeAll(); await app(() => window.boreBillApp.openDealers()); await wait(400);
    check('D2c back', /Kaveri/.test(await top()) && !/Hidden dealers/.test(await top()));
});
await step('D3 buying pipes: pipe shops first, under heads', async () => {
    await closeAll(); await app(() => window.boreBillApp.openPurchase({ tab: 'pipes' })); await wait(500);
    await inTop('.pk-b.is-more', /All shops/); await wait(400); await shot('d4-picker');
    const g = await app(() => [...document.querySelectorAll('.tt-picks > *')].map((x) => x.innerText.split('\n')[0]));
    check('D3a Last used, then Others', g[0] === 'Last used' && g.includes('Others') && g.indexOf('Kaveri PVC') < g.indexOf('Others') && g.indexOf('KP Bunk') > g.indexOf('Others'), g);
});
await step('R6 roles: a manager, an office person with Stock only, a driver', async () => {
    const keys = async () => { await closeAll(); await app(() => { window.boreBillApp.openReports(); }); await wait(300); return app(() => [...document.querySelectorAll('[data-report]')].map((x) => x.dataset.report).join()); };
    await seed('manager'); const m = await keys(); check('R6a manager', /bills/.test(m) && /work/.test(m), m);
    await seed('office', { perms: { stock: true } }); const o = await keys(); check('R6b office, Stock only: no money report', o === '', o);
    await report('bills'); check('R6c and cannot open one', !(await app(() => !!document.querySelector('.tt-sheet .rx-chips'))));
    await seed('driver'); const dr = await keys(); check('R6d driver: Work log at most', dr === 'work' || dr === '', dr);
});
await step('R7 one rig: no rig question; 5,000 bills: quick, PDF says choose Excel', async () => {
    await seed('owner', { oneRig: true, many: 5000 });
    const t0 = Date.now(); await report('bills'); await inTop('.rx-chips button', /^3 months$/); const ms = Date.now() - t0;
    check('R7a no rig question', !/Which rig/.test(await top()));
    check('R7b opens and changes quickly', ms < 3000, `${ms} ms`);
    await inTop('.tt-seg label', /^PDF$/); await wait(100);
    check('R7c too many lines for a PDF', /too many for a PDF/.test(await top()), await top());
    await inTop('.tt-seg label', /^Excel$/); await inTop('button', /^Download$/);
    const x = await saved('.xlsx'); check('R7d Excel with all', x && x.b.length > 500000, x?.b.length);
    await report('collect'); await inTop('.tt-seg label', /^PDF$/); await wait(100); await inTop('button', /^Download$/);
    const y = await saved('.pdf'); check('R7e PDF', !!y, await top());
});
// The tests before this one must have made no error of their own.
await step('E0 nothing broke on the way', async () => { check('E0 list empty', !(await app(() => localStorage.getItem('drillrig_errors_wait'))), await app(() => localStorage.getItem('drillrig_errors_wait') || '')); });
await step('E1 app errors wait on the phone without names or numbers; no signal is not an error', async () => {
    await app(() => {
        localStorage.removeItem('drillrig_errors_wait');
        for (let i = 0; i < 3; i += 1) window.dispatchEvent(new ErrorEvent('error', { message: 'x', error: new TypeError(`Bad row "Ravi Kumar" 9842700001`) }));
        window.dispatchEvent(new ErrorEvent('error', { message: 'Failed to fetch', error: new TypeError('Failed to fetch') }));
        window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.' }));
    });
    const w = await app(() => JSON.parse(localStorage.getItem('drillrig_errors_wait') || '[]'));
    check('E1 one line, counted 3 times, clean', w.length === 1 && w[0].times === 3 && !/Ravi|98427/.test(JSON.stringify(w)) && w[0].page === 'brand' && w[0].os !== undefined, w);
    await app(() => localStorage.removeItem('drillrig_errors_wait'));
});
await finish();
