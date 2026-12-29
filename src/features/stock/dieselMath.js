// Diesel per vehicle (Dec 2026, owner answers 1-B, 2 "litres too", 3-A, 4-A on the DieselNB board).
//   tank on a vehicle record: vehicle.tank = { size, warn: { by: 'pct' | 'l', v }, feeds: 'self' | 'compressor' }
//     rig lorry starts at 400 L; any other vehicle has a tank only when its size is typed.
//     feeds 'compressor' = this tank runs the compressor (support lorry): its use is worked out
//     per HOUR from the compressor hour meter in work details (bill.work.compStart / compEnd).
//     feeds 'self' = the lorry's own diesel: worked out per BORE.
//   diesel entries (Cash, type 'diesel') carry vehicleId = whose tank. Old entries: "Not marked".
// How full: start from the first fill (the tank holds what was put in, never more than its size),
// then each final bill of the rig takes its usual share, each fill adds (up to the tank size).
// "Usual share" is learned fill-to-fill: litres put in between the first and the last fill of the
// last 90 days ÷ compressor hours (or bores) between them. Needs 2 fills (or 2 "Tank now" readings: first + fills between − second); before that: "learning".
// "Tank now" (owner 2-A, 16 Dec 2026): a reading typed by hand (vehicle.tankReads) sets the level
// at that moment; the count goes on from there. Since 29 Dec 2026 it is "Adjust" (ui/adjust.js) and keeps what the
// app said, why, and who: { day, at, litres, was, why, by, note }.
// Pure functions only.
import { isHired } from '../../core/hired.js';
import { dieselCost } from '../dealers/dealerMath.js';

export const RIG_TANK = 400;
export const WARN_PCTS = [10, 20, 30];
export const DEFAULT_WARN = Object.freeze({ by: 'pct', v: 20 });
const WINDOW_DAYS = 90;

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const r1 = (n) => Math.round(n * 10) / 10;
const ymd = (v) => { const d = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; };
const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

/** Vehicles that can be filled (no bikes). */
export const fillable = (v) => Boolean(v) && !v.unit && !v.deleted && v.type !== 'bike';

/** What this tank runs: the compressor or the vehicle itself. */
export function feedsOf(v) {
    if (v?.tank?.feeds === 'self' || v?.tank?.feeds === 'compressor') return v.tank.feeds;
    return v?.type === 'support' || v?.type === 'compressor' ? 'compressor' : 'self';
}

/** The tank of a vehicle, or null when none is set (rig lorry: 400 L until changed). */
export function tankOf(v) {
    if (!fillable(v)) return null;
    const size = num(v.tank?.size) > 0 ? num(v.tank.size) : v.type === 'rig' ? RIG_TANK : 0;
    if (!size) return null;
    const w = v.tank?.warn;
    const warn = w && (w.by === 'pct' || w.by === 'l') && num(w.v) > 0 ? { by: w.by, v: num(w.v) } : { ...DEFAULT_WARN };
    return { size, warn, feeds: feedsOf(v) };
}

/** Litres below which the tank is "low". */
export const warnLitres = (t) => (t ? (t.warn.by === 'l' ? t.warn.v : Math.round((t.size * t.warn.v) / 100)) : 0);

/** Check what the vehicle page collected. size '' = no tank. Returns { tank } (null = none) or { error }. */
export function cleanTank(input, { type } = {}) {
    const raw = String(input?.size ?? '').replace(/,/g, '').trim();
    if (!raw) return { tank: null };
    const size = Number(raw);
    if (!Number.isFinite(size) || size < 10 || size > 20000) return { error: 'Tank size should be in litres, for example 400.' };
    const by = input?.warnBy === 'l' ? 'l' : 'pct';
    let v = Number(String(input?.warnV ?? '').replace(/,/g, ''));
    if (by === 'pct') v = WARN_PCTS.includes(v) ? v : DEFAULT_WARN.v;
    else if (!Number.isFinite(v) || v <= 0 || v >= size) return { error: `Warn below: type the litres, less than the tank (${Math.round(size).toLocaleString('en-IN')} L).` };
    const feeds = type === 'rig' ? 'self' : type === 'compressor' ? 'compressor' : (input?.feeds === 'self' ? 'self' : 'compressor');
    return { tank: { size: Math.round(size), warn: { by, v: Math.round(v) }, feeds } };
}

