// The front page of drillrig.in (owner's pick B "One day", 28 Dec 2026): who sees it, who gets the sign-in page, the two
// Google buttons, and how it stands on each screen. Google itself is a stand-in here.   node e2e/front.e2e.mjs
import { startHarness, wait, BASE } from './harness.mjs';

const { p, OUT, check, app, step, finish, rpcStub } = await startHarness('front');
await p.evaluateOnNewDocument(() => {
    if (location.protocol === 'about:') return;
    window.__google = 0;
    if (sessionStorage.getItem('t_installed')) { const m = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : m(q)); }
    if (sessionStorage.getItem('t_nogoogle')) return; // blocked: the harness stops accounts.google.com
    const google = { accounts: { id: { initialize() {}, disableAutoSelect() {}, renderButton(host) { window.__google++; const b = document.createElement('button'); b.textContent = 'G'; b.style.cssText = 'width:100%;height:44px'; host.append(b); } } } };
    if (!sessionStorage.getItem('t_slow')) window.google = google;
    else window.__googleNow = () => { window.google = google; };
});
let prices = null; rpcStub('drillrig_list_prices', () => prices);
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
        return { h1: g.querySelector('h1').textContent, h2: [...g.querySelectorAll('h2')].map((h) => h.textContent), text: g.textContent.replace(/\s+/g, ' '), links: [...g.querySelectorAll('a')].map((a) => a.getAttribute('href')) };
    });
    check('P1 the title and all parts are there', t.h1 === 'Your whole rig day, on one phone.' && t.h2.join('|') === "Ravi wants a bore today. How deep?|Your phone tells you today's bores|Tap who came. Wages add up.|The bore takes its own stock|The bill is ready before the rig leaves|Know who has the cash|One look, then sleep|The real app|Free now. Half price in your first year.|Questions|Tomorrow, 6 AM. Start with your next bore.", t);
    check('P1 free till 31 March 2027, bills stay after it', /Free till 31 March 2027/.test(t.text) && /What if I do not pay after 31 March 2027\?Your bills stay/.test(t.text), t.text.slice(0, 300));
    check('P1 nothing left empty, nobody\'s own business name', !/undefined|NaN|null|anjaneya/i.test(t.text), t.text.slice(0, 400));
    const bad = await app(async (links) => (await Promise.all(links.filter((h) => h.startsWith('./')).map(async (h) => ((await fetch(h)).ok ? null : h)))).filter(Boolean), t.links);
    check('P1 every link opens a page', bad.length === 0 && t.links.some((h) => h.startsWith('tel:')), { bad, links: t.links });
});

await step('P2 the second button', async () => {
    const before = await see();
    await app(() => document.querySelector('#signInGate .fp-end').scrollIntoView({ block: 'center', behavior: 'instant' })); await wait(900);
    const end = await app(() => ({ states: [...document.querySelectorAll('#signInGate .sg-gbtn')].map((b) => b.dataset.state).join(), google: window.__google }));
    check('P2 Google is asked for the second button only when the person comes near it', before.google === 1 && end.google === 2 && end.states === 'ready,ready', { before, end });
    const pics = await app(async () => { const g = document.getElementById('signInGate'); for (let y = 0; y < g.scrollHeight; y += 400) { g.scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 60)); } await new Promise((r) => setTimeout(r, 500)); return { bad: [...g.querySelectorAll('.fp img')].filter((i) => i.getClientRects().length && !i.naturalWidth).map((i) => i.src), n: g.querySelectorAll('.fp img').length, art: [...g.querySelectorAll('[data-i]')].filter((x) => !x.querySelector('svg')).length, wrong: [...g.querySelectorAll('.fp > nav img, .fp main img')].filter((i) => i.clientHeight && getComputedStyle(i).objectFit === 'fill' && Math.abs(i.naturalWidth / i.naturalHeight - i.clientWidth / i.clientHeight) > 0.05).map((i) => i.src) }; });
    check('P2 every picture comes, with its own shape', !pics.bad.length && pics.n > 8 && !pics.art && !pics.wrong.length, pics);
});

