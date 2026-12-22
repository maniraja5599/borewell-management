// Team & Rigs (v2.106, 22 Dec 2026, option A): home with Rigs / App users / Rules, each its own page; rig page; Add person. The server is faked with rpcStub (cloud is blocked in e2e).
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

const goTo = async (key) => { await app((k) => document.querySelector(`.tr-tile[data-go="${k}"]`).click(), key); await wait(300); };
const esc = async () => { await app(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))); await wait(300); };
const wide = () => app(() => { const s = document.querySelector('.tt-sheet'); return [...s.querySelectorAll('*')].filter((x) => x.getBoundingClientRect().right > s.getBoundingClientRect().right + 1).length; });

await step('T home', async () => {
    await app(() => document.getElementById('teamCard')?.click()); await wait(900);
    const t = await sheetText();
    check('T1 head says "2 rigs · 4 people · 1 invited", no tabs', /2 rigs · 4 people · 1 invited/.test(t) && !(await app(() => document.querySelector('.tt-tabs'))), t.slice(0, 200));
    const tiles = await app(() => [...document.querySelectorAll('.tr-tile')].map((x) => x.querySelector('strong').textContent));
    check('T2 three big tiles: Rigs, App users, Rules, each with a 3D picture', JSON.stringify(tiles) === '["Rigs","App users","Rules"]' && await app(() => document.querySelectorAll('.tr-tile .tr-ic svg').length === 3), tiles);
    check('T3 App users tile warns: 1 not on a rig yet; then Offers, Activity, Menu › Staff hint', /1 not on a rig yet/.test(t) && /Offers & referrals/.test(t) && /Recent activity/.test(t) && /Menu › Staff/.test(t), t);
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(200); check(`T4 nothing sticks out at ${w}`, (await wide()) === 0); await p.screenshot({ path: `${OUT}/T-home-${w}.png` }); }
    await goTo('users');
    const u = await sheetText();
    check('T5 App users: groups with Mani, Ravi, Latha, Kumar; Suresh under "Not on a rig yet"; Add person', /Not on a rig yet/.test(u) && /Suresh/.test(u) && /Ravi.*TN 45 AB 1234/.test(u) && /Latha/.test(u) && /Kumar/.test(u) && /Owners.*Mani/.test(u) && !!(await app(() => document.querySelector('.tt-addperson.is-big'))), u.slice(0, 600));
    await p.screenshot({ path: `${OUT}/T-users.png` });
    await esc(); await goTo('rules');
    check('T6 Rules: three switches + five questions; payments Off, work details before next bill On', await app(() => document.querySelectorAll('.tr-rule').length === 8 && !document.getElementById('ttAsk_discount').checked && document.getElementById('ttAsk_skip_work').checked && !document.getElementById('ttPayEditOn').checked && document.getElementById('ttWorkGateOn').checked));
    await p.screenshot({ path: `${OUT}/T-rules.png` });
    await esc();
    check('T7 back from Rules shows the three tiles again', await app(() => document.querySelectorAll('.tr-tile').length === 3));
    await goTo('rigs');
    const rows = await rigLines();
    check('T8 Rigs: one line per rig: name, who runs it / invited, bill numbers', rows.length === 2 && /TN 45 AB 1234/.test(rows[0]) && /Ravi/.test(rows[0]) && /bills [A-Z0-9]+-1, /.test(rows[0]) && /Kumar \(invited\)/.test(rows[1]), rows);
    await p.screenshot({ path: `${OUT}/T-rigs.png` });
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
    await esc(); await goTo('users');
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
