// View only (23 Dec 2026): a partner or auditor opens every page and finds nothing that adds, changes or deletes.
import { startHarness, wait } from './harness.mjs';
import { lists, accessOf, RIGS } from './tenrigs-data.mjs';

const { p, check, app, step, freshCompany, finish, closeSheets, popupProblems } = await startHarness('viewonly');
const rigs = RIGS.slice(0, 2);
const L = lists();
const ALL = { bills: true, reports: true, expenses: true, workers: true, stock: true };
const inRigs = (r) => !r.rigId || rigs.some((x) => x.id === r.rigId);

await freshCompany();
await app((x) => {
    const a = window.boreBillApp;
    for (const [k, v] of Object.entries(x)) a.saveToStorage(`borebill_${k}`, v);
}, {
    ...Object.fromEntries(['workers', 'attendance', 'cash', 'vehicles', 'tools', 'stock'].map((k) => [k, L[k].filter(inRigs)])),
    history: L.bills.filter(inRigs),
    customers: [{ id: 'c1', name: 'Ravi', phone: '+91 98427 12341', village: 'Namakkal' }],
    dealers: [{ id: 'd1', name: 'KRS Tools', phone: '9842712345' }]
});
await wait(900);
async function as(perms, list = rigs) {
    await app((a) => localStorage.setItem('drillrig_access_v1', JSON.stringify(a)), accessOf('viewer', list, { userId: 'u-v', userName: 'Kumar', perms }));
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(900);
}
const go = async (t) => { await closeSheets(); await app((t) => window.boreBillApp.switchTab(t, false, false), t); await wait(350); };
const tiles = async () => { await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(300); return app(() => [...document.querySelectorAll('#menuTiles .menu-tile strong')].map((x) => x.textContent)); }; // the tiles are drawn when the Menu opens
// Phone to computer and back loads the page again.
const ready = async () => { await wait(500); await p.waitForFunction(() => window.boreBillApp?.history?.length > 0 && document.querySelector('.tab-panel.active')); await wait(500); };
const nav = () => app(() => [...document.querySelectorAll('.b-nav-item')].filter((e) => e.getClientRects().length).map((e) => e.dataset.tab));

await as({ ...ALL, all_rigs: true });

await step('A pages', async () => {
    check('A1 no New Bill and Expenses is there', JSON.stringify(await nav()) === '["tab-home","tab-history","tab-expenses","tab-brand"]', await nav());
    const first = await app(() => document.querySelector('.tab-panel.active').id);
    check('A2 the app opens on Home', first === 'tab-home', first);
    await app(() => window.boreBillApp.switchTab('tab-bill', false, false)); await wait(200);
    check('A2b New Bill cannot be opened from anywhere', await app(() => document.querySelector('.tab-panel.active').id === 'tab-home'));
    for (const t of ['tab-home', 'tab-history', 'tab-customers', 'tab-brand']) {
        await go(t);
        // "Delete my account" is everybody's own sign-in, a view-only partner's too: it changes nothing of the business (SQL 0097).
        const bad = await app(() => [...document.querySelectorAll('.tab-panel.active :is(button, a)')].filter((e) => e.getClientRects().length && e.id !== 'menuDeleteAccount').map((e) => (e.innerText || e.getAttribute('aria-label') || '').trim()).filter((x) => /^(\+|Add|Edit|Delete|New Bill|Payment|Record|Company profile|Backup|Recycle|WhatsApp bill format)/i.test(x)));
        check(`A3 ${t}: nothing that changes`, bad.length === 0, bad);
        const toast = await app(() => [...document.querySelectorAll('[class*=toast]')].filter((e) => e.getClientRects().length).map((e) => e.innerText).join('|'));
        check(`A4 ${t}: no "View only" message just for opening it`, !/View only/.test(toast), toast);
    }
    await go('tab-home');
    await app(() => [...document.querySelectorAll('#tab-home button')].find((b) => /Spent(, no salary)? ₹/.test(b.innerText) && b.matches('.hm-bal-r'))?.click()); await wait(400);
    const spent = await app(() => [...document.querySelectorAll('.tt-sheet')].at(-1)?.innerText || '');
    check('A4b Home > Spent: the spending, no profit, never the word "null"', /Spent/.test(spent) && !/null|Profit|Loss/.test(spent), spent.slice(0, 300));
    await closeSheets();
    check('A5 no reminders on the bell', await app(() => !document.getElementById('headerBellBtn')?.classList.contains('has-n')));
});

