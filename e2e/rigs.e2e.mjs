// Menu → Rigs & vehicles (owner, 22 Dec 2026): plan line, one "+ Add", rename, hide / show again,
// move and remove a vehicle; and Menu → UPI QR. The server is faked with rpcStub (cloud is blocked in e2e).
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/rigs.e2e.mjs                                (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, rpcStub } = await startHarness('rigs');
const R1 = '00000000-0000-4000-8000-00000000cc01';
const R2 = '00000000-0000-4000-8000-00000000cc02';
const R3 = '00000000-0000-4000-8000-00000000cc03';
const future = '2027-03-31T18:29:59Z';
const rig = (id, name, prefix, isDefault) => ({ id, name, bill_prefix: prefix, is_default: isDefault, active: true, archived: false, trial_ends_at: future, paid_until: null, color: isDefault ? 'green' : 'blue' });
const RIGS = [rig(R1, 'Rig 1', 'AB', true), rig(R2, 'TN 33 K 4410', 'R2', false)];
const calls = [];
const bare = ({ is_default: _d, ...r }) => r; // rig_json has no is_default
rpcStub('drillrig_save_rig', (b) => {
    calls.push(['save', b]);
    if (!b.p_rig) { const r = rig(R3, b.p_name, b.p_prefix, false); RIGS.push(r); return bare(r); }
    const r = RIGS.find((x) => x.id === b.p_rig); r.name = b.p_name; return bare(r);
});
rpcStub('drillrig_rig_color', (b) => { calls.push(['color', b]); const r = RIGS.find((x) => x.id === b.p_rig); r.color = b.p_color; return bare(r); });
let plan = { days: 0, free: 0, from: null, pending: 0 }; // what the server says about the plan of the rig (SQL 0064)
const NEW_END = '2027-10-04T18:29:59Z';
let price = null; // { steps, half }: each further rig costs less
/** The sums of the server (SQL 0067, tested there): own = paid days of the other rigs. */
rpcStub('drillrig_hide_check', (b) => {
    calls.push(['check', b]);
    const on = RIGS.filter((r) => !r.archived); const l = on.filter((r) => r.id !== b.p_rig); const mine = on.findIndex((r) => r.id === b.p_rig) + 1;
    const at = (n, from, to) => (price && from !== to ? Math.ceil((n * price.steps[from - 1]) / price.steps[to - 1]) : n);
    return { ...plan, step: mine, price, to: l[0].id, rigs: l.map((r, i) => { const own = plan.own || 0; const was = on.indexOf(r) + 1; const step = i + 1;
        return { id: r.id, name: r.name, till: r.paid_until || r.trial_ends_at, was, step, own, owns: at(own, was, step), gets: plan.from ? 0 : at(plan.days, mine, step), after: '2027-08-31T18:29:59Z', then: NEW_END }; }) };
});
rpcStub('drillrig_archive_rig', (b) => {
    calls.push(['hide', b]); const r = RIGS.find((x) => x.id === b.p_rig); r.archived = b.p_archived; r.active = !b.p_archived;
    const o = plan.days && !plan.from ? RIGS.find((x) => x.id === (b.p_to || R1)) : null;
    if (o) o.paid_until = b.p_archived ? NEW_END : null;
    return { ...bare(r), days: o ? plan.days : 0, got: o ? plan.days : 0, others: RIGS.filter((x) => !x.archived && x !== r).map(bare) };
});

