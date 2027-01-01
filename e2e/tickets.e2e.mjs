// Menu > Support > Write to us, My tickets (owner, 24 Dec 2026). The server is faked here; its own rules are in
// tests/sqlTickets.test.js.
import { startHarness, wait } from './harness.mjs';
const { p, OUT, check, app, step, freshCompany, finish, rpcStub, popupProblems, messageProblems, topSheet, closeSheets } = await startHarness('tickets');
const at = (min) => new Date(Date.now() - min * 60000).toISOString();
let T = []; const calls = [];
const stub = (n, fn) => rpcStub(n, (b) => { calls.push([n.replace('drillrig_', ''), b]); return fn(b); });
stub('drillrig_tickets', () => T);
stub('drillrig_ticket_news', () => T.filter((t) => t.news).length);
stub('drillrig_ticket_seen', (b) => { T.find((t) => t.id === b.p_id).news = false; return null; });
stub('drillrig_ticket_send', (b) => { const id = 14 + T.length; T.unshift({ id, kind: b.p.kind, state: 'new', made_at: at(0), last_at: at(0), mine: true, answered: false, news: false, says: [{ us: false, text: b.p.text, at: at(0) }] }); return { ok: true, id }; });
const mineSays = (b, text, o) => { const t = T.find((x) => x.id === b.p_id); t.says.push({ us: false, text, at: at(0) }); Object.assign(t, { answered: false, news: false, last_at: at(0) }, o); return { ok: true }; };
stub('drillrig_ticket_more', (b) => mineSays(b, b.p_text, { state: 'new' }));
stub('drillrig_ticket_close', (b) => mineSays(b, 'I closed this ticket.', { state: 'done' }));
stub('drillrig_ticket_ok', (b) => mineSays(b, b.p_ok ? 'Yes, it is OK now. Thank you.' : 'Not yet.', { state: b.p_ok ? 'done' : 'new' }));
const sent = (n) => calls.filter((c) => c[0] === n);
const size = (w, h = 860) => p.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const person = (role, userId = 'u1') => app((role, userId) => localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId, userName: 'Raju', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms: role === 'office' ? { bills: true } : {}, rigs: [{ id: 'r1', name: 'Rig 1', active: true }], currentRigId: 'r1' })), role, userId);
const open = async (role, userId) => { await person(role, userId); await p.reload({ waitUntil: 'networkidle0' }); await wait(700); };
const menu = async () => { await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(300); };
const tap = async (re) => { const ok = await app((s) => { const re = new RegExp(s); const sh = [...document.querySelectorAll('.tt-sheet')].pop(); const b = [...(sh || document).querySelectorAll('button, a')].find((x) => x.checkVisibility() && re.test(x.innerText.replace(/\s+/g, ' ').trim())); b?.click(); return Boolean(b); }, re.source); await wait(450); return ok; };
const looks = async (name) => {
    for (const [w, h] of [[360, 640], [411, 860], [430, 932]]) {
        await size(w, h); await wait(250);
        const bad = await popupProblems(name); const wide = await app(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.tt-body').scrollWidth > innerWidth + 1);
        check(`${name} ${w}px: nothing on top, nothing outside`, !bad.length && !wide, { bad, wide });
        if (w === 411) { const m = await messageProblems(name, { moves: true }); check(`${name}: a message lies on nothing`, !m.length, m); }
        await p.screenshot({ path: `${OUT}/${name.replace(/ /g, '-')}-${w}.png` });
    }
    await size(411);
};
await size(411); await freshCompany();

await step('not signed in', async () => {
    await menu(); await app(() => [...document.querySelectorAll('.menu-tile')].find((x) => x.querySelector('strong').textContent === 'Support').click()); await wait(500);
    const t = await topSheet();
    check('S1 Menu row opens the Support popup: write, WhatsApp, call, Instagram; no tickets row', /Write to us[\s\S]*WhatsApp[\s\S]*Call[\s\S]*83000 30123[\s\S]*@maniraja__/.test(t) && !/My tickets/.test(t), t);
    await tap(/^Write to us$/);
    check('S2 signed out: told to sign in, nothing is sent', /sign in with Google/.test(await topSheet()) && !sent('ticket_send').length);
    const links = await app(() => [...document.querySelectorAll('.tt-sheet a')].map((a) => a.href.slice(0, 40)));
    check('S3 the links are right', /^https:\/\/wa\.me\/918300030123\?text=/.test(links[0]) && links[1] === 'tel:+918300030123' && /instagram\.com\/maniraja__/.test(links[2]), links);
    await closeSheets();
});
await step('the app opens on a half-typed bill', async () => {
    await open('owner'); const on = await app(() => document.querySelector('.tab-panel.active').id);
    await app(() => window.boreBillApp.openSupport()); await wait(400); await tap(/^Write to us$/); await p.click('#suText'); await p.keyboard.type('First page test'); await tap(/^Send$/); await wait(700);
    const s = sent('ticket_send').pop();
    check('P1 no page was tapped yet: the page on the screen goes with it', s?.[1].p.page === on.replace('tab-', '') && on !== 'tab-brand', { on, page: s?.[1].p.page });
    await closeSheets(); T = []; calls.length = 0;
});
await step('the owner writes', async () => {
    await open('owner'); await app(() => window.boreBillApp.switchTab('tab-history', false, false)); await wait(200); await menu();
    await app(() => [...document.querySelectorAll('.menu-tile')].find((x) => x.querySelector('strong').textContent === 'Support').click()); await wait(600);
    check('W1 nothing sent yet', /My tickets\s+Nothing sent yet/.test(await topSheet()), await topSheet());
    await looks('support');
    await tap(/^Write to us$/);
    await tap(/^Send$/); check('W2 empty: says what to do', /few words/.test(await topSheet()) && !sent('ticket_send').length);
    await p.click('#suText'); await p.keyboard.type('The casing amount is not on the PDF.\n<img src=x onerror=window.__hacked=1>'); await tap(/^Question$/); await tap(/^Problem$/);
    check('W3 letters are counted, what else goes is told', /74 of 1,000 letters/.test(await topSheet()) && !/few words/.test(await topSheet()) && /No customer, no bill, no amount\./.test(await topSheet()) && !/owner of the business can read/.test(await topSheet()), await topSheet());
    await looks('write');
    await closeSheets(); await app(() => window.boreBillApp.openSupport()); await wait(400); await tap(/^Write to us$/);
    check('W4 closed by mistake: the words are still there', /^The casing amount/.test(await app(() => document.getElementById('suText').value)));
    await app(() => { window.__f = window.fetch; window.fetch = () => Promise.reject(new TypeError('Failed to fetch')); }); await tap(/^Send$/); await wait(1500);
    check('W5 no signal: told so, words stay, the button works again', /No signal/.test(await topSheet()) && await app(() => document.getElementById('suText').value.length > 50 && !document.querySelector('.su-big[disabled]')), await topSheet());
    await app(() => { window.fetch = window.__f; });
    await app(() => { const b = [...document.querySelectorAll('.su-big')].pop(); b.click(); b.click(); b.click(); }); await wait(900);
    const s = sent('ticket_send');
    check('W6 three quick taps = one ticket, with page, version and phone, no more', s.length === 1 && s[0][1].p.page === 'history' && /^\d+\.\d+/.test(s[0][1].p.version) && Object.keys(s[0][1].p).sort().join() === 'company,kind,os,page,text,version', s.map((x) => x[1]));
    check('W7 back on Support: 1 sent, the typed words are gone from the phone', /1 sent/.test(await topSheet()) && await app(() => !localStorage.getItem('drillrig_ticket_draft')), await topSheet());
});
await step('help while typing', async () => {
    calls.length = 0; const T0 = T; T = []; const rows = () => app(() => [...document.querySelectorAll('.su-help:not([hidden]) .su-row')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()));
    const type = async (t) => { await app(() => { const b = document.getElementById('suText'); b.value = ''; b.dispatchEvent(new Event('input', { bubbles: true })); }); await p.click('#suText'); await p.keyboard.type(t); await wait(600); };
    const write = async () => { await app(() => window.boreBillApp.openSupport()); await wait(400); await tap(/^Write to us$/); };
    await closeSheets(); await write();
    check('H1 empty box: no help box', !(await rows()).length);
    await type('app is slow'); check('H2 nothing fits: nothing shows, Send is there', !(await rows()).length && await app(() => [...document.querySelectorAll('.su-big')].pop().checkVisibility()));
    await type('pdf varala'); const r1 = await rows();
    check('H3 "pdf varala": Send a bill on WhatsApp, 5 steps, with its picture; the cursor stays in the box', r1.length === 1 && r1[0] === 'Send a bill on WhatsApp 5 steps' && await app(() => document.activeElement.id === 'suText' && !!document.querySelector('.su-help svg.ic3d')), r1);
    await type('casing pipe stock epdi add pannurathu'); const r2 = await rows(); check('H4 two at most', r2.length === 2 && /pipe stock/i.test(r2[0]), r2); await looks('write-help');
    await type('pdf varala'); await tap(/^Send a bill on WhatsApp/); const s = await topSheet();
    check('H5 a tap opens the steps', /^Send a bill on WhatsApp\s+From the Help guide[\s\S]*Save the bill\.[\s\S]*EXAMPLE[\s\S]*Show me[\s\S]*Did this help\?[\s\S]*No, send my message[\s\S]*Yes, thank you/.test(s), s);
    await looks('help-topic');
    await app(() => history.back()); await wait(500); check('H6 phone Back: the words are still in the box', /^Write to us/.test(await topSheet()) && await app(() => document.getElementById('suText').value === 'pdf varala'));
    await tap(/^Send a bill on WhatsApp/); await tap(/^Yes, thank you$/); await wait(300);
    check('H7 Yes: nothing is sent, the words are gone, back on Support', !sent('ticket_send').length && await app(() => !localStorage.getItem('drillrig_ticket_draft') && document.querySelectorAll('.tt-sheet').length === 1 && /Nothing was sent/.test(document.body.innerText)), await topSheet());
    await closeSheets(); await write(); await type('pdf varala'); await tap(/^Send a bill on WhatsApp/);
    await app(() => { window.__f = window.fetch; window.fetch = () => Promise.reject(new TypeError('Failed to fetch')); }); await tap(/^No, send my message$/); await wait(1500);
    check('H8 No, without signal: told so, the words stay', /No signal/.test(await topSheet()) && await app(() => document.getElementById('suText').value === 'pdf varala'), await topSheet());
    await app(() => { window.fetch = window.__f; }); await tap(/^Send a bill on WhatsApp/);
    await app(() => { const b = [...document.querySelectorAll('.su-two .tt-btn')].find((x) => /^No, send/.test(x.innerText)); b.click(); b.click(); }); await wait(900);
    const c = sent('ticket_send'); check('H9 No (two taps): one message goes, with the topic that was opened', c.length === 1 && c[0][1].p.help === 'whatsapp' && c[0][1].p.text === 'pdf varala', c);
    await closeSheets(); await write(); await type('rate change panna mudiyala'); await tap(/^Change my rates|^Rates|rate/i); await tap(/^Show me$/); await wait(500);
    check('H10 Show me: the page opens, no popup is left on it, the words are kept', await app(() => document.querySelector('.tab-panel.active').id === 'tab-rates' && !document.querySelector('.tt-sheet') && /rate change/.test(localStorage.getItem('drillrig_ticket_draft'))), await app(() => document.querySelector('.tab-panel.active').id));
    await app(() => localStorage.removeItem('drillrig_ticket_draft')); T = T0; calls.length = 0;
});
await step('our answer', async () => {
    Object.assign(T[0], { answered: true, news: true, state: 'looking', last_at: at(0) }); T[0].says.push({ us: true, text: 'Thank you for telling us. It is fixed now.\nPlease close the app and open it again.', at: at(0) });
    T.push({ id: 9, kind: 'idea', state: 'done', made_at: at(9000), last_at: at(8000), mine: true, says: [{ us: false, text: 'Add a place to write the diesel shop name. '.repeat(8), at: at(9000) }] }, { id: 8, kind: 'question', state: 'new', made_at: at(5), last_at: at(5), mine: false, by: 'Kumar', says: [{ us: false, text: 'How do I add a pipe?', at: at(5) }] });
    await open('owner'); await menu(); await wait(6200); // the tiles are drawn when the Menu opens
    check('A1 Menu says so by itself', /We answered you/.test(await app(() => [...document.querySelectorAll('.menu-tile')].find((x) => x.querySelector('strong').textContent === 'Support').querySelector('small').textContent)));
    for (let i = 0; i < 20 && !/answered you/.test(await topSheet().catch(() => '')); i += 1) await wait(500);
    check('A1a our answer pops up by itself: what was asked, the answer, Later, Open and reply', /DrillRig\s+answered you[\s\S]*You wrote[\s\S]*casing amount[\s\S]*It is fixed now\.[\s\S]*Later[\s\S]*Open and reply/.test(await topSheet()), await topSheet());
    await looks('answer-popup'); await tap(/^Later$/);
    check('A1b Later: closed, still not read', !sent('ticket_seen').length && !await app(() => document.querySelector('.tt-sheet')));
    await open('owner'); await wait(9000); check('A1c the same answer does not pop up again', !await app(() => document.querySelector('.tt-sheet')));
    await menu(); await p.screenshot({ path: `${OUT}/menu.png` });
    await app(() => window.boreBillApp.openSupport()); await wait(600);
    check('A2 Support: "2 sent, 1 has an answer", New answer', /2 sent, 1 has an answer\s+New answer/.test(await topSheet()), await topSheet());
    await tap(/^My tickets/); const l = await topSheet();
    check('A3 list: mine, then "From your staff" with the name', /Problem\s+#T-14\s+New answer[\s\S]*#T-9\s+Closed[\s\S]*From your staff[\s\S]*How do I add a pipe\?[\s\S]*Kumar · Sent today/.test(l), l);
    await looks('list');
    await tap(/#T-14/); const o = await topSheet();
    check('A4 one ticket: my words, the answer, "Is it OK now?"', /Problem #T-14[\s\S]*You, today[\s\S]*DrillRig\s*, today[\s\S]*It is fixed now\.[\s\S]*Is it OK now\?[\s\S]*Not yet[\s\S]*Yes, thank you/.test(o), o);
    check('A5 typed code is only text', await app(() => !window.__hacked && /<img src=x/.test(document.querySelector('.su-say').innerText)));
    await looks('one');
    check('A6 opened = read: told to the server once, Menu line back', sent('ticket_seen').length === 1 && !/answered/.test(await app(() => [...document.querySelectorAll('.menu-tile')].find((x) => x.querySelector('strong').textContent === 'Support').querySelector('small').textContent)));
    await app(() => { const b = [...document.querySelectorAll('.su-ask .tt-btn')][0]; b.click(); b.click(); }); await wait(800);
    check('A7 "Not yet" (two taps) goes once; the question goes away', sent('ticket_ok').length === 1 && sent('ticket_ok')[0][1].p_ok === false && !/Is it OK now/.test(await topSheet()) && /Not yet\./.test(await topSheet()), await topSheet());
    await p.click('#suMore'); await p.keyboard.type('Only on the second page'); await p.keyboard.press('Enter'); await wait(800);
    check('A8 write more', sent('ticket_more').length === 1 && /Only on the second page/.test(await topSheet()) && await app(() => document.getElementById('suMore').value === ''));
    await app(() => history.back()); await wait(500); check('A9 phone Back: the list, not the app closed', /^My tickets/.test(await topSheet()) || /From your staff/.test(await topSheet()), await topSheet());
    await tap(/#T-14/); await tap(/^Close this ticket$/); check('A9a Close asks once', /You can open it again/.test(await topSheet()) && !sent('ticket_close').length, await topSheet()); await looks('close');
    await app(() => { const b = document.querySelector('.su-close-yes'); b.click(); b.click(); }); await wait(800);
    check('A9b closed: once, the page says so, no Close button', sent('ticket_close').length === 1 && /Closed/.test(await topSheet()) && /ticket is closed\. Write here/.test(await topSheet()) && !/Close this ticket$/m.test(await topSheet()), await topSheet());
    await p.click('#suMore'); await p.keyboard.type('It came back'); await p.keyboard.press('Enter'); await wait(800); check('A9c writing opens it again', /Close this ticket/.test(await topSheet()) && !/This ticket is closed/.test(await topSheet()), await topSheet()); await app(() => history.back()); await wait(500);
    await tap(/How do I add a pipe/); const st = await topSheet();
    check('A10 a staff ticket: read only', /Kumar, today/.test(st) && /answer goes to them/.test(st) && !await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('input')), st);
    await closeSheets();
});
await step('the phone message opens the ticket', async () => {
    Object.assign(T[0], { answered: true, news: false }); await p.goto(`${p.url().split('?')[0].split('#')[0]}?ticket=14`, { waitUntil: 'networkidle0' }); await wait(2500);
    check('P1 ?ticket=14 opens it, the address is clean again', /Problem #T-14/.test(await topSheet()) && !/ticket=/.test(p.url()), { t: await topSheet(), u: p.url() });
    await tap(/^Yes, thank you$/); check('P2 yes = done', sent('ticket_ok').pop()[1].p_ok === true && /OK now\. Thank you/.test(await topSheet())); await closeSheets();
});
await step('staff', async () => {
    T = T.filter((t) => t.id === 8).map((t) => ({ ...t, mine: true, by: null }));
    await open('office', 'u2'); await menu();
    const n = await app(() => [...document.querySelectorAll('.menu-tile')].filter((x) => /^Support/.test(x.innerText.trim()) && x.checkVisibility()).length);
    check('F1 office staff: Support once in the Menu', n === 1, n); await p.screenshot({ path: `${OUT}/menu-staff.png` });
    await app(() => [...document.querySelectorAll('.menu-tile')].find((x) => x.querySelector('strong').textContent === 'Support').click()); await wait(500); await tap(/^Write to us$/);
    check('F2 told that the owner can read it', /owner of the business can read it too/.test(await topSheet())); await looks('write-staff'); await closeSheets();
    await open('viewer', 'u3'); await app(() => window.boreBillApp.openSupport()); await wait(400); await tap(/^Write to us$/);
    check('F3 a view only person can write too', await app(() => document.querySelector('.su-kinds') && [...document.querySelectorAll('.su-big')].pop().checkVisibility())); await closeSheets();
    await open('owner'); await menu(); const own = await app(() => [...document.querySelectorAll('.menu-tile')].filter((x) => /^Support/.test(x.innerText.trim())).length); check('F4 the owner: Support once', own === 1, own);
});
await step('nothing from the person before', async () => {
    await app(() => localStorage.setItem('drillrig_ticket_draft', JSON.stringify({ user: 'someone else', kind: 'idea', text: 'private words' })));
    await app(() => window.boreBillApp.openSupport()); await wait(400); await tap(/^Write to us$/);
    check('X1 words typed by another person on this phone do not show', await app(() => document.getElementById('suText').value === '')); await closeSheets();
});
await finish();
