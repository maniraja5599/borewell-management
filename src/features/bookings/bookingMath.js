// Bookings (owner, 25 Dec 2026, canvas boards 18 to 19): one record for each bore that is promised. Pure: no DOM, no storage.
//   { id, name, phone, village, place, customerId, agent: { id, name, phone }, feet, job: 'new' | 'rebore', dia, date, rigId,
//     startedAt, startBit, doneAt (boreStart.js), status: 'open' | 'cancelled', cancel: { at, money }, keptTo, billId, payments: [...], by, createdAt, updatedAt }
// An advance is kept in `payments` in the very shape a bill keeps it (amount, day, mode, who took it), so making the bill
// moves it as it is, and two phones adding an advance at once are merged by the same code as a bill (cloud/syncPlan.js).
// Until the bill is made the money counts as got on its own day (openMoney); after that the bill's own payments count.
import { advanceModeFields } from '../bill/advanceMode.js';

export const JOBS = [{ key: 'new', label: 'New bore' }, { key: 'rebore', label: 'Re-bore' }];
export const DIAS = ['4.75"', '6.5"', '8"', '10"', '12"']; // as on New Bill
export const PAY_WAYS = [{ key: 'cash', label: 'Cash' }, { key: 'upi', label: 'UPI' }, { key: 'bank', label: 'Bank' }];
export const MAX_ADVANCE = 99999999;

const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const whole = (v, max) => Math.min(max, Math.max(0, Math.round(Number(String(v ?? '').replace(/[₹,\s]/g, '')) || 0)));
export const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && Number.isFinite(Date.parse(`${v}T00:00:00Z`));
export const newId = (p, now = Date.now()) => `${p}_${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const digits = (v) => String(v || '').replace(/\D/g, '').slice(-10);

// ---- days
const dayMs = (day) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day, n) => new Date(dayMs(day) + n * 864e5).toISOString().slice(0, 10);
export const weekday = (day) => new Date(dayMs(day)).getUTCDay(); // 0 = Sunday
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Thu 21 Jan"; another year is told too. */
export function dayText(day, today = '') {
    if (!isDay(day)) return '';
    const t = `${WD[weekday(day)]} ${Number(day.slice(8))} ${MON[Number(day.slice(5, 7)) - 1]}`;
    return today && day.slice(0, 4) !== today.slice(0, 4) ? `${t} ${day.slice(0, 4)}` : t;
}
export const shortDay = (day) => (isDay(day) ? `${Number(day.slice(8))} ${MON[Number(day.slice(5, 7)) - 1]}` : '');
/** "Today, Mon 18 Jan" / "Tomorrow, Tue 19 Jan" / "Thu 21 Jan". */
export function dayHead(day, today) {
    if (!isDay(day)) return 'No date yet';
    return `${day === today ? 'Today, ' : day === addDays(today, 1) ? 'Tomorrow, ' : ''}${dayText(day, today)}`;
}

// ---- one booking
/** "Muthu's customer": the agent did not say the name. The same words as on a bill (agents/agentMath.js). */
export const nameOf = (b) => b?.name || (b?.agent?.name ? `${b.agent.name}'s customer` : 'No name');
export const titleOf = (b) => [nameOf(b), b?.village].filter(Boolean).join(', ');
export const jobText = (b) => (b?.job === 'rebore' ? 're-bore' : 'new bore');
/** "Rig 1, new bore, 500 ft". */
export const lineOf = (b, rigName = '') => [rigName || 'No rig yet', jobText(b), b?.feet ? `${b.feet.toLocaleString('en-IN')} ft` : ''].filter(Boolean).join(', ');

/** Check and clean what was typed. existing = the booking being changed. Returns { booking } or { error }. */
export function makeBooking(input, { existing = null, by = null, now = new Date() } = {}) {
    const name = text(input.name, 80);
    const agent = input.agent?.id ? { id: String(input.agent.id), name: text(input.agent.name, 80), phone: text(input.agent.phone, 20) } : null;
    if (!name && !agent) return { error: 'Type the customer’s name.' };
    const date = String(input.date || '');
    if (date && !isDay(date)) return { error: 'Choose the day again.' };
    const at = now.toISOString();
    const b = {
        ...(existing || { id: newId('bkg', now.getTime()), status: 'open', payments: [], createdAt: at, ...(by ? { by: { id: by.id, name: by.name || '' } } : {}) }),
        name, phone: text(input.phone, 20), village: text(input.village, 80), place: text(input.place, 160),
        feet: whole(input.feet, 5000), job: input.job === 'rebore' ? 'rebore' : 'new', dia: DIAS.includes(input.dia) ? input.dia : '6.5"',
        date, updatedAt: at
    };
    if (Number.isFinite(input.loc?.lat) && Number.isFinite(input.loc?.lng)) b.loc = { lat: input.loc.lat, lng: input.loc.lng }; // the customer sent it with the request
    if (input.customerId) b.customerId = String(input.customerId); else delete b.customerId;
    if (agent) b.agent = agent; else delete b.agent;
    if (input.rigId) b.rigId = String(input.rigId); else delete b.rigId;
    return { booking: b };
}

