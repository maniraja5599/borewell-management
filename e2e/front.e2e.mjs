// The front page of drillrig.in (owner picked "A in 3D", 27 Dec 2026): who sees it, who gets the sign-in page, the two
// Google buttons, and how it stands on each screen. Google itself is a stand-in here.   node e2e/front.e2e.mjs
import { startHarness, wait, BASE } from './harness.mjs';

const { p, OUT, check, app, step, finish } = await startHarness('front');
await p.evaluateOnNewDocument(() => {
    if (location.protocol === 'about:') return;
    window.__google = 0;
    if (sessionStorage.getItem('t_installed')) { const m = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : m(q)); }
    if (sessionStorage.getItem('t_nogoogle')) return; // blocked: the harness stops accounts.google.com
    const google = { accounts: { id: { initialize() {}, disableAutoSelect() {}, renderButton(host) { window.__google++; const b = document.createElement('button'); b.textContent = 'G'; b.style.cssText = 'width:100%;height:44px'; host.append(b); } } } };
    if (!sessionStorage.getItem('t_slow')) window.google = google;
    else window.__googleNow = () => { window.google = google; };
});
const cdp = await p.createCDPSession();
const start = async (extra = {}, { session = {} } = {}) => {
    await p.goto('about:blank'); await cdp.send('Storage.clearDataForOrigin', { origin: BASE, storageTypes: 'all' }); // bills are in IndexedDB too
    await p.goto(`${BASE}/index.html`);
    await app((x, s) => {
        localStorage.clear(); sessionStorage.clear();
        for (const [k, v] of Object.entries({ drillrig_pwa_prompt_dismissed_at: String(Date.now()), ...x })) localStorage.setItem(k, v);
        for (const [k, v] of Object.entries(s)) sessionStorage.setItem(k, v);
    }, extra, session);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(1200);
};
const see = () => app(() => {
    const g = document.getElementById('signInGate'); if (!g) return { page: 'app' };
    const b = g.querySelector('#signInGateButton'); const r = b?.getBoundingClientRect();
    return {
        page: g.querySelector('.fp') ? 'front' : 'sign-in', gates: document.querySelectorAll('#signInGate').length, state: b?.dataset.state,
        onScreen: !!r && r.top >= 0 && r.bottom <= innerHeight, covers: g.getBoundingClientRect().width >= innerWidth - 1 && g.getBoundingClientRect().height >= innerHeight - 1,
        msg: [...g.querySelectorAll('.sg-msg')].map((m) => (m.hidden ? '' : m.textContent)), retry: g.querySelectorAll('.sg-retry').length, google: window.__google
    };
});

await step('P1 first visit', async () => {
    await start();
    const s = await see();
    check('P1 a first visit sees the front page over the whole app, the Google button on the first screen and ready', s.page === 'front' && s.covers && s.onScreen && s.state === 'ready' && s.gates === 1, s);
    const t = await app(() => {
        const g = document.getElementById('signInGate');
        return { h1: g.querySelector('h1').textContent, h2: [...g.querySelectorAll('h2')].map((h) => h.textContent), text: g.textContent.replace(/\s+/g, ' '), links: [...g.querySelectorAll('a')].map((a) => a.getAttribute('href')), empty: [...g.querySelectorAll('.su-pic')].filter((x) => !x.querySelector('svg, img')).length };
    });
    check('P1 the title and the three parts are there, every picture sign is drawn', t.h1 === 'The bore is over.So is the bill.' && t.h2.join('|') === 'What you get from it|Questions|Make your first bill today' && t.empty === 0, t);
    check('P1 free until 31 March 2027, bills stay free after it, the prices are one tap away', /Free until 31 March 2027, everything included/.test(t.text) && /After that, bills on your phone stay free\. Cloud, staff and more rigs have a price for each rig: see the prices\./.test(t.text), t.text);
    const bad = await app(async (links) => (await Promise.all(links.filter((h) => h.startsWith('./')).map(async (h) => ((await fetch(h)).ok ? null : h)))).filter(Boolean), t.links);
    check('P1 every link opens a page', bad.length === 0 && t.links.some((h) => h.startsWith('tel:')), { bad, links: t.links });
});

