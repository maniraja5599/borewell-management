// Refer and earn in rupees, My balance, My plan, the refer line on Home and in the Menu (owner, 24 Dec 2026), server calls faked.
// Real server rules: tests/sqlReferRupees.test.js. Here: what the owner and the friend see, at 360 / 411 / 430.
//   node e2e/run-all.mjs refer
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, rpcStub, popupProblems } = await startHarness('refer');
const R1 = '00000000-0000-4000-8000-00000000aa01';
const R2 = '00000000-0000-4000-8000-00000000aa02';
const at = (d) => `2026-12-${d}T10:00:00+05:30`;
const base = {
    code: 'SRIMK7P2', can_enter_referral: false, coupons: [], offers: [],
    settings: { on: false, referrer_days: 0, referee_days: 0 }, // what an app from before the rupees reads
    rules: { on: true, you: 300, friend: 150, min_bills: 6, min_days: 10, new_business_days: 30, max: 12 },
    me: { done: 1, left: 11, each: 300, next_double: false },
    balance: { now: 300, list: [{ kind: 'friend', name: 'Ravi Borewells', amount: 300, at: at(18) }] },
    plan: { price: null, founding: true },
    referred_by: null,
    referrals: [
        { name: 'Selvam Drillers', at: at(12), status: 'pending', rupees: 0, days: 0, bills: 5, need: 6, from: at(22), other_day: false, last_at: at(19) },
        { name: 'Ravi Borewells', at: at('02'), status: 'rewarded', rupees: 300, days: 0, done_at: at(18), bills: 6, need: 6, from: at('12'), other_day: false, last_at: at(18) },
        { name: 'Kumar Rigs', at: at(20), status: 'pending', rupees: 0, days: 0, bills: 0, need: 6, from: at(30), other_day: false, last_at: null },
        { name: 'Muthu Rigs', at: at(20), status: 'pending', rupees: 0, days: 0, bills: 6, need: 6, from: new Date(Date.now() + 4.5 * 864e5).toISOString(), other_day: false, last_at: at(23) }
    ],
    events: []
};
let answer = base; let sent = null;
rpcStub('drillrig_my_rewards', () => answer);
rpcStub('drillrig_use_referral', (b) => { sent = b; return b.p_code === 'GOOD1' ? { ok: true, message: 'Code saved' } : { ok: false, error: 'This code is not known' }; });
rpcStub('drillrig_redeem_coupon', () => ({ ok: false, error: 'This coupon has ended' }));