// ---- advance
export const paysOf = (b) => (Array.isArray(b?.payments) ? b.payments : []).filter((p) => p && typeof p === 'object');
export const advanceOf = (b) => paysOf(b).reduce((t, p) => t + Math.round(Number(p.amount) || 0), 0);
export const wayOf = (p) => (p?.mode === 'UPI' ? 'upi' : p?.mode === 'Bank' ? 'bank' : 'cash');
export const wayText = (p) => PAY_WAYS.find((w) => w.key === wayOf(p)).label;
/** "18 Jan, UPI" / "20 Jan, cash, Mani took it". */
export const payText = (p, meId = '') => [shortDay(String(p.date || '').slice(0, 10)), p.refund ? `given back, ${wayText(p)}` : wayText(p), wayOf(p) === 'cash' && !p.refund && p.by?.name && p.by.id !== meId ? `${p.by.name} took it` : ''].filter(Boolean).join(', ');

/** Add or change one advance. Returns { booking } or { error }. */
export function withAdvance(b, input, { by = null, payId = '', today, now = new Date() } = {}) {
    const amount = whole(input.amount, MAX_ADVANCE);
    if (!amount) return { error: 'Type the advance amount.' };
    const date = isDay(input.date) ? input.date : today;
    if (date > today) return { error: 'The day of an advance cannot be later than today.' };
    const at = now.toISOString();
    const taker = input.by?.id ? { by: { id: input.by.id, name: input.by.name || '' } } : by ? { by: { id: by.id, name: by.name || '' } } : {};
    const same = { amount, date, ...advanceModeFields(input.way), ...taker };
    const list = paysOf(b);
    const payments = payId ? list.map((p) => (p.id === payId ? { ...p, ...same, editedAt: at } : p))
        : [...list, { id: newId('adv', now.getTime()), ...same, note: 'Advance on booking', isAdvance: true, createdAt: at }];
    payments.sort((x, y) => String(x.date).localeCompare(String(y.date)) || String(x.createdAt || '').localeCompare(String(y.createdAt || '')));
    return { booking: { ...b, payments } }; // updatedAt = the details only (cloud/syncPlan.js mergeTwoCopies)
}
export function withoutAdvance(b, payId) {
    return { ...b, payments: paysOf(b).filter((p) => p.id !== payId), removedPaymentIds: [...new Set([...(b.removedPaymentIds || []), payId])] };
}

/** Cancel. money: '' (no advance), 'back' (given back today) or 'keep' (for their next booking). */
export function cancelled(b, { money = '', way = 'cash', by = null, today, now = new Date() } = {}) {
    const at = now.toISOString();
    const left = advanceOf(b);
    const back = money === 'back' && left > 0
        ? [{ id: newId('ref', now.getTime()), amount: -left, date: today, ...advanceModeFields(way), refund: true, isAdvance: true, note: 'Advance given back', createdAt: at, ...(by ? { by: { id: by.id, name: by.name || '' } } : {}) }] : [];
    return { ...b, status: 'cancelled', cancel: { at, money: left > 0 ? money : '' }, payments: [...paysOf(b), ...back], updatedAt: at };
}
/** Open again. Money that was given back stays given back. */
export function reopened(b, now = new Date()) {
    const { cancel, keptTo, ...rest } = b;
    return { ...rest, status: 'open', updatedAt: now.toISOString() };
}

