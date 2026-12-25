// Work details after a bill, in 3 steps (owner pick A "steps", 20 Dec 2026; answers 1A–5):
//   1 Hour meter now?  keypad; Start = last close; hours + ft/hr of NEW drilling; compressor warnings
//   2 Who worked today? everyone ticked (Present on the bill's day), operator among them, + Add
//   3 Bit and hammer: size − / +, bars, Change = the list, + Bit changed in this bore
//   Saved: Needs attention + "+ New Bill". Gate: work details before the next bill (Team & Rigs).
// Saved on the bill, never on the customer's bill; Bills → Reminders "N bills need work details".
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/work.e2e.mjs                                (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, clickId, step, freshCompany, finish } = await startHarness('work');
const pad = (n) => String(n).padStart(2, '0');
const d = new Date();
const T = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const top = () => app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return s ? { title: s.querySelector('h2')?.textContent, txt: s.innerText, checked: [...s.querySelectorAll('.wkp-chip input:checked')].map((i) => i.closest('.wkp-chip').innerText.split('\n')[0]), on: [...s.querySelectorAll('.wk-p.is-on strong')].map((x) => x.textContent) } : null; });
/** Type on the hour meter keypad (clears first). */
const meter = async (v) => {
    await app((v) => {
        const keys = [...document.querySelectorAll('.tt-sheet .wk-key')];
        const k = (t) => keys.length && [...document.querySelectorAll('.tt-sheet .wk-key')].find((b) => b.textContent === t).click();
        for (let i = 0; i < 12; i++) k('⌫');
        for (const ch of String(v)) k(ch);
    }, v);
    await wait(120);
};
const res = () => app(() => { const r = document.querySelector('.tt-sheet .wk-res'); return r ? { t: r.innerText.replace(/\s+/g, ' '), c: r.className, s: r.dataset.speed || '', bg: getComputedStyle(r).backgroundColor } : null; });
const next = async () => { await app(() => [...document.querySelectorAll('.tt-sheet .wk-next')].pop().click()); await wait(250); };
const btnText = (re) => app((src) => { const b = [...document.querySelectorAll('.tt-sheet .tt-btn')].find((x) => new RegExp(src).test(x.innerText)); if (b) b.click(); return !!b; }, re.source);
const closeAll = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));

await freshCompany();
await app((T) => {
    const a = window.boreBillApp;
    a.saveToStorage('borebill_workers', [
        { id: 'w1', name: 'Kumar', code: 'OP-001', type: 'operator', status: 'active', rigId: null, wages: [] },
        { id: 'w2', name: 'Selvam', code: 'OP-002', type: 'operator', status: 'active', rigId: null, wages: [] }
    ]);
    a.saveToStorage('borebill_tools', [
        { id: 'b1', tool: 'bit', size: '6.5', code: 'KB-1023', brand: 'Kingdream', status: 'active', purchasedOn: '2026-10-01', rigId: 'local' },
        { id: 'b2', tool: 'bit', size: '6.5', code: 'KB-1031', brand: 'Kingdream', status: 'active', purchasedOn: '2026-12-01', rigId: 'local' },
        { id: 'h1', tool: 'hammer', size: '6.5', brand: 'Mission', code: '7', status: 'active', purchasedOn: '2026-09-01', rigId: 'local' }
    ]);
    // An older bore with work details: close 1248.5, Selvam, bit KB-1031.
    const prev = { id: 'old1', billNo: 'SM-90', billDate: '2026-12-10', createdAt: '2026-12-10T10:00:00Z', custName: 'Old', snapshot: { docType: 'INVOICE', totalDepth: 300, grandTotal: 50000 }, payments: [],
        work: { v: 1, operatorId: 'w2', compStart: 1240, compEnd: 1248.5, hammerId: 'h1', bits: [{ toolId: 'b2', mm: null, atFt: null }], note: '' } };
    a.history = [prev];
    a.saveToStorage('borebill_history', a.history);
}, T);
await wait(400);

