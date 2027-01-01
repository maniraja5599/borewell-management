// Work details of one bore point (a Final Bill), kept on the bill as `bill.work` — OUTSIDE the
// snapshot, so it never reaches the customer's bill, PDF, image or WhatsApp text.
//
//   operatorId, operator2Id   who drilled (workers list); two when both drilled this bore
//   compStart, compEnd        compressor hour meter (one meter for engine + compressor)
//   obHammerId                the OB hammer: it drills the casing pipe feet, which come from the bill (30 Dec 2026)
//   obFeet                    casing feet typed in the first versions; counts only when the bill has no casing pipe
//   hammerId                  the hammer below the casing; rare change: hammerChangeFt + hammer2Id
//   bits: [{ toolId, mm, atFt }]  6.5″ bits in order; mm measured before use (0.5 mm steps, never more than before);
//                             atFt = depth where this bit went in (the first one starts the section)
//   waterIn, note             water yield (inches), remark
//   shared                    true = the hours are this bore's share of one reading for several bores (shareHours.js)
//
// Usage (feet per bit / hammer, mm history) is worked out from all bills, never stored twice.

import { seesRig } from '../../cloud/access.js';
import { unseen } from '../../cloud/moved.js';
import { boreRuns, boresBetween, boreCount, newFeet } from '../../core/bores.js';
import { isHired } from '../../core/hired.js';

const num = (v) => {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
};
const id = (v) => (typeof v === 'string' && v.length > 0 && v.length <= 120 ? v : null);
export const halfMm = (v) => { const n = num(v); return n === null ? null : Math.round(n * 2) / 2; };

/** Normalise what the card collected. Returns null when nothing was entered. */
export function cleanWork(w) {
    if (!w || typeof w !== 'object') return null;
    const bits = (Array.isArray(w.bits) ? w.bits : [])
        .map((b) => ({ toolId: id(b?.toolId), mm: halfMm(b?.mm), atFt: num(b?.atFt) }))
        .filter((b) => b.toolId || b.mm !== null)
        .slice(0, 8);
    const out = {
        v: 1,
        operatorId: id(w.operatorId) || id(w.operator2Id),
        operator2Id: id(w.operatorId) && w.operator2Id !== w.operatorId ? id(w.operator2Id) : null,
        compStart: num(w.compStart),
        compEnd: num(w.compEnd),
        obFeet: num(w.obFeet),
        obHammerId: id(w.obHammerId),
        hammerId: id(w.hammerId),
        hammerChangeFt: num(w.hammerChangeFt),
        hammer2Id: id(w.hammer2Id),
        bits,
        waterIn: num(w.waterIn),
        note: String(w.note || '').trim().slice(0, 200)
    };
    // Team on the bore (owner 20 Dec 2026): the others who worked. (Their attendance is marked in Staff.)
    const helpers = [...new Set((Array.isArray(w.helperIds) ? w.helperIds : []).map(id).filter((x) => x && x !== out.operatorId && x !== out.operator2Id))].slice(0, 20);
    if (helpers.length) out.helperIds = helpers;
    if (w.shared && out.compEnd !== null) out.shared = true; // one reading for several bores: these hours are its share by feet
    const empty = !out.operatorId && !out.operator2Id && out.compEnd === null && !out.obHammerId && !out.hammerId
        && !bits.length && out.waterIn === null && !out.note && !helpers.length;
    return empty ? null : out;
}

/** Problems that stop a save (only when the owner made work details required) or are plainly wrong. */
export function checkWork(w, { required = false, totalDepth = 0 } = {}) {
    if (!w) return required ? 'Fill the work details: operator, compressor reading and bit.' : null;
    if (w.compStart !== null && w.compEnd !== null && w.compEnd < w.compStart) return 'Compressor closing reading is less than the starting reading.';
    if (w.compEnd !== null && w.compEnd - (w.compStart ?? w.compEnd) > 200) return 'Compressor hours look too high for one bore. Check the readings.';
    for (const b of w.bits.slice(1)) {
        if (b.atFt === null || b.atFt <= 0) return 'Enter the depth (ft) where the bit was changed.';
        if (totalDepth && b.atFt >= totalDepth) return 'The bit change depth must be less than the total depth.';
    }
    for (let i = 2; i < w.bits.length; i++) if (w.bits[i].atFt <= w.bits[i - 1].atFt) return 'Bit changes must go deeper each time.';
    for (const b of w.bits) if (b.mm !== null && (b.mm < 100 || b.mm > 300)) return 'Bit size should be in mm, for example 164.5.';
    if (w.hammer2Id && (w.hammerChangeFt === null || w.hammerChangeFt <= 0)) return 'Enter the depth (ft) where the hammer was changed.';
    if (required) {
        if (!w.operatorId) return 'Choose the operator.';
        if (w.compEnd === null) return 'Enter the compressor closing reading.';
        if (!w.bits.length || !w.bits[0].toolId) return 'Choose the bit.';
        if (w.bits.some((b) => b.toolId && b.mm === null)) return 'Enter the bit size (mm).';
    }
    return null;
}

