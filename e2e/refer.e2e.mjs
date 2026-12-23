// Refer and earn, My plan, the refer line on Home and in the Menu (owner, 22 Dec 2026), server calls faked.
// Real server rules: tests/sqlRefer.test.js. Here: what the owner and the friend see, at 360 / 411 / 430.
//   node e2e/run-all.mjs refer
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, rpcStub, popupProblems } = await startHarness('refer');
const R1 = '00000000-0000-4000-8000-00000000aa01';
const R2 = '00000000-0000-4000-8000-00000000aa02';
const at = (d) => `2026-12-${d}T10:00:00+05:30`;
const base = {
    code: 'SRIMK7P2', can_enter_referral: false, earned_days: 20, coupons: [],
    me: { rigs: 2, days: 20, base: 30, done: 1, left: 11, next_double: false },
    settings: { on: true, referrer_days: 20, referee_days: 15, min_bills: 6, min_days: 10, new_business_days: 30, max: 12 },
    referred_by: null,
    referrals: [
        { name: 'Selvam Drillers', at: at(12), status: 'pending', days: 0, bills: 5, need: 6, from: at(22), other_day: false, last_at: at(19) },
        { name: 'Ravi Borewells', at: at('02'), status: 'rewarded', days: 20, done_at: at(18), bills: 3, need: 3, from: at('02'), other_day: false, last_at: at(18) },
        { name: 'Kumar Rigs', at: at(20), status: 'pending', days: 0, bills: 0, need: 6, from: at(30), other_day: false, last_at: null },
        { name: 'Muthu Rigs', at: at(20), status: 'pending', days: 0, bills: 6, need: 6, from: new Date(Date.now() + 4.5 * 864e5).toISOString(), other_day: false, last_at: at(23) }
    ],
    events: [{ kind: 'friend', name: 'Ravi Borewells', days: 20, rigs: 2, at: at(18) }]
};
let answer = base; let sent = null;
rpcStub('drillrig_my_rewards', () => answer);
rpcStub('drillrig_use_referral', (b) => { sent = b; return b.p_code === 'GOOD1' ? { ok: true, message: 'Code saved' } : { ok: false, error: 'This code is not known' }; });
rpcStub('drillrig_redeem_coupon', () => ({ ok: false, error: 'This coupon has ended' }));

