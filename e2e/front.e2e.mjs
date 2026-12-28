// The front page of drillrig.in (owner's pick, 28 Dec 2026): who sees it, who gets the sign-in page, the three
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
    check('P1 the title and all parts are there', t.h1 === 'Type the feet.The bill comes right.' && t.h2.join('|') === 'No adding by hand, so no wrong total|Everything the rig needs, in one app|Tea, food, diesel: one tap on the picture|See what is left before the lorry leaves|Why owners need it|Free now. Half price in your first year.|See how each job is done|Questions|Make your first bill today', t);
    check('P1 free till 31 March 2027, bills stay free after it', /Free till 31 March 2027\. Android/.test(t.text) && /What if I do not pay after 31 March 2027\?Bills on your phone stay free/.test(t.text), t.text.slice(0, 300));
    const bad = await app(async (links) => (await Promise.all(links.filter((h) => h.startsWith('./')).map(async (h) => ((await fetch(h)).ok ? null : h)))).filter(Boolean), t.links);
    check('P1 every link opens a page', bad.length === 0 && t.links.some((h) => h.startsWith('tel:')), { bad, links: t.links });
});

await step('P2 the further buttons', async () => {
    const before = await see();
    const states = () => app(() => ({ states: [...document.querySelectorAll('#signInGate .sg-gbtn')].map((b) => b.dataset.state).join(), google: window.__google }));
    await app(() => document.querySelector('#signInGate .fp-pe').scrollIntoView({ block: 'center', behavior: 'instant' })); await wait(900);
    const price = await states();
    await app(() => document.querySelector('#signInGate .fp-end').scrollIntoView({ block: 'center', behavior: 'instant' })); await wait(900);
    const end = await states();
    check('P2 Google is asked for each further button only when the person comes near it', before.google === 1 && price.google === 2 && price.states === 'ready,ready,loading' && end.google === 3 && end.states === 'ready,ready,ready', { before, price, end });
    const pics = await app(async () => { const g = document.getElementById('signInGate'); for (let y = 0; y < g.scrollHeight; y += 400) { g.scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 60)); } await new Promise((r) => setTimeout(r, 500)); return { bad: [...g.querySelectorAll('.fp img')].filter((i) => i.getClientRects().length && !i.naturalWidth).map((i) => i.src), n: g.querySelectorAll('.fp img').length, art: [...g.querySelectorAll('[data-i]')].filter((x) => !x.querySelector('svg')).length, wrong: [...g.querySelectorAll('.fp > nav img, .fp main img')].filter((i) => i.clientHeight && Math.abs(i.naturalWidth / i.naturalHeight - i.clientWidth / i.clientHeight) > 0.05).map((i) => i.src) }; });
    check('P2 every picture comes, with its own shape', !pics.bad.length && pics.n > 12 && !pics.art && !pics.wrong.length, pics);
});

