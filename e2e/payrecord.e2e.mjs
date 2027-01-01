// Record payment, the new look (owner's pick A, 1 Jan 2027): one balance, a big amount, Save says what it saves and stands above
// the number keys, the payments so far fold to one line.   E2E_BASE=… node e2e/payrecord.e2e.mjs
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, clickId, step, freshCompany, finish, popupProblems } = await startHarness('payrecord');
const RIG = '11111111-1111-4111-8111-111111111111';
const size = async (w, h = 860) => { await p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true, deviceScaleFactor: 1.5 }); await wait(200); };
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const text = (id) => app((id) => { const n = document.getElementById(id); return n && n.getClientRects().length ? n.innerText.replace(/\s+/g, ' ').trim() : ''; }, id);
const save = () => app(() => { const b = document.getElementById('rpmSavePaymentBtn'); return [b.innerText.trim(), b.disabled]; });
const put = async (id, v) => { await app(([id, v]) => { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]); await wait(120); };
const key = async (k) => { await app((k) => { const b = document.querySelector(`.np-pad .ap-key[data-k="${k}"]`); const o = { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 1, isPrimary: true, button: 0 }; b.dispatchEvent(new PointerEvent('pointerdown', o)); b.dispatchEvent(new PointerEvent('pointerup', o)); }, k); await wait(110); };
const bill = (id = 'r1') => app((id) => { const b = window.boreBillApp.history.find((x) => x.id === id); return { pays: b.payments.map((x) => ({ a: x.amount, m: x.mode, d: x.date, n: x.note || '', disc: x.discount || 0 })), due: window.boreBillApp.getBillPendingAmount(b) }; }, id);
const open = async (id = 'r1') => { await app((id) => window.boreBillApp.openRecordPaymentModal(id), id); await wait(500); };
const shut = async () => { await app(() => window.boreBillApp.closeRecordPaymentModal()); await wait(200); };

await size(411);
await freshCompany();
await app((RIG) => {
    const a = window.boreBillApp; const d = a.toLocalYMD(new Date());
    const b = (id, no, total, payments, name = 'Selvam', place = 'Rasipuram') => ({ id, billNo: no, billDate: d, createdAt: `${d}T03:00:00Z`, custName: name, custLocation: place, rigId: RIG, payments, snapshot: { docType: 'INVOICE', totalDepth: 600, grandTotal: total, totalBeforePaymentDiscount: total } });
    a.history = [b('r1', '201', 118500, [{ id: 'p1', date: '2026-11-20', amount: 50000, mode: 'Cash' }, { id: 'p2', date: '2026-11-22', amount: 20000, mode: 'UPI', note: 'by his son' }]), b('r2', '202', 48000, []),
        b('r3', '203', 9876543, [{ id: 'q1', date: '2026-11-20', amount: 1234567, mode: 'Bank' }], 'Venkatasubramanian Muthukumarasamy Gounder', 'Thiruvannamalai Collectorate back side'), b('r4', '204', 30000, [{ id: 'z1', date: '2026-11-20', amount: 30000, mode: 'Cash' }])];
    a.history.forEach((x) => a.syncBillPaymentSnapshot(x)); a.saveToStorage('borebill_history', a.history);
}, RIG);
await wait(300);