const top = `[...document.querySelectorAll('.tt-overlay')].pop()`;
const sheetText = () => app((ts) => eval(ts)?.textContent.replace(/\s+/g, ' ') || '', top);
const n = () => app(() => document.querySelectorAll('.tt-overlay').length);
const clickBtn = async (re) => { const ok = await app((ts, src) => { const b = [...(eval(ts)?.querySelectorAll('button') || [])].find((x) => new RegExp(src).test(x.textContent.trim())); b?.click(); return !!b; }, top, re.source); await wait(400); return ok; };
const headSave = async () => { await app((ts) => eval(ts).querySelector('.tt-head-save').click(), top); await wait(500); };
const setVal = (id, v) => app((i, x) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, id, v);
const confirm = async () => { const t = await app(() => document.getElementById('deleteConfirmModalOverlay').textContent.replace(/\s+/g, ' ')); await app(() => document.getElementById('confirmDelActionBtn').click()); await wait(500); return t; };
const cards = () => app(() => [...document.querySelectorAll('.un-rigcard')].map((c) => c.textContent.replace(/\s+/g, ' ').trim()));
const wide = () => app((ts) => { const s = eval(ts).querySelector('.tt-sheet'); return [...s.querySelectorAll('*')].filter((x) => x.getBoundingClientRect().right > s.getBoundingClientRect().right + 1).length; }, top);

await freshCompany();
await app((a) => {
    localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u-own', userName: 'Mani', companyId: 'c1', companyName: 'Co', role: 'owner', perms: {}, accessRev: '1', rigs: a.rigs, companies: [], invites: [], currentRigId: a.rigs[0].id, updatedAt: Date.now() }));
    localStorage.setItem('borebill_vehicles', JSON.stringify([
        { id: 'v1', rigId: a.r1, type: 'rig', number: 'TN45AB1234' }, { id: 'v2', rigId: a.r1, type: 'bike', number: 'TN45X1', name: 'Bike' }, { id: 'v3', rigId: a.r2, type: 'support', number: 'TN33S9' }]));
    localStorage.setItem('borebill_assets', JSON.stringify([{ id: `asset_${a.r1}`, rigId: a.r1, values: { v2: { price: 90000 } } }]));
}, { rigs: RIGS, r1: R1, r2: R2 });
await p.reload({ waitUntil: 'networkidle0' }); await wait(900);

await step('A list and + Add', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(300);
    const tiles = await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
    check('A1 Menu: "Rigs & vehicles · 2 rigs · 3 vehicles", no UPI QR tile (it is in Company profile), no "Team & rigs"', tiles.some((x) => /^Rigs & vehicles\s*2 rigs · 3 vehicles/.test(x)) && !tiles.some((x) => /^UPI QR/.test(x)) && !tiles.some((x) => /Team & rigs/i.test(x)), tiles);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /Rigs & vehicles/.test(b.textContent)).click()); await wait(400);
    const t = await sheetText();
    check('A2 plan line: 2 rigs = 2 plans, both free, vehicles need no plan', /2 rigs = 2 plans · Both free till 31 Mar 2027\. Vehicles need no plan\./.test(t), t.slice(0, 300));
    const c = await cards();
    check('A3 cards: name, number, bills (first rig = Company profile letters); a pencil on each', c.length === 2 && /^Rig 1TN45AB1234 · Bills SM-1/.test(c[0]) && /^TN 33 K 4410/.test(c[1]) && await app(() => document.querySelectorAll('.un-rigrow .tt-ra-edit').length === 2), c);
    check('A4 one Add button; no Hidden rigs yet', await app(() => document.querySelectorAll('.un-addrig').length === 1) && !/Hidden rigs/.test(t));
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(150); check(`A5 nothing sticks out at ${w}`, (await wide()) === 0); }
    await p.screenshot({ path: `${OUT}/A-list.png` });
    check('A6 only a rig is added here, no vehicle choice (owner, 23 Dec 2026)', !/A vehicle for a rig/.test(t) && !/Add vehicle/.test(t), t);
    await clickBtn(/^Add rig$/);
    const r = await sheetText();
    check('A7 Add rig says the charge in words', /This is a new rig/.test(r) && /extra charge later\. Now it is free, till 31 March 2027/.test(r), r);
    await p.screenshot({ path: `${OUT}/A-newrig.png` });
    await setVal('arName', 'Rig 3'); await headSave();
    const np = await sheetText();
    check('A8a the new rig opens, its vehicles are added inside', /Rig 3/.test(np) && /Add vehicle \/ machine/.test(np), np.slice(0, 300));
    await app(() => document.querySelector('.un-back').click()); await wait(300);
    check('A8 Rig 3 is in the list at once', (await cards()).length === 3 && calls.some((x) => x[0] === 'save' && x[1].p_rig === null) && (await n()) === 1, await cards());
});

