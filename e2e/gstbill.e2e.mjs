// GST bill (owner, 21 Dec 2026, canvas "DrillRig – GST bill"): GST needs the business GSTIN first,
// CGST + SGST for the business's own state and IGST for another (place of supply = bore site state),
// TAX INVOICE paper with SAC and place of supply, Bills › GST tab month by month, and the download
// for filing (Excel in GSTR-1 order, PDF list). Old GST bills stay as they were.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/gstbill.e2e.mjs                            (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('gstbill');
const txt = (sel) => app((sel) => document.querySelector(sel)?.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim() || '', sel);
const typeBox = async (id, v) => { await app((id) => { const i = document.getElementById(id); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }, id); await p.type(`#${id}`, v); await wait(200); };

await freshCompany();
await app(() => localStorage.removeItem('drillrig_last_place'));

await step('G0 an old GST bill (saved before the tax invoice) to compare later', async () => {
    await app(() => window.boreBillApp.openCustomerPopupModal({ fromBill: true })); await wait(400);
    await p.type('#crmCustName', 'Senthil'); await p.type('#crmCustPhone', '9876512345'); await p.type('#crmCustVillage', 'Pallipalayam');
    await p.click('#crmCustState'); await p.type('#crmCustState', 'tam'); await wait(200); await p.click('#pfSugs .pf-sug'); await wait(200);
    await p.type('#crmCustDistrict', 'nam'); await wait(200); await p.click('#pfSugs .pf-sug'); await wait(200);
    await p.click('#saveCrmCustomerBtn'); await wait(700);
    await app(() => { const a = window.boreBillApp; a.switchTab('tab-bill'); Object.assign(a.state, { totalDepth: 500, pvc7Length: 40 }); a.restoreRememberedSessionUI?.(); a.calculateAndRender(); a.syncProgressiveBillSections?.(); });
    await wait(500);
    const s = await txt('[data-row="gst"] .nb-bs-sub');
    check('G0 GST row says it needs the business GSTIN', s === 'Needs your GSTIN', s);
    // an old-style GST bill straight into the bill book (one "GST (18%)" line, no place of supply)
    await app(() => {
        const a = window.boreBillApp;
        a.history.unshift({ id: 'oldgst', billNo: 'OLD-1', billDate: '2026-12-01', custName: 'Old Customer', custLocation: 'Rasipuram', payments: [],
            snapshot: { ...a.lastResult, docType: 'INVOICE', gstEnabled: true, gstPercentage: 18, gstAmount: 12060, grandTotal: 79060 } });
    });
});

await step('G1 GST without the business GSTIN opens "Add your GSTIN first"', async () => {
    await app(() => document.querySelector('[data-row="gst"] .nb-bs-open').click()); await wait(500);
    const r = await app(() => ({ on: document.getElementById('gstEnabledToggle').checked, h: document.querySelector('.tt-sheet h2')?.textContent }));
    check('G1 switch stays off, sheet asks for the GSTIN', !r.on && r.h === 'Add your GSTIN first', r);
    await p.type('#gstGateInput', '33abcde1234f1z'); await wait(150);
    const bad = await app(() => ({ hint: document.getElementById('gstGateHint').textContent, dis: document.querySelector('.gg-save').disabled }));
    check('G1a wrong GSTIN: says why, Save is off', /15 letters/.test(bad.hint) && bad.dis, bad);
    await p.type('#gstGateInput', '7'); await wait(150);
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(250);
        const probs = await popupProblems(`GSTIN sheet ${w}`);
        check(`G1b ${w}px: GSTIN sheet clean`, probs.length === 0, probs);
    }
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(200);
    await app(() => document.querySelector('.gg-save').click()); await wait(600);
    const r2 = await app(() => ({ on: document.getElementById('gstEnabledToggle').checked, gstin: window.boreBillApp.brand.gstNumber, box: document.getElementById('brandGstNumber').value, sheet: !!document.querySelector('.tt-sheet') }));
    check('G1c saved in Menu › Company, GST turned on', r2.on && r2.gstin === '33ABCDE1234F1Z7' && r2.box === '33ABCDE1234F1Z7' && !r2.sheet, r2);
});

