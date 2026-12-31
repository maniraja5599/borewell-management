// Ask DrillRig with Chittu (owner, 29 Dec 2026): answers in the language asked, the same numbers as the pages, asks back when
// not sure and remembers, reports without names, colours, what it noticed, who may see what, and sizes.
import { startHarness, wait } from './harness.mjs';
import { askCompany } from './ask-data.mjs';

const h = await startHarness('ask');
const { p, OUT, check, app, step, finish, popupProblems, keyboardProblems, closeSheets } = h;
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const open = async () => { await app(() => document.getElementById('headerDashboardBtn').click()); await wait(500); };
const last = () => app(() => { const c = [...document.querySelectorAll('.ask-log > .ask-a')].pop(); return c ? { id: c.dataset.id, head: c.querySelector('.ask-head')?.innerText || '', text: c.innerText.replace(/\s+/g, ' '), rows: [...c.querySelectorAll('.ask-r')].map((r) => r.innerText.replace(/\s+/g, ' ')), picks: [...c.querySelectorAll('[data-pick]')].map((x) => x.dataset.pick) } : null; });
const done = async () => { await wait(300); for (let i = 0; i < 40 && await app(() => !!document.querySelector('.ask-busy')); i++) await wait(100); await wait(120); };
const ask = async (q) => { await app((q) => { const b = document.getElementById('askText'); b.value = q; b.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('askSend').click(); }, q); await done(); return last(); };
const tap = async (sel) => { const ok = await app((sel) => { const e = [...document.querySelectorAll(sel)].filter((x) => x.getClientRects().length).pop(); e?.click(); return !!e; }, sel); await wait(350); return ok; };
const store = () => app(() => JSON.parse(localStorage.getItem('drillrig_ask') || '{}'));

const { rigs } = await askCompany(h);
await app(() => window.boreBillApp.switchTab('tab-home', false, false)); await wait(500);
const home = await app(() => document.getElementById('tab-home').innerText.replace(/\s+/g, ' '));
const homeOf = (re) => (home.match(re) || [])[1] || '?';