await step('B rename, hide, show again', async () => {
    await app(() => document.querySelectorAll('.un-rigrow .tt-ra-edit')[0].click()); await wait(400);
    const t = await sheetText();
    check('B1 Edit rig: name, prefix (first rig: from Company profile), plan, Hide', /Edit rig/.test(t) && /Company profile/.test(t) && /Free till 31 Mar 2027/.test(t) && /Hide this rig/.test(t) && await app(() => document.getElementById('erPrefix').disabled), t);
    await p.screenshot({ path: `${OUT}/B-edit.png` });
    await setVal('erName', 'TN 45 AB 1234'); await headSave();
    check('B2 new name on the card; number not said twice', /^TN 45 AB 1234Bills SM-1/.test((await cards())[0]), await cards());
    await app(() => document.querySelectorAll('.un-rigcard')[0].click()); await wait(400);
    const pg = await sheetText();
    check('B3 rig page: who works, Edit rig, Hide this rig', /Who works on this rig/.test(pg) && /Edit rig/.test(pg) && /Hide this rig/.test(pg), pg.slice(-400));
    await p.screenshot({ path: `${OUT}/B-rig.png`, fullPage: false });
    await app(() => document.querySelector('.un-hiderig').click()); await wait(400);
    await p.screenshot({ path: `${OUT}/B-hide.png` });
    const c = await sheetText();
    check('B4 asks first: bills stay, not counted in the plan; nothing about days when none are paid', /Hide TN 45 AB 1234\?/.test(c) && /bills and work stay safe/.test(c) && /not counted in your plan/.test(c) && !/paid day/.test(c), c.slice(0, 400));
    await clickBtn(/^Hide TN 45 AB 1234$/);
    const l = await sheetText();
    check('B5 back on the list: 2 rigs = 2 plans, Hidden rigs (1)', /2 rigs = 2 plans/.test(l) && /Hidden rigs \(1\)/.test(l) && (await cards()).length === 2, l.slice(0, 400));
    check('B6 new bills go on the next rig', await app(() => JSON.parse(localStorage.getItem('drillrig_access_v1')).currentRigId) === R2);
    await clickBtn(/^Hidden rigs/);
    check('B7 Hidden rigs list', /TN 45 AB 1234/.test(await sheetText()) && /Show again/.test(await sheetText()));
    await p.screenshot({ path: `${OUT}/B-hidden.png` });
    await clickBtn(/^Show again$/);
    check('B8 shown again, the empty page closes', (await n()) === 1 && (await cards()).length === 3, await cards());
});

