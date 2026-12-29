// What the signed-in person may do in their company: role, rigs, subscription state.
// Comes from the server on every sync (drillrig_my_company) and is kept on the phone so the
// app behaves the same offline. Not signed in and never synced = null = single-user mode,
// where the app works exactly as it always did.
//
// The server enforces every rule; this module only decides what the app shows.
import { storage } from '../data/storage.js';

const KEY = 'drillrig_access_v1';
const listeners = new Set();
// 'driver' is retired (0014 made every driver a manager) but kept so an old saved state still loads.
const ROLES = ['owner', 'manager', 'office', 'viewer', 'driver'];
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const rows = (v) => (Array.isArray(v) ? v.filter(isObj) : []);
let access = load();

/** What the phone kept, in the shape the app expects: a damaged one stopped the app from opening (23 Dec 2026). */
export function readAccess(raw) {
    let v = null;
    try { v = JSON.parse(raw || 'null'); } catch { /* not readable: the next sync writes it again */ }
    if (!isObj(v) || !(v.userId || v.companyId)) return null;
    // An unknown role never gets owner rights (the server decides anyway).
    return { ...v, role: ROLES.includes(v.role) ? v.role : 'manager', perms: isObj(v.perms) ? v.perms : {}, rigs: rows(v.rigs).filter((r) => r.id), companies: rows(v.companies), invites: rows(v.invites) };
}
function load() {
    try { return readAccess(storage.getRaw(KEY)); } catch { return null; }
}

function save() {
    try {
        if (access) storage.setRaw(KEY, JSON.stringify(access));
        else storage.remove(KEY);
    } catch { /* storage full: kept in memory for this session */ }
}

function emit() {
    applyRoleClass();
    for (const cb of listeners) {
        try { cb(access); } catch (e) { console.warn('[access]', e); }
    }
}

/** Office staff permissions the owner can tick (server: drillrig.clean_perms, migrations 0014 / 0021). */
export const PERMS = ['bills', 'reports', 'pnl', 'team', 'workers', 'stock', 'expenses', 'agents'];
/** What the owner can tick for a "View only" person (server: drillrig.viewer_perms, 0053). Seeing only. */
export const VIEW_PERMS = ['bills', 'reports', 'expenses', 'workers', 'stock'];
// What each role may do without ticks. Office staff get only what the owner ticked.
/**
 * Paid features that stop when the subscription has ended on EVERY rig (the owner still makes bills on
 * the phone, see freeBillsOnly; the server refuses new entries, migration 0023, so they wait here for the renewal).
 */
export const PREMIUM = ['reports', 'pnl', 'workers', 'stock', 'expenses', 'agents'];
const ROLE_PERMS = {
    manager: ['bills', 'reports', 'workers', 'stock', 'expenses', 'agents'],
    driver: ['bills']
};

/** The rig new bills go on: the one in use, unless it is gone or hidden (then the next one that is not hidden). */
function pickRigId(rigs, id) {
    const now = rigs.find((r) => r.id === id);
    if (now && (!now.archived || rigs.every((r) => r.archived))) return id;
    return (rigs.find((r) => r.active && !r.archived) || rigs.find((r) => !r.archived) || rigs[0])?.id || null;
}

/** Store the server's answer. Older servers (before migration 0003) send no rigs. */
export function setAccessFromServer(row, userId, userName = '') {
    const rigs = Array.isArray(row?.rigs) ? row.rigs.filter((r) => r && r.id) : [];
    const prev = access;
    let currentRigId = prev?.companyId === row.company_id ? prev?.currentRigId : null;
    currentRigId = pickRigId(rigs, currentRigId);
    access = {
        userId,
        userName: String(userName || '').trim().slice(0, 80),
        companyId: row.company_id,
        companyName: row.company_name || '',
        // An unknown role never gets owner rights in the app (the server decides anyway).
        role: ROLES.includes(row.role) ? row.role : 'manager',
        perms: prev?.companyId === row.company_id && prev?.role === row.role ? (prev.perms || {}) : {},
        accessRev: row.access_rev === undefined || row.access_rev === null ? null : String(row.access_rev),
        rigs,
        companies: Array.isArray(row.companies) ? row.companies : [],
        invites: Array.isArray(row.invites) ? row.invites : [],
        currentRigId,
        updatedAt: Date.now()
    };
    save();
    emit();
    return { previous: prev, current: access };
}

/** The day the person on this phone joined this business ('YYYY-MM-DD'); '' = not known (single-user phone, server before 0087). */
export function joinedDay() {
    const d = access?.companies?.find((c) => c?.company_id === access.companyId)?.joined;
    return /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? d : '';
}

/** Office staff permissions from the server (drillrig_my_perms). */
export function setPerms(perms) {
    if (!access) return;
    const clean = {};
    for (const k of [...PERMS, 'all_rigs']) if (perms && perms[k] === true) clean[k] = true;
    if (JSON.stringify(clean) === JSON.stringify(access.perms || {})) return;
    access.perms = clean;
    save();
    emit();
}

