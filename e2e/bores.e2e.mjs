// 4.75" rate card, 5" casing, several bores on one bill, rate sheet (owner, 23 Dec 2026).
//   npx vite preview --port 4173   ·   node e2e/bores.e2e.mjs
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, step, freshCompany, finish } = await startHarness('bores');
const shot = (n) => p.screenshot({ path: `${OUT}/bores-${n}.png` });
const dia = (d) => app((d) => [...document.querySelectorAll('.dia-pill')].find((x) => x.dataset.dia === d).click(), d);
const see = (id) => app((id) => { const i = document.getElementById(id); return Boolean(i?.closest('.nb-stepper-card')?.offsetParent); }, id);
const val = (id) => app((id) => document.getElementById(id).value, id);
const res = () => app(() => { const r = window.boreBillApp.lastResult; return { total: r.grandTotal, drill: r.drillingCost, bata: r.boreBataCost, bores: r.bores?.length || 0, ft: r.totalDepth, dia: r.boreDia }; });
const closePad = async () => { await app(() => document.querySelector('.dp-sheet .dp-done')?.click()); await wait(250); };
const liveRates = () => app(() => { const r = JSON.parse(localStorage.getItem('borebill_rates') || '{}'); return { base: r.baseDrillingRate, bata: r.boreBataRate, id: r.profileId, five: r.pvc5Rate }; });

await freshCompany();
await app(() => localStorage.setItem('drillrig_first_bill_guide_hidden', '1'));
await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
const start = async () => {
    await app(() => {
        const a = window.boreBillApp;
        a.customers = [{ id: 'c1', name: 'Lakshmi Farm', phone: '+919842123456', village: 'Rasipuram', createdAt: 'x' }];
        a.saveToStorage('borebill_customers', a.customers);
        a.switchTab('tab-bill');
        a.selectCustomerIntoBill(a.customers[0], 'Rasipuram');
    });
    await wait(500);
};
await start();
const before = await liveRates();

await step('4.75" size', async () => {
    check('S0 6.5": no 5" box, 10" box shown', !(await see('pvc5Length')) && await see('pvc10Length'));
    await dia('4.75"'); await wait(300);
    check('S1 base ₹130, bata ₹1,000', (await val('baseDrillingRate')) === '130' && (await val('billBoreBataInput')) === '1000');
    check('S2 5" and 7" casing, no 10"', await see('pvc5Length') && await see('pvc7Length') && !(await see('pvc10Length')));
    check('S3 5" ₹300, 7" ₹400', (await val('pvc5RateInput')) === '300' && (await val('pvc7RateInput')) === '400');
    check('S4 note', (await app(() => document.getElementById('diaRateNote').innerText)) === 'Your 4.75" rates are filled in.');
    await app(() => document.querySelector('.step-btn.plus[data-target="baseDrillingRate"]').click());
    check('S5 + moves ₹5', (await val('baseDrillingRate')) === '135');
    await app(() => document.querySelector('.step-btn[data-target="baseDrillingRate"]').click());
    const now = await liveRates();
    check('S6 the company\'s live rates are not touched', JSON.stringify(now) === JSON.stringify(before), { before, now });
    await dia('6.5"'); await wait(200);
    check('S7 back to 6.5": own rate and bata', (await val('baseDrillingRate')) === '90' && (await val('billBoreBataInput')) === '2000');
    await app(() => document.querySelector('.step-btn.plus[data-target="baseDrillingRate"]').click());
    check('S8 6.5" + moves ₹1', (await val('baseDrillingRate')) === '91');
    await dia('4.75"'); await wait(200);
    const cards = await app(() => window.boreBillApp.rateProfiles.filter((x) => x.dia).length);
    check('S9 one 4.75" card only', cards === 1, cards);
});

