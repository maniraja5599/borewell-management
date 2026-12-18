// New Bill on a computer (owner, 18 Dec 2026: "desktop view la neraiya prblm"): the live bill panel on
// the right must sit in its own column (never over the form), start under the sticky header (its
// total visible), and its bill paper must fit the panel at every window size, also after a resize
// and while editing a saved bill.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/desktop.e2e.mjs                            (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, clickId, step, freshCompany, finish } = await startHarness('desktop');

await p.setViewport({ width: 1440, height: 900 });
await freshCompany();

const measure = () => app(() => {
    const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), w: Math.round(b.width) }; };
    const panel = document.getElementById('deskBillPanel');
    const form = [...document.querySelectorAll('#tab-bill.active > :not(#deskBillPanel):not(.dbp-slot)')].filter((e) => e.offsetParent && e.getBoundingClientRect().width > 0);
    const formRight = Math.max(...form.map((e) => Math.round(e.getBoundingClientRect().right)));
    const paper = document.querySelector('#deskBillPanel .dbp-paper');
    const copy = document.querySelector('#deskBillPanel .dbp-copy');
    return {
        on: document.documentElement.classList.contains('desk-bill-on'),
        shown: !!panel && !panel.hidden && getComputedStyle(panel).display !== 'none',
        panel: r(panel), header: r(document.getElementById('appTopHeaderWrap')),
        sum: r(document.querySelector('#deskBillPanel .dbp-sum')), save: r(document.querySelector('#deskBillPanel .dbp-save')),
        formRight, paper: r(paper), copy: r(copy), vw: document.documentElement.clientWidth, vh: window.innerHeight
    };
});
const good = (m) => m.on && m.shown
    && m.panel.l >= m.formRight // beside the form, not over it
    && m.panel.r <= m.vw
    && m.sum.t >= m.header.b // total not hidden under the header
    && m.save.b <= m.vh // Save button on screen
    && m.copy && m.copy.w > 0 && Math.abs(m.copy.r - m.paper.r) <= 6 && m.copy.l >= m.paper.l - 1; // paper fits its box

await step('D1 new bill: live bill panel beside the form at every size', async () => {
    await app(() => (document.getElementById('headerAddCustPopupBtn') || document.getElementById('pickerAddCustPopupBtn'))?.click());
    await wait(400);
    await app(() => {
        const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
        set('crmCustName', 'Krishna'); set('crmCustPhone', '9876543210'); set('crmCustVillage', 'Rasipuram');
    });
    await clickId('saveCrmCustomerBtn'); await wait(600);
    check('D0 customer picked', (await app(() => window.boreBillApp.state.custName)) === 'Krishna');
    await typeInto('totalDepth', 1150);
    await typeInto('pvc7Length', 60);
    await typeInto('pvc10Length', 50);
    await wait(600);
    for (const [w, h] of [[1440, 900], [2500, 1380], [1920, 1080], [1366, 768], [1200, 800]]) {
        await p.setViewport({ width: w, height: h }); await wait(600);
        await app(() => window.scrollTo(0, 700)); await wait(300);
        const m = await measure();
        check(`D1 ${w}x${h}: panel beside the form, under the header, paper fits`, good(m), m);
    }
});

await step('D2 editing a saved bill after a resize: panel and paper still right', async () => {
    await p.setViewport({ width: 1440, height: 900 }); await wait(400);
    await clickId('openBillPreviewBtn'); await wait(600);
    await clickId('saveBillHistoryBtn'); await wait(900);
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    await p.setViewport({ width: 1300, height: 800 }); await wait(300);
    await app(() => window.boreBillApp.loadBillFromHistory(window.boreBillApp.history[0].id, false, true)); await wait(900);
    for (const [w, h] of [[2500, 1380], [1366, 768]]) {
        await p.setViewport({ width: w, height: h }); await wait(600);
        const m = await measure();
        check(`D2 ${w}x${h}: editing #${await app(() => window.boreBillApp.history[0].billNo)} - panel and paper right`, good(m), m);
    }
    await p.screenshot({ path: `${OUT}/d2_edit_1366.png` });
});

await finish();
