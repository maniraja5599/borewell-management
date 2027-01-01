// Help guide + What's new (v2.36).
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/help.e2e.mjs                                (in another)
// A: Menu → Help guide: most asked, call, groups, open a topic, "Show me" goes to that screen.
// B: search: finds by word and by sentence (also Tanglish), nothing found → write to us, call us.
// C: What's new: shows once after an update for a user with bills; never for a brand-new user.
import fs from 'node:fs';
const WHATS_NEW_FIRST = JSON.parse(fs.readFileSync(new URL('../src/features/help/whatsNew.json', import.meta.url), 'utf8'))[0].items[0].title;
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems, messageProblems, topSheet } = await startHarness('help');

const shown = (sel) => app((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);
async function until(sel, ms = 8000) {
    for (let t = 0; t < ms; t += 250) { if (await shown(sel)) return true; await wait(250); }
    return false;
}
const sheetTitle = () => app(() => document.querySelector('.tt-overlay .tt-head h2')?.textContent || '');
const tap = async (sel) => { const ok = await app((s) => { const e = [...document.querySelectorAll(s)].pop(); e?.click(); return Boolean(e); }, sel); await wait(400); return ok; };
const looks = async (name) => { for (const [w, h] of [[360, 640], [411, 860], [430, 932], [1280, 800]]) {
    await p.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(250);
    const bad = await popupProblems(name), wide = await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.tt-body').scrollWidth > [...document.querySelectorAll('.tt-sheet')].pop().clientWidth + 1);
    check(`${name} ${w}px: nothing on top, nothing outside`, !bad.length && !wide, { bad, wide });
    if (w === 411) { const m = await messageProblems(name, { moves: true }); check(`${name}: a message lies on nothing`, !m.length, m); }
    await app(() => { const b = [...document.querySelectorAll('.tt-body')].pop(); b.scrollTop = 0; }); await p.screenshot({ path: `${OUT}/${name}-${w}.png` });
} await p.setViewport({ width: 411, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await wait(200); };
const closeSheets = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));

await step('A Help guide from the Menu', async () => {
    await freshCompany();
    await app(() => window.boreBillApp.switchTab('tab-brand'));
    await wait(400);
    const tile = await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /Help guide/.test(b.textContent)) ? true : false);
    check('A1 Menu has a Help guide tile', tile);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /Help guide/.test(b.textContent)).click());
    check('A2 Help guide opens', await until('#helpSearch') && (await sheetTitle()) === 'Help guide', await sheetTitle());
    await wait(300);
    await p.screenshot({ path: `${OUT}/A2-help.png` });
    const r = await app(() => ({ most: [...document.querySelectorAll('.hg-tile > span:last-child')].map((x) => x.innerText.trim()), groups: [...document.querySelectorAll('[data-group]')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()), call: document.querySelector('.su-call')?.href, pics: [...document.querySelectorAll('.hg-sheet .su-row, .hg-tile')].every((x) => x.querySelector('svg.ic3d')) }));
    check('A2 Most asked, Call us with one tap, six groups, What\'s new; every row has its picture', r.most.join() === 'Make a bill,Send a bill on WhatsApp,Record a payment,Change my rates' && r.groups.length === 7 && /^Stock, bits & diesel 5 topics/.test(r.groups[2]) && /What's new/.test(r.groups[6]) && r.call === 'tel:+918300030123' && r.pics, r);
    await looks('help-home');
    await tap('[data-group="stock"]'); check('A3 a group opens its topics', /^Stock, bits & diesel\s+5 topics[\s\S]*Pipe stock and other items/.test(await topSheet()), await topSheet()); await looks('help-group');
    await tap('[data-topic="pipe-stock"]'); const t = await topSheet();
    check('A3 a topic: steps, Good to know closed, example, Show me, Did this help, Call us', /Tap Menu, then Stock\.[\s\S]*Good to know[\s\S]*EXAMPLE[\s\S]*Show me[\s\S]*Did this help\?[\s\S]*No, write to us[\s\S]*Yes, thank you[\s\S]*Call us\s+83000 30123/.test(t) && !/Collar and welding/.test(t), t);
    await app(() => [...document.querySelectorAll('.hg-more summary')].pop().click()); await wait(250); check('A3 Good to know opens', /Collar and welding/.test(await topSheet())); await looks('help-topic');
    await app(() => history.back()); await wait(450); check('A3 phone Back: the group again', /^Stock, bits/.test(await topSheet()), await topSheet());
    await tap('[data-topic="pipe-stock"]'); await app(() => [...document.querySelectorAll('.hg-show')].pop().click()); await wait(700);
    const st = await topSheet(); check('A4 Show me opens Stock, all Help popups are gone', /^Stock/.test(st) && await app(() => document.querySelectorAll('.hg-sheet').length === 0), st); await closeSheets();
    await app(() => window.boreBillApp.openHelp()); await wait(400); await tap('.hg-tile[data-topic="rates"]'); await app(() => document.querySelector('.hg-show').click()); await wait(600);
    const tab = await app(() => document.querySelector('.tab-panel.active')?.id);
    check('A4 Show me opens the Rates screen', tab === 'tab-rates' && !(await shown('#helpSearch')), tab);
    const deadShow = await app(async () => { const a = window.boreBillApp, was = a.menuPages; a.menuPages = () => []; a.openHelp(); await new Promise((r) => setTimeout(r, 200)); document.querySelector('[data-group="stock"]').click(); await new Promise((r) => setTimeout(r, 200)); [...document.querySelectorAll('[data-topic="pipe-stock"]')].pop().click(); await new Promise((r) => setTimeout(r, 200)); const n = document.querySelectorAll('.hg-show').length; a.menuPages = was; return n; });
    check('A5 a page this person does not have: no Show me', deadShow === 0, deadShow); await closeSheets();
});