const $t = (id) => app((id) => document.getElementById(`fp-${id}`).textContent, id);
const tap = async (sel) => { await app((s) => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), sel); await wait(60); await p.click(sel); await wait(60); };
await step('P2b one depth moves the whole page', async () => {
    const at = (n) => app((n) => {
        const r = document.getElementById('fp-depth'); if (n) { r.value = String(n); r.dispatchEvent(new Event('input', { bubbles: true })); }
        const tot = [...new Set([...document.querySelectorAll('.fp [data-tot]')].map((e) => e.textContent))]; const ft = [...new Set([...document.querySelectorAll('.fp [data-ft], #fp-feet')].map((e) => e.textContent))];
        return [ft.join('/'), tot.join('/'), document.querySelectorAll('#fp-rows tr').length, document.getElementById('fp-owes').textContent, [...document.querySelectorAll('#fp-stock .fp-m b')].map((e) => e.textContent).join(' '), document.querySelectorAll('#fp-stock .fp-lo').length].join('|');
    }, n);
    const a = [await at(), await at(1000), await at(300)];
    check('P2b the feet, the total and what Ravi owes are the same everywhere', a[0] === '620 ft|₹1,01,800|7|₹46,800|16 left 203 L 380 ft left|0' && a[1] === '1000 ft|₹2,08,000|10|₹1,53,000|16 left 70 L Service now|2' && a[2] === '300 ft|₹61,000|3|₹6,000|16 left 315 L 700 ft left|0', a);
    await tap('#fp-less'); const low = await $t('feet'); await tap('#fp-plus'); check('P2b + and −, never below 300', low === '300 ft' && await $t('feet') === '310 ft', low);
    await at(620);
    await tap('#fp-staff .fp-li:nth-child(1) button:nth-child(2)'); await tap('#fp-staff .fp-li:nth-child(4) button:nth-child(3)');
    check('P2b half a day and absent: 3,400 − 600 − 600', `${await $t('wage')} ${await $t('came')} ${await $t('out')}` === '₹2,200 Wages today, 3 of 4 came ₹12,270', await $t('came'));
    await tap('#fp-pics button:nth-child(6)'); const w = `${await $t('spn')} ${await $t('spent')} ${await $t('mani')}`;
    for (let i = 0; i < 4; i++) await tap('#fp-undo');
    check('P2b a tap on Water; every expense off again', w === 'Spent, last: Water ₹80 − ₹10,150 ₹39,850' && `${await $t('spent')} ${await $t('mani')}` === '₹0 ₹50,000' && await app(() => document.getElementById('fp-undo').disabled), w);
    for (let i = 0; i < 8; i++) await tap('#fp-pics button:nth-child(3)');
    check('P2b never more spent than Mani got', await $t('mani') === '₹3,500', await $t('mani'));
    await tap('#fp-send'); check('P2b Send on WhatsApp shows the message', await app(() => document.getElementById('fp-chat').getClientRects().length > 0) && /Sent/.test(await $t('send')));
    const sun = await app(async () => { const g = document.getElementById('signInGate'); const s = document.getElementById('fp-sun'); const out = []; for (const id of ['fp-s1', 'fp-s4', 'fp-s6']) { document.getElementById(id).scrollIntoView({ behavior: 'instant' }); await new Promise((r) => setTimeout(r, 120)); out.push(`${Math.round(parseFloat(s.style.left) / 20)}${s.classList.contains('fp-moon') ? ' moon' : ''} ${g.querySelector('.fp-rail [aria-current]')?.textContent}`); } return out.join('|'); });
    check('P2b the sun walks along the day, at 9 PM it is the moon', sun === '0 6 AM|3 2 PM|5 moon 9 PM', sun);
});
await step('P2c the price', async () => {
    const see = async () => `${await $t('p1')} ${await $t('p2')} ${await $t('pt')} ${await $t('pf')} ${await $t('rc')} ${await app(() => [...document.querySelectorAll('#fp-pb b')].map((b) => b.textContent).join('+'))}`.trim();
    const a = [await see()]; await tap('#fp-rm'); a.push(await see()); await tap('#fp-mo'); a.push(await see()); await tap('#fp-yr'); for (let i = 0; i < 4; i++) await tap('#fp-rm'); a.push(await see());
    check('P2c rigs and year / month', a[0] === '₹1,499 ₹2,999 ₹1,499 ₹2,999 1 rig' && a[1] === '₹2,248 ₹4,498 ₹2,248 ₹4,498 2 rigs ₹1,499+₹749' && a[2] === '₹268 ₹538 ₹268 ₹538 2 rigs ₹179+₹89' && a[3] === '₹3,944 ₹7,894 ₹3,944 ₹7,894 6 rigs ₹1,499+₹749+₹499+₹1,197', a);
    prices = { month: [400, 200, 150, 100], year: [4000, 2000, 1500, 1000] }; await start();
    const b = await see();
    check('P2c a price changed in super admin is on the front page', b === '₹2,000 ₹4,000 ₹2,000 ₹4,000 1 rig', b);
    await p.goto(`${BASE}/terms.html`, { waitUntil: 'networkidle0' });
    const t = await app(() => `${document.getElementById('prices').innerText.replace(/\s+/g, ' ')} | ${document.getElementById('half').textContent}`);
    check('P2c and on the Terms page', t === '1st rig ₹4,000 ₹400 2nd rig ₹2,000 ₹200 3rd rig ₹1,500 ₹150 4th rig and more, each ₹1,000 ₹100 | ₹2,000, ₹1,000, ₹750 and ₹500', t);
    const sums = await app(() => document.getElementById('sums').innerText.replace(/\s+/g, ' ').trim());
    check('P2c the sum of 1, 2 and 3 rigs follows them', sums === '1 rig ₹2,000 ₹4,000 2 rigs together ₹3,000 ₹6,000 3 rigs together ₹3,750 ₹7,500', sums);
    prices = null; await start();
});
await step('P2d the menu and the guide', async () => {
    await tap('#fp-menu summary');
    const m = await app(() => [...document.querySelectorAll('#fp-menu nav > *')].map((x) => x.textContent).join('|'));
    check('P2d the menu, nothing else on top but the logo and the day', m === 'Price|Real app screens|Guide|Questions|Call us|Sign in' && await app(() => !document.getElementById('fpSignIn').getClientRects().length), m);
    const hid = await app(() => [...document.querySelectorAll('#fp-menu nav > *')].filter((x) => { const r = x.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) !== x; }).map((x) => x.textContent));
    check('P2d nothing lies over a line of the menu', !hid.length, hid);
    await p.click('#fp-menu nav a'); await wait(1200);
    const at = await app(() => ({ top: Math.round(document.getElementById('fp-price').getBoundingClientRect().top), closed: !document.getElementById('fp-menu').open, hash: location.hash }));
    check('P2d Price goes to the price, the menu closes, the address stays', at.top >= 90 && at.top < 130 && at.closed && !at.hash, at);
    await p.click('.fp-rail a:nth-of-type(4)'); await wait(1200);
    check('P2d "2 PM" goes to the bill', await app(() => { const t = document.getElementById('fp-s4').getBoundingClientRect().top; return t > 90 && t < 130; }));
    const open = await app(() => [...document.querySelectorAll('.fp-faq details')].map((d) => { d.querySelector('summary').click(); return d.open; }));
    check('P2d every question opens', open.length === 4 && open.every(Boolean), open);
    await p.goto(`${BASE}/guide.html#payment`, { waitUntil: 'networkidle0' }); await wait(300);
    const g = await app(async () => { const a = document.getElementById('payment'); const q = document.getElementById('q'); const top = Math.round(a.getBoundingClientRect().top); q.value = 'diesel'; q.dispatchEvent(new Event('input')); const n = [...document.querySelectorAll('article')].filter((x) => !x.hidden).length; q.value = 'zzzz'; q.dispatchEvent(new Event('input')); return { n, top, open: a.classList.contains('on'), all: document.querySelectorAll('article').length, none: !document.getElementById('no').hidden, wide: document.documentElement.scrollWidth - innerWidth }; });
    check('P2d the guide opens the topic, finds a word, says when there is none', g.open && g.top >= 0 && g.top < 300 && g.all >= 50 && g.n > 0 && g.n < g.all && g.none && g.wide <= 0, g);
    await p.goto(`${BASE}/guide.html`); await p.setViewport({ width: 1280, height: 800 }); await p.reload({ waitUntil: 'networkidle0' }); await p.screenshot({ path: `${OUT}/guide-1280.png` });
    await p.goto('about:blank'); await p.goto(`${BASE}/index.html#price`, { waitUntil: 'networkidle0' }); await wait(1500);
    check('P2d "Price" of the guide goes to the price', await app(() => { const t = document.getElementById('fp-price').getBoundingClientRect().top; return t >= 0 && t < 120; }));
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await start();
});

