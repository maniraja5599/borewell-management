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
const rig = (id, name, prefix, isDefault) => ({ id, name, bill_prefix: prefix, is_default: isDefault, active: true, archived: false, trial_ends_at: future, paid_until: null });
const RIGS = [rig(R1, 'Rig 1', 'AB', true), rig(R2, 'TN 33 K 4410', 'R2', false)];
const calls = [];
const bare = ({ is_default: _d, ...r }) => r; // rig_json has no is_default
rpcStub('drillrig_save_rig', (b) => {
    calls.push(['save', b]);
    if (!b.p_rig) { const r = rig(R3, b.p_name, b.p_prefix, false); RIGS.push(r); return bare(r); }
    const r = RIGS.find((x) => x.id === b.p_rig); r.name = b.p_name; return bare(r);
});
rpcStub('drillrig_archive_rig', (b) => { calls.push(['hide', b]); const r = RIGS.find((x) => x.id === b.p_rig); r.archived = b.p_archived; r.active = !b.p_archived; return bare(r); });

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
    check('A1 Menu: "Rigs & vehicles · 2 rigs · 3 vehicles", UPI QR, no "Team & rigs"', tiles.some((x) => /^Rigs & vehicles\s*2 rigs · 3 vehicles/.test(x)) && tiles.some((x) => /^UPI QR/.test(x)) && !tiles.some((x) => /Team & rigs/i.test(x)), tiles);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /Rigs & vehicles/.test(b.textContent)).click()); await wait(400);
    const t = await sheetText();
    check('A2 plan line: 2 rigs = 2 plans, both free, vehicles need no plan', /2 rigs = 2 plans · Both free till 31 Mar 2027\. Vehicles need no plan\./.test(t), t.slice(0, 300));
    const c = await cards();
    check('A3 cards: name, number, bills; a pencil on each', c.length === 2 && /^Rig 1TN45AB1234 · Bills AB-1/.test(c[0]) && /^TN 33 K 4410/.test(c[1]) && await app(() => document.querySelectorAll('.un-rigrow .tt-ra-edit').length === 2), c);
    check('A4 one Add button; no Hidden rigs yet', await app(() => document.querySelectorAll('.un-addrig').length === 1) && !/Hidden rigs/.test(t));
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(150); check(`A5 nothing sticks out at ${w}`, (await wide()) === 0); }
    await p.screenshot({ path: `${OUT}/A-list.png` });
    await clickBtn(/^Add$/);
    const q = await sheetText();
    check('A6 two choices: vehicle = no extra plan; new rig = extra charge later, free now', /A vehicle for a rig I have.*No extra plan/.test(q) && /A new rig.*own bill numbers.*Extra charge later\. Free now, till 31 March 2027/.test(q), q);
    await p.screenshot({ path: `${OUT}/A-add.png` });
    await app(() => document.querySelector('.tr-tile[data-go="rig"]').click()); await wait(400);
    const r = await sheetText();
    check('A7 Add rig says the charge in words', /This is a new rig/.test(r) && /extra charge later\. Now it is free, till 31 March 2027/.test(r), r);
    await p.screenshot({ path: `${OUT}/A-newrig.png` });
    await setVal('arName', 'Rig 3'); await headSave();
    check('A8 Rig 3 is in the list at once', (await cards()).length === 3 && calls.some((x) => x[0] === 'save' && x[1].p_rig === null) && (await n()) === 1, await cards());
});

