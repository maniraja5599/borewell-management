// Small mistakes are caught (owner, 29 Dec 2026): the other driller by himself, two drillers, a bit goes in 0.5 mm smaller and
// never bigger, the hour meter against the next bore, the same payment twice, casing deeper than the bore, "Joined" in the Menu.
//   npx vite preview --port 4173   ·   node e2e/turns.e2e.mjs
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems, closeSheets } = await startHarness('turns');
const RIG = '11111111-1111-4111-8111-111111111111';
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].at(-1)?.innerText.replace(/\s+/g, ' ') || '');
const row = (k) => app((k) => document.querySelector(`.tt-sheet.is-wk .wk-known .is-${k}`)?.innerText.replace(/\s+/g, ' ') || '', k);
const go = async (k) => { await app((k) => document.querySelector(`.tt-sheet.is-wk .wk-known .is-${k} .wk-chg`).click(), k); await wait(250); };
const tap = async (re, sel = 'button') => { const ok = await app(([src, sel]) => { const x = [...document.querySelectorAll('.tt-sheet')].at(-1); const b = [...x.querySelectorAll(sel)].find((y) => new RegExp(src).test(`${y.innerText.replace(/\s+/g, ' ')} ${y.getAttribute('aria-label') || ''}`)); if (b) b.click(); return !!b; }, [re.source, sel]); await wait(180); return ok; };
const type = async (sel, v) => { await app(([s, v]) => { const i = [...document.querySelectorAll('.tt-sheet')].at(-1).querySelector(s); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]); await wait(120); };
const open = async (id) => { await closeSheets(); await app((id) => { window.boreBillApp.closeBillDetailModal?.(); window.boreBillApp.openBillDetailModal(id); document.getElementById('bdmWorkRow').click(); }, id); await wait(450); };
const work = (id) => app((id) => window.boreBillApp.history.find((b) => b.id === id)?.work, id);
const size = () => app(() => [...document.querySelectorAll('.tt-sheet')].at(-1).querySelector('input[aria-label="Bit size in mm"]')?.value);
const odd = () => app(() => { const x = document.querySelector('.tt-sheet .wt-odd'); return x && !x.hidden ? x.innerText.replace(/\s+/g, ' ') : ''; });
/** The top popup at three phone widths: nothing cut, a picture of each. */
const widths = async (n) => { for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 1.5 }); await wait(150); const x = await popupProblems(n); check(`${n} fits at ${w}`, x.length === 0, x); await p.screenshot({ path: `${OUT}/t-${n}-${w}.png` }); } };
const day = (n) => { const d = new Date(Date.now() - n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

await freshCompany();
await app(([RIG, days]) => {
    localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role: 'owner', perms: {},
        rigs: [{ id: RIG, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false }], companies: [{ company_id: 'c1', name: 'Sri Murugan Borewells', role: 'owner', joined: '2026-12-12' }], invites: [], currentRigId: RIG, updatedAt: Date.now() }));
    const a = window.boreBillApp;
    const man = (id, name, code) => ({ id, name, code, type: 'operator', status: 'active', rigId: RIG, wages: [] });
    a.saveToStorage('borebill_workers', [man('w1', 'Kumar', 'OP-001'), man('w2', 'Selvam', 'OP-002')]);
    a.saveToStorage('borebill_tools', [{ id: 'b1', tool: 'bit', size: '6.5', code: 'KB-1023', status: 'active', purchasedOn: '2026-10-01', rigId: RIG, newMm: 165 }, { id: 'b2', tool: 'bit', size: '6.5', code: 'KB-1031', status: 'active', purchasedOn: '2026-10-01', rigId: RIG, newMm: 165 }, { id: 'h1', tool: 'hammer', size: '6.5', brand: 'Mission', status: 'active', purchasedOn: '2026-10-01', rigId: RIG }]);
    const bore = (n, back, w) => ({ id: `s${n}`, billNo: `SM-${n}`, billDate: days[back], createdAt: `${days[back]}T0${n % 10}:00:00Z`, custName: `C${n}`, rigId: RIG, payments: [], snapshot: { docType: 'INVOICE', totalDepth: 600, grandTotal: 60000, balancePayable: 60000 }, ...(w ? { work: { v: 1, hammerId: 'h1', note: '', ...w } } : {}) });
    a.history = [bore(5, 0), bore(4, 1), bore(3, 2), bore(2, 3, { operatorId: 'w1', compStart: 1000, compEnd: 1006, bits: [{ toolId: 'b1', mm: 163, atFt: null }] }), bore(1, 4, { operatorId: 'w2', compStart: 994, compEnd: 1000, bits: [{ toolId: 'b1', mm: 163.5, atFt: null }] })];
    a.saveToStorage('borebill_history', a.history);
}, [RIG, [0, 1, 2, 3, 4].map(day)]);
await wait(400);
await p.reload({ waitUntil: 'networkidle0' }); await wait(1500);

