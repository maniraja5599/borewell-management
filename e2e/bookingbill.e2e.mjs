// From a booking to its bill (owner, 25 Dec 2026, canvas boards 18F, 18G): nothing typed twice, no advance missed or counted twice.
//   npx vite preview --port 4173   ·   node e2e/bookingbill.e2e.mjs
import { startHarness, wait } from './harness.mjs';
import { accessOf, RIGS } from './tenrigs-data.mjs';
import { putList, tools } from './bookings-data.mjs';

const h = await startHarness('bookingbill');
const { p, OUT, check, app, step, freshCompany, finish, closeSheets, typeInto, clickId } = h;
const { top, tap, type, one, page } = tools(h);
const go = async (t) => { await app((t) => window.boreBillApp.switchTab(t, false, false), t); await wait(300); };
const st = () => app(() => { const s = window.boreBillApp.state; return { name: s.custName, village: s.custLocation, adv: Number(s.advancePaidAmount), type: s.drillingType, dia: s.boreDia, booking: s.bookingId || '', depth: Number(s.totalDepth) || 0 }; });
const bills = () => app(() => window.boreBillApp.history.filter((x) => !x.deleted).map((x) => ({ id: x.id, no: x.billNo, booking: x.bookingId, pays: (x.payments || []).map((y) => [y.id, y.amount, y.date, y.mode]), type: x.snapshot?.docType, due: x.snapshot?.balancePayable, rig: x.rigId })));
/** An old bill opens to look at; its button turns it into one that can be changed. */
const openOld = async (id) => { await app((id) => window.boreBillApp.loadBillFromHistory(id), id); await wait(450); if (await app(() => window.boreBillApp.isSavedBillReadOnly)) { await clickId('saveBillHistoryBtn'); await wait(300); } };
const save = async () => { await clickId('saveBillHistoryBtn'); await wait(700); };
const done = async () => { await app(() => { document.getElementById('postSaveNewBillBtn')?.click(); }); await wait(300); await closeSheets(); };
const got = () => app(() => { window.boreBillApp.switchTab('tab-home', false, false); return document.getElementById('tab-home').innerText.replace(/\s+/g, ' '); });

await freshCompany();
await step('the bill takes everything', async () => {
    await putList(app);
    await app(() => window.boreBillApp.openBooking('b1')); await wait(300); await tap('#bkBill'); await wait(600);
    const s = await st();
    check('F1 customer, village, work, size and advance', s.name === 'Gopal' && s.village === 'Tiruppur' && s.adv === 15000 && s.type === 'new' && s.booking === 'b1', s);
    check('F2 the feet are not filled: they are typed after drilling', !s.depth, s);
    const card = await page('fromBookingCard');
    check('F3 the card shows each advance', /From the booking of.*About 500 ft was told.*UPI.*− ₹10,000.*Cash.*− ₹5,000/.test(card), card);
    check('F4 the Advance box is locked and says where to change it', await app(() => document.getElementById('advancePaidAmount').readOnly && /Booking/.test(document.getElementById('advanceLockedHint').innerText)));
    await p.screenshot({ path: `${OUT}/bb-card.png` });
    await app(() => window.boreBillApp.openAdvance('b1')); await wait(250); await type('bkAmt', '1000'); await tap('#bkAdvSave');
    check('F5 an advance added now comes to the bill at once', (await st()).adv === 16000 && /1,000/.test(await page('fromBookingCard')), await st());
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    check('F6 the app closed in between: still from the booking', (await st()).booking === 'b1' && (await st()).adv === 16000 && await app(() => !document.getElementById('fromBookingCard').hidden), await st());
    await go('tab-bill'); await typeInto('totalDepth', 500); await wait(200); await save();
    const [b] = await bills();
    check('F7 three payments, each with its own day; not a fourth', b?.pays.length === 3 && b.pays.map((x) => x[1]).join() === '10000,5000,1000' && b.pays[0][2] < b.pays[2][2] && b.booking === 'b1', b);
    check('F8 the booking knows its bill', (await one('b1')).billId === b.id && Boolean((await one('b1')).billedAt), await one('b1'));
    await done();
    check('F9 Bookings: Bill made, not coming any more', await app(() => { window.boreBillApp.openBookings(); return true; }) && /4 coming/.test(await top()) && !/Today.*Gopal/.test(await top()), await top());
    await closeSheets();
    await app(() => window.boreBillApp.openBooking('b1')); await wait(250);
    check('F10 its page opens the bill', /Open the bill/.test(await top()) && !/Make the bill/.test(await top()), await top());
    await closeSheets();
});