/** Net amount: litres × (rate − discount per litre). */
export function dieselBill(litres, rate, disc = 0) {
    const l = Math.max(0, num(litres));
    const r = Math.max(0, num(rate));
    const d = Math.max(0, Math.min(num(disc), r));
    return { gross: Math.round(l * r), off: Math.round(l * d), pay: Math.round(l * (r - d)), perL: Math.round((r - d) * 100) / 100 };
}

/**
 * Amount, litres and rupees for one litre: change one and another one follows (owner, 29 Dec 2026).
 *   typed = the amount was typed by hand: it never changes. kept = 'lit' | 'rate': what was typed last stays, the other follows.
 *   Amount not typed: litres × rate gives it.
 * Returns { key: 'lit' | 'rate' | 'amt', value } or null (nothing to work out yet). disc = discount per litre.
 */
export function dieselFollow({ amount, typed, litres, rate, disc = 0, kept = 'rate' }) {
    const [a, l, r] = [num(amount), num(litres), num(rate)];
    const net = r - Math.max(0, num(disc));
    const r2 = (n) => Math.round(n * 100) / 100;
    if (typed && a > 0) {
        if (l > 0 && (kept === 'lit' || !(net > 0))) return { key: 'rate', value: r2(a / l + Math.max(0, num(disc))) };
        return net > 0 ? { key: 'lit', value: r2(a / net) } : null;
    }
    return l > 0 && net > 0 ? { key: 'amt', value: Math.round(l * net) } : null;
}
/** Litres × rate is this amount, with litres and rate rounded to 2 places. */
export const dieselFits = (total, litres, net) => Math.abs(num(litres) * num(net) - num(total)) <= 1 + 0.005 * (num(litres) + num(net));
/** What a saved fill cost, when its litres, rate and discount were not changed (else null): the amount that was paid never moves by itself. */
export function sameBill(e, litres, rate, disc = 0) {
    const cost = e?.type === 'diesel' ? num(e.payLater ? e.dueAmount : e.amount) : 0;
    return cost > 0 && num(e.litres) === num(litres) && num(e.rate) === num(rate) && num(e.disc) === num(disc) ? cost : null;
}
/** ₹ for one litre that differs much from last time: the difference, else 0. */
export const rateFar = (rate, last) => (num(rate) > 0 && num(last) > 0 && Math.abs(rate - last) > last * 0.12 ? Math.round((rate - last) * 100) / 100 : 0);

const key = (day, stamp) => `${day}|${String(stamp || '')}`;

/** Diesel entries put into one vehicle, oldest first: [{ id, at, day, litres }]. */
export function fillsOf(cash, vehicleId, { skipId = null } = {}) {
    return (Array.isArray(cash) ? cash : [])
        .filter((e) => e && !e.deleted && e.type === 'diesel' && e.vehicleId === vehicleId && e.id !== skipId && ymd(e.date) && num(e.litres) > 0)
        .map((e) => ({ id: e.id, day: ymd(e.date), at: key(ymd(e.date), e.createdAt), litres: num(e.litres) }))
        .sort((a, b) => a.at.localeCompare(b.at));
}

/** Final bills of a rig as bores, oldest first: [{ at, day, hours (null = not noted), ft }]. on(rig, day): only those (a vehicle that moved). */
export function boresOf(bills, { rigId = null, rigOf = (b) => b?.rigId || null, on = null } = {}) {
    return (Array.isArray(bills) ? bills : [])
        .filter((b) => b && !b.deleted && !isHired(b) && b.snapshot?.docType === 'INVOICE' && (on ? on(rigOf(b), ymd(b.billDate || b.createdAt)) : !rigId || rigOf(b) === rigId) && ymd(b.billDate || b.createdAt))
        .map((b) => {
            const s = b.work?.compStart;
            const e = b.work?.compEnd;
            const ok = s !== null && s !== undefined && e !== null && e !== undefined && Number.isFinite(Number(s)) && Number.isFinite(Number(e)) && Number(e) >= Number(s);
            const day = ymd(b.billDate || b.createdAt);
            return { at: key(day, b.createdAt), day, hours: ok ? r1(Number(e) - Number(s)) : null, ft: Math.max(0, num(b.snapshot?.totalDepth)) };
        })
        .sort((a, b) => a.at.localeCompare(b.at));
}

