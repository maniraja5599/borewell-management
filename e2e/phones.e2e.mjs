// The same look on small, normal and big phones and iPhones (owner, 23 Dec 2026): 430 wide and fitted,
// a big phone with a small "Display size" keeps its own width; nothing past the edge on the main pages.
//   npx vite preview --port 4173   ·   node e2e/phones.e2e.mjs
import { startHarness, wait } from './harness.mjs';
import { lists } from './tenrigs-data.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems, closeSheets } = await startHarness('phones');
await freshCompany();
await app((l) => { const a = window.boreBillApp; for (const [k, v] of Object.entries(l || {})) if (Array.isArray(v)) a.saveToStorage(k.startsWith('borebill_') ? k : `borebill_${k}`, v); }, typeof lists === 'function' ? null : lists);
const PHONES = [['small', 360, 780, 430], ['iphone', 390, 844, 430], ['ultra', 412, 915, 430], ['ultra-small-display', 480, 1040, 480]];
for (const [name, w, h, want] of PHONES) {
    await step(name, async () => {
        await p.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        await p.reload({ waitUntil: 'networkidle0' }); await wait(700);
        const v = await app(() => ({ w: innerWidth, vis: Math.round(visualViewport.width), doc: document.documentElement.scrollWidth }));
        check(`${name} ${w}: page is ${want} wide and fits the screen`, Math.abs(v.w - want) <= 1 && Math.abs(v.vis - want) <= 1 && v.doc <= want + 1, v);
        for (const tab of ['tab-home', 'tab-bill', 'tab-history', 'tab-customers', 'tab-brand']) {
            await app((t) => window.boreBillApp.switchTab(t, false, false), tab); await wait(250);
            const bad = await app((t) => { const root = document.getElementById(t); return [...root.querySelectorAll('button, strong, h2, h3, input, small')].filter((e) => { const r = e.getBoundingClientRect(); if (!r.width || e.closest('[style*=overflow], .custom-scroll-x')) return false; let q = e.parentElement; while (q && q !== root) { if (/auto|scroll|hidden|clip/.test(getComputedStyle(q).overflowX)) return false; q = q.parentElement; } return r.right > innerWidth + 1 || r.left < -1; }).map((e) => `${e.tagName}.${e.className}`).slice(0, 4); }, tab);
            check(`${name}: nothing past the edge on ${tab}`, !bad.length, bad);
            await p.screenshot({ path: `${OUT}/${name}-${tab}.png` });
        }
        await app(() => window.boreBillApp.openStock()); await wait(300);
        const x = await popupProblems('Stock'); check(`${name}: Stock popup`, !x.length, x);
        await p.screenshot({ path: `${OUT}/${name}-stock.png` });
        await closeSheets();
    });
}
await finish();
