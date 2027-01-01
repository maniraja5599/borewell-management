// The app finds problems that give no error (owner, 25 Dec 2026; src/cloud/appHealth.js). They wait on the phone
// (drillrig_errors_wait) and go to the super admin's "App errors" after sign-in.
import { startHarness, wait } from './harness.mjs';
const { p, app, freshCompany, finish, check } = await startHarness('health');
await p.setViewport({ width: 411, height: 891, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await freshCompany();
const list = () => app(() => JSON.parse(localStorage.getItem('drillrig_errors_wait') || '[]').map((e) => `${e.page}: ${e.message}`));
check('a normal open notes nothing', !(await list()).some((x) => /closed|stuck|Popup|wider|missing/.test(x)), await list());
// Left the normal way and swiped away at once: Chrome forgets that the mark was taken away. No alarm then.
const lost = await p.evaluateOnNewDocument(() => localStorage.setItem('drillrig_open_beat', JSON.stringify({ t: Date.now() - 20000, page: 'brand' })));
await p.reload({ waitUntil: 'networkidle0' });
check('the time of leaving is kept where Chrome does not lose it', await app(() => new Promise((r) => { const o = indexedDB.open('drillrig-left', 1); o.onsuccess = () => { const g = o.result.transaction('s').objectStore('s').get('left'); g.onsuccess = () => r(Date.now() - g.result < 15000); }; })));
await wait(14000);
check('closed by the person: no alarm', !(await list()).some((x) => /closed by itself/.test(x)), await list());
await p.removeScriptToEvaluateOnNewDocument(lost.identifier);
// Recents on Android: the focus goes at once, "hidden" comes a second later. Swiped away in between = closed by the person (27 Dec 2026).
const rec = await app(() => {
    const mark = () => !!localStorage.getItem('drillrig_open_beat'); const real = document.hasFocus; const was = mark();
    document.hasFocus = () => false; window.dispatchEvent(new Event('blur')); const gone = !mark();
    document.hasFocus = () => true; window.dispatchEvent(new Event('blur')); window.dispatchEvent(new Event('focus')); const back = mark();
    window.dispatchEvent(new Event('blur')); const still = mark(); // a tap into the Google button: the page keeps the focus
    document.hasFocus = real; return { was, gone, back, still };
});
check('Recents: the mark goes with the focus, comes back with it, and stays when only a box inside takes it', rec.was && rec.gone && rec.back && rec.still, rec);
await app(() => localStorage.setItem('drillrig_open_beat', JSON.stringify({ t: Date.now(), page: 'brand' })));
await p.evaluateOnNewDocument(() => { if (!localStorage.getItem('drillrig_open_beat')) localStorage.setItem('drillrig_open_beat', JSON.stringify({ t: Date.now(), page: 'brand' })); });
await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
await app(() => { const i = new Image(); i.src = '/no-such-picture-12345678.png'; document.body.append(i); }); // 404 or the app page itself (preview)
await app(() => new Promise((r) => { setTimeout(() => { const t = performance.now(); while (performance.now() - t < 3300); setTimeout(r, 50); }, 10); }));
await wait(2000);
check('a stuck screen is noted once the page moves again', (await list()).some((x) => /stuck for 3 to 8/.test(x)), await list());
await app(() => window.boreBillApp.openHelp()); await wait(500);
await app(() => { const o = document.querySelector('.tm-overlay'); o.style.setProperty('bottom', '55vh', 'important'); });
await wait(14500);
const l = await list();
check('closed by itself, with the page where it was', l.includes('brand: App closed by itself'), l);
check('a stuck screen', l.some((x) => /Screen was stuck for 3 to 8 seconds/.test(x)), l);
check('a popup with the page bright below it', l.some((x) => /Popup: the page shows bright/.test(x)), l);
check('each one once', new Set(l).size === l.length, l);
// An error the app caught and only wrote to the browser's list; one told twice counts once; each with its time and the last button (1 Jan 2027).
{
    const had = await app(() => localStorage.getItem('drillrig_errors_wait'));
    await app(() => { localStorage.removeItem('drillrig_errors_wait'); console.warn('[pnl]', new TypeError('x is not a function')); console.warn('only words'); const e = new Error('told in better words'); console.warn('Save failed:', e); setTimeout(() => dispatchEvent(new ErrorEvent('error', { error: e, message: e.message, filename: `${location.origin}/a.js` })), 0); });
    await wait(300);
    const w = await app(() => JSON.parse(localStorage.getItem('drillrig_errors_wait') || '[]'));
    check('a caught error is on the list with the name of its part', w.some((x) => x.message === 'caught pnl: TypeError: x is not a function' && x.times === 1), w);
    check('one error through two hands is one line', w.length === 2 && w.filter((x) => /better words/.test(x.message)).length === 1, w);
    check('the time and the page of each', w.every((x) => Math.abs(Date.now() - x.seen[0].t) < 5000 && x.seen[0].p), w);
    await app((x) => localStorage.setItem('drillrig_errors_wait', x || '[]'), had);
}
// The last steps and the phone go with every error; a button that does nothing is found by itself (31 Dec 2026).
const full = () => app(() => JSON.parse(localStorage.getItem('drillrig_errors_wait') || '[]'));
{
    const e = (await full()).find((x) => /closed by itself/.test(x.message));
    check('every error carries the phone: signal, opened how, number of bills', e && typeof e.env.bills === 'number' && e.env.as === 'browser' && 'net' in e.env, e);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(1500);
    await app(() => { document.querySelectorAll('.tm-overlay').forEach((o) => o.remove()); for (const id of ['deadBtn', 'liveBtn', 'typeBtn']) { const b = document.createElement('button'); b.id = id; b.textContent = 'Raju 9842700001'; b.style.cssText = 'position:fixed;z-index:99999;top:0;left:0;width:9px;height:9px'; document.body.append(b); }
        document.getElementById('liveBtn').onclick = () => { document.body.append(document.createElement('i')); }; const i = document.createElement('input'); i.id = 'typeIn'; document.body.append(i); document.getElementById('typeBtn').onclick = () => { i.value = `${i.value}1`; }; });
    for (const id of ['liveBtn', 'typeBtn', 'deadBtn']) { for (let k = 0; k < 3; k += 1) { await app((x) => document.getElementById(x).click(), id); await wait(350); } await wait(3300); }
    const dead = (await full()).filter((x) => /did nothing/.test(x.message));
    check('a button tapped three times that does nothing; not one that adds something or types', dead.length === 1 && dead[0].message === 'Button did nothing: deadBtn', dead);
    check('its last steps: page and button names, no words of the button', dead[0]?.steps?.at(-1)?.b === 'deadBtn' && dead[0].steps.at(-1).n === 3 && dead[0].steps.length <= 5 && !/Raju|9842/.test(JSON.stringify(dead)), dead[0]?.steps);
}
// The picture and PDF makers come after the app, and again when they did not come.
check('the PDF maker is there after the opening, not named in the page itself', await app(async () => { const html = await (await fetch('./')).text(); return !/<script[^>]+(jspdf|html2canvas)/.test(html) && document.querySelectorAll('script[src*="jspdf"], script[src*="html2canvas"]').length === 2; }));
await finish();
