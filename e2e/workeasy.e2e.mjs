// Work log and Work details, the easier look (owner's pick A, 1 Jan 2027): the month in three numbers, "3 bores wait for details",
// one by one with only the last 2 digits, one reading shared by feet, and which bit for the next bore.
//   npx vite preview --port 4173   ·   node e2e/workeasy.e2e.mjs
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems, closeSheets } = await startHarness('workeasy');
const RIG = '11111111-1111-4111-8111-111111111111'; const RIG2 = '22222222-2222-4222-8222-222222222222';
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].at(-1)?.innerText.replace(/\s+/g, ' ').trim() || '');
const tap = async (re, sel = 'button') => { const ok = await app(([src, sel]) => { const x = [...document.querySelectorAll('.tt-sheet')].at(-1); const pad = document.documentElement.classList.contains('np-has-save') ? [document.querySelector('.np-pad .np-save')] : []; const b = [...pad, ...x.querySelectorAll(sel)].find((y) => y.getClientRects().length && new RegExp(src).test(`${y.innerText.replace(/\s+/g, ' ').trim()}`)); b?.click(); return !!b; }, [re.source, sel]); if (!ok) throw new Error(`no ${re} on: ${await top()}`); await wait(550); };
const type = async (v) => { await app((v) => { const i = document.getElementById('wkClose'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v); await wait(120); };
const works = () => app(() => Object.fromEntries(window.boreBillApp.history.map((b) => [b.id, b.work || null])));
const day = (n) => { const x = new Date(Date.now() - n * 86400000); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const widths = async (n) => { for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 1.5 }); await wait(150); const x = await popupProblems(n); check(`${n} fits at ${w}`, x.length === 0, x); await p.screenshot({ path: `${OUT}/${n}-${w}.png` }); } };
const openLog = async () => { await closeSheets(); await app(() => window.boreBillApp.menuPages().find((x) => x.title === 'Work log').open()); await wait(400); };

const DAYS = [0, 1, 2, 3, 4, 5].map(day);
async function fill({ role = 'owner', rigs = 1, waiting = 3, bits = 3 } = {}) {
    await app(([RIG, RIG2, days, role, rigs, waiting, bits]) => {
        const rig = (id, name, bill_prefix, d) => ({ id, name, bill_prefix, is_default: d, active: true, archived: false });
        localStorage.removeItem('drillrig_next_bit');
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms: {}, rigs: [rig(RIG, 'Rig 1', 'SM', true), ...(rigs > 1 ? [rig(RIG2, 'Rig 2', 'SK', false)] : [])], companies: [{ company_id: 'c1', name: 'Sri Murugan Borewells', role, joined: '2026-12-12' }], invites: [], currentRigId: RIG, updatedAt: Date.now() }));
        const a = window.boreBillApp;
        const man = (id, name, code) => ({ id, name, code, type: 'operator', status: 'active', rigId: RIG, wages: [] });
        a.saveToStorage('borebill_workers', [man('w1', 'Kumar', 'OP-001'), man('w2', 'Selvam', 'OP-002')]);
        const bit = (id, code, newMm) => ({ id, tool: 'bit', size: '6.5', code, status: 'active', purchasedOn: '2026-10-01', rigId: RIG, newMm });
        a.saveToStorage('borebill_tools', [bit('b1', 'KB-1031', 165), bit('b2', 'KB-1023', 163), bit('b3', 'KB-1040', 165)].slice(0, bits).concat({ id: 'h1', tool: 'hammer', size: '6.5', brand: 'Mission', code: '7', status: 'active', purchasedOn: '2026-10-01', rigId: RIG }));
        const bore = (n, back, name, place, ft, w, r = RIG) => ({ id: `s${n}`, billNo: `SM-${n}`, billDate: days[back], createdAt: `${days[back]}T0${n % 10}:00:00Z`, custName: name, custLocation: place, rigId: r, payments: [], snapshot: { docType: 'INVOICE', totalDepth: ft, grandTotal: ft * 100, balancePayable: ft * 100 }, ...(w ? { work: { v: 1, hammerId: 'h1', ...w } } : {}) });
        const read = (op, s, e, mm) => ({ operatorId: op, compStart: s, compEnd: e, bits: [{ toolId: 'b1', mm, atFt: null }] });
        a.history = [...[bore(5, 1, 'Selvam', 'Rasipuram', 400), bore(4, 2, 'Ravi Kumar', 'Salem', 450), bore(3, 3, 'Murugan', 'Omalur', 500)].slice(3 - waiting), ...(rigs > 1 ? [bore(7, 2, 'Anbu', 'Mohanur', 600, null, RIG2)] : []),
            bore(2, 4, 'Gopal', 'Attur', 550, read('w1', 1282, 1288, 161)), bore(1, 5, 'Senthil', 'Namakkal', 600, read('w2', 1276, 1282, 161.5))];
        a.saveToStorage('borebill_history', a.history);
    }, [RIG, RIG2, DAYS, role, rigs, waiting, bits]);
    await wait(300); await p.reload({ waitUntil: 'networkidle0' }); await wait(1500);
}

