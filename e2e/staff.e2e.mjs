// v2.85.0 (owner picks Q1 A+B, Q2-A, Q3-A, 16 Dec 2026) in a phone-sized browser:
//   Menu → 👷 Staff tile → popup (at work today, wages to pay, Mark attendance, Attendance /
//   Wages & advances / Workers rows; numbers redraw after marking), Menu → 💰 Expenses & cash tile,
//   Coming soon has only Profit & Loss, buying a bit is one page,
//   Work details "+ New bit" → purchase popup → the new bit is picked on the bore.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/staff.e2e.mjs                               (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('staff');
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = ymd(new Date());
const top = () => app(() => ([...document.querySelectorAll('.tt-sheet')].pop() || document.querySelector('#tab-expenses.active'))?.innerText || '');
const sheets = () => app(() => [...document.querySelectorAll('.tt-sheet h2')].map((h) => h.textContent));
const clickIn = (re) => app((src) => { const r = new RegExp(src); const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button, a')].find((x) => r.test(x.innerText.trim())); if (b) b.click(); return !!b; }, re.source);
const type = (sel, v) => app((sel, v) => { const i = [...document.querySelectorAll(sel)].pop(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, sel, v);
const tiles = () => app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()));
const tapTile = (re) => app((src) => { const b = [...document.querySelectorAll('#menuTiles .menu-tile')].find((x) => new RegExp(src).test(x.innerText)); b?.click(); return !!b; }, re.source);
const closeTop = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.querySelector('.is-close')?.click());
const closeAll = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));

await freshCompany();
await app((TODAY) => {
    const a = window.boreBillApp;
    const w = (id, name, type, perDay) => ({ id, name, code: id.toUpperCase(), type, status: 'active', rigId: null, wages: [{ from: '2026-01-01', perDay }], createdAt: '2026-11-01T00:00:00Z' });
    a.saveToStorage('borebill_workers', [w('w1', 'Kumar', 'operator', 900), w('w2', 'Ravi', 'helper', 600), w('w3', 'Selvam', 'driver', 700)]);
    a.saveToStorage('borebill_attendance', [{ id: `att_w1_${TODAY}`, workerId: 'w1', workerName: 'Kumar · W1', date: TODAY, status: 'present', rigId: null }]);
    a.saveToStorage('borebill_cash', []);
    a.saveToStorage('borebill_tools', [
        { id: 'b1', tool: 'bit', size: '6.5', code: 'KB-1023', brand: 'Kingdream', from: 'Balaji Traders', status: 'active', purchasedOn: '2026-10-01', rigId: 'local', price: 9200 },
        { id: 'h1', tool: 'hammer', size: '6.5', brand: 'Mission', code: '7', status: 'active', purchasedOn: '2026-09-01', rigId: 'local', price: 38000 }
    ]);
    a.history = [{ id: 'f1', billNo: 'SM-1', billDate: TODAY, createdAt: `${TODAY}T10:00:00Z`, custName: 'Murugan', snapshot: { docType: 'INVOICE', totalDepth: 400, grandTotal: 60000 }, payments: [] }];
    a.saveToStorage('borebill_history', a.history);
}, TODAY);
await wait(300);