await step('B rename, hide, show again', async () => {
    await app(() => document.querySelectorAll('.un-rigrow .tt-ra-edit')[0].click()); await wait(400);
    const t = await sheetText();
    check('B1 Edit rig: name, prefix (first rig: from Company profile), plan, Hide', /Edit rig/.test(t) && /Company profile/.test(t) && /Free till 31 Mar 2027/.test(t) && /Hide this rig/.test(t) && await app(() => document.getElementById('erPrefix').disabled), t);
    await p.screenshot({ path: `${OUT}/B-edit.png` });
    await setVal('erName', 'TN 45 AB 1234'); await headSave();
    check('B2 new name on the card; number not said twice', /^TN 45 AB 1234Bills AB-1/.test((await cards())[0]), await cards());
    await app(() => document.querySelectorAll('.un-rigcard')[0].click()); await wait(400);
    const pg = await sheetText();
    check('B3 rig page: who works, Edit rig, Hide this rig', /Who works on this rig/.test(pg) && /Edit rig/.test(pg) && /Hide this rig/.test(pg), pg.slice(-400));
    await p.screenshot({ path: `${OUT}/B-rig.png`, fullPage: false });
    await app(() => document.querySelector('.un-hiderig').click()); await wait(400);
    await p.screenshot({ path: `${OUT}/B-hide.png` });
    const c = await confirm();
    check('B4 asks first: bills stay, not counted in the plan', /Hide this rig\?/.test(c) && /bills stay/.test(c) && /not counted in your plan/.test(c), c.slice(0, 300));
    const l = await sheetText();
    check('B5 back on the list: 2 rigs = 2 plans, Hidden rigs (1)', /2 rigs = 2 plans/.test(l) && /Hidden rigs \(1\)/.test(l) && (await cards()).length === 2, l.slice(0, 400));
    check('B6 new bills go on the next rig', await app(() => JSON.parse(localStorage.getItem('drillrig_access_v1')).currentRigId) === R2);
    await clickBtn(/^Hidden rigs/);
    check('B7 Hidden rigs list', /TN 45 AB 1234/.test(await sheetText()) && /Show again/.test(await sheetText()));
    await p.screenshot({ path: `${OUT}/B-hidden.png` });
    await clickBtn(/^Show again$/);
    check('B8 shown again, the empty page closes', (await n()) === 1 && (await cards()).length === 3, await cards());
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
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /UPI QR/.test(b.textContent)).click()); await wait(400);
    await setVal('upiqId', '9876543210'); await wait(150);
    check('U1 a mobile number: no QR, says why', await app(() => document.querySelector('.uq-canvas').hidden) && /mobile number, not a UPI ID/.test(await sheetText()));
    await headSave();
    check('U2 and it is not saved', (await n()) === 1 && (await app(() => window.boreBillApp.brand.upiId)) !== '9876543210', await app(() => window.boreBillApp.brand.upiId));
    await setVal('upiqId', '9876543210@ybl'); await setVal('upiqName', 'S Kumar'); await wait(200);
    check('U3 full ID: the QR is there at once', await app(() => !document.querySelector('.uq-canvas').hidden && document.querySelector('.uq-canvas').width > 180));
    await p.screenshot({ path: `${OUT}/U-popup.png` });
    await headSave(); await wait(300);
    const b = await app(() => ({ id: window.boreBillApp.brand.upiId, shown: document.getElementById('rcptUpiBox').style.display, qr: document.querySelector('#rcptUpiBox .rcpt-qr-card').style.display, png: document.getElementById('rcptUpiQrCanvas').toDataURL('image/png'), w: document.getElementById('rcptUpiQrCanvas').width, tile: [...document.querySelectorAll('#menuTiles .menu-tile')].find((x) => /UPI QR/.test(x.textContent)).textContent }));
    check('U4 saved: on the bill, sharp canvas, Menu tile says so', (await n()) === 0 && b.id === '9876543210@ybl' && b.shown === 'flex' && b.qr === '' && b.w > 180 && /On your bill/.test(b.tile), { ...b, png: '' });
    (await import('node:fs')).writeFileSync(`${OUT}/U-bill-qr.png`, Buffer.from(b.png.split(',')[1], 'base64'));
    await app(() => { const x = window.boreBillApp; x.switchSettingsView('set-view-company'); }); await wait(300);
    await app(() => { const e = document.getElementById('brandCompanyTagline'); e.value = 'Deep bores'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(700);
    check('U5 typing in Company profile keeps the UPI ID; its row shows it', await app(() => window.boreBillApp.brand.upiId === '9876543210@ybl' && /9876543210@ybl/.test(document.getElementById('brandUpiOpenBtn').textContent)));
    await app(() => { const x = window.boreBillApp; x.brand.upiId = '9876543210'; x.applyBrandToUI(); });
    check('U6 an old record with only a number: text stays, the QR that never worked is not drawn', await app(() => document.querySelector('#rcptUpiBox .rcpt-qr-card').style.display === 'none' && /9876543210/.test(document.getElementById('rcptUpiId').textContent)));
});

await finish();
