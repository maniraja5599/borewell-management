// The UPI QR on every screen and in every copy of the bill (owner, 24 Dec 2026: "the QR does not come on a computer").
// The live bill on the right of a computer was a copy with an empty box where the QR should be.
import fs from 'node:fs';
import QRCode from 'qrcode';
import { startHarness, wait } from './harness.mjs';
const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('upiqr');
const LINK = 'upi://pay?pa=9876543210@ybl&pn=S%20Kumar&cu=INR';
const want = QRCode.create(LINK, { errorCorrectionLevel: 'M' }).modules;
const M = want.size, squares = [...want.data].map((v) => (v ? 1 : 0)).join('');
/** Every square of the QR drawn in this canvas, read from its middle ('' = nothing drawn). */
const read = (sel, at = 'last') => app((sel, at, M) => {
    const all = [...document.querySelectorAll(sel)]; const c = at === 'last' ? all.pop() : all[0];
    if (!c || !c.width) return { why: 'no canvas' };
    const r = c.getBoundingClientRect(); const x = c.getContext('2d'); const s = c.width / (M + 4); let t = '';
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const d = x.getImageData(Math.floor((i + 2.5) * s), Math.floor((j + 2.5) * s), 1, 1).data; t += d[3] && d[0] < 128 ? 1 : 0; }
    return { t, w: Math.round(r.width), h: Math.round(r.height), seen: c.checkVisibility() };
}, sel, at, M);
const ok = (r) => r.t === squares && r.seen && r.w >= 40 && Math.abs(r.w - r.h) <= 1;
const why = (r) => ({ ...r, t: r.t === squares ? 'right' : r.t?.includes('1') ? 'another QR' : 'empty' });
const SIZES = [['phone', 411, 860, true], ['small phone', 360, 700, true], ['tablet', 820, 1100, true], ['computer', 1366, 768, false], ['big computer', 1920, 1080, false]];

const only = process.env.QR_SIZE;
for (const [name, width, height, touch] of SIZES.filter((x) => !only || String(x[1]) === only)) {
    await step(name, async () => {
        await p.setViewport({ width, height, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch });
        await freshCompany();
        await app(() => { const a = window.boreBillApp; a.brand.upiId = ''; a.brand.upiName = ''; a.saveToStorage('borebill_brand', a.brand); a.applyBrandToUI(); a.switchTab('tab-brand'); a.switchSettingsView('set-view-company'); }); await wait(300);
        await p.locator('.cp-row[data-row="upi"]').click(); await wait(500);
        await p.click('#upiqId'); await p.keyboard.type('9876543210@ybl'); await p.click('#upiqName'); await p.keyboard.type('S Kumar'); await wait(200);
        const a = await read('.uq-card:not([hidden]) .uq-canvas');
        check(`${name}: the QR comes in the popup while typing`, ok(a), why(a));
        const bad = await popupProblems(name); check(`${name}: popup, nothing on top of anything`, !bad.length, bad);
        await p.screenshot({ path: `${OUT}/popup-${width}.png` });
        await p.locator('.tt-head-save').click(); await wait(400);
        await app(() => window.boreBillApp.switchTab('tab-bill')); await wait(300);
        await app(() => (document.getElementById('headerAddCustPopupBtn') || document.getElementById('pickerAddCustPopupBtn')).click()); await wait(400);
        await app(() => { const s = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }; s('crmCustName', 'Krishna'); s('crmCustPhone', '9876543210'); s('crmCustVillage', 'Rasipuram'); document.getElementById('saveCrmCustomerBtn').click(); }); await wait(600);
        await app(() => { const s = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }; s('totalDepth', '400'); }); await wait(600);
        if (width >= 1200) {
            const live = await read('#deskBillPanel .rcpt-qr-canvas');
            check(`${name}: Live bill on the right has the QR`, ok(live), why(live));
            await app(() => document.querySelector('#deskBillPanel .rcpt-qr-canvas').scrollIntoView({ block: 'center' })); await wait(200);
            await p.screenshot({ path: `${OUT}/live-${width}.png` });
        }
        await app(() => document.getElementById('openBillPreviewBtn').click()); await wait(900);
        await app(() => document.getElementById('rcptUpiQrCanvas').scrollIntoView({ block: 'center' })); await wait(300);
        const b = await read('#rcptUpiQrCanvas');
        check(`${name}: the bill preview has the QR`, ok(b), why(b));
        await p.screenshot({ path: `${OUT}/bill-${width}.png` });
        // The picture and the PDF: what the picture maker is given, and the picture itself.
        await app(() => { window.__pics = []; const draw = window.html2canvas; window.html2canvas = async (n, o) => { const c = n.querySelector('canvas'); const x = document.createElement('canvas'); x.width = c.width; x.height = c.height; x.className = 'seen-qr'; x.style.cssText = 'position:fixed;left:0;top:0;width:88px;height:88px'; x.getContext('2d').drawImage(c, 0, 0); document.body.append(x); const r = await draw(n, o); window.__pics.push(r.toDataURL('image/png')); return r; }; });
        await app(() => { window.boreBillApp.exportBillAsImage({ share: false }); });
        for (let i = 0; i < 60 && !(await app(() => window.__pics.length)); i++) await wait(150);
        const s = await read('.seen-qr'); check(`${name}: the picture of the bill has the QR`, ok(s), why(s));
        const png = await app(() => window.__pics[0]); if (png) fs.writeFileSync(`${OUT}/picture-${width}.png`, Buffer.from(png.split(',')[1], 'base64'));
        // Saved, and opened again from Bills.
        await app(() => document.getElementById('saveBillHistoryBtn').click()); await wait(900);
        await app(() => { const a = window.boreBillApp; document.querySelectorAll('.seen-qr').forEach((c) => c.remove()); a.switchTab('tab-history'); a.openBillDetailModal(a.history[0].id); }); await wait(900);
        const o = await app(() => { const all = [...document.querySelectorAll('canvas')].filter((c) => c.checkVisibility()); all.forEach((c) => c.classList.remove('open-qr')); all.pop()?.classList.add('open-qr'); document.querySelector('.open-qr')?.scrollIntoView({ block: 'center' }); return Boolean(document.querySelector('.open-qr')); }); await wait(200);
        const v = o ? await read('.open-qr') : { why: 'no QR on screen' }; check(`${name}: the saved bill has the QR`, ok(v), why(v));
        await p.screenshot({ path: `${OUT}/saved-${width}.png` });
    });
}
await finish();
