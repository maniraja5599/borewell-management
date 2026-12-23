// Pictures, PDFs and sharing (audit, 23 Dec 2026): a bill PDF copied the whole app each time (7 s on a fast
// computer, a minute on a small phone), a refused Share list showed nothing, the GST Excel text was wrong on
// Android, and the bill's last line had two logos.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/paper.e2e.mjs                               (in another)
import { startHarness, wait } from './harness.mjs';
import { RIGS, accessOf, lists, seed, dayBefore } from './tenrigs-data.mjs';
import { computeBillTotals } from '../src/core/slabEngine.js';

const { p, check, app, step, freshCompany, finish, openTile, closeSheets, topSheet } = await startHarness('paper', { android: true });
const T = dayBefore(0);
const rates = { baseDrillingRate: 90, oldBoreRate: 40, pvc7Rate: 400, pvc10Rate: 700, boreBataRate: 2000, slabBufferFt: 5, gstPercentage: 18, slabRates: [] };
const snap = (o, gst = null) => computeBillTotals(rates, { drillingType: 'new', docType: 'INVOICE', boreDia: '6.5"', totalDepth: 600, oldBoreDepth: 0, baseDrillingRate: 90, pvc7Length: 60, pvc10Length: 20, collarCapCost: 1500, transportSurveyCost: 0, customExtraAmount: 0, customNote: '', discountAmount: 0, advancePaidAmount: 20000, gstEnabled: false, extraItems: [], ...o }, gst);
const data = lists();
data.bills = data.bills.map((b, i) => ({ ...b, snapshot: snap({ totalDepth: 600 + i * 10 }) }));
data.bills.push({ ...data.bills[0], id: 'gst1', billNo: 'SM-900', billDate: T, snapshot: snap({ gstEnabled: true }, { supplierGstin: '33ABCDE1234F1Z7', supplierCode: '33', posCode: '33', posName: 'Tamil Nadu' }) });
const share = (how) => app((how) => {
    window.__shared = []; window.__saved = [];
    navigator.canShare = () => true;
    navigator.share = async (d) => { window.__shared.push(d.files[0].name); if (how !== 'ok') throw new DOMException('x', how); };
    if (!window.__clicks) { window.__clicks = 1; const go = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function click() { if (this.download) window.__saved.push(this.download); else go.call(this); }; }
}, how);
const did = () => app(() => ({ shared: window.__shared.length, saved: window.__saved }));
const until = async (fn, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await app(fn)) return true; await wait(80); } return false; };

await freshCompany();
await app(() => { const a = window.boreBillApp; a.brand.gstNumber = '33ABCDE1234F1Z7'; a.saveToStorage('borebill_brand', a.brand); });
await seed(p, app, data, accessOf('owner', RIGS), wait);
// What the picture maker is asked to copy: how many of the page's elements, and is the picture a real one.
await app(() => {
    const draw = window.html2canvas; window.__shots = [];
    window.html2canvas = async (node, o) => {
        const all = [...document.querySelectorAll('*')]; const kept = o?.ignoreElements ? all.filter((e) => !o.ignoreElements(e)).length : all.length;
        const c = await draw(node, o); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let dark = 0;
        for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] < 300) dark++;
        window.__shots.push({ all: all.length, kept, paper: node.querySelectorAll('*').length, w: c.width, h: c.height, dark: dark / (d.length / 16) }); return c;
    };
});
const shot = async () => { await until(() => window.__shots.length > 0); return app(() => window.__shots.splice(0)[0] || null); };
const good = (s) => Boolean(s) && s.all > 3000 && s.kept < s.paper + 200 && s.dark > 0.005 && s.w > 600 && s.h > 600;

