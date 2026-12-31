// Agents who hire a rig (owner, 23 Dec 2026, canvas "DrillRig for agents", v2.117.0).
//   npx vite preview --port 4173   ·   node e2e/hire.e2e.mjs
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, typeInto, freshCompany, finish, popupProblems, closeSheets } = await startHarness('hire');
const shot = (n) => p.screenshot({ path: `${OUT}/hire-${n}.png` });
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].at(-1)?.innerText.replace(/\s+/g, ' ') || '');
const tap = async (t, root = '.tt-sheet') => { const ok = await app((t, root) => { const o = [...document.querySelectorAll(root)].at(-1); const b = [...(o?.querySelectorAll('button, label, a') || [])].find((x) => x.innerText.replace(/\s+/g, ' ').trim() === t || x.querySelector('strong')?.innerText.trim() === t); b?.click(); return Boolean(b); }, t, root); await wait(350); return ok; };
const txt = (sel) => app((s) => { const e = document.querySelector(s); return e && e.offsetParent !== null ? e.innerText.replace(/\s+/g, ' ') : ''; }, sel);
const widths = async (n) => { for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(250); const x = await popupProblems(`${n} ${w}`); check(`${n} fits ${w} px`, !x.length, x); await shot(`${n}-${w}`); } await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); };
// Big lists live in IndexedDB (data/bigStore.js); a save is written within moments.
const big = async (name) => { await wait(900); return app(async (n) => { for (const d of await indexedDB.databases()) { const db = await new Promise((r) => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); }); if (!db.objectStoreNames.contains(n)) { db.close(); continue; } const l = await new Promise((r) => { const q = db.transaction(n).objectStore(n).getAll(); q.onsuccess = () => r(q.result); }); db.close(); return l.map((x) => x?.data || x?.rec || x?.r || x); } return []; }, name); };
const menu = async () => { await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(300); return app(() => [...document.querySelectorAll('#menuTiles .menu-tile strong')].map((x) => x.textContent)); };
const typeBill = async (name, place, depth, c7) => {
    await app(() => window.boreBillApp.startNewBill({ fresh: true, quiet: true })); await wait(300);
    await app((n, pl) => { const a = window.boreBillApp; a.selectCustomerIntoBill({ name: n, phone: '+919876543210' }, pl); a.setDocType?.('INVOICE'); a.state.docType = 'INVOICE'; }, name, place);
    await typeInto('totalDepth', depth); await typeInto('pvc7Length', c7); await wait(400);
};
const save = async () => { await app(() => window.boreBillApp.saveCurrentBillToHistory({ allowDuplicate: true })); await wait(700); };