await step('P1 the page', async () => {
    await open();
    check('P1a balance, received, total', await text('rpmDueBox') === 'Balance to collect ₹48,500 ₹70,000 received of ₹1,18,500', await text('rpmDueBox'));
    check('P1b full, and the two round amounts below it', (await text('rpmQuickAmounts')) === 'Full ₹48,500 ₹25,000 ₹10,000', await text('rpmQuickAmounts'));
    const m = await app(() => [...document.querySelectorAll('#rpmModePills .rpm-mode-pill')].map((b) => [b.innerText.trim(), !!b.querySelector('svg')]));
    check('P1c four ways with a picture, and Other', JSON.stringify(m) === '[["Cash",true],["UPI",true],["Bank",true],["Cheque",true],["Other",false]]', m);
    check('P1d the payments fold to one line', await text('rpmHistoryToggle') === '2 payments received See, change or remove ₹70,000' && await text('rpmHistoryList') === '', [await text('rpmHistoryToggle'), await text('rpmHistoryList')]);
    check('P1e nothing typed: nothing to save', JSON.stringify(await save()) === '["Save payment",true]', await save());
    check('P1f the old boxes and the second title are gone', await app(() => !document.querySelector('.rpm-pay-trio, .rpm-grid-2') && !document.getElementById('rpmFormHead').getClientRects().length));
});
await step('P2 the pad: Save above the keys', async () => {
    check('P2a the pad stands there, Save on it, no Done', await app(() => !!document.querySelector('.np-pad .np-save')?.getClientRects().length && !document.querySelector('.np-pad .np-done').getClientRects().length));
    for (const k of ['2', '5', '.', '0']) await key(k);
    await wait(200);
    const v = await app(() => [document.getElementById('rpmAmountInput').value, document.querySelector('.np-save').innerText, document.querySelector('.rpm-amount .mb-words').innerText]);
    check('P2b typed: the button says it', v[0] === '25000' && v[1] === 'Save ₹25,000, Cash' && /twenty.five thousand rupees/i.test(v[2]), v);
    for (const w of [360, 375, 411, 430]) {
        await size(w); await app(() => document.getElementById('rpmAmountInput').focus()); await wait(250); await shot(`pad-${w}`);
        const o = await app(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const pad = r('.np-pad'); return { amt: Math.round(pad.top - r('.rpm-amount-box').bottom), modes: Math.round(pad.top - r('#rpmModePills').bottom), h: innerHeight }; });
        check(`P2c ${w}: the amount and the ways to pay are in sight above the pad`, o.amt > 0 && o.modes >= -2, o);
        const x = await popupProblems(`pad ${w}`); check(`P2d ${w}: nothing cut`, x.length === 0, x);
    }
    await size(360, 640); await wait(200); await shot('pad-360x640'); check('P2e small phone: the amount is in sight', await app(() => document.querySelector('.np-pad').getBoundingClientRect().top > document.querySelector('.rpm-amount-box').getBoundingClientRect().bottom)); await size(411);
    await app(() => { document.querySelector('#rpmModePills [data-mode="UPI"]').click(); }); await wait(250);
    check('P2f another way to pay: said on the button', (await save())[0] === 'Save ₹25,000, UPI', await save());
    check('P2g still to collect after this', /^Still to collect after this ₹23,500/.test(await text('rpmAfter')), await text('rpmAfter'));
});
await step('P3 day, remark, discount only when needed', async () => {
    check('P3a one row of three', await app(() => [...document.querySelectorAll('.rpm-more .rpm-chip')].map((x) => x.innerText.trim()).join()) === 'Today,Remark,Discount');
    await app(() => { const i = document.getElementById('rpmDateInput'); i.value = '2026-11-25'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(120);
    check('P3b another day is said', /^25 Nov$/.test(await text('rpmDateText')), await text('rpmDateText'));
    await clickId('rpmNoteToggleBtn'); await wait(150); check('P3c the remark box comes', await app(() => !!document.getElementById('rpmNoteInput').getClientRects().length)); await put('rpmNoteInput', 'GPay from his brother');
    for (const w of [360, 411, 430]) { await size(w); const x = await popupProblems(`form ${w}`); check(`P3d ${w}: nothing cut`, x.length === 0, x); await shot(`form-${w}`); }
    await size(411); await clickId('rpmSavePaymentBtn'); await wait(600);
    const b = await bill(); const l = b.pays.at(-1);
    check('P3e saved as typed', l.a === 25000 && l.m === 'UPI' && l.d === '2026-11-25' && l.n === 'GPay from his brother' && b.due === 23500, b);
});
await step('P4 after saving', async () => {
    const t = await text('rpmSavedPanel'); check('P4a says it, with what is left', /Payment saved/.test(t) && /₹25,000/.test(t) && /₹23,500/.test(t), t);
    check('P4b the receipt first, then Add another and Done', await app(() => [...document.querySelectorAll('#rpmSavedPanel .rpm-saved-btn')].map((x) => x.innerText.trim()).join()) === 'Send receipt on WhatsApp,Add another,Done');
    for (const w of [360, 411]) { await size(w); const x = await popupProblems(`saved ${w}`); check(`P4c ${w}: nothing cut`, x.length === 0, x); await shot(`saved-${w}`); } await size(411);
    await clickId('rpmSavedAgainBtn'); await wait(300);
    check('P4d a fresh form: today, no remark, Cash still as chosen before', await text('rpmQuickAmounts') === 'Full ₹23,500 ₹10,000 ₹5,000' && !await text('rpmNoteInput') && (await save())[1] === true, [await text('rpmQuickAmounts'), await save()]);
});
await step('P5 the last of it', async () => {
    await put('rpmAmountInput', '20000'); await clickId('rpmDiscountToggleBtn'); await wait(250);
    check('P5a Discount: what is left stands in it', await app(() => document.getElementById('rpmDiscountInput').value) === '3500' && /closes the bill/.test(await text('rpmCheckLine')), await text('rpmCheckLine'));
    await shot('discount'); await put('rpmDiscountInput', '9999'); check('P5b too much: said, not saved', /more than the balance/.test(await text('rpmCheckLine')) && (await save())[1], await text('rpmCheckLine')); await put('rpmDiscountInput', '3500');
    await clickId('rpmSavePaymentBtn'); await wait(600); const b = await bill(); check('P5c the bill is closed', b.due === 0 && b.pays.at(-1).disc === 3500, b); await shot('full'); await shut();
});
await step('P6 change, remove, no payments, very long', async () => {
    await open('r4'); check('P6a fully paid: the list is open by itself, no form', /20 Nov/.test(await text('rpmHistoryList')) && !await text('rpmAddPaymentFormCard') && /Fully paid/.test(await text('rpmDueBox')), await text('rpmHistoryList')); await shot('paid');
    await app(() => document.querySelector('#rpmHistoryList .rpm-hi-edit-btn').click()); await wait(400);
    check('P6b changing one: its own title, Save change', /Change payment 1 Cancel/.test(await text('rpmFormHead')) && (await save())[0] === 'Save change', [await text('rpmFormHead'), await save()]); await shot('change');
    await put('rpmAmountInput', '29000'); await clickId('rpmSavePaymentBtn'); await wait(500); check('P6c changed', (await bill('r4')).due === 1000, await bill('r4')); await shut();
    await open('r2'); check('P6d no payment yet: no empty list', !await text('rpmHistorySection') && await text('rpmTotalPaidVal') === '₹0'); await shut();
    await open('r3'); for (const w of [360, 411]) { await size(w); const x = await popupProblems(`long ${w}`); check(`P6e ${w}: long name and crores fit`, x.length === 0, x); await shot(`long-${w}`); } await size(411);
    await clickId('rpmHistoryToggle'); await wait(300); check('P6f a tap opens the list', /₹12,34,567/.test(await text('rpmHistoryList')), await text('rpmHistoryList')); await shut();
});
await finish();
