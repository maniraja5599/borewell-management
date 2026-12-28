// Rig units, phase 1e (13 Dec 2026): what the owner paid for each vehicle, and an optional loan EMI
// reminder. OWNER ONLY: one 'asset' record per rig (sync kind 'asset', server 0031 — no other role
// ever receives it). The loan is only a reminder: amount, day of the month, bank. No interest, no
// number of months. Nothing here is printed on bills. Pure functions only: no DOM, no storage.
//   record { id: 'asset_<rigId>', rigId, values { <vehicleId>: { price } },
//            loan { on, amount, day, bank, before, startMonth, closedOn, paid [{ month, on, amount }] },
//            answers { value, loan }, updatedAt }

export const assetId = (rigId) => `asset_${rigId}`;
export const assetOf = (list, rigId) => (list || []).find((a) => a && a.id === assetId(rigId) && !a.deleted) || null;
export const DAY_CHOICES = [1, 5, 10, 15];
export const BEFORE_CHOICES = [3, 1];
export const DEFAULT_BANKS = ['SBI', 'HDFC', 'Shriram'];
export const EMI_CAT = { key: 'loan_emi', label: 'Loan EMI' };

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
function money(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(String(v).replace(/[,₹\s]/g, ''));
    return Number.isFinite(n) && n > 0 && n < 1e10 ? Math.round(n) : NaN;
}
const ym = (ymd) => String(ymd).slice(0, 7);
function addMonth(month, n = 1) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
const dayNum = (ymd) => Math.round(Date.parse(`${ymd}T00:00:00Z`) / 864e5);

/** The asset record of a rig with a change. */
export function makeAsset(rigId, patch = {}, existing = null, now = new Date()) {
    const a = {
        id: assetId(rigId), rigId,
        values: { ...(existing?.values || {}), ...(patch.values || {}) },
        answers: { ...(existing?.answers || {}), ...(patch.answers || {}) },
        updatedAt: now.toISOString()
    };
    const loan = patch.loan !== undefined ? patch.loan : existing?.loan;
    if (loan) a.loan = loan;
    for (const [k, v] of Object.entries(a.values)) if (!v || !(v.price > 0)) delete a.values[k];
    return a;
}

/** Prices typed per vehicle ({ vehicleId: '42,00,000' }). Empty = not said. */
export function setValues(asset, rigId, typed, now = new Date()) {
    const values = { ...(asset?.values || {}) };
    for (const [id, raw] of Object.entries(typed || {})) {
        const n = money(raw);
        if (Number.isNaN(n)) return { error: 'Enter the price in rupees, or leave it empty.' };
        if (n === null) delete values[id];
        else values[id] = { price: n };
    }
    const a = makeAsset(rigId, { answers: { value: 'done' } }, asset, now);
    a.values = values;
    return { asset: a };
}

/** Total paid for the vehicles of a rig (only the ones said). */
export const valueTotal = (asset) => Object.values(asset?.values || {}).reduce((s, v) => s + (v?.price || 0), 0);

/**
 * Loan reminder. input { on, amount, day, bank, before }. The first EMI is this month when its day
 * has not passed yet, otherwise next month.
 */
export function setLoan(asset, rigId, input, today, now = new Date()) {
    if (!input?.on) return { asset: makeAsset(rigId, { loan: null, answers: { loan: 'no' } }, asset, now) };
    const amount = money(input.amount);
    if (!amount) return { error: 'Enter the EMI amount.' };
    const day = Math.round(Number(input.day));
    if (!(day >= 1 && day <= 31)) return { error: 'Pick the EMI date (1 to 31).' };
    const before = BEFORE_CHOICES.includes(Number(input.before)) ? Number(input.before) : 3;
    const old = asset?.loan && !asset.loan.closedOn ? asset.loan : null;
    const startMonth = old?.startMonth || (Number(today.slice(8, 10)) <= day ? ym(today) : addMonth(ym(today)));
    const loan = { on: true, amount, day, bank: clean(input.bank, 30), before, startMonth, paid: old?.paid || [] };
    return { asset: makeAsset(rigId, { loan, answers: { loan: 'yes' } }, asset, now) };
}

/** EMI date of a month; day 31 in a 30-day month = the 30th. */
export function emiDate(loan, month) {
    const [y, m] = month.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    return `${month}-${String(Math.min(loan.day, last)).padStart(2, '0')}`;
}

/** The first month not paid yet (from the start month). */
export function nextEmiMonth(loan) {
    const paid = new Set((loan.paid || []).map((p) => p.month));
    let m = loan.startMonth;
    for (let i = 0; i < 600 && paid.has(m); i++) m = addMonth(m);
    return m;
}

/**
 * EMI to show on Bills: { month, date, amount, bank, days, over } — from `before` days ahead of
 * the date, and every day after it until Paid. null when nothing is due yet or the loan is off.
 */
export function emiDue(asset, today) {
    const loan = asset?.loan;
    if (!loan?.on || loan.closedOn) return null;
    const month = nextEmiMonth(loan);
    const date = emiDate(loan, month);
    const days = dayNum(date) - dayNum(today);
    if (days > (loan.before || 3)) return null;
    return { month, date, amount: loan.amount, bank: loan.bank || '', days, over: days < 0 };
}

/** Mark the EMI of a month paid. */
export function payEmi(asset, rigId, { month, on, amount }, now = new Date()) {
    const loan = asset?.loan;
    if (!loan?.on) return { error: 'No loan on this rig.' };
    const n = money(amount);
    if (!n) return { error: 'Enter the amount paid.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(on || ''))) return { error: 'Pick the date.' };
    const all = [{ month, on, amount: n }, ...(loan.paid || []).filter((p) => p.month !== month)];
    const paid = all.slice(0, 36);
    // Only the last 36 are kept: the loan then counts from the month after the ones left out, else those would be asked again.
    const startMonth = all.slice(36).reduce((m, p) => (addMonth(p.month) > m ? addMonth(p.month) : m), loan.startMonth);
    return { asset: makeAsset(rigId, { loan: { ...loan, startMonth, paid } }, asset, now) };
}

/** Take back the last "EMI paid" (owner pressed it by mistake). The month is due again. */
export function unpayLastEmi(asset, rigId, now = new Date()) {
    const loan = asset?.loan;
    if (!loan?.paid?.length) return { error: 'No EMI marked paid.' };
    return { asset: makeAsset(rigId, { loan: { ...loan, paid: loan.paid.slice(1) } }, asset, now), removed: loan.paid[0] };
}

/** Loan finished: no more reminders; what was paid stays. */
export function closeLoan(asset, rigId, today, now = new Date()) {
    if (!asset?.loan) return { asset };
    return { asset: makeAsset(rigId, { loan: { ...asset.loan, closedOn: today } }, asset, now) };
}

/** Bank chips: the usual ones plus names the owner typed before. */
export function bankNames(list) {
    const out = [...DEFAULT_BANKS];
    for (const a of list || []) {
        const b = clean(a?.loan?.bank, 30);
        if (b && !out.some((x) => x.toLowerCase() === b.toLowerCase())) out.push(b);
    }
    return out;
}

/** "5 Jan" */
export function shortDay(ymd) {
    const d = new Date(`${ymd}T00:00:00`);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
