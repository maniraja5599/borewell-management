// Dealers on this phone: read, save, and the books of every shop (dealerMath.js).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, isOwnerOrLocal, seesLikeOffice } from '../../cloud/access.js';
import { canExpense } from '../cash/payPart.js';
import { cleanName, dealerBooks, findBook, makeDealer } from './dealerMath.js';

export const readDealers = () => storage.getList(STORAGE_KEYS.dealers) || [];
export const canDealers = () => can('stock');
/** Money of a dealer needs the payments too: without Expenses the "to pay" would be wrong, so it is not shown. */
export const dealerMoney = () => canExpense();
/** Sees the whole company (a manager sees the bills of their rigs only, so the old balance is left out). */
export const seesAll = () => isOwnerOrLocal() || seesLikeOffice();

export function booksNow(app, opts = {}) {
    return dealerBooks({
        dealers: readDealers(), tools: storage.getList(STORAGE_KEYS.tools) || [], stock: storage.getList(STORAGE_KEYS.stock) || [],
        cash: storage.getList(STORAGE_KEYS.cash) || [], saved: app?.brand?.dealers || [], full: seesAll(), ...opts
    });
}
/** Shop names, the last used first (for the lists under a text box). */
export const dealerNamesNow = (app) => booksNow(app).filter((b) => !b.hidden).map((b) => b.name);
/** Diesel bunks, the last used first: bunks typed in a fill and dealers who sell diesel. */
export const bunksNow = (app) => booksNow(app).filter((b) => !b.hidden && b.sells.includes('diesel')).map((b) => b.name);

/** Add or change a dealer. book = the shop being changed. Returns { dealer } or { error }. */
export function saveDealer(app, input, book = null) {
    const list = readDealers();
    const r = makeDealer(input, { existing: book?.rec || null, was: book && !book.rec ? book.name : '', dealers: list });
    if (r.error) return r;
    const next = list.some((d) => d?.id === r.dealer.id) ? list.map((d) => (d?.id === r.dealer.id ? r.dealer : d)) : [r.dealer, ...list];
    if (!saveList(app, next)) return { error: 'Could not save. Try again.' };
    return r;
}
/** Hide a dealer we do not buy from now, or show again. A shop that was only a name gets its record. */
export function hideDealer(app, book, hidden) {
    if (hidden && book.due > 0) return { error: 'You still have to pay this dealer. Pay first, then hide.' };
    const list = readDealers();
    const made = book.rec ? { dealer: { ...book.rec, updatedAt: new Date().toISOString() } } : makeDealer({ name: cleanName(book.name), phone: '', sells: book.sells }, { was: book.name, dealers: list });
    if (made.error) return made;
    if (hidden) made.dealer.hidden = true; else delete made.dealer.hidden;
    const next = list.some((d) => d?.id === made.dealer.id) ? list.map((d) => (d?.id === made.dealer.id ? made.dealer : d)) : [made.dealer, ...list];
    return saveList(app, next) ? made : { error: 'Could not save. Try again.' };
}
export const removeDealer = (app, id) => saveList(app, readDealers().filter((d) => d?.id !== id));

function saveList(app, list) {
    const ok = app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.dealers, list) : (storage.setList(STORAGE_KEYS.dealers, list), true);
    if (ok) window.dispatchEvent(new CustomEvent('drillrig:dealers-changed'));
    return ok;
}
export const bookNamed = (app, name) => findBook(booksNow(app), name);
