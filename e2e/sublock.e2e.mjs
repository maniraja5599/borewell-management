// Subscription ended (v2.33, server 0023): what the app locks and what keeps working, for an owner
// with two rigs. Access comes from the phone's saved copy (cloud traffic is blocked).
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/sublock.e2e.mjs                             (in another)
// A: every rig ended → the owner still makes bills of the first rig (phone only), all else locked; the second rig and staff make none.
// B: only one rig ended → premium features stay; the first rig bills on the phone only, another rig stops.
// C: renewed → everything opens again.
// P: Menu → plan card only while a rig needs renewal (red, Renew); else profile chip "Plan: N rigs" → sheet; archived rigs not counted.
import { startHarness, wait, BASE } from './harness.mjs';

const { p, OUT, check, app, typeInto, clickId, step, freshCompany, finish } = await startHarness('sublock');

const R1 = '00000000-0000-4000-8000-00000000bb01';
const R2 = '00000000-0000-4000-8000-00000000bb02';
const past = new Date(Date.now() - 5 * 864e5).toISOString();
const future = new Date(Date.now() + 60 * 864e5).toISOString();
const rig = (id, name, prefix, active, isDefault) => ({ id, name, bill_prefix: prefix, is_default: isDefault, active, archived: false, trial_ends_at: active ? future : past, paid_until: null });

async function setAccess(r1Active, r2Active, currentRigId = R1) {
    await app((a) => {
        localStorage.setItem('drillrig_access_v1', JSON.stringify({
            userId: 'u-own', userName: 'Murugan', companyId: 'c1', companyName: 'Sri Murugan Borewells', role: 'owner', perms: {}, accessRev: '1',
            rigs: a.rigs, companies: [], invites: [], currentRigId: a.current, updatedAt: Date.now()
        }));
    }, { rigs: [rig(R1, 'Rig 1', 'SM', r1Active, true), rig(R2, 'Rig 2', 'R2', r2Active, false)], current: currentRigId });
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(900);
    await app(() => {
        const a = window.boreBillApp;
        window.__toasts = [];
        const orig = a.showToast.bind(a);
        a.showToast = (m) => { window.__toasts.push(String(m)); return orig(m); };
    });
}
async function seedOldBill() {
    await app((rigId) => {
        const a = window.boreBillApp;
        a.history = [{
            id: 'old1', billNo: 'SM-100', billDate: '2026-11-20', createdAt: '2026-11-20T10:00:00Z', custName: 'Selvam', custPhone: '9876543210', custLocation: 'Rasipuram', rigId,
            snapshot: { docType: 'INVOICE', grandTotal: 50000, totalBeforePaymentDiscount: 50000, totalDepth: 400 },
            payments: [{ id: 'p1', date: '2026-11-20', amount: 10000, mode: 'Cash' }]
        }];
        a.syncBillPaymentSnapshot(a.history[0]);
        a.saveToStorage('borebill_history', a.history);
    }, R1);
}
const state = () => app(() => {
    const html = document.documentElement.classList;
    const vis = (el) => !!el && el.offsetParent !== null && getComputedStyle(el).display !== 'none';
    const banner = document.getElementById('rigStatusBanner');
    return {
        ended: html.contains('sub-ended'),
        locked: ['reports', 'pnl', 'workers', 'stock', 'expenses', 'agents', 'bills', 'team'].filter((k) => html.contains(`no-${k}`)),
        banner: banner && !banner.hidden ? banner.innerText.replace(/\s+/g, ' ').trim() : '',
        renew: !!banner?.querySelector('.rig-renew-btn[href*="wa.me"]'),
        // New Bill hides 🔔 ⊞ for room (owner pick B, 16 Dec 2026): look at it as on the other tabs.
        dashBtn: (() => { const nb = html.contains('tb-head-on'); html.remove('tb-head-on'); const v = vis(document.getElementById('headerDashboardBtn')); if (nb) html.add('tb-head-on'); return v; })()
    };
});
const tiles = async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false));
    await wait(400);
    return app(() => [...document.querySelectorAll('#menuTiles .menu-tile strong')].map((x) => x.textContent));
};
const planText = async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(400);
    return app(() => { const c = document.getElementById('planCard'); return c ? c.textContent.replace(/\s+/g, ' ') : ''; });
};
// v2.76: the Menu shows the plan card only while a rig needs renewal; otherwise the profile chip
// "Plan: N rigs" opens it in a sheet. Tests cannot sign in to Google, so the signed-in row is shown by hand.
const chipPlanText = async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(300);
    await app(() => { document.getElementById('accSignedOut').hidden = true; document.getElementById('accSignedIn').hidden = false; });
    await wait(300);
    const chip = await app(() => document.getElementById('accPlanChip')?.textContent || '');
    await app(() => document.getElementById('accPlanChip')?.click()); await wait(400);
    const t = await app(() => document.querySelector('.tt-sheet')?.textContent.replace(/\s+/g, ' ') || '');
    await app(() => document.querySelector('.tt-sheet .is-close')?.click()); await wait(300);
    return { chip, t };
};
async function tryNewBill() {
    await app(() => window.boreBillApp.switchTab('tab-bill', false, false));
    await wait(300);
    await app(() => { window.__toasts = []; });
    const before = await app(() => window.boreBillApp.history.length);
    await typeInto('custName', 'Ganesan');
    await clickId('saveBillHistoryBtn');
    await wait(900);
    await app(() => { const pop = document.getElementById('billPreviewPopup'); if (pop && !pop.hidden) window.boreBillApp.closeBillPreviewPopup?.(); });
    return app((n) => ({ added: window.boreBillApp.history.length - n, toasts: window.__toasts.slice() }), before);
}

