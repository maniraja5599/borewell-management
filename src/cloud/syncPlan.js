// Pure sync logic (no network, no DOM) so it can be unit-tested.
//
// Every synced thing is a "record": { kind, id, data }.
//   kind 'customer' → one entry of the customers list (by its id)
//   kind 'bill'     → one entry of the bill book, payments included (by its id)
//   kind 'setting'  → a whole settings document (id = brand, rates, rateProfiles, …)
//
// `hashes` remembers what each record looked like at the last successful sync.
// A record whose current hash differs from that is a local change that still has to be uploaded.

export const SETTING_IDS = ['brand', 'rates', 'rateProfiles', 'savedExtras', 'savedNotes', 'waFormat'];

/**
 * Record kinds kept as a list on the phone: kind → list name.
 *   worker — payroll list (operators, helpers, drivers, labour); never sign in (migration 0014)
 *   tool   — bits and hammers bought for a rig (migration 0014)
 *   cash   — expenses, diesel, cash in, hand-overs (migration 0016)
 *   attendance — one worker, one day (migration 0017)
 *   agent  — agents / brokers, with the money given to them in `payments` (migration 0021)
 *   dealer — shops we buy from: name, mobile, place, old balance (migration 0045)
 *   booking — a bore promised for a day, with its advances in `payments` (migration 0068)
 * A new list kind is added here, in STORAGE_KEYS / BIG_LISTS, and on the server.
 */
export const LIST_KINDS = Object.freeze({ customer: 'customers', bill: 'history', stock: 'stock', worker: 'workers', tool: 'tools', cash: 'cash', attendance: 'attendance', agent: 'agents', vehicle: 'vehicles', asset: 'assets', dealer: 'dealers', booking: 'bookings' });
export const LIST_NAMES = Object.freeze(Object.values(LIST_KINDS));
/** Went to a rig of another manager (migration 0051): the server takes no more changes to these from this phone. */
const MOVED_AWAY = ['worker', 'tool', 'vehicle', 'attendance', 'booking'];

