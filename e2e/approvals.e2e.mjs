// "Ask the owner" and instant alerts (v2.107, 22 Dec 2026): staff ask, the owner taps Allow; the server is faked.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, rpcStub, popupProblems } = await startHarness('approvals');
const RIG = '00000000-0000-4000-8000-00000000dd01';
let rows = []; let role = 'manager'; let seq = 0; const calls = [];
rpcStub('drillrig_approvals', () => rows);
rpcStub('drillrig_ask', (b) => {
    calls.push(['ask', b]);
    const row = { id: `q${++seq}`, kind: b.p_kind, bill: b.p_bill, ref: b.p_ref, info: { ...b.p_info }, status: 'waiting', by: 'Kumar', mine: true, at: new Date().toISOString() };
    rows = [row, ...rows]; return { ok: true, row, phones: true };
});
rpcStub('drillrig_ask_cancel', (b) => { calls.push(['cancel', b]); rows = rows.filter((r) => r.id !== b.p_id); return { ok: true }; });
rpcStub('drillrig_decide', (b) => { calls.push(['decide', b]); rows = rows.map((r) => (r.id === b.p_id ? { ...r, status: b.p_yes ? 'yes' : 'no', answered_by: 'Mani', answered_at: new Date().toISOString() } : r)); return { ok: true, row: rows.find((r) => r.id === b.p_id) }; });
const answer = async (yes) => { rows = rows.map((r) => (r.status === 'waiting' ? { ...r, status: yes ? 'yes' : 'no', answered_by: 'Mani', answered_at: new Date().toISOString() } : r)); await app(() => window.dispatchEvent(new CustomEvent('drillrig:sync-status', { detail: { kind: 'ok' } }))); await wait(300); await wait(5600); };
const top = () => app(() => [...document.querySelectorAll('.tt-overlay')].pop()?.innerText.replace(/\s+/g, ' ') || '');
const tap = (re) => app((src) => { const o = [...document.querySelectorAll('.tt-overlay')].pop(); const b = [...o.querySelectorAll('button')].find((x) => new RegExp(src).test(x.textContent.trim())); b?.click(); return !!b; }, re.source);
const shut = () => app(() => { for (let i = 0; i < 4; i++) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
const billNow = (id) => app((id) => { const b = window.boreBillApp.history.find((h) => h.id === id); return b ? { pays: (b.payments || []).map((x) => [x.id, x.amount, x.mode]), due: b.snapshot.balancePayable } : null; }, id);

await freshCompany();
await app((RIG) => {
    const app = window.boreBillApp;
    const mk = (id, no, pays) => ({ id, createdAt: new Date().toISOString(), billNo: no, billDate: new Date().toISOString().slice(0, 10), custName: 'Ravi Farms', custPhone: '', custLocation: 'Tiruppur', rigId: RIG, payments: pays,
        snapshot: { docType: 'INVOICE', totalDepth: 600, grandTotal: 90000, totalBeforePaymentDiscount: 90000, balancePayable: 85000, initialAdvanceAmount: 0, slabDetails: [], extraItems: [] } });
    const old = '2026-01-01T10:00:00.000Z';
    app.history = [mk('b1', 'SM-101', [{ id: 'pay_a', date: '2026-01-01', amount: 5000, mode: 'Cash', createdAt: old }, { id: 'pay_b', date: '2026-01-02', amount: 3000, mode: 'UPI', createdAt: old }]), mk('b2', 'SM-102', [])];
    app.saveToStorage('borebill_history', app.history, []);
}, RIG);
async function as(r) {
    role = r;
    await app((role, RIG) => localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Me', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms: {},
        rigs: [{ id: RIG, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false }], companies: [], invites: [], currentRigId: RIG, updatedAt: Date.now() })), r, RIG);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(3200);
}

