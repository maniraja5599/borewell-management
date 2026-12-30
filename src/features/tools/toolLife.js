// Bits & hammers life (owner picked A on the canvas, 13 Dec 2026): feet come from the bills on the
// rig — nothing extra to type. Each final bill adds its new feet (a Re-bore: only below the old
// depth) to every bit and hammer in use on that rig from the day it was bought / first used until it
// was finished. The casing pipe feet belong to the OB hammer: they are taken off the hammer and the
// bit, also for all old bills (owner, 30 Dec 2026).
// Life: learned from 2+ finished ones of the same kind, size and brand; until then the owner's
// limits (Bits & Hammers › Limits). Warn at 85% (owner can change).
import { billDay } from '../stock/stockMath.js';
import { seesRig } from '../../cloud/access.js';
import { boreCount } from '../../core/bores.js';
import { isHired } from '../../core/hired.js';
import { unseen } from '../../cloud/moved.js';
import { boreSegments, workRuns } from '../work/workMath.js';
import { isKind } from './toolsMath.js';

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/** Feet one final bill adds to a tool of this size (0 for quotations / deleted bills). */
export function billFeet(bill, size = '6.5', how) {
    const s = bill?.snapshot;
    if (!s || bill.deleted || isHired(bill) || (s.docType || 'QUOTATION') !== 'INVOICE') return 0;
    const runs = workRuns(bill, size === '9' ? {} : how);
    // full (how the hammer and the bit were counted before 30 Dec 2026): all the new feet
    return runs.reduce((t, r) => t + (size === '9' ? r.casing : r.to - r.from + (how?.full ? r.casing : 0)), 0);
}

/** Days a tool counts: from bought / first used to finished (or today). */
const startOf = (t) => t.firstUsedOn || t.purchasedOn || '0000-00-00';
// Kept in godown / at the dealer / handed to the office: no feet from that day (owner 19 Dec 2026).
const endOf = (t) => (t.status === 'active' ? '9999-12-31' : (t.pausedOn || t.finishedOn || t.soldOn || '9999-12-31'));
// Days it was out of use before (godown, dealer) and came back: those bills do not count.
const inPause = (t, day) => (t.pauses || []).some((p) => p && day >= p.from && day < p.to);
// Named in a bore's work details on the very day it was put away: it did drill that bore.
const awayThen = (t, day) => (t.pauses || []).some((p) => p && day > p.from && day < p.to);

/** Feet put right by hand (toolAdjust.js): what it ran before the app or on another rig; minus takes off. */
export const feetFixed = (t) => (Array.isArray(t?.feetFix) ? t.feetFix : []).reduce((s, x) => s + num(x?.ft), 0);
/** Feet not on the bills here: on the rigs before, when this phone cannot see them (a manager's phone; cloud/moved.js), and put right by hand. */
export const feetBefore = (t, sees = seesRig) => unseen(t, sees).reduce((s, a) => s + num(a.ft), 0) + feetFixed(t);

/**
 * Put right by hand before 30 Dec 2026, when a hammer or a bit still got the casing feet: the number typed then stays right, so
 * the bills made until that moment keep the old count for this one.
 */
const FULL = { full: true };
const fullUntil = (t) => (t.size === '9' ? '' : (Array.isArray(t.feetFix) ? t.feetFix : []).reduce((m, x) => (x && !x.below && String(x.at || '') > m ? String(x.at) : m), ''));

/** { [toolId]: { feet, bores } } of the kind picked in this bore's work details, each from its own depth; null = nothing picked. */
function pickedFeet(segs, kind) {
    let out = null;
    for (const s of segs) {
        if (s.kind !== kind || !s.toolId) continue;
        out = out || {};
        const x = out[s.toolId] || (out[s.toolId] = { feet: 0, bores: 0 });
        x.feet += s.ft;
        x.bores = Math.max(x.bores, s.bores);
    }
    return out;
}

