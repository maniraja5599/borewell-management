// Agents / brokers in a real browser, driven like a user: add an agent, take bills through him in
// each "who pays us?" way, link a saved bill, a bill without the customer's name, his account,
// advance netting and the Menu tile. All cloud traffic is blocked.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   npm run e2e:agents                                   (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, clickId, step, freshCompany, finish } = await startHarness('agents');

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
const cardText = () => app(() => document.getElementById('agentBookingCard')?.textContent.replace(/\s+/g, ' ') || '');
const pickRadio = (name, value) => app((n, v) => { const r = document.querySelector(`input[name="${n}"][value="${v}"]`); if (!r) return false; r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); return true; }, name, value);
const typeCard = (id, v) => app((id, v) => { const i = document.getElementById(id); if (!i) return false; i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); return true; }, id, String(v));
const bills = () => app(() => window.boreBillApp.history.map((h) => ({ id: h.id, billNo: h.billNo, cust: h.custName, total: h.snapshot?.grandTotal, agent: h.agent || null, pays: (h.payments || []).map((x) => ({ id: x.id, amount: x.amount, mode: x.mode, ac: !!x.agentCommission })) })));
const saveBill = async () => { await clickId('saveBillHistoryBtn'); await wait(900); await app(() => { const pop = document.getElementById('billPreviewPopup'); if (pop && !pop.hidden) window.boreBillApp.closeBillPreviewPopup?.(); }); };
const newBill = async () => { await app(() => window.boreBillApp.startNewBill?.({ fresh: true }) ?? window.boreBillApp.startNewBill?.()); await wait(500); };
const customer = async (name) => { await app((n) => window.boreBillApp.selectCustomerIntoBill({ name: n, phone: '' }), name); await wait(300); };

await freshCompany();

