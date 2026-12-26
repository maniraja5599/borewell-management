// 1d-2 Phone reminders in a phone-sized browser, server and push faked: Menu tile (owner / manager
// only), turn on → push address + list saved, time and kinds change, popup has nothing overlapping.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, rpcStub, popupProblems } = await startHarness('phonerem');
const calls = [];
rpcStub('drillrig_push_save', (b) => { calls.push(['save', b]); return { ok: true }; });
rpcStub('drillrig_push_items', (b) => { calls.push(['items', b]); return { ok: true }; });
rpcStub('drillrig_push_off', (b) => { calls.push(['off', b]); return { ok: true }; });

async function as(role) {
    await app((role) => {
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms: {},
            rigs: [{ id: '00000000-0000-4000-8000-00000000aa01', name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false }], companies: [], invites: [], currentRigId: '00000000-0000-4000-8000-00000000aa01', updatedAt: Date.now() }));
    }, role);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    // fake push: permission granted, a subscription with keys
    await app(() => {
        Notification.requestPermission = async () => 'granted';
        const fake = { endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint-123', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'BPpp'.padEnd(40, 'x'), auth: 'authauthauth' } }; }, unsubscribe: async () => true };
        PushManager.prototype.getSubscription = async () => null;
        PushManager.prototype.subscribe = async () => fake;
    });
}
const tileText = () => app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /Phone alerts/.test(b.textContent))?.textContent.replace(/\s+/g, ' ').trim() || '');