await step('B search', async () => {
    await app(() => window.boreBillApp.openHelp());
    await until('#helpSearch');
    await wait(150); // the popup puts the cursor on its X after 50 ms; no person types sooner
    await p.type('#helpSearch', 'kaasu'); await wait(250);
    const ids = () => app(() => [...document.querySelectorAll('.hg-list [data-topic]')].map((x) => x.dataset.topic));
    check('B1 "kaasu" finds Record a payment', (await ids())[0] === 'payment', await ids());
    const put = async (v) => { await app((v) => { const s = document.getElementById('helpSearch'); s.value = v; s.dispatchEvent(new Event('input')); }, v); await wait(200); };
    await put('pdf varala'); check('B1 a whole sentence, "pdf varala": the WhatsApp topic first; Write to us and Call us below', (await ids())[0] === 'whatsapp' && /Not here\? Write to us[\s\S]*Call us\s+83000 30123/.test(await topSheet()), await topSheet()); await looks('help-search');
    await put('bill'); const n = (await ids()).length; await tap('.hg-all'); check('B1 many: 8 first, then Show all', n === 8 && (await ids()).length > 20, [n, (await ids()).length]);
    await put('qqqzz <b>'); check('B2 nothing found: said so, Write to us, Call us', /Nothing found for "qqqzz <b>"[\s\S]*Write to us[\s\S]*Call us/.test(await topSheet()), await topSheet());
    await put(''); check('B2 empty again: Most asked', await shown('.hg-tile'));
    await put('pdf varala'); await tap('[data-write]'); check('B3 not signed in: Support opens and says what to do, with Call us', /^Support[\s\S]*sign in with Google first[\s\S]*Call us\s+83000 30123/.test(await topSheet()), await topSheet()); await closeSheets();
    await app(() => { localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Raju', companyId: 'c1', companyName: 'Sri Murugan Borewells', role: 'owner', perms: {}, rigs: [{ id: 'r1', name: 'Rig 1', active: true }], currentRigId: 'r1' })); }); await p.reload({ waitUntil: 'networkidle0' }); await wait(700);
    await app(() => window.boreBillApp.openHelp()); await wait(300); await put('pdf varala'); await tap('.hg-list [data-topic="whatsapp"]'); await app(() => [...document.querySelectorAll('.su-two .tt-btn')].find((x) => /^No, write to us/.test(x.innerText)).click()); await wait(600);
    check('B4 No, write to us: the words I typed are in the box, Help is closed', /^Write to us/.test(await topSheet()) && await app(() => document.getElementById('suText').value === 'pdf varala' && !document.getElementById('helpSearch')), await topSheet());
    await closeSheets(); await app(() => localStorage.removeItem('drillrig_access_v1'));
});

await step("C what's new", async () => {
    // Brand-new user: never shown, and remembered.
    await freshCompany();
    await app(() => localStorage.removeItem('drillrig_whats_new_seen'));
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(6000);
    check("C1 new user: no What's new", (await sheetTitle()) !== "What's new");
    const seen = await app(() => localStorage.getItem('drillrig_whats_new_seen'));
    check('C1 …and it is remembered', !!seen && seen !== '99.0.0', seen);
    // A user with a bill who last saw an older version: shown once.
    await app(() => {
        const a = window.boreBillApp;
        a.history = [{ id: 'old1', billNo: 'SM-90', custName: 'Ravi', snapshot: { docType: 'INVOICE', grandTotal: 1000 }, createdAt: new Date().toISOString() }];
        a.saveHistory?.();
        localStorage.setItem('drillrig_whats_new_seen', '2.35.1');
    });
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(8000);
    check('C2 after an update: no popup by itself (1 Jan 2027)', !(await shown('.hg-news')) && (await sheetTitle()) !== "What's new");
    await app(() => window.boreBillApp.openNotifications()); await wait(700);
    const line = await app(() => document.querySelector('.nt-news')?.textContent || '');
    check('C2 the line "New in DrillRig" is on the Notifications page', /New in DrillRig/.test(line), line);
    await app(() => document.querySelector('.nt-news button, .nt-news .nr-row')?.click());
    check("C2 a tap opens What's new", await until('.hg-news', 3000));
    const t = await app(() => document.querySelector('.hg-news').closest('.tt-overlay').querySelector('.tt-head h2').textContent);
    const items = await app(() => [...document.querySelectorAll('.hg-news .hg-tx strong')].map((e) => e.textContent));
    // newest notes first (whatsNew.json), so check for the newest entry, not a fixed old one
    check('C2 shows the new features', t === "What's new" && items.includes(WHATS_NEW_FIRST), { t, items });
    await p.screenshot({ path: `${OUT}/C2-whatsnew.png` });
    await app(() => document.querySelector('.hg-ok').click());
    await wait(300);
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(6000);
    await app(() => window.boreBillApp.openNotifications()); await wait(700);
    check('C3 read: the line is gone', !(await shown('.hg-news')) && !(await app(() => document.querySelector('.nt-news')?.innerText || '')));
});

await finish();
