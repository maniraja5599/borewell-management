// 12 rigs, the other places where a rig is chosen (owner, 23 Dec 2026): Work log, readings, Stock, Diesel, Team,
// the letters of the bill numbers, Bills, Hide a rig. People and money: tenrigs-people.
import { startHarness, wait } from './harness.mjs';
import { RIGS, rid, accessOf, team, lists, seed, readLists, tools } from './tenrigs-data.mjs';

const h = await startHarness('tenrigs-places');
const { p, OUT, check, app, step, freshCompany, finish, rpcStub, openTile, closeSheets } = h;
const { top, tap, typeIn, pickRig, shot, fits } = tools(h, wait);
await p.setViewport({ width: 360, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
const live = RIGS.map((r) => ({ ...r }));
const calls = [];
rpcStub('drillrig_team', () => team(live));
rpcStub('drillrig_save_rig', (b) => { calls.push(['save', b]); const r = live.find((x) => x.id === b.p_rig); if (r) { r.name = b.p_name; r.bill_prefix = b.p_prefix; } return r || {}; });
rpcStub('drillrig_hide_check', (b) => { const l = live.filter((r) => !r.archived && r.id !== b.p_rig); return { days: 210, free: 0, from: null, pending: 0, to: l[0].id, rigs: l.map((r) => ({ id: r.id, name: r.name, till: r.trial_ends_at, own: 0, owns: 0, gets: 210, then: '2027-10-28T18:29:59Z' })) }; });
rpcStub('drillrig_archive_rig', (b) => { calls.push(['hide', b]); const r = live.find((x) => x.id === b.p_rig); r.archived = b.p_archived; r.active = !b.p_archived; const { is_default: _d, ...rest } = r; return rest; });

await freshCompany();
await seed(p, app, lists(), accessOf('owner', RIGS), wait);

await step('T7 Work log: which rig, how many wait', async () => {
    await openTile('Work log');
    const rows = await pickRig('#wlRigPick', 'Rig 5');
    check('T7a the list says how many bills wait on each rig', rows.length === 13 && /need/.test(rows.find((x) => x[0] === 'Rig 5')?.[1] || ''), rows);
    const l = await top((s) => ({ seg: s.querySelector('.tt-seg').innerText, nos: [...s.querySelectorAll('.wl-row strong')].map((x) => x.textContent) }));
    check('T7b only the bills of Rig 5', l.nos.length > 0 && l.nos.every((t) => /^#R5-/.test(t)), l);
    await pickRig('#wlRigPick', 'All rigs');
    await tap(/^All$/, 'label');
    const a = await top((s) => ({ rows: s.querySelectorAll('.wl-row').length, more: s.querySelector('.lg-next')?.textContent || '' }));
    check('T7c All: 96 bills, 60 at a time', a.rows === 60 && /Show more · 36 left/.test(a.more), a);
    for (let i = 0; i < 5 && await tap(/^Show more/); i++);
    check('T7d every bill can be reached', await top((s) => s.querySelectorAll('.wl-row').length) === 96);
    await shot('t7-worklog'); await fits('Work log');
    await closeSheets();
});

await step('T8 Service: readings of several rigs in one save', async () => {
    await app(() => window.boreBillApp.openService()); await wait(500);
    await tap(/Update readings/);
    const first = await top((s) => s.querySelector('#rdRigPick strong').textContent);
    await typeIn('input[id="rd0"]', '50400');
    const rows = await pickRig('#rdRigPick', 'Rig 10');
    check('T8a the list has all 12 rigs', rows.length === 12, rows.length);
    await typeIn('input[id="rd0"]', '50999');
    await pickRig('#rdRigPick', first);
    check('T8b what was typed on the first rig is still there', await top((s) => s.querySelector('#rd0').value) === '50400');
    await shot('t8-readings'); await fits('Update readings');
    await tap(/^Save readings$/);
    const v = (await readLists(app)).vehicles;
    const f = RIGS.find((r) => r.name === first).id;
    check('T8c one save, both rigs right', v.find((x) => x.type === 'rig' && x.rigId === f).km.now === 50400 && v.find((x) => x.id === 'vr9').km.now === 50999 && v.find((x) => x.id === 'vr3').km.now === 50003, v.filter((x) => x.type === 'rig').map((x) => x.km.now));
    await closeSheets();
});

await step('T9 Stock and Diesel: the rig chosen stays', async () => {
    await openTile('Stock');
    const pick = await top((s) => s.querySelector('.rp-line')?.id);
    await pickRig(`#${pick}`, 'Rig 10');
    check('T9a Stock of Rig 10', await top((s) => s.querySelector('.rp-line strong').textContent) === 'Rig 10');
    await tap(/^Diesel/);
    const d = await top((s) => ({ title: s.querySelector('h2').textContent, line: s.querySelector('#dpRigPick strong')?.textContent }));
    check('T9b Diesel opens on the same rig', d.title === 'Diesel' && d.line === 'Rig 10', d);
    await pickRig('#dpRigPick', 'TN 34 BC 5678 Ashok Leyland');
    check('T9c another rig there', await top((s) => s.querySelector('#dpRigPick strong').textContent) === 'TN 34 BC 5678 Ashok Leyland');
    await shot('t9-diesel'); await fits('Diesel');
    await closeSheets();
});

await step('T10 Team: rigs of a manager', async () => {
    await app(() => { window.boreBillApp.switchTab('tab-brand', false, false); document.getElementById('teamCard')?.click(); }); await wait(700);
    await app(() => document.querySelector('.tr-tile[data-go="users"]')?.click()); await wait(500);
    const subs = await top((s) => [...s.querySelectorAll('.tt-item small')].map((x) => x.innerText.replace(/\s+/g, ' ')));
    check('T10a "All 12 rigs", "Rig 1, Rig 2 + 4 more" and a name', subs.some((t) => /All 12 rigs/.test(t)) && subs.some((t) => /Rig 1, Rig 2 \+ 4 more/.test(t)) && subs.some((t) => /Rig 10/.test(t)), subs);
    await top((s) => [...s.querySelectorAll('.tt-item .tt-row')].find((x) => /Ravi/.test(x.innerText)).click()); await wait(400);
    const c = () => top((s) => { const w = [...s.querySelectorAll('.tt-chips[aria-label="Rigs"]')].filter((x) => x.getClientRects().length).pop(); return { n: w.querySelectorAll('input:not(.tt-all-rigs)').length, on: w.querySelectorAll('input:not(.tt-all-rigs):checked').length, all: w.querySelector('.tt-all-rigs')?.checked }; });
    const all = () => top((s) => [...s.querySelectorAll('.tt-chips[aria-label="Rigs"]')].filter((x) => x.getClientRects().length).pop().querySelector('.tt-all-rigs').click());
    const a = await c(); await all(); const b = await c(); await all(); const d = await c();
    check('T10b 6 of 12 ticked; "All rigs" ticks all, then none', a.n === 12 && a.on === 6 && !a.all && b.on === 12 && b.all && d.on === 0 && !d.all, { a, b, d });
    await shot('t10-team'); await fits('Team, one manager');
    await closeSheets();
});

await step('T11 letters: two rigs never get the same bill numbers', async () => {
    await openTile('Rigs & vehicles');
    const cards = await top((s) => [...s.querySelectorAll('.un-rigcard')].map((x) => x.innerText.replace(/\s+/g, ' ')));
    check('T11a 12 cards, each with its letters', cards.length === 12 && /SM-1/.test(cards[0]) && /R10-1/.test(cards[9]), cards);
    await shot('t11-rigs'); await fits('Rigs & vehicles');
    await top((s) => s.querySelector('.un-addrig').click()); await wait(350);
    check('T11b a new rig gets free letters', await app(() => document.getElementById('arPrefix').value) === 'R13');
    await typeIn('#arName', 'Rig 13'); await typeIn('#arPrefix', 'r5');
    await top((s) => s.querySelector('.tt-head-save').click()); await wait(300);
    const say = await top((s) => s.innerText);
    check('T11c letters of Rig 5: said in words, nothing sent', /R5 is already used by Rig 5/.test(say) && !calls.some((c) => c[0] === 'save'), say.slice(0, 200));
    await shot('t11-letters');
    await closeSheets();
});

await step('T12 Hide the first rig: what is still on it, and what stays', async () => {
    await openTile('Rigs & vehicles');
    await top((s) => s.querySelector('.un-rigrow .un-edit').click()); await wait(400);
    await tap(/^Hide this rig/); await wait(500);
    const t = await top((s) => s.innerText.replace(/\s+/g, ' '));
    check('T12a it says what is still on the rig', /Still on it: 2 bits, 1 hammer, 4 staff/.test(t), t);
    await shot('t12-hide'); await fits('Hide a rig');
    await tap(/^Change$/); await wait(300);
    check('T12a2 which of the 11 other rigs gets the days: the list with a search box', await top((s) => s.querySelectorAll('.tt-pick').length === 11 && !!s.querySelector('input[type=search]')));
    await tap(/^Rig 6/); await wait(300);
    check('T12a3 Rig 6 gets them', /They go to Rig 6/.test(await top((s) => s.innerText)));
    await tap(/^Hide Rig 1 and move 210 days$/); await wait(700);
    check('T12b sent as hidden, 11 cards left', calls.some((c) => c[0] === 'hide' && c[1].p_rig === rid(0) && c[1].p_archived === true) && await app(() => document.querySelectorAll('.un-rigcard').length) === 11, calls);
    await closeSheets();
    const a = await app(() => { const x = JSON.parse(localStorage.getItem('drillrig_access_v1')); return { cur: x.currentRigId, first: x.rigs.find((r) => r.is_default)?.id }; });
    check('T12c the first rig stays the first rig, another one is in use', a.first === rid(0) && a.cur !== rid(0), a);
    await app(() => window.boreBillApp.switchTab('tab-history', false, false)); await wait(500);
    const rows = await pickRig('#hsRigPick', 'Rig 1 (hidden)');
    check('T12d Bills: "Rig 1 (hidden)" is in the list', rows.length === 13 && rows[1][0] === 'Rig 1 (hidden)', rows.map((x) => x[0]));
    const nos = await app(() => [...document.querySelectorAll('#tab-history .bill-no, #tab-history [class*=billno], #tab-history .party-no')].map((x) => x.textContent.trim()));
    const txt = await app(() => document.getElementById('tab-history').innerText);
    check('T12e its bills are all there, no other rig between them', (txt.match(/SM-\d+/g) || []).length >= 5 && !/R\d+-\d+/.test(txt), nos.length ? nos : txt.slice(0, 300));
    await p.screenshot({ path: `${OUT}/t12-bills.png` });
    await app(() => { window.boreBillApp.switchTab('tab-bill', false, false); window.boreBillApp.startNewBill({ fresh: true, quiet: true }); }); await wait(500);
    const no = await app(() => ({ no: document.getElementById('billNo')?.value || document.querySelector('[id*=billNo]')?.value || '', cur: JSON.parse(localStorage.getItem('drillrig_access_v1')).currentRigId }));
    const curRig = RIGS.find((r) => r.id === no.cur);
    check('T12f a new bill gets the letters of the rig in use, not SM', !!curRig && no.no.startsWith(`${curRig.bill_prefix}-`), no);
    await openTile('Rigs & vehicles');
    check('T12g hidden Rig 1 is below on the same page with its bills', /11 in use, 1 hidden/.test(await top((s) => s.innerText)) && /Rig 1\s+\d+ bills/.test(await top((s) => s.querySelector('.is-hid').innerText)), await top((s) => s.innerText.slice(-400)));
    await shot('t12-hidden'); await fits('Rigs, one hidden');
    await tap(/^Show again$/); await wait(300); await tap(/^Show again$/);
    await wait(500);
    check('T12h back again with 12 cards', await app(() => document.querySelectorAll('.un-rigcard').length) === 12);
    await closeSheets();
});

await finish();