await step('S1 Menu: Staff and Expenses & cash tiles with live lines', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(400);
    const t = await tiles();
    const staff = t.find((x) => /^Staff/.test(x)) || '';
    const exp = t.find((x) => /^Expenses/.test(x)) || '';
    check('S1 Staff tile "1/3 today · ₹900 to pay"', /1\/3 today · ₹900 to pay/.test(staff), t);
    check('S1b Expenses tile', !!exp, t);
    check('S1c order: Staff, Expenses & cash, then Stock', t.findIndex((x) => /^Staff/.test(x)) < t.findIndex((x) => /^Expenses/.test(x)) && t.findIndex((x) => /^Expenses/.test(x)) < t.findIndex((x) => /^Stock/.test(x)), t);
    const soon = await app(() => [...document.querySelectorAll('#comingSoonCard .cs-name')].map((x) => x.textContent));
    check('S1d Coming soon: only Profit & Loss', soon.join('|') === 'Profit & Loss', soon);
    await p.screenshot({ path: `${OUT}/s1-menu.png` });
});
await step('S2 Staff popup: today 1/3, ₹900 to pay, Add staff + Mark today, every person with today and money', async () => {
    await tapTile(/^Staff/); await wait(400);
    const t = await top();
    check('S2 Staff popup: "At work today 1 / 3", "₹900", "2 not marked today", Add staff, Mark today',
        /Staff/.test(t) && /At work today/.test(t) && /1\s*\/ 3/.test(t) && /₹900/.test(t) && /2 not marked today/.test(t) && /Add staff/.test(t) && /Mark today/.test(t), t);
    const rows = await app(() => [...document.querySelectorAll('.tt-sheet .sf-person')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()));
    check('S2b three people: Kumar present "To pay ₹900", Ravi and Selvam not marked "Settled"',
        rows.length === 3 && rows.some((r) => /Kumar · W1 Present · ₹900\/day Operator To pay ₹900/.test(r)) && rows.filter((r) => /Not marked/.test(r) && /Settled/.test(r)).length === 2, rows);
    const probs = await popupProblems('Staff');
    check('S2c nothing overlapping in the Staff popup', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/s2-staff.png` });
});
await step('S3 Mark today → All present → back: Staff popup and Menu tile show 3/3', async () => {
    await clickIn(/^Mark today$/); await wait(400);
    const h = await sheets();
    check('S3a Attendance & wages opens on top of Staff', h.join('|') === 'Staff|Attendance & wages', h);
    await clickIn(/^All present$/); await wait(300);
    await closeTop(); await wait(300);
    const t = await top();
    check('S3b Staff popup now 3 / 3, "All marked today", wages ₹2,200', /3\s*\/ 3/.test(t) && /All marked today/.test(t) && /₹2,200/.test(t), t);
    await closeTop(); await wait(300);
    const staff = (await tiles()).find((x) => /^Staff/.test(x)) || '';
    check('S3c Menu tile "3/3 today · ₹2,200 to pay"', /3\/3 today · ₹2,200 to pay/.test(staff), staff);
});
const pickSeg = (name, label) => app((name, label) => { const r = [...document.querySelectorAll(`input[name="${name}"]`)].find((i) => i.closest('label').innerText.trim() === label); r?.click(); return !!r; }, name, label);
const msg = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.sf-form .tt-msg:not([hidden]), .tt-msg:not([hidden])')?.innerText || '');
await step('S4 Add staff: only the name a must (mobile optional), Aadhaar 12 digits, per month, + chips, advance already with them', async () => {
    await tapTile(/^Staff/); await wait(400);
    await clickIn(/^Add staff$/); await wait(400);
    const h = await sheets();
    check('S4a "Add staff" opens on top of Staff', h.join('|') === 'Staff|Add staff', h);
    const probs = await popupProblems('Add staff');
    check('S4b nothing overlapping in Add staff', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/s4-add-staff.png` });
    await clickIn(/^Add staff$/); await wait(200);
    check('S4c empty: "Enter the name."', /Enter the name/.test(await msg()), await msg());
    await type('#sfNamenew', 'Murugan');
    check('S4d mobile is optional', await app(() => /optional/.test(document.querySelector('label[for="sfPhonenew"]').textContent)));
    await pickSeg('sfKindnew', 'Per month'); await wait(100);
    const lab = await app(() => document.querySelector('label[for="sfAmtnew"]').textContent);
    check('S4e Per month: box says "Monthly salary (₹)"', lab === 'Monthly salary (₹)', lab);
    await type('#sfAmtnew', '15000');
    await type('#sfOpennew', '5000');
    await type('#sfAddrnew', '12, North Street, Kangeyam');
    await type('#sfAadnew', '1234');
    await clickIn(/^Add staff$/); await wait(200);
    check('S4f Aadhaar 4 digits: "Aadhaar number has 12 digits."', /12 digits/.test(await msg()), await msg());
    await type('#sfAadnew', '234567890124');
    await clickIn(/^\+ Blood group$/); await wait(100);
    await type('#sfbloodnew', 'B+');
    await clickIn(/^\+ Your own field$/); await wait(100);
    await app(() => { const [l, v] = document.querySelectorAll('.sf-own-row input'); l.value = 'PAN'; v.value = 'ABCDE1234F'; });
    await clickIn(/^Add staff$/); await wait(500);
    const after = await sheets();
    const w = await app(() => (window.boreBillApp.loadFromStorage('borebill_workers', []) || []).find((x) => x.name === 'Murugan'));
    check('S4g saved without a mobile: back on Staff; per month 15,000, the Aadhaar number never on the phone, B+, PAN, advance before joining 5,000',
        after.join('|') === 'Staff' && w && !w.phone && w.wages[0].perMonth === 15000 && !w.aadhaar && !JSON.stringify(w).includes('5678') && w.blood === 'B+' && w.own[0].label === 'PAN' && w.opening.amount === 5000, { after, w });
    const row = await app(() => [...document.querySelectorAll('.tt-sheet .sf-person')].find((b) => /Murugan/.test(b.innerText))?.innerText.replace(/\s+/g, ' '));
    check('S4h Murugan in the list: "₹15,000/month", "Advance left ₹5,000"', /₹15,000\/month/.test(row || '') && /Advance left ₹5,000/.test(row || ''), row);
});
await step('S5a Tap a name: the ledger. Give advance → advance still with them; attendance; details (canvas L1, L2, 22 Dec 2026)', async () => {
    await app(() => [...document.querySelectorAll('.tt-sheet .sf-person')].find((b) => /Kumar/.test(b.innerText)).click()); await wait(500);
    let t = await top();
    check('S5a Kumar page: "To pay Kumar ₹900", Give advance, Pay wages, Earned / Given / Days, Attendance / Details / Share',
        /Kumar · W1/.test(t) && /To pay Kumar\s+₹900/.test(t) && /Give advance/.test(t) && /Pay wages/.test(t) && /Earned\s+₹900/.test(t) && /Given\s+₹0/.test(t) && /Days\s+1/.test(t) && /Attendance/.test(t) && /Details/.test(t) && /Share/.test(t), t);
    const probs = await popupProblems('Kumar · W1');
    check('S5b nothing overlapping on the person page', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/s5-person.png` });
    await clickIn(/^Give advance$/); await wait(300);
    await type('.tt-sheet:last-of-type input[id^="atAmt"]', '3000');
    const f = await app(() => ({ go: document.querySelector('.at-save').innerText.trim(), who: document.querySelector('.lg-whobox')?.hidden, txt: [...document.querySelectorAll('.tt-sheet')].pop().innerText }));
    check('S5c form: "Save ₹3,000 advance", one person = no "Who gave" question, says whose cash goes down', f.go === 'Save ₹3,000 advance' && f.who === true && /₹3,000 goes out of your cash in hand/.test(f.txt), f);
    await app(() => { const b = document.querySelector('.at-save'); b.click(); b.click(); }); await wait(500);
    const n = await app(() => window.boreBillApp.loadFromStorage('borebill_cash', []).filter((e) => e.type === 'advance' && e.workerId === 'w1').length);
    t = await top();
    check('S5c2 two quick taps save one advance: "Advance still with Kumar ₹2,100", about 3 more days', n === 1 && /Advance still with Kumar\s+₹2,100/.test(t) && /About 3 more days/.test(t), { n, t });
    const book = await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.lg-row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
    check('S5d lines: Advance ₹3,000 on top with Advance ₹2,100 after it, then Worked 1 day ₹900, To pay ₹900', /Advance Cash.* ₹3,000 Advance ₹2,100/.test(book[0] || '') && /Worked 1 day .*₹900 To pay ₹900/.test(book[1] || ''), book);
    await clickIn(/^Attendance$/); await wait(400);
    const cal = await app(() => ({ present: document.querySelectorAll('.tt-sheet .sp-cal-d.is-present').length, key: document.querySelector('.sp-cal-key')?.innerText.replace(/\s+/g, ' ') }));
    check('S5f Attendance: calendar with today green, "Present 1"', cal.present === 1 && /Present 1/.test(cal.key), cal);
    await app(() => document.querySelector('.tt-sheet .sp-cal-d.is-present').click()); await wait(200);
    await pickSeg(await app(() => document.querySelector('.sp-cal-pick input').name), 'Absent'); await wait(400);
    await closeTop(); await wait(300);
    t = await top();
    check('S5g today changed to Absent: the ledger under it already says advance ₹3,000', /Advance still with Kumar\s+₹3,000/.test(t), t);
    await clickIn(/^Details$/); await wait(400);
    t = await top();
    check('S5h Details: Work Operator, no Call / WhatsApp without a mobile, Edit, Make inactive, Delete (owner)', /Operator/.test(t) && !/WhatsApp/.test(t) && /Edit/.test(t) && /Make inactive/.test(t) && /Delete/.test(t), t);
    await clickIn(/^Edit/); await wait(400);
    const h = await sheets();
    const same = await app(() => !!document.querySelector('.tt-sheet:last-of-type .sf-form') || !![...document.querySelectorAll('.tt-sheet')].pop().querySelector('.sf-form'));
    check('S5i Edit opens the same staff form ("Edit Kumar")', h.pop() === 'Edit Kumar' && same, h);
    await closeAll(); await wait(200);
});
await step('S5 Expenses & cash tile opens the Expenses & cash page', async () => {
    await tapTile(/^Expenses/); await wait(400);
    const h = await sheets();
    check('S5 Expenses page, no popup', !h.length && await app(() => document.querySelector('.tab-panel.active').id === 'tab-expenses' && !!document.querySelector('.ex-add')), h);
    await closeAll(); await wait(200);
});
await step('S6 Buying a bit: everything on one page; phone Back closes it', async () => {
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => /^Bits/.test(x.innerText.trim())).click()); await wait(500);
    await clickIn(/^Buy a bit$/); await wait(400);
    await app(() => document.querySelector('.lg-from').click()); await wait(300);
    await app(() => [...document.querySelectorAll('.tt-pick')].find((x) => /Balaji/.test(x.innerText)).click()); await wait(300);
    const r = await app(() => ({ from: document.querySelector('.lg-from')?.innerText || '', price: document.getElementById('bbPrice')?.value, more: !!document.querySelector('.bb-more') }));
    check('S6a Balaji Traders picked, price 9200 filled, one more bit can be added', /Balaji Traders/.test(r.from) && r.price === '9200' && r.more, r);
    await p.screenshot({ path: `${OUT}/s6-bit.png` });
    await type('#bbCode', 'KB-2001'); await clickIn(/^Add one more bit$/); await wait(300);
    const n = await sheets();
    await app(() => window.history.back()); await wait(400);
    const asked = await app(() => { const o = document.querySelector('.unsaved-overlay'); const b = [...(o?.querySelectorAll('button') || [])].find((x) => /discard|don|without/i.test(x.innerText)); b?.click(); return !!o; }); await wait(300);
    const back = await sheets();
    check('S6b phone Back asks about the unsaved bill, then goes back to Bits only', asked && back.length === n.length - 1 && back[back.length - 1] === 'Bits', { n, back, asked });
    await closeAll(); await wait(200);
});
await step('S7 Work details: + New bit → purchase popup → Save → the new bit is picked', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    await app(() => document.getElementById('workDueCard').click()); await wait(500); // → Work log (owner 7-A)
    await app(() => [...document.querySelectorAll('.tt-sheet .wl-row .tt-row')].find((b) => /Add details/.test(b.innerText)).click()); await wait(500);
    await app(() => document.querySelector('.tt-sheet .is-bit .wk-chg').click()); await wait(250);
    await app(() => document.querySelector('.tt-sheet .is-bit .wt-change').click()); await wait(300);
    await app(() => document.querySelector('.tp-add').click()); await wait(400);
    const h = await sheets();
    check('S7a Change → Which bit? → Add new bit', h.join('|') === 'Work log|Work details|Which bit?|Add new bit', h);
    await type('#tpCode', 'KB-3001');
    await type('#tpPrice', '9000');
    await clickIn(/^More details/); await wait(500);
    const full = await app(() => ({ code: document.getElementById('bbCode')?.value, price: document.getElementById('bbPrice')?.value }));
    check('S7b More details → the purchase bill with what was typed', full.code === 'KB-3001' && full.price === '9000', full);
    await app(() => document.querySelector('.bb-go').click()); await wait(600);
    const r = await app(() => {
        const all = [...document.querySelectorAll('.tt-sheet')]; const s = all.pop();
        return { title: s?.querySelector('h2')?.textContent, n: all.length, bit: s.querySelector('.is-bit .wt-ht strong')?.textContent, mm: s?.querySelector('input[aria-label="Bit size in mm"]')?.value };
    });
    check('S7c back in Work details: KB-3001 picked (165 mm)', r.title === 'Work details' && r.bit === 'KB-3001' && r.mm === '165', r);
    await p.screenshot({ path: `${OUT}/s7-work.png` });
    await closeAll();
});
await step('S8 360 px: Staff popup fits', async () => {
    await p.setViewport({ width: 360, height: 760, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(400);
    await p.waitForFunction(() => window.boreBillApp && document.getElementById('menuTiles'), { timeout: 15000 }); await wait(500);
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(300);
    await tapTile(/^Staff/); await wait(400);
    const probs = await popupProblems('Staff');
    check('S8 360 px: nothing overlapping or cut in the Staff popup', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/s8-staff-360.png` });
    await app(() => [...document.querySelectorAll('.tt-sheet .sf-person')].find((b) => /Murugan/.test(b.innerText)).click()); await wait(500);
    const probs2 = await popupProblems('Murugan · OP-001');
    check('S8b 360 px: Murugan page fits', probs2.length === 0, probs2);
    await p.screenshot({ path: `${OUT}/s8-person-360.png` });
    await closeAll();
});
await step('S9 two rigs, all workers in the Office: Mark attendance opens on All rigs with them in the list (not an empty Rig 1)', async () => {
    await closeAll();
    await app(() => {
        const R1 = '00000000-0000-4000-8000-0000000051a1';
        const rigs = [{ id: R1, name: 'Rig 1', is_default: true, active: true, archived: false }, { id: '00000000-0000-4000-8000-0000000051a2', name: 'Rig 2', active: true, archived: false }];
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role: 'owner', perms: {}, rigs, companies: [], invites: [], currentRigId: R1, updatedAt: Date.now() }));
    });
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(300);
    await tapTile(/^Staff/); await wait(400);
    await clickIn(/^Mark today$/); await wait(400);
    const r = await app(() => ({ place: [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.tt-seg input:checked')].map((i) => i.closest('label').innerText.trim()), rows: document.querySelectorAll('.tt-sheet .at-row').length }));
    check('S9 All rigs picked, 4 workers listed', r.place.includes('All rigs') && r.rows === 4, r);
    await closeTop(); await wait(300);
    await clickIn(/^Add staff$/); await wait(400);
    const rig = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { rigs: [...s.querySelectorAll('.sf-rigs label')].map((l) => l.innerText.trim()), add: !!s.querySelector('.sf-rigs .sf-chip-add') }; });
    check('S9b Add staff (owner, 2 rigs): Rig 1 / Rig 2 / Office chips; no Add rig here (only in Rigs & vehicles)', rig.rigs.join('|') === 'Rig 1|Rig 2|Office' && !rig.add, rig);
});
await step('S10 attendance reminder at the hour the owner chooses (owner, 25 Dec 2026)', async () => {
    await closeAll();
    const row = () => app(() => document.querySelector('.tt-sheet .at-remind')?.innerText.replace(/\s+/g, ' ').trim());
    const card = () => app(() => { const c = document.getElementById('attendCard'); return c.hidden ? null : { t: c.ntRow.title, s: c.ntRow.sub }; });
    await tapTile(/^Staff/); await wait(400);
    check('S10a off until they choose a time; nothing under the bell', /^Attendance reminder Off\. Choose your time Set time$/.test(await row()) && !(await card()), await row());
    await clickIn(/^Set time$/); await wait(300);
    await app(() => [...document.querySelectorAll('.pr-chip')].find((b) => b.textContent === '7 PM').click()); await wait(200);
    const t = await top();
    check('S10b one tap on 7 PM turns it on', /Every day at 7 PM/.test(t) && (await app(() => JSON.parse(localStorage.getItem('drillrig_attend_remind')).hour)) === 19, t);
    check('S10c the popup fits', (await popupProblems('Attendance reminder')).length === 0, await popupProblems('Attendance reminder'));
    await p.screenshot({ path: `${OUT}/s10-remind.png` });
    await p.select('#atHour', '0'); await wait(300); // midnight: its time has come at any hour of the test
    await closeTop(); await wait(400);
    check('S10d the Staff row says the time', /^Attendance reminder Every day at 12 AM Change$/.test(await row()), await row());
    await p.screenshot({ path: `${OUT}/s10-staff.png` });
    const c = await card();
    check('S10e under the bell: Mark today\'s attendance, how many are left', c?.t === 'Mark today\'s attendance' && /^\w+day: (\d of 4 not marked yet|nobody is marked yet)$/.test(c.s), c);
    await closeAll();
    await app(() => document.getElementById('headerBellBtn').click()); await wait(500);
    await p.screenshot({ path: `${OUT}/s10-bell.png` });
    await app(() => [...document.querySelectorAll('.nr-row')].find((b) => /attendance/.test(b.innerText)).click()); await wait(500);
    check('S10f a tap opens Mark today', /Present/.test(await top()) && /Kumar/.test(await top()), (await sheets()));
    await clickIn(/^All present$/); await wait(500);
    check('S10g all marked: the reminder is gone', !(await card()), await card());
    await closeAll();
});
await finish();
