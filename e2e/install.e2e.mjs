// "Put DrillRig on your phone" (owner's picks 2A 3B, 31 Dec 2026; src/pwa/installPopup.js): when it comes by itself, when it does not,
// and what each kind of phone and browser is told.   node e2e/install.e2e.mjs
import { startHarness, wait, BASE } from './harness.mjs';

const { p, check, app, step, finish, freshCompany, popupProblems } = await startHarness('install');
const cdp = await p.createCDPSession();
// Chrome's own offer comes when it likes: only the test's offers count.
await p.evaluateOnNewDocument(() => { if (location.protocol !== 'about:') window.addEventListener('beforeinstallprompt', (e) => { if (e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); } }, true); });
const IOS = (v) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${v} Mobile/15E148 Safari/604.1`;
const UA = {
    android: 'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
    whatsapp: 'Mozilla/5.0 (Linux; Android 15; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 WhatsApp/2.26',
    iphone: IOS('Version/18.5'), iphone26: IOS('Version/26.1'), iphoneChrome: IOS('CriOS/143.0'), iphoneInsta: IOS('Instagram 400.0'),
    computer: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
};
/** A person who was never here, on this phone. */
const visit = async (kind, before = {}, query = '') => {
    const pc = kind === 'computer';
    await cdp.send('Emulation.setUserAgentOverride', { userAgent: UA[kind], platform: pc ? 'Win32' : kind.startsWith('iphone') ? 'iPhone' : 'Linux armv81' });
    await p.setViewport({ width: pc ? 1280 : 411, height: pc ? 800 : 780, deviceScaleFactor: 1, isMobile: !pc, hasTouch: !pc });
    await p.goto(`${BASE}/index.html`);
    await app((b) => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(b)) localStorage.setItem(k, v); }, before);
    await p.goto(`${BASE}/index.html${query}`, { waitUntil: 'load' });
    await p.waitForSelector('.fp', { timeout: 8000 });
};
const sheet = () => app(() => document.querySelector('.ip-sheet')?.innerText.replace(/\s+/g, ' ') || '');
const comes = (ms = 13000) => p.waitForSelector('.ip-sheet', { timeout: ms }).then(() => wait(700)).then(() => true, () => false); // it slides in
const tap = (words) => app((w) => { const b = [...document.querySelectorAll('.ip-sheet button')].find((x) => x.textContent.trim() === w); b?.click(); return !!b; }, words);
const onPage = (on) => app((o) => document.querySelector(`[data-install="${o}"]`).click(), on);
const key = (k) => app((k) => localStorage.getItem(k), k);
const offer = (outcome) => app((outcome) => { const e = new Event('beforeinstallprompt', { cancelable: true }); window.__asked = 0; e.prompt = async () => { window.__asked++; }; e.userChoice = Promise.resolve({ outcome }); window.dispatchEvent(e); }, outcome);
const fits = () => app(() => { const s = document.querySelector('.ip-sheet'); const r = s.getBoundingClientRect(); const b = s.querySelector('.tt-body'); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 && b.scrollWidth <= b.clientWidth + 1; });

await step('I1 Android: by itself once', async () => {
    await visit('android');
    check('I1 not at once', !(await comes(3500)));
    check('I1 it comes', await comes());
    check('I1 without Chrome\'s offer: two taps', /Two taps.*Install app/.test(await sheet()), await sheet());
    check('I1 it fits', await fits()); const bad = await popupProblems('install'); check('I1 nothing on top of another', !bad.length, bad);
    await offer('accepted'); await wait(200);
    check('I1 Chrome offers: one tap', /One tap/.test(await sheet()) && /Install/.test(await sheet()), await sheet());
    check('I1 Install asks Chrome', await tap('Install')); await wait(300);
    check('I1 asked once, says where it goes', await app(() => window.__asked) === 1 && /coming to your home screen/.test(await sheet()), await sheet());
    check('I1 never again', await key('drillrig_install_done') === '1');
    await tap('OK'); await wait(500);
    check('I1 closed', await sheet() === '');
    await p.reload({ waitUntil: 'load' }); check('I1 not a second time', !(await comes(11000)));
});
await step('I2 Later and the phone\'s back button', async () => {
    await visit('android'); await onPage('android'); await wait(500);
    check('I2 the button opens it', /Two taps/.test(await sheet()));
    await p.goBack().catch(() => {}); await wait(700);
    check('I2 back closes the popup only', await sheet() === '' && await app(() => !!document.querySelector('.fp')));
    check('I2 a week without it', Math.abs(Date.now() - Number(await key('drillrig_pwa_prompt_dismissed_at'))) < 60000);
    await p.reload({ waitUntil: 'load' }); check('I2 it stays away', !(await comes(10500)));
    await offer('dismissed'); await onPage('android'); await wait(400);
    check('I2 the button with Chrome\'s offer: Chrome\'s box, no popup of ours', await app(() => window.__asked) === 1 && await sheet() === '');
    await onPage('iphone'); await wait(700);
    check('I2 the iPhone button on an Android phone: a code to scan', /iPhone.*Scan this.*drillrig\.in.*Tap Share/.test(await sheet()) && await fits(), await sheet());
});
await step('I3 iPhone', async () => {
    await visit('iphone'); check('I3 it comes', await comes());
    check('I3 the three taps', /Tap Share.*Tap Add to Home Screen.*Tap Add/.test(await sheet()) && await fits(), await sheet());
    const bad = await popupProblems('iphone'); check('I3 nothing on top of another', !bad.length, bad);
    await tap('Done'); await wait(400); check('I3 Done = never by itself', await key('drillrig_install_done') === '1');
    await visit('iphone26', { drillrig_install_front: '1' }); await onPage('iphone'); await wait(500);
    check('I3 the new Safari: ••• first', /Tap ••• and then Share/.test(await sheet()), await sheet());
    await visit('iphoneChrome', { drillrig_install_front: '1' }); await onPage('iphone'); await wait(500);
    check('I3 Chrome on the iPhone', /beside the address/.test(await sheet()), await sheet());
});
await step('I4 inside another app', async () => {
    await visit('whatsapp', { drillrig_install_front: '1' }); await onPage('android'); await wait(500);
    check('I4 WhatsApp on Android: Chrome first', /Open it in Chrome first.*Copy the link/.test(await sheet()) && await fits(), await sheet());
    await visit('iphoneInsta', { drillrig_install_front: '1' }); await onPage('iphone'); await wait(500);
    check('I4 Instagram on the iPhone: Safari first', /Open it in Safari first.*Copy the link/.test(await sheet()) && await fits(), await sheet());
});
await step('I5 who is left in peace', async () => {
    await visit('computer'); check('I5 a computer: not by itself', !(await comes(10000)));
    await onPage('android'); await wait(600);
    check('I5 the button on a computer: a code to scan', /Android phone.*Scan this/.test(await sheet()) && await fits(), await sheet());
    await visit('iphone', {}, '?ref=ABC123'); const code = await app(() => Object.keys(localStorage).some((k) => /ref/.test(k) && /ABC123/.test(localStorage.getItem(k))));
    check('I5 a friend\'s link is kept', code);
    check('I5 a friend\'s link on an iPhone: the sign-in first', !(await comes(10000)));
    await onPage('iphone'); await wait(500); check('I5 and the popup says why', /friend's link/.test(await sheet()), await sheet());
});
await step('I6 in the app', async () => {
    await cdp.send('Emulation.setUserAgentOverride', { userAgent: UA.android, platform: 'Linux armv81' });
    await p.setViewport({ width: 411, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await freshCompany();
    check('I6 asleep after Later', !(await comes(9000)));
    await app(() => localStorage.removeItem('drillrig_pwa_prompt_dismissed_at')); await p.reload({ waitUntil: 'load' });
    check('I6 the app\'s old mark-up is gone', await app(() => !document.querySelector('[id^="pwaInstall"], [id^="iosInstall"]')));
});
await finish();
