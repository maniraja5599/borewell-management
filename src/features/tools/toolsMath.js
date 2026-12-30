// Bits and hammers bought for a rig. Each one is a record (kind 'tool', migration 0014) with its
// rig, size, brand, price and status:  In use → Finished (worn out / cracked) → Sold (scrap).
// The purchase is a cost in the month it was bought (owner's rule). Feet drilled and mm wear come
// from the work log on each bill (next phase).
import { todayYmd } from '../workers/workersMath.js';
import { logMove } from '../../cloud/moved.js';

// Three things, each on its own (owner, 30 Dec 2026): the bit, the hammer that drills the bore, and the OB hammer that drills
// the casing pipe feet. On the record both hammers are tool 'hammer': size '6.5' = the hammer, size '9' = the OB hammer.
// Bits: 6.5″ only (the owner does not track OB bits: they do not measure them).
export const KINDS = {
    bit: { one: 'bit', many: 'bits', name: 'Bit', page: 'Bits', art: 'drill', tool: 'bit', size: '6.5' },
    hammer: { one: 'hammer', many: 'hammers', name: 'Hammer', page: 'Hammers', art: 'hammer', tool: 'hammer', size: '6.5' },
    ob: { one: 'OB hammer', many: 'OB hammers', name: 'OB hammer', page: 'OB hammers', art: 'ob-hammer', tool: 'hammer', size: '9' }
};
export const TOOL_KINDS = Object.keys(KINDS);
export const kindOf = (t) => (t?.tool === 'bit' ? 'bit' : t?.size === '9' ? 'ob' : 'hammer');
export const isKind = (t, kind) => Boolean(t) && (t.tool === 'bit' || t.tool === 'hammer') && kindOf(t) === kind;
export const artOf = (t) => KINDS[kindOf(t)].art;
/** "a bit", "an OB hammer". */
export const aKind = (kind) => `${kind === 'ob' ? 'an' : 'a'} ${KINDS[kind].one}`;
const SIZES = ['6.5', '9'];
export const NEW_BIT_MM = { '6.5': 165 };
// Owner 19 Dec 2026: a bit's problem when it goes back to the dealer.
export const BIT_PROBLEMS = ['Crack', 'Button crack', 'Damage', 'Bottom cut', 'Other'];
// Warning size chips (owner: 160 is not the end, some use till 158 or 155).
export const WARN_MM_CHIPS = [160, 158, 155];

/** Warning limits (owner can change them; saved in the company profile so every phone uses them). */
// hammerWarnFt = a hammer's life in feet; bitLifeFt = a bit's; warnPct = warn at this % of life (13 Dec 2026).
// 19 Dec 2026 (owner): a bit warns by its size only (at or below bitWarnMm, owner sets it); a hammer
// warns when it has run its feet (10,000 ft). newBitMm = the size a new bit starts at.
export const DEFAULT_LIMITS = Object.freeze({ bitWarnMm: 160, newBitMm: 165, bitLifeFt: 2500, warnPct: 85, hammerWarnFt: { '6.5': 10000, '9': 15000 } });
export function toolLimits(brand) {
    const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
    const h = brand?.hammerWarnFt || {};
    return {
        bitWarnMm: num(brand?.bitWarnMm, DEFAULT_LIMITS.bitWarnMm),
        newBitMm: num(brand?.newBitMm, DEFAULT_LIMITS.newBitMm),
        bitLifeFt: num(brand?.bitLifeFt, DEFAULT_LIMITS.bitLifeFt),
        warnPct: Math.min(100, num(brand?.warnPct, DEFAULT_LIMITS.warnPct)),
        hammerWarnFt: { '6.5': num(h['6.5'], DEFAULT_LIMITS.hammerWarnFt['6.5']), '9': num(h['9'], DEFAULT_LIMITS.hammerWarnFt['9']) },
        // Service a hammer every N ft (owner 5-B, 16 Dec 2026). Empty by default = no reminder (owner pick 8).
        hammerServiceFt: num(brand?.hammerServiceFt, null)
    };
}
// godown = kept aside (Back to use), dealer = sent to the dealer and waiting (bits),
// office = handed over to the office (hammers). Not in use → not in the Work log lists.
export const STATUS = { active: 'In use', godown: 'In godown', dealer: 'At dealer', office: 'Handed to office', finished: 'Finished', sold: 'Sold' };
/** Not in use now but still ours (counts no feet from the day it left). */
export const PAUSED = ['godown', 'dealer', 'office'];