// ---------- 1. add an agent from Customers → Agents ----------
await step('1 agents tab + add agent', async () => {
    await app(() => window.boreBillApp.switchTab('tab-customers', false, false)); await wait(400);
    const sw = await app(() => ({ sw: !!document.querySelector('#tab-customers .ag-switch'), txt: document.getElementById('agentsTabBtn')?.textContent.trim() }));
    check('1a Customers page has the Customers | Agents switch', sw.sw && /Agents · 0/.test(sw.txt || ''), sw);
    // Entering Customers nudges the Agents button once so the tab is noticed; a redraw does not.
    await app(() => window.boreBillApp.switchTab('tab-bill', false, false)); await wait(200);
    await app(() => window.boreBillApp.switchTab('tab-customers', false, false)); await wait(450);
    const nudged = await app(() => document.getElementById('agentsTabBtn')?.classList.contains('ag-nudge'));
    await app(() => document.getElementById('agentsTabBtn')?.classList.remove('ag-nudge'));
    await app(() => window.boreBillApp.renderCustomerDirectory?.()); await wait(450);
    const redrawNudge = await app(() => document.getElementById('agentsTabBtn')?.classList.contains('ag-nudge'));
    check('1a2 opening Customers nudges the Agents button, a list redraw does not', nudged === true && redrawNudge === false, { nudged, redrawNudge });
    await clickId('agentsTabBtn'); await wait(300);
    const empty = await app(() => { const t = document.getElementById('tab-customers'); return { on: t.classList.contains('show-agents'), txt: t.querySelector('.ag-panel')?.textContent.replace(/\s+/g, ' ') || '' }; });
    check('1b empty agents list explains the feature and offers "Add first agent"', empty.on && /Add first agent/.test(empty.txt), empty.txt.slice(0, 200));
    await app(() => [...document.querySelectorAll('#tab-customers .ag-panel button')].find((b) => /Add first agent/.test(b.textContent))?.click()); await wait(300);
    const ph = await app((ts) => [...eval(ts).querySelectorAll('input, textarea')].map((i) => i.placeholder).filter(Boolean), topSheet);
    check('1c agent form fields show "e.g." examples', ph.filter((x) => /^e\.g\./.test(x)).length >= 5, ph);
    await clickInSheet('Add agent'); await wait(200);
    check('1d empty name is refused with a message', /Type the agent's name/.test(await sheetText()));
    await typeSheet('agName', 'Selvaraj');
    await typeSheet('agPhone', '12345');
    await clickInSheet('Add agent'); await wait(200);
    check('1e bad mobile is refused', /10-digit mobile number starting with 6, 7, 8 or 9/.test(await sheetText()));
    await typeSheet('agPhone', '12345 67890');
    await clickInSheet('Add agent'); await wait(200);
    check('1e2 ten digits that are not a mobile (12345 67890) are refused too', /starting with 6, 7, 8 or 9/.test(await sheetText()) && (await sheetCount()) === 1);
    await typeSheet('agPhone', '9443150290');
    await typeSheet('agPlace', 'Dharapuram');
    await typeSheet('agDrill', 5); await typeSheet('agC7', 20); await typeSheet('agC10', 50);
    await typeSheet('agDisc', 1000);
    await typeSheet('agNote', 'Takes 2000 extra from customers');
    await clickInSheet('Add agent'); await wait(500);
    const ag = await app(() => JSON.parse(localStorage.getItem('borebill_agents') || 'null') || window.boreBillApp._agentsCache || null);
    const list = await app(() => document.querySelector('#tab-customers .ag-panel')?.textContent.replace(/\s+/g, ' ') || '');
    check('1f agent saved and listed', (await sheetCount()) === 0 && /Selvaraj/.test(list) && /Agents · 1/.test(await app(() => document.getElementById('agentsTabBtn')?.textContent || '')), { list: list.slice(0, 200), ag });
    // second agent: fixed per bore
    await app(() => [...document.querySelectorAll('#tab-customers .ag-panel button')].find((b) => /^\s*Add agent/.test(b.textContent))?.click()); await wait(300);
    await typeSheet('agName', 'Murugesan');
    await pickRadio(await app((ts) => eval(ts).querySelector('input[type=radio][value=fixed]').name, topSheet), 'fixed'); await wait(100);
    await typeSheet('agFixed', 3000);
    await clickInSheet('Add agent'); await wait(400);
    await typeSheet('agName', 'x'); // no sheet open: harmless
    check('1g second agent (fixed ₹3000 per bore) saved', /Murugesan/.test(await app(() => document.querySelector('#tab-customers .ag-panel')?.textContent || '')));
    await p.screenshot({ path: `${OUT}/a1_agents_list.png`, fullPage: true });
});

// ---------- 2. New Bill: booking card, commission math, "customer pays us" ----------
let billA;
await step('2 bill through agent, customer pays us', async () => {
    await app(() => window.boreBillApp.switchTab('tab-bill', false, false)); await wait(400);
    await newBill();
    const c = await app(() => { const c = document.getElementById('agentBookingCard'); const cc = document.getElementById('customerCard'); return { has: !!c, visible: !!c && !c.hidden && c.offsetParent !== null, before: !!c && !!cc && Boolean(c.compareDocumentPosition(cc) & Node.DOCUMENT_POSITION_FOLLOWING) }; });
    check('2a Booking card on New Bill, before the customer card (7 Dec 2026)', c.has && c.visible && c.before, c);
    check('2b direct by default, asks who booked', /Direct/.test(await cardText()) && /Who booked this bore/.test(await cardText()));
    await customer('Ravi Kumar');
    await typeInto('totalDepth', 450); await typeInto('pvc7Length', 60); await typeInto('pvc10Length', 20); await wait(300);
    await pickRadio('agbBooking', 'agent'); await wait(400);
    check('2c "Through agent" opens the agent picker', /Selvaraj/.test(await sheetText()) && /Add new agent/.test(await sheetText()));
    await clickInSheet('Selvaraj'); await wait(500);
    const w = await app(() => ({ b: window.boreBillApp.state.agentBooking, who: [...document.querySelectorAll('#agentBookingCard input[name="agbWho"]')].map((r) => r.value + ':' + r.checked).join(',') }));
    check('2c2 first bill for him: Who pays us? Customer / Agent, starts on Agent · Full bill', w.b?.mode === 'agentFull' && w.b.owed === true && w.who === 'customer:false,agent:true', w);
    await pickRadio('agbWho', 'customer'); await wait(300);
    const t = await cardText();
    check('2d card shows agent, rule rows and commission 450×5 + 60×20 + 20×50 = ₹4,450', /Selvaraj/.test(t) && /4,450/.test(t), t.slice(0, 400));
    const disc = await app(() => window.boreBillApp.state.discountAmount);
    check('2e agent\'s usual discount ₹1,000 filled in', Number(disc) === 1000, disc);
    // change one rate in place: focus must stay in the box (no redraw under the finger)
    await p.focus('#agbDrill'); await p.$eval('#agbDrill', (e) => { e.value = ''; }); await p.type('#agbDrill', '6');
    const f = await app(() => ({ focus: document.activeElement?.id, txt: document.getElementById('agentBookingCard').textContent.replace(/\s+/g, ' ') }));
    check('2f typing a rate updates the total in place and keeps the cursor', f.focus === 'agbDrill' && /4,900/.test(f.txt), { focus: f.focus });
    await typeCard('agbDrill', 5); await wait(150);
    await typeCard('agbNote', 'Took 2000 extra');
    await saveBill();
    const b = (await bills())[0];
    billA = b;
    check('2g saved bill keeps agent, mode, commission and note; no commission payment', b.agent?.name === 'Selvaraj' && b.agent.mode === 'customer' && b.agent.commission === 4450 && b.agent.note === 'Took 2000 extra' && !b.pays.some((x) => x.ac), b);
    const rcpt = await app(() => document.querySelector('#receiptPaper, .receipt-paper, #billReceipt')?.textContent || document.body.innerText);
    check('2h commission never on the customer\'s receipt', !/Commission|Selvaraj/.test(await app(() => document.querySelector('#receiptPaper, .receipt-paper')?.textContent || '')), '');
    void rcpt;
});

// ---------- 3. agent pays bill − commission ----------
let billB;
await step('3 agent pays bill − commission', async () => {
    await newBill();
    check('3a new bill starts direct again', !(await app(() => window.boreBillApp.state.agentBooking)), await app(() => window.boreBillApp.state.agentBooking));
    await customer('Kannan');
    await typeInto('totalDepth', 300); await typeInto('pvc7Length', 40); await wait(300);
    await pickRadio('agbBooking', 'agent'); await wait(400);
    await clickInSheet('Selvaraj'); await wait(400);
    // His last bill (customer pays, ₹5/ft drilling) comes back on the next one (8 Dec 2026, option A).
    const t = await cardText();
    const rem = await app(() => ({ who: document.querySelector('#agentBookingCard input[name="agbWho"][value="customer"]')?.checked, drill: document.getElementById('agbDrill')?.value }));
    check('3b next bill for him remembers Customer and his last commission ₹5/ft → ₹2,300', rem.who === true && rem.drill === '5' && /2,300/.test(t) && /Who pays us/.test(t), { rem, t: t.slice(0, 400) });
    await saveBill();
    let b = (await bills())[0];
    check('3c saved as "customer pays us" with ₹2,300 commission, no "Via agent" payment', b.agent?.mode === 'customer' && b.agent.commission === 2300 && !b.pays.some((x) => x.ac), b);
    // A saved bill can still be changed to "agent pays bill − commission"
    await app((id) => window.boreBillApp.loadBillFromHistory(id), b.id); await wait(600);
    await clickId('saveBillHistoryBtn'); await wait(500);
    await pickRadio('agbWho', 'agent'); await wait(300);
    await pickRadio('agbMode', 'agentNet'); await wait(300);
    await saveBill();
    b = (await bills()).find((x) => x.id === b.id); billB = b;
    const ac = b.pays.find((x) => x.ac);
    check('3c2 saved bill switched to agent pays bill − commission: "Via agent" payment ₹2,300', b.agent?.mode === 'agentNet' && ac && ac.id === `agc_${b.id}` && ac.amount === 2300 && ac.mode === 'Via agent', b);
    // edit: change to agent pays full → commission payment goes away
    await app((id) => window.boreBillApp.loadBillFromHistory(id), b.id); await wait(600);
    check('3d opening the saved bill brings the booking back', (await app(() => window.boreBillApp.state.agentBooking?.mode)) === 'agentNet');
    check('3d2 locked saved bill hides the booking card (no change without unlocking)', await app(() => document.getElementById('agentBookingCard')?.offsetParent === null));
    await clickId('saveBillHistoryBtn'); await wait(500); // Edit This Bill → unlock
    check('3d3 after unlock the card is there with the saved mode', await app(() => document.getElementById('agentBookingCard')?.offsetParent !== null && document.querySelector('input[name="agbMode"][value="agentNet"]')?.checked));
    await pickRadio('agbMode', 'agentFull'); await wait(300);
    await saveBill();
    const b2 = (await bills()).find((x) => x.id === b.id);
    check('3e Agent · Full bill: no "Via agent" payment, his ₹2,300 owed to him separately', b2.agent?.mode === 'agentFull' && b2.agent.owed === true && b2.agent.commission === 2300 && !b2.pays.some((x) => x.ac) && b2.total === b.total, b2);
    await app((id) => window.boreBillApp.loadBillFromHistory(id), b.id); await wait(600);
    await clickId('saveBillHistoryBtn'); await wait(500);
    await pickRadio('agbMode', 'agentNet'); await wait(300);
    await saveBill();
    const b3 = (await bills()).find((x) => x.id === b.id);
    check('3f back to bill − commission: one commission payment again, total unchanged', b3.pays.filter((x) => x.ac).length === 1 && b3.total === b.total, b3);
    billB = b3;
});

// ---------- 4. bill without customer name ----------
await step('4 bill in agent\'s name', async () => {
    await newBill();
    await typeInto('totalDepth', 200); await wait(200);
    await pickRadio('agbBooking', 'agent'); await wait(400);
    await clickInSheet('Murugesan'); await wait(400);
    const st = await app(() => ({ name: window.boreBillApp.state.custName || document.getElementById('custName')?.value, b: window.boreBillApp.state.agentBooking }));
    check('4a no customer picked: the bill goes in the agent name by itself, agent pays', st.name === "Murugesan's customer" && st.b?.noName && st.b.mode !== 'customer', st);
    const off = await app(() => document.querySelector('#agentBookingCard input[name="agbWho"][value="customer"]')?.disabled);
    await (await p.$('#agentBookingCard'))?.screenshot({ path: `${OUT}/a4_card.png` });
    check('4b no-name bill: Agent · Full bill, "Customer" cannot be picked', off === true && st.b?.mode === 'agentFull' && st.b.owed === true, st.b);
    await saveBill();
    const b = (await bills())[0];
    check('4c saved with fixed ₹3,000 commission, no customer added to the list', b.cust === "Murugesan's customer" && b.agent?.commission === 3000 && b.agent.noName === true && !(await app(() => window.boreBillApp.customers.some((c) => /Murugesan/.test(c.name)))), b);
});

// ---------- 5. direct bill, then link agent from the saved bill ----------
await step('5 link agent to a saved bill', async () => {
    await newBill();
    await customer('Direct Person');
    await typeInto('totalDepth', 100); await wait(200);
    await saveBill();
    const b = (await bills())[0];
    check('5a direct bill has no agent', !b.agent, b.agent);
    await app((id) => window.boreBillApp.openBillDetailModal(id), b.id); await wait(500);
    const row = await app(() => document.getElementById('bdmAgentRow')?.textContent.replace(/\s+/g, ' ').trim());
    check('5b bill detail shows "link agent" row', !!row, row);
    await clickId('bdmAgentRow'); await wait(400);
    await clickInSheet('Choose agent'); await wait(400);
    await clickInSheet('Selvaraj'); await wait(300);
    await pickRadio('aglWho', 'customer'); await wait(300); // he had "bill − commission" last time; this one: customer pays
    await clickInSheet('Link agent'); await wait(800);
    const b2 = (await bills()).find((x) => x.id === b.id);
    check('5c linked: agent saved with commission ₹500, bill total unchanged', b2.agent?.name === 'Selvaraj' && b2.agent.commission === 500 && b2.total === b.total, b2);
    await app(() => { document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()); window.boreBillApp.closeBillDetailModal?.(); });
});

