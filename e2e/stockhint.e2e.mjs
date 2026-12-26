// "How many pipes are left?" on New Bill for a person who never counted (owner's pick A, 26 Dec 2026).
import { startHarness, wait } from './harness.mjs';
const { p, OUT, check, app, typeInto, clickId, step, freshCompany, finish, closeSheets, keyboardProblems } = await startHarness('stockhint');
const today = await (async () => { await freshCompany(); return app(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }); })();
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
/** n final bills in the book, today, each with 40 ft of 7" pipe and one end cap. */
const seed = async (n) => { await app((n, day) => { const l = [...Array(n)].map((_, i) => ({ id: `h${i}`, billNo: `SM-${i + 1}`, billDate: day, createdAt: `${day}T04:00:00.000Z`, custName: `C${i}`, payments: [], snapshot: { docType: 'INVOICE', totalDepth: 300, pvc7Length: 40, pvc10Length: 0, pvc7Mode: 'pipe', extraItems: [{ id: 'x', name: 'End cap', qty: 1, rate: 200, unit: 'nos' }], grandTotal: 30000 } }));
    localStorage.setItem('borebill_history', JSON.stringify(l)); localStorage.removeItem('drillrig_stock_hint'); window.boreBillApp.saveToStorage('borebill_stock', []); }, n, today); await wait(300); await p.reload({ waitUntil: 'networkidle0' }); await wait(700); await app(() => { const a = window.boreBillApp, o = a.saveToStorage.bind(a); window.__stock = []; a.saveToStorage = (k, v, ...r) => { if (k === 'borebill_stock') window.__stock = v; return o(k, v, ...r); }; }); };
