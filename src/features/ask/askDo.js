// Chittu does it (owner, 31 Dec 2026, canvas "Chittu does it", picked B): a small thing is done at once and has Undo; a rate, and what this
// person could not take back, is asked first. askWants.js says what is wanted; everything here goes through the app's own functions.
//   doWants(c, wants) → the answer card { head, s, rows, note, btns: [{ text, run, main }], need, undo, mood }
//   c = { app, today, lang, leave(go), undo } leave = close Chittu, then open; undo = the last thing that can be taken back
// Never: the amount of a saved bill, deleting bills, paying, sending a message (never()). Bigger things open their own page, filled in.
import { can, canSeeBills, currentUser, isOwnerOrLocal, isViewer, lockedText, rigById, visibleRigs } from '../../cloud/access.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { cardOfRig } from '../../core/rigCards.js';
import { rigColor, COLOR_LIST } from '../../ui/rigArt.js';
import { COLORS, LOOKS, lookOf } from '../bill/billLook.js';
import { LOCAL_HOLDER, entryTitle, inr, makeEntry, sameMoney } from '../cash/cashMath.js';
import { cashChanged, expensePlaces, me, readCash, readNames, rigIdOf, saveCash } from '../cash/expenseStore.js';
import { rigVehicles } from '../stock/dieselForm.js';
import { lastDieselRate } from '../stock/dieselMath.js';
import { INSTANT, KEY as PHONE_KEY, allowed, hourText, kindsOf, phoneAlertsOn, supported, turnOff, turnOn } from '../reminders/phoneReminders.js';
import { readReminder, saveReminder } from '../workers/attendRemind.js';
import { readBoreRemind, saveBoreRemind } from '../bookings/boreRemind.js';
import { isActive, markAll, marksOn, upsertAll } from '../workers/attendanceMath.js';
import { readAttendance } from '../workers/attendanceUI.js';
import { openAddStaff, readWorkers } from '../workers/workersUI.js';
import { workerLabel } from '../workers/workersMath.js';
import { shortDate } from '../tools/toolsMath.js';
import { rigRpc } from '../team/hideRig.js';
import { duesSummary } from '../home/homeMath.js';
import { depthText } from '../../core/bores.js';
import { billDay, dueOf } from '../report/reportMath.js';
import { rateChange } from './askRates.js';
import { en, sayIn } from './askSay.js';
import { doAppLook } from './askLook.js';

const CASH = { cash: 'cash', upi: 'UPI', bank: 'bank' };
const join = (...a) => a.filter(Boolean).join(', ');
const fire = (...names) => names.forEach((n) => window.dispatchEvent(new CustomEvent(n)));
const phoneNow = () => { try { return JSON.parse(localStorage.getItem(PHONE_KEY) || '{}') || {}; } catch { return {}; } };
const PAGE = { gst: 'Company profile', billno: 'Company profile', terms: 'Company profile', upi: 'Company profile', wabill: 'WhatsApp bill', theme: 'Look of the app', hiderig: 'Rigs & vehicles', access: 'Team' };