await step('W0 bill screen has no work form', async () => {
    const r = await app(() => ({ card: !!document.getElementById('workCard'), wk: document.querySelectorAll('#billEditorFormsContainer .wkp-card, #billEditorFormsContainer .wk-key').length }));
    check('W0 bill screen has no work form', !r.card && r.wk === 0, r);
});
await step('W1 save a final bill → "Add work details" under the share buttons', async () => {
    await app(() => { const a = window.boreBillApp; a.switchTab('tab-bill'); a.startNewBill({ fresh: true, quiet: true }); }); await wait(400);
    await typeInto('custName', 'Ravi'); await wait(200);
    await app(() => { const l = document.getElementById('custLocation') || document.querySelector('[id*="custLoc"]'); if (l) { l.value = 'Salem'; l.dispatchEvent(new Event('input', { bubbles: true })); } });
    await typeInto('totalDepth', 600); await wait(300);
    await clickId('openBillPreviewBtn'); await wait(700);
    await clickId('saveBillHistoryBtn'); await wait(1000);
    const r = await app(() => { const b = document.getElementById('workAfterSave'); return { shown: !!b && !b.hidden && b.offsetParent !== null, txt: b?.innerText || '', saved: window.boreBillApp.history.length }; });
    check('W1 save a final bill → "Add work details" under the share buttons', r.shown && /Add work details/.test(r.txt) && /Compressor hours · operator · bit · hammer/.test(r.txt) && r.saved === 2, r);
});
await step('W2 step 1: compressor picture, Hour meter now?, Started at 1,248.5', async () => {
    await app(() => document.getElementById('workAfterSave').click()); await wait(500);
    const s = await top();
    const r = await app(() => ({ art: !!document.querySelector('.tt-sheet .wk-comp svg'), keys: document.querySelectorAll('.tt-sheet .wk-key').length, big: document.querySelector('.tt-sheet .wk-big')?.textContent, head: !!document.querySelector('.tt-sheet .tt-head-save') }));
    check('W2 step 1: "Step 1 of 3", compressor art, keypad, Started at 1,248.5, 600 ft new drilling', s.title === 'Work details' && /Step 1 of 3/i.test(s.txt) && /Hour meter now\?/.test(s.txt) && /Started at 1,248\.5/.test(s.txt) && /600 ft new drilling/.test(s.txt)
        && r.art && r.keys === 12 && r.big === '0.0' && !r.head, { r, t: s.txt.slice(0, 300) });
    await p.screenshot({ path: `${OUT}/w2-step1.png` });
});
await step('W3 keypad 1254.5 → 6 hrs · 100 ft/hr; less than start → red, Next off', async () => {
    await meter('1254.5');
    let r = await res();
    check('W3a 600 ft in 6 hrs = 100 ft/hr', /6 hrs · 100 ft\/hr/.test(r?.t), r);
    // Only the colour changes (owner, 25 Dec 2026): 80 and more green, 60 to 79 orange, under 60 red
    const tones = []; for (const v of ['1256', '1256.1', '1258.5', '1258.7', '1254.5']) { await meter(v); const x = await res(); tones.push([x.t, x.s, x.bg]); }
    check('W3a2 80 green, 79 orange, 60 orange, 59 red, 100 green again; three colours, same words', tones.map((x) => x[1]).join() === 'good,slow,slow,low,good' && new Set(tones.map((x) => x[2])).size === 3 && tones.every((x) => /^[\d.]+ hrs · \d+ ft\/hr$/.test(x[0].trim())), tones);
    await meter('1240');
    r = await res();
    const dis = await app(() => document.querySelector('.tt-sheet .wk-next').disabled);
    check('W3b close below start: red warning, Next is off', /less than start/.test(r?.t) && /is-bad/.test(r?.c) && dis === true, { r, dis });
    await meter('1254.55'); // one decimal only → 1254.5
    const big = await app(() => document.querySelector('.tt-sheet .wk-big').textContent);
    check('W3c one decimal only', big === '1254.5', big);
    await next();
});
await step('W4 step 2: everyone ticked; + Add helper Raju; untick Kumar', async () => {
    let s = await top();
    const ops = await app(() => [...document.querySelectorAll('.tt-sheet .wk-chip')].map((c) => ({ n: c.textContent, on: c.classList.contains('is-on') })));
    check('W4a "Who worked today?": Kumar + Selvam ticked; operator = Kumar: Selvam drilled the last bore, they take turns (owner, 23 Dec 2026)', /Who worked today\?/.test(s.txt) && s.on.includes('Kumar') && s.on.includes('Selvam') && ops.find((o) => o.on)?.n === 'Kumar', { on: s.on, ops });
    await app(() => document.querySelector('.tt-sheet .wk-p.is-add').click()); await wait(250);
    const form = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { title: s.querySelector('h2')?.textContent, type: s.querySelector('input[name="sfTypenew"]:checked')?.value }; });
    check('W4b + Add opens the one "Add staff" form (Helper picked: the rig has operators)', form.title === 'Add staff' && form.type === 'helper', form);
    await app(() => { for (const [id, v] of [['sfNamenew', 'Raju'], ['sfPhonenew', '9876543210']]) { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.tt-btn.is-pri')].find((b) => /Add staff/.test(b.innerText)).click()); await wait(400);
    s = await top();
    check('W4c Raju added and ticked', s.title === 'Work details' && s.on.includes('Raju'), s.on);
    await app(() => [...document.querySelectorAll('.tt-sheet .wk-p')].find((b) => /Kumar/.test(b.innerText)).click()); await wait(120);
    s = await top();
    const nx = await app(() => document.querySelector('.tt-sheet .wk-next').innerText);
    check('W4d one tap unticks Kumar → "Next · 2 people"', !s.on.includes('Kumar') && /Next · 2 people/.test(nx), { on: s.on, nx });
    await p.screenshot({ path: `${OUT}/w4-team.png` });
    await next();
});
await step('W5 step 3: same bit and hammer; bit size; hammer feet; changed bit; save', async () => {
    let s = await top();
    const art = await app(() => document.querySelectorAll('.tt-sheet .wt-h svg').length);
    const bars = await app(() => ({ mm: [...document.querySelectorAll('.tt-sheet .is-bit .tp-mmbar small')].map((x) => x.textContent).join('-'), ham: document.querySelector('.tt-sheet .is-hammer .tp-bar i')?.style.width }));
    check('W5a Bit KB-1031 with the 165-158 bar, Hammer Mission "900 ft run, 9,100 ft left of 10,000", same as the last bore', /Bit and hammer/.test(s.txt) && /KB-1031/.test(s.txt) && /6\.5″ Mission No\. 7/.test(s.txt) && /Same as the last bore/.test(s.txt) && /900 ft run/.test(s.txt) && /9,100 ft left of 10,000/.test(s.txt) && bars.mm === '165-158' && bars.ham === '9%' && art >= 2,
        { art, bars, t: s.txt.slice(0, 400) });
    const mm0 = await app(() => document.querySelector('.tt-sheet input[aria-label="Bit size in mm"]')?.value);
    check('W5b bit size starts at 165 mm (new bit)', mm0 === '165', mm0);
    await app(() => document.querySelector('.tt-sheet [aria-label="Minus 0.5 mm"]').click()); await wait(80);
    const mm = await app(() => document.querySelector('.tt-sheet input[aria-label="Bit size in mm"]').value);
    check('W5c − makes it 164.5 mm', mm === '164.5', mm);
    await app(() => { const i = document.querySelector('.tt-sheet input[aria-label="Bit size in mm"]'); i.value = '160.5'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(80);
    let warn = await app(() => { const w = document.querySelector('.tt-sheet .wkp-mmwarn'); return w && !w.hidden ? w.textContent : ''; });
    check('W5d 160.5 mm: no warning', warn === '', warn);
    await app(() => document.querySelector('.tt-sheet [aria-label="Minus 0.5 mm"]').click()); await wait(80);
    warn = await app(() => { const w = document.querySelector('.tt-sheet .wkp-mmwarn'); return w && !w.hidden ? w.textContent : ''; });
    check('W5e 160 mm: "at your warning size (160 mm). You can keep using it."', /Bit is 160 mm: at your warning size \(160 mm\)\. You can keep using it\./.test(warn), warn);
    await app(() => document.querySelector('.tt-sheet [aria-label="Plus 0.5 mm"]').click()); await wait(80);
    await app(() => document.querySelector('.tt-sheet [aria-label="Plus 0.5 mm"]').click()); await wait(80);
    const pop = (re, sel) => app(([src, sel]) => { const x = [...document.querySelectorAll('.tt-sheet')].pop(); const b = [...x.querySelectorAll(sel)].find((y) => new RegExp(src).test(y.innerText || y.getAttribute('aria-label'))); if (b) b.click(); return !!b; }, [re.source, sel]);
    // The list: biggest first, the picked one marked
    await pop(/Change/, '.is-bit .wt-change'); await wait(250);
    const rows = await app(() => { const x = [...document.querySelectorAll('.tt-sheet')].pop(); return { h: x.querySelector('h2').textContent, r: [...x.querySelectorAll('.tp-row')].map((r) => `${r.querySelector('strong').textContent} ${r.querySelector('small').textContent}${r.classList.contains('is-on') ? ' *' : ''}`), bins: x.querySelectorAll('.tp-bin').length }; });
    check('W5f "Which bit?": biggest first (KB-1023 165 mm, then KB-1031 161 mm picked), a bin on each', rows.h === 'Which bit?' && rows.r.length === 2 && /^KB-1023 165 mm/.test(rows.r[0]) && /^KB-1031 161 mm · 900 ft run \*$/.test(rows.r[1]) && rows.bins === 2, rows);
    await p.screenshot({ path: `${OUT}/w5-whichbit.png` });
    await pop(/KB-1031/, '.tp-main'); await wait(200);
    // Bit changed: pick, type the depth, the parts bar gives each its feet
    await pop(/Bit changed in this bore/, '.wkp-link'); await wait(250);
    await pop(/KB-1023/, '.tp-main'); await wait(250);
    await btnText(/Save work details/); await wait(200);
    const ask = await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.tt-msg').textContent);
    check('W5f2 no depth typed → it asks, nothing saved', /type a depth between 0 and 600 ft/.test(ask), ask);
    await app(() => { const i = document.querySelector('.tt-sheet input[aria-label="Bit changed at feet"]'); i.value = '350'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(100);
    const parts = await app(() => [...document.querySelectorAll('.tt-sheet .wt-part')].map((x) => x.innerText.replace(/\s+/g, ' ')));
    check('W5f3 parts: KB-1031 0 to 350 = 350 ft, KB-1023 350 to 600 = 250 ft', parts.join('|') === 'KB-1031 0 to 350 350 ft|KB-1023 350 to 600 250 ft', parts);
    await app(() => document.querySelector('.tt-sheet .wk-link')?.click()); await wait(100); // + Note
    await app(() => { const i = document.getElementById('wkNote'); i.value = 'Water at 380 ft'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.screenshot({ path: `${OUT}/w5-tools.png` });
    await btnText(/Save work details/); await wait(600);
    const w = await app(() => window.boreBillApp.history.find((b) => b.custName === 'Ravi')?.work);
    check('W5g saved: Selvam + helper Raju (not Kumar), 1248.5 → 1254.5, bits KB-1031 161 then KB-1023 at 350 ft, hammer, note',
        w && w.operatorId === 'w2' && w.helperIds?.length === 1 && !w.helperIds.includes('w1') && w.compStart === 1248.5 && w.compEnd === 1254.5 && w.bits.length === 2 && w.bits[0].toolId === 'b2' && w.bits[0].mm === 161
        && w.bits[1].toolId === 'b1' && w.bits[1].mm === 165 && w.bits[1].atFt === 350 && w.hammerId === 'h1' && w.note === 'Water at 380 ft', w);
    const att = await app((T) => (window.boreBillApp.loadFromStorage('borebill_attendance', []) || []).filter((a) => a.date === T).map((a) => `${a.workerName}:${a.status}`).sort(), T);
    check('W5h team gets Present on the bill day (Selvam, Raju), not Kumar', att.length === 2 && att.every((x) => /:present$/.test(x)) && att.some((x) => /Selvam/.test(x)) && att.some((x) => /Raju/.test(x)), att);
    s = await top();
    const done = await app(() => ({ nb: !!document.querySelector('.tt-sheet .wk-newbill'), att: [...document.querySelectorAll('.tt-sheet .wk-att')].map((x) => x.innerText.replace(/\s+/g, ' ')) }));
    check('W5i saved screen: "Work details saved", 100 ft/hr, "+ New Bill", Compressor added row', /Work details saved/.test(s.txt) && /100 ft\/hr/.test(s.txt) && done.nb && done.att.some((x) => /Compressor added · 1,254\.5 hrs/.test(x)), { t: s.txt.slice(0, 300), done });
    const comp = await app(() => (window.boreBillApp.loadFromStorage('borebill_vehicles', []) || []).filter((v) => v.type === 'compressor'));
    const c = comp[0];
    check('W5j no compressor yet → one is added: 1,254.5 hrs from work details; air 250 / oil 500 / separator 1000', comp.length === 1 && c.hrs?.now === 1254.5 && c.hrs?.src === 'work' && c.service?.on
        && c.service.items.map((x) => `${x.key}:${x.every}`).join() === 'air:250,oil:500,separator:1000', c);
    await p.screenshot({ path: `${OUT}/w5-saved.png` });
    await btnText(/^Close$/); await wait(300);
    const after = await app(() => document.getElementById('workAfterSave')?.innerText.replace(/\s+/g, ' '));
    check('W5k card now shows Selvam · 6 hrs · 100 ft/hr · KB-1031 +1', /Selvam · 6 hrs · 100 ft\/hr · KB-1031 \+1/.test(after), after);
});
await step('W5x not on the customer bill', async () => {
    const t = await app(() => (document.getElementById('billReceiptPreviewWrapper')?.innerText || '') + JSON.stringify(window.boreBillApp.history.find((b) => b.custName === 'Ravi').snapshot));
    check('W5x not on the customer bill', !/Raju|KB-10|ft\/hr|hour meter/i.test(t));
});
await step('W6 re-bore with no new drilling: hours only, 0 ft/hr; Save work details', async () => {
    await app((T) => {
        const a = window.boreBillApp;
        a.history.unshift({ id: 'rb1', billNo: 'SM-102', billDate: T, createdAt: `${T}T23:58:00Z`, custName: 'Rebore', snapshot: { docType: 'INVOICE', drillingType: 'repair', totalDepth: 300, oldBoreDepth: 300, grandTotal: 8000 }, payments: [] });
        a.saveToStorage('borebill_history', a.history, []);
        a.openBillDetailModal('rb1');
    }, T); await wait(500);
    await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
    const s = await top();
    check('W6a Started at 1,254.5 (Ravi close); "No new drilling"', /Started at 1,254\.5/.test(s.txt) && /No new drilling/.test(s.txt), s.txt.slice(0, 300));
    await meter('1257');
    const r = await res();
    check('W6b 2.5 hrs · 0 ft/hr (no new drilling)', /2\.5 hrs · 0 ft\/hr \(no new drilling\)/.test(r?.t), r);
    await next(); await next();
    const yes = await btnText(/Save work details/); await wait(500);
    await btnText(/^Close$/); await wait(300);
    const row = await app(() => document.querySelector('#bdmWorkRow small')?.textContent);
    check('W6c "Save work details" → saved-bill row: 2.5 hrs · 0 ft/hr', yes && /2\.5 hrs · 0 ft\/hr/.test(row || ''), row);
    await app(() => window.boreBillApp.closeBillDetailModal?.()); await wait(300);
});
await step('W7 Bills → Reminders: bills without work details', async () => {
    await app((T) => {
        const a = window.boreBillApp;
        a.history.unshift({ id: 'nw1', billNo: 'SM-103', billDate: T, createdAt: `${T}T23:59:00Z`, custName: 'Need', snapshot: { docType: 'INVOICE', totalDepth: 400, grandTotal: 60000 }, payments: [] },
            { id: 'q1', billNo: 'Q-1', billDate: T, createdAt: `${T}T16:00:00Z`, custName: 'Quote', snapshot: { docType: 'QUOTATION', totalDepth: 400 }, payments: [] },
            { id: 'old2', billNo: 'SM-80', billDate: '2026-12-01', createdAt: '2026-12-01T10:00:00Z', custName: 'Before', snapshot: { docType: 'INVOICE', totalDepth: 400 }, payments: [] });
        a.saveToStorage('borebill_history', a.history, []);
        a.switchTab('tab-history');
    }, T); await wait(500);
    const c = await app(() => { const x = document.getElementById('workDueCard'); return { shown: !!x && !x.hidden, txt: x?.innerText.replace(/\s+/g, ' '), inBox: !!x?.closest('#remindersBox') }; });
    check('W7a "1 bill need(s) work details" (not quotations, not before 15 Dec), in Reminders', c.shown && /^🛠️\s*1 bill needs work details/.test(c.txt) && c.inBox, c);
    await app(() => document.getElementById('workDueCard').click()); await wait(400);
    const log = await top();
    check('W7b tap → Work log (owner 7-A): SM-103 under Needs details', log.title === 'Work log' && /Needs details \(1\)/.test(log.txt) && /SM-103/.test(log.txt) && !/SM-80/.test(log.txt), log.txt.slice(0, 200));
    await app(() => [...document.querySelectorAll('.tt-sheet .wl-row .tt-row')].find((b) => /SM-103/.test(b.innerText)).click()); await wait(400);
    const s = await top();
    check('W7b2 tap the bill → its work page on top', s.title === 'Work details' && /SM-103/.test(s.txt), s.txt.slice(0, 120));
    await meter('1261');
    await next(); await next();
    await btnText(/Save work details/); await wait(500);
    await btnText(/^Close$/); await wait(300);
    const hidden = await app(() => document.getElementById('workDueCard').hidden);
    check('W7c filled → card gone', hidden === true);
    const lg = await top();
    check('W7d Work log behind it now shows SM-103 Done', lg?.title === 'Work log' && /SM-103/.test(lg.txt) && /Done/.test(lg.txt), lg?.txt.slice(0, 200));
    await closeAll();
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(500);
    const tile = await app(() => [...document.querySelectorAll('.menu-tile')].find((t) => /Work log/.test(t.innerText))?.innerText.replace(/\s+/g, ' '));
    check('W7e Menu has a Work log tile', /Work log Every bore · operator, hours, bit/.test(tile || ''), tile);
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(300);
});
await step('W10 compressor warnings in step 1 → Compressor page; diesel 62 L/hr, change right there', async () => {
    // Air filter last done at 1,000 hrs (every 250) → over at 1,261; oil at 800 (every 500) → soon.
    await app((T) => {
        const a = window.boreBillApp;
        const list = a.loadFromStorage('borebill_vehicles', []) || [];
        const c = list.find((v) => v.type === 'compressor');
        c.service.items = c.service.items.map((x) => (x.key === 'air' ? { ...x, last: { at: 1000, on: T } } : x.key === 'oil' ? { ...x, last: { at: 800, on: T } } : x));
        a.saveToStorage('borebill_vehicles', list);
        a.history.unshift({ id: 'nw5', billNo: 'SM-105', billDate: T, createdAt: `${T}T23:59:40Z`, custName: 'Five', snapshot: { docType: 'INVOICE', totalDepth: 500 }, payments: [] });
        a.saveToStorage('borebill_history', a.history, []);
        a.openBillDetailModal('nw5');
    }, T); await wait(400);
    await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
    const w = await app(() => [...document.querySelectorAll('.tt-sheet .wk-warn')].map((x) => ({ t: x.innerText.replace(/\s+/g, ' '), c: x.className, art: !!x.querySelector('svg') })));
    check('W10a step 1 shows "Air filter 11 hrs over" (red) and "Oil + oil filter in 39 hrs" (amber) with the compressor picture',
        w.length === 2 && /Air filter 11 hrs over/.test(w[0].t) && /is-bad/.test(w[0].c) && /Oil \+ oil filter in 39 hrs/.test(w[1].t) && /is-warn/.test(w[1].c) && w.every((x) => x.art && /Details ›/.test(x.t)), w);
    // diesel of this bore: litres, rupees at the last price, tank left after it
    await app((T) => {
        const a = window.boreBillApp;
        const cash = a.loadFromStorage('borebill_cash', []) || [];
        cash.push({ id: 'dz1', type: 'diesel', date: T, litres: 100, rate: 91, amount: 9100, createdAt: `${T}T01:00:00Z` });
        a.saveToStorage('borebill_cash', cash);
    }, T);
    const typed = '1266.5'; await meter(typed); await wait(300);
    const dz = await app(() => document.querySelector('.tt-sheet .wk-diesel')?.innerText.replace(/\s+/g, ' ') || '');
    check('W10d diesel of this bore: litres, ₹, hrs × L/hr', /Diesel ≈ 341 L · ≈ ₹31,031/.test(dz) && /5\.5 hrs × 62 L\/hr × ₹91/.test(dz), { dz, typed });
    await p.screenshot({ path: `${OUT}/w10-diesel.png` });
    await app(() => document.querySelector('.tt-sheet .wk-warn').click()); await wait(400);
    let s = await top();
    const rows = await app(() => [...document.querySelectorAll('.tt-sheet .cp-svc')].map((x) => x.className.replace('cp-svc ', '')));
    check('W10b Compressor page: 1,261 hrs, 62 L diesel per hr, Air filter / Oil / Separator rows', s.title === 'Compressor' && /1,261 hrs/.test(s.txt) && /62 L/.test(s.txt) && /Air filter/.test(s.txt) && /Oil \+ oil filter/.test(s.txt) && /Separator/.test(s.txt)
        && rows.join() === 'is-over,is-soon,is-none' && /Mark serviced/.test(s.txt), { rows, t: s.txt.slice(0, 400) });
    await app(() => document.querySelector('.tt-sheet .cp-st.is-tap').click()); await wait(200);
    await app(() => { const i = document.getElementById('cpDph'); i.value = '55'; });
    await app(() => [...document.querySelectorAll('.tt-sheet .cp-dedit .tt-btn')][0].click()); await wait(300);
    const dph = await app(() => (window.boreBillApp.loadFromStorage('borebill_vehicles', []) || []).find((v) => v.type === 'compressor')?.dieselPerHr);
    s = await top();
    check('W10c diesel per hr changed to 55 right there', dph === 55 && /55 L/.test(s.txt), { dph });
    await p.screenshot({ path: `${OUT}/w10-compressor.png` });
    await closeAll();
    await app(() => window.boreBillApp.closeBillDetailModal?.()); await wait(200);
});
await step('W9 manager: adds new, views saved; edits only when the owner allows', async () => {
    await app(() => {
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u2', userName: 'Mani', companyId: 'c1', companyName: 'Co', role: 'manager', perms: {}, rigs: [], companies: [], invites: [], currentRigId: null, updatedAt: Date.now() }));
    });
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    const role = await app(() => JSON.parse(localStorage.getItem('drillrig_access_v1')).role);
    await app(() => { window.boreBillApp.brand.workEditManagers = false; window.boreBillApp.openBillDetailModal('nw1'); }); await wait(400);
    const go = await app(() => document.querySelector('#bdmWorkRow .sbv-work-go')?.textContent);
    await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
    const ro = await app(() => ({ note: !!document.querySelector('.tt-sheet .wkp-ro'), keys: document.querySelectorAll('.tt-sheet .wk-key').length, txt: [...document.querySelectorAll('.tt-sheet')].pop().innerText }));
    check('W9a manager, saved work: View only (no keypad)', role === 'manager' && go === 'View' && ro.note && ro.keys === 0 && /1,257 → 1,261/.test(ro.txt), { role, go, note: ro.note, keys: ro.keys, t: ro.txt.slice(0, 300) });
    await closeAll();
    await app(() => { window.boreBillApp.closeBillDetailModal?.(); window.boreBillApp.brand.workEditManagers = true; window.boreBillApp.openBillDetailModal('nw1'); }); await wait(400);
    await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
    const ed = await app(() => document.querySelectorAll('.tt-sheet .wk-key').length);
    check('W9b owner switched it on: manager can edit', ed === 12, ed);
    await closeAll();
    await app(() => { window.boreBillApp.closeBillDetailModal?.(); window.boreBillApp.brand.workEditManagers = false; });
    await app((T) => { const a = window.boreBillApp; a.history.unshift({ id: 'nw2', billNo: 'SM-104', billDate: T, createdAt: `${T}T23:59:50Z`, custName: 'New2', snapshot: { docType: 'INVOICE', totalDepth: 400 }, payments: [] }); a.openBillDetailModal('nw2'); }, T); await wait(400);
    await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
    const add = await app(() => ({ keys: document.querySelectorAll('.tt-sheet .wk-key').length, line: document.querySelector('.tt-sheet .wk-startline')?.innerText, lock: !!document.querySelector('.tt-sheet .wk-startline svg, .tt-sheet .wk-startline i'), tag: document.querySelector('.tt-sheet .wk-startline')?.tagName }));
    check('W9c manager can always add new work details', add.keys === 12, add);
    check('W9d manager: Start = last close, locked: "only the owner can change it" (owner 2-A)', /Started at 1,261 · only the owner can change it/.test(add.line || '') && add.lock && add.tag === 'P', add);
    await closeAll();
    await app(() => window.boreBillApp.closeBillDetailModal?.());
    await app(() => localStorage.removeItem('drillrig_access_v1'));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
});
await step('W11 gate: work details before the next bill (owner picks 3 + 4)', async () => {
    // Bills made after this phone got the gate count: SM-104 (no work details) is the last bill.
    // New Bill (nav) = startNewBill: the saved bill on the form closes, then the gate shows.
    await app(() => { window.__e2eNoWorkGate = false; window.boreBillApp.switchTab('tab-history'); }); await wait(2800);
    await app(() => window.boreBillApp.startNewBill({ fresh: true, quiet: true })); await wait(500);
    let s = await top();
    const why = await app(() => { const a = window.boreBillApp; return { inprog: a.isBillFormInProgress?.(), loaded: a.loadedHistoryBillId, from: localStorage.getItem('drillrig_workgate_from'), last: a.history.slice(0, 3).map((b) => `${b.billNo}:${b.createdAt}:${!!b.work}`) }; });
    check('W11a New Bill → "One thing first": last bill #SM-105 has no work details; Fill now + Skip this time (owner)', s?.title === 'One thing first' && /Fill the work details first/.test(s.txt) && /#SM-105/.test(s.txt) && /Fill now/.test(s.txt) && /Skip this time/.test(s.txt), { why, t: s?.txt.slice(0, 300) });
    await p.screenshot({ path: `${OUT}/w11-gate.png` });
    await app(() => document.querySelector('.tt-sheet .wg-later').click()); await wait(200);
    s = await top();
    check('W11b Skip this time → "If you skip" says what goes wrong first', /If you skip/.test(s.txt) && /Compressor hours stop here/.test(s.txt) && /Skip anyway/.test(s.txt), s.txt.slice(0, 400));
    await app(() => document.querySelector('.tt-sheet .wg-skip').click()); await wait(300);
    const tab = await app(() => ({ sheet: !!document.querySelector('.tt-sheet'), bill: document.getElementById('tab-bill')?.classList.contains('active') || !document.getElementById('tab-bill')?.hidden }));
    check('W11c Skip anyway → the new bill opens', !tab.sheet && tab.bill, tab);
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(200);
    await app(() => window.boreBillApp.switchTab('tab-bill')); await wait(400);
    check('W11d skipped bill does not stop again', !(await app(() => !!document.querySelector('.tt-sheet'))));
    // Owner: nobody can skip; a newer bill without work details
    await app((T) => { const a = window.boreBillApp; a.brand.workSkip = 'none'; a.history.unshift({ id: 'nw6', billNo: 'SM-106', billDate: T, createdAt: `${T}T23:59:55Z`, custName: 'Six', snapshot: { docType: 'INVOICE', totalDepth: 300 }, payments: [] }); a.saveToStorage('borebill_history', a.history, []); a.switchTab('tab-history'); }, T); await wait(300);
    await app(() => window.boreBillApp.switchTab('tab-bill')); await wait(400);
    s = await top();
    check('W11e "Nobody" can skip: no Skip button', s?.title === 'One thing first' && /#SM-106/.test(s.txt) && !/Skip this time/.test(s.txt), s?.txt.slice(0, 300));
    await app(() => document.querySelector('.tt-sheet .wg-fill').click()); await wait(400);
    s = await top();
    check('W11f Fill now → the steps for SM-106', s.title === 'Work details' && /SM-106/.test(s.txt) && /Step 1 of 3/i.test(s.txt), s.txt.slice(0, 200));
    await meter('1265'); await next(); await next();
    await btnText(/Save work details/); await wait(500);
    await app(() => document.querySelector('.tt-sheet .wk-newbill').click()); await wait(500);
    const nb = await app(() => ({ sheet: !!document.querySelector('.tt-sheet'), work: !!window.boreBillApp.history.find((b) => b.id === 'nw6')?.work }));
    check('W11g saved → "+ New Bill" goes on to the new bill, no gate', nb.work && !nb.sheet, nb);
    // Owner turns it off
    await app((T) => { const a = window.boreBillApp; a.brand.workGate = false; a.history.unshift({ id: 'nw7', billNo: 'SM-107', billDate: T, createdAt: `${T}T23:59:58Z`, custName: 'Seven', snapshot: { docType: 'INVOICE', totalDepth: 300 }, payments: [] }); a.switchTab('tab-history'); }, T); await wait(300);
    await app(() => window.boreBillApp.switchTab('tab-bill')); await wait(400);
    check('W11h owner turned it off: no gate', !(await app(() => !!document.querySelector('.tt-sheet'))));
    await app(() => { window.boreBillApp.brand.workGate = true; window.__e2eNoWorkGate = true; window.boreBillApp.switchTab('tab-history'); }); await wait(200);
});
await step('W12 work report like a bill (owner only): one bore + month', async () => {
    // A full bill: slabs, 7″ + 10″ pipes, collar, transport, ₹30,000 paid; work details filled.
    await app((T) => {
        const a = window.boreBillApp;
        a.history.unshift({ id: 'rp1', billNo: 'SM-201', billDate: T, createdAt: `${T}T23:59:59Z`, custName: 'Murugan', custPhone: '9842123456', custLocation: 'Pallipalayam',
            snapshot: { docType: 'INVOICE', drillingType: 'new', boreDia: '6.5"', totalDepth: 400,
                slabDetails: [{ slabIndex: 0, range: '0-300 ft', depth: 300, rate: 85, cost: 25500 }, { slabIndex: 1, range: '301-400 ft', depth: 100, rate: 95, cost: 9500 }],
                drillingCost: 35000, pvc7Length: 40, pvc7Rate: 380, pvc7Cost: 15200, pvc10Length: 20, pvc10Rate: 650, pvc10Cost: 13000, collarCapCost: 1200, transportSurveyCost: 2000, grossSubtotal: 66400, grandTotal: 66400, advancePaidAmount: 30000 },
            payments: [{ id: 'p1', date: T, amount: 30000, mode: 'Cash' }],
            work: { v: 1, operatorId: 'w1', helperIds: ['w2'], compStart: 1300, compEnd: 1306.5, hammerId: 'h1', bits: [{ toolId: 'b1', mm: 161.5, atFt: null }], note: '' } });
        a.saveToStorage('borebill_history', a.history, []);
    }, T); await wait(300);
    // Saved screen → Work report
    await app(() => window.boreBillApp.openBillDetailModal('rp1')); await wait(400);
    await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
    await next(); await next(); await btnText(/Save work details/); await wait(500);
    const has = await app(() => !!document.querySelector('.tt-sheet .wk-report'));
    check('W12a owner: Saved screen has "Work report"', has, has);
    await app(() => document.querySelector('.tt-sheet .wk-report').click()); await wait(700);
    const r = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); const pp = s.querySelector('.wr-paper'); return { title: s.querySelector('h2')?.textContent, paper: pp?.innerText || '', w: pp?.offsetWidth, acts: [...s.querySelectorAll('.wr-act')].map((x) => x.innerText.trim()), fit: s.querySelector('.wr-frame').getBoundingClientRect().right <= s.getBoundingClientRect().right + 1 }; });
    check('W12b one-bore report: bill no, customer, depth, pipes, bill amount, paid, balance', r.title === 'Work report' && /#SM-201 · Final Bill/.test(r.paper) && /Murugan/.test(r.paper) && /Pallipalayam/.test(r.paper)
        && /400 ft/.test(r.paper) && /40 ft · 2 pipes/.test(r.paper) && /20 ft · 1 pipe/.test(r.paper) && /₹66,400/.test(r.paper) && /₹30,000/.test(r.paper) && /Balance to collect\s*₹36,400/.test(r.paper), r.paper.slice(0, 900));
    check('W12c job / work details: hour meter, 6.5 hrs, diesel 55 L/hr ≈ 358 L, bit, hammer, team', /1,300 → 1,306\.5/.test(r.paper) && /6\.5 hrs/.test(r.paper) && /× 55 L\/hr\s*≈ 358 L/.test(r.paper) && /Bit KB-1023/.test(r.paper) && /Hammer 6\.5″ Mission No\. 7/.test(r.paper) && /Kumar \(operator\), Selvam/.test(r.paper), r.paper.slice(600, 1600));
    check('W12d PDF · Print · WhatsApp · Picture; paper fits the phone', r.acts.join('|') === 'PDF|Print|WhatsApp|Picture' && r.w === 560 && r.fit, { acts: r.acts, w: r.w, fit: r.fit });
    await p.screenshot({ path: `${OUT}/w12-bore-report.png` });
    // Picture: html2canvas makes it (share / download), no error message
    const pic = await app(async () => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); const had = typeof html2canvas !== 'undefined'; s.querySelector('.wr-act.is-pic').click(); await new Promise((r) => setTimeout(r, 2500)); const m = s.querySelector('.tt-msg'); return { had, err: m && !m.hidden ? m.textContent : '' }; });
    check('W12e Picture makes the picture without an error', !pic.had || !pic.err, pic);
    await closeAll();
    await app(() => window.boreBillApp.closeBillDetailModal?.()); await wait(200);
    // Work log: Month report + each bore's Report
    await app(() => [...document.querySelectorAll('.menu-tile')].find((t) => /Work log/.test(t.innerText))?.click()); await wait(500);
    await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); [...s.querySelectorAll('.tt-seg label')].find((l) => /This month/.test(l.innerText))?.click(); }); await wait(300);
    const wl = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { month: !!s.querySelector('.wl-month'), reps: s.querySelectorAll('.wl-rep').length }; });
    check('W12f Work log: "Month report" on top, "Report" on done bores', wl.month && wl.reps >= 1, wl);
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.wl-month').click()); await wait(700);
    const m = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); const pp = s.querySelector('.wr-paper'); return { title: s.querySelector('h2')?.textContent, month: s.querySelector('.wr-mname')?.textContent, paper: pp?.innerText || '', w: pp?.offsetWidth }; });
    const mon = new Date().toLocaleString('en-GB', { month: 'long', year: 'numeric' });
    check('W12g month report: this month, table with bill no + depth + pipes + amount + balance, totals', m.title === 'Month report' && m.month === mon && m.w === 980 && /#SM-201/.test(m.paper) && /40 \/ 20/.test(m.paper) && /₹36,400/.test(m.paper) && /Total · \d+ bores?/.test(m.paper) && /Pipes used/i.test(m.paper) && /Operators/i.test(m.paper) && /\bBits\b/i.test(m.paper) && /\bHammers\b/i.test(m.paper) && !/Bits (&|and) hammers/i.test(m.paper), { title: m.title, month: m.month, w: m.w, t: m.paper.slice(0, 900) });
    await p.screenshot({ path: `${OUT}/w12-month-report.png` });
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.wr-prev').click()); await wait(400);
    const prev = await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.wr-mname')?.textContent);
    check('W12h ‹ goes to the month before', prev && prev !== mon, prev);
    await closeAll();
    // Manager: no report buttons
    await app(() => localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u2', userName: 'Mani', companyId: 'c1', companyName: 'Co', role: 'manager', perms: {}, rigs: [], companies: [], invites: [], currentRigId: null, updatedAt: Date.now() })));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    await app(() => [...document.querySelectorAll('.menu-tile')].find((t) => /Work log/.test(t.innerText))?.click()); await wait(500);
    await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); [...(s?.querySelectorAll('.tt-seg label') || [])].find((l) => /This month/.test(l.innerText))?.click(); }); await wait(300);
    const mg = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { open: !!s, month: !!s?.querySelector('.wl-month'), reps: s?.querySelectorAll('.wl-rep').length ?? 0 }; });
    check('W12i manager: no Month report, no Report buttons (owner only)', mg.open && !mg.month && mg.reps === 0, mg);
    await closeAll();
    await app(() => localStorage.removeItem('drillrig_access_v1'));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
});
await step('W8 phone widths: every step fits', async () => {
    for (const width of [360, 430]) {
        await p.setViewport({ width, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(200);
        await app(() => window.boreBillApp.openBillDetailModal('nw7')); await wait(400);
        await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
        const bad = [];
        for (let i = 1; i <= 3; i++) {
            const over = await app(() => { const s = document.querySelector('.tt-sheet.is-wk'); return [...s.querySelectorAll('.tt-body *')].filter((e) => e.getBoundingClientRect().right > s.getBoundingClientRect().right + 1).map((e) => e.className).slice(0, 3); });
            if (over.length) bad.push({ i, over });
            if (width === 360) await p.screenshot({ path: `${OUT}/w8-360-step${i}.png` });
            if (i < 3) await next();
        }
        check(`W8 ${width}px: steps 1–3 fit`, bad.length === 0, bad);
        await closeAll();
        await app(() => window.boreBillApp.closeBillDetailModal?.()); await wait(200);
    }
});
await finish();