const bill = async (ft = 40) => { await closeSheets(); await app(() => window.boreBillApp.switchTab('tab-bill', false, false)); await wait(300); await typeInto('custName', 'Kumar'); await typeInto('totalDepth', '300'); await typeInto('pvc7Length', String(ft)); await wait(300); };
const see = () => app(() => { const vis = (e) => e && e.getClientRects().length ? e.innerText.replace(/\s+/g, ' ').trim() : ''; return { pipe: vis(document.getElementById('nbPipeHint')), item: vis(document.getElementById('nbItemHint')), items: vis(document.getElementById('nbItemStock')), line: vis(document.querySelector('.nb-stock-line[data-casing=casing1]')), in: document.getElementById('nbPipeHint').previousElementSibling.querySelector('label').textContent, wide: document.documentElement.scrollWidth - innerWidth }; });
const sheet = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText.replace(/\s+/g, ' ') || '');
const tapIn = (t) => app((t) => { const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button')].find((x) => x.textContent.trim() === t); b?.click(); return !!b; }, t);
const stock = () => app(() => window.__stock || []);
const typeCount = (id, v) => app((id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, id, v);

await step('H1', async () => { await seed(1); await bill(); check('H1 a new user with one bill: no hint', !(await see()).pipe, await see()); });
await step('H2', async () => {
    await seed(3); await bill(0); check('H2 no pipe on the bill: no hint', !(await see()).pipe, await see());
    await bill(40); const s = await see(); check('H2 pipe typed: the line under the casing cards', /^How many pipes are left\? Count once\. Bills take them out\. Count$/.test(s.pipe) && /10/.test(s.in) && !s.line && s.wide <= 0, s);
    await app(() => document.getElementById('nbPipeHint').scrollIntoView({ block: 'center' })); await wait(200); await shot('hint');
});
await step('H3 widths', async () => { for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(250); const r = await app(() => { const h = document.getElementById('nbPipeHint'); const b = h.querySelector('button').getBoundingClientRect(); const q = h.getBoundingClientRect(); return { b: b.right <= q.right, h: b.height, tall: q.height, wide: document.documentElement.scrollWidth - innerWidth }; }); check(`H3 ${w}px fits, a button for a thumb`, r.b && r.h >= 43 && r.tall < 90 && r.wide <= 0, r); } await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(250); });
await step('H4', async () => {
    await app(() => document.querySelector('#nbPipeHint button').click()); await wait(400);
    check('H4 the question, both sizes', /How many pipes are on the rig now\? Count them before this bore/.test(await sheet()) && /7. PIPES/.test(await sheet()) && /10. PIPES/.test(await sheet()), await sheet());
    await tapIn('Save the count'); await wait(100); check('H4 an empty tap saves nothing', /Type how many pipes/.test(await sheet()) && (await stock()).length === 0);
    await typeCount('nbHint_casing1', '1'); await wait(80); check('H4 too few: short by', /This bill takes 2 pipes Not enough: short by 1 pipe/.test(await sheet()), await sheet());
    await typeCount('nbHint_casing1', '40'); await wait(80); check('H4 this bill takes 2, left 38', /This bill takes 2 pipes Left after this bill 38 pipes/.test(await sheet()), await sheet()); await shot('count');
    const kb = await keyboardProblems('count'); check('H4 keyboard', !kb.length, kb);
    await tapIn('Save the count'); await wait(500); const s = await see(); const l = await stock();
    check('H4 the line says 40 → 38, bills of today do not eat the count, the bill is still there', !s.pipe && /Stock 40 → 38 pipes/.test(s.line) && l.length === 2 && l.some((e) => e.type === 'opening' && e.casing1Pipes === 40) && l.some((e) => e.type === 'adjust' && e.casing1Ft === 120) && await app(() => document.getElementById('custName').value) === 'Kumar', { s, l });
    await shot('after');
});
const cap = () => app(() => { const a = window.boreBillApp; a.state.extraItems = [{ id: 'w', name: 'Welding', qty: 1, rate: 300, amount: 300 }, { id: 'c', name: 'End cap', qty: 1, rate: 200, amount: 200, unit: 'nos' }]; a.renderExtraItems?.(); a.calculateAndRender(); });
await step('H5', async () => {
    await cap(); await wait(200); check('H5 the same bill does not ask a second thing', !(await see()).item, await see());
    await app(() => { const a = window.boreBillApp; a.history = [...a.history, { ...a.history[0], id: 'h9', billNo: 'SM-9' }]; a.calculateAndRender(); }); await wait(200);
    check('H5 a later bill: caps too, never the welding', /^Count End cap too\? Count$/.test((await see()).item), await see());
    await app(() => document.getElementById('nbItemHint').scrollIntoView({ block: 'center' })); await shot('item');
    await app(() => document.querySelector('#nbItemHint button').click()); await wait(400); await typeCount('nbHint_item', '12'); await wait(80); check('H5 12 caps, 11 left', /This bill takes 1 Left after this bill 11/.test(await sheet()), await sheet());
    await tapIn('Save the count'); await wait(500); check('H5 the line of the cap', /End cap: stock 12 → 11/.test((await see()).items) && !(await see()).item, await see());
});
await step('H6', async () => {
    await seed(3); await bill(); const no = async () => { await app(() => document.querySelector('#nbPipeHint button').click()); await wait(400); await tapIn('Not now'); await wait(400); };
    await no(); check('H6 Not now: away, nothing saved', !(await see()).pipe && !(await stock()).length);
    const more = (n) => app((n) => { const a = window.boreBillApp; a.history = [...Array(n)].map((_, i) => ({ ...a.history[0], id: `m${i}` })); a.calculateAndRender(); }, n);
    await more(12); check('H6 9 bills later: still away', !(await see()).pipe); await more(13); check('H6 10 bills later: once more', !!(await see()).pipe);
    await no(); await more(200); check('H6 the second Not now: never again', !(await see()).pipe);
});
await step('H7', async () => {
    await seed(3); await bill(); await app(() => { const a = window.boreBillApp; a.state.docType = 'QUOTATION'; a.calculateAndRender(); }); check('H7 a quotation: no hint', !(await see()).pipe);
    await app(() => { const a = window.boreBillApp; a.state.docType = 'INVOICE'; a.state.pvc7Mode = 'drill'; a.calculateAndRender(); }); check('H7 drilling only: no hint', !(await see()).pipe);
});
await finish();