await step('saved bill changed, deleted, brought back', async () => {
    const [b] = await bills();
    await openOld(b.id);
    await typeInto('totalDepth', 520); await wait(150); await save();
    const [c] = await bills();
    check('S1 changed: the payments are the same', c.pays.length === 3 && c.booking === 'b1' && await app(() => window.boreBillApp.history[0].snapshot.totalDepth) === 520, c);
    await done();
    await app((id) => { const a = window.boreBillApp; a.history = a.history.filter((x) => x.id !== id); a.saveToStorage('borebill_history', a.history); window.dispatchEvent(new CustomEvent('drillrig:history-changed')); }, b.id);
    await app(() => { const a = window.boreBillApp; a.history = [{ id: 'other', billNo: 'SM-90', billDate: '2026-12-01', createdAt: '2026-12-01T00:00:00Z', custName: 'X', payments: [], snapshot: { docType: 'INVOICE', grandTotal: 100, totalDepth: 10 } }]; a.saveToStorage('borebill_history', a.history); });
    await app(() => window.boreBillApp.openBooking('b1')); await wait(300);
    check('S2 the bill is deleted: the booking is open again, with its advance', /Make the bill/.test(await top()) && /Advance ₹16,000/.test(await top()), await top());
    await closeSheets();
});

await step('typing the bill straight away: the app reminds of the booking', async () => {
    await putList(app); await go('tab-bill');
    await app(() => { const a = window.boreBillApp; a.startNewBill({ fresh: true, quiet: true }); a.selectCustomerIntoBill({ id: 'zz', name: 'Selvam', phone: '9843055555', village: 'Kangeyam' }); }); await wait(700);
    check('G1 "has a booking"', /Selvam has a booking.*Use this booking/.test(await top()), await top());
    await tap('#bkUseNo'); await wait(200);
    check('G2 "another bore": nothing comes', !(await st()).booking);
    await app(() => window.boreBillApp.selectCustomerIntoBill({ id: 'zz', name: 'Selvam', phone: '9843055555', village: 'Kangeyam' })); await wait(500);
    check('G3 and it is not asked again on this bill', !/has a booking/.test(await top()), await top());
    await app(() => { const a = window.boreBillApp; a.startNewBill({ fresh: true, quiet: true }); a.selectCustomerIntoBill({ id: 'yy', name: 'Kept', phone: '9843066666', village: 'Karur' }); }); await wait(700);
    check('G4 money kept from a cancelled booking is offered', /Kept from a cancelled booking.*₹3,000/.test(await top()), await top());
    await tap('#bkUse'); await wait(300);
    await typeInto('totalDepth', 300); await wait(150); await save();
    const b = (await bills()).find((x) => x.booking === 'b6');
    check('G5 it goes into the bill once', b?.pays.length === 1 && b.pays[0][1] === 3000 && (await one('b6')).billId === b.id, [b, await one('b6')]);
    await done();
});

await step('"Not this", a half typed bill, two phones', async () => {
    await putList(app);
    await app(() => window.boreBillApp.openBooking('b1')); await wait(250); await tap('#bkBill'); await wait(500);
    await clickId('bkDrop'); await wait(300);
    const s = await st();
    check('D1 the bill stays, the advance goes back to the booking', s.name === 'Gopal' && !s.adv && !s.booking && !(await one('b1')).billId && await app(() => document.getElementById('fromBookingCard').hidden && !document.getElementById('advancePaidAmount').readOnly), s);
    await typeInto('totalDepth', 400); await wait(150);
    await app(() => window.boreBillApp.openBooking('b2')); await wait(250); await tap('#bkBill'); await wait(300);
    check('D2 a half typed bill is never cleared without asking', /half typed.*For Gopal/.test(await top()) && (await st()).depth === 400, await top());
    await tap('#bkClearHalf'); await wait(600);
    check('D3 then the new one', (await st()).name === 'Selvam' && (await st()).type === 'repair' && (await st()).booking === 'b2', await st());
    await app(() => { const a = window.boreBillApp; const l = a.loadFromStorage('borebill_bookings', []); a.history = [...a.history, { id: 'far', billNo: 'SM-500', billDate: '2026-12-25', createdAt: '2026-12-25T00:00:00Z', custName: 'Selvam', bookingId: 'b2', payments: [], snapshot: { docType: 'INVOICE', grandTotal: 1, totalDepth: 1 } }]; a.saveToStorage('borebill_history', a.history); a.saveToStorage('borebill_bookings', l.map((x) => (x.id === 'b2' ? { ...x, billId: 'far' } : x))); window.dispatchEvent(new CustomEvent('drillrig:bookings-changed')); }); await wait(300);
    check('D4 another phone made the bill meanwhile: this one lets go of the booking', !(await st()).booking, await st());
});