/**
 * May the person on this phone do this? Single-user mode and owners: everything.
 * Managers: their rigs' bills, reports, workers, stock, expenses. Office: what was ticked.
 * View only: what was ticked, to see. 'bills' means making bills, so it is never theirs (seeing them: canSeeBills).
 */
export function can(perm) {
    if (PREMIUM.includes(perm) && subscriptionEnded()) return false;
    if (!access || access.role === 'owner') return true;
    if (access.role === 'office') return access.perms?.[perm] === true;
    if (access.role === 'viewer') return perm !== 'bills' && VIEW_PERMS.includes(perm) && access.perms?.[perm] === true;
    return (ROLE_PERMS[access.role] || []).includes(perm);
}

/** View only: a partner or an auditor (0053). Nothing they do is saved. */
export const isViewer = () => access?.role === 'viewer';
/** People who see the whole business, not only their own rig and cash: office staff and view only. */
export const seesLikeOffice = () => ['office', 'viewer'].includes(access?.role);
/** Bill book and customers. */
export const canSeeBills = () => can('bills') || can('reports') || (isViewer() && access.perms?.bills === true);
/** The money spent is complete on this phone: a viewer without the staff tick has no salary in it. */
export const seesAllSpending = () => isOwnerOrLocal() || (isViewer() && can('expenses') && can('workers'));

/**
 * A phone that gets no signal still knows the last day: OFFLINE_DAYS after it, the rig is closed here too. The server's
 * next answer decides again. A phone whose clock is wrong but has signal is not touched (it heard the server after that day).
 */
const OFFLINE_DAYS = 3;
export function closeEnded(now = Date.now()) {
    const over = (r) => {
        const end = Math.max(Date.parse(r.trial_ends_at || '') || 0, Date.parse(r.paid_until || '') || 0);
        return r.active && end && access.updatedAt < end && now > end + OFFLINE_DAYS * 864e5;
    };
    if (access?.rigs?.some(over)) access.rigs = access.rigs.map((r) => (over(r) ? { ...r, active: false } : r));
}

/** Has the subscription ended on every (not archived) rig? Then new entries and premium features stop. */
export function subscriptionEnded() {
    closeEnded();
    const live = (access?.rigs || []).filter((r) => r && !r.archived);
    return live.length > 0 && !live.some((r) => r.active);
}

/** The business has paid for its plan and it runs (server, 0082): its bills do not carry our number. */
export const hasPaidPlan = () => !!access?.rigs?.some((r) => r.bought === true);

/** Why a feature is closed: for toasts. */
export function lockedText(what = 'This') {
    if (subscriptionEnded()) return `🔒 ${what} is locked — the subscription has ended. ${getRole() === 'owner' ? 'Renew to open it again.' : 'Ask the owner to renew.'}`;
    return `You do not have access to ${what.toLowerCase()}. Ask the owner.`;
}

export function clearAccess() {
    access = null;
    save();
    emit();
}

export function getAccess() { return access; }
export function getRole() { return access?.role || null; }
/** Who is using this phone (for "made by" on new bills); null in single-user mode. */
export function currentUser() { return access?.userId ? { id: access.userId, name: access.userName || '', role: access.role } : null; }
/** Owner, or not using the cloud at all (single-user mode). */
export function isOwnerOrLocal() { return !access || access.role === 'owner'; }
/** Rigs are in use once the server has sent them (migration 0003 applied). */
export function hasRigs() { return !!access && access.rigs.length > 0; }
export function visibleRigs() { return (access?.rigs || []).filter((r) => !r.archived); }
/** Does this phone get the records of that rig (null = office)? A manager's phone: only their rigs (server: drillrig.can_see). */
export function seesRig(id) {
    const some = ['manager', 'driver'].includes(access?.role) || (isViewer() && access.perms?.all_rigs !== true);
    return !some || access.rigs.some((r) => r.id === id);
}

/** One rig as the server saved it (added, renamed, hidden, shown again): on screen now, not after the next sync. */
export function applyRig(rig) {
    if (!access || !rig?.id) return;
    const old = access.rigs.find((r) => r.id === rig.id);
    access.rigs = old ? access.rigs.map((r) => (r === old ? { ...old, ...rig } : r)) : [...access.rigs, { is_default: false, ...rig }];
    access.currentRigId = pickRigId(access.rigs, access.currentRigId);
    save();
    emit();
}

export function getCurrentRig() {
    if (!hasRigs()) return null;
    return access.rigs.find((r) => r.id === access.currentRigId) || access.rigs[0];
}

export function setCurrentRig(id) {
    if (!hasRigs() || !access.rigs.some((r) => r.id === id)) return;
    access.currentRigId = id;
    save();
    emit();
}

