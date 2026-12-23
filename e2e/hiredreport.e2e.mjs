// Reports › Rigs I hire (owner, 24 Dec 2026, canvas "Hired rig report"): the rig's file, my own copy with the
// profit, all rigs; who sees what; Excel and PDF are saved; every phone width.
//   npx vite preview --port 4173   ·   node e2e/hiredreport.e2e.mjs
import fs from 'node:fs';
import { startHarness, wait } from './harness.mjs';

const { p, OUT, DL, check, app, step, freshCompany, finish, popupProblems } = await startHarness('hiredreport');
const R1 = '00000000-0000-4000-8000-00000000cd01';
const now = new Date(); const pad = (n) => String(n).padStart(2, '0');
const TODAY = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
async function seed(role = 'owner', { rigs = 2, perms = {} } = {}) {
    await app((role, R1, perms) => localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Test Borewells', role, perms, rigs: [{ id: R1, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false }], companies: [], invites: [], currentRigId: R1, updatedAt: Date.now() })), role, R1, perms);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(700);
    await app((day, R1, n) => {
        const a = window.boreBillApp; const rates = { kind: 'flat', perFt: 80, slabs: [], bata: 2000 };
        a.brand = { ...a.brand, workAs: n ? 'agent' : 'rig' };
        const bill = (no, name, place, ft, total, h, pays = []) => ({ id: `b${no}`, billNo: `SM-${no}`, billDate: day, createdAt: `${day}T0${no}:00:00Z`, custName: name, custPhone: '9842700077', custLocation: place, rigId: R1,
            snapshot: { docType: 'INVOICE', grandTotal: total, totalDepth: ft, pvc7Length: 40, billItems: [] }, hire: { id: h, name: h, rates, pipe: { casing1: 'mine' }, pipeRate: { casing1: 5000 }, pipeFt: 20, cost: ft * 80 + 2000, pipes: 2, pipeCost: 10000 }, payments: pays });
        a.history = n ? [bill(1, 'Kumar', 'Rasipuram', 500, 62000, 'h1', [{ id: 'p1', date: day, createdAt: `${day}T08:00:00Z`, amount: 20000, mode: 'Paid to rig', toRig: 'h1' }]), ...(n > 1 ? [bill(2, 'Ravi', 'Attur', 600, 72000, 'h2')] : [])] : [{ ...bill(3, 'Own', 'Salem', 300, 40000, 'x'), hire: undefined }];
        a.saveToStorage('borebill_history', a.history);
        a.saveToStorage('borebill_dealers', [{ id: 'h1', hire: true, name: 'Sri Vinayaga Borewells Namakkal', phone: '9843011223', place: 'Namakkal', rates }, { id: 'h2', hire: true, name: 'Kongu Rigs', phone: '', place: 'Rasipuram', rates }].slice(0, n));
        a.saveToStorage('borebill_cash', n ? [{ id: 'c1', type: 'expense', category: 'rig_hire', amount: 10000, date: day, createdAt: `${day}T07:00:00Z`, paidBy: 'upi', hirePay: true, hireId: 'h1', hireName: 'h1', hireNote: 'secret', rigId: R1 }] : []);
        a.switchTab('tab-brand');
    }, TODAY, R1, rigs);
    await wait(300);
}
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText.replace(/\s+/g, ' ') || '');
const inTop = async (sel, re) => { const ok = await app((sel, src) => { const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll(sel)].find((x) => x.getClientRects().length && new RegExp(src).test(String(x.innerText || '').trim())); b?.click(); return !!b; }, sel, re.source); await wait(300); return ok; };
const closeAll = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
const open = async (opts) => { await closeAll(); await app((o) => { window.boreBillApp.openReport('hires', o); }, opts); await wait(350); };
const saved = async (ext) => { for (let i = 0; i < 60; i += 1) { const f = fs.readdirSync(DL).find((x) => x.endsWith(ext)); if (f) { await wait(150); const b = fs.readFileSync(`${DL}/${f}`); fs.renameSync(`${DL}/${f}`, `${OUT}/${f}`); return { f, b }; } await wait(100); } return null; };
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const keys = async () => { await closeAll(); await app(() => { window.boreBillApp.openReports(); }); await wait(300); return app(() => [...document.querySelectorAll('[data-report]')].map((x) => x.dataset.report)); };

