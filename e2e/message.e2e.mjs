// A message never lies on a popup's button (owner, 24 Dec 2026: the bar at the bottom covered "Download" and the last
// keys of a keypad, and took the first tap). With a popup open it has its own row under the title (src/ui/toastPlace.js).
//   npx vite preview --port 4173   ·   node e2e/message.e2e.mjs
// MSG=360,411 looks at those widths only, MSG=rest at everything else: the parts can run side by side.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, messageProblems, closeSheets } = await startHarness('message');
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const size = async (w, h) => { await p.setViewport({ width: w, height: h, deviceScaleFactor: 1.5, isMobile: w < 700, hasTouch: w < 700 }); await wait(250); await splashGone(); };
// Phone <-> computer size: the browser loads the page again, so wait until the start screen has gone (26 Dec 2026).
const splashGone = () => p.waitForFunction(() => { const s = document.getElementById('appSplashScreen'); return window.boreBillApp && (!s || s.classList.contains('fade-out')); }, { timeout: 15000 }).then(() => wait(500));
const say = (t) => app((t) => window.boreBillApp.showToast(t), t);
const quiet = async () => { await app(async () => { const a = window.boreBillApp; for (let i = 0; i < 80 && (a._toastShowing || document.querySelector('.toast-msg')); i++) { a._toastQueue = []; a._toastTiming?.finish(); document.querySelector('.toast-undo-bar')?.remove(); await new Promise((r) => setTimeout(r, 50)); } }); await wait(60); };
const closeAll = async () => {
    await closeSheets();
    await app(() => { document.querySelectorAll('.tt-overlay, .sw-overlay, .unsaved-overlay, .dup-bill-overlay, .logo-crop-overlay').forEach((o) => o.remove()); document.querySelectorAll('.cust-popup-backdrop').forEach((o) => { o.style.display = 'none'; }); window.boreBillApp.closeRateWizard?.(); });
    await wait(60);
};
/** Where the message is now, and whether a finger or an eye gets to it. */
const where = () => app(() => {
    const t = [...document.querySelectorAll('.toast-msg:not(.is-leaving)')].pop(); if (!t) return null;
    const b = t.getBoundingClientRect(), pop = t.closest('.tm-overlay, .cust-popup-backdrop, .bpp-overlay, .sw-overlay, .unsaved-overlay');
    return { text: t.innerText.replace(/\s+/g, ' ').trim(), seen: t.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)), over: ((o) => (!o || t.contains(o) ? '' : `${o.tagName}#${o.id}.${o.className?.baseVal ?? o.className} op ${getComputedStyle(t).opacity} pe ${getComputedStyle(t).pointerEvents}`))(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)), top: Math.round(b.top), bottom: Math.round(b.bottom), h: innerHeight, in: pop ? pop.querySelector('h2, h3, h4, .bpp-titles strong')?.textContent.trim() || 'popup' : 'page' };
});

// The computer may have animations off: test what a phone does, the row that slides open.
await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
await freshCompany();
await app(() => {
    const a = window.boreBillApp, d = new Date(), pad = (n) => String(n).padStart(2, '0'), day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    a.customers = [{ id: 'c1', name: 'Murugan', phone: '+919842123456', village: 'Pallipalayam', sites: [], createdAt: `${day}T05:00:00Z` }];
    a.saveToStorage('borebill_customers', a.customers);
    const snapshot = { docType: 'INVOICE', custName: 'Murugan', custPhone: '+919842123456', custLocation: 'Pallipalayam', billDate: day, grandTotal: 62000, balancePayable: 62000, totalDepth: 500, pvc7Length: 40, billItems: [], payments: [] };
    a.history = Array.from({ length: 14 }, (_, i) => ({ id: `b${i + 1}`, billNo: `SM-${i + 1}`, billDate: day, createdAt: `${day}T06:${pad(i)}:00Z`, custName: 'Murugan', custPhone: '+919842123456', custLocation: 'Pallipalayam', customerId: 'c1', docType: 'INVOICE', grandTotal: 62000, payments: [], paymentStatus: 'unpaid', snapshot }));
    a.saveToStorage('borebill_history', a.history);
    a.saveToStorage('borebill_workers', [{ id: 'w1', name: 'Selvam', type: 'operator', active: true, createdAt: 1 }]);
});
await p.reload({ waitUntil: 'networkidle0' }); await wait(700);

