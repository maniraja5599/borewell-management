// Agent bills end to end, as a user does them: through an agent with no customer and with a customer,
// preview, save, Record Payment, the agent account (You gave / You got) and the bill paper.
// Since v2.51.0 there is one way only: the agent pays us the full bill and we give his commission
// separately (agentFull + owed). The commission is its own card (v2.52), shown once depth is typed;
// it starts on None but keeps the agent's last ₹ rates. All cloud traffic is blocked.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, clickId, step, freshCompany, finish } = await startHarness('agentflow');

// ---- small helpers on the top sheet ----
const topSheet = 'document.querySelectorAll(".tt-sheet")[document.querySelectorAll(".tt-sheet").length - 1]';
const clickInSheet = (label) => app((label, ts) => {
    const sh = eval(ts); if (!sh) return false;
    const t = (x) => x.textContent.replace(/\s+/g, ' ').trim();
    const b = [...sh.querySelectorAll('button, label')].find((x) => t(x) === label || t(x).startsWith(label) || (x.querySelector('strong') && t(x.querySelector('strong')) === label));
    if (!b) return false; b.click(); return true;
}, label, topSheet);
const typeSheet = (idPrefix, value) => app((pre, v, ts) => {
    const sh = eval(ts); const i = sh?.querySelector(`[id^="${pre}"]`); if (!i) return false;
    i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return true;
}, idPrefix, String(value), topSheet);
const sheetText = () => app((ts) => eval(ts)?.textContent.replace(/\s+/g, ' ') || '', topSheet);
const closeSheets = () => app(() => { document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()); });
const sheetCount = () => app(() => document.querySelectorAll('.tt-sheet').length);
const commText = () => app(() => { const c = document.getElementById('agentCommissionCard'); return c && !c.hidden ? c.textContent.replace(/\s+/g, ' ') : ''; });
const pickRule = async (type) => { await pickRadio('agbRule', type); await wait(300); };
const pickRadio = (name, value) => app((n, v) => { const r = document.querySelector(`input[name="${n}"][value="${v}"]`); if (!r) return false; r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); return true; }, name, value);
const typeCard = (id, v) => app((id, v) => { const i = document.getElementById(id); if (!i) return false; i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); return true; }, id, String(v));
const bills = () => app(() => window.boreBillApp.history.map((h) => ({ id: h.id, billNo: h.billNo, cust: h.custName, total: h.snapshot?.grandTotal, agent: h.agent || null, pays: (h.payments || []).map((x) => ({ id: x.id, amount: x.amount, mode: x.mode, ac: !!x.agentCommission })) })));
const saveBill = async () => { await clickId('saveBillHistoryBtn'); await wait(900); await app(() => { const pop = document.getElementById('billPreviewPopup'); if (pop && !pop.hidden) window.boreBillApp.closeBillPreviewPopup?.(); }); };
const newBill = async () => { await app(() => window.boreBillApp.startNewBill?.({ fresh: true }) ?? window.boreBillApp.startNewBill?.()); await wait(500); };
const customer = async (name) => { await app((n) => window.boreBillApp.selectCustomerIntoBill({ name: n, phone: '', village: 'Salem' }), name); await wait(300); };


