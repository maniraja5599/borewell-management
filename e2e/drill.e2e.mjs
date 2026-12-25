// New Bill step 2 · Drilling & Casing (21 Dec 2026, canvas "New Bill final" F06–F11):
// Depth / Rate cards, "Deeper", slab line, pipes in stock, bata − / +, keypad box, Re-Bore ① ②.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/drill.e2e.mjs                               (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, step, freshCompany, finish } = await startHarness('drill');
const shot = (n) => p.screenshot({ path: `${OUT}/drill-${n}.png` });
const center = (id) => app((id) => document.getElementById(id)?.scrollIntoView({ block: 'center' }), id);

await freshCompany();
await app(() => {
    const a = window.boreBillApp;
    const d = new Date().toISOString().slice(0, 10);
    a.saveToStorage('borebill_stock', [{ id: 's1', type: 'opening', date: d, casing1Ft: 2400, casing2Ft: 600, createdAt: 'x' }]);
    localStorage.setItem('drillrig_first_bill_guide_hidden', '1');
});
await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
await app(() => {
    const a = window.boreBillApp;
    a.customers = [{ id: 'c1', name: 'Murugan', phone: '+919842123456', village: 'Pallipalayam', createdAt: 'x' }];
    a.saveToStorage('borebill_customers', a.customers);
    // stock again after load: the first-run setup can still be writing when the page opens
    a.saveToStorage('borebill_stock', [{ id: 's1', type: 'opening', date: new Date().toISOString().slice(0, 10), casing1Ft: 2400, casing2Ft: 600, createdAt: 'x' }]);
    a.switchTab('tab-bill');
    a.selectCustomerIntoBill(a.customers[0], 'Pallipalayam');
});
await wait(400);
await typeInto('totalDepth', 500); await typeInto('pvc7Length', 40); await wait(500);
await app(() => window.boreBillApp.refreshBillStockLines?.()); await wait(200);

await step('D1 card: Depth / Rate, Deeper, slab line, pipes', async () => {
    await center('baseDrillingRate'); await wait(200);
    const c = await app(() => ({
        depthLbl: document.querySelector('label[for="totalDepth"]').textContent,
        rateLbl: document.querySelector('label[for="baseDrillingRate"]').textContent,
        pencil: getComputedStyle(document.getElementById('smartSlabDropdownBtn')).display,
        deeper: document.getElementById('nbDeeperRates').textContent,
        slab: document.getElementById('liveSlabAccordionTitle').textContent,
        slabAmt: document.getElementById('liveSlabAccordionTotal').textContent,
        stock7: document.querySelector('.nb-stock-line[data-casing="casing1"]')?.textContent,
        stock10: document.querySelector('.nb-stock-line[data-casing="casing2"]')?.textContent,
        chip: document.querySelector('[data-pad-for="pvc7Length"]')?.innerText.trim(),
        fits: [...document.querySelectorAll("#progDrillingSection .nb-stepper-control input")].filter((i) => i.offsetParent).every((i) => i.scrollWidth <= i.clientWidth + 1), dbg: [...document.querySelectorAll("#progDrillingSection .nb-stepper-control input")].filter((i) => i.offsetParent).map((i) => `${i.id}:${i.value}:${i.scrollWidth}/${i.clientWidth}:${i.style.width}:${getComputedStyle(i).font}`)
    }));
    check('D1 Depth / Rate labels, no pencil', c.depthLbl === 'Depth' && c.rateLbl === 'Rate' && c.pencil === 'none', c);
    check('D1b Deeper: ₹100, ₹120 and "500 ft · 3 slabs ₹49,000"', c.deeper === 'Deeper: ₹100, ₹120' && c.slab === '500 ft · 3 slabs' && c.slabAmt === '₹49,000', c);
    check('D1c stock in pipes: 120 → 118, 30 pipes', c.stock7 === 'Stock 120 → 118 pipes' && c.stock10 === 'Stock 30 pipes', c);
    check('D1d casing rate chip ₹400, numbers not cut', /₹400/.test(c.chip) && c.fits, c);
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(250);
        const ov = await app(() => document.documentElement.scrollWidth - innerWidth);
        check(`D1e no sideways scroll @${w}`, ov <= 0, ov);
    }
    await shot('card');
});