await step('P2 the second button', async () => {
    const before = await see();
    await app(() => document.querySelector('#signInGate .fp-end').scrollIntoView({ block: 'center' })); await wait(900);
    const now = await app(() => ({ state: document.querySelector('.fp-end .sg-gbtn').dataset.state, google: window.__google }));
    check('P2 the Google button at the end is asked for only when the person comes near it', before.google === 1 && now.google === 2 && now.state === 'ready', { before, now });
    const pics = await app(async () => { const g = document.getElementById('signInGate'); for (let y = 0; y < g.scrollHeight; y += 400) { g.scrollTop = y; await new Promise((r) => setTimeout(r, 60)); } await new Promise((r) => setTimeout(r, 500)); return [...g.querySelectorAll('.fp img')].filter((i) => i.getClientRects().length && !i.naturalWidth).map((i) => i.src); });
    check('P2 every picture comes', pics.length === 0, pics);
});

await step('P2b the slider and the cards', async () => {
    const at = (n) => app((n) => { const s = document.getElementById('fpFeet'); if (n) { s.value = String(n); s.dispatchEvent(new Event('input', { bubbles: true })); } const g = document.getElementById('signInGate'); return { feet: g.querySelector('.fp-q output').textContent, flag: g.querySelector('[data-p="ftx"]').textContent, hole: Number(g.querySelector('[data-p="hole"]').getAttribute('height')), total: g.querySelector('.fp-tot b').textContent, rows: g.querySelectorAll('.fp-rows p').length }; }, n);
    const a = await at(); const b = await at(800); const c = await at(100);
    check('P2b the slider moves the drill, the feet and the bill together', a.total === '₹67,000' && a.flag === '500 ft' && b.total === '₹1,25,000' && b.flag === '800 ft' && b.hole > a.hole && c.hole < a.hole && c.total === '₹27,000' && c.rows === 3, { a, b, c });
    const cards = await p.$$('.fp-hit'); const bad = [];
    for (const [i, h] of cards.entries()) {
        await h.evaluate((n) => n.scrollIntoView({ block: 'center' })); await wait(80); await h.click(); await wait(250);
        const d = await app(() => { const x = document.querySelector('dialog.fp-more[open]'); if (!x) return null; const r = x.getBoundingClientRect(); const im = x.querySelector('.fp-ph img'); return { fits: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, pic: !im || im.naturalWidth > 0, points: x.querySelectorAll('li').length }; });
        if (!d?.fits || !d.pic || d.points < 3) bad.push({ i, d });
        if (i % 2) await app(() => history.back()); else await p.click('dialog.fp-more .fp-x');
        await wait(200);
        if (await app(() => !!document.querySelector('dialog.fp-more') || !document.querySelector('#signInGate .fp'))) bad.push({ i, open: true });
    }
    check('P2b each of the six cards opens its part of the app; ✕ and the phone\'s back button close it, the page stays', cards.length === 6 && !bad.length, bad);
    await cards[0].click(); await p.click('dialog.fp-more .fp-start'); await wait(900);
    check('P2b "Start free" in there leads to the Google button', (await see()).onScreen && await app(() => !document.querySelector('dialog.fp-more')));
    const open = await app(() => [...document.querySelectorAll('.fp-ask details, .fp-how')].map((d) => { d.querySelector('summary').click(); return d.open && d.lastElementChild.getBoundingClientRect().height > 20; }));
    check('P2b every question and "how it is worked out" open', open.length === 5 && open.every(Boolean), open);
});

await step('P3 "Sign in"', async () => {
    await app(() => { document.getElementById('signInGate').scrollTop = 0; document.getElementById('fpSignIn').click(); }); await wait(500);
    const s = await see();
    check('P3 "Sign in" opens the sign-in page with its own ready Google button', s.page === 'sign-in' && s.gates === 1 && s.state === 'ready', s);
    check('P3 "Which mail did I use" is there', await app(() => !!document.getElementById('sgFindMail')));
});

await step('P4 "Sign in" while Google is still loading', async () => {
    await start({}, { session: { t_slow: '1' } });
    const was = await see();
    await app(() => { document.getElementById('fpSignIn').click(); window.__googleNow(); });
    await app(() => window.dispatchEvent(new Event('online'))); await wait(1500);
    const s = await see();
    check('P4 one page, and it is not left without a button or a "Try again"', s.page === 'sign-in' && s.gates === 1 && (s.state === 'ready' || s.retry === 1), { was, s });
});