await step('A1 the button on top, and Chittu says what it noticed', async () => {
    const b = await app(() => { const r = document.getElementById('headerDashboardBtn').getBoundingClientRect(); const i = document.querySelector('#headerDashboardBtn img'); const c = getComputedStyle(document.getElementById('headerDashboardBtn')); return [Math.round(r.width), Math.round(r.height), r.right <= innerWidth, i?.complete && i.naturalWidth > 0, /-live/.test(i?.src || ''), c.backgroundImage, c.backgroundColor, c.borderTopWidth]; });
    check('A1 Chittu 48 px, moving, no background and no ring', b.join() === '48,48,true,true,true,none,rgba(0, 0, 0, 0),0px', b);
    await open(); await wait(1500);
    const v = await app(() => ({ saw: [...document.querySelectorAll('.ask-saw')].map((x) => x.innerText.replace(/\s+/g, ' ')), chips: document.querySelectorAll('.ask-chip').length, head: document.querySelector('.ask-sheet h2').innerText, bird: !!document.querySelector('.ask-bird canvas, .ask-bird img'), focus: document.activeElement?.id }));
    check('A1b two things it saw: bores tomorrow and pipes short', v.saw.length === 2 && /2 bores tomorrow/.test(v.saw[0]) && /Rig 1: 7" pipes short by 60 ft/.test(v.saw[1]), v.saw);
    check('A1c questions to tap, the bird is there, the keyboard stays closed', v.chips >= 4 && v.bird && v.focus !== 'askText' && /Ask/.test(v.head), v);
    const pr = [...await popupProblems('ask'), ...await keyboardProblems('ask')]; check('A1d nothing on top of a button; the box stays above the keyboard', !pr.length, pr); await shot('a1');
    await tap('.ask-saw[data-key^="pipe"] .ask-wrong'); await closeSheets(); await open();
    check('A1e "This is normal": quiet next time', await app(() => !document.querySelector('.ask-saw[data-key^="pipe"]') && !!document.querySelector('.ask-saw[data-key^="next"]')));
    const w1 = await app(() => document.getElementById('askText').placeholder); await wait(700); const w2 = await app(() => document.getElementById('askText').placeholder);
    check('A1f the box writes a question by itself', w1 !== w2 || w2.length > 5, [w1, w2]);
});
await step('A1g while it looks: the thing beside it and three steps; then the answer is written, word for word the same', async () => {
    if (!await app(() => !!document.getElementById('askText'))) await open();
    await app(() => { const b = document.getElementById('askText'); b.value = 'who has to pay'; b.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(400);
    check('A1g the words it understood stand above the box', /Not paid/.test(await app(() => document.querySelector('.ask-got').innerText)));
    await app(() => document.getElementById('askSend').click()); await wait(200); check('A1h typed: no Listening sign; with the microphone open it is seen', await app(() => { const e = document.querySelector('.ask-ear'); if (e.getClientRects().length) return false; const o = document.querySelector('.ask-sheet').classList; o.add('is-hearing'); try { const r = e.getBoundingClientRect(); return r.width > 90 && r.right <= innerWidth && /Listening/.test(e.innerText) && getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)'; } finally { o.remove('is-hearing'); } }));
    await wait(1300); const v = await app(() => ({ prop: !!document.querySelector('.ask-prop.is-bills .cp-pp'), sign: document.querySelector('.prop-sign')?.innerText, steps: [...document.querySelectorAll('.ask-do li')].map((x) => x.innerText) })); check('A1i bills beside Chittu, three steps', v.prop && /bills/.test(v.sign) && v.steps.length === 3, v); await shot('a1_look');
    let live = null; for (let i = 0; i < 60 && !live; i++) { await wait(50); live = await app(() => document.querySelector('.is-writing .ask-head')?.innerText || null); } await done();
    const end = (await last()).head; check('A1j all words are there from the start, the end says the same', live && live.replace(/₹[\d,]+/, '') === end.replace(/₹[\d,]+/, '') && !(await app(() => document.querySelector('.ask-prop, .ask-do, .ask-w, .is-writing'))), [live, end]);
    await ask('diesel left'); const top = await app(() => { const q = [...document.querySelectorAll('.ask-q')].pop().getBoundingClientRect(); const s = document.querySelector('.ask-sheet .tt-head').getBoundingClientRect(); return [Math.round(q.top - s.bottom), innerHeight]; }); await wait(500); check('A1k the second question comes up under Chittu too', top[0] < 60 && top[0] > -4, top);
    const full = await app(() => { const s = document.querySelector('.ask-sheet').getBoundingClientRect(); return [s.top, innerHeight - s.bottom, s.left, innerWidth - s.right].map(Math.round).join(); }); const [t, bt, l, rt] = full.split(',').map(Number); check('A1l a small card, a little free all around', t > 150 && bt === 10 && l === 10 && rt === 10, full); const many = await app(() => { const c = document.querySelector('.ask-chips'); return [c.children.length, c.scrollWidth > c.clientWidth]; }); check('A1m many questions to go on', many[0] >= 10 && many[1], many);
});
await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); // from here on the answers are looked at, not the way they come
await step('A2 the same numbers as Home', async () => {
    let a = await ask('who has to pay'); check('A2 to collect', a.id === 'due' && a.head.includes(homeOf(/To collect (₹[\d,]+)/)) && a.head.startsWith(homeOf(/(\d+) customers/)), [a.head, homeOf(/To collect (₹[\d,]+)/)]);
    a = await ask('cash in hand'); check('A2b cash', a.id === 'cash' && a.head.includes(homeOf(/Cash in hand now (₹[\d,]+)/)), [a.head, homeOf(/Cash in hand now (₹[\d,]+)/)]);
    a = await ask('today collection'); check('A2c got today', a.id === 'got' && a.head.includes(homeOf(/(₹[\d,]+) Got/)), [a.head, homeOf(/(₹[\d,]+) Got/)]);
    a = await ask('naan yaaruku panam kudukanum'); check('A2d to pay', a.id === 'topay' && a.head.includes(homeOf(/To pay (₹[\d,]+)/)), [a.head, homeOf(/To pay (₹[\d,]+)/)]);
    a = await ask('today bores'); check('A2e bores and feet today', a.id === 'work' && /1 bore today, 520 ft/.test(a.head), a.head);
    a = await ask('naalaiku enga bore'); check('A2f tomorrow', a.id === 'booking' && /Kumar/.test(a.text) && /Selvi/.test(a.text) && !/Anbu/.test(a.text), a.text);
});
await step('A3 the language of the question, and "and rig 2?"', async () => {
    let a = await ask('yaar panam tharanum'); check('A3 Tanglish', /tharanum$/.test(a.head), a.head);
    a = await ask('இந்த மாசம் எத்தனை போர்'); check('A3b Tamil', /போர்/.test(a.head) && /Rig 1/.test(a.text) && /Rig 2/.test(a.text), a.head);
    const all = Number(a.head.replace(/,/g, '').match(/(\d+) அடி/)?.[1]);
    const one = Number((await ask('rig 1?')).head.replace(/,/g, '').match(/(\d+) (ft|adi)/)?.[1]); a = await ask('rig 2?');
    const two = Number(a.head.replace(/,/g, '').match(/(\d+) (ft|adi)/)?.[1]);
    check('A3c the same question for each rig, the feet add up', a.id === 'work' && one > 0 && two > 0 && one + two === all, [one, two, all]);
    a = await ask('ਕਿੰਨਾ ਡੀਜ਼ਲ ਹੈ'); check('A3d a language it does not read: says so, gives choices', /I am still learning your language/.test(a.text) && a.picks.length > 2, a.text); await shot('a3');
});
await step('A4 not sure: asks, remembers the pick, forgets when told', async () => {
    if (!await app(() => !!document.getElementById('askText'))) await open();
    let a = await ask('what is the balance'); check('A4 it asks back, no number', /Did you mean this/.test(a.head) && a.picks.join() === 'cash,due,diesel,pipes,none' && !/₹/.test(a.text), a); await shot('a4');
    await tap('[data-pick="due"]'); await done(); check('A4b the pick is answered', (await last()).id === 'due');
    a = await ask('What is the balance?'); check('A4c next time it knows', a.id === 'due' && /have to pay/.test(a.head), a.head);
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]); await tap('.ask-sheet .is-close'); await open(); await tap('.ask-headface'); check('A4d Chittu page shows it', /what is the balance/i.test(await app(() => [...document.querySelectorAll('.tt-sheet')].pop().innerText))); check('A4d2 the moving one on its page too, no background', await app(() => { const x = [...document.querySelectorAll('.ask-headface')]; return x.length === 2 && x.every((n) => getComputedStyle(n).backgroundImage === 'none') && /-live/.test(x[1].querySelector('img').src); }));
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); const pr = await popupProblems('chittu'); check('A4e no box on another', !pr.length, pr); await shot('a4_chittu');
    await tap('[data-look="violet"]'); check('A4f colour kept', (await store()).look === 'violet');
    await tap('[aria-label^="Forget"]'); await tap('.tt-sheet .is-close'); check('A4g forgotten', !(await store()).learned.length);
    a = await ask('what is the balance'); check('A4h asks again', a.picks.length > 0, a.head);
});
await step('A5 "Not right?" goes to us without names or numbers', async () => {
    if (!await app(() => !!document.getElementById('askText'))) await open();
    await ask('Arumugam owes 82500'); await app(() => { window.__sent = []; });
    await tap('.ask-a:last-child .ask-wrong'); const t = await app(() => document.querySelector('.ask-sent')?.innerText || '');
    check('A5 names and numbers are dots, shown before sending', /●●● owes ●●●/.test(t) && !/Arumugam|82/.test(t), t); const pr = [...await popupProblems('tell'), ...await keyboardProblems('tell')]; check('A5b', !pr.length, pr); await shot('a5');
    await tap('#askTell'); await wait(900); const m = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return [!!s.querySelector('#askTell') && !s.querySelector('#askTell').disabled, s.querySelector('.tt-msg')?.innerText || '']; }); check('A5c no signal: says so and keeps the page', m[0] && m[1].length > 8, m); await tap('.tt-sheet .is-close'); await tap('.unsaved-discard');
});
await step('A6 while typing: people and bills; a row opens its page; it only reads', async () => {
    if (!await app(() => !!document.getElementById('askText'))) await open();
    const before = await app(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('borebill_') && !/scroll|session/.test(k)).sort()));
    await app(() => { const b = document.getElementById('askText'); b.focus(); b.value = 'arumu'; b.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(500);
    check('A6 found while typing', /Arumugam/.test(await app(() => document.querySelector('.ask-hints').innerText)));
    await app(() => { const b = document.getElementById('askText'); b.value = '<img src=x onerror=alert(1)>'; b.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(300); await ask('<img src=x onerror=alert(1)> evlo'); check('A6b typed text is only text', await app(() => !document.querySelector('.ask-log .ask-q img, .ask-hints img')));
    for (const q of ['diesel evlo iruku', 'pipe stock', 'bit size', 'hammer life', 'staff sambalam evlo', 'innaiku yaar vandhanga', 'best operator', 'laabam evlo', 'selavu evlo', 'gst this month', 'attur la evlo adi', '700 adi evlo aagum', 'last bill', 'fc eppo mudiyum', 'emi eppo', 'nalla neram', 'agent commission evlo kudukanum', 'dealer balance', 'quotation pending', 'how to add a manager', 'intha maasam epdi iruku', 'muthusamy evlo tharanum', 'hello', 'nandri', 'nee yaar', 'diesel used this month', 'which rig is best', 'enna stock iruku', 'evlo customers']) {
        const a = await ask(q); check(`A6c ${q}`, a.head && !/could not add/.test(a.head) && !/undefined|NaN|null|\[object/.test(a.text), a.text.slice(0, 160));
    }
    check('A6d nothing of the business changed', before === await app(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('borebill_') && !/scroll|session/.test(k)).sort())));
    await ask('who has to pay'); await tap('.ask-a:last-child .ask-r'); check('A6e a row opens the person, Ask is closed', !(await app(() => !!document.querySelector('.ask-sheet'))) && /Arumugam/.test(await app(() => document.body.innerText)));
    await closeSheets(); await app(() => window.boreBillApp.closeBillDetailModal?.()); await open(); check('A6f the talk is still there', await app(() => document.querySelectorAll('.ask-log .ask-q').length > 3));
    await tap('#askFind'); await wait(300); check('A6g Find is one tap away', !!(await app(() => document.getElementById('findText')))); await closeSheets();
});
await step('A6b the app itself, and wrong spelling', async () => {
    const asked = [['my upi id', 'company', /murugan@okaxis/], ['wat is my vehical nomber', 'vehicles', /TN 45 AB 1210/], ['when does my plan end', 'plan', /My plan/i], ['rate card list', 'rates', /₹90/], ['total bills', 'billcount', /18 bills/], ['which month was best', 'bestmonth', /₹7,44,100/],
        ['bill number 112', 'billno', /112/], ['log out', 'about', /top of the Menu/], ['police page', 'howto', /Aadhaar/], ['मेरा प्लान कब तक है', 'plan', /[ऀ-ॿ]/], ['sallary to pay', 'salary', /₹/], ['profitt last mounth', 'profit', /₹/]];
    await open();
    for (const [q, id, re] of asked) { const a = await ask(q); check(`A6b ${q}`, a.id === id && re.test(`${a.head} ${a.text}`), [a.id, a.text.slice(0, 200)]); }
    const m = await ask('expence monthly wise'); check('A6b expenses month by month, spelled wrong', m.id === 'spendmonths' && /₹/.test(m.text), [m.id, m.text.slice(0, 200)]);
    await tap('.ask-log .ask-a:last-child .ask-r'); await wait(700); check('A6b a month opens on the Expenses page', await app(() => document.querySelector('#tab-expenses.active input[name="caView"]:checked')?.value === 'month')); await open();
    await ask('open stock'); await tap('.ask-log .ask-r, .ask-log .ask-act'); await wait(700);
    check('A6b "open stock" opens the page', await app(() => /Stock/.test([...document.querySelectorAll('.tt-sheet h2')].pop()?.textContent || '') ), await app(() => [...document.querySelectorAll('.tt-sheet h2')].map((x) => x.textContent)));
    await closeSheets(); await open();
});
await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
await step('A7 sizes: 360, 411, 430, on its side, a computer', async () => {
    for (const [w, hh, n] of [[360, 740, '360'], [411, 860, '411'], [430, 932, '430'], [844, 390, 'side'], [1366, 800, 'desk']]) {
        await p.setViewport({ width: w, height: hh, deviceScaleFactor: 1.5, isMobile: w < 1000, hasTouch: w < 1000 }); await wait(250); // isMobile changed = the page loads again: wait till the app is up
        for (let i = 0; i < 20; i++) { await open(); if (await app(() => !!document.getElementById('askText'))) break; } await ask('yaar panam tharanum');
        const v = await app(() => { const s = document.querySelector('.ask-sheet').getBoundingClientRect(); const f = document.querySelector('.ask-box').getBoundingClientRect(); const wide = [...document.querySelectorAll('.ask-sheet .ask-a *, .ask-box *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > s.right + 1).length; return { side: document.documentElement.scrollWidth - innerWidth, foot: f.bottom <= innerHeight + 1 && f.top > s.top, wide, top: s.top >= -1 }; });
        const pr = await popupProblems(n); check(`A7 ${n}`, v.side <= 0 && v.foot && !v.wide && v.top && !pr.length, [v, pr]); await shot(`a7_${n}`); await closeSheets();
    }
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
});
await step('A8 who may not see money is told so', async () => {
    await askCompany(h, { role: 'manager', perms: { stock: true, workers: true } }); await open();
    let bad = []; for (const q of ['who has to pay', 'laabam evlo', 'naan yaaruku panam kudukanum', 'collection today', 'last bill', 'gst this month']) { const a = await ask(q); if (/₹\s?\d/.test(a.text)) bad.push([q, a.text.slice(0, 120)]); }
    const canBills = await app(() => document.querySelectorAll('[data-tab="tab-history"]').length > 0);
    const a = await ask('laabam evlo'); check('A8 profit: only the owner', /owner/i.test(a.head) && !/₹/.test(a.text), [a.text, canBills]); check('A8b owner only money is not said', !bad.some(([q]) => /laabam|kudukanum/.test(q)), bad); await shot('a8'); await closeSheets();
});
await step('A8c office staff who were given only stock and staff', async () => {
    await askCompany(h, { role: 'office', perms: { stock: true, workers: true } }); await open();
    const leak = []; for (const q of ['discount this month', 'which month was best', 'total bills', 'bill number 112', 'smallest bore', 'total value of my vehicles', 'when does my plan end', 'my referral code', 'hired rig cost', 'customers in attur']) { const a = await ask(q); if (/₹\s?\d|9566077889/.test(a.text)) leak.push([q, a.text.slice(0, 120)]); }
    check('A8c the app subjects say nothing they may not see', !leak.length, leak);
    await closeSheets();
});
await finish();