/** Fast 53-bit string hash (cyrb53). Plenty for change detection. */
export function hashString(str) {
    let h1 = 0xdeadbeef ^ 0;
    let h2 = 0x41c6ce57 ^ 0;
    for (let i = 0; i < str.length; i++) {
        const ch = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + ':' + str.length;
}

/** JSON with object keys sorted, so field order never matters when comparing. */
export function stableStringify(value) {
    if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
    if (value && typeof value === 'object') {
        return '{' + Object.keys(value).sort().filter((k) => value[k] !== undefined)
            .map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
    }
    return JSON.stringify(value);
}

export const recordKey = (kind, id) => `${kind}:${id}`;
export const hashData = (data) => hashString(stableStringify(data));

/**
 * Index the phone's data. local = { customers: [], history: [], settings: { brand: {...}, ... } }
 * Returns Map key → { kind, id, data, hash }. Entries without an id are skipped (callers assign ids first).
 */
export function indexLocal(local, hashFor = (kind, data) => hashData(data)) {
    const index = new Map();
    const addList = (list, kind) => {
        for (const item of Array.isArray(list) ? list : []) {
            if (!item || item.id === undefined || item.id === null || item.id === '') continue;
            const id = String(item.id);
            const key = recordKey(kind, id);
            if (index.has(key)) continue; // keep the first (newest) copy of a duplicated id
            index.set(key, { kind, id, data: item, hash: hashFor(kind, item) });
        }
    };
    for (const [kind, name] of Object.entries(LIST_KINDS)) addList(local[name], kind);
    for (const id of SETTING_IDS) {
        const data = local.settings?.[id];
        if (data === undefined || data === null) continue;
        index.set(recordKey('setting', id), { kind: 'setting', id, data, hash: hashData(data) });
    }
    return index;
}

/**
 * Rows to upload: everything changed or deleted since the last sync.
 * Settings that are still the app's defaults are never uploaded — a phone that was
 * never set up must not be able to overwrite a company's real settings.
 */
export function planPush(index, hashes, defaults = null) {
    const rows = [];
    for (const [key, rec] of index) {
        if (hashes[key] === rec.hash) continue;
        if (rec.kind === 'setting' && defaults && isDefaultSetting(rec.id, rec.data, defaults)) continue;
        rows.push({ kind: rec.kind, id: rec.id, data: rec.data, deleted: false, key, hash: rec.hash });
    }
    for (const key of Object.keys(hashes)) {
        if (index.has(key) || hashes[key] === null || key.startsWith('setting:')) continue;
        const sep = key.indexOf(':');
        rows.push({ kind: key.slice(0, sep), id: key.slice(sep + 1), data: {}, deleted: true, key, hash: null });
    }
    return rows;
}

/** Refused, but only for now: the record waits on this phone for room or for the renewal. */
const WAITS = ['quota', 'too_large', 'subscription'];
/**
 * Records of these kinds that are only on this phone: typed or changed after the last upload, or waiting.
 * What the server refused for good (another rig, not allowed for the role) is not among them.
 */
export function unsentRecords(index, hashes, rejected = {}, kinds = []) {
    return [...index.values()].filter((rec) => {
        const key = recordKey(rec.kind, rec.id);
        if (!kinds.includes(rec.kind) || hashes?.[key] === rec.hash) return false;
        const mark = rejected?.[key];
        return !(mark && mark.hash === rec.hash && !WAITS.includes(mark.reason));
    });
}

/**
 * Safety net: a list that suddenly became empty on this phone (storage failed to load, a bad
 * restore) must not delete the company's records in the cloud. Deletes of a kind are held back
 * when this phone now has none of that kind left and it had at least `min` synced before, unless
 * the owner just chose "Clear all" for that list (allowWipe). Returns { rows, held: [kind] }.
 */
export function holdMassDeletes(rows, index, hashes, { min = 20, allowWipe = [] } = {}) {
    const held = [];
    const out = [];
    const known = {};
    for (const key of Object.keys(hashes || {})) {
        if (hashes[key] === null) continue;
        const kind = key.slice(0, key.indexOf(':'));
        known[kind] = (known[kind] || 0) + 1;
    }
    const left = {};
    for (const rec of index.values()) left[rec.kind] = (left[rec.kind] || 0) + 1;
    for (const row of rows) {
        const wiped = row.deleted && row.kind !== 'setting' && !left[row.kind] && (known[row.kind] || 0) >= min;
        if (wiped && !allowWipe.includes(row.kind)) {
            if (!held.includes(row.kind)) held.push(row.kind);
            continue;
        }
        out.push(row);
    }
    return { rows: out, held };
}

/**
 * Decide what to do with downloaded rows.
 * - same as the phone already has     → just remember it as synced
 * - phone changed it since last sync  → keep the phone's version (it will be uploaded next)
 * - otherwise                          → take the cloud version
 * With `firstSync` the cloud always wins for anything it has (a new phone must not
 * push its default settings over the company's real ones).
 * Returns { apply: [{ kind, id, data, deleted, key, hash }], keepLocal: n, synced: { key: hash }, conflicts: [key], newer: [key] }
 * `conflicts` = records changed on BOTH this phone and another phone since the last sync.
 * `newer` = the ones of them where the other phone's later change was taken.
 */
export function planPull(rows, index, hashes, { firstSync = false, defaults = null, cloudWinsSettings = false } = {}) {
    const apply = [];
    const synced = {};
    let keepLocal = 0;
    const conflicts = [];
    const newer = [];
    for (const row of rows) {
        const key = recordKey(row.kind, row.id);
        const remoteHash = row.deleted ? null : hashData(row.data);
        const localHash = index.get(key)?.hash ?? null;
        if (remoteHash === localHash) {
            synced[key] = remoteHash;
            continue;
        }
        const knownHash = Object.prototype.hasOwnProperty.call(hashes, key) ? hashes[key] : null;
        let changedHere = localHash !== knownHash;
        if (changedHere && row.kind === 'setting' && defaults && !row.deleted
            && isDefaultSetting(row.id, index.get(key)?.data, defaults)
            && !isDefaultSetting(row.id, row.data, defaults)) {
            changedHere = false; // the phone only has defaults: the company's real settings win
        }
        // Staff phones cannot upload settings, so the owner's settings always win there.
        if (cloudWinsSettings && row.kind === 'setting') changedHere = false;
        // A hand-over the owner / office ticked "Received" wins over a manager's unsent edit: the
        // server refuses any manager change after that (0016), so keeping the phone's copy would
        // leave it showing "waiting" for ever.
        if (changedHere && row.kind === 'cash' && !row.deleted && row.data?.receivedAt && !index.get(key)?.data?.receivedAt) changedHere = false;
        // Not on this phone's rigs any more (0051): off the list, also with an unsent change. Bills and money stay (nothing typed is lost).
        if (changedHere && row.deleted && row.data?.moved && MOVED_AWAY.includes(row.kind)) changedHere = false;
        if (changedHere && !firstSync) {
            keepLocal++;
            // Both sides changed since the last sync: the phone's copy wins (it is uploaded next),
            // so tell the user instead of silently dropping the other phone's edit.
            if (remoteHash !== knownHash && row.kind !== 'setting') conflicts.push(key);
            // A bill paid on two phones at once (owner + manager): money must never be lost, so the payments of both
            // are kept (and uploaded). An agent's money entries and a booking's advances the same way.
            const mine = index.get(key)?.data;
            const two = remoteHash !== knownHash && ['bill', 'agent', 'booking'].includes(row.kind) && !row.deleted && mine ? mergeTwoCopies(mine, row.data) : null;
            if (two?.theirs) newer.push(key);
            if (two?.add) apply.push({ kind: row.kind, id: row.id, data: two.data, deleted: false, key, hash: hashData(two.data), merged: true });
            else if (two) { // nothing of this phone is left to send
                apply.push({ kind: row.kind, id: row.id, data: row.data, deleted: false, key, hash: remoteHash });
                synced[key] = remoteHash;
                keepLocal--;
            }
            continue;
        }
        apply.push({ kind: row.kind, id: row.id, data: row.data, deleted: !!row.deleted, key, hash: remoteHash });
        synced[key] = remoteHash;
    }
    return { apply, keepLocal, synced, conflicts, newer };
}

/**
 * A bill, booking or agent changed on two phones. Taking a payment does not touch `updatedAt`, so the copy whose
 * details were changed last gives the details, and the payments of both are kept (28 Dec 2026: before, a payment taken
 * without internet put the old bill back over a change made on another phone).
 * Returns { data, add } (add = there is something to upload), or null = this phone's copy stays as it is.
 */
export function mergeTwoCopies(mine, theirs) {
    if (String(theirs?.updatedAt || '') > String(mine?.updatedAt || '')) {
        const both = mergeBillPayments(theirs, mine);
        return { data: both || theirs, add: Boolean(both), theirs: true };
    }
    const both = mergeBillPayments(mine, theirs);
    return both ? { data: both, add: true } : null;
}

/**
 * This phone's bill plus any payments only the other copy has (matched by payment id).
 * Returns a new bill, or null when there is nothing to add.
 */
export function mergeBillPayments(mine, theirs) {
    const keyOf = (p) => (p && p.id !== undefined && p.id !== null ? `id:${p.id}` : `v:${stableStringify(p)}`);
    const minePays = (Array.isArray(mine?.payments) ? mine.payments : []).filter(Boolean);
    const theirPays = (Array.isArray(theirs?.payments) ? theirs.payments : []).filter(Boolean);
    // A payment removed on either phone stays removed (it is not brought back by the other copy).
    const removedList = [...new Set([
        ...(Array.isArray(mine?.removedPaymentIds) ? mine.removedPaymentIds : []),
        ...(Array.isArray(theirs?.removedPaymentIds) ? theirs.removedPaymentIds : [])
    ])];
    const removed = new Set(removedList.map((id) => `id:${id}`));
    // The same payment edited on both phones: the newest edit (editedAt) wins.
    const byKey = new Map();
    for (const p of minePays) byKey.set(keyOf(p), p);
    for (const p of theirPays) {
        const k = keyOf(p);
        const have = byKey.get(k);
        if (!have) byKey.set(k, p);
        else if (String(p.editedAt || '') > String(have.editedAt || '')) byKey.set(k, p);
    }
    const payments = [...byKey.entries()].filter(([k]) => !removed.has(k)).map(([, p]) => p);
    const mineRemoved = Array.isArray(mine?.removedPaymentIds) ? mine.removedPaymentIds : [];
    if (stableStringify(payments) === stableStringify(minePays)
        && stableStringify(removedList) === stableStringify([...new Set(mineRemoved)])) return null;
    const out = { ...mine, payments };
    if (removedList.length) out.removedPaymentIds = removedList;
    else delete out.removedPaymentIds;
    out.payments = payments.slice().sort((a, b) => String(a?.date || '').localeCompare(String(b?.date || '')));
    return out;
}

/**
 * Is this settings document still the app's untouched default?
 * Used on a phone's first sync: a default left in the cloud by another (empty) phone
 * must never overwrite real settings on this phone.
 */
export function isDefaultSetting(id, data, defaults = {}) {
    if (data === undefined || data === null) return true;
    if (id === 'brand') {
        const def = defaults.brand || {};
        const name = String(data.companyName || '').trim();
        return (!name || name === def.companyName) && !String(data.phones || '').trim()
            && !String(data.address || '').trim() && !data.logoDataUrl;
    }
    if (id === 'savedExtras' || id === 'savedNotes') return Array.isArray(data) && data.length === 0;
    if (defaults[id] !== undefined) return stableStringify(data) === stableStringify(defaults[id]);
    return false;
}

/** On first sync, drop cloud settings that are untouched defaults when this phone has real ones. */
export function dropDefaultCloudSettings(rows, local, defaults = {}) {
    return rows.filter((row) => {
        if (row.kind !== 'setting' || row.deleted) return true;
        const mine = local.settings?.[row.id];
        return !(isDefaultSetting(row.id, row.data, defaults) && !isDefaultSetting(row.id, mine, defaults));
    });
}

/** Apply planned cloud rows to plain copies of the phone's lists/settings. Returns which parts changed. */
export function applyToLocal(local, applyRows) {
    const out = { settings: { ...(local.settings || {}) } };
    const rowsFor = {};
    for (const name of LIST_NAMES) { out[name] = [...(local[name] || [])]; rowsFor[name] = []; }
    const changed = new Set();
    for (const row of applyRows) {
        const list = LIST_KINDS[row.kind];
        if (list) { rowsFor[list].push(row); changed.add(list); }
        else if (row.kind === 'setting' && SETTING_IDS.includes(row.id)) {
            if (row.deleted) delete out.settings[row.id];
            else out.settings[row.id] = row.data;
            changed.add(row.id);
        }
    }
    for (const name of LIST_NAMES) out[name] = upsertAll(out[name], rowsFor[name]);
    if (changed.has('history')) {
        // Newest bill first, the way the bill book always shows it.
        const t = (h) => Date.parse(h?.createdAt || '') || Number(h?.id) || 0;
        out.history.sort((a, b) => t(b) - t(a));
    }
    return { local: out, changed };
}

/**
 * Apply cloud rows to a list in one pass (a lookup table instead of searching the list per row,
 * which took minutes for a first sync of 50,000 bills). Same result as applying the rows one by
 * one: replace in place, remove deleted, new ones in front (latest row first).
 */
function upsertAll(list, rows) {
    if (!rows.length) return list;
    const pos = new Map();
    list.forEach((x, i) => {
        if (x && x.id !== undefined && x.id !== null && x.id !== '' && !pos.has(String(x.id))) pos.set(String(x.id), i);
    });
    const out = list;
    const removed = new Set();
    const added = new Map(); // id → data, in the order first added
    for (const row of rows) {
        if (pos.has(row.id)) {
            const i = pos.get(row.id);
            if (row.deleted) { removed.add(i); pos.delete(row.id); } else out[i] = row.data;
        } else if (added.has(row.id)) {
            if (row.deleted) added.delete(row.id); else added.set(row.id, row.data);
        } else if (!row.deleted) {
            added.set(row.id, row.data);
        }
    }
    const kept = removed.size ? out.filter((_, i) => !removed.has(i)) : out;
    return added.size ? [...[...added.values()].reverse(), ...kept] : kept;
}

/**
 * How far this phone may move its "seen up to" mark after a download.
 * pages: [{ now: server time, rows: [{ rev, updated_at }] }].
 * A save that is still running when we download can commit later with a lower rev than rows we
 * already got. A save never runs for minutes, so rows older than `safeMs` (by the server's own
 * clock) are final: the mark moves past them. Newer rows are read once more on the next sync.
 */
export function safePullRev(pages, prevRev = 0, safeMs = 120000) {
    let mark = Number(prevRev) || 0;
    for (const page of pages || []) {
        const now = Date.parse(page?.now || '');
        if (!Number.isFinite(now)) continue;
        for (const r of page.rows || []) {
            const at = Date.parse(r?.updated_at || '');
            const rev = Number(r?.rev) || 0;
            if (Number.isFinite(at) && at <= now - safeMs && rev > mark) mark = rev;
        }
    }
    return mark;
}
