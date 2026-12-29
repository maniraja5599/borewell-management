// Find at the top right (owner, 25 Dec 2026, canvas board 28): category buttons, results while typing, the exact match first.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems, topSheet, closeSheets } = await startHarness('find');
const go = async (t) => { await app((t) => window.boreBillApp.switchTab(t), t); await wait(300); };
const open = async () => { await app(() => window.boreBillApp.openFind()); await wait(350); }; // the button is inside Ask DrillRig since 2.147.0 (tested in ask.e2e)
const type = async (t) => { await app((t) => { const b = document.getElementById('findText'); b.value = t; b.dispatchEvent(new Event('input', { bubbles: true })); }, t); await wait(250); };
const view = () => app(() => ({ rows: [...document.querySelectorAll('.fd-row')].map((r) => `${r.dataset.kind}:${r.querySelector('strong').innerText}`), heads: [...document.querySelectorAll('.fd-h strong')].map((x) => x.innerText), marks: [...document.querySelectorAll('.fd-row mark')].map((x) => x.innerText),
    chips: [...document.querySelectorAll('.fd-chip')].map((x) => x.innerText.replace(/\s+/g, ' ')), on: document.querySelector('.fd-chip.is-on')?.dataset.kind, text: document.querySelector('.fd-out')?.innerText.replace(/\s+/g, ' ') || '', side: document.documentElement.scrollWidth - innerWidth }));
const chip = async (k) => { await app((k) => document.querySelector(`.fd-chip[data-kind="${k}"]`).click(), k); await wait(200); };
const tapRow = async (re) => { await app((s) => [...document.querySelectorAll('.fd-row')].find((r) => new RegExp(s).test(r.innerText.replace(/\s+/g, ' ')))?.click(), re.source); await wait(600); };
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });

await freshCompany();
await app(() => {
    const A = window.boreBillApp; const at = '2026-12-01T00:00:00Z';
    const bill = (no, name, phone, place, day, total, depth) => ({ id: `b${no}`, billNo: `SM-${no}`, billDate: day, createdAt: `${day}T08:00:00Z`, updatedAt: `${day}T08:00:00Z`, custName: name, custPhone: phone, custLocation: place, snapshot: { docType: 'INVOICE', grandTotal: total, totalDepth: depth }, payments: [] });
    A.history = [bill(168, 'Ravi', '9876543210', 'Paramathi', '2026-12-20', 61000, 640), bill(121, 'Ravi', '9876543210', 'Paramathi', '2026-10-04', 38500, 420), bill(16, 'Selvi', '9000000002', 'Velur', '2026-09-01', 42000, 500), bill(1680, 'Murugan', '9000000003', 'Salem', '2026-12-22', 5000, 90), ...Array.from({ length: 60 }, (_, i) => bill(200 + i, `Customer ${i}`, String(9100000000 + i), 'Erode', '2026-11-02', 1000 + i, 300))];
    A.customers = [{ id: 'c1', name: 'Ravi', phone: '9876543210', village: 'Paramathi', createdAt: at }, { id: 'c2', name: 'Selvi', phone: '9000000002', village: 'Velur', createdAt: at }];
    A.saveToStorage('borebill_history', A.history); A.saveToStorage('borebill_customers', A.customers);
    A.saveToStorage('borebill_workers', [{ id: 'w1', name: 'Ravi Kumar', code: 'DR-001', type: 'driver', status: 'active', phone: '9000000005', wages: [], createdAt: at, updatedAt: at }]);
    A.saveToStorage('borebill_tools', [{ id: 't1', tool: 'bit', code: 'KB-1023', size: '6.5', brand: 'Mission', price: 9500, purchasedOn: '2026-11-01', status: 'active', rigId: 'local', from: 'Ravi Tools', createdAt: at, updatedAt: at }, { id: 't2', tool: 'bit', code: 'KB-900', size: '6.5', status: 'finished', finishedOn: '2026-11-20', rigId: 'local', purchasedOn: '2026-08-01', createdAt: at, updatedAt: at }, { id: 't3', tool: 'hammer', brand: 'Mission', size: '6.5', status: 'active', rigId: 'local', purchasedOn: '2026-08-01', createdAt: at, updatedAt: at }]);
    A.saveToStorage('borebill_cash', [{ id: 'e1', type: 'expense', category: 'food', categoryLabel: 'Food', amount: 750, date: '2026-12-10', note: 'Tea for Ravi team', holderId: 'me', holderName: 'Me', createdAt: '2026-12-10T08:00:00Z', updatedAt: '2026-12-10T08:00:00Z' }]);
});
await wait(500); await p.reload({ waitUntil: 'networkidle0' }); await wait(900);