await step('P3 "Sign in"', async () => {
    await app(() => { document.querySelector('#fp-menu .fp-in').click(); }); await wait(500);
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
            for (const e of g.querySelectorAll('h1, h2, h3, p, a, button, .sg-gface, output, summary, td, th, .fp-card, .fp-day, .fp-way div, .fp-sm')) { if (!e.checkVisibility()) continue; const b = e.getBoundingClientRect(); if (b.width && (b.left < -1 || b.right > W + 1)) out.push(`${e.className || e.tagName} "${e.textContent.slice(0, 30)}" ${Math.round(b.left)}-${Math.round(b.right)}`); if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth && getComputedStyle(e).display !== 'inline' && e.tagName !== 'SUMMARY') out.push(`cut: "${e.textContent.slice(0, 30)}"`); }
            const btn = g.querySelector('#signInGateButton').getBoundingClientRect(); if (btn.bottom > innerHeight) out.push('the Google button is below the first screen');
            const mark = g.querySelector('.fp-version .dr-logo img, .fp-version img')?.getBoundingClientRect(); if (mark && mark.height > 30) out.push(`the logo in the last line is ${Math.round(mark.height)} high`);
            for (let y = 0; y < g.scrollHeight; y += 400) { g.scrollTo({ top: y, behavior: 'instant' }); await new Promise((x) => setTimeout(x, 40)); }
            g.scrollTo({ top: 0, behavior: 'instant' }); return out;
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