// ---------------------------------------------------------------- A: every rig ended
await freshCompany();
await setAccess(false, false);
await seedOldBill();

await step('A1 locks paid features (reports, P&L, workers, stock, expenses, agents); bills and team stay', async () => {
    const s = await state();
    const want = ['reports', 'pnl', 'workers', 'stock', 'expenses', 'agents'];
    check('A1 html sub-ended + no-<premium> classes; bills and team not locked', s.ended && want.every((k) => s.locked.includes(k)) && !s.locked.includes('bills') && !s.locked.includes('team'), s);
});

await step('A2 bill screen banner says what is locked, with a Renew button (owner)', async () => {
    await app(() => window.boreBillApp.switchTab('tab-bill', false, false)); await wait(300);
    const s = await state();
    check('A2 banner: bills free, only on this phone; the rest locked; Renew via WhatsApp',
        /plan has ended.*Bills are still free.*only on this phone until you renew.*Reports.*bookings are locked/i.test(s.banner) && s.renew, s.banner);
    await p.screenshot({ path: `${OUT}/a2_banner.png` });
});

await step('A3 the quick menu has no locked page', async () => {
    const q = await app(() => [...document.querySelectorAll('#quickBar .qm-q')].map((b) => b.innerText.trim()));
    check('A3 no Stock, Tools, Staff or Expenses in the quick menu', q.length > 1 && !q.some((t) => /^(Stock|Bits|Hammers|Staff|Expenses)$/.test(t)), q);
    check('A3b no Expenses in the bottom bar', await app(() => !document.querySelector('.b-nav-item[data-tab="tab-expenses"]').getClientRects().length));
});

await step('A4 the owner still makes a bill on the first rig', async () => {
    const r = await tryNewBill();
    check('A4 saved on the phone, no refusal', r.added === 1 && !r.toasts.some((t) => /ended|is locked/i.test(t)), r);
    await app(() => { const a = window.boreBillApp; a.history = a.history.filter((x) => x.id === 'old1'); a.saveToStorage('borebill_history', a.history); });
});
await step('A4b not on the second rig, and not by staff', async () => {
    await setAccess(false, false, R2);
    const two = await tryNewBill();
    check('A4b the second rig: refused', two.added === 0 && two.toasts.some((t) => /subscription ended/i.test(t)), two);
    await setAccess(false, false, R1);
    await app(() => { const a = JSON.parse(localStorage.getItem('drillrig_access_v1')); a.role = 'manager'; localStorage.setItem('drillrig_access_v1', JSON.stringify(a)); });
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    await app(() => { const a = window.boreBillApp; window.__toasts = []; const o = a.showToast.bind(a); a.showToast = (m) => { window.__toasts.push(String(m)); return o(m); }; });
    const staff = await tryNewBill(); const b = (await state()).banner;
    check('A4c a manager: refused, "Ask the owner to renew"', staff.added === 0 && /Ask the owner to renew/.test(b) && !/still free/.test(b), { staff, b });
    await setAccess(false, false, R1);
});

await step('A5 old bills still open and take a payment', async () => {
    await app(() => { window.boreBillApp.switchTab('tab-history'); window.boreBillApp.renderHistoryList?.(''); }); await wait(500);
    const btn = await app(() => { const b = document.querySelector('.bl-card[data-billid="old1"] .hist-record-pay-btn'); return !!b && b.offsetParent !== null; });
    await p.screenshot({ path: `${OUT}/a5_history.png` });
    await app(() => window.boreBillApp.openRecordPaymentModal('old1')); await wait(400);
    await typeInto('rpmAmountInput', 15000);
    await clickId('rpmSavePaymentBtn'); await wait(600);
    const r = await app(() => { const a = window.boreBillApp; const b = a.history.find((x) => x.id === 'old1'); return { paid: a.getBillPaidAmount(b), due: a.getBillPendingAmount(b), bills: a.history.length }; });
    await app(() => window.boreBillApp.closeRecordPaymentModal?.());
    check('A5 history shows the old bill with "record payment"; ₹15,000 saved (paid ₹25,000, due ₹25,000)', btn && r.paid === 25000 && r.due === 25000 && r.bills === 1, { btn, ...r });
});