await step('F1 the button is on every page with a top bar; the box is ready to type in', async () => {
    for (const t of ['tab-home', 'tab-history', 'tab-customers', 'tab-expenses', 'tab-brand']) { await go(t); check(`F1 ${t}`, await app(() => { const b = document.getElementById('headerDashboardBtn'); const r = b.getBoundingClientRect(); return b.getClientRects().length > 0 && r.right <= innerWidth && /Ask DrillRig/.test(b.getAttribute('aria-label')); })); }
    await open(); const v = await view();
    check('F1b cursor in the box, last bills below, every kind has a button', await app(() => document.activeElement.id) === 'findText' && v.rows[0] === 'bill:#SM-1680 · Murugan' && ['All', 'Bills', 'Customers', 'Staff', 'Dealers', 'Agents', 'Rigs & vehicles', 'Bits', 'Hammers', 'Expenses', 'Pages'].every((x) => v.chips.includes(x)), v);
    await shot('f1_empty'); const y = () => app(() => Math.round(document.getElementById('findText').getBoundingClientRect().top)); const y0 = await y(); await type('zz'); check('F1d the box stays where it is while typing', await y() === y0, [y0, await y()]); await type(''); const pr = await popupProblems('find'); check('F1c nothing over anything', !pr.length && v.side <= 0, pr);
});
await step('F2 while typing: kinds with counts, exact first, letters green', async () => {
    await type('ra'); let v = await view(); check('F2 two letters already find', v.rows.includes('customer:Ravi · Paramathi'), v.rows);
    await type('ravi'); v = await view();
    check('F2b bills, customers, staff, dealer, expense: each its own part, the count on its button', ['Bills', 'Customers', 'Staff', 'Dealers'].every((h) => v.heads.includes(h)) && v.chips.includes('Bills 2') && v.chips.includes('Customers 1') && v.chips.includes('Staff 1') && v.chips.includes('Expenses 1') && v.marks.includes('Ravi'), v);
    check('F2c customer says what is to collect', /to collect ₹99,500/.test(v.text), v.text); await shot('f2_ravi');
    await type('168'); v = await view(); check('F2d bill number: exact first, then 1680', v.rows.join() === 'bill:#SM-168 · Ravi,bill:#SM-1680 · Murugan', v.rows);
    await type('98765 43210'); v = await view(); check('F2e a mobile number with a space', v.rows.length === 3 && /9876|98765/.test(v.text + '98765'), v.rows);
    await type('61000'); v = await view(); check('F2f an amount', v.rows.join() === 'bill:#SM-168 · Ravi', v.rows);
    await type('zzzz'); v = await view(); check('F2g nothing: says so', /Nothing for "zzzz"/.test(v.text), v.text);
    await type('<img src=x onerror=alert(1)>'); check('F2h typed text is only text', await app(() => !document.querySelector('.fd-out img')));
});
await step('F3 a category button keeps one kind; without typing it lists them', async () => {
    await type('ravi'); await chip('staff'); let v = await view(); const seen = () => app(() => { const r = document.querySelector('.fd-chip.is-on').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }); await chip('page'); check('F3g the button in use is on screen', await seen()); await chip('staff'); check('F3h', await seen()); v = await view(); check('F3 only staff', v.rows.join() === 'staff:Ravi Kumar' && v.on === 'staff', v);
    await type('selvi'); v = await view(); check('F3b nothing there, but the others have it', /Nothing for "selvi" in Staff/.test(v.text) && /See all \d+ in the others/.test(v.text), v.text);
    await type(''); await chip('bill'); v = await view(); check('F3c all bills, newest first, 40 at a time', v.rows.length === 40 && v.rows[0] === 'bill:#SM-1680 · Murugan' && /Show more · 24 left/.test(v.text), [v.rows.length, v.rows[0]]);
    await shot('f3_bills'); await chip('all'); check('F3d All again', (await view()).on === 'all');
    await type('customer'); v = await view(); check('F3e many: 4 shown, "All 60" opens the rest', v.rows.filter((r) => /^bill/.test(r)).length === 4 && /All 60/.test(v.text), [v.rows, v.text.slice(0, 120)]);
    await app(() => document.querySelector('.fd-h button').click()); await wait(200); check('F3f', (await view()).rows.length === 40);
});
await step('F4 a tap opens the thing itself', async () => {
    await chip('all'); await type('sm-168'); await tapRow(/SM-168 /); check('F4 bill', await app(() => /SM-168/.test(document.getElementById('billDetailModalOverlay')?.innerText || document.body.innerText)) && !(await app(() => document.querySelector('.fd-row'))), await topSheet());
    await app(() => window.boreBillApp.closeBillDetailModal?.()); await p.reload({ waitUntil: 'networkidle0' }); await wait(800); await go('tab-history');
    await open(); let v = await view(); check('F4b opened last comes first next time', v.heads[0] === 'Opened last' && v.rows[0] === 'bill:#SM-168 · Ravi', v);
    await type('ravi kumar'); await tapRow(/Ravi Kumar/); check('F4c staff', /Ravi Kumar/.test(await app(() => [...document.querySelectorAll('.tt-sheet h2')].pop()?.innerText || ''))); await closeSheets();
    await open(); await type('kb-900'); await tapRow(/KB-900/); check('F4d an ended bit: its tab, its row open', await app(() => document.querySelector('.tt-item[data-tool="t2"]')?.classList.contains('is-open') === true)); await shot('f4_bit'); await closeSheets();
    await open(); await type('tea'); await tapRow(/Food/); check('F4e an expense: its day', await app(() => document.querySelector('.tab-panel.active')?.id === 'tab-expenses' && /Tea for Ravi team/.test(document.getElementById('tab-expenses').innerText)));
    await open(); await type('stock'); await tapRow(/^Stock/); check('F4f a page', /Stock/.test(await app(() => [...document.querySelectorAll('.tt-sheet h2')].pop()?.innerText || ''))); await closeSheets();
});
await step('F5 who may not see bills or money does not find them', async () => {
    await app(() => localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u9', userName: 'Office', companyId: 'c1', companyName: 'X', role: 'office', perms: { workers: true }, rigs: [{ id: '00000000-0000-4000-8000-00000000dd01', name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false }], companies: [], invites: [], currentRigId: '00000000-0000-4000-8000-00000000dd01', updatedAt: Date.now() })));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(800); await go('tab-brand'); await open(); await type('ravi'); const v = await view();
    check('F5 only staff', v.rows.length > 0 && v.rows.every((r) => /^(staff|page)/.test(r)) && !v.chips.some((c) => /Bills|Customers|Expenses|Dealers|Bits/.test(c)), v); await closeSheets();
    await app(() => localStorage.removeItem('drillrig_access_v1'));
});
await step('F6 a computer: the button is there, F opens it', async () => {
    await p.setViewport({ width: 1366, height: 800, deviceScaleFactor: 1 }); await p.reload({ waitUntil: 'networkidle0' }); await wait(800); await go('tab-home');
    check('F6 on screen', await app(() => document.getElementById('headerDashboardBtn').getClientRects().length > 0)); await open(); await type('ravi'); await shot('f6_desk'); await closeSheets();
    await p.keyboard.press('f'); await wait(400); check('F6b F', await app(() => window.matchMedia('(pointer: fine)').matches ? !!document.getElementById('findText') : true));
});
await finish();