/**
 * The bores of a bill as the tools drill them: boreRuns, where the casing feet typed in the first versions count when the
 * bill has no casing pipe. full: the count before 30 Dec 2026, the hammer and the bit get the casing feet too (toolLife.js
 * keeps it for bills made before the owner put a hammer's feet right by hand).
 */
export function workRuns(bill, { full = false } = {}) {
    const s = bill?.snapshot || {};
    const total = Math.max(0, Number(s.totalDepth) || 0);
    const repair = s.drillingType === 'repair';
    const typed = repair ? 0 : Math.min(total, Math.max(0, Number(bill?.work?.obFeet) || 0));
    if (full) return [{ at: 0, casing: typed, from: repair ? Math.min(total, Math.max(0, Number(s.oldBoreDepth) || 0)) : typed, to: total }];
    const runs = boreRuns(s);
    return typed && !runs.some((r) => r.casing) ? [{ at: 0, casing: typed, from: typed, to: total }] : runs;
}

/**
 * Feet drilled by each tool on one bore: [{ toolId, kind, from, to, ft, bores }]. The OB hammer (ob: true) drills the casing
 * pipe feet, the hammer and the bit what is below (a re-bore: below the old depth). from / to = feet of the whole bill;
 * ft = the feet it really drilled there (several bores: without the casing of each one).
 */
export function boreSegments(bill, how) {
    const w = bill?.work;
    const s = bill?.snapshot || {};
    const total = Math.max(0, Number(s.totalDepth) || 0);
    if (!w || !total) return [];
    const runs = workRuns(bill, how);
    const start = runs[0].from;
    const part = (from, to) => ({ from, to, ft: runs.reduce((n, r) => n + Math.max(0, Math.min(to, r.to) - Math.max(from, r.from)), 0), bores: boresBetween(s, from, to) });
    const out = [];
    const cased = runs.filter((r) => r.casing > 0);
    if (cased.length && w.obHammerId) out.push({ toolId: w.obHammerId, kind: 'hammer', ob: true, from: cased[0].from - cased[0].casing, to: cased[0].from, ft: cased.reduce((n, r) => n + r.casing, 0), bores: cased.length });
    // the hammer, and the one it was changed to
    if (w.hammerId) {
        const change = w.hammer2Id && w.hammerChangeFt > start && w.hammerChangeFt < total ? w.hammerChangeFt : total;
        out.push({ toolId: w.hammerId, kind: 'hammer', ...part(start, change) });
        if (change < total) out.push({ toolId: w.hammer2Id, kind: 'hammer', ...part(change, total) });
    }
    // the bits in order
    const bits = (w.bits || []).filter((b) => b.toolId);
    bits.forEach((b, i) => {
        const from = i === 0 ? start : Math.min(total, Math.max(start, Number(b.atFt) || start));
        const next = bits[i + 1];
        const to = next ? Math.min(total, Math.max(from, Number(next.atFt) || total)) : total;
        out.push({ toolId: b.toolId, kind: 'bit', ...part(from, to), mm: b.mm });
    });
    return out.filter((x) => x.ft > 0 || x.kind === 'bit');
}

const billDay = (b) => String(b?.billDate || b?.createdAt || '').slice(0, 10);
/** Bores in order: the day, then when the bill was made. */
const boreKey = (b) => `${billDay(b)} ${b?.createdAt || ''}`;
const isFinal = (b) => (b?.snapshot?.docType || 'QUOTATION') === 'INVOICE';
/** Work of our own rig. A bill given to a hired rig later keeps its old work details, but they count nowhere. */
const ownWork = (b) => Boolean(b?.work) && !isHired(b);

