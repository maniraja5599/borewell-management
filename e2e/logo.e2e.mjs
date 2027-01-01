// "DrillRig" is always the logo picture, never plain text (owner, 21 Dec 2026): What's new, the bill's
// "Made with DrillRig.", popups. Typing boxes stay plain.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/logo.e2e.mjs                               (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish } = await startHarness('logo');
const plainWords = () => app(() => {
    const out = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!n.nodeValue.includes('DrillRig')) continue;
        const el = n.parentElement;
        if (el.closest('.dr-logo, script, style, textarea, noscript, [data-no-logo]')) continue;
        if (!el.getClientRects().length) continue; // not on screen
        out.push(n.nodeValue.trim().slice(0, 60));
    }
    return out;
});

await freshCompany();
await step('L1 What\'s new: DrillRig logo, not the word', async () => {
    await app(() => localStorage.setItem('drillrig_whats_new_seen', '2.101.0'));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(2000);
    await app(() => window.boreBillApp.openHelp()); await wait(400); await app(() => document.querySelector('.hg-list [data-group="news"]').click()); await wait(700);
    const s = await app(() => {
        const sh = [...document.querySelectorAll('.tt-sheet')].find((x) => /What.s new/.test(x.querySelector('h2')?.textContent || ''));
        const logo = sh?.querySelector('.tt-head .dr-logo img');
        return sh && { sub: sh.querySelector('.tt-head p')?.textContent, logo: !!logo, src: logo?.getAttribute('src'), h: logo?.getBoundingClientRect().height, loaded: logo?.complete && logo?.naturalWidth > 0 };
    });
    check('L1 What\'s new head shows the logo + version', !!s && s.logo && s.src === 'drillrig_mark.webp' && s.loaded && s.h > 10 && /DrillRig v\d/.test(s.sub), s);
    await p.screenshot({ path: `${OUT}/logo-whatsnew.png` });
    const plain = await plainWords();
    check('L1b no plain "DrillRig" word on screen', plain.length === 0, plain);
    await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop()?.click()); await wait(300);
});

await step('L2 bill: "Made with" logo; dark top bar gets the light logo', async () => {
    const r = await app(() => {
        const made = document.querySelector('.receipt-saas-branding .dr-logo img');
        const head = document.querySelector('#headerCompanyName .dr-logo');
        return { made: made?.getAttribute('src'), head: head ? head.querySelector('img').getAttribute('src') : null, headTxt: document.getElementById('headerCompanyName')?.textContent };
    });
    check('L2 "Made with DrillRig." on the bill is the logo', r.made === 'drillrig_mark.webp', r);
    check('L2b default company name on the dark top bar uses the light logo (or the business name)', r.head === 'drillrig_mark_light.webp' || !/DrillRig/.test(r.headTxt), r);
});

await step('L3 a toast with DrillRig shows the logo; typing boxes stay words', async () => {
    await app(() => window.boreBillApp.showToast('Contact DrillRig support on WhatsApp.')); await wait(300);
    const t = await app(() => !!document.querySelector('.toast .dr-logo, [class*="toast"] .dr-logo'));
    check('L3 toast logo', t);
    await p.screenshot({ path: `${OUT}/logo-toast.png` });
    await app(() => window.boreBillApp.openCompanyPart('name')); await wait(300);
    const box = await app(() => { const i = document.getElementById('cpName'); return i ? i.value : 'dr-logo: no box'; });
    check('L3b company-name box keeps plain text', !/dr-logo/.test(box), box);
});

await step('L4 sign-in page: "Drill" is dark on the white part, light on the green part', async () => {
    await app(() => { localStorage.clear(); localStorage.setItem('drillrig_signed_in_here', '1'); }); await p.reload({ waitUntil: 'networkidle0' }); await wait(1500);
    const l = await app(() => [...document.querySelectorAll('.signin-gate .dr-logo')].map((e) => [e.parentElement.className || e.parentElement.parentElement.className, e.querySelector('img').getAttribute('src')]));
    const v = l.find(([c]) => c === 'sg-version');
    check('L4 the version line has the dark logo', v?.[1] === 'drillrig_mark.webp' && l.every(([, s]) => s === 'drillrig_mark.webp'), l);
    await app(() => document.querySelector('.sg-version').scrollIntoView({ block: 'end' })); await p.screenshot({ path: `${OUT}/logo-signin.png` });
});

await finish();
