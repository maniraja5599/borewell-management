import { cleanMobile, mobileHelp } from '../../core/phone.js';
import { aadhaarProblem } from './aadhaar.js';

// Workers = the payroll list: operators, drivers, helpers, labour, office staff. They never sign in;
// the owner, office staff (with "workers") or a manager (their rigs) keep the list. Each worker gets
// a short ID so two people with the same name are told apart ("Kumar · OP-003").
// Synced as record kind 'worker' (migration 0014). Attendance and wages build on this (later phase).

export const WORKER_TYPES = [
    { key: 'operator', label: 'Operator', prefix: 'OP' },
    { key: 'driver', label: 'Driver', prefix: 'DR' },
    { key: 'helper', label: 'Helper', prefix: 'HP' },
    { key: 'labour', label: 'Labour', prefix: 'LB' },
    { key: 'office', label: 'Office', prefix: 'OF' },
    { key: 'other', label: 'Other', prefix: 'OT' }
];
const TYPE = Object.fromEntries(WORKER_TYPES.map((t) => [t.key, t]));

export const typeOf = (key) => TYPE[key] || TYPE.other;
export const todayYmd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const codeNumber = (code, prefix) => {
    const m = String(code || '').match(new RegExp(`^${prefix}-(\\d+)$`));
    return m ? Number(m[1]) : 0;
};

/** Next free ID for this type: OP-001, OP-002, … (numbers are never reused, even for people who left). */
export function nextCode(workers, type) {
    const { prefix } = typeOf(type);
    const max = (workers || []).reduce((m, w) => Math.max(m, codeNumber(w?.code, prefix)), 0);
    return `${prefix}-${String(max + 1).padStart(3, '0')}`;
}

/** "Kumar · OP-003" */
export const workerLabel = (w) => [String(w?.name || '').trim() || 'Worker', w?.code].filter(Boolean).join(' · ');

const cleanPhone = (v) => cleanMobile(v);

/** The wage entry in force on a date: the latest one that starts on or before it. */
export function wageEntryOn(worker, ymd = todayYmd()) {
    const list = (worker?.wages || []).filter((x) => x && x.from && x.from <= ymd).sort((a, b) => (a.from < b.from ? -1 : 1));
    return list.length ? list[list.length - 1] : null;
}

const daysInMonth = (ymd) => new Date(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)), 0).getDate();

/** True when the person is paid by the month on that date (owner, 20 Dec 2026). */
export const isMonthly = (worker, ymd = todayYmd()) => Number(wageEntryOn(worker, ymd)?.perMonth) > 0;

/**
 * The wage of one full day on a date. Paid by the day: the daily wage. Paid by the month: the
 * salary spread over the days of that month so a full month adds up to the salary exactly
 * (₹15,000 in a 30-day month = ₹500 a day). Owner pick A: only absent days are cut, holidays are paid.
 */
export function wageOn(worker, ymd = todayYmd()) {
    const e = wageEntryOn(worker, ymd);
    if (!e) return 0;
    const month = Number(e.perMonth) || 0;
    if (month > 0) {
        const n = daysInMonth(ymd);
        const d = Number(ymd.slice(8, 10));
        return Math.round((month * d) / n) - Math.round((month * (d - 1)) / n);
    }
    return Number(e.perDay) || 0;
}

/** "₹900/day" or "₹15,000/month" (today's wage), '' when none is set. */
export function wageText(worker, ymd = todayYmd()) {
    const e = wageEntryOn(worker, ymd);
    if (!e) return '';
    const month = Number(e.perMonth) || 0;
    const n = month || Number(e.perDay) || 0;
    if (!n) return '';
    return `₹${Math.round(n).toLocaleString('en-IN')}/${month ? 'month' : 'day'}`;
}

const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const ymdOk = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
/** Things the owner can add with the "+" chips on the staff form (owner, 20 Dec 2026). */
export const EXTRA_FIELDS = [
    { key: 'bank', label: 'Bank / UPI', max: 80, placeholder: 'e.g. kumar@okaxis or A/c no.' },
    { key: 'emergency', label: 'Family person to call', max: 80, placeholder: 'e.g. Lakshmi, wife' },
    { key: 'emergencyPhone', label: 'Their mobile number', max: 20, type: 'mobile', with: 'emergency' },
    { key: 'blood', label: 'Blood group', max: 6, placeholder: 'e.g. B+' },
    { key: 'dob', label: 'Date of birth', max: 10, type: 'date' }
];
const MAX_OWN = 10;

/**
 * Check and build a worker from the form. Returns { worker } or { error }.
 * Only the name is a must; some labour have no phone (owner, 23 Dec 2026).
 * A changed wage is added from its date, so old days keep the old wage.
 * payKind 'day' (amount = wage a day) or 'month' (amount = salary a month).
 * opening = advance the person already had before being added (not taken from today's cash).
 * aadhaar is only checked here: the number itself never goes into the record (idLock.js keeps it, locked, in the cloud).
 */