await step('B bill', async () => {
    await go('tab-history');
    await app(() => { const a = window.boreBillApp; a.openBillDetailModal(a.history[0].id); }); await wait(600);
    const b = await app(() => ['bdmFootWaBtn', 'bdmFootPdfBtn', 'bdmFootEditBtn', 'bdmFootRecordPayBtn', 'bdmInlineRecordPayBtn'].map((id) => Boolean(document.getElementById(id)?.getClientRects().length)));
    check('B1 a bill: WhatsApp and PDF, no Edit, no Payment', JSON.stringify(b) === '[true,true,false,false,false]', b);
    await app(() => window.boreBillApp.closeBillDetailModal());
});

await step('B2 customer', async () => {
    await go('tab-customers');
    await app(() => window.boreBillApp.openCustomerDetailModal('c1')); await wait(500);
    await app(() => document.querySelector('#custDetailModal .clickable-bore-head, .clickable-bore-head')?.click()); await wait(300);
    const b = await app(() => [...document.querySelectorAll('.cust-popup-backdrop button')].filter((e) => e.getClientRects().length).map((e) => (e.innerText || e.getAttribute('aria-label') || '').trim()));
    check('B2 a customer: Bill / PDF and WhatsApp, no Edit, Delete, New bill or payment', b.some((x) => /Bill \/ PDF/.test(x)) && !b.some((x) => /Edit|Delete|New bill|payment/i.test(x)), b);
    await app(() => document.getElementById('closeCustDetailModalBtn')?.click());
});

await step('B3 computer', async () => {
    await p.setViewport({ width: 1280, height: 800 }); await ready(); await go('tab-home');
    const b = await app(() => [...document.querySelectorAll('button, a')].filter((e) => e.getClientRects().length).map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim()).filter((x) => /^(\+|New Bill|Rates|Company profile|Backup|Team)/i.test(x)));
    check('B3 the side menu on a computer has no New Bill, Rates, Team or Company profile', b.length === 0, b);
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await ready();
});