await step('G2 same state: CGST + SGST, place of supply = bore site state', async () => {
    const r = await app(() => { const x = window.boreBillApp.lastResult; return { m: x.gstMode, c: x.cgstAmount, s: x.sgstAmount, pos: x.posCode, sub: document.querySelector('[data-row="gst"] .nb-bs-sub').textContent, posRow: document.querySelector('[data-row="pos"] .nb-bs-val')?.textContent, total: x.grandTotal }; });
    check('G2 CGST 9% ₹6,030 + SGST 9% ₹6,030; Tamil Nadu (33); total 79,060', r.m === 'intra' && r.c === 6030 && r.s === 6030 && r.pos === '33' && r.sub === 'CGST 9% ₹6,030 + SGST 9% ₹6,030' && r.posRow === 'Tamil Nadu (33)' && r.total === 79060, r);
    await typeBox('custGstInput', '33abcde1234f1z');
    check('G2a wrong customer GSTIN: hint says the bill prints without it', /prints without it/.test(await txt('#custGstHint')), await txt('#custGstHint'));
    await typeBox('custGstInput', '27aapfu0939f1zv');
    check('G2b right customer GSTIN: "Looks right · Maharashtra (27)"; tax stays CGST + SGST', /Looks right · Maharashtra \(27\)/.test(await txt('#custGstHint')) && (await app(() => window.boreBillApp.lastResult.gstMode)) === 'intra');
    await app(() => document.getElementById('openBillPreviewBtn').click()); await wait(1200);
    const paper = await txt('#printableBillCard');
    check('G2c paper: TAX INVOICE, GSTIN, Supply, SAC, Taxable value, CGST/SGST, Authorised signatory',
        /TAX INVOICE/.test(paper) && /GSTIN: 33ABCDE1234F1Z7/.test(paper) && /Client GSTIN: 27AAPFU0939F1ZV/.test(paper) && /Supply: Tamil Nadu \(33\) · bore site/.test(paper)
        && /SAC 995434 · Water well drilling/.test(paper) && /Taxable value ₹67,000/.test(paper) && /CGST 9% ₹6,030/.test(paper) && /SGST 9% ₹6,030/.test(paper) && !/GST \(18%\)/.test(paper), paper.slice(0, 600));
    const sign = await app(() => getComputedStyle(document.querySelector('#printableBillCard .sign-box'), '::after').content);
    check('G2d signature line says Authorised signatory', /Authorised signatory/.test(sign), sign);
    await p.screenshot({ path: `${OUT}/gst-paper.png` });
    await app(() => document.getElementById('bppCloseBtn')?.click()); await wait(400);
});

