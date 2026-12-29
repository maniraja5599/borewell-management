// Cleans data that did NOT come from this phone's own keyboard: a restored backup file,
// or records downloaded from the cloud (written by other staff of the company).
//
// The screens build HTML from saved data. Most text is escaped, but ids and numbers are
// put into attributes and markup as they are, so a crafted record could inject HTML and
// run script on the owner's phone. This makes that impossible at the door:
//   - every `id` (and `…Id`) string keeps only safe characters,
//   - every other string has < and > swapped for look-alike characters (‹ ›),
//     so text still reads the same but can never become a tag.

const ID_UNSAFE = /[^A-Za-z0-9_.:@-]/g;
const SAFE_ID = /^[A-Za-z0-9_.:@-]{1,120}$/;
const MAX_DEPTH = 12;

export function isSafeId(id) {
    if (typeof id === 'number') return Number.isFinite(id);
    return typeof id === 'string' && SAFE_ID.test(id);
}

const isIdKey = (key) => key === 'id' || /Id$/.test(key);

/** Deep copy with ids cleaned and angle brackets neutralised. */
export function neutralize(value, key = '', depth = 0) {
    if (depth > MAX_DEPTH) return null;
    if (typeof value === 'string') {
        if (isIdKey(key)) return value.replace(ID_UNSAFE, '').slice(0, 120);
        return value.includes('<') || value.includes('>')
            ? value.replace(/</g, '‹').replace(/>/g, '›')
            : value;
    }
    if (Array.isArray(value)) return value.map((v) => neutralize(v, '', depth + 1));
    if (value && typeof value === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(value)) {
            if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
            out[k] = neutralize(v, k, depth + 1);
        }
        return out;
    }
    if (typeof value === 'number' && !Number.isFinite(value)) return 0;
    return value;
}

/**
 * Clean one customer / bill. Returns null when it is not usable
 * (not an object, or its id is missing/unsafe — that id is used in HTML attributes).
 */
export function sanitizeEntry(entry) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
    if (!isSafeId(entry.id)) return null;
    const clean = neutralize(entry);
    if (entry.snapshot !== undefined && (!clean.snapshot || typeof clean.snapshot !== 'object' || Array.isArray(clean.snapshot))) {
        clean.snapshot = {};
    }
    if (clean.payments !== undefined && !Array.isArray(clean.payments)) clean.payments = [];
    return clean;
}

/**
 * Clean a list of customers or bills from a backup file.
 * Old backups can hold customers without an id: those get a fresh id instead of being
 * dropped, and an unsafe id is cleaned. Non-objects are dropped.
 */
export function sanitizeList(list, idPrefix = 'item') {
    if (!Array.isArray(list)) return [];
    const out = [];
    list.forEach((item, i) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return;
        let fixed = item;
        if (item.id === undefined || item.id === null || item.id === '') {
            fixed = { ...item, id: `${idPrefix}_${Date.now()}_${i}` };
        } else if (!isSafeId(item.id)) {
            const cleaned = String(item.id).replace(ID_UNSAFE, '').slice(0, 120);
            fixed = { ...item, id: cleaned || `${idPrefix}_${Date.now()}_${i}` };
        }
        const clean = sanitizeEntry(fixed);
        if (clean) out.push(clean);
    });
    return out;
}

/**
 * A list as saved on this phone, made safe to show (22 Dec 2026): one broken row (null, a word, a bill whose
 * details or payments are not readable) stopped the whole app from opening. Good rows come back as the same
 * objects, and a list with nothing wrong as the same list.
 */