await step('H hide a rig with paid days (canvas board 11, owner 25 Dec 2026)', async () => {
    const till = () => app((id) => JSON.parse(localStorage.getItem('drillrig_access_v1')).rigs.find((r) => r.id === id).paid_until, R1);
    const openHide = async (i) => { await app((k) => document.querySelectorAll('.un-rigcard')[k].click(), i); await wait(350); await app(() => document.querySelector('.un-hiderig').click()); await wait(500); };
    await app(() => { const a = window.boreBillApp, f = a.showToast; window.__said = []; a.showToast = function (m) { window.__said.push(String(m)); return f.call(this, m); }; }); // messages wait in line on screen
    const names = await cards(); const i3 = names.findIndex((x) => /^Rig 3/.test(x));
    plan = { days: 96, free: 0, from: null, pending: 0 };
    await openHide(i3);
    let t = await sheetText();
    check('H1 how many paid days, to which rig, till when then', /Rig 3 has 96 paid days left\s*They go to TN 45 AB 1234/.test(t) && /Free till 31 Mar 2027\s*Then till 4 Oct 2027, 96 days more/.test(t) && /Hide Rig 3 and move 96 days/.test(t) && /Keep Rig 3/.test(t) && /Show Rig 3 again and its unused days come back/.test(t) && !/Why/.test(t), t);
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(150); check(`H2 nothing sticks out at ${w}`, (await wide()) === 0); await p.screenshot({ path: `${OUT}/H-${w}.png` }); }
    await clickBtn(/^Change$/); await clickBtn(/^TN 33 K 4410/);
    t = await sheetText();
    check('H3 with 3 rigs the owner can choose which one gets them', /They go to TN 33 K 4410/.test(t), t);
    await clickBtn(/^Change$/); await clickBtn(/^TN 45 AB 1234/);
    await clickBtn(/^Keep Rig 3$/);
    check('H4 Keep: nothing sent', !calls.some((x) => x[0] === 'hide' && x[1].p_rig === R3) && /Hide this rig/.test(await sheetText()));
    await app(() => document.querySelector('.un-hiderig').click()); await wait(500);
    await clickBtn(/^Hide Rig 3 and move 96 days$/);
    const sent = calls.filter((x) => x[0] === 'hide').at(-1)[1];
    check('H5 sent with the rig that gets them; its new end is on the phone at once', sent.p_rig === R3 && sent.p_archived === true && sent.p_to === R1 && (await till()) === NEW_END, { sent, till: await till() });
    check('H6 said in words, back on the list', /Rig 3 is hidden\. TN 45 AB 1234 got 96 paid days/.test(await app(() => window.__said.join(' '))) && (await cards()).length === 2, await cards());
    await clickBtn(/^Hidden rigs/); await clickBtn(/^Show again$/);
    check('H7 Show again: the days come back', /Rig 3 is back with its 96 paid days/.test(await app(() => window.__said.join(' '))) && (await till()) === null);
    // the other answers of the server
    const i = (await cards()).findIndex((x) => /^Rig 3/.test(x));
    plan = { days: 96, free: 0, from: '2027-01-24T05:00:00Z', pending: 0 };
    await openHide(i); t = await sheetText();
    check('H8 moved too often: they stay, said why and till when; the button does not promise days', /They stay on Rig 3\. Its days already moved 3 times in 30 days/.test(t) && /24 Jan 2027/.test(t) && !/and move/.test(t) && /Hide Rig 3/.test(t), t);
    await p.screenshot({ path: `${OUT}/H-stay.png` }); await clickBtn(/^Keep Rig 3$/);
    plan = { days: 0, free: 0, from: null, pending: 1 };
    await app(() => document.querySelector('.un-hiderig').click()); await wait(500); t = await sheetText();
    check('H9 a payment that is being checked is not lost', /A payment for Rig 3 is being checked\s*Its days go to TN 45 AB 1234/.test(t), t);
    await p.screenshot({ path: `${OUT}/H-pending.png` }); await clickBtn(/^Keep Rig 3$/);
    plan = { days: 0, free: 0, from: null, pending: 0 };
    await app(() => document.querySelector('.un-back').click()); await wait(300);
});