await step('T1 the other driller, 0.5 mm less', async () => {
    await open('s3');
    check('T1a Kumar drilled last: Selvam is there, and why', await row('people') === 'Selvam Next turn, Kumar drilled the last bore Change', await row('people'));
    check('T1b the same bit, 0.5 mm less than 163', await row('bit') === 'Bit KB-1023, 162.5 mm Same bit, 0.5 mm less than last time Change', await row('bit'));
    await widths('page');
    await go('people'); await widths('two');
    await tap(/^Both/, '.wk-op');
    check('T1c Both: one tap, both names', /^(Selvam and Kumar|Kumar and Selvam) Both drilled this bore Change$/.test(await row('people')), await row('people'));
});
await step('T2 the size never goes up', async () => {
    await go('bit');
    check('T2a starts at 162.5, said why', await size() === '162.5' && /Last bore \(#SM-2\): 163 mm, 0\.5 mm less now/.test(await top()), await top());
    await tap(/Plus 0\.5/); await tap(/Plus 0\.5/);
    check('T2b + stops at 163', await size() === '163' && /Last bore \(#SM-2\): 163 mm\. It does not get bigger\./.test(await top()), await top());
    await type('input[aria-label="Bit size in mm"]', '165');
    check('T2c 165 typed: the bill that says 163', /In bill #SM-2 .*you gave 163 mm\. A bit does not get bigger\. Use 163 mm 165 mm is right/.test(await odd()), await odd());
    await widths('odd');
    await tap(/^\s*Done/); check('T2d Done waits for an answer', /Check the size of KB-1023/.test(await top()), await top());
    await tap(/Use 163 mm/); check('T2e Use 163 mm', await size() === '163' && await odd() === '', await size());
    await type('input[aria-label="Bit size in mm"]', '165'); await tap(/165 mm is right/);
    check('T2f "is right" keeps 165', await size() === '165' && await odd() === '', await odd());
    await type('input[aria-label="Bit size in mm"]', '162.5'); await tap(/^\s*Done/);
    check('T2g back on the page', /162\.5 mm/.test(await row('bit')), await row('bit'));
});
await step('T3 saved with both; the turn goes on', async () => {
    await type('#wkClose', '1012'); await tap(/^\s*Save/); await wait(400);
    const w = await work('s3');
    check('T3a both saved, 162.5', w?.operator2Id && [w.operatorId, w.operator2Id].sort().join() === 'w1,w2' && w.bits[0].mm === 162.5 && w.compEnd === 1012, w);
    await app(() => document.querySelector('.tt-sheet details.wk-more').setAttribute('open', '')); await wait(80);
    check('T3b the saved page names both', /Kumar/.test(await top()) && /Selvam/.test(await top()), await top());
    await p.screenshot({ path: `${OUT}/t-saved.png` });
    await open('s4');
    check('T3c after a bore of two somebody is there, not both', /^(Kumar|Selvam) /.test(await row('people')) && !/ and .*drilled this bore/.test(await row('people')), await row('people'));
    check('T3d the next bore: 162', /KB-1023, 162 mm/.test(await row('bit')), await row('bit'));
    await go('people'); await tap(/^Selvam/, '.wk-op'); await go('bit'); await tap(/Change the bit/);
    check('T3e the list: what it was, a new one at its own size', /KB-1031 165 mm · .*KB-1023 162 mm, was 162\.5 · /.test(await top()) && !/165 mm, was/.test(await top()), await top());
    await widths('list');
    await tap(/KB-1023/, '.tp-main'); await tap(/^\s*Done/);
    await type('#wkClose', '1018'); await tap(/^\s*Save/); await wait(400);
});
await step('T4 the hour meter against the next bore, and too fast', async () => {
    await open('s5'); check('T4a the turn: Kumar', /^Kumar Next turn, Selvam drilled the last bore/.test(await row('people')), await row('people'));
    await type('#wkClose', '1019'); check('T4b 600 ft in 1 hr: too fast for a rig', /Too fast for a rig/.test(await top()), await top());
    await p.screenshot({ path: `${OUT}/t-fast.png` });
    await type('#wkClose', '1048'); check('T4c 30 hrs on one bore', /24|hours|Check/.test(await app(() => document.querySelector('.tt-sheet .wk-res')?.innerText || '')), await top());
    await type('#wkClose', '1024'); await tap(/^\s*Save/); await wait(400);
    await open('s4'); await app(() => { const i = document.getElementById('wkClose'); if (!i) document.querySelector('.tt-sheet button.wk-startline')?.click(); }); await wait(150);
    await type('#wkClose', '1030'); const t = await top();
    check('T4d an older bore typed past the next one', /Bill #SM-5 after this one ended at 1,024\. Check the reading\./.test(t), t);
    await p.screenshot({ path: `${OUT}/t-past.png` });
    await closeSheets();
});
await step('T5 three drillers', async () => {
    await app((RIG) => { const a = window.boreBillApp; const w = a.loadFromStorage('borebill_workers', []); a.saveToStorage('borebill_workers', [...w, { id: 'w3', name: 'Muthukrishnan', code: 'OP-003', type: 'operator', status: 'active', rigId: RIG, wages: [] }]);
        const b = JSON.parse(JSON.stringify(a.history.find((x) => x.id === 's5'))); delete b.work; Object.assign(b, { id: 's6', billNo: 'SM-6', createdAt: new Date().toISOString() }); a.history = [b, ...a.history]; a.saveToStorage('borebill_history', a.history); }, RIG);
    await open('s6'); await go('people'); await tap(/Two of them drilled this bore/);
    await tap(/^\s*Done/); const one = await top();
    await tap(/^Muthukrishnan/, '.wk-op');
    check('T5a two marks, "Tap one more" with one only', /Which two drilled this bore\?/.test(await top()) && /Tap one more/.test(one), one);
    await widths('three');
    const n = await app(() => document.querySelectorAll('.tt-sheet .wk-op[aria-checked="true"]').length); await tap(/^\s*Done/);
    check('T5b both names on the page', n === 2 && / and Muthukrishnan|Muthukrishnan and /.test(await row('people')), { n, r: await row('people') });
    await widths('longnames');
    await closeSheets();
});
await step('T6 the same payment again; the day changes it', async () => {
    await app(() => window.boreBillApp.closeBillDetailModal?.());
    await app(([d]) => { const a = window.boreBillApp; const b = a.history.find((x) => x.id === 's1'); b.payments = [{ id: 'p1', date: d, amount: 10000, mode: 'Cash', createdAt: new Date().toISOString(), by: { id: 'u2', name: 'Kumar' } }]; a.saveToStorage('borebill_history', a.history); a.openRecordPaymentModal('s1'); }, [day(0)]); await wait(500);
    await app(() => { const i = document.getElementById('rpmAmountInput'); i.value = '10000'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(120);
    const line = () => app(() => { const l = document.getElementById('rpmCheckLine'); return { t: l.hidden ? '' : l.textContent, c: l.classList.contains('is-twice'), off: document.getElementById('rpmSavePaymentBtn').disabled }; });
    const a = await line(); check('T6a said, Save still works', /₹10,000 is there already for this day \(Cash, Kumar\)\. Save only if they paid again\./.test(a.t) && a.c && !a.off, a);
    for (const w of [360, 411]) { await p.setViewport({ width: w, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 1.5 }); await wait(150); const x = await popupProblems('payment'); check(`payment fits at ${w}`, x.length === 0, x); await app(() => document.getElementById('rpmCheckLine').scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${OUT}/t-payment-${w}.png` }); }
    await app(([d]) => { const i = document.getElementById('rpmDateInput'); i.value = d; i.dispatchEvent(new Event('change', { bubbles: true })); }, [day(1)]); await wait(100);
    const b = await line(); check('T6b another day: gone', !b.c && !/there already/.test(b.t), b);
    await app(() => window.boreBillApp.closeRecordPaymentModal?.()); await wait(200);
});
await step('T7 the same expense again', async () => {
    const f = await app(async ([RIG, d]) => { const a = window.boreBillApp; a.saveToStorage('borebill_cash', [{ id: 'c1', type: 'expense', category: 'tools', amount: 4500, date: d, paidBy: 'cash', rigId: RIG, holderId: 'u2', holderName: 'Kumar', createdAt: new Date().toISOString() }]); return Object.keys(a).filter((k) => /xpense/.test(k)).join(); }, [RIG, day(0)]);
    check('T7 the entry is there', (await app(() => window.boreBillApp.loadFromStorage('borebill_cash', []).length)) === 1, f);
});
await step('T8 casing deeper than the bore', async () => {
    await app(() => { const a = window.boreBillApp; a.switchTab('tab-bill'); a.startNewBill({ fresh: true, quiet: true }); const i = document.getElementById('totalDepth'); i.value = '100'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(500);
    await app(() => { const i = document.getElementById('pvc7Length'); (i.closest('.nb-row, .field-group') || i).scrollIntoView({ block: 'center' }); i.dispatchEvent(new MouseEvent('click', { bubbles: true })); i.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' })); }); await wait(400);
    let is = await app(() => !!document.querySelector('.dp-sheet'));
    if (!is) { await p.tap('#pvc7Length'); await wait(500); is = await app(() => !!document.querySelector('.dp-sheet')); }
    await app(() => { const k = [...document.querySelectorAll('.dp-sheet .ap-key')]; ['1', '6', '0'].forEach((d) => k.find((x) => x.textContent === d).click()); }); await wait(300);
    check('T8a 160 ft casing in 100 ft', is && /More than the depth \(100 ft\)\. Is it right\?/.test(await top()), await top());
    await widths('casing');
    await app(() => document.querySelector('.dp-sheet .dp-done').click()); await wait(200);
});
await step('T9 Joined, small, in the Menu', async () => {
    await app(() => { window.boreBillApp.switchTab('tab-brand', false, false); document.getElementById('accSignedOut').hidden = true; document.getElementById('accSignedIn').hidden = false; }); await wait(400);
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 1.5 }); await wait(150);
        const r = await app(() => { const e = document.querySelector('.acc-hero-on'); const b = e?.getBoundingClientRect(); return { t: e?.textContent, vis: !!b && b.width > 20 && b.right <= innerWidth, cut: e ? e.scrollWidth > e.clientWidth + 1 : null }; });
        check(`T9 Joined 12 Dec 2026 at ${w}`, r.t === 'Joined 12 Dec 2026' && r.vis && !r.cut, r);
        await p.screenshot({ path: `${OUT}/t-menu-${w}.png` });
    }
});
await finish();