await as('manager');
await step('A payment change', async () => {
    await app(() => window.boreBillApp.openRecordPaymentModal('b1')); await wait(500); await app(() => document.getElementById('rpmHistoryToggle').click()); await wait(200);
    const vis = await app(() => [...document.querySelectorAll('#rpmHistoryList .rpm-hi-edit-btn, #rpmHistoryList .rpm-hi-del-btn')].filter((b) => b.offsetParent).length);
    check('A1 manager sees ✏️ and ✕ on saved payments (to ask)', vis === 4, vis);
    await app(() => document.querySelector('#rpmHistoryList .rpm-hi-edit-btn[data-payid="pay_a"]').click()); await wait(200);
    await app(() => { const a = document.getElementById('rpmAmountInput'); a.value = '50000'; a.dispatchEvent(new Event('input', { bubbles: true })); window.boreBillApp.saveNewBillPaymentRecord(); }); await wait(500);
    const t = await top();
    check('A2 page: Ask the owner, what is asked', /Ask the owner/.test(t) && /Change a payment on bill SM-101 \(Ravi Farms\): ₹5,000 → ₹50,000/.test(t), t);
    const front = await app(() => { const b = document.querySelector('.ak-send').getBoundingClientRect(); return !!document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('.ak-send'); });
    check('A3 the page is in front of the payments popup, nothing overlapping', front && (await popupProblems('ask')).length === 0);
    await p.screenshot({ path: `${OUT}/A-ask.png` });
    await p.type('#askWhy', 'one zero missed'); await tap(/Ask now/); await wait(600);
    check('A4 waiting; the bill is not changed yet', /Waiting for the owner/.test(await top()) && (await billNow('b1')).pays[0][1] === 5000 && calls.at(-1)[1].p_info.note === 'one zero missed', calls.at(-1));
    await p.screenshot({ path: `${OUT}/A-wait.png` });
    await answer(true);
    check('A5 the owner said yes: exactly that change is done, page closed', JSON.stringify((await billNow('b1')).pays[0]) === '["pay_a",50000,"Cash"]' && !(await app(() => document.querySelector('.ak-sheet'))), await billNow('b1'));
});
await step('B payment remove, refused then allowed later', async () => {
    await app(() => document.querySelector('#rpmHistoryList .rpm-hi-del-btn[data-payid="pay_b"]').click()); await wait(300);
    await tap(/Ask now/); await wait(500); await answer(false);
    check('B1 refused: said so, payment stays', /did not allow it/.test(await top()) && (await billNow('b1')).pays.length === 2, await top());
    await tap(/Close/); await wait(200);
    await app(() => document.querySelector('#rpmHistoryList .rpm-hi-del-btn[data-payid="pay_b"]').click()); await wait(300);
    await tap(/Ask now/); await wait(500); await tap(/^Close$/); await wait(300);
    check('B2 page closed: the payment says "Asked the owner"', await app(() => { window.boreBillApp.openRecordPaymentModal('b1'); return /Asked the owner/.test(document.getElementById('rpmHistoryList').textContent); }));
    rows = rows.map((r) => (r.status === 'waiting' ? { ...r, status: 'yes', answered_by: 'Mani' } : r));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(3600);
    check('B3 yes came while the app was closed: done on the next open, once', (await billNow('b1')).pays.length === 1, await billNow('b1'));
});
await step('C bill delete', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(500);
    const seen = await app(() => { const b = document.querySelector('.hist-del-btn[data-id="b2"]'); return !!b && getComputedStyle(b).display !== 'none'; });
    await app(() => document.querySelector('.hist-del-btn[data-id="b2"]').click()); await wait(400);
    check('C1 trash asks the owner, does not delete', seen && /Delete bill SM-102 \(Ravi Farms\), ₹90,000/.test(await top()) && !!(await billNow('b2')), await top());
    await shut(); await wait(300);
});
await step('D discount rule', async () => {
    const r = await app(() => { const a = window.boreBillApp; const res = { docType: 'INVOICE', grandTotal: 50000, discountAmount: 2000 }; a.loadedHistoryBillId = null; const off = a.askBeforeBillSave(res, 'Ravi'); a.brand.approvals = { discount: true }; const on = a.askBeforeBillSave(res, 'Ravi'); return { off, on }; });
    await wait(300);
    check('D1 off: saves as before; on: stops and asks', r.off === false && r.on === true && /Give ₹2,000 discount on a new bill \(Ravi\)/.test(await top()), { r, t: await top() });
    await shut(); await wait(200);
});
await step('E skip work details', async () => {
    await app(() => { window.boreBillApp.brand.workGate = true; window.__e2eNoWorkGate = false; localStorage.setItem('drillrig_workgate_from', '2020-01-01'); localStorage.removeItem('drillrig_work_skipped'); });
    await app(() => { window.boreBillApp.switchTab('tab-history'); window.boreBillApp.switchTab('tab-bill'); }); await wait(500);
    const t = await top();
    check('E1 manager gets "Ask the owner to skip"', /Last bore: 600 ft/.test(t) && /Ask the owner to skip/.test(t), t);
    await p.screenshot({ path: `${OUT}/E-gate.png` });
    await tap(/Ask the owner to skip/); await wait(300); await tap(/Ask now/); await wait(500); await answer(true);
    check('E2 allowed: both pages close, the bill is skipped', !(await app(() => document.querySelector('.tt-overlay'))) && (await app(() => localStorage.getItem('drillrig_work_skipped')))?.includes('b'), await top());
    await app(() => { window.__e2eNoWorkGate = true; document.getElementById('headerBellBtn').click(); }); await wait(700);
    check('E3 🔔 shows what was asked and the answers', /You asked the owner/i.test(await top()) && /Allowed/.test(await top()) && /Not allowed/.test(await top()), await top());
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(150); await p.screenshot({ path: `${OUT}/E-asked-${w}.png` }); }
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
});
await step('F owner', async () => {
    const at = new Date(Date.now() - 4 * 60000).toISOString();
    rows = [{ id: 'o1', kind: 'pay_edit', bill: 'b1', ref: 'pay_a', info: { billNo: 'SM-101', cust: 'Ravi Farms', was: 5000, to: 50000, wasMode: 'Cash', toMode: 'UPI', note: 'one zero missed' }, status: 'waiting', by: 'Kumar', mine: false, at },
        { id: 'o2', kind: 'bill_delete', bill: 'b2', ref: '', info: { billNo: 'SM-102', cust: 'Ravi Farms', total: 90000 }, status: 'waiting', by: 'Priya', mine: false, at }];
    await as('owner');
    const bell = await app(() => ({ n: document.querySelector('#headerBellBtn .hb-count').textContent, tone: document.getElementById('headerBellBtn').dataset.tone, line: document.getElementById('remindersLine')?.textContent }));
    check('F1 🔔 counts the questions, red; the Bills line says "2 need your OK"', Number(bell.n) >= 2 && bell.tone === 'red' && /2 need your OK/.test(bell.line), bell);
    await app(() => document.getElementById('headerBellBtn').click()); await wait(800);
    const t = await top();
    check('F2 Needs your OK: who, what, why, two buttons', /Needs your OK/i.test(t) && /Kumar/.test(t) && /₹5,000 → ₹50,000, Cash → UPI/.test(t) && /one zero missed/.test(t) && (await app(() => document.querySelectorAll('.ak-card .ak-yes').length)) === 2, t);
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 860, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(150); const pr = await popupProblems(`owner ${w}`); check(`F3 nothing overlaps at ${w}`, !pr.length, pr); await p.screenshot({ path: `${OUT}/F-owner-${w}.png` }); }
    await app(() => [...document.querySelectorAll('.ak-card')].find((c) => /Priya/.test(c.textContent)).querySelector('.ak-yes').click()); await wait(600);
    check('F4 delete allowed: sent, card gone, bill copy in the Recycle bin', calls.at(-1)[1].p_id === 'o2' && calls.at(-1)[1].p_yes === true && (await app(() => document.querySelectorAll('.ak-card').length)) === 1 && /SM-102/.test(await app(() => localStorage.getItem('borebill_recycle_bin') || '')), calls.at(-1));
    await app(() => document.querySelector('.ak-card .ak-no').click()); await wait(500);
    check("F5 Don't allow: sent", calls.at(-1)[1].p_id === 'o1' && calls.at(-1)[1].p_yes === false);
    await shut(); await wait(300);
    const cards = await app(() => window.boreBillApp.history.length); check('F6 the owner deletes and edits as before (no asking)', cards > 0 && !(await app(() => window.boreBillApp.askBeforeBillSave({ discountAmount: 9e4, grandTotal: 1 }, 'x'))));
});
await finish();
