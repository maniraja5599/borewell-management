// 1f Money view in a real phone-sized browser: owner sees the Bills line, the Menu tile and the Money
// sheet (month, rigs, profit, billed / got / to collect, spent by group); a manager sees none of it.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/money.e2e.mjs                               (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish } = await startHarness('money');
const pad = (n) => String(n).padStart(2, '0');
const d = new Date();
const M = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const R1 = '00000000-0000-4000-8000-00000000aa01';
const R2 = '00000000-0000-4000-8000-00000000aa02';

async function seed(role) {
    await app((role, R1, R2) => {
        const rigs = [{ id: R1, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false },
            { id: R2, name: 'Rig 2', bill_prefix: 'SN', is_default: false, active: true, archived: false }];
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms: {},
            rigs, companies: [], invites: [], currentRigId: R1, updatedAt: Date.now() }));
    }, role, R1, R2);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
    await app((M, R1, R2) => {
        const a = window.boreBillApp;
        const bill = (id, day, total, paid, rigId) => ({ id, billNo: id, billDate: `${M}-${day}`, createdAt: `${M}-${day}T10:00:00Z`, custName: `Cust ${id}`, rigId,
            snapshot: { docType: 'INVOICE', grandTotal: total, totalDepth: 400 }, payments: paid ? [{ id: `p${id}`, date: `${M}-${day}`, amount: paid, mode: 'Cash' }] : [] });
        a.history = [bill('SM-1', '01', 100000, 60000, R1), bill('SN-1', '01', 50000, 50000, R2)];
        a.saveToStorage('borebill_history', a.history);
        a.saveToStorage('borebill_cash', [
            { id: 'c1', type: 'diesel', amount: 20000, litres: 200, rate: 100, date: `${M}-01`, rigId: R1, holderId: 'u1', createdAt: 'x', updatedAt: 'x' },
            { id: 'c2', type: 'expense', category: 'loan_emi', categoryLabel: 'Loan EMI', amount: 28000, date: `${M}-01`, rigId: R1, holderId: 'u1', createdAt: 'x', updatedAt: 'x' },
            { id: 'c3', type: 'expense', category: 'food', categoryLabel: 'Food', amount: 2000, date: `${M}-01`, rigId: R2, holderId: 'u1', createdAt: 'x', updatedAt: 'x' }
        ]);
    }, M, R1, R2);
    await wait(300);
}

await freshCompany();
await step('M0 no bills yet: no card of zeros on Bills', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    check('M0 no bills yet: no card of zeros on Bills', await app(() => !document.getElementById('historyTotalsStrip').offsetParent));
});
await step('M1 owner: the totals card on Bills ends with this month profit', async () => {
    await seed('owner');
    await app(() => { window.boreBillApp.renderHistoryList(''); window.boreBillApp.switchTab('tab-history'); }); await wait(500);
    const t = await app(() => { const l = document.getElementById('moneyLine'); return l && !l.hidden ? l.innerText : ''; });
    check('M1 owner: the totals card on Bills ends with this month profit', /^[A-Z][a-z]+ profit\s+₹1,00,000$/.test(t.trim()), t);
    const row = await app(() => { const l = document.getElementById('moneyLine'); const c = document.getElementById('historyTotalsStrip'); const a = l.getBoundingClientRect(); const b = c.getBoundingClientRect(); return { inCard: l.parentElement === c, wide: Math.abs(a.width - b.width) <= 3, tall: a.height >= 44, last: Math.abs(a.bottom - b.bottom) <= 2 }; });
    check('M1b it is one full row at the end of the card', Object.values(row).every(Boolean), row);
    await p.screenshot({ path: `${OUT}/bills-profit.png` });
    await app(() => document.getElementById('moneyLine').click()); await wait(400);
    check('M1c a tap opens Money', /Profit/.test(await app(() => document.querySelector('.tt-sheet')?.innerText || '')));
    await app(() => document.querySelector('.tt-sheet .is-close')?.click()); await wait(300);
});
await step('M2 owner: Menu has a Money tile with a 3D icon', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(500);
    const t = await app(() => { const b = [...document.querySelectorAll('.menu-tile')].find((x) => /Money/.test(x.innerText)); return b ? [b.innerText, !!b.querySelector('.is-3d svg')] : null; });
    check('M2 owner: Menu has a Money tile with a 3D icon', t && /profit ₹1,00,000/.test(t[0]) && t[1], t);
});
await step('M3 owner: Money sheet: profit, boxes, spent groups, each rig', async () => {
    await app(() => [...document.querySelectorAll('.menu-tile')].find((x) => /Money/.test(x.innerText)).click()); await wait(500);
    const t = await app(() => document.querySelector('.tt-sheet')?.innerText || '');
    check('M3 owner: Money sheet: profit, boxes, spent groups, each rig',
        /Profit/.test(t) && /₹1,00,000/.test(t) && /Billed\s*₹1,50,000/.test(t) && /Got\s*₹1,10,000/.test(t) && /To collect\s*₹40,000/.test(t)
        && /Spent · ₹50,000/.test(t) && /Loan EMI\s*₹28,000/.test(t) && /Diesel\s*₹20,000/.test(t) && /Each rig/.test(t), t.slice(0, 900));
    const fits = await app(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.tt-sheet .mn-boxes, .tt-sheet .mn-card')].every((e) => e.scrollWidth <= e.clientWidth + 1));
    check('M3b nothing too wide at phone width', fits);
    await p.screenshot({ path: `${OUT}/money-all.png` });
});
await step('M4 owner: tap Rig 2 shows only Rig 2', async () => {
    await app(() => [...document.querySelectorAll('.tt-sheet .tt-seg label')].find((x) => x.textContent.trim() === 'Rig 2').click()); await wait(300);
    const t = await app(() => document.querySelector('.tt-sheet .mn-profit')?.innerText || '');
    check('M4 owner: tap Rig 2 shows only Rig 2', /₹48,000/.test(t) && /Billed ₹50,000 − Spent ₹2,000/.test(t), t);
    await p.screenshot({ path: `${OUT}/money-rig2.png` });
    await app(() => document.querySelector('.tt-sheet .is-close')?.click()); await wait(300);
});
await step('M6 owner with one rig: no rig chips and no stray text', async () => {
    await app((R1) => { const a = JSON.parse(localStorage.getItem('drillrig_access_v1')); a.rigs = a.rigs.filter((r) => r.id === R1); localStorage.setItem('drillrig_access_v1', JSON.stringify(a)); }, R1);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
    await app(() => window.boreBillApp.openMoney()); await wait(400);
    const t = await app(() => document.querySelector('.tt-sheet')?.innerText || '');
    check('M6 owner with one rig: no rig chips and no stray text', !/null|undefined|All rigs|Each rig/.test(t) && /Profit|Loss/.test(t), t.slice(0, 400));
    await app(() => document.querySelector('.tt-sheet .is-close')?.click()); await wait(300);
});
await step('M5 manager: no Money tile, no Bills line', async () => {
    await seed('manager');
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    const line = await app(() => { const l = document.getElementById('moneyLine'); return !!l && !l.hidden; });
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    const tile = await app(() => [...document.querySelectorAll('.menu-tile')].some((x) => /Money/.test(x.innerText)));
    check('M5 manager: no Money tile, no Bills line', !line && !tile, { line, tile });
});
await finish();
