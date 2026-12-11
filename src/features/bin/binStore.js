// Recycle bin (owner, 11 Dec 2026): deleted bills and customers stay on this phone for 30 days.
// Pure list helpers (tested); recycleBin.js does the screen and the restore.
export const BIN_KEY = 'borebill_recycle_bin';
export const BIN_DAYS = 30;
export const BIN_MAX = 1000; // oldest go first past this
const DAY = 86400000;

/** Drop entries older than BIN_DAYS and past BIN_MAX (newest kept). */
export function pruneBin(list, now = Date.now()) {
    return (Array.isArray(list) ? list : [])
        .filter((e) => e && e.item && (now - (Number(e.deletedAt) || 0)) < BIN_DAYS * DAY)
        .sort((a, b) => b.deletedAt - a.deletedAt)
        .slice(0, BIN_MAX);
}

/** Add deleted items (kind 'bill' | 'customer') in front. */
export function addEntries(list, kind, items, now = Date.now()) {
    const fresh = (items || []).filter(Boolean).map((item, i) => ({
        key: `${kind}:${item.id}:${now}:${i}`, kind, deletedAt: now, item
    }));
    const ids = new Set(fresh.map((e) => `${e.kind}:${e.item.id}`));
    return pruneBin([...fresh, ...(list || []).filter((e) => !ids.has(`${e.kind}:${e.item?.id}`))], now);
}

/** Remove entries for these item ids of a kind (undo / restore). */
export function removeItems(list, kind, ids) {
    const set = new Set(ids);
    return (list || []).filter((e) => !(e.kind === kind && set.has(e.item?.id)));
}

export function daysLeft(entry, now = Date.now()) {
    return Math.max(0, Math.ceil((Number(entry.deletedAt) + BIN_DAYS * DAY - now) / DAY));
}

export function readBin(storage = globalThis.localStorage) {
    try { return pruneBin(JSON.parse(storage?.getItem(BIN_KEY) || '[]')); } catch { return []; }
}

export function writeBin(list, storage = globalThis.localStorage) {
    let l = pruneBin(list);
    for (;;) {
        try { storage?.setItem(BIN_KEY, JSON.stringify(l)); return l; } catch (e) {
            if (!l.length) return l; // nothing left to drop
            l = l.slice(0, Math.floor(l.length * 0.8)); // phone full: keep the newest
        }
    }
}
