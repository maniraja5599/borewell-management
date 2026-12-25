// Popup open = the page behind it does not scroll (owner 16 Dec 2026: "popup open la irukum pothu
// background than work aguthu swipe up/down aguthu"). src/ui/scrollLock.js + sheets-phone.css.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish } = await startHarness('popupscroll');
const state = () => app(() => {
    const sel = '.tm-overlay, .sw-overlay, .rig-sheet-overlay, .cust-popup-backdrop, .bpp-overlay, .dup-bill-overlay, .logo-crop-overlay, .unsaved-overlay, .ob-overlay, .rw-backdrop';
    const open = [...document.querySelectorAll(sel)].some((o) => o.getClientRects().length > 0);
    return { lock: document.documentElement.classList.contains('popup-open'), open, y: Math.round(scrollY || document.body.scrollTop) };
});
const tab = (id) => app((t) => window.boreBillApp.switchTab(t), id);
// A swipe = mouse wheel at a point on the screen (the browser scrolls what is under it).
const wheel = async (x, y, dy) => { await p.mouse.move(x, y); await p.mouse.wheel({ deltaY: dy }); await wait(450); };

await p.setViewport({ width: 411, height: 760, deviceScaleFactor: 1, isMobile: false });
await freshCompany();
await step('PS1 no popup → the page is not locked, on every tab', async () => {
    await app(() => document.querySelectorAll('.sw-overlay, .tt-overlay').forEach((o) => o.remove()));
    for (const t of ['tab-bill', 'tab-history', 'tab-customers', 'tab-expenses', 'tab-rates', 'tab-brand']) {
        await tab(t); await wait(500);
        const s = await state();
        check(`PS1 ${t}: lock only when a popup shows`, s.lock === s.open && !s.lock, s);
    }
});
await step('PS2 Menu scrolls by itself (the test can see a scroll)', async () => {
    await tab('tab-brand'); await app(() => { (document.documentElement.classList.contains('page-box') ? document.body : window).scrollTo(0, 0); document.querySelector('.app-main').style.minHeight = '3000px'; }); await wait(300);
    await wheel(200, 400, 500);
    const s = await state();
    check('PS2 page moved with no popup', s.y > 100, s);
    await app(() => (document.documentElement.classList.contains('page-box') ? document.body : window).scrollTo(0, 0)); await wait(200);
});
await step('PS3 Help guide open: lock on; a swipe on the title or the dark part does not move the page', async () => {
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /Help guide/.test(b.textContent)).click());
    await wait(700);
    const s = await state();
    check('PS3a lock on', s.lock && s.open, s);
    const head = await app(() => { const r = document.querySelector('.tt-sheet .tt-head').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await wheel(head.x, head.y, 600);
    check('PS3b swipe on the popup title: page did not move', (await state()).y === 0, await state());
    await wheel(200, 15, 600);
    check('PS3c swipe on the dark part: page did not move', (await state()).y === 0, await state());
    await p.screenshot({ path: `${OUT}/PS3-help.png` });
});
await step('PS4 the popup list still scrolls, and to its end does not move the page', async () => {
    const mid = await app(() => { const r = document.querySelector('.tt-sheet .tt-body').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await wheel(mid.x, mid.y, 400);
    const top1 = await app(() => document.querySelector('.tt-sheet .tt-body').scrollTop);
    check('PS4a popup list scrolled', top1 > 50, { top1, dbg: await app(() => [...document.querySelectorAll('.tt-sheet, .tt-sheet *')].filter((e) => e.scrollHeight > e.clientHeight + 5 && /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => e.className + ':' + e.scrollHeight + '/' + e.clientHeight)) });
    for (let i = 0; i < 6; i++) await wheel(mid.x, mid.y, 1500);
    check('PS4b list at its end: page did not move', (await state()).y === 0, await state());
});
await step('PS5 close → lock off, the page scrolls again', async () => {
    await app(() => document.querySelector('.tt-sheet .is-close')?.click()); await wait(500);
    const s = await state();
    check('PS5a lock off', !s.lock && !s.open, s);
    await wheel(200, 400, 500);
    check('PS5b page scrolls again', (await state()).y > 100, await state());
    await app(() => { (document.documentElement.classList.contains('page-box') ? document.body : window).scrollTo(0, 0); document.querySelector('.app-main').style.minHeight = ''; });
});
await step('PS6 old popups (shown with display:flex) lock too', async () => {
    await app(() => { document.getElementById('deleteConfirmModalOverlay').style.display = 'flex'; }); await wait(300);
    check('PS6a old popup open: lock on', (await state()).lock, await state());
    await app(() => { document.getElementById('deleteConfirmModalOverlay').style.display = 'none'; }); await wait(300);
    check('PS6b old popup closed: lock off', !(await state()).lock, await state());
});
await step('PS7 the page stays where it was after the popup closes', async () => {
    await tab('tab-brand'); await app(() => { document.querySelector('.app-main').style.minHeight = '3000px'; (document.documentElement.classList.contains('page-box') ? document.body : window).scrollTo(0, 700); }); await wait(300);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /Help guide/.test(b.textContent))?.click()); await wait(700);
    const during = await state();
    await app(() => document.querySelector('.tt-sheet .is-close')?.click()); await wait(500);
    const after = await state();
    check('PS7 same place while open and after closing', during.lock && during.y === after.y && after.y > 600 && !after.lock, { during, after });
    await app(() => { (document.documentElement.classList.contains('page-box') ? document.body : window).scrollTo(0, 0); document.querySelector('.app-main').style.minHeight = ''; });
});
await finish();
