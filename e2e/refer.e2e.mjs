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
    rules: { on: true, you: 300, friend: 150, min_bills: 6, min_days: 10, min_paid: 300, new_business_days: 30, max: 0 },
    me: { done: 1, left: 1000, each: 300, next_double: false },
    balance: { now: 300, list: [{ kind: 'friend', name: 'Ravi Borewells', amount: 300, at: at(18) }] },
    plan: { price: null, founding: true },
    referred_by: null,
    referrals: [
        { name: 'Selvam Drillers', at: at(12), status: 'pending', rupees: 0, days: 0, bills: 5, need: 6, need_paid: 300, paid: false, check: false, from: at(22), other_day: false, last_at: at(19) },
        { name: 'Ravi Borewells', at: at('02'), status: 'rewarded', rupees: 300, days: 0, done_at: at(18), bills: 6, need: 6, need_paid: 300, paid: true, from: at('12'), other_day: false, last_at: at(18) },
        { name: 'Kumar Rigs', at: at(20), status: 'pending', rupees: 0, days: 0, bills: 0, need: 6, need_paid: 300, paid: false, check: false, from: at(30), other_day: false, last_at: null },
        { name: 'Muthu Rigs', at: at(20), status: 'pending', rupees: 0, days: 0, bills: 6, need: 6, need_paid: 300, paid: true, check: false, from: new Date(Date.now() + 4.5 * 864e5).toISOString(), other_day: false, last_at: at(23) },
        { name: 'Vetri Borewells', at: at('02'), status: 'pending', rupees: 0, days: 0, bills: 6, need: 6, need_paid: 300, paid: false, check: false, from: at(12), other_day: false, last_at: at('09') }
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
// Without the short message under the title ("First bill saved!" from the start of the test).
const text = () => app(() => { const x = [...document.querySelectorAll('.tt-sheet')].pop(); const m = x?.querySelector('#toastContainer')?.innerText || ''; return (x?.innerText || '').replace(m, '').replace(/\s+/g, ' '); });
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
    check('R1b what you get, what your friend gets', /For every borewell friend who joins For each friend You get ₹300 Your friend gets ₹150/.test(t), t.slice(0, 300));
    check('R1c My balance is a row, no days as a gift', /My balance ₹300 For your plan/.test(t) && !/free day/i.test(t), t.slice(100, 400));
    check('R1d five friends: the closest three, Payment pending first', /Your friends: 4 on the way, 1 finished Vetri Borewells 6 bills and 10 days done Payment pending Muthu Rigs 6 of 6 bills, 5 more days ₹300 Selvam Drillers 5 of 6 bills ₹300 See all 5 friends/.test(t), t.slice(200));
    check('R1d2 the four steps stand on the page', /When does the ₹300 come\? 1 A new business joins With your link, on a new mobile number 2 They make 6 real bills On 2 or more days\. Quotations do not count 3 They use DrillRig for 10 days Then your friend gets ₹150 4 They pay for their plan ₹300 or more in all\. Then your ₹300 comes Only to buy your DrillRig plan You cannot withdraw it as cash\. No end date\./.test(t), t.slice(400));
    check('R1e no limit of friends, no double', /Bring as many friends as you like No limit in a year/.test(t) && !/₹600|double|12 friends/.test(t), t.slice(-300));
    const foot = await app(() => { const f = document.querySelector('.rp-foot').getBoundingClientRect(); const b = document.querySelector('.rp-share').getBoundingClientRect(); return { text: document.querySelector('.rp-foot').innerText.replace(/\s+/g, ' '), gap: Math.round(innerHeight - f.bottom), seen: b.bottom <= innerHeight && b.top > 0 }; });
    check('R1e2 code and Share always at the bottom', /Your code ?SRIMK7P2 Copy link Share on WhatsApp/.test(foot.text) && foot.gap === 0 && foot.seen, foot);
    const wa = await app(() => decodeURIComponent(document.querySelector('.rp-share').href));
    check('R1f WhatsApp share has the link with the code', /^https:\/\/wa\.me\/\?text=/.test(wa) && /\?ref=SRIMK7P2/.test(wa) && /make 6 bills, use it for 10 days and get ₹150 off your DrillRig plan/.test(wa), wa);
    await sizes('refer');
    await app(() => [...document.querySelectorAll('.rp-friend')].find((x) => /Selvam/.test(x.innerText)).click()); await wait(500);
    const f = await text();
    check('R1g friend: what is left, steps, only a count, Remind', /Selvam Drillers Joined 12 Dec with your code 1 more bill, then you get ₹300 Joined with your code 12 Dec 2026 2 5 of 6 bills made 1 more to go 10 days done On 22 Dec 4 They pay for their plan Your ₹300 comes after they pay for their plan\. Free till 31 March 2027 Nobody pays before that/.test(f) && /You never see how much they paid, their customers or their bills\./.test(f) && /Remind on WhatsApp/.test(f), f);
    await sizes('friend');
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(400);
    await app(() => [...document.querySelectorAll('.rp-friend')].find((x) => /Vetri/.test(x.innerText)).click()); await wait(500);
    const pend = await text();
    check('R1g2 payment pending: three ticks, the fourth waits, and why it is not before April', /Vetri Borewells Joined 2 Dec with your code Payment pending, then you get ₹300 Joined with your code 2 Dec 2026 6 of 6 bills made Last bill on 9 Dec 10 days done On 12 Dec 4 Payment pending Everything else is done\. Your ₹300 comes after they pay for their plan\. Free till 31 March 2027/.test(pend) && await app(() => document.querySelectorAll('.rp-road .is-wait').length) === 1, pend);
    check('R1g3 Remind says when to pay, never an amount', await app(() => { const x = decodeURIComponent([...document.querySelectorAll('.tt-sheet')].pop().querySelector('a.tt-btn').href); return /free till 31 March 2027\. After that, keep your DrillRig plan on: open Menu, then My plan/.test(x) && !/₹/.test(x); }));
    await sizes('payment-pending');
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(400);
    await clickIn(/^All rules/); await wait(500);
    const r = await text();
    check('R1h rules: pays first, no limit, only to buy the plan', /They pay for their plan Your money comes when your friend has paid ₹300 or more by UPI/.test(r) && /A coupon or My balance is not a payment/.test(r) && /Bring as many friends as you like Every friend gives the same: ₹300 for you, ₹150 for your friend\. The same for 1 rig or 10 rigs\./.test(r) && /opened on the same phone, the DrillRig team checks it first/.test(r) && /cannot withdraw it as cash/.test(r) && /has no end date/.test(r) && /2 or more different days/.test(r) && !/₹600/.test(r), r);
    await sizes('rules');
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(400);
    await clickIn(/^My balance/); await wait(600);
    const bal = await text();
    check('R1i My balance: what is in it, on the way (closest first), what came', /My balance ₹300 You cannot withdraw this money\. You can use it to buy your DrillRig plan\./.test(bal) && /On the way Vetri Borewells Payment pending ₹300 Muthu Rigs 6 of 6 bills, 5 more days ₹300 Selvam Drillers 5 of 6 bills ₹300/.test(bal) && !/₹600/.test(bal) && /What came and went Ravi Borewells joined through you 18 Dec 2026 \+₹300/.test(bal), bal);
    await sizes('balance');
    await clickIn(/Tell a friend/); await wait(400);
    check('R1j Tell a friend goes back to the code', /Your code ?SRIMK7P2/.test(await text()) && await app(() => document.querySelectorAll('.tt-sheet').length) === 1);
    await close(); await wait(400);
});

