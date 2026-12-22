// Dealers on this phone: read, save, and the books of every shop (dealerMath.js).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal, getRole } from '../../cloud/access.js';
import { canExpense } from '../cash/payPart.js';
import { dealerBooks, findBook, makeDealer } from './dealerMath.js';

export const readDealers = () => storage.getList(STORAGE_KEYS.dealers) || [];
export const canDealers = () => can('stock');
/** Money of a dealer needs the payments too: without Expenses the "to pay" would be wrong, so it is not shown. */
export const dealerMoney = () => canExpense();
/** Sees the whole company (a manager sees the bills of their rigs only, so the old balance is left out). */
export const seesAll = () => isOwnerOrLocal() || getRole() === 'office';

export function booksNow(app, opts = {}) {
    return dealerBooks({
        dealers: readDealers(), tools: storage.getList(STORAGE_KEYS.tools) || [], stock: storage.getList(STORAGE_KEYS.stock) || [],
        cash: storage.getList(STORAGE_KEYS.cash) || [], saved: app?.brand?.dealers || [], full: seesAll(), ...opts
    });
}
/** Shop names, the last used first (for the lists under a text box). */
export const dealerNamesNow = (app) => booksNow(app).sort((a, b) => b.last.localeCompare(a.last) || a.name.localeCompare(b.name)).map((b) => b.name);

/** Add or change a dealer. book = the shop being changed. Returns { dealer } or { error }. */
export function saveDealer(app, input, book = null) {
    const list = readDealers();
    const r = makeDealer(input, { existing: book?.rec || null, was: book && !book.rec ? book.name : '', dealers: list });
    if (r.error) return r;
    const next = list.some((d) => d?.id === r.dealer.id) ? list.map((d) => (d?.id === r.dealer.id ? r.dealer : d)) : [r.dealer, ...list];
    if (!saveList(app, next)) return { error: 'Could not save. Try again.' };
    return r;
}
export const removeDealer = (app, id) => saveList(app, readDealers().filter((d) => d?.id !== id));

function saveList(app, list) {
    const ok = app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.dealers, list) : (storage.setList(STORAGE_KEYS.dealers, list), true);
    if (ok) window.dispatchEvent(new CustomEvent('drillrig:dealers-changed'));
    return ok;
}
export const bookNamed = (app, name) => findBook(booksNow(app), name);
