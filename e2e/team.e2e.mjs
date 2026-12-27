// Team (owner pick B, 22 Dec 2026): only people. Home with App users / Rules / Recent activity, each its own page; Add person. Rigs: e2e/rigs. The server is faked with rpcStub (cloud is blocked in e2e).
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

const goTo = async (key) => { await app((k) => document.querySelector(`.tr-tile[data-go="${k}"]`).click(), key); await wait(300); };
const esc = async () => { await app(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))); await wait(300); };
const wide = () => app(() => { const s = document.querySelector('.tt-sheet'); return [...s.querySelectorAll('*')].filter((x) => x.getBoundingClientRect().right > s.getBoundingClientRect().right + 1).length; });

await step('T home', async () => {
    await app(() => document.getElementById('teamCard')?.click()); await wait(900);
    const t = await sheetText();
    check('T1 head says "4 people · 1 invited", no rigs, no tabs', /4 people · 1 invited/.test(t) && !/2 rigs/.test(t) && !(await app(() => document.querySelector('.tt-tabs'))), t.slice(0, 200));
    const tiles = await app(() => [...document.querySelectorAll('.tr-tile')].map((x) => x.querySelector('strong').textContent));
    check('T2 three big tiles: App users, Rules, Recent activity, each with a 3D picture', JSON.stringify(tiles) === '["App users","Rules","Recent activity"]' && await app(() => document.querySelectorAll('.tr-tile .tr-ic svg').length === 3), tiles);
    check('T3 App users tile warns: 1 not on a rig yet; no Offers here; Menu › Staff hint', /1 not on a rig yet/.test(t) && !/Offers/.test(t) && /Menu › Staff/.test(t), t);
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(200); check(`T4 nothing sticks out at ${w}`, (await wide()) === 0); await p.screenshot({ path: `${OUT}/T-home-${w}.png` }); }
    await goTo('users');
    const u = await sheetText();
    check('T5 App users: groups with Mani, Ravi, Latha, Kumar; Suresh under "Not on a rig yet"; Add person', /Not on a rig yet/.test(u) && /Suresh/.test(u) && /Ravi.*TN 45 AB 1234/.test(u) && /Latha/.test(u) && /Kumar/.test(u) && /Owners.*Mani/.test(u) && !!(await app(() => document.querySelector('.tt-addperson.is-big'))), u.slice(0, 600));
    await p.screenshot({ path: `${OUT}/T-users.png` });
    const sh = await app(() => { const of = (n) => { const it = [...document.querySelectorAll('.tt-item')].find((x) => x.querySelector('.tt-row-main strong').textContent.startsWith(n)); const a = it.querySelector('.tt-share-wa'); return a && { label: a.textContent.trim(), href: decodeURIComponent(a.href), any: !!it.querySelector('.tt-share-any'), h: a.getBoundingClientRect().height }; }; return { me: of('Mani'), ravi: of('Ravi'), lat: of('Latha'), kumar: of('Kumar'), steps: document.querySelectorAll('.tt-start li').length }; });
    check('T8 the link is under each name without opening it; none under my own name; three steps', !sh.me && sh.ravi?.any && sh.lat?.any && sh.kumar?.any && sh.ravi.h >= 44 && sh.steps === 3, sh);
    check('T9 Kumar (waiting) gets his join link on his number, Ravi (joined) the app without a code, Latha her Gmail', /wa\.me\/919840055555/.test(sh.kumar.href) && /\?join=abc/.test(sh.kumar.href) && /wa\.me\/919840012345/.test(sh.ravi.href) && !/join=/.test(sh.ravi.href) && /l@x\.com/.test(sh.lat.href), sh);
    const sent = await app(async () => { let got = null; Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { got = d; } }); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { got = { text: t }; } } }); [...document.querySelectorAll('.tt-item')].find((x) => /Kumar/.test(x.textContent)).querySelector('.tt-share-any').click(); await new Promise((r) => setTimeout(r, 100)); return got?.text || ''; });
    check('T10 the second button gives the same link', /\?join=abc/.test(sent), sent);
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 1100, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(200); check(`T11 App users: nothing sticks out or is cut at ${w}`, (await wide()) === 0 && await app(() => [...document.querySelectorAll('.tt-share .tt-btn')].every((b) => b.scrollWidth <= b.clientWidth + 1))); await p.screenshot({ path: `${OUT}/T-users-${w}.png` }); }
    await esc(); await goTo('rules');
    check('T6 Rules: three switches + five questions; payments Off, work details before next bill On', await app(() => document.querySelectorAll('.tr-rule').length === 8 && !document.getElementById('ttAsk_discount').checked && document.getElementById('ttAsk_skip_work').checked && !document.getElementById('ttPayEditOn').checked && document.getElementById('ttWorkGateOn').checked));
    await p.screenshot({ path: `${OUT}/T-rules.png` });
    await esc();
    check('T7 back from Rules shows the three tiles again', await app(() => document.querySelectorAll('.tr-tile').length === 3));
});

await step('P add person', async () => {
    await goTo('users');
    await app(() => document.querySelector('.tt-addperson').click()); await wait(300);
    const rigPick = await app(() => [...document.querySelectorAll('input[name^="ttNewRigs"]')].length);
    check('P3 one Add person form: role cards (4) and a rig choice for managers', (await app(() => document.querySelectorAll('.tt-roles input').length)) === 4 && rigPick === 2);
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

await step('V view only', async () => {
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await app(() => window.boreBillApp.openTeam({ view: 'users' })); await wait(900);
    await app(() => document.querySelector('.tt-addperson').click()); await wait(300);
    await app(() => document.querySelector('.tt-roles input[value="viewer"]').click()); await wait(100);
    const v = await app(() => { const b = [...document.querySelectorAll('.tt-view')].find((x) => x.getClientRects().length); b?.classList.add('is-test'); return { ticks: [...b.querySelectorAll('.tt-perms input')].map((x) => `${x.value}:${x.checked}`), shown: b.getClientRects().length > 0, rigs: b.querySelectorAll('.tt-chips input').length }; });
    check('V1 five ticks and the rigs show', v.shown && v.ticks.length === 5 && v.rigs === 3, v);
    const set = (val, on) => app((val, on) => { const x = document.querySelector(`.tt-view.is-test .tt-perms input[value="${val}"]`); if (x.checked !== on) x.click(); }, val, on);
    await set('bills', false); await set('reports', true);
    check('V2 Reports brings Bills', await app(() => document.querySelector('.tt-view.is-test .tt-perms input[value="bills"]').checked));
    await app((r) => document.querySelector(`.tt-view.is-test .tt-chips input[value="${r}"]`).click(), R2);
    check('V3 one rig chosen: All rigs is off', await app(() => !document.querySelector('.tt-view.is-test .tt-all-rigs').checked));
    for (const k of ['expenses', 'workers', 'stock']) await set(k, false);
    await p.type('input[type=tel][id^="ttPhone"]', '9840066666'); await p.type('input[id^="ttName"]', 'Auditor'); await wait(400);
    await clickBtn(/Send on WhatsApp/); await wait(800);
    const inv = calls.filter((c) => c[0] === 'invite').at(-1)?.[1];
    check('V4 the invite carries the ticks and the rig', inv?.p_role === 'viewer' && JSON.stringify(inv.p_rig_ids) === JSON.stringify([R2]) && JSON.stringify(inv.p_perms) === '{"bills":true,"reports":true}', inv);
});

await finish();
