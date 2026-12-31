// "+1 rod" beside Depth and the rod row of the number box (owner, 31 Dec 2026).
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, clickId, step, freshCompany, finish } = await startHarness('rodstep');
const ft = (id = 'totalDepth') => app((i) => document.getElementById(i).value, id);
const chip = (id = 'totalDepth') => app((i) => document.querySelector(`.rod-chip[data-target="${i}"]`).click(), id);
const pad = () => app(() => { const s = document.querySelector('.dp-sheet'); if (!s) return null; const w = document.documentElement.clientWidth; const h = innerHeight;
    return { n: s.querySelector('.dp-num').textContent, t: s.querySelector('.dp-rodlen span')?.textContent, rods: !!s.querySelector('.dp-rods'), on: s.querySelector('.dp-rodsizes .is-on')?.textContent, open: s.querySelector('.dp-rodsizes') ? !s.querySelector('.dp-rodsizes').hidden : null,
        fits: [...s.querySelectorAll('button')].filter((b) => b.offsetParent).every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= w + 0.5 && b.scrollWidth <= b.clientWidth + 1; }), done: s.querySelector('.dp-done').getBoundingClientRect().bottom <= h + 0.5 }; });
const tapPad = (sel, t) => app((q, x) => [...document.querySelectorAll(`.dp-sheet ${q}`)].find((b) => b.textContent.includes(x)).click(), sel, t);
const head = (id) => app((i) => { const c = document.getElementById(i).closest('.nb-stepper-card'); const l = c.querySelector('label').getBoundingClientRect(); const r = c.querySelector('.rod-chip').getBoundingClientRect(); const k = c.getBoundingClientRect(); return { apart: r.left - l.right, inside: r.right <= k.right, oneLine: l.height < 26, w: r.width }; }, id);
const shot = (n) => (OUT ? p.screenshot({ path: `${OUT}/rod-${n}.png` }) : null);

await freshCompany();
await app(() => window.boreBillApp.switchTab('tab-bill')); await clickId('freshBillQuickBtn'); await wait(500); await typeInto('custName', 'Ravi'); await wait(300);

await step('R1 the card', async () => {
    await typeInto('totalDepth', 480); await wait(200);
    await chip(); await wait(200);
    check('R1 480 ft + 1 rod = 500 ft, and the bill counts it', await ft() === '500' && await app(() => window.boreBillApp.lastResult.totalDepth) === 500, await ft());
    await app(() => document.querySelector('.step-btn.plus[data-target="totalDepth"]:not(.rod-chip)').click()); await wait(150);
    check('R1a the big + is still 50 ft', await ft() === '550', await ft());
    const h = await head('totalDepth'); await app(() => document.getElementById('totalDepth').scrollIntoView({ block: 'center' })); await shot('card');
    check('R1b "+1 rod" stands beside Depth inside the card', h.apart > 0 && h.inside && h.oneLine, h);
});

await step('R2 the number box', async () => {
    await app(() => window.boreBillApp.openDrillPad('totalDepth')); await wait(400);
    let s = await pad(); await shot('pad');
    check('R2 the box says 550 ft = 27 rods + 10 ft', s.n === '550' && s.t === '550 ft = 27 rods + 10 ft', s);
    check('R2a everything fits, Done is on the screen', s.fits && s.done, s);
    await tapPad('.dp-rod', '− 1 rod'); await wait(200); await tapPad('.dp-rod', '− 1 rod'); await wait(200); s = await pad();
    check('R2b − 1 rod twice = 510', s.n === '510', s);
    await tapPad('.dp-rodlen', 'Rod length'); await wait(200); s = await pad(); await shot('sizes');
    check('R2c Rod length opens the sizes, 20 ft is on', s.open && s.on === '20 ft' && s.fits && s.done, s);
    await tapPad('.dp-rodsizes button', '15 ft'); await wait(200); s = await pad();
    check('R2d 15 ft: counted again, the sizes close, the depth stays', !s.open && s.t === '510 ft = 34 rods' && s.n === '510', s);
    await tapPad('.dp-rod', '+ 1 rod'); await wait(250); await tapPad('.dp-done', 'Done'); await wait(400);
    check('R2e + 1 rod = 525 ft on the bill', await ft() === '525' && await app(() => window.boreBillApp.lastResult.totalDepth) === 525, await ft());
    await chip(); await wait(150);
    check('R2f the card adds 15 ft now', await ft() === '540', await ft());
});

await step('R3 kept, and other boxes have no rods', async () => {
    check('R3 the rod length is kept with the company', await app(() => JSON.parse(localStorage.getItem('borebill_brand')).rodLengthFt) === 15);
    await app(() => window.boreBillApp.openDrillPad('pvc7Length')); await wait(300); const s = await pad();
    check('R3a the casing box has no rod row', s && !s.rods, s);
    await tapPad('.dp-done', 'Done'); await wait(300);
});

await step('R4 Re-Bore and a saved bill', async () => {
    await app(() => [...document.querySelectorAll('[data-type="repair"], [data-drilling-type="repair"]')].find((b) => b.offsetParent)?.click()); await wait(400);
    const type = await app(() => window.boreBillApp.state.drillingType);
    check('R4 Re-Bore is chosen', type === 'repair', type);
    await typeInto('oldBoreDepth', 200); await chip('oldBoreDepth'); await wait(200);
    check('R4a the old bore has it too: 215', await ft('oldBoreDepth') === '215', await ft('oldBoreDepth'));
    const a = await head('oldBoreDepth'); const b = await head('totalDepth'); await app(() => document.getElementById('oldBoreDepth').scrollIntoView({ block: 'center' })); await shot('rebore');
    check('R4b both names stay on one line beside "+1 rod"', a.apart > 0 && a.inside && a.oneLine && b.apart > 0 && b.inside && b.oneLine, { a, b });
});
await step('R5 a small phone', async () => {
    await p.setViewport({ width: 375, height: 553, isMobile: true, hasTouch: true }); await wait(400);
    await app(() => window.boreBillApp.openDrillPad('totalDepth')); await wait(4200); // the short messages are gone by now
    const s = await pad(); const keys = await app(() => { const d = document.querySelector('.dp-foot').getBoundingClientRect(); return [...document.querySelectorAll('.dp-keys button')].every((b) => b.getBoundingClientRect().bottom <= d.top + 1); }); await shot('small');
    check('R5 every key and Done are on the screen of a small phone', s.done && keys, { s, keys });
});
await finish();
