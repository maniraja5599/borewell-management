// 2 Charging (option A) in a real phone-sized browser, server calls faked: owner's "Pay for rigs"
// (rigs, months, price not set yet = Pay disabled, nothing locks), Bills reminder 15 days before the
// free time ends, past payments listed; a manager gets none of it.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/pay.e2e.mjs                                 (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, rpcStub, popupProblems } = await startHarness('pay');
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
        /Pay for your rigs/.test(s.t) && /Free until 31 March 2027/.test(s.t) && /Your first year is half price/.test(s.t) && /6 months/.test(s.t) && /SAVE 10%/.test(s.t) && /SAVE 30%/.test(s.t)
        && /price will be shown here before 1 March 2027/.test(s.t) && s.go === true && s.ticked.join() === 'true,false' && !s.wide, s);
    check('P3 owner: past payments listed with status', /Your payments/.test(s.t) && /₹249/.test(s.t) && /111122223333/.test(s.t) && /Paid/.test(s.t), s.t.slice(-300));
    await p.screenshot({ path: `${OUT}/pay-sheet.png` });
    await app(() => document.querySelector('.tt-sheet .is-close')?.click()); await wait(300);
});
await step('P4 owner: Menu → Plan chip → My plan; Pay opens from the app', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(500);
    await app(() => { document.getElementById('accSignedOut').hidden = true; document.getElementById('accSignedIn').hidden = false; }); await wait(300);
    await app(() => document.getElementById('accPlanChip')?.click()); await wait(400);
    const t = await app(() => document.querySelector('.tt-sheet')?.innerText || '');
    check('P4 owner: Menu → Plan chip → My plan: nothing to pay while free', /My plan/.test(t) && /Nothing to pay now/.test(t) && !/Pay for/.test(t), t.slice(0, 200));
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

// The prices are on the server only (SQL 0067): 299, 179, 119, 99 a month; 2,499, 1,499, 999, 799 a year. With one: the sum, a saved coupon, My balance, and no UPI when they cover everything.
const plan = { rules: { on: true, you: 300, friend: 150, min_bills: 6, min_days: 10, new_business_days: 30, max: 0, min_paid: 300 }, me: { done: 0, left: null, each: 300, next_double: false }, code: 'SRIMK7P2', referrals: [], events: [],
    coupons: [], offers: [{ code: 'RIG10', kind: 'percent', value: 10 }], balance: { now: 300, list: [] }, plan: { month: [299, 179, 119, 99], year: [2499, 1499, 999, 799], order: [R1, R2], founding: true }, referred_by: null, can_enter_referral: false };
let answer = plan; let quote = null; const sent = [];
rpcStub('drillrig_my_rewards', () => answer);
rpcStub('drillrig_pay_quote', () => quote);
let own = null; let state = { status: 'open' }; const asked = [];
rpcStub('drillrig_pay_order', () => own || { ok: false }); rpcStub('drillrig_pay_state', (b) => { asked.push(b.p_order); return state; });
rpcStub('drillrig_submit_payment', (b) => { sent.push(b); return b.p_amount === 0 ? { ok: true, id: 9, paid: true, left: 151 } : { ok: true, id: 8, paid: false, left: 0 }; });
const sheet = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText.replace(/\s+/g, ' ') || '');
const press = (re) => app((x) => { const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button')].find((y) => new RegExp(x).test(y.innerText)); b?.click(); return !!b; }, re.source);
async function sizes(name) {
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 860, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(200);
        const probs = await popupProblems(name);
        const wide = await app(() => document.documentElement.scrollWidth > innerWidth + 1);
        check(`${name}: fits at ${w}, nothing overlapping`, !wide && !probs.length, { wide, probs });
        await p.screenshot({ path: `${OUT}/${name}-${w}.png` });
    }
}
await step('P7 a price: two rigs together, coupon and balance come off, the server says the amount', async () => {
    await as('owner', 6);
    quote = { ok: true, count: 2, months: 12, full: 5736, ahead: 1738, sum: 3998, founding: 1999, after: 1999, coupon: { code: 'RIG10', kind: 'percent', value: 10, off: 200 }, balance: 300, left: 0, total: 1499 };
    await app(() => window.boreBillApp.openPay()); await wait(700);
    const t = await sheet();
    check('P7a the sum, line by line', /Rig 1 First rig .*?₹2,499 a year Rig 2 Second rig .*?₹1,499 ₹1,000 less/.test(t) && /Add one more rig: ₹999 a year The third rig costs less than the second\./.test(t) && /2 rigs, 1 year ₹3,998 Half price, first year − ₹1,999 Coupon RIG10, 10% off − ₹200 From my balance − ₹300 To pay ₹1,499/.test(t) && /Pay ₹1,499 by UPI/.test(t) && /1 month ₹239\/month 6 months ₹215\/month SAVE 10% 1 year ₹167\/month SAVE 30%/.test(t) && /If you hide a rig later Its money goes to another rig/.test(t), t);
    await sizes('pay-sum');
    await press(/^Pay ₹/); await wait(500);
    check('P7b UPI step with the same amount', /Pay to DrillRig ₹1,499/.test(await sheet()) && await app(() => /am=1499/.test(document.querySelector('.tt-sheet a.py-go').href)), await sheet());
    await app(() => { const i = document.getElementById('payUtr'); i.value = '434512345678'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await press(/I have paid/); await wait(500);
    check('P7c sent once, with the server amount', sent.length === 1 && sent[0].p_amount === 1499 && sent[0].p_utr === '434512345678' && sent[0].p_rigs.length === 2 && /Sent\. Thank you!/.test(await sheet()), sent);
    await press(/^Done/); await wait(300);
});
await step('P7x My plan while all is free: the price for every rig, and Pay (owner, 26 Dec 2026)', async () => {
    await as('owner', 90); await app(() => window.boreBillApp.openPlan()); await wait(900);
    const t = await sheet();
    check('P7x half price for two rigs, the full one crossed out, a month too', /Free till .*Nothing to pay now.*Your price after that, 2 rigs ₹1,999 a year ₹3,998 Half price in your first year, then ₹3,998\. Or ₹239 a month\./.test(t), t.slice(0, 500));
    const rates = await app(() => [...document.querySelectorAll('#planRates tbody tr')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
    check('P7r every rate is open: each place, half and full, a year and a month', rates.length > 1 && /^1st rig ₹[\d,]+ ?₹[\d,]+ ₹\d+$/.test(rates[0]) && /rig and more, each/.test(rates.at(-1)) && /Vehicles and staff are free/.test(await app(() => document.getElementById('planRates').innerText)), rates);
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 1500, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(200); check(`P7s rates fit at ${w}`, await app(() => { const c = document.getElementById('planRates').getBoundingClientRect(); return [...document.querySelectorAll('#planRates *')].every((e) => e.getBoundingClientRect().right <= c.right - 10); })); await p.screenshot({ path: `${OUT}/P7-rates-${w}.png` }); }
    await sizes('plan-price');
    await press(/^Pay now, keep the free days/); await wait(600);
    check('P7y opens the Pay page with both rigs', /Pay for your rigs/.test(await sheet()) && /2 rigs, 1 year ₹3,998/.test(await sheet()), await sheet());
    await app(() => document.querySelector('.tt-sheet .is-close')?.click()); await wait(300);
    await app(() => sessionStorage.setItem('drillrig_opened_from_play', '1')); await as('owner', 90);
    await app(() => window.boreBillApp.openPlan()); await wait(900);
    const play = await sheet();
    check('P7z in the Play app: no price, no Pay', /Free till/.test(play) && !/Your price|a year|Pay now/.test(play), play.slice(0, 400));
    await app(() => { sessionStorage.removeItem('drillrig_opened_from_play'); document.querySelector('.tt-sheet .is-close')?.click(); }); await as('owner', 6);
});
await step('P7d the own amount: pay, wait, the plan starts by itself', async () => {
    own = { ...quote, id: 'o1', paise: 149863 }; asked.length = 0;
    await app(() => { window.__noUpi = (e) => { if (e.target.closest?.('a[href^="upi:"]')) e.preventDefault(); }; document.addEventListener('click', window.__noUpi); window.boreBillApp.openPay(); }); await wait(700);
    check('P7d the price can go up: told', /The price can go up later\. We tell you 30 days before\./.test(await sheet()));
    await press(/^Pay ₹/); await wait(600);
    const t = await sheet();
    check('P7e the amount with paise, no UPI number to type', /Pay exactly ₹1,498\.63 2 rigs, 1 year The \.63 is only for you/.test(t) && /manirajacanara@ybl/.test(t) && !(await app(() => !!document.getElementById('payUtr'))) && await app(() => /am=1498\.63&/.test(document.querySelector('.tt-sheet a.py-go').href)), t);
    await sizes('pay-exact');
    await press(/Show a QR code/); await wait(400);
    check('P7f the QR code', await app(() => { const c = document.querySelector('.py-qr canvas'); return !!c && c.getBoundingClientRect().width === 200; }));
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('a.py-go').click()); await wait(1900);
    check('P7g waiting for the bank', /Waiting for the bank ₹1,498\.63 Usually 1 to 3 minutes/.test(await sheet()) && asked.includes('o1'), await sheet());
    await sizes('pay-wait');
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(300);
    const n = asked.length; await wait(5600); check('P7h closed: the phone stops asking', asked.length <= n + 1, [n, asked.length]);
    await app(() => window.boreBillApp.openPay()); await wait(500);
    check('P7i opened again: goes on waiting', /Waiting for the bank ₹1,498\.63/.test(await sheet()), await sheet());
    state = { status: 'paid', paise: 149863, utr: '434512345678', till: '2028-04-01T18:29:59Z' }; await wait(5600);
    check('P7j the plan is on', /Your plan is on Paid till 1 Apr 2028\. ₹1,498\.63 received, UPI number 434512345678\./.test(await sheet()), await sheet());
    await press(/^Done/); await wait(300);
});
await step('P7k the bank does not tell: after 10 minutes the UPI number', async () => {
    state = { status: 'open' }; sent.length = 0;
    await app(() => { const o = { id: 'o2', company: 'c1', paise: 149811, total: 1499, line: '2 rigs, 1 year', at: Date.now() - 11 * 60e3, paid: Date.now() - 11 * 60e3, rigs: JSON.parse(localStorage.getItem('drillrig_access_v1')).rigs.map((r) => r.id), months: 12 }; localStorage.setItem('drillrig_pay_order', JSON.stringify(o)); window.boreBillApp.openPay(); }); await wait(500);
    check('P7l says the money is safe', /The bank has not told us yet If you paid, your money is safe/.test(await sheet()), await sheet());
    await sizes('pay-late');
    await press(/Send the UPI number/); await wait(300);
    const t = await sheet(); check('P7m only the number, no second payment', /12-digit UTR/.test(t) && !/Open GPay|Copy UPI ID/.test(t), t);
    await app(() => { const i = document.getElementById('payUtr'); i.value = '434512345679'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await press(/I have paid/); await wait(500);
    check('P7n sent with the full sum', sent.length === 1 && sent[0].p_amount === 1499 && sent[0].p_months === 12 && /Sent\. Thank you!/.test(await sheet()) && await app(() => !localStorage.getItem('drillrig_pay_order')), sent);
    await press(/^Done/); await wait(300);
});
await step('P7o the Play Store app: no Pay page and no price', async () => {
    await app(() => sessionStorage.setItem('drillrig_opened_from_play', '1')); await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    check('P7o the Play Store app: no Pay page, no card', await app(() => !window.boreBillApp.openPay && !document.getElementById('payCard')));
    await app(() => sessionStorage.removeItem('drillrig_opened_from_play')); await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    own = null; state = { status: 'open' };
});
await step('P8 the price or the balance changed on another phone: nothing is paid with the old amount', async () => {
    quote = { ...quote, total: 1799, balance: 0 }; answer = plan;
    await app(() => window.boreBillApp.openPay()); await wait(700);
    answer = { ...plan, balance: { now: 0, list: [] } };
    await press(/^Pay ₹1,499/); await wait(700);
    const t = await sheet();
    check('P8 says it changed and shows the new sum', /The amount changed\. Check it once more\./.test(t) && /To pay ₹1,799/.test(t) && !/Pay to DrillRig/.test(t), t);
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(300);
});
await step('P9 the balance covers it: no UPI, no UTR', async () => {
    answer = { ...plan, offers: [] }; sent.length = 0;
    await app((R) => window.boreBillApp.openPay({ rigId: R }), R1); await wait(700);
    await press(/^1 month/); await wait(300);
    const t = await sheet();
    check('P9a ₹0 to pay, what is left, one button', /1 rig, 1 month ₹299 Half price, first year − ₹150 From my balance − ₹149 To pay ₹0 ₹151 left in My balance/.test(t) && /Use my balance/.test(t) && !/by UPI/.test(t.replace(/Your payments.*/, '')), t);
    await sizes('pay-balance');
    await press(/Use my balance/); await wait(600);
    check('P9b paid at once', sent.length === 1 && sent[0].p_amount === 0 && sent[0].p_utr === null && /Paid 1 rig · 1 month added\. ₹149 came from My balance, ₹151 is left\./.test(await sheet()), { sent, t: await sheet() });
    await press(/^Done/); await wait(300);
});
await step('P9c five rigs (boards 17, 17A): each with its own price, the last price for every further one', async () => {
    answer = { ...plan, offers: [], balance: { now: 0, list: [] } };
    await app((R1) => { const a = JSON.parse(localStorage.getItem('drillrig_access_v1')); window.__rigs = a.rigs; for (let i = 3; i <= 5; i++) a.rigs.push({ ...a.rigs[0], id: `00000000-0000-4000-8000-00000000aa0${i}`, name: i === 4 ? 'TN 28 AB 1234 long name' : `Rig ${i}`, is_default: false }); localStorage.setItem('drillrig_access_v1', JSON.stringify(a)); }, R1);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    await app(() => window.boreBillApp.openPay()); await wait(700);
    let t = await sheet();
    check('P9c five rigs a year', /Rig 3 Third rig .*?₹999 ₹1,500 less .*?long name Fourth rig .*?₹799 ₹1,700 less Rig 5 5th rig .*?₹799/.test(t) && /Add one more rig: ₹799 a year The same for every further rig\./.test(t) && /5 rigs, 1 year ₹6,595 Half price, first year − ₹3,298 To pay ₹3,297/.test(t), t);
    await sizes('pay-five');
    await press(/^6 months/); await wait(300); t = await sheet();
    check('P9c2 the same for 6 months', /₹1,615 for 6 months/.test(t) && /₹967 ₹648 less/.test(t) && /5 rigs, 6 months ₹4,295/.test(t), t);
    await as('owner', 6);
    await app(() => window.boreBillApp.openPay()); await wait(700); await press(/^1 month/); await wait(300);
    await app(() => document.querySelectorAll('.tt-sheet .py-rig input')[0].click()); await wait(300); t = await sheet();
    check('P9d only the second rig: its own price', /1 rig, 1 month ₹179 Half price, first year − ₹90 To pay ₹89/.test(t), t);
    await app((R1) => { const a = JSON.parse(localStorage.getItem('drillrig_access_v1')); a.rigs.find((r) => r.id === R1).trial_ends_at = '2026-01-01T00:00:00Z'; a.rigs.find((r) => r.id === R1).active = false; localStorage.setItem('drillrig_access_v1', JSON.stringify(a)); }, R1);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    await app((R2) => window.boreBillApp.openPay({ rigId: R2 }), R2); await wait(700); t = await sheet();
    check('P9e the first rig has ended: no lower price on its own, said what to do', /Rig 1 has ended\. Tick it too, or hide it in Rigs & vehicles if you do not use it\./.test(t) && await app(() => document.querySelector('.tt-sheet .py-go').disabled), t);
    await app(() => document.querySelectorAll('.tt-sheet .py-rig input')[0].click()); await wait(300);
    check('P9f both ticked: can be paid', /Pay ₹[\d,]+ by UPI/.test(await sheet()));
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(300);
    answer = { ...plan, offers: [] }; await as('owner', 6);
});
await step('P10 with a price the Bills card asks to pay, 15 days before the end', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    check('P10 card shows', await app(() => { const c = document.getElementById('payCard'); return !!c && !c.hidden; }));
});
await finish();
