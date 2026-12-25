// Rig set-up from the Notifications page (owner, 25 Dec 2026): the row and its popup, one vehicle only, the same popup
// height on every question, no keyboard by itself, "What happens now" at the end, "Other paper" in one tap, Back.
//   VW=360 VH=740 node e2e/setupnext.e2e.mjs <folder>      another phone size
import { startHarness, wait } from './harness.mjs';
const { p, OUT, app, freshCompany, finish, check, popupProblems, keyboardProblems } = await startHarness('setupnext');
const W = Number(process.env.VW || 411), H = Number(process.env.VH || 891);
await p.setViewport({ width: W, height: H, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
await freshCompany();
await app(() => {
    const d = (n) => { const x = new Date(Date.now() + n * 864e5); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
    const R = 'local', at = new Date().toISOString();
    const v = (id, type, more) => ({ id, rigId: R, type, createdAt: at, updatedAt: at, ...more });
    localStorage.setItem('borebill_vehicles', JSON.stringify([
        { id: `unit_${R}`, unit: true, rigId: R, answers: { support: 'yes', extras: 'done', readings: 'month' }, startedAt: at },
        v('v1', 'rig', { number: 'TN45AB1234', km: { now: 62300, on: d(0) }, papers: [{ key: 'insurance', till: d(9) }, { key: 'fc', till: d(80) }, { key: 'road_tax', till: d(-2) }, { key: 'permit', till: d(200) }, { key: 'puc', till: d(150) }], papersAsked: true, serviceAsked: true, service: { on: true, items: [{ key: 'lorry', label: 'Lorry service', meter: 'km', every: 10000, last: { at: 60000, on: d(-20) } }, { key: 'deck', label: 'Deck engine service', meter: 'hrs', every: 250 }] } }),
        v('v2', 'support', { number: 'TN45CD5678', km: { now: 114800, on: d(0) } }), v('v3', 'bike', {}), v('v4', 'compressor', { color: 'red', hrs: { now: 480, on: d(0) }, serviceAsked: true, service: { on: true, items: [{ key: 'air', label: 'Air filter', meter: 'hrs', every: 250, last: { at: 250, on: d(-9) } }] } })]));
    localStorage.setItem('borebill_assets', JSON.stringify([{ id: `asset_${R}`, rigId: R, answers: { value: 'done', loan: 'yes' }, loan: { on: true, amount: 85000, day: 5, before: 3, bank: 'SBI', startMonth: d(0).slice(0, 7), paid: [{ month: d(0).slice(0, 7) }] } }]));
    localStorage.setItem('borebill_history', JSON.stringify([{ id: 'b1', billNo: 'SM-1', billDate: d(0), createdAt: at, custName: 'Raja', snapshot: { docType: 'INVOICE', totalDepth: 400, grandTotal: 60000 }, payments: [] }]));
});
await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
const shot = async (n) => { await wait(300); await p.screenshot({ path: `${OUT}/${W}-${n}.png` }); };
const tap = (sel, re) => app((sel, src) => { const top = [...document.querySelectorAll('.tt-sheet')].pop() || document; const b = [...top.querySelectorAll(sel)].find((x) => new RegExp(src).test(x.textContent.replace(/\s+/g, ' ').trim())); b?.click(); return !!b; }, sel, re);
await app(() => window.boreBillApp.openNotifications()); await wait(600); await shot('1notif');
check('row', await tap('.nr-row', 'Rig details to add')); await wait(500); await shot('2list');
const box = () => app(() => { const s = [...document.querySelectorAll('.is-setup')].pop(); const a = document.activeElement; return { h: Math.round(s?.getBoundingClientRect().height || 0), typing: !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'radio' }; });
const below = () => app(() => { const f = [...document.querySelectorAll('.is-setup .un-foot')].pop().getBoundingClientRect(); const hit = document.elementFromPoint(f.left + 40, Math.min(innerHeight - 2, f.bottom + 3)); return getComputedStyle([...document.querySelectorAll('.un-foot')].pop()).boxShadow !== 'none' && !!hit; });
const heights = []; let typing = false;
const look = async () => { const b = await box(); heights.push(b.h); typing = typing || b.typing; };
check('every row of the popup has a picture', await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.nr-pic')].length === 3 && [...document.querySelectorAll('.nr-pic')].every((x) => x.querySelector('svg, img'))));
let pr = await popupProblems('list'); check('list popup', !pr.length, pr);
check('one', await tap('.nr-row', '^Bike')); await wait(500); await shot('3bike');
for (let i = 0; i < 4; i++) { await look(); await tap('.un-foot .is-pri', 'Next'); await wait(250); }
await look(); check('nothing shows below the buttons', await below()); await shot('4end');
pr = await popupProblems('end'); check('end popup', !pr.length, pr);
await app(() => { const s = [...document.querySelectorAll('.tt-body')].pop(); s.scrollTop = 1e5; }); await shot('5end2');
check('add', await tap('.nr-row', '^Support vehicle')); await wait(400); await shot('6papers'); await look();
await tap('button', '^Other paper$'); await wait(300); await shot('7other'); await look();
pr = await keyboardProblems('other paper'); check('phone keyboard: the popup stays at the bottom', !pr.length, pr);
pr = await popupProblems('other'); check('other popup', !pr.length, pr);
await tap('.tt-chip', '^Green tax$'); await wait(300); await shot('8green');
check('one tap on Green tax adds its date box', await app(() => /Green tax · valid till/.test([...document.querySelectorAll('.tt-sheet')].pop().textContent)));
await tap('.un-foot button', '^Back$'); await wait(300);
check('Back from one question = the last page', await app(() => /What happens now/i.test([...document.querySelectorAll('.tt-sheet')].pop().textContent)));
check('the popup has one height on every page', heights.length > 5 && new Set(heights).size === 1, heights);
check('the keyboard never opens by itself', !typing);
await app(() => history.back()); await wait(400);
check('phone back on the last page closes it', await app(() => !document.querySelector('.is-setup')));
await finish();