/** Usual use, learned fill-to-fill: { perHr, perBore, avgHrs } (null when not known yet). */
export function useRate(fills, bores, { feeds = 'self', today, reads = [] } = {}) {
    // A leak, diesel taken out, a fill that was not entered: litres the bores did not use (or used more of).
    const notBores = (a, b) => reads.filter((x) => NOT_BORES.includes(x.why) && Number.isFinite(x.was) && x.at > a && x.at <= b).reduce((s, x) => s + x.was - x.litres, 0);
    const from = today ? addDays(today, -WINDOW_DAYS) : '';
    let f = fills.filter((x) => x.day >= from);
    if (f.length < 2) f = fills;
    const none = { perHr: null, perBore: null, avgHrs: null };
    if (f.length >= 2) {
        // Fill to fill: what went in at every fill but the last was used by the bores in between.
        const first = f[0];
        const last = f[f.length - 1];
        const used = f.slice(0, -1).reduce((s, x) => s + x.litres, 0) - notBores(first.at, last.at);
        const got = rateOf(used, bores.filter((b) => b.at > first.at && b.at <= last.at), feeds);
        if (got) return got;
    }
    // Two "Tank now" readings: first reading + fills in between − second reading.
    let r = reads.filter((x) => x.day >= from);
    if (r.length < 2) r = reads;
    if (r.length >= 2) {
        const a = r[0];
        const b = r[r.length - 1];
        const used = a.litres + fills.filter((x) => x.at > a.at && x.at <= b.at).reduce((s, x) => s + x.litres, 0) - b.litres - notBores(a.at, b.at);
        const got = rateOf(used, bores.filter((x) => x.at > a.at && x.at <= b.at), feeds);
        if (got) return got;
    }
    return none;
}

/** Litres used over these bores → { perHr, perBore, avgHrs } (null = can't tell). */
function rateOf(used, between, feeds) {
    if (!between.length || !(used > 0)) return null;
    const withH = between.filter((b) => b.hours !== null && b.hours > 0);
    const hrs = withH.reduce((s, b) => s + b.hours, 0);
    const avgHrs = withH.length ? hrs / withH.length : null;
    const perBore = r1(used / between.length);
    if (feeds !== 'compressor' || !avgHrs) return { perHr: null, perBore, avgHrs: avgHrs ? r1(avgHrs) : null };
    // Bores without a reading count as an average one.
    const allHrs = hrs + (between.length - withH.length) * avgHrs;
    return { perHr: r1(used / allHrs), perBore, avgHrs: r1(avgHrs) };
}

/**
 * Litres per hour of a tank that runs the compressor (owner, 22 Dec 2026): the owner's own number wins;
 * else what the fills show; else the usual start (62), so the level goes down from the first bill.
 */
function compressorRate(learned, bores, { feeds, setPerHr, startPerHr }) {
    if (feeds !== 'compressor') return learned;
    const perHr = num(setPerHr) > 0 ? num(setPerHr) : learned.perBore === null && num(startPerHr) > 0 ? num(startPerHr) : 0;
    if (!perHr) return learned;
    const withH = bores.filter((b) => b.hours !== null && b.hours > 0);
    const avgHrs = learned.avgHrs || (withH.length ? r1(withH.reduce((s, b) => s + b.hours, 0) / withH.length) : null);
    return avgHrs ? { perHr, perBore: r1(perHr * avgHrs), avgHrs } : learned;
}