const st = () => app(() => ({ name: document.getElementById('custName').value, picker: document.getElementById('quickCustPickerPanel')?.style.display, drill: document.getElementById('progDrillingSection')?.style.display, casing: document.getElementById('progCasingSection')?.style.display, sheets: document.querySelectorAll('.tt-sheet').length }));
const billOf = (id) => app((id) => { const a = window.boreBillApp; const h = a.history.find((x) => x.id === id); return { total: h.snapshot.grandTotal, paid: a.getBillPaidAmount(h), due: a.getBillPendingAmount(h), status: h.paymentStatus, agent: h.agent, pays: (h.payments || []).map((p) => ({ a: p.amount, m: p.mode, ac: !!p.agentCommission, note: p.note || '' })) }; }, id);
const ledger = (agentId) => app((id) => { const a = window.boreBillApp; a.openAgentAccount(id); const t = [...document.querySelectorAll('.tt-sheet')].pop()?.textContent.replace(/\s+/g, ' ') || ''; return t; }, agentId);
const pickAgent = async (name) => {
    await app(() => { const r = document.querySelector('input[name="agbBooking"][value="agent"]'); r.closest('label').click(); }); await wait(500);
    await app((n) => [...document.querySelectorAll('.tt-sheet .ag-row')].find((b) => b.textContent.includes(n))?.click(), name); await wait(700);
};
/** Preview → Save from the preview (the user's path). Returns the saved bill id. */
const previewAndSave = async (tag) => {
    await clickId('openBillPreviewBtn'); await wait(700); await p.screenshot({ path: `${OUT}/pv_${tag}.png` });
    const pv = await app(() => { const w = document.getElementById('billReceiptPreviewWrapper'); const pop = document.querySelector('.bpp-overlay'); return { shown: [w, pop].some((e) => e && !e.hidden && e.getBoundingClientRect().height > 100), text: (document.querySelector('#receiptPaper, .receipt-paper')?.textContent || w?.textContent || '').replace(/\s+/g, ' ') }; });
    check(`${tag} preview opens and shows the bill, no agent / commission on it`, pv.shown && /Total|₹/.test(pv.text) && !/Commission|Selvaraj/.test(pv.text), { shown: pv.shown, t: pv.text.slice(0, 200) });
    await clickId('saveBillHistoryBtn'); await wait(1000);
    await app(() => { const pop = document.getElementById('billPreviewPopup'); if (pop && !pop.hidden) window.boreBillApp.closeBillPreviewPopup?.(); });
    return app(() => window.boreBillApp.history[0].id);
};
const pay = async (billId, { amount, chip, mode = 'Cash', note = '' }) => {
    await app((id) => window.boreBillApp.openRecordPaymentModal(id), billId); await wait(500);
    if (chip) await app((k) => document.querySelector(`#recordPaymentModal .pay-q[data-q="${k}"], .pay-q[data-q="${k}"]`)?.click(), chip);
    else { await app(() => { document.getElementById('rpmAmountInput').value = ''; }); await p.type('#rpmAmountInput', String(amount)); }
    await app((m) => [...document.querySelectorAll('.rpm-mode-pill')].find((b) => b.dataset.mode === m)?.click(), mode);
    if (note) await app((n) => { const i = document.getElementById('rpmNoteInput'); if (i) { i.value = n; i.dispatchEvent(new Event('input', { bubbles: true })); } }, note);
    await wait(200);
    await clickId('rpmSavePaymentBtn'); await wait(700);
    await app(() => window.boreBillApp.closeRecordPaymentModal()); await wait(200);
};

await freshCompany();
let selId, muruId;

await step('0 two agents', async () => {
    await app(() => window.boreBillApp.switchTab('tab-bill', false, false)); await wait(300);
    await newBill();
    for (const [name, rule] of [['Selvaraj', 'perft'], ['Murugesan', 'fixed']]) {
        await app(() => { const r = document.querySelector('input[name="agbBooking"][value="agent"]'); r.closest('label').click(); }); await wait(500);
        await clickInSheet('Add new agent'); await wait(400);
        await typeSheet('agName', name);
        if (rule === 'fixed') { await clickInSheet('Fixed'); await wait(150); await typeSheet('agFixed', 3000); }
        else await typeSheet('agDrill', 5);
        await clickInSheet('Save & pick agent'); await wait(700);
        await clickInSheet('Direct'); await app(() => { const r = document.querySelector('input[name="agbBooking"][value="direct"]'); r.closest('label').click(); }); await wait(300);
    }
    const ids = await app(() => [...new Set(window.boreBillApp.state ? [] : [])]);
    void ids;
    await newBill();
    check('0 New Bill is clean again (no agent, no customer)', !(await app(() => window.boreBillApp.state.agentBooking)) && (await st()).name === '', await st());
});