await step('a saved bill as PDF', async () => {
    await share('ok');
    await app(() => window.boreBillApp.openBillDetailModal('b5')); await wait(500);
    await app(() => document.getElementById('bdmFootPdfBtn').click());
    const s = await shot();
    check('P1 the PDF copies only the bill paper, not the whole app', good(s), s);
    const line = await app(() => { const m = document.querySelector('#printableBillCard .rsb-made'); return m ? { pics: m.querySelectorAll('img,svg').length, text: m.innerText.trim(), alt: m.querySelector('img')?.getAttribute('src') || '' } : null; });
    check('P2 last line of the bill: "Made with" and one logo', line?.pics === 1 && /^Made with/.test(line.text) && !/icon\.svg/.test(line.alt), line);
    await app(() => history.back()); await wait(300);
});
await step('a bill as a picture', async () => {
    await share('NotAllowedError'); // the phone waited too long, or does not share this file
    await app(() => { window.boreBillApp.loadBillFromHistory('b5', true, false); }); await wait(500);
    await app(() => { window.boreBillApp.exportBillAsImage({ share: true }); });
    const s = await shot(); await until(() => window.__saved.length > 0); const d = await did();
    check('P3 the picture copies only the paper; not shared = saved, never nothing', good(s) && d.shared === 1 && /\.png$/.test(d.saved[0] || ''), { s, d });
    await app(() => { window.boreBillApp.exitSavedBillMode?.(true); }); await wait(200);
});
await step('month report and staff account', async () => {
    for (const [how, saved] of [['NotAllowedError', 1], ['AbortError', 0]]) {
        await share(how);
        await openTile('Work log');
        await app(() => [...document.querySelectorAll('.tt-overlay button')].find((b) => /Month report/.test(b.textContent)).click()); await wait(700);
        await app(() => [...[...document.querySelectorAll('.tt-overlay')].at(-1).querySelectorAll('button')].find((b) => /Picture/.test(b.textContent)).click());
        const s = await shot(); await until(() => window.__shared.length > 0); await wait(200); const d = await did();
        check(`P4 month report picture, Share list ${saved ? 'refused = saved' : 'closed by the person = nothing saved'}`, good(s) && d.shared === 1 && d.saved.length === saved, { s, d });
        await closeSheets();
    }
    await share('NotAllowedError');
    await openTile('Staff');
    await app(() => [...document.querySelectorAll('.tt-overlay button')].filter((b) => b.getClientRects().length).find((b) => /OP-\d/.test(b.textContent)).click()); await wait(600);
    await app(() => [...[...document.querySelectorAll('.tt-overlay')].at(-1).querySelectorAll('button')].find((b) => /Share/.test(b.textContent)).click());
    const s = await shot(); await until(() => window.__saved.length > 0); const d = await did();
    check('P5 staff account picture: refused = saved', s?.kept < s?.paper + 200 && s?.dark > 0.002 && d.saved.length === 1, { s, d });
    await closeSheets();
});
await step('GST files', async () => {
    const hint = () => app(() => document.querySelector('.gd-hint')?.textContent || '');
    const go = async (type) => { await app((t) => document.querySelector(`.gd-type[data-k="${t}"]`).click(), type); await wait(120); const h = await hint(); await app(() => document.querySelector('.gd-go').click()); return h; };
    await app(() => { window.boreBillApp.openReport('gst'); }); await wait(500);
    await share('NotAllowedError'); // Android Chrome says it can share an Excel file, then refuses it
    const h1 = await go('xlsx'); await until(() => window.__saved.length > 0); await wait(200); const d1 = await did(); const t1 = await topSheet();
    check('P6 GST Excel on Android: says it is saved in Downloads, and to attach it', /saved in Downloads/.test(h1) && /\.xlsx$/.test(d1.saved[0] || '') && /Saved DrillRig-GST-.*\.xlsx in Downloads\. Attach it in WhatsApp/.test(t1), { h1, d1, t1: t1.slice(-160) });
    await share('ok');
    const h2 = await go('pdf'); await until(() => window.__shared.length > 0, 15000); await wait(200); const d2 = await did();
    check('P7 GST PDF: choose WhatsApp on the next screen; shared, not saved', /choose WhatsApp on the next screen/.test(h2) && d2.shared === 1 && d2.saved.length === 0, { h2, d2 });
    await closeSheets();
});
await finish();
