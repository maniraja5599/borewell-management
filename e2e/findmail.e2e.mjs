// "Which mail did I use?" (canvas boards 15, 15A, 15B): the line on the sign-in page, the popup, and the question before a second,
// empty business is made. Google itself is a stand-in here.   node e2e/findmail.e2e.mjs
import { startHarness, wait, BASE } from './harness.mjs';

const { p, OUT, check, app, step, finish, rpcStub, popupProblems } = await startHarness('findmail');
await p.evaluateOnNewDocument(() => {
    window.__google = 0;
    window.google = { accounts: { id: { initialize() {}, disableAutoSelect() {}, renderButton(host) { window.__google++; const b = document.createElement('button'); b.textContent = 'G'; b.style.cssText = 'width:100%;height:44px'; host.append(b); } } } };
});
const asked = []; let answer = { ok: true, mails: [{ mail: 'sel••••••an@gmail.com', bills: true }] };
rpcStub('drillrig_find_mail', (b) => { asked.push(b); return answer; });
const start = async (extra = {}) => {
    await p.goto(`${BASE}/index.html`);
    await app((x) => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries({ drillrig_signed_in_here: '1', drillrig_setup_skipped: '1', drillrig_welcome_tour_done: '1', drillrig_whats_new_seen: '99.0.0', drillrig_pwa_prompt_dismissed_at: String(Date.now()), ...x })) localStorage.setItem(k, v); }, extra);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(1300);
};
const sheet = () => app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return s ? s.innerText.replace(/\s+/g, ' ').trim() : ''; });
const tap = (re) => app((r) => { const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button,a')].find((x) => x.getClientRects().length && new RegExp(r).test(x.innerText.trim())); b.click(); }, re);
const type = async (v) => { await app(() => { const i = document.getElementById('fmPhone'); i.value = ''; i.focus(); }); await p.type('#fmPhone', v); };

await step('F1 the line on the sign-in page', async () => {
    await start();
    const b = await app(() => { const x = document.getElementById('sgFindMail'); const r = x.getBoundingClientRect(); const g = document.getElementById('signInGateButton').getBoundingClientRect(); return { t: x.textContent, h: r.height, under: r.top >= g.bottom, on: r.bottom <= innerHeight }; });
    check('F1 under the Google button, finger size, on the first screen', b.t === 'New phone? Find which mail I used' && b.h >= 44 && b.under && b.on, b);
    await p.screenshot({ path: `${OUT}/F1.png` });
});

await step('F2 number → mail', async () => {
    await app(() => document.getElementById('sgFindMail').click()); await wait(400);
    check('F2a the popup is over the sign-in page', await app(() => !!document.elementFromPoint(innerWidth / 2, innerHeight - 60)?.closest('.tt-sheet')) && /^Which mail did I use\? Type the mobile number of your business/.test(await sheet()), await sheet());
    await type('98427'); await tap('^Find my mail$'); await wait(300);
    check('F2b half a number: said in words, the server is not asked', !asked.length && /10/.test(await app(() => document.getElementById('fmErr').textContent)));
    await type('98427 12345'); await tap('^Find my mail$'); await wait(700);
    const t = await sheet();
    check('F2c the mail with its middle hidden', /Your bills are in sel••••••an@gmail\.com Tap below and choose this mail\. All your bills come back\. .*Continue with Google Choose the mail shown above.*I cannot open this mail\. Call us$/.test(t) && !/Find my mail/.test(t), t);
    check('F2d only the number and this phone are sent', asked.length === 1 && asked[0].p_phone.replace(/\D/g, '').endsWith('9842712345') && asked[0].p_device.length >= 8 && Object.keys(asked[0]).length === 2, asked);
    check('F2e Google\'s own button is in the popup, over ours', await app(() => { const s = document.querySelector('.fm-google'); const f = s.querySelector('.sg-gface').getBoundingClientRect(); const g = s.querySelector('.sg-greal button').getBoundingClientRect(); return f.height >= 48 && g.top >= f.top - 2 && g.bottom <= f.bottom + 2 && s.querySelector('.sg-gbtn').dataset.state === 'ready'; }));
    check('F2f call button calls DrillRig', await app(() => /^tel:\+91\d{10}$/.test(document.querySelector('a.fm-call').getAttribute('href'))));
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 740, isMobile: true, hasTouch: true }); await wait(120); const bad = await popupProblems(); check(`F2g ${w} fits`, !bad?.length, bad); }
    await p.screenshot({ path: `${OUT}/F2.png` });
});

