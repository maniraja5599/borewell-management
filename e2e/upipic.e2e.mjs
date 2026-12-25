// UPI QR from a picture of the owner's own QR, from only a number, and the reminder (owner, 25 Dec 2026, boards 17 to 20).
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/upipic.e2e.mjs                             (in another)
import fs from 'node:fs';
import QRCode from 'qrcode';
import { startHarness, wait } from './harness.mjs';
const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('upipic');
const LINK = 'upi://pay?pa=skumar@okaxis&pn=S%20Kumar&mc=0000&mode=02';
const png = (t, o = {}) => QRCode.toDataURL(t, { errorCorrectionLevel: 'H', margin: 2, scale: 10, ...o });

/** A picture as phones make them: background, the QR somewhere on it, turned a little, noise, a logo in the middle. */
async function picture(name, { w = 1080, h = 2340, bg = '#ffffff', at = [190, 700], size = 700, turn = 0, noise = 0, logo = false, type = 'image/png', link = LINK, dark = false } = {}) {
    const src = link ? await png(link, dark ? { color: { dark: '#ffffff', light: '#111111' } } : {}) : '';
    const d = await app(async (o) => {
        const c = document.createElement('canvas'); c.width = o.w; c.height = o.h; const x = c.getContext('2d');
        x.fillStyle = o.bg; x.fillRect(0, 0, o.w, o.h); x.fillStyle = '#3b82f6'; x.fillRect(0, 0, o.w, o.h * 0.08); x.fillStyle = '#888'; x.font = `${Math.round(o.w / 22)}px sans-serif`; x.fillText('S Kumar', o.w * 0.4, o.h * 0.2); x.fillText('Scan to pay with any UPI app', o.w * 0.2, o.h * 0.75);
        if (o.src) {
            const i = new Image(); await new Promise((r) => { i.onload = r; i.src = o.src; });
            x.save(); x.translate(o.at[0] + o.size / 2, o.at[1] + o.size / 2); x.rotate(o.turn * Math.PI / 180); x.imageSmoothingEnabled = true; x.drawImage(i, -o.size / 2, -o.size / 2, o.size, o.size);
            if (o.logo) { x.fillStyle = '#fff'; x.fillRect(-o.size * 0.09, -o.size * 0.09, o.size * 0.18, o.size * 0.18); x.fillStyle = '#5f259f'; x.beginPath(); x.arc(0, 0, o.size * 0.07, 0, 7); x.fill(); }
            x.restore();
        }
        if (o.noise) { const im = x.getImageData(0, 0, o.w, o.h); let r = 7; for (let k = 0; k < im.data.length; k += 4) { r = (r * 16807) % 2147483647; const n = (r / 2147483647 - 0.5) * o.noise; im.data[k] += n; im.data[k + 1] += n; im.data[k + 2] += n; } x.putImageData(im, 0, 0); }
        return c.toDataURL(o.type, 0.7);
    }, { w, h, bg, at, size, turn, noise, logo, type, src });
    const f = `${OUT}/${name}.${type.endsWith('png') ? 'png' : 'jpg'}`; fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); return f;
}
const view = () => app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); if (!s) return { open: false }; const on = (q) => { const e = s.querySelector(q); return Boolean(e && e.checkVisibility()); }; return { open: true, found: on('.uq-found'), pick: on('.uq-choose'), num: on('.uq-num'), name: s.querySelector('.uq-name')?.textContent, id: s.querySelector('.uq-found .uq-under')?.textContent, say: s.querySelector('.tt-msg:not([hidden])')?.textContent.trim() || '', dirty: Boolean(s.querySelector('.tt-dirty:not([hidden])')) }; });
const saved = () => app(() => { const b = JSON.parse(localStorage.getItem('borebill_brand') || '{}'); return [b.upiId || '', b.upiName || '']; });
const setUpi = (id, name = '') => app((id, name) => { const a = window.boreBillApp; for (let i = 0; i < 4 && document.querySelector('.tt-overlay'); i++) { [...document.querySelectorAll('.tt-overlay')].pop().querySelector('.is-close').click(); document.querySelector('.unsaved-discard')?.click(); } a.brand.upiId = id; a.brand.upiName = name; a.saveToStorage('borebill_brand', a.brand); a.applyBrandToUI(); window.dispatchEvent(new Event('drillrig:upi-changed')); }, id, name);
const open = async () => { await app(() => window.boreBillApp.openCompanyPart('upi')); await wait(300); };
const give = async (f, sel = '.uq-file') => { const box = await p.$(`.tt-sheet ${sel}`); await box.uploadFile(f); for (let i = 0; i < 80; i++) { await wait(100); const v = await view(); if (v.found || (v.say && !/^Reading/.test(v.say))) return v; } return view(); };
const button = (re) => app((re) => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); const b = [...s.querySelectorAll('button')].find((x) => x.checkVisibility() && new RegExp(re).test(x.textContent)); b?.click(); return Boolean(b); }, re);