// ---- where it stands
/** Made into a bill. hasBill(id) = false only when this phone sees every bill and this one was deleted: the booking is open again. */
export const isBilled = (b, hasBill = () => true) => Boolean(b?.billId) && hasBill(b.billId);
export const isOpen = (b, hasBill) => Boolean(b) && !b.deleted && b.status !== 'cancelled' && !isBilled(b, hasBill);
/** Step 1 Booked, 2 Drilling, 3 Bill made. */
export const stepOf = (b, hasBill) => (isBilled(b, hasBill) ? 3 : b?.startedAt ? 2 : 1);
/** Drilling now: started, not said to be finished. */
export const isRunning = (b) => Boolean(b?.startedAt) && !b.doneAt;
const clock = (iso) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}` : ''; };
const dayAt = (iso) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''; };
/** "Started 9:40 AM" / "Started 18 Jan, 9:40 AM" / "Finished, no bill yet". */
export function startWords(b, today) {
    if (!b?.startedAt) return '';
    if (b.doneAt) return 'Finished, no bill yet';
    const day = dayAt(b.startedAt);
    return ['Started', [day === today ? '' : shortDay(day), clock(b.startedAt)].filter(Boolean).join(', ')].filter(Boolean).join(' ');
}
/** Hours by the clock from Start to the bill; null when it was not started, or the bill was made long after (then it says nothing). */
export function clockHours(b, bill) {
    const h = (Date.parse(b?.doneAt || bill?.createdAt) - Date.parse(b?.startedAt)) / 36e5;
    return h > 0 && h <= 48 ? Math.round(h * 10) / 10 : null;
}
/** A cancelled booking whose advance waits for the customer's next bore. */
export const isKept = (b) => b?.status === 'cancelled' && b.cancel?.money === 'keep' && !b.keptTo && !b.billId && advanceOf(b) > 0;

/** Same day: first the rig that is drilling, then as they were booked. */
const byDay = (a, b) => (b.startedAt ? 1 : 0) - (a.startedAt ? 1 : 0) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
/** Coming bores in groups: [{ day, late, list }]; days gone by first (still to be done), then the days, "No date yet" at the end. */
export function comingGroups(list, today, hasBill) {
    const by = new Map();
    for (const b of list || []) {
        if (!isOpen(b, hasBill)) continue;
        const day = isDay(b.date) ? b.date : '';
        if (!by.has(day)) by.set(day, []);
        by.get(day).push(b);
    }
    return [...by.entries()].sort(([a], [b]) => (a === '') - (b === '') || a.localeCompare(b)).map(([day, l]) => ({ day, late: Boolean(day) && day < today, list: l.sort(byDay) }));
}
/** Home: what is late, today and tomorrow. { groups, total } total = every open booking. */
export function nextBores(list, today, hasBill, max = 5) {
    const all = comingGroups(list, today, hasBill);
    const last = addDays(today, 1);
    const groups = [];
    let room = max;
    for (const g of all) {
        if (!g.day || g.day > last || !room) continue;
        const part = g.list.slice(0, room);
        room -= part.length;
        groups.push({ ...g, list: part });
    }
    return { groups, total: all.reduce((t, g) => t + g.list.length, 0) };
}
/** Open bookings of a rig on a day (not `not`). */
export const onThatDay = (list, day, rigId, hasBill, not = '') => (!day || !rigId ? [] : (list || []).filter((b) => isOpen(b, hasBill) && b.date === day && b.rigId === rigId && b.id !== not));

/** An open booking, or a kept advance, of the same person: by mobile, by customer, else the same name when one has no number. */
export function bookingsOf(list, { phone = '', customerId = '', name = '', village = '' } = {}, hasBill) {
    const d = digits(phone);
    const n = text(name, 80).toLowerCase();
    const v = text(village, 80).toLowerCase();
    return (list || []).filter((b) => {
        if (!isOpen(b, hasBill) && !isKept(b)) return false;
        const bd = digits(b.phone);
        if (d.length >= 6 && bd.length >= 6) return d === bd;
        if (customerId && b.customerId) return b.customerId === customerId;
        const bv = text(b.village, 80).toLowerCase();
        return Boolean(n) && text(nameOf(b), 90).toLowerCase() === n && (!v || !bv || v === bv);
    });
}

// ---- calendar
/** Weeks of a month, Sunday first; days of other months = null. */
export function monthGrid(month) {
    const first = `${month}-01`;
    const [y, m] = month.split('-').map(Number);
    const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const cells = [...Array(weekday(first)).fill(null), ...Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
    while (cells.length % 7) cells.push(null);
    return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
export const moveMonth = (month, n) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
/** Monday to Sunday of the week with this day. */
export const weekOf = (day) => { const mon = addDays(day, -((weekday(day) + 6) % 7)); return Array.from({ length: 7 }, (_, i) => addDays(mon, i)); };
/** What a calendar shows on a day: open bookings, and the ones already drilled and billed. */
export const onDay = (list, day, rigId = null) => (list || []).filter((b) => b && !b.deleted && b.status !== 'cancelled' && b.date === day && (rigId === null || (b.rigId || '') === rigId)).sort(byDay);

// ---- money before the bill
/**
 * Advances that are in no bill yet, in the shape of bills, for the "got" and "cash in hand" sums only
 * (money/moneyMath.js gotIn, cash/cashMath.js). advanceOnly: never a bore, never billed, never a due.
 */
export function openMoney(list, hasBill) {
    const out = [];
    for (const b of list || []) {
        if (!b || b.deleted || b.keptTo || isBilled(b, hasBill) || !paysOf(b).length) continue;
        out.push({
            id: `booking:${b.id}`, bookingId: b.id, advanceOnly: true, billNo: '', custName: nameOf(b), custLocation: b.village || '',
            billDate: String(paysOf(b)[0].date || b.createdAt || '').slice(0, 10), rigId: b.rigId || 'none', payments: paysOf(b), snapshot: { docType: 'INVOICE', grandTotal: 0 }
        });
    }
    return out;
}