await step('D2 slab line opens simple lines', async () => {
    await app(() => document.getElementById('liveSlabAccordionToggleBtn').click()); await wait(250);
    const t = await app(() => document.getElementById('liveSlabBreakdownTable').innerText);
    check('D2 First 300 ft × ₹90 … Next 100 ft × ₹120', /First 300 ft × ₹90/.test(t) && /Next 100 ft × ₹100/.test(t) && /Next 100 ft × ₹120/.test(t) && /Change slab rates/.test(t), t);
});

await step('D3 finger tap on Rate: keypad box, no phone keyboard', async () => {
    await center('baseDrillingRate'); await wait(200);
    await p.tap('#baseDrillingRate'); await wait(500);
    const o = await app(() => ({ open: !!document.querySelector('.dp-sheet[data-pad="baseDrillingRate"]'), focus: document.activeElement?.id, slabs: !!document.querySelector('.dp-sheet #inlineSmartSlabRowsList'), bata: getComputedStyle(document.getElementById('drillingRateBataWrap')).display }));
    check('D3 rate box open with slab rows, bata/buffer/date hidden there', o.open && o.focus !== 'baseDrillingRate' && o.slabs && o.bata === 'none', o);
    await app(() => { const k = [...document.querySelectorAll('.dp-sheet .ap-key')]; k.find((x) => x.textContent === '9').click(); k.find((x) => x.textContent === '5').click(); }); await wait(300);
    const r = await app(() => ({ v: document.getElementById('baseDrillingRate').value, big: document.querySelector('.dp-sheet .dp-num').textContent, now: document.querySelector('.dp-sheet .dp-total').textContent, gt: window.boreBillApp.lastResult.grandTotal }));
    check('D3b 9 5 → ₹95, Bill total now = bill total', r.v === '95' && r.big === '95' && r.now === `₹${r.gt.toLocaleString('en-IN')}` && r.gt === 69500, r);
    await app(() => document.querySelectorAll('.dp-sheet .dp-step')[0].click()); await wait(200);
    check('D3c − → ₹94', (await app(() => document.getElementById('baseDrillingRate').value)) === '94');
    const one = (k) => app((k) => { [...document.querySelectorAll('.dp-sheet .ap-key')].find((x) => x.textContent === k).click(); return document.querySelector('.dp-sheet .dp-num').textContent; }, k);
    const d1 = await one('⌫'); const d2 = await one('4'); await wait(200);
    check('D3c2 delete as the first key takes one digit, not the number', d1 === '9' && d2 === '94', [d1, d2]);
    await shot('pad-rate');
    await app(() => document.querySelector('.dp-sheet .dp-done').click()); await wait(300);
    const b = await app(() => ({ gone: !document.querySelector('.dp-sheet'), home: !!document.getElementById('smartSlabDropdownPanel').closest('#progDrillingSection'), disp: document.getElementById('smartSlabDropdownPanel').style.display }));
    check('D3d Done: box closed, slab panel back in the card (hidden)', b.gone && b.home && b.disp === 'none', b);
    await app(() => { const i = document.getElementById('baseDrillingRate'); i.value = '90'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(200);
});

await step('D4 7″ rate chip: pipes, rate, stock', async () => {
    await app(() => document.querySelector('[data-pad-for="pvc7Length"]').click()); await wait(400);
    await app(() => document.querySelectorAll('.dp-sheet .dp-pipe')[2].click()); await wait(300);
    const c = await app(() => ({ v: document.getElementById('pvc7Length').value, stock: document.querySelector('.dp-sheet .dp-stock').textContent, rate: document.getElementById('dpCasingRate')?.value }));
    check('D4 3 pipes → 60 ft, stock 120 → 117 pipes, rate ₹400', c.v === '60' && c.stock === 'Stock 120 → 117 pipes' && c.rate === '400', c);
    await app(() => { const r = document.getElementById('dpCasingRate'); r.value = '420'; r.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(250);
    const r = await app(() => ({ real: document.getElementById('pvc7RateInput').value, cost: window.boreBillApp.lastResult.pvc7Cost }));
    check('D4b rate 420 reaches the bill (60 × 420)', r.real === '420' && r.cost === 25200, r);
    await shot('pad-casing');
    await app(() => document.querySelector('.dp-sheet .dp-done').click()); await wait(300);
});

await step('D5 bata − / + in ₹500 steps', async () => {
    await app(() => document.querySelectorAll('.nb-bata-step')[1].click()); await wait(200);
    const v = await app(() => ({ real: document.getElementById('billBoreBataInput').value, quick: document.getElementById('nbBataQuick').value, bata: window.boreBillApp.lastResult.boreBataCost }));
    check('D5 + → ₹2,500 on the bill (box reads 2,500)', v.real === '2500' && v.quick === '2,500' && v.bata === 2500, v);
});

await step('D6 Re-Bore: ① Old bore next to ② Go down to, three lines', async () => {
    await app(() => document.querySelector('#drillingTypeToggle [data-type="repair"]').click()); await wait(400);
    await typeInto('oldBoreDepth', 300); await wait(300);
    await center('oldBoreCard'); await wait(200);
    const r = await app(() => {
        const o = document.getElementById('oldBoreCard').getBoundingClientRect();
        const d = document.getElementById('totalDepth').closest('.nb-stepper-card').getBoundingClientRect();
        return { side: Math.abs(o.top - d.top) < 2 && o.right <= d.left, lbl: document.querySelector('label[for="totalDepth"]').textContent, newFt: document.getElementById('rbxNewFt').textContent,
            how: document.querySelector('.rbx-how')?.innerText || '', slabLine: getComputedStyle(document.getElementById('liveSlabAccordion')).display };
    });
    check('D6 side by side, ② Go down to, New drilling 200 ft', r.side && r.lbl === '② Go down to' && r.newFt === 'New drilling 200 ft', r);
    check('D6b Flushing 300 ft × ₹40 ₹12,000 · New 200 ft · no second slab line', /Flushing 300 ft × ₹40\s*₹12,000/.test(r.how) && /New 200 ft \(slab rates\)/.test(r.how) && /Drilling total/.test(r.how) && r.slabLine === 'none', r);
    await shot('rebore');
    await app(() => document.querySelector('#drillingTypeToggle [data-type="new"]').click()); await wait(300);
    check('D6c back to New Bore: ① hidden, Depth label back', await app(() => getComputedStyle(document.getElementById('oldBoreCard')).display === 'none' && document.querySelector('label[for="totalDepth"]').textContent === 'Depth'));
});

await step('D7 computer keyboard still types into the box', async () => {
    await typeInto('totalDepth', 450); await wait(300);
    const s = await app(() => ({ v: window.boreBillApp.state.totalDepth, pad: !!document.querySelector('.dp-sheet') }));
    check('D7 typed 450, no keypad box', s.v === 450 && !s.pad, s);
});

await step('D8 big numbers and a wide phone font: nothing cut', async () => {
    await app(() => {
        const s = document.createElement('style');
        s.textContent = '#progDrillingSection .nb-stepper-control input, #progDrillingSection .nb-pre { font-family: "Arial Black", Impact, sans-serif !important; }';
        document.head.appendChild(s);
        for (const [id, v] of [['totalDepth', '1250'], ['baseDrillingRate', '120'], ['pvc7Length', '120'], ['pvc10Length', '40']]) { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }
    });
    await wait(400);
    for (const w of [360, 430]) {
        await p.setViewport({ width: w, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(300);
        const r = await app(() => [...document.querySelectorAll('#progDrillingSection .nb-stepper-control')].filter((c) => c.offsetParent).map((c) => {
            const i = c.querySelector('input');
            return { id: i.id, v: i.value, inFit: i.scrollWidth <= i.clientWidth + 1, boxFit: c.scrollWidth <= c.clientWidth + 1 };
        }));
        check(`D8 every number whole @${w}`, r.every((x) => x.inFit && x.boxFit), r);
    }
    await center('totalDepth'); await wait(200);
    await shot('wide-font');
    const empty = await app(() => {
        const i = document.getElementById('totalDepth'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true }));
        return new Promise((r) => setTimeout(() => { const c = i.parentElement; const plus = c.querySelector('.plus').getBoundingClientRect(); const box = c.getBoundingClientRect();
            r({ ph: i.placeholder, fits: c.scrollWidth <= c.clientWidth + 1, plusIn: plus.right <= box.right + 1 }); }, 100));
    });
    check('D8c empty depth shows 0, + button whole', empty.ph === '0' && empty.fits && empty.plusIn, empty);
    const clean = await app(() => ({ hint: !!document.getElementById('nbTapHint'), field: getComputedStyle(document.getElementById('totalDepth').parentElement, '::before').backgroundColor, line: getComputedStyle(document.getElementById('totalDepth')).backgroundImage }));
    check('D8b clean number box: soft green field, no hint box, no dashed line', !clean.hint && clean.field === 'rgb(236, 249, 241)' && clean.line === 'none', clean);
});

await step('D9 bore site row + Before you save rows', async () => {
    await p.setViewport({ width: 411, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(200);
    await app(() => { const a = window.boreBillApp; a.selectCustomerIntoBill(a.customers[0], 'Kottur farm'); }); await wait(400);
    const s = await app(() => ({ place: document.getElementById('sccPlaceText')?.textContent, site: document.getElementById('sccSiteText')?.textContent, rowShown: getComputedStyle(document.getElementById('sccSiteRow')).display !== 'none', oldPill: getComputedStyle(document.getElementById('selSiteBtn')).display }));
    check('D9 customer address Pallipalayam, bore site row Kottur farm with Change', s.place === 'Pallipalayam' && s.site === 'Kottur farm' && s.rowShown && s.oldPill === 'none', s);
    await app(() => document.getElementById('sccSiteRow').scrollIntoView({ block: 'center' })); await wait(150);
    await shot('site-row');
    await app(() => document.getElementById('sccSiteRow').click()); await wait(400);
    const e = await app(() => ({ editor: document.getElementById('custLocation')?.offsetParent !== null, row: getComputedStyle(document.getElementById('sccSiteRow')).display }));
    check('D9b Change opens the site box', e.editor && e.row === 'none', e);
    await app(() => { const a = window.boreBillApp; a.selectCustomerIntoBill(a.customers[0], 'Kottur farm'); document.activeElement?.blur?.(); }); await wait(400);
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(250);
        await app(() => document.getElementById('nbBeforeSave').scrollIntoView({ block: 'center' })); await wait(150);
        const c = await app(() => {
            const card = document.getElementById('nbBeforeSave');
            const rows = [...card.querySelectorAll('.nb-bs-row')].filter((r) => !r.hidden);
            return { shown: card.offsetParent !== null, n: rows.length, inside: rows.every((r) => r.scrollWidth <= r.clientWidth + 1 && r.getBoundingClientRect().right <= innerWidth), ov: document.documentElement.scrollWidth - innerWidth };
        });
        check(`D9c 4 rows fit @${w}`, c.shown && c.n === 4 && c.inside && c.ov <= 0, c);
        await shot(`before-save-${w}`);
    }
    await app(() => document.querySelector('#nbBeforeSave [data-row="discount"] .nb-bs-open').click()); await wait(300);
    await app(() => { const k = [...document.querySelectorAll('.dp-sheet .ap-key')]; ['5', '0', '0'].forEach((d) => k.find((x) => x.textContent === d).click()); document.querySelector('.dp-sheet .dp-done').click(); }); await wait(300);
    const d = await app(() => ({ box: document.getElementById('discountAmount').value, row: document.querySelector('#nbBeforeSave [data-row="discount"]').innerText.replace(/\s+/g, ' ') }));
    check('D9d Discount keypad 500 → row "− ₹500"', d.box === '500' && /− ₹500/.test(d.row), d);
    await app(() => document.querySelector('#nbBeforeSave [data-row="discount"] .nb-bs-x').click()); await wait(200);
    const d2 = await app(() => ({ box: document.getElementById('discountAmount').value, row: document.querySelector('#nbBeforeSave [data-row="discount"]').innerText.replace(/\s+/g, ' ') }));
    check('D9e ✕ clears the discount', d2.box === '' && /Add/.test(d2.row), d2);
    await app(() => document.querySelector('#nbBeforeSave [data-row="advance"] .nb-bs-open').click()); await wait(300);
    await app(() => { const k = [...document.querySelectorAll('.dp-sheet .ap-key')]; ['2', '0', '0', '0', '0'].forEach((x) => k.find((b) => b.textContent === x).click()); });
    await wait(200); await shot('advance-pad');
    await app(() => document.querySelector('.dp-sheet .dp-done').click()); await wait(300);
    await app(() => document.getElementById('nbBeforeSave').scrollIntoView({ block: 'center' })); await wait(150);
    await shot('before-save-filled');
});

await finish();
