// Move stock from one rig to another (owner, 23 Dec 2026). Pure: no DOM, no storage.
// One move = a pair of entries on each side, all with the same moveId:
//   pipes  { type: 'move', date, casing1Ft, casing2Ft, casing1Pipes, casing2Pipes, pipeFt } − on the giving rig, + on the other
//   items  { type: 'item', kind: 'move', key, name, unit, qty, day }                        − / +
//   money  { type: 'move', amount } in the cash list: − on the giving rig, + on the other, so the company total never
//          changes and nobody's cash in hand does (cashMath.cashEffect gives 0 for it).
// Older app versions add up the signed feet and quantities too, so their stock is right as well.
import { itemKey } from './otherStockMath.js';

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const r1 = (n) => Math.round(n * 10) / 10;
const MAX_VALUE = 10000000;

export const isMove = (e) => Boolean(e?.moveId) && (e.type === 'move' || e.kind === 'move');
/** Of an entry (stock or money): "From Rig 1" on the rig that got it, "To Rig 2" on the rig that gave it. nameOf(id) = the rig's name now. */
export function moveTitle(e, nameOf = () => '') {
    const v = e.type === 'item' ? num(e.qty) : e.amount !== undefined ? num(e.amount) : num(e.casing1Ft) || num(e.casing2Ft);
    return `${v < 0 ? 'To' : 'From'} ${nameOf(e.otherRigId) || e.otherRigName || 'another rig'}`;
}

/** What it cost the last time it was bought, on any rig (0 = never bought with a price). */
export function lastItemCost(entries, key) {
    const list = (entries || []).filter((e) => e?.type === 'item' && e.kind === 'purchase' && itemKey(e.key || e.name) === key && num(e.cost) > 0)
        .sort((a, b) => String(b.day).localeCompare(String(a.day)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return list.length ? num(list[0].cost) : 0;
}

/** "10 pipes 7", 2 End cap" */
export const linesText = (lines) => lines.map((l) => (l.pipes ? `${l.pipes} pipe${l.pipes === 1 ? '' : 's'} 5"` : l.pipe ? `${l.n} pipe${l.n === 1 ? '' : 's'} ${l.name}` : `${l.n}${l.unit && l.unit !== 'nos' ? ` ${l.unit}` : ''} ${l.name}`)).join(', ');

/**
 * lines: [{ pipe: 'casing1' | 'casing2' | null, key, name, unit, n, has, before }]
 *   pipes = whole 5" pipes of an item line kept in feet (n, has and before are feet then)
 *   has = how many the giving rig has; before = how many the other rig had, when it was never counted there (else null).
 * value: ₹ that goes with it (0 or empty = only the stock moves; no money entries).
 * from / to: { id, name }. Returns { moveId, stock: [entries], cash: [entries], opening: [ids] } or { error }.
 */
export function makeMove({ from, to, lines = [], value = 0, day, pipeFt = 20, me = null }, now = new Date()) {
    if (!from?.id || !to?.id) return { error: 'Choose both rigs.' };
    if (from.id === to.id) return { error: 'Choose another rig: both are the same.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day || ''))) return { error: 'Choose a date.' };
    const go = lines.filter((l) => num(l.n) > 0);
    if (!go.length) return { error: 'Tap + for what goes to the other rig.' };
    for (const l of go) {
        if (l.pipe && !Number.isInteger(num(l.n))) return { error: 'Pipes go as whole pipes.' };
        if (num(l.n) > num(l.has)) return { error: `${from.name} has only ${r1(num(l.has))} ${l.name}.` };
        if (l.before !== null && l.before !== undefined && num(l.before) < 0) return { error: 'How many cannot be minus.' };
    }
    const amount = Math.round(num(value));
    if (amount < 0) return { error: 'The value cannot be minus.' };
    if (amount > MAX_VALUE) return { error: 'That amount looks too big. Check it.' };

    const at = now.toISOString();
    const tag = `${now.getTime()}_${Math.random().toString(36).slice(2, 7)}`;
    const moveId = `mv_${tag}`;
    let k = 0;
    const id = (p) => `${p}_${tag}_${k++}`;
    const stock = [];
    const opening = [];
    const sides = [[from, to, -1], [to, from, 1]];

    const pipes = go.filter((l) => l.pipe);
    if (pipes.length) {
        const n = (key) => num(pipes.find((l) => l.pipe === key)?.n);
        // The other rig was never counted: its count starts with what it had, then this move adds to it.
        if (pipes.some((l) => l.before !== null && l.before !== undefined)) {
            const had = (key) => Math.max(0, Math.floor(num(lines.find((l) => l.pipe === key)?.before)));
            const e = { id: id('stk'), type: 'opening', date: day, casing1Ft: had('casing1') * pipeFt, casing2Ft: had('casing2') * pipeFt, casing1Pipes: had('casing1'), casing2Pipes: had('casing2'), pipeFt, note: 'Counted before the first move', createdAt: at, rigId: to.id };
            stock.push(e);
            opening.push(e.id);
        }
        for (const [rig, other, sign] of sides) {
            stock.push({
                id: id('stk'), type: 'move', moveId, date: day, rigId: rig.id, otherRigId: other.id, otherRigName: other.name || '',
                casing1Ft: sign * n('casing1') * pipeFt || 0, casing2Ft: sign * n('casing2') * pipeFt || 0,
                casing1Pipes: sign * n('casing1') || 0, casing2Pipes: sign * n('casing2') || 0, pipeFt, note: '', createdAt: at
            });
        }
    }
    for (const l of go.filter((x) => !x.pipe)) {
        const base = { type: 'item', key: itemKey(l.key || l.name), name: l.name, unit: l.unit || 'nos', day, note: '', createdAt: at };
        if (l.before !== null && l.before !== undefined) {
            const e = { ...base, id: id('stk'), kind: 'opening', qty: r1(num(l.before)), rigId: to.id, note: l.pipes ? 'Counted before the first move' : '' };
            stock.push(e);
            opening.push(e.id);
        }
        for (const [rig, other, sign] of sides) stock.push({ ...base, id: id('stk'), kind: 'move', moveId, qty: sign * r1(num(l.n)), rigId: rig.id, otherRigId: other.id, otherRigName: other.name || '' });
    }
    const cash = amount > 0 ? sides.map(([rig, other, sign]) => ({
        id: id('cash'), type: 'move', moveId, date: day, amount: sign * amount, rigId: rig.id, otherRigId: other.id, otherRigName: other.name || '',
        note: linesText(go).slice(0, 200), holderId: me?.id || 'me', holderName: String(me?.name || '').slice(0, 80), createdAt: at, updatedAt: at
    })) : [];
    return { moveId, stock, cash, opening };
}

/** The list without one move (both rigs). extra: ids that came with it (the opening counts, for Undo). */
export const withoutMove = (list, moveId, extra = []) => (list || []).filter((e) => !(e && ((moveId && e.moveId === moveId) || extra.includes(e.id))));
