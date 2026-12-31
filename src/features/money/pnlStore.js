// The lists of this phone → Profit & Loss (pnlMath.js), kept until something is saved or synced.
// The owner's pencil ("Diesel was ₹9,000") and answers ("nothing missing") are one record per rig, id pnl_<rig>, in the
// owner-only list (sync kind 'asset', 0031): no other person ever gets it, and the bill itself never changes.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { isOwnerOrLocal } from '../../cloud/access.js';
import { billRigId, multiRig } from '../team/rigFilter.js';
import { readCash } from '../cash/expenseStore.js';
import { readTools } from '../tools/toolsUI.js';
import { readStock } from '../stock/stockUI.js';
import { readWorkers } from '../workers/staffForm.js';
import { readAttendance } from '../workers/attendanceUI.js';
import { todayYmd } from '../workers/workersMath.js';
import { makeBook, pnlFor, selfCheck } from './pnlMath.js';

export const PNL_ID = 'pnl_';
const readAssets = () => storage.getList(STORAGE_KEYS.assets) || [];
const isPnl = (a) => a && !a.deleted && String(a.id || '').startsWith(PNL_ID);

/** Every rig's pencil and answers together: { fixes, ok }. */
export function readFixes(assets = readAssets()) {
    const out = { fixes: {}, ok: {} };
    for (const a of assets) if (isPnl(a)) { Object.assign(out.fixes, a.fixes || {}); Object.assign(out.ok, a.ok || {}); }
    return out;
}

function save(app, rigId, change) {
    if (!isOwnerOrLocal()) return false;
    const list = readAssets();
    const rig = rigId || billRigId({}) || 'local';
    const id = `${PNL_ID}${rig}`;
    const old = list.find((a) => a?.id === id) || { id, rigId: rig };
    const { deleted, ...rest } = old;
    const rec = { ...rest, fixes: { ...(old.fixes || {}) }, ok: { ...(old.ok || {}) }, updatedAt: new Date().toISOString() };
    change(rec);
    const next = [...list.filter((a) => a?.id !== id), rec];
    const did = app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.assets, next) : storage.setList(STORAGE_KEYS.assets, next);
    if (did === false) return false;
    window.dispatchEvent(new CustomEvent('drillrig:assets-changed'));
    window.dispatchEvent(new CustomEvent('drillrig:pnl-fixed'));
    return true;
}
/** One line of one bore by the owner; amount null = DrillRig's number again. */
export const setFix = (app, bill, g, amount) => save(app, billRigId(bill), (rec) => {
    const mine = { ...(rec.fixes[bill.id] || {}) };
    if (amount === null) delete mine[g]; else mine[g] = Math.max(0, Math.round(Number(amount) || 0));
    if (Object.keys(mine).length) rec.fixes[bill.id] = mine; else delete rec.fixes[bill.id];
});
export const setOk = (app, id) => save(app, null, (rec) => { rec.ok[id] = 1; });

const input = (app) => ({
    bills: app?.history || [], cash: readCash(), tools: readTools(), stock: readStock(), workers: readWorkers(), attendance: readAttendance(), assets: readAssets(), today: todayYmd()
});
/** A list by its records: a sync or a phone without the big store gives a new list with the same things in it. */
const mark = (list) => { let h = list.length; for (const x of list) { const t = `${x?.id}|${x?.updatedAt || ''}|${x?.amount ?? x?.snapshot?.grandTotal ?? ''}|${x?.status || ''}|${x?.deleted ? 1 : 0}`; for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) | 0; } return h; };
let kept = null;
const nowOf = (app) => ({ ...input(app), version: app?._bigListVersion || 0, many: multiRig(), defaultRig: billRigId({}) || null });
function same(a) {
    if (!kept) return false;
    const b = kept.x;
    for (const k of Object.keys(a)) {
        if (!Array.isArray(a[k])) { if (a[k] !== b[k]) return false; continue; }
        if (a[k] === b[k] && a[k].length === kept.lens[k]) continue;
        if (mark(a[k]) !== (kept.marks[k] ??= mark(b[k]))) return false;
    }
    return true;
}
/** Is what it learned still right for the lists of this moment (no work needed)? */
export const bookReady = (app) => same(nowOf(app));
/** Everything learned, made once until a list changes (a saved bill, an expense, a sync, a new day). */
export function bookOf(app) {
    const x = nowOf(app);
    if (same(x)) return kept.book;
    const book = makeBook({ ...x, ...readFixes(x.assets) });
    const lists = Object.entries(x).filter(([, v]) => Array.isArray(v));
    kept = { x, book, check: undefined, lens: Object.fromEntries(lists.map(([k, v]) => [k, v.length])), marks: Object.fromEntries(lists.map(([k, v]) => [k, mark(v)])) };
    return book;
}
export function checkOf(app) {
    const book = bookOf(app);
    if (kept.check === undefined) kept.check = selfCheck({ ...kept.x, ...readFixes(kept.x.assets) });
    return book && kept.check;
}
/** Profit & Loss of any days, for Chittu and Home: pnlFor() on the book of this phone. */
export const pnlAt = (app, o) => pnlFor(bookOf(app), o);