// ---------- A. no customer, Agent · Full bill ----------
await step('A agent, no customer, full bill', async () => {
    await newBill();
    await pickAgent('Murugesan');
    const s = await st();
    check('A1 no customer window; bill in "Murugesan\'s customer"; Drilling & Casing shown', s.name === "Murugesan's customer" && s.picker === 'none' && s.drill === 'block' && s.casing === 'block' && s.sheets === 0, s);
    // tapping "Through agent" again does nothing; the card's own Change opens only the agent list
    await app(() => document.querySelector('input[name="agbBooking"][value="agent"]').closest('label').click()); await wait(400);
    check('A2 tapping "Through agent" again: no customer window, no sheet', (await st()).picker === 'none' && (await sheetCount()) === 0, await st());
    const b = await app(() => window.boreBillApp.state.agentBooking);
    check('A3 one way only: he pays the full bill, we give commission; no "Who pays us?"; his ₹3,000 kept', b.mode === 'agentFull' && b.owed === true && b.rule?.fixed === 3000 && !(await app(() => !!document.querySelector('input[name="agbWho"], input[name="agbMode"]'))), b);
    check('A3b commission card waits for depth', (await commText()) === '');
    await typeInto('totalDepth', 300); await typeInto('pvc7Length', 40); await wait(300);
    await pickRule('fixed');
    check('A3c commission card: Fixed ₹3,000', /3,000/.test(await commText()), await commText());
    const id = await previewAndSave('A4');
    const x = await billOf(id);
    check('A5 saved: full bill, commission ₹3,000 owed, no "Via agent" payment', x.agent?.mode === 'agentFull' && x.agent.owed && x.agent.commission === 3000 && !x.pays.some((p) => p.ac) && x.due === x.total, x);
    await app((bid) => window.boreBillApp.openRecordPaymentModal(bid), id); await wait(500);
    const chips = await app(() => [...document.querySelectorAll('#rpmQuickAmounts .pay-q, #rpmFillFullBalanceBtn')].map((b) => [b.dataset.q, b.disabled]));
    await app(() => document.querySelector('#rpmQuickAmounts .pay-q[data-q="25k"]')?.click()); await wait(200);
    const v25 = await app(() => document.getElementById('rpmAmountInput').value);
    await app(() => window.boreBillApp.closeRecordPaymentModal()); await wait(200);
    check('A5b Record Payment chips on a ₹45,000 bill: Full Due + ₹25K on, ₹50K / ₹1L off; ₹25K fills 25000', String(v25) === '25000' && JSON.stringify(chips.filter((c) => c[0] !== 'full')) === JSON.stringify([['25k', false], ['50k', true], ['1l', true]]), { chips, v25 });
    await pay(id, { amount: 10000, mode: 'UPI', note: 'first' });
    const y = await billOf(id);
    check('A6 Record Payment ₹10,000 UPI with remark: due goes down', y.paid === 10000 && y.due === y.total - 10000 && y.pays.some((p) => p.a === 10000 && p.m === 'UPI' && p.note === 'first'), y);
    muruId = x.agent.id;
    const t = await ledger(muruId);
    check('A7 his account: bill he must bring + his ₹3,000 commission, one balance', /has to give you/.test(t) && /commission so far ₹3,000/.test(t), t.slice(0, 500));
    // You gave him his ₹3,000
    await clickInSheet('You gave ₹'); await wait(300); await typeSheet('agAmt', 3000); await wait(150);
    await clickInSheet('Save: you gave'); await wait(500);
    // You got the rest of the bill
    await clickInSheet('You got ₹'); await wait(300);
    await clickInSheet('A bill'); await wait(200);
    await app((ts) => eval(ts).querySelector('.ag-pick-row')?.click(), topSheet); await wait(200);
    await typeSheet('agAmt', y.due); await wait(150);
    await clickInSheet('Save: you got'); await wait(600);
    const z = await billOf(id);
    const t2 = await sheetText();
    check('A8 You gave ₹3,000 + You got the rest: bill paid, account settled', z.due === 0 && z.status === 'paid' && /All settled/.test(t2), { z, t: t2.slice(0, 300) });
    await closeSheets();
});