/** ₹ per litre paid last (after discount), or null. */
export function lastDieselRate(cash) {
    const e = (Array.isArray(cash) ? cash : []).filter((x) => x && !x.deleted && x.type === 'diesel' && dieselCost(x) > 0 && num(x.litres) > 0)
        .sort((a, b) => key(ymd(b.date), b.createdAt).localeCompare(key(ymd(a.date), a.createdAt)))[0];
    return e ? Math.round((dieselCost(e) / num(e.litres)) * 100) / 100 : null;
}

/** What one bore takes from this tank (null = not known). */
function takes(b, rate) {
    if (rate.perHr && b.hours !== null && b.hours > 0) return rate.perHr * b.hours;
    if (rate.perHr && rate.avgHrs) return rate.perHr * rate.avgHrs;
    return rate.perBore;
}

/**
 * How full the tank of one vehicle is.
 * Returns { tank, state: 'none' | 'learning' | 'ok' | 'low', level, pct, lastFill, since, rate, boresLeft, warnAt }
 *   none      no fill saved with this vehicle yet
 *   learning  one fill only (or no bores between fills): level = what is known after the last fill
 */
export function tankLevel(vehicle, { cash = [], bores = [], today, skipId = null, setPerHr = null, startPerHr = null } = {}) {
    const tank = tankOf(vehicle);
    const fills = fillsOf(cash, vehicle?.id, { skipId });
    const reads = readsOf(vehicle);
    const base = {
        tank, state: 'none', level: null, pct: null, lastFill: fills[fills.length - 1] || null, lastRead: reads[reads.length - 1] || null,
        since: 0, rate: { perHr: null, perBore: null, avgHrs: null }, boresLeft: null, warnAt: warnLitres(tank)
    };
    if (!fills.length && !reads.length) return base;
    const cap = (n) => Math.max(0, tank ? Math.min(tank.size, n) : n);
    const feeds = tank?.feeds || feedsOf(vehicle);
    const rate = compressorRate(useRate(fills, bores, { feeds, today, reads: typedReads(vehicle) }), bores, { feeds, setPerHr, startPerHr });
    const known = rate.perBore !== null;
    // Start at the first fill or the first "Tank now"; then fills add, bores take, "Tank now" sets.
    const events = [
        ...fills.map((f) => ({ at: f.at, add: f.litres, k: 0 })),
        ...reads.map((r) => ({ at: r.at, set: r.litres, k: 1 })),
        ...bores.map((b) => ({ at: b.at, bore: b, k: 2 }))
    ].sort((x, y) => x.at.localeCompare(y.at) || x.k - y.k);
    const startAt = events.find((e) => e.k !== 2).at;
    let level = 0;
    let sure = true; // false once a bore ran that we cannot count yet
    let started = false;
    let since = 0;
    for (const ev of events) {
        if (ev.at < startAt) continue;
        if (ev.k === 1) { level = cap(ev.set); sure = true; started = true; since = 0; continue; }
        if (ev.k === 0) { level = cap(level + ev.add); started = true; since = 0; continue; }
        if (!started) continue;
        since += 1;
        const t = takes(ev.bore, rate);
        if (t === null) sure = false; else level = cap(level - t);
    }
    level = Math.round(level);
    const per = takes({ hours: null }, rate);
    const out = {
        ...base,
        state: known ? 'ok' : 'learning',
        level: sure ? level : null,
        pct: sure && tank ? Math.round((level / tank.size) * 100) : null,
        since,
        rate,
        boresLeft: sure && known && per > 0 ? Math.floor(level / per) : null
    };
    if (out.level !== null && tank && level < out.warnAt && (known || base.lastRead)) out.state = 'low';
    return out;
}

/** Why the level was put right, when no bore used that diesel (ui/adjustMath.js, WHY.diesel). */
const NOT_BORES = ['Leak or spill', 'Taken out', 'Fill not entered'];

/** The ones typed by hand (not "about how full" when it went to another rig): only those teach how much it uses. */
export const typedReads = (vehicle) => readsOf(vehicle).filter((r) => !r.moved);

