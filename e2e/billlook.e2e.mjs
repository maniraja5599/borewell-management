// Bill look (owner, 25 Dec 2026): 8 designs and 8 colours for the bill, smaller UPI part.
// Every design x every kind of bill x phone widths + the A4 page: nothing cut, nothing on top of another text,
// every amount the same as in Clean, the QR big enough to scan.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/billlook.e2e.mjs                           (in another)
import { startHarness, wait } from './harness.mjs';
import { computeBillTotals } from '../src/core/slabEngine.js';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('billlook');
const rates = { baseDrillingRate: 90, oldBoreRate: 40, pvc7Rate: 400, pvc10Rate: 700, boreBataRate: 2000, slabBufferFt: 5, gstPercentage: 18, slabRates: [] };
const base = { drillingType: 'new', docType: 'INVOICE', boreDia: '6.5"', totalDepth: 640, oldBoreDepth: 0, baseDrillingRate: 90, pvc7Length: 60, pvc10Length: 20, collarCapCost: 1500, transportSurveyCost: 0, customExtraAmount: 0, boreBataCost: 2000, discountAmount: 500, advancePaidAmount: 20000, gstEnabled: false, gstPercentage: 18, slabRates: [], extraItems: [] };
const bill = (s, gst) => { const x = { ...base, ...s }; return { ...x, ...computeBillTotals(rates, x, gst), docType: x.docType, drillingType: x.drillingType }; };
const gst = { supplierGstin: '33ABCDE1234F1Z7', supplierCode: '33', posCode: '33', posName: 'Tamil Nadu' };
const BILLS = {
    plain: { cust: 'Krishna', site: 'Rasipuram', snap: bill({}) },
    quote: { cust: 'Senthil', site: 'Paramathi', snap: bill({ docType: 'QUOTATION', advancePaidAmount: 0, discountAmount: 0 }) },
    rebore: { cust: 'Mani', site: 'Namakkal', snap: bill({ drillingType: 'repair', totalDepth: 700, oldBoreDepth: 400, pvc10Length: 0 }) },
    big: { cust: 'வெங்கடேஸ்வரா விவசாய கூட்டுறவு சங்கம்', site: 'Kumarapalayam Pallipalayam Tiruchengode Main Road', snap: { ...bill({ totalDepth: 1480, pvc7Length: 1200, collarCapCost: 125000, transportSurveyCost: 98500, discountAmount: 150000, advancePaidAmount: 1250000, gstEnabled: true, extraItems: [{ id: 'a', name: 'கேசிங் பைப் வெல்டிங் மற்றும் போக்குவரத்து', qty: 12, rate: 98765, amount: 1185180 }, { id: 'b', name: 'Submersible motor 7.5 HP with cable and starter', qty: 3, rate: 45500, amount: 136500 }] }, gst), customNote: 'Balance within ten days. Thank you for the work.' } }
};
await freshCompany();
await app((BILLS) => {
    const a = window.boreBillApp;
    Object.assign(a.brand, { companyName: 'Sri Example Borewells and Agro Services', tagline: 'Deep bores, honest rates', address: '12/4A, Main Road, Near Bus Stand, Example Town, Namakkal 637001', phones: '9000000001, 9000000002', upiId: '9000000001@ybl', upiName: 'S Kumar', gstNumber: '33ABCDE1234F1Z7' });
    a.saveToStorage('borebill_brand', a.brand); a.applyBrandToUI();
    a.history = Object.entries(BILLS).map(([k, b], i) => ({ id: k, billNo: `SM-${101 + i}`, billDate: `2026-12-2${5 - i}`, createdAt: `2026-12-2${5 - i}T05:00:00Z`, custName: b.cust, custPhone: '+91 9000000003', custLocation: b.site, payments: [], snapshot: b.snap }));
    a.saveToStorage('borebill_history', a.history);
}, BILLS);
await wait(300);