await step('rate sheet', async () => {
    await typeInto('totalDepth', 300); await wait(200);
    await app(() => document.getElementById('rateCardBtn').click()); await wait(400);
    const t = await app(() => document.querySelector('.rs-sheet').innerText);
    check('R1 card name, table, example', /Rate card: 4\.75" well bore/.test(t) && /201 to 300 ft/.test(t) && /\+₹100/.test(t) && /Drilling = ₹40,000/.test(t), t);
    await shot('rates');
    await app(() => [...document.querySelectorAll('.rs-sheet .tt-btn')].find((b) => /Change these/.test(b.innerText)).click()); await wait(250);
    await shot('rates-change');
    await app(() => { const set = (id, v) => { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }; set('rsBase', '140'); [...document.querySelectorAll('.rs-sheet .tt-btn')].find((b) => /Add 601 to 700/.test(b.innerText)).click(); });
    await app(() => [...document.querySelectorAll('.rs-sheet .tt-btn')].find((b) => /Save rates/.test(b.innerText)).click()); await wait(300);
    const c = await app(() => { const x = window.boreBillApp.rateProfiles.find((y) => y.dia); return { rows: x.rates.slabRates.map((s) => s.rate), base: x.rates.baseDrillingRate, stored: JSON.parse(localStorage.getItem('borebill_rate_profiles')).find((y) => y.dia).rates.baseDrillingRate }; });
    check('R2 saved: 140, 150, 170, 220, 320, 420', c.rows.join() === '140,150,170,220,320,420' && c.base === 140 && c.stored === 140, c);
    check('R3 the bill uses it, depth stays', (await val('baseDrillingRate')) === '140' && (await val('totalDepth')) === '300');
    check('R4 live rates still not touched', JSON.stringify(await liveRates()) === JSON.stringify(before));
    await app(() => { const a = window.boreBillApp; const x = a.rateProfiles.find((y) => y.dia); x.rates.baseDrillingRate = 130; x.rates.slabRates = x.rates.slabRates.slice(0, 5).map((s) => ({ ...s, rate: s.rate - 10 })); a.saveToStorage('borebill_rate_profiles', a.rateProfiles); a.applyRateProfileToBill(x.id, false); });
});

await step('three bores', async () => {
    await typeInto('totalDepth', 200); await wait(200);
    await app(() => document.getElementById('addBoreBtn').click()); await wait(500);
    check('B1 the keypad opens for the depth', await app(() => Boolean(document.querySelector('.dp-sheet[data-pad="totalDepth"]'))));
    await closePad();
    await app(() => document.getElementById('addBoreBtn').click()); await wait(200);
    check('B2 an empty bore first', (await app(() => window.boreBillApp.state.bores.length)) === 2);
    await typeInto('totalDepth', 300); await app(() => document.getElementById('addBoreBtn').click()); await wait(500); await closePad();
    await typeInto('totalDepth', 500); await typeInto('pvc5Length', 20); await wait(300);
    const r = await res();
    check('B3 26,000 + 40,000 + 77,000 + bata 3,000 + 5" 6,000', r.total === 152000 && r.bores === 3 && r.ft === 1000 && r.bata === 3000, r);
    const ui = await app(() => ({ tag: document.querySelector('.nb-bore-tag').innerText, rows: [...document.querySelectorAll('.nb-bore-row')].map((x) => x.innerText.replace(/\s+/g, ' ')), head: document.querySelector('.nb-bore-t').innerText, info: document.querySelector('.tb-head-info').innerText, slab: document.getElementById('liveSlabAccordionTitle').innerText }));
    check('B4 rows, tag, header, open bore\'s own slab line', ui.tag === '3 bores · 1,000 ft' && ui.rows.length === 2 && /Bore 1 · 200 ft.*₹27,000/.test(ui.rows[0]) && ui.head === 'Bore 3 · ₹84,000' && /3 bores · 1,000 ft · 4\.75"/.test(ui.info) && ui.slab === '500 ft · 4 slabs', ui);
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 860, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(250);
        const o = await app(() => ({ over: document.documentElement.scrollWidth - innerWidth, cut: [...document.querySelectorAll('#progDrillingSection .nb-stepper-control')].filter((c) => c.offsetParent && c.scrollWidth > c.clientWidth + 1).length }));
        check(`B5 nothing cut @${w}`, o.over <= 0 && o.cut === 0, o);
        await app(() => document.querySelector('.nb-bore-tag').scrollIntoView({ block: 'start' })); await wait(120); await app(() => window.scrollBy(0, -170)); await wait(150);
        await shot(`three-${w}`);
    }
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(200);
    await app(() => document.querySelector('.nb-bore-row[data-bore="1"]').click()); await wait(300);
    check('B6 bore 1 opens with its own depth, 5" box empty', (await val('totalDepth')) === '200' && (await val('pvc5Length')) === '');
    check('B7 total the same', (await res()).total === 152000);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    const back = await res();
    check('B8 a reload keeps all bores', back.total === 152000 && back.bores === 3 && (await val('totalDepth')) === '200', back);
});

await step('save, papers, open again', async () => {
    const saved = await app(() => { const a = window.boreBillApp; a.switchTab('tab-bill'); document.getElementById('openBillPreviewBtn')?.click(); a.calculateAndRender(); return { rows: document.getElementById('receiptSlabRows').innerText.replace(/\s+/g, ' '), bata: document.getElementById('rcptBataLabel').innerText, work: document.getElementById('rcptWorkLine')?.textContent }; });
    await wait(500); await shot('preview');
    check('P1 receipt: a heading per bore, 3 bores × ₹1,000', /Bore 1 · 200 ft ₹26,000/.test(saved.rows) && /Bore 3 · 500 ft ₹77,000/.test(saved.rows) && !/Drilling Bore/.test(saved.rows) && saved.bata === 'Bore Bata (3 bores × ₹1,000)' && /3 bores · 1,000 ft/.test(saved.work), saved);
    await app(() => document.getElementById('saveBillHistoryBtn').click()); await wait(1000); await shot('saved');
    const h = await app(() => { const a = window.boreBillApp; const b = a.history[0]; return b && { id: b.id, n: b.snapshot.bores?.length, t: b.snapshot.grandTotal, dia: b.snapshot.boreDia, msg: a.buildWhatsAppShareText ? a.buildWhatsAppShareText() : '' }; });
    check('P2 saved with 3 bores', h?.n === 3 && h.t === 152000 && h.dia === '4.75"', h);
    await app((id) => window.boreBillApp.loadBillFromHistory(id, false), h.id); await wait(500);
    const again = await res();
    check('P3 opens for editing with the same money', again.total === 152000 && again.bores === 3, again);
    await app(() => window.boreBillApp.exitSavedBillMode()); await wait(500);
    const fresh = await app(() => ({ bores: window.boreBillApp.state.bores, five: document.getElementById('pvc5Length').value, dia: window.boreBillApp.state.boreDia, base: document.getElementById('baseDrillingRate').value, title: document.querySelector('#progDrillingSection .step-t').innerText || document.querySelector('#progDrillingSection .step-t').textContent }));
    check('P4 the next bill is clean, still 4.75" at ₹130', fresh.bores === undefined && fresh.five === '' && fresh.dia === '4.75"' && fresh.base === '130' && fresh.title === 'Drilling & Casing', fresh);
    check('P5 live rates never changed', JSON.stringify(await liveRates()) === JSON.stringify(before), await liveRates());
});

await step('remove a bore', async () => {
    await app(() => window.boreBillApp.exitSavedBillMode()); await wait(300);
    await start(); await dia('6.5"'); await wait(200); await typeInto('totalDepth', 300);
    await app(() => document.getElementById('addBoreBtn').click()); await wait(400); await closePad();
    await typeInto('totalDepth', 400); await wait(200);
    check('X1 6.5": two bores too', (await res()).total === 27000 + 37000 + 4000, await res());
    await app(() => document.querySelector('.nb-bore-del').click()); await wait(300);
    check('X2 asks first', /Remove bore 2\?/.test(await app(() => document.querySelector('.tt-sheet')?.innerText || '')));
    await app(() => document.querySelector('.tt-sheet .tt-btn.is-danger').click()); await wait(300);
    const r = await res();
    check('X3 one bore = an ordinary bill', r.total === 29000 && r.bores === 0 && (await app(() => document.querySelector('.nb-bore-tag').hidden)), r);
});

await step('a draft from the version before', async () => {
    const reopen = async (ft) => {
        await freshCompany();
        await app(() => document.querySelector('#boreDiaPills [data-dia^="4.75"]').click()); await wait(200);
        // As the older version left it: the size chosen, the usual card on.
        await app((ft) => {
            const a = window.boreBillApp; const d = a.rateProfiles.find((x) => x.isDefault);
            a.applyRateProfileToBill(d.id, false); a.rateProfiles = a.rateProfiles.filter((x) => !x.dia); a.saveToStorage('borebill_rate_profiles', a.rateProfiles);
            const i = document.getElementById('totalDepth'); i.value = ft; i.dispatchEvent(new Event('input', { bubbles: true })); a.persistCurrentSession();
        }, ft);
        await wait(300); await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
        return [await app(() => window.boreBillApp.state.boreDia), await val('baseDrillingRate'), await val('totalDepth')].join();
    };
    const empty = await reopen(''); check('D1 no feet yet: the 4.75" rates fill in', empty === '4.75",130,', empty);
    const half = await reopen('250'); check('D2 feet typed: its rate stays', half === '4.75",90,250', half);
});

await step('own prices are kept; own 5" pipe is not asked twice', async () => {
    await app(() => {
        const a = window.boreBillApp;
        a.exitSavedBillMode();
        a.rateProfiles = a.rateProfiles.filter((x) => !x.dia);
        const d = a.rateProfiles.find((x) => x.isDefault); d.rates.baseDrillingRate = 88; d.rates.slabRates = [{ start: 1, end: 200, span: 200, rangeStr: '001-200 ft', rate: 88 }, { start: 201, end: 400, span: 200, rangeStr: '201-400 ft', rate: 99 }];
        a.applyRateProfileToBill(d.id, false);
        a.history = [{ id: 'z', billDate: '2026-12-01', custName: 'A', payments: [], snapshot: { boreDia: '4.75"', totalDepth: 200, baseDrillingRate: 88, docType: 'INVOICE', grandTotal: 1 } }];
        a.brand.casing1Name = '7" Casing Pipe'; a.brand.casing2Name = '5" Casing Pipe';
    });
    await start(); await dia('4.75"'); await wait(300);
    check('O1 a company with its own 4.75" prices keeps them', (await val('baseDrillingRate')) === '88' && !(await app(() => window.boreBillApp.rateProfiles.some((x) => x.dia))));
    check('O2 its own 5" pipe box is used', !(await see('pvc5Length')) && await see('pvc10Length'));
});

await finish();
