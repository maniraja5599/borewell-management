// The full check of 28 Dec 2026, on the screen: a bill that is open while another phone changes its payments, booking advances in
// the cash on Home, and a bore that is only cleaned.
//   npx vite preview --port 4173   ·   node e2e/fullcheck.e2e.mjs
import { startHarness, wait } from './harness.mjs';
import { accessOf, RIGS } from './tenrigs-data.mjs';

const h = await startHarness('fullcheck');
const { p, OUT, check, app, step, freshCompany, finish, closeSheets, typeInto, clickId } = h;
const now = new Date();
const DAY = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
const save = async () => { await clickId('saveBillHistoryBtn'); await wait(700); };
const bill = (id, payments, advance = 0) => app((x) => {
    const a = window.boreBillApp;
    const item = { id: x.id, billNo: `SM-${x.id}`, billDate: x.day, createdAt: `${x.day}T03:00:00.000Z`, custName: 'Raja', custPhone: '', custLocation: '', payments: x.payments,
        snapshot: { docType: 'INVOICE', drillingType: 'new', boreDia: '6.5"', totalDepth: 300, oldBoreDepth: 0, baseDrillingRate: 90, boreBataCost: 2000, pvc7Length: 0, pvc10Length: 0, drillingCost: 27000, grandTotal: 29000, advancePaidAmount: x.advance, balancePayable: 29000 - x.advance, slabDetails: [] } };
    a.history = [item, ...a.history.filter((b) => b.id !== x.id)];
    a.saveToStorage('borebill_history', a.history, []);
}, { id, payments, advance, day: DAY });
/** What a download from the cloud does: a new copy of the bill in the list, the page on the screen untouched. */
const fromOtherPhone = (id, payments) => app((x) => {
    const a = window.boreBillApp;
    a.history = a.history.map((b) => (b.id === x.id ? { ...b, payments: x.payments } : b));
    a.saveToStorage('borebill_history', a.history, []);
}, { id, payments });
const open = async (id) => { await app((i) => { window.boreBillApp.switchTab('tab-bill', false, false); window.boreBillApp.loadBillFromHistory(i, false); }, id); await wait(400); };
const pays = (id) => app((i) => window.boreBillApp.history.find((b) => b.id === i).payments.map((x) => [x.id, x.amount]), id);
const snap = (id) => app((i) => { const s = window.boreBillApp.history.find((b) => b.id === i).snapshot; return [s.grandTotal, s.advancePaidAmount, s.balancePayable]; }, id);
const adv = (id, amount) => ({ id, amount, date: DAY, mode: 'Cash', isAdvance: true, createdAt: `${DAY}T04:00:00.000Z` });

await freshCompany();
await step('a bill is open here, another phone adds an advance', async () => {
    await bill('701', []);
    await open('701');
    await fromOtherPhone('701', [adv('adv_701', 5000)]);
    await typeInto('totalDepth', 310); await wait(200); await save();
    check('A1 the advance of the other phone stays', JSON.stringify(await pays('701')) === '[["adv_701",5000]]', await pays('701'));
    check('A2 and is taken off the balance', (await snap('701'))[1] === 5000 && (await snap('701'))[2] === (await snap('701'))[0] - 5000, await snap('701'));

    await bill('702', []);
    await open('702');
    await fromOtherPhone('702', [adv('adv_702', 5000)]);
    await typeInto('advancePaidAmount', 2000); await wait(200); await save();
    const two = await pays('702');
    check('A3 an advance typed here too: both are kept', two.length === 2 && two[0][1] === 5000 && two[1][1] === 2000 && two[0][0] !== two[1][0], two);

    await bill('703', [adv('adv_703', 4000)], 4000);
    await open('703');
    await fromOtherPhone('703', [adv('adv_703', 4500)]);
    await typeInto('totalDepth', 320); await wait(200); await save();
    check('A4 its amount was put right on the other phone: that one stays', JSON.stringify(await pays('703')) === '[["adv_703",4500]]', await pays('703'));
});

await step('the Advance box works as before', async () => {
    await bill('704', [adv('adv_704', 4000)], 4000);
    await open('704'); await typeInto('advancePaidAmount', 6000); await wait(200); await save();
    check('B1 changed in the box', JSON.stringify(await pays('704')) === '[["adv_704",6000]]', await pays('704'));
    await app(() => { window.boreBillApp.isSavedBillReadOnly = false; }); await typeInto('advancePaidAmount', 6500); await wait(200); await save();
    check('B2 changed again without closing the bill', JSON.stringify(await pays('704')) === '[["adv_704",6500]]', await pays('704'));
    await open('704'); await typeInto('advancePaidAmount', ''); await wait(200); await save();
    check('B3 emptied: the advance is gone', (await pays('704')).length === 0, await pays('704'));
    await open('704'); await typeInto('advancePaidAmount', 1000); await wait(200); await save();
    const again = await pays('704');
    check('B4 a new one gets its own number', again.length === 1 && again[0][1] === 1000 && again[0][0] !== 'adv_704', again);
});