/** Texts cut or on top of each other, the lines of the bill, the size of the QR. a4 = the page of the PDF. */
const look = (id, a4) => app(async (id, a4) => {
    const a = window.boreBillApp;
    let paper = document.querySelector('#billDetailModalOverlay .saved-bill-paper') || document.querySelector('.saved-bill-paper');
    let host = null;
    if (a4) {
        const from = paper.querySelectorAll('canvas'); paper = paper.cloneNode(true);
        paper.querySelectorAll('canvas').forEach((x, i) => x.getContext('2d').drawImage(from[i], 0, 0));
        host = document.createElement('div'); host.className = 'pdf-a4-export-sheet'; host.style.cssText = 'position:fixed;left:0;top:0;z-index:-1'; host.append(paper); document.body.append(host);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    const box = paper.getBoundingClientRect(); const bad = []; const seen = [];
    const w = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT); let t;
    while ((t = w.nextNode())) {
        if (!t.textContent.trim() || t.parentElement.closest('.rsb-name')) continue; // our own name is drawn as a picture
        const r = document.createRange(); r.selectNodeContents(t);
        for (const q of r.getClientRects()) {
            if (q.width < 1) continue;
            if (q.left < box.left - 0.5 || q.right > box.right + 0.5) bad.push(`cut: ${t.textContent.trim().slice(0, 30)}`);
            for (const s of seen) if (s.t !== t && q.left < s.q.right - 1 && s.q.left < q.right - 1 && q.top + 4 < s.q.bottom && s.q.top + 4 < q.bottom) bad.push(`over: ${s.t.textContent.trim().slice(0, 20)} / ${t.textContent.trim().slice(0, 20)}`);
            seen.push({ t, q });
        }
    }
    // the Bill book and Full lines have lines between its columns: a heading stays inside its own
    if (paper.classList.contains('look-book') || paper.classList.contains('look-grid')) for (const c of paper.querySelectorAll('.slab-table-header > *')) { const r = document.createRange(); r.selectNodeContents(c); const q = r.getBoundingClientRect(), k = c.getBoundingClientRect(); if (q.left < k.left - 0.5 || q.right > k.right + 0.5) bad.push(`heading out of its column: ${c.textContent}`); }
    for (const e of paper.querySelectorAll('*')) if (e.children.length === 0 && !e.closest('.rsb-name') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && e.clientWidth) bad.push(`shortened: ${e.textContent.trim().slice(0, 30)}`);
    const qr = paper.querySelector('.receipt-footer canvas, .receipt-footer img[src^="data"]')?.getBoundingClientRect();
    const out = { bad: [...new Set(bad)], text: paper.textContent.replace(/\s+/g, ' ').trim(), qr: qr ? [Math.round(qr.width), Math.round(qr.height)] : null, cls: paper.className, w: Math.round(box.width) };
    host?.remove();
    return out;
}, id, a4);

const LOOKS = [['clean', ''], ['band', 'blue'], ['book', 'red'], ['soft', 'teal'], ['grid', 'navy'], ['letter', 'green'], ['modern', 'orange'], ['ink', 'black']];
const first = {};
await step('L1 every design, every kind of bill, 360 / 411 / 430 and A4', async () => {
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(200);
        for (const [l, c] of LOOKS) {
            const bad = []; const qrs = [];
            for (const id of Object.keys(BILLS)) {
                await app((l, c, id) => { const a = window.boreBillApp; a.brand.billLook = l; a.brand.billColor = c; a.applyBrandToUI(); a.openBillDetailModal(id); }, l, c, id); await wait(90);
                for (const a4 of w === 411 ? [false, true] : [false]) {
                    const r = await look(id, a4);
                    if (l === 'clean' && w === 360) first[id] = r.text;
                    if (r.text !== first[id]) bad.push(`${id}: another text than Clean`);
                    if (l !== 'clean' && !r.cls.includes(`look-${l}`)) bad.push(`${id}: no look`);
                    bad.push(...r.bad.map((x) => `${id}${a4 ? ' A4' : ''}: ${x}`)); if (id !== 'quote') qrs.push(r.qr);
                }
                if (w === 411 && (id === 'big' || id === 'plain')) { const h = await p.$('.saved-bill-paper'); await h.screenshot({ path: `${OUT}/billlook-${l}-${id}.png` }).catch(() => {}); }
                await app(() => window.boreBillApp.closeBillDetailModal()); await wait(30);
            }
            check(`L1 ${l} at ${w}px${w === 411 ? ' and A4' : ''}: nothing cut, nothing on another text, same lines and amounts as Clean`, bad.length === 0, bad.slice(0, 8));
            check(`L1a ${l} at ${w}px: QR 68 to 90 px, square`, qrs.length > 0 && qrs.every((q) => q && q[0] >= 68 && q[0] <= 90 && q[0] === q[1]), qrs);
        }
    }
});

await step('L2 the New Bill paper has the same look', async () => {
    const r = await app(() => { const a = window.boreBillApp; Object.assign(a.brand, { billLook: 'book', billColor: 'red' }); a.applyBrandToUI(); const c = document.getElementById('printableBillCard'); return { cls: c.classList.contains('look-book'), col: c.style.getPropertyValue('--bc-brand'), t: document.getElementById('rcptUpiTitle').textContent }; });
    check('L2 Bill book in red, "Scan to pay by UPI"', r.cls && r.col === '#b91c1c' && r.t === 'Scan to pay by UPI', r);
    const n = await app(() => { const a = window.boreBillApp; const keep = a.brand.upiId; a.brand.upiId = '9000000001'; a.applyBrandToUI(); const t = document.getElementById('rcptUpiTitle').textContent; a.brand.upiId = keep; a.applyBrandToUI(); return t; });
    check('L2a only a number: "UPI / GPay", no word about a QR', n === 'UPI / GPay', n);
});