const $t = (id) => app((id) => document.getElementById(`fp-${id}`).textContent, id);
const tap = async (sel) => { await app((s) => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), sel); await wait(60); await p.click(sel); await wait(60); };
await step('P2b the bill, expenses and stock', async () => {
    const at = (n) => app((n) => { const s = document.getElementById('fp-r'); if (n) { s.value = String(n); s.dispatchEvent(new Event('input', { bubbles: true })); } return [document.getElementById('fp-feet').textContent, document.getElementById('fp-tt').textContent, document.querySelectorAll('#fp-rows tr').length].join(); }, n);
    const bills = [await at(), await at(1000), await at(100)]; await tap('#fp-plus'); bills.push(await $t('tt')); await tap('#fp-less'); await tap('#fp-less'); bills.push(await $t('feet'));
    check('P2b the feet move the bill; + and − too, never below 100', bills.join('|') === '620 ft,₹1,01,800,7|1000 ft,₹2,08,000,10|100 ft,₹43,000,3|₹43,900|100 ft', bills);
    const day = [await $t('xt')]; await tap('#fp-xs button:nth-child(2)'); day.push(await $t('xt')); for (let i = 0; i < 4; i++) await tap('#fp-xu'); day.push(await $t('xt'), await app(() => document.getElementById('fp-xu').disabled));
    check('P2b a tap on Tea adds it, "Take the last one off" takes it away', day.join('|') === '₹10,070|₹10,190|₹0|true', day);
    let n = 0; while (n < 20 && !(await app(() => document.getElementById('fp-bore').disabled))) { await tap('#fp-bore'); n++; }
    const s = await app(() => ({ a: document.getElementById('fp-at').textContent, lo: [...document.querySelectorAll('#fp-stock .fp-lo')].map((x) => x.id).join(), neg: /-\d|−\d/.test(document.getElementById('fp-stock').textContent) }));
    check('P2b five bores use up the pipes: red bars, a warning, the button stops, nothing below zero', n === 5 && /7" pipe low: 0 left/.test(s.a) && /fp-g7/.test(s.lo) && !s.neg, { n, s });
    await tap('#fp-buy'); check('P2b "Fill everything again"', /Nothing is low now/.test(await $t('at')));
});
await step('P2c the price', async () => {
    const see = async () => `${await $t('p1')} ${await $t('p2')} ${await $t('pt')} ${await $t('pd')} ${await app(() => [...document.querySelectorAll('#fp-pb b')].map((b) => b.textContent).join('+'))}`;
    const a = [await see()]; await tap('#fp-rq button:nth-child(2)'); a.push(await see()); await tap('#fp-mo'); a.push(await see()); await tap('#fp-yr'); await tap('#fp-rq button:last-child'); a.push(await see());
    check('P2c rigs and year / month', a[0] === '₹1,499 ₹2,999 ₹1,499 1 rig, about ₹4 a day ₹1,499' && a[1] === '₹2,249 ₹4,498 ₹2,249 2 rigs, about ₹6 a day ₹1,499+₹750' && a[2] === '₹269 ₹538 ₹269 2 rigs, about ₹9 a day ₹179+₹90' && /^₹3,947 ₹7,894/.test(a[3]), a);
    prices = { month: [400, 200, 150, 100], year: [4000, 2000, 1500, 1000] }; await start();
    const b = [await see(), await $t('sv')];
    check('P2c a price changed in super admin is on the front page', b.join('|') === '₹2,000 ₹4,000 ₹2,000 1 rig, about ₹5 a day ₹2,000|saves 16%', b);
    await p.goto(`${BASE}/terms.html`, { waitUntil: 'networkidle0' });
    const t = await app(() => `${document.getElementById('prices').innerText.replace(/\s+/g, ' ')} | ${document.getElementById('half').textContent}`);
    check('P2c and on the Terms page', t === '1st rig ₹4,000 ₹400 2nd rig ₹2,000 ₹200 3rd rig ₹1,500 ₹150 4th rig and more, each ₹1,000 ₹100 | ₹2,000, ₹1,000, ₹750 and ₹500', t);
    prices = null; await start();
});
await step('P2d the menu and the guide', async () => {
    await tap('#fp-mb');
    const m = await app(() => [...document.querySelectorAll('#fp-mn > *')].map((x) => (x.querySelector('span') || x).textContent).join('|'));
    check('P2d the menu, nothing else on top but the logo', m === 'Price|Features|Bill calculation|Daily expenses|Diesel and pipe stock|Why DrillRig|Guide|Questions|Sign in' && await app(() => !document.getElementById('fpSignIn').getClientRects().length), m);
    await p.click('#fp-mn a'); await wait(1200);
    const at = await app(() => ({ top: Math.round(document.getElementById('fp-price').getBoundingClientRect().top), closed: document.getElementById('fp-mn').hidden, hash: location.hash }));
    check('P2d Price goes to the price, the menu closes, the address stays', at.top >= 0 && at.top < 90 && at.closed && !at.hash, at);
    const open = await app(() => [...document.querySelectorAll('#fp-qa details')].map((d) => { d.querySelector('summary').click(); return d.open; }));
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
    await app(() => { document.querySelector('#fp-mn .fp-ms').click(); }); await wait(500);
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
    check('P5 Google blocked: a clear message and "Try again" at all three places', s.page === 'front' && s.retry === 3 && s.msg.every((m) => /Google|internet/i.test(m)), s);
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
            for (const e of g.querySelectorAll('h1, h2, h3, p, a, button, .sg-gface, output, summary, td, th, .fp-pc, .fp-cmp, .fp-gh')) { const b = e.getBoundingClientRect(); if (b.width && (b.left < -1 || b.right > W + 1)) out.push(`${e.className || e.tagName} "${e.textContent.slice(0, 30)}" ${Math.round(b.left)}-${Math.round(b.right)}`); if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth && getComputedStyle(e).display !== 'inline' && e.tagName !== 'SUMMARY') out.push(`cut: "${e.textContent.slice(0, 30)}"`); }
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
