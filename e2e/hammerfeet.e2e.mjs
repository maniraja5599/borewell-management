// "Add hammer feet to every bill" (owner, 31 Dec 2026): the switch of the rate card, the line under Depth,
// the customer's paper, the saved bill, and old bills that must not change.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, clickId, step, freshCompany, finish } = await startHarness('hammerfeet');
const res = () => app(() => { const r = window.boreBillApp.lastResult; return { ft: r.totalDepth, h: r.hammerFt || 0, off: Boolean(r.hammerOff), drill: r.drillingCost, total: r.grandTotal, last: r.slabDetails.at(-1) }; });
const line = () => app(() => { const e = document.getElementById('hammerLine'); return e && !e.hidden ? { t: e.querySelector('.hf-txt').textContent, b: e.querySelector('.hf-btn').textContent } : null; });
const shot = (name) => (OUT ? p.screenshot({ path: `${OUT}/hammer-${name}.png` }) : null);
const newBill = async (name, ft) => { await app(() => window.boreBillApp.switchTab('tab-bill')); await clickId('freshBillQuickBtn'); await wait(500); await typeInto('custName', name); await typeInto('totalDepth', ft); await wait(300); };
const save = async () => { await clickId('openBillPreviewBtn'); await wait(500); await clickId('saveBillHistoryBtn'); await wait(900); return app(() => { const b = window.boreBillApp.history[0]; return { id: b.id, s: b.snapshot }; }); };
const fits = () => app(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('#hammerLine, .hf-sw, .hf-line')].filter((e) => e.offsetParent).every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= w + 0.5 && e.scrollWidth <= e.clientWidth + 1; }); });

await freshCompany();
let old = null; let withH = null;

await step('H1 off until switched on', async () => {
    await newBill('Ravi', 500);
    const r = await res();
    check('H1 500 ft as always: no hammer line, ₹49,000 drilling', (await line()) === null && r.h === 0 && r.drill === 49000, { r, line: await line() });
    old = await save();
    check('H1a the saved bill has no hammer field at all', !('hammerFt' in old.s) && !('hammerOff' in old.s) && !('hammerOnBill' in old.s.rates), Object.keys(old.s).filter((k) => /hammer/.test(k)));
});

await step('H2 switch it on from New Bill, the icon beside Rate', async () => {
    await newBill('Kumar', 500);
    await clickId('rateCardBtn'); await wait(400);
    const sw = await app(() => { const s = document.getElementById('rsHammer'); s.scrollIntoView({ block: 'center' }); return { on: s.getAttribute('aria-checked'), t: s.innerText.replace(/\s+/g, ' ') }; });
    check('H2 the sheet has "Add hammer feet to every bill", off, and says 500 → 505', sw.on === 'false' && /Add hammer feet to every bill/.test(sw.t) && /500 ft, the bill counts 505 ft/.test(sw.t), sw);
    await clickId('rsHammer'); await wait(300); await shot('sheet');
    const ex = await app(() => ({ on: document.getElementById('rsHammer').getAttribute('aria-checked'), t: document.querySelector('.rs-ex').innerText.replace(/\s+/g, ' ') }));
    check('H2e on at one tap, and the example has it: Hammer 5 ft × ₹120 = ₹600, Drilling = ₹49,600', ex.on === 'true' && /Hammer 5 ft × ₹120 = ₹600/.test(ex.t) && /Drilling = ₹49,600/.test(ex.t), ex);
    check('H2a nothing runs off the screen in the sheet', await fits());
    await app(() => [...document.querySelectorAll('.rs-sheet button')].find((b) => /Change these rates/.test(b.textContent)).click()); await wait(400);
    await app(() => { const i = document.getElementById('rsGrace'); i.value = '5'; i.dispatchEvent(new Event('input', { bubbles: true })); [...document.querySelectorAll('.rs-sheet button')].find((b) => /Save rates/.test(b.textContent)).click(); }); await wait(600);
    const r = await res(); const l = await line();
    check('H2b the open bill counts it: 505 ft, + 5 × ₹120, still 500 ft drilled', r.ft === 500 && r.h === 5 && r.drill === 49600 && r.last.depth === 105 && /401–505/.test(r.last.range), r);
    check('H2c the line under Depth: "500 + hammer 5 = 505 ft" and "Not this bill"', l?.t === '500 + hammer 5 = 505 ft' && l.b === 'Not this bill', l);
    await app(() => document.getElementById('hammerLine').scrollIntoView({ block: 'center' })); await wait(200); await shot('line');
    check('H2d the line fits', await fits());
});

