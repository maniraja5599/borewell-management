// The page never slides left or right, on any phone (owner, 23 Dec 2026).
//   npx vite preview --port 4173   ·   node e2e/slide.e2e.mjs [outdir]   ·   SLIDE=1/3 runs a third of it
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, closeSheets } = await startHarness('slide');
await freshCompany();
const [part, parts] = (process.env.SLIDE || '1/1').split('/').map(Number);

// ---- The page never slides left or right (owner, 23 Dec 2026, iPhone app): a finger pulls it sideways on every
// page and in a popup, on every size from the smallest phone to a tablet, upright and sideways.
const cdp = await p.target().createCDPSession();
const pull = async (w, h, dx, dy) => {
    const at = (i) => [{ x: w / 2 + (dx * i) / 8 - dx / 2, y: h * 0.55 + (dy * i) / 8 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i) }); await wait(8); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
const side = () => app(() => ({ x: Math.round(scrollX * 10) / 10, body: document.body.scrollLeft, off: Math.round(visualViewport.offsetLeft * 10) / 10, page: document.documentElement.clientWidth, seen: Math.round(visualViewport.width), all: document.documentElement.scrollWidth }));
const still = (s) => s.x === 0 && s.body === 0 && s.off < 1 && Math.abs(s.page - s.seen) <= 1 && s.all <= s.page + 1;
const SIZES = [[320, 568], [344, 882], [360, 640], [375, 667], [375, 812], [384, 832], [390, 844], [393, 852], [402, 874], [411, 914], [414, 896], [428, 926], [430, 932], [440, 956], [480, 1040], [600, 960], [690, 829], [768, 1024], [844, 390], [915, 412]];
for (const [w, h] of SIZES.filter((_, i) => i % parts === part - 1)) {
    await step(`slide ${w}x${h}`, async () => {
        await p.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
        await p.reload({ waitUntil: 'domcontentloaded' }); await wait(500);
        const bad = [];
        for (const tab of ['tab-home', 'tab-bill', 'tab-history', 'tab-expenses', 'tab-rates', 'tab-brand']) {
            await app((t) => window.boreBillApp.switchTab(t, false, false), tab); await wait(60);
            await pull(w, h, -160, 0); await pull(w, h, 160, 0); await pull(w, h, -120, -60);
            const s = await side(); if (!still(s)) bad.push([tab, s]);
        }
        await app(() => window.boreBillApp.openStock()); await wait(250);
        await pull(w, h, -160, 0); await pull(w, h, 160, 0);
        const s = await side(); if (!still(s)) bad.push(['Stock popup', s]);
        await closeSheets();
        check(`${w}x${h}: no page or popup slides sideways`, !bad.length, bad);
    });
}
if (part === parts) await step('row', async () => {
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await p.reload({ waitUntil: 'domcontentloaded' }); await wait(500);
    // A row that is longer than the screen still moves by itself.
    await app(() => { const d = document.createElement('div'); d.id = 'rowT'; d.style.cssText = 'position:fixed;left:0;right:0;top:40%;height:30%;overflow-x:auto;z-index:99999999;background:#fff'; d.innerHTML = '<div style="width:1500px;height:100%">x</div>'; document.body.append(d); });
    await pull(390, 844, -160, 0); await wait(150);
    check('a long row still scrolls by finger', await app(() => document.getElementById('rowT').scrollLeft) > 50);
    await app(() => document.getElementById('rowT').remove());
});
// An iPhone that keeps the old zoom: the size is said again; if that never helps, the phone's own width is used.
if (part === parts) for (const [name, helps] of [['size said again', true], ['never helps', false]]) {
    await step(name, async () => {
        const { identifier } = await p.evaluateOnNewDocument((helps) => {
            window.__asked = 0; // how many times the 430 size was said
            const set = Element.prototype.setAttribute;
            Element.prototype.setAttribute = function say(k, v) { if (this.name === 'viewport' && /width=430/.test(v)) window.__asked++; return set.call(this, k, v); };
            const g = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'width').get;
            Object.defineProperty(VisualViewport.prototype, 'width', { configurable: true, get() {
                const w = g.call(this); const c = document.querySelector('meta[name=viewport]')?.content || '';
                return /width=430/.test(c) && (!helps || window.__asked < 2) ? w * 0.9 : w;
            } });
        }, helps);
        await p.reload({ waitUntil: 'domcontentloaded' }); await wait(2300);
        const v = await app(() => ({ meta: document.querySelector('meta[name=viewport]').content, page: document.documentElement.clientWidth, seen: Math.round(visualViewport.width), all: document.documentElement.scrollWidth, asked: window.__asked }));
        check(`old zoom kept, ${name}: the page fits`, v.asked === (helps ? 2 : 3) && Math.abs(v.page - v.seen) <= 1 && v.all <= v.page + 1 && (helps ? /width=430/ : /device-width/).test(v.meta), v);
        await p.removeScriptToEvaluateOnNewDocument(identifier);
    });
}
// A phone on its side: the number pad leaves room for the box being typed in, and Close is still seen.
if (part === parts) for (const [w, h] of [[568, 320], [667, 375], [844, 390], [932, 430]]) {
    await step(`pad on its side ${w}`, async () => {
        await p.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
        await p.reload({ waitUntil: 'domcontentloaded' }); await wait(700);
        await app(() => { const a = window.boreBillApp; a.saveToStorage('borebill_stock', [{ id: 's1', type: 'opening', date: '2026-12-01', casing1Ft: 2400, casing2Ft: 600, createdAt: 'x' }]); a.openPurchase({ tab: 'pipes' }); }); await wait(500);
        await app(() => document.querySelector('#shCount').scrollIntoView({ block: 'center' })); await wait(100);
        await p.screenshot({ path: `${OUT}/side-${w}.png` });
        const b = await (await p.$('#shCount')).boundingBox(); await p.touchscreen.tap(b.x + 20, b.y + b.height / 2); await wait(500);
        const r = await app(() => { const q = (x) => document.querySelector(x)?.getBoundingClientRect(); const n = q('.np-pad'); const i = q('#shCount'); const c = q('.tt-sheet .is-close'); return { pad: n && Math.round(n.top), box: [Math.round(i.top), Math.round(i.bottom)], close: [Math.round(c.top), Math.round(c.bottom)] }; });
        check(`${w}x${h}: the box is seen above the pad, Close too`, r.pad && r.close[0] >= 0 && r.box[0] >= r.close[1] && r.box[1] <= r.pad, r);
        await closeSheets();
    });
}
await finish();