/**
 * Usage of every tool across all final bills: { [toolId]: { feet, bores, firstUsedOn, lastUsedOn, mm: [{ day, billNo, mm }] } }
 * (mm in bill-date order, so the last one is the latest measurement).
 */
export function toolUsage(bills) {
    const use = {};
    const list = (bills || []).filter((b) => ownWork(b) && isFinal(b))
        .sort((a, b) => billDay(a).localeCompare(billDay(b)) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    for (const b of list) {
        const day = billDay(b);
        const seen = new Set();
        for (const seg of boreSegments(b)) {
            const u = use[seg.toolId] || (use[seg.toolId] = { feet: 0, bores: 0, firstUsedOn: day, lastUsedOn: day, mm: [] });
            u.feet += seg.ft;
            u.lastUsedOn = day;
            if (!seen.has(seg.toolId)) { u.bores += seg.bores; seen.add(seg.toolId); }
            if (seg.kind === 'bit' && seg.mm !== null && seg.mm !== undefined) u.mm.push({ day, billNo: b.billNo, mm: seg.mm });
        }
    }
    for (const u of Object.values(use)) u.feet = Math.round(u.feet);
    return use;
}

/** The bit's latest measured size: last work entry, else its new size. */
export function lastMm(tool, usage, sees = seesRig) {
    const m = usage?.[tool?.id]?.mm;
    let used = m && m.length ? m[m.length - 1] : null;
    // Its size when it left a rig whose bills this phone cannot see (cloud/moved.js).
    for (const a of unseen(tool, sees)) if (num(a.mm) !== null && (!used || String(a.day) > String(used.day))) used = { day: a.day, mm: num(a.mm) };
    // Sharpened on or after its last bore (Bits & Hammers → Sharpened, 16 Dec 2026): that size counts.
    const sh = (tool?.sharpens || []).filter((x) => x && num(x.mmAfter) !== null).sort((a, b) => String(a.date).localeCompare(String(b.date))).pop();
    if (sh && (!used || String(sh.date) >= String(used.day))) return num(sh.mmAfter);
    return used ? used.mm : (num(tool?.newMm) ?? null);
}

/** How much smaller a bit is after a bore (owner, 29 Dec 2026): what the next bore starts with, changed by hand when measured. */
export const WEAR_MM = 0.5;
/**
 * A bit only gets smaller (owner, 29 Dec 2026): its size just before this bore and just after it.
 *   before  { mm, day, billNo, kind, ran }  kind: 'bore' its bore before, 'size' measured since, 'away' a rig this phone
 *           cannot see, 'new' its new size. ran = it drilled there. null = not known
 *   after   { mm, day, billNo }  its next bore (this one was typed in late, or is changed later), or null
 *   top     the biggest it can be now, null = no limit. Repaired by the dealer since then: up to its new size.
 */
export function bitAround(bills, tool, bill, sees = seesRig) {
    const day = billDay(bill);
    const mine = boreKey(bill);
    const newMm = num(tool?.newMm) || null;
    let before = null; let after = null; let bKey = ''; let aKey = '';
    for (const b of bills || []) {
        if (!ownWork(b) || b.deleted || b.id === bill?.id || !isFinal(b)) continue;
        const uses = (b.work.bits || []).filter((x) => x?.toolId === tool?.id && num(x.mm) !== null);
        if (!uses.length) continue;
        const k = boreKey(b);
        if (k <= mine) {
            if (before && k < bKey) continue;
            bKey = k;
            before = { mm: num(uses.at(-1).mm), day: billDay(b), billNo: b.billNo, kind: 'bore', ran: boreSegments(b).some((s) => s.toolId === tool.id && s.ft > 0) };
        } else if (!after || k < aKey) { aKey = k; after = { mm: num(uses[0].mm), day: billDay(b), billNo: b.billNo }; }
    }
    for (const a of unseen(tool, sees)) if (num(a.mm) !== null && String(a.day) <= day && (!before || String(a.day) > before.day)) before = { mm: num(a.mm), day: a.day, billNo: null, kind: 'away', ran: true };
    const noted = (tool?.sharpens || []).filter((x) => x && num(x.mmAfter) !== null && String(x.date) <= day && (!before || String(x.date) >= before.day)).sort((a, b) => String(a.date).localeCompare(String(b.date))).pop();
    if (noted) before = { mm: num(noted.mmAfter), day: noted.date, billNo: null, kind: 'size', ran: false };
    if (!before && newMm) before = { mm: newMm, day: tool.purchasedOn || '', billNo: null, kind: 'new', ran: false };
    const repaired = (from, to) => (tool?.dealerLog || []).some((x) => x?.result === 'repaired' && x.resultOn >= from && x.resultOn <= to);
    if (after && repaired(day, after.day)) after = null;
    const top = !before ? null : before.kind !== 'new' && repaired(before.day, day) ? (newMm === null ? null : Math.max(newMm, before.mm)) : before.mm;
    return { before, after, top };
}
/** The size a bit starts this bore with: 0.5 mm less than at the bore before (the same when it drilled nothing there). null = not known. */
export function nextMm({ before, after } = {}) {
    if (!before) return after ? after.mm : null;
    const mm = before.ran ? before.mm - WEAR_MM : before.mm;
    return after && mm < after.mm ? Math.min(before.mm, after.mm) : mm;
}
/** A size that cannot be right: { kind: 'more' | 'less', than: before | after } or null. */
export function mmIssue(mm, { before, after, top } = {}) {
    const m = halfMm(mm);
    if (m === null) return null;
    if (top !== null && top !== undefined && m > top) return { kind: 'more', than: before };
    return after && m < after.mm ? { kind: 'less', than: after } : null;
}

/**
 * A bit's life, start to end (owner 19 Dec 2026): bought, every point (bill, feet, size used and
 * the change from the point before), old size notes, dealer visits, moves to another rig ('away' = all its
 * points on a rig before that this phone cannot see, in one line). Oldest first.
 * points = toolPoints(bills)[bit.id]. No "sharpen": the app only compares sizes.
 */
export function bitHistory(tool, points = [], sees = seesRig) {
    const ev = [];
    if (tool?.purchasedOn || tool?.newMm) ev.push({ kind: 'bought', day: tool.purchasedOn || '', mm: num(tool.newMm), price: num(tool.price) });
    for (const s of tool?.sharpens || []) if (s && num(s.mmAfter) !== null) ev.push({ kind: 'size', day: s.date, mm: num(s.mmAfter) });
    for (const p of points) ev.push({ kind: 'point', day: p.day, billNo: p.billNo, ft: p.ft, mm: p.mm });
    for (const a of unseen(tool, sees)) ev.push({ kind: 'away', day: a.day || '', ft: num(a.ft) || 0, bores: num(a.bores) || 0, mm: num(a.mm) });
    for (const d of tool?.dealerLog || []) {
        ev.push({ kind: 'sent', day: d.sentOn, problem: d.problem, to: d.to, mm: d.mm });
        if (d.result) ev.push({ kind: d.result, day: d.resultOn, amount: num(d.amount) });
    }
    (tool?.rigLog || []).forEach((m, i, log) => ev.push({ kind: 'moved', day: m.until, rigId: log[i + 1]?.rigId || tool.rigId }));
    const order = { bought: 0, size: 1, away: 2, point: 2, sent: 3, repaired: 4, rejected: 4, refund: 4, moved: 5 };
    ev.sort((a, b) => String(a.day).localeCompare(String(b.day)) || order[a.kind] - order[b.kind]);
    let prev = null; let n = 0;
    for (const e of ev) {
        if (e.kind === 'away') n += e.bores;
        if (e.kind === 'point') {
            n += 1; e.n = n;
            e.change = e.mm !== null && e.mm !== undefined && prev !== null ? Math.round((e.mm - prev) * 2) / 2 : null;
        }
        if (['point', 'bought', 'size', 'away'].includes(e.kind) && e.mm !== null && e.mm !== undefined) prev = e.mm;
    }
    return ev;
}

/** Each bit's points: { [toolId]: [{ day, billNo, ft, mm }] } in bill-date order (one row per bill). */
export function toolPoints(bills) {
    const out = {};
    const list = (bills || []).filter((b) => ownWork(b) && !b.deleted && isFinal(b))
        .sort((a, b) => billDay(a).localeCompare(billDay(b)) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    for (const b of list) {
        const per = {};
        for (const seg of boreSegments(b)) {
            if (seg.kind !== 'bit') continue;
            const x = per[seg.toolId] || (per[seg.toolId] = { day: billDay(b), billNo: b.billNo, ft: 0, mm: null });
            x.ft += seg.ft;
            if (x.mm === null && seg.mm !== null && seg.mm !== undefined) x.mm = seg.mm;
        }
        for (const [id, x] of Object.entries(per)) (out[id] || (out[id] = [])).push({ ...x, ft: Math.round(x.ft) });
    }
    return out;
}

/** The rig's last compressor closing reading (for the next bore's start), skipping one bill (being edited). */
export function lastClosing(bills, rigId, { exceptId = null, rigOf = (b) => b.rigId || null } = {}) {
    let best = null;
    for (const b of bills || []) {
        if (!ownWork(b) || b.id === exceptId || b.work.compEnd === null || b.work.compEnd === undefined) continue;
        if (rigId && rigOf(b) !== rigId) continue;
        const key = `${billDay(b)} ${b.createdAt || ''}`;
        if (!best || key > best.key) best = { key, value: Number(b.work.compEnd) };
    }
    return best ? best.value : null;
}

/** Warnings for the card and the tools list. limits: toolsMath.toolLimits(brand). */
export function toolWarning(tool, usage, limits) {
    if (!tool) return null;
    if (tool.tool === 'bit') {
        const mm = lastMm(tool, usage);
        if (mm !== null && mm <= limits.bitWarnMm) return `${mm} mm — at your warning size (${limits.bitWarnMm} mm)`;
        return null;
    }
    const feet = usage?.[tool.id]?.feet || 0;
    const max = limits.hammerWarnFt[tool.size] || limits.hammerWarnFt['6.5'];
    if (feet >= max) return `${feet.toLocaleString('en-IN')} ft — past ${max.toLocaleString('en-IN')} ft`;
    return null;
}

/**
 * toolUsage for the app's bill book, worked out again only when the bills changed
 * (50,000 bills take ~0.2 s on a PC, more on a phone). `version` = app._bigListVersion,
 * which goes up on every save of a big list.
 */
const usageCache = new WeakMap();
export function cachedToolUsage(bills, version = 0) {
    if (!Array.isArray(bills)) return {};
    const hit = usageCache.get(bills);
    if (hit && hit.len === bills.length && hit.version === version && hit.first === bills[0]) return hit.value;
    const value = toolUsage(bills);
    usageCache.set(bills, { len: bills.length, version, first: bills[0], value });
    return value;
}


/**
 * New drilling on a bill (owner, 15 Dec 2026): a New Bore = its total depth; a Re-bore = only the
 * feet below the old bore (0 when nothing new was drilled).
 */
export const newDrillFeet = newFeet;

/**
 * Hour meter hours and feet per hour of one bore.
 * { hours: number|null, newFt, perHr: number|null } — perHr is 0 when nothing new was drilled.
 */
export function boreSpeed(work, snap) {
    const a = num(work?.compStart);
    const b = num(work?.compEnd);
    const hours = a !== null && b !== null && b >= a ? Math.round((b - a) * 10) / 10 : null;
    const newFt = newDrillFeet(snap);
    let perHr = null;
    if (hours !== null) perHr = newFt > 0 && hours > 0 ? Math.round(newFt / hours) : 0;
    return { hours, newFt, perHr };
}

/**
 * Feet per hour as a colour (owner, 25 Dec 2026): 80 and more is good, under 80 slow, under 60 very slow.
 * '' = nothing to judge (no hours, no new drilling, or a reading that cannot be right).
 */
export const SPEED = { good: 80, slow: 60, most: 400 }; // most: no rig drills faster, so the reading is wrong
export function speedTone({ hours, perHr } = {}) {
    if (!(hours > 0) || hours > 24 || !(perHr > 0) || perHr > SPEED.most) return '';
    return perHr >= SPEED.good ? 'good' : perHr >= SPEED.slow ? 'slow' : 'low';
}

/**
 * Hour meter close of the rig's bore just BEFORE this bill (so filling an old bill late still
 * starts from the right reading). Falls back to null.
 */
export const closingBefore = (bills, bill, opts) => closeBefore(bills, bill, opts)?.value ?? null;
/** The same with its day: { value, day } or null. */
export function closeBefore(bills, bill, { rigOf = (b) => b.rigId || null } = {}) {
    const keyOf = (b) => `${billDay(b)} ${b.createdAt || ''}`;
    const mine = keyOf(bill);
    const rig = rigOf(bill);
    let best = null;
    for (const b of bills || []) {
        if (!ownWork(b) || b.id === bill?.id || b.deleted || num(b.work.compEnd) === null) continue;
        if (rigOf(b) !== rig) continue;
        const k = keyOf(b);
        if (k > mine) continue;
        if (!best || k > best.key) best = { key: k, value: Number(b.work.compEnd), day: billDay(b) };
    }
    return best ? { value: best.value, day: best.day } : null;
}

/**
 * May the hours of this bore be trusted? The reading starts where the last bore WITH work details ended: bores between them that have
 * none put their hours on this one (31 Dec 2026: 36 hours, "may have lost ₹1,99,500"). null = yes, else { hours } or { bores }.
 * counts(bill) = does this bill take work details.
 */
export function hoursDoubt(bills, bill, { rigOf = (b) => b.rigId || null, counts = () => true } = {}) {
    const { hours, perHr } = boreSpeed(bill?.work || {}, bill?.snapshot || {});
    if (!(hours > 0)) return null;
    const mine = boreKey(bill); const rig = rigOf(bill); const start = num(bill.work.compStart);
    const before = (bills || []).filter((b) => b && !b.deleted && b.id !== bill.id && rigOf(b) === rig && boreKey(b) < mine);
    const last = before.filter((b) => ownWork(b) && num(b.work.compEnd) !== null).sort((a, b) => boreKey(b).localeCompare(boreKey(a)))[0];
    if (last && num(last.work.compEnd) === start) {
        const bores = before.filter((b) => boreKey(b) > boreKey(last) && num(b.work?.compEnd) === null && counts(b)).length;
        if (bores) return { bores };
    }
    return hours > 24 || perHr > SPEED.most ? { hours } : null;
}

/** The hour meter close of the rig's next bore: { value, billNo } or null. An older bore typed in late cannot end after it. */
export function closeAfter(bills, bill, { rigOf = (b) => b.rigId || null } = {}) {
    const mine = boreKey(bill);
    const rig = rigOf(bill);
    let best = null;
    for (const b of bills || []) {
        if (!ownWork(b) || b.id === bill?.id || b.deleted || num(b.work.compEnd) === null || rigOf(b) !== rig) continue;
        const k = boreKey(b);
        if (k > mine && (!best || k < best.key)) best = { key: k, value: Number(b.work.compEnd), billNo: b.billNo };
    }
    return best ? { value: best.value, billNo: best.billNo } : null;
}

/** The latest work details on the rig before this bill (to tick the same operator / bit / hammer). */
export function lastWorkBefore(bills, bill, { rigOf = (b) => b.rigId || null } = {}) {
    const keyOf = (b) => `${billDay(b)} ${b.createdAt || ''}`;
    const mine = keyOf(bill);
    const rig = rigOf(bill);
    let best = null;
    for (const b of bills || []) {
        if (!ownWork(b) || b.id === bill?.id || b.deleted || rigOf(b) !== rig) continue;
        const k = keyOf(b);
        if (k > mine) continue;
        if (!best || k > best.key) best = { key: k, work: b.work };
    }
    return best ? best.work : null;
}

/**
 * Operators take turns (owner, 23 Dec 2026): who drills this bore? The one who came after the last operator
 * the time before (A, B, A, B → A; A, B, C, A, B, C → A), else the one who has waited longest, else another
 * operator of the rig. ids = the operators here now. One operator only: them again. A bore two of them drilled
 * (owner, 29 Dec 2026) is a turn of the first and then of the second.
 */
export function nextOperator(bills, bill, ids, { rigOf = (b) => b.rigId || null } = {}) {
    const keyOf = (b) => `${billDay(b)} ${b.createdAt || ''}`;
    const mine = keyOf(bill);
    const rig = rigOf(bill);
    const turns = (bills || []).filter((b) => ownWork(b) && b.id !== bill?.id && !b.deleted && b.work.operatorId && rigOf(b) === rig && keyOf(b) <= mine)
        .sort((a, b) => keyOf(b).localeCompare(keyOf(a))).flatMap((b) => [b.work.operator2Id, b.work.operatorId].filter(Boolean)); // newest first
    const last = turns[0];
    if (!last) return ids[0] || null;
    const here = (x) => x !== last && ids.includes(x);
    let away = false; // past the last operator's own run
    for (let i = 1; i < turns.length; i += 1) {
        if (turns[i] !== last) { away = true; continue; }
        if (away && here(turns[i - 1])) return turns[i - 1];
    }
    // The first round: the one whose own last bore is the longest ago.
    return [...new Set(turns)].reverse().find(here) || ids.find(here) || (ids.includes(last) ? last : ids[0]) || null;
}

/**
 * Average ft/hr of a rig's other bores with new drilling and hours (for "faster / slower than usual"
 * on the Saved screen, owner 20 Dec 2026). null when fewer than 2 such bores.
 */
export function avgSpeed(bills, { rig = null, rigOf = (b) => b.rigId || null, exceptId = null } = {}) {
    let ft = 0;
    let hrs = 0;
    let n = 0;
    for (const b of bills || []) {
        if (!ownWork(b) || b.deleted || b.id === exceptId) continue;
        if (rig && rigOf(b) !== rig) continue;
        const s = boreSpeed(b.work, b.snapshot || {});
        if (!(s.hours > 0) || !(s.newFt > 0)) continue;
        ft += s.newFt; hrs += s.hours; n += 1;
    }
    return n >= 2 ? Math.round(ft / hrs) : null;
}

/** The day a bore counts on. */
export const workDay = (b) => billDay(b);
/**
 * What each operator drilled (owner, 25 Dec 2026): Map id → { bores, feet, hours, perHr, days, ids }. feet = new drilling;
 * perHr = the feet of bores with the hour meter over their hours, null without any. month 'YYYY-MM', '' = all.
 * Two operators on a bore: half of its feet and hours each (owner, 30 Dec 2026), so the operators add up to the feet of the rig.
 */
export function operatorShare(work, feet = 0, hours = 0) {
    const ids = [...new Set([work?.operatorId, work?.operator2Id].filter(Boolean))];
    if (ids.length < 2) return ids.map((id) => ({ id, feet, hours, half: false }));
    const first = Math.ceil(feet / 2); // an odd foot goes to the first one
    return [{ id: ids[0], feet: first, hours: hours / 2, half: true }, { id: ids[1], feet: feet - first, hours: hours / 2, half: true }];
}
export function operatorStats(bills, { month = '', exceptId = null } = {}) {
    const out = new Map();
    for (const b of bills || []) {
        if (!ownWork(b) || b.deleted || b.id === exceptId || (month && !billDay(b).startsWith(month))) continue;
        const sp = boreSpeed(b.work, b.snapshot || {});
        for (const { id, feet, hours } of operatorShare(b.work, sp.newFt, sp.hours > 0 ? sp.hours : 0)) {
            if (!out.has(id)) out.set(id, { bores: 0, feet: 0, hours: 0, timedFt: 0, days: new Set(), ids: [] });
            const o = out.get(id);
            o.bores += boreCount(b.snapshot); o.feet += feet; o.days.add(billDay(b)); o.ids.push(b.id);
            if (hours > 0) { o.hours += hours; o.timedFt += feet; }
        }
    }
    for (const [id, o] of out) out.set(id, { bores: o.bores, feet: o.feet, hours: Math.round(o.hours * 10) / 10, perHr: o.hours > 0 && o.timedFt > 0 ? Math.round(o.timedFt / o.hours) : null, days: o.days.size, ids: o.ids });
    return out;
}

/** What an hour meter box may hold: up to 7 digits and one decimal (0.1 hr); a copied "4,188.5" is fine. */
export function meterText(v, { zero = false } = {}) { // zero: "06" stays (only the last 2 digits are typed)
    const [a, ...b] = String(v ?? '').replace(/[^\d.]/g, '').split('.');
    const whole = (zero && /^0\d?$/.test(a) ? a : a.replace(/^0+(?=\d)/, '')).slice(0, 7);
    return b.length ? `${whole || '0'}.${b.join('').slice(0, 1)}` : whole;
}

/**
 * About how many more bores a bit is good for, before the owner's warning size: from its own bores only (feet for
 * each mm lost). points = toolPoints(bills)[bit]. null = not known: under 500 ft or under 1 mm lost, or far away (over 20).
 */
export function boresLeft(points, { newMm = null, warnMm }) {
    const list = (points || []).filter((p) => num(p.mm) !== null);
    if (!list.length) return null;
    const now = num(list[list.length - 1].mm);
    const from = num(newMm) ?? num(list[0].mm);
    const done = num(newMm) !== null ? points : points.slice(points.indexOf(list[0]) + 1);
    const feet = done.reduce((n, p) => n + (Number(p.ft) || 0), 0);
    const lost = from - now;
    if (!(lost >= 1) || feet < 500 || !(now > warnMm)) return null;
    const n = Math.round(((now - warnMm) * (feet / lost)) / (feet / done.length));
    return n >= 1 && n <= 20 ? n : null;
}