await step('R2 My plan while free', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    const t0 = await tile('My plan'); await wait(700);
    check('R2a Menu tile: Free till 20 Apr 2027', /Free till 20 Apr 2027/.test(t0), t0);
    await app(() => ['planGives', 'planEvents'].forEach((x) => document.querySelector(`#${x} summary`).click())); await wait(200);
    const t = await text();
    check('R2b till, days left, each rig, how you got it', /Free for all rigs till 20 Apr 2027 Nothing to pay now/.test(t) && /TN 45 AB 1234 /.test(t) && /TN 33 K 4410 /.test(t) && /Money off your next payment My balance Used by itself when you pay ₹300/.test(t) && /Free time for early users Till 31 Mar 2027/.test(t), t);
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
    answer = { ...base, me: { done: 0, left: 1000, each: 300, next_double: false }, balance: { now: 0, list: [] }, referrals: [],
        referred_by: { name: 'Mani Borewells', status: 'pending', rupees: 150, days: 0, will_get: 0, bills: 5, need: 6, from: new Date(Date.now() + 1.5 * 864e5).toISOString(), other_day: false, at: at(20) } }; // two days still to go, on every day the test runs
    await as('owner', { paid: null, bills: 2 });
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(900);
    const h = await app(() => document.querySelector('.hm-refer')?.innerText.replace(/\s+/g, ' ') || '');
    check('R4a Home: my own joining gift first', /1 more bill Then you get ₹150 off your plan/.test(h), h);
    await app(() => window.boreBillApp.openRefer()); await wait(700);
    let t = await text();
    check('R4b joined-through card: the same steps for my gift', /Your joining gift from Mani Borewells 1 more bill and \d+ days?, then you get ₹150 Joined with a code 20 Dec 2026 2 5 of 6 bills made 1 more to go 3 \d of 10 days with DrillRig Done on \d+ \w{3} Mani Borewells gets ₹300 after you pay for your plan\. They see your business name, how many of the first 6 bills are done and if the plan is paid\. Nothing else\./.test(t)
        && /For each friend You get ₹300/.test(t) && !/Your friends/.test(t) && !/My balance ₹0/.test(t), t.slice(0, 600));
    await sizes('gift');
    await close(); await wait(300);
    answer = { ...answer, referred_by: { ...answer.referred_by, bills: 6, from: new Date(Date.now() + 3.5 * 864e5).toISOString() } };
    await app(() => window.boreBillApp.openRefer()); await wait(700);
    check('R4b2 bills done, days to go', /4 more days, then you get ₹150/.test(await text()), (await text()).slice(0, 200));
    await close(); await wait(300);
    answer = { ...answer, referred_by: null, can_enter_referral: true };
    await app(() => window.boreBillApp.openRefer()); await wait(700);
    await app(() => { document.querySelector('#rpRef').value = 'good1'; }); await clickIn(/^Save$/); await wait(600);
    check('R4c code from a friend is sent', sent?.p_code === 'GOOD1', { sent, t: (await text()).slice(-300) });
    await close(); await wait(300);
    answer = { ...answer, plan: { month: [359, 179], year: [2999, 1499], founding: true } };
    await as('owner', { active: false });
    await app(() => window.boreBillApp.openPlan()); await wait(700);
    t = await text();
    check('R4d ended rig: Renew, Pay, WhatsApp', /TN 45 AB 1234 Ended 1 Dec 2026/.test(t) && !/Free for all/.test(t) && /Renew on WhatsApp/.test(t), t.slice(0, 300));
    await sizes('ended');
    await clickIn(/Pay for TN 45/); await wait(600);
    check('R4e Pay opens', /Pay for your rigs/.test(await text()), (await text()).slice(0, 100));
    await close(); await wait(300);
});