export async function doWants(c, wants) {
    const x = { ...c, say: sayIn(c.lang) };
    const fail = (text) => ({ head: text, mood: 'sorry', none: true });
    try {
        if (isViewer() && wants[0].do !== 'applook') return fail(x.say('You can only look here. Ask the owner to change it.', 'Neenga paaka mattum mudiyum. Owner-a maatha sollunga.', 'நீங்க பாக்க மட்டும் முடியும். ஓனரை மாத்த சொல்லுங்க.'));
        if (wants.length > 1) return await several(x, wants, fail);
        return await DO[wants[0].do](x, wants[0], fail);
    } catch (e) { return fail(noNet(e) || e?.message || 'Could not save. Try again.'); }
}
/** A browser's own words for "no signal" say nothing to an owner. */
export const noNet = (e) => (/failed to fetch|load failed|networkerror|network ?error|timed? ?out|aborted/i.test(`${e?.message || ''}`) || (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'No signal now. Nothing was changed. Try again when the phone has signal.' : '')

// ------------------------------------------------------------------ small parts
const ownerOnly = (c) => ({ head: c.say('Only the owner can change this.', 'Idha owner mattum dhaan maatha mudiyum.', 'இதை ஓனர் மட்டும் தான் மாத்த முடியும்.'), mood: 'sorry', none: true });
/** Done: the card, with Undo. back() puts it right again; false = it could not. */
const done = (c, card, back) => ({ mood: 'happy', ...card, undo: back ? async () => { const r = await back(); if (r === false) throw new Error('Could not save. Try again.'); return { head: c.say(en`Taken back: ${card.what || card.head}`, `Thirumba eduthachu: ${card.what || card.head}`, `திரும்ப எடுத்தாச்சு: ${card.what || card.head}`), mood: 'calm' }; } : null });
/** Asked first: Yes does it. */
const askFirst = (c, card, yes, run) => ({ mood: 'talk', ...card, btns: [{ text: yes, main: true, run }, { text: 'No', run: async () => ({ head: c.say('Nothing was changed.', 'Edhuvum maathala.', 'எதுவும் மாத்தல.'), mood: 'calm' }) }] });
const need = (w, head, more = {}) => ({ head, mood: 'talk', need: w, ...more });
const dayText = (c, day) => (!day || day === c.today ? c.say('today', 'innaiku', 'இன்னைக்கு') : shortDate(day));

// ------------------------------------------------------------------ expenses, diesel, staff money, cash to a manager
/** What will be written: { entry, t, s } or { error } | { need }. */
function entryOf(c, w) {
    const { places, start } = expensePlaces(); const here = w.rig && places.some((p) => p.key === w.rig.id) ? w.rig.id : start;
    const place = places.length > 1 ? places.find((p) => p.key === here)?.label || '' : ''; const date = w.day || c.today; const paidBy = w.way || 'cash';
    const base = { date, paidBy, note: w.note || '', rigId: rigIdOf(here) };
    let r; let t; let s = '';
    if (w.do === 'expense') {
        if (!w.amount) return { need: need({ ...w, need: 'amount' }, c.say('How much was it?', 'Evlo aachu?', 'எவ்ளோ ஆச்சு?'), { s: w.name?.label }) };
        if (!w.name) return { need: need({ ...w, need: 'what' }, c.say(en`What was ${inr(w.amount)} for?`, `${inr(w.amount)} edhukku?`, `${inr(w.amount)} எதுக்கு?`), { btns: readNames(c.app).filter((n) => !n.off && n.key !== 'other').sort((a, b) => b.score - a.score).slice(0, 6).map((n) => ({ text: n.label, art: n.ic, run: () => doWants(c, [{ ...w, name: n, need: '', note: '' }]) })) }) };
        r = makeEntry({ ...base, type: 'expense', category: w.name.key, amount: w.amount }, { me: me(), cats: [w.name] }); t = w.name.label;
    } else if (w.do === 'diesel') {
        const last = lastDieselRate(readCash()); const typed = w.rate || (w.litres && w.amount ? Math.round((w.amount / w.litres) * 100) / 100 : 0); const rate = typed || last;
        if (!rate) return { need: need({ ...w, need: 'drate' }, c.say('What is the diesel rate for a litre?', 'Diesel oru litre evlo?', 'டீசல் ஒரு லிட்டர் எவ்ளோ?')) };
        const litres = w.litres || Math.round((w.amount / rate) * 100) / 100;
        const cars = rigVehicles(base.rigId) || []; const mine = readCash().find((e) => e?.type === 'diesel' && !e.deleted && cars.some((v) => v.id === e.vehicleId))?.vehicleId || cars[0]?.id || '';
        r = makeEntry({ ...base, type: 'diesel', litres, rate, total: w.amount || undefined, vehicleId: mine }, { me: me() }); t = `Diesel ${litres} L`;
        if (!typed) s = c.say(en`At ₹${rate} a litre, the last rate.`, `Litre ₹${rate}, kadaisi rate.`, `லிட்டர் ₹${rate}, கடைசி ரேட்.`);
    } else {
        const p = readWorkers().find((y) => y.id === w.person.id); if (!p) return { error: 'This person is not in your staff list.' };
        r = makeEntry({ ...base, type: w.type, workerId: p.id, workerName: workerLabel(p), amount: w.amount, rigId: p.rigId || null }, { me: me() });
        t = `${p.name}, ${w.type === 'wage' ? 'salary' : 'advance'}`;
        return r.error ? r : { entry: r.entry, t, s, place: rigById(p.rigId)?.name || '' };
    }
    return r.error ? r : { entry: r.entry, t, s, place };
}
const put = (c, list) => { if (!saveCash(c.app, [...list, ...readCash()])) throw new Error('Could not save. Try again.'); told(list); };
const told = (list) => { cashChanged(); if (list.some((e) => e.type === 'diesel')) fire('drillrig:stock-changed', 'drillrig:diesel-changed'); };
const takeBack = (c, list) => () => { const ids = new Set(list.map((e) => e.id)); const ok = saveCash(c.app, readCash().filter((e) => !ids.has(e.id))) !== false; if (ok) told(list); return ok; };
const sorry = (r) => ({ head: r.error, mood: 'sorry', none: true });

async function money(c, w, fail) {
    if (!can('expenses')) return fail(lockedText('Expenses'));
    if (w.do === 'staffmoney' && !can('workers')) return fail(lockedText('Staff'));
    if (w.do === 'staffmoney' && !w.type) return { head: c.say('Was it an advance or salary?', 'Advance-a, sambalama?', 'அட்வான்ஸா, சம்பளமா?'), s: `${w.person.name}, ${inr(w.amount)}`, mood: 'talk', btns: [['Advance', 'advance'], ['Salary', 'wage']].map(([text, type]) => ({ text, run: () => doWants(c, [{ ...w, type }]) })) };
    const x = entryOf(c, w); if (x.need) return x.need; if (x.error) return sorry(x);
    const e = x.entry; const head = `${x.t}, ${inr(e.amount)}${x.place ? `, ${x.place}` : ''}`;
    const where = c.say(en`Written in Expenses, ${CASH[e.paidBy] || 'cash'}, ${dayText(c, e.date)}.`, `Expenses-la ezhudhiyachu, ${CASH[e.paidBy] || 'cash'}, ${dayText(c, e.date)}.`, `Expenses-ல எழுதியாச்சு, ${CASH[e.paidBy] || 'cash'}, ${dayText(c, e.date)}.`);
    const save = async () => { put(c, [e]); return done(c, { head, what: head, s: where, note: x.s, art: e.type === 'diesel' ? 'fuel' : w.name?.ic || 'hand-coins' }, isOwnerOrLocal() ? takeBack(c, [e]) : null); };
    const hit = sameMoney(readCash(), e);
    if (hit) return askFirst(c, { head: c.say(en`${entryTitle(hit)} ${inr(e.amount)} is there already for that day. Write one more?`, `${entryTitle(hit)} ${inr(e.amount)} andha naalukku munnadiye irukku. Innum onnu ezhudhava?`, `${entryTitle(hit)} ${inr(e.amount)} அந்த நாளுக்கு முன்னாடியே இருக்கு. இன்னும் ஒண்ணு எழுதவா?`) }, 'Yes, one more', save);
    // Staff cannot take an entry back (only the owner can delete), and a name that was only close is asked too.
    if (w.ask || !isOwnerOrLocal()) return askFirst(c, { head, s: `${e.paidBy === 'upi' ? 'UPI' : e.paidBy === 'bank' ? 'Bank' : 'Cash'}, ${dayText(c, e.date)}`, note: c.say('Is this right? Then I write it.', 'Idhu sariya? Sari-na ezhudhuren.', 'இது சரியா? சரின்னா எழுதுறேன்.') }, 'Yes, write it', save);
    return save();
}
/** "800 lunch and 200 tea": all of them, one Undo. */
async function several(c, wants, fail) {
    if (wants.some((w) => !['expense', 'diesel', 'staffmoney'].includes(w.do) || (w.do === 'staffmoney' && !w.type))) return { head: c.say('One thing at a time, please.', 'Onnu onna sollunga.', 'ஒண்ணு ஒண்ணா சொல்லுங்க.'), mood: 'talk', none: true };
    if (!can('expenses')) return fail(lockedText('Expenses'));
    const all = wants.map((w) => entryOf(c, w)); const bad = all.find((x) => x.error || x.need); if (bad) return bad.need ? { head: bad.need.head, mood: 'talk', none: true } : sorry(bad);
    const list = all.map((x) => x.entry); const sum = list.reduce((t, e) => t + e.amount, 0);
    const rows = all.map((x) => ({ art: x.entry.type === 'diesel' ? 'fuel' : 'receipt', t: x.t, s: x.place, e: inr(x.entry.amount) }));
    const save = async () => { put(c, list); return done(c, { head: c.say(en`${list.length} entries written, ${inr(sum)}`, `${list.length} entry ezhudhiyachu, ${inr(sum)}`, `${list.length} என்ட்ரி எழுதியாச்சு, ${inr(sum)}`), rows }, isOwnerOrLocal() ? takeBack(c, list) : null); };
    if (list.some((e) => sameMoney(readCash(), e)) || wants.some((w) => w.ask) || !isOwnerOrLocal()) return askFirst(c, { head: c.say('Is this right? Then I write it.', 'Idhu sariya? Sari-na ezhudhuren.', 'இது சரியா? சரின்னா எழுதுறேன்.'), rows, note: list.some((e) => sameMoney(readCash(), e)) ? c.say('The same is there already for that day.', 'Adhe madhiri andha naalukku munnadiye irukku.', 'அதே மாதிரி அந்த நாளுக்கு முன்னாடியே இருக்கு.') : '' }, 'Yes, write them', save);
    return save();
}
async function givecash(c, w, fail) {
    if (!isOwnerOrLocal()) return ownerOnly(c);
    if (!can('expenses')) return fail(lockedText('Expenses'));
    const was = readCash().find((e) => e?.holderId === w.person.id && e.rigId);
    const r = makeEntry({ type: 'in', from: 'owner', amount: w.amount, date: w.day || c.today, note: '', rigId: was?.rigId || null }, { me: { id: w.person.id, name: w.person.name } });
    if (r.error) return sorry(r);
    put(c, [r.entry]);
    return done(c, { head: c.say(en`${inr(r.entry.amount)} given to ${w.person.name}`, `${w.person.name}-ku ${inr(r.entry.amount)} kuduthadhu ezhudhiyachu`, `${w.person.name}-க்கு ${inr(r.entry.amount)} கொடுத்தது எழுதியாச்சு`), s: c.say('It is in their cash in hand now.', 'Avanga kaila irukka cash-la serndhachu.', 'அவங்க கையில இருக்க கேஷ்ல சேர்ந்தாச்சு.'), art: 'hand-coins' }, takeBack(c, [r.entry]));
}

// ------------------------------------------------------------------ attendance
const STATUS = { present: 'Present', half: 'Half day', absent: 'Absent', holiday: 'Holiday' };
async function attend(c, w, fail) {
    if (!can('workers')) return fail(lockedText('Attendance'));
    const staff = readWorkers().filter((x) => x && !x.deleted && isActive(x)); const mine = w.all ? staff.filter((x) => !w.rig || x.rigId === w.rig.id) : staff.filter((x) => w.people.some((p) => p.id === x.id));
    if (!mine.length) return fail('No such person in your staff list.');
    const by = currentUser() || LOCAL_HOLDER; const before = marksOn(readAttendance(), w.day); const prev = new Map(readAttendance().map((r) => [r.id, r]));
    const recs = markAll(mine, w.day, w.status, { by }); if (recs.error) return fail(recs.error); const list = recs.records;
    const write = (l) => { const ok = c.app.saveToStorage(STORAGE_KEYS.attendance, upsertAll(readAttendance(), l)); fire('drillrig:attendance-changed'); return ok; };
    if (write(list) === false) return fail('Could not save. Try again.');
    const back = () => write(list.map((r) => ({ ...(before.has(r.workerId) ? prev.get(r.id) || r : r), status: before.get(r.workerId) || 'none', updatedAt: new Date().toISOString() })));
    const st = STATUS[w.status]; const d = dayText(c, w.day);
    const head = w.all ? c.say(en`All ${list.length} marked: ${st}, ${d}`, `${list.length} perukkum pottachu: ${st}, ${d}`, `${list.length} பேருக்கும் போட்டாச்சு: ${st}, ${d}`) : `${mine[0].name}: ${st}, ${d}`;
    return done(c, { head, s: c.say('Written in Attendance.', 'Attendance-la ezhudhiyachu.', 'அட்டெண்டன்ஸ்ல எழுதியாச்சு.'), art: 'calendar-check' }, back);
}

// ------------------------------------------------------------------ reminders on this phone
const times = (c, w) => ({ head: c.say('Morning or evening?', 'Kaalaila-ya, saayangalama?', 'காலையிலயா, சாயங்காலமா?'), mood: 'talk', btns: w.two.map((h) => ({ text: hourText(h), run: () => doWants(c, [{ ...w, two: null, h }]) })) });
async function remind(c, w, fail) {
    if (w.kind === 'attend' && !can('workers')) return fail(lockedText('Attendance'));
    if (w.need === 'time') return need(w, c.say('At what time?', 'Ethana manikku?', 'எத்தனை மணிக்கு?'), { btns: (w.kind === 'attend' ? [17, 18, 19, 20] : [6, 7, 8, 9]).map((h) => ({ text: hourText(h), run: () => doWants(c, [{ ...w, need: '', h }]) })) });
    if (w.two) return times(c, w);
    const note = w.half ? c.say(en`Only full hours, so ${hourText(w.h)}.`, `Muzhu mani mattum, adhanala ${hourText(w.h)}.`, `முழு மணி மட்டும், அதனால ${hourText(w.h)}.`) : '';
    const said = (name, h, was, back) => done(c, {
        head: h === null ? c.say(en`${name}: off now`, `${name}: ippo off`, `${name}: இப்போ ஆஃப்`) : `${name}: ${hourText(h)}`, art: 'alarm-clock', note,
        s: was === null ? c.say('It was off.', 'Munnadi off-la irundhadhu.', 'முன்னாடி ஆஃப்ல இருந்தது.') : c.say(en`It was ${hourText(was)}.`, `Munnadi ${hourText(was)}.`, `முன்னாடி ${hourText(was)}.`)
    }, back);
    if (w.kind === 'attend' || w.kind === 'bore') {
        const [read, save, on] = w.kind === 'attend' ? [readReminder, saveReminder, 'on'] : [readBoreRemind, saveBoreRemind, 'morning']; const was = read();
        if (!save({ ...was, [on]: !w.off, ...(w.off ? {} : { hour: w.h }) })) return fail('Could not save on this phone.');
        const x = said(w.kind === 'attend' ? 'Attendance reminder' : 'Bores of the day', w.off ? null : w.h, was[on] ? was.hour : null, () => save(was));
        return phoneAlertsOn() || w.off ? x : { ...x, note: c.say('Phone alerts are off on this phone. Turn them on to get it.', 'Indha phone-la alert off-la irukku. On pannunga.', 'இந்த போன்ல அலர்ட் ஆஃப்ல இருக்கு. ஆன் பண்ணுங்க.'), acts: [{ text: 'Open Phone alerts', go: () => page(c, 'Phone alerts') }] };
    }
    const was = phoneNow(); const wasOn = phoneAlertsOn();
    if (w.off) { if (!wasOn) return { head: c.say('They are off already.', 'Munnadiye off-la irukku.', 'முன்னாடியே ஆஃப்ல இருக்கு.'), mood: 'calm' }; await turnOff(); return said('Reminders', null, was.hour ?? 8, () => turnOn(c.app, { hour: was.hour ?? 8 })); }
    if (!supported() || !allowed()) return { ...fail(!allowed() ? 'Sign in as the owner or a manager to get reminders on the phone.' : 'This phone cannot show reminders yet. Put DrillRig on the home screen first.') };
    await turnOn(c.app, { hour: w.h });
    return said('Reminder time', w.h, wasOn ? was.hour ?? 8 : null, () => (wasOn ? turnOn(c.app, { hour: was.hour ?? 8 }) : turnOff()));
}
async function spentfrom(c, w, fail) {
    if (!isOwnerOrLocal()) return ownerOnly(c);
    if (!supported() || !allowed()) return fail(!allowed() ? 'Sign in as the owner to get messages on the phone.' : 'This phone cannot show messages yet. Put DrillRig on the home screen first.');
    const was = phoneNow(); const wasOn = phoneAlertsOn(); const old = kindsOf(was, 'owner'); const hour = was.hour ?? 8;
    const kinds = old.includes('spent') ? old : [...old, INSTANT.find((k) => k[0] === 'spent')[0]];
    await turnOn(c.app, { hour, kinds, spentFrom: w.n });
    return done(c, { head: c.say(en`A message comes when staff spend ${inr(w.n)} or more`, `Staff ${inr(w.n)} illa adhukku mela selavu panna message varum`, `ஸ்டாஃப் ${inr(w.n)} இல்ல அதுக்கு மேல செலவு பண்ணா மெசேஜ் வரும்`), s: wasOn && Number.isInteger(was.spentFrom) ? c.say(en`It was ${inr(was.spentFrom)}.`, `Munnadi ${inr(was.spentFrom)}.`, `முன்னாடி ${inr(was.spentFrom)}.`) : '', art: 'bell' }, () => (wasOn ? turnOn(c.app, { hour, kinds: old, ...(Number.isInteger(was.spentFrom) ? { spentFrom: was.spentFrom } : {}) }) : turnOff()));
}

// ------------------------------------------------------------------ how the bill and the rig look
async function look(c, w, fail) {
    if (!isOwnerOrLocal()) return ownerOnly(c);
    const b = c.app.brand; const was = [b.billLook, b.billColor]; const old = lookOf(b);
    const set = ([l, k]) => { b.billLook = l; b.billColor = k; const ok = c.app.saveToStorage(STORAGE_KEYS.brand, b); c.app.applyBrandToUI?.(); c.app.renderMenuTiles?.(); return ok; };
    if (set([w.look || b.billLook || '', w.color || b.billColor || '']) === false) return fail('Could not save. Try again.');
    const name = (k, l) => l.find((x) => x.key === k)?.label || ''; const now = lookOf(b);
    const text = [w.look ? name(now.look, LOOKS) : '', w.color ? name(now.color, COLORS) : ''].filter(Boolean).join(', '); const before = [w.look ? name(old.look, LOOKS) : '', w.color ? name(old.color, COLORS) : ''].filter(Boolean).join(', ');
    return done(c, { head: c.say(en`Your bills are ${text} now`, `Unga bill ippo ${text}`, `உங்க பில் இப்போ ${text}`), what: `Bill: ${text}`, s: c.say(en`It was ${before}. No amount changes.`, `Munnadi ${before}. Amount edhuvum maaradhu.`, `முன்னாடி ${before}. தொகை எதுவும் மாறாது.`), art: 'bill-look', acts: [{ text: 'See it', go: () => page(c, 'Bill look') }] }, () => set(was));
}
async function rigcolor(c, w, fail) {
    if (!isOwnerOrLocal() || !currentUser()) return ownerOnly(c);
    const key = w.color === 'purple' ? 'violet' : w.color; const label = COLOR_LIST.find(([k]) => k === key)?.[1];
    if (!label) return fail(`A rig can be ${COLOR_LIST.map((x) => x[1]).join(', ')}.`);
    const was = rigColor(w.rig.id); const set = (k) => rigRpc('drillrig_rig_color', { p_rig: w.rig.id, p_color: k });
    await set(key);
    return done(c, { head: c.say(en`${w.rig.name} is ${label} now`, `${w.rig.name} ippo ${label}`, `${w.rig.name} இப்போ ${label}`), s: c.say(en`It was ${COLOR_LIST.find(([k]) => k === was)?.[1] || 'Green'}.`, `Munnadi ${COLOR_LIST.find(([k]) => k === was)?.[1] || 'Green'}.`, `முன்னாடி ${COLOR_LIST.find(([k]) => k === was)?.[1] || 'Green'}.`), art: 'rig' }, () => set(was));
}
async function rigname(c, w) {
    const rig = visibleRigs().find((r) => r.id === w.rig.id); if (!isOwnerOrLocal() || !currentUser() || !rig) return ownerOnly(c);
    const was = rig.name; const set = (n) => rigRpc('drillrig_save_rig', { p_rig: rig.id, p_name: n, p_prefix: rig.bill_prefix });
    await set(w.to);
    return done(c, { head: c.say(en`${was} is called ${w.to} now`, `${was} peru ippo ${w.to}`, `${was} பேரு இப்போ ${w.to}`), art: 'rig' }, () => set(was));
}

// ------------------------------------------------------------------ rates: always asked first
async function rate(c, w, fail) {
    const app = c.app; if (!isOwnerOrLocal()) return ownerOnly(c);
    const cards = app.rateProfiles || [];
    const card = w.size === '4.75' ? cards.find((x) => String(x?.dia || '').startsWith('4.75')) : cards.find((x) => x.id === (w.rig && visibleRigs().length > 1 ? cardOfRig(app.brand, cards, w.rig.id) : app.companyCardId?.())) || cards.find((x) => x.isDefault) || cards[0];
    if (!card) return { ...fail(c.say('There is no rate card for 4.75 inch yet.', '4.75 inch-ku rate card innum illa.', '4.75 இன்ச்க்கு ரேட் கார்டு இன்னும் இல்ல.')), acts: [{ text: 'Open Rates & slabs', go: () => page(c, 'Rates & slabs') }] };
    if (w.need === 'rate') return need(w, c.say('What is the new rate?', 'Pudhu rate evlo?', 'புது ரேட் எவ்ளோ?'));
    const x = rateChange(card, w); if (x.error) return { ...fail(x.error), acts: [{ text: 'Open Rates & slabs', go: () => page(c, 'Rates & slabs') }] };
    const show = (n) => (x.unit === 'word' ? n : x.unit === 'ft' ? `${n} ft` : `${inr(n)}${x.unit ? ` ${x.unit}` : ''}`); // ₹ and 62.50 both
    if (x.same) return { head: c.say(en`It is ${show(x.was)} already.`, `Ippove ${show(x.was)} dhaan.`, `இப்பவே ${show(x.was)} தான்.`), s: x.label, mood: 'calm' };
    const name = cards.length > 1 ? `Rate card: ${card.name}` : '';
    const set = (rates) => {
        const p = app.rateProfiles.find((y) => y.id === card.id); if (!p) return false;
        if (app.isRateStudioOpen?.()) app.toggleRateStudio(false); // its boxes would put the old rate back
        p.rates = JSON.parse(JSON.stringify(rates));
        if (app.saveToStorage(STORAGE_KEYS.rateProfiles, app.rateProfiles) === false) return false;
        if (app.ratesBeforeBillEdit) { // a saved bill is open: it keeps its own rates, only the live ones behind it change
            if ((app.ratesBeforeBillEdit.profileId || app.activeRateProfileId) === card.id) { app.ratesBeforeBillEdit = { ...JSON.parse(JSON.stringify(rates)), profileId: card.id }; app.saveToStorage(STORAGE_KEYS.rates, app.rates); }
        } else if (app.hasRigCards?.()) app.refreshRigCard?.(); // a bill that is being typed keeps its rates
        else if (app.activeRateProfileId === card.id) app.applyRateProfileToBill(card.id, false);
        app.renderRateProfilesUI?.(); return true;
    };
    const old = JSON.parse(JSON.stringify(card.rates));
    return askFirst(c, {
        head: x.label, s: name, art: 'calculator', rows: [{ t: c.say('Now', 'Ippo', 'இப்போ'), e: show(x.was) }, { t: c.say('New', 'Pudhusu', 'புதுசு'), e: show(x.now), tone: 'good' }, ...(x.more.length ? [{ t: `${x.more[0].t.split(' ')[0]} to ${x.more[x.more.length - 1].t.split(' ')[2]} ft`, e: x.more.map((m) => inr(m.now)).join(', ') }] : [])],
        note: c.say('A rate changes every new bill, so I ask first. Saved bills stay as they are.', 'Rate ellaa pudhu bill-layum maarum, adhanala kekkuren. Pazhaya bill maaradhu.', 'ரேட் எல்லா புது பில்லயும் மாறும், அதனால கேக்குறேன். பழைய பில் மாறாது.')
    }, 'Yes, change it', async () => {
        if (!set(x.rates)) throw new Error('Could not save. Try again.');
        return done(c, { head: `${x.label}: ${show(x.now)}`, s: c.say('Changed. New bills use it.', 'Maathiyachu. Pudhu bill-la idhu varum.', 'மாத்தியாச்சு. புது பில்ல இது வரும்.'), art: 'calculator' }, () => set(old));
    });
}

// ------------------------------------------------------------------ what opens a page, filled in
function page(c, title) { const p = (c.app.menuPages?.() || []).find((x) => x.title === title); if (p) p.open(); else c.app.showToast?.('This page is not open for you. Ask the owner.'); }
const filled = (c, text, go, more = {}) => ({ head: c.say('I filled in what you said. Check it and tap Save.', 'Neenga sonnadha pottuten. Paathutu Save pannunga.', 'நீங்க சொன்னதை போட்டுட்டேன். பாத்துட்டு Save பண்ணுங்க.'), mood: 'happy', acts: [{ text, go }], ...more });
const fillBox = (id, v) => { const b = document.getElementById(id); if (b && v) { b.value = String(v); b.dispatchEvent(new Event('input', { bubbles: true })); } };

async function pipes(c, w, fail) {
    if (!can('stock')) return fail(lockedText('Stock'));
    const cost = w.whole ? Math.round(w.cost / w.count) : w.cost; const name = { casing1: '7 inch', casing2: '10 inch', pvc5: '5 inch' }[w.size];
    return filled(c, 'Open the purchase', () => c.app.openPurchase?.({ rigId: w.rig?.id || null, tab: 'pipes', size: w.size, drafts: { pipes: { size: w.size, count: w.count, ...(cost ? { cost: String(cost) } : {}), ...(w.day ? { date: w.day } : {}) } } }), { s: `${w.count} pipes, ${name}${cost ? `, ${inr(cost)} each` : ''}${w.rig ? `, ${w.rig.name}` : ''}`, art: 'cylinder' });
}
async function payment(c, w, fail) {
    if (!canSeeBills() || !can('bills')) return fail(lockedText('Payments'));
    const x = duesSummary(c.app.history || [], c.today).customers.find((d) => d.custId === w.person.id || (!d.custId && d.name === w.person.name));
    if (!x) return { head: c.say(en`${w.person.name} has nothing to pay.`, `${w.person.name} edhuvum thara vendiyadhu illa.`, `${w.person.name} எதுவும் தர வேண்டியது இல்ல.`), mood: 'talk', none: true };
    const open = (id) => () => { c.app.openRecordPaymentModal(id); setTimeout(() => { fillBox('rpmAmountInput', w.amount); if (w.way) c.app.rpmModes?.set({ upi: 'UPI', bank: 'Bank' }[w.way] || 'Cash'); }, 120); };
    if (x.billIds.length === 1) return filled(c, 'Open the payment', open(x.billIds[0]), { s: `${w.person.name}, ${inr(w.amount)}`, art: 'indian-rupee' });
    const bills = x.billIds.map((id) => c.app.history.find((b) => b.id === id)).filter(Boolean).slice(0, 6);
    return { head: c.say('Which bill did they pay?', 'Endha bill-ku kuduthaanga?', 'எந்த பில்லுக்கு கொடுத்தாங்க?'), s: `${w.person.name}, ${inr(w.amount)}`, mood: 'talk', rows: bills.map((b) => ({ art: 'receipt', t: join(shortDate(billDay(b)), b.custLocation), s: b.snapshot?.totalDepth ? depthText(b.snapshot) : '', e: inr(dueOf(b)), go: open(b.id) })) };
}
async function openForm(c, w, fail) {
    const { app } = c;
    if (w.page === 'booking') {
        if (!app.openBookingForm || !can('bills')) return fail(lockedText('Bookings'));
        const p = w.person ? (app.customers || []).find((x) => x.id === w.person.id) : null;
        return filled(c, 'Open the booking', () => app.openBookingForm({ date: w.day, rigId: w.rig?.id || '', feet: w.feet || '', customer: { id: p?.id || '', name: p?.name || w.name || '', phone: p?.phone || w.phone || '', village: w.village || p?.village || '' } }), { s: [w.name, w.village, w.day && shortDate(w.day), w.feet && `${w.feet} ft`].filter(Boolean).join(', '), art: 'booking' });
    }
    if (w.page === 'staff') {
        if (!can('workers')) return fail(lockedText('Staff'));
        return filled(c, 'Open the staff form', () => { openAddStaff(app, { rigId: w.rig?.id || null, type: w.type || 'operator' }); setTimeout(() => { if (w.month) document.querySelector('input[name="sfKindnew"][value="month"]')?.click(); fillBox('sfNamenew', w.name); fillBox('sfAmtnew', w.wage); }, 120); }, { s: [w.name, w.wage && inr(w.wage)].filter(Boolean).join(', '), art: 'hard-hat' });
    }
    if (w.page === 'bit' || w.page === 'hammer') { if (!can('stock')) return fail(lockedText('Stock')); return filled(c, 'Open the purchase', () => app.openPurchase?.({ rigId: w.rig?.id || null, tab: w.page }), { head: c.say('Type the size and the price there.', 'Size-um vilaiyum anga podunga.', 'சைஸும் விலையும் அங்க போடுங்க.'), art: w.page === 'bit' ? 'drill' : 'hammer' }); }
    const title = PAGE[w.page]; const have = (app.menuPages?.() || []).some((p) => p.title === title); if (!have) return ownerOnly(c);
    return { head: c.say(en`You change this in ${title}.`, `Idha ${title}-la maathalaam.`, `இதை ${title}-ல மாத்தலாம்.`), mood: 'happy', acts: [{ text: `Open ${title}`, go: () => page(c, title) }] };
}

// ------------------------------------------------------------------ what it never does
async function never(c, w) {
    const T = {
        delete: [c.say('I never delete bills or your business.', 'Naan bill-ayum business-ayum delete panna maaten.', 'நான் பில்லையும் பிசினஸையும் டெலிட் பண்ண மாட்டேன்.'), c.say('You can do it yourself: open the bill in Bills. It waits 30 days in the Recycle bin.', 'Neengale pannalaam: Bills-la bill-a thirandhu. 30 naal Recycle bin-la irukkum.', 'நீங்களே பண்ணலாம்: Bills-ல பில்லை திறந்து. 30 நாள் Recycle bin-ல இருக்கும்.')],
        bill: [c.say('I never change the amount of a saved bill.', 'Save panna bill amount-a naan maatha maaten.', 'சேவ் பண்ண பில் தொகையை நான் மாத்த மாட்டேன்.'), c.say('Open the bill in Bills and change it there yourself.', 'Bills-la bill-a thirandhu neengale maathunga.', 'Bills-ல பில்லை திறந்து நீங்களே மாத்துங்க.')],
        send: [c.say('I never send a message by myself.', 'Naane message anuppa maaten.', 'நானே மெசேஜ் அனுப்ப மாட்டேன்.'), c.say('Open the bill and tap WhatsApp. You press Send.', 'Bill-a thirandhu WhatsApp thodunga. Send neenga thodunga.', 'பில்லை திறந்து WhatsApp தொடுங்க. Send நீங்க தொடுங்க.')],
        pay: [c.say('I never pay or send money.', 'Naan panam anuppa maaten.', 'நான் பணம் அனுப்ப மாட்டேன்.'), c.say('I can write it down after you paid.', 'Neenga kudutha piragu naan ezhudhi vaikkuren.', 'நீங்க கொடுத்த பிறகு நான் எழுதி வைக்கிறேன்.')]
    }[w.what];
    return { head: T[0], s: T[1], mood: 'talk', none: true, acts: w.what === 'pay' || !canSeeBills() ? [] : [{ text: 'Open Bills', go: () => c.app.switchTab('tab-history') }] };
}
async function undo(c) {
    if (!c.undo) return { head: c.say('There is nothing to take back.', 'Thirumba edukka edhuvum illa.', 'திரும்ப எடுக்க எதுவும் இல்ல.'), mood: 'calm' };
    return c.undo();
}
const DO = { applook: (c, w) => doAppLook(c, w, { ownerOnly, done }), expense: money, diesel: money, staffmoney: money, givecash, attend, remind, spentfrom, look, rigcolor, rigname, rate, pipes, payment, open: openForm, never, undo };
export const DOABLE = Object.keys(DO);
