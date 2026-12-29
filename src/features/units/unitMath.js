// Rig units (Dec 2026, phase 1a): one unit = one rig with everything that goes with it —
// the rig vehicle, support vehicles, bike, compressor or a type the owner makes.
// One charge per unit (owner, 11 Dec 2026): vehicles never change the price.
// Nothing here goes on the bill PDF (owner, 11 Dec 2026).
//
// List 'vehicles' (sync kind 'vehicle', server 0030) holds two kinds of records:
//   vehicle  { id, rigId, type, typeName?, meters?, name, number, km {now,on}?, hrs {now,on}?, createdAt, updatedAt,
//              papers? [{ key, label, till, history? [{ till, renewedOn, amount? }] }], papersAsked?   (1b, 12 Dec 2026)
//              service? { on, items [{ key, label, meter, every, last? {at,on}, history? }] }, serviceAsked?   (1c)
//              tank? { size, warn { by 'pct'|'l', v }, feeds 'self'|'compressor' },   (diesel per vehicle, Dec 2026)
//              rigLog? [{ rigId, until }] }   where it was before (cloud/moved.js, 23 Dec 2026)
//   set-up   { id: 'unit_<rigId>', rigId, unit: true, answers { support, extras }, remindAt?, remindOff?, updatedAt,
//              compLeft? }   the day the compressor of this rig went away (startReading)
// Pure functions only: no DOM, no storage.

import { cameOn, logMove, wasOnRig } from '../../cloud/moved.js';

export const LOCAL_RIG = 'local'; // single-user phone (no rigs from the cloud)

/** Built-in types. meters: which readings it has — km (odometer), hrs (hour meter). */
export const BASE_TYPES = Object.freeze([
    { key: 'rig', label: 'Rig vehicle', ic: 'rig', meters: ['km', 'hrs'], plate: true },
    { key: 'support', label: 'Support vehicle', ic: 'support', meters: ['km'], plate: true },
    { key: 'bike', label: 'Bike', ic: 'bike', meters: ['km'], plate: true },
    { key: 'compressor', label: 'Compressor', ic: 'compressor', meters: ['hrs'], plate: false }, // 3D art from the owner's photo (20 Dec 2026)
    // Not offered any more (owner, 13 Dec 2026); kept only so a generator saved before still shows.
    { key: 'generator', label: 'Generator', ic: 'zap', meters: ['hrs'], plate: false, hidden: true }
]);
/** Shown as chips in "Anything else with this rig?". */
export const EXTRA_KEYS = ['bike', 'compressor'];

export const METER_TEXT = { km: 'km', hrs: 'hrs' };

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
/** Vehicle numbers in capitals with single spaces: "tn45ab 1234" → "TN45AB 1234". */
export const cleanNumber = (v) => clean(v, 20).toUpperCase();

function num(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(String(v).replace(/,/g, ''));
    return Number.isFinite(n) && n >= 0 && n < 1e8 ? Math.round(n * 10) / 10 : null;
}

export const slugType = (name) => `c_${clean(name, 30).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'item'}`;

/** Every type: built-in ones plus the owner's own (taken from the vehicles that use them). */
export function allTypes(list = []) {
    const used = (k) => list.some((v) => v && !v.unit && !v.deleted && v.type === k);
    const out = BASE_TYPES.filter((t) => !t.hidden || used(t.key)).map((t) => ({ ...t, custom: false }));
    for (const v of list) {
        if (!v || v.unit || v.deleted || !String(v.type || '').startsWith('c_')) continue;
        if (out.some((t) => t.key === v.type)) continue;
        const meters = Array.isArray(v.meters) ? v.meters.filter((m) => m === 'km' || m === 'hrs') : [];
        out.push({ key: v.type, label: clean(v.typeName, 30) || 'Other', ic: 'cog', meters, plate: meters.includes('km'), custom: true });
    }
    return out;
}

export function typeOf(v, list = []) {
    return allTypes(list).find((t) => t.key === v?.type)
        || { key: v?.type || 'other', label: clean(v?.typeName, 30) || 'Other', ic: 'cog', meters: [], plate: false, custom: true };
}

/** A new custom type. meters: 'km' | 'hrs' | 'both' | 'none'. */
export function makeType(name, meters = 'none') {
    const label = clean(name, 30);
    if (!label) return { error: 'Type the name of the new type (e.g. Water tanker).' };
    if (BASE_TYPES.some((t) => !t.hidden && t.label.toLowerCase() === label.toLowerCase())) return { error: `"${label}" is already in the list.` };
    const m = meters === 'both' ? ['km', 'hrs'] : meters === 'km' || meters === 'hrs' ? [meters] : [];
    return { type: { key: slugType(label), label, ic: 'cog', meters: m, plate: m.includes('km'), custom: true } };
}