await step('R6 many friends: the closest three, then the list', async () => {
    const soon = (d) => new Date(Date.now() + d * 864e5 - 36e5).toISOString();
    const way = Array.from({ length: 38 }, (_, i) => ({ name: `Way Rigs ${i + 1}`, at: at(20), status: 'pending', rupees: 0, days: 0, bills: i % 6, need: 6, need_paid: 300, paid: false, check: false, from: soon(1 + i % 9), other_day: false, last_at: null }));
    const done = Array.from({ length: 7 }, (_, i) => ({ name: i ? `Done Rigs ${i}` : 'Sri Venkateswara Borewells and Drilling Contractors Namakkal', at: at('02'), status: 'rewarded', rupees: 300, days: 0, done_at: at(10 + i), bills: 6, need: 6, from: at(12), other_day: false, last_at: null }));
    answer = { ...base, me: { done: 7, left: 1000, each: 300, next_double: false }, referrals: [...way, ...done] };
    await as('owner');
    await app(() => window.boreBillApp.openRefer()); await wait(700);
    const t = await text();
    check('R6a page: a count, the closest three, See all', /Your friends: 38 on the way, 7 finished/.test(t) && (t.match(/Way Rigs/g) || []).length === 3 && /5 of 6 bills/.test(t) && /See all 45 friends/.test(t), t);
    await sizes('many');
    await clickIn(/See all 45/); await wait(500);
    const rows = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.rp-friend').length);
    let l = await text();
    check('R6b list: on the way first, 30 at a time', /45 joined with your code, ₹2,100 came/.test(l) && /On the way 38 Finished 7 All 45/.test(l) && await rows() === 30 && /Show more · 8 left/.test(l), l.slice(0, 300));
    check('R6c no limit: every friend has the money', await app(() => { const x = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.rp-tag')].map((e) => e.textContent); return x.length === 30 && x.every((v) => v === '₹300'); }));
    await sizes('friends-list');
    await clickIn(/Show more/); await wait(300);
    check('R6d Show more shows the rest', await rows() === 38 && !/Show more/.test(await text()), await rows());
    await app(() => [...document.querySelectorAll('[name=rpFriendTab]')].find((x) => x.value === 'done').click()); await wait(300);
    l = await text();
    check('R6e Finished: newest first, no bars', await rows() === 7 && /Done Rigs 6 Finished on 16 Dec \+₹300/.test(l) && !/Bills \d of/.test(l), l.slice(0, 400));
    await app(() => { [...document.querySelectorAll('[name=rpFriendTab]')].find((x) => x.value === 'all').click(); const q = document.querySelector('#rpFriendQ'); q.value = 'namakkal'; q.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(300);
    check('R6f search by name, a long name fits', await rows() === 1, await rows());
    await sizes('friends-search');
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(400);
    check('R6g Close goes back to Refer and earn', /You get ₹300/.test(await text()));
    await close(); await wait(300);
    answer = { ...answer, rules: { ...base.rules, max: 12 }, me: { done: 12, left: 0, each: 300, next_double: false } }; // the admin set a limit again
    await app(() => window.boreBillApp.openRefer()); await wait(700);
    check('R6h this year is full: said on top', /You have your 12 friends of this year Your friend gets ₹150/.test(await text()) && /When does the money come\?/.test(await text()), (await text()).slice(0, 300));
    await sizes('full'); await close(); await wait(300);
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

await step('R6 a festival wish on top of Home, with the button for the owner only', async () => {
    let wish = { id: 900, pic: 'f-pongal', title: 'Happy Pongal!', body: 'Good bores and a good year to you and your family. From DrillRig', link: 'refer' };
    rpcStub('drillrig_notices', () => [wish]);
    const day = (n) => new Date(Date.now() + 330 * 60000 + n * 864e5).toISOString().slice(0, 10);
    const show = async (role) => { await app(() => localStorage.removeItem('drillrig_notice')); await as(role); await app((n) => { localStorage.setItem('drillrig_notice', JSON.stringify({ user: 'u1', at: Date.now(), notice: n })); window.boreBillApp.switchTab('tab-history'); window.boreBillApp.switchTab('tab-home'); }, { ...wish, from: day(0), till: day(1) }); await wait(900); };
    const seen = () => app(() => { const w = document.getElementById('quickWish'); const b = w.querySelector('.qm-refer'); const x = w.querySelector('.qm-x').getBoundingClientRect(); const r = b?.getBoundingClientRect(); return { on: w.getClientRects().length > 0, text: w.innerText.replace(/\s+/g, ' ').trim(), pic: w.querySelector('.qm-ic svg')?.getBoundingClientRect().width, btn: b?.innerText || '', h: r ? Math.round(r.height) : 0, over: r ? r.right > x.left && r.top < x.bottom : false, side: document.documentElement.scrollWidth - innerWidth }; });
    await show('owner');
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(250); const s = await seen();
        check(`R6a ${w}: the picture, the words and "Refer and earn ₹300"`, s.on && /^Happy Pongal! Good bores .* From DrillRig Refer and earn ₹300$/.test(s.text) && s.pic >= 54 && s.pic < 57 && s.h >= 44 && !s.over && s.side <= 0, s); await p.screenshot({ path: `${OUT}/wish-${w}.png` }); }
    await app(() => document.querySelector('.qm-refer').click()); await wait(700); check('R6b the button opens Refer and earn', /For every borewell friend/.test(await text())); await close(); await wait(400);
    await app(() => document.querySelector('#quickWish .qm-x').click()); await wait(200); check('R6c closed, and stays closed', !(await seen().catch(() => ({ on: false }))).on);
    await show('manager'); let s = await seen(); check('R6d staff: the wish without the button', s.on && !s.btn && /Happy Pongal!/.test(s.text), s);
    answer = { ...base, rules: { ...base.rules, on: false } }; await show('owner'); await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(700); await app(() => window.boreBillApp.switchTab('tab-home')); await wait(300); s = await seen();
    check('R6e referrals are off: no button', s.on && !s.btn, s); answer = base;
    wish = { ...wish, link: undefined, id: 901 }; await show('owner'); s = await seen(); check('R6f a wish without the button', s.on && !s.btn && s.pic >= 54 && s.pic < 57, s);
});

await finish();