await freshCompany();
await step('H1 the line in Reports', async () => {
    await seed('owner', { rigs: 0 });
    check('H1a not there for a business that hires no rig', !(await keys()).includes('hires') && !/Dealers, rigs/i.test(await top()));
    await seed();
    const k = await keys();
    check('H1b after Dealers, when a rig is hired', k.indexOf('hires') === k.indexOf('dealers') + 1 && /Dealers, rigs, staff, work/i.test(await top()), k);
    await shot('list');
});
await step('H2 all rigs: only for me', async () => {
    await inTop('[data-report]', /^Rigs I hire/);
    const t = await top();
    check('H2 totals of both rigs, no "Who is it for?", no WhatsApp', /₹92,000/.test(t) && /₹30,000/.test(t) && /₹62,000/.test(t) && !/Who is it for/.test(t) && !/Send on WhatsApp/.test(t) && /only for you/.test(t), t);
    await shot('all');
});
await step('H3 one rig: the file for the rig', async () => {
    await inTop('.tt-sheet .lg-from, .tt-sheet .rx-who button', /All rigs/); await inTop('.tt-picks button, .tt-picks label', /^Sri Vinayaga/);
    const t = await top();
    check('H3a its own work and money, no party price', /₹42,000/.test(t) && /₹30,000/.test(t) && /₹12,000/.test(t) && !/62,000/.test(t) && /Send on WhatsApp/.test(t) && /1 bore, 2 payments/.test(t), t);
    await shot('rig');
    await inTop('button', /^Download$/); const y = await saved('.pdf');
    check('H3b PDF', y?.b.slice(0, 5).toString() === '%PDF-' && /Rig-account-Sri-Vinayaga/.test(y.f), y?.f);
    await inTop('.tt-seg label', /^Excel$/); await inTop('button', /^Send on WhatsApp$/); const x = await saved('.xlsx');
    check('H3c Excel has no party price, bill number or note of mine', x && !/62000|SM-1|secret|98427/.test(x.b.toString('latin1')) && /42000/.test(x.b.toString('latin1')), x?.f);
});
await step('H4 my own copy', async () => {
    await inTop('.tt-seg label', /^Me only$/);
    const t = await top();
    check('H4a party bill, rig cost, profit; no WhatsApp', /₹62,000/.test(t) && /₹42,000/.test(t) && /Profit ₹10,000/.test(t) && !/Send on WhatsApp/.test(t), t);
    await shot('me');
    await inTop('.tt-seg label', /^PDF$/); await inTop('button', /^Download$/); const y = await saved('.pdf');
    check('H4b the name says my copy', /my-copy/.test(y?.f || ''), y?.f);
    await inTop('.tt-sheet .rx-who button', /Sri Vinayaga/); await inTop('.tt-picks button, .tt-picks label', /^All rigs/);
    check('H4c back to all rigs: still no WhatsApp', !/Send on WhatsApp/.test(await top()) && !/Who is it for/.test(await top()));
});
await step('H5 from the rig page', async () => {
    await closeAll(); await app(() => { window.boreBillApp.openHire ? window.boreBillApp.openHire('h1') : window.boreBillApp.openHires(); }); await wait(400);
    if (!/I have to pay/.test(await top())) await inTop('.lg-drow', /^Sri Vinayaga/);
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 1.5 }); await wait(250); const pr = await popupProblems(`page ${w}`); check(`H5a ${w} px: four buttons fit`, !pr.length, pr); }
    await shot('page');
    check('H5b Excel / PDF opens the report with this rig', await inTop('button', /^Excel \/ PDF$/) && /Who is it for/.test(await top()) && /Sri Vinayaga/.test(await top()), await top());
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 1.5 }); await wait(250); const pr = await popupProblems(`report ${w}`); check(`H5c ${w} px report fits`, !pr.length, pr); }
});
await step('H6 one rig only: already chosen', async () => { await seed('owner', { rigs: 1 }); await open(); check('H6', /Sri Vinayaga/.test(await top()) && /Send on WhatsApp/.test(await top()), await top()); });
await step('H7 who may see it', async () => {
    for (const r of ['manager', 'driver', 'viewer']) {
        await seed(r); const k = await keys(); await open();
        check(`H7 ${r}: not in the list and cannot be opened`, !k.includes('hires') && !(await app(() => !!document.querySelector('.tt-sheet .rx-chips'))), k);
    }
    await seed('office', { perms: { stock: true, expenses: true, reports: true } }); await open(); await inTop('.tt-sheet .rx-who button', /All rigs/); await inTop('.tt-picks button, .tt-picks label', /^Sri Vinayaga/);
    const t = await top(); check('H7 office: never the profit', !/Me only|Profit/.test(t), t);
});
await finish();