// ---------- B. with customer, Bill − commission ----------
let billB;
await step('B agent + customer, per ft commission', async () => {
    await newBill();
    await customer('Kannan');
    await pickAgent('Selvaraj');
    const s = await st();
    check('B1 customer kept (not "agent\'s customer"); Drilling shown', s.name === 'Kannan' && s.drill === 'block' && s.sheets === 0, s);
    await typeInto('totalDepth', 400); await wait(300);
    await pickRule('perft');
    check('B2 Per ft with his ₹5 kept: ₹5 × 400 ft = ₹2,000', (await app(() => window.boreBillApp.state.agentBooking.rule.type)) === 'perft' && /2,000/.test(await commText()), await commText());
    const id = await previewAndSave('B3');
    billB = id;
    const x = await billOf(id);
    check('B4 saved: full bill due from the customer, ₹2,000 commission owed, no "Via agent"', x.agent?.mode === 'agentFull' && x.agent.owed && x.agent.commission === 2000 && !x.pays.some((p) => p.ac) && x.due === x.total, x);
    await pay(id, { chip: 'full', mode: 'Cash' });
    const y = await billOf(id);
    check('B5 Record Payment "Full Due" chip: bill paid', y.due === 0 && y.status === 'paid', y);
    selId = x.agent.id;
});

// ---------- C. with customer, Customer pays, advance on New Bill ----------
await step('C agent + customer, his last rates come back, advance on New Bill', async () => {
    await newBill();
    await customer('Ravi');
    await pickAgent('Selvaraj');
    const b = await app(() => window.boreBillApp.state.agentBooking);
    check('C1 his last ₹5/ft comes back', b.mode === 'agentFull' && b.owed && b.rule?.drill === 5, b);
    await typeInto('totalDepth', 200); await typeInto('advancePaidAmount', 5000); await wait(300);
    await pickRule('perft');
    const id = await previewAndSave('C2');
    const x = await billOf(id);
    check('C3 saved: ₹1,000 commission owed, advance ₹5,000, no "Via agent"', x.agent?.mode === 'agentFull' && x.agent.commission === 1000 && x.paid === 5000 && !x.pays.some((p) => p.ac), x);
    await pay(id, { amount: 2000, mode: 'Bank' });
    await pay(id, { chip: 'full', mode: 'Cash' });
    const y = await billOf(id);
    check('C4 two more payments: bill paid', y.due === 0 && y.status === 'paid' && y.pays.length === 3, y);
    const paper = await app((bid) => { window.boreBillApp.openBillDetailModal(bid); return document.getElementById('bdmBodyContent')?.textContent.replace(/\s+/g, ' ') || ''; }, id);
    check('C5 saved bill pop-up shows the agent row and Paid', /Agent · Selvaraj/.test(paper) && /Paid/i.test(paper), paper.slice(0, 300));
    await app(() => window.boreBillApp.closeBillDetailModal?.()); await wait(200);
    const t = await ledger(selId);
    check('C6 Selvaraj account: both bills paid, his commission ₹3,000 (₹2,000 + ₹1,000) to give', /You have to give Selvaraj/.test(t) && /commission so far ₹3,000/.test(t), t.slice(0, 500));
    await closeSheets();
});

// ---------- D. no customer, Bill − commission, then add the customer later ----------
await step('D no customer, customer added later', async () => {
    await newBill();
    await pickAgent('Murugesan');
    const b = await app(() => window.boreBillApp.state.agentBooking);
    check('D1 Murugesan remembers his fixed ₹3,000', b.mode === 'agentFull' && b.rule?.fixed === 3000, b);
    await typeInto('totalDepth', 250); await wait(300);
    await pickRule('fixed');
    const id = await previewAndSave('D2');
    let x = await billOf(id);
    check('D3 saved in his name, ₹3,000 commission owed', x.agent?.noName && x.agent.commission === 3000 && x.agent.owed && !x.pays.some((p) => p.ac), x);
    // Edit the bill: real customer now known
    await app((bid) => window.boreBillApp.loadBillFromHistory(bid), id); await wait(600);
    await clickId('saveBillHistoryBtn'); await wait(500); // unlock
    await customer('Palani');
    await clickId('saveBillHistoryBtn'); await wait(900);
    await app(() => { const pop = document.getElementById('billPreviewPopup'); if (pop && !pop.hidden) window.boreBillApp.closeBillPreviewPopup?.(); });
    x = await billOf(id);
    const name = await app((bid) => window.boreBillApp.history.find((h) => h.id === bid).custName, id);
    check('D4 customer added later: name Palani, agent and ₹3,000 commission kept', name === 'Palani' && !x.agent?.noName && x.agent?.mode === 'agentFull' && x.agent.commission === 3000, { name, x });
    await pay(id, { chip: 'full', mode: 'UPI' });
    check('D5 paid in full', (await billOf(id)).due === 0);
});

await finish();
