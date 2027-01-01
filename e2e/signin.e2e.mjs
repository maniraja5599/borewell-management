// Required sign-in: the gate covers the app until the phone has a Google session.
// Google itself is blocked here (tests cannot sign in), so we check the gate, its messages, and
// that a phone with a saved session (also offline) opens straight into the app.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/signin.e2e.mjs                            (in another)
import { startHarness, wait, BASE } from './harness.mjs';

const { p, OUT, check, app, step, finish } = await startHarness('signin');
const gate = () => app(() => {
    const g = document.getElementById('signInGate');
    if (!g) return null;
    const r = g.getBoundingClientRect();
    return {
        covers: r.width >= innerWidth - 1 && r.height >= innerHeight - 1,
        title: g.querySelector('.sg-title')?.textContent,
        points: g.querySelectorAll('.sg-points li').length,
        local: g.querySelector('.sg-local')?.textContent || '',
        msg: g.querySelector('.sg-msg')?.hidden ? '' : g.querySelector('.sg-msg')?.textContent,
        retry: !!g.querySelector('.sg-retry'),
        legal: [...g.querySelectorAll('.sg-legal a')].map((a) => a.getAttribute('href')),
        soon: [...g.querySelectorAll('.sg-hero #signInComingSoon .cs-tk-group:not([aria-hidden]) .cs-tk-chip')].map((a) => ({ name: a.querySelector('.cs-tk-name').textContent, wa: a.href.startsWith('https://wa.me/918300030123?text='), art: !!a.querySelector('svg linearGradient, svg radialGradient') })),
        soonLoop: g.querySelectorAll('#signInComingSoon .cs-tk-group[aria-hidden="true"] .cs-tk-chip[tabindex="-1"]').length,
        still: g.querySelector('#signInComingSoon')?.classList.contains('is-still') && getComputedStyle(g.querySelector('#signInComingSoon .cs-tk-track')).animationName === 'none',
        caps: [...g.querySelectorAll('.sg-slider .sg-cap')].map((c) => c.textContent),
        dots: g.querySelectorAll('.sg-slider .sg-dot').length,
        buttonOnScreen: (g.querySelector('#signInGateButton')?.getBoundingClientRect().bottom || 1e9) <= innerHeight,
        topmost: document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('#signInGate') != null
    };
});
const reset = (extra) => app((extra) => {
    localStorage.clear();
    localStorage.setItem('drillrig_signed_in_here', '1'); // the sign-in page, not the front page (front.e2e.mjs)
    localStorage.setItem('drillrig_setup_skipped', '1'); localStorage.setItem('drillrig_welcome_tour_done', '1'); localStorage.setItem('drillrig_whats_new_seen', '99.0.0');
    localStorage.setItem('drillrig_pwa_prompt_dismissed_at', String(Date.now()));
    for (const [k, v] of Object.entries(extra || {})) localStorage.setItem(k, v);
}, extra);

await p.goto(`${BASE}/index.html`);