await step('A6 Settings: Agents tile gone; Team & rigs still there (renew + coupons)', async () => {
    const t = await tiles();
    check('A6 menu tiles: no Agents; Backup / Company profile still shown', !t.includes('Agents') && t.includes('Backup') && t.includes('Company profile'), t);
    await p.screenshot({ path: `${OUT}/a6_settings.png` });
});

await step('A7 reports page shows "Reports are locked"', async () => {
    await p.goto(`${BASE}/dashboard.html`, { waitUntil: 'networkidle0' }); await wait(600);
    const txt = await app(() => document.body.innerText);
    check('A7 dashboard.html locked with a way back to the app', /Reports are locked/.test(txt) && /bills are safe/i.test(txt), txt.slice(0, 200));
    await p.screenshot({ path: `${OUT}/a7_reports_locked.png` });
    await p.goto(`${BASE}/index.html`, { waitUntil: 'networkidle0' }); await wait(800);
});

await step('A8 a new customer for the free bill saves', async () => {
    await setAccess(false, false);
    await app(() => window.boreBillApp.openCustomerPopupModal({ fromBill: false })); await wait(400);
    const before = await app(() => (window.boreBillApp.customers || []).length);
    await typeInto('crmCustName', 'Palani');
    await typeInto('crmCustPhone', '9876501234');
    await typeInto('crmCustVillage', 'Namakkal');
    await clickId('saveCrmCustomerBtn'); await wait(500);
    const r = await app((n) => ({ added: (window.boreBillApp.customers || []).length - n, toasts: window.__toasts.slice() }), before);
    await app(() => window.boreBillApp.closeCustomerPopupModal?.());
    check('A8 Add customer: saved, no lock', r.added === 1 && !r.toasts.some((t) => /locked/.test(t)), r);
});

await step('A9 a new booking is refused', async () => {
    await app(() => { window.__toasts = []; window.boreBillApp.openBookingForm(); }); await wait(300);
    const r = await app(() => ({ open: !!document.getElementById('bkName'), t: window.__toasts.slice() }));
    check('A9 no booking form, "New booking is locked"', !r.open && r.t.some((t) => /New booking is locked/.test(t)), r);
});

// ---------------------------------------------------------------- B: only Rig 1 ended
await step('B1 one rig ended: paid features stay open', async () => {
    await setAccess(false, true, R1);
    const s = await state();
    check('B1 no sub-ended, no premium locks, dashboard button shown', !s.ended && s.locked.length === 0 && s.dashBtn, s);
});

await step('P1 Menu plan card: 2 rigs, Rig 1 ended with Renew, Rig 2 free', async () => {
    const t = await planText();
    const renew = await app(() => document.querySelector('#planCard .plan-renew')?.getAttribute('href') || '');
    check('P1 "Plan: 2 rigs" · 1 needs renewal · Rig 1 Ended · Rig 2 Free · Renew Rig 1 on WhatsApp', /Plan: 2 rigs/.test(t) && /1 needs renewal/.test(t) && /Rig 1.*Ended/.test(t) && /Rig 2.*Free/.test(t) && /Renew Rig 1 on WhatsApp/.test(t) && /wa\.me/.test(renew) && /One charge per rig/.test(t), t);
    const order = await app(() => { const c = document.getElementById('planCard'); const b = document.getElementById('menuTiles'); return !!c && !!b && !!(c.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); });
    check('P1b the card sits above the Menu tiles', order);
    await p.screenshot({ path: `${OUT}/p1_plan_ended.png` });
});

await step('B2 the first rig ended, the second active: bills of the first stay on this phone', async () => {
    const s = await state();
    const r = await tryNewBill();
    check('B2 banner names Rig 1 and says phone only; the bill is saved', /Rig 1: the plan has ended.*only on this phone/.test(s.banner) && r.added === 1, { banner: s.banner, ...r });
    await setAccess(true, false, R2);
    const two = await tryNewBill(); const b2 = (await state()).banner;
    check('B2b Rig 2 ended: refused there', /Rig 2: subscription ended/.test(b2) && two.added === 0, { b2, ...two });
});