await step('quotation first, bill later', async () => {
    await putList(app);
    await app(() => { window.boreBillApp.startNewBill({ fresh: true, quiet: true }); window.boreBillApp.openBooking('b1'); }); await wait(300); await tap('#bkBill'); await wait(500);
    await app(() => document.querySelector('#docTypePills .doc-pill[data-doc="QUOTATION"]').click()); await wait(200);
    await typeInto('totalDepth', 500); await wait(150); await save();
    const q = (await bills()).find((x) => x.type === 'QUOTATION');
    check('Q1 a quotation takes no money and the booking stays open', q && q.pays.length === 0 && !(await one('b1')).billId, [q, await one('b1')]);
    await done();
    await openOld(q.id);
    check('Q1b on the quotation the Advance box is the booking\'s, locked', await app(() => document.getElementById('advancePaidAmount').readOnly && Number(document.getElementById('advancePaidAmount').value) === 15000));
    await typeInto('totalDepth', 550); await wait(150); await save();
    check('Q1c changed and saved again: still no money in a quotation', (await bills()).find((x) => x.id === q.id).pays.length === 0, await bills());
    await done(); await app(() => window.boreBillApp.openAdvance('b1')); await wait(250); await type('bkAmt', '2000'); await tap('#bkAdvSave'); await closeSheets();
    await openOld(q.id);
    await app(() => document.querySelector('#docTypePills .doc-pill[data-doc="INVOICE"]').click()); await wait(300); await save();
    const f = (await bills()).find((x) => x.booking === 'b1' && x.type === 'INVOICE');
    check('Q2 the Final Bill takes the advances', f?.pays.map((x) => x[1]).join() === '10000,5000,2000' && (await one('b1')).billId === f.id, [f, await one('b1')]);
    await done();
});

await step('agent without a name, and the rig of the booking', async () => {
    await app((a) => localStorage.setItem('drillrig_access_v1', JSON.stringify(a)), accessOf('owner', RIGS.slice(0, 3)));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
    await putList(app, { rigs: RIGS.map((r) => r.id) });
    await app(() => { window.boreBillApp.startNewBill({ fresh: true, quiet: true }); window.boreBillApp.openBooking('b3'); }); await wait(300); await tap('#bkBill'); await wait(700);
    const s = await app(() => ({ agent: window.boreBillApp.state.agentBooking?.agentName, village: window.boreBillApp.state.custLocation, name: window.boreBillApp.state.custName }));
    check('X1 the agent is on the bill, the name as on every such bill', s.agent === 'Muthu' && s.village === 'Palladam' && /Muthu/.test(s.name || 'Muthu'), s);
    await typeInto('totalDepth', 700); await wait(150); await save();
    const b = (await bills()).find((x) => x.booking === 'b3');
    check('X2 the bill is on the rig of the booking', b?.rig === RIGS[1].id, b);
    await done();
});

await step('money is counted once', async () => {
    await freshCompany(); await putList(app, { more: [] });
    await app(() => { const a = window.boreBillApp; const T = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()); a.history = [{ id: 'h0', billNo: 'SM-1', billDate: T, createdAt: new Date().toISOString(), custName: 'X', payments: [{ id: 'z', amount: 1000, date: T, mode: 'Cash' }], snapshot: { docType: 'INVOICE', grandTotal: 1000, totalDepth: 10 } }]; a.saveToStorage('borebill_history', a.history);
        const l = a.loadFromStorage('borebill_bookings', []); a.saveToStorage('borebill_bookings', l.map((b) => (b.id === 'b2' ? { ...b, payments: [{ id: 'n1', amount: 7000, date: T, mode: 'Cash', isAdvance: true }] } : b))); });
    await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
    const a = await got();
    check('M1 Home, Got today: the bill and the advance', /8,000/.test(a), a);
    await app(() => window.boreBillApp.openBooking('b2')); await wait(250); await tap('#bkBill'); await wait(500); await typeInto('oldBoreDepth', 100); await typeInto('totalDepth', 400); await wait(150); await save(); await done();
    const b = await got();
    check('M2 the bill is made: still the same money, not twice', /8,000/.test(b) && !/15,000/.test(b.replace(/Advance ₹15,000/gi, '')), b);
});

await finish();
