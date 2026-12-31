// 1, 2 and 12 rigs (owner, 22 Dec 2026): "Which rig?" is asked only when it is needed, is one line with a
// list when there are many or long names, office staff need no rig; and a finger on a popup never moves the page.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish } = await startHarness('manyrigs');
const NAMES = ['Rig 1', 'Rig 2', 'TN 45 AB 1234', 'TN 34 BC 5678 Ashok Leyland', 'Rig 5', 'Rig 6', 'KA 01 MN 9087', 'Rig 8', 'Rig 9', 'Rig 10', 'TN 28 CD 4455', 'Rig 12'];
const id = (i) => `00000000-0000-4000-8000-0000000000${10 + i}`;
async function rigs(n) {
    await app((NAMES, ids, n) => {
        const rigs = NAMES.slice(0, n).map((name, i) => ({ id: ids[i], name, bill_prefix: `R${i + 1}`, is_default: !i, active: true, archived: false }));
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Co', role: 'owner', perms: {}, rigs, companies: [], invites: [], currentRigId: rigs[0].id, updatedAt: Date.now() }));
    }, NAMES, NAMES.map((_, i) => id(i)), n);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
}
const tile = async (t) => {
    await app((t) => { document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()); window.boreBillApp.switchTab('tab-brand', false, false); [...document.querySelectorAll('#menuTiles .menu-tile')].find((x) => x.querySelector('strong').textContent === t).click(); }, t);
    await wait(400);
};
const click = async (src) => { const ok = await app((src) => { const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button')].find((x) => new RegExp(src).test(x.innerText.trim())); b?.click(); return !!b; }, src); await wait(350); return ok; };
const top = () => app(() => {
    const s = [...document.querySelectorAll('.tt-sheet')].pop() || document.querySelector('#tab-expenses.active');
    const b = s.getBoundingClientRect();
    const spill = [...s.querySelectorAll('.tt-seg label, .rp-line, .tt-pick')].filter((l) => l.getClientRects().length).filter((l) => { const r = l.getBoundingClientRect(); return r.right > b.right + 1 || r.left < b.left - 1 || l.scrollWidth > l.clientWidth + 1; }).map((l) => l.innerText);
    return { title: s.querySelector('h2')?.textContent || '', line: s.querySelector('.rp-line strong')?.textContent || '', rows: [...s.querySelectorAll('.tt-pick')].filter((x) => !x.hidden).map((x) => x.querySelector('strong').textContent), rigs: [...s.querySelectorAll('.sf-rigs label')].map((l) => l.innerText.trim()), rigBox: s.querySelector('.sf-rigs')?.innerText.trim(), spill };
});
const fill = (sfx, v) => app((sfx, v) => { const i = [...document.querySelectorAll(`input[id^="sf${sfx}"]`)].pop(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, sfx, v);
const type = (k) => app((k) => [...document.querySelectorAll(`.wrk-${k}`)].pop().click(), k);

await freshCompany();
await step('MR1 one rig: no rig question; saved on that rig; office staff saved with no rig', async () => {
    await rigs(1);
    await tile('Staff'); await click('^Add staff');
    check('MR1a nothing asked', (await top()).rigBox === '', await top());
    await fill('Name', 'Kumar'); await fill('Phone', '9876500001'); await fill('Amt', '900');
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.sf-form .tt-btn.is-pri')].pop().click()); await wait(500);
    await click('^Add staff'); await type('office'); await wait(150);
    check('MR1b office: says no rig needed', /No rig needed/.test((await top()).rigBox), await top());
    await fill('Name', 'Priya'); await fill('Phone', '9876500002'); await fill('Amt', '600');
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.sf-form .tt-btn.is-pri')].pop().click()); await wait(500);
    const w = await app(() => window.boreBillApp.loadFromStorage('borebill_workers', []).map((x) => [x.name, x.type, x.rigId]));
    check('MR1c Kumar on Rig 1, Priya with no rig', w.some((x) => x[0] === 'Kumar' && x[2] === id(0)) && w.some((x) => x[0] === 'Priya' && x[2] === null), w);
});
await step('MR2 two rigs with short names: buttons as before', async () => {
    await rigs(2); await tile('Staff'); await click('^Add staff');
    const t = await top();
    check('MR2 Rig 1 | Rig 2 | Office', t.rigs.join('|') === 'Rig 1|Rig 2|Office' && !t.line, t);
});
await step('MR3 twelve rigs: one line everywhere, nothing spills', async () => {
    await rigs(12);
    for (const [t, then] of [['Staff'], ['Staff', '^Add staff'], ['Staff', '^Mark today'], ['Expenses'], ['Profit & Loss'], ['Stock'], ['Stock', '^Bits'], ['Stock', '^Casing pipes 7'], ['Work log', '^Month report']]) {
        await tile(t); if (then) await click(then);
        const s = await top();
        check(`MR3 ${t}${then ? ` ${then}` : ''}: one line, no spill`, !!s.line && s.spill.length === 0, s);
    }
});
await step('MR4 the list: search, pick, office', async () => {
    await tile('Stock');
    await app(() => document.querySelector('.tt-sheet .rp-line').click()); await wait(400);
    let s = await top();
    check('MR4a all 12 in the list, no spill', s.rows.length === 12 && !s.spill.length, s);
    await p.screenshot({ path: `${OUT}/mr4-list.png` });
    await app(() => { const i = document.querySelector('.tt-sheet input[type=search]'); i.value = '34bc'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(100);
    s = await top();
    check('MR4b search "34bc" finds the Leyland', s.rows.join() === 'TN 34 BC 5678 Ashok Leyland', s.rows);
    await app(() => [...document.querySelectorAll('.tt-pick')].find((x) => !x.hidden).click()); await wait(350);
    s = await top();
    check('MR4c picked: Stock shows that rig', s.title === 'Stock' && s.line === 'TN 34 BC 5678 Ashok Leyland', s);
});
await step('MR5 New Bill with 12 rigs: one line, picking moves the bill to that rig', async () => {
    await app(() => { document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()); window.boreBillApp.switchTab('tab-bill', false, false); window.boreBillApp.startNewBill({ fresh: true, quiet: true }); }); await wait(500);
    const b = await app(() => ({ cards: document.querySelectorAll('#nbRigBox .nbrig-card').length, line: document.querySelector('#nbRigBox .rp-line strong')?.textContent }));
    check('MR5a one line, no cards', b.cards === 0 && b.line === 'Rig 1', b);
    await app(() => document.querySelector('#nbRigBox .rp-line').click()); await wait(350);
    await app(() => document.querySelectorAll('.tt-pick')[9].click()); await wait(400);
    const cur = await app(() => ({ id: JSON.parse(localStorage.getItem('drillrig_access_v1')).currentRigId, t: document.getElementById('nbRigBox').innerText }));
    check('MR5b Rig 10 is the bill\'s rig', cur.id === id(9) && /Rig 10/.test(cur.t), cur);
});
await step('MR6 a finger on a popup: the page behind stays, the popup list moves', async () => {
    const cdp = await p.target().createCDPSession();
    const swipe = async (x, y, dy) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + dy * i / 8 }] }); await wait(12); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(250);
    };
    const pos = () => app(() => ({ page: Math.round(scrollY + document.body.scrollTop), list: Math.round([...document.querySelectorAll('.tt-body')].pop()?.scrollTop || 0) }));
    await app(() => { document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()); window.boreBillApp.switchTab('tab-brand', false, false); document.querySelector('.app-main').style.minHeight = '3000px'; }); await wait(300);
    await swipe(195, 600, -300);
    const free = await pos();
    check('MR6a no popup: the page moves (the test can see it)', free.page > 100, free);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((x) => /Help guide/.test(x.innerText)).click()); await wait(700);
    const a = await pos();
    await swipe(195, 700, -400);
    const b = await pos();
    check('MR6b popup list moves, page does not', b.list > 100 && b.page === a.page, { a, b });
    for (let i = 0; i < 4; i++) await swipe(195, 300, 450);
    await swipe(195, 60, 300); await swipe(195, 130, -100);
    const c = await pos();
    check('MR6c past the top, on the dark part and on the title: page stays', c.page === a.page && c.list === 0, c);
    await app(() => document.querySelector('.tt-sheet .is-close').click()); await wait(400);
    await swipe(195, 600, -200);
    check('MR6d popup closed: the page moves again', (await pos()).page > a.page + 50, await pos());
});
await finish();