async function as(role, { paid = '2027-04-20T18:29:59Z', bills = 4, active = true } = {}) {
    await app((role, R1, R2, paid, active) => {
        localStorage.removeItem('drillrig_rewards_v1');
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
    check('R1a Menu tile "20 days for each friend"', /20 days for each friend/.test(t0), t0);
    const t = await text();
    check('R1b +20 days on each of 2 working rigs, friend 15, code', /\+20 days on each of your 2 working rigs\. Your friend gets 15 days\./.test(t) && /SRIMK7P2/.test(t), t.slice(0, 300));
    check('R1c counts and plan date', /4 Joined 1 Finished 20 days You earned/i.test(t) && /Your plan now goes till 20 Apr 2027, not 31 Mar 2027/.test(t), t.slice(200, 500));
    check('R1d every friend: how far', /Selvam Drillers 5 of 6 bills · 1 more bill to go/.test(t) && /1 bill left/.test(t) && /Ravi Borewells 3 of 3 bills · given on 18 Dec/.test(t) && /Kumar Rigs Joined 20 Dec · no bill yet/.test(t), t.slice(300));
    check('R1e double days: friend 3', /Friend 3 gives double days 1 of 3 done\. Next doubles: 5 and 10/.test(t), t.slice(-300));
    const wa = await app(() => decodeURIComponent(document.querySelector('.rp-share').href));
    check('R1f WhatsApp share has the link with the code', /^https:\/\/wa\.me\/\?text=/.test(wa) && /\?ref=SRIMK7P2/.test(wa) && /make 6 bills, use it for 10 days/.test(wa), wa);
    check('R1f2 bills done, waiting for the 10 days', /Muthu Rigs 6 of 6 bills · 5 days to go/.test(t), t.slice(300));
    await sizes('refer');
    await app(() => document.querySelector('.rp-friend').click()); await wait(500);
    const f = await text();
    check('R1g friend: steps, only a count, Remind', /Selvam Drillers/.test(f) && /5 of 6 bills made Last bill on 19 Dec/.test(f) && /Bills on 2 different days/.test(f) && /never see their customers or money/.test(f) && /Remind on WhatsApp/.test(f), f);
    await sizes('friend');
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(400);
    await clickIn(/How it works/); await wait(500);
    const r = await text();
    check('R1h rules: 30 / 20 / 17 / 15 days', /1 rig: 30 days\. 2 rigs: 20 days each\. 3 rigs: 17 days each\. 4 rigs: 15 days each\./.test(r) && /2 or more different days/.test(r) && /Up to 12 friends/.test(r), r);
    await sizes('rules');
    await close(); await wait(400);
});

await step('R2 My plan while free', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    const t0 = await tile('My plan'); await wait(700);
    check('R2a Menu tile: Free till 20 Apr 2027', /Free till 20 Apr 2027/.test(t0), t0);
    const t = await text();
    check('R2b till, days left, each rig, how you got it', /Free till 20 Apr 2027 \d+ days left\. Nothing to pay now\./.test(t) && /TN 45 AB 1234 Till 20 Apr 2027/.test(t) && /TN 33 K 4410 Till 20 Apr 2027/.test(t) && /Ravi Borewells joined 18 Dec 2026 · on 2 rigs \+20 days/.test(t) && /Free time for early users Till 31 Mar 2027/.test(t), t);
    check('R2c when it ends, in plain words; no Pay', /Money is never taken by itself\. Your old bills and payments stay open always/.test(t) && !/Pay for/.test(t));
    await sizes('plan');
    await app(() => { document.querySelector('#rpCoupon').value = 'OLD'; }); await clickIn(/^Apply$/); await wait(500);
    check('R2d wrong coupon: says why, box keeps the code', /This coupon has ended/.test(await text()) && await app(() => document.querySelector('#rpCoupon').value) === 'OLD', (await text()).slice(-300));
    await clickIn(/Get more free days/); await wait(600);
    check('R2e Get more free days opens Refer and earn', /For every borewell friend/.test(await text()));
    await close(); await wait(300);
});

await step('R3 Home: refer line', async () => {
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(600);
    const t = await app(() => document.querySelector('.hm-refer')?.innerText.replace(/\s+/g, ' ') || '');
    check('R3a closest friend: bills done, days to go', /Muthu Rigs: bills done, 5 days to go Then you get 20 days on each rig/.test(t), t);
    await app(() => document.querySelector('.hm-refer').scrollIntoView()); await p.screenshot({ path: `${OUT}/home-refer.png` });
});

await step('R4 the friend side, a code typed later, a rig that ended', async () => {
    answer = { ...base, earned_days: 0, me: { rigs: 1, days: 30, base: 30, done: 0, left: 12, next_double: false }, referrals: [], events: [],
        referred_by: { name: 'Mani Borewells', status: 'pending', days: 0, will_get: 15, bills: 5, need: 6, from: at(30), other_day: false, at: at(20) } };
    await as('owner', { paid: null, bills: 2 });
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(900);
    const h = await app(() => document.querySelector('.hm-refer')?.innerText.replace(/\s+/g, ' ') || '');
    check('R4a Home: my own free days first', /1 more bill Then you get 15 free days/.test(h), h);
    await app(() => window.boreBillApp.openRefer()); await wait(700);
    let t = await text();
    check('R4b joined-through card', /1 more bill and you get 15 free days\. Mani Borewells gets free days too/.test(t) && /can see your business name and how many of the first 6 bills/.test(t) && /Nobody has joined with your code yet/.test(t), t.slice(0, 400));
    await sizes('gift');
    await close(); await wait(300);
    answer = { ...answer, referred_by: { ...answer.referred_by, bills: 6, from: new Date(Date.now() + 3.5 * 864e5).toISOString() } };
    await app(() => window.boreBillApp.openRefer()); await wait(700);
    check('R4b2 bills done, days to go', /Bills done\. 4 days to go/.test(await text()), (await text()).slice(0, 200));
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
    answer = { ...base, settings: { ...base.settings, on: false } };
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
