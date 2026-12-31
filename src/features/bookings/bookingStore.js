// Bookings on this phone: read, save, who may do what, and their money before the bill (bookingMath.js).
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { can, canSeeBills, currentUser, isOwnerOrLocal, isViewer, seesLikeOffice, getRole, visibleRigs } from '../../cloud/access.js';
import { todayYmd } from '../workers/workersMath.js';
import { openMoney, isOpen, isKept, advanceOf, comingGroups } from './bookingMath.js';

export const readBookings = () => (storage.getList(STORAGE_KEYS.bookings) || []).filter((b) => b && b.id && !b.deleted);
export const findBooking = (id) => readBookings().find((b) => b.id === id) || null;
/** Make and change bookings: whoever makes bills. The server says the same (SQL 0068). */
export const canBook = () => !isViewer() && (isOwnerOrLocal() || can('bills'));
/** Requests from the own booking link: the owner, and office staff who make bills (SQL 0073 says the same). */
export const seesRequests = () => getRole() === 'owner' || (getRole() === 'office' && can('bills'));
export const seesBookings = () => canBook() || canSeeBills();
export const meNow = () => currentUser() || { id: 'local', name: 'Me' };

/**
 * Is this bill still there? A manager sees the bills of their rigs only, so for them a bill that is not on the phone
 * is not a deleted one. While the first download runs nothing is "deleted" either.
 */
export function hasBillFor(app) {
    const all = isOwnerOrLocal() || seesLikeOffice();
    const list = app?.history || [];
    if (!all || !list.length) return () => true;
    const ids = new Set(list.filter((h) => h && !h.deleted).map((h) => String(h.id)));
    return (id) => ids.has(String(id));
}
export const openList = (app) => { const has = hasBillFor(app); return readBookings().filter((b) => isOpen(b, has)); };
/** Advances that are in no bill yet, for "Got" and "Cash in hand". */
export const advanceMoney = (app) => (seesBookings() ? openMoney(readBookings(), hasBillFor(app)) : []);
/** The bills with those advances behind them: for cash in hand only. */
export const billsAndAdvances = (app) => { const pre = advanceMoney(app); return pre.length ? [...(app?.history || []), ...pre] : app?.history || []; };

export function putBooking(app, rec) {
    const list = storage.getList(STORAGE_KEYS.bookings) || [];
    const next = list.some((b) => b?.id === rec.id) ? list.map((b) => (b?.id === rec.id ? rec : b)) : [rec, ...list];
    const ok = app?.saveToStorage ? app.saveToStorage(STORAGE_KEYS.bookings, next) : (storage.setList(STORAGE_KEYS.bookings, next), true);
    if (ok !== false) { try { window.dispatchEvent(new CustomEvent('drillrig:bookings-changed')); } catch { /* ignore */ } }
    return ok !== false;
}

/** The rig a booking shows. With one rig (or none, before signing in) nobody chooses, so it is that one, never "?". */
export function shownRig(b) {
    if (b?.rigId) return b.rigId;
    const rigs = bookRigs();
    return rigs.length > 1 ? '' : rigs[0]?.id || 'own';
}
/** The rigs a booking can go to: the ones this person works with. One rig = never asked. */
export const bookRigs = () => visibleRigs().filter((r) => !r.archived);
/** A manager's own booking without a rig is seen by them and the owner. */
export const noRigNote = () => (getRole() === 'manager' ? 'The owner sees it too.' : '');

function countBookings(app) {
    const groups = comingGroups(readBookings(), todayYmd(), hasBillFor(app));
    const sum = (test) => groups.filter(test).reduce((t, g) => t + g.list.length, 0);
    return { n: sum(() => true), now: sum((g) => g.day === todayYmd()), late: sum((g) => g.late) };
}
/** The number on the Bookings page in the Menu: bores of today, and days gone by without a bill. */
export const bookingsWaiting = (app) => { const { now, late } = countBookings(app); return now + late; };
/** Menu page: "6 coming · 2 today · 1 late". */
export function bookingsSub(app) {
    const { n, now, late } = countBookings(app);
    if (!n) return 'Bores promised for a day';
    return `${n} coming${now ? ` · ${now} today` : ''}${late ? ` · ${late} late` : ''}`;
}
/** Kept advances: { n, amount }. */
export function keptNow() {
    const list = readBookings().filter(isKept);
    return { n: list.length, amount: list.reduce((t, b) => t + advanceOf(b), 0) };
}
