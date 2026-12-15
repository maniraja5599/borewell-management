// Team & Rigs, one page (v2.77, 15 Dec 2026, option B): Rigs box, People, settings rows, Add person;
// rig page; nothing the Menu already shows (plan days, vehicle counts, role help). The server is faked with rpcStub (cloud is blocked in e2e).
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

const rigLines = () => app(() => [...document.querySelectorAll('.tt-rigline:not(.is-add):not(.is-plain)')].map((r) => r.textContent.replace(/\s+/g, ' ')));

await step('T one page', async () => {
    await app(() => document.getElementById('teamCard')?.click()); await wait(900);
    const t = await sheetText();
    check('T1 one page, no tabs: "2 rigs · 4 people · 1 invited"', /2 rigs · 4 people · 1 invited/.test(t) && !(await app(() => document.querySelector('.tt-tabs'))), t.slice(0, 200));
    const rows = await rigLines();
    check('T2 one line per rig: name, who runs it / invited, bill numbers', rows.length === 2 && /TN 45 AB 1234/.test(rows[0]) && /Ravi/.test(rows[0]) && /bills [A-Z0-9]+-1, /.test(rows[0]) && /Kumar \(invited\)/.test(rows[1]), rows);
    check('T3 nothing the Menu shows: no plan days on a free rig, no vehicle counts, no role help', !/Free|days left/.test(rows.join(' ')) && !/vehicle/i.test(rows.join(' ')) && !/What can each person do/.test(t), rows);
    check('T4 People on the same page: Mani, Ravi, Latha, Kumar; Suresh under "Not on a rig yet"', /Not on a rig yet/.test(t) && /Suresh/.test(t) && /Ravi.*TN 45 AB 1234/.test(t) && /Latha/.test(t) && /Kumar/.test(t) && /Mani/.test(t), t.slice(0, 600));
    check('T5 settings rows: Staff can change payments (Off), Offers & referrals, Recent activity; then Add person', /Staff can change payments\s*Off/.test(t) && /Offers & referrals/.test(t) && /Recent activity/.test(t) && !!(await app(() => document.querySelector('.tt-addperson.is-big'))), t.slice(-400));
    await p.screenshot({ path: `${OUT}/T1-page.png`, fullPage: true });
});

await step('R rig page', async () => {
    await app(() => document.querySelector('.tt-rigline').click()); await wait(300);
    const t = await sheetText();
    check('R1 rig page: back row, people on this rig, add person, vehicles link, renew / archive', /All rigs/.test(t) && /People on this rig/.test(t) && /Ravi/.test(t) && /Add person to this rig/.test(t) && !/Suresh/.test(t) && /Renew this rig/.test(t) && /Archive rig/.test(t), t.slice(0, 500));
    await p.screenshot({ path: `${OUT}/R1-rig.png` });
    await app(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))); await wait(300);
    check('R2 Escape / phone back goes back to the rig list, sheet stays', (await rigLines()).length === 2);
});

await step('P add person', async () => {
    await app(() => document.querySelector('.tt-addperson').click()); await wait(300);
    const rigPick = await app(() => [...document.querySelectorAll('input[name^="ttNewRigs"]')].length);
    check('P3 one Add person form: role cards (3) and a rig choice for managers', (await app(() => document.querySelectorAll('.tt-roles input').length)) === 3 && rigPick === 2);
    await app(() => document.querySelector('.tt-roles input[value="office"]').click()); await wait(100);
    check('P4 Office staff: rig choice hidden, permissions shown', await app(() => document.querySelector('input[name^="ttNewRigs"]').closest('.tt-block').hidden && !document.querySelector('.tt-form .tt-perms').closest('.tt-block').hidden));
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