await step('W "Hide a rig" under the list: which one, and why the days are fewer (boards 11 to 11C)', async () => {
    const day = (n) => new Date(Date.now() + 198e5 - n * 864e5).toISOString().slice(0, 10);
    await app((list) => { const a = window.boreBillApp; window.__was = a.history; a.history = list; }, [[R1, day(0)], [R2, day(42)], [R2, day(90)], [R3, day(3)]].map(([rigId, billDate], i) => ({ id: `w${i}`, rigId, billDate })));
    let t = await sheetText();
    check('W1 the row is under the list, no need to open a rig first', /Hide a rig\s*Sold it or not using it\? Its bills stay/.test(t) && !/Hidden rigs/.test(t), t.slice(-400));
    await p.screenshot({ path: `${OUT}/W-list.png` });
    await clickBtn(/^Hide a rig/); t = await sheetText();
    check('W2 each rig with its last bill; nothing is hidden yet', /Which rig to hide\?/.test(t) && /Last bill today/.test(t) && /No bill for 42 days/.test(t) && /Last bill 3 days ago/.test(t) && /days left/.test(t) && /Nothing is hidden yet/.test(t), t);
    check('W3 the one without a bill for a month is ticked, the button names it', await app((ts) => { const s = eval(ts); return [...s.querySelectorAll('.hd-pick.is-on')].map((x) => x.dataset.key).join() + s.querySelector('.hd-next').textContent; }, top) === `${R2}Next: TN 33 K 4410`);
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(150); check(`W4 nothing sticks out at ${w}`, (await wide()) === 0); await p.screenshot({ path: `${OUT}/W-pick-${w}.png` }); }
    plan = { days: 96, own: 96, free: 0, from: null, pending: 0 }; price = { steps: [299, 179, 119, 99], half: false };
    await app((ts, id) => eval(ts).querySelector(`.hd-pick[data-key="${id}"]`).click(), top, R3); await clickBtn(/^Next: Rig 3$/); t = await sheetText();
    check('W5 the money moves: 96 days of the third rig are 39 on the first, and it says why', /Then till 4 Oct 2027, 39 days more/.test(t) && /Why 39 days and not 96\?/.test(t) && /Rig 3, your third rig\s*96 days at ₹119 a month\s*₹381/.test(t) && /₹299 a month, so ₹381 is\s*39 days/.test(t) && /You lose no money/.test(t) && /Hide Rig 3 and move 39 days/.test(t), t);
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(150); check(`W6 nothing sticks out at ${w}`, (await wide()) === 0); await p.screenshot({ path: `${OUT}/W-why-${w}.png` }); }
    await clickBtn(/^Change$/); await clickBtn(/^TN 33 K 4410/); t = await sheetText();
    check('W7 to the second rig: its price is nearer, so more days stay', /They go to TN 33 K 4410/.test(t) && /64 days more/.test(t) && /TN 33 K 4410, your second rig\s*₹179 a month, so ₹381 is\s*64 days/.test(t), t);
    await clickBtn(/^Keep Rig 3$/);
    check('W8 Keep goes back to the list of rigs', /Which rig to hide\?/.test(await sheetText()));
    await app((ts, id) => eval(ts).querySelector(`.hd-pick[data-key="${id}"]`).click(), top, R1); await clickBtn(/^Next: TN 45/); t = await sheetText();
    check('W9 the first rig: the others move up one place, their own days are counted at that price', /Hide TN 45 AB 1234\?/.test(t) && /TN 33 K 4410 had its own days\s*96 days at ₹179 are, at ₹299\s*58 days/.test(t) && /TN 33 K 4410 then has\s*154 days/.test(t) && /Rig 3 has its own days\s*96 days at ₹119 are, at ₹179\s*64 days/.test(t) && /TN 33 K 4410, Rig 3 move up one place/.test(t) && await app((ts) => eval(ts).querySelectorAll('.hd-other').length === 1, top) && /Hide TN 45 AB 1234 and move its days/.test(t), t);
    await p.screenshot({ path: `${OUT}/W-first.png` });
    await clickBtn(/^Change$/); await clickBtn(/^Rig 3/); t = await sheetText();
    check('W10 its days to the third rig: the change of the second is shown too', /They go to Rig 3/.test(t) && /Then till 31 Aug 2027, 38 days less/.test(t), t);
    await clickBtn(/^Hide TN 45 AB 1234 and move its days$/); await wait(300);
    check('W11 hidden: both pages close, back on the list', /2 rigs = 2 plans/.test(await sheetText()) && calls.filter((x) => x[0] === 'hide').at(-1)[1].p_to === R3, await sheetText());
    await clickBtn(/^Hide a rig/); await clickBtn(/^Next|^Choose/);
    check('W12 with a sheet for one rig left it still asks', /Hide TN 33 K 4410\?/.test(await sheetText()));
    await clickBtn(/^Keep/); await clickBtn(/^Close$/); await clickBtn(/^Hidden rigs/); await clickBtn(/^Show again$/);
    plan = { days: 0, free: 0, from: null, pending: 0 }; price = null;
    await app(() => { window.boreBillApp.history = window.__was; });
    check('W13 three rigs again', (await cards()).length === 3, await cards());
});