await step('H3 not this bill, and back', async () => {
    await clickId('hammerLineBtn'); await wait(300);
    const off = await res(); const l = await line();
    check('H3 "Not this bill": 500 ft, ₹49,000, the line offers "Add it"', off.h === 0 && off.drill === 49000 && l?.b === 'Add it' && /not on this bill/.test(l.t), { off, l });
    await p.reload({ waitUntil: 'domcontentloaded' }); await wait(2500);
    check('H3a still off after the app is opened again', (await res()).off === true, await res());
    await app(() => window.boreBillApp.switchTab('tab-bill')); await clickId('hammerLineBtn'); await wait(300);
    check('H3b "Add it" puts it back', (await res()).h === 5);
});

await step('H3p the small pencil: other hammer feet', async () => {
    const pad = () => app(() => ({ num: document.querySelector('.dp-num')?.textContent, all: document.querySelector('.dp-all')?.textContent, dis: document.querySelector('.dp-all')?.disabled, total: document.querySelector('.dp-total')?.textContent }));
    const key = (k) => app((t) => { const b = [...document.querySelectorAll('.dp-keys button')].find((x) => x.textContent === t); b.click(); }, k);
    const done = async () => { await app(() => document.querySelector('.dp-done').click()); await wait(500); };
    const card = () => app(() => window.boreBillApp.getActiveRateProfile().rates.slabBufferFt);
    await clickId('hammerLinePen'); await wait(500);
    const a = await pad();
    check('H3p the pencil opens the number box with 5', a.num === '5' && a.dis === true && /Every new bill gets 5 ft/.test(a.all), a);
    await key('8'); await wait(400); const b = await pad(); await shot('pad');
    check('H3q 8 typed: the total moves at once, "Use 8 ft for every new bill" is offered', b.num === '8' && b.total !== a.total && b.dis === false && /Use 8 ft for every new bill/.test(b.all), b);
    await done();
    const r = await res(); const l = await line();
    check('H3r this bill 508 ft, the card stays 5', r.h === 8 && l?.t === '500 + hammer 8 = 508 ft' && (await card()) === 5 && await fits(), { r, l });
    await p.reload({ waitUntil: 'domcontentloaded' }); await wait(2500); await app(() => window.boreBillApp.switchTab('tab-bill'));
    check('H3s still 8 after the app is opened again', (await res()).h === 8, await res());
    const s8 = await save(); await app((id) => window.boreBillApp.loadBillFromHistory(id, false), s8.id); await wait(600);
    const again = await res();
    check('H3t saved with 8 and opened to edit: the same total', s8.s.hammerFt === 8 && again.h === 8 && again.total === s8.s.grandTotal, { again, want: s8.s.grandTotal });
    await clickId('hammerLinePen'); await wait(500);
    check('H3u a saved bill has no "for every new bill" button', (await pad()).all === undefined); await done();
    await newBill('Kumar', 500);
    check('H3v the next new bill has the 5 ft of the card', (await res()).h === 5, await res());
    await clickId('hammerLinePen'); await wait(500); await key('⌫'); await wait(300); await done();
    check('H3w 0 ft = not this bill', (await res()).off === true && (await line())?.b === 'Add it', await line());
    await clickId('hammerLineBtn'); await wait(300); await clickId('hammerLinePen'); await wait(500); await key('6'); await wait(300);
    await app(() => document.querySelector('.dp-all').click()); await wait(400); const c = await pad();
    check('H3x one tap: every new bill gets 6 ft', (await card()) === 6 && c.dis === true && /gets 6 ft/.test(c.all), c); await done();
    await newBill('Mani', 500);
    check('H3y and the next bill has 6', (await res()).h === 6);
    await clickId('hammerLinePen'); await wait(500); await key('5'); await wait(300); await app(() => document.querySelector('.dp-all').click()); await wait(300); await done();
    check('H3z back to 5', (await card()) === 5 && (await res()).h === 5);
});