const TEXT_FIELDS = ['billDate', 'date', 'name', 'custName', 'custPhone', 'custLocation', 'phone', 'billNo', 'status', 'type', 'dealer', 'from', 'purchasedOn', 'finishedOn', 'code', 'note', 'number'];
const STAMP_FIELDS = ['createdAt', 'updatedAt']; // "2026-12-23T10:00:00.000Z"
const LIST_FIELDS = ['payments', 'dealerLog', 'wages', 'sharpens', 'services', 'papers', 'rigLog', 'pauses', 'own', 'tankReads', 'feetFix']; // papers = [{ key, till }] (unitMath.js)
const OBJECT_FIELDS = ['opening', 'work', 'away', 'cancel'];
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
export function repairRecord(name, v) {
    if (!isObj(v)) return null;
    let fix = null;
    for (const k of TEXT_FIELDS) {
        const x = v[k];
        if (x === undefined || x === null || typeof x === 'string') continue;
        (fix ||= {})[k] = typeof x === 'number' ? String(x) : '';
    }
    for (const k of STAMP_FIELDS) {
        const x = v[k];
        if (x === undefined || x === null || typeof x === 'string') continue;
        (fix ||= {})[k] = typeof x === 'number' && x > 1e11 && x < 1e13 ? new Date(x).toISOString() : '';
    }
    for (const k of LIST_FIELDS) {
        const x = v[k];
        if (x === undefined || (Array.isArray(x) && x.every(isObj))) continue;
        (fix ||= {})[k] = Array.isArray(x) ? x.filter(isObj) : [];
    }
    for (const k of OBJECT_FIELDS) if (v[k] !== undefined && v[k] !== null && !isObj(v[k])) (fix ||= {})[k] = undefined;
    if (v.names !== undefined && !(Array.isArray(v.names) && v.names.every((x) => typeof x === 'string'))) (fix ||= {}).names = Array.isArray(v.names) ? v.names.filter((x) => typeof x === 'string') : [];
    if (name === 'history' && v.snapshot !== undefined && !isObj(v.snapshot)) (fix ||= {}).snapshot = {};
    return fix ? { ...v, ...fix } : v;
}
export function repairList(name, list) {
    if (!Array.isArray(list)) return [];
    let changed = false;
    const out = [];
    for (const v of list) { const r = repairRecord(name, v); if (r !== v) changed = true; if (r) out.push(r); }
    return changed ? out : list;
}

/** Rate cards that can price a bill: one without readable rates stopped the app from opening (23 Dec 2026). */
export const usableCards = (list) => (Array.isArray(list) ? list : []).filter((c) => isObj(c) && isObj(c.rates));

/**
 * A saved setting (company profile, rates, the bill being typed) with every value of the kind the app expects:
 * a phone number kept as a number is text again; what cannot be read is the default (23 Dec 2026).
 */
export function repairSetting(defaults, v) {
    const out = { ...JSON.parse(JSON.stringify(defaults)), ...(isObj(v) ? v : {}) };
    for (const [k, d] of Object.entries(defaults)) {
        const x = out[k];
        if (typeof d === 'string' && typeof x !== 'string') out[k] = typeof x === 'number' ? String(x) : d;
        else if (typeof d === 'number' && !Number.isFinite(x)) out[k] = typeof x === 'string' && x.trim() && Number.isFinite(Number(x)) ? Number(x) : d;
        else if (Array.isArray(d) && !Array.isArray(x)) out[k] = JSON.parse(JSON.stringify(d));
    }
    return out;
}

/** Clean one downloaded sync record's data. Returns null to drop the record. */
export const LIST_RECORD_KINDS = Object.freeze(['customer', 'bill', 'stock', 'worker', 'tool', 'cash', 'attendance', 'agent', 'vehicle', 'asset', 'dealer', 'booking']);

export function sanitizeRecordData(kind, data) {
    // Every list kind (cloud/syncPlan.js LIST_KINDS). A kind missing here is dropped on download
    // (tests/syncKinds.test.js checks they match).
    if (LIST_RECORD_KINDS.includes(kind)) return sanitizeEntry(data);
    if (kind === 'setting') {
        if (data === null || typeof data !== 'object') return null;
        return neutralize(data);
    }
    return null;
}
