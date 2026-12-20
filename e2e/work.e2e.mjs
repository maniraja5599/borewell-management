// Work details after a bill (owner pick A, 15 Dec 2026): "Add work details" right after Save,
// one page — hour meter start (= last close) / close → hours + ft per hour of NEW drilling,
// operator chips (+ Add), bit / hammer from Stock (last used ticked), bit changed at ft — saved
// on the bill, never on the customer's bill; Bills → Reminders "N bills need work details".
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/work.e2e.mjs                                (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, clickId, step, freshCompany, finish } = await startHarness('work');
const pad = (n) => String(n).padStart(2, '0');
const d = new Date();
const T = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const sheet = () => app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return s ? { title: s.querySelector('h2')?.textContent, txt: s.innerText, checked: [...s.querySelectorAll('.wkp-chip input:checked')].map((i) => i.closest('.wkp-chip').innerText.split('\n')[0]) } : null; });
const setNum = (label, v) => app((label, v) => { const i = [...document.querySelectorAll('.tt-sheet input')].pop() && document.querySelector(`.tt-sheet input[aria-label="${label}"]`); i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); }, label, v);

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
    const r = await app(() => ({ card: !!document.getElementById('workCard'), wk: document.querySelectorAll('#billEditorFormsContainer .wkp-card').length }));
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
    await p.screenshot({ path: `${OUT}/w1-saved.png` });
});
await step('W2 page: start = last close, Selvam / KB-1031 / hammer ticked', async () => {
    await app(() => document.getElementById('workAfterSave').click()); await wait(500);
    const s = await sheet();
    const start = await app(() => document.querySelector('.tt-sheet input[aria-label="Compressor hour meter start"]')?.value);
    check('W2 page: start = last close, Selvam / KB-1031 / hammer ticked', s.title === 'Work details' && start === '1248.5' && s.checked.includes('Selvam') && s.checked.includes('KB-1031') && s.checked.some((x) => /Mission/.test(x))
        && /Start = last close/.test(s.txt) && /600 ft new drilling/.test(s.txt) && /Not on the customer/.test(s.txt), { start, s });
    const mm = await app(() => document.querySelector('.tt-sheet input[aria-label="Bit size in mm"]')?.value);
    check('W2b bit size starts at 165 mm (new bit)', mm === '165', mm);
    // One Save (owner pick B, 18 Dec 2026): only the big bottom button, the head has only ✕
    const saves = await app(() => ({ head: !!document.querySelector('.tt-sheet .tt-head-save'), close: !!document.querySelector('.tt-sheet .tt-head .is-close'), bottom: [...document.querySelectorAll('.tt-sheet .tt-btn')].filter((b) => /Save/.test(b.innerText)).length }));
    check('W2c one Save: no Save in the head (✕ only), one Save work details at the bottom', !saves.head && saves.close && saves.bottom === 1, saves);
});
await step('W3 close 1254.5 → 6 hrs · 100 ft/hr; less than start → red', async () => {
    await setNum('Compressor hour meter close', 1254.5); await wait(150);
    let r = await app(() => document.querySelector('.tt-sheet .wkp-result')?.innerText.replace(/\s+/g, ' '));
    check('W3a 600 ft in 6 hrs = 100 ft/hr', /6 hrs · 100 ft\/hr/.test(r), r);
    await setNum('Compressor hour meter close', 1240); await wait(150);
    r = await app(() => ({ t: document.querySelector('.tt-sheet .wkp-result')?.innerText, c: document.querySelector('.tt-sheet .wkp-result')?.className }));
    check('W3b close below start: red warning', /less than start/.test(r.t) && /is-bad/.test(r.c), r);
    await setNum('Compressor hour meter close', 1254.5); await wait(150);
    await p.screenshot({ path: `${OUT}/w3-page.png` });
});
await step('W4 add operator Raju right there; bit changed at 350 ft to KB-1023; save', async () => {
    await app(() => document.querySelector('.tt-sheet button.wkp-chip.is-add').click()); await wait(200);
    // + Add operator = the one staff form (owner 20 Dec 2026), Operator already picked
    const form = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { title: s.querySelector('h2')?.textContent, op: s.querySelector('input[name="sfTypenew"]:checked')?.value }; });
    check('W4-0 + Add operator opens "Add staff" with Operator picked', form.title === 'Add staff' && form.op === 'operator', form);
    await app(() => { for (const [id, v] of [['sfNamenew', 'Raju'], ['sfPhonenew', '9876543210']]) { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); } });
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.tt-btn.is-pri')].find((b) => /Add staff/.test(b.innerText)).click()); await wait(400);
    let s = await sheet();
    check('W4a Raju added and ticked', s.checked.includes('Raju'), s.checked);
    await app(() => document.querySelector('.tt-sheet [aria-label="Minus 0.5 mm"]').click()); await wait(80);
    let mm = await app(() => document.querySelector('.tt-sheet input[aria-label="Bit size in mm"]').value);
    check('W4m − makes it 164.5 mm', mm === '164.5', mm);
    await app(() => { const i = document.querySelector('.tt-sheet input[aria-label="Bit size in mm"]'); i.value = '160.5'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(80);
    let warn = await app(() => { const w = document.querySelector('.tt-sheet .wkp-mmwarn'); return w && !w.hidden ? w.textContent : ''; });
    check('W4n 160.5 mm: no warning', warn === '', warn);
    await app(() => document.querySelector('.tt-sheet [aria-label="Minus 0.5 mm"]').click()); await wait(80);
    warn = await app(() => { const w = document.querySelector('.tt-sheet .wkp-mmwarn'); return w && !w.hidden ? w.textContent : ''; });
    check('W4o 160 mm: "at your warning size (160 mm). You can keep using it."', /Bit is 160 mm: at your warning size \(160 mm\)\. You can keep using it\./.test(warn), warn);
    await app(() => document.querySelector('.tt-sheet [aria-label="Plus 0.5 mm"]').click()); await wait(80);
    await app(() => document.querySelector('.tt-sheet [aria-label="Plus 0.5 mm"]').click()); await wait(80);
    await app(() => [...document.querySelectorAll('.tt-sheet .wkp-link')].find((b) => /Bit changed/.test(b.textContent)).click()); await wait(200);
    await app(() => { const i = document.querySelector('.tt-sheet input[aria-label="Bit changed at feet"]'); i.value = '350'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await app(() => { const blk = document.querySelector('.tt-sheet .wkp-sub.is-change'); [...blk.querySelectorAll('.wkp-chip')].find((c) => /KB-1023/.test(c.innerText)).click(); }); await wait(100);
    await p.screenshot({ path: `${OUT}/w4-change.png` });
    await app(() => {
        const a = window.boreBillApp; window.__toasts = [];
        if (!a.__toastWrapped) { const o = a.showToast.bind(a); a.showToast = (m, ...r) => { window.__toasts.push(String(m)); return o(m, ...r); }; a.__toastWrapped = true; }
    });
    await app(() => [...document.querySelectorAll('.tt-sheet .tt-btn')].find((b) => /Save work details/.test(b.innerText)).click()); await wait(500);
    const w = await app(() => window.boreBillApp.history.find((b) => b.custName === 'Ravi')?.work);
    const raju = await app(() => JSON.parse(localStorage.getItem('borebill_workers') || '[]').find((x) => x.name === 'Raju') || window.boreBillApp && null);
    check('W4b saved on the bill: Raju, 1248.5 → 1254.5, bits KB-1031 then KB-1023 at 350 ft, hammer', w && w.compStart === 1248.5 && w.compEnd === 1254.5 && w.bits.length === 2 && w.bits[0].toolId === 'b2' && w.bits[0].mm === 161 && w.bits[1].toolId === 'b1' && w.bits[1].mm === 165 && w.bits[1].atFt === 350 && w.hammerId === 'h1' && !!w.operatorId, { w, raju });
    const after = await app(() => document.getElementById('workAfterSave')?.innerText.replace(/\s+/g, ' '));
    check('W4c card now shows Raju · 6 hrs · 100 ft/hr · KB-1031 +1', /Raju · 6 hrs · 100 ft\/hr · KB-1031 \+1/.test(after), after);
    const comp = await app(() => ({ list: (window.boreBillApp.loadFromStorage('borebill_vehicles', []) || []).filter((v) => v.type === 'compressor'), toasts: window.__toasts }));
    const c = comp.list[0];
    check('W4d no compressor yet → one is added: hour meter 1,254.5 from work details, 500 / 250 hrs service on; toast says so',
        comp.list.length === 1 && c.hrs?.now === 1254.5 && c.hrs?.src === 'work' && c.service?.on && c.service.items.map((x) => x.every).join() === '500,250'
        && comp.toasts.some((t) => t === '✅ Work details saved · Compressor 1,254.5 hrs · Add its last service in Vehicles'), comp);
});
await step('W5 not on the customer bill', async () => {
    const t = await app(() => (document.getElementById('billReceiptPreviewWrapper')?.innerText || '') + (window.boreBillApp.lastResult ? JSON.stringify(window.boreBillApp.history.find((b) => b.custName === 'Ravi').snapshot) : ''));
    check('W5 not on the customer bill', !/Raju|KB-10|ft\/hr|hour meter/i.test(t));
});
await step('W6 re-bore with no new drilling: hours only, 0 ft/hr', async () => {
    await app((T) => {
        const a = window.boreBillApp;
        a.history.unshift({ id: 'rb1', billNo: 'SM-102', billDate: T, createdAt: `${T}T23:58:00Z`, custName: 'Rebore', snapshot: { docType: 'INVOICE', drillingType: 'repair', totalDepth: 300, oldBoreDepth: 300, grandTotal: 8000 }, payments: [] });
        a.saveToStorage('borebill_history', a.history, []);
        a.openBillDetailModal('rb1');
    }, T); await wait(500);
    await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
    const s = await sheet();
    const start = await app(() => document.querySelector('.tt-sheet input[aria-label="Compressor hour meter start"]')?.value);
    check('W6a start = Ravi bill close 1254.5; "No new drilling"', start === '1254.5' && /No new drilling/.test(s.txt), { start, t: s.txt.slice(0, 300) });
    await setNum('Compressor hour meter close', 1257); await wait(150);
    const r = await app(() => document.querySelector('.tt-sheet .wkp-result')?.innerText.replace(/\s+/g, ' '));
    check('W6b 2.5 hrs · 0 ft/hr (no new drilling)', /2\.5 hrs · 0 ft\/hr \(no new drilling\)/.test(r), r);
    await app(() => [...document.querySelectorAll('.tt-sheet .tt-btn')].find((b) => /Save work details/.test(b.innerText)).click()); await wait(500);
    const row = await app(() => document.querySelector('#bdmWorkRow small')?.textContent);
    check('W6c saved-bill row updated: 2.5 hrs · 0 ft/hr', /2\.5 hrs · 0 ft\/hr/.test(row || ''), row);
    await p.screenshot({ path: `${OUT}/w6-detail.png` });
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
    const log = await sheet();
    check('W7b tap → Work log (owner 7-A): SM-103 under Needs details', log.title === 'Work log' && /Needs details \(1\)/.test(log.txt) && /SM-103/.test(log.txt) && !/SM-80/.test(log.txt), log.txt.slice(0, 200));
    await app(() => [...document.querySelectorAll('.tt-sheet .wl-row .tt-row')].find((b) => /SM-103/.test(b.innerText)).click()); await wait(400);
    const s = await sheet();
    check('W7b2 tap the bill → its work page on top', s.title === 'Work details' && /SM-103/.test(s.txt), s.txt.slice(0, 120));
    await app(() => [...document.querySelectorAll('.tt-sheet .wkp-chip')].find((x) => /Kumar/.test(x.innerText)).click());
    await setNum('Compressor hour meter close', 1261); await wait(100);
    await app(() => [...document.querySelectorAll('.tt-sheet .tt-btn')].find((b) => /Save work details/.test(b.innerText)).click()); await wait(500);
    const hidden = await app(() => document.getElementById('workDueCard').hidden);
    check('W7c filled → card gone', hidden === true);
    const lg = await sheet();
    check('W7d Work log behind it now shows This month (nothing needs details)', lg?.title === 'Work log' && /SM-103/.test(lg.txt) && /Done/.test(lg.txt), lg?.txt.slice(0, 200));
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(500);
    const tile = await app(() => [...document.querySelectorAll('.menu-tile')].find((t) => /Work log/.test(t.innerText))?.innerText.replace(/\s+/g, ' '));
    check('W7e Menu has a Work log tile', /Work log Every bore · operator, hours, bit/.test(tile || ''), tile);
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(300);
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
    const ro = await app(() => ({ note: !!document.querySelector('.tt-sheet .wkp-ro'), dis: document.querySelector('.tt-sheet input[aria-label="Compressor hour meter close"]')?.disabled, save: [...document.querySelectorAll('.tt-sheet .tt-btn')].some((b) => /Save work details/.test(b.innerText)) }));
    check('W9a manager, saved work: View only', role === 'manager' && go === 'View' && ro.note && ro.dis && !ro.save, { role, go, ro });
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await app(() => { window.boreBillApp.closeBillDetailModal?.(); window.boreBillApp.brand.workEditManagers = true; window.boreBillApp.openBillDetailModal('nw1'); }); await wait(400);
    await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
    const ed = await app(() => ({ dis: document.querySelector('.tt-sheet input[aria-label="Compressor hour meter close"]')?.disabled, save: [...document.querySelectorAll('.tt-sheet .tt-btn')].some((b) => /Save work details/.test(b.innerText)) }));
    check('W9b owner switched it on: manager can edit', !ed.dis && ed.save, ed);
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await app(() => { window.boreBillApp.closeBillDetailModal?.(); window.boreBillApp.brand.workEditManagers = false; window.boreBillApp.openBillDetailModal('q1'); });
    await app(() => window.boreBillApp.closeBillDetailModal?.());
    await app((T) => { const a = window.boreBillApp; a.history.unshift({ id: 'nw2', billNo: 'SM-104', billDate: T, createdAt: `${T}T23:59:30Z`, custName: 'New2', snapshot: { docType: 'INVOICE', totalDepth: 400 }, payments: [] }); a.openBillDetailModal('nw2'); }, T); await wait(400);
    await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
    const add = await app(() => { const st = document.querySelector('.tt-sheet input[aria-label="Compressor hour meter start"]'); return { dis: document.querySelector('.tt-sheet input[aria-label="Compressor hour meter close"]')?.disabled, save: [...document.querySelectorAll('.tt-sheet .tt-btn')].some((b) => /Save work details/.test(b.innerText)), start: st?.value, locked: st?.readOnly, hint: document.querySelector('.tt-sheet .wkp-hint')?.textContent }; });
    check('W9c manager can always add new work details', !add.dis && add.save, add);
    check('W9d manager: Start = last close, locked; "Only the owner can change it." (owner 2-A)', add.start !== '' && add.locked === true && /Only the owner can change it/.test(add.hint || ''), add);
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await app(() => window.boreBillApp.closeBillDetailModal?.());
    await app(() => localStorage.removeItem('drillrig_access_v1'));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
});
await step('W8 phone widths: page fits', async () => {
    for (const width of [360, 430]) {
        await p.setViewport({ width, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(200);
        await app(() => window.boreBillApp.openBillDetailModal('nw1')); await wait(400);
        await app(() => document.getElementById('bdmWorkRow').click()); await wait(400);
        const fits = await app(() => [...document.querySelectorAll('.tt-sheet .wkp-card')].every((e) => e.scrollWidth <= e.clientWidth + 1));
        check(`W8 ${width}px: work page fits`, fits);
        if (width === 360) await p.screenshot({ path: `${OUT}/w8-360.png` });
        await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
        await app(() => window.boreBillApp.closeBillDetailModal?.()); await wait(200);
    }
});
await finish();
