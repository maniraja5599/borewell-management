// A new owner came with a friend's link (?ref=CODE): the code is saved after sign-in, and a cut signal does not lose it
// (found 29 Dec 2026: the kept code was thrown away when the call failed, so nobody got the referral money).
//   node e2e/run-all.mjs reflink
import { startHarness, wait, BASE } from './harness.mjs';

const { p, check, app, step, freshCompany, finish, rpcStub } = await startHarness('reflink');
const kept = () => app(() => JSON.parse(localStorage.getItem('drillrig_ref_code') || 'null')?.code || null);
const signIn = (role) => app((role) => localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Ravi', companyId: 'c1', companyName: 'Ravi Borewells', role, perms: {},
    rigs: [{ id: 'r1', name: 'TN 45 AB 1234', bill_prefix: 'RB', is_default: true, active: true, archived: false, trial_ends_at: '2027-03-31T18:29:59Z' }], companies: [], invites: [], currentRigId: 'r1', updatedAt: Date.now() })), role);
const until = async (fn, ms = 6000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(100)) if (await fn()) return true; return false; };
const sent = []; let answer = { ok: true, message: 'Saved. Make 6 bills.' };
let tries = 0; // calls that left the page; a cut one stops at the browser's own question before it (OPTIONS)
p.on('request', (r) => { if (/drillrig_use_referral/.test(r.url())) tries++; });

await step('L1 the link before sign-in', async () => {
    await freshCompany();
    await p.goto(`${BASE}/index.html?ref=srimk7p2`, { waitUntil: 'networkidle0' });
    check('L1a the code is kept and gone from the address', await kept() === 'SRIMK7P2' && !/ref=/.test(p.url()), p.url());
    check('L1b nothing is sent before sign-in', tries === 0, tries);
});

await step('L2 signed in, but the signal is cut', async () => { // no stub yet: the harness blocks the call
    await signIn('owner'); await p.reload();
    check('L2a the app tried', await until(() => tries > 0), tries);
    await wait(1500);
    check('L2b the code is still there', await kept() === 'SRIMK7P2', await kept());
});

await step('L3 the signal is back', async () => {
    rpcStub('drillrig_use_referral', (b) => { sent.push(b); return answer; });
    await app(() => window.dispatchEvent(new Event('online')));
    check('L3a sent by itself, for this business', await until(() => sent.length > 0) && sent[0].p_code === 'SRIMK7P2' && sent[0].p_company === 'c1', sent);
    check('L3b the code goes after the answer', await until(async () => !(await kept())));
    await app(() => window.dispatchEvent(new Event('online'))); await wait(800);
    check('L3c never sent twice', sent.length === 1, sent);
});

await step('L4 the server says no', async () => {
    answer = { ok: false, error: 'This referral code is not valid.' }; sent.length = 0;
    await p.goto(`${BASE}/index.html?ref=WRONG1`);
    check('L4a asked once, then the code goes', await until(() => sent.length > 0) && await until(async () => !(await kept())), sent);
    await app(() => window.dispatchEvent(new Event('online'))); await wait(800);
    check('L4b not asked again', sent.length === 1, sent);
});

await step('L5 a manager', async () => {
    sent.length = 0; await signIn('manager');
    await p.goto(`${BASE}/index.html?ref=SRIMK7P2`); await wait(2500);
    check('L5 a manager never sends a code', sent.length === 0, sent);
});

await finish();