await step('H4 the bill of the customer and the saved bill', async () => {
    withH = await save();
    const s = withH.s;
    check('H4 saved: 500 ft drilled + 5 ft hammer, the total has it', s.totalDepth === 500 && s.hammerFt === 5 && s.drillingCost === 49600 && s.grandTotal === old.s.grandTotal + 600, { d: s.totalDepth, h: s.hammerFt, t: s.grandTotal });
    await app((id) => window.boreBillApp.openBillDetailModal(id), withH.id); await wait(600);
    const v = await app(() => ({ paper: document.querySelector('#bdmBodyContent .sbv-paper').innerText.replace(/\s+/g, ' '), mine: document.querySelector('#bdmBodyContent .hf-line')?.innerText.replace(/\s+/g, ' ') }));
    check('H4a the paper says 505 ft and never "hammer" or 500 ft', /505 ft/.test(v.paper) && !/hammer/i.test(v.paper) && !/\b500 ft/.test(v.paper), v.paper.slice(0, 300));
    check('H4b above the paper, for you: drilled 500 ft, hammer 5 ft', /Drilled 500 ft, hammer 5 ft/.test(v.mine || ''), v.mine);
    await shot('saved');
    await app(() => window.boreBillApp.closeBillDetailModal?.()); await wait(300);
});

await step('H5 saved bills open with their own amount', async () => {
    for (const [name, b, h] of [['the bill saved before', old, 0], ['the bill with hammer feet', withH, 5]]) {
        await app((id) => window.boreBillApp.loadBillFromHistory(id, false), b.id); await wait(600);
        const r = await res();
        check(`H5 ${name}: the same total when opened to edit`, r.total === b.s.grandTotal && r.h === h, { r, want: b.s.grandTotal });
        if (h) { const msg = await app(() => window.boreBillApp.generateWhatsAppMessage()); check('H5a the WhatsApp text says 505 ft', /505 ft/.test(msg) && !/hammer/i.test(msg) && !/\b500 ft/.test(msg), msg.slice(0, 500)); }
    }
});

await step('H6 new bill and several bores', async () => {
    await newBill('Selvam', 300);
    check('H6 a fresh bill has it again: 305 ft in the first slab', (await res()).h === 5 && (await res()).last.depth === 305, await res());
    const many = await app(() => { const a = window.boreBillApp; a.state.bores = [200, 300, 500].map((d) => ({ totalDepth: d, oldBoreDepth: 0, baseDrillingRate: 90, pvc5Length: 0, pvc7Length: 0, pvc10Length: 0, bata: 1000 })); a.state.openBore = 0; a.fillBoreBoxes(a.state.bores[0]); a.calculateAndRender(); const r = a.lastResult; return { h: r.hammerFt, ft: r.totalDepth }; });
    check('H6a three bores: 5 ft on each, 1,015 ft on the bill', many.h === 15 && many.ft === 1000 && /each bore = 1,015 ft/.test((await line())?.t || ''), { many, l: await line() });
});

