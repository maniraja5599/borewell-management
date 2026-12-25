// The bottom bar stays at the bottom while the page scrolls (owner, 22 Dec 2026: "menu bar mela poguthu").
// Android: the page scrolls inside <body> (src/ui/pageScroll.js), so the document has nothing to move.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish } = await startHarness('navbar', { android: true });
await freshCompany();
await app(() => document.querySelectorAll('.sw-overlay, .tt-overlay').forEach((o) => o.remove()));
const cdp = await p.createCDPSession();
const swipe = (dy) => cdp.send('Input.synthesizeScrollGesture', { x: 195, y: dy < 0 ? 520 : 200, yDistance: dy, speed: 1800 });
const now = () => app(() => { const r = document.querySelector('.bottom-nav').getBoundingClientRect(); return { b: Math.round(r.bottom), h: innerHeight, hit: !!document.elementFromPoint(innerWidth / 2 - 90, innerHeight - 18)?.closest('.bottom-nav'), doc: document.documentElement.scrollHeight - innerHeight, win: scrollY, y: Math.round(document.body.scrollTop) }; });
const tab = async (t) => { await app((t) => window.boreBillApp.switchTab(t), t); await wait(400); };
const good = (s) => s.b === s.h && s.hit && s.doc <= 0 && s.win === 0;
for (const w of [360, 411]) {
    await p.setViewport({ width: w, height: 780, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
    for (const t of ['tab-bill', 'tab-history', 'tab-customers', 'tab-expenses', 'tab-rates', 'tab-brand']) await step(t, async () => {
        await tab(t);
        await app(() => { const x = document.createElement('div'); x.id = 'tall'; x.style.height = '2500px'; document.querySelector('.app-main').append(x); });
        const s = [];
        for (const dy of [-500, -500, 400]) { await swipe(dy); s.push(await now()); }
        check(`${w} ${t}: the bar never moves, the page does`, s.every(good) && s[1].y > 200, s);
        if (w === 360) await p.screenshot({ path: `${OUT}/${t}.png` });
        await app(() => document.getElementById('tall').remove());
    });
}
await step('screen height changes', async () => {
    await p.setViewport({ width: 390, height: 640, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(250);
    check('smaller screen (address bar shows): still at the bottom', good(await now()), await now());
});
await step('nothing hides under the bar', async () => {
    await tab('tab-brand'); await app(() => { document.body.scrollTop = 1e6; }); await wait(200);
    const r = await app(() => { const m = [...document.querySelectorAll('.app-main *')].filter((e) => e.offsetParent && e.children.length === 0 && e.textContent.trim()).map((e) => e.getBoundingClientRect().bottom); return { last: Math.round(Math.max(...m)), bar: Math.round(document.querySelector('.bottom-nav').getBoundingClientRect().top) }; });
    check('the end of the page is above the bar', r.last <= r.bar, r);
});
await step('popup', async () => {
    await app(() => { document.body.scrollTop = 200; }); await wait(150);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /Help guide/.test(b.textContent)).click()); await wait(600);
    await swipe(-400);
    const open = await now();
    await app(() => document.querySelector('.tt-sheet .is-close')?.click()); await wait(500);
    const shut = await now();
    check('a popup keeps the page where it was', open.y === 200 && shut.y === 200 && good(shut), { open, shut });
});
await step('reload', async () => {
    await swipe(-300); const y = (await now()).y; await p.reload({ waitUntil: 'networkidle0' }); await wait(1300);
    check('the app remembers the place in the page', y > 200 && Number(await app(() => sessionStorage.getItem('borebill_scroll_y'))) > 0, y);
});
await step('sideways phone / computer width', async () => {
    await p.setViewport({ width: 1280, height: 720 }); await wait(300);
    check('a wide screen scrolls as before', await app(() => getComputedStyle(document.documentElement).overflowY !== 'hidden'));
});
await finish();