await step('S1 new phone', async () => {
    await reset();
    await p.reload({ waitUntil: 'networkidle0' }); await wait(1500);
    const g = await gate();
    check('S1 a new phone sees "Sign in to start" over the whole app, with 3 reasons and Terms/Privacy links',
        g && g.covers && g.topmost && g.title === 'Sign in to start' && g.points === 3 && g.legal.join() === './terms.html,./privacy.html', g);
    check('S1 Google blocked → a clear message and a "Try again" button', g && /Google|internet/i.test(g.msg) && g.retry, g);
    check('S1 top picture is 5 slides with a line each and dots', g && g.caps.length === 5 && g.dots === 5 && g.caps[0] === 'Type the feet. Get the full bill.', g && { caps: g.caps, dots: g.dots });
    await app(() => document.querySelectorAll('#signInGate .sg-dot')[4].click()); await wait(700);
    const rig = await app(() => {
        const s = document.querySelector('#signInGate .sg-slide-rig');
        const t = s ? [...s.querySelectorAll('text')].map((x) => x.textContent).join('|') : '';
        return { cap: s?.querySelector('.sg-cap')?.textContent, shown: s?.getAttribute('aria-hidden') === 'false', t, img: !!s?.querySelector('image[href="signin-lorry.webp"]'), icons: s ? s.querySelectorAll('svg svg').length : 0 };
    });
    check('S1 5th slide: rig + compressor with Stock, Diesel 1200 L, Staff and Compressor chips (no Papers)',
        rig.cap === 'Your whole rig, on one phone' && rig.shown && rig.img && rig.icons === 5 && /Stock/.test(rig.t) && /1200 L/.test(rig.t) && /Staff/.test(rig.t) && /Compressor/.test(rig.t) && !/Papers/.test(rig.t), rig);
    await p.screenshot({ path: `${OUT}/s1_slide5.png` });
    await app(() => document.querySelectorAll('#signInGate .sg-dot')[2].click()); await wait(700);
    const slid = await app(() => ({ cur: [...document.querySelectorAll('#signInGate .sg-dot')].findIndex((d) => d.getAttribute('aria-current') === 'true'),
        x: getComputedStyle(document.querySelector('#signInGate .sg-slides')).transform }));
    check('S1 tapping the 3rd dot shows the WhatsApp slide', slid.cur === 2 && slid.x !== 'none', slid);
    check('S1 no "Coming soon" strip any more (Profit & Loss is live), no stray word in its place; Google button on the first screen', g && !g.soon.length && g.buttonOnScreen && !/\bnull\b/.test(await app(() => document.querySelector('.sg-hero').textContent)), g && { soon: g.soon, onScreen: g.buttonOnScreen });
    await p.screenshot({ path: `${OUT}/s1_gate.png` });
});

await step('S1b app errors name the page the person sees', async () => {
    const page = await app(() => { dispatchEvent(new ErrorEvent('error', { message: 'Test problem', filename: `${location.origin}/a.js` })); return JSON.parse(localStorage.getItem('drillrig_errors_wait') || '[]').find((e) => /Test problem/.test(e.message))?.page; });
    check('S1b an error on the sign-in page says "signin", not the tab under it', page === 'signin', page);
});

await step('S2 phone with bills from before', async () => {
    await reset({ borebill_history: JSON.stringify([{ id: 'b1', billNo: 'SM-101', snapshot: { docType: 'INVOICE', grandTotal: 45000 } }, { id: 'b2', billNo: 'SM-102', snapshot: { docType: 'INVOICE', grandTotal: 30000 } }]) });
    await p.reload({ waitUntil: 'networkidle0' }); await wait(1500);
    const g = await gate();
    check('S2 says the 2 bills on this phone stay and get backed up', g && /2 bills on this phone stay/.test(g.local), g);
    const kept = await app(() => window.boreBillApp.history.length);
    check('S2 the bills are still on the phone behind the gate', kept === 2, kept);
});

await step('S3 signed-in phone', async () => {
    const session = { access_token: 'x', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: '00000000-0000-4000-8000-000000000001', email: 'owner@x.com', aud: 'authenticated', role: 'authenticated', user_metadata: { full_name: 'Owner' }, app_metadata: {} } };
    await reset({ drillrig_auth: JSON.stringify(session) });
    await p.reload({ waitUntil: 'networkidle0' }); await wait(1500);
    check('S3 a phone with a saved session opens straight into the app (no gate)', (await gate()) === null);
    await p.setOfflineMode(true);
    await p.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); await wait(2000);
    const offline = await gate().catch(() => 'error');
    check('S3 …also when it is offline', offline === null, offline);
    await p.setOfflineMode(false);
});

await step('S4 new phone offline', async () => {
    await reset();
    await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
    await p.setOfflineMode(true);
    await p.evaluate(() => window.dispatchEvent(new Event('offline')));
    await wait(400);
    const g = await gate();
    check('S4 offline and never signed in → "Connect to the internet once to sign in"', g && /Connect to the internet once/.test(g.msg || ''), g);
    await p.setOfflineMode(false);
});

