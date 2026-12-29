// One last date for all rigs (owner, 28 Dec 2026, SQL 0078): My plan as a bill, Add rig with its amount, Hide and Show again, My payments with a
// receipt, the UPI app buttons. Server calls are faked, the day is set by the test; the sums themselves: tests/payMath.test.js + tests/sqlOneDate.test.js.
import fs from 'node:fs';
import { startHarness, wait } from './harness.mjs';

const { p, OUT, DL, check, app, step, freshCompany, finish, rpcStub, popupProblems } = await startHarness('plan', { android: true });
const [R1, R2, R3] = [1, 2, 3].map((n) => `00000000-0000-4000-8000-00000000aa0${n}`);
const FREE = '2027-03-31T18:29:59Z'; const PAID = '2028-03-31T18:29:59Z';
let plan; let pays = [];
const setPlan = (x = {}) => { plan = { founding: true, early: true, half_until: null, period: null, month: [359, 179, 119, 99], year: [2999, 1499, 999, 799], order: [R1, R2, R3], ...x }; };
rpcStub('drillrig_my_rewards', () => ({ code: 'SRIM01', rules: { on: true, you: 300, friend: 150, min_bills: 6 }, me: { done: 0, left: 1000 }, balance: { now: 0, list: [] }, plan, offers: [], referrals: [], coupons: [], moves: [], events: pays.map((x) => ({ kind: 'paid', ...x })) }));
rpcStub('drillrig_my_payments', () => [
    { id: 12, rig_ids: [R1, R2], rigs: 'TN 28 AB 1234, Rig 2', months: 12, amount: 2248, paise: 224863, balance: 0, utr: '111122223333', status: 'confirmed', created_at: '2027-03-20T10:00:00Z', decided_at: '2027-03-20T10:02:00Z', till: PAID, sum: 4498, founding: 2250 },
    { id: 9, rig_ids: [R2], rigs: 'Rig 2', months: 12, amount: 1498, balance: 300, coupon: 200, coupon_code: 'RIG10', coupon_kind: 'percent', coupon_value: 10, sum: 3998, founding: 2000, utr: '111122224444', status: 'confirmed', created_at: '2027-02-20T10:00:00Z' },
    { id: 3, rig_ids: [R1], rigs: 'TN 28 AB 1234', months: 1, amount: 1, utr: '222233334444', status: 'confirmed', created_at: '2026-12-26T10:00:00Z' },
    { id: 2, rig_ids: [R1], rigs: 'TN 28 AB 1234', months: 1, amount: 179, utr: '222233334445', status: 'rejected', note: 'No such payment', created_at: '2026-12-20T10:00:00Z' }]);
let sent = null;
rpcStub('drillrig_save_rig', (b) => { sent = b; return { id: R3, name: b.p_name, bill_prefix: b.p_prefix, active: true, archived: false, trial_ends_at: FREE, paid_until: null, others: [] }; });
rpcStub('drillrig_hide_check', () => ({ days: 0, rigs: [], pending: 0, till: PAID, paid: 2, waits: 0 }));
rpcStub('drillrig_archive_rig', (b) => ({ id: b.p_rig, name: 'Rig 2', bill_prefix: 'SN', active: true, archived: b.p_archived, archived_at: b.p_archived ? '2027-06-05T05:00:00Z' : null, trial_ends_at: FREE, paid_until: PAID, others: [], days: 0, got: 0, took: false }));
rpcStub('drillrig_pay_quote', (b) => ({ ok: true, total: globalThis.total, rigs: b.p_rigs }));
rpcStub('drillrig_pay_order', () => ({ ok: true, id: 'o1', paise: globalThis.total * 100 + 63, total: globalThis.total }));
rpcStub('drillrig_pay_state', () => ({ status: 'waiting' }));

/** The day on this phone. */
await p.evaluateOnNewDocument(() => {
    const day = localStorage.getItem('e2e_day'); if (!day) return;
    const Real = Date; const off = Real.parse(day) - Real.now();
    window.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + off])); } static now() { return Real.now() + off; } };
});
async function at(day, rigs) {
    await app((day, rigs) => {
        localStorage.setItem('e2e_day', day); localStorage.removeItem('drillrig_pay_order'); localStorage.removeItem('drillrig_rewards_v2');
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role: 'owner', perms: {}, rigs, companies: [], invites: [], currentRigId: rigs[0].id, updatedAt: Date.parse(day) }));
    }, day, rigs);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(700);
}
const rig = (id, name, paid_until = null, more = {}) => ({ id, name, bill_prefix: id === R1 ? 'SM' : 'SN', is_default: id === R1, active: true, archived: false, trial_ends_at: FREE, paid_until, ...more });
const sheet = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText.replace(/\s+/g, ' ') || '');
const tap = (sel) => app((sel) => { const e = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll(sel)].pop(); e?.click(); return !!e; }, sel);
const tapText = (t) => app((t) => { const e = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button, a')].find((x) => x.innerText.replace(/\s+/g, ' ').includes(t)); e?.click(); return !!e; }, t);
const close = async () => { for (let i = 0; i < 5; i++) { await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); (document.querySelector('.unsaved-overlay .unsaved-discard') || s?.querySelector('.is-close'))?.click(); }); await wait(200); } };
async function shot(name) {
    for (const w of [320, 390, 430]) {
        await p.setViewport({ width: w, height: 1500, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(150);
        const bad = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); if (!s) return ['no page']; const r = s.getBoundingClientRect();
            return [...s.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && !e.closest('svg, .pb-fold:not([open]) .pb-fold-in') && (b.right > r.right + 1 || b.left < r.left - 1); }).slice(0, 3).map((e) => `${e.className || e.tagName}: ${(e.textContent || '').slice(0, 40)}`); });
        check(`${name}: nothing cut at ${w} px`, !bad.length, bad);
        if (w === 390) await p.screenshot({ path: `${OUT}/${name}.png` });
    }
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
    if (popupProblems) { const x = await popupProblems(name); check(`${name}: popup in order`, !x?.length, x); }
}
const openPlan = async () => { await app(() => window.boreBillApp.openPlan()); await wait(700); };