await step('B3 on the active rig: no banner, the save is not refused for subscription', async () => {
    await setAccess(false, true, R2);
    await app(() => window.boreBillApp.switchTab('tab-bill', false, false)); await wait(300);
    const s = await state();
    const r = await tryNewBill();
    check('B3 Rig 2 active: no ended banner, no subscription toast', !/subscription ended/i.test(s.banner) && !r.toasts.some((t) => /subscription ended/i.test(t)), { banner: s.banner, ...r });
});

// ---------------------------------------------------------------- C: renewed
await step('C1 renewed: everything opens again', async () => {
    await setAccess(true, true, R1);
    await app(() => { window.boreBillApp.openCustomerPopupModal({ fromBill: false }); }); await wait(400);
    const before = await app(() => (window.boreBillApp.customers || []).length);
    await typeInto('crmCustName', 'Kannan');
    await typeInto('crmCustPhone', '9876501299');
    await typeInto('crmCustVillage', 'Namakkal');
    await clickId('saveCrmCustomerBtn'); await wait(500);
    const added = await app((n) => (window.boreBillApp.customers || []).length - n, before);
    await app(() => window.boreBillApp.closeCustomerPopupModal?.());
    check('C1b after renewal a new customer saves', added === 1, { added });
    const s = await state();
    const t = await tiles();
    check('C1 no locks, no banner, dashboard button and Agents tile back', !s.ended && s.locked.length === 0 && !s.banner && s.dashBtn && t.includes('Agents'), { s, t });
    await p.goto(`${BASE}/dashboard.html`, { waitUntil: 'networkidle0' }); await wait(600);
    const txt = await app(() => document.body.innerText);
    check('C1a reports page opens normally', !/Reports are locked/.test(txt), txt.slice(0, 120));
});

await step('C2 office without the Reports tick cannot open the reports page by its link', async () => {
    const setRole = (role, perms) => app((role, perms) => { const a = JSON.parse(localStorage.getItem('drillrig_access_v1')); a.role = role; a.perms = perms; localStorage.setItem('drillrig_access_v1', JSON.stringify(a)); }, role, perms);
    await setRole('office', { bills: true });
    await p.goto(`${BASE}/dashboard.html`, { waitUntil: 'networkidle0' }); await wait(600);
    const no = await app(() => document.body.innerText);
    await setRole('office', { bills: true, reports: true });
    await p.goto(`${BASE}/dashboard.html`, { waitUntil: 'networkidle0' }); await wait(600);
    const yes = await app(() => document.body.innerText);
    check('C2 no Reports tick: "Reports are locked … Reports tick"; with the tick: opens', /Reports are locked/.test(no) && /Reports tick/.test(no) && !/Reports are locked/.test(yes), { no: no.slice(0, 160), yes: yes.slice(0, 80) });
    await setRole('owner', {});
    await p.goto(`${BASE}/index.html`, { waitUntil: 'networkidle0' }); await wait(800);
});
await step('P2 plan card after renewal; archived rig not counted; not for a manager', async () => {
    await p.goto(`${BASE}/index.html`, { waitUntil: 'networkidle0' }); await wait(800);
    check('P2a all free: no plan card in the Menu', (await planText()) === '');
    const { chip, t } = await chipPlanText();
    check('P2 all free: chip "2 rigs" → My plan: Free till, no Renew', /2 rigs$/.test(chip) && /My plan/.test(t) && /Free till/.test(t) && /Rig 1/.test(t) && /Rig 2/.test(t) && !/Renew/.test(t) && !/needs renewal/.test(t), { chip, t });
    await p.screenshot({ path: `${OUT}/p2_plan_free.png` });
    await app((r3) => {
        const a = JSON.parse(localStorage.getItem('drillrig_access_v1'));
        a.rigs.push({ id: r3, name: 'Rig 3', bill_prefix: 'R3', is_default: false, active: false, archived: true, trial_ends_at: null, paid_until: null });
        localStorage.setItem('drillrig_access_v1', JSON.stringify(a));
    }, '00000000-0000-4000-8000-00000000bb03');
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    const { t: t3 } = await chipPlanText();
    check('P3 hidden Rig 3: still "2 rigs", listed as not counted', /2 rigs · one charge per rig/.test(t3) && /Hidden rigs are not counted: Rig 3/.test(t3), t3);
    await app(() => { const a = JSON.parse(localStorage.getItem('drillrig_access_v1')); a.role = 'manager'; localStorage.setItem('drillrig_access_v1', JSON.stringify(a)); });
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    const m = await chipPlanText();
    check('P4 a manager does not see the plan card or the Plan chip', (await planText()) === '' && !m.chip && !m.t, m);
});

await finish();
