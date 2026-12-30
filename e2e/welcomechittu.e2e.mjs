// A new person signs in: Chittu flies to the edge of "How will you use DrillRig?" and says welcome with their name (owner's pick A,
// 30 Dec 2026).   node e2e/welcomechittu.e2e.mjs
import { startHarness, wait, BASE } from './harness.mjs';

const { p, OUT, check, app, step, finish, rpcStub } = await startHarness('welcomechittu');
rpcStub('drillrig_has_company', () => false); rpcStub('drillrig_my_profile', () => ({ phone: null }));
const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); const exp = Math.floor(Date.now() / 1000) + 86400;
const auth = (name) => JSON.stringify({ access_token: `${b({ alg: 'HS256' })}.${b({ sub: 'u-new', exp })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 86400, expires_at: exp, user: { id: 'u-new', email: 'new.person@example.com', aud: 'authenticated', app_metadata: {}, user_metadata: { full_name: name } } });
const open = async (name, extra = {}) => {
    await p.goto(`${BASE}/index.html`);
    await app((x) => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries({ drillrig_signed_in_here: '1', drillrig_setup_skipped: '1', drillrig_whats_new_seen: '99.0.0', ...x })) localStorage.setItem(k, v); }, { drillrig_auth: auth(name), ...extra });
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('#whoAreYouOverlay .way-opt', { timeout: 15000 });
};
const said = () => p.waitForSelector('.wc-say.is-on', { timeout: 15000 }).then(() => wait(450));
/** The bird stands on the edge of the card; what it says is on the screen and over nothing it should not cover. */
const look = () => app(() => {
    const r = (q) => document.querySelector(q)?.getBoundingClientRect(); const c = r('.way-card'); const d = r('.wc-bird'); const s = r('.wc-say'); const say = document.querySelector('.wc-say');
    return { title: document.getElementById('wayTitle').textContent, sub: document.querySelector('.way-card .sw-sub').textContent, say: say?.innerText.replace(/\s+/g, ' '), feet: Math.round(d.bottom - c.top), left: Math.round(d.left - c.left), over: Math.round(s.bottom - c.top), top: Math.round(s.top), right: Math.round(innerWidth - s.right),
        cut: say.scrollWidth > say.clientWidth + 1, side: document.documentElement.scrollWidth - innerWidth, drawn: !!document.querySelector('.wc-bird canvas, .wc-bird drill-bird, .wc-bird img'), focus: ((x) => (x?.closest('.way-opt') ? 'ok' : `${x?.tagName}.${x?.className}#${x?.id}`))(document.elementFromPoint(innerWidth / 2, r('.way-opt').top + 20)) };
});
const good = (l) => l.feet >= 6 && l.feet <= 22 && l.over < -30 && l.top > 0 && l.right >= 2 && !l.cut && l.side <= 0 && l.drawn && l.focus === 'ok';

await step('W1 the welcome', async () => {
    await open('RAVI KUMAR'); await p.waitForFunction(() => !document.querySelector('#appSplashScreen'), { timeout: 15000 });
    check('W1a the question can be answered before Chittu has landed', await app(() => { const x = document.querySelector('.way-opt').getBoundingClientRect(); const y = document.elementFromPoint(x.left + 40, x.top + 20); return y?.closest('.way-opt') && !document.querySelector('.wc-say.is-on') ? 'ok' : `${y?.tagName}.${y?.className}`; }) === 'ok', await app(() => { const x = document.querySelector('.way-opt').getBoundingClientRect(); const y = document.elementFromPoint(x.left + 40, x.top + 20); return `${y?.tagName}.${y?.className} ${document.querySelector('.wc-say')?.className}`; }));
    await said(); const l = await look(); await p.screenshot({ path: `${OUT}/W1.png` });
    check('W1b welcome with the name, once; the card asks the question', l.say === 'Welcome, Ravi! I am Chittu. I will help you with every bill.' && l.title === 'How will you use DrillRig?' && l.sub === 'Tap one to start.' && good(l), l);
});
await step('W2 every phone, a long name, a computer', async () => {
    await open('SRI BALAJI MURUGAN BOREWELLS NAMAKKAL TAMILNADU'); await said();
    for (const [w, h] of [[360, 640], [360, 780], [411, 850], [430, 930]]) { await p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true }); await wait(350); const l = await look(); check(`W2 ${w} x ${h}: stands on the card, all on the screen`, good(l), l); if (w === 360) await p.screenshot({ path: `${OUT}/W2-${h}.png` }); }
    await p.setViewport({ width: 800, height: 360, isMobile: true, hasTouch: true }); await wait(700); check('W2 turned on its side: no room, Chittu goes', await app(() => !document.querySelector('.wc-bird, .wc-say') && !!document.querySelector('.way-opt')));
    await open('Ravi'); check('W2 no room from the start: the card says welcome itself', await app(() => document.getElementById('wayTitle').textContent) === 'Welcome, Ravi!' && await app(() => !document.querySelector('.wc-bird')));
    await p.setViewport({ width: 1366, height: 768 }); await open('Ravi Kumar'); await said(); const d = await look(); await p.screenshot({ path: `${OUT}/W2-desk.png` }); check('W2 computer', good(d), d);
    await p.setViewport({ width: 411, height: 850, isMobile: true, hasTouch: true });
});
await step('W3 it goes with the question', async () => {
    await open('Ravi'); await said(); await app(() => document.querySelectorAll('.way-opt')[1].click()); await wait(500);
    check('W3a I work on a rig: the waiting page is free', await app(() => /Join your owner/.test(document.getElementById('wayTitle').textContent) && !document.querySelector('.wc-bird, .wc-say')));
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('#wayTitle', { timeout: 15000 }); await wait(1200);
    check('W3b the next time the waiting page comes without it', await app(() => /Join your owner/.test(document.getElementById('wayTitle').textContent) && !document.querySelector('.wc-bird')));
    await open('Ravi'); await wait(300); await app(() => document.querySelector('.way-opt').click()); await wait(700);
    check('W3c tapped while it still flies: all gone, nothing left behind', await app(() => !document.querySelector('.wc-bird, .wc-say, #whoAreYouOverlay')));
});
await step('W4 less motion', async () => {
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await open(''); await said(); const l = await look();
    check('W4 it only appears; no name: the letters of the mail', good(l) && /^Welcome, New! /.test(l.say), l); await p.emulateMediaFeatures([]);
});
await finish();
