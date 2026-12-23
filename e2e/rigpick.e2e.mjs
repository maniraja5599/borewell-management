// New Bill "Which rig?" (W1, 15 Dec 2026) and pipe stock under the casing cards.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/rigpick.e2e.mjs                             (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish } = await startHarness('rigpick');
const pad = (n) => String(n).padStart(2, '0');
const d = new Date();
const M = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const R1 = '00000000-0000-4000-8000-00000000bb01';
const R2 = '00000000-0000-4000-8000-00000000bb02';

async function seed(rigCount = 2) {
    await app((R1, R2, rigCount) => {
        const rigs = [{ id: R1, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false },
            { id: R2, name: 'Rig 2', bill_prefix: 'SN', is_default: false, active: true, archived: false }].slice(0, rigCount);
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role: 'owner', perms: {},
            rigs, companies: [], invites: [], currentRigId: R1, updatedAt: Date.now() }));
    }, R1, R2, rigCount);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
    await app((M, R1, R2) => {
        const a = window.boreBillApp;
        const bill = (id, rigId, p7, p10) => ({ id, billNo: id, billDate: `${M}-02`, createdAt: `${M}-02T10:00:00Z`, custName: `Cust ${id}`, rigId,
            snapshot: { docType: 'INVOICE', grandTotal: 90000, totalDepth: 400, pvc7Length: p7, pvc10Length: p10 }, payments: [] });
        a.history = [bill('SM-1', R1, 60, 20), bill('SN-1', R2, 40, 0)];
        a.saveToStorage('borebill_history', a.history);
        a.saveToStorage('borebill_stock', [
            { id: 's1', type: 'opening', date: `${M}-01`, casing1Ft: 400, casing2Ft: 40, rigId: R1, createdAt: 'x' },
            { id: 's2', type: 'purchase', date: `${M}-01`, casing1Ft: 200, casing2Ft: 0, rigId: R2, createdAt: 'x' }
        ]);
        a.switchTab('tab-bill');
        a.startNewBill({ fresh: true, quiet: true });
    }, M, R1, R2);
    await wait(500);
}
const box = () => app(() => {
    const b = document.getElementById('nbRigBox');
    return b ? { hidden: b.hidden, cls: b.className, txt: b.innerText, h: b.getBoundingClientRect().height,
        cards: [...b.querySelectorAll('.nbrig-card')].map((c) => ({ txt: c.innerText, on: c.classList.contains('is-on'), h: c.getBoundingClientRect().height })),
        fits: [...b.querySelectorAll('.nbrig-card, .nbrig-bar')].every((e) => e.scrollWidth <= e.clientWidth + 1) } : null;
});
const lines = () => app(() => Object.fromEntries([...document.querySelectorAll('.nb-stock-line')].map((l) => [l.dataset.casing, l.hidden ? '' : `${l.textContent}|${l.className}`])));
const setFt = (id, v) => app((id, v) => { const i = document.getElementById(id); i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); }, id, v);