await step('L3 Menu, Bill look: a tap shows it, Save keeps it, the bills keep their amounts', async () => {
    const before = await app(() => { const a = window.boreBillApp; Object.assign(a.brand, { billLook: '', billColor: '' }); a.applyBrandToUI(); a.switchTab('tab-brand'); return localStorage.getItem('borebill_history'); }); await wait(300);
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 800, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(200);
        if (w === 360) { await app(() => [...document.querySelectorAll('.menu-tile')].find((x) => /Bill look/.test(x.innerText)).click()); await wait(600); }
        const bad = await popupProblems(`bill look ${w}`);
        const f = await app(() => { const v = document.querySelector('.bl-view'), k = document.querySelector('.bl-paper').getBoundingClientRect(), s = document.querySelector('.bl-pick').getBoundingClientRect(); return { fits: k.width <= v.clientWidth, seen: s.bottom <= innerHeight + 1, tap: [...document.querySelectorAll('.bl-pick button')].every((b) => b.getBoundingClientRect().height >= 40), one: [...document.querySelectorAll('.bl-looks button')].every((b) => b.scrollWidth <= b.clientWidth + 1) }; });
        check(`L3 ${w}px: bill fits, the designs and colours are in sight, easy to tap`, bad.length === 0 && f.fits && f.seen && f.tap && f.one, { bad, f });
    }
    const on = () => app(() => ({ look: document.querySelector('.bl-looks .is-on')?.dataset.key, color: document.querySelector('.bl-colors .is-on')?.dataset.key, cls: document.querySelector('.bl-paper .bill-receipt-card').className }));
    const a = await on();
    check('L3a starts at Clean, Green', a.look === 'clean' && a.color === 'green', a);
    await p.click('.bl-looks [data-key=band]'); await p.click('.bl-colors [data-key=navy]'); await wait(150);
    const b = await on();
    check('L3b tap: Colour head in Navy, nothing saved yet', b.look === 'band' && b.color === 'navy' && b.cls.includes('look-band') && !(await app(() => window.boreBillApp.brand.billLook)), b);
    await p.screenshot({ path: `${OUT}/billlook-page.png` });
    await app(() => [...document.querySelectorAll('.tt-sheet button')].find((x) => /Save/.test(x.textContent)).click()); await wait(500);
    const s = await app(() => ({ open: !!document.querySelector('.bl-sheet'), saved: JSON.parse(localStorage.getItem('borebill_brand')), hist: localStorage.getItem('borebill_history'), tile: [...document.querySelectorAll('.menu-tile')].find((x) => /Bill look/.test(x.innerText)).innerText.replace(/\s+/g, ' ') }));
    check('L3c Save: closed, kept in the company details, the tile says it', !s.open && s.saved.billLook === 'band' && s.saved.billColor === 'navy' && /Colour head · Navy/.test(s.tile), { ...s, hist: undefined, saved: [s.saved.billLook, s.saved.billColor] });
    check('L3d the saved bills themselves did not change by one letter', s.hist === before);
    await p.reload({ waitUntil: 'load' }); await wait(1500);
    const r = await app(() => document.getElementById('printableBillCard').classList.contains('look-band'));
    check('L3e still there after closing the app', r);
});
await step('L4 the plan is paid: our number is not on the bill', async () => {
    const foot = () => app(() => { const a = document.getElementById('rcptDrillrigLink'); return { cta: getComputedStyle(a.querySelector('.rsb-cta')).display, made: getComputedStyle(a.querySelector('.rsb-made')).display, href: a.href, say: a.getAttribute('aria-label') }; });
    const be = async (bought) => {
        await app((v) => localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role: 'owner', perms: {}, rigs: [{ id: 'r1', name: 'Rig 1', active: true, trial_ends_at: '2027-03-31T18:29:59Z', paid_until: '2028-03-31T18:29:59Z', bought: v }], companies: [], invites: [], currentRigId: 'r1', updatedAt: Date.now() })), bought);
        await p.reload({ waitUntil: 'load' }); await wait(1500);
        return foot();
    };
    const no = await be(false); const yes = await be(true);
    check('L4a free days only: the number is there, WhatsApp opens', no.cta !== 'none' && no.href.startsWith('https://wa.me/918300030123') && /83000 30123/.test(no.say), no);
    check('L4b paid: only Made with DrillRig, no number in the link or its name', yes.cta === 'none' && yes.made !== 'none' && yes.href === 'https://drillrig.in/' && !/83000/.test(yes.say), yes);
});
await finish();