export function makeWorker(input, { existing = null, workers = [], now = new Date() } = {}) {
    const name = clip(input?.name, 80);
    if (!name) return { error: 'Enter the name.' };
    const type = TYPE[input?.type] ? input.type : 'operator';
    const phoneRaw = String(input?.phone || '').trim();
    const phone = cleanPhone(phoneRaw);
    if (phoneRaw && !phone) return { error: mobileHelp(phoneRaw) };
    const refRaw = String(input?.refPhone || '').trim();
    const refPhone = refRaw ? cleanPhone(refRaw) : '';
    if (refRaw && !refPhone) return { error: `Reference mobile: ${mobileHelp(refRaw)}` };
    const badId = aadhaarProblem(input?.aadhaar);
    if (badId) return { error: badId };
    if ((Array.isArray(input?.own) ? input.own : []).some((o) => /a+dh?a+r/i.test(String(o?.label || '').replace(/\s/g, '')) && String(o?.value || '').replace(/\D/g, '').length === 12)) {
        return { error: 'Type the Aadhaar number in its own box above. There it is kept locked; in your own field everybody sees it.' };
    }
    const homeRaw = String(input?.emergencyPhone || '').trim();
    if (homeRaw && !cleanPhone(homeRaw)) return { error: `Family person's mobile: ${mobileHelp(homeRaw)}` };
    const monthly = input?.payKind === 'month';
    const amtIn = input?.amount ?? (monthly ? input?.perMonth : input?.perDay);
    const amount = amtIn === '' || amtIn === undefined || amtIn === null ? null : Number(amtIn);
    if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > (monthly ? 1000000 : 100000))) {
        return { error: monthly ? 'Enter the monthly salary in rupees.' : 'Enter the daily wage in rupees.' };
    }
    const openIn = input?.opening;
    const opening = openIn === '' || openIn === undefined || openIn === null ? 0 : Number(openIn);
    if (!Number.isFinite(opening) || opening < 0 || opening > 10000000) return { error: 'Enter the advance already with them in rupees, or leave it empty.' };
    const wageFrom = ymdOk(input?.wageFrom) ? input.wageFrom : todayYmd(now);

    const at = now.toISOString();
    const base = existing ? { ...existing } : {
        id: `wkr_${now.getTime()}_${Math.random().toString(36).slice(2, 7)}`,
        status: 'active',
        joinedOn: ymdOk(input?.joinedOn) ? input.joinedOn : todayYmd(now),
        wages: [],
        createdAt: at
    };
    if (existing && ymdOk(input?.joinedOn)) base.joinedOn = input.joinedOn;
    // A new type gets a new ID of that type; otherwise the ID never changes.
    const code = !existing || existing.type !== type || !existing.code
        ? nextCode(workers.filter((w) => w.id !== base.id), type)
        : existing.code;
    let wages = Array.isArray(base.wages) ? [...base.wages] : [];
    if (amount !== null) {
        const now0 = wageEntryOn({ wages }, wageFrom);
        const same = now0 && (monthly ? Number(now0.perMonth) === Math.round(amount) : !(Number(now0.perMonth) > 0) && Number(now0.perDay) === Math.round(amount));
        if (!same && !(amount === 0 && !now0)) {
            wages = wages.filter((x) => x.from !== wageFrom);
            wages.push(monthly ? { from: wageFrom, perMonth: Math.round(amount) } : { from: wageFrom, perDay: Math.round(amount) });
            wages.sort((a, b) => (a.from < b.from ? -1 : 1));
        }
    }
    const extra = {};
    for (const f of EXTRA_FIELDS) {
        const v = f.type === 'date' ? (ymdOk(input?.[f.key]) ? input[f.key] : '') : f.type === 'mobile' ? cleanPhone(input?.[f.key]) || '' : clip(input?.[f.key], f.max);
        extra[f.key] = v;
    }
    const own = (Array.isArray(input?.own) ? input.own : [])
        .map((o) => ({ label: clip(o?.label, 40), value: clip(o?.value, 100) }))
        .filter((o) => o.label && o.value)
        .slice(0, MAX_OWN);
    return {
        worker: {
            ...base,
            name,
            type,
            code,
            phone,
            rigId: input?.rigId || null,
            payCycle: ['daily', 'weekly', 'monthly', 'any'].includes(input?.payCycle) ? input.payCycle : (base.payCycle || (monthly ? 'monthly' : 'daily')),
            note: clip(input?.note ?? base.note, 200),
            address: clip(input?.address, 200),
            refName: clip(input?.refName, 80),
            refPhone,
            licence: clip(input?.licence, 30).toUpperCase(),
            ...extra,
            own,
            opening: opening > 0 ? { amount: Math.round(opening), date: base.joinedOn } : null,
            wages,
            updatedAt: at
        }
    };
}

/** What the form would say for this person as they are (no pay change): to change only some of it with makeWorker(). */
export const inputOf = (w) => ({
    name: w.name, type: w.type, phone: w.phone, rigId: w.rigId, joinedOn: w.joinedOn, payCycle: w.payCycle, opening: w.opening?.amount || '', address: w.address,
    refName: w.refName, refPhone: w.refPhone, licence: w.licence, own: w.own, ...Object.fromEntries(EXTRA_FIELDS.map((f) => [f.key, w[f.key] || '']))
});

export function setLeft(worker, left, now = new Date()) {
    return { ...worker, status: left ? 'left' : 'active', leftOn: left ? todayYmd(now) : null, updatedAt: now.toISOString() };
}

/**
 * Two phones can give the same ID while offline. The worker added later keeps their place in line
 * and gets the next free number. Every phone works this out the same way. Returns [{ id, code }].
 */
export function duplicateCodeFixes(workers) {
    const fixes = [];
    const list = [...(workers || [])].filter((w) => w && w.code)
        .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.id).localeCompare(String(b.id)));
    const seen = new Set();
    const all = [...list];
    for (const w of list) {
        if (!seen.has(w.code)) { seen.add(w.code); continue; }
        const code = nextCode(all, w.type);
        fixes.push({ id: w.id, code });
        all.push({ ...w, code });
        seen.add(code);
    }
    return fixes;
}