const localYmd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const reading = (value, on, old) => {
    const n = num(value);
    if (n === null) return null;
    if (old && old.now === n) return old; // unchanged: keep the date it was read
    return { now: n, on };
};

/**
 * Build or update a vehicle. input: { rigId, type, typeName, meters, name, number, km, hrs }.
 * Every field is optional except the type (and the rig).
 */
export function makeVehicle(input, { existing = null, list = [], now = new Date(), id = null } = {}) {
    const rigId = String(input?.rigId || existing?.rigId || '');
    if (!rigId) return { error: 'Pick the rig first.' };
    const type = String(input?.type || existing?.type || '');
    if (!type) return { error: 'Pick what it is.' };
    const custom = type.startsWith('c_');
    const t = custom
        ? { meters: Array.isArray(input?.meters) ? input.meters : (existing?.meters || []), label: input?.typeName || existing?.typeName }
        : typeOf({ type }, list);
    const on = localYmd(now); // the phone's own date (India), not UTC: 12:20 am is already today
    const v = {
        id: existing?.id || id || `veh_${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        rigId,
        type,
        name: clean(input?.name ?? existing?.name, 40),
        number: cleanNumber(input?.number ?? existing?.number),
        createdAt: existing?.createdAt || now.toISOString(),
        updatedAt: now.toISOString()
    };
    // Another rig from today: where it was before stays with it (cloud/moved.js).
    const log = existing && existing.rigId !== rigId ? logMove(existing, rigId, on) : existing?.rigLog;
    if (log?.length) v.rigLog = log;
    // Compressor colour (ui/compressorArt.js): only a picture. Yellow = the usual one, not written down.
    const color = type === 'compressor' ? clean(input?.color ?? existing?.color, 12) : '';
    if (color && color !== 'yellow') v.color = color;
    // Papers and service are saved by their own questions: a change here keeps them.
    if (Array.isArray(existing?.papers)) v.papers = existing.papers;
    if (existing?.papersAsked) v.papersAsked = true;
    if (existing?.service) v.service = existing.service;
    if (existing?.serviceAsked) v.serviceAsked = true;
    if (existing?.tank) v.tank = existing.tank; // diesel tank (stock/dieselMath.js), saved by its own box
    if (Array.isArray(existing?.tankReads)) v.tankReads = existing.tankReads; // "Tank now" readings
    if (Number(existing?.dieselPerHr) > 0) v.dieselPerHr = Number(existing.dieselPerHr); // compressor page (owner 20 Dec 2026)
    if (custom) {
        v.typeName = clean(t.label, 30) || 'Other';
        v.meters = (t.meters || []).filter((m) => m === 'km' || m === 'hrs');
    }
    const meters = custom ? v.meters : t.meters;
    for (const m of ['km', 'hrs']) {
        if (!meters.includes(m)) continue;
        const r = reading(input?.[m] !== undefined ? input[m] : existing?.[m]?.now, on, existing?.[m]);
        if (r) v[m] = r;
    }
    return { vehicle: v };
}

export const unitId = (rigId) => `unit_${rigId}`;
export const vehiclesOf = (list, rigId) => (list || []).filter((v) => v && !v.unit && !v.deleted && v.rigId === rigId);
export const unitOf = (list, rigId) => (list || []).find((v) => v?.unit && v.rigId === rigId) || null;

/** The set-up record of a rig, with changes. */
export function makeUnit(rigId, patch = {}, existing = null, now = new Date()) {
    const answers = { ...(existing?.answers || {}), ...(patch.answers || {}) };
    const u = { id: unitId(rigId), rigId, unit: true, answers, updatedAt: now.toISOString() };
    const remindAt = patch.remindAt !== undefined ? patch.remindAt : existing?.remindAt;
    const remindOff = patch.remindOff !== undefined ? patch.remindOff : existing?.remindOff;
    if (remindAt) u.remindAt = remindAt;
    if (remindOff) u.remindOff = true;
    const readLater = patch.readLater !== undefined ? patch.readLater : existing?.readLater;
    if (readLater) u.readLater = readLater;
    if (existing?.startedAt || patch.startedAt) u.startedAt = existing?.startedAt || patch.startedAt;
    if (patch.compLeft || existing?.compLeft) u.compLeft = patch.compLeft || existing.compLeft;
    return u;
}

/** Short label of a vehicle: "Support vehicle · TN 45 CD 5678". */
export function vehicleTitle(v, list = []) {
    const t = typeOf(v, list);
    return v.name ? `${t.label} · ${v.name}` : t.label;
}

const fmt = (n) => Number(n).toLocaleString('en-IN');
export const readingText = (r, m) => (r ? `${fmt(r.now)} ${METER_TEXT[m]}` : '');

/**
 * What a rig's set-up still lacks, in question order. Each: { step, text, vid (the vehicle, when it is about one) }.
 * step: 'rig' | 'support' | 'extras' | <vehicle id>.
 */
export function missingItems(list, rigId) {
    const out = [];
    const mine = vehiclesOf(list, rigId);
    const unit = unitOf(list, rigId);
    const a = unit?.answers || {};
    const rig = mine.find((v) => v.type === 'rig');
    if (!rig) out.push({ step: 'rig', text: 'Rig vehicle · number and meters' });
    else {
        if (!rig.number) out.push({ step: 'rig', vid: rig.id, text: 'Rig vehicle · number' });
        if (!rig.km) out.push({ step: 'rig', vid: rig.id, text: 'Rig vehicle · odometer (km)' });
        if (!rig.hrs) out.push({ step: 'rig', vid: rig.id, text: 'Rig vehicle · hour meter (hrs)' });
    }
    if (!a.support) out.push({ step: 'support', text: 'Support vehicle?' });
    else if (a.support !== 'no') {
        for (const v of mine.filter((x) => x.type === 'support')) {
            if (!v.number) out.push({ step: 'support', vid: v.id, text: `${vehicleTitle(v, list)} · number` });
            if (!v.km) out.push({ step: 'support', vid: v.id, text: `${vehicleTitle(v, list)} · km` });
        }
    }
    if (!a.extras) out.push({ step: 'extras', text: 'Other vehicles / machines?' });
    for (const v of mine.filter((x) => x.type !== 'rig' && x.type !== 'support')) {
        const t = typeOf(v, list);
        if (t.plate && !v.number) out.push({ step: v.id, vid: v.id, text: `${vehicleTitle(v, list)} · number` });
        for (const m of t.meters) if (!v[m]) out.push({ step: v.id, vid: v.id, text: `${vehicleTitle(v, list)} · ${m === 'km' ? 'km' : 'hour meter'}` });
    }
    for (const v of paperVehicles(list, rigId)) {
        if (!v.papersAsked) out.push({ step: `papers:${v.id}`, vid: v.id, text: `${vehicleTitle(v, list)} · paper dates` });
    }
    const svc = serviceVehicles(list, rigId);
    for (const v of svc) {
        if (!v.serviceAsked) out.push({ step: `service:${v.id}`, vid: v.id, text: `${vehicleTitle(v, list)} · service` });
    }
    if (svc.length && !a.readings) out.push({ step: 'readings', text: 'How often to ask meter readings' });
    return out;
}

/** The questions to ask, in order. onlyMissing: just the ones with something left ("Finish set-up"). */
export function setupSteps(list, rigId, { onlyMissing = false } = {}) {
    const extraIds = vehiclesOf(list, rigId).filter((v) => v.type !== 'rig' && v.type !== 'support').map((v) => v.id);
    const svc = serviceVehicles(list, rigId);
    const all = ['rig', 'support', 'extras', ...extraIds, ...paperVehicles(list, rigId).map((v) => `papers:${v.id}`),
        ...svc.map((v) => `service:${v.id}`), ...(svc.length ? ['readings'] : [])];
    if (!onlyMissing) return all;
    const left = new Set(missingItems(list, rigId).map((m) => m.step));
    return all.filter((s) => left.has(s));
}

const addDays = (ymd, n) => {
    const d = new Date(`${ymd}T00:00:00`);
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** "Remind me to finish" choices → date (null = don't remind). */
export function remindDate(choice, today) {
    if (choice === 'tomorrow') return addDays(today, 1);
    if (choice === '3days') return addDays(today, 3);
    if (choice === 'week') return addDays(today, 7);
    return null;
}

/**
 * Should the "Set up / Finish set-up" card show for this rig today?
 * Not before the first saved bill (a new user first makes a bill), not while snoozed, not when
 * switched off, and only while something is left.
 */
export function cardFor(list, rigId, { today, bills = 0 } = {}) {
    if (bills < 1) return null;
    const unit = unitOf(list, rigId);
    if (unit?.remindOff) return null;
    if (unit?.remindAt && today < unit.remindAt) return null;
    const left = missingItems(list, rigId);
    if (!left.length) return null;
    return { started: !!unit || vehiclesOf(list, rigId).length > 0, left };
}

// ---------------------------------------------------------------------------------------------
// Papers (phase 1b, 12 Dec 2026): valid-till dates of insurance, road tax, FC, PUC, permit and the
// owner's own papers. Shown from PAPER_DAYS before the date (owner: 15 days). Renewing keeps the
// old date in history; the amount paid can go to Expenses (owner: tick ON by default).

export const PAPER_DAYS = 15;
export const PAPER_TYPES = Object.freeze([
    { key: 'insurance', label: 'Insurance' },
    { key: 'road_tax', label: 'Road tax' },
    { key: 'fc', label: 'FC (fitness)' },
    { key: 'puc', label: 'PUC' },
    { key: 'permit', label: 'Permit' }
]);
const LORRY_PAPERS = ['insurance', 'road_tax', 'fc', 'puc', 'permit'];
const BIKE_PAPERS = ['insurance', 'puc'];
const ymdOk = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));

/** The papers a type has by default: lorries all five, a bike insurance + PUC, machines none. */
export function defaultPaperKeys(type) {
    const t = typeof type === 'string' ? BASE_TYPES.find((b) => b.key === type) || { key: type, plate: false } : type;
    if (!t) return [];
    if (t.key === 'bike') return BIKE_PAPERS;
    if (t.key === 'rig' || t.key === 'support' || (t.custom && t.plate)) return LORRY_PAPERS;
    return [];
}

/** Vehicles of a rig that get the papers question (in question order). */
export function paperVehicles(list, rigId) {
    const order = ['rig', 'support', 'bike'];
    return vehiclesOf(list, rigId)
        .filter((v) => defaultPaperKeys(typeOf(v, list)).length > 0)
        .sort((a, b) => (order.indexOf(a.type) + 1 || 9) - (order.indexOf(b.type) + 1 || 9));
}

export const paperKey = (label) => `p_${clean(label, 30).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'paper'}`;

/** Every paper of a vehicle: its type's defaults first (dated or not), then its own ones. */
export function papersOf(v, list = []) {
    const saved = Array.isArray(v?.papers) ? v.papers.filter((p) => p && p.key) : [];
    const out = defaultPaperKeys(typeOf(v, list)).map((k) => {
        const p = saved.find((x) => x.key === k);
        return { key: k, label: PAPER_TYPES.find((t) => t.key === k).label, till: p?.till || null, history: p?.history || [], own: false };
    });
    for (const p of saved) {
        if (out.some((x) => x.key === p.key)) continue;
        const base = PAPER_TYPES.find((t) => t.key === p.key);
        out.push({ key: p.key, label: base?.label || clean(p.label, 30) || 'Paper', till: p.till || null, history: p.history || [], own: !base });
    }
    return out;
}

/** An own paper name → { key, label } or { error }. */
export function makePaper(name, existing = []) {
    const label = clean(name, 30);
    if (!label) return { error: 'Type the name of the paper (e.g. Pollution, Goods permit).' };
    const same = [...PAPER_TYPES, ...existing].find((p) => p.label.toLowerCase() === label.toLowerCase());
    if (same) return { paper: { key: same.key, label: same.label } };
    return { paper: { key: paperKey(label), label } };
}

/**
 * Save the dates typed for a vehicle. dates: [{ key, label, till }] ('' = not known).
 * Returns { vehicle } or { error }. Marks the papers question as answered.
 */
export function setPapers(v, dates, { now = new Date(), asked = true } = {}) {
    const old = Array.isArray(v?.papers) ? v.papers : [];
    const papers = [];
    for (const d of dates || []) {
        const till = String(d?.till || '').trim();
        if (till && !ymdOk(till)) return { error: `Check the date of ${d.label || 'the paper'}.` };
        const prev = old.find((p) => p.key === d.key);
        const isBase = PAPER_TYPES.some((t) => t.key === d.key);
        if (!till && isBase && !prev?.history?.length) continue; // not known: nothing to keep
        const p = { key: d.key, till: till || null };
        if (!isBase) p.label = clean(d.label, 30) || prev?.label || 'Paper';
        if (prev?.history?.length) p.history = prev.history;
        papers.push(p);
    }
    const out = { ...v, papers, updatedAt: now.toISOString() };
    if (asked) out.papersAsked = true;
    return { vehicle: out };
}

const dayNum = (ymd) => Math.round(new Date(`${ymd}T00:00:00Z`).getTime() / 86400000);
/** { state: 'none' | 'expired' | 'soon' | 'ok', days } — days left (negative = expired). */
export function paperState(till, today, within = PAPER_DAYS) {
    if (!ymdOk(till)) return { state: 'none', days: null };
    const days = dayNum(till) - dayNum(today);
    return { state: days < 0 ? 'expired' : days <= within ? 'soon' : 'ok', days };
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortYmd = (ymd, year = false) => (ymdOk(ymd) ? `${Number(ymd.slice(8))} ${MON[Number(ymd.slice(5, 7)) - 1]}${year ? ` ${ymd.slice(0, 4)}` : ''}` : '');
/** "expired" / "today" / "2 days left" / "12 Mar". */
export function paperWhen(till, today) {
    const s = paperState(till, today);
    if (s.state === 'none') return 'not added';
    if (s.state === 'expired') return s.days === -1 ? 'expired yesterday' : `expired ${-s.days} days ago`;
    if (s.days === 0) return 'ends today';
    if (s.state === 'soon') return s.days === 1 ? '1 day left' : `${s.days} days left`;
    return shortYmd(till, true);
}

/** Dated papers of the given rigs, nearest date first: [{ v, rigId, paper, state, days }]. */
export function papersDue(list, rigIds, today) {
    const out = [];
    for (const rigId of rigIds) {
        for (const v of vehiclesOf(list, rigId)) {
            for (const p of papersOf(v, list)) {
                if (!p.till) continue;
                const s = paperState(p.till, today);
                out.push({ v, rigId, paper: p, state: s.state, days: s.days });
            }
        }
    }
    return out.sort((a, b) => a.paper.till.localeCompare(b.paper.till));
}

/** Add months to a date (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(ymd, n) {
    const [y, m, d] = ymd.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1 + n, 1));
    const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    t.setUTCDate(Math.min(d, last));
    return t.toISOString().slice(0, 10);
}
/** New valid-till date: from the old date when it has not run out yet, else from today. */
export function nextTill(oldTill, today, months = 12) {
    const from = ymdOk(oldTill) && oldTill >= today ? oldTill : today;
    return addMonths(from, months);
}

/** Paper renewed: new date; the old one goes to its history (last 10 kept). */
export function renewPaper(v, key, { till, amount = null, label = '' } = {}, { now = new Date() } = {}) {
    if (!ymdOk(till)) return { error: 'Pick the new valid till date.' };
    const papers = Array.isArray(v?.papers) ? v.papers.map((p) => ({ ...p })) : [];
    let p = papers.find((x) => x.key === key);
    if (!p) { p = { key, till: null }; if (!PAPER_TYPES.some((t) => t.key === key)) p.label = clean(label, 30) || 'Paper'; papers.push(p); }
    if (p.till && till <= p.till) return { error: 'The new date must be after the old one.' };
    const amt = Number(String(amount ?? '').replace(/[,₹\s]/g, ''));
    const h = { till: p.till || null, renewedOn: localYmd(now) };
    if (Number.isFinite(amt) && amt > 0) h.amount = Math.round(amt);
    p.history = [h, ...(p.history || [])].slice(0, 10);
    p.till = till;
    return { vehicle: { ...v, papers, papersAsked: true, updatedAt: now.toISOString() } };
}

// ---------------------------------------------------------------------------------------------
// Service by km / hours (phase 1c, 12 Dec 2026). Each vehicle can have services, each on one
// meter with an interval ("every 10,000 km") and the reading of the last service. Due = last +
// every; "soon" from SERVICE_SOON of the interval before (owner: 10%), "over" once passed.
// Rig: lorry service (km) + deck engine (hrs). Compressor: compressor service + engine service.
// Readings are asked every week / month / never (unit.answers.readings).

export const SERVICE_SOON = 0.1;
export const EVERY_CHOICES = { km: [3000, 5000, 10000], hrs: [250, 500, 1000] };
const S = (key, label, meter, every) => ({ key, label, meter, every });
const DEFAULT_SERVICES = {
    rig: [S('lorry', 'Lorry service', 'km', 10000), S('deck', 'Deck engine service', 'hrs', 250)],
    support: [S('service', 'Service', 'km', 10000)],
    bike: [S('service', 'Service', 'km', 3000)],
    // Owner 20 Dec 2026 (pick 1-A): three compressor items; the owner removes / adds his own.
    compressor: [S('air', 'Air filter', 'hrs', 250), S('oil', 'Oil + oil filter', 'hrs', 500), S('separator', 'Separator', 'hrs', 1000)],
    generator: [S('service', 'Service', 'hrs', 250)]
};

/** The services a type starts with (own types: one per meter). */
export function defaultServices(type) {
    const t = typeof type === 'string' ? BASE_TYPES.find((b) => b.key === type) || { key: type, meters: [] } : type;
    if (!t) return [];
    if (DEFAULT_SERVICES[t.key]) return DEFAULT_SERVICES[t.key].map((x) => ({ ...x }));
    return (t.meters || []).map((m) => S(m === 'km' ? 'service' : 'engine', m === 'km' ? 'Service' : 'Engine service', m, m === 'km' ? 10000 : 250));
}

/** Vehicles of a rig that have a meter (they get the service question). */
export function serviceVehicles(list, rigId) {
    const order = ['rig', 'support', 'bike', 'compressor', 'generator'];
    return vehiclesOf(list, rigId)
        .filter((v) => typeOf(v, list).meters.length > 0)
        .sort((a, b) => (order.indexOf(a.type) + 1 || 9) - (order.indexOf(b.type) + 1 || 9));
}

/** Services of a vehicle: saved ones, else the type's defaults (not saved yet). */
export function servicesOf(v, list = []) {
    const saved = Array.isArray(v?.service?.items) ? v.service.items.filter((x) => x && x.key) : null;
    return saved || defaultServices(typeOf(v, list));
}

export const serviceKey = (label) => `s_${clean(label, 30).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'service'}`;

/**
 * Save the service answer of a vehicle. on: track it or not. items: [{ key, label, meter, every, lastAt }].
 * Returns { vehicle } or { error }.
 */
export function setService(v, { on, items = [] }, { now = new Date() } = {}) {
    const old = servicesOf(v);
    const out = [];
    if (on) {
        for (const it of items) {
            const every = num(it.every);
            if (!it.label || !clean(it.label, 40)) return { error: 'Type the name of the service.' };
            if (!(every > 0)) return { error: `How often is the ${clean(it.label, 40).toLowerCase()}? (every … ${it.meter})` };
            const meter = it.meter === 'hrs' ? 'hrs' : 'km';
            const prev = old.find((x) => x.key === it.key);
            const row = { key: it.key || serviceKey(it.label), label: clean(it.label, 40), meter, every };
            const lastAt = num(it.lastAt);
            if (lastAt !== null) row.last = prev?.last && prev.last.at === lastAt ? prev.last : { at: lastAt, on: localYmd(now) };
            else if (it.lastAt === undefined && prev?.last) row.last = prev.last;
            if (prev?.history?.length) row.history = prev.history;
            out.push(row);
        }
    }
    return { vehicle: { ...v, service: { on: !!on, items: on ? out : (v.service?.items || []) }, serviceAsked: true, updatedAt: now.toISOString() } };
}

/** { state: 'none' | 'ok' | 'soon' | 'over', next, left } for one service of a vehicle. */
export function serviceState(v, item) {
    const now = v?.[item.meter]?.now;
    if (!item?.last || !(item.every > 0)) return { state: 'none', next: null, left: null };
    const next = item.last.at + item.every;
    if (now === undefined || now === null) return { state: 'ok', next, left: null };
    const left = Math.round((next - now) * 10) / 10;
    return { state: left < 0 ? 'over' : left <= item.every * SERVICE_SOON ? 'soon' : 'ok', next, left };
}
const fmtN = (n) => Number(n).toLocaleString('en-IN');
/** "12 hrs over" / "in 18 hrs" / "at 70,000 km" / "last service not added". */
export function serviceWhen(v, item) {
    const s = serviceState(v, item);
    if (s.state === 'none') return 'last service not added';
    if (s.left === null) return `due at ${fmtN(s.next)} ${item.meter}`;
    if (s.state === 'over') return `${fmtN(-s.left)} ${item.meter} over`;
    return `in ${fmtN(s.left)} ${item.meter}`;
}

/** Tracked services of the given rigs, most urgent first: [{ v, rigId, item, state, left, next }]. */
export function servicesDue(list, rigIds) {
    const out = [];
    for (const rigId of rigIds) {
        for (const v of vehiclesOf(list, rigId)) {
            if (!v.service?.on) continue;
            for (const item of v.service.items || []) {
                const s = serviceState(v, item);
                out.push({ v, rigId, item, ...s });
            }
        }
    }
    const rank = { over: 0, soon: 1, ok: 2, none: 3 };
    // fraction of the interval left: 12 hrs over a 250 hrs service is more urgent than 300 km over 10,000 km
    const frac = (x) => (x.left === null ? 9 : x.left / x.item.every);
    return out.sort((a, b) => rank[a.state] - rank[b.state] || frac(a) - frac(b));
}

/**
 * Service done: reading at the service, date, amount, what was done. The vehicle's meter moves up
 * to that reading when it is higher. Returns { vehicle, next } or { error }.
 */
export function serviceDone(v, key, { at, on, amount = null, done = [], note = '' } = {}, { now = new Date() } = {}) {
    const items = (v?.service?.items || []).map((x) => ({ ...x }));
    const it = items.find((x) => x.key === key);
    if (!it) return { error: 'This service is not on the vehicle.' };
    const reading = num(at);
    if (reading === null) return { error: `Enter the ${it.meter === 'km' ? 'km' : 'hour meter'} reading at the service.` };
    const day = ymdOk(on) ? on : localYmd(now);
    if (day > localYmd(now)) return { error: 'The date cannot be in the future.' };
    const amt = Number(String(amount ?? '').replace(/[,₹\s]/g, ''));
    const h = { at: reading, on: day };
    if (Number.isFinite(amt) && amt > 0) h.amount = Math.round(amt);
    const what = (done || []).map((d) => clean(d, 30)).filter(Boolean).slice(0, 12);
    if (what.length) h.done = what;
    if (clean(note, 120)) h.note = clean(note, 120);
    it.history = [h, ...(it.history || [])].slice(0, 20);
    it.last = { at: reading, on: day };
    const out = { ...v, service: { ...v.service, items }, updatedAt: now.toISOString() };
    const cur = v[it.meter];
    if (!cur || reading > cur.now) out[it.meter] = { now: reading, on: day };
    return { vehicle: out, next: reading + it.every };
}

// ---------------------------------------------------------------------------------------------
// Compressor hour meter from work details (owner, 18 Dec 2026: 1-A auto update, 2-B make the
// compressor when the rig has none, 3-A show its service status on save, 4-A do not ask its
// hours in Update readings). The close reading of a bore moves the rig's compressor meter up
// (never down); such a meter carries src 'work'. Saved bills are not changed.

export const WORK_HRS = 'work';
/** Is this meter filled from work details (so Update readings does not ask it)? */
export const isWorkMeter = (v, m) => m === 'hrs' && v?.type === 'compressor' && v?.hrs?.src === WORK_HRS;

/** The rig's compressor (more than one: the one that came from another rig last, else the oldest), or null. */
export function rigCompressor(list, rigId) {
    return vehiclesOf(list, rigId).filter((v) => v.type === 'compressor')
        .sort((a, b) => cameOn(b).localeCompare(cameOn(a)) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')))[0] || null;
}

/**
 * The compressor a bore of that day ran with: the one on the rig then (the day another one came: that one).
 * null = none, or it is with another rig now and this phone cannot see it.
 */
export function compressorOn(list, rigId, day) {
    const all = (list || []).filter((v) => v && !v.unit && !v.deleted && v.type === 'compressor');
    return rigCompressor(all.filter((v) => cameOn(v) <= day), rigId)
        || all.find((v) => v.rigId !== rigId && wasOnRig(v, rigId, day)) || null;
}

/** The set-up record of a rig after its compressor went away (to another rig, sold): records to save, or []. */
export function compressorLeft(list, v, now = new Date()) {
    if (v?.type !== 'compressor' || rigCompressor(list, v.rigId)?.id !== v.id) return [];
    return [makeUnit(v.rigId, { compLeft: localYmd(now) }, unitOf(list, v.rigId), now)];
}

/**
 * Start reading of a bore. v = compressorOn that day, last = { value, day } of the rig's bore before (or null),
 * left = the day the one before went away. Another compressor came to this rig (or that one went) since the last
 * bore: the hour meter of the one here now counts, not the close of the other one ('' = not known, type it).
 */
export function startReading(v, last, day, left = '') {
    const since = [cameOn(v), left].filter((d) => d && d <= day).sort().pop();
    if (!since || (last && last.day > since)) return last ? last.value : null;
    return meterStartFrom(v, day) ?? '';
}

/**
 * First Work details on a rig (no bill has a close reading yet): Start = the compressor's hour meter
 * in Vehicles, if that reading is not from after the bore's day. Else null. (owner, 18 Dec 2026)
 */
export function meterStartFrom(v, day) {
    const n = num(v?.hrs?.now);
    if (n === null) return null;
    const on = String(v.hrs.on || '');
    if (on && day && on > day) return null;
    return n;
}

/**
 * Work details saved with a compressor close reading. Returns { vehicle, changed, created }:
 * vehicle null when the reading is empty; changed false when nothing needs saving.
 * day = the day of the bore: an old bore typed in late never moves the meter of a compressor that came after it.
 */
export function compressorFromWork(list, rigId, close, { now = new Date(), id = null, day = '' } = {}) {
    const n = num(close);
    if (n === null || !rigId) return { vehicle: null, changed: false, created: false };
    let v = day ? compressorOn(list, rigId, day) : rigCompressor(list, rigId);
    if (!v && day && (rigCompressor(list, rigId) || unitOf(list, rigId)?.compLeft >= day)) return { vehicle: null, changed: false, created: false };
    let created = false;
    if (!v) {
        const made = makeVehicle({ rigId, type: 'compressor' }, { list, now, id });
        if (made.error) return { vehicle: null, changed: false, created: false };
        v = setService(made.vehicle, { on: true, items: defaultServices('compressor') }, { now }).vehicle;
        created = true;
    }
    const cur = v.hrs;
    if (cur && n < cur.now) return { vehicle: v, changed: created, created };
    if (cur && n === cur.now && cur.src === WORK_HRS) return { vehicle: v, changed: created, created };
    return { vehicle: { ...v, hrs: { now: n, on: localYmd(now), src: WORK_HRS }, updatedAt: now.toISOString() }, changed: true, created };
}

/**
 * One line for the compressor after work details are saved, e.g.
 * "Compressor 1,460 hrs · Engine service in 40 hrs". warn: a service is soon or over.
 */
export function compressorStatus(v) {
    if (!v?.hrs) return null;
    const head = `Compressor ${fmtN(v.hrs.now)} hrs`;
    const items = v.service?.on ? (v.service.items || []) : [];
    if (!items.length) return { text: head, warn: false };
    const rank = { over: 0, soon: 1, none: 2, ok: 3 };
    const frac = (x) => (x.left === null ? 9 : x.left / x.item.every);
    const top = items.map((item) => ({ item, ...serviceState(v, item) }))
        .sort((a, b) => rank[a.state] - rank[b.state] || frac(a) - frac(b))[0];
    if (top.state === 'none') return { text: `${head} · Add its last service in Vehicles`, warn: false };
    return { text: `${head} · ${top.item.label} ${serviceWhen(v, top.item)}`, warn: top.state === 'over' || top.state === 'soon' };
}

/** More than a machine can run between two readings: one digit too many (41,850 for 4,185). */
const FAR = { km: 30000, hrs: 2000 };
export const readingFar = (v, meter, value) => { const n = num(value); const cur = v?.[meter]; return Boolean(cur && n !== null && n - cur.now > (FAR[meter] || Infinity)); };

/** New meter readings (Update readings). Lower than the last one, or far above it = error unless force. */
export function setReading(v, meter, value, { now = new Date(), force = false } = {}) {
    const n = num(value);
    if (n === null) return { vehicle: v };
    const cur = v?.[meter];
    if (cur && n < cur.now && !force) return { error: 'lower', last: cur.now };
    if (!force && readingFar(v, meter, n)) return { error: 'higher', last: cur.now };
    if (cur && n === cur.now) return { vehicle: v };
    return { vehicle: { ...v, [meter]: { now: n, on: localYmd(now) }, updatedAt: now.toISOString() } };
}

/** The meters Update readings asks: [{ v, m }] (not a compressor's hours that come from work details). */
export function readingRows(list, rigId) {
    const out = [];
    for (const v of serviceVehicles(list, rigId)) for (const m of typeOf(v, list).meters) if (!isWorkMeter(v, m)) out.push({ v, m });
    return out;
}

/** Last day the readings of a rig were updated (newest meter date), or null. */
export function lastReadOn(list, rigId) {
    let last = null;
    for (const v of vehiclesOf(list, rigId)) for (const m of ['km', 'hrs']) if (v[m]?.on && !isWorkMeter(v, m) && (!last || v[m].on > last)) last = v[m].on;
    return last;
}

/** Is the "Update readings" card due for this rig today? (answers.readings week | month) */
export function readingsDue(list, rigId, today) {
    const unit = unitOf(list, rigId);
    const how = unit?.answers?.readings;
    if (how !== 'week' && how !== 'month') return false;
    if (!readingRows(list, rigId).length) return false;
    if (unit.readLater && today < unit.readLater) return false;
    const last = lastReadOn(list, rigId);
    if (!last) return true;
    return dayNum(today) - dayNum(last) >= (how === 'week' ? 7 : 30);
}
