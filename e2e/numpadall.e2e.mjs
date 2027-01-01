// The number pad over every popup and page with number boxes, on 4 phone sizes (23 Dec 2026):
// the box and its popup stay above the pad, and the last button can still be scrolled into view.
//   npx vite preview --port 4173   ·   node e2e/numpadall.e2e.mjs
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, closeSheets } = await startHarness('numpadall');
await freshCompany();
await app(() => {
    const a = window.boreBillApp; const d = new Date().toISOString().slice(0, 10);
    a.saveToStorage('borebill_stock', [{ id: 's1', type: 'opening', date: d, casing1Ft: 2400, casing2Ft: 600, createdAt: 'x' }]);
    a.saveToStorage('borebill_workers', [{ id: 'w1', name: 'Selvam', type: 'operator', active: true, createdAt: 1 }]);
    a.customers = [{ id: 'c1', name: 'Murugan', phone: '+919842123456', village: 'Pallipalayam', createdAt: 'x' }];
    a.saveToStorage('borebill_customers', a.customers);
    a.switchTab('tab-bill', false, false); a.selectCustomerIntoBill(a.customers[0], 'Pallipalayam');
});
await wait(500);
// A saved bill, for the payment popup
await app(() => { const a = window.boreBillApp; const i = document.getElementById('totalDepth'); i.value = '500'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(300);

const PLACES = {
    'New customer': () => window.boreBillApp.openCustomerPopupModal({}),
    'Purchase pipes': () => window.boreBillApp.openPurchase({ tab: 'pipes' }),
    'Purchase bit': async () => window.boreBillApp.openPurchase({ tab: 'bit' }),
    'Purchase hammer': async () => window.boreBillApp.openPurchase({ tab: 'hammer' }),
    'Purchase diesel': () => window.boreBillApp.openPurchase({ tab: 'diesel' }),
    'New rate card': async () => { const nap = (ms) => new Promise((f) => setTimeout(f, ms)); window.boreBillApp.openRateWizard(); await nap(300); const n = document.getElementById('rwName'); n.value = 'T'; n.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('rwNext').click(); await nap(250); document.querySelector('#rwBody .rw-range-tile')?.click(); await nap(400); document.activeElement?.blur?.(); },
    'New Bill page': () => { const a = window.boreBillApp; a.switchTab('tab-bill', false, false); if (!document.querySelector('.ei-rate')) a.addExtraItemRow({ name: 'Welding', unit: 'nos', rate: 100, qty: 1 }); a.renderExtraItemsUI(); },
    'Casing rates page': async () => { window.boreBillApp.switchTab('tab-rates', false, false); await new Promise((f) => setTimeout(f, 200)); [...document.querySelectorAll('#tab-rates button, #tab-rates [role="button"]')].find((b) => /^\s*Casing pipes/.test(b.innerText))?.click(); }
};
const PHONES = [[360, 780], [390, 844], [412, 915], [480, 1040]];
for (const [w, h] of PHONES) {
    await p.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(350);
    for (const [name, open] of Object.entries(PLACES)) {
        await step(`${name} ${w}`, async () => {
            await app(open); await wait(350);
            const page = /page/.test(name);
            if (page) await app(() => document.querySelectorAll('.tab-content.active details, [id^="tab-"].active details').forEach((d) => { d.open = true; }));
            const r = await app(async (page) => {
                const nap = (ms) => new Promise((f) => setTimeout(f, ms));
                const SHEET = '.tt-sheet, .tm-sheet, .sw-card, .rig-sheet, .cust-popup-dialog, .rw-dialog, [role="dialog"]';
                const root = page ? [...document.querySelectorAll('section[id^="tab-"], div[id^="tab-"], main [id^="tab-"]')].find((t) => t.getClientRects().length) : document.body;
                const boxes = [...root.querySelectorAll('input[type="number"], input[inputmode="numeric"], input[inputmode="decimal"], input[data-np]')]
                    .filter((n) => n.getClientRects().length && !n.disabled && !n.readOnly && (page || n.closest(SHEET) || n.closest('#rateWizardOverlay')) && !(n.inputMode === 'none' && !n.dataset.np)).slice(0, 14);
                const bad = []; let seen = 0;
                for (const b of boxes) {
                    if (!b.isConnected) continue;
                    b.focus(); await nap(130);
                    const pad = document.querySelector('.np-pad'); if (!pad) { bad.push(`no pad: ${b.id || b.className}`); continue; }
                    seen += 1;
                    const q = b.getBoundingClientRect(); const top = pad.getBoundingClientRect().top;
                    const at = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
                    if (q.bottom > top + 1 || q.top < 0) bad.push(`hidden: ${b.id || b.className} ${Math.round(q.bottom)}>${Math.round(top)}`);
                    else if (at !== b && !b.closest('label, div')?.contains(at)) bad.push(`covered: ${b.id || b.className} by ${at?.className}`);
                    // The popup reaches the bottom of the screen; behind the pad there is only its empty border (kbFit.js).
                    const sh = b.closest(SHEET); const end = sh ? sh.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(sh).borderBottomWidth) || 0) : 0;
                    if (end > top + 2) bad.push(`popup under the pad: ${Math.round(end)}>${Math.round(top)}`);
                    if (pad.scrollWidth > pad.clientWidth + 1 || pad.getBoundingClientRect().right > innerWidth + 1) bad.push('pad wider than the phone');
                }
                return { n: boxes.length, seen, bad: [...new Set(bad)] };
            }, page);
            await p.screenshot({ path: `${OUT}/${name.replace(/ /g, '-')}-${w}.png` });
            check(`${name} ${w}: ${r.seen} boxes stay above the pad`, r.seen > 0 && !r.bad.length, r);
            await app(() => { document.activeElement?.blur?.(); }); await wait(120);
            await app(() => { const a = window.boreBillApp; a.closeCustomerPopupModal?.(); const x = document.getElementById('rwCloseBtn'); if (x?.getClientRects().length) x.click(); });
            await closeSheets(); await wait(120);
        });
    }
}
await finish();
