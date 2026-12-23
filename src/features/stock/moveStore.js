// A move between rigs sits in two lists (stock and money). Saved and deleted together, never half of it.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { rigById, isOwnerOrLocal, getRole, can, visibleRigs } from '../../cloud/access.js';
import { withoutMove, moveTitle } from './moveMath.js';

const read = (key) => storage.getList(key) || [];
const save = (app, key, list) => (app?.saveToStorage ? app.saveToStorage(key, list) : (storage.setList(key, list), true));
const tell = () => { for (const n of ['stock', 'cash']) window.dispatchEvent(new CustomEvent(`drillrig:${n}-changed`)); };

/** Only the owner and office staff move stock between rigs (owner pick A, 23 Dec 2026). */
export const canMove = () => visibleRigs().length > 1 && can('stock') && (isOwnerOrLocal() || getRole() === 'office');
export const moveName = (e) => moveTitle(e, (id) => rigById(id)?.name || '');

function write(app, stock, cash) {
    const before = read(STORAGE_KEYS.cash);
    if (!save(app, STORAGE_KEYS.cash, cash)) return false;
    if (!save(app, STORAGE_KEYS.stock, stock)) { save(app, STORAGE_KEYS.cash, before); return false; }
    tell();
    return true;
}
export const saveMove = (app, m) => write(app, [...m.stock, ...read(STORAGE_KEYS.stock)], [...m.cash, ...read(STORAGE_KEYS.cash)]);
/** Owner only: the server lets nobody else delete. */
export const deleteMove = (app, moveId, extra = []) => write(app, withoutMove(read(STORAGE_KEYS.stock), moveId, extra), withoutMove(read(STORAGE_KEYS.cash), moveId));

/** 🗑 on either half: one question, and both rigs go back. */
export function askDeleteMove(app, e, onDone) {
    app.confirmDeleteModal({
        title: 'Delete this move?',
        subtitle: 'Only if it was added by mistake',
        itemLabel: moveName(e),
        message: 'Both rigs get back the stock and the value they had before the move. This cannot be undone.',
        confirmBtnLabel: 'Delete',
        onConfirm: () => { deleteMove(app, e.moveId); onDone?.(); }
    });
}