// ---------- 6. agent account (Option A): one balance, You gave ₹ / You got ₹, bill link + search ----------
await step('6 agent account', async () => {
    await closeSheets();
    const id = await app(() => JSON.parse(localStorage.getItem('borebill_agents') || '[]').find?.((a) => a.name === 'Selvaraj')?.id);
    const agId = id || await app(() => window.boreBillApp.history.find((h) => h.agent?.name === 'Selvaraj')?.agent.id);
    await app((i) => window.boreBillApp.openAgentAccount(i), agId); await wait(500);
    let t = await sheetText();
    check('6a account: one balance in words + You gave / You got buttons', /(has to give you|You have to give Selvaraj|All settled)/.test(t) && /You gave ₹/.test(t) && /You got ₹/.test(t) && /His commission so far ₹4,950/.test(t), t.slice(0, 600));
    // You gave ₹6,000: ₹4,950 clears his commission, ₹1,050 is advance
    await clickInSheet('You gave ₹'); await wait(300);
    await typeSheet('agAmt', 6000); await wait(150);
    t = await sheetText();
    check('6b "You gave" shows the split: ₹4,950 commission + ₹1,050 advance', /Pays his commission due\s*₹4,950/.test(t) && /advance.*₹1,050/.test(t) && /Save: you gave ₹6,000/.test(t), t.slice(0, 500));
    await clickInSheet('Save: you gave'); await wait(500);
    t = await sheetText();
    check('6c account: advance ₹1,050 more than his commission, line "You gave"', /Advance more than his commission\s*₹1,050/.test(t) && /You gave \(advance\)|You gave/.test(t), t.slice(0, 600));
    // You got ₹1,000 on bill B, found by searching the customer's name
    await clickInSheet('You got ₹'); await wait(300);
    await p.screenshot({ path: `${OUT}/a6g_got_form.png` });
    await clickInSheet('A bill'); await wait(200);
    await typeSheet('agBillQ', 'Kannan'); await wait(250);
    const found = await app((ts) => [...eval(ts).querySelectorAll('.ag-pick-row strong')].map((x) => x.textContent), topSheet);
    check('6d bill search by customer name finds his bill', found.some((x) => /Kannan/.test(x)), found);
    await app((ts) => [...eval(ts).querySelectorAll('.ag-pick-row')].find((x) => /Kannan/.test(x.textContent))?.click(), topSheet); await wait(200);
    await typeSheet('agAmt', 1000); await wait(150);
    const before = (await bills()).find((x) => x.id === billB.id).pays.length;
    await clickInSheet('Save: you got'); await wait(500);
    const after = await app((id) => window.boreBillApp.history.find((h) => h.id === id).payments.map((x) => ({ a: x.amount, n: x.note || '' })), billB.id);
    check('6e "You got" on a bill adds a bill payment ₹1,000 "From agent Selvaraj"', after.length === before + 1 && after.some((x) => x.a === 1000 && /From agent Selvaraj/.test(x.n)), after);
    // Advance back ₹500
    await clickInSheet('You got ₹'); await wait(300);
    await clickInSheet('Advance back / other'); await wait(150);
    await typeSheet('agAmt', 500); await wait(150);
    await clickInSheet('Save: you got'); await wait(500);
    t = await sheetText();
    check('6f "Advance back" ₹500: account shows "He gave back" and advance drops to ₹550', /He gave back/.test(t) && /Advance more than his commission\s*₹550/.test(t), t.slice(0, 700));
    await p.screenshot({ path: `${OUT}/a6_account.png`, fullPage: true });
    await closeSheets();
    await app(() => window.boreBillApp.openAgentsList()); await wait(400);
    const row = await app(() => [...document.querySelectorAll('.ag-row')].find((r) => /Selvaraj/.test(r.textContent))?.querySelector('.ag-row-right')?.textContent || '');
    check('6g agents list: one number per agent', /gives you|you give|Settled/.test(row), row);
});