await step('C vehicle: move and remove', async () => {
    await app(() => document.querySelectorAll('.un-rigcard')[0].click()); await wait(400);
    await app(() => document.querySelectorAll('.un-rig .tt-ra-edit')[0].click()); await wait(400);
    check('C1 the rig lorry itself does not move', !(await app(() => document.querySelector('.un-whichrig'))) && /Remove this vehicle/.test(await sheetText()));
    await app((ts) => eval(ts).querySelector('.tt-icon-btn.is-close').click(), top); await wait(300);
    await app(() => document.querySelectorAll('.un-rig .tt-ra-edit')[1].click()); await wait(400);
    check('C2 Edit bike: "Which rig is it with?"', /Which rig is it with\?/.test(await sheetText()));
    await p.screenshot({ path: `${OUT}/C-vehicle.png` });
    await app((r) => document.querySelector(`.un-whichrig input[value="${r}"]`).click(), R2); await wait(150); await headSave();
    const m = await app(() => ({ v: window.boreBillApp.loadFromStorage('borebill_vehicles', []).find((x) => x.id === 'v2'), a: window.boreBillApp.loadFromStorage('borebill_assets', []) }));
    check('C3 bike is on rig 2, its price went along', m.v.rigId === R2 && m.v.number === 'TN45X1' && m.a?.find((x) => x.rigId === R2)?.values.v2?.price === 90000 && !m.a?.find((x) => x.rigId === R1)?.values.v2, m);
    await app(() => document.querySelector('.un-back').click()); await wait(300);
    await app(() => document.querySelectorAll('.un-rigcard')[1].click()); await wait(300);
    await app(() => document.querySelectorAll('.un-rig .tt-ra-edit')[1].click()); await wait(400);
    await clickBtn(/^Remove this vehicle$/);
    const c = await confirm();
    const left = await app(() => window.boreBillApp.loadFromStorage('borebill_vehicles', []).map((v) => v.id));
    check('C4 Remove asks, then it is gone and the form closes', /Remove this vehicle\?/.test(c) && left.length === 2 && (await n()) === 1, { c: c.slice(0, 200), left });
    await app(() => document.querySelectorAll('.tt-overlay .is-close').forEach((b) => b.click())); await wait(300);
});