/** A bit's size. */
export const sizeLabel = (size = '6.5') => `${size || '6.5'}″`;
const ymdOk = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const money = (v) => {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(String(v).replace(/[,₹\s]/g, ''));
    return Number.isFinite(n) && n >= 0 && n <= 10000000 ? Math.round(n) : NaN;
};

export function shortDate(ymd) {
    if (!ymdOk(ymd)) return '';
    const [y, m, d] = ymd.split('-').map(Number);
    return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
}

/** Under its own heading or picture: a bit = its ID, a hammer = brand (+ number), e.g. "Mission No. 7". */
export function shortName(t) {
    if (!t) return '';
    if (t.tool === 'bit') return String(t.code || '').trim() || `${sizeLabel(t.size)} bit`;
    return [String(t.brand || '').trim(), t.code ? `No. ${t.code}` : ''].filter(Boolean).join(' ') || KINDS[kindOf(t)].name;
}
/** Said on its own: "KB-1023", "Hammer Mission No. 7", "OB hammer Mission". */
export function chipName(t) {
    const s = shortName(t);
    return !t || t.tool === 'bit' || s === KINDS[kindOf(t)].name ? s : `${KINDS[kindOf(t)].name} ${s}`;
}
/** Bit: its ID. Hammer: with the date first used (or bought), e.g. "OB hammer Mission · from 12 Nov 2026". */
export function toolName(t) {
    if (!t) return '';
    if (t.tool === 'bit') return shortName(t);
    const when = shortDate(t.firstUsedOn || t.purchasedOn);
    return `${KINDS[kindOf(t)].name}${String(t.brand || '').trim() ? ` ${String(t.brand).trim()}` : ''}${when ? ` · from ${when}` : ''}`;
}

/** One line under the name. */
export function toolLine(t) {
    const parts = [t.tool === 'bit' ? `${sizeLabel(t.size)} bit` : KINDS[kindOf(t)].name];
    if (t.tool === 'bit' && t.brand) parts.push(t.brand);
    if (t.tool === 'bit' && Number(t.newMm) > 0) parts.push(`new ${t.newMm} mm`);
    if (t.tool === 'hammer' && t.code) parts.push(`No. ${t.code}`);
    if (Number(t.price) > 0) parts.push(`₹${Number(t.price).toLocaleString('en-IN')}`);
    if (t.purchasedOn) parts.push(`bought ${shortDate(t.purchasedOn)}`);
    if (t.from) parts.push(String(t.from));
    return parts.join(' · ');
}

