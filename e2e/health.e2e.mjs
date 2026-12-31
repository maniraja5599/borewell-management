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
await finish();
