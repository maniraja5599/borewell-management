// Popups: no button or box sits on top of another, nothing covers them, nothing sticks out
// (owner, 13 Dec 2026: "inime varatha mari"). Opens every Menu popup, one level of popups inside
// each (safe buttons only), and the bill / customer / payment popups, at 360, 411 and 430 px.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems, keyboardProblems, messageProblems, typeInto, clickId } = await startHarness('popups');
const closeAll = () => app(() => {
    document.querySelectorAll('.tt-overlay, .tm-overlay, .unsaved-overlay').forEach((o) => o.remove());
    document.querySelectorAll('[id$="ModalOverlay"], [id$="Popup"]').forEach((o) => { if (o.id === 'billPreviewPopup') return; o.classList.remove('active', 'show', 'open', 'visible'); });
    window.boreBillApp?.closeCustomerPopupModal?.(); // the customer popup (✕ in the app)
    document.documentElement.classList.remove('bpp-open', 'modal-open'); document.body.classList.remove('modal-open');
});
const all = [];
const seen = new Set();
const heads = new Set();
const SKIP = /delete|remove|archive|clear|sign ?out|log ?out|close|cancel|back|save|share|whatsapp|call|download|backup|restore|export|print|reset|renew|pay |upgrade|install|send|copy|undo|google|import|logout|switch|leave/i;

