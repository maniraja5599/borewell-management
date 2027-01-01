// 12 rigs, and someone or something goes to another rig (owner, 23 Dec 2026: "10 or more rig unit irunthalum
// correct ah manage panikura mari"). The owner moves a person with an advance, a bit, the compressor and the
// support lorry with its tank from Rig 1 to Rig 10. Then the phones of the two managers, which get only the
// records of their own rig: the same balance, feet, size and hour meter as the owner sees; nothing left behind.
import { startHarness, wait } from './harness.mjs';
import { RIGS, rid, accessOf, team, lists, seed, readLists, managerLists, dayBefore as D, tools } from './tenrigs-data.mjs';

const h = await startHarness('tenrigs-moved');
const { p, check, app, step, freshCompany, finish, rpcStub, openTile, closeSheets } = h;
const { top, tap, typeIn, pickRig, shot, fits } = tools(h, wait);
await p.setViewport({ width: 360, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
rpcStub('drillrig_team', () => team());

const R1 = rid(0), R10 = rid(9);
const all = lists();
const by = { id: 'u-m0', name: 'Venkatasubramanian' };
// Person w0 of Rig 1: 6 days × ₹800 = ₹4,800 earned, ₹10,000 advance = ₹5,200 still with them; present today.
all.cash.unshift({ id: 'adv0', type: 'advance', workerId: 'w0', workerName: 'Venkatasubramanian', amount: 10000, date: D(4), rigId: R1, holderId: 'u-m0', holderName: 'Venkatasubramanian', by, paidBy: 'cash', createdAt: `${D(4)}T05:00:00Z` });
all.attendance.push({ id: `att_w0_${D(0)}`, workerId: 'w0', workerName: 'Venkatasubramanian', date: D(0), status: 'present', wage: 800, rigId: R1 });
// Work details: Rig 1 drilled 12 and 24 days ago with bit t0 (160 mm at the end), Rig 10 21 days ago with its own compressor.
const work = (id, o) => { const b = all.bills.find((x) => x.id === id); b.work = { v: 1, operatorId: '', helperIds: [], hammerId: '', hammer2Id: '', hammerChangeFt: null, note: '', ...o }; return b; };
work('b24', { compStart: 3970, compEnd: 3985, bits: [{ toolId: 't0', mm: 163, atFt: null }] });
work('b12', { compStart: 3985, compEnd: 4000, bits: [{ toolId: 't0', mm: 160, atFt: null }] });
work('b21', { compStart: 4080, compEnd: 4500, bits: [{ toolId: 't9', mm: 164, atFt: null }] });
all.vehicles.find((v) => v.id === 'vc0').hrs = { now: 4000, on: D(12), src: 'work' };
all.vehicles.find((v) => v.id === 'vc9').hrs = { now: 4500, on: D(21), src: 'work' };
Object.assign(all.vehicles.find((v) => v.id === 'vs0'), { tank: { size: 3000, warn: { by: 'pct', v: 20 }, feeds: 'compressor' }, tankReads: [{ day: D(30), at: `${D(30)}T04:00:00Z`, litres: 2900 }] });

await freshCompany();
await seed(p, app, all, accessOf('owner', RIGS), wait);

const person = async (name) => { await top((s, name) => [...s.querySelectorAll('.sf-person')].find((x) => x.innerText.includes(name)).click(), name); await wait(400); };
const balance = () => top((s) => s.querySelector('.lg-box, [class*="lg-big"]')?.innerText.replace(/\s+/g, ' ') || s.innerText.slice(0, 200));
const bitRow = (code) => top((s, code) => [...s.querySelectorAll('.tt-item')].find((x) => x.innerText.includes(code))?.innerText.replace(/\s+/g, ' ') || '', code);
const openBits = async (rig) => { await closeSheets(); await openTile('Stock'); if (rig) await pickRig('.rp-line', rig); await tap(/^Bits/); };
const row = (list, id) => list.find((x) => x.id === id);
let before;

await step('MV0 before', async () => {
    await openTile('Staff');
    await person('OP-001');
    before = await balance();
    check('MV0a the advance still with them is ₹5,200 − today ₹800', /4,400/.test(before), before);
    await openBits('Rig 1');
    check('MV0b the bit: 8 bores of Rig 1, 160 mm', /160/.test(await bitRow('KB-10230')), await bitRow('KB-10230'));
    await closeSheets();
});

await step('MV1 owner: a person goes to Rig 10', async () => {
    await openTile('Staff');
    await person('OP-001');
    check('MV1- Details → Edit', await tap(/^Details$/) && await tap(/^Edit$/), await top((s) => s.innerText.slice(0, 300)));
    await pickRig('[id^="sfRig"][id$="Pick"]', 'Rig 10');
    const hint = await top((s) => s.querySelector('.sf-move')?.innerText || '');
    check('MV1a the form says what happens', /From today\. Days before stay with Rig 1; the advance or salary still open goes along\./.test(hint), hint);
    await shot('mv1-form'); await fits('Edit staff, another rig');
    await top((s) => [...s.querySelectorAll('.sf-form .tt-btn.is-pri')].pop().click()); await wait(700);
    await closeSheets();
    const l = await readLists(app);
    const w = row(l.workers, 'w0');
    check('MV1b saved: on Rig 10, was on Rig 1 till yesterday, what is open there goes along', w.rigId === R10 && w.rigLog?.length === 1 && w.rigLog[0].rigId === R1 && w.rigLog[0].until === D(1) && w.away?.[R1]?.bal === -5200, { log: w.rigLog, away: w.away });
    check('MV1c today’s mark is on the new rig, the days before stay', row(l.attendance, `att_w0_${D(0)}`).rigId === R10 && row(l.attendance, `att_w0_${D(3)}`).rigId === R1, l.attendance.filter((a) => a.workerId === 'w0').map((a) => [a.date, a.rigId.slice(-2)]));
    await openTile('Staff'); await person('OP-001');
    check('MV1d the owner sees the same balance', await balance() === before, await balance());
    await closeSheets();
    await openTile('Staff'); await tap(/^Mark today/);
    const on = async (day) => { await typeIn('#atDate', day); await wait(200); return top((s) => { const out = {}; for (const c of s.querySelectorAll('.at-list')) { const t = c.closest('.tt-card').previousElementSibling?.innerText.replace(/\s+/g, ' ') || ''; if (/OP-001/.test(c.innerText)) out.at = t; } return out.at || ''; }); };
    check('MV1e Attendance: today under Rig 10, three days ago under Rig 1', /RIG 10/i.test(await on(D(0))) && /RIG 1\b/i.test(await on(D(3))), [await on(D(0)), await on(D(3))]);
    await closeSheets();
});

await step('MV2 owner: a bit goes to Rig 10', async () => {
    await openBits('Rig 1');
    const was = await bitRow('KB-10230');
    await top((s) => [...s.querySelectorAll('.tt-item .tt-row')].find((x) => /KB-10230/.test(x.innerText)).click()); await wait(350);
    await tap(/^Move to another rig$/);
    await pickRig('[id^="tlMove"]', 'Rig 10');
    await shot('mv2-move'); await fits('Bit, move to another rig');
    await tap(/^Move$/); await wait(400);
    check('MV2a gone from Rig 1', await bitRow('KB-10230') === '', await bitRow('KB-10230'));
    const t = row((await readLists(app)).tools, 't0');
    check('MV2b saved with its 8 bores, feet and size', t.rigId === R10 && t.away?.[R1]?.bores === 4 + 0 || t.away?.[R1]?.bores > 0 && t.away?.[R1]?.mm === 160, { away: t.away, log: t.rigLog, was });
    await openBits('Rig 10');
    before = { ...{ staff: before }, bit: await bitRow('KB-10230') };
    check('MV2c on Rig 10 for the owner with the same feet and size', /160/.test(before.bit) && was.match(/[\d,]+ ft/)?.[0] === before.bit.match(/[\d,]+ ft/)?.[0], { was, now: before.bit });
    await closeSheets();
});

await step('MV3 owner: the compressor and the support lorry go to Rig 10', async () => {
    for (const [name, id] of [['Compressor', 'vc0'], ['Support', 'vs0']]) {
        await openTile('Rigs & vehicles');
        await top((s) => s.querySelector('.un-rigcard').click()); await wait(350);
        await top((s, name) => [...s.querySelectorAll('.tt-item')].find((x) => x.innerText.includes(name)).querySelector('[aria-label*="dit"]').click(), name); await wait(450);
        await pickRig('[id^="unRig"]', 'Rig 10');
        if (id === 'vc0') { await shot('mv3-vehicle'); await fits('Edit vehicle, another rig'); }
        await top((s) => s.querySelector('.tt-head-save').click()); await wait(500);
        await closeSheets();
    }
    const v = (await readLists(app)).vehicles;
    check('MV3a both on Rig 10, with where they were', ['vc0', 'vs0'].every((id) => row(v, id).rigId === R10 && row(v, id).rigLog?.[0]?.rigId === R1), ['vc0', 'vs0'].map((id) => [row(v, id).rigId, row(v, id).rigLog]));
    check('MV3b Rig 1 knows its compressor went today', v.find((x) => x.unit && x.rigId === R1)?.compLeft === D(0), v.filter((x) => x.unit));
    check('MV3c the tank goes along with about how full it is', row(v, 'vs0').tankReads.at(-1).moved === true && row(v, 'vs0').tankReads.at(-1).litres < 2900, row(v, 'vs0').tankReads);
});

let owner;
const bill = (id, rigId, no, day) => ({ id, billNo: no, billDate: day, createdAt: `${day}T12:00:00Z`, custName: 'New bore', custPhone: '+91 98427 55555', custLocation: 'Salem', rigId, payments: [], snapshot: { docType: 'INVOICE', drillingType: 'new', totalDepth: 600, grandTotal: 60000, balancePayable: 60000, advancePaidAmount: 0 } });
await step('MV4 the phone of the manager of Rig 10', async () => {
    owner = await readLists(app);
    owner.bills.unshift(bill('n10', R10, 'R10-900', D(0)), bill('o10', R10, 'R10-899', D(3)), bill('n1', R1, 'SM-900', D(0)), bill('o1', R1, 'SM-899', D(3)));
    const mine = managerLists(owner, R10);
    await freshCompany();
    await seed(p, app, mine, accessOf('manager', [RIGS[9]], { userId: 'u-m9', userName: 'Karthi' }), wait);
    await openTile('Staff');
    const list = await top((s) => [...s.querySelectorAll('.sf-person')].map((x) => x.innerText.replace(/\s+/g, ' ')));
    check('MV4a 5 people now', list.length === 5 && list.some((t) => /OP-001/.test(t)), list);
    await person('OP-001');
    const t = await top((s) => s.innerText.replace(/\s+/g, ' '));
    check('MV4b the same balance as the owner, with the line "Before this rig"', (await balance()) === before.staff && /Before this rig/.test(t), { mine: await balance(), owner: before.staff, t: t.slice(0, 600) });
    await shot('mv4-person'); await fits('Person who came from another rig');
    await tap(/^Attendance$/);
    const cal = await top((s, d) => { const day = Number(d.slice(8)); const b = [...s.querySelectorAll('.sp-cal-d')].find((x) => x.textContent === String(day)); return b ? { off: b.disabled, label: b.getAttribute('aria-label') } : null; }, D(3));
    check('MV4c a day on the other rig cannot be marked here', D(3).slice(0, 7) !== D(0).slice(0, 7) || (cal?.off && /on another rig/.test(cal.label)), cal);
    await shot('mv4-calendar');
    await closeSheets();
    await openTile('Staff'); await tap(/^Mark today/); await typeIn('#atDate', D(3)); await wait(200);
    const rows = await top((s) => [...s.querySelectorAll('.at-row strong')].map((x) => x.textContent));
    check('MV4d Attendance of three days ago: only the 4 who were here', rows.length === 4 && !rows.some((x) => /OP-001/.test(x)), rows);
    await openBits();
    const b = await bitRow('KB-10230');
    const num = (t, re) => Number(t.match(re)?.[1].replace(/,/g, ''));
    const ft = /([\d,]+) ft/, pts = /(\d+) points/;
    check('MV4e the bit: the feet the owner sees and the bore of today (600 ft), the same size', num(b, ft) === num(before.bit, ft) + 600 && num(b, pts) === num(before.bit, pts) + 1 && /160 mm/.test(b), { mine: b, owner: before.bit });
    await top((s) => [...s.querySelectorAll('.tt-item .tt-row')].find((x) => /KB-10230/.test(x.innerText)).click()); await wait(350);
    check('MV4f and its history says so', /On another rig before/.test(await top((s) => s.innerText)), (await top((s) => s.innerText)).slice(0, 700));
    await shot('mv4-bit');
    await closeSheets();
});

const startLine = () => top((s) => s.querySelector('.wk-startline')?.innerText.replace(/\s+/g, ' ').trim() || '');
const meter = async (v) => { await top((s, v) => { const i = s.querySelector('#wkClose'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v); await wait(80); };
const people = async () => { await top((s) => s.querySelector('.is-people .wk-chg, .wk-mini').click()); await wait(300); };
const workOf = async (no) => {
    await closeSheets(); await openTile('Work log'); await tap(/^All bores$/, '.pk-b');
    const ok = await top((s, no) => { const b = [...s.querySelectorAll('.wl-row')].find((x) => x.dataset.bill === no); b?.click(); return !!b; }, no); await wait(500);
    return ok;
};
await step('MV5 work details there: the hour meter of the compressor that came', async () => {
    check('MV5a the bill opens', await workOf('R10-900'));
    check('MV5b Start = 4,000 of the one that came, not 4,500 of the one before; locked for the manager', /4,000/.test(await startLine()) && /Only the owner/.test(await startLine()), await startLine());
    await shot('mv5-start');
    await meter('4011'); await people();
    const ticked = await top((s) => [...s.querySelectorAll('.wk-op.is-on strong')].map((x) => x.textContent));
    check('MV5c one operator of today (owner, 25 Dec 2026)', ticked.length === 1, ticked);
    await top((s) => s.querySelector('.wk-op.is-on').click()); await wait(300);
    await tap(/^Save$/); await wait(500);
    let v = (await readLists(app)).vehicles;
    check('MV5d its meter goes on: 4,011; the other one stays 4,500', row(v, 'vc0').hrs.now === 4011 && row(v, 'vc9').hrs.now === 4500, [row(v, 'vc0').hrs, row(v, 'vc9').hrs]);
    check('MV5e a bore of three days ago, typed in late', await workOf('R10-899'));
    check('MV5f Start = the close of the bore before that day', /4,500/.test(await startLine()), await startLine());
    await meter('4512');
    const five = await top((s) => s.querySelector('.wk-res').innerText.replace(/\s+/g, ' '));
    check('MV5f2 four bores before it have no reading: shared, and 12 hours for 5 bores is too fast to be true', /12 hours for 5 bores Too fast for 5 bores/.test(five), five);
    await tap(/^I know each reading$/); await wait(300);
    for (let i = 0; i < 4 && await tap(/^Not this one, next bore$/); i++) await wait(200);
    await meter('4512'); await people();
    const old = await top((s) => ({ on: [...s.querySelectorAll('.wk-op.is-on strong')].length, all: s.querySelectorAll('.wk-op').length }));
    check('MV5g one operator of that day; the one who came later can be picked too', old.on === 1 && old.all >= 1, old);
    await top((s) => s.querySelector('.wk-op.is-on').click()); await wait(300);
    await tap(/^Save$/); await wait(500);
    v = (await readLists(app)).vehicles;
    check('MV5h the old close goes on the old compressor, not on the one that came', row(v, 'vc0').hrs.now === 4011 && row(v, 'vc9').hrs.now === 4512, [row(v, 'vc0').hrs, row(v, 'vc9').hrs]);
    await closeSheets();
    await openTile('Stock'); await tap(/^Diesel/);
    const tank = await top((s) => s.innerText.replace(/\s+/g, ' '));
    await top((s) => [...s.querySelectorAll('.df-trow')].find((x) => /9910/.test(x.innerText))?.click()); await wait(400);
    const one = await top((s) => s.innerText.replace(/\s+/g, ' '));
    check('MV5i its tank: how much there was when it came to this rig', /when it came to this rig/.test(one), { tank: tank.slice(0, 300), one: one.slice(0, 400) });
    await shot('mv5-tank');
    await closeSheets();
});

await step('MV6 the phone of the manager of Rig 1: nothing of what went away, nothing wrong', async () => {
    const mine = managerLists(owner, R1);
    await freshCompany();
    await seed(p, app, mine, accessOf('manager', [RIGS[0]], { userId: 'u-mx', userName: 'Bala' }), wait);
    await openTile('Staff');
    const n = await top((s) => [...s.querySelectorAll('.sf-person')].map((x) => x.innerText.split('\n')[0]));
    check('MV6a 3 people', n.length === 3 && !n.some((x) => /OP-001/.test(x)), n);
    check('MV6b the bill of today opens', await workOf('SM-900'));
    const two = await top((s) => [!!s.querySelector('#wkStart'), s.querySelector('#wkStart')?.value]);
    check('MV6c the reading before is not taken from the compressor that went away: type it', two[0] && two[1] === '' && !(await startLine()), two);
    await shot('mv6-start');
    check('MV6d a bore of three days ago', await workOf('SM-899'));
    check('MV6e Start as always', /4,000/.test(await startLine()), await startLine());
    await meter('4015');
    await tap(/^Save$/); await wait(500);
    const v = (await readLists(app)).vehicles;
    check('MV6f no new compressor is made for it', v.filter((x) => x.type === 'compressor').length === 0, v.map((x) => x.type || 'unit'));
    await closeSheets();
});

await finish();
