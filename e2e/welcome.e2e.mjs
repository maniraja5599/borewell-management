// First-time demo bill (v2.35): the two welcome screens and the sample bill.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/welcome.e2e.mjs                             (in another)
// A: a business with no bills sees the welcome once (Next → Start my first bill), never again.
// B: "See a sample bill" on the checklist opens a SAMPLE with the business's rates; nothing is saved.
// C: placeholder name or an existing bill → no welcome.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish } = await startHarness('welcome');

async function newPhone(brandName = 'Sri Murugan Borewells') {
    await freshCompany();
    await app((name) => {
        localStorage.removeItem('drillrig_welcome_tour_done');
        localStorage.setItem('borebill_brand', JSON.stringify({ companyName: name, phones: '+91 9842712345', billPrefix: 'SM', nextBillSeq: 101, nextQuoteSeq: 101, address: 'Namakkal' }));
    }, brandName);
    await p.reload({ waitUntil: 'networkidle0' });
}
const shown = (sel) => app((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);
async function until(sel, ms = 9000) {
    for (let t = 0; t < ms; t += 250) { if (await shown(sel)) return true; await wait(250); }
    return false;
}

await step('A welcome shows once', async () => {
    await newPhone();
    check('A1 welcome opens for a new business', await until('#welcomeTour'));
    check('A1 after the loading screen', !(await shown('#appSplashScreen:not(.fade-out)')));
    await wait(500);
    await p.screenshot({ path: `${OUT}/A1-welcome.png` });
    const t1 = await app(() => document.getElementById('welcomeTitle')?.textContent);
    check('A1 page 1 = what the customer gets', /customer gets/.test(t1 || ''), t1);
    const co = await app(() => document.querySelector('#welcomeTour .ob-co')?.textContent);
    check('A1 shows the business name', co === 'Sri Murugan Borewells', co);
    await app(() => document.querySelector('#welcomeTour .ob-cta').click());
    await wait(300);
    const t2 = await app(() => document.getElementById('welcomeTitle')?.textContent);
    check('A2 Next → 3 steps', /3 steps/.test(t2 || ''), t2);
    await p.screenshot({ path: `${OUT}/A2-steps.png` });
    await app(() => document.querySelector('#welcomeTour .ob-cta').click());
    await wait(800);
    check('A3 Start my first bill closes it', !(await shown('#welcomeTour')));
    const focus = await app(() => document.activeElement?.id);
    check('A3 customer box is ready', focus === 'quickCustSearchInput', focus);
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(5500);
    check('A4 not shown again', !(await shown('#welcomeTour')));
});

await step('B sample bill', async () => {
    check('B1 checklist has "See a sample bill"', await until('.fbg-sample'));
    const before = await app(() => ({ bills: window.boreBillApp.history.length, customers: window.boreBillApp.customers.length, state: JSON.stringify(window.boreBillApp.state) }));
    await app(() => document.querySelector('.fbg-sample').click());
    check('B2 sheet opens', await until('#sampleBillSheet'));
    await wait(300);
    await p.screenshot({ path: `${OUT}/B2-sample.png` });
    const r = await app(() => {
        const a = window.boreBillApp;
        const sheet = document.getElementById('sampleBillSheet');
        return { total: (sheet.querySelector('.ob-total strong, .gt-value')?.textContent || ''), mark: !!sheet.querySelector('.ob-mark'), base: a.rates.baseDrillingRate };
    });
    check('B2 stamped SAMPLE with a balance', r.mark && /₹[\d,]+/.test(r.total), r);
    await app(() => document.querySelector('#sampleBillSheet .ob-cta').click());
    await wait(700);
    check('B3 Make my own bill closes it', !(await shown('#sampleBillSheet')));
    const after = await app(() => ({ bills: window.boreBillApp.history.length, customers: window.boreBillApp.customers.length, state: JSON.stringify(window.boreBillApp.state) }));
    check('B3 nothing saved or changed', after.bills === before.bills && after.customers === before.customers && after.state === before.state,
        { before: before.bills, after: after.bills });
    await app(() => document.querySelector('.fbg-sample').click());
    await until('#sampleBillSheet');
    await app(() => document.querySelector('#sampleBillSheet .ob-x').click());
    await wait(500);
    check('B4 ✕ closes it', !(await shown('#sampleBillSheet')));
});

await step('C no welcome when not a first bill', async () => {
    await newPhone('Your Borewell Company');
    await wait(5500);
    check('C1 placeholder name → no welcome (name is asked first)', !(await shown('#welcomeTour')));
    await newPhone();
    await app(() => { localStorage.setItem('drillrig_welcome_tour_done', '1'); });
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(5500);
    check('C2 already seen → no welcome', !(await shown('#welcomeTour')));
});

await finish();