async function as(role, { paid = '2027-04-20T18:29:59Z', bills = 4, active = true } = {}) {
    await app((role, R1, R2, paid, active) => {
        localStorage.removeItem('drillrig_rewards_v2');
        const rig = (id, name, bill_prefix, is_default) => ({ id, name, bill_prefix, is_default, active: is_default ? active : true, archived: false, trial_ends_at: is_default && !active ? '2026-12-01T18:29:59Z' : '2027-03-31T18:29:59Z', paid_until: active ? paid : null });
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms: {},
            rigs: [rig(R1, 'TN 45 AB 1234', 'SM', true), rig(R2, 'TN 33 K 4410', 'SN', false)], companies: [], invites: [], currentRigId: R1, updatedAt: Date.now() }));
    }, role, R1, R2, paid, active);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    await app((n) => {
        const a = window.boreBillApp;
        a.history = Array.from({ length: n }, (_, i) => ({ id: `B${i}`, billNo: `SM-${i}`, billDate: '2026-12-10', createdAt: '2026-12-10T10:00:00Z', custName: `C${i}`, snapshot: { docType: 'INVOICE', grandTotal: 50000, totalDepth: 500 }, payments: [] }));
        a.saveToStorage('borebill_history', a.history);
    }, bills);
}
const text = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText.replace(/\s+/g, ' ') || '');
const close = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.querySelector('.is-close')?.click()));
const tile = (name) => app((n) => { const b = [...document.querySelectorAll('.menu-tile')].find((x) => x.innerText.trim().startsWith(n)); b?.click(); return b?.innerText.replace(/\s+/g, ' ') || ''; }, name);
const clickIn = (re) => app((s) => { const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button, a')].find((x) => new RegExp(s).test(x.innerText)); b?.click(); return !!b; }, re.source);
async function sizes(name) {
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 860, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(200);
        const bad = await app(() => [...([...document.querySelectorAll('.tt-sheet')].pop() || document.body).querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className).slice(0, 4));
        const probs = await popupProblems(name);
        check(`${name}: fits at ${w}, nothing overlapping`, !bad.length && !probs.length, { bad, probs });
        await p.screenshot({ path: `${OUT}/${name}-${w}.png` });
    }
}

await freshCompany();
await step('R1 owner: Refer and earn', async () => {
    await as('owner');
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(900);
    const t0 = await tile('Refer and earn'); await wait(700);
    check('R1a Menu tile: what is in My balance', /₹300 in My balance/.test(t0) || /Money off for each friend/.test(t0), t0);
    const t = await text();
    check('R1b ₹300 for you, ₹150 for your friend, code', /For every borewell friend who joins ₹300 for you ₹150 for your friend You cannot withdraw this money\. You can use it to buy your DrillRig plan\. Your code SRIMK7P2/.test(t), t.slice(0, 300));
    check('R1c My balance is a row, no days anywhere', /My balance ₹300 For your plan/.test(t) && !/free day/i.test(t), t.slice(200, 500));
    check('R1d every friend: how far, and the money', /Selvam Drillers 5 of 6 bills · 1 more bill to go ₹600 soon/.test(t) && /Muthu Rigs 6 of 6 bills · 5 days to go ₹300 soon/.test(t) && /Ravi Borewells 6 of 6 bills · given on 18 Dec \+₹300/.test(t) && /Kumar Rigs Joined 20 Dec · no bill yet ₹300/.test(t) && !/no bill yet ₹300 soon/.test(t), t.slice(300));
    check('R1e friend 3 gives ₹600 (the 2nd to finish from now)', /Friend 3 gives ₹600 1 of 3 done\. Friends 5 and 10 give ₹600 too\./.test(t) && /Selvam Drillers.{0,60}₹600 soon/.test(t), t.slice(-300));
    const wa = await app(() => decodeURIComponent(document.querySelector('.rp-share').href));
    check('R1f WhatsApp share has the link with the code', /^https:\/\/wa\.me\/\?text=/.test(wa) && /\?ref=SRIMK7P2/.test(wa) && /make 6 bills, use it for 10 days and get ₹150 off your DrillRig plan/.test(wa), wa);
    check('R1f2 bills done, waiting for the 10 days', /Muthu Rigs 6 of 6 bills · 5 days to go/.test(t), t.slice(300));
    await sizes('refer');
    await app(() => document.querySelector('.rp-friend').click()); await wait(500);
    const f = await text();
    check('R1g friend: steps, only a count, Remind', /Selvam Drillers/.test(f) && /5 of 6 bills made Last bill on 19 Dec/.test(f) && /Bills on 2 different days/.test(f) && /You: ₹\d+\. They: ₹150\./.test(f) && /never see their customers or money/.test(f) && /Remind on WhatsApp/.test(f), f);
    await sizes('friend');
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(400);
    await clickIn(/How it works/); await wait(500);
    const r = await text();
    check('R1h rules: same money for all, only to buy the plan', /Same money for 1 rig or 10 rigs ₹300 for you, ₹150 for your friend\./.test(r) && /Friends 3, 5 and 10 give ₹600\./.test(r) && /cannot withdraw it as cash/.test(r) && /has no end date/.test(r) && /2 or more different days/.test(r) && /Up to 12 friends/.test(r), r);
    await sizes('rules');
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(400);
    await clickIn(/^My balance/); await wait(600);
    const bal = await text();
    check('R1i My balance: what is in it, on the way (closest first, friend 3 = ₹600), what came', /My balance ₹300 You cannot withdraw this money\. You can use it to buy your DrillRig plan\./.test(bal) && /On the way Selvam Drillers 5 of 6 bills · 1 more bill to go ₹|On the way Muthu Rigs/.test(bal) && /₹600/.test(bal) && /What came and went Ravi Borewells finished their bills 18 Dec 2026 \+₹300/.test(bal), bal);
    await sizes('balance');
    await clickIn(/Tell a friend/); await wait(400);
    check('R1j Tell a friend goes back to the code', /Your code SRIMK7P2/.test(await text()) && await app(() => document.querySelectorAll('.tt-sheet').length) === 1);
    await close(); await wait(400);
});

await step('R2 My plan while free', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    const t0 = await tile('My plan'); await wait(700);
    check('R2a Menu tile: Free till 20 Apr 2027', /Free till 20 Apr 2027/.test(t0), t0);
    const t = await text();
    check('R2b till, days left, each rig, how you got it', /Free till 20 Apr 2027 \d+ days left\. Nothing to pay now\./.test(t) && /TN 45 AB 1234 Till 20 Apr 2027/.test(t) && /TN 33 K 4410 Till 20 Apr 2027/.test(t) && /Money off your next payment My balance Used by itself when you pay ₹300/.test(t) && /Free time for early users Till 31 Mar 2027/.test(t), t);
    check('R2c when it ends, in plain words; no Pay', /Money is never taken by itself\. Your old bills and payments stay open always/.test(t) && !/Pay for/.test(t));
    await sizes('plan');
    await app(() => { document.querySelector('#rpCoupon').value = 'OLD'; }); await clickIn(/^Apply$/); await wait(500);
    check('R2d wrong coupon: says why, box keeps the code', /This coupon has ended/.test(await text()) && await app(() => document.querySelector('#rpCoupon').value) === 'OLD', (await text()).slice(-300));
    await clickIn(/^Refer and earn/); await wait(600);
    check('R2e the button opens Refer and earn', /For every borewell friend/.test(await text()));
    await close(); await wait(300);
});

