// 5" casing pipe stock of 4.75" bores, and depth − / + from 200 ft (owner, 23 Dec 2026, v2.116.0).
//   npx vite preview --port 4173   ·   node e2e/pipe5.e2e.mjs
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, step, freshCompany, finish, popupProblems, closeSheets } = await startHarness('pipe5');
const shot = (n) => p.screenshot({ path: `${OUT}/pipe5-${n}.png` });
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].at(-1)?.innerText.replace(/\s+/g, ' ') || '');
const tap = async (re, sel = 'button') => { const ok = await app((re, sel) => { const o = [...document.querySelectorAll('.tt-sheet')].at(-1) || document; const b = [...o.querySelectorAll(sel)].find((x) => new RegExp(re).test(x.innerText.replace(/\s+/g, ' '))); b?.click(); return Boolean(b); }, re, sel); await wait(350); return ok; };
const type = async (id, v) => { await app((id, v) => { const i = document.getElementById(id); i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); }, id, v); await wait(120); };
const cards = () => app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].map((c) => c.innerText.replace(/\s+/g, ' ')));
const val = (id) => app((id) => document.getElementById(id).value, id);
const line = (k) => app((k) => { const l = document.querySelector(`.nb-stock-line[data-casing="${k}"]`); return l && !l.hidden ? l.textContent : ''; }, k);
const plus = (id, up = true) => app((id, up) => document.querySelector(`.step-btn[data-target="${id}"]${up ? '.plus' : ':not(.plus)'}`).click(), id, up);
const dia = (d) => app((d) => [...document.querySelectorAll('.dia-pill')].find((x) => x.dataset.dia === d).click(), d);
const today = await (async () => { await freshCompany(); return app(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }); })();
const newBill = async () => { await app(() => { const a = window.boreBillApp; a.startNewBill({ fresh: true, quiet: true }); a.selectCustomerIntoBill({ id: 'c1', name: 'Lakshmi Farm', phone: '+919842123456', village: 'Rasipuram' }, 'Rasipuram'); }); await wait(400); };