/** Check and build a purchase from the form. Returns { tool } or { error }. */
export function makeTool(input, { existing = null, tools = [], now = new Date() } = {}) {
    const tool = input?.tool === 'hammer' ? 'hammer' : 'bit';
    const size = tool === 'bit' ? '6.5' : (SIZES.includes(input?.size) ? input.size : '6.5');
    const brand = String(input?.brand || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const code = String(input?.code || '').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 40);
    // Who it was bought from (distributor). Kept as typed; old tools have none.
    const from = input?.from === undefined ? String(existing?.from || '') : String(input.from || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (tool === 'bit' && !code) return { error: 'Enter the bit’s ID (letters and numbers on the bit).' };
    if (tool === 'hammer' && !brand) return { error: `Enter the ${size === '9' ? 'OB hammer' : 'hammer'}’s brand.` };
    if (code && tools.some((t) => t.id !== existing?.id && t.tool === tool && String(t.code || '').toUpperCase() === code && t.status !== 'sold')) {
        return { error: `${code} is already in your list.` };
    }
    let newMm = null;
    if (tool === 'bit' && input?.newMm !== '' && input?.newMm !== undefined && input?.newMm !== null) {
        newMm = Math.round(Number(input.newMm) * 2) / 2; // 0.5 mm steps
        if (!Number.isFinite(newMm) || newMm < 50 || newMm > 400) return { error: 'Enter the new bit size in mm (for example 165).' };
    }
    const price = money(input?.price);
    if (Number.isNaN(price)) return { error: 'Enter the price in rupees.' };
    const purchasedOn = ymdOk(input?.purchasedOn) ? input.purchasedOn : todayYmd(now);
    if (!input?.rigId) return { error: 'Choose the rig.' };

    const at = now.toISOString();
    const base = existing ? { ...existing } : {
        id: `tool_${now.getTime()}_${Math.random().toString(36).slice(2, 7)}`,
        status: 'active',
        createdAt: at,
        // one purchase bill (several tools) and whether it is still to be paid
        ...(input?.buyId ? { buyId: String(input.buyId).slice(0, 80) } : {}),
        ...(input?.payLater ? { payLater: true } : {}),
        ...(input?.billNo ? { billNo: String(input.billNo).slice(0, 30) } : {})
    };
    return {
        tool: {
            ...base,
            tool, size, brand, code, from,
            newMm,
            price,
            purchasedOn,
            rigId: input.rigId,
            note: String(input?.note || '').trim().slice(0, 200),
            updatedAt: at
        }
    };
}

/** Worn out / cracked. */
export function finishTool(t, { date, reason } = {}, now = new Date()) {
    return { ...t, status: 'finished', finishedOn: ymdOk(date) ? date : todayYmd(now), finishReason: String(reason || '').trim().slice(0, 120), updatedAt: now.toISOString() };
}

/** Sold as scrap (only a finished one). Returns { tool } or { error }. */
export function sellTool(t, { date, amount, buyer } = {}, now = new Date()) {
    const amt = money(amount);
    if (amt === null || Number.isNaN(amt)) return { error: 'Enter how much it was sold for.' };
    return {
        tool: {
            ...t, status: 'sold', finishedOn: t.finishedOn || todayYmd(now),
            soldOn: ymdOk(date) ? date : todayYmd(now), soldAmount: amt,
            buyer: String(buyer || '').trim().slice(0, 80), updatedAt: now.toISOString()
        }
    };
}

/** Back in use (marked finished by mistake). */
export function reuseTool(t, now = new Date()) {
    const { finishedOn, finishReason, soldOn, soldAmount, buyer, pausedOn, ...rest } = t;
    const from = pausedOn || finishedOn || soldOn;
    const pauses = from ? [...(t.pauses || []), { from, to: todayYmd(now) }].slice(-20) : t.pauses;
    return { ...rest, ...(pauses ? { pauses } : {}), status: 'active', updatedAt: now.toISOString() };
}

/** Kept in godown (bit or hammer) or handed over to the office (hammer). Back to use brings it back. */
export function parkTool(t, status, { date } = {}, now = new Date()) {
    if (!['godown', 'office'].includes(status)) return t;
    return { ...t, status, pausedOn: ymdOk(date) ? date : todayYmd(now), updatedAt: now.toISOString() };
}

// ---- Another rig (23 Dec 2026, 10+ rigs): a bit or hammer moves between rigs and stays one item.
// rigLog = [{ rigId, until }] = where it was before (cloud/moved.js); rigId = where it is now.

/** The rig it was bought for: its price stays in that rig's purchases. */
export const boughtRig = (t) => t?.rigLog?.[0]?.rigId || t?.rigId || null;

/**
 * Move it to another rig, in use there from `date`. What it drilled before stays with it.
 * One kept in the godown / office comes back to use on that rig. Returns { tool } or { error }.
 */
export function moveTool(t, { rigId, date } = {}, now = new Date()) {
    if (!rigId) return { error: 'Choose the rig.' };
    if (rigId === t?.rigId) return { error: 'It is already on this rig.' };
    const day = ymdOk(date) ? date : todayYmd(now);
    if (day > todayYmd(now)) return { error: 'The date cannot be after today.' };
    const last = (t.rigLog || []).at(-1);
    if (last && day < last.until) return { error: `It came to this rig on ${shortDate(last.until)}. Choose that day or later.` };
    const log = logMove(t, rigId, day);
    const { rigLog, ...rest } = PAUSED.includes(t.status) ? reuseTool(t, now) : t;
    return { tool: { ...rest, ...(log.length ? { rigLog: log } : {}), rigId, updatedAt: now.toISOString() } };
}

/** A bit sent back to the dealer for a problem: waits as "At dealer" (Pending). Returns { tool } or { error }. */
export function sendToDealer(t, { date, problem, to, mm } = {}, now = new Date()) {
    const p = String(problem || '').trim().slice(0, 40);
    if (!p) return { error: 'Choose the problem.' };
    const day = ymdOk(date) ? date : todayYmd(now);
    if (day > todayYmd(now)) return { error: 'The date cannot be after today.' };
    const size = Number(mm) > 0 ? Math.round(Number(mm) * 2) / 2 : null;
    const rec = { id: `dl${now.getTime().toString(36)}`, sentOn: day, problem: p, to: String(to || t.from || '').replace(/\s+/g, ' ').trim().slice(0, 60), mm: size };
    return { tool: { ...t, status: 'dealer', pausedOn: day, dealerLog: [...(t.dealerLog || []), rec].slice(-20), updatedAt: now.toISOString() } };
}

/** The open dealer visit (sent, no answer yet), or null. */
export const openDealer = (t) => { const l = (t?.dealerLog || []); const x = l[l.length - 1]; return x && !x.result ? x : null; };

/**
 * The dealer's answer (owner 19 Dec 2026):
 *   repaired → the same bit comes back to In use; paid = what we paid (0 = nothing)
 *   refund   → the bit ends; amount = money back (shows in Money as a refund; the bit's price stays)
 *   rejected → the bit comes back to In use (end it later if it cannot be used)
 * Returns { tool } or { error }.
 */
export function dealerAnswer(t, { kind, date, amount, fromDue = false } = {}, now = new Date()) {
    const open = openDealer(t);
    if (!open) return { error: 'This bit is not at the dealer.' };
    if (!['repaired', 'refund', 'rejected'].includes(kind)) return { error: 'Choose what the dealer did.' };
    const day = ymdOk(date) ? date : todayYmd(now);
    if (day > todayYmd(now)) return { error: 'The date cannot be after today.' };
    if (day < open.sentOn) return { error: 'The date cannot be before it was sent.' };
    const amt = money(amount);
    if (Number.isNaN(amt)) return { error: 'Enter the amount in rupees.' };
    if (kind === 'refund' && !(amt > 0)) return { error: 'Enter the refund amount.' };
    const done = { ...open, result: kind, resultOn: day, ...(amt > 0 ? { amount: amt } : {}), ...(kind === 'refund' && fromDue ? { fromDue: true } : {}) };
    const log = [...t.dealerLog.slice(0, -1), done];
    if (kind === 'refund') {
        const { pausedOn, ...rest } = t;
        return { tool: { ...rest, dealerLog: log, status: 'finished', finishedOn: day, finishReason: `Refund · ${open.problem}`, updatedAt: now.toISOString() } };
    }
    return { tool: { ...reuseTool({ ...t, dealerLog: log }, now) } };
}

/** Refunds from dealers dated in a month (YYYY-MM): [{ tool, rec }]. rigId null = all. */
export function refundsIn(tools, month, rigId = null) {
    const out = [];
    for (const t of tools || []) {
        if (!t || t.deleted || (rigId && t.rigId !== rigId)) continue;
        for (const r of t.dealerLog || []) if (r.result === 'refund' && Number(r.amount) > 0 && r.fromDue !== true && String(r.resultOn || '').startsWith(month)) out.push({ tool: t, rec: r });
    }
    return out;
}

/** Counts and money for one rig (or all when rigId is null). */
export function toolSummary(tools, { rigId = null, month = todayYmd().slice(0, 7) } = {}) {
    const list = (tools || []).filter((t) => t && (!rigId || t.rigId === rigId));
    const count = (status, kind) => list.filter((t) => t.status === status && isKind(t, kind)).length;
    return {
        bitsInUse: count('active', 'bit'),
        hammersInUse: count('active', 'hammer'),
        obInUse: count('active', 'ob'),
        finished: list.filter((t) => t.status === 'finished').length,
        godown: list.filter((t) => t.status === 'godown').length,
        dealer: list.filter((t) => t.status === 'dealer').length,
        office: list.filter((t) => t.status === 'office').length,
        sold: list.filter((t) => t.status === 'sold').length,
        boughtThisMonth: (tools || []).filter((t) => t && (!rigId || boughtRig(t) === rigId) && String(t.purchasedOn || '').startsWith(month)).reduce((s, t) => s + (Number(t.price) || 0), 0),
        scrapTotal: list.filter((t) => t.status === 'sold').reduce((s, t) => s + (Number(t.soldAmount) || 0), 0)
    };
}

/** Brands typed before, most used first (for suggestions). An OB hammer: its own brands first, then the hammers' (the same makers). */
export function knownBrands(tools, kind = null) {
    const n = new Map();
    for (const t of tools || []) {
        const b = String(t?.brand || '').trim();
        if (!b || (kind && t.tool !== KINDS[kind].tool) || (kind === 'hammer' && t.size === '9')) continue;
        n.set(b, (n.get(b) || 0) + (kind === 'ob' && t.size === '9' ? 1000 : 1));
    }
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([b]) => b);
}
