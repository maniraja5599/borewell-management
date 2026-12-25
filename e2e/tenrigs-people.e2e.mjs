// 12 rigs, the people and the money (owner, 23 Dec 2026: "oru oru edathulayum btn la irunthu input la or
// choose pantra place la more rig iruntha correct ah manage pantra mari … 10 or more"): Staff, Attendance,
// Staff advance, Home, Pay. The other places: tenrigs-places; things that move between rigs: tenrigs-moved.
import { startHarness, wait } from './harness.mjs';
import { RIGS, FIRST, rid, accessOf, team, lists, seed, readLists, dayBefore, tools } from './tenrigs-data.mjs';

const h = await startHarness('tenrigs-people');
const { p, OUT, check, app, step, freshCompany, finish, rpcStub, openTile, closeSheets } = h;
const { top, tap, typeIn, pickRig, shot, fits } = tools(h, wait);
await p.setViewport({ width: 360, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
rpcStub('drillrig_team', () => team());

await freshCompany();
await seed(p, app, lists(), accessOf('owner', RIGS), wait);

const ravis = lists().workers.filter((w) => w.name === 'Ravi');
await step('T1 Staff: rig by rig, search, one rig', async () => {
    const tile = await openTile('Staff');
    check('T1a tile: 48 people, nobody marked today', /Today not marked/.test(tile || ''), tile);
    const a = await top((s) => ({ people: s.querySelectorAll('.sf-person').length, groups: s.querySelectorAll('.sf-list .sf-people').length, stat: s.querySelector('.sf-stat').innerText.replace(/\s+/g, ' ') }));
    check('T1b All: 48 people in 12 groups', a.people === 48 && a.groups === 12 && /0 \/ 48/.test(a.stat), a);
    await shot('t1-staff'); await fits('Staff');
    await p.focus('#sfFind'); await p.keyboard.type('ravi');
    await wait(150);
    const f = await top((s) => ({ v: s.querySelector('#sfFind').value, focus: document.activeElement?.id, names: [...s.querySelectorAll('.sf-list .sf-row-t strong')].map((x) => x.textContent), groups: s.querySelectorAll('.sf-list .sf-people').length }));
    check('T1c search keeps its box while typing; every Ravi under the own rig', f.v === 'ravi' && f.focus === 'sfFind' && f.names.length === ravis.length && f.groups === new Set(ravis.map((w) => w.rigId)).size && f.names.every((n) => /Ravi/.test(n)), f);
    await typeIn('#sfFind', '');
    const list = await pickRig('#sfPlacePick', 'Rig 10');
    check('T1d the list: All + 12 rigs, lorry and staff under each', list.length === 13 && /TN 45 AB 1219 · 4 staff/.test(list.find((x) => x[0] === 'Rig 10')?.[1] || ''), list);
    const r = await top((s) => ({ people: s.querySelectorAll('.sf-person').length, stat: s.querySelector('.sf-stat').innerText.replace(/\s+/g, ' '), cash: [...s.querySelectorAll('.sf-cash-row strong')].map((x) => x.textContent), find: !!s.querySelector('#sfFind') }));
    check('T1e Rig 10: its 4 people, its numbers on top, only the cash of its manager; no search for 4 names', r.people === 4 && /0 \/ 4/.test(r.stat) && r.cash.join() === FIRST[9] && !r.find, r);
    await shot('t1-staff-rig10'); await fits('Staff, Rig 10');
});

await step('T2 Attendance: from Rig 10, then all rigs', async () => {
    await tap(/^Mark today/);
    const s = await top((s) => ({ line: s.querySelector('#atPlacePick strong').textContent, rows: s.querySelectorAll('.at-row').length }));
    check('T2a opens on Rig 10 with its 4 people', s.line === 'Rig 10' && s.rows === 4, s);
    await tap(/^All present$/);
    let l = await readLists(app);
    const today = l.attendance.filter((a) => a.date === dayBefore(0));
    check('T2b All present marks only these 4, on Rig 10', today.length === 4 && today.every((a) => a.rigId === rid(9) && a.status === 'present'), today.map((a) => [a.workerId, a.rigId]));
    const rows = await pickRig('#atPlacePick', 'All rigs');
    check('T2c the list says which rig is done', rows.find((x) => x[0] === 'Rig 10')?.[1] === 'All 4 marked' && rows.find((x) => x[0] === 'Rig 9')?.[1] === '0 of 4 marked' && rows.find((x) => x[0] === 'All rigs')?.[1] === '4 of 48 marked', rows);
    const g = await top((s) => ({ rows: s.querySelectorAll('.at-row').length, cards: s.querySelectorAll('.at-list').length }));
    check('T2d All rigs: 48 people, one card for each rig', g.rows === 48 && g.cards === 12, g);
    await shot('t2-attendance'); await fits('Attendance, all rigs');
    await tap(/^All present$/);
    l = await readLists(app);
    const all = l.attendance.filter((a) => a.date === dayBefore(0));
    check('T2e All present for all: 48 marks, each on the own rig; the 4 marked before stay one mark', all.length === 48 && all.every((a) => a.rigId === l.workers.find((w) => w.id === a.workerId).rigId), all.length);
    await tap(/^Wages$/);
    const w = await top((s) => ({ items: s.querySelectorAll('.tt-item').length, cards: s.querySelectorAll('.tt-list').length }));
    check('T2f Wages: 48 people in 12 groups', w.items === 48 && w.cards === 12, w);
    await closeSheets();
});

await step('T3 Expenses → Staff advance: the people of the rig picked there', async () => {
    await openTile('Expenses');
    await pickRig('#caPlacePick', 'Rig 10');
    const tile = async (t) => { if (!await app(() => !!document.querySelector('.is-exadd'))) { await app(() => document.querySelector('.ex-add').click()); await wait(350); } await top((s, t) => s.querySelector(`.ex-t[data-name="${t}"]`).click(), t); await wait(500); };
    await tile('staff');
    const names = () => top((s) => ({ people: s.querySelectorAll('.smp-p').length, find: !!s.querySelector('#smpFind'), chosen: s.querySelector('.smp-one')?.innerText.replace(/\s+/g, ' ').trim() || '', amt: !!s.querySelector('input[id^="atAmt"]') }));
    const a = await names();
    check('T3a Rig 10: its 4 people, no search needed', a.people === 4 && !a.find, a);
    await shot('t3-advance'); await fits('Staff advance');
    await top((s) => s.querySelector('.smp-p').click()); await wait(350);
    await typeIn('input[id^="atAmt"]', '1500');
    await tap(/^Save ₹1,500 advance/);
    let l = await readLists(app);
    const e = l.cash.find((x) => x.type === 'advance');
    check('T3b saved on that person, on Rig 10', e && e.amount === 1500 && e.rigId === rid(9) && e.workerId === 'w36', e);
    // the same rig with 12 people: search, and only the picked one above the money box
    const more = Array.from({ length: 8 }, (_, i) => ({ ...l.workers[0], id: `x${i}`, name: `New person ${i}`, code: `HP-9${i}`, phone: `97877${10000 + i}`, type: 'helper', rigId: rid(9) }));
    await app((w) => window.boreBillApp.saveToStorage('borebill_workers', w), [...l.workers, ...more]);
    await tile('staff');
    const b = await names();
    check('T3c 12 people: a search box', b.people === 12 && b.find, b);
    await p.focus('#smpFind'); await p.keyboard.type('9787710005'); await wait(150);
    check('T3d found by mobile number, the box keeps the finger', (await names()).people === 1 && await app(() => document.activeElement?.id) === 'smpFind', await names());
    await top((s) => s.querySelector('.smp-p').click()); await wait(350);
    const c = await names();
    check('T3e only the picked one stays above the money box, with the rig and Change', c.people === 0 && c.amt && /New person 5 · Rig 10.*Change/.test(c.chosen), c);
    await shot('t3-advance-one'); await fits('Staff advance, one person');
    await top((s) => s.querySelector('.smp-one').click()); await wait(300);
    check('T3f Change: the whole list again', (await names()).people === 12, await names());
    await app((w) => window.boreBillApp.saveToStorage('borebill_workers', w), l.workers);
    await closeSheets();
});

await step('T4 Expenses: which rig, which person', async () => {
    await openTile('Expenses');
    const lines = await app(() => [...document.querySelectorAll('#tab-expenses .rp-line')].map((x) => [x.id, x.innerText.replace(/\s+/g, ' ').trim()]));
    check('T4a pickers are one line each', lines.length >= 1 && lines.every(([, t]) => t.length < 60), lines);
    await shot('t4-expenses'); check('T4b the page fits', await app(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#tab-expenses *')].every((e) => { const r = e.getBoundingClientRect(); return !r.width || (r.left > -1 && r.right <= innerWidth + 1) || Boolean(e.closest('.tt-seg')); })));
    await closeSheets();
});

await step('T5 Home: 13 people with cash fold, pipes low on 6 of the 12 rigs', async () => {
    await app(() => { window.boreBillApp.switchTab('tab-home', false, false); window.scrollTo(0, 0); }); await wait(500);
    const a = await app(() => ({ rows: document.querySelectorAll('.hm-cash-r').length, more: document.querySelector('.hm-cash-r.is-more')?.innerText.replace(/\s+/g, ' ').trim() || '', total: document.querySelector('.hm-cash-top strong').textContent }));
    check('T5a 4 people and "Show N more people"', a.rows === 5 && /^Show \d+ more people/.test(a.more), a);
    await app(() => document.querySelector('.hm-cash-r.is-more').click()); await wait(250);
    const b = await app(() => ({ rows: document.querySelectorAll('.hm-cash-r').length, more: !!document.querySelector('.hm-cash-r.is-more'), total: document.querySelector('.hm-cash-top strong').textContent }));
    check('T5b tap: everyone, same total', b.rows > 10 && !b.more && b.total === a.total, b);
    const pipes = await app(() => [...document.querySelectorAll('.hm-card button, .hm-li')].map((x) => x.innerText.replace(/\s+/g, ' ')).find((t) => /pipe/i.test(t) && /rigs/.test(t)) || '');
    check('T5c pipes row says on how many rigs', /low on 6 rigs/.test(pipes), pipes || await app(() => document.querySelector('.tab-panel.active').innerText.match(/.*pipe.*/gi)));
    const out = await app(() => [...document.querySelectorAll('.tab-panel.active *')].filter((x) => x.getClientRects().length && x.getBoundingClientRect().right > innerWidth + 1 && !x.closest('.hm-scroll, [class*=scroll], .hm-bars, svg')).length);
    check('T5d Home: nothing wider than the screen', out === 0, out);
    await p.screenshot({ path: `${OUT}/t5-home.png`, fullPage: true });
});

await step('T6 Pay: tick all, clear all', async () => {
    await app(() => window.boreBillApp.openPay()); await wait(500);
    const n = () => top((s) => ({ head: s.querySelector('.py-rh').innerText.replace(/\s+/g, ' '), on: s.querySelectorAll('.py-rig input:checked').length, all: s.querySelectorAll('.py-rig input').length }));
    const first = await n();
    await tap(/^(Tick|Clear) all$/); const a = await n();
    await tap(/^(Tick|Clear) all$/); const b = await n();
    check('T6 12 rigs; one tap ticks or clears them all', first.all === 12 && [a.on, b.on].sort((x, y) => x - y).join() === '0,12' && /12 of 12/.test(a.on === 12 ? a.head : b.head), { first, a, b });
    await shot('t6-pay'); await fits('Pay');
    await closeSheets();
});

await finish();