await step('F3 not found, too many', async () => {
    answer = { ok: true, mails: [] }; await type('9000012345'); await wait(100);
    check('F3a a new number takes the old answer away', !/sel•/.test(await sheet()));
    await tap('^Find my mail$'); await wait(500);
    check('F3b not found: what to do next', /No DrillRig account with this number\. Try the number printed on your bills, or start new with any Google mail\. .*Continue with Google Start new with any mail.*Call us$/.test(await sheet()), await sheet());
    answer = { ok: false, many: true, error: 'Too many tries. Try again after one hour, or call us.' }; await type('9000012346'); await tap('^Find my mail$'); await wait(500);
    check('F3c too many tries', /Too many tries\. Try again after one hour, or call us\..*Call us$/.test(await sheet()), await sheet());
    const n = await app(() => window.__google); await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop().click()); await wait(500);
    check('F3d closed: the sign-in page has its button again', await app((x) => !document.querySelector('.tt-sheet') && !!document.querySelector('#signInGateButton .sg-greal button') && window.__google > x, n));
});

await step('F4 a new mail, but the number has bills', async () => {
    answer = { ok: true, mails: [{ mail: 'sel••••••an@gmail.com', bills: true }] };
    rpcStub('drillrig_my_profile', () => ({ phone: null }));
    const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); const exp = Math.floor(Date.now() / 1000) + 86400; const saved = [];
    rpcStub('drillrig_set_my_phone', (x) => { saved.push(x); return { phone: x.p_phone }; });
    const auth = JSON.stringify({ access_token: `${b({ alg: 'HS256' })}.${b({ sub: 'u-own', exp })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 86400, expires_at: exp, user: { id: 'u-own', email: 'new@example.com', aud: 'authenticated', user_metadata: { full_name: 'Selva' }, app_metadata: {} } });
    const form = async () => {
        await start({ drillrig_auth: auth, borebill_brand: JSON.stringify({ companyName: '' }) });
        // The card comes after the first sync; without a cloud the guide's own row opens the same card.
        await app(() => [...document.querySelectorAll('.fbg-step')].find((x) => /business name/i.test(x.innerText))?.click());
        await p.waitForSelector('#profilePromptOverlay', { timeout: 6000 });
        await app(() => [...document.querySelectorAll('#profilePromptOverlay button')].find((x) => x.textContent === 'Next').click()); await wait(300);
        await p.type('#ppName', 'Second Rigs'); await app(() => document.getElementById('ppPhone').focus()); await p.type('#ppPhone', '9842712345');
        await app(() => [...document.querySelectorAll('#profilePromptOverlay button')].find((x) => /^Save/.test(x.textContent)).click()); await wait(800);
    };
    await form();
    check('F4a asked over the welcome card, before anything is saved', /^Is this your mail\? This number already has DrillRig Your bills are in sel••••••an@gmail\.com Use the old mail No, this is another business$/.test(await sheet()) && !saved.length && await app(() => !!document.elementFromPoint(innerWidth / 2, innerHeight - 50)?.closest('.tt-sheet')), await sheet());
    await p.screenshot({ path: `${OUT}/F4.png` });
    await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop().click()); await wait(300);
    check('F4b × goes back to the form, nothing saved', !saved.length && await app(() => { const x = [...document.querySelectorAll('#profilePromptOverlay button')].find((y) => /^Save/.test(y.textContent)); return x && !x.disabled; }));
    await app(() => [...document.querySelectorAll('#profilePromptOverlay button')].find((x) => /^Save/.test(x.textContent)).click()); await wait(700);
    await tap('^No, this is another'); await wait(900);
    check('F4c another business: saved as before, not asked again', saved.length === 1 && await app(() => JSON.parse(localStorage.getItem('borebill_brand') || '{}').companyName || window.boreBillApp.brand.companyName) === 'Second Rigs', saved);
    saved.length = 0; await form(); await tap('^Use the old mail$'); await wait(3000);
    const g = await app(() => ({ gate: !!document.getElementById('signInGate'), t: document.querySelector('.sg-usemail')?.textContent, auth: !!localStorage.getItem('drillrig_auth') }));
    check('F4d the old mail: signed out, the sign-in page says which mail to choose', g.gate && !g.auth && g.t === 'Choose this mail: sel••••••an@gmail.com' && !saved.length, g);
    await p.screenshot({ path: `${OUT}/F4d.png` });
    answer = { ok: true, mails: [] }; await form(); await wait(400);
    check('F4e a number nobody has: no question', saved.length === 1 && !(await app(() => /Is this your mail/.test(document.body.innerText))));
});

await finish();