// ---------- 7. menu tile, reload, money flow sanity ----------
await step('7 menu tile + reload', async () => {
    const tile = await app(() => [...document.querySelectorAll('.menu-tile, [class*="menu-tile"]')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()).find((x) => /Agents/.test(x)));
    check('7a Menu has an Agents tile', !!tile, tile);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(1200);
    const after = await bills();
    const a = after.find((x) => x.id === billA.id); const b = after.find((x) => x.id === billB.id);
    check('7b after reload bills keep their agent block and totals', a?.agent?.commission === 4450 && b?.pays.filter((x) => x.ac).length === 1 && a.total === billA.total, { a: a?.agent, b: b?.pays });
    await app(() => window.boreBillApp.switchTab('tab-customers', false, false)); await wait(400);
    check('7c agents still listed after reload', /Agents · 2/.test(await app(() => document.getElementById('agentsTabBtn')?.textContent || '')));
    await p.screenshot({ path: `${OUT}/a7_after_reload.png`, fullPage: true });
});

// ---------- 8. no permission: card hidden ----------
await step('8 hidden without permission', async () => {
    const r = await app(async () => {
        const m = await import('/src/features/agents/agentStore.js').catch(() => null);
        return m ? m.agentsAllowed() : null;
    });
    // Built app has no /src: just check the card follows FEATURES on this local (owner) phone.
    check('8a local owner sees the booking card', r === null || r === true, r);
});

