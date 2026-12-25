// The expense names one person sees: the known ones (expenseArt.js), the company's own (brand.expenseCategories) and
// what staff typed (from the entries themselves: staff cannot save the company's list). Most used first, by itself.
// Pure: no DOM, no storage. Storage and pictures from the server: expenseStore.js.
import { NAMES, STARTERS, isAuto, norm, artOf, sameName, typoOf } from './expenseArt.js';
import { nameKey } from './cashMath.js';

const LATELY = 60; // days that count for "most used"
const daysBefore = (ymd, n) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10); };
const isOwnExpense = (e) => e && !e.deleted && e.type === 'expense' && e.category && !isAuto(e.category);

/**
 * All names: [{ key, label, ic (what shows), pic (chosen by hand, or ''), group, own, off, month (entries this month), score }].
 * saved = brand.expenseCategories (or nothing); own = not one of the known names; off = the owner took it away.
 */
export function nameList({ saved = null, entries = [], learned = {}, today, meId = '' }) {
    const by = new Map(NAMES.map((n) => [n.key, { key: n.key, label: n.label, pic: '', group: n.group, own: false, off: false, month: 0, score: 0 }]));
    for (const x of Array.isArray(saved) ? saved : []) {
        const label = String(x?.label || '').trim();
        const key = String(x?.key || '') || nameKey(label);
        if (!label || isAuto(key)) continue;
        const known = by.get(key);
        // An own "Tea" of before is the known Tea: same key, so its picture comes with it.
        by.set(key, known ? { ...known, label, pic: x.ic || '', off: x.off === true } : { key, label, pic: x.ic || '', group: 'own', own: true, off: x.off === true, month: 0, score: 0 });
    }
    const monthFrom = `${today.slice(0, 8)}01`;
    const late = daysBefore(today, LATELY);
    const fresh = daysBefore(today, 14);
    for (const e of entries) {
        if (!isOwnExpense(e)) continue;
        let n = by.get(e.category);
        if (!n) { n = { key: e.category, label: e.categoryLabel || e.category, pic: e.ic || '', group: 'own', own: true, off: false, month: 0, score: 0 }; by.set(e.category, n); }
        else if (n.own && !n.pic && e.ic) n.pic = e.ic;
        if (e.date >= monthFrom && e.date <= today) n.month += 1;
        if (e.date >= late && e.date <= today) n.score += (e.date >= fresh ? 2 : 1) * (e.holderId === meId ? 2 : 1);
    }
    // Their own "Cylinder" of before means Gas cylinder: one of the two is enough, the one they use.
    for (const n of by.values()) {
        const k = n.own && !n.off ? by.get(sameName(n.label)?.key) : null;
        if (k && k !== n && !k.score && !k.month) by.delete(k.key);
    }
    return [...by.values()].map((n) => ({ ...n, ic: artOf({ key: n.key, label: n.label, ic: n.pic }, learned) }));
}

/** The pictures on the first page: what this person uses most, then the usual ones. */
export function topNames(list, count, starters = STARTERS) {
    const rank = (k) => { const i = starters.indexOf(k); return i < 0 ? 999 : i; };
    return list.filter((n) => !n.off && n.key !== 'other' && (n.score > 0 || rank(n.key) < 999))
        .sort((a, b) => b.score - a.score || rank(a.key) - rank(b.key) || a.label.localeCompare(b.label)).slice(0, count);
}

/** All names, group by group; what this person uses is on top in its own group, most used first. [{ label, names }] */
export function groupedNames(list, groups) {
    const on = list.filter((n) => !n.off);
    const used = on.filter((n) => n.score > 0 && n.key !== 'other').sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, 15);
    const rest = on.filter((n) => !used.includes(n));
    return [{ label: 'You use these most', names: used }, { label: 'Your own names', names: rest.filter((n) => n.group === 'own') },
        ...groups.map((g) => ({ label: g.label, names: rest.filter((n) => n.group === g.key) }))].filter((g) => g.names.length);
}
/** The usual names for a new business: what most businesses use (from the server), then ours. */
export const usualNames = (top, starters = STARTERS) => [...new Set([...(Array.isArray(top) ? top : []).filter((k) => k !== 'other' && NAMES.some((n) => n.key === k)), ...starters])];

/** Names that fit what is typed: the beginning of a word of the name, or of another word for it. */
export function findNames(list, text) {
    const q = norm(text);
    if (!q) return [];
    const words = new Map(NAMES.map((n) => [n.key, n.words]));
    const starts = (s) => ` ${norm(s)}`.includes(` ${q}`);
    const hit = (n) => (norm(n.label) === q ? 3 : starts(n.label) ? 2 : (words.get(n.key) || []).some(starts) ? 1 : 0);
    const fits = list.map((n) => [n, n.off ? 0 : hit(n)]).filter(([, h]) => h).sort((a, b) => b[1] - a[1] || b[0].score - a[0].score).map(([n]) => n);
    const k = fits.length ? null : typoOf(text)?.key; // one wrong letter: the right name is offered, not a second "Weldng"
    return k ? list.filter((n) => !n.off && n.key === k) : fits;
}
/** The name in the list that is exactly this text, or means exactly this ("Meals" is Food). */
export function exactName(list, text) {
    const q = norm(text);
    const own = list.find((n) => !n.off && norm(n.label) === q);
    if (own) return own;
    const k = sameName(text)?.key;
    return (k && list.find((n) => !n.off && n.key === k)) || null;
}

/** "Same as before": the same thing for the same money at least twice in the last 30 days → [{ key, label, amount, paidBy, ic }]. */
export function sameAsBefore(entries, list, { meId, today, count = 3 }) {
    const from = daysBefore(today, 30);
    const names = new Map(list.filter((n) => !n.off).map((n) => [n.key, n]));
    const seen = new Map();
    for (const e of entries) {
        if (!isOwnExpense(e) || e.holderId !== meId || e.date < from || e.date > today || !names.has(e.category) || !(e.amount > 0)) continue;
        const k = `${e.category}|${e.amount}`;
        const x = seen.get(k) || { key: e.category, label: names.get(e.category).label, ic: names.get(e.category).ic, amount: e.amount, paidBy: e.paidBy || 'cash', times: 0, last: '' };
        x.times += 1;
        const at = `${e.date}${e.createdAt || ''}`;
        if (at > x.last) { x.last = at; x.paidBy = e.paidBy || 'cash'; }
        seen.set(k, x);
    }
    const best = [...seen.values()].filter((x) => x.times > 1).sort((a, b) => b.times - a.times || b.last.localeCompare(a.last));
    return best.filter((x, i) => best.findIndex((y) => y.key === x.key) === i).slice(0, count);
}
