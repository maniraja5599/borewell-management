// New users → first bill: the "Your first bill · 1 minute" card on Bills, the 4-box quick form,
// "Make bill" fills the normal New Bill and opens its preview; the card goes once a bill is saved.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/firstbill.e2e.mjs                           (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish } = await startHarness('firstbill');
const cardText = () => app(() => { const c = document.getElementById('firstBillCard'); return c && !c.hidden ? c.innerText : ''; });

await freshCompany();
await step('F1 no bills: card on Bills with 3 steps, rate done', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(500);
    const t = await cardText();
    check('F1 no bills: card on Bills with 3 steps, rate done', /Your first bill · 1 minute/.test(t) && /1 of 3 done/.test(t) && /₹90\/ft/.test(t) && /Make my first bill/.test(t), t);
    await p.screenshot({ path: `${OUT}/f1-card.png` });
});
await step('F2 quick form: 4 boxes, total, half bill kept', async () => {
    await app(() => [...document.querySelectorAll('#firstBillCard button')].find((b) => /first bill/.test(b.innerText)).click()); await wait(500);
    await p.type('#fbName', 'Murugan'); await p.type('#fbPhone', '9876543210'); await p.type('#fbVillage', 'Paramathi'); await p.type('#fbDepth', '450'); await p.type('#fbCasing', '60');
    await wait(200);
    const t = await app(() => document.querySelector('.tt-sheet')?.innerText || '');
    const est = await app(() => document.querySelector('.fb-total-v')?.textContent);
    check('F2 quick form: 4 boxes and a total', /Customer name/.test(t) && /Depth drilled/.test(t) && /₹/.test(est || ''), est);
    await p.screenshot({ path: `${OUT}/f2-form.png` });
    await app(() => document.querySelector('.tt-sheet .is-close').click()); await wait(300);
    const c = await cardText();
    check('F2b card remembers the half bill (Murugan · 450 ft)', /Murugan/.test(c) && /450 ft/.test(c) && /Finish my first bill/.test(c), c);
});
await step('F3 Make bill: New Bill filled, preview opens with the same total', async () => {
    const est = await app(() => { [...document.querySelectorAll('#firstBillCard button')].find((b) => /first bill/.test(b.innerText)).click(); return null; });
    void est; await wait(500);
    const e1 = await app(() => document.querySelector('.fb-total-v')?.textContent);
    await app(() => [...document.querySelectorAll('.tt-sheet button')].find((b) => /Make bill/.test(b.innerText)).click());
    await wait(2200);
    const rc = await app(() => ({
        vis: document.getElementById('billReceiptPreviewWrapper')?.offsetParent !== null,
        cust: document.getElementById('receiptCustomerBox')?.textContent.replace(/\s+/g, ' ') || '',
        depth: document.getElementById('rcptTotalDepth')?.textContent || '',
        grand: document.getElementById('rcptGrandTotal')?.textContent || ''
    }));
    check('F3 Make bill: preview opens with Murugan, 450 ft', rc.vis && /Murugan/.test(rc.cust) && /450/.test(rc.depth), rc);
    check('F3b preview total = the quick form total', e1 && rc.grand.replace(/\D/g, '') === e1.replace(/\D/g, ''), { e1, grand: rc.grand });
    await p.screenshot({ path: `${OUT}/f3-preview.png` });
});
await step('F4 card hidden once a bill exists', async () => {
    await app(() => { const a = window.boreBillApp; a.history = [{ id: 'b1', billNo: 'SM-101', snapshot: { docType: 'INVOICE' } }]; });
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    check('F4 card hidden once a bill exists', (await cardText()) === '');
});
await finish();