// Google's small window stayed white (1 Jan 2027): a second way, the same page goes to Google and comes back.
await step('S9 the other way to sign in', async () => {
    const other = () => app(() => { const b = document.querySelector('#signInGate .sg-other'); return b ? !b.hidden && b.getClientRects().length > 0 : null; });
    await p.goto(`${BASE}/index.html`); await reset(); await p.reload(); await wait(1500);
    check('S9 a new person does not see it', (await other()) === false, await other());
    await app(() => localStorage.setItem('drillrig_google_tapped', String(Date.now()))); await p.reload(); await wait(1500);
    check('S9 after a tap that brought nobody back it is there', (await other()) === true);
    await p.screenshot({ path: `${OUT}/other-way.png` });
    let went = ''; const see = (r) => { if (r.isNavigationRequest() && r.url().includes('/o/oauth2/v2/auth')) went = r.url(); };
    p.on('request', see); await app(() => document.querySelector('#signInGate .sg-other').click()); await wait(1200); p.off('request', see);
    const q = went ? new URL(went).searchParams : new URLSearchParams();
    check('S9 it goes to Google on the same page and back to our first page', q.get('response_type') === 'id_token' && q.get('redirect_uri') === `${BASE}/` && /^[0-9a-f]{64}$/.test(q.get('nonce') || ''), went.slice(0, 200));
    await p.goto(`${BASE}/terms.html`); const kept = await app(() => JSON.parse(localStorage.getItem('drillrig_google_back')));
    check('S9 the plain mark never went to Google', kept && kept.nonce && !went.includes(kept.nonce));
    // Google's answer; our server is played by the page itself
    await p.evaluateOnNewDocument(() => { const f0 = window.fetch; window.__asked = []; window.fetch = async (u, o) => {
        if (!String(u?.url || u).includes('/auth/v1/token')) return f0(u, o);
        window.__asked.push(JSON.parse(o.body));
        return localStorage.getItem('zz_ok') ? new Response(JSON.stringify({ access_token: `a.${btoa(JSON.stringify({ sub: 'u1', exp: Date.now() / 1000 + 3600 }))}.c`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1', email: 'ravi@example.com', user_metadata: {} } }), { status: 200, headers: { 'content-type': 'application/json' } })
            : new Response(JSON.stringify({ code: 400, error_code: 'bad', msg: 'Bad ID token' }), { status: 400, headers: { 'content-type': 'application/json' } });
    }; });
    const back = (k) => p.goto(`${BASE}/index.html?x=${Math.random()}#state=${k.state}&id_token=TOKEN123`);
    await back(kept); await wait(2500);
    const bad = await app(() => ({ hash: location.href.includes('TOKEN123'), msg: [...document.querySelectorAll('#signInGate .sg-msg')].map((m) => m.hidden ? '' : m.textContent).join(''), asked: window.__asked }));
    check('S9 the answer leaves the address at once and goes to our server with the plain mark', !bad.hash && bad.asked[0]?.id_token === 'TOKEN123' && bad.asked[0]?.nonce === kept.nonce, bad);
    check('S9 refused: a clear message, the page stays', /did not work: Bad ID token\. Please try again\./.test(bad.msg) && (await gate()) !== null, bad.msg);
    await back(kept); await wait(1500);
    check('S9 the same answer a second time is not taken', (await app(() => window.__asked.length)) === 0);
    await app((k) => { localStorage.setItem('zz_ok', '1'); localStorage.setItem('drillrig_google_back', JSON.stringify({ ...k, at: Date.now() })); }, kept);
    await back(kept); await wait(2500);
    const ok = await app(() => ({ gate: !!document.getElementById('signInGate'), tap: localStorage.getItem('drillrig_google_tapped'), kept: localStorage.getItem('drillrig_google_back'), href: location.href }));
    check('S9 accepted: the app is open, nothing of it is left on the phone', !ok.gate && !ok.tap && !ok.kept && !ok.href.includes('TOKEN123'), ok);
});

await finish();