await freshCompany();
await step('R1 owner sees the Menu tile; sheet starts Off', async () => {
    await as('owner');
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    const t = await tileText();
    check('R1 owner: Menu tile "Phone alerts"', /Phone alerts\s*New bills, payments, reminders/.test(t), t);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /Phone alerts/.test(b.textContent)).click()); await wait(500);
    const s = await app(() => document.querySelector('.tt-sheet')?.innerText || '');
    check('R2 sheet: Off on this phone, one switch', /Off on this phone/.test(s) && /Phone alerts/.test(s) && !/Time/.test(s), s);
});
await step('R3 turn on', async () => {
    await app(() => document.querySelector('.tt-sheet .pr-row').click()); await wait(1200);
    const s = await app(() => ({ t: document.querySelector('.tt-sheet')?.innerText || '', chips: [...document.querySelectorAll('.pr-chip')].filter((c) => !c.closest('#prBores, #prSpent')).map((c) => c.textContent + (c.classList.contains('is-on') ? '*' : '')) }));
    const save = calls.find((c) => c[0] === 'save')?.[1];
    check('R3 on: push address saved (8 AM, 5 daily + 6 instant kinds) and the list sent', save?.p_endpoint === 'https://fcm.googleapis.com/fcm/send/test-endpoint-123' && save.p_hour === 8 && save.p_kinds.length === 11 && save.p_spent_from === 5000 && calls.some((c) => c[0] === 'items'), calls);
    check('R4 sheet shows On · 8 AM, time chips, what to send, test button', /On · 8 AM/.test(s.t) && s.chips.join() === '6 AM,7 AM,8 AM*,9 AM,6 PM' && /Other time/.test(s.t) && /Pipes and diesel/.test(s.t) && /Bits\s+Size getting small/.test(s.t) && /Hammers\s+Service, or feet over/.test(s.t) && /Send a test message/.test(s.t) && /comes at once/i.test(s.t) && /New bill/.test(s.t) && /Needs your OK/.test(s.t) && /Person joined/.test(s.t), s);
    const probs = await popupProblems('Phone alerts');
    check('R5 nothing overlapping in the sheet', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/on.png` });
});
await step('R6 change time and a kind', async () => {
    calls.length = 0;
    await app(() => [...document.querySelectorAll('.pr-chip')].find((c) => !c.closest('#prBores') && /7 AM/.test(c.textContent)).click()); await wait(900);
    await app(() => [...document.querySelectorAll('.tt-sheet .pr-row')].find((r) => /Meter readings/.test(r.textContent)).click()); await wait(900);
    const last = calls.filter((c) => c[0] === 'save').pop()?.[1];
    check('R6 7 AM + Meter readings saved', last?.p_hour === 7 && last.p_kinds.includes('readings') && last.p_kinds.length === 12, calls);
});
await step('R6b any other time', async () => {
    calls.length = 0;
    await p.select('#prHour', '20'); await wait(900);
    const last = calls.filter((c) => c[0] === 'save').pop()?.[1];
    check('R6b 8 PM from Other time is saved and shown', last?.p_hour === 20 && /On · 8 PM/.test(await app(() => document.querySelector('.tt-sheet')?.innerText || '')), calls);
    await p.screenshot({ path: `${OUT}/other-time.png` });
});
await step('R6c money spent: from which amount', async () => {
    const chips = () => app(() => [...document.querySelectorAll('#prSpent .pr-chip')].map((c) => c.textContent + (c.classList.contains('is-on') ? '*' : '')).join());
    const tap = (t) => app((t) => [...document.querySelectorAll('#prSpent .pr-chip')].find((c) => c.textContent === t).click(), t);
    const last = () => calls.filter((c) => c[0] === 'save').pop()?.[1];
    calls.length = 0;
    check('R6c five choices, 5,000 first', await chips() === 'Any amount,₹1,000,₹5,000*,₹10,000,Other', await chips());
    await tap('Any amount'); await wait(900);
    check('R6d any amount = 0', last()?.p_spent_from === 0 && /^Any amount\*/.test(await chips()), calls);
    calls.length = 0;
    await tap('Other'); await wait(300);
    check('R6e Other opens a box, nothing saved yet', !calls.length && await app(() => !!document.getElementById('prSpentOther')), calls);
    await app(() => { const b = document.getElementById('prSpentOther'); b.value = '3000'; b.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(900);
    check('R6f an own amount is saved and shown', last()?.p_spent_from === 3000 && /Other\*$/.test(await chips()) && await app(() => document.getElementById('prSpentOther').value) === '3000', calls);
    await p.evaluate(() => document.getElementById('prSpent').scrollIntoView({ block: 'center' })); await wait(200); await p.screenshot({ path: `${OUT}/spent.png` });
    const bad = await popupProblems('Phone alerts'); check('R6g nothing overlaps', !bad.length, bad);
    const row = () => app(() => [...document.querySelectorAll('.tt-sheet .pr-row')].find((r) => /Money spent/.test(r.textContent)).click());
    await row(); await wait(900);
    check('R6h off: no amounts, the kind is gone', !last().p_kinds.includes('spent') && !await app(() => document.getElementById('prSpent')), calls);
    await row(); await wait(900);
    check('R6i on again: 3,000 is still there', last().p_kinds.includes('spent') && last().p_spent_from === 3000, calls);
});
await step('R7 turn off', async () => {
    calls.length = 0;
    await app(() => document.querySelector('.tt-sheet .pr-row').click()); await wait(900);
    check('R7 off: server told, sheet Off', calls.some((c) => c[0] === 'off') && /Off on this phone/.test(await app(() => document.querySelector('.tt-sheet')?.innerText || '')), calls);
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
});
await step('R8 manager has it, office does not', async () => {
    await as('manager'); await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    const m = await tileText();
    await as('office'); await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    const o = await tileText();
    check('R8 manager: tile; office: no tile', /Phone alerts/.test(m) && !o, { m, o });
});
await step('R9 Notifications page (🔔): Phone alerts row Off → Turn on → On · 8 AM; office has no row', async () => {
    await as('owner'); calls.length = 0;
    await app(() => document.getElementById('headerBellBtn').click()); await wait(600);
    const off = await app(() => document.querySelector('.tt-sheet .nt-phone')?.innerText.replace(/\s+/g, ' ') || '');
    check('R9a page has "Phone alerts are off" with Turn on', /Phone alerts are off/.test(off) && /Turn on/.test(off), off);
    await app(() => document.querySelector('.tt-sheet .nt-phone .tt-btn').click()); await wait(1200);
    const on = await app(() => document.querySelector('.tt-sheet .nt-phone')?.innerText.replace(/\s+/g, ' ') || '');
    check('R9b turned on (address saved), row now "Phone alerts are on", 8 AM, at the end', calls.some((c) => c[0] === 'save') && /Phone alerts are on .*8 AM/.test(on) && await app(() => document.querySelector('.tt-sheet .tt-content').lastElementChild.contains(document.querySelector('.nt-phone'))), { on, calls: calls.map((c) => c[0]) });
    await p.screenshot({ path: `${OUT}/R9-page.png` });
    await app(() => document.querySelector('.tt-sheet .nt-phone').click()); await wait(500);
    check('R9c a tap opens the Phone alerts page', await app(() => [...document.querySelectorAll('.tt-sheet h2')].some((h) => h.textContent === 'Phone alerts')));
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await as('office');
    await app(() => document.getElementById('headerBellBtn').click()); await wait(600);
    const o = await app(() => ({ row: !!document.querySelector('.tt-sheet .nt-phone'), title: document.querySelector('.tt-sheet h2')?.textContent }));
    check('R9d office: Notifications page, no Phone alerts row', o.title === 'Notifications' && !o.row, o);
});
await step('R10 alerts on from before v2.107: an owner gets the instant kinds by itself, a manager does not', async () => {
    for (const [role, n] of [['owner', 8], ['manager', 0]]) {
        await app(() => localStorage.setItem('drillrig_phone_reminders', JSON.stringify({ on: true, endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint-123', hour: 7, kinds: ['papers', 'stock'] })));
        await as(role); calls.length = 0;
        await app(() => Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'granted' })); await wait(6500);
        const save = calls.find((c) => c[0] === 'save')?.[1];
        check(`R10 ${role}`, (save?.p_kinds.length || 0) === n && (!save || save.p_hour === 7), calls);
    }
});
await step('R11 the attendance reminder goes up with its own hour and the working staff (25 Dec 2026)', async () => {
    await app(() => {
        const w = (id, status) => ({ id, name: id, code: id, type: 'helper', status, rigId: null, wages: [] });
        window.boreBillApp.saveToStorage('borebill_workers', [w('w1', 'active'), w('w2', 'active'), w('w3', 'left')]);
        localStorage.setItem('drillrig_phone_reminders', JSON.stringify({ on: true, endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint-123', hour: 8, kinds: ['papers'], v: 3, apart: true }));
        localStorage.setItem('drillrig_attend_remind', JSON.stringify({ on: true, hour: 19 }));
    });
    await as('owner'); calls.length = 0;
    await app(() => window.dispatchEvent(new CustomEvent('drillrig:attend-reminder'))); await wait(2600);
    const at = (calls.filter((c) => c[0] === 'items').pop()?.[1].p_items || []).filter((x) => x.kind === 'attendance');
    check('R11a one item: 7 PM, w1 and w2', at.length === 1 && at[0].at === 19 && at[0].ids.join() === 'w1,w2', calls);
    await app(() => window.boreBillApp.openPhoneReminders()); await wait(400);
    const row = await app(() => document.querySelector('.tt-sheet .at-remind')?.innerText.replace(/\s+/g, ' ').trim());
    check('R11b Phone alerts shows it: Every day at 7 PM, Change', /Every day at 7 PM Change$/.test(row || ''), row);
    calls.length = 0;
    await app(() => localStorage.setItem('drillrig_attend_remind', JSON.stringify({ on: false, hour: 19 })));
    await app(() => window.dispatchEvent(new CustomEvent('drillrig:attend-reminder'))); await wait(2600);
    check('R11c switched off: taken off the server list', calls.some((c) => c[0] === 'items') && !calls.filter((c) => c[0] === 'items').pop()[1].p_items.some((x) => x.kind === 'attendance'), calls);
});
await step('R12 the day\'s bores: on at 6 AM by itself, own time, evening before, a tap opens Bookings (25 Dec 2026)', async () => {
    const last = () => (calls.filter((c) => c[0] === 'items').pop()?.[1].p_items || []).filter((x) => x.kind === 'bores').map((x) => `${x.at}/${x.day}`).join();
    await app(() => localStorage.removeItem('drillrig_bore_remind'));
    await as('owner'); calls.length = 0;
    await app(() => window.dispatchEvent(new CustomEvent('drillrig:bore-remind'))); await wait(2600);
    check('R12a nothing chosen yet: 6 AM, today\'s bores', last() === '6/0' || !calls.length, calls);
    await app(() => window.boreBillApp.openPhoneReminders()); await wait(500);
    const card = () => app(() => document.querySelector('#prBores')?.innerText.replace(/\s+/g, ' ').trim() || '');
    const t = await card();
    check('R12b the card: both switches, times', /^Today's bores In the morning, only when a bore is booked 5 AM 6 AM 7 AM Other time .*Tomorrow's bores The evening before, at 7 PM$/.test(t), t);
    const probs = await popupProblems('Phone alerts');
    check('R12c nothing overlapping', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/bores.png` });
    calls.length = 0;
    await app(() => [...document.querySelectorAll('#prBores .pr-chip')].find((c) => c.textContent === '5 AM').click()); await wait(200);
    await app(() => [...document.querySelectorAll('#prBores .pr-row')].pop().click()); await wait(2600);
    check('R12d 5 AM and the evening go to the server', last() === '5/0,19/1', calls);
    await p.select('#prBoreHour', '4'); await wait(2600);
    check('R12e another time', last() === '4/0,19/1', calls);
    await app(() => document.querySelector('#prBores .pr-row').click()); await wait(2600);
    check('R12f morning off: its times go away, only the evening is left', last() === '19/1' && !(await app(() => document.querySelector('#prBoreHour'))), calls);
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await app(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'drillrig-open-reminders', card: 'bookings' } }))); await wait(600);
    check('R12g a tap on the message opens Bookings', await app(() => [...document.querySelectorAll('.tt-sheet h2')].some((h) => h.textContent === 'Bookings')));
});
await finish();
