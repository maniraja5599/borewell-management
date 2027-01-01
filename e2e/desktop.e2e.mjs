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

await step('D1b the bill date: every day keeps the paper whole, a click opens the calendar', async () => {
    await p.setViewport({ width: 1440, height: 900 }); await app(() => window.scrollTo(0, 0)); await wait(500);
    const bad = [];
    for (let i = 0; i < 5; i++) { await app((n) => document.querySelectorAll('.tb-date-step')[n].click(), i < 3 ? 0 : 1); await wait(350); const m = await measure(); if (!good(m)) bad.push([i, m.paper, m.copy]); }
    check('D1b five days in a row: the right side is never cut', !bad.length, bad);
    await app(() => { window.__open = 0; HTMLInputElement.prototype.showPicker = function () { window.__open++; }; });
    const at = await app(() => { const b = document.querySelector('.tb-date-txt').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    await p.mouse.click(...at); await wait(200);
    check('D1c a click on the date opens the calendar, not the preview', await app(() => window.__open) === 1 && await app(() => !document.getElementById('billPreviewPopup') || document.getElementById('billPreviewPopup').hidden !== false), await app(() => window.__open));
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

await step('D3 side menu: DrillRig logo, the work groups of the Menu as rows, each row opens its page', async () => {
    await p.setViewport({ width: 1440, height: 900 });
    const RIG = '00000000-0000-4000-8000-00000000dd01';
    await app((RIG) => localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Raju', companyId: 'c1', companyName: 'Sri Murugan Borewells', role: 'owner', perms: {},
        rigs: [{ id: RIG, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false }], companies: [], invites: [], currentRigId: RIG, updatedAt: Date.now() })), RIG);
    const home = async () => { await p.reload({ waitUntil: 'load' }); await wait(1100); await app(() => window.boreBillApp.switchTab('tab-home')); await wait(200); };
    await home();
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(300); // the tiles are drawn when the Menu opens
    const tiles = await app(() => [...document.querySelectorAll('#menuTiles .menu-tile strong')].map((x) => x.textContent.trim()));
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(200);
    const s = await app(() => ({ logo: document.querySelector('.side-logo').naturalWidth, rows: [...document.querySelectorAll('.side-item')].map((x) => x.dataset.side),
        wide: document.querySelector('.bottom-nav').scrollWidth - document.querySelector('.bottom-nav').clientWidth, cut: [...document.querySelectorAll('.side-item')].filter((x) => x.scrollWidth > x.clientWidth + 1).length }));
    const work = tiles.slice(0, tiles.indexOf('Rates & slabs'));
    check('D3 logo is there; rows = the pages of Daily work, Money, Rigs and stock; nothing cut', s.logo > 0 && s.rows.length >= 6 && s.rows.includes('Expenses') && s.rows.join() === work.join() && s.wide <= 0 && !s.cut, s);
    check('D3 Expenses once, Menu last under Settings and help', await app(() => { const at = (q) => document.querySelector(q).getBoundingClientRect(); return !document.querySelector('.b-nav-item[data-tab="tab-expenses"]').getClientRects().length && at('.side-h.is-menu').top > at('.side-item:last-child').bottom - 1 && at('.b-nav-item[data-tab="tab-brand"]').top > at('.side-h.is-menu').top; }));
    await p.screenshot({ path: `${OUT}/d3_home_1440.png` });
    const seen = {};
    for (const name of s.rows) {
        await home();
        await app((n) => [...document.querySelectorAll('.side-item')].find((x) => x.dataset.side === n).click(), name); await wait(900);
        seen[name] = await app(() => { const pop = [...document.querySelectorAll('.tt-sheet, [role="dialog"][aria-modal="true"]')].filter((x) => x.getClientRects().length).pop();
            const view = [...document.querySelectorAll('.settings-view.active, [id^="set-view-"]')].find((x) => x.getClientRects().length);
            return pop ? `popup: ${pop.querySelector('h2,h3')?.textContent.trim()}` : `page: ${document.querySelector('#tab-customers.active, #tab-home.active, #tab-expenses.active, #tab-brand.active, #tab-rates.active')?.id}${view ? ` / ${view.id}` : ''}`; });
        if (name === 'Customers') check('D3 Customers row lights up, Menu does not', await app(() => document.querySelector('.side-item.active')?.dataset.side === 'Customers' && getComputedStyle(document.querySelector('.b-nav-item[data-tab="tab-brand"]')).backgroundColor === 'rgba(0, 0, 0, 0)'));
        if (name === 'Agents') check('D3 Agents row lights up', await app(() => [...document.querySelectorAll('.side-item.active')].map((x) => x.dataset.side).join() === 'Agents'));
    }
    check('D3 every row opens something', Object.values(seen).every((v) => v !== 'page: tab-home') && /tab-customers/.test(seen.Customers), seen);
    console.log(JSON.stringify(seen));
    await home(); await p.setViewport({ width: 1100, height: 640 }); await wait(400);
    check('D3 low window: the menu scrolls to its last row', await app(() => { const b = document.querySelector('.bottom-nav'); b.scrollTop = 9999; const r = document.querySelector('.b-nav-item[data-tab="tab-brand"]').getBoundingClientRect(); return r.bottom <= innerHeight + 1; }));
    await p.setViewport({ width: 390, height: 844 }); await wait(400);
    check('D3 phone: bottom bar as before, no logo or rows in it', await app(() => !document.querySelector('.side-logo').getClientRects().length && !document.querySelector('.side-more').getClientRects().length && [...document.querySelectorAll('.b-nav-item')].filter((x) => x.getClientRects().length).length === 5));
});

await finish();
