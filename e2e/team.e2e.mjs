// Team & Rigs, clean (v2.63, 13 Dec 2026): Rigs | People tabs, one short card per rig, rig page,
// one "Add person" (picks the rig). The server is faked with rpcStub (cloud is blocked in e2e).
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/team.e2e.mjs                                (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, rpcStub } = await startHarness('team');
const R1 = '00000000-0000-4000-8000-00000000cc01';
const R2 = '00000000-0000-4000-8000-00000000cc02';
const future = new Date(Date.now() + 60 * 864e5).toISOString();
const rig = (id, name, prefix, isDefault) => ({ id, name, bill_prefix: prefix, is_default: isDefault, active: true, archived: false, trial_ends_at: future, paid_until: null });
const TEAM = {
    my_role: 'owner',
    rigs: [rig(R1, 'TN 45 AB 1234', 'AB', true), rig(R2, 'TN 33 K 4410', 'R2', false)],
    members: [
        { user_id: 'u-own', name: 'Mani', email: 'm@x.com', role: 'owner', rig_ids: [], is_me: true, is_creator: true },
        { user_id: 'u-ravi', name: 'Ravi', phone: '+919840012345', role: 'manager', rig_ids: [R1] },
        { user_id: 'u-sur', name: 'Suresh', phone: '+919840099999', role: 'manager', rig_ids: [] },
        { user_id: 'u-lat', name: 'Latha', email: 'l@x.com', role: 'office', rig_ids: [], perms: { bills: true } }
    ],
    invites: [{ id: 'iv1', role: 'manager', rig_ids: [R2], name: 'Kumar', phone: '+919840055555', code: 'abc', expires_at: future }]
};
const calls = [];
rpcStub('drillrig_team', () => TEAM);
rpcStub('drillrig_save_rig', (b) => { calls.push(['save_rig', b]); return { id: b.p_rig }; });
rpcStub('drillrig_invite_link', (b) => { calls.push(['invite', b]); return { code: 'zz', phone: b.p_phone }; });
rpcStub('drillrig_phone_lookup', () => ({ found: false }));

const top = `[...document.querySelectorAll('.tt-overlay')].pop()`;
const sheetText = () => app((ts) => eval(ts)?.textContent.replace(/\s+/g, ' ') || '', top);
const clickBtn = (re) => app((ts, src) => { const b = [...(eval(ts)?.querySelectorAll('button') || [])].find((x) => new RegExp(src).test(x.textContent.trim())); b?.click(); return !!b; }, top, re.source);

await freshCompany();
await app((a) => {
    localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u-own', userName: 'Mani', companyId: 'c1', companyName: 'Co', role: 'owner', perms: {}, accessRev: '1', rigs: a.rigs, companies: [], invites: [], currentRigId: a.rigs[0].id, updatedAt: Date.now() }));
}, { rigs: TEAM.rigs });
await p.reload({ waitUntil: 'networkidle0' }); await wait(900);

await step('T rigs tab', async () => {
    await app(() => document.getElementById('teamCard')?.click()); await wait(900);
    const t = await sheetText();
    check('T1 opens on Rigs: two tabs with counts', /Rigs · 2/.test(t) && /People · 5/.test(t) && /2 rigs · 5 people \(1 invited\)/.test(t), t.slice(0, 200));
    const rows = await app(() => [...document.querySelectorAll('.tt-rigrow')].map((r) => r.textContent.replace(/\s+/g, ' ')));
    check('T2 one short card per rig: name, bills, manager / waiting invite, status', rows.length === 2 && /TN 45 AB 1234/.test(rows[0]) && /Ravi/.test(rows[0]) && /Free/.test(rows[0]) && /1 invite waiting/.test(rows[1]), rows);
    check('T3 no people lists on the Rigs tab', !/Latha/.test(t) && !/Office/.test(t.replace(/Office staff/g, '')), t.slice(0, 300));
    await p.screenshot({ path: `${OUT}/T1-rigs.png` });
});

await step('R rig page', async () => {
    await app(() => document.querySelector('.tt-rigrow').click()); await wait(300);
    const t = await sheetText();
    check('R1 rig page: back row, status, people on this rig, add person', /All rigs/.test(t) && /People on TN 45 AB 1234/.test(t) && /Ravi/.test(t) && /Add person to TN 45 AB 1234/.test(t) && !/Suresh/.test(t), t.slice(0, 400));
    await p.screenshot({ path: `${OUT}/R1-rig.png` });
    await app(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))); await wait(300);
    check('R2 Escape / phone back goes back to the rig list, sheet stays', (await app(() => document.querySelectorAll('.tt-rigrow').length)) === 2);
});

await step('P people tab', async () => {
    await clickBtn(/People ·/); await wait(300);
    const t = await sheetText();
    check('P1 People: Add person, Not on a rig (Suresh), On rigs (Ravi, Kumar), Office (Latha), Owners', /Add person/.test(t) && /Not on a rig yet/.test(t) && /Suresh/.test(t) && /On rigs/.test(t) && /Kumar/.test(t) && /Latha/.test(t) && /Owners & partners/.test(t), t.slice(0, 500));
    check('P2 managers show their rig', /Ravi.*TN 45 AB 1234/.test(t));
    await p.screenshot({ path: `${OUT}/P1-people.png` });
    await app(() => document.querySelector('.tt-addperson').click()); await wait(300);
    const rigPick = await app(() => [...document.querySelectorAll('input[name^="ttNewRigs"]')].length);
    check('P3 one Add person form: role cards (3) and a rig choice for managers', (await app(() => document.querySelectorAll('.tt-roles input').length)) === 3 && rigPick === 2);
    await app(() => document.querySelector('.tt-roles input[value="office"]').click()); await wait(100);
    check('P4 Office staff: rig choice hidden, permissions shown', await app(() => document.querySelector('input[name^="ttNewRigs"]').closest('.tt-block').hidden && !document.querySelector('.tt-perms').closest('.tt-block').hidden));
    await app(() => document.querySelector('.tt-roles input[value="manager"]').click()); await wait(100);
    await p.type('input[type=tel][id^="ttPhone"]', '9840077777'); await p.type('input[id^="ttName"]', 'Velu'); await wait(500);
    await app(() => { window.open = () => ({ location: {}, close() {} }); });
    await clickBtn(/Send on WhatsApp/); await wait(400);
    check('P5 manager without a rig is refused: "Choose their rig"', /Choose their rig/.test(await sheetText()) && !calls.some((c) => c[0] === 'invite'));
    await app(() => document.querySelector(`input[name^="ttNewRigs"][value="00000000-0000-4000-8000-00000000cc02"]`).click());
    await clickBtn(/Send on WhatsApp/); await wait(800);
    const inv = calls.find((c) => c[0] === 'invite');
    check('P6 invite sent for the chosen rig', inv && inv[1].p_role === 'manager' && JSON.stringify(inv[1].p_rig_ids) === JSON.stringify([R2]), inv);
});

await finish();