await step('R3 Home: refer line', async () => {
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(600);
    const t = await app(() => document.querySelector('.hm-refer')?.innerText.replace(/\s+/g, ' ') || '');
    check('R3a closest friend: bills done, days to go', /Muthu Rigs: bills done, 5 days to go Then you get ₹300 off your plan/.test(t), t);
    await app(() => document.querySelector('.hm-refer').scrollIntoView()); await p.screenshot({ path: `${OUT}/home-refer.png` });
});

await step('R4 the friend side, a code typed later, a rig that ended', async () => {
    answer = { ...base, me: { done: 0, left: 12, each: 300, next_double: false }, balance: { now: 0, list: [] }, referrals: [],
        referred_by: { name: 'Mani Borewells', status: 'pending', rupees: 150, days: 0, will_get: 0, bills: 5, need: 6, from: at(30), other_day: false, at: at(20) } };
    await as('owner', { paid: null, bills: 2 });
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(900);
    const h = await app(() => document.querySelector('.hm-refer')?.innerText.replace(/\s+/g, ' ') || '');
    check('R4a Home: my own joining gift first', /1 more bill Then you get ₹150 off your plan/.test(h), h);
    await app(() => window.boreBillApp.openRefer()); await wait(700);
    let t = await text();
    check('R4b joined-through card', /1 more bill and you get ₹150 Mani Borewells told you about DrillRig\. They get ₹300 too\./.test(t) && /can see your business name and how many of the first 6 bills/.test(t) && /Nobody has joined with your code yet/.test(t), t.slice(0, 400));
    await sizes('gift');
    await close(); await wait(300);
    answer = { ...answer, referred_by: { ...answer.referred_by, bills: 6, from: new Date(Date.now() + 3.5 * 864e5).toISOString() } };
    await app(() => window.boreBillApp.openRefer()); await wait(700);
    check('R4b2 bills done, days to go', /Bills done\. ₹150 comes in 4 days/.test(await text()), (await text()).slice(0, 200));
    await close(); await wait(300);
    answer = { ...answer, referred_by: null, can_enter_referral: true };
    await app(() => window.boreBillApp.openRefer()); await wait(700);
    await app(() => { document.querySelector('#rpRef').value = 'good1'; }); await clickIn(/^Save$/); await wait(600);
    check('R4c code from a friend is sent', sent?.p_code === 'GOOD1', { sent, t: (await text()).slice(-300) });
    await close(); await wait(300);
    await as('owner', { active: false });
    await app(() => window.boreBillApp.openPlan()); await wait(700);
    t = await text();
    check('R4d ended rig: Renew, Pay, WhatsApp', /TN 45 AB 1234 ended on 1 Dec 2026/.test(t) && /Renew to keep billing/.test(t) && /Pay for TN 45 AB 1234/.test(t) && /Renew on WhatsApp/.test(t), t.slice(0, 300));
    await sizes('ended');
    await clickIn(/Pay for TN 45/); await wait(600);
    check('R4e Pay opens', /Pay for your rigs/.test(await text()), (await text()).slice(0, 100));
    await close(); await wait(300);
});

await step('R5 switched off by DrillRig; manager; message tap', async () => {
    answer = { ...base, rules: { ...base.rules, on: false } };
    await as('owner');
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(900);
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(500);
    const names = await app(() => [...document.querySelectorAll('.menu-tile strong')].map((x) => x.textContent));
    check('R5a off: no tile, no Home line; My plan stays', !names.includes('Refer and earn') && names.includes('My plan') && await app(() => !document.querySelector('.hm-refer')), names);
    answer = base;
    await as('manager');
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(500);
    const m = await app(() => [...document.querySelectorAll('.menu-tile strong')].map((x) => x.textContent));
    check('R5b manager: neither tile', !m.includes('Refer and earn') && !m.includes('My plan'), m);
    await as('owner');
    await p.goto(p.url().split('?')[0] + '?refer=1', { waitUntil: 'networkidle0' }); await wait(2600);
    check('R5c phone message opens Refer and earn', /For every borewell friend/.test(await text()) && !/refer=1/.test(p.url()), p.url());
});

await finish();