await freshCompany();
await step('own rig: nothing of this shows', async () => {
    const m = await menu();
    check('O1 Menu has no "Rigs I hire"', !m.includes('Rigs I hire') && m.includes('Stock'), m);
    await typeBill('Ravi', 'Attur', 300, 40);
    check('O2 no rig cost card', (await txt('#rigCostCard')) === '');
});
await step('choose agent in Company profile', async () => {
    await app(() => { const a = window.boreBillApp; a.switchTab('tab-brand'); a.switchSettingsView('set-view-company'); }); await wait(400);
    check('A1 the row says what is saved', /What do you do\? I own a rig/.test(await txt('.cp-row[data-row=work]')), await txt('.cp-row[data-row=work]'));
    await app(() => document.querySelector('.cp-row[data-row=work]').click()); await wait(400);
    await tap('I am an agent'); await widths('workas');
    await tap('Save');
    const m = await menu();
    check('A2 agent Menu: Rigs I hire, no rig pages', m.includes('Rigs I hire') && !['Rigs & vehicles', 'Work log', 'Profit & Loss', 'Agents', 'Staff'].some((x) => m.includes(x)), m);
    check('A3 saved in the company', await app(() => JSON.parse(localStorage.getItem('borebill_brand')).workAs === 'agent'));
    await shot('menu');
});
await step('pipes, then a rig', async () => {
    await app(() => window.boreBillApp.saveToStorage('borebill_stock', [{ id: 's1', type: 'opening', date: '2026-01-01', casing1Ft: 960, casing2Ft: 120, casing1Pipes: 48, casing2Pipes: 6 }, { id: 's2', type: 'purchase', date: '2026-01-02', casing1Pipes: 0, casing1Ft: 0, casing2Ft: 0, cost1: 5000 }]));
    await app(() => window.boreBillApp.openStock()); await wait(400);
    const s = await top();
    check('S1 Stock: pipes only', /Casing pipes 7"/.test(s) && !/Bits|Hammers|Diesel/.test(s), s);
    await closeSheets();
    await app(() => window.boreBillApp.openHires()); await wait(400);
    check('R1 empty list', /No rig yet/.test(await top()), await top());
    await tap('Add a rig');
    await widths('form');
    await tap('Save the rig'); check('R2 a name is a must', /Enter the rig or owner name/.test(await top()));
    await p.type('#hrName', 'Sri Vinayaga Borewells'); await p.type('#hrPhone', '9842712345'); await p.type('#hrPlace', 'Namakkal');
    await tap('Save the rig'); check('R3 and a rate', /Enter the drilling rate/.test(await top()));
    await tap('Slab rates'); await wait(200); await widths('slabs');
    check('R4 slab rows', /First/.test(await top()) && /After that/.test(await top()), await top());
    await tap('Same per ft');
    for (const [id, v] of [['hrPerFt', '80'], ['hrBata', '2000'], ['hrC1', '350'], ['hrC2', '600']]) await p.type(`#${id}`, v);
    await tap('Save the rig');
    check('R5 in the list', /Sri Vinayaga Borewells/.test(await top()) && /₹80 per ft/.test(await top()) && /all paid/.test(await top()), await top());
    const dl = await big('dealers'); check('R6 kept as a hired rig, not a dealer', dl.length === 1 && JSON.stringify(dl[0]).includes('"hire":true'), dl);
    await widths('list'); await closeSheets();
});
await step('the bill has two sides', async () => {
    await typeBill('Kumar', 'Rasipuram', 500, 40);
    check('B1 choose the rig', /Rig cost/.test(await txt('#rigCostCard')) && /Choose the rig/.test(await txt('#rigCostCard')), await txt('#rigCostCard'));
    await tap('Choose the rig', '#rigCostCard'); await wait(200);
    await tap('Sri Vinayaga Borewells');
    let t = await txt('#rigCostCard');
    check('B2 my pipe: 42,000 and profit 15,000', /₹42,000/.test(t) && /₹15,000/.test(t) && /2 pipes ₹10,000/.test(t), t);
    check('B3 stock line 48 → 46', /48 → 46/.test(await app(() => document.querySelector('.nb-stock-line[data-casing=casing1]').textContent)));
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(250); await app(() => document.getElementById('rigCostCard').scrollIntoView({ block: 'center' })); await wait(300); await shot(`cost-${w}`); check(`B4 fits ${w}`, await app(() => { const c = document.getElementById('rigCostCard'); return c.scrollWidth <= c.clientWidth && document.documentElement.scrollWidth <= innerWidth; })); }
    await tap("Rig's pipe", '#rigCostCard'); t = await txt('#rigCostCard');
    check("B5 the rig's pipe: 56,000 and profit 11,000", /₹56,000/.test(t) && /₹11,000/.test(t), t);
    check('B6 no pipe from stock', /No pipe from stock/.test(await app(() => document.querySelector('.nb-stock-line[data-casing=casing1]').textContent)));
    await shot('cost-rig');
    await tap('My pipe', '#rigCostCard');
    await tap('Change rates for this bore', '#rigCostCard'); await p.type('#hbExtra', '500'); await tap('Save');
    check('B7 extra for this bore', /₹42,500/.test(await txt('#rigCostCard')), await txt('#rigCostCard'));
    await tap('Change rates for this bore', '#rigCostCard'); await p.$eval('#hbExtra', (e) => { e.value = ''; }); await tap('Save');
    await save();
    const b = await app(() => { const b = window.boreBillApp.history[0]; return { hire: b.hire, snap: JSON.stringify(b.snapshot), paper: document.getElementById('billReceiptPreviewWrapper')?.innerText || '', total: b.snapshot.grandTotal }; });
    check('B8 saved beside the bill', b.hire?.cost === 42000 && b.hire.pipeCost === 10000 && b.total === 67000, b.hire);
    check('B9 never on the party\'s side', !/hire|Vinayaga/i.test(b.snap) && !/Vinayaga|42,000/.test(b.paper), b.paper.slice(0, 300));
    check('B10 a new bill starts without a rig', await app(() => { window.boreBillApp.startNewBill({ fresh: true, quiet: true }); return !window.boreBillApp.state.hire; }));
});
await step('saved bill, and the party pays the rig', async () => {
    const id = await app(() => window.boreBillApp.history[0].id);
    await app((id) => window.boreBillApp.openBillDetailModal(id), id); await wait(500);
    check('D1 the row', /Sri Vinayaga Borewells Pay ₹42,000 · my 2 pipes Change/.test(await txt('#bdmHireRow')), await txt('#bdmHireRow'));
    check('D2 no work details asked', !/Work details/i.test(await txt('#bdmBodyContent')));
    await shot('saved');
    await app((id) => window.boreBillApp.openRecordPaymentModal(id), id); await wait(500);
    check('P1 who got the money', /Who got the money\?/.test(await txt('#rpmWhoGot')) && await app(() => document.getElementById('rpmModePills').offsetParent !== null));
    await p.type('#rpmAmountInput', '20000'); await tap('The rig', '#rpmWhoGot');
    check('P2 no cash or UPI to choose', /Sri Vinayaga/.test(await txt('#rpmWhoGot')) && await app(() => document.getElementById('rpmModePills').offsetParent === null));
    for (const w of [360, 411]) { await p.setViewport({ width: w, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(250); await shot(`pay-${w}`); }
    await app(() => document.getElementById('rpmSavePaymentBtn').click()); await wait(600);
    let q = await app(() => window.boreBillApp.history[0].payments[0]);
    check('P3 saved as paid to rig', q.mode === 'Paid to rig' && /^hire_/.test(q.toRig) && q.amount === 20000 && !q.inHand, q);
    // change it to "Me": a normal cash payment; and back
    await app((id, pid) => { const a = window.boreBillApp; a.openRecordPaymentModal(id); a.startEditBillPaymentEntry(id, pid); }, id, q.id); await wait(300);
    check('P4 editing shows The rig', await app(() => document.querySelector('#rpmWhoGot input[value=rig]').checked));
    await tap('Me', '#rpmWhoGot'); await app(() => document.getElementById('rpmSavePaymentBtn').click()); await wait(500);
    q = await app(() => window.boreBillApp.history[0].payments[0]);
    check('P5 now cash with me', q.mode === 'Cash' && !q.toRig, q);
    await app((id, pid) => { const a = window.boreBillApp; a.openRecordPaymentModal(id); a.startEditBillPaymentEntry(id, pid); }, id, q.id); await wait(300);
    await tap('The rig', '#rpmWhoGot'); await app(() => document.getElementById('rpmSavePaymentBtn').click()); await wait(500);
    await app(() => document.querySelectorAll('.cust-popup-backdrop').forEach((x) => { x.style.display = 'none'; }));
});
await step("the rig's account", async () => {
    await app(() => window.boreBillApp.openHires()); await wait(400);
    check('H1 to pay 22,000', /To pay ₹22,000/.test(await top()), await top());
    await tap('Sri Vinayaga Borewells'); await widths('account');
    let t = await top();
    check('H2 both lines', /Kumar paid the rig/.test(t) && /Rasipuram, 500 ft/.test(t) && /₹22,000/.test(t), t);
    const wa = await app(() => decodeURIComponent([...document.querySelectorAll('.tt-sheet a')].find((a) => /wa\.me/.test(a.href)).href));
    check('H3 Send account: to this rig, without the party\'s price', /wa\.me\/919842712345/.test(wa) && /Balance to pay you: ₹22,000/.test(wa) && !/67,000|profit|15,000/i.test(wa), wa);
    await tap('I paid'); await widths('ipaid');
    await p.$eval('#hpAmt', (e) => { e.value = ''; }); await p.type('#hpAmt', '30000'); await wait(150);
    check('H4 more than the balance = advance', /₹8,000 stays as your advance/.test(await top()), await top());
    await p.$eval('#hpAmt', (e) => { e.value = ''; }); await p.type('#hpAmt', '10000'); await tap('Save ₹10,000 payment'); await wait(300);
    t = await top();
    check('H5 12,000 left, as on the canvas', /I have to pay ₹12,000/.test(t) && /I paid/.test(t), t);
    const cs = JSON.stringify(await big('cash')); check('H6 in Expenses as Rig hire', cs.includes('"category":"rig_hire"') && cs.includes('"hirePay":true') && cs.includes('"amount":10000'), cs);
    await tap('Edit rig'); check('H7 a rig with money cannot be hidden or deleted', await tap('Not calling this rig now? Hide') && /still have to pay/.test(await top()), await top());
    await closeSheets();
});
await step('Home of an agent', async () => {
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(500);
    const h = await txt('#tab-home');
    check('M1 profit and how it is made', /Profit ₹15,000/.test(h) && /Billed, 1 bore ₹67,000/.test(h) && /Rig cost − ₹42,000/.test(h) && /My pipes used − ₹10,000/.test(h), h);
    check('M2 to collect 47,000, to pay rigs 12,000', /₹47,000/.test(h) && /To pay ₹12,000 Rigs ›/i.test(h), h);
    check('M3 my pipes, no diesel or bits', /My pipes/i.test(h) && /46 pipes/.test(h) && !/Diesel|Bits|Hammer/.test(h), h);
    check('M3b no Bits or Hammers in the quick bar, Rigs I hire is there', !/Bits|Hammers/.test(await txt('#quickBar')) && /Rigs I hire/.test(await txt('#quickBar')), await txt('#quickBar'));
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 1300, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(250); await shot(`home-${w}`); }
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    check('M4 the same profit on Bills', /₹15,000/.test(await txt('#moneyLine')), await txt('#moneyLine'));
    // a bill without a rig is told, and can be filled from Home
    await typeBill('Selvi', 'Salem', 300, 20); await save();
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(400);
    check('M5 a bill without a rig is told', /1 bill has no rig cost yet/.test(await txt('#tab-home')), await txt('#tab-home'));
    await app(() => document.querySelector('.hr-norig').click()); await wait(400); await tap('Sri Vinayaga Borewells'); await widths('later');
    await tap('Save'); await wait(400);
    check('M6 added later: 300 × 80 + 2,000', await app(() => window.boreBillApp.history[0].hire?.cost) === 26000, await app(() => window.boreBillApp.history[0].hire));
    // open the first bill again, change the depth: the cost follows, the rig stays
    await app(() => { const a = window.boreBillApp; a.loadBillFromHistory(a.history[1].id, false); }); await wait(400);
    await typeInto('totalDepth', 600); await save();
    check('M7 a changed bill has its new cost', await app(() => window.boreBillApp.history.find((b) => b.custName === 'Kumar').hire.cost) === 50000, await app(() => window.boreBillApp.history.map((b) => [b.custName, b.hire?.cost])));
});
await step('both: my rig or a hired one', async () => {
    await app(() => { window.boreBillApp.saveCompany({ workAs: 'both' }); window.dispatchEvent(new CustomEvent('drillrig:work-as')); });
    const m = await menu();
    check('T1 everything and Rigs I hire', ['Rigs I hire', 'Profit & Loss', 'Agents', 'Stock'].every((x) => m.includes(x)), m);
    await typeBill('Mani', 'Erode', 400, 20);
    check('T2 starts on My rig, no cost', /My rig/.test(await txt('#rigCostCard')) && !/Pay the rig/.test(await txt('#rigCostCard')), await txt('#rigCostCard'));
    await tap('Hired rig', '#rigCostCard'); await tap('Sri Vinayaga Borewells');
    check('T3 hired', /Pay the rig ₹34,000/.test(await txt('#rigCostCard')), await txt('#rigCostCard'));
    await shot('both');
    await tap('My rig', '#rigCostCard'); await save();
    check('T4 own bore has no hire', await app(() => !window.boreBillApp.history[0].hire));
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(400);
    check('T5 Home keeps its look, with the rigs in To pay', /Today/i.test(await txt('#tab-home')) && /To pay ₹[1-9][\d,]* Rigs/i.test(await txt('#tab-home')), await txt('#tab-home'));
});
await finish();
