// My mobile number on the Menu card (owner pick A, 23 Dec 2026) and the compressor colours. The server is faked with rpcStub.
import { startHarness, wait } from './harness.mjs';
const { p, OUT, check, app, step, freshCompany, finish, rpcStub, popupProblems } = await startHarness('mynumber');
let saved = '+919842712345'; const calls = [];
rpcStub('drillrig_my_profile', () => ({ phone: saved }));
rpcStub('drillrig_set_my_phone', (b) => { calls.push(b.p_phone); saved = b.p_phone; return { phone: saved }; });
await freshCompany();
const menu = () => app(() => window.boreBillApp.switchTab('tab-brand', false, false));
const signIn = (id) => app((i) => {
    document.getElementById('accSignedOut').hidden = true; document.getElementById('accSignedIn').hidden = false;
    document.getElementById('accName').textContent = 'Murugan'; document.getElementById('accEmail').textContent = 'murugan@example.com';
    window.boreBillApp.showMyNumber({ id: i, email: 'murugan@example.com' });
}, id);
const row = () => app(() => { const r = document.getElementById('myNumRow'); return { on: r.offsetParent !== null, t: r.innerText.replace(/\s+/g, ' ').trim(), h: Math.round(r.getBoundingClientRect().height) }; });
const size = (w) => p.setViewport({ width: w, height: 860, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const type = async (t) => { await app(() => { const i = document.getElementById('myPhoneIn'); i.focus(); i.select(); }); await p.keyboard.type(t); };
const saveBtn = () => app(() => document.querySelector('.mynum-save').click());
const sheets = () => app(() => document.querySelectorAll('.tt-sheet').length);

await step('N1 the row', async () => {
    await size(411); await menu(); await wait(300);
    check('N1 signed out: no row', !(await row()).on);
    await signIn('u1'); await wait(900);
    const r = await row();
    check('N2 under the Gmail: number, "My mobile number", Change; easy to tap', r.on && r.t === '98427 12345 My mobile number Change' && r.h >= 48, r);
    for (const w of [360, 411, 430]) {
        await size(w); await wait(200);
        const o = await app(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(); const [a, n, c, k] = ['#accSignedIn', '#myNumRow', '#accChips', '#accountCard'].map(q); return { order: a.bottom <= n.top && n.bottom <= c.top + 1, inside: n.left > k.left && n.right < k.right, wide: document.documentElement.scrollWidth > innerWidth + 1 }; });
        check(`N3 ${w}px: Gmail, number, chips in this order; nothing sticks out`, o.order && o.inside && !o.wide, o);
        await p.screenshot({ path: `${OUT}/n_menu_${w}.png` });
    }
    await size(411);
});
await step('N4 change it', async () => {
    await app(() => document.getElementById('myNumRow').click()); await wait(500);
    const t = await app(() => document.querySelector('.tt-sheet').innerText);
    check('N4 popup: number now, still the same Gmail, the bill number row', /Now 98427 12345/.test(t) && /still sign in with murugan@example\.com/.test(t) && /Change the number on bills/.test(t), t);
    for (const w of [360, 430, 411]) { await size(w); await wait(200); const bad = await popupProblems('number'); check(`N4b ${w}px: nothing on top of anything`, !bad.length, bad); }
    await p.screenshot({ path: `${OUT}/n_popup.png` });
    await type('90031 234'); await saveBtn(); await wait(200);
    const e = await app(() => document.getElementById('myPhoneErr').textContent);
    check('N5 a wrong number says why, nothing is sent', /10-digit/.test(e) && !calls.length, e);
    await p.screenshot({ path: `${OUT}/n_wrong.png` });
    await type('9842712345'); await saveBtn(); await wait(200);
    check('N6 the same number: told so, nothing is sent', /have now/.test(await app(() => document.getElementById('myPhoneErr').textContent)) && !calls.length);
    await type('9003123456'); await saveBtn(); await wait(900);
    const r = await row();
    check('N7 saved once, popup closed, the card shows the new number', calls.join() === '+919003123456' && !(await sheets()) && /^90031 23456/.test(r.t), { calls, r });
    await p.screenshot({ path: `${OUT}/n_saved.png` });
});
await step('N8 no signal, bills number, sign out', async () => {
    await app(() => { window.__fetch = window.fetch; window.fetch = () => Promise.reject(new TypeError('Failed to fetch')); });
    await app(() => document.getElementById('myNumRow').click()); await wait(400);
    await type('9111122222'); await saveBtn(); await wait(1500);
    const e = await app(() => document.getElementById('myPhoneErr')?.textContent);
    check('N8 no signal: says it is not changed, the old number stays', /not changed/i.test(e || '') && /^90031/.test((await row()).t), e);
    await app(() => { window.fetch = window.__fetch; });
    await app(() => document.getElementById('myNumBills').click()); await wait(600);
    check('N9 "number on bills" opens Company profile', !(await sheets()) && await app(() => document.getElementById('set-view-company')?.offsetParent !== null));
    await menu(); await wait(300);
    await app(() => window.boreBillApp.showMyNumber(null)); await wait(200);
    check('N10 signed out: row and kept number are gone', !(await row()).on && await app(() => !localStorage.getItem('drillrig_my_phone')));
});
await step('K compressor colour', async () => {
    const rig = await app(() => { window.boreBillApp.openVehicles({ }); return true; }); await wait(500);
    await app(() => document.querySelector('.un-rigcard')?.click()); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-btn')].find((b) => /Add vehicle/.test(b.textContent)).click()); await wait(500);
    const vis = () => app(() => { const b = document.querySelector('.er-colors'); return !!b && b.offsetParent !== null; });
    check('K1 a support lorry has no compressor colours', rig && !(await vis()));
    await app(() => [...document.querySelectorAll('.tt-sheet label')].filter((l) => /^\s*Compressor\s*$/.test(l.textContent)).map((l) => l.querySelector('input')).find((i) => i && i.name.startsWith('unType')).click()); await wait(300);
    const c = await app(() => [...document.querySelectorAll('.er-color')].map((l) => ({ t: l.textContent.trim(), on: l.querySelector('input').checked, w: Math.round(l.getBoundingClientRect().width), cut: l.scrollWidth > l.clientWidth + 1 })));
    check('K2 a compressor: six colours, yellow first and ticked, no word cut', await vis() && c.length === 6 && c[0].t === 'Yellow' && c[0].on && !c.some((x) => x.cut), c);
    await app(() => document.querySelector('.er-colors').scrollIntoView({ block: 'center' })); await wait(200);
    await p.screenshot({ path: `${OUT}/k_pick.png` });
    await app(() => document.querySelector('.er-color input[value=white]').click());
    await app(() => document.querySelector('.tt-head-save').click()); await wait(600);
    const v = await app(() => ({ color: window.boreBillApp && JSON.parse(localStorage.getItem('borebill_vehicles') || '[]').find((x) => x.type === 'compressor')?.color, pic: document.querySelector('.un-ic[data-art=compressor], .un-ic[data-art=wind]')?.dataset.color }));
    check('K3 saved white; its picture in the list is white', v.pic === 'white', v);
    await p.screenshot({ path: `${OUT}/k_list.png` });
});
await finish();