await step('only the old bore is cleaned', async () => {
    await app(() => document.getElementById('postSaveNewBillBtn')?.click()); await wait(300); await closeSheets();
    await app(() => { const a = window.boreBillApp; a.switchTab('tab-bill', false, false); document.querySelector('#drillingTypeToggle [data-type="repair"]').click(); }); await wait(250);
    await typeInto('oldBoreDepth', 300); await wait(300);
    const r = await app(() => { const x = window.boreBillApp.lastResult; return { drill: x.drillingCost, rate: x.oldBoreRate, total: x.grandTotal, bata: x.boreBataCost, depth: x.totalDepth }; });
    check('C1 the flushing is in the total', r.depth === 0 && r.drill === 300 * r.rate && r.total === r.drill + r.bata, r);
    await p.screenshot({ path: `${OUT}/fc-flush.png` });
});

await step('Home: the advance of a booking is cash in hand', async () => {
    const as = async (role, more = {}) => {
        await app((day, access) => {
            const a = window.boreBillApp; localStorage.setItem('drillrig_access_v1', JSON.stringify(access));
            const rigId = access.rigs[0].id; const by = { id: 'u-m1', name: 'Ravi' };
            a.history = [{ ...a.history[0], rigId, payments: [] }]; a.saveToStorage('borebill_history', a.history);
            a.saveToStorage('borebill_bookings', [{ id: 'k1', name: 'Kumar', village: 'Attur', rigId, date: day, status: 'open', createdAt: `${day}T03:00:00.000Z`, payments: [{ id: 'a1', amount: 7000, date: day, mode: 'Cash', isAdvance: true, createdAt: `${day}T03:00:00.000Z`, by }] }]);
            a.saveToStorage('borebill_cash', [{ id: 'c1', type: 'expense', category: 'food', amount: 500, date: day, rigId, paidBy: 'cash', holderId: by.id, holderName: by.name, createdAt: `${day}T03:00:00.000Z` }]);
        }, DAY, accessOf(role, RIGS.slice(0, 2), more));
        await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
        await app(() => window.boreBillApp.switchTab('tab-home', false, false)); await wait(400);
        return app(() => document.querySelector('#tab-home .hm-cash')?.innerText.replace(/\s+/g, ' ') || '');
    };
    const owner = await as('owner');
    await p.screenshot({ path: `${OUT}/fc-home.png` });
    check('D1 owner: Ravi took 7,000 and spent 500', /Cash in hand now ₹6,500.*Ravi.*₹6,500/.test(owner), owner);
    const mine = await as('manager', { userId: 'u-m1', userName: 'Ravi', perms: { reports: true, bills: true, expenses: true } });
    check('D2 the manager: the same', /Cash with me ₹6,500.*Got from customers \+ ₹7,000/.test(mine), mine);
});
await step('Home: the commission an agent kept is not money got', async () => {
    await app((day, access) => {
        const a = window.boreBillApp; localStorage.setItem('drillrig_access_v1', JSON.stringify(access));
        const at = `${day}T03:00:00.000Z`; const h = a.history[0];
        a.history = [{ ...h, rigId: access.rigs[0].id, billDate: day, createdAt: at, snapshot: { ...h.snapshot, docType: 'INVOICE', grandTotal: 50000 },
            payments: [{ id: 'p1', amount: 46600, date: day, mode: 'UPI', createdAt: at }, { id: `agc_${h.id}`, amount: 3400, date: day, mode: 'Via agent', agentCommission: true, createdAt: at }] }];
        a.saveToStorage('borebill_history', a.history); a.saveToStorage('borebill_bookings', []); a.saveToStorage('borebill_cash', []);
    }, DAY, accessOf('owner', RIGS.slice(0, 2)));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    await app(() => window.boreBillApp.switchTab('tab-home', false, false)); await wait(400);
    const today = await app(() => document.querySelector('#tab-home .hm-today')?.innerText.replace(/\s+/g, ' ') || '');
    check('E1 Got is what came to us', /₹46,600 Got/.test(today), today);
    const due = await app(() => { const a = window.boreBillApp; return a.getBillPaidAmount(a.history[0]); });
    check('E2 the bill stays fully paid', due === 50000, due);
});
await finish();