await freshCompany();
await step('N1 new bill opens with big rig cards, last rig ticked', async () => {
    await seed();
    const b = await box();
    check('N1 new bill opens with big rig cards, last rig ticked', b && !b.hidden && /is-open/.test(b.cls) && b.cards.length === 2 && b.cards[0].on && !b.cards[1].on
        && /Bills SM/.test(b.cards[0].txt) && /340 ft/.test(b.cards[0].txt) && /160 ft/.test(b.cards[1].txt) && b.cards.every((c) => c.h >= 56) && b.fits, b);
    const chip = await app(() => document.getElementById('rigPickerBtn'));
    check('N1b no second place to pick the rig (the old chip is gone)', chip === null);
    await p.screenshot({ path: `${OUT}/rigpick-open.png` });
});
await step('N2 tap Rig 2 → small bar, Rig 2 is current', async () => {
    await app(() => document.querySelectorAll('#nbRigBox .nbrig-card')[1].click()); await wait(300);
    const b = await box();
    const cur = await app(() => JSON.parse(localStorage.getItem('drillrig_access_v1')).currentRigId);
    check('N2 tap Rig 2 → small bar, Rig 2 is current', /is-closed/.test(b.cls) && /Rig 2/.test(b.txt) && /Change/.test(b.txt) && /Stock comes from this rig/.test(b.txt) && b.h <= 60 && cur === R2, { b, cur });
    await p.screenshot({ path: `${OUT}/rigpick-bar.png` });
});
await step('N3 casing stock lines follow the rig and the feet', async () => {
    await setFt('pvc7Length', 50); await wait(250);
    let l = await lines();
    check('N3a Rig 2: 7" Stock 8 → 5.5 pipes (green)', /^Stock 8 → 5\.5 pipes\|.*is-ok/.test(l.casing1) && /^Stock 0 pipes\|/.test(l.casing2), l);
    await setFt('pvc7Length', 200); await wait(250);
    l = await lines();
    check('N3b too many feet: red, 2 pipes short', /^Stock 8 pipes · 2 pipes short\|.*is-bad/.test(l.casing1), l);
    await app(() => { const n = document.getElementById('custName'); n.value = 'Ravi'; n.dispatchEvent(new Event('input', { bubbles: true })); window.boreBillApp.calculateAndRender(); window.boreBillApp.openBillSection?.('drill'); document.querySelectorAll('.toast, .app-toast').forEach((t) => t.remove()); }); await wait(300);
    await app(() => document.getElementById('pvc7Length').scrollIntoView({ block: 'center' })); await wait(400);
    await p.screenshot({ path: `${OUT}/rigpick-short.png` });
    await app(() => document.querySelector('#nbRigBox .nbrig-change').click()); await wait(250);
    const b = await box();
    check('N3c Change opens the cards again', /is-open/.test(b.cls) && b.cards[1].on, b.cls);
    await app(() => document.querySelectorAll('#nbRigBox .nbrig-card')[0].click()); await wait(300);
    l = await lines();
    check('N3d Rig 1: 7" Stock 17 → 7 pipes', /^Stock 17 → 7 pipes/.test(l.casing1) && /^Stock 1 pipe/.test(l.casing2), l);
});
await step('N4 quotation and drilling only take no pipe', async () => {
    await app(() => document.querySelector('#docTypePills [data-doc="QUOTATION"]').click()); await wait(300);
    let l = await lines();
    check('N4a quotation: not taken', /^Quotation · stock not used/.test(l.casing1), l);
    await app(() => document.querySelector('#docTypePills [data-doc="INVOICE"]').click()); await wait(200);
    await app(() => window.boreBillApp.setPvc7Mode('drill')); await wait(250);
    l = await lines();
    check('N4b drilling only: no pipe taken', /^No pipe from stock/.test(l.casing1), l);
    await app(() => window.boreBillApp.setPvc7Mode('pipe')); await wait(150);
});
await step('N5 fresh bill asks again; typing folds the cards', async () => {
    await app(() => window.boreBillApp.startNewBill({ fresh: true, quiet: true })); await wait(400);
    let b = await box();
    check('N5a fresh bill: cards open, Rig 1 ticked', /is-open/.test(b.cls) && b.cards[0].on, b.cls);
    await setFt('pvc10Length', 20); await wait(250);
    b = await box();
    check('N5b typing folds them into the bar', /is-closed/.test(b.cls) && /Rig 1/.test(b.txt), b.cls);
});
await step('N6 same look at 360 and 430 wide', async () => {
    for (const width of [360, 430]) {
        await p.setViewport({ width, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(300);
        let b = await box();
        const barOk = b.fits && b.h <= 60;
        await app(() => document.querySelector('#nbRigBox .nbrig-change').click()); await wait(250);
        b = await box();
        check(`N6 ${width}px: bar and cards fit`, barOk && b.fits && b.cards.every((c) => c.h >= 56 && c.h <= 70), b.cards);
        await app(() => document.querySelectorAll('#nbRigBox .nbrig-card')[0].click()); await wait(200);
    }
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
});
await step('N7 saved bill: locked rig chip', async () => {
    await app(() => { const a = window.boreBillApp; a.loadedHistoryBillId = 'SN-1'; a.calculateAndRender(); }); await wait(300);
    const b = await box();
    const bar = await app(() => document.querySelector('#nbRigBox .nbrig-bar')?.className || '');
    check('N7 saved bill: locked rig chip', /is-locked/.test(bar) && /Rig 2/.test(b.txt) && !/Change/.test(b.txt), { bar, b });
    await app(() => window.boreBillApp.startNewBill({ fresh: true, quiet: true })); await wait(300);
});
await step('N8 one rig: no box, stock lines still there', async () => {
    await seed(1);
    const b = await box();
    await setFt('pvc7Length', 40); await wait(250);
    const l = await lines();
    check('N8 one rig: no box, stock lines still there', b.hidden && /^Stock 25 → 23 pipes/.test(l.casing1), { b, l });
});
await finish();