/** "Tank now" / Adjust readings, oldest first: [{ at, day, litres, moved?, was?, why?, note?, by? }]. */
export function readsOf(vehicle) {
    return (Array.isArray(vehicle?.tankReads) ? vehicle.tankReads : [])
        .filter((r) => r && ymd(r.day) && Number.isFinite(Number(r.litres)) && Number(r.litres) >= 0)
        .map((r) => ({ at: key(ymd(r.day), r.at), day: ymd(r.day), litres: Number(r.litres), ...(r.moved ? { moved: true } : {}), ...(r.why ? { was: Number(r.was), why: r.why, note: r.note || '', by: r.by || null } : {}) }))
        .sort((a, b) => a.at.localeCompare(b.at));
}

/** Add a reading to a vehicle (keeps the last 10). fix = { was, why, note, by } of Adjust. Returns { vehicle } or { error }. */
export function addRead(vehicle, litres, { now = new Date(), day, fix = {} } = {}) {
    const t = tankOf(vehicle);
    const raw = String(litres ?? '').replace(/,/g, '').trim();
    const l = Number(raw);
    if (!raw || !Number.isFinite(l) || l < 0) return { error: 'Type the litres in the tank now, for example 250.' };
    if (t && l > t.size) return { error: `The tank holds ${Math.round(t.size).toLocaleString('en-IN')} L. Type less, or change the tank size.` };
    const at = now.toISOString();
    const read = { day: day || at.slice(0, 10), at, litres: Math.round(l), ...(fix.why ? { was: Math.round(num(fix.was)), why: fix.why, ...(fix.note ? { note: fix.note } : {}) } : {}), ...(fix.by ? { by: fix.by } : {}) };
    const list = [...(Array.isArray(vehicle?.tankReads) ? vehicle.tankReads : []), read].slice(-10);
    return { vehicle: { ...vehicle, tankReads: list, updatedAt: at } };
}

/** Undo of Adjust: the vehicle without that reading (at = its time). */
export const dropRead = (vehicle, at, now = new Date()) => ({ ...vehicle, tankReads: (Array.isArray(vehicle?.tankReads) ? vehicle.tankReads : []).filter((r) => r?.at !== at), updatedAt: now.toISOString() });

/** Room left for a new fill: { room, over } for the typed litres. room null = not known. */
export function tankRoom(info, litres) {
    const l = num(litres);
    if (!info?.tank) return { room: null, over: false };
    const room = info.level === null ? info.tank.size : Math.max(0, info.tank.size - info.level);
    return { room: Math.floor(room), over: l > 0 && l > room + 0.5 };
}

/** Per month for the last `months` months: [{ month, litres, bores, hours, perBore, perHr }]. */
export function dieselMonths(fills, bores, { today, months = 3, feeds = 'self' } = {}) {
    const out = [];
    const d = new Date(`${(today || '2026-01-01').slice(0, 7)}-01T00:00:00Z`);
    for (let i = 0; i < months; i++) {
        const m = d.toISOString().slice(0, 7);
        const litres = fills.filter((f) => f.day.startsWith(m)).reduce((s, f) => s + f.litres, 0);
        const bs = bores.filter((b) => b.day.startsWith(m));
        const hours = r1(bs.reduce((s, b) => s + (b.hours || 0), 0));
        out.push({
            month: m, litres: Math.round(litres), bores: bs.length, hours,
            perBore: bs.length && litres ? Math.round(litres / bs.length) : null,
            perHr: feeds === 'compressor' && hours > 0 && litres ? r1(litres / hours) : null
        });
        d.setUTCMonth(d.getUTCMonth() - 1);
    }
    return out;
}

/** Diesel entries of a rig in no tank: no vehicle (saved before per-vehicle tanks, or "Other"),
 *  or a vehicle that was deleted since (known = ids of the vehicles there are now). */
export const notMarked = (cash, rigId = null, known = null) => (Array.isArray(cash) ? cash : [])
    .filter((e) => e && !e.deleted && e.type === 'diesel' && (!e.vehicleId || (known && !known.has(e.vehicleId))) && (!rigId || e.rigId === rigId));
