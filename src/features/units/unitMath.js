// Rig units (Dec 2026, phase 1a): one unit = one rig with everything that goes with it —
// the rig vehicle, support vehicles, bike, compressor, generator or a type the owner makes.
// One charge per unit (owner, 11 Dec 2026): vehicles never change the price.
// Nothing here goes on the bill PDF (owner, 11 Dec 2026).
//
// List 'vehicles' (sync kind 'vehicle', server 0030) holds two kinds of records:
//   vehicle  { id, rigId, type, typeName?, meters?, name, number, km {now,on}?, hrs {now,on}?, createdAt, updatedAt }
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
    return out;
}

/** The questions to ask, in order. onlyMissing: just the ones with something left ("Finish set-up"). */
export function setupSteps(list, rigId, { onlyMissing = false } = {}) {
    const extraIds = vehiclesOf(list, rigId).filter((v) => v.type !== 'rig' && v.type !== 'support').map((v) => v.id);
    const all = ['rig', 'support', 'extras', ...extraIds];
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