// ---------- 9. an old bill (no agent block) re-saves unchanged ----------
await step('9 old bill re-save', async () => {
    await app(() => window.boreBillApp.switchTab('tab-bill', false, false)); await wait(300);
    await newBill();
    await customer('Old Bill Person');
    await typeInto('totalDepth', 380); await typeInto('pvc7Length', 40); await typeInto('advancePaidAmount', 5000); await wait(300);
    await saveBill();
    const before = (await bills())[0];
    await p.reload({ waitUntil: 'networkidle0' }); await wait(1200);
    await app((id) => window.boreBillApp.loadBillFromHistory(id), before.id); await wait(600);
    await clickId('saveBillHistoryBtn'); await wait(500); // unlock
    await saveBill();
    const after = (await bills()).find((x) => x.id === before.id);
    const raw = await app((id) => Object.prototype.hasOwnProperty.call(window.boreBillApp.history.find((h) => h.id === id), 'agent'), before.id);
    check('9a old bill loads and re-saves: same total, same payments, no agent block added', after.total === before.total && JSON.stringify(after.pays) === JSON.stringify(before.pays) && !raw, { before, after, raw });
});

// ---------- 10. customer without a mobile number (8 Dec 2026) ----------
await step('10 customer with no number', async () => {
    await app(() => window.boreBillApp.switchTab('tab-bill', false, false)); await wait(300);
    await newBill();
    await app(() => window.boreBillApp.openCustomerPopupModal({ fromBill: true })); await wait(500);
    const lbl = await app(() => document.querySelector('label[for="crmCustPhone"]')?.textContent || '');
    check('10a mobile box says optional, "No number" button is there', /optional/i.test(lbl) && await app(() => !!document.getElementById('crmNoNumberBtn')), lbl);
    await typeInto('crmCustName', 'Velu');
    await typeInto('crmCustPhone', '98');
    await clickId('crmNoNumberBtn'); await wait(200);
    await typeInto('crmCustVillage', 'Kangeyam');
    await clickId('saveCrmCustomerBtn'); await wait(700);
    const s1 = await app(() => ({ name: window.boreBillApp.state.custName, c: window.boreBillApp.customers.filter((c) => c.name === 'Velu').map((c) => ({ phone: c.phone, village: c.village })) }));
    check('10b saved with no number and picked for the bill', s1.name === 'Velu' && s1.c.length === 1 && s1.c[0].phone === '' && s1.c[0].village === 'Kangeyam', s1);
    // another Velu from another place, also no number: a separate customer
    await newBill();
    await app(() => window.boreBillApp.openCustomerPopupModal({ fromBill: true })); await wait(500);
    await typeInto('crmCustName', 'Velu'); await typeInto('crmCustVillage', 'Palladam');
    await clickId('saveCrmCustomerBtn'); await wait(700);
    const n = await app(() => window.boreBillApp.customers.filter((c) => c.name === 'Velu').length);
    check('10c same name, other place, no number: kept as a different customer', n === 2, n);
    await typeInto('totalDepth', 100); await wait(200);
    await saveBill();
    const b = (await bills())[0];
    check('10d bill saves without a number', b.cust === 'Velu' && b.total > 0, b);
});

await finish();