// Every popup, three taps deep: each button and box that is on the screen.
await step('C popups', async () => {
    await go('tab-brand');
    const out = await app(async () => {
        window.open = () => null; HTMLAnchorElement.prototype.click = () => {};
        const Z = (ms) => new Promise((r) => setTimeout(r, ms));
        const a = window.boreBillApp; const pages = {}; const seen = new Set();
        const tileEls = () => [...document.querySelectorAll('#menuTiles .menu-tile')];
        const top = () => [...document.querySelectorAll('.tt-overlay')].filter((e) => e.getClientRects().length && getComputedStyle(e).opacity !== '0').pop() || document.querySelector('#tab-expenses.active');
        const lab = (e) => (e.innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().replace(/[\d,.]+/g, '9').slice(0, 40);
        const on = (o, q) => [...o.querySelectorAll(q)].filter((e) => e.getClientRects().length && !e.disabled);
        async function open(tile, path) {
            document.querySelectorAll('.tt-overlay').forEach((o) => o.remove());
            a.switchTab('tab-brand', false, false);
            tileEls().find((x) => x.querySelector('strong').textContent === tile)?.click();
            await Z(90);
            for (const l of path) { const o = top(); const b = o && on(o, 'button, summary').find((e) => lab(e) === l); if (!b) return null; b.click(); await Z(90); }
            return top();
        }
        async function walk(tile, path) {
            const o = await open(tile, path); if (!o) return;
            const labels = [...new Set(on(o, 'button, summary').map(lab))];
            const boxes = on(o, 'input:not([type=radio]), select, textarea').map((e) => `BOX ${e.id}`);
            const sig = labels.concat(boxes).join('|'); if (seen.has(sig)) return; seen.add(sig);
            pages[[tile, ...path].join(' > ')] = labels.concat(boxes);
            if (path.length >= 2) return;
            for (const l of labels) if (!path.includes(l) && !/^(Close|Call|Share|Download|Send on|WhatsApp|Excel|PDF)/i.test(l)) await walk(tile, [...path, l]);
        }
        for (const t of tileEls().map((x) => x.querySelector('strong').textContent).filter((t) => !/Customers|Help/.test(t))) await walk(t, []);
        document.querySelectorAll('.tt-overlay').forEach((o) => o.remove());
        return pages;
    });
    const CHANGE = /^(\+|Add|Save|Edit|Delete|Remove|Purchase|Count|Adjust|Mark|Give|Pay |Move|Serviced|Sharpened|Renew|Update|Hide|Show again|Not buying|Fill|Sold|Received|All present|Holiday|New )/i;
    const okBox = /^BOX (caDay|caBookDay|rxFrom|rxTo|rxMonth|gstDlFrom|gstDlTo|lgFind.*|)$/;
    const bad = Object.entries(out).flatMap(([k, v]) => v.filter((l) => (l.startsWith('BOX ') ? !okBox.test(l) : CHANGE.test(l))).map((l) => `${k}: ${l}`));
    check('C1 25 pages or more opened', Object.keys(out).length >= 25, Object.keys(out).length);
    check('C2 no button and no box that changes something', bad.length === 0, bad.slice(0, 12));
});

await step('D save guard', async () => {
    const r = await app(() => {
        const a = window.boreBillApp; const n = a.history.length;
        const done = a.saveToStorage('borebill_history', []);
        return { done, n, still: a.loadFromStorage('borebill_history', []).length };
    });
    check('D1 a list cannot be saved on this phone', r.done === false && r.n > 0 && r.still === r.n, r);
});

await step('E ticks', async () => {
    const one = async (k, more = {}) => { await as({ [k]: true, all_rigs: true, ...more }); return { t: await tiles(), n: await nav() }; };
    const bills = await one('bills');
    check('E1 only Bills: Customers, no money pages, no reports', !bills.n.includes('tab-expenses') && bills.n.includes('tab-history') && !bills.t.some((x) => /Staff|Expenses|Stock|Reports|Dealers|Rigs/.test(x)), bills);
    const exp = await one('expenses');
    check('E2 only Expenses: no bills, no staff', !exp.n.includes('tab-history') && exp.t.includes('Expenses') && exp.n.includes('tab-expenses') && !exp.t.some((x) => /Staff|Stock|Customers/.test(x)), exp);
    const wk = await one('workers');
    check('E3 only Staff', wk.t.includes('Staff') && !wk.t.some((x) => /Expenses|Stock|Customers/.test(x)), wk);
    const st = await one('stock');
    check('E4 only Stock: stock and vehicles', st.t.includes('Stock') && st.t.includes('Rigs & vehicles') && !st.t.some((x) => /Expenses|Staff|Customers/.test(x)), st);
});

await step('F sizes', async () => {
    await as({ ...ALL, all_rigs: true }, RIGS);
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
        for (const t of ['tab-home', 'tab-expenses', 'tab-brand']) { await go(t); check(`F1 ${t} fits ${w}`, await app(() => document.documentElement.scrollWidth <= innerWidth + 1)); }
        await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((x) => /Reports/.test(x.textContent)).click()); await wait(300);
        const bad = await popupProblems();
        check(`F2 Reports popup fits ${w}`, !bad || bad.length === 0, bad);
    }
});

await finish();