const A = 'window.boreBillApp';
const POPUPS = {
    'Reports list': `${A}.openReports()`,
    'One report': `${A}.openReport('bills', {})`,
    'Purchase form (Save in the head)': `${A}.openPurchase({})`,
    'Drilling depth keypad': `${A}.switchTab('tab-bill'), ${A}.openDrillPad ? ${A}.openDrillPad('totalDepth') : document.getElementById('totalDepth').click()`,
    'Help': `${A}.openHelp()`,
    'Customer': `${A}.openCustomerDetailModal('c1')`,
    'Bill': `${A}.openBillDetailModal('b1')`,
    'Payment': `${A}.openRecordPaymentModal('b1')`,
    'WhatsApp message': `${A}.shareSavedHistoryBillOnWhatsApp('b1')`,
    'Rate': `${A}.openRateDetailModal(${A}.rateProfiles[0].id)`,
    'New rate': `${A}.openRateWizard()`,
    'Delete question': `${A}.confirmDeleteModal({ title: 'Delete this?', itemLabel: 'SM-1' })`,
    'Logo': `${A}.openLogoCrop('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')`,
    'Add customer': `${A}.openCustomerPopupModal({})`
};
const SIZES = [[360, 640], [411, 780], [430, 932], [780, 1024], [1280, 800]];
const PART = process.env.MSG?.split(',');
for (const [w, h] of SIZES.filter(([w]) => !PART || PART.includes(String(w)))) {
    await size(w, h);
    for (const [name, open] of Object.entries(POPUPS)) {
        await step(`${name} ${w}`, async () => {
            await closeAll(); await app((src) => { new Function(src)(); }, open); await wait(420);
            const phoneTop = name === 'Add customer' && w < 700;
            const bad = await messageProblems(`${name} ${w}`, { moves: phoneTop });
            // the same with the list scrolled to its end, where the big buttons are
            await app(() => { const s = [...document.querySelectorAll('.tt-body, .cust-popup-body, .cust-popup-dialog, .rw-body, .hg-body')].filter((e) => e.getClientRects().length && e.scrollHeight - e.clientHeight > 4).pop(); if (s) s.scrollTop = 99999; });
            bad.push(...(await messageProblems(`${name} ${w}, at the end`, { moves: phoneTop })));
            check(`M1 ${name} ${w} px`, !bad.length, bad);
        });
    }
}
if (PART && !PART.includes('rest')) { await finish(); process.exit(); }
await closeAll(); await size(411, 780);
await step('M2 no popup: the bar above the menu, as before', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand')); await quiet(); await say('Rig saved'); await wait(400);
    const r = await where(); const nav = await app(() => Math.round(document.querySelector('.bottom-nav').getBoundingClientRect().top));
    check('M2', r?.in === 'page' && r.seen && r.bottom <= nav && r.bottom > nav - 60, { r, nav });
});
await step('M3 the popup closes with its message: the message goes on at the bottom', async () => {
    await quiet(); await app(() => { const a = window.boreBillApp; a.openReport('bills', {}); }); await wait(400);
    await app(() => { window.boreBillApp.showToast('Saved, and closed at once'); [...document.querySelectorAll('.tt-sheet .is-close')].pop().click(); }); await wait(420);
    const r = await where();
    check('M3a said just before the popup closes', r?.in === 'page' && r.seen && /closed at once/.test(r.text) && r.top > r.h / 2, r);
    await quiet(); await app(() => window.boreBillApp.openReport('bills', {})); await wait(400); await say('Closed half way'); await wait(700);
    const a = await where(); const bar = () => app(() => { const m = [...document.querySelectorAll('.toast-timer')].pop(); return new DOMMatrix(getComputedStyle(m).transform).a; }); const b1 = await bar();
    await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop().click()); await wait(200);
    const b = await where(); const b2 = await bar();
    check('M3b closed while it shows: it moves, and its time line goes on', a?.in === 'All bills' && b?.in === 'page' && b.seen && b2 < b1, { a, b, b1, b2 });
    await wait(3600); check('M3c and it goes away in time', !(await where()), await where());
});
await step('M4 a popup opens over a message', async () => {
    await quiet(); await say('Bill saved'); await wait(300); await app(() => window.boreBillApp.openReport('bills', {})); await wait(450);
    const r = await where(); check('M4a it goes into the popup', r?.in === 'All bills' && r.seen, r);
    const top = await app(() => [...document.querySelectorAll('.tt-body')].pop().scrollTop); check('M4b the list starts at its top', top < 1, top);
});
await step('M5 two popups: the one on top has it, then the one below', async () => {
    await closeAll(); await quiet(); await app(() => window.boreBillApp.openReports()); await wait(400);
    const at = () => app(() => { const s = document.querySelector('.tt-sheet'); return { list: s.querySelector('.tt-body').scrollTop, top: Math.round(s.getBoundingClientRect().top), y: Math.round(s.querySelector('[data-report="work"]').getBoundingClientRect().top) }; });
    const before = await at(); await say('First the list'); await wait(300);
    await app(() => window.boreBillApp.openReport('bills', {})); await wait(450);
    const a = await where(); const behind = await at();
    check('M5a on top', a?.in === 'All bills' && a.seen, a);
    check('M5b the popup behind has its room back', JSON.stringify(behind) === JSON.stringify(before), { before, behind });
    await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop().click()); await wait(350);
    const c = await where(); check('M5c then below', c?.in === 'Reports' && c.seen, c);
    await quiet(); await wait(100); check('M5d and everything is back', JSON.stringify(await at()) === JSON.stringify(before), { before, now: await at() });
});
await step('M6 a finger on the button while the message shows', async () => {
    await closeAll(); await quiet(); await app(() => window.boreBillApp.openReport('bills', {})); await wait(450);
    await app(() => { window.__hit = []; document.addEventListener('click', (e) => window.__hit.push(e.target.closest('button')?.innerText.trim() || e.target.className), true); });
    const pt = await app(() => { const b = [...document.querySelectorAll('.tt-sheet button')].find((x) => /^Download$/.test(x.innerText.trim())); b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    for (const ms of [0, 120, 260, 900]) { await quiet(); await say(`Message ${ms}`); await wait(ms); await p.touchscreen.tap(...pt); await wait(120); }
    const hit = await app(() => window.__hit.filter(Boolean)); // (the file's own link has no words)
    check('M6 the same place is Download at every moment', hit.length === 4 && hit.every((x) => x === 'Download'), hit);
    await quiet(); await app(() => document.querySelectorAll('.tt-seg input')[0]?.click()); await wait(200); await p.touchscreen.tap(...pt); await wait(700);
    const said = await app(() => (document.body.innerText.match(/Saved DrillRig/g) || []).length);
    check('M6b "Saved" is said once in the report popup', said === 1, said); await shot('report-saved');
});
await step('M7 three messages in a row: the row stays open between them', async () => {
    await closeAll(); await quiet(); await app(() => window.boreBillApp.openReport('bills', {})); await wait(450);
    const r = await app(async () => {
        const a = window.boreBillApp, nap = (ms) => new Promise((r) => setTimeout(r, ms)), texts = new Set(); let low = 999;
        a.showToast('One'); a.showToast('Two'); a.showToast('Three'); await nap(300);
        for (let i = 0; i < 150 && texts.size < 3; i++) { low = Math.min(low, document.getElementById('toastContainer').getBoundingClientRect().height); document.querySelectorAll('.toast-text').forEach((x) => texts.add(x.textContent)); await nap(50); }
        return { texts: [...texts], low: Math.round(low) };
    });
    check('M7', r.texts.join() === 'One,Two,Three' && r.low > 30, r);
});
await step('M8 Undo in a popup', async () => {
    await closeAll(); await quiet(); await app(() => window.boreBillApp.openReport('bills', {})); await wait(450);
    await app(() => { window.__undone = 0; window.boreBillApp.showUndoToast('🗑️ Deleted #SM-1', () => { window.__undone += 1; }); }); await wait(350);
    const r = await where(); check('M8a in the row', r?.in === 'All bills' && r.seen && /Undo/i.test(r.text), r); await shot('undo');
    const pt = await app(() => { const q = document.querySelector('.toast-undo-btn').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
    await p.touchscreen.tap(...pt); await wait(400);
    const n = await where(); check('M8b a finger on Undo works, and says it', await app(() => window.__undone) === 1 && /Brought back #SM-1/.test(n?.text || '') && n.in === 'All bills', n);
});
await step('M9 the number pad', async () => {
    await closeAll(); await quiet(); await app(() => window.boreBillApp.openRecordPaymentModal('b1')); await wait(400);
    const focus = (sel) => app((sel) => { const b = [...document.querySelectorAll(sel)].find((x) => x.getClientRects().length && x.dataset.np); b?.scrollIntoView({ block: 'center' }); b?.focus(); return b ? b.id || b.className : ''; }, sel);
    const box = await focus('#recordPaymentModalOverlay input'); await wait(450);
    const clear = () => app(() => { const pad = document.querySelector('.np-pad')?.getBoundingClientRect(), a = document.activeElement.getBoundingClientRect(), t = [...document.querySelectorAll('.toast-msg:not(.is-leaving)')].pop()?.getBoundingClientRect(); return { pad: !!pad, overPad: t && pad && t.bottom > pad.top, onBox: t && t.bottom > a.top + 1 && t.top < a.bottom - 1, boxAbovePad: pad && a.bottom <= pad.top }; });
    await say('⚠️ Type the amount first'); await wait(400);
    const r = await where(), c = await clear(); check('M9a in a popup with the pad open', box && c.pad && r?.seen && r.in !== 'page' && !c.overPad && !c.onBox && c.boxAbovePad, { box, r, c }); await shot('pad-popup');
    // The phone's keyboard on a page (a search box): this browser has none, so say that it takes the lower half.
    await closeAll(); await quiet(); await app(() => { const a = window.boreBillApp; a.switchTab('tab-customers', false, false); document.getElementById('crmSearchInput').focus(); });
    const kb = (h) => app((h) => { const v = window.visualViewport; if (h) Object.defineProperty(v, 'height', { get: () => h, configurable: true }); else delete v.height; v.dispatchEvent(new Event('resize')); }, h);
    await kb(430); await wait(450); await say('⚠️ No internet: saved on this phone'); await wait(400);
    const r2 = await where(), on = await app(() => { const b = document.getElementById('crmSearchInput').getBoundingClientRect(), t = document.querySelector('.toast-msg').getBoundingClientRect(); return { fit: document.documentElement.classList.contains('kb-fit'), onBox: t.bottom > b.top + 1 && t.top < b.bottom - 1 }; });
    check('M9b the keyboard is open on a page: seen, under the header, not on the search box', on.fit && r2?.seen && r2.in === 'page' && r2.bottom < 430 && r2.top > 40 && !on.onBox, { r2, on }); await shot('kb-page');
    await kb(0); await app(() => document.activeElement.blur()); await wait(300);
    check('M9c the keyboard is gone: back above the menu', (await where())?.top > 500, await where());
});
await step('M10 "New update ready" waits behind a popup', async () => {
    await closeAll(); await quiet();
    await app(() => { const d = document.createElement('div'); d.className = 'app-update-pill'; d.innerHTML = '<span class="aup-text"><strong>New update ready</strong></span><button class="aup-go">Update</button>'; document.body.append(d); }); await wait(100);
    const on = () => app(() => document.querySelector('.app-update-pill').getClientRects().length > 0);
    const a = await on(); await app(() => window.boreBillApp.openReport('bills', {})); await wait(200); const b = await on();
    await closeAll(); await wait(100); const c = await on(); check('M10', a && !b && c, [a, b, c]);
    await app(() => document.querySelector('.app-update-pill').remove());
});
await step('M11 "Save your changes?" and a welcome card', async () => {
    await closeAll(); await quiet(); await app(() => window.boreBillApp.openCustomerPopupModal({})); await wait(300);
    await app(() => { const i = document.getElementById('crmCustName'); i.value = 'Mani'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#crmCustomerFormDrawer .icon-close-btn').click(); }); await wait(300);
    const bad = await app(() => !!document.querySelector('.unsaved-overlay')) ? await messageProblems('Save your changes?') : ['the question did not open'];
    check('M11a', !bad.length, bad); await closeAll();
    await app(() => { const o = document.createElement('div'); o.className = 'sw-overlay show'; o.innerHTML = '<div class="sw-card" role="dialog" aria-labelledby="zz1"><h2 id="zz1" class="sw-title">Welcome</h2><p class="sw-sub">Two lines</p><button type="button" class="btn-brand-primary">Next</button></div>'; document.body.append(o); }); await wait(300);
    const b = await messageProblems('Welcome card'); check('M11b', !b.length, b); await closeAll();
});
await finish();
