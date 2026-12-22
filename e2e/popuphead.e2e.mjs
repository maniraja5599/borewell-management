// Popups made clearer (owner, 22 Dec 2026): 3D picture + ✕ on the small bill questions, New rate and
// logo popups; ✏️ / 🗑 on the vehicle row; the owner deletes a wrong advance from the staff account.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('popuphead');
const pad = (n) => String(n).padStart(2, '0');
const d = new Date(); const TODAY = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
await p.setViewport({ width: 360, height: 780, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
await freshCompany();
await app((TODAY) => {
    const a = window.boreBillApp;
    a.saveToStorage('borebill_workers', [{ id: 'w1', name: 'Kumar', code: 'W1', type: 'operator', status: 'active', rigId: null, phone: '9876543210', wages: [{ from: '2026-01-01', perDay: 900 }], createdAt: '2026-11-01T00:00:00Z' }]);
    a.saveToStorage('borebill_cash', [{ id: 'c1', type: 'advance', workerId: 'w1', workerName: 'Kumar · W1', amount: 2000, date: TODAY, holderId: 'local', paidBy: 'cash', createdAt: `${TODAY}T08:00:00Z` }]);
    a.saveToStorage('borebill_vehicles', [{ id: 'v1', rigId: 'local', type: 'rig', number: 'TN 34 AB 1234' }]);
}, TODAY);
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const head = (sel, pic, x) => app((sel, pic, x) => {
    const o = document.querySelector(sel); if (!o) return 'not open';
    const c = o.querySelector(x)?.getBoundingClientRect(), box = o.querySelector(pic)?.getBoundingClientRect();
    return box?.width >= 30 && c?.width >= 40 && c.height >= 40 && c.right <= innerWidth && box.right <= c.left ? 'ok' : JSON.stringify({ pic: box?.width, x: c?.width });
}, sel, pic, x);

await step('duplicate bill, future date', async () => {
    const mod = await app(async () => {
        const a = window.boreBillApp; window.__r = [];
        const src = [...document.scripts].map((s) => s.src).find((s) => /assets\/main/.test(s));
        return Boolean(a && src);
    });
    check('P0 app is there', mod);
    await app(() => window.boreBillApp.openRateWizard()); await wait(300);
    check('P1 New rate: picture and ✕', await head('#rateWizardOverlay', '.rw-pic svg.ic3d', '.icon-close-btn') === 'ok', await head('#rateWizardOverlay', '.rw-pic svg.ic3d', '.icon-close-btn'));
    await shot('rate'); await app(() => window.boreBillApp.closeRateWizard());
});
await step('HTML popups', async () => {
    for (const id of ['crmCustomerFormDrawer', 'deleteConfirmModalOverlay', 'whatsappPreviewModalOverlay', 'recordPaymentModalOverlay', 'iosImageSaveModal']) {
        await app((id) => { document.getElementById(id).style.display = 'flex'; }, id); await wait(150);
        const r = await head(`#${id}`, '.cph-icon svg.ic3d', '.icon-close-btn');
        check(`P2 ${id}: picture and ✕`, r === 'ok', r);
        await shot(id); await app((id) => { document.getElementById(id).style.display = 'none'; }, id);
    }
});
await step('vehicle row', async () => {
    await app(() => window.boreBillApp.openVehicles({ rigId: 'local' })); await wait(300);
    if (!(await app(() => document.querySelector('.tt-ra-edit')))) { await app(() => document.querySelector('.un-rigcard')?.click()); await wait(300); }
    await shot('vehicles');
    check('P3 row has ✏️ and 🗑', await app(() => Boolean(document.querySelector('.un-rig .tt-ra-edit') && document.querySelector('.un-rig .tt-ra-del'))));
    const probs = await popupProblems('Vehicles');
    check('P3b nothing overlaps', probs.length === 0, probs);
    await app(() => document.querySelector('.un-rig .tt-ra-edit').click()); await wait(300);
    check('P3c ✏️ opens the vehicle form', await app(() => /Edit vehicle/.test([...document.querySelectorAll('.tt-sheet h2')].pop().textContent)));
    await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop().click()); await wait(200);
    await app(() => document.querySelector('.un-rig .tt-ra-del').click()); await wait(300);
    await app(() => document.getElementById('confirmDelActionBtn').click()); await wait(400);
    check('P3d 🗑 asks, then deletes', await app(() => !document.querySelector('.un-rig .tt-ra-del')));
    await app(() => [...document.querySelectorAll('.tt-overlay .is-close')].reverse().forEach((b) => b.click()));
});
await step('staff account', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(300);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((x) => /^\s*Staff/.test(x.innerText)).click()); await wait(300);
    await app(() => document.querySelector('.tt-sheet .sf-person').click()); await wait(400);
    check('P4 advance line can be tapped', await app(() => Boolean(document.querySelector('button.lg-row.is-advance, .lg-list button.lg-row'))));
    await app(() => document.querySelector('button.lg-row.is-advance, .lg-list button.lg-row').click()); await wait(150);
    await app(() => document.querySelector('.lg-more:not([hidden]) button').scrollIntoView({ block: 'center' })); await shot('staff');
    const probs = await popupProblems('Staff account');
    check('P4b nothing overlaps', probs.length === 0, probs);
    await app(() => document.querySelector('.lg-more:not([hidden]) button').click()); await wait(300);
    check('P4c asks first', await app(() => Boolean(document.querySelector('button.lg-row.is-advance, .lg-list button.lg-row')) && getComputedStyle(document.getElementById('deleteConfirmModalOverlay')).display !== 'none'));
    check('P4c2 the question is on top of the staff page', await app(() => { const b = document.getElementById('confirmDelActionBtn'), r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }));
    await wait(400); await shot('staff-ask');
    await p.keyboard.press('Escape'); await wait(200);
    check('P4c3 Escape / back closes only the question', await app(() => getComputedStyle(document.getElementById('deleteConfirmModalOverlay')).display === 'none' && Boolean(document.querySelector('button.lg-row.is-advance, .lg-list button.lg-row'))));
    await app(() => document.querySelector('.lg-more:not([hidden]) button').click()); await wait(300);
    await app(() => document.getElementById('confirmDelActionBtn').click()); await wait(400);
    check('P4d the advance is gone and the line too', await app(() => !document.querySelector('button.lg-row.is-advance, .lg-list button.lg-row')));
});
// The phone's back button closes the popup on top, never the app (it did till 22 Dec 2026).
await step('back button', async () => {
    const back = async () => { await p.evaluate(() => { history.back(); }); await wait(450); };
    const open = (sel) => app((sel) => { const n = document.querySelector(sel); return Boolean(n && getComputedStyle(n).display !== 'none' && n.getClientRects().length); }, sel);
    await app(() => [...document.querySelectorAll('.tt-overlay .is-close')].reverse().forEach((b) => b.click()));
    await app(() => window.boreBillApp.switchTab('tab-bill')); await wait(300);
    await app(() => document.getElementById('headerAddCustPopupBtn').click()); await wait(300);
    await back();
    check('P5 New customer: back closes it', !(await open('#crmCustomerFormDrawer')) && await app(() => Boolean(window.boreBillApp)));
    await app(() => { window.boreBillApp.openRateWizard(); document.body.click(); }); await wait(300);
    await back();
    check('P5b New rate: back closes it', !(await open('#rateWizardOverlay')) && await app(() => Boolean(window.boreBillApp)));
    await app(() => { window.boreBillApp.openVehicles({}); window.boreBillApp.confirmDeleteModal({ title: 'x', itemLabel: 'y' }); document.body.click(); }); await wait(300);
    await back();
    check('P5c "Delete?" over a page: back closes only the question', !(await open('#deleteConfirmModalOverlay')) && await open('.tt-overlay'));
    await back();
    check('P5d back again closes the page', !(await open('.tt-overlay')) && await app(() => Boolean(window.boreBillApp)));
});
await finish();