/**
 * Work details say which bit and hammer drilled (owner, 23 Dec 2026): only those get the feet, a changed
 * one from its depth. A bore without work details counts for everything in use on the rig, as before.
 * from = only bills of this day or later.
 *
 * Feet and bores per tool id: { [id]: { feet, bores } }.
 * sameRig(bill, tool) says whether a bill belongs to the tool's rig.
 */
export function toolFeet(tools, bills, { sameRig = () => true, sees = seesRig, from = '' } = {}) {
    const out = {};
    const list = (tools || []).filter(Boolean);
    for (const t of list) out[t.id] = { feet: feetBefore(t, sees), bores: unseen(t, sees).reduce((s, a) => s + num(a.bores), 0) };
    eachFeet(list, bills, { sameRig, from }, (t, b, ft, bores) => { out[t.id].feet += ft; out[t.id].bores += bores; });
    for (const t of list) if (out[t.id].feet < 0) out[t.id].feet = 0; // a bill deleted after the feet were taken off
    return out;
}

/** Where one tool's feet come from: [{ bill, ft }], the newest bill first ("Feet from each bill"). */
export function feetBills(tool, tools, bills, { sameRig = () => true } = {}) {
    const out = [];
    const mine = (tools || []).filter((t) => t && (t.id === tool.id || t.size === '9'));
    eachFeet(mine, bills, { sameRig }, (t, bill, ft) => { if (t.id === tool.id) out.push({ bill, ft }); });
    return out.sort((a, b) => billDay(b.bill).localeCompare(billDay(a.bill)) || String(b.bill.createdAt || '').localeCompare(String(a.bill.createdAt || '')));
}

/** THE rule: which tool gets how many feet of which bill. add(tool, bill, feet, bores). */
function eachFeet(list, bills, { sameRig, from = '' }, add) {
    const until = new Map(list.map((t) => [t.id, fullUntil(t)]));
    for (const b of Array.isArray(bills) ? bills : []) {
        if (!b?.snapshot || b.deleted || (b.snapshot.docType || 'QUOTATION') !== 'INVOICE') continue;
        const day = billDay(b);
        if (from && day < from) continue;
        const own = b.work && !isHired(b);
        const pick = (how) => { const segs = own ? boreSegments(b, how) : []; return { bit: pickedFeet(segs, 'bit'), hammer: pickedFeet(segs, 'hammer') }; };
        const now = pick();
        let before = null;
        const once = {}; // the same for every tool of this bill (many tools, many bills)
        const whole = (size, how) => { const k = size === '9' ? 'ob' : how ? 'full' : 'run'; return once[k] ?? (once[k] = billFeet(b, size, how)); };
        // The OB hammer has its own box: when only that one was picked, the others count as before.
        const ob = b.work?.obHammerId;
        const ob9 = ob && list.some((t) => t.id === ob && t.size === '9');
        for (const t of list) {
            const how = until.get(t.id) && String(b.createdAt || '') <= until.get(t.id) ? FULL : undefined;
            const picked = how ? (before = before || pick(how)) : now;
            const p = t.tool !== 'hammer' ? picked[t.tool] : t.size === '9' ? (ob9 ? picked.hammer : null) : b.work?.hammerId || t.id === ob ? picked.hammer : null;
            if (p) { // also when the bore was before the day it was entered in the app
                if (p[t.id]?.feet > 0 && day <= endOf(t) && !awayThen(t, day) && sameRig(b, t)) add(t, b, p[t.id].feet, p[t.id].bores);
                continue;
            }
            if (day < startOf(t) || day > endOf(t) || inPause(t, day) || !sameRig(b, t)) continue;
            const ft = whole(t.tool === 'hammer' ? t.size : '6.5', how);
            if (ft > 0) add(t, b, ft, boreCount(b.snapshot));
        }
    }
}