await freshCompany(); setPlan();
const two = [rig(R1, 'TN 28 AB 1234'), rig(R2, 'TN 45 AB 1234')];
await step('1 free now', async () => {
    await at('2027-01-10T06:00:00Z', two); await openPlan();
    const t = await sheet();
    check('1 free: the date, ₹0 for each rig, the price from April: 1,499 and 749, then 2,999 and 1,499', /Free for all rigs till 31 Mar 2027 Nothing to pay now/.test(t) && /Today ₹0/.test(t) && /From 1 April 2027, for 1 year/.test(t) && /TN 28 AB 1234 ₹1,499 ₹2,999 TN 45 AB 1234 ₹749 ₹1,499 2 rigs together ₹2,248 ₹4,498/.test(t), t.slice(0, 500));
    await shot('plan-free');
    await tap('#planRates summary'); await wait(150); check('1 the rates open and stay open after news from the server', await app(async () => { window.dispatchEvent(new CustomEvent('drillrig:rewards-changed')); await new Promise((r) => setTimeout(r, 200)); return document.getElementById('planRates').open && /3rd rig/.test(document.getElementById('planRates').innerText); }));
    await close();
    await app(() => window.boreBillApp.openAddRig()); await wait(600);
    const a = await sheet(); check('1 Add rig while free: ₹0, its price after that', /To pay now ₹0 Free till 31 Mar 2027/.test(a) && /First year ₹499 Then, a year ₹999/.test(a), a); await shot('add-free'); await close();
});
const paid = [rig(R1, 'TN 28 AB 1234', PAID), rig(R2, 'TN 45 AB 1234', PAID)];
await step('2 paid', async () => {
    setPlan({ half_until: PAID, period: 12 }); pays = [{ status: 'confirmed', months: 12, amount: 2248, at: '2027-03-20T10:00:00Z' }];
    await at('2027-06-05T06:00:00Z', paid); await openPlan();
    const t = await sheet(); check('2 paid: one date, nothing to pay', /2 rigs, paid till 31 Mar 2028 301 days left/.test(t) && /To pay now ₹0/.test(t) && /Add a rig/.test(t), t.slice(0, 400)); await shot('plan-paid'); await close();
    await at('2027-06-05T06:00:00Z', [paid[0]]); await app(() => window.boreBillApp.openAddRig()); await wait(600);
    const a = await sheet(); check('2 Add Rig 2: only its days', /To pay now for Rig 2 ₹\d{3} for 301 days, till 31 Mar 2028/.test(a) && /First year, half price − ₹/.test(a) && /The date of your first rig does not change/.test(a), a); await shot('add-gap');
    globalThis.total = Number(/Rig 2 ₹(\d+)/.exec(a)?.[1]);
    await p.type('#arName', 'TN 47 CD 5678'); await tap('#arGo'); await wait(900);
    const pay = await sheet(); check('2 the rig is saved, then Pay opens with the same amount', sent?.p_name === 'TN 47 CD 5678' && pay.includes(`Pay ₹${globalThis.total} by UPI`) && /till 31 Mar 2028/i.test(pay), pay.slice(0, 700)); await shot('pay-gap');
    await tapText('by UPI'); await wait(900);
    const u = await sheet(); const links = await app(() => [...document.querySelectorAll('.py-app')].map((x) => x.getAttribute('href')));
    check('2 four pay buttons, each opens its own app with the exact amount', /PhonePe Google Pay Paytm Other UPI app/.test(u) && links.length === 4 && links.slice(0, 3).every((x) => x.startsWith('intent://pay?') && x.includes(`am=${globalThis.total}.63`)) && links[0].includes('package=com.phonepe.app;') && links[1].includes('package=com.google.android.apps.nbu.paisa.user;') && links[2].includes('package=net.one97.paytm;') && links[3].startsWith('upi://pay?'), links); await shot('pay-apps');
    await app(() => { document.querySelectorAll('.py-app').forEach((x) => x.addEventListener('click', (e) => e.preventDefault())); document.querySelector('.py-app.is-paytm').click(); location.hash = 'noapp=paytm'; }); await wait(400);
    check('2 the app is not there: said, and the page stays', /Paytm is not on this phone/.test(await sheet()) && await app(() => !location.hash && !localStorage.getItem('drillrig_pay_order'))); await shot('pay-noapp'); await close();
});
await step('3 hide and show', async () => {
    await at('2027-06-05T06:00:00Z', paid);
    await app(() => window.boreBillApp.openVehicles()); await wait(500);
    await app(() => [...document.querySelectorAll('.tt-sheet button')].filter((b) => /^Edit/.test(b.innerText.trim()) || /^Edit/.test(b.getAttribute('aria-label') || '')).pop()?.click()); await wait(500);
    await tapText('Hide this rig'); await wait(700);
    const t = await sheet(); check('3 hide: the plan does not change', /Your plan does not change/.test(t) && /2 rigs are paid till 31 Mar 2028/.test(t) && /Add a new lorry in its place, nothing to pay/.test(t), t); await shot('hide'); await tap('.hd-go'); await wait(700); await close();
    await openPlan(); const h = await sheet(); check('3 My plan after it: the paid place waits', /Paid for 2 rigs, till 31 Mar 2028/.test(h) && /1 rig free to use/.test(h), h.slice(0, 400)); await shot('plan-hidden'); await close();
    await app(() => window.boreBillApp.openAddRig()); await wait(500); const a = await sheet(); check('3 a new lorry in its place: ₹0', /To pay now ₹0 You have paid for 2 rigs and use 1/.test(a), a); await shot('add-place'); await close();
    await app(() => window.boreBillApp.openVehicles()); await wait(500); await tapText('Show again'); await wait(500); const s = await sheet(); check('3 show again: nothing to pay', /Nothing to pay/.test(s) && /never adds days/.test(s), s); await shot('show'); await close();
});
await step('4 time to renew', async () => {
    await at('2028-03-10T06:00:00Z', paid); await openPlan();
    let t = await sheet(); check('4 renew: both rigs, the full price in the second year', /31 Mar 2028 22 days left/.test(t) && /Pay ₹4,498, till 31 Mar 2029/.test(t), t.slice(0, 500)); await shot('plan-renew');
    await app(() => [...document.querySelectorAll('.pb-tk2 input')][0].click()); await wait(200); t = await sheet();
    check('4 one tick away: the other one is then the first rig', /Not renewed/.test(t) && /Pay ₹2,999, till/.test(t), t.slice(0, 400));
    await app(() => [...document.querySelectorAll('.pb-tk2 input')][1].click()); await wait(200); check('4 no tick: nothing to press', await app(() => document.querySelector('.plan-pay').disabled && document.querySelector('.plan-pay').innerText.includes('Choose a rig'))); await close();
    await at('2028-03-10T06:00:00Z', [paid[0]]); await app(() => window.boreBillApp.openAddRig()); await wait(600);
    const a = await sheet(); check('4 Add rig 22 days before the end: renew both first, or only the days', /Add and renew for 1 year/.test(a) && /Only till 31 Mar 2028/.test(a), a); await shot('add-soon');
    await tapText('Only till'); await wait(200); check('4 the button follows the choice', /Add rig and pay ₹\d{2,3}$/.test((await sheet()).trim()), (await sheet()).slice(-60)); await close();
    await at('2028-04-20T06:00:00Z', paid.map((r) => ({ ...r, active: false }))); await openPlan(); check('4 ended', /Your plan ended on 31 Mar 2028/.test(await sheet())); await shot('plan-ended'); await close();
});
await step('5 My payments', async () => {
    await at('2027-06-05T06:00:00Z', paid); await openPlan(); await tapText('My payments'); await wait(700);
    const t = await sheet(); check('5 how much, when, till when', /₹2,248\.63 20 Mar 2027 TN 28 AB 1234, Rig 2, 1 year Paid till 31 Mar 2028/.test(t) && /₹1 26 Dec 2026/.test(t) && /Not found/.test(t), t); await shot('payments');
    await tap('button.pb-br'); await wait(500); await app(() => { const all = [...document.querySelectorAll('.tt-sheet')]; return all.length; });
    const r = await sheet(); check('5 a receipt', /Receipt DR-/.test(r) && /Download PDF/.test(r), r); await shot('receipt');
    await tapText('Download PDF'); await wait(3500);
    // a coupon is named in the list and on the receipt
    check('5 the list names the coupon', /Coupon RIG10, 10% off: ₹200 From My balance: ₹300/.test(t), t);
    const pdf = fs.readdirSync(DL).find((f) => /^DrillRig-receipt-DR-\d+\.pdf$/.test(f)); check('5 the PDF is saved', pdf && fs.statSync(`${DL}/${pdf}`).size > 8000, fs.readdirSync(DL)); if (pdf) fs.copyFileSync(`${DL}/${pdf}`, `${OUT}/receipt.pdf`); await close();
});
await finish();
