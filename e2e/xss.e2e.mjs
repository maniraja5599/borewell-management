// Hostile text everywhere a user can type (8 Dec 2026 security pass): customer name / place / phone,
// site, agent name / note, payment remark, payment mode, extra item, company name. Every page that
// shows them is opened; no script from that text may run and no <img>/<svg> from it may appear.
import { startHarness, wait } from './harness.mjs';
const { p, OUT, check, app, typeInto, clickId, step, freshCompany, finish } = await startHarness('xss');
const X = (tag) => `<img src=x onerror="window.__xss=(window.__xss||[]).concat('${tag}')">"'><svg onload="window.__xss=(window.__xss||[]).concat('${tag}s')">`;
const hits = () => app(() => ({ run: window.__xss || [], imgs: document.querySelectorAll('img[src="x"], svg[onload]').length }));
await freshCompany();
await step('xss', async () => {
    await app((co, mo, pr) => {
        const a = window.boreBillApp;
        a.brand.companyName = co;
        a.brand.paymentModes = [{ label: 'Cash', cash: true }, { label: mo.slice(0, 24), cash: false }];
        a.saveExtraItemPreset?.(pr, 'ft', 10);
    }, X('company'), X('mode'), X('preset'));
    await app(() => window.boreBillApp.switchTab('tab-bill', false, false)); await wait(300);
    await app(() => window.boreBillApp.startNewBill({ fresh: true })); await wait(400);
    await app((n, v) => window.boreBillApp.selectCustomerIntoBill({ name: n, phone: '', village: v }), X('cust'), X('village')); await wait(300);
    await app((s) => { const l = document.getElementById('custLocation'); l.value = s; l.dispatchEvent(new Event('input', { bubbles: true })); }, X('site'));
    await typeInto('totalDepth', 200); await wait(300);
    // agent with hostile name + note
    await app(() => document.querySelector('input[name="agbBooking"][value="agent"]').closest('label').click()); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-sheet button')].find((b) => /Add new agent/.test(b.textContent))?.click()); await wait(400);
    await app((n) => { const sh = [...document.querySelectorAll('.tt-sheet')].pop(); const set = (pre, v) => { const i = sh.querySelector(`[id^="${pre}"]`); if (i) { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); } }; set('agName', n); set('agNote', n.replace('agent', 'agnote')); set('agPlace', n.replace('agent', 'agplace')); }, X('agent'));
    await app(() => [...document.querySelectorAll('.tt-sheet button')].find((b) => /Save & pick agent/.test(b.textContent))?.click()); await wait(700);
    await app((n) => { const i = document.getElementById('agbNote'); if (i) { i.value = n; i.dispatchEvent(new Event('input', { bubbles: true })); } }, X('billnote'));
    await clickId('openBillPreviewBtn'); await wait(700);
    await clickId('saveBillHistoryBtn'); await wait(1000);
    await app(() => window.boreBillApp.closeBillPreviewPopup?.());
    const id = await app(() => window.boreBillApp.history[0].id);
    await app((id, n) => window.boreBillApp.addPaymentToBill(id, { amount: 1000, date: '2026-12-08', mode: n.slice(0, 20), note: n }), id, X('remark'));
    // open everything that shows the text
    const pages = [
        ['bills', () => { window.boreBillApp.switchTab('tab-history', false, false); window.boreBillApp.renderHistoryList(); }],
        ['bill popup', (id) => window.boreBillApp.openBillDetailModal(id)],
        ['record payment', (id) => { window.boreBillApp.closeBillDetailModal?.(); window.boreBillApp.openRecordPaymentModal(id); }],
        ['customers', () => { window.boreBillApp.closeRecordPaymentModal(); window.boreBillApp.switchTab('tab-customers', false, false); window.boreBillApp.renderCustomerDirectory(); }],
        ['customer detail', () => { const c = window.boreBillApp.customers[0]; if (c) window.boreBillApp.openCustomerDetailModal(c.id); }],
        ['agents list', () => { document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()); window.boreBillApp.openAgentsList?.(); }],
        ['agent account', (id) => { const b = window.boreBillApp.history.find((h) => h.id === id); window.boreBillApp.openAgentAccount(b.agent.id); }],
        ['saved bill on form', (id) => { document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()); window.boreBillApp.switchTab('tab-bill', false, false); window.boreBillApp.loadBillFromHistory(id); }],
        ['whatsapp text', () => { window.__wa = window.boreBillApp.buildCleanBillWhatsAppMessage?.({ billNo: '1', billDate: '2026-12-08', custName: 'a', custPhone: '', custLocation: '', custGst: '', res: window.boreBillApp.lastResult }); }],
        ['reports', () => window.boreBillApp.switchTab('tab-reports', false, false)],
        ['rates', () => window.boreBillApp.switchTab('tab-rates', false, false)],
        ['menu', () => window.boreBillApp.switchTab('tab-menu', false, false)]
    ];
    for (const [name, fn] of pages) {
        try { await app(fn, id); } catch (e) { console.log('page', name, e.message); }
        await wait(700);
        const h = await hits();
        if (name === 'bills') check('sanity: the hostile name is shown as plain text on Bills', await app(() => document.getElementById('tab-history').textContent.includes('<img src=x')));
        check(`no script ran / no injected tag: ${name}`, h.run.length === 0 && h.imgs === 0, h);
    }
    await p.screenshot({ path: `${OUT}/xss_end.png` });
});
await finish();