await step('nobody else sees it', async () => {
    await app(() => window.boreBillApp.openStock()); await wait(400);
    const c = await cards();
    check('N1 no 4.75": no 5" row in Stock', !c.some((x) => /5"/.test(x)) && /^Casing pipes 7"/.test(c[0]), c);
    await tap('Add purchase'); await tap('Casing pipes', '.by-tile'); check('N2 nor in Add purchase', !/5"/.test(await top()), await top());
    await closeSheets();
});
await step('depth starts at 200', async () => {
    await newBill();
    await plus('totalDepth'); check('D1 6.5" as before: 550', (await val('totalDepth')) === '550', await val('totalDepth'));
    await app(() => { const i = document.getElementById('totalDepth'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await dia('4.75"'); await wait(300);
    await plus('totalDepth'); check('D2 4.75" first + = 200', (await val('totalDepth')) === '200', await val('totalDepth'));
    await plus('totalDepth'); check('D3 then 250', (await val('totalDepth')) === '250');
    await app(() => { const i = document.getElementById('totalDepth'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await plus('totalDepth', false); check('D4 − from empty = 200 too', (await val('totalDepth')) === '200');
    await app(() => { const i = document.getElementById('totalDepth'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); window.boreBillApp.openDrillPad('totalDepth'); }); await wait(300);
    check('D5 keypad says it', /starts at 200 ft/.test(await top()), await top());
    await app(() => document.querySelectorAll('.dp-step')[1].click()); await wait(200);
    check('D6 keypad + = 200', (await app(() => document.querySelector('.dp-num').textContent)) === '200');
    await closeSheets();
});
await step('stock row, count, purchase', async () => {
    await app(() => window.boreBillApp.openStock()); await wait(400);
    let c = await cards();
    check('S1 5" row on top, not counted', /^Casing pipes 5" Tap to count/.test(c[0]) && /^Casing pipes 7"/.test(c[1]), c.slice(0, 3));
    await tap('Casing pipes 5"', '.sh-card'); check('S2 one door: count', /Not counted yet/.test(await top()) && await tap('Count pipes on the rig'), await top());
    await tap('Save the count'); check('S2b empty count is refused', /Count the pipes/.test(await top()), await top());
    await type('p5Count', 60); await shot('count'); await tap('Save the count');
    check('S3 60 pipes left, 1,200 ft', /60 pipes left/.test(await top()) && /1,200 ft/.test(await top()), await top());
    const pr = await popupProblems('5" page'); check('S4 nothing overlaps', !pr.length, pr);
    await shot('page');
    await tap('^Purchase');
    check('S5 purchase opens on 5"', /5" 60 pipes left/.test((await top()).replace(/\s+/g, ' ')) && await app(() => document.querySelector('[data-pk="shSize"] .is-on').dataset.k) === 'pvc5', await top());
    await tap('^Save$'); check('S6 needs how much', /Enter the price of one pipe/.test(await top()));
    await type('shCount', 10); await type('shCost', 1850);
    check('S7 total and stock after', /₹18,500/.test(await top()) && /70 pipes[^.]*, 1,400 ft/.test(await top()), await top());
    const pr2 = await popupProblems('purchase'); check('S7b nothing overlaps', !pr2.length, pr2);
    await shot('purchase');
    await tap('7"', '[data-pk="shSize"] button'); check('S8 7" was never counted: only 7" and 10" asked, sizes stay', /Were pipes on the rig already/.test(await top()) && await app(() => !!document.getElementById('shOpen_casing1') && !!document.getElementById('shOpen_casing2') && !document.getElementById('shOpen_pvc5')) && /60 pipes left/.test(await top()), await top());
    await shot('ask');
    await tap('5"', '[data-pk="shSize"] button'); await type('shCount', 10); await type('shCost', 1850); await tap('^Save$'); await wait(300);
    const saved = await app(() => JSON.parse(JSON.stringify(window.boreBillApp.loadFromStorage('borebill_stock', []))).find((e) => e.kind === 'purchase'));
    check('S9 saved in feet with pipes, exact amount', saved?.qty === 200 && saved.pipes === 10 && saved.amount === 18500 && saved.key === '5" casing pipe', saved);
    check('S10 page follows: 70 pipes', /70 pipes left/.test(await top()), await top());
    await tap('Adjust'); await type('adjPipeReal', 68); await tap('Lost'); await tap('Save 68 pipes');
    await app(() => [...document.querySelectorAll('.tt-sheet')].at(-1).querySelector('.is-close').click()); await wait(300);
    check('S11 Adjust keeps the difference and why', /68 pipes left/.test(await top()) && /-2 pipes|−2 pipes/.test(await top()), await top());
    await app(() => [...document.querySelectorAll('.tt-sheet')].at(-1).querySelectorAll('.dp-fill')[1].querySelector('button').click()); await wait(250);
    await shot('edit');
    await closeSheets();
});
await step('bill takes them out', async () => {
    await app(() => { const a = window.boreBillApp; a.saveToStorage('borebill_stock', [...a.loadFromStorage('borebill_stock', []), { id: 'op7', type: 'opening', date: '2026-12-01', casing1Ft: 2400, casing2Ft: 600, createdAt: '2026-12-01T01:00:00Z' }]); }); // 120 and 30 pipes were counted
    await newBill(); await dia('4.75"'); await wait(300);
    await typeInto('totalDepth', 300); await typeInto('pvc5Length', 40); await typeInto('pvc7Length', 20); await wait(300);
    check('B1 lines under 5" and 7"', (await line('pvc5')) === 'Stock 68 → 66 pipes' && (await line('casing1')) === 'Stock 120 → 119 pipes', [await line('pvc5'), await line('casing1')]);
    await app(() => document.getElementById('pvc5Card').scrollIntoView({ block: 'center' })); await wait(150); await shot('bill');
    await app(() => window.boreBillApp.openDrillPad('pvc5Length')); await wait(250);
    check('B2 the keypad box says it too', /Stock 68 → 66 pipes/.test(await top()), await top());
    await closeSheets();
    await typeInto('pvc5Length', 2000); await wait(200); check('B3 red when short', /32 pipes short/.test(await line('pvc5')), await line('pvc5'));
    await typeInto('pvc5Length', 40); await wait(200);
    await app(() => window.boreBillApp.saveCurrentBillToHistory()); await wait(900);
    await closeSheets();
    await app(() => window.boreBillApp.openStock()); await wait(400);
    const c = await cards();
    check('B4 Stock: 66 pipes, used 40 ft; not in Other items', /^Casing pipes 5" 1,320 ft · used 40 ft 66 pipes/.test(c[0]) && !/5"/.test(c[3]), c.slice(0, 4));
    await shot('stock');
    await tap('Pipe report'); const t = await top();
    check('B5 report by size', /5": 66/.test(t) && /bought 10 · used 2/.test(t) && /₹18,500/.test(t), t);
    await shot('report');
    await closeSheets();
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(300);
    check('B6 Home row', /Pipes 5"/.test(await app(() => document.getElementById('tab-home').innerText)));
});
await step('old counts carry over; two rigs', async () => {
    await app((day) => {
        const a = window.boreBillApp;
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ role: 'owner', userId: 'u1', name: 'Mani', rigs: [1, 2].map((i) => ({ id: `r${i}`, name: `Rig ${i}`, bill_prefix: `R${i}`, is_default: i === 1, active: true, archived: false, trial_ends_at: '2027-03-31T18:00:00Z' })) }));
        a.saveToStorage('borebill_stock', [{ id: 'old', type: 'item', kind: 'opening', key: '5" casing pipe', name: '5" Casing Pipe', unit: 'ft', qty: 500, day, note: '', rigId: 'r1', createdAt: 'x' }]);
    }, today);
    await wait(400); await p.reload({ waitUntil: 'networkidle0' }); await wait(1200);
    await app(() => window.boreBillApp.openStock({ rigId: 'r1' })); await wait(400);
    const c = await cards();
    check('O1 500 ft typed in Other items before (− the 40 ft bill) = 23 pipes', /^Casing pipes 5" 460 ft · used 40 ft 23 pipes/.test(c[0]), c.slice(0, 2));
    check('O2 Other items does not offer it twice', await tap('^Other items', '.sh-card') && await tap('Add stock') && !/5"/.test(await top()), await top());
    await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop().click()); await wait(200);
    const moved = await tap('Move to another rig');
    check('O3 move offers 5" pipes', moved && /5" pipe Rig 1 has 23/.test(await top()), await top());
    await type('mvN_i:5" casing pipe', 10); await type('mvTotal', 18500);
    check('O4 whole pipes in the value card', /10 pipes 5"/.test(await top()), await top());
    await shot('move');
    await tap('^Move to Rig 2');
    check('O5 moved', /5" pipes 23 to 13/.test(await top()) && /5" pipes 0 to 10/.test(await top()), await top());
    await shot('moved');
    await closeSheets();
});
await step('widths', async () => {
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(200);
        await app(() => window.boreBillApp.openPurchase({ rigId: 'r1', tab: 'pipes', size: 'pvc5' })); await wait(300);
        const out = await popupProblems(`w${w}`); check(`W${w} purchase fits`, !out.length, out);
        await shot(`w${w}`); await closeSheets();
    }
});
await finish();