async function look(label) {
    await wait(450);
    const probs = await popupProblems(label);
    const real = probs.filter((x) => !/no popup open/.test(x));
    // A message lies on nothing in any popup (24 Dec 2026). One width is enough here: message.e2e.mjs has the others.
    if (/^411px/.test(label)) real.push(...(await messageProblems(label, { moves: true })).filter((x) => !/no popup open/.test(x)));
    if (/^(360|411)px/.test(label)) real.push(...await keyboardProblems(label));
    // Owner, 22 Dec 2026: every popup has its 3D picture (a form has ✕ there instead) and a finger-size ✕.
    const head = await app(() => {
        const o = [...document.querySelectorAll('.tt-overlay, .tm-overlay, .cust-popup-backdrop, .dup-bill-overlay')].filter((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none').pop();
        if (!o) return null;
        const title = o.querySelector('h2, h3, h4')?.textContent.trim() || '';
        const close = o.querySelector('.is-close, .icon-close-btn, .dup-bill-x')?.getBoundingClientRect();
        const pic = o.querySelector('.tt-sheet.is-form, .tt-tile.is-head svg.ic3d, .cph-icon svg.ic3d, .cdm-avatar, .rw-pic svg.ic3d, .dup-bill-pic svg.ic3d, .pwa-install-app-icon, .tt-head .is-head svg.ic3d');
        return { title, pic: Boolean(pic), close: close ? Math.round(Math.min(close.width, close.height)) : 0 };
    });
    if (head) {
        heads.add(head.title);
        if (!head.pic) real.push(`${label}: popup "${head.title}" has no 3D picture`);
        if (head.close < 36) real.push(`${label}: popup "${head.title}" has no finger-size Close (${head.close}px)`);
    }
    all.push(...real);
    if (real.length) await p.screenshot({ path: `${OUT}/${label.replace(/[^a-z0-9]+/gi, '_').slice(0, 80)}.png` });
    return real;
}
const overlays = () => app(() => document.querySelectorAll('.tt-overlay, .tm-overlay').length);

/** In the top popup: press each safe button once; when it opens another popup, check that one too. */
async function crawl(label) {
    const btns = await app((src) => {
        const SKIP = new RegExp(src, 'i');
        const ov = [...document.querySelectorAll('.tt-overlay, .tm-overlay')].pop();
        if (!ov) return [];
        return [...ov.querySelectorAll('button')].map((b, i) => [i, b.textContent.replace(/\s+/g, ' ').trim(), b.offsetParent !== null && !b.disabled, b.getAttribute('aria-label') || ''])
            .filter(([, t, v, al]) => v && t && t.length < 40 && !SKIP.test(t) && !SKIP.test(al));
    }, SKIP.source);
    for (const [i, t] of btns.slice(0, 14)) {
        const before = await overlays();
        const key = `${label.replace(/^\d+px /, '')}›${t}`;
        await app((i) => { const ov = [...document.querySelectorAll('.tt-overlay, .tm-overlay')].pop(); ov?.querySelectorAll('button')[i]?.click(); }, i);
        await wait(350);
        if ((await overlays()) > before) {
            await look(`${label} › ${t}`);
            seen.add(key);
            await app(() => { const ov = [...document.querySelectorAll('.tt-overlay, .tm-overlay')]; ov.slice(1).forEach((o) => o.remove()); });
        }
    }
}

async function seedBill() {
    await app(() => window.boreBillApp.switchTab('tab-bill')); await wait(400);
    await clickId('headerAddCustPopupBtn'); await wait(400);
    await app(() => { const s = (id, v) => { const e = document.getElementById(id); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } }; s('crmCustName', 'Ravi Kumar'); s('crmCustPhone', '9876543210'); s('crmCustVillage', 'Rasipuram'); });
    await clickId('saveCrmCustomerBtn'); await wait(500);
    await typeInto('totalDepth', 300); await wait(300);
    await typeInto('pvc7Length', 60); await wait(300);
}

for (const width of [360, 411, 430]) {
    await step(`width ${width}`, async () => {
        await p.setViewport({ width, height: 780, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
        await freshCompany();
        await seedBill();
        // New Bill popups
        await clickId('headerAddCustPopupBtn'); await look(`${width}px New Bill › Add customer`); await closeAll();
        await clickId('openBillPreviewBtn'); await wait(600);
        await look(`${width}px New Bill › Preview`);
        await clickId('saveBillHistoryBtn'); await wait(900);
        await look(`${width}px New Bill › Saved`);
        await app(() => document.getElementById('postSaveNewBillBtn')?.click()); await wait(500);
        await closeAll();
        // Bills: open the bill, then record a payment
        await app(() => window.boreBillApp.switchTab('tab-history')); await wait(500);
        await app(() => document.querySelector('#tab-history .history-card, #tab-history [data-bill-id], #historyList > *')?.click()); await wait(500);
        await look(`${width}px Bills › bill`);
        await app(() => [...document.querySelectorAll('button')].find((b) => /record payment|add payment|\+ payment/i.test(b.textContent) && b.offsetParent)?.click()); await wait(500);
        await look(`${width}px Bills › payment`);
        await closeAll();
        // Customers
        await app(() => window.boreBillApp.switchTab('tab-customers')); await wait(500);
        await app(() => document.querySelector('#tab-customers .crm-card, #tab-customers [data-cust-id], #tab-customers .customer-card')?.click()); await wait(500);
        await look(`${width}px Customers › customer`);
        await closeAll();
        // Vehicles: rig list › Rig 1 › Add vehicle (form) › back
        await app(() => window.boreBillApp.openVehicles?.()); await wait(400);
        if (await overlays()) {
            await look(`${width}px Vehicles › rig list`);
            await app(() => document.querySelector('.un-rigcard')?.click()); await look(`${width}px Vehicles › Rig 1`);
            await app(() => [...document.querySelectorAll('.tt-overlay button')].find((b) => /Add vehicle/.test(b.textContent))?.click()); await look(`${width}px Vehicles › Add vehicle`);
            await app(() => { const r = document.querySelector('.tt-overlay:last-of-type input[type=radio]'); r?.click(); }); await look(`${width}px Vehicles › Add vehicle (type picked)`);
        }
        await closeAll();
        // Menu tiles, one level deeper inside each
        await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(500);
        const tiles = await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].map((b) => b.querySelector('strong, b, .mt-title')?.textContent.trim() || b.textContent.replace(/\s+/g, ' ').trim().split(' ').slice(0, 2).join(' ')));
        for (let i = 0; i < tiles.length; i++) {
            await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(200);
            await app((i) => document.querySelectorAll('#menuTiles .menu-tile')[i]?.click(), i);
            if (!(await overlays())) continue;
            await look(`${width}px Menu › ${tiles[i]}`);
            await crawl(`${width}px ${tiles[i]}`);
            await closeAll();
        }
    });
}
console.log(`popup titles: ${[...heads].join(' | ')}`);
console.log(`checked popups: ${seen.size} inner + menus/bill/customer at 3 widths`);
check('every popup: no button / box covered, overlapping or sticking out', all.length === 0, [...new Set(all)].slice(0, 60));
await finish();