await step('U UPI QR', async () => {
    await app(() => { window.boreBillApp.switchSettingsView('set-view-company'); }); await wait(300);
    await app(() => document.querySelector('.cp-row[data-row="upi"]').click()); await wait(400);
    await setVal('upiqId', '9876543210'); await wait(150);
    check('U1 a mobile number: no QR of its own (PhonePe is only a try), says why', await app(() => !document.querySelector('.uq-card')?.getClientRects().length) && /is only a number/.test(await sheetText()));
    await headSave();
    check('U2 and it is not saved', (await n()) === 1 && (await app(() => window.boreBillApp.brand.upiId)) !== '9876543210', await app(() => window.boreBillApp.brand.upiId));
    await setVal('upiqId', '9876543210@ybl'); await setVal('upiqName', 'S Kumar'); await wait(200);
    check('U3 full ID: the QR is there at once', await app(() => !document.querySelector('.uq-canvas').hidden && document.querySelector('.uq-canvas').width > 180));
    await p.screenshot({ path: `${OUT}/U-popup.png` });
    await headSave(); await wait(300);
    const b = await app(() => ({ id: window.boreBillApp.brand.upiId, shown: document.getElementById('rcptUpiBox').style.display, qr: document.querySelector('#rcptUpiBox .rcpt-qr-card').style.display, png: document.getElementById('rcptUpiQrCanvas').toDataURL('image/png'), w: document.getElementById('rcptUpiQrCanvas').width, tile: document.querySelector('.cp-row[data-row="upi"]').textContent }));
    check('U4 saved: on the bill, sharp canvas, its row says so', (await n()) === 0 && b.id === '9876543210@ybl' && b.shown === 'flex' && b.qr === '' && b.w > 180 && /9876543210@ybl/.test(b.tile), { ...b, png: '' });
    (await import('node:fs')).writeFileSync(`${OUT}/U-bill-qr.png`, Buffer.from(b.png.split(',')[1], 'base64'));
    await app(() => document.querySelector('.cp-row[data-row="name"]').click()); await wait(400);
    await setVal('cpSlogan', 'Deep bores'); await headSave(); await wait(300);
    check('U5 saving the slogan keeps the UPI ID; its row shows it', await app(() => window.boreBillApp.brand.upiId === '9876543210@ybl' && window.boreBillApp.brand.tagline === 'Deep bores' && /9876543210@ybl/.test(document.querySelector('.cp-row[data-row="upi"]').textContent)));
    await app(() => { const x = window.boreBillApp; x.brand.upiId = '9876543210'; x.applyBrandToUI(); });
    check('U6 an old record with only a number: text stays, the QR that never worked is not drawn', await app(() => document.querySelector('#rcptUpiBox .rcpt-qr-card').style.display === 'none' && /9876543210/.test(document.getElementById('rcptUpiId').textContent)));
});

await step('C lorry colour of a rig (owner, 23 Dec 2026)', async () => {
    await app(() => { document.querySelectorAll('.tt-overlay').forEach((o) => o.querySelector('.is-close')?.click()); }); await wait(400);
    await app(() => window.boreBillApp.openVehicles()); await wait(500);
    const tiles = () => app(() => [...document.querySelectorAll('.un-rc-ic')].map((x) => x.dataset.color));
    const before = await tiles();
    const plain = calls.filter((c) => c[0] === 'color').length;
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(250);
        await p.screenshot({ path: `${OUT}/c_list_${w}.png` });
        await app(() => document.querySelector('.un-rigrow .tt-ra-edit').click()); await wait(500);
        const f = await app(() => { const c = [...document.querySelectorAll('.er-color')]; const b = document.querySelector('.er-colors').getBoundingClientRect();
            return { n: c.length, on: document.querySelector('.er-color input:checked')?.value, inside: c.every((x) => { const r = x.getBoundingClientRect(); return r.left >= b.left - 1 && r.right <= b.right + 1 && r.height >= 44; }) }; });
        check(`C1 ${w}px: six colours, the rig's own one chosen, all inside`, f.n === 6 && f.on === before[0] && f.inside, f);
        await p.screenshot({ path: `${OUT}/c_edit_${w}.png` });
        await app(() => [...document.querySelectorAll('.tt-overlay')].pop().querySelector('.is-close').click()); await wait(400);
    }
    await app(() => document.querySelector('.un-rigrow .tt-ra-edit').click()); await wait(500);
    await headSave(); await wait(300);
    check('C2 Save without a new colour: the server is not asked for a colour', calls.filter((c) => c[0] === 'color').length === plain, calls.slice(-2));
    await app(() => document.querySelector('.un-rigrow .tt-ra-edit').click()); await wait(500);
    await app(() => document.querySelector('.er-color input[value="violet"]').click()); await wait(200);
    await headSave(); await wait(400);
    const last = calls.filter((c) => c[0] === 'color').pop();
    const after = await tiles();
    check('C3 Violet + Save: sent once, the list shows it', last?.[1].p_color === 'violet' && after[0] === 'violet' && after.slice(1).join() === before.slice(1).join(), { last, before, after });
    await p.screenshot({ path: `${OUT}/c_after.png` });
});
await finish();