await step('G3 another state: IGST', async () => {
    await app(() => document.querySelector('[data-row="pos"] .nb-bs-open').click()); await wait(500);
    for (const w of [360, 430]) {
        await p.setViewport({ width: w, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(250);
        const probs = await popupProblems(`Place of supply ${w}`);
        check(`G3a ${w}px: place of supply sheet clean`, probs.length === 0, probs.slice(0, 5));
    }
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(200);
    await p.type('#posSearch', 'karn'); await wait(200);
    await app(() => document.querySelector('.gg-row').click()); await wait(500);
    const r = await app(() => { const x = window.boreBillApp.lastResult; return { m: x.gstMode, i: x.igstAmount, sub: document.querySelector('[data-row="gst"] .nb-bs-sub').textContent, pos: document.querySelector('[data-row="pos"] .nb-bs-val')?.textContent, how: document.querySelector('[data-row="pos"] .nb-bs-sub')?.textContent, total: x.grandTotal }; });
    check('G3 IGST 18% ₹12,060, Karnataka (29), same total', r.m === 'inter' && r.i === 12060 && r.sub === 'IGST 18% ₹12,060' && r.pos === 'Karnataka (29)' && r.how === 'Changed by you' && r.total === 79060, r);
    await app(() => document.getElementById('openBillPreviewBtn').click()); await wait(1200);
    const paper = await txt('#printableBillCard');
    check('G3a paper shows IGST, no CGST/SGST', /IGST 18% ₹12,060/.test(paper) && !/CGST/.test(paper) && /Supply: Karnataka \(29\)/.test(paper), paper.slice(0, 500));
    await app(() => document.getElementById('saveBillHistoryBtn').click()); await wait(1200);
    const s = await app(() => { const b = window.boreBillApp.history.find((h) => h.id !== 'oldgst'); return { m: b.snapshot.gstMode, i: b.snapshot.igstAmount, pos: b.snapshot.posCode, sup: b.snapshot.supplierGstin, sac: b.snapshot.sac }; });
    check('G3b saved bill keeps IGST, place of supply, business GSTIN, SAC', s.m === 'inter' && s.i === 12060 && s.pos === '29' && s.sup === '33ABCDE1234F1Z7' && s.sac === '995434', s);
    await app(() => document.getElementById('bppCloseBtn')?.click()); await wait(300);
    await app(() => document.getElementById('postSaveNewBillBtn')?.click()); await wait(500);
    check('G3c next bill: GST off, place of supply back to automatic', await app(() => !document.getElementById('gstEnabledToggle').checked && !window.boreBillApp.state.posCode));
});

await step('G4 saved papers: new one is a TAX INVOICE, old GST bill unchanged', async () => {
    const paperOf = (id) => app((id) => { const a = window.boreBillApp; a.openBillDetailModal(id); const t = document.querySelector('.sbv-paper')?.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ') || ''; a.closeBillDetailModal(); return t; }, id);
    const newId = await app(() => window.boreBillApp.history.find((h) => h.id !== 'oldgst').id);
    const n = await paperOf(newId);
    check('G4 new saved bill: TAX INVOICE, IGST, Supply, SAC', /TAX INVOICE/.test(n) && /IGST 18%/.test(n) && /Supply: Karnataka \(29\)/.test(n) && /SAC 995434/.test(n), n.slice(0, 500));
    const o = await paperOf('oldgst');
    check('G4a old GST bill: FINAL BILL, one GST (18%) line, no SAC / Supply', /FINAL BILL/.test(o) && /GST \(18%\)/.test(o) && !/TAX INVOICE|SAC|Supply:|CGST|IGST/.test(o), o.slice(0, 500));
});

await step('G5 Bills › GST tab: month, totals, list', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(500);
    check('G5 GST tab shows (business has a GSTIN)', await app(() => !document.getElementById('histSubTabGstBtn').hidden));
    await app(() => document.getElementById('histSubTabGstBtn').click()); await wait(500);
    const r = await app(() => ({
        month: document.getElementById('gstMonthLabel').textContent, count: document.getElementById('gstMonthCount').textContent,
        gst: document.getElementById('gstTotGst').textContent, split: document.getElementById('gstTotSplit').textContent,
        bar: getComputedStyle(document.querySelector('#tab-history .hf-bar')).display, cards: document.querySelectorAll('#savedBillsList [data-bill-id], #savedBillsList .bl-card').length
    }));
    const thisMonth = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    check('G5a this month, 2 GST bills, GST ₹24,120 (IGST 12,060 + old 12,060 as CGST/SGST), filters hidden',
        r.month === thisMonth && r.count === `2 GST bills in ${thisMonth}` && r.gst === '₹24,120' && r.split === 'CGST ₹6,030 · SGST ₹6,030 · IGST ₹12,060' && r.bar === 'none' && r.cards === 2, r);
    await p.screenshot({ path: `${OUT}/gst-tab.png` });
    await app(() => document.getElementById('gstMonthPrev').click()); await wait(300);
    check('G5b previous month: none, says so', /No GST bills in this month/.test(await txt('#savedBillsList')));
    await app(() => document.getElementById('gstMonthNext').click()); await wait(300);
    check('G5c next is off for this month', await app(() => document.getElementById('gstMonthNext').disabled));
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(250);
        const fit = await app(() => [...document.querySelectorAll('#historyDocTabSwitcher .bq-tab-btn:not([hidden])')].every((b) => b.scrollWidth <= b.clientWidth + 1));
        check(`G5d ${w}px: three tabs fit`, fit);
    }
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(200);
    await app(() => document.getElementById('histSubTabBillsBtn').click()); await wait(300);
    check('G5e back on Bills: filters back', await app(() => getComputedStyle(document.querySelector('#tab-history .hf-bar')).display !== 'none' && document.getElementById('gstBillsPanel').hidden));
});

await step('G6 Download for GST filing: Excel and PDF', async () => {
    await app(() => document.getElementById('histSubTabGstBtn').click()); await wait(300);
    await app(() => document.getElementById('gstDownloadBtn').click()); await wait(500);
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(250);
        const probs = await popupProblems(`Download ${w}`);
        check(`G6 ${w}px: download sheet clean`, probs.length === 0, probs.slice(0, 5));
    }
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(200);
    await p.evaluate(() => { window.__blobs = []; const o = URL.createObjectURL; URL.createObjectURL = (b) => { window.__blobs.push(b); return o.call(URL, b); }; });
    await app(() => document.querySelector('.gd-go').click()); await wait(800);
    const x = await p.evaluate(async () => {
        const b = window.__blobs.pop();
        if (!b) return null;
        const bytes = new Uint8Array(await b.arrayBuffer());
        const text = new TextDecoder().decode(bytes);
        return { type: b.type, zip: bytes[0] === 0x50 && bytes[1] === 0x4B, sheets: (text.match(/<sheet name="[^"]+"/g) || []).map((s) => s.slice(13, -1)), b2b: /Regular B2B/.test(text), igst: /29-Karnataka/.test(text) };
    });
    check('G6a Excel: xlsx zip with GSTR-1 sheets', x && x.zip && /spreadsheetml/.test(x.type) && x.sheets.join(',') === 'Summary,b2b,b2cl,b2cs,hsn(b2b),hsn(b2c),docs,bills' && x.igst, x);
    await app(() => { document.querySelectorAll('.gd-pills button')[2].click(); }); await wait(200);
    check('G6b From – To shows two date boxes', await app(() => !document.querySelector('.gd-dates').hidden && document.querySelector('.gp-month.is-sheet').hidden));
    await app(() => { document.querySelectorAll('.gd-pills button')[1].click(); document.querySelectorAll('.gd-type')[1].click(); }); await wait(200);
    check('G6c Quarter label', /Download (Jan–Mar|Apr–Jun|Jul–Sep|Oct–Dec) \d{4}/.test(await txt('.gd-go')), await txt('.gd-go'));
    await app(() => document.querySelector('.gd-go').click());
    for (let i = 0; i < 30 && !(await app(() => window.__blobs.length)); i++) await wait(500); // looking keeps headless Chrome drawing; a plain 5 s wait let it sleep
    const pdf = await p.evaluate(async () => { const b = window.__blobs.pop(); if (!b) return null; const h = new TextDecoder().decode(new Uint8Array(await b.slice(0, 5).arrayBuffer())); return { type: b.type, head: h, size: b.size }; });
    check('G6d PDF list made', pdf && pdf.type === 'application/pdf' && pdf.head === '%PDF-' && pdf.size > 10000, pdf);
});

await finish();