await p.setViewport({ width: 411, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await freshCompany();

await step('P1 pictures people really have', async () => {
    const good = [
        ['screenshot with a logo in the middle', { logo: true }], ['dark screenshot', { bg: '#111111', dark: true }],
        ['photo of a board, turned, grainy, JPG', { w: 3000, h: 4000, at: [900, 1300], size: 1100, turn: 7, noise: 60, type: 'image/jpeg', bg: '#d6d3c8' }],
        ['a small QR on a big photo', { w: 3000, h: 4000, at: [1700, 2600], size: 420, noise: 25, type: 'image/jpeg', bg: '#e7e5e4' }], ['a small picture from WhatsApp', { w: 480, h: 640, at: [110, 170], size: 250, type: 'image/jpeg' }]
    ];
    for (const [n, o] of good) {
        await setUpi(''); await open();
        const v = await give(await picture(n.replace(/\W+/g, '-'), o));
        check(`P1 ${n}: found`, v.found && v.name === 'S Kumar' && v.id === 'skumar@okaxis' && !v.pick, v);
    }
    const probs = []; for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 800, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(200); probs.push(...await popupProblems(`found ${w}`)); }
    check('P1a found page clean at 360, 411, 430', !probs.length, probs);
    await p.setViewport({ width: 411, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(150);
    await p.screenshot({ path: `${OUT}/found.png` });
    check('P1b nothing saved before Yes, and closing would ask', (await saved())[0] === '' && (await view()).dirty, [await saved(), await view()]);
    await button('^Yes, put it on my bills'); await wait(400);
    check('P1c Yes: saved, closed, the bill draws its own QR; the picture is kept nowhere', JSON.stringify(await saved()) === '["skumar@okaxis","S Kumar"]' && !(await view()).open && await app(() => document.getElementById('rcptUpiQrCanvas').width > 50 && !Object.keys(localStorage).some((k) => (localStorage.getItem(k) || '').includes('data:image'))), await saved());
});
await step('P2 pictures that do not help', async () => {
    await setUpi(''); await open();
    const v1 = await give(await picture('no-qr', { link: '' }));
    check('P2 no QR: says so, stays on the page', !v1.found && v1.pick && /No QR found/.test(v1.say), v1);
    const v2 = await give(await picture('website', { link: 'https://drillrig.in' }));
    check('P2a a QR of a website: not a UPI QR', !v2.found && /not a UPI QR/.test(v2.say), v2);
    const bad = `${OUT}/broken.png`; fs.writeFileSync(bad, 'not a picture');
    const v3 = await give(bad); check('P2b a broken file: does not open', !v3.found && /does not open/.test(v3.say), v3);
    const v4 = await give(await picture('after', { logo: true }), '.uq-cam'); check('P2c then a good one from the camera works', v4.found && v4.say === '', v4);
    check('P2d Choose another picture is there', await app(() => [...document.querySelectorAll('.uq-found button')].some((b) => /Choose another picture/.test(b.textContent))));
});
await step('P3 only a number: which app?', async () => {
    await setUpi('+91 98765 43210', 'S Kumar'); await open();
    const v = await view(); const t = await app(() => document.querySelector('.uq-num').parentElement.innerText);
    check('P3 PhonePe first: 9876543210@ybl to try', v.num && /is only a number/.test(t) && /9876543210@ybl/.test(t) && /Does your name show/.test(t), t);
    const probs = []; for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 800, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(200); probs.push(...await popupProblems(`number ${w}`)); }
    check('P3a clean at 360, 411, 430', !probs.length, probs);
    await p.setViewport({ width: 411, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(150);
    await p.screenshot({ path: `${OUT}/number.png` });
    for (const [k, w] of [['Paytm', 'Paytm'], ['GPay', 'GPay']]) {
        await app((k) => [...document.querySelectorAll('.uq-num label')].find((l) => l.textContent.trim() === k).click(), k); await wait(150);
        const s = await app(() => document.querySelector('.uq-num').parentElement.innerText);
        check(`P3b ${k}: no guess, take the screenshot`, new RegExp(`${w}: open the app`).test(s) && !/@/.test(s), s);
    }
    await app(() => document.querySelector('.tt-head-save').click()); await wait(200);
    check('P3c Save does not keep a number as if it were fine', (await view()).open && /only a mobile number/.test((await view()).say), await view());
    await app(() => [...document.querySelectorAll('.uq-num label')].find((l) => l.textContent.trim() === 'PhonePe').click()); await wait(150);
    await button('^Yes, my name shows'); await wait(400);
    check('P3d Yes: the full ID is saved', (await saved())[0] === '9876543210@ybl' && !(await view()).open, await saved());
});
await step('P4 the reminder under To do', async () => {
    const row = () => app(() => { const r = [...document.querySelectorAll('.nt-sheet .nr-row')].find((x) => /UPI QR on your bill is missing/.test(x.textContent)); return r ? r.innerText.replace(/\s+/g, ' ') : ''; });
    const bell = async () => { await app(() => window.boreBillApp.openNotifications()); await wait(500); };
    await setUpi('9876543210'); await wait(200); await bell();
    check('P4 a row under To do', /Fix it in 1 minute/.test(await row()), await row());
    await p.screenshot({ path: `${OUT}/todo.png` });
    await app(() => [...document.querySelectorAll('.nt-sheet .nr-row')].find((x) => /UPI QR/.test(x.textContent)).click()); await wait(500);
    check('P4a small popup with Later and Fix it', await button('^Fix it$')); await wait(500);
    check('P4b Fix it opens the page', (await view()).num, await view());
    await setUpi('9876543210@ybl'); await wait(300); await app(() => document.querySelectorAll('.tt-overlay .is-close').forEach((b) => b.click())); await wait(300); await bell();
    check('P4c a right ID: the row is gone', (await row()) === '', await row());
    await app(() => document.querySelectorAll('.tt-overlay .is-close').forEach((b) => b.click())); await setUpi('9876543210'); await wait(300); await bell();
    await app(() => [...document.querySelectorAll('.nt-sheet .nr-row')].find((x) => /UPI QR/.test(x.textContent)).click()); await wait(400); await button('^Later$'); await wait(400);
    await p.reload({ waitUntil: 'load' }); await wait(1800); await bell();
    check('P4d Later: gone for good, after a reload too', (await row()) === '', await row());
});
await step('P5 typing still works, nothing jumps', async () => {
    await setUpi(''); await app(() => document.querySelectorAll('.tt-overlay .is-close').forEach((b) => b.click())); await wait(200); await open(); await p.screenshot({ path: `${OUT}/start.png` });
    await p.click('#upiqId'); const y = () => app(() => { const s = document.querySelector('.tt-sheet .tt-body'); return Math.round(document.getElementById('upiqId').getBoundingClientRect().top + s.scrollTop); });
    const y0 = await y(); const ys = []; for (const c of '9876543210@ybl') { await p.keyboard.type(c); ys.push(await y()); }
    check('P5 the box stays where it is while typing', ys.every((v) => Math.abs(v - y0) <= 1) || new Set(ys).size === 1, { y0, ys });
    await app(() => document.querySelector('.tt-head-save').click()); await wait(400);
    check('P5a saved', (await saved())[0] === '9876543210@ybl', await saved());
});
await finish();
