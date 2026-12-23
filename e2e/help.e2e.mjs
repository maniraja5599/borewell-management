// Help guide + What's new (v2.36).
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/help.e2e.mjs                                (in another)
// A: Menu → Help guide: groups, open a topic, "Show me" goes to that screen.
// B: search: finds by word (also Tanglish), nothing found → ask on WhatsApp.
// C: What's new: shows once after an update for a user with bills; never for a brand-new user.
import fs from 'node:fs';
const WHATS_NEW_FIRST = JSON.parse(fs.readFileSync(new URL('../src/features/help/whatsNew.json', import.meta.url), 'utf8'))[0].items[0].title;
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish } = await startHarness('help');

const shown = (sel) => app((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);
async function until(sel, ms = 8000) {
    for (let t = 0; t < ms; t += 250) { if (await shown(sel)) return true; await wait(250); }
    return false;
}
const sheetTitle = () => app(() => document.querySelector('.tt-overlay .tt-head h2')?.textContent || '');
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
    const r = await app(() => ({ groups: document.querySelectorAll('.hg-gtitle').length, topics: document.querySelectorAll('.hg-topic').length, news: !!document.querySelector('.hg-newsbtn') }));
    check('A2 groups, topics and What\'s new link', r.groups === 5 && r.topics >= 15 && r.news, r);
    await app(() => document.querySelector('.hg-topic[data-topic="rates"] .hg-head').click());
    await wait(250);
    const open = await app(() => { const t = document.querySelector('.hg-topic[data-topic="rates"]'); return { open: t.classList.contains('is-open'), steps: t.querySelectorAll('.hg-steps li').length }; });
    check('A3 topic opens with numbered steps', open.open && open.steps >= 3, open);
    await p.screenshot({ path: `${OUT}/A3-topic.png` });
    await app(() => document.querySelector('.hg-topic[data-topic="rates"] .hg-go').click());
    await wait(500);
    const tab = await app(() => document.querySelector('.tab-panel.active')?.id);
    check('A4 Show me opens the Rates screen', tab === 'tab-rates' && !(await shown('#helpSearch')), tab);
});

await step('B search', async () => {
    await app(() => window.boreBillApp.openHelp());
    await until('#helpSearch');
    await wait(150); // the popup puts the cursor on its X after 50 ms; no person types sooner
    await p.type('#helpSearch', 'kaasu');
    await p.waitForFunction(() => document.querySelector('.hg-topic.is-open'), { timeout: 5000 }).catch(() => {}); // the list follows the typing a moment later
    const first = await app(() => document.querySelector('.hg-topic')?.dataset.topic);
    check('B1 "kaasu" finds Record a payment', first === 'payment', first);
    const opened = await app(() => document.querySelector('.hg-topic')?.classList.contains('is-open'));
    check('B1 best match opens by itself', opened);
    await p.screenshot({ path: `${OUT}/B1-search.png` });
    await app(() => { const s = document.getElementById('helpSearch'); s.value = 'qqqzz'; s.dispatchEvent(new Event('input')); });
    await wait(200);
    check('B2 nothing found → Ask on WhatsApp', await shown('.hg-empty'));
    await closeSheets();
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
    check("C2 after an update: What's new opens", await until('.hg-news', 12000));
    const t = await sheetTitle();
    const items = await app(() => [...document.querySelectorAll('.hg-news .hg-tx strong')].map((e) => e.textContent));
    // newest notes first (whatsNew.json), so check for the newest entry, not a fixed old one
    check('C2 shows the new features', t === "What's new" && items.includes(WHATS_NEW_FIRST), { t, items });
    await p.screenshot({ path: `${OUT}/C2-whatsnew.png` });
    await app(() => document.querySelector('.hg-ok').click());
    await wait(300);
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(6000);
    check('C3 only once', !(await shown('.hg-news')));
});

await finish();
