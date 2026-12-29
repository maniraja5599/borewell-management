// Work details step 3: Bit and hammer (owner, 23 Dec 2026, canvas "Bit and hammer").
//   npx vite preview --port 4173   ·   node e2e/bithammer.e2e.mjs
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems, closeSheets } = await startHarness('bithammer');
const shot = (n) => p.screenshot({ path: `${OUT}/bh-${n}.png` });
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].at(-1)?.innerText.replace(/\s+/g, ' ') || '');
const tap = async (re, sel = 'button, label') => { const ok = await app(([src, sel]) => { const x = [...document.querySelectorAll('.tt-sheet')].at(-1); const b = [...x.querySelectorAll(sel)].find((y) => new RegExp(src).test(`${y.innerText} ${y.getAttribute('aria-label') || ''}`)); if (b) b.click(); return !!b; }, [re.source, sel]); await wait(180); return ok; };
const set = (sel, v) => app(([s, v]) => { const i = [...document.querySelectorAll('.tt-sheet')].at(-1).querySelector(s); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
const list = (n) => app((n) => window.boreBillApp.loadFromStorage(`borebill_${n}`, []) || [], n);
const bill = (id) => app((id) => window.boreBillApp.history.find((b) => b.id === id), id);
const widths = async (n) => { for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(120); const x = await popupProblems(n); check(`${n} fits at ${w}`, x.length === 0, x); await shot(`${n}-${w}`); } await p.setViewport({ width: 411, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(150); };
const open = async (id) => { await app((id) => { window.boreBillApp.closeBillDetailModal?.(); window.boreBillApp.openBillDetailModal(id); document.getElementById('bdmWorkRow').click(); }, id); await wait(400); };
/** Its own page: bit or hammer; ok = Done, back to the page. */
const go = async (k) => { await app((k) => [...document.querySelectorAll('.tt-sheet')].pop().querySelector(`.is-${k} .wk-chg`).click(), k); await wait(250); };
const ok = async () => { await tap(/^\s*Done/); await wait(200); };

await freshCompany();
await app(() => {
    const a = window.boreBillApp;
    const bit = (id, code, newMm) => ({ id, tool: 'bit', size: '6.5', code, brand: '', status: 'active', purchasedOn: '2026-10-01', rigId: 'local', newMm });
    const ham = (id, brand) => ({ id, tool: 'hammer', size: '6.5', brand, code: '', status: 'active', purchasedOn: '2026-10-01', rigId: 'local' });
    a.saveToStorage('borebill_tools', [bit('b1', 'KB-1019', 165), bit('b2', 'KB-1021', 165), bit('b3', 'KB-1023', 165), bit('b4', 'KB-1031', 165), { ...bit('b5', 'KB-1040', 166), buyId: 'buy1', price: 9200 }, ham('h1', 'Mission'), ham('h2', 'Numa'), ham('h3', 'Halco')]);
    a.saveToStorage('borebill_cash', [{ id: 'c1', type: 'expense', category: 'bits_hammers', amount: 9200, date: '2026-12-01', buyId: 'buy1', createdAt: '2026-12-01T00:00:00Z' }]);
    const bore = (n, ft, b, mm, h, day) => ({ id: `old${n}`, billNo: `SM-${n}`, billDate: day, createdAt: `${day}T10:00:00Z`, custName: `C${n}`, payments: [], snapshot: { docType: 'INVOICE', totalDepth: ft, grandTotal: 50000 }, work: { v: 1, compStart: n * 10, compEnd: n * 10 + 5, hammerId: h, bits: [{ toolId: b, mm, atFt: null }], note: '' } });
    const now = new Date(); const T = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const fresh = (id, extra = {}) => ({ id, billNo: id.toUpperCase(), billDate: T, createdAt: `${T}T10:00:00Z`, custName: 'Kumar', payments: [], snapshot: { docType: 'INVOICE', totalDepth: 500, grandTotal: 90000, ...extra } });
    a.history = [fresh('new1'), bore(5, 6240, 'b3', 163.5, 'h1', '2026-12-10'), bore(4, 1480, 'b2', 160.5, 'h2', '2026-12-08'), bore(3, 10900, 'b1', 158, 'h3', '2026-12-05')];
    a.saveToStorage('borebill_history', a.history);
    window.__rebore = fresh('new2', { drillingType: 'repair', oldBoreDepth: 300 });
}); await wait(600);

await step('the page', async () => {
    await open('new1');
    const t = await top();
    check('P1 last bit and hammer are picked: one row each', /Bit KB-1023, 163 mm Same bit, 0\.5 mm less than last time Change/.test(t) && /Hammer 6\.5″ Mission Same hammer as last time Change|Hammer Mission Same hammer as last time Change/.test(t), t);
    check('P2 one Save, no "Same bit?" question', /Save without the hour meter/.test(t) && !/Yes, save|Changed bit or hammer/.test(t));
    await widths('page');
    await go('hammer'); const h = await top();
    check('P1b the hammer alone, feet with this bore', /Mission Same as the last bore Change 6,740 ft run 3,260 ft left of 10,000/.test(h) && !/KB-1023/.test(h), h);
    await widths('hammer'); await ok(); await go('bit'); const b = await top();
    check('P1c the bit alone, feet with this bore', /KB-1023 6,740 ft run Change/.test(b) && !/Mission/.test(b), b);
    await widths('bit');
    check('P3 0.5 mm less by itself, and what it was at the last bore', /Last bore \(#SM-5\): 163\.5 mm, 0\.5 mm less now/.test(await top()), await top());
});
await step('Which bit?', async () => {
    await tap(/Change the bit/);
    const r = await app(() => [...document.querySelectorAll('.tp-row')].map((x) => ({ n: x.querySelector('strong').textContent, s: x.querySelector('small').textContent, bar: x.querySelector('.tp-bar').className, w: x.querySelector('.tp-bar i').style.width, ends: [...x.querySelectorAll('.tp-mmbar small')].map((y) => y.textContent).join('-') })));
    check('B1 biggest size first', r.map((x) => x.n).join() === 'KB-1040,KB-1031,KB-1023,KB-1021,KB-1019', r);
    check('B2 small bar 165 to 158: new empty, 158 full and red', r[1].ends === '165-158' && r[1].w === '0%' && r[1].s === '165 mm · new' && r[2].s === '163 mm, was 163.5 · 6,740 ft run' && r[3].s === '160 mm, was 160.5 · 1,480 ft run' && r[4].w === '100%' && /is-over/.test(r[4].bar) && /is-warn/.test(r[3].bar) && /is-ok/.test(r[2].bar), r);
    await widths('whichbit');
});
await step('the bin', async () => {
    await tap(/Take out KB-1019/); await widths('bin');
    await tap(/Take it out/);
    let t = await list('tools');
    check('D1 finished: kept, out of the list', t.find((x) => x.id === 'b1').status === 'finished' && !/KB-1019/.test(await top()), await top());
    await tap(/Take out KB-1021/); await tap(/Given to the dealer/); await tap(/^Dealer/, 'label');
    await tap(/Take it out/); check('D2 the dealer needs a problem', /Choose the problem/.test(await top()));
    await widths('dealer');
    await tap(/^Crack/); await tap(/Take it out/);
    t = await list('tools'); check('D3 at the dealer with its size', t.find((x) => x.id === 'b2').status === 'dealer' && t.find((x) => x.id === 'b2').dealerLog[0].mm === 160.5, t);
    await tap(/Take out KB-1040/); await tap(/Added by mistake/); await widths('mistake');
    await tap(/Take it out/); await wait(300);
    t = await list('tools'); check('D4 mistake: deleted with its expense', !t.some((x) => x.id === 'b5') && !(await list('cash')).some((c) => c.id === 'c1'), t.map((x) => x.id));
});
await step('Add new bit', async () => {
    await tap(/Add new bit/); await widths('add');
    await tap(/Save and use/); check('N1 number is a must', /Enter the bit/.test(await top()), await top());
    await set('#tpCode', 'kb-1023'); await tap(/Save and use/); check('N2 the same number twice', /KB-1023 is already/.test(await top()), await top());
    await set('#tpCode', 'KB-1050'); await set('#tpPrice', '9500'); await tap(/Pay later/, 'label'); await widths('later');
    await tap(/Save and use/); check('N3 pay later needs the dealer', /Choose who you bought from/.test(await top()), await top());
    await tap(/^\s*Paid/, 'label'); await tap(/Save and use/); await wait(300);
    const c = (await list('cash')).filter((x) => x.amount === 9500);
    check('N4 saved, in Expenses once, used in this bore', c.length === 1 && c[0].category === 'bit_buy' && /KB-1050 500 ft run/.test(await top()), { c, t: await top() });
});
await step('changed in this bore', async () => {
    await tap(/Bit changed in this bore/); await tap(/KB-1023/, '.tp-main');
    await tap(/Plus 10 ft/); check('C1 first + starts in the middle', /0 to 250/.test(await top()), await top());
    for (let i = 0; i < 5; i++) await tap(/Plus 10 ft/);
    check('C2 each its own feet', /KB-1050 0 to 300 300 ft KB-1023 300 to 500 200 ft/.test(await top()), await top());
    await widths('bits2'); await ok(); await go('hammer');
    await tap(/Hammer changed in this bore/);
    check('C3 the first hammer is not offered', !(await app(() => [...document.querySelectorAll('.tp-row strong')].some((x) => /Mission/.test(x.textContent)))));
    check('C4 past 10,000 in amber words', /10,900 ft, 900 ft past 10,000/.test(await top()), await top());
    await tap(/Numa/, '.tp-main'); await set('input[aria-label="Hammer changed at feet"]', '900');
    await ok(); check('C5 a depth past the bore: Done asks for it', /Hammer changed at: type a depth between 0 and 500 ft/.test(await top()), await top());
    await set('input[aria-label="Hammer changed at feet"]', '400'); await wait(200);
    check('C5a a good depth: the red line goes', !/type a depth between/.test(await top()), await top());
    await widths('hammers2'); await ok();
    check('C5b the page says 2 bits, 2 hammers', /2 bits in this bore/.test(await top()) && /2 hammers in this bore/.test(await top()), await top());
    await tap(/^\s*Save/); await wait(500);
    const w = (await bill('new1')).work;
    check('C6 saved', w.bits.length === 2 && w.bits[1].toolId === 'b3' && w.bits[1].atFt === 300 && w.hammerId === 'h1' && w.hammer2Id === 'h2' && w.hammerChangeFt === 400, w);
    await closeSheets();
    await open('new1'); check('C7 opened again: the same', /2 bits in this bore/.test(await top()) && /2 hammers in this bore/.test(await top()), await top());
    await go('bit'); await tap(/Remove KB-1023 from this bore/);
    check('C8 the bin takes only the change out', /KB-1050 500 ft run/.test(await top()), await top());
    await ok(); await go('hammer'); await tap(/Remove .*Numa.* from this bore/); await ok();
    check('C8b the page: one bit, one hammer again', /Bit KB-1050/.test(await top()) && !/2 hammers|2 bits/.test(await top()), await top());
    await closeSheets();
});
await step('re-bore: only the new feet', async () => {
    await app(() => { const a = window.boreBillApp; a.history = [window.__rebore, ...a.history]; a.saveToStorage('borebill_history', a.history); }); await wait(400);
    await open('new2');
    check('R1 the hammer in use last stays', /Numa Same hammer as last time/.test(await top()), await top());
    await go('bit');
    await tap(/Bit changed in this bore/); await tap(/KB-1050|KB-1031/, '.tp-main');
    await set('input[aria-label="Bit changed at feet"]', '200'); await ok();
    check('R2 not above the old depth', /between 300 and 500 ft/.test(await top()), await top());
    await set('input[aria-label="Bit changed at feet"]', '420'); await wait(150);
    check('R3 120 + 80 ft', /300 to 420 120 ft/.test(await top()) && /420 to 500 80 ft/.test(await top()), await top());
    await closeSheets();
});
await finish();