/**
 * The plan has ended, and this rig still makes bills: free, on this phone only (owner's pick A, 26 Dec 2026; terms.html).
 * One rig (the first one that is not hidden), for the owner. More rigs, staff and the cloud are what the plan is for.
 */
export function freeBillsOnly(rig = getCurrentRig()) {
    closeEnded();
    const now = rig && (access?.rigs || []).find((r) => r.id === rig.id);
    return Boolean(now) && !now.active && !now.archived && isOwnerOrLocal() && visibleRigs()[0]?.id === now.id;
}
/** May a NEW bill be made on the current rig? */
export function canCreateBill() {
    closeEnded();
    const rig = getCurrentRig();
    return !rig || (!rig.archived && (rig.active || freeBillsOnly(rig)));
}

/** Bill number prefix for the current rig. The company's first rig keeps the Settings prefix. */
export function rigPrefix(brandPrefix) {
    const rig = getCurrentRig();
    // An empty prefix is allowed (bills 101, 102 … and quotations Q101 …); only a never-set one falls back to AB.
    const own = brandPrefix == null ? 'AB' : String(brandPrefix).trim();
    if (!rig || rig.is_default) return own.toUpperCase();
    return String(rig.bill_prefix || own).toUpperCase();
}

/** Bill / quotation number text: SM-101, SM-Q101, or with no prefix 101, Q101. */
export function formatDocNo(prefix, seq, isInvoice) {
    const p = String(prefix || '').trim();
    const tail = isInvoice ? String(seq) : `Q${seq}`;
    return p ? `${p}-${tail}` : tail;
}

/** Matches a number made by formatDocNo with this prefix; group 1 is the running number. */
export function docNoRegex(prefix, isInvoice) {
    const p = String(prefix || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const head = p ? `${p}-` : '';
    return new RegExp(`^${head}${isInvoice ? '' : 'Q'}(\\d+)$`, 'i');
}

const upper = (v) => String(v ?? '').trim().toUpperCase();
/** Letters in front of a rig's bill numbers. The first rig uses the ones in Company profile. */
export const rigLetters = (rig, brandPrefix = null) => (rig.is_default && brandPrefix != null ? upper(brandPrefix) : upper(rig.bill_prefix));
/** "Bills SM-1, SM-2 …": how a rig's bill numbers look. */
export const rigBillsText = (rig, brandPrefix = null) => { const p = rigLetters(rig, brandPrefix); return `Bills ${formatDocNo(p, 1, true)}, ${formatDocNo(p, 2, true)} …`; };

/** Free letters for a new rig: R2, R3 … A hidden rig keeps its letters: its bills stay in the bill book. */
export function nextRigPrefix({ rigs = access?.rigs || [], brandPrefix = null } = {}) {
    const used = new Set(rigs.map((r) => rigLetters(r, brandPrefix)));
    let n = Math.max(2, rigs.length + 1);
    while (used.has(`R${n}`)) n++;
    return `R${n}`;
}

/** Why these letters cannot be used ('' = free): two rigs with the same letters would make the same bill number twice. */
export function prefixTaken(prefix, { except = null, brandPrefix = null, rigs = access?.rigs || [] } = {}) {
    const p = upper(prefix);
    const r = rigs.find((x) => x.id !== except && rigLetters(x, brandPrefix) === p);
    return r ? `${p || 'No letters'} is already used by ${r.name}${r.archived ? ' (hidden, its bills stay)' : ''}. Type other letters.` : '';
}

/** Does a saved bill belong to the current rig? Old bills without rigId belong to the first rig. */
export function billOnCurrentRig(bill) {
    const rig = getCurrentRig();
    if (!rig) return true;
    return bill?.rigId ? bill.rigId === rig.id : !!rig.is_default;
}

export function rigById(id) {
    return (access?.rigs || []).find((r) => r.id === id) || null;
}

export function onAccessChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
}

/** <html class="role-owner|role-manager|role-office|role-viewer"> and "no-<perm>" drive what CSS hides. */
export function applyRoleClass() {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    for (const r of ROLES) root.classList.remove(`role-${r}`);
    for (const p of PERMS) root.classList.remove(`no-${p}`);
    root.classList.toggle('sub-ended', subscriptionEnded());
    root.classList.toggle('plan-paid', hasPaidPlan());
    if (access?.role) root.classList.add(`role-${access.role}`);
    if (access) for (const p of PERMS) if (!can(p)) root.classList.add(`no-${p}`);
    root.classList.toggle('view-bills', isViewer() && canSeeBills());
}

/** Days left on a rig's trial/paid period (negative = ended). */
export function rigDaysLeft(rig, now = Date.now()) {
    const end = Math.max(Date.parse(rig?.trial_ends_at || '') || 0, Date.parse(rig?.paid_until || '') || 0);
    return Math.ceil((end - now) / 86400000);
}

