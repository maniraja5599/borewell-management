// 2 Charging (option A) in a real phone-sized browser, server calls faked: owner's "Pay for rigs"
// (rigs, months, price not set yet = Pay disabled, nothing locks), Bills reminder 15 days before the
// free time ends, past payments listed; a manager gets none of it.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/pay.e2e.mjs                                 (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, rpcStub } = await startHarness('pay');
const R1 = '00000000-0000-4000-8000-00000000aa01';
const R2 = '00000000-0000-4000-8000-00000000aa02';
rpcStub('drillrig_my_payments', () => [{ id: 3, rig_ids: [R1], months: 1, amount: 249, utr: '111122223333', status: 'confirmed', created_at: '2026-12-01T10:00:00Z' }]);

async function as(role, endsInDays) {
    await app((role, R1, R2, endsInDays) => {
        const end = new Date(Date.now() + endsInDays * 864e5).toISOString();
        const rigs = [{ id: R1, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false, trial_ends_at: end, paid_until: null },
            { id: R2, name: 'Rig 2', bill_prefix: 'SN', is_default: false, active: true, archived: false, trial_ends_at: '2027-03-31T18:29:59Z', paid_until: null }];
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms: {},
            rigs, companies: [], invites: [], currentRigId: R1, updatedAt: Date.now() }));
    }, role, R1, R2, endsInDays);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
}

await freshCompany();
await step('P1 owner: no Bills "Pay now" card while the price is not set, even 6 days before the end', async () => {
    await as('owner', 6);
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    const shown = await app(() => { const c = document.getElementById('payCard'); return !!c && !c.hidden; });
    check('P1 owner: no Bills "Pay now" card while the price is not set, even 6 days before the end', !shown);
});
await step('P2 owner: Pay sheet: rigs ticked, months, price not set → Pay off', async () => {
    await app((R1) => window.boreBillApp.openPay({ rigId: R1 }), R1); await wait(700);
    const s = await app(() => ({ t: document.querySelector('.tt-sheet')?.innerText || '', ticked: [...document.querySelectorAll('.tt-sheet .py-rig input')].map((x) => x.checked),
        go: document.querySelector('.tt-sheet .py-go')?.disabled, wide: document.documentElement.scrollWidth > innerWidth + 1 }));
    check('P2 owner: Pay sheet: rigs ticked, months, price not set → Pay off',
        /Pay for your rigs/.test(s.t) && /Free until 31 March 2027/.test(s.t) && /50% off for life/.test(s.t) && /6 months/.test(s.t) && /SAVE 10%/.test(s.t)
        && /price will be shown here before 1 March 2027/.test(s.t) && s.go === true && s.ticked.join() === 'true,false' && !s.wide, s);
    check('P3 owner: past payments listed with status', /Your payments/.test(s.t) && /₹249/.test(s.t) && /111122223333/.test(s.t) && /Paid/.test(s.t), s.t.slice(-300));
    await p.screenshot({ path: `${OUT}/pay-sheet.png` });
    await app(() => document.querySelector('.tt-sheet .is-close')?.click()); await wait(300);
});
await step('P4 owner: Menu → Plan chip → sheet has a Pay button', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(500);
    await app(() => { document.getElementById('accSignedOut').hidden = true; document.getElementById('accSignedIn').hidden = false; }); await wait(300);
    await app(() => document.getElementById('accPlanChip')?.click()); await wait(400);
    const t = await app(() => document.querySelector('.tt-sheet .plan-pay')?.innerText || '');
    await app(() => document.querySelector('.tt-sheet .plan-pay')?.click()); await wait(600);
    const pay = await app(() => document.querySelector('.tt-sheet')?.innerText || '');
    check('P4 owner: Menu → Plan chip → sheet has a Pay button that opens Pay', /Pay for rigs/.test(t) && /Pay for your rigs/.test(pay), { t, pay: pay.slice(0, 80) });
    await app(() => document.querySelector('.tt-sheet .is-close')?.click()); await wait(300);
});
await step('P5 owner: no Bills card while the free time is far away', async () => {
    await as('owner', 100);
    const shown = await app(() => { const c = document.getElementById('payCard'); return !!c && !c.hidden; });
    check('P5 owner: no Bills card while the free time is far away', !shown);
});
await step('P6 manager: no Pay card, no Pay button', async () => {
    await as('manager', 6);
    const card = await app(() => { const c = document.getElementById('payCard'); return !!c && !c.hidden; });
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    const b = await app(() => !!document.querySelector('.plan-pay'));
    const opened = await app(() => !!window.boreBillApp.openPay?.());
    check('P6 manager: no Pay card, no Pay button', !card && !b && !opened, { card, b, opened });
});
await finish();