await freshCompany();
await fill();
await step('A Work log: the month, then the bores that wait', async () => {
    await openLog();
    const t = await top();
    check('A1 three numbers: 5 bores, 2,500 feet, 96 ft an hour', /5 bores 2,500 feet 96 ft an hour/.test(t), t);
    check('A2 the ones that wait, oldest first, one button', /3 bores wait for details Murugan, Ravi Kumar, Selvam Fill them now, one by one/.test(t), t);
    check('A3 by day, with the feet per hour and a word', /Gopal, Attur Kumar, 550 ft in 6 hrs 92 ft\/hr good/.test(t) && /Senthil, Namakkal Selvam, 600 ft in 6 hrs 100 ft\/hr good/.test(t), t);
    check('A4 waiting ones say Add', await app(() => document.querySelectorAll('.wl-row .wl-add').length) === 3);
    check('A5 Operators and Month report', /Operators Month report$/.test(t), t.slice(-80));
    await widths('log');
});
await step('B one by one, only the last 2 digits', async () => {
    await tap(/Fill them now/);
    let t = await top();
    check('B1 the oldest first, 1 of 3', /^Work details, 1 of 3 Murugan, Omalur, 500 ft/.test(t) && await app(() => document.querySelectorAll('.wk-dots i').length) === 3, t);
    check('B2 only one popup over the log', await app(() => document.querySelectorAll('.tt-sheet').length) === 2);
    await type('9'); await type('94');
    t = await top();
    check('B3 94 = 1,294: 6 hours, 83 ft an hour', /1,2/.test(await app(() => document.querySelector('.wk-lead').textContent)) && /6 hours, 83 ft an hour/.test(t), t);
    check('B4 whose turn, the bit 0.5 mm less, the same hammer', /Selvam Next turn KB-1031 160.5 mm Mission No. 7 Same/.test(t), t);
    await widths('one');
    await tap(/^Save, next bore/);
    t = await top();
    check('B5 the next one opens by itself', /^Work details, 2 of 3 Ravi Kumar, Salem, 450 ft/.test(t) && /It was 1,294 before this bore/.test(t), t);
    check('B6 the box is empty again', await app(() => document.getElementById('wkClose').value) === '');
    await type('00'); check('B7 00 = 1,300', /6 hours, 75 ft an hour/.test(await top()), await top());
    await tap(/^Kumar/); check('B8 a tile opens the operator page', /Who was the operator/.test(await top()), await top()); await tap(/^Selvam/, '.wk-op');
    check('B9 back, the number is kept', await app(() => document.getElementById('wkClose').value) === '00' && /Selvam/.test(await top()), await top());
    await tap(/^Save, next bore/); await type('06');
    check('B10 the last one says Save', await app(() => document.getElementById('wkSave').innerText.trim()) === 'Save');
    await tap(/^Save$/);
    t = await top(); const w = await works();
    check('B11 saved: all three, their own readings', /Work details of 3 bores saved/.test(t) && w.s3.compEnd === 1294 && w.s4.compEnd === 1300 && w.s5.compStart === 1300 && w.s5.compEnd === 1306 && !w.s5.shared, { t, w });
    check('B12 the earning first, then three numbers', /(You may have earned|This bore may have lost) about ₹[\d,]+/.test(t) && /6 hrs compressor 67 ft an hour/.test(t), t);
    await widths('saved');
});
await step('C which bit for the next bore', async () => {
    const t = await top();
    check('C1 one line: another bit, and why', /Next bore: take bit KB-1023 KB-1031 is at your warning size/.test(t), t);
    await tap(/^Next bore: take bit/);
    const u = await top();
    check('C2 every bit with feet left and why, the best on top', /^Which bit\? .*For a usual bore, about 500 ft KB-1023, 163 mm About 3,000 ft left .*Best KB-1040, 165 mm About 5,000 ft left Keep it for a deep bore KB-1031/.test(u) && /Use KB-1023$/.test(u), u);
    await widths('bit');
    await tap(/^KB-1040/, '.nb-bit'); await tap(/^Use KB-1040/);
    check('C3 chosen by hand: said so', /Next bore: bit KB-1040 Chosen by you/.test(await top()), await top());
    await closeSheets();
    check('C4 the log is up to date', await (async () => { await openLog(); return !/wait for details|waits/.test(await top()); })(), await top());
});
await step('D the chosen bit is on the next bore, once', async () => {
    await app((T) => { const a = window.boreBillApp; const b = { ...a.history[0], id: 'n1', billNo: 'SM-8', custName: 'Next', createdAt: `${T}T09:00:00Z`, billDate: T }; delete b.work; a.history.unshift(b); a.saveToStorage('borebill_history', a.history); }, DAYS[0]);
    await openLog();
    check('D1 one waits: Fill it now', /1 bore waits for details Next Fill it now/.test(await top()), await top());
    await tap(/^Fill it now/);
    check('D2 KB-1040 is on it', /KB-1040, 165 mm/.test(await top()), await top());
    check('D3 one bore: the page as it was, with its reasons', /^Work details #SM-8/.test(await top()) && /Next turn/.test(await top()), await top());
    await type('12'); await tap(/^Save$/);
    check('D4 used once', await app(() => localStorage.getItem('drillrig_next_bit')) === '{}' && (await works()).n1.bits[0].toolId === 'b3');
    await closeSheets();
});
await step('E only the last reading: shared by feet', async () => {
    await fill();
    await app(() => { window.boreBillApp.openBillDetailModal('s5'); document.getElementById('bdmWorkRow').click(); }); await wait(500);
    let t = await top();
    check('E1 asks one reading for the three', /It was 1,288 before these 3 bores/.test(t) && /Murugan, 500 ft/.test(t) && /Save all 3 bores/.test(t), t);
    check('E2 nothing typed: cannot save', await app(() => document.getElementById('wkSave').disabled));
    await type('06'); t = await top();
    check('E3 18 hours for 3 bores, each its own hours and operator', /18 hours for 3 bores Shared by their feet/.test(t) && /Murugan, 500 ft \d+ \w+( \d+)?, Selvam 6.7 hrs 75 ft\/hr/.test(t) && /Ravi Kumar, 450 ft .*Kumar 6 hrs/.test(t) && /Selvam, 400 ft .*Selvam 5.3 hrs/.test(t), t);
    await widths('share');
    await tap(/^Save all 3 bores/);
    const w = await works(); t = await top();
    check('E4 saved: readings one after the other, turns, the bit gets smaller', w.s3.compStart === 1288 && w.s3.compEnd === w.s4.compStart && w.s5.compEnd === 1306 && w.s3.shared && w.s3.operatorId === 'w2' && w.s4.operatorId === 'w1' && w.s3.bits[0].mm === 160.5 && w.s4.bits[0].mm === 160 && w.s5.bits[0].mm === 159.5 && w.s3.hammerId === 'h1', w);
    check('E5 the earning is counted now, no "36 hours"', /Work details of 3 bores saved (You may have earned|This bore may have lost) about/.test(t), t);
    await closeSheets(); await openLog();
    check('E6 the log says about', /Murugan, Omalur Selvam, 500 ft in 6.7 hrs 75 ft\/hr about/.test(await top()), await top());
    await tap(/^Murugan, Omalur/, '.wl-row'); await type('1295'); await tap(/^Save$/);
    check('E7 its own reading typed later: no longer a share', !(await works()).s3.shared);
    await closeSheets();
});
await step('F I know each reading, and back to one reading', async () => {
    await fill();
    await app(() => { window.boreBillApp.openBillDetailModal('s5'); document.getElementById('bdmWorkRow').click(); }); await wait(500);
    await tap(/^I know each reading/);
    check('F1 one by one from the oldest', /1 of 3 Murugan/.test(await top()), await top());
    await tap(/^Only the last reading known/);
    check('F2 back to one reading for the three', /Save all 3 bores/.test(await top()), await top());
    await tap(/^I know each reading/); await tap(/^Not this one, next bore/);
    check('F3 left out: the next one', /2 of 3 Ravi Kumar/.test(await top()), await top());
    await type('00'); await tap(/^Save, next bore/); await tap(/^Not this one|^Save without/);
    const w = await works(); check('F4 only what was filled is saved', !w.s3 && w.s4.compEnd === 1300, w);
    await closeSheets();
});
await step('G phone back, the number pad, two rigs, a manager', async () => {
    await fill({ rigs: 2 });
    await openLog();
    check('G1 two rigs: the rig is named', /Rig 2, 600 ft/.test(await top()) && /4 bores wait/.test(await top()), await top());
    await p.touchscreen.tap(...await app(() => { const r = document.querySelector('.wl-fill').getBoundingClientRect(); return [r.x + 30, r.y + 20]; })); await wait(700);
    const pad = await app(() => { const s = document.querySelector('.np-save'); return s && !s.hidden && s.getClientRects().length ? s.textContent : ''; });
    check('G2 the number pad is up at once, with Save on it', /^Save/.test(pad), pad);
    const press = async (k) => { const at = await app((k) => { const r = document.querySelector(`.np-pad [data-k="${k}"]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, k); await p.touchscreen.tap(...at); await wait(140); };
    await press('0'); await press('6'); await wait(150);
    check('G3 0 and 6 on the pad = 1,306', await app(() => document.getElementById('wkClose').value) === '06' && /18 hours/.test(await top()), await top());
    const seen = await app(() => { const pad = document.querySelector('.np-pad').getBoundingClientRect().top; return ['.wk-mbox', '.wk-res', '.wk-minis'].map((s) => document.querySelector(s).getBoundingClientRect().bottom <= pad + 1); });
    check('G4 the box, the hours and the tiles stand above the pad', seen.every(Boolean), seen);
    await p.screenshot({ path: `${OUT}/pad.png` });
    await closeSheets(); await wait(200);
    await fill({ role: 'manager', bits: 1 });
    await openLog(); await tap(/^Fill them now/); await type('94'); await tap(/^Save, next bore/); await type('00'); await tap(/^Save, next bore/); await type('06'); await tap(/^Save$/);
    const t = await top();
    check('G5 a manager: no earning, no Month report', !/earned/.test(t) && /Work details of 3 bores saved/.test(t), t);
    check('G6 one bit that is nearly finished: keep one ready', /Bit KB-1031 is at your warning size Next bore about 500 ft. Keep one more bit ready/.test(t), t);
    await closeSheets();
});
await step('H something changed on another phone meanwhile', async () => {
    const other = (id, how) => app(([id, how]) => { const a = window.boreBillApp; a.history = a.history.map((b) => (b.id !== id ? b : how === 'gone' ? { ...b, deleted: true } : { ...b, work: { operatorId: 'w1', compStart: 1288, compEnd: 1294, bits: [] } })); a.saveToStorage('borebill_history', a.history); }, [id, how]);
    await fill(); await openLog(); await tap(/^Fill them now/);
    await other('s4', 'gone'); await type('94'); await tap(/^Save, next bore/);
    check('H1 the next one was deleted: it goes on to the one after', /3 of 3 Selvam, Rasipuram/.test(await top()), await top());
    await fill();
    await app(() => { window.boreBillApp.openBillDetailModal('s5'); document.getElementById('bdmWorkRow').click(); }); await wait(500);
    await type('99'); let t = await top();
    check('H2 a reading much too high for the feet is said', /11 hours for 3 bores/.test(t), t);
    await type('89'); t = await top();
    check('H3 one hour for 1,350 feet: too fast', /Too fast for 3 bores. Check the reading./.test(t), t);
    await type('06'); await other('s3', 'filled'); await tap(/^Save all 3 bores/); t = await top();
    const w = await works();
    check('H4 nothing is written over; the page says to look once more', /changed on another phone. Look once more/.test(t) && w.s3.compEnd === 1294 && !w.s4 && !w.s5, { t, w });
    await closeSheets();
});
await step('I Start on Home: the bit before the drilling, then the bill, then work details', async () => {
    const book = () => app(() => Object.fromEntries(window.boreBillApp.loadFromStorage('borebill_bookings', []).map((b) => [b.id, b])));
    const home = async () => { await closeSheets(); await app(() => { window.boreBillApp.switchTab('tab-bill', false, false); window.boreBillApp.switchTab('tab-home', false, false); }); await wait(500); return app(() => document.querySelector('.bk-home')?.innerText.replace(/\s+/g, ' ') || ''); };
    const goBtn = async (id, act) => { await app(([id, act]) => { const r = document.querySelector(`.bk-hrow[data-id="${id}"]`); r.nextElementSibling.querySelector(`[data-go="${act}"]`).click(); }, [id, act]); await wait(400); };
    await fill();
    await app(([RIG, d]) => { const x = (id, name, village, date, more = {}) => ({ id, name, village, phone: '', date, rigId: RIG, feet: 450, job: 'new', dia: '6.5"', status: 'open', payments: [], createdAt: `2026-12-2${id[1]}T08:00:00Z`, updatedAt: '2026-12-20T08:00:00Z', ...more }); window.boreBillApp.saveToStorage('borebill_bookings', [x('k1', 'Gopal', 'Tiruppur', d), x('k2', 'Mani', 'Karur', d), x('k3', 'Tomo', 'Erode', '2099-01-01')]); }, [RIG, day(0)]);
    let t = await home();
    check('I1 the first bore of the rig says the bit and has Start, the second not yet', /Gopal, Tiruppur .*Take bit KB-10\d\d About [\d,]+ ft left Start .*Mani, Karur/.test(t) && await app(() => document.querySelectorAll('.bk-go').length) === 1, t);
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, isMobile: true, hasTouch: true, deviceScaleFactor: 1.5 }); await wait(150); check(`I2 fits at ${w}`, await app(() => [...document.querySelectorAll('.bk-home, .bk-go, .bk-go *')].every((e) => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === 'inline') && document.documentElement.scrollWidth <= innerWidth)); await p.screenshot({ path: `${OUT}/start_${w}.png` }); }
    await app(() => document.querySelector('button.bk-go-t').click()); await wait(400);
    check('I3 a tap on the bit shows every bit', /Which bit\? .*Gopal, Tiruppur, about 450 ft/.test(await top()), await top());
    await app(() => [...document.querySelectorAll('.nb-bit')].find((b) => /KB-1023/.test(b.innerText)).click()); await tap(/^Use KB-1023/); await wait(300);
    t = await home(); check('I4 the bit chosen stands there', /Take bit KB-1023/.test(t), t);
    await goBtn('k1', 'start'); let b = await book();
    check('I5 Start keeps the time and the bit', Math.abs(Date.parse(b.k1.startedAt) - Date.now()) < 6000 * 5 && b.k1.startBit === 'b2', b.k1);
    check('I5b chosen for this bore, not for every one after it', await app(() => !/b2/.test(localStorage.getItem('drillrig_next_bit') || '')));
    t = await home(); check('I6 now it says since when, and Make the bill; the next bore gets its own Start', /Started \d+:\d\d [AP]M Bit KB-1023 Make the bill/.test(t) && /Mani, Karur .*Start/.test(t), t);
    await p.screenshot({ path: `${OUT}/started.png` });
    await goBtn('k2', 'start');
    check('I7 the rig is still on another bore: asked', /Rig 1 is on another bore Gopal, Tiruppur. Started .*It is finished, start this one Make that bill first/.test(await top()), await top());
    await widths('other bore'); await tap(/^It is finished/); b = await book();
    check('I8 the first is finished, the second runs', b.k1.doneAt && b.k2.startedAt && !b.k2.doneAt, b);
    t = await home(); check('I9 Home: finished, no bill yet', /Finished, no bill yet Bit KB-1023 Make the bill/.test(t), t);
    await app(() => { const l = window.boreBillApp.loadFromStorage('borebill_bookings', []); const x = l.find((y) => y.id === 'k1'); x.startedAt = new Date(Date.now() - 4 * 3600e3).toISOString(); window.boreBillApp.saveToStorage('borebill_bookings', l); const a = window.boreBillApp; const s = a.history.find((h) => h.id === 's5'); a.history = [{ ...s, id: 's9', billNo: 'SM-9', custName: 'Gopal', billDate: s.billDate, createdAt: new Date().toISOString(), bookingId: 'k1', work: null }, ...a.history.map((h) => (['s3', 's4', 's5'].includes(h.id) ? { ...h, deleted: true } : h))]; a.saveToStorage('borebill_history', a.history); });
    // The bit was worn out by this bore and taken out of use before the work details were typed: it is still the bit of this bore.
    await app(() => { const l = window.boreBillApp.loadFromStorage('borebill_tools', []); const x = l.find((y) => y.id === 'b2'); x.status = 'finished'; window.boreBillApp.saveToStorage('borebill_tools', l); });
    await app(() => { window.boreBillApp.openBillDetailModal('s9'); document.getElementById('bdmWorkRow').click(); }); await wait(500); t = await top();
    check('I10 work details: the bit of Start, and the hours by the clock', /KB-1023/.test(t) && /About 4 hrs from Start to the bill/.test(t), t);
    await type('98'); check('I11 a reading with more hours than the clock is told', /Only 4 hrs from Start to the bill. Check the reading/.test(await top()), await top());
    await type('92'); check('I12 4 hours: nothing to say', !/from Start/.test(await top()) && /4 hours/.test(await top()), await top());
    await closeSheets();
});
await finish();