/** A bit's bar (owner, 23 Dec 2026): from its new size (165 mm) to 158 mm; a lower warning size of the owner = its end. */
export const BIT_END_MM = 158;
export function bitWear(mm, t, limits) {
    const end = Math.min(BIT_END_MM, limits.bitWarnMm);
    const top = Math.max(num(t?.newMm) || limits.newBitMm, end + 1);
    const m = mm === null || mm === undefined || mm === '' ? null : num(mm);
    const pct = m === null ? 0 : Math.max(0, Math.min(100, Math.round(((top - m) / (top - end)) * 100)));
    return { top, end, pct, state: m === null ? 'ok' : m <= end ? 'over' : m <= limits.bitWarnMm ? 'warn' : 'ok' };
}
/** A hammer's life in feet (10,000; an OB hammer 15,000; the owner can change it). */
export const hammerMax = (t, limits) => limits.hammerWarnFt[t?.size || '6.5'] || limits.hammerWarnFt['6.5'];

const key = (t) => `${t.tool}|${t.size || '6.5'}|${String(t.brand || '').trim().toLowerCase()}`;
const round100 = (n) => Math.round(n / 100) * 100;

/** Life in feet for a tool: learned from 2+ finished of the same kind/size/brand, else the limit. */
export function lifeOf(tool, tools, feet, limits) {
    // Hammer: the owner's number (10,000 ft), kept simple (owner 19 Dec 2026).
    if (tool.tool === 'hammer') return { ft: limits.hammerWarnFt[tool.size] || limits.hammerWarnFt['6.5'], learned: 0 };
    const done = (tools || []).filter((x) => x && x.id !== tool.id && x.status !== 'active' && key(x) === key(tool) && (feet[x.id]?.feet || 0) > 0);
    if (done.length >= 2) return { ft: round100(done.reduce((s, x) => s + feet[x.id].feet, 0) / done.length), learned: done.length };
    const ft = tool.tool === 'bit' ? limits.bitLifeFt : (limits.hammerWarnFt[tool.size] || limits.hammerWarnFt['6.5']);
    return { ft, learned: 0 };
}

/** Everything the screen needs for one tool. */
export function lifeInfo(tool, tools, feet, limits) {
    const used = feet[tool.id]?.feet || 0;
    const life = lifeOf(tool, tools, feet, limits);
    const pct = life.ft > 0 ? Math.round((used / life.ft) * 100) : 0;
    const perFt = used > 0 && num(tool.price) > 0 ? Math.round((num(tool.price) / used) * 100) / 100 : null;
    // Owner 19 Dec 2026: a hammer warns when it has run its feet (10,000 ft, owner can change); a bit
    // warns by its size only (workMath.toolWarning), never by feet.
    const warn = tool.status === 'active' && tool.tool === 'hammer' && pct >= 100;
    return { used, bores: feet[tool.id]?.bores || 0, life: life.ft, learned: life.learned, pct, left: Math.max(0, life.ft - used), perFt, warn };
}

/** Brand compare for one kind (bit, hammer, ob): [{ brand, n, avgFt, perFt }] from finished / sold ones. */
export function brandStats(tools, feet, kind) {
    const m = new Map();
    for (const t of tools || []) {
        if (!isKind(t, kind) || t.status === 'active') continue;
        const ft = feet[t.id]?.feet || 0;
        if (ft <= 0) continue;
        const b = String(t.brand || '').trim() || 'No brand';
        const s = m.get(b.toLowerCase()) || { brand: b, n: 0, ft: 0, price: 0, pricedFt: 0 };
        s.n += 1; s.ft += ft;
        if (num(t.price) > 0) { s.price += num(t.price); s.pricedFt += ft; }
        m.set(b.toLowerCase(), s);
    }
    return [...m.values()].map((s) => ({ brand: s.brand, n: s.n, avgFt: round100(s.ft / s.n), perFt: s.pricedFt ? Math.round((s.price / s.pricedFt) * 100) / 100 : null }))
        .sort((a, b) => (a.perFt ?? 1e9) - (b.perFt ?? 1e9) || b.avgFt - a.avgFt);
}