await step('H6b the hammer length counts once', async () => {
    const at = async (ft) => { await newBill('Kumar', ft); return app(() => { const r = window.boreBillApp.lastResult; return { h: r.hammerFt, rows: r.slabDetails.map((s) => [s.depth, s.rate]) }; }); };
    const a = await at(303);
    check('H6b 303 ft: 300 ft at 90, then 3 + 5 ft at 100', JSON.stringify(a.rows) === '[[300,90],[8,100]]' && a.h === 5, a);
    await clickId('hammerLineBtn'); await wait(300);
    const b = await app(() => window.boreBillApp.lastResult.slabDetails.map((s) => [s.depth, s.rate]));
    check('H6c "Not this bill": grace feet work as before, 303 ft at 90', JSON.stringify(b) === '[[303,90]]', b);
});

await step('H7 the Rates page: the editor and a new rate', async () => {
    await clickId('freshBillQuickBtn'); await wait(300);
    const s = await app(() => { const a = window.boreBillApp; a.switchTab('tab-rates'); a.toggleRateStudio(true); a.loadRateProfileIntoEditor(a.getActiveRateProfile()); const x = document.getElementById('masterHammer'); return { on: x?.getAttribute('aria-checked'), t: x?.innerText.replace(/\s+/g, ' ') }; });
    check('H7 the card editor shows the switch on', s.on === 'true' && /505 ft/.test(s.t), s);
    await app(() => { document.getElementById('masterHammer').click(); window.boreBillApp.saveOrUpdateRateProfile(false); }); await wait(500);
    const off = await app(() => ({ p: 'hammerOnBill' in window.boreBillApp.getActiveRateProfile().rates, r: 'hammerOnBill' in window.boreBillApp.rates }));
    check('H7a switched off and saved there: gone from the card', !off.p && !off.r, off);
    const z = await app(() => {
        const g = document.getElementById('masterSlabBuffer'); const sw = document.getElementById('masterHammer'); const was = g.value;
        g.value = '0'; g.dispatchEvent(new Event('input')); sw.click();
        const on = [sw.getAttribute('aria-checked'), g.value]; g.value = '0'; g.dispatchEvent(new Event('input'));
        const off = sw.getAttribute('aria-checked'); g.value = was; g.dispatchEvent(new Event('input')); return { on, off };
    });
    check('H7e no grace feet on the card: the switch starts with 5 ft, and 0 ft switches it off', z.on.join() === 'true,5' && z.off === 'false', z);
    const w0 = await app(async () => { const a = window.boreBillApp; a.openRateWizard(); a.rw.grace = 0; a.rw.step = 6; a.renderRateWizard(); await new Promise((r) => setTimeout(r, 200)); document.getElementById('rwHammer').click(); await new Promise((r) => setTimeout(r, 200)); return { g: a.rw.grace, t: document.getElementById('rwBody').innerText }; });
    check('H7f the same in the new rate steps', w0.g === 5 && /505 ft/.test(w0.t), w0);
    const w = await app(async () => { const a = window.boreBillApp; a.openRateWizard(); a.rw.name = 'With hammer'; a.rw.step = 6; a.renderRateWizard(); await new Promise((r) => setTimeout(r, 300)); document.getElementById('rwHammer').click(); await new Promise((r) => setTimeout(r, 200)); return document.getElementById('rwBody').innerText.replace(/\s+/g, ' '); });
    check('H7b new rate, step "Grace feet": the example 500 ft → 505 ft, ₹49,600', /Without hammer, 500 ft ₹49,000/.test(w) && /Hammer 5 ft at the last slab, ₹120 \+ ₹600/.test(w) && /505 ft ₹49,600/.test(w), w.slice(0, 400));
    await shot('wizard'); check('H7c it fits', await fits());
    const saved = await app(async () => { const a = window.boreBillApp; a.saveRateWizard(); return a.rateProfiles.at(-1); });
    check('H7d the new card is saved with it', saved?.name === 'With hammer' && saved.rates.hammerOnBill === true && saved.rates.slabBufferFt === 5, saved?.rates && { h: saved.rates.hammerOnBill, g: saved.rates.slabBufferFt });
});

await finish();
