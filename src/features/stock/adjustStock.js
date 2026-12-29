// Adjust for what is on the rig (owner, 29 Dec 2026): casing pipes 7" / 10" / 5" and other items. The popup is
// ui/adjust.js. A save is one entry with the difference (as "Count again" and "Adjustment" were), and it keeps
// what the app said, what was there, why, and who: entry.fix = { was, now, why }, entry.by.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isOwnerOrLocal } from '../../cloud/access.js';
import { billRigId } from '../team/rigFilter.js';
import { adjustedBy, openAdjust } from '../../ui/adjust.js';
import { WHY } from '../../ui/adjustMath.js';
import { todayYmd } from '../workers/workersMath.js';
import { makeStockEntry, stockSettings, stockSummary } from './stockMath.js';
import { makeItemEntry, itemStock, qtyText } from './otherStockMath.js';
import { fiveStock, makeFiveEntry, NAME5 } from './pipe5.js';

const read = () => storage.getList(STORAGE_KEYS.stock) || [];
const changed = () => window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
const put = (app, list) => { const ok = app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.stock, list) !== false : (storage.setList(STORAGE_KEYS.stock, list), true); if (ok) changed(); return ok; };
const feet = (n) => `${Number(n).toLocaleString('en-IN')} ft`;
const MONEY = 'Money does not change. Bills take out from the new number.';

/** An entry that was taken back on a phone that may not delete (only the owner deletes): it counts 0 and is not shown. */
export const isUndone = (e) => e?.undone === true;
/** Take one adjustment back. The owner's is removed; a manager's stays as 0 (the server lets only the owner delete). */
export function takeBack(list, id, owner, now = new Date()) {
    if (owner) return list.filter((e) => e.id !== id);
    return list.map((e) => (e.id !== id ? e : { ...e, ...(e.type === 'item' ? { qty: 0 } : { casing1Ft: 0, casing2Ft: 0 }), undone: true, editedAt: now.toISOString() }));
}
function add(app, res, { was, why }, now) {
    if (res.error) return res;
    const entry = { ...res.entry, fix: { was, now, why }, ...adjustedBy() };
    if (!put(app, [entry, ...read()])) return { error: 'Could not save. Try again.' };
    return { undo: () => put(app, takeBack(read(), entry.id, isOwnerOrLocal())) };
}
/** "Adjusted by Ravi" when someone else did it. */
export const byText = (e, meId) => (e?.by?.name && e.by.id !== meId ? `by ${e.by.name}` : '');

/** 7" and 10" pipes of a rig. names: { casing1, casing2 }. */
export function adjustPipes(app, { rigId = null, rigName = '', names, size = 'casing1' }) {
    const { pipeFt } = stockSettings(app.brand);
    return openAdjust({
        id: 'adjPipe', title: 'Adjust casing pipes', sub: rigName, ic: 'cylinder', size,
        sizes: [{ key: 'casing1', label: names.casing1 }, { key: 'casing2', label: names.casing2 }],
        read: (k) => stockSummary({ entries: read(), bills: app.history || [], rigId, rigOf: billRigId })[k].balance,
        text: feet, unit: 'ft', max: 100000, pack: { of: pipeFt, one: 'pipe', many: 'pipes' },
        ask: 'How many pipes are on the rig now?', look: `Count them on the rig. 1 pipe is ${pipeFt} ft.`, note: MONEY, why: WHY.pipes,
        save: (real, s) => add(app, makeStockEntry({ type: 'adjust', date: todayYmd(), casing1Ft: s.size === 'casing1' ? s.diff : 0, casing2Ft: s.size === 'casing2' ? s.diff : 0, note: s.note, rigId }), s, real)
    });
}
/** 5" pipes of 4.75" bores. */
export function adjustFive(app, { rigId = null, rigName = '' }) {
    const { pipeFt } = stockSettings(app.brand);
    return openAdjust({
        id: 'adjPipe', title: `Adjust ${NAME5} pipes`, sub: rigName, ic: 'cylinder',
        read: () => fiveStock({ entries: read(), bills: app.history || [], rigId, rigOf: billRigId }).balance,
        text: feet, unit: 'ft', max: 100000, pack: { of: pipeFt, one: 'pipe', many: 'pipes' },
        ask: 'How many pipes are on the rig now?', look: `Count them on the rig. 1 pipe is ${pipeFt} ft.`, note: MONEY, why: WHY.pipes,
        save: (real, s) => add(app, makeFiveEntry({ kind: 'adjust', ft: s.diff, day: todayYmd(), rigId, note: s.note }), s, real)
    });
}
/** End cap, MS pipe … it = the item's row of itemStock (otherStockMath.js). */
export function adjustItem(app, { rigId = null, rigName = '', it }) {
    return openAdjust({
        id: 'adjItem', title: `Adjust ${it.name}`, sub: rigName, ic: 'package',
        read: () => itemStock({ entries: read(), bills: app.history || [], rigId, rigOf: billRigId }).find((x) => x.key === it.key)?.balance ?? null,
        text: (n) => qtyText(n, it.unit), unit: it.unit === 'ft' ? 'ft' : it.unit === 'set' ? 'sets' : 'nos', max: 100000, decimal: it.unit === 'ft',
        ask: it.unit === 'ft' ? 'How many feet are there now?' : 'How many are there now?', look: 'Count them on the rig.', note: MONEY, why: WHY.item,
        save: (real, s) => add(app, makeItemEntry({ kind: 'adjust', name: it.name, unit: it.unit, qty: s.diff, day: todayYmd(), rigId, note: s.note }), s, real)
    });
}
