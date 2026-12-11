// Rig units (Dec 2026, phase 1a): one unit = one rig with everything that goes with it —
// the rig vehicle, support vehicles, bike, compressor, generator or a type the owner makes.
// One charge per unit (owner, 11 Dec 2026): vehicles never change the price.
// Nothing here goes on the bill PDF (owner, 11 Dec 2026).
//
// List 'vehicles' (sync kind 'vehicle', server 0030) holds two kinds of records:
//   vehicle  { id, rigId, type, typeName?, meters?, name, number, km {now,on}?, hrs {now,on}?, createdAt, updatedAt,
//              papers? [{ key, label, till, history? [{ till, renewedOn, amount? }] }], papersAsked? }   (1b, 12 Dec 2026)
//   set-up   { id: 'unit_<rigId>', rigId, unit: true, answers { support, extras }, remindAt?, remindOff?, updatedAt }
// Pure functions only: no DOM, no storage.

export const LOCAL_RIG = 'local'; // single-user phone (no rigs from the cloud)

/** Built-in types. meters: which readings it has — km (odometer), hrs (hour meter). */
export const BASE_TYPES = Object.freeze([
    { key: 'rig', label: 'Rig vehicle', ic: 'truck', meters: ['km', 'hrs'], plate: true },
    { key: 'support', label: 'Support vehicle', ic: 'truck', meters: ['km'], plate: true },
    { key: 'bike', label: 'Bike', ic: 'bike', meters: ['km'], plate: true },
    { key: 'compressor', label: 'Compressor', ic: 'wind', meters: ['hrs'], plate: false },
    { key: 'generator', label: 'Generator', ic: 'zap', meters: ['hrs'], plate: false }
]);
/** Shown as chips in "Anything else with this rig?". */
export const EXTRA_KEYS = ['bike', 'compressor', 'generator'];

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
    const out = BASE_TYPES.map((t) => ({ ...t, custom: false }));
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
    if (BASE_TYPES.some((t) => t.label.toLowerCase() === label.toLowerCase())) return { error: `"${label}" is already in the list.` };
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
    // Papers are saved by their own question / Renewed: a change here keeps them.
    if (Array.isArray(existing?.papers)) v.papers = existing.papers;
    if (existing?.papersAsked) v.papersAsked = true;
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
export const isUnit = (r) => !!r?.unit;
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
    if (existing?.startedAt || patch.startedAt) u.startedAt = existing?.startedAt || patch.startedAt;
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
 * What a rig's set-up still lacks, in question order. Each: { step, text }.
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
        if (!rig.number) out.push({ step: 'rig', text: 'Rig vehicle · number' });
        if (!rig.km) out.push({ step: 'rig', text: 'Rig vehicle · odometer (km)' });
        if (!rig.hrs) out.push({ step: 'rig', text: 'Rig vehicle · hour meter (hrs)' });
    }
    if (!a.support) out.push({ step: 'support', text: 'Support vehicle?' });
    else if (a.support !== 'no') {
        for (const v of mine.filter((x) => x.type === 'support')) {
            if (!v.number) out.push({ step: 'support', text: `${vehicleTitle(v, list)} · number` });
            if (!v.km) out.push({ step: 'support', text: `${vehicleTitle(v, list)} · km` });
        }
    }
    if (!a.extras) out.push({ step: 'extras', text: 'Other vehicles / machines?' });
    for (const v of mine.filter((x) => x.type !== 'rig' && x.type !== 'support')) {
        const t = typeOf(v, list);
        if (t.plate && !v.number) out.push({ step: v.id, text: `${vehicleTitle(v, list)} · number` });
        for (const m of t.meters) if (!v[m]) out.push({ step: v.id, text: `${vehicleTitle(v, list)} · ${m === 'km' ? 'km' : 'hour meter'}` });
    }
    for (const v of paperVehicles(list, rigId)) {
        if (!v.papersAsked) out.push({ step: `papers:${v.id}`, text: `${vehicleTitle(v, list)} · paper dates` });
    }
    return out;
}

/** The questions to ask, in order. onlyMissing: just the ones with something left ("Finish set-up"). */
export function setupSteps(list, rigId, { onlyMissing = false } = {}) {
    const extraIds = vehiclesOf(list, rigId).filter((v) => v.type !== 'rig' && v.type !== 'support').map((v) => v.id);
    const all = ['rig', 'support', 'extras', ...extraIds, ...paperVehicles(list, rigId).map((v) => `papers:${v.id}`)];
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