await step('P5 Google blocked, offline', async () => {
    await start({}, { session: { t_nogoogle: '1' } });
    let s = await see();
    check('P5 Google blocked: a clear message and "Try again" at both places', s.page === 'front' && s.retry === 2 && s.msg.every((m) => /Google|internet/i.test(m)), s);
    await start(); await p.setOfflineMode(true); await wait(300);
    s = await see();
    check('P5 the signal goes after the button came: the page stays as it is', s.page === 'front' && s.state === 'ready', s);
    await p.setOfflineMode(false);
});

const session = JSON.stringify({ access_token: 'x', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: '00000000-0000-4000-8000-000000000001', email: 'owner@x.com', aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {} } });
await step('P6 who does not see it', async () => {
    await start({ drillrig_signed_in_here: '1' });
    check('P6 signed in on this phone before: the sign-in page', (await see()).page === 'sign-in', await see());
    await start({ borebill_history: JSON.stringify([{ id: 'b1', billNo: 'SM-101', snapshot: { docType: 'INVOICE', grandTotal: 45000 } }]) });
    check('P6 bills on this phone: the sign-in page', (await see()).page === 'sign-in', await see());
    await start({ drillrig_auth: session });
    check('P6 signed in: the app', (await see()).page === 'app', await see());
    await start({}, { session: { t_installed: '1' } });
    check('P6 the installed app: the sign-in page', (await see()).page === 'sign-in', await see());
});

await step('P7 every screen', async () => {
    for (const [w, h] of [[320, 640], [360, 740], [411, 890], [430, 932], [600, 960], [768, 1024], [820, 1180], [932, 430], [1024, 768], [1280, 800], [1440, 900], [1920, 1000]]) {
        const phone = w < 600;
        await p.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone });
        await start();
        check(`P7 ${w} wide: it is the front page`, (await see()).page === 'front');
        const r = await app(async () => {
            const g = document.getElementById('signInGate'); const W = document.documentElement.clientWidth; const out = [];
            if (g.scrollWidth > g.clientWidth + 1) out.push(`the page is ${g.scrollWidth} wide of ${g.clientWidth}`);
            for (const e of g.querySelectorAll('h1, h2, h3, p, a, button, .sg-gface, .fp-ui, .fp-calc, output, summary')) { const b = e.getBoundingClientRect(); if (b.width && (b.left < -1 || b.right > W + 1)) out.push(`${e.className || e.tagName} "${e.textContent.slice(0, 30)}" ${Math.round(b.left)}-${Math.round(b.right)}`); if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth && getComputedStyle(e).display !== 'inline' && e.tagName !== 'SUMMARY' && !e.classList.contains('fp-ui')) out.push(`cut: "${e.textContent.slice(0, 30)}"`); }
            const btn = g.querySelector('#signInGateButton').getBoundingClientRect(); if (btn.bottom > innerHeight) out.push('the Google button is below the first screen');
            const sc = g.querySelector('.fp-sc').getBoundingClientRect(); if (sc.left < btn.right && sc.right > btn.left && sc.top < btn.bottom && sc.bottom > btn.top) out.push('the picture lies on the Google button'); if (sc.right > W + 1) out.push('the picture sticks out');
            const mark = g.querySelector('.fp-version .dr-logo img, .fp-version img')?.getBoundingClientRect(); if (mark && mark.height > 30) out.push(`the logo in the last line is ${Math.round(mark.height)} high`);
            for (let y = 0; y < g.scrollHeight; y += 400) { g.scrollTop = y; await new Promise((x) => setTimeout(x, 40)); }
            g.scrollTop = 0; return out;
        });
        check(`P7 ${w} wide: nothing sticks out or is cut, the Google button is on the first screen`, r.length === 0, r);
        await app(() => { const g = document.getElementById('signInGate'); g.style.cssText = 'position:absolute;height:auto;overflow:visible;bottom:auto'; document.documentElement.style.cssText = 'overflow:visible;height:auto'; document.body.style.cssText = `overflow:visible;height:${g.scrollHeight}px`; });
        await wait(300);
        const H = await app(() => document.getElementById('signInGate').scrollHeight);
        await p.setViewport({ width: w, height: H, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone }); await wait(500);
        await p.screenshot({ path: `${OUT}/front-${w}.png` });
    }
});

await finish();
