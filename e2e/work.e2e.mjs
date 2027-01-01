// Work details after a bill: one page, ready to save (canvas "Work details after a bore", owner 25 Dec 2026):
//   the hour meter is the only thing to type; people, bit and hammer of last time are there, Change opens one page each.
//   Saved: what it earned, the bore in numbers, the rest behind "More about this bore", "New bill". Before a new bill: the last bore opens; the first time a question.
// Saved on the bill, never on the customer's bill; Bills → Reminders "N bills need work details".
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/work.e2e.mjs                                (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, clickId, step, freshCompany, finish, popupProblems } = await startHarness('work');
const pad = (n) => String(n).padStart(2, '0');
const d = new Date();
const T = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const top = () => app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return s ? { title: s.querySelector('h2')?.textContent, txt: s.innerText, checked: [...s.querySelectorAll('.wkp-chip input:checked')].map((i) => i.closest('.wkp-chip').innerText.split('\n')[0]), on: [...s.querySelectorAll('.wk-p.is-on strong')].map((x) => x.textContent) } : null; });
/** Type the hour meter ("wkStart" = the reading before the bore). */
const meter = async (v, id = 'wkClose') => {
    await app(([v, id]) => { const i = document.getElementById(id); i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); }, [v, id]);
    await wait(60);
};
/** The row of the page: people | bit | hammer. */
const row = (k) => app((k) => document.querySelector(`.tt-sheet.is-wk .wk-known .is-${k}`)?.innerText.replace(/\s+/g, ' ') || '', k);
const change = async (k) => { await app((k) => document.querySelector(`.tt-sheet.is-wk .wk-known .is-${k} .wk-chg`).click(), k); await wait(250); };
const done = async () => { await app(() => document.querySelector('.tt-sheet.is-wk .wk-ok').click()); await wait(200); };
const save = async () => { const ok = await app(() => { const b = document.querySelector('.tt-sheet.is-wk .wk-save'); b?.click(); return !!b && !b.disabled; }); await wait(500); return ok; };
const res = () => app(() => { const r = document.querySelector('.tt-sheet .wk-res'); return r ? { t: r.innerText.replace(/\s+/g, ' '), c: r.className, s: r.dataset.speed || '', bg: getComputedStyle(r).backgroundColor } : null; });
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
await step('W2 the page: hour meter asked, the rest is there already', async () => {
    await app(() => document.getElementById('workAfterSave').click()); await wait(500);
    const s = await top();
    const r = await app(() => ({ art: !!document.querySelector('.tt-sheet .wk-comp svg'), boxes: document.querySelectorAll('.tt-sheet .wk-meter').length, v: document.getElementById('wkClose')?.value, focus: document.activeElement?.id, save: document.querySelector('.tt-sheet .wk-save')?.innerText.trim() }));
    check('W2a one box "Hour meter now", "It was 1,248.5 before this bore"; no keyboard by itself; no steps', s.title === 'Work details' && /Hour meter now/.test(s.txt) && /It was 1,248\.5 before this bore/.test(s.txt) && !/Step \d/i.test(s.txt)
        && r.art && r.boxes === 1 && r.v === '' && r.focus !== 'wkClose' && r.save === 'Save without the hour meter', { r, t: s.txt.slice(0, 400) });
    const rows = [await row('people'), await row('bit'), await row('hammer')];
    check('W2b ready: Kumar (Selvam drilled last, they take turns), bit KB-1031 165 mm, hammer Mission, same as last time', rows[0] === 'Kumar Next turn, Selvam drilled the last bore Change' && rows[1] === 'Bit KB-1031, 165 mm Same bit as last time Change' && rows[2] === 'Hammer Mission No. 7 Same hammer as last time Change', rows);
    await p.screenshot({ path: `${OUT}/w2-page.png` });
});
await step('W3 1254.5 → 6 hours, 100 ft an hour; less than before → red, Save off', async () => {
    await meter('1254.5');
    let r = await res();
    check('W3a 600 ft in 6 hrs = 100 ft/hr; the button says Save', /^6 hours, 100 ft an hour/.test(r?.t) && (await app(() => document.querySelector('.tt-sheet .wk-save').innerText.trim())) === 'Save', r);
    // Only the colour changes (owner, 25 Dec 2026): 80 and more green, 60 to 79 orange, under 60 red
    const tones = []; for (const v of ['1256', '1256.1', '1258.5', '1258.7', '1254.5']) { await meter(v); const x = await res(); tones.push([x.t, x.s, x.bg]); }
    check('W3a2 80 green, 79 orange, 60 orange, 59 red, 100 green again; three colours, same words', tones.map((x) => x[1]).join() === 'good,slow,slow,low,good' && new Set(tones.map((x) => x[2])).size === 3 && tones.every((x) => /^[\d.]+ hours, \d+ ft an hour$/.test(x[0].trim())), tones);
    await meter('1240');
    r = await res();
    const dis = await app(() => document.querySelector('.tt-sheet .wk-save').disabled);
    check('W3b less than before: red, Save is off', /Less than before this bore/.test(r?.t) && /is-bad/.test(r?.c) && dis === true, { r, dis });
    await meter('1,254.55'); // copied with a comma, one decimal only → 1254.5
    const v = await app(() => document.getElementById('wkClose').value);
    check('W3c comma out, one decimal only', v === '1254.5', v);
    // The owner may correct the reading before the bore
    await app(() => document.querySelector('.tt-sheet button.wk-startline').click()); await wait(150);
    const two = await app(() => [document.getElementById('wkStart')?.value, document.getElementById('wkClose')?.value, document.activeElement?.id]);
    await meter('1244.5', 'wkStart'); const ten = await res(); await meter('1248.5', 'wkStart');
    check('W3d owner: tap the line, both boxes; 1244.5 → 10 hrs', two.join() === '1248.5,1254.5,wkStart' && /^10 hours, 60 ft an hour/.test(ten?.t), { two, ten });
});
await step('W4 only the operator is chosen; + Add operator', async () => {
    await change('people');
    let s = await top();
    const o = await app(() => [...document.querySelectorAll('.tt-sheet .wk-op')].map((c) => `${c.querySelector('strong').textContent}:${c.getAttribute('aria-checked')}:${c.querySelector('small').textContent}`));
    check('W4a operators only, each with their feet of the month: Kumar picked; no helper, no other workers, no word of attendance', o.length === 3 && /^Kumar:true:/.test(o[0]) && /^Selvam:false:300 ft this month/.test(o[1]) && o[2] === 'Both:false:Kumar and Selvam drilled this bore' && /Who was the operator\?/.test(s.txt) && !/Present|ttendance|else worked/.test(s.txt) && !(await app(() => document.querySelector('.tt-sheet .wk-p'))), { o, t: s.txt });
    await p.screenshot({ path: `${OUT}/w4-operator.png` });
    await app(() => [...document.querySelectorAll('.tt-sheet .wk-op')][1].click()); await wait(250);
    let r = await row('people'); const m = await app(() => document.getElementById('wkClose').value);
    check('W4b one tap picks Selvam and goes back; the hour meter is kept', r === 'Selvam Drilled the last bore too Change' && m === '1254.5', { r, m });
    await change('people');
    await app(() => document.querySelector('.tt-sheet .wk-noop').click()); await wait(250);
    r = await row('people');
    check('W4c None of them: "Operator, Nobody chosen"', /^Operator Nobody chosen Choose$/.test(r), r);
    await change('people');
    check('W4c2 nobody picked: no "None of them"', await app(() => !document.querySelector('.tt-sheet .wk-noop') && !document.querySelector('.wk-op.is-on')));
    await app(() => document.querySelector('.tt-sheet .wk-addop').click()); await wait(250);
    const form = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { title: s.querySelector('h2')?.textContent, type: s.querySelector('input[name="sfTypenew"]:checked')?.value }; });
    check('W4d Add operator opens the one "Add staff" form, Operator picked', form.title === 'Add staff' && form.type === 'operator', form);
    await app(() => { for (const [id, v] of [['sfNamenew', 'Raju'], ['sfPhonenew', '9876543210']]) { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.tt-btn.is-pri')].find((b) => /Add staff/.test(b.innerText)).click()); await wait(400);
    r = await row('people');
    check('W4e Raju added, picked, back on the page', r === 'Raju Selvam drilled the last bore Change' && (await top()).title === 'Work details', r);
    await change('people'); await app(() => [...document.querySelectorAll('.tt-sheet .wk-op')].find((b) => /Selvam/.test(b.innerText)).click()); await wait(250);
});
await step('W5 bit and hammer each on its own page; bit size; changed bit; save', async () => {
    await change('hammer');
    let s = await top();
    const ham = await app(() => ({ w: document.querySelector('.tt-sheet .is-hammer .tp-bar i')?.style.width, bit: !!document.querySelector('.tt-sheet .wk-tool.is-bit') }));
    check('W5a the hammer alone: "900 ft run, 9,100 ft left of 10,000", same as the last bore', /Mission No\. 7/.test(s.txt) && /Same as the last bore/.test(s.txt) && /900 ft run/.test(s.txt) && /9,100 ft left of 10,000/.test(s.txt) && ham.w === '9%' && !ham.bit, { ham, t: s.txt.slice(0, 400) });
    await app(() => window.history.back()); await wait(300);
    check('W5a1 phone Back goes to the page, not out of it', /^Selvam Drilled the last bore too/.test(await row('people')));
    await change('bit');
    s = await top();
    const bars = await app(() => ({ mm: [...document.querySelectorAll('.tt-sheet .is-bit .tp-mmbar small')].map((x) => x.textContent).join('-'), ham: !!document.querySelector('.tt-sheet .wk-tool.is-hammer') }));
    check('W5a2 the bit alone: KB-1031 with the 165-158 bar', /KB-1031/.test(s.txt) && bars.mm === '165-158' && !bars.ham, { bars, t: s.txt.slice(0, 300) });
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
    await app(() => document.querySelector('.tt-sheet .wk-ok').click()); await wait(200);
    const ask = await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.tt-msg').textContent);
    check('W5f2 no depth typed → Done asks for it', /type a depth between 0 and 600 ft/.test(ask), ask);
    await app(() => { const i = document.querySelector('.tt-sheet input[aria-label="Bit changed at feet"]'); i.value = '350'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(100);
    const parts = await app(() => [...document.querySelectorAll('.tt-sheet .wt-part')].map((x) => x.innerText.replace(/\s+/g, ' ')));
    check('W5f3 parts: KB-1031 0 to 350 = 350 ft, KB-1023 350 to 600 = 250 ft', parts.join('|') === 'KB-1031 0 to 350 350 ft|KB-1023 350 to 600 250 ft', parts);
    await p.screenshot({ path: `${OUT}/w5-tools.png` });
    await done();
    check('W5f4 the page says "2 bits in this bore"', /^2 bits in this bore/.test(await row('bit')), await row('bit'));
    await app(() => document.querySelector('.tt-sheet .wk-link')?.click()); await wait(100); // + Note
    await app(() => { const i = document.getElementById('wkNote'); i.value = 'Water at 380 ft'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await save();
    const w = await app(() => window.boreBillApp.history.find((b) => b.custName === 'Ravi')?.work);
    check('W5g saved: Selvam alone, no other workers, 1248.5 → 1254.5, bits KB-1031 161 then KB-1023 at 350 ft, hammer, note',
        w && w.operatorId === 'w2' && !w.helperIds && w.compStart === 1248.5 && w.compEnd === 1254.5 && w.bits.length === 2 && w.bits[0].toolId === 'b2' && w.bits[0].mm === 161
        && w.bits[1].toolId === 'b1' && w.bits[1].mm === 165 && w.bits[1].atFt === 350 && w.hammerId === 'h1' && w.note === 'Water at 380 ft', w);
    const att = await app((T) => (window.boreBillApp.loadFromStorage('borebill_attendance', []) || []).filter((a) => a.date === T).map((a) => `${a.workerName}:${a.status}`).sort(), T);
    check('W5h attendance is not touched: it is marked in Staff (owner, 25 Dec 2026)', att.length === 0, att);
    s = await top();
    await app(() => { for (const d of document.querySelectorAll('.tt-sheet details.wk-more')) d.open = true; }); await wait(80);
    const end = await app(() => ({ tiles: [...document.querySelectorAll('.tt-sheet .wk-tile')].map((x) => x.innerText.replace(/\s+/g, ' ')), facts: document.querySelector('.tt-sheet .wk-facts')?.innerText.replace(/\s+/g, ' ') || '', nb: !!document.querySelector('.tt-sheet .wk-newbill'), att: [...document.querySelectorAll('.tt-sheet .wk-att')].map((x) => x.innerText.replace(/\s+/g, ' ')) }));
    check('W5i2 what the bore earned, counted with its hours: once, with a tap to the whole of it', await app(() => { const l = document.querySelectorAll('#profitAfterWork'); return l.length === 1 && /(earned|lost) about\s+₹[\d,]+[\s\S]*Counted with 6 compressor hours\. Only you see this/.test(l[0].innerText) && l[0].getBoundingClientRect().height >= 44; }), await app(() => document.getElementById('profitAfterWork')?.innerText || 'none'));
    check('W5i saved: 100 ft per hour, 6 hrs, 372 L; the bit, the operator, no Present; "New bill", Compressor added row', /Work details saved/.test(s.txt) && end.tiles.join('|') === '6 hrs compressor|100 ft an hour|372 L diesel, about' && /Bit 165 mm A message comes at 160 mm/.test(end.facts) && /Selvam 900 ft this month/.test(end.facts) && !/Present/.test(s.txt)
        && end.nb && /New bill/.test(s.txt) && end.att.some((x) => /Compressor added · 1,254\.5 hrs/.test(x)), { t: s.txt.slice(0, 300), end });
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
await step('W6 re-bore with no new drilling: hours only', async () => {
    await app((T) => {
        const a = window.boreBillApp;
        a.history.unshift({ id: 'rb1', billNo: 'SM-102', billDate: T, createdAt: `${T}T23:58:00Z`, custName: 'Rebore', snapshot: { docType: 'INVOICE', drillingType: 'repair', totalDepth: 300, oldBoreDepth: 300, grandTotal: 8000 }, payments: [] });
        a.saveToStorage('borebill_history', a.history, []);
        a.openBillDetailModal('rb1');
    }, T); await wait(500);
    await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
    const s = await top();
    check('W6a It was 1,254.5 (Ravi close); "No new drilling"', /It was 1,254\.5 before/.test(s.txt) && /No new drilling/.test(s.txt), s.txt.slice(0, 300));
    await meter('1257');
    const r = await res();
    check('W6b 2.5 hours, no new drilling', /^2\.5 hours, no new drilling/.test(r?.t), r);
    const yes = await save();
    await btnText(/^Close$/); await wait(300);
    const row = await app(() => document.querySelector('#bdmWorkRow small')?.textContent);
    check('W6c Save → saved-bill row: 2.5 hrs · 0 ft/hr', yes && /2\.5 hrs · 0 ft\/hr/.test(row || ''), row);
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
    check('W7b tap → Work log (owner 7-A): 1 bore waits, SM-103 is there', log.title === 'Work log' && /1 bore waits for details\s+Need/.test(log.txt), log.txt.slice(0, 200));
    await app(() => [...document.querySelectorAll('.tt-sheet .wl-row')].find((b) => b.dataset.bill === 'SM-103').click()); await wait(400);
    const s = await top();
    check('W7b2 tap the bill → its work page on top', s.title === 'Work details' && /SM-103/.test(s.txt), s.txt.slice(0, 120));
    await meter('1261');
    await save();
    await btnText(/^Close$/); await wait(300);
    const hidden = await app(() => document.getElementById('workDueCard').hidden);
    check('W7c filled → card gone', hidden === true);
    const lg = await top();
    check('W7d Work log behind it: nothing waits, SM-103 with its feet an hour', lg?.title === 'Work log' && /Need/.test(lg.txt) && /100 ft\/hr/.test(lg.txt) && !/waits? for details/.test(lg.txt), lg?.txt.slice(0, 200));
    await closeAll();
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(500);
    const tile = await app(() => [...document.querySelectorAll('.menu-tile')].find((t) => /Work log/.test(t.innerText))?.innerText.replace(/\s+/g, ' '));
    check('W7e Menu has a Work log tile', /Work log Every bore · operator, hours, bit/.test(tile || ''), tile);
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(300);
});
await step('W10 compressor warnings on the page → Compressor page; diesel 62 L/hr, change right there', async () => {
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
    check('W10a the page shows "Air filter 11 hrs over" (red) and "Oil + oil filter in 39 hrs" (amber) with the compressor picture',
        w.length === 2 && /Air filter 11 hrs over/.test(w[0].t) && /is-bad/.test(w[0].c) && /Oil \+ oil filter in 39 hrs/.test(w[1].t) && /is-warn/.test(w[1].c) && w.every((x) => x.art && /Details ›/.test(x.t)), w);
    // diesel of this bore: litres, rupees at the last price, tank left after it
    await app((T) => {
        const a = window.boreBillApp;
        const cash = a.loadFromStorage('borebill_cash', []) || [];
        cash.push({ id: 'dz1', type: 'diesel', date: T, litres: 100, rate: 91, amount: 9100, createdAt: `${T}T01:00:00Z` });
        a.saveToStorage('borebill_cash', cash);
    }, T);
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
    await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); s.querySelector('.is-close').click(); }); await wait(300);
    await meter('1266.5'); await save();
    await app(() => { for (const d of document.querySelectorAll('.tt-sheet details.wk-more')) d.open = true; }); await wait(80);
    const t = await app(() => ({ tiles: [...document.querySelectorAll('.tt-sheet .wk-tile')].map((x) => x.innerText.replace(/\s+/g, ' ')), facts: document.querySelector('.tt-sheet .wk-facts')?.innerText.replace(/\s+/g, ' ') || '' }));
    check('W10d saved: 91 ft per hour, 5.5 hrs, 303 L at 55 L/hr, ₹27,573; faster than the usual 70', t.tiles.join('|') === '5.5 hrs compressor|91 ft an hour|303 L diesel, about' && /Faster than usual Your usual is 70 ft per hour/.test(t.facts), t);
    await p.screenshot({ path: `${OUT}/w10-saved.png` });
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
    const ro = await app(() => ({ note: !!document.querySelector('.tt-sheet .wkp-ro'), keys: document.querySelectorAll('.tt-sheet .wk-meter').length, txt: [...document.querySelectorAll('.tt-sheet')].pop().innerText }));
    check('W9a manager, saved work: View only (nothing to type)', role === 'manager' && go === 'View' && ro.note && ro.keys === 0 && /1,257 → 1,261/.test(ro.txt), { role, go, note: ro.note, keys: ro.keys, t: ro.txt.slice(0, 300) });
    await closeAll();
    await app(() => { window.boreBillApp.closeBillDetailModal?.(); window.boreBillApp.brand.workEditManagers = true; window.boreBillApp.openBillDetailModal('nw1'); }); await wait(400);
    await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
    const ed = await app(() => document.querySelectorAll('.tt-sheet .wk-meter').length);
    check('W9b owner switched it on: manager can edit', ed === 1, ed);
    await closeAll();
    await app(() => { window.boreBillApp.closeBillDetailModal?.(); window.boreBillApp.brand.workEditManagers = false; });
    await app((T) => { const a = window.boreBillApp; a.history.unshift({ id: 'nw2', billNo: 'SM-104', billDate: T, createdAt: `${T}T23:59:50Z`, custName: 'New2', snapshot: { docType: 'INVOICE', totalDepth: 400 }, payments: [] }); a.openBillDetailModal('nw2'); }, T); await wait(400);
    await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
    const add = await app(() => ({ keys: document.querySelectorAll('.tt-sheet .wk-meter').length, line: document.querySelector('.tt-sheet .wk-startline')?.innerText, lock: !!document.querySelector('.tt-sheet .wk-startline svg, .tt-sheet .wk-startline i'), tag: document.querySelector('.tt-sheet .wk-startline')?.tagName }));
    check('W9c manager can always add new work details', add.keys === 1, add);
    check('W9d manager: Start = last close, locked: "only the owner can change it" (owner 2-A)', /It was 1,266\.5 before this bore\. Only the owner can change it/.test(add.line || '') && add.lock && add.tag === 'P', add);
    await closeAll();
    await app(() => window.boreBillApp.closeBillDetailModal?.());
    await app(() => localStorage.removeItem('drillrig_access_v1'));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
});
await step('W11 gate: work details before the next bill (owner picks 3 + 4)', async () => {
    // Bills made after this phone got the gate count: SM-104 (no work details) is the last bill.
    // New Bill (nav) = startNewBill: the saved bill on the form closes, then the gate shows.
    await app(() => { window.__e2eNoWorkGate = false; delete window.boreBillApp.history.find((b) => b.id === 'nw5').work; window.boreBillApp.switchTab('tab-history'); }); await wait(2800);
    await app(() => window.boreBillApp.startNewBill({ fresh: true, quiet: true })); await wait(500);
    let s = await top();
    const why = await app(() => { const a = window.boreBillApp; return { inprog: a.isBillFormInProgress?.(), loaded: a.loadedHistoryBillId, from: localStorage.getItem('drillrig_workgate_from'), last: a.history.slice(0, 3).map((b) => `${b.billNo}:${b.createdAt}:${!!b.work}`) }; });
    check('W11a New Bill → "Last bore: 500 ft", #SM-105, ready to save; Skip this time (owner)', s?.title === 'Last bore: 500 ft' && /#SM-105 · Five · \d+ \w+ \d{4}/.test(s.txt) && /Hour meter now/.test(s.txt) && /Skip this time/.test(s.txt), { why, t: s?.txt.slice(0, 300) });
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
    check('W11e "Nobody" can skip: no Skip button', s?.title === 'Last bore: 300 ft' && /#SM-106/.test(s.txt) && !/Skip this time/.test(s.txt), s?.txt.slice(0, 300));
    await app(() => document.querySelector('.tt-sheet .is-close').click()); await wait(300);
    check('W11f closed with nothing saved: back on Bills, the new bill still waits', await app(() => document.querySelector('.b-nav-item.active')?.dataset.tab === 'tab-history'));
    await app(() => window.boreBillApp.switchTab('tab-bill')); await wait(400);
    await meter('1270'); await save();
    await app(() => document.querySelector('.tt-sheet .wk-newbill').click()); await wait(500);
    const nb = await app(() => ({ sheet: !!document.querySelector('.tt-sheet'), work: !!window.boreBillApp.history.find((b) => b.id === 'nw6')?.work }));
    check('W11g saved → "New bill" goes on to the new bill, no gate', nb.work && !nb.sheet, nb);
    // Owner turns it off
    await app((T) => { const a = window.boreBillApp; a.brand.workGate = false; a.history.unshift({ id: 'nw7', billNo: 'SM-107', billDate: T, createdAt: `${T}T23:59:58Z`, custName: 'Seven', snapshot: { docType: 'INVOICE', totalDepth: 300 }, payments: [] }); a.switchTab('tab-history'); }, T); await wait(300);
    await app(() => window.boreBillApp.switchTab('tab-bill')); await wait(400);
    check('W11h owner turned it off: no gate', !(await app(() => !!document.querySelector('.tt-sheet'))));
    await app(() => { window.boreBillApp.brand.workGate = true; window.__e2eNoWorkGate = true; window.boreBillApp.switchTab('tab-history'); }); await wait(200);
});
await step('W13 a business that never filled any: asked once, never forced', async () => {
    const seed = async (gate) => {
        await app(([T, gate]) => {
            const a = window.boreBillApp; window.__keep = window.__keep || { h: a.history, gate: a.brand.workGate };
            a.history = [{ id: 'fr1', billNo: 'SM-1', billDate: T, createdAt: `${T}T23:59:59Z`, custName: 'First', snapshot: { docType: 'INVOICE', totalDepth: 420, grandTotal: 40000 }, payments: [] }];
            if (gate === undefined || gate === null) delete a.brand.workGate; else a.brand.workGate = gate;
            a.brand.workSkip = 'owner'; window.__e2eNoWorkGate = false; a.switchTab('tab-history');
        }, [T, gate]); await wait(200);
    };
    const newBill = async () => { await app(() => { window.boreBillApp.switchTab('tab-history'); window.boreBillApp.switchTab('tab-bill'); }); await wait(450); return top(); };
    const act = (sel) => app((sel) => { [...document.querySelectorAll('.tt-sheet')].pop().querySelector(sel).click(); }, sel).then(() => wait(400));
    const onBill = () => app(() => document.querySelector('.b-nav-item.active')?.dataset.tab === 'tab-bill' && !document.querySelector('.tt-sheet'));
    await app(() => { localStorage.removeItem('drillrig_work_intro'); });
    await seed();
    let s = await newBill();
    check('W13a the first time: what they get, Try it / Not for me; bit and hammer are two rows', s?.title === 'What each bore costs' && /Feet per hour/.test(s.txt) && /Bit life/.test(s.txt) && /Hammer life/.test(s.txt) && /Try it on the last bore/.test(s.txt) && /Not for me/.test(s.txt), s?.txt.slice(0, 500));
    await p.screenshot({ path: `${OUT}/w13-first.png` });
    await act('.is-close');
    check('W13b closed: the new bill is there, and it does not ask again', (await onBill()) && !(await newBill()) && (await onBill()));
    await app(() => localStorage.removeItem('drillrig_work_intro'));
    await newBill(); await act('.wg-fill'); s = await top();
    check('W13c Try it → the last bore opens', s?.title === 'Last bore: 420 ft' && /#SM-1 · First/.test(s.txt), s?.txt.slice(0, 200));
    await act('.is-close');
    check('W13d closed without saving: the new bill is not stopped', (await onBill()) && !(await newBill()));
    const due = () => app(() => { window.boreBillApp.switchTab('tab-history'); return !document.getElementById('workDueCard').hidden; });
    const before = await due();
    await app(() => localStorage.removeItem('drillrig_work_intro'));
    await newBill(); await act('.wg-no');
    const off = await app(() => window.boreBillApp.brand.workGate);
    check('W13e Not for me: the rule in Team goes off, no reminder, the new bill is there', before && off === false && !(await due()) && !(await newBill()) && (await onBill()), { before, off });
    await seed(true); s = await newBill();
    check('W13f switched on in Team: the last bore opens before a new bill, also when none was ever filled', s?.title === 'Last bore: 420 ft' && /Skip this time/.test(s.txt), s?.txt.slice(0, 200));
    await closeAll();
    await app(() => { const a = window.boreBillApp; a.history = window.__keep.h; a.brand.workGate = window.__keep.gate; a.saveToStorage('borebill_history', a.history, []); window.__e2eNoWorkGate = true; a.switchTab('tab-history'); }); await wait(300);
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
    await save();
    const has = await app(() => !!document.querySelector('.tt-sheet .wk-report'));
    check('W12a owner: Saved screen has "Work report"', has, has);
    await app(() => document.querySelector('.tt-sheet .wk-report').click()); await wait(700);
    const r = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); const pp = s.querySelector('.wr-paper'); return { title: s.querySelector('h2')?.textContent, paper: pp?.innerText || '', w: pp?.offsetWidth, acts: [...s.querySelectorAll('.wr-act')].map((x) => x.innerText.trim()), fit: s.querySelector('.wr-frame').getBoundingClientRect().right <= s.getBoundingClientRect().right + 1 }; });
    check('W12b one-bore report: bill no, customer, depth, pipes, bill amount, paid, balance', r.title === 'Work report' && /#SM-201 · Final Bill/.test(r.paper) && /Murugan/.test(r.paper) && /Pallipalayam/.test(r.paper)
        && /400 ft/.test(r.paper) && /40 ft · 2 pipes/.test(r.paper) && /20 ft · 1 pipe/.test(r.paper) && /₹66,400/.test(r.paper) && /₹30,000/.test(r.paper) && /Balance to collect\s*₹36,400/.test(r.paper), r.paper.slice(0, 900));
    check('W12c job / work details: hour meter, 6.5 hrs, diesel 55 L/hr ≈ 358 L, bit, hammer, team', /1,300 → 1,306\.5/.test(r.paper) && /6\.5 hrs/.test(r.paper) && /× 55 L\/hr\s*≈ 358 L/.test(r.paper) && /Bit KB-1023/.test(r.paper) && /Hammer Mission No\. 7/.test(r.paper) && /Kumar \(operator\), Selvam/.test(r.paper), r.paper.slice(600, 1600));
    check('W12d PDF · Print · WhatsApp · Picture; paper fits the phone', r.acts.join('|') === 'PDF|Print|WhatsApp|Picture' && r.w === 560 && r.fit, { acts: r.acts, w: r.w, fit: r.fit });
    await p.screenshot({ path: `${OUT}/w12-bore-report.png` });
    // Picture: html2canvas makes it (share / download), no error message
    const pic = await app(async () => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); const had = typeof html2canvas !== 'undefined'; s.querySelector('.wr-act.is-pic').click(); await new Promise((r) => setTimeout(r, 2500)); const m = s.querySelector('.tt-msg'); return { had, err: m && !m.hidden ? m.textContent : '' }; });
    check('W12e Picture makes the picture without an error', !pic.had || !pic.err, pic);
    await closeAll();
    await app(() => window.boreBillApp.closeBillDetailModal?.()); await wait(200);
    // Work log: Month report + each bore's Report
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(300); // the tiles are drawn when the Menu opens
    await app(() => [...document.querySelectorAll('.menu-tile')].find((t) => /Work log/.test(t.innerText))?.click()); await wait(500);
    await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); [...s.querySelectorAll('.tt-seg label')].find((l) => /This month/.test(l.innerText))?.click(); }); await wait(300);
    const wl = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { month: !!s.querySelector('.wl-month'), reps: s.querySelectorAll('.wl-rep').length }; });
    check('W12f Work log: "Month report"; the report of one bore is inside the bore (W12a)', wl.month && wl.reps === 0, wl);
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
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900); await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(300);
    await app(() => [...document.querySelectorAll('.menu-tile')].find((t) => /Work log/.test(t.innerText))?.click()); await wait(500);
    await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); [...(s?.querySelectorAll('.tt-seg label') || [])].find((l) => /This month/.test(l.innerText))?.click(); }); await wait(300);
    const mg = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { open: !!s, month: !!s?.querySelector('.wl-month'), reps: s?.querySelectorAll('.wl-rep').length ?? 0 }; });
    check('W12i manager: no Month report, no Report buttons (owner only)', mg.open && !mg.month && mg.reps === 0, mg);
    await closeAll();
    await app(() => localStorage.removeItem('drillrig_access_v1'));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
});
await step('W14 operators: who drilled how much, and the average (owner, 25 Dec 2026)', async () => {
    await closeAll();
    const keep = await app((T) => {
        const a = window.boreBillApp; window.__h = a.history; const ws = a.loadFromStorage('borebill_workers', []); const id = (n) => ws.find((w) => w.name === n).id;
        const b = (n, ft, op, hrs, day, name) => ({ id: `op${n}`, billNo: `OP-${n}`, billDate: day, createdAt: `${day}T0${n}:00:00Z`, custName: name, snapshot: { docType: 'INVOICE', totalDepth: ft, grandTotal: 1000 }, payments: [], work: { v: 1, operatorId: id(op), helperIds: [], compStart: 100, compEnd: hrs ? 100 + hrs : null, bits: [], note: '' } });
        a.history = [b(1, 600, 'Kumar', 6, T, 'Ravi'), b(2, 400, 'Kumar', 4, T, 'Murugan'), b(3, 300, 'Selvam', 5, T, 'Site with a very long customer name here'), b(4, 900, 'Selvam', 9, '2026-01-05', 'Old')];
        return id('Kumar');
    }, T);
    const rows = () => app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.op-row')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
    for (const width of [360, 411, 430]) {
        await p.setViewport({ width, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(200);
        await app(() => window.boreBillApp.menuPages().find((x) => x.title === 'Work log').open()); await wait(400);
        const bad = await popupProblems('Work log');
        await app(() => document.querySelector('.tt-sheet .op-open').click()); await wait(350);
        if (width === 360) {
            const r = await rows();
            check('W14a most feet first: Kumar 1,000 ft, 2 bores, 100 ft/hr; Selvam 300 ft, 60', /^Kumar 1,000 ft · 2 bores · 10 hrs 100 ft\/hr/.test(r[0]) && /^Selvam 300 ft · 1 bore · 5 hrs 60 ft\/hr/.test(r[1]) && r.length === 2, r);
        }
        bad.push(...await popupProblems('Operators')); await p.screenshot({ path: `${OUT}/w14-operators-${width}.png` });
        await app(() => [...document.querySelectorAll('.tt-sheet .op-row')][1].click()); await wait(350);
        if (width === 360) {
            let s = await top();
            check('W14b Selvam: this month one bore, 60 ft per hour', s.title === 'Selvam' && /300 ft\s+1 bore\s+60 ft\s+per hour, average/.test(s.txt) && (await rows()).length === 1, s.txt);
            await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.lg-period button, .lg-period .lg-link').click()); await wait(300);
            await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button')].find((b) => /^All months/.test(b.innerText.trim())).click()); await wait(300);
            s = await top();
            check('W14c all months: 1,200 ft, 2 bores, 86 ft per hour', /1,200 ft\s+2 bores\s+86 ft/.test(s.txt), s.txt);
            await app(() => [...document.querySelectorAll('.tt-sheet .op-row')].pop().click()); await wait(400);
            check('W14d a tap opens the bore', (await top()).title === 'Work details', (await top()).title);
            await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(300);
        }
        bad.push(...await popupProblems('Operator')); await p.screenshot({ path: `${OUT}/w14-one-${width}.png` });
        check(`W14e ${width}px: nothing cut or overlapping`, bad.length === 0, bad);
        await closeAll();
    }
    await app(async () => { window.boreBillApp.menuPages().find((x) => x.title === 'Staff').open(); }); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-sheet .sf-person')].find((b) => /Kumar/.test(b.innerText)).click()); await wait(500);
    const line = await app(() => document.querySelector('.sp-drilled')?.innerText.replace(/\s+/g, ' '));
    check('W14f Staff, Kumar: Drilled 1,000 ft this month, 100 ft per hour', /Drilled 1,000 ft this month, 100 ft per hour/.test(line || ''), { line, keep });
    await p.screenshot({ path: `${OUT}/w14-staff.png` });
    await closeAll();
    await app(() => { window.boreBillApp.history = window.__h; });
});
await step('W8 phone widths: every page fits', async () => {
    for (const width of [360, 411, 430]) {
        await p.setViewport({ width, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(200);
        await app(() => window.boreBillApp.openBillDetailModal('nw7')); await wait(400);
        await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
        const bad = [...await popupProblems('page')];
        for (const k of ['people', 'bit', 'hammer']) {
            await change(k); bad.push(...await popupProblems(k));
            if (width === 360) await p.screenshot({ path: `${OUT}/w8-360-${k}.png` });
            if (k === 'people') { await app(() => document.querySelector('.tt-sheet .wk-op').click()); await wait(200); } else await done();
        }
        await save(); bad.push(...await popupProblems('saved'));
        await p.screenshot({ path: `${OUT}/w8-${width}-saved.png` });
        check(`W8 ${width}px: the page, people, bit, hammer and saved fit`, bad.length === 0, bad);
        await closeAll();
        await app(() => window.boreBillApp.closeBillDetailModal?.()); await wait(200);
    }
});
await finish();
